import { CylinderGeometry, Group, Mesh } from 'three';
import type { AssetLibrary } from '../../assets/AssetLibrary';
import type { Pickup } from '../../entities/Pickup';
import { toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const plateGeometry = new CylinderGeometry(0.42, 0.36, 0.06, 20);
const plateMaterial = toonMaterial(0xe9edf2);

/** Cookies and milk on a plate, bobbing and turning so it reads as a pickup. */
export class PickupView implements EntityView {
  readonly root = new Group();
  private readonly plate = new Group();

  constructor(assets: AssetLibrary) {
    const plate = new Mesh(plateGeometry, plateMaterial);
    plate.castShadow = true;
    this.plate.add(plate);

    const placements: [key: 'cookie' | 'cookieChocolate', x: number, z: number, y: number][] = [
      ['cookie', -0.14, -0.1, 0.03],
      ['cookieChocolate', 0.08, -0.17, 0.03],
      ['cookie', -0.04, 0.12, 0.06],
    ];
    for (const [key, x, z, y] of placements) {
      const c = assets.instance(key);
      c.position.set(x, y, z);
      c.rotation.y = x * 10;
      this.plate.add(c);
    }
    const milk = assets.instance('milkGlass');
    milk.position.set(0.2, 0.03, 0.14);
    this.plate.add(milk);
    this.root.add(this.plate);
  }

  update(pickup: Pickup, time: number): void {
    this.root.position.set(pickup.pos.x, 0, pickup.pos.z);
    this.plate.position.y = 0.3 + Math.sin(time * 3 + pickup.id) * 0.08;
    this.plate.rotation.y = time * 1.2;
  }
}
