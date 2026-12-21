import type { Vec2 } from '../core/math';
import type { Rng } from '../core/random';
import type { GameEvent } from '../game/events';
import type { Box } from '../world/collision';
import { Health } from './Health';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';
import type { Projectile } from './Projectile';
import type { Santa } from './Santa';

export type EnemyType = 'dummy' | 'techSoldier' | 'shieldOperator' | 'drone';

/** What an enemy can see and do in the world during its update. */
export interface EnemyWorld {
  readonly santa: Santa;
  readonly solids: readonly Box[];
  readonly rng: Rng;
  /** The no-off-screen-hits rule: enemies may only wind up or fire while this is true for them. */
  isOnScreen(p: Vec2): boolean;
  fire(projectile: Projectile): void;
  emit(event: GameEvent): void;
}

/** Seconds the white hit flash lasts on the enemy's view. */
const HIT_FLASH = 0.1;

let nextEnemyId = 1;

export abstract class Enemy {
  readonly id = nextEnemyId++;
  abstract readonly type: EnemyType;
  pos: Vec2;
  prevPos: Vec2;
  facing = 0;
  readonly health: Health;
  stunTimer = 0;
  flashTimer = 0;
  /** Chance of dropping cookies and milk on death. */
  dropChance = 0.2;
  /** Immovable enemies are not shoved by Santa or pulled in by the hook. */
  immovable = false;

  constructor(
    spawn: Vec2,
    readonly radius: number,
    maxHealth: number,
  ) {
    this.pos = { x: spawn.x, z: spawn.z };
    this.prevPos = { x: spawn.x, z: spawn.z };
    this.health = new Health(maxHealth);
  }

  get alive(): boolean {
    return !this.health.dead;
  }

  get stunned(): boolean {
    return this.stunTimer > 0;
  }

  receiveHit(hit: Hit): HitOutcome {
    if (!this.alive) return NO_EFFECT;
    const dealt = this.health.damage(hit.damage);
    this.flashTimer = HIT_FLASH;
    return { dealt, blocked: false };
  }

  stun(seconds: number): void {
    this.stunTimer = Math.max(this.stunTimer, seconds);
  }

  /** The candy-cane hook breaks shields. Enemies without one ignore it. */
  breakShield(): void {}

  /** Called once per simulation step by the game. */
  tick(dt: number, world: EnemyWorld): void {
    this.prevPos = this.pos;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    if (this.alive && !this.stunned) this.think(dt, world);
  }

  /** Per-step behavior while alive and not stunned. */
  protected abstract think(dt: number, world: EnemyWorld): void;
}
