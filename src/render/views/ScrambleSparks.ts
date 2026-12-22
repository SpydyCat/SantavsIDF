import { BoxGeometry, Group, Mesh, MeshBasicMaterial } from 'three';
import { noOutline } from '../toon';

const SPARK_COUNT = 10;
/** How often the sparks jump to new places, per second. */
const JUMPS_PER_SECOND = 18;

const sparkGeometry = new BoxGeometry(0.07, 0.07, 0.5);
const sparkMaterial = new MeshBasicMaterial({ color: 0x7df9ff });

/** Electric sparks crackling around something scrambled by an EMP. */
export class ScrambleSparks {
  readonly root = new Group();
  private lastJump = -1;

  /** Sparks appear within `radius` of the center, between heights `bottom` and `top`. */
  constructor(
    private readonly radius: number,
    private readonly bottom: number,
    private readonly top: number,
  ) {
    for (let i = 0; i < SPARK_COUNT; i++) {
      const spark = new Mesh(sparkGeometry, sparkMaterial);
      noOutline(spark);
      this.root.add(spark);
    }
    this.root.visible = false;
  }

  update(active: boolean, time: number): void {
    this.root.visible = active;
    const jump = Math.floor(time * JUMPS_PER_SECOND);
    if (!active || jump === this.lastJump) return;
    this.lastJump = jump;
    for (const spark of this.root.children) {
      const angle = Math.random() * Math.PI * 2;
      const r = this.radius * (0.6 + 0.4 * Math.random());
      spark.position.set(Math.cos(angle) * r, this.bottom + Math.random() * (this.top - this.bottom), Math.sin(angle) * r);
      spark.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
    }
  }
}
