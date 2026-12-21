import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  type MeshToonMaterial,
  SphereGeometry,
} from 'three';
import { lerpVec } from '../../core/math';
import type { Enemy } from '../../entities/Enemy';
import { toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const STUN_STAR_COUNT = 3;
const starGeometry = new SphereGeometry(0.08, 8, 6);
const starMaterial = toonMaterial(0xffe066, { emissive: 0xffe066, emissiveIntensity: 0.6 });

/** Shared behavior for enemy views: placement, facing, hit flash and the stun halo. */
export abstract class EnemyViewBase implements EntityView {
  readonly root = new Group();
  protected readonly body = new Group();
  private readonly flashMaterials: MeshToonMaterial[] = [];
  private readonly stars = new Group();

  constructor(stunHeight: number) {
    this.root.add(this.body);
    for (let i = 0; i < STUN_STAR_COUNT; i++) this.stars.add(new Mesh(starGeometry, starMaterial));
    this.stars.position.y = stunHeight;
    this.root.add(this.stars);
  }

  update(enemy: Enemy, alpha: number, time: number): void {
    const p = lerpVec(enemy.prevPos, enemy.pos, alpha);
    this.root.position.set(p.x, 0, p.z);
    this.body.rotation.y = enemy.facing;
    const flash = enemy.flashTimer > 0 ? 0.9 : 0;
    for (const m of this.flashMaterials) m.emissiveIntensity = flash;
    this.stars.visible = enemy.stunned;
    if (enemy.stunned) {
      this.stars.children.forEach((star, i) => {
        const a = time * 5 + (i / STUN_STAR_COUNT) * Math.PI * 2;
        star.position.set(Math.cos(a) * 0.4, Math.sin(a * 2) * 0.05, Math.sin(a) * 0.4);
      });
    }
  }

  /** A toon material owned by this view that flashes white on hits. */
  protected flashable(color: number): MeshToonMaterial {
    const material = toonMaterial(color, { emissive: 0xffffff, emissiveIntensity: 0 });
    this.flashMaterials.push(material);
    return material;
  }

  protected addPart(mesh: Mesh): Mesh {
    mesh.castShadow = true;
    this.body.add(mesh);
    return mesh;
  }

  dispose(): void {
    for (const m of this.flashMaterials) m.dispose();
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
}

function placed(geometry: BoxGeometry | CylinderGeometry | SphereGeometry, material: Material, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

export function createEnemyView(enemy: Enemy): EnemyViewBase {
  switch (enemy.type) {
    case 'dummy':
      return new DummyView();
    default:
      // Every enemy type gets its own view in M5; until then the dummy stands in.
      return new DummyView();
  }
}
