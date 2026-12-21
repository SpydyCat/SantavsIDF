import type { Action } from '../core/Input';
import type { MemoryItem } from '../game/level';

/** Seconds a line must be up before a press moves on, so combat button-mashing cannot skip it. */
const READ_LOCK = 0.6;
const CONTINUE: readonly Action[] = ['interact', 'fire', 'dash'];

/**
 * A Rudolph memory (Design Doc §4.5): a quiet full-screen card over the
 * paused game, one line at a time. Grief, not jokes.
 */
export class MemoryScene {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLDivElement;
  private readonly lines: HTMLDivElement;
  private memory: MemoryItem | null = null;
  private shown = 0;
  private lineAge = 0;

  constructor(parent: HTMLElement) {
    this.root = div('memory-scene');
    const card = div('memory-card');
    const kicker = div('memory-kicker');
    kicker.textContent = 'A memory of Rudolph';
    this.title = div('memory-title');
    this.lines = div('memory-lines');
    const hint = div('memory-hint');
    hint.textContent = '[E / click] continue';
    card.append(kicker, this.title, this.lines, hint);
    this.root.append(card);
    this.root.hidden = true;
    parent.append(this.root);
  }

  get open(): boolean {
    return this.memory !== null;
  }

  dispose(): void {
    this.root.remove();
  }

  show(memory: MemoryItem): void {
    this.memory = memory;
    this.title.textContent = memory.title;
    this.lines.replaceChildren();
    this.shown = 0;
    this.root.hidden = false;
    this.nextLine();
  }

  /** Returns true when the last line has been dismissed and the scene closed. */
  update(dt: number, pressed: ReadonlySet<Action>): boolean {
    if (!this.memory) return false;
    this.lineAge += dt;
    if (this.lineAge < READ_LOCK || !CONTINUE.some((action) => pressed.has(action))) return false;
    if (this.shown < this.memory.lines.length) {
      this.nextLine();
      return false;
    }
    this.memory = null;
    this.root.hidden = true;
    return true;
  }

  private nextLine(): void {
    const text = this.memory?.lines[this.shown];
    if (text === undefined) return;
    const line = div('memory-line');
    line.textContent = text;
    this.lines.append(line);
    this.shown++;
    this.lineAge = 0;
  }
}

function div(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}
