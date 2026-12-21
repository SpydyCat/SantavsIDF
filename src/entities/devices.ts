import { type Vec2, distance } from '../core/math';
import { Health } from './Health';
import type { Hit } from './hits';

export type DeviceKind = 'empCanister' | 'jammer' | 'relay';

/** What a device can do in the world. */
export interface DeviceWorld {
  /** The no-off-screen-hits rule applies to enemy devices too. */
  isOnScreen(p: Vec2, height?: number): boolean;
  emitPulse(origin: Vec2, radius: number, source: DeviceKind): void;
}

/** Seconds a device flashes when hit. */
const HIT_FLASH = 0.1;

let nextDeviceId = 1;

/** A fixed piece of electronics in a level. Santa and walking enemies bump into it. */
export abstract class Device {
  readonly id = nextDeviceId++;
  abstract readonly kind: DeviceKind;
  /** Radius of the EMP pulse it gives off, for its telegraph ring. */
  abstract readonly pulseRadius: number;
  readonly pos: Vec2;
  alive = true;
  flashTimer = 0;

  constructor(
    pos: Vec2,
    readonly radius: number,
  ) {
    this.pos = { x: pos.x, z: pos.z };
  }

  /** Whether Santa's presents and explosions hit it. */
  get shootable(): boolean {
    return false;
  }

  /** 0 → 1 while a pulse is charging (drawn as a ring filling on the ground), otherwise 0. */
  get charge(): number {
    return 0;
  }

  receiveHit(_hit: Hit): void {}

  /** Reached by an EMP pulse. */
  onPulse(): void {}

  tick(dt: number, _world: DeviceWorld): void {
    this.flashTimer = Math.max(0, this.flashTimer - dt);
  }
}

export const EMP_CANISTER = {
  radius: 0.4,
  pulseRadius: 5,
  /** A canister caught in another pulse goes off a moment later, so chains read as chains. */
  chainDelay: 0.15,
} as const;

/** A battery of EMP charge. Shoot it and it bursts into a pulse; other pulses set it off too. */
export class EmpCanister extends Device {
  readonly kind = 'empCanister' as const;
  readonly pulseRadius = EMP_CANISTER.pulseRadius;
  /** Seconds until it bursts, or null while it is intact. */
  fuse: number | null = null;

  constructor(pos: Vec2) {
    super(pos, EMP_CANISTER.radius);
  }

  override get shootable(): boolean {
    return this.fuse === null;
  }

  override receiveHit(): void {
    this.setOff(0);
  }

  override onPulse(): void {
    this.setOff(EMP_CANISTER.chainDelay);
  }

  override tick(dt: number, world: DeviceWorld): void {
    super.tick(dt, world);
    if (this.fuse === null) return;
    this.fuse -= dt;
    if (this.fuse > 0) return;
    this.alive = false;
    world.emitPulse(this.pos, this.pulseRadius, this.kind);
  }

  private setOff(delay: number): void {
    if (this.fuse === null) this.fuse = delay;
  }
}

export const JAMMER = {
  radius: 0.5,
  health: 50,
  pulseRadius: 6,
  /** Seconds between pulses, counted only while the pylon is on screen. */
  period: 6,
  /** Seconds the telegraph ring takes to fill before each pulse. */
  telegraph: 1.5,
  /** Height the on-screen check is made at (the mast's middle). */
  screenHeight: 1.3,
} as const;

/** Enemy jammer pylon: pulses on a timer after a telegraph ring fills on the ground. Shoot it down. */
export class JammerPylon extends Device {
  readonly kind = 'jammer' as const;
  readonly pulseRadius = JAMMER.pulseRadius;
  readonly health = new Health(JAMMER.health);
  private idleTimer: number;
  private chargeTimer: number | null = null;

  /** `firstDelay` staggers pylons so they do not all pulse together. */
  constructor(pos: Vec2, firstDelay = 2) {
    super(pos, JAMMER.radius);
    this.idleTimer = firstDelay;
  }

  override get shootable(): boolean {
    return true;
  }

  override get charge(): number {
    return this.chargeTimer === null ? 0 : 1 - this.chargeTimer / JAMMER.telegraph;
  }

  override receiveHit(hit: Hit): void {
    this.health.damage(hit.damage);
    this.flashTimer = HIT_FLASH;
    if (this.health.dead) this.alive = false;
  }

  override tick(dt: number, world: DeviceWorld): void {
    super.tick(dt, world);
    // It only works where the player can see it; leaving the screen cancels a charge.
    if (!world.isOnScreen(this.pos, JAMMER.screenHeight)) {
      this.chargeTimer = null;
      return;
    }
    if (this.chargeTimer === null) {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0) this.chargeTimer = JAMMER.telegraph;
      return;
    }
    this.chargeTimer -= dt;
    if (this.chargeTimer > 0) return;
    this.chargeTimer = null;
    this.idleTimer = JAMMER.period;
    world.emitPulse(this.pos, this.pulseRadius, this.kind);
  }
}

export const RELAY = {
  radius: 0.65,
  pulseRadius: 7,
  /** Seconds from sabotage to the overload pulse. */
  overload: 1.2,
  /** How close (edge to edge) Santa must be to sabotage it. */
  reach: 1.0,
} as const;

export type RelayState = 'active' | 'overloading' | 'sabotaged';

/** A relay node of the air-defense network. Santa sabotages it up close and it overloads into a big pulse. */
export class Relay extends Device {
  readonly kind = 'relay' as const;
  readonly pulseRadius = RELAY.pulseRadius;
  state: RelayState = 'active';
  private timer = 0;

  constructor(pos: Vec2) {
    super(pos, RELAY.radius);
  }

  override get charge(): number {
    return this.state === 'overloading' ? 1 - this.timer / RELAY.overload : 0;
  }

  /** True if Santa, a circle at `pos`, is close enough to sabotage it. */
  inReach(pos: Vec2, radius: number): boolean {
    return this.state === 'active' && distance(pos, this.pos) <= this.radius + radius + RELAY.reach;
  }

  sabotage(): void {
    if (this.state !== 'active') return;
    this.state = 'overloading';
    this.timer = RELAY.overload;
  }

  override tick(dt: number, world: DeviceWorld): void {
    super.tick(dt, world);
    if (this.state !== 'overloading') return;
    this.timer -= dt;
    if (this.timer > 0) return;
    this.state = 'sabotaged';
    world.emitPulse(this.pos, this.pulseRadius, this.kind);
  }
}
