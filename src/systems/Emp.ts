import { type Vec2, distance } from '../core/math';

/** EMP tuning (Design Doc, EMP level: pulses scramble Santa's and the enemies' electronics alike). */
export const EMP = {
  /** Seconds of Scrambled status a pulse gives everything it reaches. */
  scrambleTime: 4,
  /** Seconds for a pulse to grow to its full radius. */
  expandTime: 0.45,
  /** Santa's scrambled weapons: chance each round or present misfires, and their random spread (radians either side). */
  santaFizzleChance: 0.3,
  santaSpread: 0.35,
} as const;

/** An expanding EMP ring. It scrambles everything it reaches, friend or foe, once. */
export class EmpPulse {
  age = 0;
  private readonly reached = new Set<object>();

  constructor(
    readonly origin: Vec2,
    readonly radius: number,
  ) {}

  /** How far the ring has spread so far. */
  get reach(): number {
    return this.radius * Math.min(1, this.age / EMP.expandTime);
  }

  get done(): boolean {
    return this.age >= EMP.expandTime;
  }

  /** True the first time the ring touches `body`, a circle at `pos`. */
  touches(body: object, pos: Vec2, bodyRadius: number): boolean {
    if (this.reached.has(body) || distance(pos, this.origin) > this.reach + bodyRadius) return false;
    this.reached.add(body);
    return true;
  }
}
