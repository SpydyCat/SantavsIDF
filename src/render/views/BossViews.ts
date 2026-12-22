import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Object3D,
  RingGeometry,
  SphereGeometry,
  TetrahedronGeometry,
} from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import { DOME, DomeCore } from '../../entities/DomeCore';
import type { Enemy } from '../../entities/Enemy';
import { LAUNCHER, LauncherBattery } from '../../entities/LauncherBattery';
import { RADAR_TRUCK, RadarTruck } from '../../entities/RadarTruck';
import { EnemyViewBase } from './EnemyViews';

/** A flat ring lying on the ground, drawn on top of it without outlines. */
function groundRing(radius: number, width: number, color: number, opacity: number): Mesh<RingGeometry, MeshBasicMaterial> {
  const geometry = new RingGeometry(radius - width, radius, 96).rotateX(-Math.PI / 2);
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return flat(new Mesh(geometry, material), 0.04);
}

/** Effect meshes: no outline, drawn after the ground. */
function flat<T extends Mesh>(mesh: T, y: number): T {
  mesh.position.y = y;
  mesh.userData.outlineParameters = { visible: false };
  mesh.renderOrder = 1;
  return mesh;
}

function disposeMeshes(root: Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
  });
}

const PIP_GAP = 0.32;
const PIP_HEIGHT = 3.0;
const pipGeometry = new SphereGeometry(0.11, 10, 8);

/**
 * A launcher battery: the angry missile pods, the coverage ring its
 * interceptors guard (and the minimum range inside it), a pip per loaded
 * interceptor, and a red pulse round its base while it winds up a salvo.
 */
export class LauncherBatteryView extends EnemyViewBase {
  private readonly rings = new Group();
  private readonly warning = groundRing(LAUNCHER.radius + 0.6, 0.25, 0xff3b30, 0);
  private readonly pips: Mesh<SphereGeometry, MeshBasicMaterial>[] = [];

  constructor(assets: AssetLibrary) {
    super(2.9);
    this.addModel(assets, 'launcherBattery');
    this.rings.add(groundRing(LAUNCHER.coverage, 0.12, 0x4cc9ff, 0.45), groundRing(LAUNCHER.minRange, 0.08, 0xf4efe6, 0.4));
    this.root.add(this.rings, this.warning);
    for (let i = 0; i < LAUNCHER.magazine; i++) {
      const pip = new Mesh(pipGeometry, new MeshBasicMaterial({ color: 0x7df9ff }));
      pip.position.set((i - (LAUNCHER.magazine - 1) / 2) * PIP_GAP, PIP_HEIGHT, 0);
      pip.userData.outlineParameters = { visible: false };
      this.pips.push(pip);
      this.root.add(pip);
    }
  }

  protected animate(enemy: Enemy, _dt: number, time: number): void {
    if (!(enemy instanceof LauncherBattery)) return;
    this.pips.forEach((pip, i) => pip.material.color.setHex(i < enemy.magazine ? 0x7df9ff : 0x2a2a30));
    const winding = enemy.state === 'windup';
    this.warning.material.opacity = winding ? (Math.floor(time * 10) % 2 === 0 ? 0.9 : 0.4) : 0;
  }

  protected override die(t: number, dt: number): boolean {
    this.rings.visible = false;
    this.warning.visible = false;
    for (const pip of this.pips) pip.visible = false;
    return super.die(t, dt);
  }

  override dispose(): void {
    super.dispose();
    disposeMeshes(this.rings);
    this.warning.geometry.dispose();
    this.warning.material.dispose();
    for (const pip of this.pips) pip.material.dispose();
  }
}

/** A flat wedge on the ground pointing along +Z, `halfAngle` either side. */
function coneGeometry(range: number, halfAngle: number, segments = 24): BufferGeometry {
  const positions: number[] = [];
  for (let i = 0; i < segments; i++) {
    const a = -halfAngle + (2 * halfAngle * i) / segments;
    const b = -halfAngle + (2 * halfAngle * (i + 1)) / segments;
    positions.push(0, 0, 0, Math.sin(b) * range, 0, Math.cos(b) * range, Math.sin(a) * range, 0, Math.cos(a) * range);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  return geometry;
}

const CONE_LOOK: Record<RadarTruck['state'], { color: number; opacity: number; blink: boolean }> = {
  sweep: { color: 0xffd166, opacity: 0.16, blink: false },
  locking: { color: 0xff9f1c, opacity: 0.32, blink: true },
  tracking: { color: 0xff3b30, opacity: 0.32, blink: false },
  cooldown: { color: 0xffd166, opacity: 0.08, blink: false },
};

/** The mobile radar: a military truck with the radar dish on its bed, and the radar's cone on the ground. */
export class RadarTruckView extends EnemyViewBase {
  private readonly dish: Object3D;
  private readonly cone: Mesh<BufferGeometry, MeshBasicMaterial>;

  constructor(assets: AssetLibrary) {
    super(3.6);
    this.addModel(assets, 'radarTruck');
    this.dish = this.addModel(assets, 'radarMast');
    this.dish.scale.multiplyScalar(0.34);
    this.dish.position.set(0, 1.15, -1.25);
    const material = new MeshBasicMaterial({ color: 0xffd166, transparent: true, depthWrite: false, side: DoubleSide });
    this.cone = flat(new Mesh(coneGeometry(RADAR_TRUCK.coneRange, RADAR_TRUCK.coneHalfAngle), material), 0.05);
    this.root.add(this.cone);
  }

  protected animate(enemy: Enemy, _dt: number, time: number): void {
    if (!(enemy instanceof RadarTruck)) return;
    // The dish turns with the radar; the body already turns with the truck.
    this.dish.rotation.y = enemy.radarAngle - enemy.facing;
    this.cone.visible = enemy.radarOn;
    this.cone.rotation.y = enemy.radarAngle;
    const look = CONE_LOOK[enemy.state];
    this.cone.material.color.setHex(look.color);
    this.cone.material.opacity = look.blink && Math.floor(time * 12) % 2 === 1 ? look.opacity * 0.4 : look.opacity;
  }

  protected override die(t: number, dt: number): boolean {
    this.cone.visible = false;
    return super.die(t, dt);
  }

  override dispose(): void {
    super.dispose();
    this.cone.geometry.dispose();
    this.cone.material.dispose();
  }
}

/** How flat the energy shell is drawn (1 would be a full hemisphere). */
const SHELL_SQUASH = 0.55;
const SHARD_COUNT = 36;
/** Seconds the shell flickers white before it shatters, and how long the pieces fall. */
const CRACK_FLASH = 0.45;
const CRACK_FALL = 2.2;

const CALM = new Color(0x4cc9ff);
const HOT = new Color(0xff9f1c);
const WHITE_HOT = new Color(0xffffff);
/** Red, as every enemy warning in the game. */
const RING_WARNING = 0xff3b30;

interface Shard {
  mesh: Mesh;
  velocity: { x: number; y: number; z: number };
  spin: number;
}

/**
 * The Dome: the geodesic core with a glow inside that heats up with the
 * overload, and in phase 3 the energy shell around it, with its gap marked
 * by two pylons. When it cracks, the shell flickers and shatters.
 */
export class DomeCoreView extends EnemyViewBase {
  private readonly glow: Mesh<SphereGeometry, MeshBasicMaterial>;
  /** On the ground where the bullet ring will spawn: it flares before each ring. */
  private readonly ringWarning = groundRing(DOME.coreRadius + 0.45, 0.4, RING_WARNING, 0);
  private readonly shell = new Group();
  private readonly shellMaterial = new MeshBasicMaterial({
    color: 0x4cc9ff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: DoubleSide,
  });
  private readonly shards: Shard[] = [];
  private readonly shardGroup = new Group();
  private readonly shardMaterial = new MeshBasicMaterial({ color: 0xd9fbff, transparent: true, opacity: 0.9, depthWrite: false });

  constructor(assets: AssetLibrary) {
    super(2.8);
    this.addModel(assets, 'domeCore');
    this.glow = new Mesh(new SphereGeometry(0.75, 16, 12), new MeshBasicMaterial({ color: 0x4cc9ff, transparent: true, opacity: 0.85 }));
    this.glow.position.y = 0.8;
    this.glow.userData.outlineParameters = { visible: false };
    this.body.add(this.glow);
    this.buildShell();
    this.root.add(this.shell, this.shardGroup, this.ringWarning);
  }

  protected animate(enemy: Enemy, _dt: number, time: number): void {
    if (!(enemy instanceof DomeCore)) return;
    const overload = enemy.overload;
    this.shell.visible = enemy.state === 'active';
    this.shell.rotation.y = enemy.shell.gapAngle;
    // Cyan when calm, orange past half, white-hot at full overload.
    const heat = enemy.state === 'active' ? overload : 0;
    if (heat < 0.6) this.glow.material.color.lerpColors(CALM, HOT, heat / 0.6);
    else this.glow.material.color.lerpColors(HOT, WHITE_HOT, (heat - 0.6) / 0.4);
    this.glow.scale.setScalar(0.8 + 0.5 * heat + 0.06 * Math.sin(time * (4 + 14 * heat)));
    // Before a bullet ring, a red ring flares around the core's base, pulsing faster as it is about to fire.
    const charge = enemy.ringCharge;
    this.ringWarning.visible = charge > 0;
    if (charge > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(time * (12 + 30 * charge));
      this.ringWarning.material.opacity = 0.45 + 0.4 * charge + 0.15 * pulse;
      this.ringWarning.scale.setScalar(1 + 0.2 * charge);
    }
    // The shell flickers harder as it nears overload.
    const flicker = Math.sin(time * 30) > 1 - 0.9 * heat ? 0.12 : 0;
    this.shellMaterial.opacity = 0.16 + flicker;
  }

  protected override die(t: number, dt: number): boolean {
    this.ringWarning.visible = false;
    if (t < CRACK_FLASH) {
      this.shell.visible = true;
      this.shellMaterial.color.setHex(0xffffff);
      this.shellMaterial.opacity = Math.floor(t * 30) % 2 === 0 ? 0.6 : 0.25;
      this.body.position.x = Math.sin(t * 90) * 0.08;
      return true;
    }
    if (this.shell.visible) this.shatter();
    const fall = t - CRACK_FLASH;
    for (const shard of this.shards) {
      shard.velocity.y -= 14 * dt;
      shard.mesh.position.x += shard.velocity.x * dt;
      shard.mesh.position.y = Math.max(0.05, shard.mesh.position.y + shard.velocity.y * dt);
      shard.mesh.position.z += shard.velocity.z * dt;
      shard.mesh.rotation.x += shard.spin * dt;
      shard.mesh.rotation.y += shard.spin * dt * 0.7;
    }
    this.glow.visible = false;
    this.body.position.set(0, -1.2 * Math.min(1, fall / 1.2), 0);
    this.body.scale.setScalar(Math.max(0.01, 1 - 0.5 * Math.min(1, fall / 1.2)));
    return fall < CRACK_FALL;
  }

  override dispose(): void {
    super.dispose();
    disposeMeshes(this.shell);
    this.shellMaterial.dispose();
    this.shardMaterial.dispose();
    for (const shard of this.shards) shard.mesh.geometry.dispose();
    this.glow.geometry.dispose();
    this.glow.material.dispose();
    this.ringWarning.geometry.dispose();
    this.ringWarning.material.dispose();
  }

  /**
   * A flattened hemisphere with the gap cut out at heading 0, a ring on the
   * ground where the wall stands, and a pylon at each side of the gap.
   * Turning the group by the gap's heading puts the gap where the simulation has it.
   */
  private buildShell(): void {
    const half = DOME.gapHalfWidth;
    const r = DOME.shellRadius;
    // SphereGeometry measures phi from -X toward +Z; heading a is at phi = a + π/2.
    const dome = new Mesh(new SphereGeometry(r, 64, 16, half + Math.PI / 2, Math.PI * 2 - 2 * half, 0, Math.PI / 2), this.shellMaterial);
    dome.scale.y = SHELL_SQUASH;
    dome.userData.outlineParameters = { visible: false };
    dome.renderOrder = 2;
    // RingGeometry measures theta from +X toward -Z once laid flat; heading a is at theta = a - π/2.
    const footprint = new Mesh(
      new RingGeometry(r - 0.14, r + 0.14, 128, 1, half - Math.PI / 2, Math.PI * 2 - 2 * half).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    this.shell.add(dome, flat(footprint, 0.05));
    for (const side of [-1, 1]) {
      const pylon = new Mesh(new CylinderGeometry(0.14, 0.2, 2.4, 10), new MeshBasicMaterial({ color: 0x7df9ff }));
      pylon.position.set(Math.sin(side * half) * r, 1.2, Math.cos(side * half) * r);
      pylon.userData.outlineParameters = { visible: false };
      this.shell.add(pylon);
    }
  }

  /** Breaks the shell into pieces that fly out and fall. */
  private shatter(): void {
    this.shell.visible = false;
    const r = DOME.shellRadius;
    for (let i = 0; i < SHARD_COUNT; i++) {
      const heading = (i / SHARD_COUNT) * Math.PI * 2 + (i % 3) * 0.4;
      const elevation = 0.2 + (i % 4) * 0.33;
      const out = { x: Math.sin(heading), z: Math.cos(heading) };
      const mesh = new Mesh(new TetrahedronGeometry(0.35 + (i % 3) * 0.15), this.shardMaterial);
      mesh.position.set(out.x * r * Math.cos(elevation), r * SHELL_SQUASH * Math.sin(elevation), out.z * r * Math.cos(elevation));
      mesh.userData.outlineParameters = { visible: false };
      const speed = 3 + (i % 5);
      this.shards.push({ mesh, velocity: { x: out.x * speed, y: 4 + (i % 4), z: out.z * speed }, spin: 6 + (i % 7) });
      this.shardGroup.add(mesh);
    }
  }
}
