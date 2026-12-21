import type { Vec2 } from '../core/math';
import type { Projector } from '../render/projection';
import { edgeIndicator, ndcToPixels } from './edgeIndicator';

export type ThreatKind = 'enemy' | 'blast';

/** Something dangerous the player should know about even when it is off screen. */
export interface ThreatSource {
  pos: Vec2;
  height: number;
  kind: ThreatKind;
}

/** Keeps arrows clear of the very edge (normalized device units). */
const EDGE_INSET = 0.06;

/**
 * Arrows on the screen border pointing at threats outside the frame
 * (Design Doc §4.4: telegraphed off-screen sources get a visible indicator).
 */
export class ThreatIndicators {
  private readonly root: HTMLDivElement;
  private readonly arrows: HTMLDivElement[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'threats';
    parent.append(this.root);
  }

  update(sources: readonly ThreatSource[], project: Projector): void {
    const width = this.root.clientWidth || window.innerWidth;
    const height = this.root.clientHeight || window.innerHeight;
    let used = 0;
    for (const source of sources) {
      const p = project(source.pos, source.height);
      const edge = edgeIndicator(p.ndcX, p.ndcY, EDGE_INSET);
      if (!edge) continue;
      const arrow = this.arrow(used++);
      const px = ndcToPixels(edge.x, edge.y, width, height);
      // Screen-space direction from the center toward the source (y down).
      const angle = Math.atan2(-p.ndcY * height, p.ndcX * width);
      arrow.className = `threat threat-${source.kind}`;
      arrow.style.transform = `translate(${px.x.toFixed(1)}px, ${px.y.toFixed(1)}px) rotate(${angle.toFixed(3)}rad)`;
      arrow.style.display = 'block';
    }
    for (let i = used; i < this.arrows.length; i++) this.arrows[i]!.style.display = 'none';
  }

  /** Number of arrows showing (for tests). */
  get visibleCount(): number {
    return this.arrows.filter((a) => a.style.display !== 'none').length;
  }

  dispose(): void {
    this.root.remove();
  }

  private arrow(index: number): HTMLDivElement {
    let arrow = this.arrows[index];
    if (!arrow) {
      arrow = document.createElement('div');
      this.root.append(arrow);
      this.arrows.push(arrow);
    }
    return arrow;
  }
}
