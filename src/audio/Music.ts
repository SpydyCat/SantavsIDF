/**
 * Background music: one looping track. Browsers block audio until the player
 * has interacted with the page, so if the first attempt is refused it starts
 * on the first key press or click instead.
 */
export class Music {
  private readonly audio = new Audio();
  private waitingForInput = false;
  /** The volume setting, 0 to 1. */
  private level: number;
  /** How far the track is faded in, 0 to 1 (the Rudolph motif fades it out). */
  private fade = 1;
  private fadeFrame = 0;

  constructor(volume: number) {
    this.level = volume;
    this.audio.loop = true;
    this.audio.volume = volume;
    this.audio.preload = 'auto';
  }

  /** The current track's URL, or '' (for tests). */
  get track(): string {
    return this.audio.src;
  }

  get playing(): boolean {
    return !this.audio.paused;
  }

  /** How far the track is faded in: 1 normally, 0 during the Rudolph motif's silence. */
  get fadeLevel(): number {
    return this.fade;
  }

  /** The volume setting, 0 to 1 (before any fade). */
  get volume(): number {
    return this.level;
  }

  set volume(volume: number) {
    this.level = volume;
    this.apply();
  }

  /** `path` is relative to the site root, e.g. "Music/11 - Santa VS the IDF - EMP.mp3". A track already playing carries on. */
  play(path: string): void {
    const src = new URL(encodeURI(path), document.baseURI).href;
    if (this.audio.src === src && this.playing) {
      if (this.fade < 1) this.fadeTo(1, 1);
      return;
    }
    cancelAnimationFrame(this.fadeFrame);
    this.fade = 1;
    this.apply();
    this.audio.src = src;
    this.start();
  }

  /** Fades the track toward `target` (0 silent, 1 the set volume) over `seconds`. */
  fadeTo(target: number, seconds: number): void {
    cancelAnimationFrame(this.fadeFrame);
    const from = this.fade;
    const start = performance.now();
    const step = (now: number): void => {
      // A frame's timestamp can fall just before `start`; clamp so the volume never overshoots.
      const t = seconds > 0 ? Math.min(1, Math.max(0, (now - start) / (seconds * 1000))) : 1;
      this.fade = from + (target - from) * t;
      this.apply();
      if (t < 1) this.fadeFrame = requestAnimationFrame(step);
    };
    this.fadeFrame = requestAnimationFrame(step);
  }

  stop(): void {
    this.audio.pause();
  }

  private apply(): void {
    this.audio.volume = this.level * this.fade;
  }

  private start(): void {
    this.audio.play().catch(() => this.waitForInput());
  }

  private waitForInput(): void {
    if (this.waitingForInput) return;
    this.waitingForInput = true;
    const retry = (): void => {
      window.removeEventListener('keydown', retry);
      window.removeEventListener('pointerdown', retry);
      this.waitingForInput = false;
      this.start();
    };
    window.addEventListener('keydown', retry);
    window.addEventListener('pointerdown', retry);
  }
}
