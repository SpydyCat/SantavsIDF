import { type Material, Mesh, type Object3D, RingGeometry, SphereGeometry } from 'three';
import type { Vec2 } from '../../core/math';
import { SHOT_HEIGHT } from '../../game/aim';
import { toonMaterial } from '../toon';

interface Effect {
  readonly root: Object3D;
  readonly material: Material & { opacity: number };
  age: number;
  readonly duration: number;
  /** `t` runs 0 → 1 over the effect's life. */
  readonly animate: (t: number) => void;
}

const blastGeometry = new SphereGeometry(1, 16, 12);
const ringGeometry = new RingGeometry(0.85, 1, 48);
ringGeometry.rotateX(-Math.PI / 2);

/** Short-lived visual effects (explosions, shockwaves). Purely cosmetic. */
export class Effects {
  private readonly active: Effect[] = [];

  constructor(private readonly parent: Object3D) {}

  explosion(pos: Vec2, radius: number): void {
    const material = toonMaterial(0xffd166, { emissive: 0xff9f1c, emissiveIntensity: 0.8, transparent: true });
    const mesh = new Mesh(blastGeometry, material);
    mesh.position.set(pos.x, SHOT_HEIGHT * 0.8, pos.z);
    this.add(mesh, material, 0.28, (t) => {
      mesh.scale.setScalar(radius * (0.35 + 0.65 * Math.sqrt(t)));
      material.opacity = 1 - t;
    });
  }

  /** A flat ring expanding along the ground. */
  shockwave(pos: Vec2, radius: number, color: number, duration: number): void {
    const material = toonMaterial(color, { emissive: color, emissiveIntensity: 0.7, transparent: true });
    const mesh = new Mesh(ringGeometry, material);
    mesh.position.set(pos.x, 0.05, pos.z);
    this.add(mesh, material, duration, (t) => {
      mesh.scale.setScalar(Math.max(0.01, radius * t));
      material.opacity = 1 - t;
    });
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const effect = this.active[i]!;
      effect.age += dt;
      const t = Math.min(1, effect.age / effect.duration);
      effect.animate(t);
      if (t >= 1) {
        this.parent.remove(effect.root);
        effect.material.dispose();
        this.active.splice(i, 1);
      }
    }
  }

  private add(root: Mesh, material: Material & { opacity: number }, duration: number, animate: (t: number) => void): void {
    root.renderOrder = 10;
    material.depthWrite = false;
    // Outlines on flat rings and fading blasts read as artifacts, not ink lines.
    material.userData.outlineParameters = { visible: false };
    animate(0);
    this.parent.add(root);
    this.active.push({ root, material, age: 0, duration, animate });
  }
}
