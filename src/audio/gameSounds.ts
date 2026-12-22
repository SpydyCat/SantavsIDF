import type { Vec2 } from '../core/math';
import type { EnemyType } from '../entities/Enemy';
import type { PlayEvent } from '../game/Mission';
import type { SoundId } from './sounds';

/** A sound to play, panned toward where it happened. */
export interface SoundCue {
  id: SoundId;
  pos?: Vec2;
}

/** What each enemy's attack sounds like when it lands. Boss parts are heard through their own events. */
const STRIKE_SOUNDS: Partial<Record<EnemyType, SoundId>> = {
  techSoldier: 'rifle',
  shieldOperator: 'shieldBash',
  drone: 'droneDrop',
  domeCore: 'domeRing',
};

const BOSS_PARTS: ReadonlySet<EnemyType> = new Set<EnemyType>(['launcherBattery', 'radarTruck']);

/** The warning before an attack: the kamikaze drone's whine, or the common windup chirp. */
function windupSound(enemyType: EnemyType, pos: Vec2): SoundCue[] {
  if (enemyType === 'dummy') return [];
  return [{ id: enemyType === 'fpvDrone' ? 'fpvWhine' : 'windup', pos }];
}

/** The sounds one game or mission event makes. PA lines chime when they show, not here. */
export function soundsFor(event: PlayEvent): SoundCue[] {
  switch (event.type) {
    case 'shotFired':
      return [{ id: 'santaRifle', pos: event.pos }];
    case 'roundJammed':
      return [{ id: 'jam', pos: event.pos }];
    case 'reloadStarted':
      return [{ id: 'magOut' }];
    case 'reloadFinished':
      return [{ id: 'magIn' }];
    case 'presentFired':
      return [{ id: 'throw', pos: event.pos }];
    case 'presentFizzled':
      return [{ id: 'fizzle', pos: event.pos }];
    case 'explosion':
      return [{ id: event.team === 'santa' ? 'presentPop' : 'blast', pos: event.pos }];
    case 'enemyHit':
      if (event.blocked) return [{ id: 'shieldBlock', pos: event.pos }];
      return [{ id: event.zone === 'head' ? 'headshot' : 'enemyHit', pos: event.pos }];
    case 'enemyKilled':
      if (event.enemyType === 'domeCore') return [];
      if (BOSS_PARTS.has(event.enemyType)) return [{ id: 'blast', pos: event.pos }, { id: 'enemyKilled', pos: event.pos }];
      return [{ id: 'enemyKilled', pos: event.pos }];
    case 'enemyAttack': {
      if (event.phase === 'windup') return windupSound(event.enemyType, event.pos);
      const strike = STRIKE_SOUNDS[event.enemyType];
      return strike ? [{ id: strike, pos: event.pos }] : [];
    }
    case 'shieldBroken':
      return [{ id: 'shieldBreak', pos: event.pos }];
    case 'santaHit':
      return [{ id: event.blocked ? 'shieldBlock' : 'santaHurt' }];
    case 'firstAidStarted':
      return [{ id: 'bandage' }];
    case 'droneCalled':
      return [{ id: 'radioCall', pos: event.pos }];
    case 'santaDied':
      return [{ id: 'santaDown' }];
    case 'santaDashed':
      return [{ id: 'dash', pos: event.pos }];
    case 'pickup':
      return [{ id: 'pickup', pos: event.pos }];
    case 'silentNight':
      return [{ id: 'silentNight', pos: event.pos }];
    case 'hookFired':
      return [{ id: 'hookThrow' }];
    case 'hookLatched':
      return [{ id: 'hookLatch', pos: event.pos }];
    case 'empPulse':
      return [{ id: 'emp', pos: event.pos }];
    case 'santaScrambled':
      return [{ id: 'scrambled' }];
    case 'relaySabotaged':
      return [{ id: 'sabotage', pos: event.pos }];
    case 'deviceDestroyed':
      return [{ id: 'deviceDestroyed', pos: event.pos }];
    case 'empPlanted':
      return [{ id: 'empPlanted', pos: event.pos }];
    case 'empArmed':
      return [{ id: 'empArmed', pos: event.pos }];
    case 'empDetonated':
      return [{ id: 'empDetonated', pos: event.pos }];
    case 'gateOpened':
      return [{ id: 'gateOpened' }];
    case 'interceptorLaunched':
      return [{ id: 'interceptor', pos: event.pos }];
    case 'presentIntercepted':
      return [{ id: 'intercept', pos: event.pos }];
    case 'missileLaunched':
      return [{ id: 'missile', pos: event.pos }];
    case 'radarLock':
      return [{ id: 'radarLock', pos: event.pos }];
    case 'domeCracked':
      return [{ id: 'domeCracked', pos: event.pos }];
    case 'checkpoint':
      return [{ id: 'checkpoint' }];
    case 'bossPhase':
      return event.phase <= 3 ? [{ id: 'bossPhase' }] : [];
    case 'levelComplete':
      return [{ id: 'levelComplete' }];
    default:
      return [];
  }
}
