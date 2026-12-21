import { type Vec2, add, angleDifference, angleOf, distance, lerpVec, scale, sub } from '../core/math';

/**
 * A circular wall with one opening: the Iron Dome's energy shell. Santa and
 * shots cross it only through the gap, which can turn.
 */
export interface RingWall {
  readonly center: Vec2;
  readonly radius: number;
  /** Heading (see angleOf) from the center to the middle of the gap. */
  gapAngle: number;
  /** Half the gap's angular width, in radians. */
  readonly gapHalfWidth: number;
}

/** True if a body of `bodyRadius` centered at `p` fits inside the gap's angular span. */
export function inGap(ring: RingWall, p: Vec2, bodyRadius = 0): boolean {
  const margin = Math.asin(Math.min(1, bodyRadius / ring.radius));
  const angle = angleOf(sub(p, ring.center));
  return Math.abs(angleDifference(ring.gapAngle, angle)) <= ring.gapHalfWidth - margin;
}

/**
 * Keeps a body that was at `prev` on its own side of the wall unless it is
 * passing through the gap. Returns where the body may be instead of `next`.
 */
export function constrainToRing(prev: Vec2, next: Vec2, bodyRadius: number, ring: RingWall): Vec2 {
  const wasInside = distance(prev, ring.center) < ring.radius;
  const limit = wasInside ? ring.radius - bodyRadius : ring.radius + bodyRadius;
  const d = distance(next, ring.center);
  if (wasInside ? d <= limit : d >= limit) return next;
  if (inGap(ring, next, bodyRadius)) return next;
  const offset = sub(next, ring.center);
  const dir = d > 1e-9 ? scale(offset, 1 / d) : { x: 0, z: 1 };
  return add(ring.center, scale(dir, limit));
}

/**
 * First point (as a fraction 0–1 along a → b) where the segment crosses the
 * wall outside the gap, or null if it does not.
 */
export function segmentHitsRing(a: Vec2, b: Vec2, ring: RingWall): number | null {
  const d = sub(b, a);
  const f = sub(a, ring.center);
  const qa = d.x * d.x + d.z * d.z;
  if (qa < 1e-12) return null;
  const qb = 2 * (f.x * d.x + f.z * d.z);
  const qc = f.x * f.x + f.z * f.z - ring.radius * ring.radius;
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return null;
  const root = Math.sqrt(disc);
  for (const t of [(-qb - root) / (2 * qa), (-qb + root) / (2 * qa)]) {
    if (t >= 0 && t <= 1 && !inGap(ring, lerpVec(a, b, t))) return t;
  }
  return null;
}

/** The first wall crossing among several rings, as a fraction along a → b, or null. */
export function firstRingHit(a: Vec2, b: Vec2, rings: readonly RingWall[]): number | null {
  let best: number | null = null;
  for (const ring of rings) {
    const t = segmentHitsRing(a, b, ring);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}
