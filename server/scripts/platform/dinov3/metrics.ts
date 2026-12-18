export interface LabelMetrics {
  label: string;
  tp: number;
  fp: number;
  fn: number;
  support: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}

export interface MetricsSummary {
  total: number;
  exact: number;
  exactRate: number | null;
  micro: { precision: number | null; recall: number | null; f1: number | null };
  macroF1: number | null;
  perLabel: LabelMetrics[];
}

function ratio(numerator: number, denominator: number): number | null {
  return denominator === 0 ? null : numerator / denominator;
}

export class Metrics {
  private readonly labels: string[];
  private readonly counts = new Map<string, { tp: number; fp: number; fn: number }>();
  private total = 0;
  private exact = 0;

  constructor(labels: string[]) {
    if (new Set(labels).size !== labels.length) throw new Error('评估标签不能重复');
    this.labels = [...labels];
    for (const label of labels) this.counts.set(label, { tp: 0, fp: 0, fn: 0 });
  }

  add(actual: string[], predicted: string[]): void {
    const actualSet = new Set(actual);
    const predictedSet = new Set(predicted);
    for (const label of actualSet) if (!this.counts.has(label)) throw new Error(`未知评估标签 ${label}`);
    for (const label of predictedSet) if (!this.counts.has(label)) throw new Error(`未知评估标签 ${label}`);
    this.total++;
    let matches = actualSet.size === predictedSet.size;
    for (const label of actualSet) {
      const count = this.counts.get(label)!;
      if (predictedSet.has(label)) count.tp++;
      else { count.fn++; matches = false; }
    }
    for (const label of predictedSet) {
      if (!actualSet.has(label)) this.counts.get(label)!.fp++;
    }
    if (matches) this.exact++;
  }

  summary(): MetricsSummary {
    let tp = 0, fp = 0, fn = 0;
    const perLabel = this.labels.map(label => {
      const count = this.counts.get(label)!;
      tp += count.tp; fp += count.fp; fn += count.fn;
      const precision = ratio(count.tp, count.tp + count.fp);
      const recall = ratio(count.tp, count.fn + count.tp);
      const f1 = ratio(2 * count.tp, 2 * count.tp + count.fp + count.fn);
      return { label, ...count, support: count.tp + count.fn, precision, recall, f1 };
    });
    const supported = perLabel.filter(item => item.support > 0 && item.f1 !== null);
    return {
      total: this.total,
      exact: this.exact,
      exactRate: ratio(this.exact, this.total),
      micro: {
        precision: ratio(tp, tp + fp),
        recall: ratio(tp, tp + fn),
        f1: ratio(2 * tp, 2 * tp + fp + fn),
      },
      macroF1: supported.length ? supported.reduce((sum, item) => sum + item.f1!, 0) / supported.length : null,
      perLabel,
    };
  }
}
