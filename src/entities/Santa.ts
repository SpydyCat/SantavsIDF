import { type Vec2, add, angleOf, clampLength, fromAngle, length, lerp, scale, sub } from '../core/math';
import type { GunBuild } from '../content/gunParts';
import { type Box, moveCircle } from '../world/collision';
import { Health } from './Health';
import { type Hit, type HitOutcome, NO_EFFECT } from './hits';
import { PresentSack } from './PresentSack';
import { Rifle } from './Rifle';
import { Sights } from './Sights';
import { WOUNDS, Wounds, woundPerson } from './Wounds';

export const SANTA_TUNING = {
  radius: 0.45,
  maxSpeed: 6.5,
  /** How fast velocity changes toward the stick/keys, in units/s². */
  acceleration: 60,
  /** A burst of speed, with no invulnerability: jolliness doesn't stop a bullet. */
  dashSpeed: 21,
  dashDuration: 0.17,
  /** Time from the start of one dash until the next is allowed. */
  dashCooldown: 0.75,
  /** A dash pressed this long before the cooldown ends still fires when it ends. */
  dashBuffer: 0.12,
  /** Blood (Design Doc §4.6): Santa's health. */
  maxHealth: WOUNDS.maxBlood,
  /** How long a knockback shove lasts; it fades out over this time. */
  knockbackDuration: 0.2,
  /** Field dressings carried into each mission, and the seconds one takes to apply. */
  dressings: 3,
  firstAidTime: 2,
  /** Walking speed (share) while applying a dressing. */
  firstAidSpeed: 0.4,
} as const;

/** What the player is asking Santa to do this step. */
export interface SantaControls {
  move: Vec2;
  /** Unit aim direction, or null when the player is not aiming. */
  aim: Vec2 | null;
  dash: boolean;
  /** Pressed this step: apply a field dressing. */
  firstAid?: boolean;
  /** Aim is held: bring the gun up (tighter spread, slower walk). */
  aiming?: boolean;
}

export class Santa {
  pos: Vec2;
  /** Position at the start of the last step, for render interpolation. */
  prevPos: Vec2;
  vel: Vec2 = { x: 0, z: 0 };
  /** Heading in radians (see `angleOf`). */
  facing = 0;
  readonly radius = SANTA_TUNING.radius;
  readonly health = new Health(SANTA_TUNING.maxHealth);
  readonly wounds = new Wounds(this.health);
  readonly rifle: Rifle;
  /** How far the gun is up, and the recoil still settling. */
  readonly sights = new Sights();
  readonly presents = new PresentSack();
  /** True only on the step a dash started (for sound and effects). */
  justDashed = false;
  /** True only on the step a reload finished. */
  justReloaded = false;
  /** Field dressings left. */
  dressings: number = SANTA_TUNING.dressings;
  /** True only on the step a dressing started, and on the step it was finished. */
  justStartedFirstAid = false;
  justDressed = false;

  private dashTimer = 0;
  private firstAidTimer = 0;
  private dashCooldownTimer = 0;
  private dashBufferTimer = 0;
  private dashDir: Vec2 = { x: 0, z: 1 };
  private knockback: Vec2 = { x: 0, z: 0 };
  private knockbackTimer = 0;
  private scrambleTimer = 0;

  constructor(spawn: Vec2, gun?: GunBuild) {
    this.pos = { x: spawn.x, z: spawn.z };
    this.prevPos = { x: spawn.x, z: spawn.z };
    this.rifle = new Rifle(gun);
  }

  get alive(): boolean {
    return !this.health.dead;
  }

  get isDashing(): boolean {
    return this.dashTimer > 0;
  }

  /** Applying a field dressing: no shooting, throwing, hooking or dashing, and walking slowly. */
  get applyingFirstAid(): boolean {
    return this.firstAidTimer > 0;
  }

  /** 0 → 1 while a dressing goes on; 0 otherwise. For the HUD. */
  get firstAidProgress(): number {
    return this.applyingFirstAid ? 1 - this.firstAidTimer / SANTA_TUNING.firstAidTime : 0;
  }

  /** Caught by an EMP pulse: the rifle and the presents misfire until it wears off. */
  get scrambled(): boolean {
    return this.scrambleTimer > 0;
  }

  scramble(seconds: number): void {
    this.scrambleTimer = Math.max(this.scrambleTimer, seconds);
  }

  /** 0 when a dash is available, rising to 1 right after dashing. For the HUD. */
  get dashCooldownFraction(): number {
    return this.dashCooldownTimer / SANTA_TUNING.dashCooldown;
  }

  receiveHit(hit: Hit): HitOutcome {
    if (!this.alive) return NO_EFFECT;
    return woundPerson(this.wounds, hit, this.pos, this.facing);
  }


  /** Shoves Santa with `velocity`, fading out over a moment. A dash cancels it. */
  knockBack(velocity: Vec2): void {
    this.knockback = { x: velocity.x, z: velocity.z };
    this.knockbackTimer = SANTA_TUNING.knockbackDuration;
  }

  update(dt: number, controls: SantaControls, solids: readonly Box[]): void {
    this.prevPos = this.pos;
    this.justDashed = false;
    this.justStartedFirstAid = false;
    this.justDressed = false;
    this.tickTimers(dt);
    this.wounds.update(dt);
    this.rifle.reloadScale = this.wounds.reloadFactor;
    this.justReloaded = this.rifle.update(dt);
    this.presents.update(dt);
    if (!this.alive) {
      this.vel = { x: 0, z: 0 };
      this.firstAidTimer = 0;
      return;
    }
    this.updateFirstAid(dt, controls.firstAid === true);

    // Facing first: a dash from standing still goes the way Santa is facing this step.
    if (controls.aim && length(controls.aim) > 0) this.facing = angleOf(controls.aim);
    else if (length(controls.move) > 0.1) this.facing = angleOf(controls.move);

    if (controls.dash) this.dashBufferTimer = SANTA_TUNING.dashBuffer;
    const canDash = this.wounds.dashFactor > 0 && !this.applyingFirstAid;
    if (this.dashBufferTimer > 0 && this.dashCooldownTimer <= 0 && canDash) this.startDash(controls.move);
    const canAim = !this.isDashing && !this.applyingFirstAid;
    this.sights.update(dt, controls.aiming === true && canAim, this.rifle.stats);

    if (this.isDashing) this.knockbackTimer = 0;
    const gun = this.rifle.stats;
    const walkSpeed =
      SANTA_TUNING.maxSpeed *
      this.wounds.speedFactor *
      (this.applyingFirstAid ? SANTA_TUNING.firstAidSpeed : 1) *
      gun.walkSpeed *
      lerp(1, gun.aimWalkSpeed, this.sights.amount);
    const wanted = this.isDashing
      ? scale(this.dashDir, SANTA_TUNING.dashSpeed)
      : add(
          this.accelerate(scale(clampLength(controls.move, 1), walkSpeed), dt),
          scale(this.knockback, this.knockbackTimer / SANTA_TUNING.knockbackDuration),
        );

    const before = this.pos;
    this.pos = moveCircle(before, scale(wanted, dt), this.radius, solids);
    // Velocity is what actually happened, so pushing into a wall does not build up speed.
    this.vel = this.isDashing ? wanted : scale(sub(this.pos, before), 1 / dt);
  }

  private accelerate(target: Vec2, dt: number): Vec2 {
    // Leaving a dash drops straight to walking speed instead of sliding.
    const current = clampLength(this.vel, SANTA_TUNING.maxSpeed);
    const diff = sub(target, current);
    const step = SANTA_TUNING.acceleration * dt;
    const dist = length(diff);
    if (dist <= step) return target;
    return { x: current.x + (diff.x / dist) * step, z: current.z + (diff.z / dist) * step };
  }

  /** Starts a dressing when asked (and there is something to dress), and finishes it when its time is up. */
  private updateFirstAid(dt: number, asked: boolean): void {
    if (this.applyingFirstAid) {
      this.firstAidTimer = Math.max(0, this.firstAidTimer - dt);
      if (this.applyingFirstAid) return;
      this.wounds.dress();
      this.dressings--;
      this.justDressed = true;
      return;
    }
    if (!asked || this.dressings <= 0 || !this.wounds.needsDressing) return;
    this.firstAidTimer = SANTA_TUNING.firstAidTime;
    this.justStartedFirstAid = true;
  }

  private startDash(move: Vec2): void {
    this.dashDir = length(move) > 0.1 ? scale(move, 1 / length(move)) : fromAngle(this.facing);
    // A wounded leg shortens the dash.
    this.dashTimer = SANTA_TUNING.dashDuration * this.wounds.dashFactor;
    this.dashCooldownTimer = SANTA_TUNING.dashCooldown;
    this.dashBufferTimer = 0;
    this.justDashed = true;
  }

  private tickTimers(dt: number): void {
    this.dashTimer = Math.max(0, this.dashTimer - dt);
    this.dashCooldownTimer = Math.max(0, this.dashCooldownTimer - dt);
    this.dashBufferTimer = Math.max(0, this.dashBufferTimer - dt);
    this.knockbackTimer = Math.max(0, this.knockbackTimer - dt);
    this.scrambleTimer = Math.max(0, this.scrambleTimer - dt);
  }
}
