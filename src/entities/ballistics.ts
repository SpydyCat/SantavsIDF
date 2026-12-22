import type { Rng } from '../core/random';

/** The rounds a gun can fire. Santa's starting rifle and the Tech Soldiers' rifles fire 5.56. */
export type Caliber = '9mm' | '5.56' | '7.62' | '.50';

export interface CaliberSpec {
  /** For menus. */
  label: string;
  /** Scales the blood a wound costs (5.56 is 1). */
  blood: number;
  /** Chance that a chest hit kills outright. */
  lethality: number;
  /** Compared with armor ratings (see armor.ts). */
  penetration: number;
  /** Damage to machines, which have health instead of wounds. */
  damage: number;
}

export const CALIBERS: Readonly<Record<Caliber, CaliberSpec>> = {
  '9mm': { label: '9 mm', blood: 0.8, lethality: 0.55, penetration: 1, damage: 6 },
  '5.56': { label: '5.56', blood: 1, lethality: 0.75, penetration: 2, damage: 8 },
  '7.62': { label: '7.62', blood: 1.25, lethality: 0.85, penetration: 3, damage: 12 },
  '.50': { label: '.50 BMG', blood: 2, lethality: 1, penetration: 5, damage: 30 },
};

/** Height (above the ground) that rifles are fired from: a shouldered gun. */
export const MUZZLE_HEIGHT = 1.3;

/**
 * A random number from -1 to 1, most often near 0 (the sum of two uniform
 * draws): how far off its aim a shot strays, as a share of the gun's spread.
 */
export function stray(rng: Rng): number {
  return rng() + rng() - 1;
}
