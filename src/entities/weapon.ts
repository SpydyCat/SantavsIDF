import type { ActionKind } from '../content/gunParts';
import type { Caliber } from './ballistics';

/**
 * Everything that makes a gun feel the way it does (Design Doc §4.7),
 * computed from its parts (src/game/gunStats.ts).
 */
export interface WeaponStats {
  caliber: Caliber;
  action: ActionKind;
  /** Seconds between rounds: while the trigger is held (auto), between pulls (semi), or within a burst. */
  interval: number;
  /** Rounds per pull of a burst gun (1 otherwise), and seconds between bursts. */
  burstRounds: number;
  burstPause: number;
  magazine: number;
  reloadTime: number;
  /** Round speed (units/s), how long a round flies (s), and its size. */
  muzzleVelocity: number;
  roundLife: number;
  roundRadius: number;
  /** Share of the caliber's damage, penetration and lethality a round carries: the muzzle velocity it left with. */
  power: number;
  /** How far a round can stray from the aim, radians either side: across, and up or down. From the hip, and fully aimed. */
  hipSpread: number;
  hipVerticalSpread: number;
  aimedSpread: number;
  aimedVerticalSpread: number;
  /** Each shot kicks the aim up by this much slope, and up to this far sideways (radians). */
  recoilClimb: number;
  recoilSide: number;
  /** How quickly the kick settles, per second: the share left after t seconds is e^(-recovery·t). */
  recoilRecovery: number;
  /** Seconds from the hip to fully aimed. */
  aimTime: number;
  /** How far the camera pushes toward the aim when fully aimed (world units). */
  scopeReach: number;
  /** Walking speed multipliers: always (a heavy gun slows Santa), and when fully aimed. */
  walkSpeed: number;
  aimWalkSpeed: number;
  /** Recoil multiplier when fully aimed and standing still (1 unless a bipod is set down). */
  braced: number;
  /** Gunfire alerts every enemy within this radius. */
  noise: number;
  /** Loaded weight (kg), overall length (inches) and price, for the workshop. */
  weight: number;
  length: number;
  price: number;
}
