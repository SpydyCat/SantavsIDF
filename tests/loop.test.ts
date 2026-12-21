import { describe, expect, it } from 'vitest';
import { FixedStepClock } from '../src/core/Loop';

describe('FixedStepClock', () => {
  it('runs one step per whole step of elapsed time', () => {
    const clock = new FixedStepClock(1 / 60);
    let steps = 0;
    for (let i = 0; i < 60; i++) clock.advance(1 / 60, () => steps++);
    expect(steps).toBe(60);
  });

  it('carries leftover time into the next frame', () => {
    const clock = new FixedStepClock(0.1);
    expect(clock.advance(0.15, () => {})).toBe(1);
    expect(clock.alpha).toBeCloseTo(0.5);
    expect(clock.advance(0.05, () => {})).toBe(1);
    expect(clock.alpha).toBeCloseTo(0);
  });

  it('runs no steps for a frame shorter than one step', () => {
    const clock = new FixedStepClock(1 / 60);
    expect(clock.advance(0.005, () => {})).toBe(0);
  });

  it('clamps very long frames so it never tries to catch up on seconds of time', () => {
    const clock = new FixedStepClock(1 / 60, 0.25);
    expect(clock.advance(10, () => {})).toBe(15);
  });

  it('ignores negative elapsed time', () => {
    const clock = new FixedStepClock(1 / 60);
    expect(clock.advance(-1, () => {})).toBe(0);
    expect(clock.alpha).toBe(0);
  });

  it('passes the fixed step length to the callback', () => {
    const clock = new FixedStepClock(0.02);
    const seen: number[] = [];
    clock.advance(0.05, (dt) => seen.push(dt));
    expect(seen).toEqual([0.02, 0.02]);
  });

  it('reset discards accumulated time', () => {
    const clock = new FixedStepClock(0.1);
    clock.advance(0.09, () => {});
    clock.reset();
    expect(clock.advance(0.02, () => {})).toBe(0);
  });
});
