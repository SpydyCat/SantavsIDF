/**
 * Background music: one looping track. Browsers block audio until the player
 * has interacted with the page, so if the first attempt is refused it starts
 * on the first key press or click instead.
 */
export class Music {
  private readonly audio = new Audio();
  private waitingForInput = false;

  constructor(volume: number) {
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

  /** 0 to 1. */
  get volume(): number {
    return this.audio.volume;
  }

  set volume(volume: number) {
    this.audio.volume = volume;
  }

  /** `path` is relative to the site root, e.g. "Music/11 - Santa VS the IDF - EMP.mp3". A track already playing carries on. */
  play(path: string): void {
    const src = new URL(encodeURI(path), document.baseURI).href;
    if (this.audio.src === src && this.playing) return;
    this.audio.src = src;
    this.start();
  }

  stop(): void {
    this.audio.pause();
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
