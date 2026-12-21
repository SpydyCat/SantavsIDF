import { Group, type Scene } from 'three';
import type { Enemy } from '../../entities/Enemy';
import type { Pickup } from '../../entities/Pickup';
import type { Projectile } from '../../entities/Projectile';
import type { GameEvent } from '../../game/events';
import type { Game } from '../../game/Game';
import { Effects } from './Effects';
import { type EnemyViewBase, createEnemyView } from './EnemyViews';
import { buildGeometryView } from './geometryView';
import { HookView } from './HookView';
import { PickupView } from './PickupView';
import { type ProjectileView, createProjectileView } from './ProjectileViews';
import { SantaView } from './SantaView';
import { ViewPool } from './ViewPool';

/** Draws one Game: level geometry, Santa, enemies, projectiles, pickups, the hook and effects. */
export class WorldView {
  private readonly root = new Group();
  private readonly santa = new SantaView();
  private readonly hook = new HookView();
  private readonly effects: Effects;
  private readonly enemies: ViewPool<Enemy, EnemyViewBase>;
  private readonly projectiles: ViewPool<Projectile, ProjectileView>;
  private readonly pickups: ViewPool<Pickup, PickupView>;

  constructor(
    private readonly scene: Scene,
    game: Game,
  ) {
    this.root.add(buildGeometryView(game.level), this.santa.root, this.hook.root);
    this.effects = new Effects(this.root);
    this.enemies = new ViewPool(this.root, createEnemyView);
    this.projectiles = new ViewPool(this.root, createProjectileView);
    this.pickups = new ViewPool(this.root, () => new PickupView());
    scene.add(this.root);
  }

  /** `alpha` blends between simulation steps; `dt` is real seconds since the last frame (for effects). */
  update(game: Game, alpha: number, dt: number, events: readonly GameEvent[]): void {
    for (const event of events) this.react(event);
    const time = game.time;
    this.santa.update(game.santa, alpha, time);
    this.hook.update(game.hook, game.santa);
    this.enemies.sync(game.enemies, (view, enemy) => view.update(enemy, alpha, time));
    this.projectiles.sync(game.projectiles, (view, p) => view.update(p, alpha, time));
    this.pickups.sync(game.pickups, (view, pickup) => view.update(pickup, time));
    this.effects.update(dt);
  }

  dispose(): void {
    this.scene.remove(this.root);
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'explosion':
        this.effects.explosion(event.pos, event.radius);
        break;
      case 'enemyKilled':
        this.effects.shockwave(event.pos, 1.6, 0xf4efe6, 0.35);
        break;
      case 'silentNight':
        this.effects.shockwave(event.pos, 22, 0xa8d8ff, 0.9);
        break;
      case 'hookLatched':
        this.effects.shockwave(event.pos, 0.9, 0xd62828, 0.2);
        break;
      default:
        break;
    }
  }
}
