/**
 * Turns variable real frame times into a whole number of fixed simulation
 * steps. Long frames (tab switches, breakpoints) are clamped so the game
 * never tries to catch up on seconds of missed time at once.
 */
export class FixedStepClock {
  private accumulator = 0;

  constructor(
    readonly stepSeconds = 1 / 60,
    readonly maxFrameSeconds = 0.25,
  ) {}

  /** Adds `elapsedSeconds` of real time and runs `step` once per whole step owed. Returns the step count. */
  advance(elapsedSeconds: number, step: (dt: number) => void): number {
    const clamped = Math.min(Math.max(elapsedSeconds, 0), this.maxFrameSeconds);
    this.accumulator += clamped;
    let steps = 0;
    // The epsilon keeps float drift from dropping a step (e.g. 60 × 1/60 summing to 0.9999999).
    while (this.accumulator + 1e-9 >= this.stepSeconds) {
      step(this.stepSeconds);
      this.accumulator -= this.stepSeconds;
      steps++;
    }
    if (this.accumulator < 0) this.accumulator = 0;
    return steps;
  }

  /** Fraction of a step left over, in [0, 1). Useful for render interpolation. */
  get alpha(): number {
    return this.accumulator / this.stepSeconds;
  }

  reset(): void {
    this.accumulator = 0;
  }
}

/** Calls `onFrame` every animation frame with the real seconds since the previous frame. Returns a stop function. */
export function runAnimationLoop(onFrame: (elapsedSeconds: number) => void): () => void {
  let last = performance.now();
  let handle = 0;
  let running = true;
  const tick = (now: number): void => {
    if (!running) return;
    const elapsed = (now - last) / 1000;
    last = now;
    onFrame(elapsed);
    handle = requestAnimationFrame(tick);
  };
  handle = requestAnimationFrame(tick);
  return () => {
    running = false;
    cancelAnimationFrame(handle);
  };
}
