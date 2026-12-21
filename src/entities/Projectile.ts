import { type Vec2, scale } from '../core/math';
import type { Team } from './hits';

export type ProjectileKind = 'present' | 'bullet';

export interface Explosive {
  radius: number;
  /** Damage at the center; it falls off to half at the edge. */
  damage: number;
}

export interface Projectile {
  readonly id: number;
  readonly kind: ProjectileKind;
  readonly team: Team;
  pos: Vec2;
  prevPos: Vec2;
  vel: Vec2;
  readonly radius: number;
  /** Damage to whatever it hits directly. */
  readonly damage: number;
  /** Seconds before it expires (presents explode when they expire). */
  life: number;
  readonly explosive: Explosive | null;
  alive: boolean;
}

/** Present launcher shots (Design Doc §4.2: wrapped presents that explode on contact). */
export const PRESENT = {
  speed: 17,
  life: 0.85,
  radius: 0.22,
  damage: 10,
  explosion: { radius: 1.5, damage: 9 } as Explosive,
} as const;

let nextProjectileId = 1;

export function makePresent(pos: Vec2, dir: Vec2): Projectile {
  return {
    id: nextProjectileId++,
    kind: 'present',
    team: 'santa',
    pos: { x: pos.x, z: pos.z },
    prevPos: { x: pos.x, z: pos.z },
    vel: scale(dir, PRESENT.speed),
    radius: PRESENT.radius,
    damage: PRESENT.damage,
    life: PRESENT.life,
    explosive: PRESENT.explosion,
    alive: true,
  };
}

export function makeBullet(pos: Vec2, dir: Vec2, speed: number, damage: number, life = 2): Projectile {
  return {
    id: nextProjectileId++,
    kind: 'bullet',
    team: 'enemy',
    pos: { x: pos.x, z: pos.z },
    prevPos: { x: pos.x, z: pos.z },
    vel: scale(dir, speed),
    radius: 0.15,
    damage,
    life,
    explosive: null,
    alive: true,
  };
}
