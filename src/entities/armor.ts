import { clamp } from '../core/math';
import type { Zone } from './body';

/** The rating of the armor worn on each zone; zones left out are bare. */
export type Armor = Partial<Record<Zone, number>>;

/**
 * Chance that armor rated `rating` stops a round with `penetration`: always
 * when the rating is clearly above, half the time when they are equal, never
 * when it is clearly below (Design Doc §4.6).
 */
export function stopChance(rating: number, penetration: number): number {
  return clamp(0.5 + rating - penetration, 0, 1);
}

/** IDF standard issue: a helmet and a chest plate, each stopping a 5.56 round half the time. */
export const IDF_ARMOR: Readonly<Armor> = { head: 2, chest: 2 };
