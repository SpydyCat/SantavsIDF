import type { TimingSummary } from './core/TimingSeries';
import type { MenuState } from './ui/MenuStack';

/**
 * A window-level hook the smoke tests use to read game state. It exists in
 * every build. Apart from `fillSpirit`, `heal` and `undying` (testing cheats
 * in a single-player game) it only reads state.
 */
export interface BaseDebugHook {
  /** Which screen is running ("arena", "level", "boss", "gallery"). */
  mode: string;
  /** True once the first frame has rendered. */
  ready: boolean;
  /** Rendered frames so far. */
  frames: number;
  /** Simulation steps so far. */
  steps: number;
  /** The menu panel on top (title, pause, game over, ...), or null when none is open. */
  menu(): MenuState | null;
}

/** The gun check screen (?sandbox=gun). */
export interface GunGalleryDebugHook extends BaseDebugHook {
  /** Each build shown: why it cannot be made (null if it can), and its length in inches when it can. */
  guns(): { name: string; problem: string | null; length: number | null }[];
}

/** The title and slice-complete screens. */
export interface TitleDebugHook extends BaseDebugHook {
  music(): { track: string; playing: boolean; volume: number };
}

/** The Act 0 story cards. */
export interface StoryDebugHook extends TitleDebugHook {
  story(): { beat: number; total: number };
}

export interface ArenaDebugHook extends BaseDebugHook {
  santa(): {
    x: number;
    z: number;
    facing: number;
    dashing: boolean;
    /** 0 when a dash is ready; above 0 for the cooldown after a dash. */
    dashCooldown: number;
    /** Blood left: Santa's health. */
    hp: number;
    /** Blood lost per second. */
    bleeding: number;
    /** Body zones wounded so far. */
    wounded: string[];
    /** Field dressings left, and whether one is going on now. */
    dressings: number;
    applyingFirstAid: boolean;
    /** Deaths the undying cheat has prevented. */
    cheatedDeaths: number;
    /** Rounds left in the rifle's magazine. */
    rounds: number;
    reloading: boolean;
    /** How far the gun is up: 0 at the hip, 1 fully aimed. */
    aimed: number;
    presentReady: boolean;
    /** Hit by an EMP: rifle rounds jam and spray, presents fizzle. */
    scrambled: boolean;
    alive: boolean;
  };
  enemies(): {
    id: number;
    type: string;
    x: number;
    z: number;
    hp: number;
    stunned: boolean;
    alerted: boolean;
    /** AI state ("windup", "advance", ...); empty for enemies without one. */
    state: string;
  }[];
  devices(): {
    id: number;
    kind: string;
    x: number;
    z: number;
    /** 0 → 1 while a pulse is charging. */
    charge: number;
    /** Relay state ("active", "overloading", "sabotaged"); empty for other devices. */
    state: string;
  }[];
  /** True while the HUD offers to sabotage a relay. */
  interactPrompt(): boolean;
  /** The source of every EMP pulse since boot, in order ("empCanister", "relay", "jammer"). */
  empPulses(): string[];
  pickups(): number;
  /** Telegraphed blasts waiting to go off. */
  blasts(): number;
  /**
   * Enemy windups and attacks (and jammer pulses) that started while their
   * source was off screen, checked against the camera independently of the
   * AI. Must stay 0.
   */
  offscreenAttacks(): number;
  /** Off-screen threat arrows showing right now. */
  threatArrows(): number;
  /** The enemy radio line showing (a squad calling a drone), or null. */
  radioLine(): string | null;
  /** The crosshair's tick gap in pixels, or null while it is hidden. */
  crosshairGap(): number | null;
  /** Where the camera is looking (its focus on the ground). */
  cameraFocus(): { x: number; z: number };
  spirit(): number;
  hookState(): string;
  /** Total events of each type since boot. */
  eventCounts(): Record<string, number>;
  /** Camera trauma right now (0 to 1), the hit-stops so far and the seconds the simulation was held for them. */
  juice(): { trauma: number; hitStops: number; heldSeconds: number };
  /** Total damage Santa has taken since this screen started. */
  damageTaken(): number;
  /**
   * Milliseconds per simulation step, per draw (CPU side) and between frames,
   * from the given step and frame on, plus the last frame's draw calls.
   */
  perf(fromStep?: number, fromFrame?: number): PerfReport;
  /** Pixel position of a world point at shot height, for aiming the mouse in tests. */
  toScreen(x: number, z: number): { x: number; y: number };
  fillSpirit(): void;
  /** Restores Santa's blood and clears his wounds, so a scripted fight cannot fail on bad luck. */
  heal(): void;
  /** Testing cheat: wounds that would kill Santa leave him on 1 blood instead (counted in `santa().cheatedDeaths`). */
  undying(on: boolean): void;
}

/** The EMP level (?level=emp) adds its progress and a path query for the scripted playthrough. */
export interface LevelDebugHook extends ArenaDebugHook {
  level(): {
    step: string;
    objective: string;
    relaysDone: number;
    checkpoint: string;
    deaths: number;
    memoriesFound: number;
    /** 0 → 1 while the EMP device charges. */
    charge: number;
    contested: boolean;
    sceneOpen: boolean;
  };
  /**
   * Unit direction Santa should walk to reach (x, z) around walls, or null if
   * he is there or cannot get there. A path query only; it changes nothing.
   */
  pathDirection(x: number, z: number): { x: number; z: number } | null;
  /** Every PA line so far, in order. */
  announcements(): string[];
  signsVisible(): number;
  /** `fade` drops to 0 for the Rudolph motif and comes back to 1 after. */
  music(): { track: string; playing: boolean; fade: number };
}

/** THE IRON DOME (?boss=iron-dome): the fight's state, for the scripted boss kill. */
export interface BossDebugHook extends ArenaDebugHook {
  boss(): {
    /** 1–3, then 4 once the dome has cracked. */
    phase: number;
    /** 0 → 1: what is left of the current phase. */
    phaseHealth: number;
    objective: string;
    deaths: number;
    spend: number;
    interceptions: number;
    complete: boolean;
    dome: {
      x: number;
      z: number;
      state: string;
      overload: number;
      /** 0 → 1 while the core flares before a bullet ring. */
      ringCharge: number;
      shellRadius: number;
      /** Heading (atan2(x, z)) from the core to the middle of the gap. */
      gapAngle: number;
      gapHalfWidth: number;
    };
    batteries: { x: number; z: number; hp: number; magazine: number }[];
    truck: { x: number; z: number; hp: number; state: string; scrambled: boolean } | null;
  };
  pathDirection(x: number, z: number): { x: number; z: number } | null;
  announcements(): string[];
  music(): { track: string; playing: boolean; fade: number };
}

export interface PerfReport {
  step: TimingSummary;
  draw: TimingSummary;
  frame: TimingSummary;
  /** Frames that came at least half a 60 fps frame late: a screen refresh was missed. */
  missedFrames: number;
  drawCalls: number;
  triangles: number;
}

/** The sound effects, on every screen (window.__audio). */
export interface AudioDebugHook {
  ids(): string[];
  /** How often each sound was asked for since boot (including any skipped before the first key press). */
  counts(): Record<string, number>;
  /** "none" before the first key press or click, then the audio context's state. */
  state(): string;
  /** Renders one sound offline and measures it. */
  measure(id: string): Promise<{ length: number; peak: number; rms: number }>;
}

declare global {
  interface Window {
    __game?: BaseDebugHook & Partial<LevelDebugHook & BossDebugHook & StoryDebugHook & GunGalleryDebugHook>;
    __audio?: AudioDebugHook;
  }
}

export function installDebugHook(hook: BaseDebugHook): void {
  window.__game = hook;
}
