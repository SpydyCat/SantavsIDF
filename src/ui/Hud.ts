import { ZONES, type Zone } from '../entities/body';
import { RIFLE } from '../entities/Rifle';
import type { Wounds } from '../entities/Wounds';
import type { Game } from '../game/Game';

const SVG = 'http://www.w3.org/2000/svg';

/** The body diagram, facing the player: Santa's right side is on the viewer's left. */
const FIGURE: Record<Zone, { tag: 'circle' | 'rect'; attrs: Record<string, number> }> = {
  head: { tag: 'circle', attrs: { cx: 20, cy: 8, r: 6.5 } },
  chest: { tag: 'rect', attrs: { x: 12, y: 16, width: 16, height: 14, rx: 2 } },
  stomach: { tag: 'rect', attrs: { x: 12, y: 31, width: 16, height: 10, rx: 2 } },
  rightArm: { tag: 'rect', attrs: { x: 4.5, y: 16, width: 6.5, height: 25, rx: 3 } },
  leftArm: { tag: 'rect', attrs: { x: 29, y: 16, width: 6.5, height: 25, rx: 3 } },
  rightLeg: { tag: 'rect', attrs: { x: 12, y: 42, width: 7.5, height: 30, rx: 3 } },
  leftLeg: { tag: 'rect', attrs: { x: 20.5, y: 42, width: 7.5, height: 30, rx: 3 } },
};

/** In-game heads-up display, drawn with DOM elements over the canvas. */
export class Hud {
  private readonly root: HTMLDivElement;
  private readonly figure: Map<Zone, SVGElement>;
  private readonly bloodFill: HTMLDivElement;
  private readonly bloodText: HTMLSpanElement;
  private readonly bleeding: HTMLDivElement;
  private readonly spiritFill: HTMLDivElement;
  private readonly spiritReady: HTMLSpanElement;
  private readonly ammoFill: HTMLDivElement;
  private readonly ammoText: HTMLSpanElement;
  private readonly dashPip: HTMLDivElement;
  private readonly hookPip: HTMLDivElement;
  private readonly presentPip: HTMLDivElement;
  private readonly aidPip: HTMLDivElement;
  private readonly scrambled: HTMLDivElement;
  private readonly prompt: HTMLDivElement;

  constructor(parent: HTMLElement) {
    this.root = el('div', 'hud');
    const panel = el('div', 'hud-panel');
    const bars = el('div', 'hud-bars');
    const figure = bodyFigure();
    this.figure = figure.parts;

    const blood = bar('blood', 'Blood');
    this.bloodFill = blood.fill;
    this.bloodText = el('span', 'hud-value');
    blood.row.append(this.bloodText);
    this.bleeding = el('div', 'hud-bleeding');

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
    this.aidPip = pip('Aid');
    pips.append(this.dashPip, this.hookPip, this.presentPip, this.aidPip);

    this.scrambled = el('div', 'hud-scrambled');
    this.scrambled.textContent = 'SCRAMBLED: rifle and presents misfiring';
    bars.append(this.scrambled, this.bleeding, blood.row, ammo.row, spirit.row, pips);
    panel.append(figure.svg, bars);

    this.prompt = el('div', 'hud-prompt');
    this.prompt.textContent = '[E / X] Sabotage relay';
    this.root.append(panel, this.prompt);
    parent.append(this.root);
  }

  update(game: Game): void {
    this.updateBody(game);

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

  /** The body diagram, blood, the bleeding warning and the field dressings. */
  private updateBody(game: Game): void {
    const santa = game.santa;
    const wounds = santa.wounds;
    for (const zone of ZONES) setClass(this.figure.get(zone)!, zoneClass(wounds, zone));
    const blood = santa.health;
    this.bloodFill.style.width = `${(blood.fraction * 100).toFixed(1)}%`;
    this.bloodFill.classList.toggle('low', blood.fraction <= 0.3);
    this.bloodFill.classList.toggle('draining', wounds.bleeding > 0);
    setText(this.bloodText, `${Math.ceil(blood.current)} / ${blood.max}`);
    this.bleeding.style.visibility = santa.alive && (wounds.bleeding > 0 || santa.applyingFirstAid) ? 'visible' : 'hidden';
    setText(this.bleeding, bleedingText(santa.applyingFirstAid, santa.dressings, wounds.bleeding));
    setText(this.aidPip, `Aid ×${santa.dressings}`);
    this.aidPip.classList.toggle('ready', santa.dressings > 0 && !santa.applyingFirstAid);
    this.aidPip.style.setProperty('--cooldown', santa.applyingFirstAid ? (1 - santa.firstAidProgress).toFixed(3) : '0');
  }

  /** Rounds left in the magazine, or the reload filling back up. */
  private updateAmmo(game: Game): void {
    const rifle = game.santa.rifle;
    const fraction = rifle.reloading ? rifle.reloadProgress : rifle.rounds / RIFLE.magazine;
    this.ammoFill.style.width = `${(fraction * 100).toFixed(1)}%`;
    this.ammoFill.classList.toggle('reloading', rifle.reloading);
    setText(this.ammoText, rifle.reloading ? 'RELOADING' : `${rifle.rounds} / ${RIFLE.magazine}`);
  }
}

function bodyFigure(): { svg: SVGSVGElement; parts: Map<Zone, SVGElement> } {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'hud-figure');
  svg.setAttribute('viewBox', '0 0 40 74');
  const parts = new Map<Zone, SVGElement>();
  for (const zone of ZONES) {
    const shape = FIGURE[zone];
    const part = document.createElementNS(SVG, shape.tag);
    for (const [name, value] of Object.entries(shape.attrs)) part.setAttribute(name, String(value));
    part.setAttribute('class', 'zone');
    svg.append(part);
    parts.set(zone, part);
  }
  return { svg, parts };
}

/** A zone is whole, bleeding or dressed, and outlined when armor covers it. */
function zoneClass(wounds: Wounds, zone: Zone): string {
  const state = wounds.hitsOn(zone) === 0 ? '' : wounds.isDressed(zone) ? ' dressed' : ' bleeding';
  return `zone${state}${wounds.armor[zone] !== undefined ? ' armored' : ''}`;
}

function bleedingText(applying: boolean, dressings: number, bleeding: number): string {
  if (applying) return 'DRESSING WOUNDS…';
  const rate = `BLEEDING −${bleeding.toFixed(1)}/s`;
  return dressings > 0 ? `${rate}  [H / D-pad ↓] Dress wounds` : `${rate}  No dressings left`;
}

function setClass(element: SVGElement, className: string): void {
  if (element.getAttribute('class') !== className) element.setAttribute('class', className);
}

function setText(element: HTMLElement, text: string): void {
  if (element.textContent !== text) element.textContent = text;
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
