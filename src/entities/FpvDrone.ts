import { type Vec2, add, angleOf, clamp, damp, distance, length, lerp, lerpVec, normalize, scale, sub } from '../core/math';
import { Enemy, type EnemyWorld } from './Enemy';
import type { Hit, HitOutcome } from './hits';

/**
 * The kamikaze drone (FPV): a cheap one-way drone that flies over cover,
 * locks on with a red line and a rising whine, then dives (Design Doc §4.6).
 */
export const FPV = {
  radius: 0.3,
  /** One 5.56 round brings it down. */
  health: 8,
  speed: 6.5,
  /** How quickly its velocity follows where it wants to go. */
  steering: 5,
  /** Sees from above: no line of sight needed. */
  sightRange: 16,
  /** Starts its lock this close to Santa, and only on screen. */
  lockRange: 7,
  /** The warning: the red line follows Santa this long, then the dive commits to where he stands. */
  windup: 0.8,
  diveSpeed: 16,
  /** It flies on this far past the point it locked before it blows anyway. */
  overshoot: 1.5,
  /** Blows when its body touches Santa's. The center kills; further out it wounds. */
  explosion: { radius: 1.4, damage: 32 },
  /** Cruising height, and the chest height it dives down to. */
  altitude: 1.7,
  diveHeight: 1.2,
  hullHalfHeight: 0.2,
  /** Keeps clear of the level's outer walls. */
  boundsMargin: 1.5,
} as const;

export type FpvState = 'idle' | 'approach' | 'lock' | 'dive';

export class FpvDrone extends Enemy {
  readonly type = 'fpvDrone' as const;
  state: FpvState = 'idle';
  vel: Vec2 = { x: 0, z: 0 };
  /** Height above the ground; it drops toward chest height in the dive. */
  altitude: number = FPV.altitude;
  /** Where the red line ends: on Santa during the lock, on the committed point in the dive. */
  target: Vec2 = { x: 0, z: 0 };
  private timer = 0;
  private diveDir: Vec2 = { x: 0, z: 1 };
  private diveLength = 0;
  private diveLeft = 0;

  constructor(spawn: Vec2) {
    super(spawn, FPV.radius, FPV.health);
    this.flying = true;
    this.dropChance = 0;
    this.setAltitude(FPV.altitude);
  }

  /** How far through the lock it is (0 to 1); 0 outside it. */
  get lockProgress(): number {
    return this.state === 'lock' ? 1 - this.timer / FPV.windup : 0;
  }

  /** An EMP pulse fries it like any drone. */
  override receiveHit(hit: Hit): HitOutcome {
    if (hit.kind === 'emp') return super.receiveHit({ ...hit, damage: this.health.current });
    return super.receiveHit(hit);
  }

  protected think(dt: number, world: EnemyWorld): void {
    const santa = world.santa;
    switch (this.state) {
      case 'idle':
        if (santa.alive && distance(this.pos, santa.pos) <= FPV.sightRange) this.alert();
        if (this.alerted) this.state = 'approach';
        this.fly(this.pos, dt, world);
        break;
      case 'approach':
        this.fly(santa.pos, dt, world);
        if (this.canLock(world)) this.startLock(world);
        break;
      case 'lock':
        this.lock(dt, world);
        break;
      case 'dive':
        this.dive(dt, world);
        break;
    }
  }

  /** A stun breaks the lock or the dive: it has to come round again. */
  protected override interrupt(): void {
    if (this.state === 'lock' || this.state === 'dive') this.state = 'approach';
  }

  private canLock(world: EnemyWorld): boolean {
    const santa = world.santa;
    return santa.alive && distance(this.pos, santa.pos) <= FPV.lockRange && this.onScreen(world);
  }

  private startLock(world: EnemyWorld): void {
    this.state = 'lock';
    this.timer = FPV.windup;
    this.target = { ...world.santa.pos };
    this.announce(world, 'windup');
    world.bark(this, 'windup');
  }

  /** Hovers with the red line on Santa. Leaving the screen breaks the lock (no off-screen hits). */
  private lock(dt: number, world: EnemyWorld): void {
    const santa = world.santa;
    if (!santa.alive || !this.onScreen(world)) {
      this.state = 'approach';
      return;
    }
    this.fly(this.pos, dt, world);
    this.target = { ...santa.pos };
    this.facing = angleOf(sub(this.target, this.pos));
    this.timer -= dt;
    if (this.timer <= 0) this.startDive(world);
  }

  private startDive(world: EnemyWorld): void {
    const offset = sub(this.target, this.pos);
    this.diveDir = length(offset) > 1e-6 ? normalize(offset) : { x: 0, z: 1 };
    this.diveLength = length(offset) + FPV.overshoot;
    this.diveLeft = this.diveLength;
    this.vel = scale(this.diveDir, FPV.diveSpeed);
    this.state = 'dive';
    this.announce(world, 'strike');
  }

  /** Straight along the committed line, down to chest height; it blows on contact or at the end of the line. */
  private dive(dt: number, world: EnemyWorld): void {
    const step = Math.min(FPV.diveSpeed * dt, this.diveLeft);
    this.pos = this.clampToBounds(add(this.pos, scale(this.diveDir, step)), world);
    this.diveLeft -= step;
    this.setAltitude(lerp(FPV.altitude, FPV.diveHeight, 1 - this.diveLeft / this.diveLength));
    const santa = world.santa;
    const touching = santa.alive && distance(this.pos, santa.pos) <= this.radius + santa.radius;
    if (touching || this.diveLeft <= 0) {
      world.explode({ ...this.pos }, FPV.explosion);
      this.expend();
    }
  }

  /** Steers toward `goal`, slowing down on arrival, and climbs back to cruising height. */
  private fly(goal: Vec2, dt: number, world: EnemyWorld): void {
    const offset = sub(goal, this.pos);
    const d = length(offset);
    const wanted = d > 1e-6 ? scale(offset, (FPV.speed * Math.min(1, d / 1.5)) / d) : { x: 0, z: 0 };
    this.vel = lerpVec(this.vel, wanted, damp(FPV.steering, dt));
    this.pos = this.clampToBounds(add(this.pos, scale(this.vel, dt)), world);
    if (length(this.vel) > 0.3) this.facing = angleOf(this.vel);
    this.setAltitude(Math.min(FPV.altitude, this.altitude + dt));
  }

  private setAltitude(height: number): void {
    this.altitude = height;
    this.screenHeight = height;
    this.hullBottom = height - FPV.hullHalfHeight;
    this.hullTop = height + FPV.hullHalfHeight;
  }

  private clampToBounds(p: Vec2, world: EnemyWorld): Vec2 {
    const b = world.bounds;
    const m = FPV.boundsMargin;
    return { x: clamp(p.x, b.minX + m, b.maxX - m), z: clamp(p.z, b.minZ + m, b.maxZ - m) };
  }
}
