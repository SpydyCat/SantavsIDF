import type { Caliber } from './ballistics';

/**
 * Everything that makes a gun feel the way it does (Design Doc §4.7). The
 * gunsmith (M18) computes these from parts; until then Santa carries the
 * starting build.
 */
export interface WeaponStats {
  caliber: Caliber;
  /** Seconds between rounds while the trigger is held. */
  interval: number;
  magazine: number;
  reloadTime: number;
  /** Round speed (units/s), how long a round flies (s), and its size. */
  muzzleVelocity: number;
  roundLife: number;
  roundRadius: number;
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
  /** Walking speed multiplier when fully aimed. */
  aimWalkSpeed: number;
  /** Gunfire alerts every enemy within this radius. */
  noise: number;
}

/** The rifle Santa takes at the crash site: a 5.56 carbine with iron sights. */
export const STARTING_RIFLE: WeaponStats = {
  caliber: '5.56',
  interval: 0.1,
  magazine: 30,
  reloadTime: 1.5,
  muzzleVelocity: 38,
  roundLife: 0.5,
  roundRadius: 0.08,
  hipSpread: 0.03,
  hipVerticalSpread: 0.045,
  aimedSpread: 0.008,
  aimedVerticalSpread: 0.012,
  recoilClimb: 0.015,
  recoilSide: 0.006,
  recoilRecovery: 6,
  aimTime: 0.25,
  scopeReach: 3,
  aimWalkSpeed: 0.5,
  noise: 12,
};
