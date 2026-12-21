import { type Vec2, add, distance, fromAngle, length, normalize, scale, sub } from '../core/math';
import { type Rng, seededRng } from '../core/random';
import { BARK_CHANCE, BARKS, type BarkKind, type BarkSpeaker } from '../content/barks';
import { type Blast, type BlastSpec, makeBlast } from '../entities/Blast';
import { CandyCaneHook } from '../entities/CandyCaneHook';
import type { Bounds, Enemy, EnemyType, EnemyWorld } from '../entities/Enemy';
import { type Hit, type HitOutcome, NO_EFFECT, type Team } from '../entities/hits';
import { type Pickup, cookies } from '../entities/Pickup';
import { type Explosive, PRESENT, type Projectile, makePresent } from '../entities/Projectile';
import { Santa, type SantaControls } from '../entities/Santa';
import { explosionDamage } from '../systems/combat';
import { stepProjectile } from '../systems/projectiles';
import { SpiritMeter } from '../systems/SpiritMeter';
import { type Box, hasLineOfSight, raycastBoxes, resolveCircle } from '../world/collision';
import type { LevelGeometry } from '../world/geometry';
import { NavGrid } from '../world/NavGrid';
import type { GameEvent } from './events';

/** Everything the player asks for in one step. */
export interface PlayerControls extends SantaControls {
  firing: boolean;
  hook: boolean;
  special: boolean;
}

/** The camera's answer to "is this point, at this height, on screen?" (see CameraRig.isOnScreen). */
export interface ScreenTest {
  isOnScreen(p: Vec2, height?: number): boolean;
}

/** Silent Night (Design Doc §4.2): how long it stuns every enemy on screen. */
export const SILENT_NIGHT_STUN = 4;

/** Seconds of quiet after any bark, so lines can be read and do not talk over each other. */
export const BARK_GAP = 2.2;

const ALWAYS_ON_SCREEN: ScreenTest = { isOnScreen: () => true };

/** The simulation: everything that happens in the world, with no rendering or DOM. */
export class Game {
  readonly santa: Santa;
  readonly solids: readonly Box[];
  readonly hook = new CandyCaneHook();
  readonly spirit = new SpiritMeter();
  readonly rng: Rng;
  readonly bounds: Bounds;
  /** Paths for walking enemies, always leading to Santa. */
  readonly nav: NavGrid;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  /** Telegraphed enemy area attacks waiting to go off. */
  blasts: Blast[] = [];
  /** Simulated seconds since the game started. */
  time = 0;
  private events: GameEvent[] = [];
  private santaDeathReported = false;
  private barkCooldown = 0;
  /** The screen test of the step in progress. */
  private screen: ScreenTest = ALWAYS_ON_SCREEN;

  constructor(
    readonly level: LevelGeometry,
    options: { seed?: number } = {},
  ) {
    this.santa = new Santa(level.spawn);
    this.solids = level.solids.map((s) => s.box);
    this.rng = seededRng(options.seed ?? 1225);
    this.bounds = { minX: -level.width / 2, maxX: level.width / 2, minZ: -level.depth / 2, maxZ: level.depth / 2 };
    this.nav = new NavGrid(level.width, level.depth, this.solids);
  }

  addEnemy(enemy: Enemy): void {
    this.enemies.push(enemy);
  }

  /** Returns and clears the events produced since the last call. */
  drainEvents(): GameEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  emit(event: GameEvent): void {
    this.events.push(event);
  }

  step(dt: number, controls: PlayerControls, screen: ScreenTest): void {
    this.time += dt;
    this.screen = screen;
    this.barkCooldown = Math.max(0, this.barkCooldown - dt);
    const santa = this.santa;
    santa.update(dt, controls, this.solids);

    if (santa.alive) {
      const aim = controls.aim ?? fromAngle(santa.facing);
      if (controls.firing && santa.launcher.trigger()) this.firePresent(aim);
      if (controls.hook && this.hook.fire(santa.pos, aim)) this.emit({ type: 'hookFired' });
      if (controls.special) this.trySilentNight(screen);
    }
    this.hook.update(dt, this);

    this.nav.update(santa.pos);
    const world = this.enemyWorld(screen);
    for (const enemy of this.enemies) enemy.tick(dt, world);
    this.separateBodies();

    for (const p of this.projectiles) stepProjectile(p, dt, this);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.stepBlasts(dt);

    this.collectPickups();
    this.enemies = this.enemies.filter((e) => e.alive);

    if (!santa.alive && !this.santaDeathReported) {
      this.santaDeathReported = true;
      this.emit({ type: 'santaDied' });
    }
  }

  /** All damage to enemies goes through here so spirit, kills and drops stay consistent. */
  hitEnemy(enemy: Enemy, hit: Hit): HitOutcome {
    if (!enemy.alive) return NO_EFFECT;
    const outcome = enemy.receiveHit(hit);
    this.emit({ type: 'enemyHit', enemyId: enemy.id, pos: { ...enemy.pos }, blocked: outcome.blocked });
    if (outcome.dealt > 0) this.spirit.add(outcome.dealt * SpiritMeter.PER_DAMAGE);
    if (!enemy.alive) this.onEnemyKilled(enemy);
    else if (outcome.dealt > 0) this.bark(enemy, 'hurt');
    return outcome;
  }

  hitSanta(hit: Hit): HitOutcome {
    const outcome = this.santa.receiveHit(hit);
    if (outcome.dealt > 0) this.emit({ type: 'santaHit', damage: outcome.dealt });
    return outcome;
  }

  /** Speaks a line for `source` if it is on screen and nobody spoke recently. */
  bark(source: Enemy, kind: BarkKind): void {
    if (this.barkCooldown > 0 || !isSpeaker(source.type) || !this.screen.isOnScreen(source.pos, source.screenHeight)) return;
    const lines = BARKS[source.type][kind];
    if (!lines || lines.length === 0 || this.rng() >= BARK_CHANCE[kind]) return;
    const text = lines[Math.floor(this.rng() * lines.length)]!;
    this.barkCooldown = BARK_GAP;
    this.emit({ type: 'bark', enemyId: source.id, text });
  }

  alertNear(pos: Vec2, radius: number): void {
    for (const enemy of this.enemies) {
      if (enemy.alive && distance(enemy.pos, pos) <= radius) enemy.alert();
    }
  }

  markBlast(spec: BlastSpec): void {
    this.blasts.push(makeBlast(spec));
  }

  explode(pos: Vec2, explosive: Explosive, team: Team): void {
    this.emit({ type: 'explosion', pos: { ...pos }, radius: explosive.radius });
    if (team === 'santa') {
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const damage = explosionDamage(distance(enemy.pos, pos) - enemy.radius, explosive.radius, explosive.damage);
        if (damage > 0) this.hitEnemy(enemy, { kind: 'explosion', damage, from: pos });
      }
    } else {
      const damage = explosionDamage(distance(this.santa.pos, pos) - this.santa.radius, explosive.radius, explosive.damage);
      if (damage > 0) this.hitSanta({ kind: 'explosion', damage, from: pos });
    }
  }

  private firePresent(dir: Vec2): void {
    const santa = this.santa;
    const muzzle = add(santa.pos, scale(dir, santa.radius + 0.15));
    this.emit({ type: 'presentFired', pos: muzzle });
    // Hugging a wall and firing into it: the present bursts against the wall.
    const blocked = raycastBoxes(santa.pos, muzzle, this.solids, (b) => b.blocksShots);
    if (blocked) {
      this.explode(add(blocked.point, scale(blocked.normal, 0.05)), PRESENT.explosion, 'santa');
      return;
    }
    this.projectiles.push(makePresent(muzzle, dir));
  }

  private trySilentNight(screen: ScreenTest): void {
    if (!this.spirit.spend()) return;
    for (const enemy of this.enemies) {
      if (enemy.alive && screen.isOnScreen(enemy.pos, enemy.screenHeight)) enemy.stun(SILENT_NIGHT_STUN);
    }
    this.projectiles = this.projectiles.filter((p) => p.team !== 'enemy');
    this.blasts = [];
    this.emit({ type: 'silentNight', pos: { ...this.santa.pos } });
  }

  private stepBlasts(dt: number): void {
    for (const blast of this.blasts) {
      blast.timeLeft -= dt;
      if (blast.timeLeft > 0) continue;
      blast.alive = false;
      this.explode(blast.pos, { radius: blast.radius, damage: blast.damage }, 'enemy');
    }
    this.blasts = this.blasts.filter((b) => b.alive);
  }

  private onEnemyKilled(enemy: Enemy): void {
    this.emit({ type: 'enemyKilled', enemyId: enemy.id, enemyType: enemy.type, pos: { ...enemy.pos } });
    this.spirit.add(SpiritMeter.PER_KILL);
    if (this.hook.target === enemy) this.hook.target = null;
    if (this.rng() < enemy.dropChance) this.pickups.push(cookies(enemy.pos));
  }

  private collectPickups(): void {
    const santa = this.santa;
    if (!santa.alive) return;
    for (const pickup of this.pickups) {
      if (!pickup.alive || distance(pickup.pos, santa.pos) > santa.radius + pickup.radius) continue;
      if (santa.health.current >= santa.health.max) continue;
      santa.health.heal(pickup.heal);
      pickup.alive = false;
      this.emit({ type: 'pickup', kind: pickup.kind, pos: { ...pickup.pos } });
    }
    this.pickups = this.pickups.filter((p) => p.alive);
  }

  /**
   * Keeps bodies from overlapping: Santa and enemies shove each other apart;
   * immovable enemies do not budge. Flyers only bump into other flyers.
   */
  private separateBodies(): void {
    const santa = this.santa;
    for (const enemy of this.enemies) {
      if (!enemy.alive || enemy.flying) continue;
      const push = overlapPush(santa.pos, santa.radius, enemy.pos, enemy.radius);
      if (!push) continue;
      if (enemy.immovable) {
        santa.pos = resolveCircle(sub(santa.pos, push), santa.radius, this.solids);
      } else {
        santa.pos = resolveCircle(sub(santa.pos, scale(push, 0.5)), santa.radius, this.solids);
        enemy.pos = resolveCircle(add(enemy.pos, scale(push, 0.5)), enemy.radius, this.solids);
      }
    }
    for (let i = 0; i < this.enemies.length; i++) {
      for (let j = i + 1; j < this.enemies.length; j++) {
        const a = this.enemies[i]!;
        const b = this.enemies[j]!;
        if (!a.alive || !b.alive || (a.immovable && b.immovable) || a.flying !== b.flying) continue;
        const push = overlapPush(a.pos, a.radius, b.pos, b.radius);
        if (!push) continue;
        const aShare = a.immovable ? 0 : b.immovable ? 1 : 0.5;
        a.pos = a.flying ? sub(a.pos, scale(push, aShare)) : resolveCircle(sub(a.pos, scale(push, aShare)), a.radius, this.solids);
        b.pos = b.flying ? add(b.pos, scale(push, 1 - aShare)) : resolveCircle(add(b.pos, scale(push, 1 - aShare)), b.radius, this.solids);
      }
    }
  }

  private enemyWorld(screen: ScreenTest): EnemyWorld {
    return {
      santa: this.santa,
      solids: this.solids,
      bounds: this.bounds,
      rng: this.rng,
      isOnScreen: (p, height) => screen.isOnScreen(p, height),
      canSee: (a, b) => hasLineOfSight(a, b, this.solids),
      pathToSanta: (from) => this.nav.direction(from),
      hitSanta: (hit) => this.hitSanta(hit),
      fire: (p) => this.projectiles.push(p),
      markBlast: (spec) => this.markBlast(spec),
      alertNear: (pos, radius) => this.alertNear(pos, radius),
      bark: (source, kind) => this.bark(source, kind),
      emit: (e) => this.emit(e),
    };
  }
}

function isSpeaker(type: EnemyType): type is BarkSpeaker {
  return type in BARKS;
}

/** The vector that would move circle B out of circle A (zero-length overlaps push along +X), or null if they do not overlap. */
function overlapPush(a: Vec2, ra: number, b: Vec2, rb: number): Vec2 | null {
  const offset = sub(b, a);
  const d = length(offset);
  const overlap = ra + rb - d;
  if (overlap <= 0) return null;
  const dir = d > 1e-9 ? normalize(offset) : { x: 1, z: 0 };
  return scale(dir, overlap);
}
