import type { Aim } from '../core/Input';
import { type Vec2, add, clamp, distance, dot, length, normalize, scale, sub } from '../core/math';

/** Height above the ground that shots travel at; mouse aim is measured on this plane so the cursor sits on the shot path. */
export const SHOT_HEIGHT = 1.0;
/** The second height the cursor's ray is sampled at, to find how it leans as it rises. */
const PICK_SAMPLE_HEIGHT = 2;

/** Anything that can turn a screen point into a ground point (the camera rig). */
export interface GroundPicker {
  groundPointAt(ndcX: number, ndcY: number, height?: number): Vec2 | null;
}

/** A body the crosshair can land on: an upright cylinder. */
export interface AimBody {
  id: number;
  pos: Vec2;
  radius: number;
  bottom: number;
  top: number;
}

/** A point on an enemy's body picked by the crosshair. */
export interface AimTarget {
  enemyId: number;
  height: number;
}

/**
 * Turns raw aim input into a unit direction from `from`, or null if there is
 * nothing to aim at. Mouse aim goes through the point under the cursor at
 * `height`: the shot plane, or the height the crosshair picked on a body.
 */
export function aimDirection(aim: Aim | null, from: Vec2, picker: GroundPicker, height = SHOT_HEIGHT): Vec2 | null {
  if (!aim) return null;
  if (aim.kind === 'stick') return normalize(aim.direction);
  const target = picker.groundPointAt(aim.ndcX, aim.ndcY, height);
  if (!target) return null;
  const offset = sub(target, from);
  // With the cursor right on top of Santa the direction is meaningless; keep the old facing.
  return length(offset) > 0.05 ? normalize(offset) : null;
}

/**
 * The body under the mouse crosshair and the height on it the crosshair
 * points at (a stick has no crosshair). Where bodies overlap on screen, the
 * one nearest the camera wins: along the cursor's ray, that is the one it
 * meets highest up.
 */
export function pickAimTarget(aim: Aim | null, picker: GroundPicker, bodies: readonly AimBody[]): AimTarget | null {
  if (!aim || aim.kind !== 'pointer') return null;
  const low = picker.groundPointAt(aim.ndcX, aim.ndcY, 0);
  const high = picker.groundPointAt(aim.ndcX, aim.ndcY, PICK_SAMPLE_HEIGHT);
  if (!low || !high) return null;
  // Where the ray is over the ground, per unit of height.
  const lean = scale(sub(high, low), 1 / PICK_SAMPLE_HEIGHT);
  const leanSquared = dot(lean, lean);
  let best: AimTarget | null = null;
  for (const body of bodies) {
    const closest = leanSquared > 0 ? dot(sub(body.pos, low), lean) / leanSquared : body.top;
    const height = clamp(closest, body.bottom, body.top);
    if (distance(add(low, scale(lean, height)), body.pos) > body.radius) continue;
    if (!best || height > best.height) best = { enemyId: body.id, height };
  }
  return best;
}
