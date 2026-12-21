import { describe, expect, it } from 'vitest';
import { angleOf, clamp, clampLength, damp, fromAngle, length, normalize, rotate } from '../src/core/math';

describe('vector math', () => {
  it('normalize returns a unit vector, or zero for a zero vector', () => {
    expect(length(normalize({ x: 3, z: 4 }))).toBeCloseTo(1);
    expect(normalize({ x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
  });

  it('clampLength only shortens long vectors', () => {
    expect(length(clampLength({ x: 6, z: 8 }, 5))).toBeCloseTo(5);
    expect(clampLength({ x: 1, z: 1 }, 5)).toEqual({ x: 1, z: 1 });
  });

  it('angleOf matches Three.js rotation.y (+Z is 0, +X is +90°)', () => {
    expect(angleOf({ x: 0, z: 1 })).toBeCloseTo(0);
    expect(angleOf({ x: 1, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(angleOf({ x: 0, z: -1 })).toBeCloseTo(Math.PI);
  });

  it('fromAngle inverts angleOf', () => {
    for (const a of [-2.5, -1, 0, 0.7, 2, 3]) {
      expect(angleOf(fromAngle(a))).toBeCloseTo(a);
    }
  });

  it('rotate turns a vector by the given heading change', () => {
    const v = fromAngle(0.4);
    const r = rotate(v, 0.9);
    expect(angleOf(r)).toBeCloseTo(1.3);
    expect(length(r)).toBeCloseTo(1);
  });

  it('clamp bounds a value', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });

  it('damp is frame-rate independent', () => {
    // Two half steps must land where one full step lands.
    const full = damp(5, 0.1);
    const half = damp(5, 0.05);
    const afterTwoHalves = 1 - (1 - half) * (1 - half);
    expect(afterTwoHalves).toBeCloseTo(full);
  });
});
