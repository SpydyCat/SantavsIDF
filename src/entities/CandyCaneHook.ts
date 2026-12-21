import { type Vec2, add, length, lerpVec, normalize, scale, sub } from '../core/math';
import type { GameEvent } from '../game/events';
import { segmentCircleT } from '../systems/combat';
import { type Box, moveCircle, raycastBoxes } from '../world/collision';
import { type RingWall, firstRingHit } from '../world/ring';
import type { Enemy } from './Enemy';
import type { Hit, HitOutcome } from './hits';
import type { Santa } from './Santa';

export const HOOK_TUNING = {
  speed: 30,
  range: 9,
  retractSpeed: 40,
  pullSpeed: 16,
  /** Longest a pull may last before the hook lets go. */
  maxLatch: 0.45,
  stun: 1.4,
  damage: 6,
  /** Cooldown after the hook is back in Santa's hand. */
  cooldown: 0.9,
  tipRadius: 0.25,
  /** Gap left between Santa and a pulled enemy. */
  pullGap: 0.35,
} as const;

export type HookState = 'ready' | 'flying' | 'latched' | 'retracting';

export interface HookWorld {
  readonly santa: Santa;
  readonly solids: readonly Box[];
  readonly barriers: readonly RingWall[];
  readonly enemies: readonly Enemy[];
  hitEnemy(enemy: Enemy, hit: Hit): HitOutcome;
  emit(event: GameEvent): void;
}

/** Secondary weapon (Design Doc §4.2): latches onto an enemy, breaks its shield, stuns it and pulls it in. */
export class CandyCaneHook {
  state: HookState = 'ready';
  tip: Vec2 = { x: 0, z: 0 };
  target: Enemy | null = null;
  private dir: Vec2 = { x: 0, z: 1 };
  private traveled = 0;
  private latchTimer = 0;
  private cooldownTimer = 0;

  get ready(): boolean {
    return this.state === 'ready' && this.cooldownTimer <= 0;
  }

  /** 0 when ready; 1 while the hook is out or just back. For the HUD. */
  get cooldownFraction(): number {
    if (this.state !== 'ready') return 1;
    return this.cooldownTimer / HOOK_TUNING.cooldown;
  }

  fire(from: Vec2, dir: Vec2): boolean {
    if (!this.ready || length(dir) === 0) return false;
    this.state = 'flying';
    this.tip = { x: from.x, z: from.z };
    this.dir = normalize(dir);
    this.traveled = 0;
    return true;
  }

  update(dt: number, world: HookWorld): void {
    this.cooldownTimer = Math.max(0, this.cooldownTimer - dt);
    if (this.state === 'flying') this.fly(dt, world);
    else if (this.state === 'latched') this.pull(dt, world);
    else if (this.state === 'retracting') this.retract(dt, world.santa.pos);
  }

  private fly(dt: number, world: HookWorld): void {
    const stepLength = Math.min(HOOK_TUNING.speed * dt, HOOK_TUNING.range - this.traveled);
    const next = add(this.tip, scale(this.dir, stepLength));
    const box = raycastBoxes(this.tip, next, world.solids, (b) => b.blocksShots);
    const shell = firstRingHit(this.tip, next, world.barriers);
    const wall = box !== null || shell !== null;
    const wallT = Math.min(box ? box.t : 1, shell ?? 1);

    let best: { t: number; enemy: Enemy } | null = null;
    for (const enemy of world.enemies) {
      if (!enemy.alive) continue;
      const t = segmentCircleT(this.tip, next, enemy.pos, enemy.radius + HOOK_TUNING.tipRadius);
      if (t !== null && t <= wallT && (best === null || t < best.t)) best = { t, enemy };
    }

    if (best) {
      this.tip = lerpVec(this.tip, next, best.t);
      this.latch(best.enemy, world);
    } else if (wall) {
      this.tip = lerpVec(this.tip, next, wallT);
      this.state = 'retracting';
    } else {
      this.tip = next;
      this.traveled += stepLength;
      if (this.traveled >= HOOK_TUNING.range - 1e-9) this.state = 'retracting';
    }
  }

  private latch(enemy: Enemy, world: HookWorld): void {
    world.hitEnemy(enemy, { kind: 'hook', damage: HOOK_TUNING.damage, from: world.santa.pos });
    world.emit({ type: 'hookLatched', pos: { ...enemy.pos } });
    if (!enemy.alive) {
      this.state = 'retracting';
      return;
    }
    enemy.breakShield();
    if (!enemy.resistsHookStun) enemy.stun(HOOK_TUNING.stun);
    this.target = enemy;
    this.state = 'latched';
    this.latchTimer = 0;
  }

  private pull(dt: number, world: HookWorld): void {
    const enemy = this.target;
    if (!enemy || !enemy.alive) return this.release();
    this.latchTimer += dt;
    const santa = world.santa;
    const toSanta = sub(santa.pos, enemy.pos);
    const distance = length(toSanta);
    const stopAt = santa.radius + enemy.radius + HOOK_TUNING.pullGap;
    if (enemy.immovable || distance <= stopAt || this.latchTimer >= HOOK_TUNING.maxLatch) return this.release();
    const move = Math.min(HOOK_TUNING.pullSpeed * dt, distance - stopAt);
    enemy.pos = moveCircle(enemy.pos, scale(toSanta, move / distance), enemy.radius, world.solids);
    this.tip = { ...enemy.pos };
  }

  private release(): void {
    this.target = null;
    this.state = 'retracting';
  }

  private retract(dt: number, home: Vec2): void {
    const toHome = sub(home, this.tip);
    const distance = length(toHome);
    const step = HOOK_TUNING.retractSpeed * dt;
    if (distance <= step + 0.3) {
      this.state = 'ready';
      this.cooldownTimer = HOOK_TUNING.cooldown;
      this.tip = { ...home };
      return;
    }
    this.tip = add(this.tip, scale(toHome, step / distance));
  }
}
