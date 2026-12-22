import { type Vec2, add, angleOf, clamp, damp, distance, length, lerpVec, normalize, rotate, scale, sub } from '../core/math';
import { range } from '../core/random';
import { Enemy, type EnemyWorld } from './Enemy';
import type { Hit, HitOutcome } from './hits';

export const DRONE = {
  radius: 0.4,
  health: 22,
  speed: 5,
  /** How quickly the drone's velocity follows where it wants to go. */
  steering: 4,
  /** Drones see from above: no line of sight needed. */
  sightRange: 13,
  /** Drops its bomb once this close to Santa (ground distance). */
  dropRange: 1.4,
  blastRadius: 1.7,
  /** The ground circle's warning. The center kills; further out, shrapnel wounds (Design Doc §4.6). */
  blastFuse: 1.15,
  blastDamage: 30,
  cooldownMin: 2.6,
  cooldownMax: 3.4,
  /** After a drop it backs off this far from Santa before coming round again. */
  retreatDistance: 5,
  /** Keeps clear of the level's outer walls. */
  boundsMargin: 1.5,
  /** Flight height, and how far the body reaches above and below it (for rounds). */
  altitude: 2.2,
  hullHalfHeight: 0.35,
} as const;

export type DroneState = 'idle' | 'approach' | 'retreat';

/** Small bomb drone (EMP level). Flies over cover and marks its drop with a ground circle. */
export class Drone extends Enemy {
  readonly type = 'drone' as const;
  state: DroneState = 'idle';
  vel: Vec2 = { x: 0, z: 0 };
  private cooldown = 0.5;
  private retreatGoal: Vec2 = { x: 0, z: 0 };

  constructor(spawn: Vec2) {
    super(spawn, DRONE.radius, DRONE.health);
    this.flying = true;
    this.screenHeight = DRONE.altitude;
    this.hullBottom = DRONE.altitude - DRONE.hullHalfHeight;
    this.hullTop = DRONE.altitude + DRONE.hullHalfHeight;
    this.dropChance = 0.15;
  }

  /** An EMP pulse fries the drone's electronics: it drops out of the sky. */
  override receiveHit(hit: Hit): HitOutcome {
    if (hit.kind === 'emp') return super.receiveHit({ ...hit, damage: this.health.current });
    return super.receiveHit(hit);
  }

  protected think(dt: number, world: EnemyWorld): void {
    this.cooldown -= dt;
    const santa = world.santa;
    switch (this.state) {
      case 'idle':
        if (santa.alive && distance(this.pos, santa.pos) <= DRONE.sightRange) this.alert();
        if (this.alerted) this.state = 'approach';
        this.fly(this.pos, dt, world);
        break;
      case 'approach':
        this.fly(this.approachGoal(world), dt, world);
        if (this.canDrop(world)) this.drop(world);
        break;
      case 'retreat':
        this.fly(this.retreatGoal, dt, world);
        if (this.cooldown <= 0) this.state = 'approach';
        break;
    }
  }

  /** Where the drone heads while it is not retreating: straight at Santa. */
  protected approachGoal(world: EnemyWorld): Vec2 {
    return world.santa.pos;
  }

  private canDrop(world: EnemyWorld): boolean {
    const santa = world.santa;
    return (
      this.cooldown <= 0 &&
      santa.alive &&
      distance(this.pos, santa.pos) <= DRONE.dropRange &&
      this.onScreen(world)
    );
  }

  private drop(world: EnemyWorld): void {
    const santa = world.santa;
    world.markBlast({
      pos: { ...santa.pos },
      origin: { ...this.pos },
      radius: DRONE.blastRadius,
      fuse: DRONE.blastFuse,
      damage: DRONE.blastDamage,
    });
    this.announce(world, 'strike');
    world.bark(this, 'bomb');
    this.cooldown = range(world.rng, DRONE.cooldownMin, DRONE.cooldownMax);
    this.retreatGoal = this.pickRetreat(world);
    this.state = 'retreat';
  }

  /** A point `retreatDistance` from Santa, off to one side of where the drone came from. */
  private pickRetreat(world: EnemyWorld): Vec2 {
    const santa = world.santa.pos;
    const away = sub(this.pos, santa);
    const base = length(away) > 1e-6 ? normalize(away) : { x: 0, z: -1 };
    const dir = rotate(base, range(world.rng, -1.2, 1.2));
    return this.clampToBounds(add(santa, scale(dir, DRONE.retreatDistance)), world);
  }

  /** Steers toward `goal`, slowing down on arrival. Walls do not matter up here. */
  private fly(goal: Vec2, dt: number, world: EnemyWorld): void {
    const offset = sub(goal, this.pos);
    const d = length(offset);
    const wanted = d > 1e-6 ? scale(offset, (DRONE.speed * Math.min(1, d / 1.5)) / d) : { x: 0, z: 0 };
    this.vel = lerpVec(this.vel, wanted, damp(DRONE.steering, dt));
    this.pos = this.clampToBounds(add(this.pos, scale(this.vel, dt)), world);
    if (length(this.vel) > 0.3) this.facing = angleOf(this.vel);
  }

  private clampToBounds(p: Vec2, world: EnemyWorld): Vec2 {
    const b = world.bounds;
    const m = DRONE.boundsMargin;
    return { x: clamp(p.x, b.minX + m, b.maxX - m), z: clamp(p.z, b.minZ + m, b.maxZ - m) };
  }
}
