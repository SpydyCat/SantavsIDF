import { type Voice, bell, noise, tone } from './synth';

/** Plays one sound effect on `voice` and returns its length in seconds. */
export type Recipe = (voice: Voice) => number;

/** A cluster of small bells: the sleigh-bell jingle. */
function jingle(v: Voice, at = 0, gain = 0.06): number {
  return Math.max(
    bell(v, { freq: 2400, ratio: 1.7, index: 3, decay: 0.22, gain, at }),
    bell(v, { freq: 2850, ratio: 2.3, index: 3, decay: 0.18, gain, at: at + 0.015 }),
    bell(v, { freq: 3300, ratio: 1.7, index: 2.5, decay: 0.2, gain, at: at + 0.035 }),
    bell(v, { freq: 2620, ratio: 2.3, index: 3, decay: 0.28, gain, at: at + 0.06 }),
    noise(v, { filter: 'highpass', freq: 7000, decay: 0.15, gain: 0.05, at }),
  );
}

/** A heavy, low explosion; `size` stretches it. */
function boom(v: Voice, size = 1): number {
  return Math.max(
    tone(v, { type: 'sine', freq: 90, freqEnd: 32, decay: 0.5 * size, gain: 0.55 }),
    noise(v, { filter: 'lowpass', freq: 1300, freqEnd: 100, decay: 0.7 * size, gain: 0.5 }),
  );
}

/** A descending electric sweep. */
function zap(v: Voice): number {
  return Math.max(
    tone(v, { type: 'sawtooth', freq: 1400, freqEnd: 60, decay: 0.6, gain: 0.1 }),
    noise(v, { filter: 'bandpass', freq: 2000, freqEnd: 300, q: 4, decay: 0.5, gain: 0.25 }),
    tone(v, { type: 'square', freq: 55, decay: 0.4, gain: 0.05 }),
  );
}

/**
 * Every sound effect in the game, by name. Present impacts are comic; the
 * machine's weapons are mechanical and menacing but not realistic (Design Doc §7).
 */
export const SOUNDS = {
  // ---------- Santa ----------
  /** Santa's rifle: a sharp crack over a low thump, heavier than the soldiers' guns. */
  santaRifle: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 2600, q: 0.8, decay: 0.06, gain: 0.3 }),
      noise(v, { filter: 'lowpass', freq: 900, freqEnd: 200, decay: 0.09, gain: 0.32 }),
      tone(v, { type: 'sine', freq: 140, freqEnd: 55, decay: 0.08, gain: 0.3 }),
    ),
  /** The empty magazine coming out. */
  magOut: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 3200, q: 5, decay: 0.03, gain: 0.3 }),
      noise(v, { filter: 'bandpass', freq: 1800, q: 4, decay: 0.05, gain: 0.25, at: 0.08 }),
    ),
  /** A fresh magazine slapped in, then the bolt racked. */
  magIn: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 1400, q: 3, decay: 0.05, gain: 0.35 }),
      noise(v, { filter: 'bandpass', freq: 3600, q: 5, decay: 0.03, gain: 0.3, at: 0.12 }),
      noise(v, { filter: 'bandpass', freq: 2400, q: 5, decay: 0.04, gain: 0.3, at: 0.19 }),
    ),
  /** A jammed round: a dry click. */
  jam: (v) => noise(v, { filter: 'bandpass', freq: 4200, q: 6, decay: 0.03, gain: 0.35 }),
  throw: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 900, freqEnd: 2400, q: 1.2, attack: 0.01, decay: 0.09, gain: 0.22 }),
      tone(v, { type: 'triangle', freq: 520, freqEnd: 780, decay: 0.05, gain: 0.07 }),
    ),
  fizzle: (v) =>
    Math.max(
      noise(v, { filter: 'highpass', freq: 3000, decay: 0.25, gain: 0.14 }),
      tone(v, { type: 'square', freq: 180, freqEnd: 90, decay: 0.2, gain: 0.05 }),
    ),
  presentPop: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 420, freqEnd: 70, decay: 0.18, gain: 0.45 }),
      noise(v, { filter: 'lowpass', freq: 2500, freqEnd: 300, decay: 0.22, gain: 0.3 }),
      noise(v, { filter: 'highpass', freq: 6000, decay: 0.12, gain: 0.07, at: 0.03 }),
    ),
  dash: (v) => jingle(v),
  hookThrow: (v) => noise(v, { filter: 'bandpass', freq: 600, freqEnd: 3000, q: 3, attack: 0.01, decay: 0.14, gain: 0.25 }),
  hookLatch: (v) =>
    Math.max(
      bell(v, { freq: 1500, ratio: 1.41, index: 1.5, decay: 0.18, gain: 0.14 }),
      noise(v, { filter: 'highpass', freq: 3000, decay: 0.03, gain: 0.14 }),
    ),
  silentNight: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 523, attack: 0.25, decay: 1.6, gain: 0.11 }),
      tone(v, { type: 'sine', freq: 659, attack: 0.25, decay: 1.6, gain: 0.11 }),
      tone(v, { type: 'sine', freq: 784, attack: 0.25, decay: 1.6, gain: 0.11 }),
      bell(v, { freq: 1046, ratio: 3.5, index: 1, decay: 1.8, gain: 0.09, at: 0.05 }),
    ),
  santaHurt: (v) =>
    Math.max(
      tone(v, { type: 'sawtooth', freq: 260, freqEnd: 140, decay: 0.16, gain: 0.16 }),
      noise(v, { filter: 'bandpass', freq: 900, decay: 0.08, gain: 0.25 }),
    ),
  santaDown: (v) =>
    Math.max(
      tone(v, { type: 'triangle', freq: 392, decay: 0.3, gain: 0.2 }),
      tone(v, { type: 'triangle', freq: 330, decay: 0.3, gain: 0.2, at: 0.22 }),
      tone(v, { type: 'triangle', freq: 262, decay: 0.8, gain: 0.2, at: 0.44 }),
    ),
  pickup: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 880, decay: 0.12, gain: 0.17 }),
      tone(v, { type: 'sine', freq: 1320, decay: 0.2, gain: 0.15, at: 0.07 }),
    ),

  // ---------- Hits on the enemy ----------
  enemyHit: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 1400, q: 2, decay: 0.06, gain: 0.32 }),
      tone(v, { type: 'square', freq: 220, freqEnd: 120, decay: 0.05, gain: 0.07 }),
    ),
  /** A round through a helmet or none: a sharp crack over the hit. */
  headshot: (v) =>
    Math.max(
      noise(v, { filter: 'highpass', freq: 3000, decay: 0.03, gain: 0.3 }),
      tone(v, { type: 'square', freq: 1800, freqEnd: 600, decay: 0.05, gain: 0.08 }),
      noise(v, { filter: 'bandpass', freq: 1100, q: 2, decay: 0.08, gain: 0.3 }),
    ),
  /** A field dressing torn open. */
  bandage: (v) => noise(v, { filter: 'bandpass', freq: 2400, freqEnd: 1200, q: 1.5, attack: 0.02, decay: 0.35, gain: 0.22 }),
  shieldBlock: (v) =>
    Math.max(
      bell(v, { freq: 820, ratio: 2.76, index: 2, decay: 0.35, gain: 0.2 }),
      noise(v, { filter: 'highpass', freq: 4000, decay: 0.04, gain: 0.14 }),
    ),
  shieldBreak: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 2500, decay: 0.3, gain: 0.3 }),
      bell(v, { freq: 600, ratio: 2.76, index: 3, decay: 0.5, gain: 0.15 }),
    ),
  enemyKilled: (v) =>
    Math.max(
      noise(v, { filter: 'lowpass', freq: 900, freqEnd: 150, decay: 0.25, gain: 0.38 }),
      tone(v, { type: 'square', freq: 300, freqEnd: 60, decay: 0.22, gain: 0.1 }),
    ),

  // ---------- The machine's weapons ----------
  windup: (v) =>
    Math.max(
      tone(v, { type: 'square', freq: 300, freqEnd: 900, attack: 0.02, decay: 0.35, gain: 0.05 }),
      tone(v, { type: 'triangle', freq: 600, freqEnd: 1800, attack: 0.02, decay: 0.35, gain: 0.04 }),
    ),
  rifle: (v) =>
    Math.max(
      noise(v, { filter: 'highpass', freq: 1800, decay: 0.07, gain: 0.32 }),
      tone(v, { type: 'square', freq: 160, freqEnd: 80, decay: 0.06, gain: 0.13 }),
    ),
  shieldBash: (v) =>
    Math.max(
      noise(v, { filter: 'lowpass', freq: 600, decay: 0.15, gain: 0.45 }),
      tone(v, { type: 'sine', freq: 120, freqEnd: 60, decay: 0.15, gain: 0.35 }),
    ),
  droneDrop: (v) => tone(v, { type: 'sine', freq: 1400, freqEnd: 300, decay: 0.6, gain: 0.11 }),
  /** The kamikaze drone's lock: motors winding up into a scream over its 0.8 s warning. */
  fpvWhine: (v) =>
    Math.max(
      tone(v, { type: 'sawtooth', freq: 320, freqEnd: 1500, attack: 0.7, decay: 0.12, gain: 0.07 }),
      tone(v, { type: 'square', freq: 640, freqEnd: 3000, attack: 0.7, decay: 0.12, gain: 0.025 }),
      noise(v, { filter: 'bandpass', freq: 1800, freqEnd: 6000, q: 3, attack: 0.7, decay: 0.12, gain: 0.08 }),
    ),
  /** A squad radioing for a drone: squelch, two pips, squelch. */
  radioCall: (v) =>
    Math.max(
      noise(v, { filter: 'bandpass', freq: 1800, q: 1.2, decay: 0.08, gain: 0.18 }),
      tone(v, { type: 'square', freq: 1250, decay: 0.06, gain: 0.05, at: 0.1 }),
      tone(v, { type: 'square', freq: 1250, decay: 0.06, gain: 0.05, at: 0.2 }),
      noise(v, { filter: 'bandpass', freq: 1800, q: 1.2, decay: 0.12, gain: 0.16, at: 0.32 }),
    ),
  blast: (v) => boom(v),
  domeRing: (v) =>
    Math.max(
      tone(v, { type: 'sawtooth', freq: 220, freqEnd: 440, decay: 0.25, gain: 0.08 }),
      tone(v, { type: 'sine', freq: 880, decay: 0.3, gain: 0.09 }),
    ),
  interceptor: (v) =>
    Math.max(
      noise(v, { filter: 'highpass', freq: 2500, freqEnd: 6000, attack: 0.02, decay: 0.45, gain: 0.18 }),
      tone(v, { type: 'sine', freq: 180, freqEnd: 90, decay: 0.1, gain: 0.28 }),
    ),
  intercept: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 600, freqEnd: 150, decay: 0.1, gain: 0.28 }),
      noise(v, { filter: 'highpass', freq: 5000, decay: 0.15, gain: 0.11 }),
      bell(v, { freq: 2000, ratio: 2.4, index: 1, decay: 0.15, gain: 0.06 }),
    ),
  missile: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 140, freqEnd: 60, decay: 0.15, gain: 0.42 }),
      noise(v, { filter: 'bandpass', freq: 1500, freqEnd: 3500, attack: 0.05, decay: 0.7, gain: 0.14 }),
    ),
  radarLock: (v) =>
    Math.max(
      tone(v, { type: 'square', freq: 1760, decay: 0.06, gain: 0.07 }),
      tone(v, { type: 'square', freq: 1760, decay: 0.06, gain: 0.07, at: 0.09 }),
      tone(v, { type: 'square', freq: 1760, decay: 0.06, gain: 0.07, at: 0.18 }),
      tone(v, { type: 'square', freq: 1760, decay: 0.25, gain: 0.07, at: 0.27 }),
    ),

  // ---------- EMP and devices ----------
  emp: (v) => zap(v),
  scrambled: (v) =>
    Math.max(
      ...[1200, 700, 1600, 500].map((freq, i) => tone(v, { type: 'square', freq, decay: 0.04, gain: 0.06, at: i * 0.05 })),
    ),
  sabotage: (v) =>
    Math.max(
      tone(v, { type: 'sawtooth', freq: 80, freqEnd: 240, attack: 0.05, decay: 0.5, gain: 0.09 }),
      noise(v, { filter: 'bandpass', freq: 3000, q: 8, decay: 0.4, gain: 0.1 }),
    ),
  deviceDestroyed: (v) =>
    Math.max(
      noise(v, { filter: 'lowpass', freq: 1800, freqEnd: 200, decay: 0.3, gain: 0.35 }),
      bell(v, { freq: 2400, ratio: 3.1, index: 2, decay: 0.25, gain: 0.07 }),
    ),
  empPlanted: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 110, freqEnd: 80, decay: 0.12, gain: 0.42 }),
      noise(v, { filter: 'lowpass', freq: 400, decay: 0.08, gain: 0.3 }),
      tone(v, { type: 'square', freq: 1200, decay: 0.08, gain: 0.07, at: 0.2 }),
    ),
  empArmed: (v) =>
    Math.max(...[880, 660, 880, 660].map((freq, i) => tone(v, { type: 'square', freq, decay: 0.12, gain: 0.07, at: i * 0.18 }))),
  empDetonated: (v) => Math.max(boom(v, 1.6), zap(v)),
  gateOpened: (v) =>
    Math.max(
      noise(v, { filter: 'lowpass', freq: 500, attack: 0.1, decay: 0.9, gain: 0.24 }),
      tone(v, { type: 'sawtooth', freq: 70, freqEnd: 55, attack: 0.1, decay: 0.9, gain: 0.07 }),
      tone(v, { type: 'sine', freq: 160, freqEnd: 90, decay: 0.2, gain: 0.3, at: 0.85 }),
    ),

  // ---------- Boss beats ----------
  bossPhase: (v) =>
    Math.max(
      ...[110, 131, 165].map((freq) => tone(v, { type: 'sawtooth', freq, attack: 0.02, decay: 0.8, gain: 0.06 })),
      noise(v, { filter: 'lowpass', freq: 300, decay: 0.6, gain: 0.3 }),
    ),
  domeCracked: (v) =>
    Math.max(
      boom(v, 2),
      ...[1800, 2300, 2900, 3700].map((freq, i) =>
        bell(v, { freq, ratio: 2.9, index: 2.5, decay: 0.6 + i * 0.15, gain: 0.05, at: i * 0.07 }),
      ),
      noise(v, { filter: 'highpass', freq: 3500, decay: 1.2, gain: 0.18 }),
    ),

  // ---------- Mission and story ----------
  checkpoint: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 784, decay: 0.2, gain: 0.17 }),
      tone(v, { type: 'sine', freq: 1175, decay: 0.35, gain: 0.17, at: 0.1 }),
    ),
  paChime: (v) =>
    Math.max(
      tone(v, { type: 'sine', freq: 659, decay: 0.55, gain: 0.14 }),
      tone(v, { type: 'triangle', freq: 659, decay: 0.3, gain: 0.05 }),
      tone(v, { type: 'sine', freq: 523, decay: 0.8, gain: 0.14, at: 0.32 }),
      tone(v, { type: 'triangle', freq: 523, decay: 0.4, gain: 0.05, at: 0.32 }),
    ),
  levelComplete: (v) =>
    Math.max(
      ...[523, 659, 784, 1046].map((freq, i) =>
        tone(v, { type: 'triangle', freq, decay: i === 3 ? 0.7 : 0.25, gain: 0.14, at: i * 0.1 }),
      ),
    ),
  /** The Rudolph motif's one bell: a single sleigh bell, left to ring out (Design Doc §7). */
  rudolphBell: (v) =>
    Math.max(
      bell(v, { freq: 1320, ratio: 1.47, index: 2.2, decay: 3, gain: 0.2 }),
      bell(v, { freq: 2640, ratio: 2.1, index: 1, decay: 1.5, gain: 0.05 }),
    ),

  // ---------- Menus ----------
  uiMove: (v) => tone(v, { type: 'square', freq: 1200, decay: 0.025, gain: 0.04 }),
  uiConfirm: (v) =>
    Math.max(
      tone(v, { type: 'triangle', freq: 660, decay: 0.06, gain: 0.14 }),
      tone(v, { type: 'triangle', freq: 990, decay: 0.08, gain: 0.12, at: 0.05 }),
    ),
  uiBack: (v) => tone(v, { type: 'triangle', freq: 600, freqEnd: 400, decay: 0.08, gain: 0.12 }),
} satisfies Record<string, Recipe>;

export type SoundId = keyof typeof SOUNDS;

export const SOUND_IDS = Object.keys(SOUNDS) as SoundId[];

export function isSoundId(id: string): id is SoundId {
  return Object.hasOwn(SOUNDS, id);
}
