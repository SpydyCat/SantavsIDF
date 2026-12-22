import { type Vec2, angleDifference, angleOf, distance, length, sub, turnToward } from '../core/math';
import { Enemy, type EnemyWorld } from './Enemy';
import { InterceptorDrone } from './InterceptorDrone';

export const RADAR_TRUCK = {
  radius: 1.5,
  health: 480,
  /** Rifle rounds spark off the truck: presents are the answer to armor. */
  armor: 0.8,
  speed: 3,
  /** How quickly the truck swings round toward its next waypoint. */
  turnRate: 2.2,
  screenHeight: 1.6,
  /** Radians per second the radar sweeps while searching. */
  sweepSpeed: 1.0,
  coneRange: 13,
  coneHalfAngle: 0.32,
  /** Seconds Santa must stay in the cone before it locks on. Meanwhile the cone slews onto him. */
  lockTime: 0.7,
  /** Once locked, the cone follows Santa this long... */
  trackTime: 2.4,
  /** ...turning at most this fast (while locking too): a dash sideways can still slip out of it... */
  trackTurnRate: 2.6,
  /** ...and calls a strike this often. */
  strikeInterval: 1.1,
  /** After tracking, the radar sweeps again but cannot lock for this long. */
  cooldown: 2.5,
  maxDrones: 3,
  missileRadius: 1.8,
  missileFuse: 1.4,
  missileDamage: 18,
} as const;

export type RadarState = 'sweep' | 'locking' | 'tracking' | 'cooldown';

/**
 * THE IRON DOME, phase 2: a radar truck that drives a loop around the dome.
 * Its cone sweeps the arena; if it holds Santa in sight for a moment it
 * locks on, calls missile strikes from the dome at him and launches an
 * interceptor drone to guard the truck. Cover breaks its line of sight; an
 * EMP pulse blinds it and stops the truck.
 */
export class RadarTruck extends Enemy {
  readonly type = 'radarTruck' as const;
  state: RadarState = 'sweep';
  /** Heading of the radar cone. */
  radarAngle: number;
  private waypoint = 0;
  private stateTimer = 0;
  private strikeTimer = 0;
  private readonly drones: InterceptorDrone[] = [];

  /** `route` is a closed loop of waypoints; `base` is where its strikes and drones launch from (the dome). */
  constructor(
    private readonly route: readonly Vec2[],
    private readonly base: Vec2,
  ) {
    const start = route[0];
    if (!start) throw new Error('RadarTruck needs a route');
    super(start, RADAR_TRUCK.radius, RADAR_TRUCK.health);
    this.immovable = true;
    this.resistsHookStun = true;
    this.armor = RADAR_TRUCK.armor;
    this.alerted = true;
    this.dropChance = 0;
    this.screenHeight = RADAR_TRUCK.screenHeight;
    this.waypoint = 1 % route.length;
    this.facing = angleOf(sub(this.target, start));
    this.radarAngle = this.facing;
  }

  /** Whether the cone is drawn and searching (an EMP blinds it). */
  get radarOn(): boolean {
    return this.alive && !this.scrambled && !this.stunned;
  }

  /** True if Santa stands where the cone can see him: in range, inside the cone, not behind cover. */
  sees(world: EnemyWorld): boolean {
    const santa = world.santa;
    if (!santa.alive || distance(this.pos, santa.pos) > RADAR_TRUCK.coneRange) return false;
    const off = Math.abs(angleDifference(this.radarAngle, angleOf(sub(santa.pos, this.pos))));
    return off <= RADAR_TRUCK.coneHalfAngle && world.canSee(this.pos, santa.pos);
  }

  protected think(dt: number, world: EnemyWorld): void {
    if (this.scrambled) {
      this.state = 'sweep';
      return;
    }
    this.drive(dt);
    this.updateRadar(dt, world);
  }

  protected override interrupt(): void {
    this.state = 'sweep';
  }

  private get target(): Vec2 {
    return this.route[this.waypoint] ?? this.pos;
  }

  private drive(dt: number): void {
    const toTarget = sub(this.target, this.pos);
    const d = length(toTarget);
    const step = RADAR_TRUCK.speed * dt;
    if (d <= step) {
      this.pos = { ...this.target };
      this.waypoint = (this.waypoint + 1) % this.route.length;
      return;
    }
    this.pos = { x: this.pos.x + (toTarget.x / d) * step, z: this.pos.z + (toTarget.z / d) * step };
    this.facing = turnToward(this.facing, angleOf(toTarget), RADAR_TRUCK.turnRate * dt);
  }

  private updateRadar(dt: number, world: EnemyWorld): void {
    this.stateTimer -= dt;
    // Only what the player can see may lock on (no off-screen hits).
    const seen = this.onScreen(world) && this.sees(world);
    switch (this.state) {
      case 'sweep':
        this.radarAngle += RADAR_TRUCK.sweepSpeed * dt;
        if (!seen) return;
        this.state = 'locking';
        this.stateTimer = RADAR_TRUCK.lockTime;
        this.announce(world, 'windup');
        return;
      case 'locking':
        if (!seen) {
          this.state = 'sweep';
          return;
        }
        this.follow(world, dt);
        if (this.stateTimer <= 0) this.lockOn(world);
        return;
      case 'tracking':
        this.follow(world, dt);
        this.strikeTimer -= dt;
        if (!seen || this.stateTimer <= 0) {
          this.state = 'cooldown';
          this.stateTimer = RADAR_TRUCK.cooldown;
          return;
        }
        if (this.strikeTimer <= 0) this.strike(world);
        return;
      case 'cooldown':
        this.radarAngle += RADAR_TRUCK.sweepSpeed * dt;
        if (this.stateTimer <= 0) this.state = 'sweep';
        return;
    }
  }

  /** Turns the cone toward Santa, no faster than the radar can slew. */
  private follow(world: EnemyWorld, dt: number): void {
    const toSanta = angleOf(sub(world.santa.pos, this.pos));
    this.radarAngle = turnToward(this.radarAngle, toSanta, RADAR_TRUCK.trackTurnRate * dt);
  }

  private lockOn(world: EnemyWorld): void {
    this.state = 'tracking';
    this.stateTimer = RADAR_TRUCK.trackTime;
    world.emit({ type: 'radarLock', enemyId: this.id, pos: { ...this.pos } });
    this.strike(world);
    this.launchDrone(world);
  }

  private strike(world: EnemyWorld): void {
    this.strikeTimer = RADAR_TRUCK.strikeInterval;
    world.markBlast({
      kind: 'missile',
      pos: { ...world.santa.pos },
      origin: { ...this.base },
      radius: RADAR_TRUCK.missileRadius,
      fuse: RADAR_TRUCK.missileFuse,
      damage: RADAR_TRUCK.missileDamage,
    });
    this.announce(world, 'strike');
  }

  private launchDrone(world: EnemyWorld): void {
    if (this.drones.filter((d) => d.alive).length >= RADAR_TRUCK.maxDrones) return;
    const drone = new InterceptorDrone({ ...this.base }, this);
    drone.alert();
    this.drones.push(drone);
    world.spawn(drone);
  }
}
