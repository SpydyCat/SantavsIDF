import { type Vec2, angleOf, distance, scale, sub, turnToward } from '../core/math';
import type { Rng } from '../core/random';
import type { BarkKind } from '../content/barks';
import type { GameEvent } from '../game/events';
import { type Box, moveCircle } from '../world/collision';
import type { Armor } from './armor';
import type { BlastSpec } from './Blast';
import { CENTER_MASS, PERSON_HEIGHT, type Strike, zoneAt } from './body';
import { Health } from './Health';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';
import { WOUNDS, Wounds, woundPerson } from './Wounds';
import type { Explosive, Projectile } from './Projectile';
import type { Santa } from './Santa';

/** The parts of THE IRON DOME boss. */
export type BossPartType = 'launcherBattery' | 'radarTruck' | 'domeCore';

export type EnemyType = 'dummy' | 'techSoldier' | 'shieldOperator' | 'drone' | 'fpvDrone' | BossPartType;

export interface Bounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** What an enemy can see and do in the world during its update. */
export interface EnemyWorld {
  readonly santa: Santa;
  readonly solids: readonly Box[];
  /** The playable area; flying enemies stay inside it. */
  readonly bounds: Bounds;
  readonly rng: Rng;
  /** The no-off-screen-hits rule: enemies may only wind up or attack while this is true for them. */
  isOnScreen(p: Vec2, height?: number): boolean;
  /** True if nothing that blocks shots lies between the two points. */
  canSee(a: Vec2, b: Vec2): boolean;
  /** Unit direction that leads toward Santa around walls, or null if there is no path. */
  pathToSanta(from: Vec2): Vec2 | null;
  hitSanta(hit: Hit): HitOutcome;
  fire(projectile: Projectile): void;
  markBlast(blast: BlastSpec): void;
  /** An enemy explosion right now (a kamikaze drone striking): it can only hurt Santa. */
  explode(pos: Vec2, explosive: Explosive): void;
  /** Santa's presents still flying (air defenses shoot at them). */
  presentsInFlight(): readonly Projectile[];
  /** True if an interceptor is already chasing `present`. */
  isTargeted(present: Projectile): boolean;
  launchInterceptor(from: Vec2, target: Projectile): void;
  /** Adds a new enemy (a drone launched by the boss); it joins after this step. */
  spawn(enemy: Enemy): void;
  /** Alerts every enemy within `radius` of `pos` (they heard the commotion). */
  alertNear(pos: Vec2, radius: number): void;
  bark(source: Enemy, kind: BarkKind): void;
  emit(event: GameEvent): void;
}

/** Seconds the white hit flash lasts on the enemy's view. */
const HIT_FLASH = 0.1;

/** Anyone this close to Santa notices him, wall or no wall. */
export const HEARING_RANGE = 4;

/** How far an alerted enemy's shout carries to its allies. */
export const SHOUT_RANGE = 9;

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
  /** Seconds left of the EMP's Scrambled status. */
  scrambleTimer = 0;
  /** Chance of dropping cookies and milk on death. */
  dropChance = 0.2;
  /** Immovable enemies are not shoved by Santa or pulled in by the hook. */
  immovable = false;
  /** Flying enemies cross walls and do not bump into anyone on the ground. */
  flying = false;
  /** Once alerted, an enemy hunts Santa for good. */
  alerted = false;
  /** Used itself up (a kamikaze drone that blew): gone, but not killed, so Santa gets no credit. */
  spent = false;
  /** Boss machinery: the candy-cane hook still hurts it but cannot stun it. */
  resistsHookStun = false;
  /** Share of rifle damage that armor stops (0 to 1). Armored hits spark: they count as blocked. */
  armor = 0;
  /** Distance moved per second during the last update, for walk animations. */
  speed = 0;
  /** Height of the body's middle; the on-screen test is made at this height. */
  screenHeight = 1;
  /** A machine's hull spans these heights; rounds above or below it fly on. People use body zones instead. */
  hullBottom = 0;
  hullTop = 2.4;
  /** People have blood and wounds (Design Doc §4.6); machines have plain health. */
  readonly wounds: Wounds | null;
  private alertPending = false;

  /** `health` is the machine's health; people get blood instead. */
  constructor(spawn: Vec2, readonly radius: number, health: number | 'person', armor: Armor = {}) {
    this.pos = { x: spawn.x, z: spawn.z };
    this.prevPos = { x: spawn.x, z: spawn.z };
    this.health = new Health(health === 'person' ? WOUNDS.maxBlood : health);
    this.wounds = health === 'person' ? new Wounds(this.health) : null;
    if (this.wounds) this.wounds.armor = { ...armor };
  }

  get alive(): boolean {
    return !this.health.dead;
  }

  get stunned(): boolean {
    return this.stunTimer > 0;
  }

  get scrambled(): boolean {
    return this.scrambleTimer > 0;
  }

  /** Where a round at `height`, passing `side` across the body (-1 left edge, 1 right), strikes; null if it flies on. */
  strikeAt(height: number, side: number): Strike | null {
    if (this.wounds) return zoneAt(height, side);
    return height >= this.hullBottom && height <= this.hullTop ? 'hull' : null;
  }

  /** The heights the body spans, where a crosshair can pick a spot on it. */
  get bodyBottom(): number {
    return this.wounds ? 0 : this.hullBottom;
  }

  get bodyTop(): number {
    return this.wounds ? PERSON_HEIGHT : this.hullTop;
  }

  /** The height shooters aim at: center mass, or the middle of the hull. */
  get aimHeight(): number {
    return this.wounds ? CENTER_MASS : (this.hullBottom + this.hullTop) / 2;
  }

  receiveHit(hit: Hit): HitOutcome {
    if (!this.alive) return NO_EFFECT;
    if (this.wounds) {
      const outcome = woundPerson(this.wounds, hit, this.pos, this.facing);
      if (!outcome.blocked && outcome.dealt > 0) this.flashTimer = HIT_FLASH;
      this.alert();
      return outcome;
    }
    const armored = hit.kind === 'bullet' && this.armor > 0;
    const dealt = this.health.damage(armored ? hit.damage * (1 - this.armor) : hit.damage);
    // Rounds off armor spark instead: under steady fire the flash would never go off.
    if (!armored) this.flashTimer = HIT_FLASH;
    this.alert();
    return { dealt, blocked: armored };
  }

  /** Starts hunting Santa. The enemy barks and shouts to its allies on its next update. */
  alert(): void {
    if (this.alerted) return;
    this.alerted = true;
    this.alertPending = true;
  }

  stun(seconds: number): void {
    this.stunTimer = Math.max(this.stunTimer, seconds);
    this.interrupt();
  }

  /** Caught by an EMP pulse. What that does depends on the enemy's electronics. */
  scramble(seconds: number): void {
    this.scrambleTimer = Math.max(this.scrambleTimer, seconds);
  }

  /** The candy-cane hook breaks shields. Enemies without one ignore it. */
  breakShield(): void {}

  /** Called once per simulation step by the game. */
  tick(dt: number, world: EnemyWorld): void {
    this.prevPos = this.pos;
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.flashTimer = Math.max(0, this.flashTimer - dt);
    this.scrambleTimer = Math.max(0, this.scrambleTimer - dt);
    this.wounds?.update(dt);
    if (this.alive && !this.stunned) {
      if (this.alertPending) this.onAlerted(world);
      this.think(dt, world);
    }
    this.speed = distance(this.prevPos, this.pos) / dt;
  }

  /** Removes this enemy without a kill. */
  protected expend(): void {
    this.spent = true;
    this.health.damage(this.health.current);
  }

  /** Per-step behavior while alive and not stunned. */
  protected abstract think(dt: number, world: EnemyWorld): void;

  /** A stun cancels whatever attack was being wound up. */
  protected interrupt(): void {}

  /** Alerts this enemy if it can see Santa within `sightRange` or is close enough to hear him. */
  protected lookForSanta(world: EnemyWorld, sightRange: number): void {
    const santa = world.santa;
    if (!santa.alive) return;
    const d = distance(this.pos, santa.pos);
    if (d <= HEARING_RANGE || (d <= sightRange && world.canSee(this.pos, santa.pos))) this.alert();
  }

  /** Walks along `dir` (a unit vector), sliding along walls. Wounded legs slow it down. */
  protected walk(dir: Vec2, speed: number, dt: number, world: EnemyWorld): void {
    const limp = this.wounds?.speedFactor ?? 1;
    this.pos = moveCircle(this.pos, scale(dir, speed * limp * dt), this.radius, world.solids);
  }

  /** Walks toward Santa: straight when he is in sight, otherwise along the level's path field. */
  protected approachSanta(speed: number, dt: number, world: EnemyWorld): Vec2 | null {
    const toSanta = sub(world.santa.pos, this.pos);
    const dir = world.canSee(this.pos, world.santa.pos) ? normalizeOrNull(toSanta) : world.pathToSanta(this.pos);
    if (dir) this.walk(dir, speed, dt, world);
    return dir;
  }

  protected turnTo(target: Vec2, turnRate: number, dt: number): void {
    const offset = sub(target, this.pos);
    if (offset.x === 0 && offset.z === 0) return;
    this.facing = turnToward(this.facing, angleOf(offset), turnRate * dt);
  }

  /** The no-off-screen-hits rule: every windup and attack checks this first. */
  protected onScreen(world: EnemyWorld): boolean {
    return world.isOnScreen(this.pos, this.screenHeight);
  }

  /** Tells views, audio and tests that this enemy is winding up or striking. */
  protected announce(world: EnemyWorld, phase: 'windup' | 'strike'): void {
    world.emit({
      type: 'enemyAttack',
      enemyId: this.id,
      enemyType: this.type,
      pos: { ...this.pos },
      height: this.screenHeight,
      phase,
    });
  }

  private onAlerted(world: EnemyWorld): void {
    this.alertPending = false;
    world.bark(this, 'alert');
    world.alertNear(this.pos, SHOUT_RANGE);
  }
}

function normalizeOrNull(v: Vec2): Vec2 | null {
  const len = Math.hypot(v.x, v.z);
  return len > 1e-9 ? { x: v.x / len, z: v.z / len } : null;
}
