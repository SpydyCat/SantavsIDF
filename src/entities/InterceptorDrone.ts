import { type Vec2, add, distance, length, scale, sub } from '../core/math';
import { Drone } from './Drone';
import type { Enemy, EnemyWorld } from './Enemy';

export const INTERCEPTOR_DRONE = {
  /** Gap kept between the guarded machine's edge and the drone. */
  guardGap: 1.2,
  /** Once Santa is this close, the drone stops guarding and goes for him. */
  engageRange: 5,
} as const;

/**
 * THE IRON DOME, phase 2: a bomb drone launched to guard the mobile radar.
 * It hangs between Santa and the truck, so presents aimed at the truck hit
 * it instead, and bombs Santa when he comes close.
 */
export class InterceptorDrone extends Drone {
  constructor(
    spawn: Vec2,
    private readonly ward: Enemy,
  ) {
    super(spawn);
    this.dropChance = 0.3;
  }

  protected override approachGoal(world: EnemyWorld): Vec2 {
    const santa = world.santa.pos;
    if (!this.ward.alive || distance(this.pos, santa) <= INTERCEPTOR_DRONE.engageRange) return santa;
    const toSanta = sub(santa, this.ward.pos);
    const d = length(toSanta);
    if (d < 1e-6) return santa;
    // In the line of fire, just off the truck's side that faces Santa.
    return add(this.ward.pos, scale(toSanta, (this.ward.radius + INTERCEPTOR_DRONE.guardGap) / d));
  }
}
