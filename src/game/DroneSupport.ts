import { type Vec2, distance } from '../core/math';
import { Drone } from '../entities/Drone';
import type { Enemy } from '../entities/Enemy';
import type { Santa } from '../entities/Santa';

/** Squads call a drone on a Santa they cannot see: hiding never works for long (Design Doc §4.6). */
export const DRONE_SUPPORT = {
  /** Seconds Santa must stay out of every hunting soldier's sight before they call. */
  hiddenTime: 4,
  /** Alerted soldiers this close to Santa are hunting him. */
  huntRange: 20,
  /** Seconds between calls. */
  cooldown: 12,
} as const;

/** A call made this step: who radioed, and the drone that launched from them. */
export interface DroneCall {
  caller: Enemy;
  drone: Drone;
}

/**
 * Watches the soldiers hunting Santa. When none of them has seen him for
 * `hiddenTime` and no drone is already after him, the nearest one calls a
 * bomb drone. It launches from the caller, already hunting.
 */
export class DroneSupport {
  /** Seconds Santa has been out of sight of every hunting soldier. */
  hiddenFor = 0;
  private cooldown = 0;

  update(dt: number, enemies: readonly Enemy[], santa: Santa, canSee: (a: Vec2, b: Vec2) => boolean): DroneCall | null {
    this.cooldown = Math.max(0, this.cooldown - dt);
    const hunters = enemies.filter(
      (e) => e.alive && e.wounds !== null && e.alerted && !e.stunned && distance(e.pos, santa.pos) <= DRONE_SUPPORT.huntRange,
    );
    if (!santa.alive || hunters.length === 0 || hunters.some((e) => canSee(e.pos, santa.pos))) {
      this.hiddenFor = 0;
      return null;
    }
    this.hiddenFor += dt;
    const droneOnHim = enemies.some((e) => e.alive && e.flying && e.alerted);
    if (this.hiddenFor < DRONE_SUPPORT.hiddenTime || this.cooldown > 0 || droneOnHim) return null;
    const caller = hunters.reduce((a, b) => (distance(b.pos, santa.pos) < distance(a.pos, santa.pos) ? b : a));
    const drone = new Drone(caller.pos);
    drone.alert();
    this.hiddenFor = 0;
    this.cooldown = DRONE_SUPPORT.cooldown;
    return { caller, drone };
  }
}
