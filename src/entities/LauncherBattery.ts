import { type Vec2, add, clamp, distance, fromAngle, scale } from '../core/math';
import { range } from '../core/random';
import { Enemy, type EnemyWorld } from './Enemy';
import type { Projectile } from './Projectile';

export const LAUNCHER = {
  radius: 1.3,
  health: 200,
  /** Rifle rounds spark off the pods: presents are the answer to armor. */
  armor: 0.8,
  screenHeight: 1.3,
  turnRate: 1.5,
  /** Presents flying inside this ring can be intercepted... */
  coverage: 9,
  /** ...unless they are this close to the battery: too close to engage. */
  minRange: 3.5,
  /** Interceptors ready to launch. */
  magazine: 4,
  /** Seconds to reload one interceptor. */
  reload: 0.8,
  /** Seconds between two launches. */
  launchInterval: 0.15,
  /** Seconds on screen between missile salvos at Santa. */
  salvoInterval: 5,
  /** The pods glow before a salvo. */
  windup: 0.9,
  salvoSize: 3,
  /** Seconds between the missiles of one salvo. */
  salvoSpacing: 0.3,
  missileRadius: 1.8,
  missileFuse: 1.5,
  missileDamage: 18,
  /** The second missile aims where Santa will be this many seconds from now. */
  lead: 0.8,
  /** The third lands up to this far from Santa. */
  spread: 2.5,
} as const;

export type LauncherState = 'idle' | 'windup' | 'firing';

/**
 * THE IRON DOME, phase 1: a battery of interceptor pods. It shoots Santa's
 * presents out of the air while they fly inside its coverage ring (until its
 * magazine runs dry), and fires telegraphed missile salvos at him.
 */
export class LauncherBattery extends Enemy {
  readonly type = 'launcherBattery' as const;
  state: LauncherState = 'idle';
  /** Interceptors ready to launch. */
  magazine: number = LAUNCHER.magazine;
  private reloadTimer = 0;
  private launchTimer = 0;
  private salvoTimer: number;
  private stateTimer = 0;
  private shotsLeft = 0;

  /** `firstSalvo` (seconds on screen) staggers the batteries so they do not all fire together. */
  constructor(pos: Vec2, facing: number, firstSalvo: number) {
    super(pos, LAUNCHER.radius, LAUNCHER.health);
    this.facing = facing;
    this.immovable = true;
    this.resistsHookStun = true;
    this.armor = LAUNCHER.armor;
    this.alerted = true;
    this.dropChance = 0;
    this.screenHeight = LAUNCHER.screenHeight;
    this.salvoTimer = firstSalvo;
  }

  protected think(dt: number, world: EnemyWorld): void {
    this.turnTo(world.santa.pos, LAUNCHER.turnRate, dt);
    this.reload(dt);
    // Scrambled electronics or out of sight: no interceptions, no salvos.
    if (this.scrambled || !this.onScreen(world)) {
      this.interrupt();
      return;
    }
    this.intercept(dt, world);
    this.updateSalvo(dt, world);
  }

  protected override interrupt(): void {
    if (this.state === 'idle') return;
    this.state = 'idle';
    this.salvoTimer = LAUNCHER.salvoInterval / 2;
  }

  private reload(dt: number): void {
    if (this.magazine >= LAUNCHER.magazine) {
      this.reloadTimer = 0;
      return;
    }
    this.reloadTimer += dt;
    if (this.reloadTimer < LAUNCHER.reload) return;
    this.reloadTimer -= LAUNCHER.reload;
    this.magazine++;
  }

  private intercept(dt: number, world: EnemyWorld): void {
    this.launchTimer = Math.max(0, this.launchTimer - dt);
    if (this.magazine === 0 || this.launchTimer > 0) return;
    const target = this.pickTarget(world);
    if (!target) return;
    world.launchInterceptor(this.pos, target);
    this.magazine--;
    this.launchTimer = LAUNCHER.launchInterval;
  }

  /** The nearest present in coverage that nobody is chasing yet. */
  private pickTarget(world: EnemyWorld): Projectile | null {
    let best: Projectile | null = null;
    let bestDistance = Infinity;
    for (const present of world.presentsInFlight()) {
      const d = distance(present.pos, this.pos);
      if (d > LAUNCHER.coverage || d < LAUNCHER.minRange || d >= bestDistance || world.isTargeted(present)) continue;
      best = present;
      bestDistance = d;
    }
    return best;
  }

  private updateSalvo(dt: number, world: EnemyWorld): void {
    this.stateTimer -= dt;
    switch (this.state) {
      case 'idle':
        if (!world.santa.alive) return;
        this.salvoTimer -= dt;
        if (this.salvoTimer > 0) return;
        this.state = 'windup';
        this.stateTimer = LAUNCHER.windup;
        this.announce(world, 'windup');
        return;
      case 'windup':
        if (this.stateTimer > 0) return;
        this.state = 'firing';
        this.shotsLeft = LAUNCHER.salvoSize;
        this.stateTimer = 0;
        return;
      case 'firing':
        if (this.stateTimer > 0) return;
        this.fireMissile(world);
        this.stateTimer = LAUNCHER.salvoSpacing;
        if (--this.shotsLeft > 0) return;
        this.state = 'idle';
        this.salvoTimer = LAUNCHER.salvoInterval;
        return;
    }
  }

  private fireMissile(world: EnemyWorld): void {
    const santa = world.santa;
    if (!santa.alive) return;
    const n = LAUNCHER.salvoSize - this.shotsLeft;
    let at = santa.pos;
    if (n === 1) at = add(santa.pos, scale(santa.vel, LAUNCHER.lead));
    if (n === 2) at = add(santa.pos, scale(fromAngle(range(world.rng, -Math.PI, Math.PI)), range(world.rng, 1, LAUNCHER.spread)));
    const b = world.bounds;
    world.markBlast({
      kind: 'missile',
      pos: { x: clamp(at.x, b.minX + 1, b.maxX - 1), z: clamp(at.z, b.minZ + 1, b.maxZ - 1) },
      origin: { ...this.pos },
      radius: LAUNCHER.missileRadius,
      fuse: LAUNCHER.missileFuse,
      damage: LAUNCHER.missileDamage,
    });
    this.announce(world, 'strike');
  }
}
