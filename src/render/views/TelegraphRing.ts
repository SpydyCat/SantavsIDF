import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry } from 'three';

const ringGeometry = new RingGeometry(0.94, 1, 64).rotateX(-Math.PI / 2);
const fillGeometry = new CircleGeometry(1, 64).rotateX(-Math.PI / 2);

/**
 * A warning drawn on the ground: the outline shows where something will hit,
 * and the fill grows to the outline as the moment arrives, blinking faster.
 */
export class TelegraphRing {
  readonly root = new Group();
  private readonly ringMaterial: MeshBasicMaterial;
  private readonly fillMaterial: MeshBasicMaterial;
  private readonly ring: Mesh;
  private readonly fill: Mesh;

  constructor(color: number) {
    this.ringMaterial = new MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    this.fillMaterial = new MeshBasicMaterial({ color, transparent: true, depthWrite: false });
    this.ring = new Mesh(ringGeometry, this.ringMaterial);
    this.fill = new Mesh(fillGeometry, this.fillMaterial);
    this.ring.position.y = 0.04;
    this.fill.position.y = 0.03;
    for (const mesh of [this.ring, this.fill]) {
      mesh.userData.outlineParameters = { visible: false };
      mesh.renderOrder = 1;
    }
    this.root.add(this.ring, this.fill);
  }

  setColor(color: number): void {
    this.ringMaterial.color.setHex(color);
    this.fillMaterial.color.setHex(color);
  }

  /** `progress` runs 0 → 1 up to the moment it goes off. */
  update(radius: number, progress: number, time: number): void {
    this.ring.scale.setScalar(radius);
    this.fill.scale.setScalar(Math.max(0.01, radius * progress));
    const blinkRate = 4 + 14 * progress;
    this.ringMaterial.opacity = Math.floor(time * blinkRate) % 2 === 0 ? 0.95 : 0.55;
    this.fillMaterial.opacity = 0.18 + 0.22 * progress;
  }

  dispose(): void {
    this.ringMaterial.dispose();
    this.fillMaterial.dispose();
  }
}
