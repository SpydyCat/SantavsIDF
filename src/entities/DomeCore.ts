import { type Vec2, add, distance, fromAngle, scale } from '../core/math';
import type { RingWall } from '../world/ring';
import { Enemy, type EnemyWorld } from './Enemy';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';
import { makeBullet } from './Projectile';

export const DOME = {
  coreRadius: 1.7,
  screenHeight: 1.2,
  shellRadius: 6.5,
  gapHalfWidth: 0.42,
  /** Radians per second the shell's gap turns. */
  gapSpeed: 0.22,
  /** Overload added by one present explosion inside the shell: eight of them crack it. */
  overloadPerExplosion: 0.13,
  /** Seconds without an explosion inside before the overload starts to drain (longer than the present cooldown)... */
  drainDelay: 3,
  /** ...at this much per second. */
  drainRate: 0.03,
  /** Seconds on screen between bullet rings. */
  ringInterval: 2.6,
  /** The core flares this long before each ring, the last part of the interval. */
  ringWindup: 0.6,
  ringBullets: 14,
  bulletSpeed: 6.5,
  bulletDamage: 8,
  bulletLife: 1.2,
  /** Seconds on screen before the first purge, and between purges. */
  purgeFirst: 6,
  purgeInterval: 10,
  /** The purge's telegraph fills the whole shell before it goes off. */
  purgeFuse: 1.8,
  purgeDamage: 34,
} as const;

export type DomeState = 'dormant' | 'active' | 'cracked';

/**
 * THE IRON DOME's core. Dormant (and untouchable) while its batteries and
 * radar stand; then it raises an energy shell with one turning gap and
 * fights from inside it with bullet rings and purges. It cannot be damaged,
 * only overloaded: every present explosion inside the shell adds to the
 * overload, which drains when Santa lets up. Full overload cracks the dome.
 */
export class DomeCore extends Enemy {
  readonly type = 'domeCore' as const;
  state: DomeState = 'dormant';
  /** 0 → 1; the dome cracks at 1. */
  overload = 0;
  readonly shell: RingWall;
  private sinceExplosion = Infinity;
  private ringTimer = 0;
  private ringsFired = 0;
  private ringCharging = false;
  private purgeTimer = 0;

  constructor(pos: Vec2) {
    super(pos, DOME.coreRadius, 1);
    this.immovable = true;
    this.resistsHookStun = true;
    this.alerted = true;
    this.dropChance = 0;
    this.screenHeight = DOME.screenHeight;
    this.shell = { center: { ...pos }, radius: DOME.shellRadius, gapAngle: 0, gapHalfWidth: DOME.gapHalfWidth };
  }

  /** Raises the shell (its gap facing `gapAngle`) and starts fighting. */
  activate(gapAngle: number): void {
    this.state = 'active';
    this.shell.gapAngle = gapAngle;
    this.overload = 0;
    this.sinceExplosion = Infinity;
    this.ringTimer = DOME.ringInterval / 2;
    this.ringCharging = false;
    this.purgeTimer = DOME.purgeFirst;
  }

  /** 0 → 1 while the core flares before a bullet ring; 0 otherwise. */
  get ringCharge(): number {
    return this.ringCharging ? Math.min(1, 1 - this.ringTimer / DOME.ringWindup) : 0;
  }

  /** True if `p` lies inside the shell. */
  insideShell(p: Vec2): boolean {
    return distance(p, this.shell.center) < this.shell.radius;
  }

  /** One of Santa's presents went off inside the shell. */
  absorb(): void {
    if (this.state !== 'active') return;
    this.overload = Math.min(1, this.overload + DOME.overloadPerExplosion);
    this.sinceExplosion = 0;
  }

  /** Full overload: the dome is finished. */
  crack(): void {
    this.state = 'cracked';
    this.health.damage(this.health.current);
  }

  /** Nothing hurts the core directly; hits only flash it. */
  override receiveHit(_hit: Hit): HitOutcome {
    if (!this.alive) return NO_EFFECT;
    this.flashTimer = 0.1;
    return { dealt: 0, blocked: true };
  }

  override tick(dt: number, world: EnemyWorld): void {
    // The gap keeps turning and the overload keeps draining even while the core is stunned.
    if (this.state === 'active') {
      this.shell.gapAngle = (this.shell.gapAngle + DOME.gapSpeed * dt) % (Math.PI * 2);
      this.sinceExplosion += dt;
      if (this.sinceExplosion > DOME.drainDelay) this.overload = Math.max(0, this.overload - DOME.drainRate * dt);
    }
    super.tick(dt, world);
  }

  protected think(dt: number, world: EnemyWorld): void {
    if (this.state !== 'active' || this.scrambled || !world.santa.alive || !this.onScreen(world)) {
      this.cancelRingWindup();
      return;
    }
    this.ringTimer -= dt;
    if (!this.ringCharging && this.ringTimer <= DOME.ringWindup) {
      this.ringCharging = true;
      this.announce(world, 'windup');
    }
    if (this.ringTimer <= 0) this.fireRing(world);
    this.purgeTimer -= dt;
    if (this.purgeTimer <= 0) this.purge(world);
  }

  /** A flare the player may not have seen does not count: it starts again once the core is back in view. */
  private cancelRingWindup(): void {
    if (!this.ringCharging) return;
    this.ringCharging = false;
    this.ringTimer = DOME.ringWindup;
  }

  private fireRing(world: EnemyWorld): void {
    this.ringTimer = DOME.ringInterval;
    this.ringCharging = false;
    const step = (Math.PI * 2) / DOME.ringBullets;
    // Every other ring is turned half a step, so standing still in a gap does not work twice.
    const offset = (this.ringsFired++ % 2) * (step / 2);
    for (let i = 0; i < DOME.ringBullets; i++) {
      const dir = fromAngle(offset + i * step);
      const muzzle = add(this.pos, scale(dir, this.radius + 0.2));
      world.fire(makeBullet(muzzle, dir, DOME.bulletSpeed, DOME.bulletDamage, DOME.bulletLife));
    }
    this.announce(world, 'strike');
  }

  private purge(world: EnemyWorld): void {
    this.purgeTimer = DOME.purgeInterval;
    world.markBlast({
      kind: 'pulse',
      pos: { ...this.pos },
      origin: { ...this.pos },
      radius: DOME.shellRadius - 0.3,
      fuse: DOME.purgeFuse,
      damage: DOME.purgeDamage,
    });
    this.announce(world, 'windup');
  }
}
