import { type GunBuild, STARTING_BUILD } from '../content/gunParts';
import { gunStats } from '../game/gunStats';
import type { WeaponStats } from './weapon';

/** Timers below this count as run out: subtracting 1/60 s steps leaves float crumbs that would cost a whole step. */
const DONE = 1e-9;

/**
 * Santa's rifle ("bad adults get LEAD"), whatever the gunsmith made of it:
 * the magazine, the trigger and the reload. It reloads by itself as soon as
 * the last round leaves, or early when asked (unless the magazine is already full).
 */
export class Rifle {
  readonly stats: WeaponStats;
  rounds: number;
  /** Multiplies the reload time (wounded arms reload slower). Read when a reload starts. */
  reloadScale = 1;
  private cooldown = 0;
  private reloadTimer = 0;
  private reloadDuration: number;
  private triggerWasHeld = false;
  /** A semi-auto pull during the cooldown, fired as soon as the gun is ready. */
  private pullWaiting = false;
  /** Rounds still to come in the burst under way. */
  private burstLeft = 0;

  constructor(readonly build: GunBuild = STARTING_BUILD) {
    this.stats = gunStats(build);
    this.rounds = this.stats.magazine;
    this.reloadDuration = this.stats.reloadTime;
  }

  get reloading(): boolean {
    return this.reloadTimer > DONE;
  }

  /** 0 → 1 through a reload; 0 when not reloading. For the HUD. */
  get reloadProgress(): number {
    return this.reloading ? 1 - this.reloadTimer / this.reloadDuration : 0;
  }

  /** Advances the fire cooldown and the reload. Returns true on the step a reload finishes. */
  update(dt: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.reloading) return false;
    this.reloadTimer = Math.max(0, this.reloadTimer - dt);
    if (this.reloading) return false;
    this.reloadTimer = 0;
    this.rounds = this.stats.magazine;
    return true;
  }

  /**
   * The trigger this step (`held`). Spends a round and returns true if one
   * fires: every interval while held on full auto, once per pull on
   * semi-auto, a whole burst per pull on burst. The last round starts the reload.
   */
  pull(held: boolean): boolean {
    const pulled = held && !this.triggerWasHeld;
    this.triggerWasHeld = held;
    if (this.reloading || this.rounds <= 0) return false;
    if (pulled && this.stats.action === 'semi') this.pullWaiting = true;
    if (pulled && this.stats.action === 'burst' && this.burstLeft === 0) this.burstLeft = this.stats.burstRounds;
    if (this.cooldown > DONE || !this.wantsRound(held)) return false;
    this.fire();
    return true;
  }

  /** Starts a reload. Returns false if one is already running or the magazine is full. */
  reload(): boolean {
    if (this.reloading || this.rounds === this.stats.magazine) return false;
    this.startReload();
    return true;
  }

  private wantsRound(held: boolean): boolean {
    if (this.stats.action === 'auto') return held;
    if (this.stats.action === 'semi') return this.pullWaiting;
    return this.burstLeft > 0;
  }

  private fire(): void {
    this.rounds--;
    this.pullWaiting = false;
    this.cooldown = this.stats.interval;
    if (this.stats.action === 'burst') {
      this.burstLeft--;
      if (this.burstLeft === 0) this.cooldown = this.stats.burstPause;
    }
    if (this.rounds === 0) this.startReload();
  }

  private startReload(): void {
    this.reloadDuration = this.stats.reloadTime * this.reloadScale;
    this.reloadTimer = this.reloadDuration;
    this.pullWaiting = false;
    this.burstLeft = 0;
  }
}
