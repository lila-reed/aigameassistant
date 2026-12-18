import { unitVector } from './vector.js';

export const MAX_SAMPLES = 100_000;
export const MAX_CLASSES = 1024;
export const MAX_BATCH = 1000;

export type Method = 'centroid' | 'linear';
export type FeatureSample = { label: string; feature: number[] };
type Head = FeatureSample & { bias?: number; area?: string };
export type FeaturePlan = Map<string, string>;
export type Vectors = Map<string, Float64Array>;
export const scoped = (area: string, name: string) => area ? area + '\t' + name : name;
export type Classifier = {
  method?: Method;
  defaultThreshold?: number;
  centers: Head[];
  multi?: boolean;
  accuracy: number | null;
  mistakes?: { index: number; predicted: string }[];
};
export type Score = { label: string; similarity: number };
export type Rule = { threshold: number | null; exclusive: string | null };
export type Rules = Map<string, Rule>;

// 全局均值和逐维二阶矩只计算一次。空串和换行均不是合法标签。
export const TOTAL = '';
export const SQUARES = '\n';
export type Sum = { count: number; values: Float64Array };
export type Statistics = Map<string, Sum>;

/** 每个样本对全局统计只贡献一次，对其所属的每个标签各贡献一次。 */
export function accumulate(stats: Statistics, labels: string[], unit: Float64Array, sign: 1 | -1, area = '') {
  for (const key of [TOTAL, SQUARES, ...labels]) {
    const id = scoped(area, key);
    let sum = stats.get(id);
    if (!sum) {
      sum = { count: 0, values: new Float64Array(unit.length) };
      stats.set(id, sum);
    }
    if (sum.values.length !== unit.length || sum.count + sign < 0) throw new Error('训练统计不一致');
    sum.count += sign;
    if (sum.count === 0) sum.values.fill(0);
    else if (key === SQUARES) {
      for (let i = 0; i < unit.length; i++) sum.values[i] += sign * unit[i] * unit[i];
    } else {
      for (let i = 0; i < unit.length; i++) sum.values[i] += sign * unit[i];
    }
  }
}

function dot(a: ArrayLike<number>, b: ArrayLike<number>) {
  if (a.length !== b.length) throw new Error('特征维度不匹配');
  let value = 0;
  for (let i = 0; i < a.length; i++) value += a[i] * b[i];
  return value;
}

/**
 * 一对其余的线性判别。用正负两组的组内方差估计对角协方差，
 * 向各向同性方差收缩，防止小样本和近乎恒定的特征支配结果。
 */
function discriminant(label: string, positive: Sum, all: Sum, squares: Sum): Head {
  const p = positive.count;
  const n = all.count - p;
  // 标签覆盖全部训练样本时无法估计负例，显式退回该标签的余弦中心。
  if (!n) return { label, feature: Array.from(unitVector(positive.values)) };
  const dimension = all.values.length;
  const weights = new Array<number>(dimension);
  let separation = 0;
  let bias = 0;
  for (let i = 0; i < dimension; i++) {
    const a = positive.values[i] / p;
    const b = (all.values[i] - positive.values[i]) / n;
    const variance = Math.max(0, squares.values[i] - p * a * a - n * b * b) / Math.max(1, p + n - 2);
    const weight = (a - b) / (0.5 * variance + 0.5 / dimension);
    weights[i] = weight;
    bias -= 0.5 * (a + b) * weight;
    separation += (a - b) * weight;
  }
  // 让两组均值处的分数接近 0.1 / 0.9，限制几乎重合时的斜率。分数不是概率。
  const scale = 2 * Math.log(9) / Math.max(separation, 1);
  return { label, feature: weights.map(value => value * scale), bias: bias * scale };
}

export function fitClassifier(stats: Statistics, method: Method, multi: boolean, plan?: FeaturePlan): Classifier {
  const centers: Head[] = [];
  const keys = plan?.keys() ?? stats.keys();
  for (const label of keys) {
    if (!label || label === SQUARES || label.includes('\t')) continue;
    const area = plan?.get(label) ?? '';
    const group = stats.get(scoped(area, label));
    if (!group?.count) continue;
    const head = method === 'linear'
      ? discriminant(label, group, stats.get(scoped(area, TOTAL))!, stats.get(scoped(area, SQUARES))!)
      : { label, feature: Array.from(unitVector(group.values)) };
    centers.push(area ? { ...head, area } : head);
  }
  if (centers.length < 2 || centers.length > MAX_CLASSES) throw new Error('训练标签数量无效');
  return { method, multi, centers, accuracy: null };
}

function compare(a: Score, b: Score) {
  return b.similarity - a.similarity || a.label.localeCompare(b.label);
}

/** 评估可复用已校验的分类器，无需逐帧复制、归一化及排序全部权重。 */
export function scoreVector(model: Classifier, query: Float64Array | Vectors, excluded?: Map<string, Float64Array>): Score[] {
  return model.centers.map(({ label, feature, bias, area }) => {
    const vector = query instanceof Map ? query.get(area ?? '')! : query;
    const value = dot(excluded?.get(label) ?? feature, vector);
    const similarity = bias === undefined ? Math.max(-1, Math.min(1, value)) : 1 / (1 + Math.exp(-value - bias));
    if (!Number.isFinite(similarity)) throw new Error('分类器分数无效');
    return { label, similarity };
  });
}

export function classify(model: Classifier, feature: number[] | Vectors) {
  if (!Array.isArray(model?.centers) || model.centers.length < 2 || model.centers.length > MAX_CLASSES) {
    throw new Error('分类器无效');
  }
  return scoreVector(model, feature instanceof Map ? feature : unitVector(feature)).sort(compare);
}

/** 先按各自阈值拒识，再在单选分组内保留分数最高者。 */
export function decide(scores: Score[], multi: boolean, rules: Rules, fallback: number): string[] {
  const exclusive = new Map<string, Score>();
  const accepted: Score[] = [];
  for (const item of scores) {
    const rule = rules.get(item.label);
    if (item.similarity < (rule?.threshold ?? fallback)) continue;
    const group = multi ? rule?.exclusive : '*';
    if (!group) accepted.push(item);
    else {
      const previous = exclusive.get(group);
      if (!previous || compare(item, previous) < 0) exclusive.set(group, item);
    }
  }
  accepted.push(...exclusive.values());
  return accepted.sort(compare).map(item => item.label);
}

/** 留一时同时去除当前截图对所有正标签的贡献，不能从另一个标签泄漏自身特征。 */
export function leaveOneOut(stats: Statistics, labels: string[], query: Float64Array | Vectors, plan?: FeaturePlan) {
  const excluded = new Map<string, Float64Array>();
  for (const label of labels) {
    const area = plan?.get(label) ?? '';
    const unit = query instanceof Map ? query.get(area)! : query;
    const group = stats.get(scoped(area, label));
    if (!group || group.count < 2) return null;
    excluded.set(label, unitVector(group.values.map((v, i) => v - unit[i])));
  }
  return excluded;
}

/** 小型内存调用与离线回归入口，平台训练通过 SQLite 按增量维护相同的统计量。 */
export function trainClassifier(samples: readonly FeatureSample[]): Classifier {
  if (!Array.isArray(samples) || !samples.length || samples.length > MAX_SAMPLES) throw new Error('样本数量无效');
  const stats: Statistics = new Map();
  let multi = false;
  for (const sample of samples) {
    const names: string[] = sample.label.split('\n');
    if (names.some(name => !name.trim()) || new Set(names).size !== names.length) throw new Error('标签无效');
    multi ||= names.length > 1;
    accumulate(stats, names, unitVector(sample.feature), 1);
  }
  const model = fitClassifier(stats, 'centroid', multi);
  if (multi || [...stats.values()].some(group => group.count < 2)) return model;
  const mistakes = [];
  for (const [index, { label, feature }] of samples.entries()) {
    const unit = unitVector(feature);
    const scores = scoreVector(model, unit, leaveOneOut(stats, [label], unit)!);
    const predicted = scores.sort(compare)[0].label;
    if (predicted !== label) mistakes.push({ index, predicted });
  }
  return { ...model, accuracy: (samples.length - mistakes.length) / samples.length, mistakes };
}
