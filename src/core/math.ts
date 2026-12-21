/**
 * A point or direction on the ground plane. `x` is world X (screen right),
 * `z` is world Z (screen down, toward the camera). World Y is height and is
 * never part of the simulation.
 */
export interface Vec2 {
  x: number;
  z: number;
}

export function vec2(x = 0, z = 0): Vec2 {
  return { x, z };
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, z: a.z + b.z };
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, z: a.z - b.z };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, z: v.z * s };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.z * b.z;
}

export function length(v: Vec2): number {
  return Math.hypot(v.x, v.z);
}

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Unit vector in the direction of `v`, or the zero vector if `v` has no length. */
export function normalize(v: Vec2): Vec2 {
  const len = length(v);
  return len > 1e-9 ? { x: v.x / len, z: v.z / len } : { x: 0, z: 0 };
}

/** Shortens `v` to `max` if it is longer; otherwise returns it unchanged. */
export function clampLength(v: Vec2, max: number): Vec2 {
  const len = length(v);
  return len > max ? scale(v, max / len) : { x: v.x, z: v.z };
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpVec(a: Vec2, b: Vec2, t: number): Vec2 {
  return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t) };
}

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

/**
 * Heading of `v` in radians, matching Three.js `rotation.y`: an object with
 * `rotation.y = angleOf(v)` has its local +Z axis pointing along `v`.
 */
export function angleOf(v: Vec2): number {
  return Math.atan2(v.x, v.z);
}

/** Unit vector for a heading produced by {@link angleOf}. */
export function fromAngle(angle: number): Vec2 {
  return { x: Math.sin(angle), z: Math.cos(angle) };
}

/** Rotates `v` by `angle` radians in the same sense as {@link angleOf}. */
export function rotate(v: Vec2, angle: number): Vec2 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: v.x * c + v.z * s, z: -v.x * s + v.z * c };
}

/** Frame-rate independent smoothing factor for exponential follow. */
export function damp(sharpness: number, dt: number): number {
  return 1 - Math.exp(-sharpness * dt);
}

/** Signed smallest turn from heading `from` to heading `to`, in (-π, π]. */
export function angleDifference(from: number, to: number): number {
  let d = (to - from) % (Math.PI * 2);
  if (d <= -Math.PI) d += Math.PI * 2;
  else if (d > Math.PI) d -= Math.PI * 2;
  return d;
}

/** Turns heading `from` toward `to` by at most `maxStep` radians. */
export function turnToward(from: number, to: number, maxStep: number): number {
  const d = angleDifference(from, to);
  return Math.abs(d) <= maxStep ? to : from + Math.sign(d) * maxStep;
}
