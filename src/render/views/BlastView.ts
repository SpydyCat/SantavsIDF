import { Group, Mesh, SphereGeometry } from 'three';
import { lerp } from '../../core/math';
import { type Blast, blastProgress } from '../../entities/Blast';
import { DRONE } from '../../entities/Drone';
import { toonMaterial } from '../toon';
import { TelegraphRing } from './TelegraphRing';
import type { EntityView } from './ViewPool';

const bombGeometry = new SphereGeometry(0.16, 12, 10);
const bombMaterial = toonMaterial(0x2b2b2b);

/**
 * The telegraph for a drone bomb: a red ring on the ground where it will land,
 * filling up until the blast, and the bomb itself falling into it.
 */
export class BlastView implements EntityView {
  readonly root = new Group();
  private readonly ring = new TelegraphRing(0xff3b30);
  private readonly bomb = new Mesh(bombGeometry, bombMaterial);

  constructor() {
    this.bomb.castShadow = true;
    this.root.add(this.ring.root, this.bomb);
  }

  update(blast: Blast, time: number): void {
    const t = blastProgress(blast);
    this.root.position.set(blast.pos.x, 0, blast.pos.z);
    this.ring.update(blast.radius, t, time);
    // The bomb falls from where it was dropped, accelerating like it should.
    this.bomb.position.set(
      lerp(blast.origin.x - blast.pos.x, 0, t),
      DRONE.altitude * (1 - t * t),
      lerp(blast.origin.z - blast.pos.z, 0, t),
    );
  }

  dispose(): void {
    this.ring.dispose();
  }
}
