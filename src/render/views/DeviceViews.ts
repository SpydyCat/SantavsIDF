import { type Color, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, SphereGeometry } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { ModelKey } from '../../assets/manifest';
import { type Device, EmpCanister, JammerPylon, Relay } from '../../entities/devices';
import { TelegraphRing } from './TelegraphRing';
import type { EntityView } from './ViewPool';

/** EMP role color: everything electric and friendly-fire-prone glows this cyan. */
const EMP_CYAN = 0x4cc9ff;
const lightGeometry = new SphereGeometry(0.1, 10, 8);

interface Glow {
  material: MeshToonMaterial;
  color: Color;
  intensity: number;
}

/** Shared device look: a model that flashes white on hits, plus an EMP telegraph ring. */
export abstract class DeviceView implements EntityView {
  readonly root = new Group();
  protected readonly ring = new TelegraphRing(EMP_CYAN);
  /** Each material's own emissive, restored after a hit flash. */
  private readonly glows: Glow[] = [];
  private readonly lights: MeshBasicMaterial[] = [];
  private flashing = false;

  constructor(assets: AssetLibrary, key: ModelKey, tint?: (m: MeshToonMaterial) => void) {
    const model = assets.instance(key, { uniqueMaterials: true });
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!(m instanceof MeshToonMaterial)) continue;
        tint?.(m);
        this.glows.push({ material: m, color: m.emissive.clone(), intensity: m.emissiveIntensity });
      }
    });
    this.root.add(model, this.ring.root);
  }

  update(device: Device, time: number): void {
    this.root.position.set(device.pos.x, 0, device.pos.z);
    this.ring.root.visible = device.charge > 0;
    if (device.charge > 0) this.ring.update(device.pulseRadius, device.charge, time);
    this.setFlash(device.flashTimer > 0);
    this.animate(device, time);
  }

  protected abstract animate(device: Device, time: number): void;

  /** A small light (no outline) placed on the model. */
  protected light(color: number, x: number, y: number, z: number): MeshBasicMaterial {
    const material = new MeshBasicMaterial({ color });
    const mesh = new Mesh(lightGeometry, material);
    mesh.position.set(x, y, z);
    mesh.userData.outlineParameters = { visible: false };
    this.root.add(mesh);
    this.lights.push(material);
    return material;
  }

  dispose(): void {
    this.ring.dispose();
    for (const g of this.glows) g.material.dispose();
    for (const light of this.lights) light.dispose();
  }

  private setFlash(on: boolean): void {
    if (on === this.flashing) return;
    this.flashing = on;
    for (const g of this.glows) {
      if (on) g.material.emissive.setRGB(1, 1, 1);
      else g.material.emissive.copy(g.color);
      g.material.emissiveIntensity = on ? 1 : g.intensity;
    }
  }
}

/** Quaternius' battery, its top recolored EMP cyan; it throbs in the moment before it bursts. */
class EmpCanisterView extends DeviceView {
  constructor(assets: AssetLibrary) {
    super(assets, 'empCanister', (m) => {
      if (m.name !== 'Orange') return;
      m.color.setHex(EMP_CYAN);
      m.emissive.setHex(EMP_CYAN);
      m.emissiveIntensity = 0.5;
    });
  }

  protected animate(device: Device, time: number): void {
    if (!(device instanceof EmpCanister) || device.fuse === null) return;
    this.root.scale.setScalar(1 + 0.15 * (Math.floor(time * 30) % 2));
  }
}

/** Quaternius' roof antenna as a jammer pylon, with a red warning light that blinks faster while charging. */
class JammerView extends DeviceView {
  private readonly beacon: MeshBasicMaterial;

  constructor(assets: AssetLibrary) {
    super(assets, 'jammer');
    this.beacon = this.light(0xff3b30, 0, assets.size('jammer').y + 0.1, 0);
  }

  protected animate(device: Device, time: number): void {
    if (!(device instanceof JammerPylon)) return;
    const rate = device.charge > 0 ? 10 : 1.5;
    this.beacon.color.setHex(Math.floor(time * rate) % 2 === 0 ? 0xff3b30 : 0x4a0d0a);
  }
}

/** Kenney's wireless machine as a relay node: green light while active, cyan while overloading, dark once sabotaged. */
class RelayView extends DeviceView {
  private readonly status: MeshBasicMaterial;

  constructor(assets: AssetLibrary) {
    super(assets, 'relay');
    this.status = this.light(0x5dff7a, 0, assets.size('relay').y + 0.15, 0);
  }

  protected animate(device: Device, time: number): void {
    if (!(device instanceof Relay)) return;
    if (device.state === 'active') this.status.color.setHex(Math.floor(time * 2) % 2 === 0 ? 0x5dff7a : 0x1f6b2c);
    else if (device.state === 'overloading') this.status.color.setHex(Math.floor(time * 14) % 2 === 0 ? EMP_CYAN : 0xffffff);
    else this.status.color.setHex(0x3a1010);
  }
}

export function createDeviceView(device: Device, assets: AssetLibrary): DeviceView {
  switch (device.kind) {
    case 'empCanister':
      return new EmpCanisterView(assets);
    case 'jammer':
      return new JammerView(assets);
    case 'relay':
      return new RelayView(assets);
  }
}
