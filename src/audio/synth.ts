/**
 * Building blocks for synthesized sound effects (Web Audio). Every function
 * schedules its nodes on `voice.ctx` starting at `voice.t`, plays into
 * `voice.out`, and returns the seconds until it falls silent.
 */

export interface Voice {
  ctx: BaseAudioContext;
  out: AudioNode;
  /** Start time on the context's clock. */
  t: number;
  /** Multiplies every frequency: small random variety for repeated sounds. */
  pitch: number;
}

/** A silent tail added to envelopes so nodes are not stopped mid-ramp. */
const TAIL = 0.02;
/** Exponential ramps cannot reach zero; this is quiet enough. */
const SILENT = 0.0001;

export interface ToneSpec {
  type: OscillatorType;
  freq: number;
  /** Sweeps to this frequency over the decay. */
  freqEnd?: number;
  attack?: number;
  decay: number;
  gain: number;
  /** Starts this long after the voice's start time. */
  at?: number;
}

/** One oscillator with a percussive envelope and an optional pitch sweep. */
export function tone(voice: Voice, spec: ToneSpec): number {
  const { ctx } = voice;
  const start = voice.t + (spec.at ?? 0);
  const attack = spec.attack ?? 0.005;
  const osc = ctx.createOscillator();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq * voice.pitch, start);
  if (spec.freqEnd !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, spec.freqEnd * voice.pitch), start + attack + spec.decay);
  }
  const amp = envelope(ctx, start, attack, spec.decay, spec.gain);
  osc.connect(amp).connect(voice.out);
  const end = start + attack + spec.decay + TAIL;
  osc.start(start);
  osc.stop(end);
  return end - voice.t;
}

export interface NoiseSpec {
  filter: BiquadFilterType;
  freq: number;
  /** Sweeps the filter to this frequency over the decay. */
  freqEnd?: number;
  q?: number;
  attack?: number;
  decay: number;
  gain: number;
  at?: number;
}

/** Filtered white noise with a percussive envelope: hits, whooshes, booms. */
export function noise(voice: Voice, spec: NoiseSpec): number {
  const { ctx } = voice;
  const start = voice.t + (spec.at ?? 0);
  const attack = spec.attack ?? 0.003;
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = spec.filter;
  filter.Q.value = spec.q ?? 1;
  filter.frequency.setValueAtTime(spec.freq * voice.pitch, start);
  if (spec.freqEnd !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, spec.freqEnd * voice.pitch), start + attack + spec.decay);
  }
  const amp = envelope(ctx, start, attack, spec.decay, spec.gain);
  source.connect(filter).connect(amp).connect(voice.out);
  const end = start + attack + spec.decay + TAIL;
  source.start(start, Math.random() * 0.5);
  source.stop(end);
  return end - voice.t;
}

export interface BellSpec {
  freq: number;
  /** Modulator to carrier frequency ratio. Non-integer ratios ring metallic. */
  ratio: number;
  /** Modulation depth at the strike, as a multiple of the carrier frequency. */
  index: number;
  decay: number;
  gain: number;
  at?: number;
}

/** A struck bell by FM synthesis: bright at the strike, mellowing as it rings out. */
export function bell(voice: Voice, spec: BellSpec): number {
  const { ctx } = voice;
  const start = voice.t + (spec.at ?? 0);
  const freq = spec.freq * voice.pitch;
  const carrier = ctx.createOscillator();
  carrier.frequency.value = freq;
  const modulator = ctx.createOscillator();
  modulator.frequency.value = freq * spec.ratio;
  const depth = ctx.createGain();
  depth.gain.setValueAtTime(freq * spec.index, start);
  depth.gain.exponentialRampToValueAtTime(Math.max(SILENT, freq * spec.index * 0.05), start + spec.decay);
  modulator.connect(depth).connect(carrier.frequency);
  const amp = envelope(ctx, start, 0.002, spec.decay, spec.gain);
  carrier.connect(amp).connect(voice.out);
  const end = start + spec.decay + TAIL;
  for (const osc of [carrier, modulator]) {
    osc.start(start);
    osc.stop(end);
  }
  return end - voice.t;
}

/** A gain node that rises over `attack` to `peak`, then falls away exponentially over `decay`. */
function envelope(ctx: BaseAudioContext, start: number, attack: number, decay: number, peak: number): GainNode {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(SILENT, start);
  amp.gain.exponentialRampToValueAtTime(peak, start + attack);
  amp.gain.exponentialRampToValueAtTime(SILENT, start + attack + decay);
  return amp;
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise per context, shared by every noise voice. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}
