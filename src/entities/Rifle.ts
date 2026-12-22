/** Santa's rifle ("bad adults get LEAD"): full-auto, a 30-round magazine and a reload. */
export const RIFLE = {
  /** Seconds between rounds while the trigger is held. */
  interval: 0.1,
  magazine: 30,
  reloadTime: 1.5,
  /** Round speed (units/s), lifetime (s) and damage per round. */
  speed: 38,
  life: 0.5,
  damage: 8,
  radius: 0.08,
} as const;

/** Timers below this count as run out: subtracting 1/60 s steps leaves float crumbs that would cost a whole step. */
const DONE = 1e-9;

/**
 * The magazine and the reload. It reloads by itself as soon as the last round
 * leaves, or early when asked (unless the magazine is already full).
 */
export class Rifle {
  rounds: number = RIFLE.magazine;
  private cooldown = 0;
  private reloadTimer = 0;

  get reloading(): boolean {
    return this.reloadTimer > DONE;
  }

  /** 0 → 1 through a reload; 0 when not reloading. For the HUD. */
  get reloadProgress(): number {
    return this.reloading ? 1 - this.reloadTimer / RIFLE.reloadTime : 0;
  }

  /** Advances the fire cooldown and the reload. Returns true on the step a reload finishes. */
  update(dt: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (!this.reloading) return false;
    this.reloadTimer = Math.max(0, this.reloadTimer - dt);
    if (this.reloading) return false;
    this.reloadTimer = 0;
    this.rounds = RIFLE.magazine;
    return true;
  }

  /** Spends a round and returns true if one can be fired now. The last round starts the reload. */
  trigger(): boolean {
    if (this.reloading || this.cooldown > DONE || this.rounds <= 0) return false;
    this.rounds--;
    this.cooldown = RIFLE.interval;
    if (this.rounds === 0) this.reloadTimer = RIFLE.reloadTime;
    return true;
  }

  /** Starts a reload. Returns false if one is already running or the magazine is full. */
  reload(): boolean {
    if (this.reloading || this.rounds === RIFLE.magazine) return false;
    this.reloadTimer = RIFLE.reloadTime;
    return true;
  }
}
