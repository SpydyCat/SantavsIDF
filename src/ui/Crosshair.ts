import { type Vec2, add, scale } from '../core/math';
import type { Projector } from '../render/projection';
import { ndcToPixels } from './edgeIndicator';

/** Tick gap limits in pixels: a fully aimed crosshair still reads, and a wild one stays near the aim. */
const MIN_GAP = 3;
const MAX_GAP = 120;

/** Where the crosshair sits and how wide the rounds can stray there. */
export interface CrosshairView {
  /** The aim point on the ground, and the height it is drawn at. */
  point: Vec2;
  height: number;
  /** How far either side of the point a round can land (world units), measured along `across`. */
  gap: number;
  across: Vec2;
  /** Fully aimed in. */
  aimed: boolean;
}

/** Four ticks around the aim point, as far apart as the rounds can stray there. */
export class Crosshair {
  private readonly root: HTMLDivElement;
  private shownGap = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'crosshair';
    for (const side of ['up', 'down', 'left', 'right']) {
      const tick = document.createElement('div');
      tick.className = `crosshair-tick ${side}`;
      this.root.append(tick);
    }
    this.root.style.display = 'none';
    parent.append(this.root);
  }

  update(view: CrosshairView | null, project: Projector): void {
    if (!view) {
      this.root.style.display = 'none';
      return;
    }
    const width = this.root.parentElement?.clientWidth || window.innerWidth;
    const height = this.root.parentElement?.clientHeight || window.innerHeight;
    const center = project(view.point, view.height);
    const edge = project(add(view.point, scale(view.across, view.gap)), view.height);
    const at = ndcToPixels(center.ndcX, center.ndcY, width, height);
    const side = ndcToPixels(edge.ndcX, edge.ndcY, width, height);
    const gap = Math.min(MAX_GAP, Math.max(MIN_GAP, Math.hypot(side.x - at.x, side.y - at.y)));
    this.shownGap = gap;
    this.root.style.display = '';
    this.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    this.root.style.setProperty('--gap', `${gap.toFixed(1)}px`);
    this.root.classList.toggle('aimed', view.aimed);
  }

  /** The tick gap last drawn, in pixels, or null while hidden (for tests). */
  get gap(): number | null {
    return this.root.style.display === 'none' ? null : this.shownGap;
  }

  dispose(): void {
    this.root.remove();
  }
}
