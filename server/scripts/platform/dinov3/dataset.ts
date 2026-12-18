import { createHash } from 'node:crypto';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { accumulate, scoped, MAX_BATCH, MAX_CLASSES, MAX_SAMPLES, type Classifier, type Statistics } from './classifier.js';
import { allocateKey, generatedKey, keyOf, featurePlan, changeCatalog, DatasetError, readCatalog, type CatalogChange } from './catalog.js';
import { decodeVector, encodeVector, unitVector } from './vector.js';
import { regionalSchema, schema } from './schema.js';
import { PhotoStore } from './gallery.js';
import type { Report, Review } from './evaluation.js';
import config from '../../../config/dinov3.json' with { type: 'json' };

export { DatasetError };
export const ENCODER_INFO = { name: 'dinov3_vits16', sha256: config.sha256, featureVersion: 'cls256-v1', dimension: 384 };
export const FEATURE_VERSION = ENCODER_INFO.sha256 + ':' + ENCODER_INFO.featureVersion;
export type Sample = { id: string; label: string };
type Row = Sample & { seq: number; validation: number; feature: Uint8Array | null };
type Summary = { total: number; cached: number; multi: number; validation: number; revision: number };
type Trained = { model: Classifier; trainedAt: number; durationMs: number };
export type BatchOperation = 'delete' | 'add' | 'remove' | 'validation' | 'train';
export type Filter = {
  offset: number; limit: number; label?: string; category?: string; split?: 'train' | 'validation';
  mistakes?: boolean; order?: 'new' | 'old'; errorType?: 'fp' | 'fn'; errorLabel?: string;
};

function parseLabels(value: string) {
  const labels = [...new Set(value.split('\n').map(label => label.trim()))];
  if (!labels.length || labels.length > MAX_CLASSES || labels.some(label => !label || (label.length > 32 && !generatedKey.test(label)) || /[\x00-\x1f\x7f]/.test(label))) {
    throw new DatasetError('请填写有效的标签，每个标签最长 32 个字符。');
  }
  return labels;
}

/** 样本、特征、标签索引和统计量在同一事务内维护，服务只按需读取当前页。 */
export class Dataset {
  private readonly db: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();
  private cachedModel?: Trained;
  private cachedCatalog?: { revision: number; data: ReturnType<typeof readCatalog> };

  private readonly photos?: PhotoStore;

  constructor(file: string, gallery?: string, profile = 1) {
    this.db = new DatabaseSync(file);
    try {
      this.db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;');
      this.transaction(() => {
        const version = Number(this.db.prepare('PRAGMA user_version').get()!.user_version);
        if (version === 0) this.migrate();
        if (version === 0 || version === 2) this.db.exec(regionalSchema);
        else if (version !== 3) throw new DatasetError('样本库版本不兼容，请更新平台。');
        if (this.sql('SELECT version FROM encoder WHERE id=1').get()?.version !== FEATURE_VERSION) {
          this.db.exec('UPDATE samples SET feature=NULL; DELETE FROM moments; DELETE FROM crops;');
          this.sql('INSERT OR REPLACE INTO encoder VALUES(1,?)').run(FEATURE_VERSION);
          this.changed('model');
        }
      });
      if (gallery) this.photos = new PhotoStore(this.db, gallery, profile);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }

  private sql(query: string) {
    let statement = this.statements.get(query);
    if (!statement) {
      statement = this.db.prepare(query);
      this.statements.set(query, statement);
    }
    return statement;
  }

  private transaction<T>(operation: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      this.db.exec('COMMIT');
      return result;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** v1（user_version=0）只在第一次打开时迁移。失败时回滚，损坏的特征留待重新提取。 */
  private migrate() {
    const exists = (name: string) => this.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
    const legacy = exists('samples');
    if (legacy) this.db.exec('ALTER TABLE samples RENAME TO old_samples');
    this.db.exec(schema);
    if (exists('custom_labels')) {
      for (const row of this.db.prepare('SELECT label FROM custom_labels ORDER BY rowid').all()) {
        this.ensure(String(row.label), true);
      }
      this.db.exec('DROP TABLE custom_labels');
    }
    if (!legacy) return;
    const reuse = this.sql('SELECT version FROM encoder WHERE id=1').get()?.version === FEATURE_VERSION;
    const stats: Statistics = new Map();
    const ids: number[] = [];
    for (const row of this.db.prepare('SELECT * FROM old_samples ORDER BY rowid').iterate()) {
      const labels = parseLabels(String(row.label));
      const seq = this.insert(String(row.id), labels, row.image as Uint8Array);
      ids.push(seq);
      if (reuse && row.feature) {
        let bytes;
        try {
          const feature = JSON.parse(String(row.feature));
          if (!Array.isArray(feature) || feature.length !== ENCODER_INFO.dimension) continue;
          bytes = encodeVector(feature);
        } catch { continue; }
        this.sql('UPDATE samples SET feature=? WHERE seq=?').run(bytes, seq);
        accumulate(stats, labels, unitVector(decodeVector(bytes)), 1);
      }
    }
    this.writeStats(stats);
    this.db.exec('DROP TABLE old_samples');
    if (reuse) {
      const old = this.trained()?.model;
      const review = this.sql('INSERT OR REPLACE INTO reviews VALUES(?,?)');
      for (const { index, predicted } of old?.mistakes ?? []) {
        const seq = ids.at(-1 - index);
        if (seq) review.run(seq, predicted);
      }
    }
  }

  summary(): Summary {
    return this.sql('SELECT total,validation,cached,multi,revision FROM summary WHERE id=1').get() as Summary;
  }

  private changed(kind: 'model' | 'policy' | 'order') {
    if (kind === 'model') {
      this.db.exec('DELETE FROM classifier');
      this.cachedModel = undefined;
    }
    if (kind !== 'order') this.db.exec('DELETE FROM report; DELETE FROM reviews;');
    this.db.exec('UPDATE summary SET revision=revision+1');
    this.cachedCatalog = undefined;
  }

  catalog() {
    const { revision } = this.summary();
    if (this.cachedCatalog?.revision !== revision) this.cachedCatalog = { revision, data: readCatalog(this.db) };
    return this.cachedCatalog.data;
  }

  configure(change: CatalogChange) {
    this.transaction(() => {
      const before = featurePlan(this.catalog(), false);
      let kind = changeCatalog(this.db, change);
      if (kind !== 'order') {
        const next = readCatalog(this.db);
        const after = featurePlan(next, false);
        if (next.labels.some(row => row.count && after.get(keyOf(row)) !== before.get(keyOf(row)))) kind = 'model';
        // 不再被任何分组使用的区域不能参与后续训练。
        for (const { region } of this.sql('SELECT region FROM crop_counts WHERE region NOT IN (SELECT region FROM categories WHERE region IS NOT NULL)').all()) {
          this.sql('DELETE FROM crops WHERE region=?').run(region);
          this.sql('DELETE FROM crop_counts WHERE region=?').run(region);
          this.sql("DELETE FROM moments WHERE substr(name,1,instr(name,char(9))-1)=?").run(region);
        }
      }
      this.changed(kind);
    });
  }

  importLabels(names: string[], category: string, threshold: number | null) {
    const labels = parseLabels(names.join('\n'));
    return this.transaction(() => {
      if (category && !this.sql('SELECT 1 FROM categories WHERE name=?').get(category)) throw new DatasetError('请先创建分组。');
      const existing = new Set(this.sql('SELECT coalesce(title,name) AS title FROM labels WHERE category=?').all(category).map(row => row.title));
      const fresh = labels.filter(name => !existing.has(name));
      if (Number(this.sql('SELECT count(*) n FROM labels').get()!.n) + fresh.length > MAX_CLASSES) throw new DatasetError('标签数量超过上限，本次没有添加任何标签。');
      if (!fresh.length) return 0;
      let position = Number(this.sql('SELECT coalesce(max(position),0) AS n FROM labels').get()!.n);
      const insert = this.sql('INSERT INTO labels(name,title,category,threshold,saved,position) VALUES(?,?,?,?,1,?)');
      for (const name of fresh) {
        const key = allocateKey(this.db, name);
        insert.run(key, key === name ? null : name, category, threshold, ++position);
      }
      this.changed('order');
      return fresh.length;
    });
  }

  customLabels() {
    return this.catalog().labels.filter(row => row.saved).map(row => row.name);
  }

  private ensure(name: string, saved = false) {
    const found = this.sql('SELECT saved FROM labels WHERE name=?').get(name);
    if (found) {
      if (saved && !found.saved) this.sql('UPDATE labels SET saved=1 WHERE name=?').run(name);
      return;
    }
    if (generatedKey.test(name)) throw new DatasetError('该标签已不存在，请重新选择。');
    if (Number(this.sql('SELECT count(*) n FROM labels').get()!.n) >= MAX_CLASSES) {
      throw new DatasetError('最多支持 ' + MAX_CLASSES + ' 个标签，请先移除闲置标签。');
    }
    this.sql('INSERT INTO labels(name,saved,position) SELECT ?,?,coalesce(max(position),0)+1 FROM labels').run(name, +saved);
  }

  setCustomLabel(label: string, saved: boolean) {
    this.transaction(() => {
      if (saved) this.ensure(label, true);
      else {
        this.sql('UPDATE labels SET saved=0 WHERE name=?').run(label);
        this.sql('DELETE FROM labels WHERE name=? AND count=0').run(label);
      }
      this.changed('order');
    });
  }

  /** 仅供显式快照比较和测试，轮询、导入和训练均不调用此方法。 */
  list() {
    return this.sql('SELECT id,label FROM samples ORDER BY seq DESC').all() as Sample[];
  }

  page(filter: Filter) {
    const { limit, offset, category, label, split, mistakes, order, errorType, errorLabel } = filter;
    const where: string[] = [];
    const values: string[] = [];
    // 仅查标签时直接按有序索引翻页。错例从最多 2,000 条的 reviews 表开始。
    let from = label && !mistakes ? ' FROM membership m JOIN samples s ON s.seq=m.seq' : ' FROM samples s';
    let sort = label && !mistakes ? 'm.seq' : 's.seq';
    if (mistakes) {
      from = ' FROM reviews r JOIN samples s ON s.seq=r.seq';
      sort = 'r.seq';
      if (errorLabel && errorType) {
        const fp = errorType === 'fp';
        where.push("instr(char(10)||s.label||char(10),char(10)||?||char(10))" + (fp ? '=0' : '>0'),
          "instr(char(10)||r.predicted||char(10),char(10)||?||char(10))" + (fp ? '>0' : '=0'));
        values.push(errorLabel, errorLabel);
      }
    } else from += ' LEFT JOIN reviews r ON r.seq=s.seq';
    if (split) where.push('s.validation=' + (split === 'validation' ? 1 : 0));
    if (label) {
      where.push(mistakes ? 'EXISTS(SELECT 1 FROM membership WHERE seq=s.seq AND name=?)' : 'm.name=?');
      values.push(label);
    }
    if (category !== undefined) {
      where.push('s.seq IN (SELECT x.seq FROM membership x JOIN labels l ON x.name=l.name WHERE l.category=?)');
      values.push(category);
    }
    if (where.length) from += ' WHERE ' + where.join(' AND ');
    const meta = this.summary();
    let total: number;
    if (mistakes || category !== undefined) total = Number(this.sql('SELECT count(*) n' + from).get(...values)!.n);
    else {
      const count = label ? this.sql('SELECT count AS total,validation FROM labels WHERE name=?').get(label) : meta;
      const all = Number(count?.total ?? 0);
      const validation = Number(count?.validation ?? 0);
      total = split === 'train' ? all - validation : split === 'validation' ? validation : all;
    }
    const start = Math.min(offset, Math.floor(Math.max(0, total - 1) / limit) * limit);
    // 从距离目标页较近的一端读取，最后一页无需跳过十万行。
    const size = Math.min(limit, total - start);
    const reverse = start > total - start - size;
    const ascending = (order === 'old') !== reverse;
    const rows = this.sql('SELECT s.id,s.label,s.validation,r.predicted' + from +
      ' ORDER BY ' + sort + (ascending ? ' ASC' : ' DESC') + ' LIMIT ? OFFSET ?')
      .all(...values, size, reverse ? total - start - size : start);
    if (reverse) rows.reverse();
    const samples = rows.map(row => ({
      id: String(row.id), label: String(row.label), labels: String(row.label).split('\n'),
      validation: Boolean(row.validation),
      ...(row.predicted === null ? {} : { predicted: String(row.predicted) }),
    }));
    return { samples, total, offset: start, limit, revision: meta.revision };
  }

  gallery() {
    if (!this.photos) throw new DatasetError('共享图库尚未打开。');
    return this.photos;
  }

  addPhoto(image: Buffer) {
    const id = createHash('sha256').update(image).digest('hex');
    this.transaction(() => this.gallery().add(id, image));
    return id;
  }

  removePhotos(ids: string[]) {
    this.transaction(() => this.gallery().remove(ids));
  }

  assign(ids: string[], label: string, validation: boolean, revision?: number) {
    return this.transaction(() => {
      this.checkRevision(revision);
      const names = parseLabels(label);
      if (this.summary().total + ids.length > MAX_SAMPLES) throw new DatasetError('超出当前分类器样本上限。');
      for (const id of ids) {
        if (this.sql('SELECT 1 FROM samples WHERE id=?').get(id)) throw new DatasetError('所选图片已在此分类器中，请刷新后重试。');
        this.insert(id, names, null, +validation);
      }
      this.changed('model');
      return ids.length;
    });
  }

  image(id: string) {
    if (this.photos) return this.sql('SELECT 1 FROM samples WHERE id=?').get(id) ? this.photos.image(id) : undefined;
    const row = this.sql('SELECT image FROM images WHERE seq=(SELECT seq FROM samples WHERE id=?)').get(id);
    return row && Buffer.from(row.image as Uint8Array);
  }

  private attach(seq: number, labels: string[], validation: number) {
    const exclusive = new Set<string>();
    for (const label of labels) {
      this.ensure(label);
      if (labels.length > 1) {
        const group = this.sql('SELECT category FROM labels JOIN categories ON categories.name=labels.category WHERE labels.name=? AND exclusive=1').get(label);
        if (group) {
          const name = String(group.category);
          if (exclusive.has(name)) throw new DatasetError('「' + name + '」为单选分组，每张样本只能选择其中一个标签。');
          exclusive.add(name);
        }
      }
      this.sql('INSERT INTO membership VALUES(?,?,?)').run(seq, label, validation);
    }
  }

  private insert(id: string, labels: string[], image: Uint8Array | null, validation = 0) {
    const seq = Number(this.sql('INSERT INTO samples(id,label,validation) VALUES(?,?,?)')
      .run(id, labels.join('\n'), validation).lastInsertRowid);
    if (this.photos) {
      if (image) this.photos.add(id, image);
      this.photos.link(id);
    } else this.sql('INSERT INTO images VALUES(?,?)').run(seq, image);
    this.attach(seq, labels, validation);
    return seq;
  }

  add(label: string, image: Buffer, validation = false) {
    if (!image.length || image.length > 1536 * 1024) throw new DatasetError('图片无效或过大。');
    const id = createHash('sha256').update(image).digest('hex');
    return this.transaction(() => {
      if (this.sql('SELECT 1 FROM samples WHERE id=?').get(id)) throw new DatasetError('这张截图已经在样本库里了。');
      if (this.summary().total >= MAX_SAMPLES) throw new DatasetError('样本库已满，最多可保存 ' + MAX_SAMPLES + ' 张截图。');
      this.insert(id, parseLabels(label), image, +validation);
      this.changed('model');
      return id;
    });
  }

  private checkRevision(revision?: number) {
    if (revision !== undefined && this.summary().revision !== revision) {
      throw new DatasetError('样本库已更改，请刷新后重试。');
    }
  }

  private row(id: string) {
    return this.sql('SELECT seq, id, label, validation, feature FROM samples WHERE id=?').get(id) as Row | undefined;
  }

  private modify(row: Row, value: string | null, split: number, stats: Statistics) {
    const labels = value === null ? [] : parseLabels(value);
    const label = labels.join('\n');
    if (row.label === label && row.validation === split) return false;
    const before = row.label.split('\n');
    for (const [area, vector] of this.vectors(row)) {
      if (!row.validation) this.adjust(stats, before, vector, -1, area);
      if (labels.length && !split) this.adjust(stats, labels, vector, 1, area);
    }
    this.sql('DELETE FROM membership WHERE seq=?').run(row.seq);
    for (const name of before) {
      if (!labels.includes(name)) this.sql('DELETE FROM labels WHERE name=? AND count=0 AND saved=0').run(name);
    }
    if (labels.length) {
      this.attach(row.seq, labels, split);
      this.sql('UPDATE samples SET label=?,validation=? WHERE seq=?').run(label, split, row.seq);
    } else {
      this.photos?.unlink(row.id);
      this.sql('DELETE FROM samples WHERE seq=?').run(row.seq);
    }
    return true;
  }

  edit(id: string, label: string | null, revision?: number) {
    return this.transaction(() => {
      this.checkRevision(revision);
      const row = this.row(id);
      if (!row) return false;
      const stats: Statistics = new Map();
      if (this.modify(row, label, row.validation, stats)) {
        this.writeStats(stats);
        this.changed('model');
      }
      return true;
    });
  }

  batch(ids: string[], operation: BatchOperation, name?: string, revision?: number) {
    if (!ids.length || ids.length > MAX_BATCH || new Set(ids).size !== ids.length) throw new DatasetError('请检查选择的样本数量。');
    return this.transaction(() => {
      this.checkRevision(revision);
      if ((operation === 'add' || operation === 'remove') && (!name || !this.sql('SELECT 1 FROM labels WHERE name=?').get(name))) {
        throw new DatasetError('请选择现有标签。');
      }
      const stats: Statistics = new Map();
      let count = 0;
      for (const id of ids) {
        const row = this.row(id);
        if (!row) throw new DatasetError('选中的样本已不存在，本次操作已撤销。');
        const labels = new Set(row.label.split('\n'));
        if (operation === 'add') labels.add(name!);
        if (operation === 'remove') labels.delete(name!);
        if (!labels.size) throw new DatasetError('部分样本移除后将没有标签。请先添加其他标签，本次未修改任何样本。');
        const split = operation === 'validation' ? 1 : operation === 'train' ? 0 : row.validation;
        if (this.modify(row, operation === 'delete' ? null : [...labels].join('\n'), split, stats)) count++;
      }
      if (count) {
        this.writeStats(stats);
        this.changed('model');
      }
      return count;
    });
  }

  feature(id: string) {
    const feature = this.row(id)?.feature;
    return feature ? Array.from(decodeVector(feature)) : undefined;
  }

  featureCount(area: string) {
    if (!area) return this.summary().cached;
    return Number(this.sql('SELECT cached FROM crop_counts WHERE region=?').get(area)?.cached ?? 0);
  }

  featureSummary() {
    const areas = new Set(featurePlan(this.catalog()).values());
    const cached = [...areas].reduce((sum, area) => sum + this.featureCount(area), 0);
    return { cached, featureTotal: this.summary().total * areas.size, areas: areas.size };
  }

  missingPage(area: string, after: number, limit: number) {
    const rows = area
      ? this.sql(`SELECT seq,id FROM samples s WHERE seq>? AND NOT EXISTS
          (SELECT 1 FROM crops WHERE region=? AND seq=s.seq) ORDER BY seq LIMIT ?`).all(after, area, limit)
      : this.sql('SELECT seq,id FROM samples WHERE seq>? AND feature IS NULL ORDER BY seq LIMIT ?').all(after, limit);
    return rows as {seq: number; id: string}[];
  }

  vectors(row: Pick<Row, 'seq' | 'feature'>, areas?: Set<string>) {
    const result = new Map<string, Float64Array>();
    if (row.feature && (!areas || areas.has(''))) result.set('', unitVector(decodeVector(row.feature)));
    if (!areas || areas.size > Number(areas.has(''))) {
      for (const { region, feature } of this.sql('SELECT region,feature FROM crops WHERE seq=?').all(row.seq)) {
        const area = String(region);
        if (!areas || areas.has(area)) result.set(area, unitVector(decodeVector(feature as Uint8Array)));
      }
    }
    if (areas && areas.size !== result.size) throw new DatasetError('缺少区域特征，请重新训练。');
    return result;
  }

  missing(limit: number) {
    return this.sql('SELECT id FROM samples WHERE feature IS NULL ORDER BY seq LIMIT ?').all(limit).map(row => String(row.id));
  }

  cache(id: string, feature: number[]) {
    this.cacheMany([{ id, feature }]);
  }

  cacheMany(items: { id: string; feature: number[] }[], revision?: number, area = '') {
    this.transaction(() => {
      this.checkRevision(revision);
      const stats: Statistics = new Map();
      for (const { id, feature } of items) {
        const row = this.row(id);
        if (!row || (!area && row.feature)) continue;
        const blob = encodeVector(feature);
        if (area) {
          if (!this.sql('INSERT OR IGNORE INTO crops(region,seq,feature) VALUES(?,?,?)').run(area, row.seq, blob).changes) continue;
        } else this.sql('UPDATE samples SET feature=? WHERE seq=?').run(blob, row.seq);
        // 增量与全量重算都使用同一份舍入后的特征，避免改标、删除累积偏差。
        if (!row.validation) this.adjust(stats, row.label.split('\n'), unitVector(decodeVector(blob)), 1, area);
      }
      this.writeStats(stats);
    });
  }

  /** 只在事务中加载受影响的标签。每个标签只写回一次，计数为零时删除。 */
  private adjust(stats: Statistics, labels: string[], vector: Float64Array, sign: 1 | -1, area = '') {
    for (const key of ['', '\n', ...labels]) {
      const name = scoped(area, key);
      if (stats.has(name)) continue;
      const row = this.sql('SELECT n,vector FROM moments WHERE name=?').get(name);
      if (row) stats.set(name, this.decodeSum(row));
    }
    accumulate(stats, labels, vector, sign, area);
  }

  private decodeSum(row: Record<string, unknown>) {
    const bytes = row.vector as Uint8Array;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const values = new Float64Array(bytes.byteLength / 8);
    for (let i = 0; i < values.length; i++) values[i] = view.getFloat64(i * 8, true);
    return { count: Number(row.n), values };
  }

  private writeStats(stats: Statistics) {
    for (const [name, { count, values }] of stats) {
      if (!count) this.sql('DELETE FROM moments WHERE name=?').run(name);
      else {
        const blob = Buffer.allocUnsafe(values.length * 8);
        for (let i = 0; i < values.length; i++) blob.writeDoubleLE(values[i], i * 8);
        this.sql('INSERT OR REPLACE INTO moments VALUES(?,?,?)').run(name, count, blob);
      }
    }
  }

  statistics(): Statistics {
    const stats: Statistics = new Map();
    for (const row of this.sql('SELECT name,n,vector FROM moments ORDER BY name').iterate()) {
      stats.set(String(row.name), this.decodeSum(row));
    }
    return stats;
  }

  /** 顺序遍历独立验证集或全量重算。每次读取有限的特征，不加载截图。 */
  scan(validation: boolean, after: number, limit: number) {
    return this.sql('SELECT seq,label,feature FROM samples WHERE validation=? AND seq>? ORDER BY seq LIMIT ?')
      .all(+validation, after, limit) as Pick<Row, 'seq' | 'label' | 'feature'>[];
  }

  /** 内容哈希提供与导入顺序无关的稳定评估子集。 */
  subset(limit: number) {
    return this.sql('SELECT seq,label,feature FROM samples WHERE validation=0 ORDER BY id LIMIT ?')
      .all(limit) as Pick<Row, 'seq' | 'label' | 'feature'>[];
  }

  save(model: Classifier, durationMs: number, expected: Sample[] | number, evaluation?: {
    report: Report; reviews: Review[]; rebuild?: Statistics;
  }) {
    this.transaction(() => {
      if (typeof expected === 'number') this.checkRevision(expected);
      else {
        const current = this.list();
        if (current.length !== expected.length || current.some((sample, index) =>
          sample.id !== expected[index].id || sample.label !== expected[index].label)) {
          throw new DatasetError('训练期间样本已更改，请重新训练。');
        }
      }
      this.changed('policy');
      if (evaluation) {
        const { report, reviews, rebuild } = evaluation;
        if (rebuild) {
          this.db.exec('DELETE FROM moments');
          this.writeStats(rebuild);
        }
        this.sql('INSERT INTO report VALUES(1,?)').run(JSON.stringify(report));
        const insert = this.sql('INSERT INTO reviews VALUES(?,?)');
        for (const item of reviews) insert.run(item.seq, item.predicted.join('\n'));
      }
      const trainedAt = Math.max(Date.now(), (this.trained()?.trainedAt ?? 0) + 1);
      this.sql('INSERT OR REPLACE INTO classifier VALUES(1,?,?,?)').run(JSON.stringify(model), trainedAt, durationMs);
      this.cachedModel = undefined;
    });
  }

  hasReport() {
    return Boolean(this.sql('SELECT 1 FROM report WHERE id=1').get());
  }

  report(): Report | null {
    const row = this.sql('SELECT value FROM report WHERE id=1').get();
    return row ? JSON.parse(String(row.value)) : null;
  }

  trained() {
    const row = this.sql('SELECT trainedAt,durationMs FROM classifier WHERE id=1').get();
    if (!row) return null;
    if (this.cachedModel?.trainedAt !== row.trainedAt) {
      const value = this.sql('SELECT model FROM classifier WHERE id=1').get();
      if (!value) return null;
      this.cachedModel = {
        model: JSON.parse(String(value.model)) as Classifier,
        trainedAt: Number(row.trainedAt), durationMs: Number(row.durationMs),
      };
    }
    return this.cachedModel;
  }

  close() {
    this.statements.clear();
    if (this.photos) this.db.exec('DETACH DATABASE gallery');
    this.db.close();
  }
}
