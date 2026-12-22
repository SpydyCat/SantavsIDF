import { type Vec2, angleDifference, angleOf, distance, fromAngle, scale, sub } from '../core/math';
import { IDF_ARMOR } from './armor';
import { Enemy, type EnemyWorld } from './Enemy';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';

export const SHIELD_OPERATOR = {
  radius: 0.55,
  speed: 2.4,
  /** Without the shield the operator drops the careful shuffle. */
  speedUnshielded: 3.6,
  /** Slow turning is what makes flanking work. */
  turnRate: 1.9,
  turnRateUnshielded: 5,
  sightRange: 11,
  /** Half-width of the shield's blocking arc, radians either side of facing. */
  shieldHalfArc: (70 * Math.PI) / 180,
  /** Gap between the two bodies at which the operator starts its shove. */
  shoveStartGap: 0.8,
  /** Gap within which the shove connects. */
  shoveReachGap: 1.1,
  windup: 0.5,
  shoveTime: 0.15,
  lungeSpeed: 5,
  recover: 0.8,
  shoveDamage: 12,
  /** Speed Santa is knocked back with. */
  shoveKnockback: 13,
} as const;

export type ShieldOperatorState = 'idle' | 'advance' | 'windup' | 'shove' | 'recover';

/** Hit kinds the shield stops. The hook and melee go around it. */
const BLOCKABLE = new Set<Hit['kind']>(['present', 'explosion', 'bullet']);

/** Riot-shield trooper (EMP level). Blocks from the front; break the shield with the hook or EMP, or flank. */
export class ShieldOperator extends Enemy {
  readonly type = 'shieldOperator' as const;
  state: ShieldOperatorState = 'idle';
  shielded = true;
  /** Seconds left on the shield's block flash, for the view. */
  blockFlash = 0;
  private stateTimer = 0;
  /** Set when the shield breaks; the next tick reports it. */
  private shieldJustBroke = false;

  constructor(spawn: Vec2, facing = 0) {
    // A helmet, and the riot shield instead of a plate.
    super(spawn, SHIELD_OPERATOR.radius, 'person', { head: IDF_ARMOR.head });
    this.facing = facing;
    this.dropChance = 0.35;
  }

  /** 0 → 1 over the shove windup, for the view. */
  get windupProgress(): number {
    return this.state === 'windup' ? 1 - this.stateTimer / SHIELD_OPERATOR.windup : 0;
  }

  /** True if a hit coming from `from` lands on the front of the shield. */
  shieldCovers(from: Vec2): boolean {
    if (!this.shielded) return false;
    const offset = sub(from, this.pos);
    if (offset.x === 0 && offset.z === 0) return true;
    return Math.abs(angleDifference(this.facing, angleOf(offset))) <= SHIELD_OPERATOR.shieldHalfArc;
  }

  override receiveHit(hit: Hit): HitOutcome {
    if (!this.alive) return NO_EFFECT;
    // The shield's electronics fail under an EMP pulse; it falls apart.
    if (hit.kind === 'emp') this.breakShield();
    if (BLOCKABLE.has(hit.kind) && this.shieldCovers(hit.from)) {
      this.blockFlash = 0.12;
      this.alert();
      return { dealt: 0, blocked: true };
    }
    return super.receiveHit(hit);
  }

  override breakShield(): void {
    if (!this.alive || !this.shielded) return;
    this.shielded = false;
    this.shieldJustBroke = true;
    this.alert();
  }

  /** Runs even while stunned: the hook that breaks the shield also stuns the operator. */
  override tick(dt: number, world: EnemyWorld): void {
    this.blockFlash = Math.max(0, this.blockFlash - dt);
    if (this.shieldJustBroke) this.reportBrokenShield(world);
    super.tick(dt, world);
  }

  protected think(dt: number, world: EnemyWorld): void {
    this.stateTimer -= dt;
    switch (this.state) {
      case 'idle':
        this.lookForSanta(world, SHIELD_OPERATOR.sightRange);
        if (this.alerted) this.state = 'advance';
        break;
      case 'advance':
        this.advance(dt, world);
        break;
      case 'windup':
        if (!this.onScreen(world)) return this.enter('advance', 0);
        if (this.stateTimer <= 0) this.enter('shove', SHIELD_OPERATOR.shoveTime);
        break;
      case 'shove':
        this.shove(dt, world);
        break;
      case 'recover':
        if (this.stateTimer <= 0) this.enter('advance', 0);
        break;
    }
  }

  protected override interrupt(): void {
    if (this.state === 'windup' || this.state === 'shove') this.enter('recover', 0.3);
  }

  private advance(dt: number, world: EnemyWorld): void {
    const santa = world.santa;
    const turnRate = this.shielded ? SHIELD_OPERATOR.turnRate : SHIELD_OPERATOR.turnRateUnshielded;
    this.turnTo(santa.pos, turnRate, dt);
    if (this.gapTo(santa.pos, santa.radius) > SHIELD_OPERATOR.shoveStartGap) {
      this.approachSanta(this.shielded ? SHIELD_OPERATOR.speed : SHIELD_OPERATOR.speedUnshielded, dt, world);
    } else if (santa.alive && this.onScreen(world)) {
      this.enter('windup', SHIELD_OPERATOR.windup);
      this.announce(world, 'windup');
      world.bark(this, 'shove');
    }
  }

  private shove(dt: number, world: EnemyWorld): void {
    const forward = fromAngle(this.facing);
    this.walk(forward, SHIELD_OPERATOR.lungeSpeed, dt, world);
    if (this.stateTimer > 0) return;
    this.enter('recover', SHIELD_OPERATOR.recover);
    const santa = world.santa;
    const inFront = Math.abs(angleDifference(this.facing, angleOf(sub(santa.pos, this.pos)))) <= SHIELD_OPERATOR.shieldHalfArc;
    this.announce(world, 'strike');
    if (!inFront || this.gapTo(santa.pos, santa.radius) > SHIELD_OPERATOR.shoveReachGap) return;
    const outcome = world.hitSanta({ kind: 'melee', damage: SHIELD_OPERATOR.shoveDamage, from: { ...this.pos } });
    if (outcome.dealt > 0) santa.knockBack(scale(forward, SHIELD_OPERATOR.shoveKnockback));
  }

  private reportBrokenShield(world: EnemyWorld): void {
    this.shieldJustBroke = false;
    world.emit({ type: 'shieldBroken', enemyId: this.id, pos: { ...this.pos }, facing: this.facing });
    world.bark(this, 'shieldBroken');
  }

  private enter(state: ShieldOperatorState, seconds: number): void {
    this.state = state;
    this.stateTimer = seconds;
  }

  /** Distance between the edges of the two bodies. */
  private gapTo(p: Vec2, otherRadius: number): number {
    return distance(this.pos, p) - this.radius - otherRadius;
  }
}
