import { describe, expect, it } from 'vitest';
import { Health } from '../src/entities/Health';
import { explosionDamage, segmentCircleT } from '../src/systems/combat';
import { SpiritMeter } from '../src/systems/SpiritMeter';

describe('segmentCircleT', () => {
  it('finds the first contact along the segment', () => {
    expect(segmentCircleT({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 5, z: 0 }, 1)).toBeCloseTo(0.4);
  });

  it('returns 0 when the segment starts inside the circle', () => {
    expect(segmentCircleT({ x: 5, z: 0 }, { x: 10, z: 0 }, { x: 5, z: 0 }, 1)).toBe(0);
  });

  it('misses circles off to the side, behind, or beyond the end', () => {
    expect(segmentCircleT({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: 5, z: 2 }, 1)).toBeNull();
    expect(segmentCircleT({ x: 0, z: 0 }, { x: 10, z: 0 }, { x: -5, z: 0 }, 1)).toBeNull();
    expect(segmentCircleT({ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 5, z: 0 }, 1)).toBeNull();
  });

  it('handles a zero-length segment', () => {
    expect(segmentCircleT({ x: 0, z: 0 }, { x: 0, z: 0 }, { x: 5, z: 0 }, 1)).toBeNull();
  });
});

describe('explosionDamage', () => {
  it('is full at the center, half at the rim, and zero beyond', () => {
    expect(explosionDamage(0, 2, 10)).toBe(10);
    expect(explosionDamage(1, 2, 10)).toBe(7.5);
    expect(explosionDamage(2, 2, 10)).toBe(0);
    expect(explosionDamage(5, 2, 10)).toBe(0);
  });

  it('treats a body overlapping the center as a center hit', () => {
    expect(explosionDamage(-0.3, 2, 10)).toBe(10);
  });
});

describe('Health', () => {
  it('never drops below zero and reports actual damage', () => {
    const h = new Health(50);
    expect(h.damage(30)).toBe(30);
    expect(h.damage(30)).toBe(20);
    expect(h.current).toBe(0);
    expect(h.dead).toBe(true);
  });

  it('never heals above max and ignores negative amounts', () => {
    const h = new Health(50);
    h.damage(10);
    expect(h.heal(25)).toBe(10);
    expect(h.current).toBe(50);
    expect(h.heal(-5)).toBe(0);
    expect(h.damage(-5)).toBe(0);
  });
});

describe('SpiritMeter', () => {
  it('caps at the maximum and can only be spent when full', () => {
    const m = new SpiritMeter();
    m.add(60);
    expect(m.spend()).toBe(false);
    m.add(60);
    expect(m.value).toBe(SpiritMeter.MAX);
    expect(m.full).toBe(true);
    expect(m.spend()).toBe(true);
    expect(m.value).toBe(0);
  });
});
