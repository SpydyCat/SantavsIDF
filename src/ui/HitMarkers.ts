import type { Vec2 } from '../core/math';
import { ZONE_LABELS, type Zone } from '../entities/body';
import type { Projector } from '../render/projection';
import { ndcToPixels } from './edgeIndicator';

/** Seconds a marker stays up, and how far it rises (world units) from where it starts. */
const LIFETIME = 0.7;
const START_HEIGHT = 2.1;
const RISE = 0.8;
/** Full-auto fire makes many hits: older markers give way past this many. */
const MAX_MARKERS = 10;

interface Marker {
  el: HTMLDivElement;
  pos: Vec2;
  age: number;
}

/** What a stopped round sparked off, by zone. */
function armorLabel(zone: Zone): string {
  if (zone === 'head') return 'HELMET';
  if (zone === 'chest') return 'PLATE';
  return 'ARMOR';
}

/** Short labels rising over an enemy, naming the zone a round struck, or the armor that stopped it. */
export class HitMarkers {
  private readonly root: HTMLDivElement;
  private markers: Marker[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'hit-markers';
    parent.append(this.root);
  }

  add(zone: Zone, blocked: boolean, pos: Vec2): void {
    const el = document.createElement('div');
    el.className = `hit-marker${blocked ? ' armor' : zone === 'head' ? ' head' : ''}`;
    el.textContent = blocked ? armorLabel(zone) : ZONE_LABELS[zone];
    this.root.append(el);
    this.markers.push({ el, pos: { ...pos }, age: 0 });
    while (this.markers.length > MAX_MARKERS) this.markers.shift()?.el.remove();
  }

  update(dt: number, project: Projector): void {
    const width = this.root.clientWidth || window.innerWidth;
    const height = this.root.clientHeight || window.innerHeight;
    for (const marker of this.markers) {
      marker.age += dt;
      const t = Math.min(1, marker.age / LIFETIME);
      const p = project(marker.pos, START_HEIGHT + RISE * t);
      const px = ndcToPixels(p.ndcX, p.ndcY, width, height);
      marker.el.style.transform = `translate(${px.x.toFixed(1)}px, ${px.y.toFixed(1)}px) translate(-50%, -100%)`;
      marker.el.style.opacity = String(1 - t * t);
    }
    this.markers = this.markers.filter((m) => {
      if (m.age < LIFETIME) return true;
      m.el.remove();
      return false;
    });
  }

  dispose(): void {
    this.root.remove();
  }
}
