import { CircleGeometry, Group, Mesh, MeshBasicMaterial, RingGeometry, SphereGeometry } from 'three';
import { lerp } from '../../core/math';
import { type Blast, blastProgress } from '../../entities/Blast';
import { DRONE } from '../../entities/Drone';
import { toonMaterial } from '../toon';
import type { EntityView } from './ViewPool';

const ringGeometry = new RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
const fillGeometry = new CircleGeometry(1, 48).rotateX(-Math.PI / 2);
const bombGeometry = new SphereGeometry(0.16, 12, 10);
const bombMaterial = toonMaterial(0x2b2b2b);

/**
 * The telegraph for a drone bomb: a red ring on the ground where it will land,
 * filling up until the blast, and the bomb itself falling into it.
 */
export class BlastView implements EntityView {
  readonly root = new Group();
  private readonly ringMaterial = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, depthWrite: false });
  private readonly fillMaterial = new MeshBasicMaterial({ color: 0xff3b30, transparent: true, depthWrite: false });
  private readonly ring = new Mesh(ringGeometry, this.ringMaterial);
  private readonly fill = new Mesh(fillGeometry, this.fillMaterial);
  private readonly bomb = new Mesh(bombGeometry, bombMaterial);

  constructor() {
    this.ring.position.y = 0.04;
    this.fill.position.y = 0.03;
    for (const mesh of [this.ring, this.fill]) {
      mesh.userData.outlineParameters = { visible: false };
      mesh.renderOrder = 1;
    }
    this.bomb.castShadow = true;
    this.root.add(this.ring, this.fill, this.bomb);
  }

  update(blast: Blast, time: number): void {
    const t = blastProgress(blast);
    this.root.position.set(blast.pos.x, 0, blast.pos.z);
    this.ring.scale.setScalar(blast.radius);
    this.fill.scale.setScalar(Math.max(0.01, blast.radius * t));
    // Blinks faster as the blast gets closer.
    const blinkRate = 4 + 14 * t;
    this.ringMaterial.opacity = Math.floor(time * blinkRate) % 2 === 0 ? 0.95 : 0.55;
    this.fillMaterial.opacity = 0.18 + 0.22 * t;
    // The bomb falls from where it was dropped, accelerating like it should.
    this.bomb.position.set(
      lerp(blast.origin.x - blast.pos.x, 0, t),
      DRONE.altitude * (1 - t * t),
      lerp(blast.origin.z - blast.pos.z, 0, t),
    );
  }

  dispose(): void {
    this.ringMaterial.dispose();
    this.fillMaterial.dispose();
  }
}
