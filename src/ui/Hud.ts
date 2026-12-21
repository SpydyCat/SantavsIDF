import type { Game } from '../game/Game';

/** In-game heads-up display, drawn with DOM elements over the canvas. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly healthFill: HTMLDivElement;
  private readonly healthText: HTMLSpanElement;
  private readonly spiritFill: HTMLDivElement;
  private readonly spiritReady: HTMLSpanElement;
  private readonly dashPip: HTMLDivElement;
  private readonly hookPip: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud');
    const bars = el('div', 'hud-bars');

    const health = bar('health', 'Health');
    this.healthFill = health.fill;
    this.healthText = el('span', 'hud-value');
    health.row.append(this.healthText);

    const spirit = bar('spirit', 'Christmas Spirit');
    this.spiritFill = spirit.fill;
    this.spiritReady = el('span', 'hud-ready');
    this.spiritReady.textContent = 'SILENT NIGHT READY [Q / Y]';
    spirit.row.append(this.spiritReady);

    const pips = el('div', 'hud-pips');
    this.dashPip = pip('Dash');
    this.hookPip = pip('Hook');
    pips.append(this.dashPip, this.hookPip);

    bars.append(health.row, spirit.row, pips);
    this.root.append(bars);
    parent.append(this.root);
  }

  update(game: Game): void {
    const health = game.santa.health;
    this.healthFill.style.width = `${(health.fraction * 100).toFixed(1)}%`;
    this.healthText.textContent = `${Math.ceil(health.current)} / ${health.max}`;
    this.healthFill.classList.toggle('low', health.fraction <= 0.3);

    this.spiritFill.style.width = `${(game.spirit.fraction * 100).toFixed(1)}%`;
    this.spiritReady.style.visibility = game.spirit.full ? 'visible' : 'hidden';

    setPip(this.dashPip, game.santa.dashCooldownFraction);
    setPip(this.hookPip, game.hook.cooldownFraction);
  }

  dispose(): void {
    this.root.remove();
  }
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  return element;
}

function bar(kind: string, label: string): { row: HTMLDivElement; fill: HTMLDivElement } {
  const row = el('div', `hud-row hud-${kind}`);
  const name = el('span', 'hud-label');
  name.textContent = label;
  const track = el('div', 'hud-track');
  const fill = el('div', 'hud-fill');
  track.append(fill);
  row.append(name, track);
  return { row, fill };
}

function pip(label: string): HTMLDivElement {
  const p = el('div', 'hud-pip');
  p.textContent = label;
  return p;
}

/** A pip is lit when its ability is ready (cooldown fraction 0). */
function setPip(p: HTMLDivElement, cooldownFraction: number): void {
  p.classList.toggle('ready', cooldownFraction <= 0);
  p.style.setProperty('--cooldown', cooldownFraction.toFixed(3));
}
