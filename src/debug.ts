/**
 * A window-level hook the smoke tests use to read game state. It exists in
 * every build. Apart from `fillSpirit` and `heal` (testing cheats in a
 * single-player game) it only reads state.
 */
export interface BaseDebugHook {
  /** Which screen is running ("arena", "gallery"). */
  mode: string;
  /** True once the first frame has rendered. */
  ready: boolean;
  /** Rendered frames so far. */
  frames: number;
  /** Simulation steps so far. */
  steps: number;
}

export interface ArenaDebugHook extends BaseDebugHook {
  santa(): {
    x: number;
    z: number;
    facing: number;
    dashing: boolean;
    invulnerable: boolean;
    /** 0 when a dash is ready; above 0 for the cooldown after a dash. */
    dashCooldown: number;
    hp: number;
    /** Hit by an EMP: presents fizzle and spray. */
    scrambled: boolean;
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
  spirit(): number;
  hookState(): string;
  /** Total events of each type since boot. */
  eventCounts(): Record<string, number>;
  /** Pixel position of a world point at shot height, for aiming the mouse in tests. */
  toScreen(x: number, z: number): { x: number; y: number };
  fillSpirit(): void;
  /** Restores Santa to full health, so a scripted fight cannot fail on bad luck. */
  heal(): void;
}

declare global {
  interface Window {
    __game?: BaseDebugHook & Partial<ArenaDebugHook>;
  }
}

export function installDebugHook(hook: BaseDebugHook): void {
  window.__game = hook;
}
