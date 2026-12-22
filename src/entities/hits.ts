import type { Vec2 } from '../core/math';
import type { Caliber } from './ballistics';
import type { Strike, Zone } from './body';

export type Team = 'santa' | 'enemy';

/** 'emp' is an EMP pulse: no damage to most things, but it fries electronics (drones, shields). */
export type HitKind = 'present' | 'explosion' | 'bullet' | 'hook' | 'melee' | 'emp';

/** What a round brought with it when it struck. */
export interface RoundStrike {
  caliber: Caliber;
  /** Share of the caliber's blood, lethality and penetration the round still carries. */
  power: number;
  /** The zone (or machine hull) it struck. */
  strike: Strike;
  /** Uniform random numbers from 0 to 1, drawn when it struck: one against armor, one against the wound's lethality. */
  armorRoll: number;
  fatalRoll: number;
}

export interface Hit {
  kind: HitKind;
  /** Damage to machines; blood lost by people from blows and blasts (rounds wound by `round`). */
  damage: number;
  /** Where the hit came from (impact origin), used for shields and knockback direction. */
  from: Vec2;
  /** Rounds only. */
  round?: RoundStrike;
  /** Explosions only: the body was close enough to the center to kill a person outright. */
  fatal?: boolean;
}

export interface HitOutcome {
  /** Health (blood, for people) actually removed. */
  dealt: number;
  /** True if a shield or armor stopped the hit (armor still lets a little through). */
  blocked: boolean;
  /** The body zone a round or shrapnel struck, for people. */
  zone?: Zone | null;
}

export const NO_EFFECT: HitOutcome = { dealt: 0, blocked: false };
