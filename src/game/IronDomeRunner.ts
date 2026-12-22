import { type Vec2, angleOf, sub } from '../core/math';
import { EmpCanister } from '../entities/devices';
import { DomeCore } from '../entities/DomeCore';
import { LauncherBattery } from '../entities/LauncherBattery';
import { RadarTruck } from '../entities/RadarTruck';
import type { LevelGeometry } from '../world/geometry';
import type { GameEvent } from './events';
import { Game } from './Game';
import { Mission } from './Mission';

/** Seconds between one phase falling and the next one starting. */
export const PHASE_BEAT = 2.5;
/** Seconds between the dome cracking and the end card. */
export const CRACK_DELAY = 5;
/** Seconds before a spent EMP canister in phase 2 is replaced. */
export const CANISTER_RESPAWN = 12;
/** Christmas Spirit per present explosion the core absorbs (about what a hit on anything else gives). */
export const ABSORB_SPIRIT = 1.5;
/** What the dome spends on each interceptor and missile, in dollars. */
export const LAUNCH_COST = 50_000;

/** 1: launcher batteries, 2: mobile radar, 3: the Dome; 4 once it has cracked. */
export type BossPhase = 1 | 2 | 3 | 4;

/** Points in the fight that the dome's own voice comments on. */
export type IronDomeMoment =
  | 'start'
  | 'firstIntercept'
  | 'armorHint'
  | 'interceptHint'
  | 'batteryLost'
  | 'radar'
  | 'radarHint'
  | 'radarLock'
  | 'radarBlind'
  | 'dome'
  | 'domeHint'
  | 'inside'
  | 'overloadHalf'
  | 'overloadCritical'
  | 'cracked'
  | 'respawn';

export interface IronDomeDefinition {
  title: string;
  music: string;
  geometry: LevelGeometry;
  /** Where the core stands; the shell rises around it. */
  dome: Vec2;
  /** Santa's start, and where he respawns in every phase. */
  start: Vec2;
  batteries: { at: Vec2; firstSalvo: number }[];
  /** The radar truck's loop, in driving order. */
  truckRoute: Vec2[];
  /** EMP canisters along the truck's route (phase 2). */
  canisters: Vec2[];
  /** The dome's lines, in the order they play when a moment has several. */
  lines: Record<IronDomeMoment, string[]>;
}

/** Interceptions before the dome lets slip how to beat its batteries. */
const INTERCEPT_HINT_AFTER = 6;
/** Seconds into phases 2 and 3 before the dome's "classified" hint. */
const HINT_DELAY = 6;

/**
 * Runs THE IRON DOME on top of a Game: three phases, the overload meter,
 * the dome's voice and its running bill. A death restarts the current phase.
 */
export class IronDomeRunner extends Mission {
  game: Game;
  phase: BossPhase = 1;
  /** Dollars spent on interceptors and missiles, across every attempt. */
  spend = 0;
  interceptions = 0;
  core: DomeCore;
  batteries: LauncherBattery[] = [];
  truck: RadarTruck | null = null;
  /** Seconds until the current phase's parts arrive, or null once they have. */
  private beat: number | null = null;
  private phaseTime = 0;
  /** True once Santa has been inside the shell (the dome stops hinting at the gap). */
  private beenInside = false;
  private canisters = new Map<number, { device: EmpCanister | null; respawnIn: number }>();

  constructor(readonly fight: IronDomeDefinition) {
    super();
    this.core = new DomeCore(fight.dome);
    this.game = this.buildGame();
    this.moment('start');
  }

  /** 0 → 1: how much of the current phase is left, for the boss bar. */
  get phaseHealth(): number {
    switch (this.phase) {
      case 1: {
        const max = this.batteries.reduce((sum, b) => sum + b.health.max, 0);
        const left = this.batteries.reduce((sum, b) => sum + b.health.current, 0);
        return max > 0 ? left / max : 0;
      }
      case 2:
        return this.truck ? this.truck.health.current / this.truck.health.max : 1;
      case 3:
        return 1 - this.core.overload;
      case 4:
        return 0;
    }
  }

  objectiveText(): string {
    switch (this.phase) {
      case 1: {
        const down = this.batteries.filter((b) => !b.alive).length;
        return `Destroy the launcher batteries (${down}/${this.fight.batteries.length})`;
      }
      case 2:
        return 'Destroy the mobile radar';
      case 3:
        return `Overload the Dome from inside: ${Math.floor(this.core.overload * 100)}%`;
      case 4:
        return 'The dome is down';
    }
  }

  // ---------- Building the arena ----------

  private buildGame(): Game {
    const game = new Game({ ...this.fight.geometry, spawn: this.fight.start });
    game.addEnemy(this.core);
    this.batteries = [];
    this.truck = null;
    this.canisters = new Map();
    this.beat = null;
    this.phaseTime = 0;
    this.placePhase(game);
    return game;
  }

  /** Puts the current phase's parts into `game`. */
  private placePhase(game: Game): void {
    switch (this.phase) {
      case 1:
        this.batteries = this.fight.batteries.map(
          (b) => new LauncherBattery(b.at, angleOf(sub(this.fight.start, b.at)), b.firstSalvo),
        );
        for (const battery of this.batteries) game.addEnemy(battery);
        return;
      case 2:
        this.truck = new RadarTruck(this.fight.truckRoute, this.fight.dome);
        game.addEnemy(this.truck);
        this.fight.canisters.forEach((at, i) => this.placeCanister(game, i, at));
        return;
      case 3:
        // The canisters were phase 2's; the arena is cleared for the Dome.
        game.devices = game.devices.filter((d) => d.kind !== 'empCanister');
        this.canisters = new Map();
        this.core.activate(angleOf(sub(game.santa.pos, this.fight.dome)));
        game.barriers.push(this.core.shell);
        return;
      case 4:
        return;
    }
  }

  private placeCanister(game: Game, spot: number, at: Vec2): void {
    const device = new EmpCanister(at);
    game.addDevice(device);
    this.canisters.set(spot, { device, respawnIn: CANISTER_RESPAWN });
  }

  // ---------- The fight ----------

  protected onGameEvent(event: GameEvent): void {
    switch (event.type) {
      case 'interceptorLaunched':
      case 'missileLaunched':
        this.spend += LAUNCH_COST;
        break;
      case 'presentIntercepted':
        this.interceptions++;
        this.moment('firstIntercept');
        if (this.interceptions >= INTERCEPT_HINT_AFTER) this.moment('interceptHint');
        break;
      case 'radarLock':
        this.moment('radarLock');
        break;
      case 'enemyHit':
        if (event.blocked && this.isArmored(event.enemyId)) this.moment('armorHint');
        break;
      case 'explosion':
        if (event.team === 'santa' && this.phase === 3 && this.core.insideShell(event.pos)) this.absorb();
        break;
      default:
        break;
    }
  }

  protected afterStep(dt: number): void {
    this.phaseTime += dt;
    this.updateBeat(dt);
    switch (this.phase) {
      case 1:
        this.updateBatteries();
        break;
      case 2:
        this.updateRadar(dt);
        break;
      case 3:
        this.updateDome();
        break;
      case 4:
        break;
    }
  }

  private updateBatteries(): void {
    const down = this.batteries.filter((b) => !b.alive).length;
    if (down >= 1) this.moment('batteryLost');
    if (this.batteries.length > 0 && down === this.batteries.length) this.nextPhase();
  }

  private updateRadar(dt: number): void {
    if (this.phaseTime >= HINT_DELAY) this.moment('radarHint');
    this.respawnCanisters(dt);
    const truck = this.truck;
    if (!truck) return;
    if (truck.scrambled) this.moment('radarBlind');
    if (truck.alive) return;
    // Without the radar the drones lose their link and drop out of the sky.
    for (const enemy of this.game.enemies) {
      if (enemy.type === 'drone') this.game.hitEnemy(enemy, { kind: 'emp', damage: 0, from: enemy.pos });
    }
    this.nextPhase();
  }

  private respawnCanisters(dt: number): void {
    for (const [spot, slot] of this.canisters) {
      if (slot.device?.alive) continue;
      slot.device = null;
      slot.respawnIn -= dt;
      const at = this.fight.canisters[spot];
      if (slot.respawnIn <= 0 && at) this.placeCanister(this.game, spot, at);
    }
  }

  private updateDome(): void {
    if (this.beat !== null) return;
    if (this.core.insideShell(this.game.santa.pos)) {
      this.beenInside = true;
      this.moment('inside');
    }
    if (!this.beenInside && this.phaseTime >= HINT_DELAY) this.moment('domeHint');
    if (this.core.overload >= 0.5) this.moment('overloadHalf');
    if (this.core.overload >= 0.8) this.moment('overloadCritical');
    if (this.core.overload >= 1) this.crack();
  }

  private absorb(): void {
    if (this.core.state !== 'active') return;
    this.core.absorb();
    this.game.spirit.add(ABSORB_SPIRIT);
  }

  private crack(): void {
    this.core.crack();
    const game = this.game;
    game.emit({ type: 'domeCracked', pos: { ...this.fight.dome } });
    game.barriers = game.barriers.filter((ring) => ring !== this.core.shell);
    // Nothing the dome already launched may land after it is gone.
    game.blasts = [];
    game.projectiles = game.projectiles.filter((p) => p.team !== 'enemy');
    this.phase = 4;
    this.emit({ type: 'bossPhase', phase: 4 });
    this.moment('cracked');
    this.finishIn(CRACK_DELAY);
  }

  private nextPhase(): void {
    if (this.phase >= 3) return;
    this.phase = (this.phase + 1) as BossPhase;
    this.phaseTime = 0;
    this.beat = PHASE_BEAT;
    this.emit({ type: 'bossPhase', phase: this.phase });
  }

  private updateBeat(dt: number): void {
    if (this.beat === null) return;
    this.beat -= dt;
    if (this.beat > 0) return;
    this.beat = null;
    this.phaseTime = 0;
    this.placePhase(this.game);
    this.moment(this.phase === 2 ? 'radar' : 'dome');
  }

  protected onComplete(): void {}

  // ---------- Respawn ----------

  protected respawn(): void {
    const spirit = this.game.spirit.value;
    this.core = new DomeCore(this.fight.dome);
    this.game = this.buildGame();
    this.game.spirit.add(spirit);
    this.emit({ type: 'respawned' });
    const lines = this.fight.lines.respawn;
    const line = lines[(this.retries - 1) % Math.max(1, lines.length)];
    if (line) this.say(line);
  }

  /** The batteries and the truck shrug off rifle rounds; presents are the answer. */
  private isArmored(enemyId: number): boolean {
    return this.batteries.some((b) => b.id === enemyId) || this.truck?.id === enemyId;
  }

  // ---------- The dome's voice ----------

  /** Plays the lines of `moment`, the first time it comes up. */
  private moment(moment: IronDomeMoment): void {
    this.fight.lines[moment].forEach((text, i) => this.announce(`${moment}:${i}`, text));
  }
}
