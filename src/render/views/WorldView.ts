import { Group, type Object3D, type Scene } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { type Vec2, distance } from '../../core/math';
import type { Blast } from '../../entities/Blast';
import type { Device } from '../../entities/devices';
import type { Enemy } from '../../entities/Enemy';
import type { Pickup } from '../../entities/Pickup';
import type { Projectile } from '../../entities/Projectile';
import type { Game } from '../../game/Game';
import type { PlayEvent } from '../../game/Mission';
import { EMP } from '../../systems/Emp';
import type { Interceptor } from '../../systems/interception';
import { BlastView } from './BlastView';
import { DomeCoreView, LauncherBatteryView, RadarTruckView } from './BossViews';
import { type DeviceView, createDeviceView } from './DeviceViews';
import { DroneView } from './DroneView';
import { FpvDroneView } from './FpvDroneView';
import { Effects } from './Effects';
import { DummyView, type EnemyViewBase } from './EnemyViews';
import { LevelGeometryView } from './geometryView';
import { HookView } from './HookView';
import { InterceptorView } from './InterceptorView';
import { PickupView } from './PickupView';
import { type ProjectileView, projectileViewFactory } from './ProjectileViews';
import { SantaView } from './SantaView';
import { ShieldOperatorView, riotShield } from './ShieldOperatorView';
import { TechSoldierView } from './TechSoldierView';
import { ViewPool } from './ViewPool';

/**
 * Enemies and devices further than this from Santa have their views taken out
 * of the scene: well past the screen's edges (about 26 × 16 units around him),
 * so nothing appears or freezes where it can be seen.
 */
const VIEW_REACH = 32;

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
  private readonly interceptors: ViewPool<Interceptor, InterceptorView>;
  private readonly geometry: LevelGeometryView;
  private readonly gates: Object3D[] = [];
  /** The Game drawn last frame; a level swaps in a new one when Santa respawns. */
  private game: Game;

  constructor(
    private readonly scene: Scene,
    game: Game,
    private readonly assets: AssetLibrary,
  ) {
    this.game = game;
    this.santa = new SantaView(assets, game.santa.rifle.build);
    this.hook = new HookView(assets);
    this.geometry = new LevelGeometryView(game.level, assets);
    this.gates.push(...this.geometry.gates);
    this.root.add(this.geometry.root, this.santa.root, this.hook.root);
    this.effects = new Effects(this.root);
    this.enemies = new ViewPool(this.root, (enemy) => createEnemyView(enemy, assets));
    this.projectiles = new ViewPool(this.root, projectileViewFactory(assets));
    this.pickups = new ViewPool(this.root, () => new PickupView(assets));
    this.blasts = new ViewPool(this.root, () => new BlastView());
    this.devices = new ViewPool(this.root, (device) => createDeviceView(device, assets));
    this.interceptors = new ViewPool(this.root, () => new InterceptorView());
    scene.add(this.root);
  }

  /** `alpha` blends between simulation steps; `dt` is real seconds since the last frame. */
  update(game: Game, alpha: number, dt: number, events: readonly PlayEvent[]): void {
    if (game !== this.game) this.restart(game);
    for (const event of events) this.react(event);
    const time = game.time;
    this.santa.update(game.santa, alpha, dt, time);
    this.hook.update(game.hook, game.santa);
    const focus = game.santa.pos;
    const near = (entity: { pos: Vec2 }) => distance(entity.pos, focus) < VIEW_REACH;
    this.geometry.update(focus.z);
    this.enemies.sync(game.enemies, (view, enemy) => view.update(enemy, alpha, dt, time), dt, near);
    this.projectiles.sync(game.projectiles, (view, p) => view.update(p, alpha, time));
    this.pickups.sync(game.pickups, (view, pickup) => view.update(pickup, time));
    this.blasts.sync(game.blasts, (view, blast) => view.update(blast, time));
    this.devices.sync(game.devices, (view, device) => view.update(device, time), 0, near);
    this.interceptors.sync(game.interceptors, (view, interceptor) => view.update(interceptor, alpha));
    for (const gate of this.gates) gate.visible = !game.openGates.has(gate.userData.gate as string);
    this.effects.update(dt);
  }

  dispose(): void {
    this.scene.remove(this.root);
    this.geometry.dispose();
  }

  /** A new Game for the same level (a respawn): nothing from the old one may linger or play its death. */
  private restart(game: Game): void {
    this.game = game;
    this.enemies.clear();
    this.projectiles.clear();
    this.pickups.clear();
    this.blasts.clear();
    this.devices.clear();
    this.interceptors.clear();
  }

  private react(event: PlayEvent): void {
    switch (event.type) {
      case 'shotFired':
        this.santa.onShot();
        break;
      case 'enemyHit':
        if (event.blocked) this.effects.sparks(event.pos);
        break;
      case 'roundGrounded':
        this.effects.puff(event.pos, 0.05, 0.18);
        break;
      case 'santaDashed':
      case 'pickup':
        this.effects.glints(event.pos);
        break;
      case 'santaHit':
        this.santa.onHurt();
        break;
      case 'explosion':
        this.effects.explosion(event.pos, event.radius);
        break;
      case 'enemyKilled':
        this.effects.shockwave(event.pos, 1.6, 0xf4efe6, 0.35);
        if (event.enemyType === 'launcherBattery' || event.enemyType === 'radarTruck') {
          this.effects.explosion(event.pos, 2.6);
          this.effects.shockwave(event.pos, 5, 0xffd166, 0.5);
        }
        break;
      case 'silentNight':
        this.effects.shockwave(event.pos, 22, 0xa8d8ff, 0.9);
        break;
      case 'hookLatched':
        this.effects.shockwave(event.pos, 0.9, 0xd62828, 0.2);
        break;
      case 'presentFizzled':
      case 'roundJammed':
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
      case 'empPlanted':
      case 'empArmed':
        this.effects.shockwave(event.pos, 2.5, 0x4cc9ff, 0.4);
        break;
      case 'interceptorLaunched':
        this.effects.puff(event.pos, 2.2);
        break;
      case 'missileLaunched':
        this.effects.puff(event.pos, 2.2, 0.5);
        break;
      case 'presentIntercepted':
        this.effects.intercept(event.pos);
        break;
      case 'radarLock':
        this.effects.shockwave(event.pos, 2.4, 0xff3b30, 0.35);
        break;
      case 'domeCracked':
        this.effects.explosion(event.pos, 4);
        this.effects.shockwave(event.pos, 9, 0x7df9ff, 0.6);
        this.effects.shockwave(event.pos, 18, 0xffffff, 1.1);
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
    case 'fpvDrone':
      return new FpvDroneView();
    case 'dummy':
      return new DummyView();
    case 'launcherBattery':
      return new LauncherBatteryView(assets);
    case 'radarTruck':
      return new RadarTruckView(assets);
    case 'domeCore':
      return new DomeCoreView(assets);
  }
}
