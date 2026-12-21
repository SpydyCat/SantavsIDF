import { Group, Mesh, SphereGeometry, Vector3 } from 'three';
import { lerp } from '../../core/math';
import { type Blast, type BlastKind, blastProgress } from '../../entities/Blast';
import { DRONE } from '../../entities/Drone';
import { toonMaterial } from '../toon';
import { makeMissile } from './missile';
import { TelegraphRing } from './TelegraphRing';
import type { EntityView } from './ViewPool';

const bombGeometry = new SphereGeometry(0.16, 12, 10);
const bombMaterial = toonMaterial(0x2b2b2b);
/** Strike missiles leave their launcher this high and arc this high above the straight line. */
const MISSILE_LAUNCH_HEIGHT = 2.2;
const MISSILE_ARC = 14;

/**
 * The telegraph for an area attack: a red ring on the ground where it will
 * land, filling up until the blast, and what delivers it: a bomb falling
 * from a drone, or a missile arcing in from its launcher. Pulses from the
 * ground show only the ring.
 */
export class BlastView implements EntityView {
  readonly root = new Group();
  private readonly ring = new TelegraphRing(0xff3b30);
  private readonly bomb = new Mesh(bombGeometry, bombMaterial);
  private readonly missile = makeMissile(0.9, 0xd8dde3, 0xd62828);
  private readonly ahead = new Vector3();

  constructor() {
    this.bomb.castShadow = true;
    this.root.add(this.ring.root, this.bomb, this.missile);
  }

  update(blast: Blast, time: number): void {
    const t = blastProgress(blast);
    this.root.position.set(blast.pos.x, 0, blast.pos.z);
    this.ring.update(blast.radius, t, time);
    const kind: BlastKind = blast.kind ?? 'bomb';
    this.bomb.visible = kind === 'bomb';
    this.missile.visible = kind === 'missile';
    if (kind === 'bomb') this.dropBomb(blast, t);
    if (kind === 'missile') this.flyMissile(blast, t);
  }

  /** The bomb falls from where it was dropped, accelerating like it should. */
  private dropBomb(blast: Blast, t: number): void {
    this.bomb.position.set(
      lerp(blast.origin.x - blast.pos.x, 0, t),
      DRONE.altitude * (1 - t * t),
      lerp(blast.origin.z - blast.pos.z, 0, t),
    );
  }

  /** The missile climbs out of its launcher and comes down nose first on the ring. */
  private flyMissile(blast: Blast, t: number): void {
    const at = (s: number, out: Vector3) =>
      out.set(
        lerp(blast.origin.x - blast.pos.x, 0, s),
        MISSILE_LAUNCH_HEIGHT * (1 - s) + MISSILE_ARC * s * (1 - s),
        lerp(blast.origin.z - blast.pos.z, 0, s),
      );
    at(t, this.missile.position);
    if (t < 0.98) at(t + 0.02, this.ahead);
    else this.ahead.set(this.missile.position.x, -1, this.missile.position.z);
    this.missile.lookAt(this.ahead.add(this.root.position));
  }

  dispose(): void {
    this.ring.dispose();
  }
}
