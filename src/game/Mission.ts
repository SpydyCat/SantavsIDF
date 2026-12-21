import type { GameEvent } from './events';
import type { Game, PlayerControls, ScreenTest } from './Game';

/** Seconds between Santa going down and the respawn. */
export const RESPAWN_DELAY = 2.5;

/** Mission-flow events (levels and boss fights), alongside the simulation's own. */
export type MissionEvent =
  | { type: 'objective'; step: string }
  | { type: 'checkpoint'; id: string }
  | { type: 'memoryFound'; id: string }
  | { type: 'announcement'; text: string }
  | { type: 'respawned' }
  | { type: 'bossPhase'; phase: number }
  | { type: 'levelComplete' };

export type PlayEvent = GameEvent | MissionEvent;

/**
 * What every mission (a level, a boss fight) does on top of its Game:
 * stepping it and collecting its events, respawning Santa after a death,
 * finishing after a short beat, and PA lines that play once.
 */
export abstract class Mission {
  /** The current simulation. A respawn replaces it. */
  abstract game: Game;
  deaths = 0;
  private events: PlayEvent[] = [];
  private deadFor: number | null = null;
  private completeIn: number | null = null;
  private finished = false;
  private readonly played = new Set<string>();

  /** True while the simulation should not advance. */
  get paused(): boolean {
    return this.finished;
  }

  get complete(): boolean {
    return this.finished;
  }

  update(dt: number, controls: PlayerControls, screen: ScreenTest): void {
    if (this.paused) return;
    this.game.step(dt, controls, screen);
    // Reacting can cause more events (opening a gate), so keep draining until it settles.
    for (let batch = this.game.drainEvents(); batch.length > 0; batch = this.game.drainEvents()) {
      for (const event of batch) {
        this.events.push(event);
        if (event.type === 'santaDied') this.deadFor = 0;
        this.onGameEvent(event);
      }
    }
    this.afterStep(dt);
    this.updateDeath(dt);
    this.updateCompletion(dt);
  }

  /** Returns and clears the events since the last call: the Game's and the mission's. */
  drainEvents(): PlayEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  protected abstract onGameEvent(event: GameEvent): void;

  /** Per-step mission logic, after the Game has stepped and its events are handled. */
  protected abstract afterStep(dt: number): void;

  /** Rebuilds the Game for another try. `deaths` already counts this death. */
  protected abstract respawn(): void;

  /** Runs once, just before the levelComplete event. */
  protected abstract onComplete(): void;

  /** The mission is won: it completes after `seconds`, whatever happens to Santa meanwhile. */
  protected finishIn(seconds: number): void {
    this.completeIn ??= seconds;
  }

  protected get finishing(): boolean {
    return this.completeIn !== null;
  }

  protected emit(event: MissionEvent): void {
    this.events.push(event);
  }

  /** A PA line that plays the first time `id` comes up and never again. */
  protected announce(id: string, text: string): void {
    if (this.played.has(id)) return;
    this.played.add(id);
    this.say(text);
  }

  protected say(text: string): void {
    this.emit({ type: 'announcement', text });
  }

  private updateDeath(dt: number): void {
    if (this.deadFor === null || this.completeIn !== null) return;
    this.deadFor += dt;
    if (this.deadFor < RESPAWN_DELAY) return;
    this.deadFor = null;
    this.deaths++;
    this.respawn();
  }

  private updateCompletion(dt: number): void {
    if (this.completeIn === null) return;
    this.completeIn -= dt;
    if (this.completeIn > 0) return;
    this.completeIn = null;
    this.finished = true;
    this.onComplete();
    this.emit({ type: 'levelComplete' });
  }
}
