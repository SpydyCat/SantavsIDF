import { type Vec2, scale } from '../core/math';
import { CALIBERS, type Caliber, MUZZLE_HEIGHT } from './ballistics';
import type { Team } from './hits';
import { STARTING_RIFLE } from '../game/gunStats';
import type { WeaponStats } from './weapon';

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
  /** Height above the ground, and at the start of the last step (for render interpolation). */
  height: number;
  prevHeight: number;
  /** How much the height changes per unit travelled along the ground. Presents fly level. */
  readonly slope: number;
  /** The round fired; null for presents. */
  readonly caliber: Caliber | null;
  /** Share of the caliber's punch the round carries (a short barrel or a suppressor costs some). */
  readonly power: number;
  readonly radius: number;
  /** Damage to whatever it hits directly (machines, for rounds: people are wounded by the caliber). */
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
  /** Presents are thrown at this height and fly level. */
  height: 1,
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
    height: PRESENT.height,
    prevHeight: PRESENT.height,
    slope: 0,
    caliber: null,
    power: 1,
    radius: PRESENT.radius,
    damage: PRESENT.damage,
    life: PRESENT.life,
    explosive: PRESENT.explosion,
    alive: true,
  };
}

/** One round from Santa's gun, rising `slope` per unit travelled. */
export function makeRound(pos: Vec2, dir: Vec2, slope: number, gun: WeaponStats = STARTING_RIFLE): Projectile {
  return bullet('santa', pos, dir, gun.muzzleVelocity, slope, gun.caliber, gun.roundLife, MUZZLE_HEIGHT, gun.roundRadius, gun.power);
}

export interface BulletOptions {
  caliber?: Caliber;
  /** Seconds before it expires. */
  life?: number;
  /** Height it is fired from. */
  height?: number;
}

/** An enemy round, rising `slope` per unit travelled. */
export function makeBullet(pos: Vec2, dir: Vec2, speed: number, slope: number, options: BulletOptions = {}): Projectile {
  const { caliber = '5.56', life = 2, height = MUZZLE_HEIGHT } = options;
  return bullet('enemy', pos, dir, speed, slope, caliber, life, height, 0.15);
}

function bullet(
  team: Team,
  pos: Vec2,
  dir: Vec2,
  speed: number,
  slope: number,
  caliber: Caliber,
  life: number,
  height: number,
  radius: number,
  power = 1,
): Projectile {
  return {
    id: nextProjectileId++,
    kind: 'bullet',
    team,
    pos: { x: pos.x, z: pos.z },
    prevPos: { x: pos.x, z: pos.z },
    vel: scale(dir, speed),
    height,
    prevHeight: height,
    slope,
    caliber,
    power,
    radius,
    damage: CALIBERS[caliber].damage * power,
    life,
    explosive: null,
    alive: true,
  };
}
