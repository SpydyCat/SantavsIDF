import { type Vec2, add, clamp, dot, fromAngle, scale, sub } from '../core/math';

/** The parts of a person a round can strike (Design Doc §4.6). */
export type Zone = 'head' | 'chest' | 'stomach' | 'leftArm' | 'rightArm' | 'leftLeg' | 'rightLeg';

/** What a round struck: a part of a person, or a machine's hull. */
export type Strike = Zone | 'hull';

export const ZONES: readonly Zone[] = ['head', 'chest', 'stomach', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
export const ARMS: readonly Zone[] = ['leftArm', 'rightArm'];
export const LEGS: readonly Zone[] = ['leftLeg', 'rightLeg'];

/** Short names for hit markers. */
export const ZONE_LABELS: Record<Zone, string> = {
  head: 'HEAD',
  chest: 'CHEST',
  stomach: 'STOMACH',
  leftArm: 'ARM',
  rightArm: 'ARM',
  leftLeg: 'LEG',
  rightLeg: 'LEG',
};

/** Every person (Santa included) is this tall, in world units. */
export const PERSON_HEIGHT = 1.8;
/** The middle of the chest: where shooters aim. */
export const CENTER_MASS = 1.25;

/** Tops of the bands, from the ground up. Arms hang beside the torso from the hips to the shoulders. */
const LEGS_TOP = 0.85;
const STOMACH_TOP = 1.1;
const SHOULDERS = 1.44;
/** Half-widths as shares of the body's radius. Outside the torso at arm height is an arm. */
const HEAD_HALF_WIDTH = 0.4;
const TORSO_HALF_WIDTH = 0.6;
const LEGS_HALF_WIDTH = 0.75;

/**
 * The zone a round strikes, from its height where it meets the body and its
 * side: -1 at the body's left edge, 1 at its right (the body's own left and
 * right). Null if it passes by: over the head, beside the head or the legs,
 * or under the ground.
 */
export function zoneAt(height: number, side: number): Zone | null {
  const across = Math.abs(side);
  const right = side >= 0;
  if (height < 0 || height > PERSON_HEIGHT) return null;
  if (height >= SHOULDERS) return across <= HEAD_HALF_WIDTH ? 'head' : null;
  if (height >= LEGS_TOP) {
    if (across > TORSO_HALF_WIDTH) return right ? 'rightArm' : 'leftArm';
    return height >= STOMACH_TOP ? 'chest' : 'stomach';
  }
  if (across > LEGS_HALF_WIDTH) return null;
  return right ? 'rightLeg' : 'leftLeg';
}

/**
 * Where across a body facing `facing` a shot travelling along `dir` (a unit
 * vector) from `start` passes: -1 at the body's left edge, 1 at its right.
 */
export function sideOf(start: Vec2, dir: Vec2, center: Vec2, radius: number, facing: number): number {
  const closest = add(start, scale(dir, dot(sub(center, start), dir)));
  return clamp(dot(sub(closest, center), rightOf(facing)) / radius, -1, 1);
}

/** The unit direction of a body's right hand when it faces `facing`. */
export function rightOf(facing: number): Vec2 {
  const forward = fromAngle(facing);
  return { x: -forward.z, z: forward.x };
}
