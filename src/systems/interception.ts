import { type Vec2, add, length, scale, sub } from '../core/math';
import type { Projectile } from '../entities/Projectile';

export const INTERCEPTOR = {
  speed: 30,
  /** Seconds before an interceptor that never caught its target burns out. */
  life: 1,
  /** How close it must get to its target to destroy it. */
  hitRadius: 0.45,
  /** Height it flies at, for views. */
  altitude: 1.2,
} as const;

/** An interceptor missile chasing one of Santa's presents. */
export interface Interceptor {
  readonly id: number;
  pos: Vec2;
  prevPos: Vec2;
  readonly target: Projectile;
  life: number;
  alive: boolean;
}

let nextInterceptorId = 1;

export function makeInterceptor(from: Vec2, target: Projectile): Interceptor {
  return {
    id: nextInterceptorId++,
    pos: { ...from },
    prevPos: { ...from },
    target,
    life: INTERCEPTOR.life,
    alive: true,
  };
}

/**
 * Moves one interceptor a step toward its target. Returns true on the step it
 * catches the target, which is then spent without exploding. An interceptor
 * whose target is already gone burns out.
 */
export function stepInterceptor(interceptor: Interceptor, dt: number): boolean {
  if (!interceptor.alive) return false;
  interceptor.prevPos = interceptor.pos;
  interceptor.life -= dt;
  const target = interceptor.target;
  if (!target.alive || interceptor.life <= 0) {
    interceptor.alive = false;
    return false;
  }
  const toTarget = sub(target.pos, interceptor.pos);
  const d = length(toTarget);
  const step = INTERCEPTOR.speed * dt;
  if (d <= step + INTERCEPTOR.hitRadius) {
    interceptor.pos = { ...target.pos };
    interceptor.alive = false;
    target.alive = false;
    return true;
  }
  interceptor.pos = add(interceptor.pos, scale(toTarget, step / d));
  return false;
}
