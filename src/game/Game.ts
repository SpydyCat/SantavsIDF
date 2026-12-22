import { type Vec2, add, distance, dot, fromAngle, length, lerpVec, normalize, rotate, scale, sub } from '../core/math';
import { type Rng, range, seededRng } from '../core/random';
import { BARK_CHANCE, BARKS, type BarkKind, type BarkSpeaker, DRONE_CALLS } from '../content/barks';
import { MUZZLE_HEIGHT, stray } from '../entities/ballistics';
import { type Blast, type BlastSpec, makeBlast } from '../entities/Blast';
import { CENTER_MASS } from '../entities/body';
import { CandyCaneHook } from '../entities/CandyCaneHook';
import type { Device, DeviceKind, DeviceWorld } from '../entities/devices';
import type { Bounds, Enemy, EnemyType, EnemyWorld } from '../entities/Enemy';
import { type Hit, type HitOutcome, NO_EFFECT, type Team } from '../entities/hits';
import { type Pickup, cookies } from '../entities/Pickup';
import { type Explosive, PRESENT, type Projectile, makePresent, makeRound } from '../entities/Projectile';
import type { GunBuild } from '../content/gunParts';
import { Santa, type SantaControls } from '../entities/Santa';
import { WOUNDS } from '../entities/Wounds';
import { explosionDamage } from '../systems/combat';
import { EMP, EmpPulse } from '../systems/Emp';
import { type Interceptor, makeInterceptor, stepInterceptor } from '../systems/interception';
import { stepProjectile } from '../systems/projectiles';
import { SpiritMeter } from '../systems/SpiritMeter';
import { type Box, hasLineOfSight, raycastBoxes, resolveCircle } from '../world/collision';
import type { LevelGeometry } from '../world/geometry';
import { NavGrid } from '../world/NavGrid';
import { type RingWall, constrainToRing, firstRingHit } from '../world/ring';
import type { AimTarget } from './aim';
import { DroneSupport } from './DroneSupport';
import type { GameEvent } from './events';

/** Everything the player asks for in one step. */
export interface PlayerControls extends SantaControls {
  /** The rifle's trigger is held. */
  firing: boolean;
  /** Pressed this step: throw a present. */
  throwPresent: boolean;
  /** Pressed this step: reload the rifle early. */
  reload: boolean;
  hook: boolean;
  special: boolean;
  /** Pressed this step: sabotage the relay in reach. */
  interact: boolean;
  /** The enemy under the mouse crosshair and the height on it to aim at (Design Doc §4.6). Absent: center mass. */
  aimTarget?: AimTarget | null;
}


/** The camera's answer to "is this point, at this height, on screen?" (see CameraRig.isOnScreen). */
export interface ScreenTest {
  isOnScreen(p: Vec2, height?: number): boolean;
}

/** Silent Night (Design Doc §4.2): how long it stuns every enemy on screen. */
export const SILENT_NIGHT_STUN = 4;

/** Seconds of quiet after any bark, so lines can be read and do not talk over each other. */
export const BARK_GAP = 2.2;

/** Santa's rounds rise or dip to the height of an enemy whose body is within this far of the aim line. */
const AIM_HEIGHT_TOLERANCE = 0.5;
/** With nothing in front of him, Santa aims at center mass this far away. */
const DEFAULT_AIM_DISTANCE = 8;
/** The aim height is reached no sooner than this far from the muzzle (a drone right overhead). */
const MIN_AIM_RUN = 0.25;
/** Santa counts as standing still (a bipod can be set down) below this speed. */
const BRACE_SPEED = 0.3;

const ALWAYS_ON_SCREEN: ScreenTest = { isOnScreen: () => true };

/** The simulation: everything that happens in the world, with no rendering or DOM. */
export class Game {
  readonly santa: Santa;
  /** Collision boxes of every solid still standing (opened gates are gone). */
  solids: readonly Box[];
  readonly hook = new CandyCaneHook();
  readonly spirit = new SpiritMeter();
  readonly rng: Rng;
  readonly bounds: Bounds;
  /** Paths for walking enemies, always leading to Santa. Rebuilt when a gate opens. */
  nav: NavGrid;
  /** Ids of the level gates that have opened. */
  readonly openGates = new Set<string>();
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  /** Telegraphed enemy area attacks waiting to go off. */
  blasts: Blast[] = [];
  /** EMP canisters, jammer pylons and relays. */
  devices: Device[] = [];
  /** EMP pulses still spreading. */
  pulses: EmpPulse[] = [];
  /** Interceptor missiles chasing Santa's presents. */
  interceptors: Interceptor[] = [];
  /** Curved energy walls (the Iron Dome's shell). Only Santa and shots are kept out; no walking enemy fights near one. */
  barriers: RingWall[] = [];
  /** Simulated seconds since the game started. */
  time = 0;
  /** Squads call drones on a Santa who hides from them. */
  readonly droneSupport = new DroneSupport();
  private events: GameEvent[] = [];
  /** Enemies spawned by other enemies this step; they join after everyone has moved. */
  private spawned: Enemy[] = [];
  private santaDeathReported = false;
  /** Enemies whose death has been reported (hit, blast or bleeding out). */
  private readonly killsReported = new WeakSet<Enemy>();
  private barkCooldown = 0;
  /** The screen test of the step in progress. */
  private screen: ScreenTest = ALWAYS_ON_SCREEN;

  constructor(
    readonly level: LevelGeometry,
    options: { seed?: number; gun?: GunBuild } = {},
  ) {
    this.santa = new Santa(level.spawn, options.gun);
    this.solids = level.solids.map((s) => s.box);
    this.rng = seededRng(options.seed ?? 1225);
    this.bounds = { minX: -level.width / 2, maxX: level.width / 2, minZ: -level.depth / 2, maxZ: level.depth / 2 };
    this.nav = new NavGrid(level.width, level.depth, this.solids);
  }

  addEnemy(enemy: Enemy): void {
    this.enemies.push(enemy);
  }

  addDevice(device: Device): void {
    this.devices.push(device);
  }

  /** Removes every solid of gate `id` and reroutes walking enemies. `quiet` skips the event (restoring a checkpoint). */
  openGate(id: string, quiet = false): void {
    if (this.openGates.has(id)) return;
    this.openGates.add(id);
    const gone = new Set(this.level.solids.filter((s) => s.gate === id).map((s) => s.box));
    this.solids = this.solids.filter((box) => !gone.has(box));
    this.nav = new NavGrid(this.level.width, this.level.depth, this.solids);
    if (!quiet) this.emit({ type: 'gateOpened', gateId: id });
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
    this.keepBehindBarriers();
    if (santa.justDashed) this.emit({ type: 'santaDashed', pos: { ...santa.pos } });
    if (santa.justStartedFirstAid) this.emit({ type: 'firstAidStarted' });
    if (santa.justDressed) this.emit({ type: 'firstAidFinished' });

    // Hands busy with a dressing: no shooting, throwing, hooking or anything else.
    if (santa.alive && !santa.applyingFirstAid) {
      const aim = controls.aim ?? fromAngle(santa.facing);
      if (controls.reload && santa.rifle.reload()) this.emit({ type: 'reloadStarted' });
      if (santa.rifle.pull(controls.firing)) this.fireRound(aim, controls.aimTarget ?? null);
      if (controls.throwPresent && santa.presents.trigger()) this.throwPresent(aim);
      if (controls.hook && this.hook.fire(santa.pos, aim)) this.emit({ type: 'hookFired' });
      if (controls.special) this.trySilentNight(screen);
      if (controls.interact) this.tryInteract();
    }
    if (santa.alive && santa.justReloaded) this.emit({ type: 'reloadFinished' });
    this.hook.update(dt, this);

    this.nav.update(santa.pos);
    const world = this.enemyWorld(screen);
    for (const enemy of this.enemies) enemy.tick(dt, world);
    this.callDrones(dt, world);
    this.enemies.push(...this.spawned);
    this.spawned = [];
    this.separateBodies();
    this.keepBehindBarriers();

    for (const p of this.projectiles) stepProjectile(p, dt, this);
    this.stepInterceptors(dt);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.stepBlasts(dt);
    const deviceWorld = this.deviceWorld(screen);
    for (const device of this.devices) device.tick(dt, deviceWorld);
    this.stepPulses(dt);

    this.collectPickups();
    this.reportBleedOuts();
    this.enemies = this.enemies.filter((e) => e.alive);
    this.devices = this.devices.filter((d) => d.alive);

    if (!santa.alive && !this.santaDeathReported) {
      this.santaDeathReported = true;
      this.emit({ type: 'santaDied', cause: santa.wounds.cause });
    }
  }

  /** All damage to enemies goes through here so spirit, kills and drops stay consistent. */
  hitEnemy(enemy: Enemy, hit: Hit): HitOutcome {
    if (!enemy.alive) return NO_EFFECT;
    const outcome = enemy.receiveHit(hit);
    this.emit({ type: 'enemyHit', enemyId: enemy.id, pos: { ...enemy.pos }, blocked: outcome.blocked, zone: outcome.zone ?? null });
    if (outcome.dealt > 0) this.spirit.add(outcome.dealt * SpiritMeter.PER_DAMAGE);
    if (!enemy.alive) this.onEnemyKilled(enemy);
    else if (outcome.dealt > 0) this.bark(enemy, 'hurt');
    return outcome;
  }

  hitDevice(device: Device, hit: Hit): void {
    if (!device.alive) return;
    device.receiveHit(hit);
    if (!device.alive) this.emit({ type: 'deviceDestroyed', deviceId: device.id, kind: device.kind, pos: { ...device.pos } });
  }

  hitSanta(hit: Hit): HitOutcome {
    const outcome = this.santa.receiveHit(hit);
    if (outcome.dealt > 0 || outcome.blocked) {
      this.emit({ type: 'santaHit', damage: outcome.dealt, zone: outcome.zone ?? null, blocked: outcome.blocked });
    }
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
    if (spec.kind === 'missile') this.emit({ type: 'missileLaunched', pos: { ...spec.origin } });
  }

  /** Santa's presents still flying (what air defenses can shoot at). */
  presentsInFlight(): Projectile[] {
    return this.projectiles.filter((p) => p.alive && p.kind === 'present');
  }

  /** True if an interceptor is already chasing `present`. */
  isTargeted(present: Projectile): boolean {
    return this.interceptors.some((i) => i.alive && i.target === present);
  }

  launchInterceptor(from: Vec2, target: Projectile): void {
    this.interceptors.push(makeInterceptor(from, target));
    this.emit({ type: 'interceptorLaunched', pos: { ...from } });
  }

  emitPulse(origin: Vec2, radius: number, source: DeviceKind): void {
    this.pulses.push(new EmpPulse({ ...origin }, radius));
    this.emit({ type: 'empPulse', pos: { ...origin }, radius, source });
  }

  /** The device Santa could use right now, if any (for the HUD prompt). */
  interactTarget(): Device | null {
    if (!this.santa.alive) return null;
    for (const device of this.devices) {
      if (device.alive && device.inReach(this.santa.pos, this.santa.radius)) return device;
    }
    return null;
  }

  /** A blast hurts everything on the other team inside it; people near its center die outright. */
  explode(pos: Vec2, explosive: Explosive, team: Team): void {
    this.emit({ type: 'explosion', pos: { ...pos }, radius: explosive.radius, team });
    const blastOn = (center: Vec2, radius: number): Hit | null => {
      const edge = distance(center, pos) - radius;
      const damage = explosionDamage(edge, explosive.radius, explosive.damage);
      return damage > 0 ? { kind: 'explosion', damage, from: pos, fatal: edge < WOUNDS.blastKillShare * explosive.radius } : null;
    };
    if (team === 'santa') {
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue;
        const hit = blastOn(enemy.pos, enemy.radius);
        if (hit) this.hitEnemy(enemy, hit);
      }
      for (const device of this.devices) {
        if (!device.alive || !device.shootable) continue;
        const damage = explosionDamage(distance(device.pos, pos) - device.radius, explosive.radius, explosive.damage);
        if (damage > 0) this.hitDevice(device, { kind: 'explosion', damage, from: pos });
      }
    } else {
      const hit = blastOn(this.santa.pos, this.santa.radius);
      if (hit) this.hitSanta(hit);
    }
  }

  /**
   * One round from the rifle, aimed at the height the crosshair picked (or at
   * whatever is in front of Santa), then off by the spread, the recoil still
   * settling and the sway of wounded arms. Each shot kicks the aim and makes
   * noise. The last round of the magazine starts the reload.
   */
  private fireRound(aim: Vec2, target: AimTarget | null): void {
    const santa = this.santa;
    const gun = santa.rifle.stats;
    const shake = santa.wounds.spreadFactor;
    const spread = santa.sights.spread(gun);
    const turn = range(this.rng, -spread.across, spread.across) * shake + santa.sights.kickSide + santa.sights.sway(shake);
    this.shoot(rotate(aim, turn), 'roundJammed', (dir, muzzle) => {
      this.emit({ type: 'shotFired', pos: muzzle, dir });
      // Pressed against a wall or the Dome's shell: the round stops there.
      const stopped =
        raycastBoxes(santa.pos, muzzle, this.solids, (b) => b.blocksShots) !== null || firstRingHit(santa.pos, muzzle, this.barriers) !== null;
      if (stopped) return;
      const slope = this.aimSlope(muzzle, aim, target) + stray(this.rng) * spread.up * shake + santa.sights.kickUp;
      this.projectiles.push(makeRound(muzzle, dir, slope, gun));
    });
    santa.sights.kick(gun, this.rng, shake * (this.braced() ? gun.braced : 1));
    this.alertNear(santa.pos, gun.noise);
    if (santa.rifle.reloading) this.emit({ type: 'reloadStarted' });
  }

  /**
   * The slope that carries a round from the muzzle to the height the crosshair
   * picked on its target, or else to the aim height of the nearest enemy along
   * `aim` (center mass if there is none).
   */
  /** Fully aimed and standing still: a bipod is set down. */
  private braced(): boolean {
    return this.santa.sights.amount >= 1 && length(this.santa.vel) < BRACE_SPEED;
  }

  private aimSlope(muzzle: Vec2, aim: Vec2, picked: AimTarget | null): number {
    let best: { along: number; height: number } | null = null;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const offset = sub(enemy.pos, muzzle);
      const along = dot(offset, aim);
      const across = Math.abs(offset.x * aim.z - offset.z * aim.x);
      if (along <= 0 || across > enemy.radius + AIM_HEIGHT_TOLERANCE) continue;
      if (picked && enemy.id === picked.enemyId) {
        best = { along, height: picked.height };
        break;
      }
      if (best && along >= best.along) continue;
      best = { along, height: enemy.aimHeight };
    }
    const goal = best ?? { along: DEFAULT_AIM_DISTANCE, height: CENTER_MASS };
    return (goal.height - MUZZLE_HEIGHT) / Math.max(MIN_AIM_RUN, goal.along);
  }

  private throwPresent(aim: Vec2): void {
    this.shoot(aim, 'presentFizzled', (dir, muzzle) => this.launchPresent(dir, muzzle));
  }

  /**
   * Calls `release` with the direction and muzzle point of a shot. Scrambled by an EMP,
   * Santa's weapons spray, and some shots never make it out: `misfire` is reported instead.
   */
  private shoot(aim: Vec2, misfire: 'roundJammed' | 'presentFizzled', release: (dir: Vec2, muzzle: Vec2) => void): void {
    const santa = this.santa;
    const dir = santa.scrambled ? rotate(aim, range(this.rng, -EMP.santaSpread, EMP.santaSpread)) : aim;
    const muzzle = add(santa.pos, scale(dir, santa.radius + 0.15));
    if (santa.scrambled && this.rng() < EMP.santaFizzleChance) {
      this.emit({ type: misfire, pos: muzzle });
      return;
    }
    release(dir, muzzle);
  }

  private launchPresent(dir: Vec2, muzzle: Vec2): void {
    const santa = this.santa;
    this.emit({ type: 'presentFired', pos: muzzle });
    // Hugging a wall and throwing into it: the present bursts against the wall.
    const blocked = raycastBoxes(santa.pos, muzzle, this.solids, (b) => b.blocksShots);
    if (blocked) {
      this.explode(add(blocked.point, scale(blocked.normal, 0.05)), PRESENT.explosion, 'santa');
      return;
    }
    const shell = firstRingHit(santa.pos, muzzle, this.barriers);
    if (shell !== null) {
      this.explode(lerpVec(santa.pos, muzzle, Math.max(0, shell - 0.05)), PRESENT.explosion, 'santa');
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

  private tryInteract(): void {
    this.interactTarget()?.interact(this.deviceWorld(this.screen));
  }

  /** Spreads each pulse and scrambles whatever it reaches: Santa, enemies (a zero-damage 'emp' hit) and devices. */
  private stepPulses(dt: number): void {
    const santa = this.santa;
    for (const pulse of this.pulses) {
      pulse.age += dt;
      if (santa.alive && pulse.touches(santa, santa.pos, santa.radius)) {
        santa.scramble(EMP.scrambleTime);
        this.emit({ type: 'santaScrambled' });
      }
      for (const enemy of this.enemies) {
        if (!enemy.alive || !pulse.touches(enemy, enemy.pos, enemy.radius)) continue;
        enemy.scramble(EMP.scrambleTime);
        this.hitEnemy(enemy, { kind: 'emp', damage: 0, from: pulse.origin });
      }
      for (const device of this.devices) {
        if (device.alive && pulse.touches(device, device.pos, device.radius)) device.onPulse();
      }
    }
    this.pulses = this.pulses.filter((p) => !p.done);
  }

  private stepInterceptors(dt: number): void {
    for (const interceptor of this.interceptors) {
      if (stepInterceptor(interceptor, dt)) this.emit({ type: 'presentIntercepted', pos: { ...interceptor.pos } });
    }
    this.interceptors = this.interceptors.filter((i) => i.alive);
  }

  /** Santa cannot walk through a barrier except at its gap. */
  private keepBehindBarriers(): void {
    const santa = this.santa;
    for (const ring of this.barriers) santa.pos = constrainToRing(santa.prevPos, santa.pos, santa.radius, ring);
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

  /** Enemies who bled out this step die like any other. A kamikaze drone that blew itself up just leaves. */
  private reportBleedOuts(): void {
    for (const enemy of this.enemies) {
      if (enemy.alive || this.killsReported.has(enemy)) continue;
      if (!enemy.spent) this.onEnemyKilled(enemy);
      else if (this.hook.target === enemy) this.hook.target = null;
    }
  }

  /** A squad that has lost Santa radios for a drone; it launches from the caller. */
  private callDrones(dt: number, world: EnemyWorld): void {
    const call = this.droneSupport.update(dt, this.enemies, this.santa, world.canSee);
    if (!call) return;
    this.spawned.push(call.drone);
    const text = DRONE_CALLS[Math.floor(this.rng() * DRONE_CALLS.length)]!;
    this.emit({ type: 'droneCalled', enemyId: call.caller.id, pos: { ...call.caller.pos }, text });
  }

  private onEnemyKilled(enemy: Enemy): void {
    this.killsReported.add(enemy);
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
    for (const device of this.devices) {
      if (!device.alive || !device.solid) continue;
      santa.pos = this.pushOut(santa.pos, santa.radius, device);
      for (const enemy of this.enemies) {
        if (enemy.alive && !enemy.flying) enemy.pos = this.pushOut(enemy.pos, enemy.radius, device);
      }
    }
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

  /** Moves a body out of a device it overlaps (devices never move). */
  private pushOut(pos: Vec2, radius: number, device: Device): Vec2 {
    const push = overlapPush(device.pos, device.radius, pos, radius);
    return push ? resolveCircle(add(pos, push), radius, this.solids) : pos;
  }

  private deviceWorld(screen: ScreenTest): DeviceWorld {
    return {
      isOnScreen: (p, height) => screen.isOnScreen(p, height),
      emitPulse: (origin, radius, source) => this.emitPulse(origin, radius, source),
      emit: (event) => this.emit(event),
      enemyWithin: (p, radius) => this.enemies.some((e) => e.alive && distance(e.pos, p) <= radius + e.radius),
    };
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
      explode: (pos, explosive) => this.explode(pos, explosive, 'enemy'),
      presentsInFlight: () => this.presentsInFlight(),
      isTargeted: (present) => this.isTargeted(present),
      launchInterceptor: (from, target) => this.launchInterceptor(from, target),
      spawn: (enemy) => this.spawned.push(enemy),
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
