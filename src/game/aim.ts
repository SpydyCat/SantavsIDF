import type { Aim } from '../core/Input';
import { type Vec2, length, normalize, sub } from '../core/math';

/** Height above the ground that shots travel at; mouse aim is measured on this plane so the cursor sits on the shot path. */
export const SHOT_HEIGHT = 1.0;

/** Anything that can turn a screen point into a ground point (the camera rig). */
export interface GroundPicker {
  groundPointAt(ndcX: number, ndcY: number, height?: number): Vec2 | null;
}

/** Turns raw aim input into a unit direction from `from`, or null if there is nothing to aim at. */
export function aimDirection(aim: Aim | null, from: Vec2, picker: GroundPicker): Vec2 | null {
  if (!aim) return null;
  if (aim.kind === 'stick') return normalize(aim.direction);
  const target = picker.groundPointAt(aim.ndcX, aim.ndcY, SHOT_HEIGHT);
  if (!target) return null;
  const offset = sub(target, from);
  // With the cursor right on top of Santa the direction is meaningless; keep the old facing.
  return length(offset) > 0.05 ? normalize(offset) : null;
}
