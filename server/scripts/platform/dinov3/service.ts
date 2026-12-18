import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { Gallery } from './gallery.js';
import { unitVector } from './vector.js';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { DATA_ROOT } from '../../../lilanode/server/scripts/utility/data_paths.js';
import { classify, decide, fitClassifier, scoped, MAX_BATCH, MAX_CLASSES, MAX_SAMPLES, type Method } from './classifier.js';
import { Dataset, DatasetError, ENCODER_INFO, type BatchOperation, type Filter } from './dataset.js';
import { rulesFor, keyOf, featurePlan, type CatalogChange } from './catalog.js';
import { evaluate, rebuildStatistics, type Progress } from './evaluation.js';
import { python, PythonEncoder, type Encoder, type Region } from './encoder.js';

type Phase = 'stopped' | 'starting' | 'ready' | 'training' | 'stopping' | 'error';

export class DinoConflict extends Error {}

class Runtime {
  gallery?: Gallery;
  datasets = new Map<number, Dataset>();
  phase: Phase = 'stopped';
  progress: Progress | null = null;
  trainingProfile?: number;
  error: string | null = null;
  task?: Promise<void>;
  busy = false;
}

const regionFor = (area: string): Region | undefined => area ? JSON.parse(area) : undefined;

/** 请求显式指定分类器。不同页面独立选库，共享同一进程、编码器和训练锁。 */
export class DinoService {
  constructor(
    private readonly directory = join(DATA_ROOT, 'aigameassistant/dinov3'),
    private readonly encoder: Encoder = new PythonEncoder(),
    private readonly runtime = new Runtime(),
    readonly profileId = 1,
  ) {}

  private get gallery() {
    return this.runtime.gallery ??= new Gallery(this.directory);
  }

  private get dataset() {
    const { datasets, trainingProfile } = this.runtime;
    const id = this.profileId;
    let dataset = datasets.get(id);
    if (!dataset) {
      const file = join(this.directory, id === 1 ? 'dataset.sqlite' : 'classifier-' + id + '.sqlite');
      dataset = new Dataset(file, this.gallery.file, id);
      if (datasets.size >= 5) {
        const oldest = [...datasets.keys()].find(key => key !== trainingProfile)!;
        datasets.get(oldest)!.close();
        datasets.delete(oldest);
      }
    }
    datasets.delete(id);
    datasets.set(id, dataset);
    return dataset;
  }

  forProfile(id: number) {
    if (id === this.profileId) return this;
    this.gallery.profile(id);
    return new DinoService(this.directory, this.encoder, this.runtime, id);
  }

  profiles() { return this.gallery.profiles(); }

  createProfile(name: string) {
    void this.dataset; // 先迁移默认库的原图，使新分类器可直接使用。
    return this.gallery.create(name);
  }

  renameProfile(name: string) { this.gallery.rename(this.profileId, name); }
  photos(offset: number, limit: number, unused: boolean) { return this.dataset.gallery().page(offset, limit, unused); }
  photo(id: string) { return this.dataset.gallery().image(id); }
  removePhotos(ids: string[]) { this.dataset.removePhotos(ids); }

  assign(ids: string[], label: string, validation = false, revision?: number) {
    this.editable();
    return this.dataset.assign(ids, label, validation, revision);
  }

  status(brief = false) {
    if (this.runtime.phase === 'ready' && !this.encoder.running) {
      this.runtime.phase = 'error';
      this.runtime.error = 'DINOv3 进程已退出，请重新启动。';
    }
    const trained = this.dataset.trained();
    const hasReport = Boolean(trained && this.dataset.hasReport());
    return {
      windows: process.platform === 'win32', installed: this.encoder.installed, phase: this.runtime.phase, error: this.runtime.error,
      profile: this.gallery.profile(this.profileId), profiles: this.gallery.profiles(), trainingProfile: this.runtime.trainingProfile,
      ...this.dataset.summary(), ...this.dataset.featureSummary(), maxSamples: MAX_SAMPLES, maxClasses: MAX_CLASSES, maxBatch: MAX_BATCH,
      // 保留小型客户端兼容入口，页面轮询只取摘要，标签和样本页按修订号刷新。
      customLabels: brief ? [] : this.dataset.customLabels(),
      samples: brief ? [] : this.dataset.page({ limit: 24, offset: 0 }).samples,
      progress: this.runtime.progress,
      trained: trained && {
        method: trained.model.method ?? 'centroid', defaultThreshold: trained.model.defaultThreshold ?? 0.5,
        multi: Boolean(trained.model.multi), trainedAt: trained.trainedAt, durationMs: trained.durationMs,
        accuracy: hasReport ? trained.model.accuracy : null, hasReport,
      },
    };
  }

  catalog() {
    return { ...this.dataset.catalog(), revision: this.dataset.summary().revision };
  }

  page(filter: Filter) { return this.dataset.page(filter); }
  report() { return this.dataset.report(); }

  exportModel() {
    const trained = this.dataset.trained();
    if (!trained) throw new DinoConflict('请先完成训练。');
    const { method = 'centroid', defaultThreshold = 0.5, multi, centers } = trained.model;
    const catalog = this.dataset.catalog();
    const rules = rulesFor(catalog);
    const groups = new Map(catalog.labels.map(row => [keyOf(row), row]));
    return {
      schemaVersion: centers.some(head => head.area || groups.get(head.label)?.key) ? 2 : 1,
      profile: this.gallery.profile(this.profileId), encoder: { ...ENCODER_INFO, dimension: centers[0].feature.length },
      method, defaultThreshold, multi: Boolean(multi), trainedAt: trained.trainedAt,
      heads: centers.map(({ label, feature, bias, area }) => ({
        key: label, label: groups.get(label)!.name, category: groups.get(label)!.category,
        region: regionFor(area ?? '') ?? null, ...rules.get(label), bias, weights: feature,
        method: bias === undefined ? 'centroid' : 'linear',
      })),
    };
  }

  start() {
    if (this.runtime.phase !== 'stopped' && this.runtime.phase !== 'error') throw new DinoConflict('模型已在运行或启动中。');
    if (!this.encoder.installed) throw new DinoConflict('请先在平台目录运行 npm run setup:dinov3。');
    this.runtime.error = null;
    this.runtime.phase = 'starting';
    this.runtime.task = this.load();
  }

  private async load() {
    try {
      await this.encoder.start();
      if (this.runtime.phase === 'starting') this.runtime.phase = 'ready';
    } catch {
      await this.encoder.stop();
      if (this.runtime.phase === 'starting') {
        this.runtime.phase = 'error';
        this.runtime.error = '模型加载失败，请在平台目录运行 npm run setup:dinov3 检查依赖和权重。';
      }
    }
  }

  private available() {
    if (this.runtime.busy || this.runtime.phase === 'training') throw new DinoConflict('模型正在处理其他画面，请稍后重试。');
    if (this.runtime.phase !== 'ready' || !this.encoder.running) throw new DinoConflict('请先启动 DINOv3 并等待模型就绪。');
  }

  image(id: string) {
    return this.dataset.image(id);
  }

  /** 单独限时运行，目标窗口无响应时不影响已加载的模型。 */
  async windowSource(target?: { handle: string; pid: number }) {
    this.available();
    if (process.platform !== 'win32') throw new DinoConflict('进程截图仅支持 Windows，请使用共享窗口。');
    const script = fileURLToPath(new URL('./window_capture.py', import.meta.url));
    this.runtime.busy = true;
    try {
      const args = target ? [target.handle, String(target.pid)] : [];
      const { stdout } = await promisify(execFile)(python, ['-I', '-B', script, ...args], {
        encoding: 'buffer', windowsHide: true, timeout: 5000, maxBuffer: 1536 * 1024,
      });
      if (this.runtime.phase !== 'ready') throw new Error();
      if (!target) return { windows: JSON.parse(stdout.toString('utf8')) };
      if (stdout[0] !== 0xff || stdout[1] !== 0xd8) throw new Error();
      return { image: stdout.toString('base64') };
    } catch {
      throw new DinoConflict(target ? '无法截取此窗口。请恢复窗口、确认进程仍在运行，或改用共享窗口。'
        : '无法读取进程窗口，请检查 Python 运行环境或使用共享窗口。');
    } finally {
      this.runtime.busy = false;
    }
  }

  async add(label: string | null, image: string, validation = false) {
    this.available();
    this.runtime.busy = true;
    try {
      const jpeg = await this.encoder.prepare(image);
      if (this.runtime.phase !== 'ready') throw new DinoConflict('模型已停止，样本未保存。');
      if (label === null) this.dataset.addPhoto(jpeg);
      else this.dataset.add(label, jpeg, validation);
    } finally {
      this.runtime.busy = false;
    }
  }

  private editable() {
    if (this.runtime.busy || this.runtime.progress) throw new DinoConflict('请等待本次处理结束后再编辑样本。');
  }

  setCustomLabel(label: string, saved: boolean) {
    this.editable();
    this.dataset.setCustomLabel(label, saved);
  }

  configure(change: CatalogChange) {
    this.editable();
    this.dataset.configure(change);
  }

  importLabels(names: string[], category: string, threshold: number | null) {
    this.editable();
    return this.dataset.importLabels(names, category, threshold);
  }

  batch(ids: string[], operation: BatchOperation, label?: string, revision?: number) {
    this.editable();
    return this.dataset.batch(ids, operation, label, revision);
  }

  edit(id: string, label: string | null, revision?: number) {
    this.editable();
    if (!this.dataset.edit(id, label, revision)) throw new DinoConflict('样本已不存在，请刷新后重试。');
  }

  train(method: Method = 'centroid', rebuild = false, threshold = 0.5) {
    this.available();
    const meta = this.dataset.summary();
    if (featurePlan(this.dataset.catalog()).size < 2) {
      throw new DinoConflict('请先在训练集中添加至少两种标签的样本。');
    }
    this.runtime.error = null;
    this.runtime.phase = 'training';
    this.runtime.trainingProfile = this.profileId;
    const { cached, featureTotal } = this.dataset.featureSummary();
    this.runtime.progress = { stage: 'features', done: cached, total: featureTotal, cached, cancelled: false };
    this.runtime.task = this.fit(meta.revision, method, rebuild, threshold, this.runtime.progress);
  }

  private async fit(revision: number, method: Method, rebuild: boolean, threshold: number, progress: Progress) {
    const started = performance.now();
    try {
      await setImmediate();
      const plan = featurePlan(this.dataset.catalog());
      const areas = new Set(plan.values());
      const meta = this.dataset.summary();
      for (const area of areas) {
        if (this.dataset.featureCount(area) === meta.total) continue;
        const region = regionFor(area);
        let after = 0;
        while (!progress.cancelled) {
          const page = this.dataset.missingPage(area, after, 16);
          if (!page.length) break;
          const items = [];
          try {
            for (const { id, seq } of page) {
              if (progress.cancelled) return;
              const image = this.dataset.image(id);
              if (!image) throw new DatasetError('训练期间样本已更改，请重新训练。');
              const feature = await this.encoder.feature(image.toString('base64'), region);
              if (progress.cancelled) return;
              items.push({ id, feature });
              after = seq;
              progress.done++;
            }
          } finally {
            if (items.length) this.dataset.cacheMany(items, revision, area);
          }
          await setImmediate();
        }
        if (progress.cancelled) return;
      }
      if (progress.cancelled) return;
      if (this.dataset.summary().revision !== revision || progress.done !== progress.total) {
        throw new DatasetError('训练期间样本已更改，请重新训练。');
      }
      const stats = rebuild ? await rebuildStatistics(this.dataset, progress) : this.dataset.statistics();
      if (progress.cancelled) return;
      if ([...areas].some(area => stats.get(scoped(area, ''))?.count !== meta.total - meta.validation)) throw new DatasetError('训练统计不一致，请选择全量重算。');
      const model = fitClassifier(stats, method, meta.multi > 0 || areas.size > 1, plan);
      model.defaultThreshold = threshold;
      const result = await evaluate(this.dataset, model, stats, progress, rebuild, threshold);
      await setImmediate();
      if (progress.cancelled) return;
      this.dataset.save(model, Math.round(performance.now() - started), revision, {
        ...result, rebuild: rebuild ? stats : undefined,
      });
    } catch (error) {
      if (!progress.cancelled) this.runtime.error = error instanceof DatasetError ? error.message : '训练未完成，请检查样本或重启模型。';
    } finally {
      this.runtime.progress = null;
      this.runtime.trainingProfile = undefined;
      if (this.runtime.phase === 'training') this.runtime.phase = 'ready';
    }
  }

  cancel() {
    if (!this.runtime.progress || this.runtime.trainingProfile !== this.profileId) throw new DinoConflict('没有正在进行的训练。');
    this.runtime.progress.cancelled = true;
  }

  async predict(image: string, threshold?: number) {
    this.available();
    const trained = this.dataset.trained();
    if (!trained) throw new DinoConflict('当前样本尚未训练，请先在训练页完成训练。');
    this.runtime.busy = true;
    const started = performance.now();
    try {
      const vectors = new Map<string, Float64Array>();
      for (const area of new Set(trained.model.centers.map(head => head.area ?? ''))) {
        vectors.set(area, unitVector(await this.encoder.feature(image, regionFor(area))));
      }
      const scores = classify(trained.model, vectors);
      const catalog = this.dataset.catalog();
      const lookup = new Map(catalog.labels.map(row => [keyOf(row), row]));
      const rules = rulesFor(catalog);
      const multi = Boolean(trained.model.multi);
      const keys = decide(scores, multi, rules, threshold ?? trained.model.defaultThreshold ?? 0.5);
      const labels = keys.map(key => lookup.get(key)!.name);
      return {
        multi, keys, labels, label: labels[0] ?? null,
        scores: scores.map(({ label: key, similarity }) => ({
          key, label: lookup.get(key)!.name, category: lookup.get(key)!.category, similarity, ...rules.get(key),
        })),
        elapsedMs: Math.round(performance.now() - started),
      };
    } finally {
      this.runtime.busy = false;
    }
  }

  async stop() {
    if (this.runtime.phase === 'stopped') return;
    this.runtime.phase = 'stopping';
    if (this.runtime.progress) this.runtime.progress.cancelled = true;
    await Promise.all([this.encoder.stop(), this.runtime.task]);
    this.runtime.phase = 'stopped';
    this.runtime.error = null;
  }

  async close() {
    await this.stop();
    for (const dataset of this.runtime.datasets.values()) dataset.close();
    this.runtime.datasets.clear();
    this.runtime.gallery?.close();
    this.runtime.gallery = undefined;
  }
}
