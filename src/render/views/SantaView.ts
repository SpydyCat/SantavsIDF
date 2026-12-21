import {
  type BufferGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  type Material,
  Mesh,
  SphereGeometry,
} from 'three';
import { type Vec2, lerpVec } from '../../core/math';
import type { Santa } from '../../entities/Santa';
import { toonMaterial } from '../toon';

/**
 * Primitive stand-in for Santa until a real model is in (see ART_NEEDED.md).
 * Built facing +Z, the direction `rotation.y = 0` points.
 */
export class SantaView {
  readonly root = new Group();
  private readonly body = new Group();

  constructor() {
    const red = toonMaterial(0xd62828);
    const white = toonMaterial(0xf4efe6);
    const skin = toonMaterial(0xe8b796);
    const black = toonMaterial(0x1d1a1f);

    this.body.add(part(new CapsuleGeometry(0.42, 0.55, 6, 16), red, 0, 0.75, 0));
    this.body.add(part(new CylinderGeometry(0.45, 0.45, 0.12, 16), black, 0, 0.72, 0));
    this.body.add(part(new SphereGeometry(0.26, 16, 12), skin, 0, 1.45, 0.02));
    this.body.add(part(new SphereGeometry(0.22, 16, 12), white, 0, 1.32, 0.14));
    this.body.add(part(new ConeGeometry(0.26, 0.5, 16), red, 0, 1.78, -0.02));
    this.body.add(part(new SphereGeometry(0.08, 10, 8), white, 0, 2.04, -0.02));
    // A nose-side marker so facing is readable on the stand-in.
    this.body.add(part(new SphereGeometry(0.06, 8, 6), toonMaterial(0xc0504d), 0, 1.45, 0.27));
    this.root.add(this.body);
  }

  /** `alpha` blends between the previous and current simulation step for smooth motion on high-refresh screens. */
  update(santa: Santa, alpha: number, timeSeconds: number): void {
    const p: Vec2 = lerpVec(santa.prevPos, santa.pos, alpha);
    this.root.position.set(p.x, 0, p.z);
    this.root.rotation.y = santa.facing;
    // Lean forward while dashing; blink while invulnerable.
    this.body.rotation.x = santa.isDashing ? 0.35 : 0;
    this.body.visible = !santa.isInvulnerable || Math.floor(timeSeconds * 30) % 2 === 0;
  }
}

function part(geometry: BufferGeometry, material: Material, x: number, y: number, z: number): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  return mesh;
}
