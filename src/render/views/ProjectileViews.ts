import { BoxGeometry, CapsuleGeometry, Group, Mesh } from 'three';
import { angleOf, lerpVec } from '../../core/math';
import type { Projectile } from '../../entities/Projectile';
import { SHOT_HEIGHT } from '../../game/aim';
import { toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const PRESENT_SIZE = 0.38;
const presentBox = new BoxGeometry(PRESENT_SIZE, PRESENT_SIZE, PRESENT_SIZE);
const ribbonA = new BoxGeometry(PRESENT_SIZE * 1.04, PRESENT_SIZE * 1.04, PRESENT_SIZE * 0.22);
const ribbonB = new BoxGeometry(PRESENT_SIZE * 0.22, PRESENT_SIZE * 1.04, PRESENT_SIZE * 1.04);
const wrapMaterials = [0x2a9d8f, 0x3a86ff, 0x8ac926, 0xff8fab, 0x9b5de5].map((c) => toonMaterial(c));
const ribbonMaterial = toonMaterial(0xffd166);

const bulletGeometry = new CapsuleGeometry(0.07, 0.35, 4, 8);
const bulletMaterial = toonMaterial(0xffa94d, { emissive: 0xff7b00, emissiveIntensity: 0.9 });

class PresentView implements EntityView {
  readonly root = new Group();

  constructor(id: number) {
    const wrap = wrapMaterials[id % wrapMaterials.length]!;
    this.root.add(new Mesh(presentBox, wrap), new Mesh(ribbonA, ribbonMaterial), new Mesh(ribbonB, ribbonMaterial));
    this.root.traverse((o) => (o.castShadow = true));
  }

  update(p: Projectile, alpha: number, time: number): void {
    const pos = lerpVec(p.prevPos, p.pos, alpha);
    this.root.position.set(pos.x, SHOT_HEIGHT, pos.z);
    this.root.rotation.set(time * 9, time * 7, 0);
  }
}

class BulletView implements EntityView {
  readonly root = new Group();

  constructor() {
    const mesh = new Mesh(bulletGeometry, bulletMaterial);
    mesh.rotation.x = Math.PI / 2; // capsule lies along +Z
    this.root.add(mesh);
  }

  update(p: Projectile, alpha: number): void {
    const pos = lerpVec(p.prevPos, p.pos, alpha);
    this.root.position.set(pos.x, SHOT_HEIGHT, pos.z);
    this.root.rotation.y = angleOf(p.vel);
  }
}

export type ProjectileView = PresentView | BulletView;

export function createProjectileView(p: Projectile): ProjectileView {
  return p.kind === 'present' ? new PresentView(p.id) : new BulletView();
}
