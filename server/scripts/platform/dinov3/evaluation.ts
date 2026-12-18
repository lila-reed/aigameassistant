import { setImmediate } from 'node:timers/promises';
import { accumulate, decide, fitClassifier, leaveOneOut, scoreVector, scoped,
  type Classifier, type Statistics } from './classifier.js';
import { rulesFor, keyOf, featurePlan } from './catalog.js';
import type { Dataset } from './dataset.js';
import { Metrics, type LabelMetrics, type MetricsSummary } from './metrics.js';

export type Review = { seq: number; predicted: string[] };
export type Report = Omit<MetricsSummary, 'perLabel'> & {
  method: 'centroid' | 'linear';
  multi: boolean;
  perLabel: (LabelMetrics & { name: string; training: number; category: string; threshold: number | null })[];
  mode: 'validation' | 'leaveOut' | 'holdout';
  trainCount: number;
  candidates: number;
  reviewed: number;
  reused: number;
  rebuilt: boolean;
  defaultThreshold: number;
  fallbackLabels: string[];
};
export type Progress = {
  stage: 'features' | 'rebuild' | 'evaluation';
  done: number; total: number; cached: number; cancelled: boolean;
};

export async function rebuildStatistics(dataset: Dataset, progress: Progress) {
  progress.stage = 'rebuild';
  progress.total = dataset.summary().total - dataset.summary().validation;
  progress.done = 0;
  const stats: Statistics = new Map();
  let seq = 0;
  while (!progress.cancelled) {
    const rows = dataset.scan(false, seq, 256);
    if (!rows.length) break;
    for (const row of rows) {
      const names = row.label.split('\n');
      for (const [area, vector] of dataset.vectors(row)) accumulate(stats, names, vector, 1, area);
      seq = row.seq;
    }
    progress.done += rows.length;
    await setImmediate();
  }
  return stats;
}

export async function evaluate(dataset: Dataset, model: Classifier, stats: Statistics,
  progress: Progress, rebuilt: boolean, defaultThreshold: number) {
  const catalog = dataset.catalog();
  const plan = featurePlan(catalog);
  const areas = new Set(plan.values());
  const rules = rulesFor(catalog);
  const labels = new Map(catalog.labels.filter(row => row.count).map(row => [keyOf(row), row]));
  const metrics = new Metrics([...labels.keys()]);
  const { total, validation, multi } = dataset.summary();
  const trainCount = total - validation;
  const reviews: Review[] = [];
  const mode = validation ? 'validation' : model.method === 'linear' ? 'holdout' : 'leaveOut';
  // 自动评估的开销有上限。用户明确划分的独立验证集始终完整评估。
  const limit = Math.min(4096, Math.floor(1_000_000 / model.centers.length));
  const candidates = validation || Math.min(limit, mode === 'holdout' ? Math.max(1, Math.floor(trainCount / 5)) : trainCount);
  progress.stage = 'evaluation';
  progress.done = 0;
  progress.total = candidates;
  const held = new Set<number>();
  let scoring = model;
  const subset = validation ? [] : dataset.subset(candidates);
  if (mode === 'holdout') {
    // 仅用于验证的副本。减掉每张保留图的正例、负例和二阶矩，再单独拟合。
    const partial = structuredClone(stats);
    let multiCount = multi;
    for (const item of subset) {
      const names = item.label.split('\n');
      if (names.some(label => partial.get(scoped(plan.get(label)!, label))!.count < 2)) continue;
      held.add(item.seq);
      if (names.length > 1) multiCount--;
      for (const [area, vector] of dataset.vectors(item, areas)) accumulate(partial, names, vector, -1, area);
    }
    scoring = fitClassifier(partial, 'linear', multiCount > 0 || areas.size > 1, plan);
  }

  let seq = 0;
  let lastYield = performance.now();
  while (!progress.cancelled && progress.done < candidates) {
    const rows = validation ? dataset.scan(true, seq, 128) : subset;
    if (!rows.length) break;
    for (const row of rows) {
      seq = row.seq;
      progress.done++;
      if (performance.now() - lastYield > 12) {
        await setImmediate();
        if (progress.cancelled) break;
        lastYield = performance.now();
      }
      if (mode === 'holdout' && !held.has(seq)) continue;
      const actual = row.label.split('\n');
      const unit = dataset.vectors(row, areas);
      const excluded = mode === 'leaveOut' ? leaveOneOut(stats, actual, unit, plan) : undefined;
      if (excluded === null) continue;
      const scores = scoreVector(scoring, unit, excluded);
      const allowMultiple = mode === 'leaveOut' ? areas.size > 1 || multi > Number(actual.length > 1) : Boolean(scoring.multi);
      const predicted = decide(scores, allowMultiple, rules, defaultThreshold);
      metrics.add(actual, predicted);
      if (reviews.length < 2000 && (actual.length !== predicted.length || actual.some(label => !predicted.includes(label)))) {
        reviews.push({ seq, predicted });
      }
    }
    if (!validation) break;
  }

  const summary = metrics.summary();
  model.accuracy = mode === 'leaveOut' && !model.multi ? summary.exactRate : null;
  const report: Report = {
    ...summary, method: model.method ?? 'centroid', multi: Boolean(model.multi),
    perLabel: summary.perLabel.map(row => {
      const { count, validation, category, threshold, name } = labels.get(row.label)!;
      return { ...row, name, category, threshold, training: count - validation };
    }),
    mode, trainCount, candidates, reviewed: reviews.length, reused: progress.cached, rebuilt, defaultThreshold,
    fallbackLabels: model.method === 'linear' ? model.centers.filter(h => h.bias === undefined).map(h => h.label) : [],
  };
  return { report, reviews };
}
