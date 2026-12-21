import { describe, expect, it } from 'vitest';
import {
  boxAt,
  circleOverlapsBox,
  hasLineOfSight,
  moveCircle,
  raycastBoxes,
  resolveCircle,
} from '../src/world/collision';

describe('resolveCircle', () => {
  const wall = boxAt(5, 0, 2, 10); // x 4..6, z -5..5

  it('pushes a circle out through the face it overlaps', () => {
    const p = resolveCircle({ x: 3.8, z: 0 }, 0.5, [wall]);
    expect(p.x).toBeCloseTo(3.5, 5);
    expect(p.z).toBeCloseTo(0, 9);
  });

  it('leaves a circle that only touches the box alone', () => {
    expect(resolveCircle({ x: 3.5, z: 0 }, 0.5, [wall])).toEqual({ x: 3.5, z: 0 });
  });

  it('pushes a circle whose center is inside the box out of the nearest face', () => {
    const p = resolveCircle({ x: 5.8, z: 1 }, 0.5, [wall]);
    expect(p.x).toBeCloseTo(6.5, 5);
  });

  it('pushes diagonally off a corner', () => {
    const p = resolveCircle({ x: 3.8, z: -5.2 }, 0.5, [wall]);
    const dx = p.x - 4;
    const dz = p.z - -5;
    expect(Math.hypot(dx, dz)).toBeCloseTo(0.5, 5);
    expect(dx).toBeLessThan(0);
    expect(dz).toBeLessThan(0);
  });

  it('settles between two boxes that form an inside corner', () => {
    const a = boxAt(0, -1, 4, 2); // z -2..0
    const b = boxAt(-3, 2, 2, 8); // x -4..-2
    const p = resolveCircle({ x: -1.8, z: 0.2 }, 0.5, [a, b]);
    expect(circleOverlapsBox(p, 0.5 - 1e-4, a)).toBe(false);
    expect(circleOverlapsBox(p, 0.5 - 1e-4, b)).toBe(false);
  });
});

describe('moveCircle', () => {
  const wall = boxAt(5, 0, 2, 10);

  it('slides along a wall instead of stopping dead', () => {
    const p = moveCircle({ x: 3.5, z: 0 }, { x: 1, z: 1 }, 0.5, [wall]);
    expect(p.x).toBeCloseTo(3.5, 5);
    expect(p.z).toBeCloseTo(1, 5);
  });

  it('does not tunnel through a thin wall at dash speed', () => {
    const thin = boxAt(2, 0, 0.2, 10);
    const p = moveCircle({ x: 0, z: 0 }, { x: 5, z: 0 }, 0.45, [thin]);
    expect(p.x).toBeLessThanOrEqual(1.9 - 0.45 + 1e-5);
  });

  it('moves freely with nothing in the way', () => {
    const p = moveCircle({ x: 0, z: 0 }, { x: 2, z: -3 }, 0.5, []);
    expect(p.x).toBeCloseTo(2, 9);
    expect(p.z).toBeCloseTo(-3, 9);
  });
});

describe('raycastBoxes', () => {
  const near = boxAt(5, 0, 2, 2); // x 4..6
  const far = boxAt(10, 0, 2, 2); // x 9..11

  it('returns the nearest hit with its face normal', () => {
    const hit = raycastBoxes({ x: 0, z: 0 }, { x: 20, z: 0 }, [far, near]);
    expect(hit).not.toBeNull();
    expect(hit!.box).toBe(near);
    expect(hit!.t).toBeCloseTo(4 / 20);
    expect(hit!.point.x).toBeCloseTo(4);
    expect(hit!.normal).toEqual({ x: -1, z: 0 });
  });

  it('reports the correct normal when travelling in the negative direction', () => {
    const hit = raycastBoxes({ x: 0, z: 10 }, { x: 0, z: -10 }, [boxAt(0, 0, 2, 2)]);
    expect(hit!.normal).toEqual({ x: 0, z: 1 });
    expect(hit!.point.z).toBeCloseTo(1);
  });

  it('misses boxes that are off the segment, behind it, or beyond its end', () => {
    expect(raycastBoxes({ x: 0, z: 5 }, { x: 20, z: 5 }, [near])).toBeNull();
    expect(raycastBoxes({ x: 0, z: 0 }, { x: -20, z: 0 }, [near])).toBeNull();
    expect(raycastBoxes({ x: 0, z: 0 }, { x: 3, z: 0 }, [near])).toBeNull();
  });

  it('reports t = 0 when the segment starts inside a box', () => {
    const hit = raycastBoxes({ x: 5, z: 0 }, { x: 20, z: 0 }, [near]);
    expect(hit!.t).toBe(0);
  });

  it('respects the filter', () => {
    const fence = boxAt(5, 0, 0.2, 10, false);
    expect(raycastBoxes({ x: 0, z: 0 }, { x: 10, z: 0 }, [fence], (b) => b.blocksShots)).toBeNull();
  });
});

describe('hasLineOfSight', () => {
  it('is blocked by walls but not by fences', () => {
    const wall = boxAt(5, 0, 1, 4);
    const fence = boxAt(5, 0, 0.2, 4, false);
    expect(hasLineOfSight({ x: 0, z: 0 }, { x: 10, z: 0 }, [wall])).toBe(false);
    expect(hasLineOfSight({ x: 0, z: 0 }, { x: 10, z: 0 }, [fence])).toBe(true);
    expect(hasLineOfSight({ x: 0, z: 5 }, { x: 10, z: 5 }, [wall])).toBe(true);
  });
});
