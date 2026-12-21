import { describe, expect, it } from 'vitest';
import { distance } from '../src/core/math';
import { type RingWall, constrainToRing, firstRingHit, inGap, segmentHitsRing } from '../src/world/ring';

/** Radius 6 around the origin, gap facing +Z (south), 60° wide. */
function ring(gapAngle = 0): RingWall {
  return { center: { x: 0, z: 0 }, radius: 6, gapAngle, gapHalfWidth: Math.PI / 6 };
}

describe('ring wall', () => {
  it('knows which points are in the gap, leaving room for a body', () => {
    expect(inGap(ring(), { x: 0, z: 6 })).toBe(true);
    expect(inGap(ring(), { x: 0, z: -6 })).toBe(false);
    // 29° off the gap's middle: inside a 30° half-width for a point, but not for a body.
    const edge = { x: 6 * Math.sin(0.506), z: 6 * Math.cos(0.506) };
    expect(inGap(ring(), edge)).toBe(true);
    expect(inGap(ring(), edge, 0.45)).toBe(false);
  });

  it('keeps a body inside when it walks into the wall', () => {
    const p = constrainToRing({ x: 5, z: -1 }, { x: 5.9, z: -1 }, 0.45, ring());
    expect(distance(p, { x: 0, z: 0 })).toBeCloseTo(5.55, 6);
  });

  it('keeps a body outside when it walks into the wall', () => {
    const p = constrainToRing({ x: 0, z: -7.5 }, { x: 0, z: -6.2 }, 0.45, ring());
    expect(p.z).toBeCloseTo(-6.45, 6);
  });

  it('lets a body walk through the gap, both ways', () => {
    expect(constrainToRing({ x: 0, z: 5.6 }, { x: 0, z: 6.1 }, 0.45, ring())).toEqual({ x: 0, z: 6.1 });
    expect(constrainToRing({ x: 0, z: 6.4 }, { x: 0, z: 5.9 }, 0.45, ring())).toEqual({ x: 0, z: 5.9 });
  });

  it('pushes a body standing in the opening to its side when the gap turns away', () => {
    const p = constrainToRing({ x: 0, z: 5.9 }, { x: 0, z: 5.95 }, 0.45, ring(Math.PI / 2));
    expect(p.z).toBeCloseTo(5.55, 6);
  });

  it('stops shots at the wall outside the gap and lets them through the gap', () => {
    const t = segmentHitsRing({ x: 0, z: -10 }, { x: 0, z: -2 }, ring());
    expect(t).toBeCloseTo(0.5, 6);
    expect(segmentHitsRing({ x: 0, z: 10 }, { x: 0, z: 2 }, ring())).toBeNull();
    // From inside out through the far wall.
    expect(segmentHitsRing({ x: 0, z: 0 }, { x: 0, z: -8 }, ring())).toBeCloseTo(0.75, 6);
    // Short hops that never reach the wall.
    expect(segmentHitsRing({ x: 0, z: 0 }, { x: 1, z: 0 }, ring())).toBeNull();
    expect(segmentHitsRing({ x: 0, z: -9 }, { x: 0, z: -8 }, ring())).toBeNull();
  });

  it('finds the nearest crossing among several rings', () => {
    const inner: RingWall = { ...ring(Math.PI), radius: 3 };
    expect(firstRingHit({ x: 0, z: -10 }, { x: 0, z: 0 }, [inner, ring()])).toBeCloseTo(0.4, 6);
    expect(firstRingHit({ x: 0, z: -10 }, { x: 0, z: 0 }, [])).toBeNull();
  });
});
