/**
 * A small window-level hook the smoke tests use to read game state and drive
 * the game. It exists in every build; it only reads state or calls the same
 * entry points the player's input would.
 */
export interface DebugHook {
  /** True once the first frame has rendered. */
  ready: boolean;
  /** Rendered frames so far. */
  frames: number;
  /** Simulation steps so far. */
  steps: number;
}

declare global {
  interface Window {
    __game?: DebugHook;
  }
}

export function installDebugHook(hook: DebugHook): void {
  window.__game = hook;
}
