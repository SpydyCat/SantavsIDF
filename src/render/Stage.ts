import { Color, DirectionalLight, HemisphereLight, Scene } from 'three';
import type { Vec2 } from '../core/math';

/** How far around the focus point the sun's shadow map reaches, in world units. */
const SHADOW_HALF_EXTENT = 24;

/** The Three.js scene plus its lighting rig. The key light follows the camera focus so shadows stay crisp near the action. */
export class Stage {
  readonly scene = new Scene();
  private readonly sun: DirectionalLight;

  constructor() {
    this.scene.background = new Color(0x26232d);

    const sky = new HemisphereLight(0xc9d3e6, 0x4d4339, 1.4);
    this.scene.add(sky);

    this.sun = new DirectionalLight(0xfff1dc, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = -SHADOW_HALF_EXTENT;
    cam.right = SHADOW_HALF_EXTENT;
    cam.top = SHADOW_HALF_EXTENT;
    cam.bottom = -SHADOW_HALF_EXTENT;
    cam.near = 1;
    cam.far = 80;
    this.sun.shadow.bias = -0.0005;
    // Pushes shadow lookups off the surface; without it, lit faces show speckled acne.
    this.sun.shadow.normalBias = 0.04;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);
    this.follow({ x: 0, z: 0 });
  }

  follow(focus: Vec2): void {
    this.sun.position.set(focus.x - 10, 24, focus.z + 8);
    this.sun.target.position.set(focus.x, 0, focus.z);
    this.sun.target.updateMatrixWorld();
  }
}
