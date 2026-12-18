import { randomUUID } from 'node:crypto';
import type { Region } from './encoder.js';
import type { DatabaseSync } from 'node:sqlite';
import { MAX_CLASSES, type Rules } from './classifier.js';

export class DatasetError extends Error {}
export type LabelInfo = {
  key?: string; name: string; category: string; threshold: number | null; count: number; validation: number; saved: boolean;
};
export type Category = { name: string; exclusive: boolean; region?: Region | null };
export type Catalog = { labels: LabelInfo[]; groups: Category[] };
export type CatalogChange =
  | { action: 'group'; previous?: string; name: string; exclusive: boolean; region?: Region | null }
  | { action: 'dropGroup'; name: string }
  | { action: 'configure'; previous?: string; name: string; category: string; threshold: number | null }
  | { action: 'move'; kind: 'label' | 'group'; name: string; direction: 'up' | 'down' };

export const keyOf = (label: LabelInfo) => label.key ?? label.name;
export const generatedKey = /^@[a-f0-9-]{36}$/;

export function allocateKey(db: DatabaseSync, name: string) {
  return db.prepare('SELECT 1 FROM labels WHERE name=?').get(name) ? '@' + randomUUID() : name;
}

export function readCatalog(db: DatabaseSync): Catalog {
  const labels = db.prepare('SELECT name, title, category, threshold, count, validation, saved FROM labels ORDER BY position').all();
  const groups = db.prepare('SELECT name, exclusive, region FROM categories ORDER BY position').all();
  return {
    labels: labels.map(({ title, ...row }) => ({
      ...row, ...(title ? { key: row.name, name: title } : {}), saved: Boolean(row.saved),
    }) as LabelInfo),
    groups: groups.map(row => ({ name: String(row.name), exclusive: Boolean(row.exclusive),
      ...(row.region ? { region: JSON.parse(String(row.region)) as Region } : {}) })),
  };
}

/** 空串代表整图，同一归一化区域只提取一次。 */
export function featurePlan(catalog: Catalog, trainingOnly = true) {
  const areas = new Map(catalog.groups.map(group => [group.name, group.region ? JSON.stringify(group.region) : '']));
  return new Map(catalog.labels.filter(row => !trainingOnly || row.count > row.validation)
    .map(row => [keyOf(row), areas.get(row.category) ?? '']));
}

export function rulesFor(catalog: Catalog): Rules {
  const exclusive = new Set(catalog.groups.filter(group => group.exclusive).map(group => group.name));
  return new Map(catalog.labels.map(row => [keyOf(row), {
    threshold: row.threshold, exclusive: exclusive.has(row.category) ? row.category : null,
  }]));
}

function validateExclusive(db: DatabaseSync, category: string) {
  if (!category || !db.prepare('SELECT exclusive FROM categories WHERE name=?').get(category)?.exclusive) return;
  if (db.prepare(`SELECT m.seq FROM membership m JOIN labels l ON l.name=m.name
    WHERE l.category=? GROUP BY m.seq HAVING COUNT(*)>1 LIMIT 1`).get(category)) {
    throw new DatasetError('已有样本同时使用此分组的多个标签，请先改标或使用多选分组。');
  }
}

function move(db: DatabaseSync, change: Extract<CatalogChange, { action: 'move' }>) {
  const table = change.kind === 'label' ? 'labels' : 'categories';
  const current = db.prepare('SELECT * FROM ' + table + ' WHERE name=?').get(change.name);
  if (!current) throw new DatasetError('标签或分组已不存在。');
  const up = change.direction === 'up';
  const neighbor = db.prepare('SELECT name, position FROM ' + table +
    (change.kind === 'label' ? ' WHERE category=? AND ' : ' WHERE ') +
    (up ? 'position<? ORDER BY position DESC' : 'position>? ORDER BY position') + ' LIMIT 1')
    .get(...(change.kind === 'label' ? [current.category] : []), current.position);
  if (!neighbor) return;
  const update = db.prepare('UPDATE ' + table + ' SET position=? WHERE name=?');
  update.run(neighbor.position, current.name);
  update.run(current.position, neighbor.name);
}

/** 由 Dataset 的写事务调用，返回需要失效的内容。 */
export function changeCatalog(db: DatabaseSync, change: CatalogChange): 'order' | 'policy' | 'model' {
  const { name } = change;
  if (change.action === 'move') {
    move(db, change);
    return 'order';
  }
  if (change.action === 'dropGroup') {
    if (db.prepare(`SELECT 1 FROM labels a JOIN labels b ON coalesce(a.title,a.name)=coalesce(b.title,b.name)
      WHERE a.category=? AND b.category='' LIMIT 1`).get(name)) {
      throw new DatasetError('未分组中已有同名标签，请先改名或移到其他分组。');
    }
    if (!db.prepare('DELETE FROM categories WHERE name=?').run(name).changes) throw new DatasetError('分组不存在。');
    db.prepare("UPDATE labels SET category='' WHERE category=?").run(name);
    return 'policy';
  }
  const { previous } = change;
  if (change.action === 'group') {
    if (previous !== name && db.prepare('SELECT 1 FROM categories WHERE name=?').get(name)) {
      throw new DatasetError('分组名称已存在。');
    }
    if (change.region) {
      const { x, y, width, height } = change.region;
      if (![x, y, width, height].every(Number.isFinite) || x < 0 || y < 0 || width <= 0 || height <= 0 ||
        x + width > 1 + 1e-9 || y + height > 1 + 1e-9) throw new DatasetError('裁剪区域超出画面。');
    }
    if (previous) {
      if (!db.prepare('UPDATE categories SET name=?,exclusive=? WHERE name=?').run(name, +change.exclusive, previous).changes) {
        throw new DatasetError('原分组已不存在。');
      }
      if (previous !== name) db.prepare('UPDATE labels SET category=? WHERE category=?').run(name, previous);
    } else {
      if (Number(db.prepare('SELECT count(*) n FROM categories').get()!.n) >= MAX_CLASSES) throw new DatasetError('分组已达上限。');
      db.prepare('INSERT INTO categories(name,exclusive,position) SELECT ?,?,coalesce(max(position),0)+1 FROM categories').run(name, +change.exclusive);
    }
    if (change.region !== undefined) {
      const r = change.region;
      const value = r ? JSON.stringify({ x: r.x, y: r.y, width: r.width, height: r.height }) : null;
      db.prepare('UPDATE categories SET region=? WHERE name=?').run(value, name);
    }
    validateExclusive(db, name);
    return 'policy';
  }
  const { category, threshold } = change;
  if (category && !db.prepare('SELECT 1 FROM categories WHERE name=?').get(category)) throw new DatasetError('请先创建分组。');
  if (db.prepare('SELECT 1 FROM labels WHERE category=? AND coalesce(title,name)=? AND name<>?')
    .get(category, name, previous ?? '')) throw new DatasetError('该分组已有同名标签。');
  if (!previous) {
    if (Number(db.prepare('SELECT count(*) n FROM labels').get()!.n) >= MAX_CLASSES) throw new DatasetError('标签已达上限。');
    const key = allocateKey(db, name);
    db.prepare(`INSERT INTO labels(name,title,category,threshold,saved,position)
      SELECT ?,?,?,?,1,coalesce(max(position),0)+1 FROM labels`).run(key, key === name ? null : name, category, threshold);
    return 'order';
  }
  const before = db.prepare('SELECT count,threshold,category,coalesce(title,name) AS title FROM labels WHERE name=?').get(previous);
  if (!before) throw new DatasetError('原标签已不存在。');
  const key = name === before.title ? previous : allocateKey(db, name);
  db.prepare('UPDATE labels SET name=?,title=?,category=?,threshold=?,saved=1 WHERE name=?')
    .run(key, key === name ? null : name, category, threshold, previous);
  if (category !== before.category) validateExclusive(db, category);
  if (previous !== key && before.count) {
    // membership 已由外键级联更名。按边界替换，避免把「地图」误改到「大地图」。
    db.prepare(`UPDATE samples SET label=trim(replace(char(10)||label||char(10),
      char(10)||?||char(10),char(10)||?||char(10)),char(10))
      WHERE seq IN (SELECT seq FROM membership WHERE name=?)`).run(previous, key, key);
    db.prepare('UPDATE moments SET name=? WHERE name=?').run(key, previous);
    db.prepare(`UPDATE moments SET name=substr(name,1,instr(name,char(9)))||?
      WHERE instr(name,char(9))>0 AND substr(name,instr(name,char(9))+1)=?`).run(key, previous);
    return 'model';
  }
  return before.category !== category || before.threshold !== threshold ? 'policy' : 'order';
}
