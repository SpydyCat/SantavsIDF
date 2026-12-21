import type { Vec2 } from '../core/math';

export type Team = 'santa' | 'enemy';

/** 'emp' is an EMP pulse: no damage to most things, but it fries electronics (drones, shields). */
export type HitKind = 'present' | 'explosion' | 'bullet' | 'hook' | 'melee' | 'emp';

export interface Hit {
  kind: HitKind;
  damage: number;
  /** Where the hit came from (impact origin), used for shields and knockback direction. */
  from: Vec2;
}

export interface HitOutcome {
  /** Health actually removed. */
  dealt: number;
  /** True if a shield or similar stopped the hit. */
  blocked: boolean;
}

export const NO_EFFECT: HitOutcome = { dealt: 0, blocked: false };
