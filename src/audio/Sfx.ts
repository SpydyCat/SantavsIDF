import type { AudioDebugHook } from '../debug';
import { SOUNDS, SOUND_IDS, type SoundId, isSoundId } from './sounds';

const MAX_VOICES = 24;
/** Sounds that can repeat fast (automatic fire, bursts) play at most this often. */
const MIN_GAP: Partial<Record<SoundId, number>> = {
  santaRifle: 0.05,
  throw: 0.06,
  presentPop: 0.05,
  enemyHit: 0.04,
  shieldBlock: 0.06,
  rifle: 0.05,
  windup: 0.1,
  interceptor: 0.05,
  intercept: 0.05,
  uiMove: 0.02,
};
const DEFAULT_GAP = 0.02;
/** Sounds that shift a little in pitch each time, so repeats do not drone. */
const VARIED: ReadonlySet<SoundId> = new Set<SoundId>([
  'santaRifle',
  'throw',
  'presentPop',
  'enemyHit',
  'shieldBlock',
  'enemyKilled',
  'rifle',
  'hookLatch',
  'dash',
  'interceptor',
  'intercept',
]);

export interface PlayOptions {
  /** -1 (left) to 1 (right). */
  pan?: number;
  /** Seconds from now. */
  delay?: number;
}

/**
 * Plays the synthesized sound effects through one volume control and a
 * compressor, so a pile-up of explosions does not clip. Browsers hold audio
 * until the player presses a key or clicks, so the audio starts inside that
 * first press; sounds before it are skipped rather than saved up.
 */
export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private level: number;
  private voices = 0;
  private readonly lastPlayed = new Map<SoundId, number>();
  private readonly played: Partial<Record<SoundId, number>> = {};

  constructor(volume: number) {
    this.level = volume;
    const unlock = (): void => {
      const ctx = this.context();
      if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
      window.removeEventListener('keydown', unlock, true);
      window.removeEventListener('pointerdown', unlock, true);
    };
    window.addEventListener('keydown', unlock, true);
    window.addEventListener('pointerdown', unlock, true);
  }

  /** "none" until the first press, then the audio context's state ("running" once sound can play). */
  get state(): string {
    return this.ctx?.state ?? 'none';
  }

  /** 0 to 1. */
  set volume(volume: number) {
    this.level = volume;
    if (this.master) this.master.gain.value = volume;
  }

  /** How many times each sound was asked for, played or not (for the smoke tests). */
  counts(): Partial<Record<SoundId, number>> {
    return { ...this.played };
  }

  play(id: SoundId, options: PlayOptions = {}): void {
    this.played[id] = (this.played[id] ?? 0) + 1;
    const ctx = this.ctx;
    if (this.level <= 0 || !ctx || !this.master || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const last = this.lastPlayed.get(id);
    if ((last !== undefined && now - last < (MIN_GAP[id] ?? DEFAULT_GAP)) || this.voices >= MAX_VOICES) return;
    this.lastPlayed.set(id, now);

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.min(Math.max(options.pan ?? 0, -1), 1);
    panner.connect(this.master);
    const delay = options.delay ?? 0;
    const pitch = VARIED.has(id) ? 0.94 + Math.random() * 0.12 : 1;
    const length = SOUNDS[id]({ ctx, out: panner, t: now + delay, pitch });
    this.voices++;
    window.setTimeout(
      () => {
        this.voices--;
        panner.disconnect();
      },
      (delay + length + 0.1) * 1000,
    );
  }

  private context(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const ctx = new AudioContext();
      const master = ctx.createGain();
      master.gain.value = this.level;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.ratio.value = 8;
      master.connect(limiter).connect(ctx.destination);
      this.ctx = ctx;
      this.master = master;
    } catch {
      // No Web Audio: play silently.
    }
    return this.ctx;
  }
}

/** Renders one sound offline and measures it, so the smoke test can check every recipe. */
export async function measureSound(id: SoundId): Promise<{ length: number; peak: number; rms: number }> {
  const rate = 22050;
  const ctx = new OfflineAudioContext(1, rate * 4, rate);
  const length = SOUNDS[id]({ ctx, out: ctx.destination, t: 0, pitch: 1 });
  const data = (await ctx.startRendering()).getChannelData(0);
  const end = Math.min(data.length, Math.ceil(length * rate));
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < end; i++) {
    const sample = Math.abs(data[i]!);
    peak = Math.max(peak, sample);
    sum += sample * sample;
  }
  return { length, peak, rms: Math.sqrt(sum / Math.max(1, end)) };
}

/** Lets the smoke tests list, count and measure the sounds. */
export function installAudioHook(sfx: Sfx): void {
  const hook: AudioDebugHook = {
    ids: () => [...SOUND_IDS],
    counts: () => ({ ...sfx.counts() }),
    state: () => sfx.state,
    measure: (id) => (isSoundId(id) ? measureSound(id) : Promise.reject(new Error(`Unknown sound: ${id}`))),
  };
  window.__audio = hook;
}
