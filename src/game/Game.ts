import { Santa, type SantaControls } from '../entities/Santa';
import type { Box } from '../world/collision';
import type { LevelGeometry } from '../world/geometry';

/** The simulation: everything that happens in the world, with no rendering or DOM. */
export class Game {
  readonly santa: Santa;
  readonly solids: readonly Box[];
  /** Simulated seconds since the game started. */
  time = 0;

  constructor(readonly level: LevelGeometry) {
    this.santa = new Santa(level.spawn);
    this.solids = level.solids.map((s) => s.box);
  }

  step(dt: number, controls: SantaControls): void {
    this.time += dt;
    this.santa.update(dt, controls, this.solids);
  }
}
