import type { Vec2 } from '../core/math';
import type { Projector } from '../render/projection';
import { ndcToPixels } from './edgeIndicator';

/** How long a line stays up, and the fade at its end, in seconds. */
const LIFETIME = 2.4;
const FADE = 0.4;
/** Bubbles sit this high above the speaker's feet. */
const HEAD_HEIGHT = 2.4;

interface Bubble {
  el: HTMLDivElement;
  enemyId: number;
  age: number;
  /** Last known speaker position, so the line finishes even if the speaker dies. */
  pos: Vec2;
}

/** Speech bubbles for enemy barks, floating over the speaker's head. */
export class BarkBubbles {
  private readonly root: HTMLDivElement;
  private bubbles: Bubble[] = [];

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'barks';
    parent.append(this.root);
  }

  say(enemyId: number, text: string, pos: Vec2): void {
    this.bubbles = this.bubbles.filter((b) => {
      if (b.enemyId !== enemyId) return true;
      b.el.remove();
      return false;
    });
    const el = document.createElement('div');
    el.className = 'bark';
    el.textContent = text;
    this.root.append(el);
    this.bubbles.push({ el, enemyId, age: 0, pos: { ...pos } });
  }

  /** `positionOf` gives a speaker's current position, or null once it is gone. */
  update(dt: number, positionOf: (enemyId: number) => Vec2 | null, project: Projector): void {
    const width = this.root.clientWidth || window.innerWidth;
    const height = this.root.clientHeight || window.innerHeight;
    for (const bubble of this.bubbles) {
      bubble.age += dt;
      bubble.pos = positionOf(bubble.enemyId) ?? bubble.pos;
      const p = project(bubble.pos, HEAD_HEIGHT);
      const px = ndcToPixels(p.ndcX, p.ndcY, width, height);
      bubble.el.style.transform = `translate(${px.x.toFixed(1)}px, ${px.y.toFixed(1)}px) translate(-50%, -100%)`;
      bubble.el.style.opacity = String(Math.min(1, (LIFETIME - bubble.age) / FADE));
    }
    this.bubbles = this.bubbles.filter((b) => {
      if (b.age < LIFETIME) return true;
      b.el.remove();
      return false;
    });
  }

  dispose(): void {
    this.root.remove();
  }
}
