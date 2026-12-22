import {
  ACTION_PARTS,
  BARREL,
  BURST_PAUSE,
  CALIBER_PARTS,
  FOREGRIPS,
  type GunBuild,
  MAGAZINE_POSITIONS,
  MAGAZINE_SIZES,
  MUZZLES,
  OPTICS,
  STARTING_BUILD,
  STOCKS,
  buildProblem,
} from '../content/gunParts';
import { clamp } from '../core/math';
import type { WeaponStats } from '../entities/weapon';

/**
 * The starting rifle's numbers (M17). Every stat of any build is this times
 * how its parts compare with the starting build's, so the starting build
 * comes out exactly as tuned.
 */
const BASE = {
  hipSpread: 0.03,
  hipVerticalSpread: 0.045,
  aimedSpread: 0.008,
  aimedVerticalSpread: 0.012,
  recoilClimb: 0.015,
  recoilSide: 0.006,
  recoilRecovery: 6,
  aimTime: 0.25,
  aimWalkSpeed: 0.5,
  reloadTime: 1.5,
  noise: 12,
  roundRadius: 0.08,
} as const;

/** How sharply barrel length stops paying: the velocity curve's knee, in reference barrels. */
const VELOCITY_KNEE = 1.5;
/** A barrel shorter than the caliber's reference flips harder and barks louder, by these powers of the shortfall. */
const SHORT_BARREL_FLIP = 0.3;
const SHORT_BARREL_BLAST = 0.25;
/** Aimed accuracy improves with barrel length by this power. */
const BARREL_ACCURACY = 0.35;
/** A gun heavier than this (kg) slows Santa's walk by WALK_PER_KG for each kilogram over, down to WALK_FLOOR. */
const LIGHT_GUN = 4.5;
const WALK_PER_KG = 0.03;
const WALK_FLOOR = 0.7;

/** Muzzle velocity as a share of the caliber's rated velocity, for a barrel `share` of its reference length. */
export function velocityShare(share: number): number {
  const curve = (s: number) => Math.sqrt(1 - Math.exp(-VELOCITY_KNEE * s));
  return curve(share) / curve(1);
}

export function magazineRounds(build: GunBuild): number {
  const caliber = CALIBER_PARTS[build.caliber];
  const position = build.magazinePosition === 'grip' ? caliber.gripShare : 1;
  return Math.max(1, Math.round(caliber.rounds * MAGAZINE_SIZES[build.magazineSize].capacity * position));
}

/** Loaded weight in kilograms. */
export function gunWeight(build: GunBuild): number {
  const caliber = CALIBER_PARTS[build.caliber];
  return (
    caliber.weight +
    caliber.barrelWeight * build.barrel +
    STOCKS[build.stock].weight +
    OPTICS[build.optic].weight +
    MUZZLES[build.muzzle].weight +
    FOREGRIPS[build.foregrip].weight +
    MAGAZINE_SIZES[build.magazineSize].weight +
    magazineRounds(build) * caliber.roundWeight
  );
}

/** Overall length in inches: receiver, barrel, stock and muzzle device, less what a bullpup saves. */
export function gunLength(build: GunBuild): number {
  return (
    CALIBER_PARTS[build.caliber].receiverLength +
    build.barrel +
    STOCKS[build.stock].length +
    MUZZLES[build.muzzle].length -
    MAGAZINE_POSITIONS[build.magazinePosition].shorter
  );
}

export function gunPrice(build: GunBuild): number {
  return (
    CALIBER_PARTS[build.caliber].price +
    ACTION_PARTS[build.action].price +
    BARREL.basePrice +
    Math.round(BARREL.pricePerInch * build.barrel) +
    MAGAZINE_POSITIONS[build.magazinePosition].price +
    MAGAZINE_SIZES[build.magazineSize].price +
    STOCKS[build.stock].price +
    OPTICS[build.optic].price +
    MUZZLES[build.muzzle].price +
    FOREGRIPS[build.foregrip].price
  );
}

const START_WEIGHT = gunWeight(STARTING_BUILD);
const START_LENGTH = gunLength(STARTING_BUILD);

/** How hard the gun kicks, as a multiple of the starting rifle. */
function recoilFactor(build: GunBuild, weight: number): number {
  const caliber = CALIBER_PARTS[build.caliber];
  const flip = Math.max(1, caliber.referenceBarrel / build.barrel) ** SHORT_BARREL_FLIP;
  return (
    caliber.recoil *
    flip *
    STOCKS[build.stock].recoil *
    MUZZLES[build.muzzle].recoil *
    FOREGRIPS[build.foregrip].recoil *
    (START_WEIGHT / weight)
  );
}

/** Every stat of a build. Throws if the build cannot be made (see buildProblem); the workshop never offers one. */
export function gunStats(build: GunBuild): WeaponStats {
  const problem = buildProblem(build);
  if (problem) throw new Error(problem);
  const caliber = CALIBER_PARTS[build.caliber];
  const action = ACTION_PARTS[build.action];
  const position = MAGAZINE_POSITIONS[build.magazinePosition];
  const size = MAGAZINE_SIZES[build.magazineSize];
  const stock = STOCKS[build.stock];
  const optic = OPTICS[build.optic];
  const muzzle = MUZZLES[build.muzzle];
  const foregrip = FOREGRIPS[build.foregrip];
  const weight = gunWeight(build);
  const length = gunLength(build);
  const velocity = velocityShare(build.barrel / caliber.referenceBarrel);
  const recoil = recoilFactor(build, weight);
  const heft = weight / START_WEIGHT;
  const hip = stock.hipSpread * optic.hipSpread * foregrip.hipSpread * heft ** 0.25;
  const aimed = stock.aimedSpread * optic.aimedSpread * position.aimedSpread * (STARTING_BUILD.barrel / build.barrel) ** BARREL_ACCURACY;
  const blast = Math.max(1, caliber.referenceBarrel / build.barrel) ** SHORT_BARREL_BLAST;
  return {
    caliber: build.caliber,
    action: build.action,
    interval: caliber.cyclic * action.interval,
    burstRounds: action.rounds,
    burstPause: BURST_PAUSE,
    magazine: magazineRounds(build),
    reloadTime: BASE.reloadTime * caliber.reload * size.reload * position.reload,
    muzzleVelocity: caliber.speed * velocity,
    roundLife: caliber.life,
    roundRadius: BASE.roundRadius,
    power: velocity * muzzle.power,
    hipSpread: BASE.hipSpread * hip,
    hipVerticalSpread: BASE.hipVerticalSpread * hip,
    aimedSpread: BASE.aimedSpread * aimed,
    aimedVerticalSpread: BASE.aimedVerticalSpread * aimed,
    recoilClimb: BASE.recoilClimb * recoil,
    recoilSide: BASE.recoilSide * recoil,
    recoilRecovery: (BASE.recoilRecovery * stock.recovery) / Math.sqrt(Math.max(1, recoil)),
    aimTime:
      BASE.aimTime * optic.aimTime * position.aimTime * foregrip.aimTime * (length / START_LENGTH) ** 0.6 * heft ** 0.5,
    scopeReach: optic.reach,
    walkSpeed: clamp(1 - WALK_PER_KG * Math.max(0, weight - LIGHT_GUN), WALK_FLOOR, 1),
    aimWalkSpeed: clamp(BASE.aimWalkSpeed / heft ** 0.35, 0.25, 0.7),
    braced: foregrip.braced,
    noise: BASE.noise * caliber.noise * blast * muzzle.noise,
    weight,
    length,
    price: gunPrice(build),
  };
}

/** The rifle Santa takes at the crash site. */
export const STARTING_RIFLE: WeaponStats = gunStats(STARTING_BUILD);
