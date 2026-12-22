import { describe, expect, it } from 'vitest';
import { soundsFor } from '../src/audio/gameSounds';
import { SOUND_IDS, type SoundId, isSoundId } from '../src/audio/sounds';
import type { EnemyType } from '../src/entities/Enemy';
import type { PlayEvent } from '../src/game/Mission';

const AT = { x: 3, z: -2 };

/** One of every event, so a new event type has to be listed here (the typecheck enforces it). */
const SAMPLES: { [K in PlayEvent['type']]: Extract<PlayEvent, { type: K }> } = {
  shotFired: { type: 'shotFired', pos: AT, dir: { x: 0, z: 1 } },
  roundJammed: { type: 'roundJammed', pos: AT },
  reloadStarted: { type: 'reloadStarted' },
  reloadFinished: { type: 'reloadFinished' },
  presentFired: { type: 'presentFired', pos: AT },
  presentFizzled: { type: 'presentFizzled', pos: AT },
  explosion: { type: 'explosion', pos: AT, radius: 1, team: 'santa' },
  enemyHit: { type: 'enemyHit', enemyId: 1, pos: AT, blocked: false, zone: 'chest' },
  enemyKilled: { type: 'enemyKilled', enemyId: 1, enemyType: 'techSoldier', pos: AT },
  enemyAttack: { type: 'enemyAttack', enemyId: 1, enemyType: 'techSoldier', pos: AT, height: 1, phase: 'strike' },
  shieldBroken: { type: 'shieldBroken', enemyId: 1, pos: AT, facing: 0 },
  bark: { type: 'bark', enemyId: 1, text: 'Halt!' },
  santaHit: { type: 'santaHit', damage: 10, zone: 'chest', blocked: false },
  santaDied: { type: 'santaDied', cause: 'chest' },
  firstAidStarted: { type: 'firstAidStarted' },
  firstAidFinished: { type: 'firstAidFinished' },
  roundGrounded: { type: 'roundGrounded', pos: AT },
  droneCalled: { type: 'droneCalled', enemyId: 1, pos: AT, text: 'Send the drone.' },
  santaDashed: { type: 'santaDashed', pos: AT },
  pickup: { type: 'pickup', kind: 'cookies', pos: AT },
  silentNight: { type: 'silentNight', pos: AT },
  hookFired: { type: 'hookFired' },
  hookLatched: { type: 'hookLatched', pos: AT },
  empPulse: { type: 'empPulse', pos: AT, radius: 4, source: 'jammer' },
  santaScrambled: { type: 'santaScrambled' },
  relaySabotaged: { type: 'relaySabotaged', deviceId: 1, pos: AT },
  deviceDestroyed: { type: 'deviceDestroyed', deviceId: 1, kind: 'jammer', pos: AT },
  empPlanted: { type: 'empPlanted', pos: AT },
  empArmed: { type: 'empArmed', pos: AT },
  empDetonated: { type: 'empDetonated', pos: AT },
  gateOpened: { type: 'gateOpened', gateId: 'g1' },
  interceptorLaunched: { type: 'interceptorLaunched', pos: AT },
  presentIntercepted: { type: 'presentIntercepted', pos: AT },
  missileLaunched: { type: 'missileLaunched', pos: AT },
  radarLock: { type: 'radarLock', enemyId: 1, pos: AT },
  domeCracked: { type: 'domeCracked', pos: AT },
  objective: { type: 'objective', step: 'relays' },
  checkpoint: { type: 'checkpoint', id: 'c1' },
  memoryFound: { type: 'memoryFound', id: 'm1' },
  announcement: { type: 'announcement', text: 'Attention.' },
  gameOver: { type: 'gameOver' },
  respawned: { type: 'respawned' },
  bossPhase: { type: 'bossPhase', phase: 2 },
  levelComplete: { type: 'levelComplete' },
};

const ENEMY_TYPES: EnemyType[] = ['dummy', 'techSoldier', 'shieldOperator', 'drone', 'fpvDrone', 'launcherBattery', 'radarTruck', 'domeCore'];

/** Sounds played by the menus, the PA banner and the Rudolph motif rather than by a game event. */
const PLAYED_ELSEWHERE: SoundId[] = ['uiMove', 'uiConfirm', 'uiBack', 'paChime', 'rudolphBell'];

function ids(event: PlayEvent): SoundId[] {
  return soundsFor(event).map((cue) => cue.id);
}

/** Every event that can happen in play, with each variant that changes the sound. */
function everyEvent(): PlayEvent[] {
  const events: PlayEvent[] = Object.values(SAMPLES);
  for (const enemyType of ENEMY_TYPES) {
    events.push({ ...SAMPLES.enemyKilled, enemyType });
    events.push({ ...SAMPLES.enemyAttack, enemyType, phase: 'windup' }, { ...SAMPLES.enemyAttack, enemyType, phase: 'strike' });
  }
  events.push(
    { ...SAMPLES.explosion, team: 'enemy' },
    { ...SAMPLES.enemyHit, blocked: true },
    { ...SAMPLES.enemyHit, zone: 'head' },
    { ...SAMPLES.bossPhase, phase: 4 },
  );
  return events;
}

describe('soundsFor', () => {
  it('gives every sound a cause, so none is left unplayed', () => {
    const heard = new Set(everyEvent().flatMap(ids));
    for (const id of PLAYED_ELSEWHERE) heard.add(id);
    expect(SOUND_IDS.filter((id) => !heard.has(id))).toEqual([]);
  });

  it('pans each sound toward where it happened', () => {
    expect(soundsFor(SAMPLES.presentFired)).toEqual([{ id: 'throw', pos: AT }]);
    expect(soundsFor(SAMPLES.santaHit)).toEqual([{ id: 'santaHurt' }]);
  });

  it("tells Santa's blasts from the enemy's", () => {
    expect(ids(SAMPLES.explosion)).toEqual(['presentPop']);
    expect(ids({ ...SAMPLES.explosion, team: 'enemy' })).toEqual(['blast']);
  });

  it('rings a shield block differently from a hit', () => {
    expect(ids(SAMPLES.enemyHit)).toEqual(['enemyHit']);
    expect(ids({ ...SAMPLES.enemyHit, blocked: true })).toEqual(['shieldBlock']);
  });

  it('gives each enemy its own attack sound', () => {
    const strike = (enemyType: EnemyType): SoundId[] => ids({ ...SAMPLES.enemyAttack, enemyType });
    expect(strike('techSoldier')).toEqual(['rifle']);
    expect(strike('shieldOperator')).toEqual(['shieldBash']);
    expect(strike('drone')).toEqual(['droneDrop']);
    expect(strike('domeCore')).toEqual(['domeRing']);
    // Their missiles and interceptors make their own sound when launched.
    expect(strike('launcherBattery')).toEqual([]);
    expect(strike('radarTruck')).toEqual([]);
  });

  it('warns of every real windup, but not the practice dummy', () => {
    expect(ids({ ...SAMPLES.enemyAttack, phase: 'windup' })).toEqual(['windup']);
    expect(ids({ ...SAMPLES.enemyAttack, enemyType: 'dummy', phase: 'windup' })).toEqual([]);
  });

  it('blows up boss parts and leaves the dome to its crack', () => {
    expect(ids({ ...SAMPLES.enemyKilled, enemyType: 'radarTruck' })).toEqual(['blast', 'enemyKilled']);
    expect(ids({ ...SAMPLES.enemyKilled, enemyType: 'domeCore' })).toEqual([]);
    expect(ids(SAMPLES.domeCracked)).toEqual(['domeCracked']);
  });

  it('sounds the three boss phases but not the cracked dome after them', () => {
    expect(ids(SAMPLES.bossPhase)).toEqual(['bossPhase']);
    expect(ids({ ...SAMPLES.bossPhase, phase: 4 })).toEqual([]);
  });

  it('leaves the PA, barks and memories silent: they have their own cues', () => {
    for (const type of ['announcement', 'bark', 'memoryFound', 'objective', 'gameOver', 'respawned'] as const) {
      expect(ids(SAMPLES[type])).toEqual([]);
    }
  });

  it('recognizes only real sound ids', () => {
    expect(isSoundId('rudolphBell')).toBe(true);
    expect(isSoundId('toString')).toBe(false);
    expect(isSoundId('airhorn')).toBe(false);
  });
});
