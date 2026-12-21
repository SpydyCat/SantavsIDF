/**
 * A window-level hook the smoke tests use to read game state. It exists in
 * every build. Apart from `fillSpirit` (a testing cheat in a single-player
 * game) it only reads state.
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
  };
  enemies(): { id: number; type: string; x: number; z: number; hp: number; stunned: boolean }[];
  pickups(): number;
  spirit(): number;
  hookState(): string;
  /** Total events of each type since boot. */
  eventCounts(): Record<string, number>;
  /** Pixel position of a world point at shot height, for aiming the mouse in tests. */
  toScreen(x: number, z: number): { x: number; y: number };
  fillSpirit(): void;
}

declare global {
  interface Window {
    __game?: BaseDebugHook & Partial<ArenaDebugHook>;
  }
}

export function installDebugHook(hook: BaseDebugHook): void {
  window.__game = hook;
}
