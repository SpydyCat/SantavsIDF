import { type Vec2, dot, sub } from '../core/math';
import { type Armor, stopChance } from './armor';
import { CALIBERS, type Caliber } from './ballistics';
import { ARMS, LEGS, ZONES, type Zone, rightOf } from './body';
import type { Health } from './Health';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';

/** The wound rules for everyone made of flesh (Design Doc §4.6). Blood costs are for a 5.56 round. */
export const WOUNDS = {
  maxBlood: 100,
  /** Blood lost on the spot and bleeding (blood a second) from one wound. */
  chest: { blood: 40, bleed: 2 },
  stomach: { blood: 25, bleed: 1.5 },
  limb: { blood: 12, bleed: 0.75 },
  /** Blood lost when armor stops a round. */
  bruise: 6,
  /** The second stomach wound kills this often; the third always does. */
  secondStomachLethality: 0.5,
  /** Walking speed is multiplied by this for each wounded leg, before and after dressing. */
  legSpeed: 0.6,
  dressedLegSpeed: 0.85,
  /** One wounded leg shortens the dash to this share; two take it away. */
  oneLegDash: 0.6,
  /** Spread grows by this share for each wounded arm, before and after dressing. */
  armSpread: 0.75,
  dressedArmSpread: 0.3,
  /** Reloads take this share longer for each wounded arm. */
  armReload: 0.4,
  /** Explosions kill a person whose edge is within this share of the blast's radius from its center. */
  blastKillShare: 0.4,
  /** Shrapnel that costs at least this much blood also wounds the stomach. */
  blastStomachBlood: 25,
} as const;

export type CauseOfDeath = 'head' | 'chest' | 'stomach' | 'blast' | 'bloodLoss';

/** What one hit did to a person. */
export interface WoundOutcome {
  /** Blood lost on the spot; everything that was left on a fatal hit. */
  dealt: number;
  /** Armor stopped the round (it still bruised). */
  stopped: boolean;
  /** The zone hit, or null for a blow that wounds nothing. */
  zone: Zone | null;
  fatal: boolean;
}

/** One person's blood, wounds and bleeding. Blood is the person's health: when it runs out, they die. */
export class Wounds {
  /** Blood lost per second. */
  bleeding = 0;
  /** Armor worn, by zone. */
  armor: Armor = {};
  /** What killed this person, once dead. */
  cause: CauseOfDeath | null = null;
  /**
   * Testing cheat (smoke runs only): a wound that would kill leaves the person
   * on 1 blood with the bleeding stopped instead, and is counted.
   */
  undying = false;
  cheatedDeaths = 0;
  private readonly hits = new Map<Zone, number>(ZONES.map((zone) => [zone, 0]));
  /** Wounded zones dressed since they were last hit. */
  private readonly dressed = new Set<Zone>();

  constructor(readonly blood: Health) {}

  get dead(): boolean {
    return this.blood.dead;
  }

  /** How many times `zone` has been wounded. */
  hitsOn(zone: Zone): number {
    return this.hits.get(zone) ?? 0;
  }

  isDressed(zone: Zone): boolean {
    return this.dressed.has(zone);
  }

  /**
   * A round struck `zone`. `armorRoll` and `fatalRoll` are uniform random
   * numbers from 0 to 1. `power` is the share of the caliber's blood,
   * lethality and penetration the round still carries.
   */
  takeRound(zone: Zone, caliber: Caliber, armorRoll: number, fatalRoll: number, power = 1): WoundOutcome {
    if (this.dead) return { dealt: 0, stopped: false, zone, fatal: false };
    const round = CALIBERS[caliber];
    const blood = round.blood * power;
    const rating = this.armor[zone];
    if (rating !== undefined && armorRoll < stopChance(rating, round.penetration * power)) {
      return { dealt: this.lose(WOUNDS.bruise * blood), stopped: true, zone, fatal: false };
    }
    const count = this.wound(zone);
    if (zone === 'head') return this.kill('head', zone);
    if (zone === 'chest') {
      return fatalRoll < round.lethality * power ? this.kill('chest', zone) : this.bleed(zone, WOUNDS.chest, blood);
    }
    if (zone === 'stomach') {
      const fatal = count >= 3 || (count === 2 && fatalRoll < WOUNDS.secondStomachLethality);
      return fatal ? this.kill('stomach', zone) : this.bleed(zone, WOUNDS.stomach, blood);
    }
    return this.bleed(zone, WOUNDS.limb, blood);
  }

  /**
   * An explosion: `damage` has already fallen off with distance, and `fatal`
   * says the body was close enough to its center to die. Otherwise shrapnel
   * wounds the leg on the blast's side, and the stomach too if it is bad.
   */
  takeBlast(damage: number, fatal: boolean, nearLeg: Zone): WoundOutcome {
    if (this.dead) return { dealt: 0, stopped: false, zone: null, fatal: false };
    if (fatal) return this.kill('blast', null);
    this.wound(nearLeg);
    this.bleeding += WOUNDS.limb.bleed;
    if (damage >= WOUNDS.blastStomachBlood) {
      this.wound('stomach');
      this.bleeding += WOUNDS.stomach.bleed;
    }
    const dealt = this.lose(damage);
    return { dealt, stopped: false, zone: nearLeg, fatal: this.dead };
  }

  /** A blow that wounds nothing (a shove, the hook): blood only. */
  takeBruise(amount: number): WoundOutcome {
    if (this.dead) return { dealt: 0, stopped: false, zone: null, fatal: false };
    const dealt = this.lose(amount);
    return { dealt, stopped: false, zone: null, fatal: this.dead };
  }

  /** Bleeding drains blood. */
  update(dt: number): void {
    if (this.bleeding > 0 && !this.dead) this.lose(this.bleeding * dt);
  }

  /** A field dressing: the bleeding stops and every wound is dressed (a dressed limb works better). */
  dress(): void {
    this.bleeding = 0;
    for (const zone of ZONES) if (this.hitsOn(zone) > 0) this.dressed.add(zone);
  }

  /** True if a field dressing would do anything. */
  get needsDressing(): boolean {
    return this.bleeding > 0 || ZONES.some((zone) => this.hitsOn(zone) > 0 && !this.dressed.has(zone));
  }

  /** Walking speed multiplier from leg wounds. */
  get speedFactor(): number {
    let factor = 1;
    for (const leg of LEGS) {
      if (this.hitsOn(leg) > 0) factor *= this.dressed.has(leg) ? WOUNDS.dressedLegSpeed : WOUNDS.legSpeed;
    }
    return factor;
  }

  /** Dash length multiplier: shorter with one wounded leg, none with two. */
  get dashFactor(): number {
    const wounded = LEGS.filter((leg) => this.hitsOn(leg) > 0).length;
    return wounded === 0 ? 1 : wounded === 1 ? WOUNDS.oneLegDash : 0;
  }

  /** Spread multiplier from arm wounds. */
  get spreadFactor(): number {
    let factor = 1;
    for (const arm of ARMS) {
      if (this.hitsOn(arm) > 0) factor += this.dressed.has(arm) ? WOUNDS.dressedArmSpread : WOUNDS.armSpread;
    }
    return factor;
  }

  /** Reload time multiplier from arm wounds. */
  get reloadFactor(): number {
    return 1 + WOUNDS.armReload * ARMS.filter((arm) => this.hitsOn(arm) > 0).length;
  }

  /** Testing cheat: full blood, no wounds, no bleeding. */
  patchUp(): void {
    this.blood.heal(this.blood.max);
    this.bleeding = 0;
    for (const zone of ZONES) this.hits.set(zone, 0);
    this.dressed.clear();
  }

  private wound(zone: Zone): number {
    const count = this.hitsOn(zone) + 1;
    this.hits.set(zone, count);
    this.dressed.delete(zone);
    return count;
  }

  private bleed(zone: Zone, wound: { blood: number; bleed: number }, scale: number): WoundOutcome {
    this.bleeding += wound.bleed * scale;
    const dealt = this.lose(wound.blood * scale);
    return { dealt, stopped: false, zone, fatal: this.dead };
  }

  private kill(cause: CauseOfDeath, zone: Zone | null): WoundOutcome {
    const dealt = this.blood.current;
    if (this.cheat()) return { dealt: dealt - this.blood.current, stopped: false, zone, fatal: false };
    this.blood.damage(dealt);
    this.cause = cause;
    return { dealt, stopped: false, zone, fatal: true };
  }

  /** Removes blood; running out kills (blood loss). Returns the blood actually lost. */
  private lose(amount: number): number {
    const before = this.blood.current;
    if (amount >= before && this.cheat()) return before - this.blood.current;
    this.blood.damage(amount);
    if (this.blood.dead) this.cause = 'bloodLoss';
    return before - this.blood.current;
  }

  /** The undying cheat, if it is on: leaves 1 blood, stops the bleeding and counts the death it prevented. */
  private cheat(): boolean {
    if (!this.undying) return false;
    this.cheatedDeaths++;
    this.bleeding = 0;
    this.blood.current = Math.min(this.blood.current, 1);
    return true;
  }
}

/**
 * How a person takes a hit: a round wounds the zone it struck, a blast wounds
 * by distance (shrapnel in the leg on its side), and anything else bruises.
 */
export function woundPerson(wounds: Wounds, hit: Hit, pos: Vec2, facing: number): HitOutcome {
  if (hit.kind === 'emp') return NO_EFFECT;
  const round = hit.round;
  const outcome =
    round && round.strike !== 'hull'
      ? wounds.takeRound(round.strike, round.caliber, round.armorRoll, round.fatalRoll, round.power)
      : hit.kind === 'explosion'
        ? wounds.takeBlast(hit.damage, hit.fatal ?? false, legFacing(pos, facing, hit.from))
        : wounds.takeBruise(hit.damage);
  return { dealt: outcome.dealt, blocked: outcome.stopped, zone: outcome.zone };
}

/** The leg on the side of `from`, for a body at `pos` facing `facing`. */
function legFacing(pos: Vec2, facing: number, from: Vec2): Zone {
  return dot(sub(from, pos), rightOf(facing)) >= 0 ? 'rightLeg' : 'leftLeg';
}
