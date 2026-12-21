import {
  BoxGeometry,
  Color,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  MeshToonMaterial,
  type Object3D,
  SphereGeometry,
} from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { ModelKey } from '../../assets/manifest';
import { lerpVec } from '../../core/math';
import type { Enemy } from '../../entities/Enemy';
import { toonMaterial } from '../toon';
import { ScrambleSparks } from './ScrambleSparks';
import type { EntityView } from './ViewPool';

const STUN_STAR_COUNT = 3;
const starGeometry = new SphereGeometry(0.08, 8, 6);
const starMaterial = toonMaterial(0xffe066, { emissive: 0xffe066, emissiveIntensity: 0.6 });
const FLASH_INTENSITY = 0.9;
/** How long the default death (sinking into the ground) takes. */
const SINK_TIME = 0.5;

interface Flashable {
  material: MeshToonMaterial;
  color: Color;
  intensity: number;
}

/** Shared behavior for enemy views: placement, facing, hit flash, stun halo, EMP sparks and a death animation. */
export abstract class EnemyViewBase implements EntityView {
  readonly root = new Group();
  protected readonly body = new Group();
  private readonly flashables: Flashable[] = [];
  private readonly stars = new Group();
  private readonly sparks: ScrambleSparks;
  private flashing = false;
  private deadFor = 0;

  constructor(stunHeight: number) {
    this.root.add(this.body);
    for (let i = 0; i < STUN_STAR_COUNT; i++) this.stars.add(new Mesh(starGeometry, starMaterial));
    this.stars.position.y = stunHeight;
    this.sparks = new ScrambleSparks(0.5, 0.3, stunHeight - 0.2);
    this.root.add(this.stars, this.sparks.root);
  }

  /** `alpha` blends simulation steps; `dt` is real seconds since the last frame. */
  update(enemy: Enemy, alpha: number, dt: number, time: number): void {
    const p = lerpVec(enemy.prevPos, enemy.pos, alpha);
    this.root.position.set(p.x, 0, p.z);
    this.body.rotation.y = enemy.facing;
    this.setFlash(enemy.flashTimer > 0);
    this.stars.visible = enemy.stunned;
    if (enemy.stunned) {
      this.stars.children.forEach((star, i) => {
        const a = time * 5 + (i / STUN_STAR_COUNT) * Math.PI * 2;
        star.position.set(Math.cos(a) * 0.4, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.4);
      });
    }
    this.sparks.update(enemy.scrambled, time);
    this.animate(enemy, dt, time);
  }

  retire(dt: number): boolean {
    this.deadFor += dt;
    this.setFlash(false);
    this.stars.visible = false;
    this.sparks.update(false, 0);
    return this.die(this.deadFor, dt);
  }

  /** Per-frame animation for the specific enemy type. */
  protected abstract animate(enemy: Enemy, dt: number, time: number): void;

  /** Death animation, `t` seconds after death. Returns true while still playing. Default: sink into the ground. */
  protected die(t: number, _dt: number): boolean {
    this.body.position.y = -2 * Math.min(1, t / SINK_TIME);
    return t < SINK_TIME;
  }

  /** Adds a model with its own materials (so it can flash on its own) to the body. */
  protected addModel(assets: AssetLibrary, key: ModelKey, tint?: (material: MeshToonMaterial) => void): Object3D {
    const model = assets.instance(key, { uniqueMaterials: true });
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!(m instanceof MeshToonMaterial)) continue;
        tint?.(m);
        this.registerFlash(m);
      }
    });
    this.body.add(model);
    return model;
  }

  /** A toon material owned by this view that flashes white on hits. */
  protected flashable(color: number): MeshToonMaterial {
    const material = toonMaterial(color);
    this.registerFlash(material);
    return material;
  }

  protected addPart(mesh: Mesh): Mesh {
    mesh.castShadow = true;
    this.body.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const f of this.flashables) f.material.dispose();
  }

  private registerFlash(material: MeshToonMaterial): void {
    this.flashables.push({ material, color: material.emissive.clone(), intensity: material.emissiveIntensity });
  }

  private setFlash(on: boolean): void {
    if (on === this.flashing) return;
    this.flashing = on;
    for (const f of this.flashables) {
      if (on) {
        f.material.emissive.setRGB(1, 1, 1);
        f.material.emissiveIntensity = FLASH_INTENSITY;
      } else {
        f.material.emissive.copy(f.color);
        f.material.emissiveIntensity = f.intensity;
      }
    }
  }
}

/** A straw target on a post. */
export class DummyView extends EnemyViewBase {
  constructor() {
    super(2.0);
    const straw = this.flashable(0xd9c27a);
    const wood = this.flashable(0x7a5634);
    const red = this.flashable(0xc0392b);
    this.addPart(placed(new CylinderGeometry(0.08, 0.1, 1.0, 8), wood, 0, 0.5, 0));
    this.addPart(placed(new CylinderGeometry(0.42, 0.38, 0.9, 12), straw, 0, 1.2, 0));
    this.addPart(placed(new SphereGeometry(0.24, 12, 10), straw, 0, 1.85, 0));
    this.addPart(placed(new BoxGeometry(1.0, 0.1, 0.1), wood, 0, 1.4, 0));
    const target = placed(new CylinderGeometry(0.22, 0.22, 0.04, 16), red, 0, 1.25, 0.4);
    target.rotation.x = Math.PI / 2;
    this.addPart(target);
  }

  protected animate(): void {}
}

function placed(geometry: BoxGeometry | CylinderGeometry | SphereGeometry, material: Material, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}
