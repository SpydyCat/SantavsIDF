import { type Vec2, add, clamp, length, scale } from '../core/math';

/** An axis-aligned solid on the ground plane. Everything solid in a level is one of these. */
export interface Box {
  minX: number;
  minZ: number;
  maxX: number;
  maxZ: number;
  /** Whether shots and sight lines are stopped. Chain-link fences block movement but not shots. */
  blocksShots: boolean;
}

/** A box from its center and size. */
export function boxAt(centerX: number, centerZ: number, width: number, depth: number, blocksShots = true): Box {
  return {
    minX: centerX - width / 2,
    maxX: centerX + width / 2,
    minZ: centerZ - depth / 2,
    maxZ: centerZ + depth / 2,
    blocksShots,
  };
}

export function closestPointOnBox(p: Vec2, b: Box): Vec2 {
  return { x: clamp(p.x, b.minX, b.maxX), z: clamp(p.z, b.minZ, b.maxZ) };
}

export function circleOverlapsBox(center: Vec2, radius: number, b: Box): boolean {
  const c = closestPointOnBox(center, b);
  const dx = center.x - c.x;
  const dz = center.z - c.z;
  return dx * dx + dz * dz < radius * radius;
}

/** Tiny gap left between a resolved circle and the box it was pushed out of, so it settles instead of re-colliding. */
const SKIN = 1e-6;

/** Pushes a circle out of every box it overlaps and returns the corrected center. */
export function resolveCircle(center: Vec2, radius: number, boxes: readonly Box[]): Vec2 {
  let x = center.x;
  let z = center.z;
  // A few passes settle corners where two boxes push in different directions.
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (const b of boxes) {
      if (x + radius <= b.minX || x - radius >= b.maxX || z + radius <= b.minZ || z - radius >= b.maxZ) continue;
      const cx = clamp(x, b.minX, b.maxX);
      const cz = clamp(z, b.minZ, b.maxZ);
      const dx = x - cx;
      const dz = z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= radius * radius) continue;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        const push = radius - d + SKIN;
        x += (dx / d) * push;
        z += (dz / d) * push;
      } else {
        // Center is inside the box: leave through the nearest face.
        const toLeft = x - b.minX;
        const toRight = b.maxX - x;
        const toTop = z - b.minZ;
        const toBottom = b.maxZ - z;
        const nearest = Math.min(toLeft, toRight, toTop, toBottom);
        if (nearest === toLeft) x = b.minX - radius - SKIN;
        else if (nearest === toRight) x = b.maxX + radius + SKIN;
        else if (nearest === toTop) z = b.minZ - radius - SKIN;
        else z = b.maxZ + radius + SKIN;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return { x, z };
}

/**
 * Moves a circle by `delta`, sliding along walls. Long moves are split into
 * sub-steps no longer than half the radius so fast movers (dashes) cannot
 * tunnel through thin walls.
 */
export function moveCircle(from: Vec2, delta: Vec2, radius: number, boxes: readonly Box[]): Vec2 {
  const steps = Math.max(1, Math.ceil(length(delta) / (radius * 0.5)));
  const stepDelta = scale(delta, 1 / steps);
  let p = from;
  for (let i = 0; i < steps; i++) p = resolveCircle(add(p, stepDelta), radius, boxes);
  return p;
}

export interface RayHit {
  /** Fraction along the segment, 0 at `from` and 1 at `to`. */
  t: number;
  point: Vec2;
  /** Outward face normal of the box at the hit, or zero if the segment started inside it. */
  normal: Vec2;
  box: Box;
}

/** First box hit by the segment `from` → `to`, or null. `filter` can skip boxes (e.g. fences for shots). */
export function raycastBoxes(
  from: Vec2,
  to: Vec2,
  boxes: readonly Box[],
  filter?: (b: Box) => boolean,
): RayHit | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  let best: RayHit | null = null;
  for (const b of boxes) {
    if (filter && !filter(b)) continue;
    const hit = segmentVsBox(from, dx, dz, b);
    if (hit && (best === null || hit.t < best.t)) {
      best = { t: hit.t, point: { x: from.x + dx * hit.t, z: from.z + dz * hit.t }, normal: hit.normal, box: b };
    }
  }
  return best;
}

/** True if nothing that blocks shots lies between the two points. */
export function hasLineOfSight(a: Vec2, b: Vec2, boxes: readonly Box[]): boolean {
  return raycastBoxes(a, b, boxes, (box) => box.blocksShots) === null;
}

/** Slab test of a segment (origin + t·(dx, dz), t in [0, 1]) against one box. */
function segmentVsBox(from: Vec2, dx: number, dz: number, b: Box): { t: number; normal: Vec2 } | null {
  let tEnter = 0;
  let tExit = 1;
  let normal: Vec2 = { x: 0, z: 0 };

  if (Math.abs(dx) < 1e-12) {
    if (from.x < b.minX || from.x > b.maxX) return null;
  } else {
    let t1 = (b.minX - from.x) / dx;
    let t2 = (b.maxX - from.x) / dx;
    let n: Vec2 = { x: -1, z: 0 };
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = { x: 1, z: 0 };
    }
    if (t1 > tEnter) {
      tEnter = t1;
      normal = n;
    }
    tExit = Math.min(tExit, t2);
    if (tEnter > tExit) return null;
  }

  if (Math.abs(dz) < 1e-12) {
    if (from.z < b.minZ || from.z > b.maxZ) return null;
  } else {
    let t1 = (b.minZ - from.z) / dz;
    let t2 = (b.maxZ - from.z) / dz;
    let n: Vec2 = { x: 0, z: -1 };
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      n = { x: 0, z: 1 };
    }
    if (t1 > tEnter) {
      tEnter = t1;
      normal = n;
    }
    tExit = Math.min(tExit, t2);
    if (tEnter > tExit) return null;
  }

  return { t: tEnter, normal };
}
