import { distance } from '../core/math';
import { type Device, EmpBomb, EmpCanister, JammerPylon, Relay } from '../entities/devices';
import { Drone } from '../entities/Drone';
import { FpvDrone } from '../entities/FpvDrone';
import type { Enemy } from '../entities/Enemy';
import { ShieldOperator } from '../entities/ShieldOperator';
import { TechSoldier } from '../entities/TechSoldier';
import type { GameEvent } from './events';
import { Game } from './Game';
import {
  type Checkpoint,
  type DevicePlacement,
  type EnemyPlacement,
  type LevelDefinition,
  type LevelMoment,
  type MemoryItem,
  inZone,
} from './level';
import { Mission } from './Mission';

/** Seconds between detonation and the level-complete screen. */
export const COMPLETE_DELAY = 3;
/** Christmas Spirit for finding a Rudolph memory (Design Doc §4.2). */
export const MEMORY_SPIRIT = 35;
/** How close (center to center) Santa must get to pick up a memory. */
export const MEMORY_PICKUP_RANGE = 1.1;

export type ObjectiveStep = 'relays' | 'plant' | 'defend' | 'detonate' | 'complete';

/**
 * Runs one level on top of a Game: the objective chain, encounters,
 * checkpoints, memories and PA lines. Progress lives here, not in the Game,
 * so when Santa dies the Game is rebuilt at the last checkpoint with
 * everything already done still done.
 */
export class LevelRunner extends Mission {
  game: Game;
  step: ObjectiveStep = 'relays';
  checkpoint: Checkpoint;
  /** A memory scene waiting to be read. The level is paused until it is closed. */
  scene: MemoryItem | null = null;
  readonly relaysDone = new Set<string>();
  readonly clearedEncounters = new Set<string>();
  /** Canisters that burst and jammers shot down. */
  readonly spentDevices = new Set<string>();
  readonly memoriesFound = new Set<string>();
  /** Seconds since the EMP device was planted. */
  defendTime = 0;
  private encounterEnemies = new Map<string, Enemy[]>();
  private placedDevices = new Map<Device, string>();
  private relays = new Map<number, string>();
  private bomb: EmpBomb | null = null;
  private bombArmed = false;
  private wavesSent = 0;

  constructor(readonly level: LevelDefinition) {
    super();
    const start = level.checkpoints[0];
    if (!start) throw new Error(`Level ${level.id} has no checkpoints`);
    this.checkpoint = start;
    this.game = this.buildGame();
    this.moment('start');
  }

  /** True while the simulation should not advance: a memory scene is open or the level is over. */
  override get paused(): boolean {
    return super.paused || this.scene !== null;
  }

  /** The planted (or plantable) EMP device, once every relay is down. */
  get empBomb(): EmpBomb | null {
    return this.bomb;
  }

  closeScene(): void {
    this.scene = null;
  }

  objectiveText(): string {
    switch (this.step) {
      case 'relays':
        return `Sabotage the relay nodes (${this.relaysDone.size}/${this.level.relays.length})`;
      case 'plant':
        return 'Plant the EMP device at the radar mast';
      case 'defend': {
        const percent = Math.floor((this.bomb?.progress ?? 0) * 100);
        const stalled = this.bomb?.contested ? '. Stalled: clear the ring!' : '';
        return `Hold the area while it charges: ${percent}%${stalled}`;
      }
      case 'detonate':
        return 'Detonate the EMP device';
      case 'complete':
        return 'Sector blind';
    }
  }

  // ---------- Building the world ----------

  private buildGame(): Game {
    const game = new Game({ ...this.level.geometry, spawn: this.checkpoint.at });
    if (this.allRelaysDone) game.openGate(this.level.relayGate, true);
    this.encounterEnemies = new Map();
    this.placedDevices = new Map();
    this.relays = new Map();
    for (const encounter of this.level.encounters) {
      if (!this.clearedEncounters.has(encounter.id)) {
        const enemies = encounter.enemies.map(createEnemy);
        for (const enemy of enemies) game.addEnemy(enemy);
        this.encounterEnemies.set(encounter.id, enemies);
      }
      for (const placement of encounter.devices ?? []) {
        if (!this.spentDevices.has(placement.id)) this.placeDevice(game, placement);
      }
    }
    for (const spot of this.level.relays) {
      const relay = new Relay(spot.at);
      if (this.relaysDone.has(spot.id)) relay.state = 'sabotaged';
      game.addDevice(relay);
      this.relays.set(relay.id, spot.id);
    }
    this.bomb = null;
    if (this.allRelaysDone) this.addBomb(game);
    return game;
  }

  private placeDevice(game: Game, placement: DevicePlacement): void {
    const device =
      placement.kind === 'jammer' ? new JammerPylon(placement.at, placement.firstDelay) : new EmpCanister(placement.at);
    game.addDevice(device);
    this.placedDevices.set(device, placement.id);
  }

  private addBomb(game: Game): void {
    const bomb = new EmpBomb(this.level.plantSite);
    if (this.bombArmed) {
      bomb.state = 'armed';
      bomb.progress = 1;
    }
    game.addDevice(bomb);
    this.bomb = bomb;
  }

  private get allRelaysDone(): boolean {
    return this.relaysDone.size >= this.level.relays.length;
  }

  // ---------- Objective chain ----------

  protected afterStep(dt: number): void {
    this.trackEncounters();
    this.trackDevices();
    if (this.game.santa.alive) {
      this.enterZones();
      this.pickUpMemories();
    }
    this.updateDefense(dt);
  }

  protected onGameEvent(event: GameEvent): void {
    switch (event.type) {
      case 'relaySabotaged':
        this.onRelaySabotaged(event.deviceId);
        break;
      case 'gateOpened':
        this.moment('gateOpen');
        break;
      case 'empPlanted':
        this.defendTime = 0;
        this.wavesSent = 0;
        this.setStep('defend');
        this.moment('planted');
        break;
      case 'empArmed':
        this.bombArmed = true;
        this.setStep('detonate');
        this.moment('armed');
        break;
      case 'empDetonated':
        this.finishIn(COMPLETE_DELAY);
        this.moment('detonated');
        break;
      default:
        break;
    }
  }

  private onRelaySabotaged(deviceId: number): void {
    const id = this.relays.get(deviceId);
    if (id === undefined || this.relaysDone.has(id)) return;
    this.relaysDone.add(id);
    this.moment(`relay${Math.min(3, this.relaysDone.size)}` as LevelMoment);
    if (!this.allRelaysDone) {
      this.emit({ type: 'objective', step: 'relays' });
      return;
    }
    this.game.openGate(this.level.relayGate);
    this.addBomb(this.game);
    this.setStep('plant');
  }

  private updateDefense(dt: number): void {
    if (this.step !== 'defend' || !this.bomb) return;
    this.defendTime += dt;
    const waves = this.level.defendWaves;
    while (this.wavesSent < waves.length && (waves[this.wavesSent]?.at ?? Infinity) <= this.defendTime) {
      for (const placement of waves[this.wavesSent]?.enemies ?? []) {
        const enemy = createEnemy(placement);
        enemy.alert();
        this.game.addEnemy(enemy);
      }
      this.wavesSent++;
    }
    if (this.bomb.contested) this.moment('contested');
    if (this.bomb.progress >= 0.5) this.moment('halfCharged');
  }

  protected onComplete(): void {
    this.setStep('complete');
  }

  private setStep(step: ObjectiveStep): void {
    this.step = step;
    this.emit({ type: 'objective', step });
  }

  // ---------- Encounters, devices, zones, memories ----------

  private trackEncounters(): void {
    for (const [id, enemies] of this.encounterEnemies) {
      if (enemies.every((e) => !e.alive)) {
        this.clearedEncounters.add(id);
        this.encounterEnemies.delete(id);
      }
    }
  }

  private trackDevices(): void {
    for (const [device, id] of this.placedDevices) {
      if (device.alive) continue;
      this.spentDevices.add(id);
      this.placedDevices.delete(device);
    }
  }

  private enterZones(): void {
    const pos = this.game.santa.pos;
    const checkpoints = this.level.checkpoints;
    const current = checkpoints.indexOf(this.checkpoint);
    for (let i = current + 1; i < checkpoints.length; i++) {
      const checkpoint = checkpoints[i];
      if (!checkpoint || !inZone(pos, checkpoint.zone)) continue;
      this.checkpoint = checkpoint;
      this.emit({ type: 'checkpoint', id: checkpoint.id });
    }
    for (const line of this.level.announcements) {
      if ('zone' in line.when && inZone(pos, line.when.zone)) this.announce(line.id, line.text);
    }
  }

  private pickUpMemories(): void {
    for (const memory of this.level.memories) {
      if (this.memoriesFound.has(memory.id)) continue;
      if (distance(memory.at, this.game.santa.pos) > MEMORY_PICKUP_RANGE) continue;
      this.memoriesFound.add(memory.id);
      this.game.spirit.add(MEMORY_SPIRIT);
      this.scene = memory;
      this.emit({ type: 'memoryFound', id: memory.id });
    }
  }

  // ---------- Respawn ----------

  protected respawn(): void {
    const spirit = this.game.spirit.value;
    // A charge in progress is lost; an armed device stays armed.
    if (this.step === 'defend') this.step = 'plant';
    this.game = this.buildGame();
    this.game.spirit.add(spirit);
    this.emit({ type: 'respawned' });
    this.emit({ type: 'objective', step: this.step });
    this.respawnLine();
  }

  // ---------- PA ----------

  /** Plays the announcements tied to `moment`, each once. */
  private moment(moment: LevelMoment): void {
    for (const line of this.level.announcements) {
      if ('moment' in line.when && line.when.moment === moment) this.announce(line.id, line.text);
    }
  }

  /** Respawn lines take turns, one per retry, and repeat. */
  private respawnLine(): void {
    const lines = this.level.announcements.filter((line) => 'moment' in line.when && line.when.moment === 'respawn');
    const line = lines[(this.retries - 1) % Math.max(1, lines.length)];
    if (line) this.say(line.text);
  }
}

export function createEnemy(placement: EnemyPlacement): Enemy {
  const at = { ...placement.at };
  switch (placement.type) {
    case 'techSoldier':
      return new TechSoldier(at, placement.facing ?? 0);
    case 'shieldOperator':
      return new ShieldOperator(at, placement.facing ?? 0);
    case 'drone':
      return new Drone(at);
    case 'fpvDrone':
      return new FpvDrone(at);
  }
}
