import { CylinderGeometry, Group, Mesh } from 'three';
import type { Pickup } from '../../entities/Pickup';
import { toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const plate = new CylinderGeometry(0.42, 0.36, 0.06, 20);
const cookie = new CylinderGeometry(0.16, 0.16, 0.06, 14);
const glass = new CylinderGeometry(0.12, 0.1, 0.38, 14);
const plateMaterial = toonMaterial(0xe9edf2);
const cookieMaterial = toonMaterial(0xb7773b);
const milkMaterial = toonMaterial(0xfbfbf7);

/** Cookies and milk on a plate, bobbing so it reads as a pickup. */
export class PickupView implements EntityView {
  readonly root = new Group();
  private readonly plateGroup = new Group();

  constructor() {
    this.plateGroup.add(new Mesh(plate, plateMaterial));
    const offsets: [number, number][] = [
      [-0.15, -0.08],
      [0.1, -0.16],
      [-0.02, 0.14],
    ];
    offsets.forEach(([x, z], i) => {
      const c = new Mesh(cookie, cookieMaterial);
      c.position.set(x, 0.06 + i * 0.03, z);
      this.plateGroup.add(c);
    });
    const milk = new Mesh(glass, milkMaterial);
    milk.position.set(0.2, 0.22, 0.12);
    this.plateGroup.add(milk);
    this.plateGroup.traverse((o) => (o.castShadow = true));
    this.root.add(this.plateGroup);
  }

  update(pickup: Pickup, time: number): void {
    this.root.position.set(pickup.pos.x, 0, pickup.pos.z);
    this.plateGroup.position.y = 0.35 + Math.sin(time * 3 + pickup.id) * 0.08;
    this.plateGroup.rotation.y = time * 1.2;
  }
}
