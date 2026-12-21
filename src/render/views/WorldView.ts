import { Group, type Scene } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { Blast } from '../../entities/Blast';
import type { Device } from '../../entities/devices';
import type { Enemy } from '../../entities/Enemy';
import type { Pickup } from '../../entities/Pickup';
import type { Projectile } from '../../entities/Projectile';
import type { GameEvent } from '../../game/events';
import type { Game } from '../../game/Game';
import { EMP } from '../../systems/Emp';
import { BlastView } from './BlastView';
import { type DeviceView, createDeviceView } from './DeviceViews';
import { DroneView } from './DroneView';
import { Effects } from './Effects';
import { DummyView, type EnemyViewBase } from './EnemyViews';
import { buildGeometryView } from './geometryView';
import { HookView } from './HookView';
import { PickupView } from './PickupView';
import { type ProjectileView, projectileViewFactory } from './ProjectileViews';
import { SantaView } from './SantaView';
import { ShieldOperatorView, riotShield } from './ShieldOperatorView';
import { TechSoldierView } from './TechSoldierView';
import { ViewPool } from './ViewPool';

/** Draws one Game: level geometry, Santa, enemies, projectiles, pickups, the hook and effects. */
export class WorldView {
  private readonly root = new Group();
  private readonly santa: SantaView;
  private readonly hook: HookView;
  private readonly effects: Effects;
  private readonly enemies: ViewPool<Enemy, EnemyViewBase>;
  private readonly projectiles: ViewPool<Projectile, ProjectileView>;
  private readonly pickups: ViewPool<Pickup, PickupView>;
  private readonly blasts: ViewPool<Blast, BlastView>;
  private readonly devices: ViewPool<Device, DeviceView>;

  constructor(
    private readonly scene: Scene,
    game: Game,
    private readonly assets: AssetLibrary,
  ) {
    this.santa = new SantaView(assets);
    this.hook = new HookView(assets);
    this.root.add(buildGeometryView(game.level, assets), this.santa.root, this.hook.root);
    this.effects = new Effects(this.root);
    this.enemies = new ViewPool(this.root, (enemy) => createEnemyView(enemy, assets));
    this.projectiles = new ViewPool(this.root, projectileViewFactory(assets));
    this.pickups = new ViewPool(this.root, () => new PickupView(assets));
    this.blasts = new ViewPool(this.root, () => new BlastView());
    this.devices = new ViewPool(this.root, (device) => createDeviceView(device, assets));
    scene.add(this.root);
  }

  /** `alpha` blends between simulation steps; `dt` is real seconds since the last frame. */
  update(game: Game, alpha: number, dt: number, events: readonly GameEvent[]): void {
    for (const event of events) this.react(event);
    const time = game.time;
    this.santa.update(game.santa, alpha, dt, time);
    this.hook.update(game.hook, game.santa);
    this.enemies.sync(game.enemies, (view, enemy) => view.update(enemy, alpha, dt, time), dt);
    this.projectiles.sync(game.projectiles, (view, p) => view.update(p, alpha, time));
    this.pickups.sync(game.pickups, (view, pickup) => view.update(pickup, time));
    this.blasts.sync(game.blasts, (view, blast) => view.update(blast, time));
    this.devices.sync(game.devices, (view, device) => view.update(device, time));
    this.effects.update(dt);
  }

  dispose(): void {
    this.scene.remove(this.root);
  }

  private react(event: GameEvent): void {
    switch (event.type) {
      case 'presentFired':
        this.santa.onThrow();
        break;
      case 'santaHit':
        this.santa.onHurt();
        break;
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
      case 'presentFizzled':
        this.effects.fizzle(event.pos);
        break;
      case 'empPulse':
        this.effects.empWave(event.pos, event.radius, EMP.expandTime);
        break;
      case 'deviceDestroyed':
        this.effects.explosion(event.pos, 1.2);
        break;
      case 'relaySabotaged':
        this.effects.shockwave(event.pos, 1.5, 0x4cc9ff, 0.3);
        break;
      case 'shieldBroken':
        this.effects.debris(riotShield(this.assets).object, event.pos, event.facing);
        this.effects.shockwave(event.pos, 1.4, 0xbfe3ff, 0.3);
        break;
      default:
        break;
    }
  }
}

function createEnemyView(enemy: Enemy, assets: AssetLibrary): EnemyViewBase {
  switch (enemy.type) {
    case 'techSoldier':
      return new TechSoldierView(assets);
    case 'shieldOperator':
      return new ShieldOperatorView(assets);
    case 'drone':
      return new DroneView(assets);
    case 'dummy':
      return new DummyView();
  }
}
