export interface TimingSummary {
  count: number;
  p50: number;
  p95: number;
  max: number;
}

/** Timings in milliseconds with percentile summaries, for the performance checks. */
export class TimingSeries {
  private readonly values: number[] = [];

  /** Stops recording past `cap` values (about half an hour of frames at the default). */
  constructor(private readonly cap = 100_000) {}

  get count(): number {
    return this.values.length;
  }

  add(ms: number): void {
    if (this.values.length < this.cap) this.values.push(ms);
  }

  /** How many values from index `from` on are above `ms`. */
  countAbove(ms: number, from = 0): number {
    let count = 0;
    for (let i = from; i < this.values.length; i++) if (this.values[i]! > ms) count++;
    return count;
  }

  /** Percentiles of the values recorded from index `from` on. */
  summary(from = 0): TimingSummary {
    const sorted = this.values.slice(from).sort((a, b) => a - b);
    const last = sorted.length - 1;
    if (last < 0) return { count: 0, p50: 0, p95: 0, max: 0 };
    const at = (q: number): number => sorted[Math.min(last, Math.floor(q * sorted.length))]!;
    return { count: sorted.length, p50: at(0.5), p95: at(0.95), max: sorted[last]! };
  }
}
