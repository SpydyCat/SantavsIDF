import type { Vec2 } from '../core/math';

/**
 * First point (as a fraction 0–1 along a → b) where the segment touches a
 * circle, 0 if it starts inside, or null if it never does.
 */
export function segmentCircleT(a: Vec2, b: Vec2, center: Vec2, radius: number): number | null {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fx = a.x - center.x;
  const fz = a.z - center.z;
  const c = fx * fx + fz * fz - radius * radius;
  if (c <= 0) return 0;
  const aa = dx * dx + dz * dz;
  if (aa < 1e-12) return null;
  const bb = 2 * (fx * dx + fz * dz);
  const disc = bb * bb - 4 * aa * c;
  if (disc < 0) return null;
  const t = (-bb - Math.sqrt(disc)) / (2 * aa);
  return t >= 0 && t <= 1 ? t : null;
}

/**
 * Explosion damage to a body whose edge is `edgeDistance` from the blast
 * center: full damage at the center, half at the rim, none beyond it.
 */
export function explosionDamage(edgeDistance: number, radius: number, damage: number): number {
  if (edgeDistance >= radius) return 0;
  const t = Math.max(0, edgeDistance) / radius;
  return damage * (1 - 0.5 * t);
}
