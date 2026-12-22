import type { Object3D } from 'three';

export interface EntityView {
  readonly root: Object3D;
  dispose?(): void;
  /**
   * Called every frame once the entity is gone (a death animation, say).
   * Return true while it is still playing; the view is removed after it returns false.
   */
  retire?(dt: number): boolean;
}

/**
 * Keeps one view per simulation entity: creates views for new entities,
 * updates the rest, and removes views whose entity is gone (after their
 * leaving animation, if they have one).
 */
export class ViewPool<T extends { readonly id: number }, V extends EntityView> {
  private readonly views = new Map<number, V>();
  private readonly retiring = new Set<V>();

  constructor(
    private readonly parent: Object3D,
    private readonly create: (entity: T) => V,
  ) {}

  /**
   * `dt` (real seconds since the last frame) drives the leaving animations.
   * Entities that fail `near` keep their view out of the scene and un-updated
   * (it is only created once they come near), so far-off ones cost nothing.
   */
  sync(entities: readonly T[], update: (view: V, entity: T) => void, dt = 0, near?: (entity: T) => boolean): void {
    const seen = new Set<number>();
    for (const entity of entities) {
      seen.add(entity.id);
      let view = this.views.get(entity.id);
      if (near && !near(entity)) {
        if (view?.root.parent) this.parent.remove(view.root);
        continue;
      }
      if (!view) {
        view = this.create(entity);
        this.views.set(entity.id, view);
      }
      if (!view.root.parent) this.parent.add(view.root);
      update(view, entity);
    }
    for (const [id, view] of this.views) {
      if (seen.has(id)) continue;
      this.views.delete(id);
      if (view.retire) this.retiring.add(view);
      else this.remove(view);
    }
    for (const view of this.retiring) {
      if (view.retire?.(dt)) continue;
      this.retiring.delete(view);
      this.remove(view);
    }
  }

  get size(): number {
    return this.views.size;
  }

  /** Drops every view at once, with no leaving animations (the world they showed is gone). */
  clear(): void {
    for (const view of [...this.views.values(), ...this.retiring]) this.remove(view);
    this.views.clear();
    this.retiring.clear();
  }

  private remove(view: V): void {
    this.parent.remove(view.root);
    view.dispose?.();
  }
}
