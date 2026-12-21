import { type Vec2, distance } from '../core/math';
import type { Sign } from '../game/level';
import type { Projector } from '../render/projection';
import { ndcToPixels } from './edgeIndicator';

/** Signs farther than this from Santa are hidden, so only the nearby jokes compete for attention. */
const READ_RANGE = 12;
/** Signs only show in the middle band of the screen, clear of the PA banner on top and the HUD below. */
const TOP_NDC = 0.7;
const BOTTOM_NDC = -0.55;

/** Environmental jokes: labels pinned to spots in the world, shown when Santa is nearby. */
export class SignLabels {
  private readonly root: HTMLDivElement;
  private readonly labels: { sign: Sign; el: HTMLDivElement }[];

  constructor(parent: HTMLElement, signs: readonly Sign[]) {
    this.root = document.createElement('div');
    this.root.className = 'signs';
    this.labels = signs.map((sign) => {
      const el = document.createElement('div');
      el.className = 'sign';
      el.textContent = sign.text;
      this.root.append(el);
      return { sign, el };
    });
    parent.append(this.root);
  }

  dispose(): void {
    this.root.remove();
  }

  /** How many signs are showing (for tests). */
  get visibleCount(): number {
    return this.labels.filter((l) => !l.el.hidden).length;
  }

  update(santa: Vec2, project: Projector): void {
    const width = this.root.clientWidth || window.innerWidth;
    const height = this.root.clientHeight || window.innerHeight;
    for (const { sign, el } of this.labels) {
      const p = project(sign.at, sign.height);
      const visible =
        distance(sign.at, santa) <= READ_RANGE && Math.abs(p.ndcX) < 0.9 && p.ndcY < TOP_NDC && p.ndcY > BOTTOM_NDC;
      el.hidden = !visible;
      if (!visible) continue;
      const px = ndcToPixels(p.ndcX, p.ndcY, width, height);
      el.style.transform = `translate(${px.x.toFixed(1)}px, ${px.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
