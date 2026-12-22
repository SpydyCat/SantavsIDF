import { type Vec2, distance } from '../core/math';
import type { EnemyType } from '../entities/Enemy';
import type { PlayEvent } from '../game/Mission';

/** How hard an event lands: camera trauma (0 to 1) and a brief hold of the simulation in seconds. */
export interface Juice {
  shake: number;
  hitStop: number;
}

const NONE: Juice = { shake: 0, hitStop: 0 };
const BOSS_PARTS: ReadonlySet<EnemyType> = new Set<EnemyType>(['launcherBattery', 'radarTruck']);
/** An enemy blast this much beyond its own radius from Santa still shakes the camera hard. */
const NEAR_BLAST = 3;

/**
 * The shake and hit-stop of each event. Santa's rifle fires ten times a second,
 * so it does neither; his presents give a small kick; hits on Santa, kills and
 * the big boss moments land hardest. Hit-stop stays short enough never to cost the player a dodge.
 */
export function juiceFor(event: PlayEvent, santa: Vec2): Juice {
  switch (event.type) {
    case 'explosion':
      if (event.team === 'santa') return { shake: 0.2, hitStop: 0 };
      return { shake: distance(event.pos, santa) <= event.radius + NEAR_BLAST ? 0.35 : 0.15, hitStop: 0 };
    case 'santaHit':
      return { shake: Math.min(0.6, 0.3 + event.damage / 100), hitStop: 0.06 };
    case 'santaDied':
      return { shake: 0.6, hitStop: 0.15 };
    case 'enemyKilled':
      if (event.enemyType === 'domeCore') return NONE;
      return BOSS_PARTS.has(event.enemyType) ? { shake: 0.6, hitStop: 0.12 } : { shake: 0.1, hitStop: 0.035 };
    case 'shieldBroken':
      return { shake: 0.2, hitStop: 0.05 };
    case 'silentNight':
      return { shake: 0.35, hitStop: 0 };
    case 'empPulse':
      return { shake: 0.12, hitStop: 0 };
    case 'empDetonated':
      return { shake: 0.8, hitStop: 0.1 };
    case 'deviceDestroyed':
      return { shake: 0.15, hitStop: 0 };
    case 'gateOpened':
      return { shake: 0.2, hitStop: 0 };
    case 'bossPhase':
      return event.phase <= 3 ? { shake: 0.3, hitStop: 0 } : NONE;
    case 'domeCracked':
      return { shake: 1, hitStop: 0.25 };
    default:
      return NONE;
  }
}

/** Trauma lost per second. */
const TRAUMA_DECAY = 1.5;
/**
 * The largest shake, as a shift of the whole picture in normalized screen
 * units (1 is half the screen). The no-off-screen-hits test keeps a margin of
 * 0.04 inside every edge, so shake can never carry an attacker that test let
 * through out of view.
 */
export const MAX_SHAKE = 0.035;

/** A shift of the rendered picture, in normalized screen units. */
export interface ShakeOffset {
  x: number;
  y: number;
}

/** Camera shake from accumulated trauma: strong hits add up, then it settles quickly. */
export class Shake {
  private amount = 0;
  private time = 0;

  get trauma(): number {
    return this.amount;
  }

  add(amount: number): void {
    this.amount = Math.min(1, this.amount + amount);
  }

  /** Advances by `dt` and returns this frame's offset. `scale` is the screen-shake setting (0 to 1). */
  update(dt: number, scale: number): ShakeOffset {
    this.time += dt;
    this.amount = Math.max(0, this.amount - TRAUMA_DECAY * dt);
    // Squared, so small knocks stay subtle and big ones read clearly.
    const size = this.amount * this.amount * MAX_SHAKE * Math.min(Math.max(scale, 0), 1);
    if (size === 0) return { x: 0, y: 0 };
    return { x: size * wobble(this.time, 0), y: size * wobble(this.time, 1) };
  }
}

/** A smooth, irregular wiggle in [-1, 1]. */
function wobble(time: number, seed: number): number {
  return 0.6 * Math.sin(time * 31 + seed * 1.7) + 0.4 * Math.sin(time * 53 + seed * 4.1);
}
