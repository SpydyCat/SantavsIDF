/**
 * A small window-level hook the smoke tests use to read game state. It exists
 * in every build; it only reads state.
 */
export interface DebugHook {
  /** True once the first frame has rendered. */
  ready: boolean;
  /** Rendered frames so far. */
  frames: number;
  /** Simulation steps so far. */
  steps: number;
  santa(): {
    x: number;
    z: number;
    facing: number;
    dashing: boolean;
    invulnerable: boolean;
    /** 0 when a dash is ready; above 0 for the cooldown after a dash. */
    dashCooldown: number;
  };
}

declare global {
  interface Window {
    __game?: DebugHook;
  }
}

export function installDebugHook(hook: DebugHook): void {
  window.__game = hook;
}
