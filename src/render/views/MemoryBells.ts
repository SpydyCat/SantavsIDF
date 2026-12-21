import { Group, Mesh, MeshBasicMaterial, type Scene, SphereGeometry } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { MemoryItem } from '../../game/level';

const RUDOLPH_RED = 0xff4a3d;
const noseGeometry = new SphereGeometry(0.16, 16, 12);

/**
 * Rudolph memory items in the world: a sleigh bell from his harness, slowly
 * turning and bobbing, with a small glowing red nose beside it.
 */
export class MemoryBells {
  private readonly root = new Group();
  private readonly bells = new Map<string, Group>();
  private readonly noseMaterial = new MeshBasicMaterial({ color: RUDOLPH_RED });

  constructor(scene: Scene, assets: AssetLibrary, memories: readonly MemoryItem[]) {
    for (const memory of memories) {
      const bell = new Group();
      bell.add(assets.instance('memoryBell'));
      const nose = new Mesh(noseGeometry, this.noseMaterial);
      nose.position.set(0.35, 0.15, 0);
      nose.userData.outlineParameters = { visible: false };
      bell.add(nose);
      bell.position.set(memory.at.x, 0.4, memory.at.z);
      this.root.add(bell);
      this.bells.set(memory.id, bell);
    }
    scene.add(this.root);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.noseMaterial.dispose();
  }

  update(found: ReadonlySet<string>, time: number): void {
    for (const [id, bell] of this.bells) {
      bell.visible = !found.has(id);
      bell.rotation.y = time * 0.8;
      bell.children[0]!.position.y = 0.12 * Math.sin(time * 2);
    }
    // The nose glows gently, never blinks: these are quiet moments.
    this.noseMaterial.color.setHex(RUDOLPH_RED).multiplyScalar(0.75 + 0.25 * Math.sin(time * 1.5));
  }
}
