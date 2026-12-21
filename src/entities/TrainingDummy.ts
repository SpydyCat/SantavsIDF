import type { Vec2 } from '../core/math';
import { Enemy } from './Enemy';

/** A stationary target for testing weapons. It never fights back. */
export class TrainingDummy extends Enemy {
  readonly type = 'dummy' as const;

  constructor(spawn: Vec2) {
    super(spawn, 0.5, 60);
    this.immovable = true;
    this.dropChance = 1;
  }

  protected think(): void {}
}
