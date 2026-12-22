import { describe, expect, it } from 'vitest';
import { TimingSeries } from '../src/core/TimingSeries';

describe('TimingSeries', () => {
  it('summarizes nothing as zeros', () => {
    expect(new TimingSeries().summary()).toEqual({ count: 0, p50: 0, p95: 0, max: 0 });
  });

  it('reports the median, the 95th percentile and the worst value', () => {
    const series = new TimingSeries();
    for (let ms = 100; ms >= 1; ms--) series.add(ms);
    expect(series.summary()).toEqual({ count: 100, p50: 51, p95: 96, max: 100 });
  });

  it('can leave out the values recorded before a point', () => {
    const series = new TimingSeries();
    for (const ms of [50, 50, 1, 2, 3]) series.add(ms);
    expect(series.summary(2)).toEqual({ count: 3, p50: 2, p95: 3, max: 3 });
  });

  it('counts the values above a threshold', () => {
    const series = new TimingSeries();
    for (const ms of [30, 16.7, 16.7, 33.3, 17.1]) series.add(ms);
    expect(series.countAbove(25)).toBe(2);
    expect(series.countAbove(25, 1)).toBe(1);
  });

  it('stops growing at its cap', () => {
    const series = new TimingSeries(3);
    for (let i = 0; i < 10; i++) series.add(i);
    expect(series.count).toBe(3);
  });
});
