import type { Caliber } from '../entities/ballistics';

/**
 * The gunsmith's parts (Design Doc §4.7). Any combination is allowed except
 * one, a bullpup without a stock; the numbers keep the odd ones honest.
 * Lengths are in inches, weights in kilograms, prices in the workshop's coin.
 */

export type ActionKind = 'semi' | 'burst' | 'auto';
export type MagazinePosition = 'front' | 'grip' | 'top' | 'bullpup';
export type MagazineSize = 'short' | 'standard' | 'extended' | 'drum';
export type StockKind = 'none' | 'folding' | 'fixed' | 'heavy';
export type OpticKind = 'iron' | 'redDot' | 'x2' | 'x4' | 'x8';
export type MuzzleKind = 'bare' | 'flashHider' | 'compensator' | 'brake' | 'suppressor';
export type ForegripKind = 'none' | 'vertical' | 'angled' | 'bipod';

export interface GunBuild {
  caliber: Caliber;
  action: ActionKind;
  /** Inches, from BARREL.min to BARREL.max. */
  barrel: number;
  magazinePosition: MagazinePosition;
  magazineSize: MagazineSize;
  stock: StockKind;
  optic: OpticKind;
  muzzle: MuzzleKind;
  foregrip: ForegripKind;
}

interface Part {
  label: string;
  /** Kilograms. */
  weight: number;
  price: number;
}

export interface CaliberPart extends Part {
  /** Length of the receiver built around the round (inches). */
  receiverLength: number;
  /** Barrel weight per inch. */
  barrelWeight: number;
  /** The barrel the round is rated for (inches): shorter ones lose velocity, longer ones gain a little. */
  referenceBarrel: number;
  /** Round speed (units/s) from the reference barrel, and seconds a round flies. */
  speed: number;
  life: number;
  /** Kick and report, as multiples of 5.56. */
  recoil: number;
  noise: number;
  /** Rounds in a standard magazine, the share of them a pistol grip can hold, and a round's weight. */
  rounds: number;
  gripShare: number;
  roundWeight: number;
  /** Seconds between rounds on full auto, and the reload time as a multiple of 5.56. */
  cyclic: number;
  reload: number;
}

export const CALIBER_PARTS: Readonly<Record<Caliber, CaliberPart>> = {
  '9mm': {
    label: '9 mm',
    weight: 1.6,
    price: 100,
    receiverLength: 13,
    barrelWeight: 0.03,
    referenceBarrel: 8,
    speed: 28,
    life: 0.45,
    recoil: 0.45,
    noise: 0.75,
    rounds: 30,
    gripShare: 1,
    roundWeight: 0.012,
    cyclic: 0.07,
    reload: 0.9,
  },
  '5.56': {
    label: '5.56',
    weight: 2,
    price: 150,
    receiverLength: 16,
    barrelWeight: 0.04,
    referenceBarrel: 14.5,
    speed: 38,
    life: 0.5,
    recoil: 1,
    noise: 1,
    rounds: 30,
    gripShare: 0.67,
    roundWeight: 0.012,
    cyclic: 0.1,
    reload: 1,
  },
  '7.62': {
    label: '7.62',
    weight: 2.6,
    price: 250,
    receiverLength: 18,
    barrelWeight: 0.05,
    referenceBarrel: 16,
    speed: 40,
    life: 0.7,
    recoil: 2.2,
    noise: 1.3,
    rounds: 20,
    gripShare: 0.5,
    roundWeight: 0.025,
    cyclic: 0.12,
    reload: 1.15,
  },
  '.50': {
    label: '.50 BMG',
    weight: 6,
    price: 600,
    receiverLength: 26,
    barrelWeight: 0.12,
    referenceBarrel: 29,
    speed: 44,
    life: 0.8,
    recoil: 9,
    noise: 2.5,
    rounds: 10,
    gripShare: 0.3,
    roundWeight: 0.115,
    cyclic: 0.16,
    reload: 1.6,
  },
};

export interface ActionPart extends Part {
  /** Rounds per trigger pull (a burst), and the interval as a multiple of the caliber's cyclic rate. */
  rounds: number;
  interval: number;
}

export const ACTION_PARTS: Readonly<Record<ActionKind, ActionPart>> = {
  semi: { label: 'Semi-auto', weight: 0, price: 0, rounds: 1, interval: 1.6 },
  burst: { label: '3-round burst', weight: 0, price: 100, rounds: 3, interval: 0.8 },
  auto: { label: 'Full auto', weight: 0, price: 200, rounds: 1, interval: 1 },
};

/** Seconds between bursts. */
export const BURST_PAUSE = 0.3;

export const BARREL = {
  min: 2.5,
  max: 30,
  basePrice: 50,
  pricePerInch: 4,
} as const;

export interface MagazinePositionPart extends Part {
  /** Reload time and aim-in time multipliers, and the aimed spread multiplier. */
  reload: number;
  aimTime: number;
  aimedSpread: number;
  /** Inches the gun is shorter (a bullpup's action sits in the stock). */
  shorter: number;
}

export const MAGAZINE_POSITIONS: Readonly<Record<MagazinePosition, MagazinePositionPart>> = {
  front: { label: 'Front (ahead of the grip)', weight: 0, price: 0, reload: 1, aimTime: 1, aimedSpread: 1, shorter: 0 },
  grip: { label: 'Grip (inside it)', weight: 0, price: 50, reload: 0.85, aimTime: 1, aimedSpread: 1, shorter: 0 },
  // The magazine stands where the sights go, so they sit off to the side.
  top: { label: 'Top', weight: 0, price: 100, reload: 1.2, aimTime: 1.3, aimedSpread: 1.15, shorter: 0 },
  bullpup: { label: 'Bullpup (behind the grip)', weight: 0, price: 150, reload: 1.3, aimTime: 1, aimedSpread: 1, shorter: 9 },
};

export interface MagazineSizePart extends Part {
  /** Rounds as a multiple of the caliber's standard magazine, and the reload time multiplier. */
  capacity: number;
  reload: number;
}

export const MAGAZINE_SIZES: Readonly<Record<MagazineSize, MagazineSizePart>> = {
  short: { label: 'Short', weight: 0.08, price: 0, capacity: 0.5, reload: 0.85 },
  standard: { label: 'Standard', weight: 0.12, price: 0, capacity: 1, reload: 1 },
  extended: { label: 'Extended', weight: 0.18, price: 60, capacity: 1.5, reload: 1.15 },
  drum: { label: 'Drum', weight: 0.6, price: 200, capacity: 10 / 3, reload: 1.6 },
};

export interface StockPart extends Part {
  /** Inches added behind the receiver. */
  length: number;
  hipSpread: number;
  aimedSpread: number;
  recoil: number;
  /** Multiplies how fast the kick settles. */
  recovery: number;
}

export const STOCKS: Readonly<Record<StockKind, StockPart>> = {
  none: { label: 'No stock', weight: 0, price: 0, length: 0, hipSpread: 1.3, aimedSpread: 2.2, recoil: 1.8, recovery: 0.7 },
  folding: { label: 'Folding', weight: 0.4, price: 50, length: 8, hipSpread: 1, aimedSpread: 1.15, recoil: 1.15, recovery: 0.9 },
  fixed: { label: 'Fixed', weight: 0.6, price: 80, length: 10, hipSpread: 1, aimedSpread: 1, recoil: 1, recovery: 1 },
  heavy: { label: 'Heavy', weight: 1.2, price: 150, length: 12, hipSpread: 1, aimedSpread: 0.85, recoil: 0.75, recovery: 1.15 },
};

export interface OpticPart extends Part {
  aimTime: number;
  hipSpread: number;
  aimedSpread: number;
  /** How far the camera pushes toward the aim when fully aimed (world units). */
  reach: number;
}

export const OPTICS: Readonly<Record<OpticKind, OpticPart>> = {
  iron: { label: 'Iron sights', weight: 0, price: 0, aimTime: 1, hipSpread: 1, aimedSpread: 1, reach: 3 },
  redDot: { label: 'Red dot', weight: 0.15, price: 100, aimTime: 0.9, hipSpread: 0.95, aimedSpread: 0.85, reach: 3.5 },
  x2: { label: '2× scope', weight: 0.3, price: 200, aimTime: 1.1, hipSpread: 1.05, aimedSpread: 0.6, reach: 6 },
  x4: { label: '4× scope', weight: 0.5, price: 350, aimTime: 1.3, hipSpread: 1.15, aimedSpread: 0.4, reach: 9 },
  x8: { label: '8× scope', weight: 0.8, price: 600, aimTime: 1.6, hipSpread: 1.3, aimedSpread: 0.25, reach: 13 },
};

export interface MuzzlePart extends Part {
  /** Inches added past the barrel. */
  length: number;
  recoil: number;
  noise: number;
  /** Share of the round's punch it keeps. */
  power: number;
}

export const MUZZLES: Readonly<Record<MuzzleKind, MuzzlePart>> = {
  bare: { label: 'Bare', weight: 0, price: 0, length: 0, recoil: 1, noise: 1, power: 1 },
  flashHider: { label: 'Flash hider', weight: 0.1, price: 30, length: 2, recoil: 1, noise: 1, power: 1 },
  compensator: { label: 'Compensator', weight: 0.15, price: 80, length: 2.5, recoil: 0.8, noise: 1.15, power: 1 },
  brake: { label: 'Muzzle brake', weight: 0.25, price: 120, length: 3, recoil: 0.65, noise: 1.35, power: 1 },
  suppressor: { label: 'Suppressor', weight: 0.5, price: 300, length: 7, recoil: 0.9, noise: 0.35, power: 0.85 },
};

export interface ForegripPart extends Part {
  hipSpread: number;
  aimTime: number;
  recoil: number;
  /** Recoil multiplier when fully aimed and standing still (a bipod set down). */
  braced: number;
}

export const FOREGRIPS: Readonly<Record<ForegripKind, ForegripPart>> = {
  none: { label: 'None', weight: 0, price: 0, hipSpread: 1, aimTime: 1, recoil: 1, braced: 1 },
  vertical: { label: 'Vertical grip', weight: 0.15, price: 40, hipSpread: 0.85, aimTime: 1, recoil: 0.85, braced: 1 },
  angled: { label: 'Angled grip', weight: 0.12, price: 40, hipSpread: 0.9, aimTime: 0.9, recoil: 0.9, braced: 1 },
  bipod: { label: 'Bipod', weight: 0.4, price: 120, hipSpread: 1.05, aimTime: 1.1, recoil: 1, braced: 0.4 },
};

/** The rifle Santa takes at the crash site: a 5.56 carbine with iron sights. */
export const STARTING_BUILD: GunBuild = {
  caliber: '5.56',
  action: 'auto',
  barrel: 14.5,
  magazinePosition: 'front',
  magazineSize: 'standard',
  stock: 'fixed',
  optic: 'iron',
  muzzle: 'bare',
  foregrip: 'none',
};

/** Why a build cannot be made, or null if it can. The one hard rule: a bullpup's action sits in its stock. */
export function buildProblem(build: GunBuild): string | null {
  if (build.magazinePosition === 'bullpup' && build.stock === 'none') return 'A bullpup needs a stock: its action sits in it.';
  if (!(build.barrel >= BARREL.min && build.barrel <= BARREL.max)) return `Barrels run from ${BARREL.min} to ${BARREL.max} inches.`;
  return null;
}

/** The choices for each slot, in menu order. */
export const SLOT_CHOICES = {
  caliber: Object.keys(CALIBER_PARTS) as Caliber[],
  action: Object.keys(ACTION_PARTS) as ActionKind[],
  magazinePosition: Object.keys(MAGAZINE_POSITIONS) as MagazinePosition[],
  magazineSize: Object.keys(MAGAZINE_SIZES) as MagazineSize[],
  stock: Object.keys(STOCKS) as StockKind[],
  optic: Object.keys(OPTICS) as OpticKind[],
  muzzle: Object.keys(MUZZLES) as MuzzleKind[],
  foregrip: Object.keys(FOREGRIPS) as ForegripKind[],
} as const;

type ChoiceSlot = keyof typeof SLOT_CHOICES;

/** A build as text, `slot:value` pairs joined by commas, for URLs and saves. */
export function formatBuild(build: GunBuild): string {
  return (Object.keys(STARTING_BUILD) as (keyof GunBuild)[]).map((slot) => `${slot}:${build[slot]}`).join(',');
}

/**
 * Reads a build written by {@link formatBuild}. Slots left out come from the
 * starting build. Throws on an unknown slot or value, so a typo is not silently a different gun.
 */
export function parseBuild(text: string): GunBuild {
  const build: GunBuild = { ...STARTING_BUILD };
  for (const pair of text.split(',').filter((p) => p.trim() !== '')) {
    const [slot = '', value = ''] = pair.split(':').map((s) => s.trim());
    if (slot === 'barrel') {
      const inches = Number(value);
      if (value === '' || !Number.isFinite(inches)) throw new Error(`Not a barrel length: "${value}"`);
      build.barrel = inches;
    } else if (isChoiceSlot(slot)) {
      const choices: readonly string[] = SLOT_CHOICES[slot];
      if (!choices.includes(value)) throw new Error(`No ${slot} "${value}" (choices: ${choices.join(', ')})`);
      (build as unknown as Record<ChoiceSlot, string>)[slot] = value;
    } else {
      throw new Error(`No gun slot "${slot}"`);
    }
  }
  return build;
}

function isChoiceSlot(slot: string): slot is ChoiceSlot {
  return slot in SLOT_CHOICES;
}
