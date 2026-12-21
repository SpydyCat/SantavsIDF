import type { Object3D } from 'three';

export interface EntityView {
  readonly root: Object3D;
  dispose?(): void;
}

/**
 * Keeps one view per simulation entity: creates views for new entities,
 * updates the rest, and removes views whose entity is gone.
 */
export class ViewPool<T extends { readonly id: number }, V extends EntityView> {
  private readonly views = new Map<number, V>();

  constructor(
    private readonly parent: Object3D,
    private readonly create: (entity: T) => V,
  ) {}

  sync(entities: readonly T[], update: (view: V, entity: T) => void): void {
    const seen = new Set<number>();
    for (const entity of entities) {
      let view = this.views.get(entity.id);
      if (!view) {
        view = this.create(entity);
        this.parent.add(view.root);
        this.views.set(entity.id, view);
      }
      update(view, entity);
      seen.add(entity.id);
    }
    for (const [id, view] of this.views) {
      if (seen.has(id)) continue;
      this.parent.remove(view.root);
      view.dispose?.();
      this.views.delete(id);
    }
  }

  get size(): number {
    return this.views.size;
  }
}
