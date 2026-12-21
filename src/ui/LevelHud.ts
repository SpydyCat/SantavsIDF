/** Seconds a PA line stays up, or at least stays up when newer lines are waiting. */
const PA_TIME = 5;
const PA_MIN_TIME = 2.5;
/** Seconds a toast ("Checkpoint") stays up. */
const TOAST_TIME = 2.2;

export interface LevelHudOptions {
  /** Who is speaking in the announcement banner. */
  speaker?: string;
  /** A boss fight: the banner sits below the boss bar. */
  boss?: boolean;
  /** The on-screen pause button, so the mouse alone can pause. */
  onPause?: () => void;
  /** The banner opens on a new announcement (not on each line queued behind it): the PA chime. */
  onBannerOpen?: () => void;
}

/**
 * The level's own HUD: the current objective, the base's PA announcements
 * (queued, one at a time), short toasts and a pause button.
 */
export class LevelHud {
  private readonly root: HTMLDivElement;
  private readonly objective: HTMLDivElement;
  private readonly pa: HTMLDivElement;
  private readonly paText: HTMLSpanElement;
  private readonly toast: HTMLDivElement;
  private readonly paQueue: string[] = [];
  /** Seconds the current PA line has been up. */
  private paAge = 0;
  private toastLeft = 0;
  private readonly onBannerOpen: () => void;

  constructor(parent: HTMLElement, title: string, options: LevelHudOptions = {}) {
    this.onBannerOpen = options.onBannerOpen ?? (() => {});
    this.root = div(options.boss ? 'level-hud boss' : 'level-hud');
    const panel = div('level-objective-panel');
    const name = div('level-name');
    name.textContent = title;
    this.objective = div('level-objective');
    panel.append(name, this.objective);

    this.pa = div('level-pa');
    const label = document.createElement('span');
    label.className = 'level-pa-label';
    label.textContent = options.speaker ?? 'PA';
    this.paText = document.createElement('span');
    this.pa.append(label, this.paText);
    this.pa.hidden = true;

    this.toast = div('level-toast');
    this.toast.hidden = true;
    this.root.append(panel, this.pa, this.toast);
    const onPause = options.onPause;
    if (onPause) {
      const pause = div('pause-button');
      pause.setAttribute('role', 'button');
      pause.title = 'Pause (Esc)';
      pause.addEventListener('click', () => onPause());
      this.root.append(pause);
    }
    parent.append(this.root);
  }

  dispose(): void {
    this.root.remove();
  }

  /** The PA line on screen, or null (for tests). */
  get announcement(): string | null {
    return this.pa.hidden ? null : this.paText.textContent;
  }

  setObjective(text: string): void {
    if (this.objective.textContent !== text) this.objective.textContent = text;
  }

  announce(text: string): void {
    this.paQueue.push(text);
  }

  /** Drops the line on screen and any still waiting, so the next one plays at once. */
  interruptAnnouncements(): void {
    this.paQueue.length = 0;
    this.pa.hidden = true;
    this.paAge = 0;
  }

  showToast(text: string): void {
    this.toast.textContent = text;
    this.toast.hidden = false;
    this.toastLeft = TOAST_TIME;
  }

  update(dt: number): void {
    this.paAge += dt;
    const waiting = this.paQueue.length > 0;
    if (this.paAge >= PA_TIME || (waiting && (this.pa.hidden || this.paAge >= PA_MIN_TIME))) {
      const next = this.paQueue.shift();
      if (next !== undefined && this.pa.hidden) this.onBannerOpen();
      this.pa.hidden = next === undefined;
      if (next !== undefined) this.paText.textContent = next;
      this.paAge = 0;
    }
    this.toastLeft -= dt;
    if (this.toastLeft <= 0) this.toast.hidden = true;
  }
}

function div(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}
