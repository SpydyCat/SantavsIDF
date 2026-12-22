import { type Vec2, add, angleOf, distance, fromAngle, lerpVec, normalize, rotate, scale, sub } from '../core/math';
import { range } from '../core/random';
import { segmentCircleT } from '../systems/combat';
import { raycastBoxes } from '../world/collision';
import { IDF_ARMOR } from './armor';
import { MUZZLE_HEIGHT, stray } from './ballistics';
import { CENTER_MASS } from './body';
import { Enemy, type EnemyWorld } from './Enemy';
import { makeBullet } from './Projectile';

export const TECH_SOLDIER = {
  radius: 0.45,
  speed: 3.4,
  turnRate: 8,
  sightRange: 13,
  /** Starts a windup only within this range of Santa. */
  fireRange: 12,
  /** Tries to keep Santa between these distances. */
  preferredMin: 4.5,
  preferredMax: 9,
  /** Laser sight time: it follows Santa for `windupTrack`, then holds still until it fires. */
  windup: 0.8,
  windupTrack: 0.5,
  burstCount: 3,
  burstInterval: 0.11,
  /** Random spread of each bullet, radians either side: across, and up or down. */
  spread: 0.045,
  verticalSpread: 0.05,
  /** Scrambled by an EMP: the laser sight swings this far either side, this fast, and bullets spray. */
  scrambledWobble: 0.35,
  scrambledWobbleRate: 11,
  scrambledSpread: 0.25,
  bulletSpeed: 14,
  cooldownMin: 1.1,
  cooldownMax: 1.7,
  laserLength: 22,
} as const;

export type TechSoldierState = 'idle' | 'chase' | 'windup' | 'burst' | 'cooldown';

/** Rifleman with a laser sight (EMP level). Always shows its aim before a short burst. */
export class TechSoldier extends Enemy {
  readonly type = 'techSoldier' as const;
  state: TechSoldierState = 'idle';
  /** Unit aim of the laser sight and the burst (includes any EMP wobble). */
  aim: Vec2 = { x: 0, z: 1 };
  /** Where the soldier means to aim: at Santa while tracking, then held when locked. */
  private intendedAim: Vec2 = { x: 0, z: 1 };
  private wobblePhase = 0;
  /** Where the laser sight stops: on Santa, on the first wall, or at its full length. */
  laserEnd: Vec2 = { x: 0, z: 0 };
  private stateTimer = 0;
  private shotsLeft = 0;
  private strafeSign = 1;
  private strafeTimer = 0;

  constructor(spawn: Vec2, facing = 0) {
    super(spawn, TECH_SOLDIER.radius, 'person', IDF_ARMOR);
    this.facing = facing;
    this.aim = fromAngle(facing);
    this.intendedAim = this.aim;
  }

  /** 0 → 1 over the windup, for the laser's look. */
  get windupProgress(): number {
    return this.state === 'windup' ? 1 - this.stateTimer / TECH_SOLDIER.windup : 0;
  }

  /** True during the last part of the windup, when the aim no longer follows Santa. */
  get aimLocked(): boolean {
    return this.state === 'windup' && this.stateTimer <= TECH_SOLDIER.windup - TECH_SOLDIER.windupTrack;
  }

  protected think(dt: number, world: EnemyWorld): void {
    this.stateTimer -= dt;
    switch (this.state) {
      case 'idle':
        this.lookForSanta(world, TECH_SOLDIER.sightRange);
        if (this.alerted) this.state = 'chase';
        break;
      case 'chase':
        this.reposition(dt, world);
        if (this.canStartWindup(world)) this.startWindup(world);
        break;
      case 'windup':
        this.windup(dt, world);
        break;
      case 'burst':
        this.burst(world);
        break;
      case 'cooldown':
        this.reposition(dt, world);
        if (this.stateTimer <= 0) this.state = 'chase';
        break;
    }
  }

  protected override interrupt(): void {
    if (this.state === 'windup' || this.state === 'burst') this.enterCooldown(0.6);
  }

  private canStartWindup(world: EnemyWorld): boolean {
    const santa = world.santa;
    return (
      santa.alive &&
      this.onScreen(world) &&
      distance(this.pos, santa.pos) <= TECH_SOLDIER.fireRange &&
      world.canSee(this.pos, santa.pos)
    );
  }

  private startWindup(world: EnemyWorld): void {
    this.state = 'windup';
    this.stateTimer = TECH_SOLDIER.windup;
    this.aimAt(world.santa.pos);
    this.applyWobble(0);
    this.updateLaser(world);
    this.announce(world, 'windup');
    world.bark(this, 'windup');
  }

  private windup(dt: number, world: EnemyWorld): void {
    if (!this.onScreen(world)) return this.enterCooldown(0.4);
    if (!this.aimLocked) this.aimAt(world.santa.pos);
    this.applyWobble(dt);
    this.updateLaser(world);
    if (this.stateTimer <= 0) {
      this.state = 'burst';
      this.shotsLeft = TECH_SOLDIER.burstCount;
      this.stateTimer = 0;
    }
  }

  private burst(world: EnemyWorld): void {
    if (this.stateTimer > 0) return;
    // A burst stops the moment the shooter leaves the screen.
    if (!this.onScreen(world)) return this.enterCooldown(this.randomCooldown(world));
    // Wounded arms shake the aim; a scrambled sight sprays.
    const shake = this.wounds?.spreadFactor ?? 1;
    const spread = (this.scrambled ? TECH_SOLDIER.scrambledSpread : TECH_SOLDIER.spread) * shake;
    const verticalSpread = (this.scrambled ? TECH_SOLDIER.scrambledSpread : TECH_SOLDIER.verticalSpread) * shake;
    const dir = rotate(this.aim, range(world.rng, -spread, spread));
    const muzzle = add(this.pos, scale(this.aim, this.radius + 0.25));
    // Aimed at Santa's center mass, then off by up to the vertical spread.
    const aimSlope = (CENTER_MASS - MUZZLE_HEIGHT) / Math.max(1, distance(muzzle, world.santa.pos));
    world.fire(makeBullet(muzzle, dir, TECH_SOLDIER.bulletSpeed, aimSlope + stray(world.rng) * verticalSpread));
    this.announce(world, 'strike');
    this.shotsLeft--;
    this.stateTimer = TECH_SOLDIER.burstInterval;
    if (this.shotsLeft <= 0) this.enterCooldown(this.randomCooldown(world));
  }

  private enterCooldown(seconds: number): void {
    this.state = 'cooldown';
    this.shotsLeft = 0;
    this.stateTimer = seconds;
  }

  private randomCooldown(world: EnemyWorld): number {
    return range(world.rng, TECH_SOLDIER.cooldownMin, TECH_SOLDIER.cooldownMax);
  }

  private aimAt(target: Vec2): void {
    const offset = sub(target, this.pos);
    if (offset.x === 0 && offset.z === 0) return;
    this.intendedAim = normalize(offset);
  }

  /** A scrambled laser sight swings back and forth around where the soldier means to aim. */
  private applyWobble(dt: number): void {
    this.wobblePhase += dt * TECH_SOLDIER.scrambledWobbleRate;
    const wobble = this.scrambled ? Math.sin(this.wobblePhase) * TECH_SOLDIER.scrambledWobble : 0;
    this.aim = rotate(this.intendedAim, wobble);
    this.facing = angleOf(this.aim);
  }

  /** The laser stops where the burst would: on Santa if he is in its path, else on the first wall. */
  private updateLaser(world: EnemyWorld): void {
    const far = add(this.pos, scale(this.aim, TECH_SOLDIER.laserLength));
    const wall = raycastBoxes(this.pos, far, world.solids, (b) => b.blocksShots);
    let t = wall ? wall.t : 1;
    const santa = world.santa;
    const onSanta = santa.alive ? segmentCircleT(this.pos, far, santa.pos, santa.radius) : null;
    if (onSanta !== null && onSanta < t) t = onSanta;
    this.laserEnd = lerpVec(this.pos, far, t);
  }

  /** Keeps Santa at a comfortable range: closes in, backs off, or strafes. */
  private reposition(dt: number, world: EnemyWorld): void {
    const santa = world.santa;
    const toSanta = sub(santa.pos, this.pos);
    const d = distance(this.pos, santa.pos);
    const inSight = world.canSee(this.pos, santa.pos);
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeSign = world.rng() < 0.5 ? -1 : 1;
      this.strafeTimer = range(world.rng, 1.0, 2.0);
    }

    if (!inSight || d > TECH_SOLDIER.preferredMax) {
      this.approachSanta(TECH_SOLDIER.speed, dt, world);
    } else if (d < TECH_SOLDIER.preferredMin) {
      this.walk(normalize(scale(toSanta, -1)), TECH_SOLDIER.speed, dt, world);
    } else {
      const side = rotate(normalize(toSanta), (Math.PI / 2) * this.strafeSign);
      this.walk(side, TECH_SOLDIER.speed * 0.6, dt, world);
    }
    if (inSight) this.turnTo(santa.pos, TECH_SOLDIER.turnRate, dt);
    else this.turnTo(add(this.pos, sub(this.pos, this.prevPos)), TECH_SOLDIER.turnRate, dt);
  }
}
