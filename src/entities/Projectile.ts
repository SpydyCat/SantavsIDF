import { type Vec2, scale } from '../core/math';
import type { Team } from './hits';
import { RIFLE } from './Rifle';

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

/** Thrown presents (Design Doc §4.2: wrapped presents that explode on contact). */
export const PRESENT = {
  speed: 15,
  life: 0.9,
  radius: 0.22,
  damage: 12,
  explosion: { radius: 2.2, damage: 40 } as Explosive,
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

/** One of Santa's rifle rounds. */
export function makeRound(pos: Vec2, dir: Vec2): Projectile {
  return {
    id: nextProjectileId++,
    kind: 'bullet',
    team: 'santa',
    pos: { x: pos.x, z: pos.z },
    prevPos: { x: pos.x, z: pos.z },
    vel: scale(dir, RIFLE.speed),
    radius: RIFLE.radius,
    damage: RIFLE.damage,
    life: RIFLE.life,
    explosive: null,
    alive: true,
  };
}

/** An enemy bullet. */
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
