import { clamp, lerp } from '../core/math';
import { type Rng, range } from '../core/random';
import type { WeaponStats } from './weapon';

/** Wounded arms make the aim drift: radians of sway per unit of extra spread factor, and its rate (radians of phase a second). */
const ARM_SWAY = 0.03;
const SWAY_RATE = 4.2;
/** Lowering the gun is this much quicker than raising it. */
const LOWER_SPEEDUP = 2;

/**
 * Santa's aim beyond its direction: how far he has brought the gun up (0 at
 * the hip, 1 fully aimed), the recoil still kicking the muzzle up and aside,
 * and the sway of wounded arms.
 */
export class Sights {
  /** 0 at the hip, 1 fully aimed. */
  amount = 0;
  /** Recoil left: extra slope upward, and a sideways turn in radians. */
  kickUp = 0;
  kickSide = 0;
  private swayPhase = 0;

  update(dt: number, holding: boolean, gun: WeaponStats): void {
    const rate = dt / Math.max(gun.aimTime, 1e-6);
    this.amount = clamp(this.amount + (holding ? rate : -rate * LOWER_SPEEDUP), 0, 1);
    const settle = Math.exp(-gun.recoilRecovery * dt);
    this.kickUp *= settle;
    this.kickSide *= settle;
    this.swayPhase += dt * SWAY_RATE;
  }

  /** The spread right now, radians either side, between the hip and fully aimed. */
  spread(gun: WeaponStats): { across: number; up: number } {
    return {
      across: lerp(gun.hipSpread, gun.aimedSpread, this.amount),
      up: lerp(gun.hipVerticalSpread, gun.aimedVerticalSpread, this.amount),
    };
  }

  /** A shot's kick: up by the gun's climb and aside by up to its side kick. Wounded arms (`shake` over 1) kick harder. */
  kick(gun: WeaponStats, rng: Rng, shake: number): void {
    this.kickUp += gun.recoilClimb * shake;
    this.kickSide += range(rng, -gun.recoilSide, gun.recoilSide) * shake;
  }

  /** The slow drift of wounded arms, in radians (none when `shake` is 1). */
  sway(shake: number): number {
    return (shake - 1) * ARM_SWAY * Math.sin(this.swayPhase);
  }
}
