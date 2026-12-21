import type { Input, MenuAction } from '../core/Input';
import { runAnimationLoop } from '../core/Loop';

export interface ButtonItem {
  kind: 'button';
  label: string;
  onSelect(): void;
}

export interface SliderItem {
  kind: 'slider';
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format(value: number): string;
  onChange(value: number): void;
}

export type MenuItem = ButtonItem | SliderItem;

export interface PanelSpec {
  /** Names the panel for tests ("title", "pause", ...). */
  id: string;
  /** Extra CSS class for the panel's look ("menu-title", "menu-story"). */
  className?: string;
  kicker?: string;
  title?: string;
  /** Plain text (newlines kept) or ready-made content. */
  body?: string | HTMLElement;
  items: MenuItem[];
  /** Esc / B / Start. Left out: closes this panel. Null: does nothing. */
  onBack?: (() => void) | null;
  /** Seconds before the panel takes input, for panels that open mid-fight. */
  readLock?: number;
  /** The item focused first. */
  focus?: number;
}

/** What the smoke tests can read about the panel on top. */
/** The cues a menu asks for; the engine maps them to sound effects. */
export type MenuSound = 'move' | 'confirm' | 'back';

export interface MenuState {
  id: string;
  items: string[];
  focused: number;
  locked: boolean;
}

export function button(label: string, onSelect: () => void): ButtonItem {
  return { kind: 'button', label, onSelect };
}

/** Pixels the body scrolls per up / down press when there is nothing to move focus between. */
const SCROLL_STEP = 60;

/**
 * Every menu and card in the game: a stack of panels drawn over whatever is
 * running. Only the top panel shows and takes input. Keyboard, gamepad and
 * mouse all move the same focus. Opening or closing a panel flushes pending
 * input, so the press that did it cannot also act on the next screen.
 */
export class MenuStack {
  private readonly root: HTMLDivElement;
  private readonly panels: Panel[] = [];
  /** Bumped on every push or pop, so an action that changes the stack ends the frame's input. */
  private version = 0;

  constructor(
    parent: HTMLElement,
    private readonly input: Input,
    private readonly sound: (sound: MenuSound) => void = () => {},
  ) {
    this.root = div('menus');
    parent.append(this.root);
    runAnimationLoop((elapsed) => this.update(Math.min(elapsed, 0.1)));
  }

  get open(): boolean {
    return this.panels.length > 0;
  }

  state(): MenuState | null {
    return this.panels.at(-1)?.state() ?? null;
  }

  push(spec: PanelSpec): void {
    this.input.flush();
    this.panels.at(-1)?.setVisible(false);
    const panel = new Panel(spec, () => this.back(), this.sound);
    this.panels.push(panel);
    this.root.append(panel.el);
    this.version++;
  }

  /** Swaps the top panel for another (the next story card) without going back through the one below. */
  replace(spec: PanelSpec): void {
    this.panels.pop()?.el.remove();
    this.push(spec);
  }

  pop(): void {
    this.input.flush();
    this.panels.pop()?.el.remove();
    this.panels.at(-1)?.setVisible(true);
    this.version++;
  }

  clear(): void {
    if (!this.open) return;
    this.input.flush();
    for (const panel of this.panels) panel.el.remove();
    this.panels.length = 0;
    this.version++;
  }

  private update(dt: number): void {
    const top = this.panels.at(-1);
    if (!top) return;
    top.tick(dt);
    const version = this.version;
    for (const action of this.input.sampleMenu()) {
      top.handle(action);
      if (this.version !== version) return;
    }
  }

  private back(): void {
    const onBack = this.panels.at(-1)?.spec.onBack;
    if (onBack === null) return;
    this.sound('back');
    if (onBack) onBack();
    else this.pop();
  }
}

/** One panel's DOM and focus. */
class Panel {
  readonly el: HTMLDivElement;
  private readonly body: HTMLDivElement | null = null;
  private readonly rows: HTMLDivElement[] = [];
  private focused: number;
  private age = 0;

  constructor(
    readonly spec: PanelSpec,
    private readonly back: () => void,
    private readonly sound: (sound: MenuSound) => void,
  ) {
    this.el = div(`menu-panel menu-${spec.id}${spec.className ? ` ${spec.className}` : ''}`);
    const card = div('menu-card');
    if (spec.kicker) card.append(text('menu-kicker', spec.kicker));
    if (spec.title) card.append(text('menu-heading', spec.title));
    if (spec.body !== undefined) {
      this.body = div('menu-body');
      if (typeof spec.body === 'string') this.body.textContent = spec.body;
      else this.body.append(spec.body);
      card.append(this.body);
    }
    const list = div('menu-items');
    spec.items.forEach((item, index) => {
      const row = item.kind === 'button' ? this.buttonRow(item, index) : this.sliderRow(item, index);
      this.rows.push(row);
      list.append(row);
    });
    card.append(list);
    this.el.append(card);
    this.focused = Math.min(Math.max(spec.focus ?? 0, 0), Math.max(spec.items.length - 1, 0));
    this.setFocus(this.focused);
  }

  private get locked(): boolean {
    return this.age < (this.spec.readLock ?? 0);
  }

  state(): MenuState {
    return {
      id: this.spec.id,
      items: this.spec.items.map((item) => (item.kind === 'button' ? item.label : `${item.label}: ${item.format(item.value)}`)),
      focused: this.focused,
      locked: this.locked,
    };
  }

  setVisible(visible: boolean): void {
    this.el.hidden = !visible;
  }

  tick(dt: number): void {
    this.age += dt;
    this.el.classList.toggle('locked', this.locked);
  }

  handle(action: MenuAction): void {
    if (this.locked) return;
    switch (action) {
      case 'up':
      case 'down':
        this.move(action === 'up' ? -1 : 1);
        return;
      case 'left':
      case 'right':
        this.adjust(action === 'left' ? -1 : 1);
        return;
      case 'confirm':
        this.activate(this.focused);
        return;
      case 'back':
        this.back();
        return;
    }
  }

  private move(delta: number): void {
    const count = this.spec.items.length;
    // With one choice there is nothing to move between: scroll long text (the credits) instead.
    if (count <= 1 && this.body) {
      this.body.scrollTop += delta * SCROLL_STEP;
      return;
    }
    if (count > 1) this.focus((this.focused + delta + count) % count);
  }

  private adjust(direction: number): void {
    const item = this.spec.items[this.focused];
    if (item?.kind !== 'slider') return;
    this.setSlider(item, this.focused, item.value + direction * item.step);
  }

  private activate(index: number): void {
    const item = this.spec.items[index];
    if (item?.kind !== 'button' || this.locked) return;
    this.sound('confirm');
    item.onSelect();
  }

  /** Moves the focus because the player did, with a tick. */
  private focus(index: number): void {
    if (index === this.focused) return;
    this.setFocus(index);
    this.sound('move');
  }

  private setFocus(index: number): void {
    this.focused = index;
    this.rows.forEach((row, i) => row.classList.toggle('focused', i === index));
    this.rows[index]?.scrollIntoView({ block: 'nearest' });
  }

  private setSlider(item: SliderItem, index: number, value: number): void {
    const clamped = Math.min(Math.max(Math.round(value / item.step) * item.step, item.min), item.max);
    if (clamped === item.value) return;
    item.value = clamped;
    item.onChange(clamped);
    this.sound('move');
    const row = this.rows[index];
    const range = row?.querySelector('input');
    if (range) range.value = String(clamped);
    const readout = row?.querySelector('.menu-slider-value');
    if (readout) readout.textContent = item.format(clamped);
  }

  private buttonRow(item: ButtonItem, index: number): HTMLDivElement {
    const row = text('menu-item', item.label);
    row.setAttribute('role', 'button');
    row.addEventListener('pointerenter', () => this.focus(index));
    row.addEventListener('click', () => this.activate(index));
    return row;
  }

  private sliderRow(item: SliderItem, index: number): HTMLDivElement {
    const row = div('menu-item menu-slider');
    const range = document.createElement('input');
    range.type = 'range';
    range.min = String(item.min);
    range.max = String(item.max);
    range.step = String(item.step);
    range.value = String(item.value);
    range.tabIndex = -1;
    range.addEventListener('input', () => this.setSlider(item, index, Number(range.value)));
    row.append(text('menu-slider-label', item.label), range, text('menu-slider-value', item.format(item.value)));
    row.addEventListener('pointerenter', () => this.focus(index));
    return row;
  }
}

function div(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

function text(className: string, content: string): HTMLDivElement {
  const el = div(className);
  el.textContent = content;
  return el;
}
