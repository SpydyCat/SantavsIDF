import { RIFLE } from '../entities/Rifle';
import type { Game } from '../game/Game';

/** In-game heads-up display, drawn with DOM elements over the canvas. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly healthFill: HTMLDivElement;
  private readonly healthText: HTMLSpanElement;
  private readonly spiritFill: HTMLDivElement;
  private readonly spiritReady: HTMLSpanElement;
  private readonly ammoFill: HTMLDivElement;
  private readonly ammoText: HTMLSpanElement;
  private readonly dashPip: HTMLDivElement;
  private readonly hookPip: HTMLDivElement;
  private readonly presentPip: HTMLDivElement;
  private readonly scrambled: HTMLDivElement;
  private readonly prompt: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud');
    const bars = el('div', 'hud-bars');

    const health = bar('health', 'Health');
    this.healthFill = health.fill;
    this.healthText = el('span', 'hud-value');
    health.row.append(this.healthText);

    // "Bad kids get coal, but bad adults get LEAD."
    const ammo = bar('ammo', 'Lead');
    this.ammoFill = ammo.fill;
    this.ammoText = el('span', 'hud-value');
    ammo.row.append(this.ammoText);

    const spirit = bar('spirit', 'Christmas Spirit');
    this.spiritFill = spirit.fill;
    this.spiritReady = el('span', 'hud-ready');
    this.spiritReady.textContent = 'SILENT NIGHT READY [Q / Y]';
    spirit.row.append(this.spiritReady);

    const pips = el('div', 'hud-pips');
    this.dashPip = pip('Dash');
    this.hookPip = pip('Hook');
    this.presentPip = pip('Present');
    pips.append(this.dashPip, this.hookPip, this.presentPip);

    this.scrambled = el('div', 'hud-scrambled');
    this.scrambled.textContent = 'SCRAMBLED: rifle and presents misfiring';
    bars.append(this.scrambled, health.row, ammo.row, spirit.row, pips);

    this.prompt = el('div', 'hud-prompt');
    this.prompt.textContent = '[E / X] Sabotage relay';
    this.root.append(bars, this.prompt);
    parent.append(this.root);
  }

  update(game: Game): void {
    const health = game.santa.health;
    this.healthFill.style.width = `${(health.fraction * 100).toFixed(1)}%`;
    this.healthText.textContent = `${Math.ceil(health.current)} / ${health.max}`;
    this.healthFill.classList.toggle('low', health.fraction <= 0.3);

    this.spiritFill.style.width = `${(game.spirit.fraction * 100).toFixed(1)}%`;
    this.spiritReady.style.visibility = game.spirit.full ? 'visible' : 'hidden';

    this.updateAmmo(game);
    setPip(this.dashPip, game.santa.dashCooldownFraction);
    setPip(this.hookPip, game.hook.cooldownFraction);
    setPip(this.presentPip, game.santa.presents.cooldownFraction);
    this.scrambled.style.visibility = game.santa.alive && game.santa.scrambled ? 'visible' : 'hidden';
    const target = game.interactTarget();
    this.prompt.style.visibility = target ? 'visible' : 'hidden';
    const text = `[E / X] ${target?.interactLabel ?? ''}`;
    if (target && this.prompt.textContent !== text) this.prompt.textContent = text;
  }

  dispose(): void {
    this.root.remove();
  }

  /** Rounds left in the magazine, or the reload filling back up. */
  private updateAmmo(game: Game): void {
    const rifle = game.santa.rifle;
    const fraction = rifle.reloading ? rifle.reloadProgress : rifle.rounds / RIFLE.magazine;
    this.ammoFill.style.width = `${(fraction * 100).toFixed(1)}%`;
    this.ammoFill.classList.toggle('reloading', rifle.reloading);
    const text = rifle.reloading ? 'RELOADING' : `${rifle.rounds} / ${RIFLE.magazine}`;
    if (this.ammoText.textContent !== text) this.ammoText.textContent = text;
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
