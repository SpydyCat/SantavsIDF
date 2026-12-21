import { describe, expect, it } from 'vitest';
import { length } from '../src/core/math';
import { SANTA_TUNING, Santa, type SantaControls } from '../src/entities/Santa';
import { boxAt } from '../src/world/collision';

const DT = 1 / 60;
const idle: SantaControls = { move: { x: 0, z: 0 }, aim: null, dash: false };

function run(santa: Santa, seconds: number, controls: SantaControls, solids = [] as ReturnType<typeof boxAt>[]): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) santa.update(DT, controls, solids);
}

describe('Santa movement', () => {
  it('accelerates to max speed and no further', () => {
    const santa = new Santa({ x: 0, z: 0 });
    run(santa, 1, { ...idle, move: { x: 1, z: 0 } });
    expect(length(santa.vel)).toBeCloseTo(SANTA_TUNING.maxSpeed, 5);
    // One second of travel, minus the short acceleration ramp.
    expect(santa.pos.x).toBeGreaterThan(SANTA_TUNING.maxSpeed * 0.9);
    expect(santa.pos.x).toBeLessThan(SANTA_TUNING.maxSpeed);
  });

  it('clamps an over-long move vector so it is never faster than max speed', () => {
    const santa = new Santa({ x: 0, z: 0 });
    run(santa, 1, { ...idle, move: { x: 3, z: 3 } });
    expect(length(santa.vel)).toBeCloseTo(SANTA_TUNING.maxSpeed, 5);
  });

  it('comes to a stop when input is released', () => {
    const santa = new Santa({ x: 0, z: 0 });
    run(santa, 1, { ...idle, move: { x: 1, z: 0 } });
    run(santa, 0.5, idle);
    expect(length(santa.vel)).toBe(0);
  });

  it('stops flush against a wall', () => {
    const santa = new Santa({ x: 0, z: 0 });
    const wall = boxAt(8.5, 0, 1, 8); // minX = 8
    run(santa, 3, { ...idle, move: { x: 1, z: 0 } }, [wall]);
    expect(santa.pos.x).toBeCloseTo(8 - SANTA_TUNING.radius, 4);
    expect(santa.vel.x).toBeCloseTo(0, 4);
  });

  it('faces the aim direction over the movement direction', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { move: { x: 1, z: 0 }, aim: { x: 0, z: -1 }, dash: false }, []);
    expect(santa.facing).toBeCloseTo(Math.PI);
    santa.update(DT, { move: { x: 1, z: 0 }, aim: null, dash: false }, []);
    expect(santa.facing).toBeCloseTo(Math.PI / 2);
  });

  it('records the previous position for interpolation', () => {
    const santa = new Santa({ x: 0, z: 0 });
    run(santa, 0.5, { ...idle, move: { x: 1, z: 0 } });
    const before = { ...santa.pos };
    santa.update(DT, { ...idle, move: { x: 1, z: 0 } }, []);
    expect(santa.prevPos).toEqual(before);
  });
});

describe('Santa dash', () => {
  it('covers more ground than walking and grants invulnerability', () => {
    const walker = new Santa({ x: 0, z: 0 });
    const dasher = new Santa({ x: 0, z: 0 });
    const right = { x: 1, z: 0 };
    dasher.update(DT, { move: right, aim: null, dash: true }, []);
    expect(dasher.isDashing).toBe(true);
    expect(dasher.isInvulnerable).toBe(true);
    run(dasher, SANTA_TUNING.dashDuration, { ...idle, move: right });
    run(walker, SANTA_TUNING.dashDuration + DT, { ...idle, move: right });
    expect(dasher.pos.x).toBeGreaterThan(walker.pos.x * 2.5);
  });

  it('ends after its duration and invulnerability ends shortly after', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { ...idle, dash: true }, []);
    // One extra step covers the duration not being a whole number of 60 Hz steps.
    run(santa, SANTA_TUNING.dashDuration + DT, idle);
    expect(santa.isDashing).toBe(false);
    expect(santa.isInvulnerable).toBe(true);
    run(santa, SANTA_TUNING.dashInvulnerability - SANTA_TUNING.dashDuration + DT, idle);
    expect(santa.isInvulnerable).toBe(false);
  });

  it('cannot dash again until the cooldown is over', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { ...idle, dash: true }, []);
    run(santa, 0.3, idle);
    santa.update(DT, { ...idle, dash: true }, []);
    // 0.3 s in, a press is ignored (the buffer only covers the last 0.12 s of cooldown).
    run(santa, 0.3, idle);
    expect(santa.isDashing).toBe(false);
  });

  it('buffers a dash pressed just before the cooldown ends', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { ...idle, dash: true }, []);
    run(santa, SANTA_TUNING.dashCooldown - 0.08, idle);
    santa.update(DT, { ...idle, dash: true }, []);
    expect(santa.isDashing).toBe(false);
    run(santa, 0.1, idle);
    expect(santa.isInvulnerable).toBe(true);
  });

  it('dashes the way Santa faces when standing still', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { move: { x: 0, z: 0 }, aim: { x: 0, z: -1 }, dash: true }, []);
    run(santa, SANTA_TUNING.dashDuration, idle);
    expect(santa.pos.z).toBeLessThan(-2);
    expect(Math.abs(santa.pos.x)).toBeLessThan(1e-6);
  });

  it('drops back to walking speed when the dash ends', () => {
    const santa = new Santa({ x: 0, z: 0 });
    const right = { x: 1, z: 0 };
    santa.update(DT, { move: right, aim: null, dash: true }, []);
    run(santa, SANTA_TUNING.dashDuration + DT, { ...idle, move: right });
    expect(length(santa.vel)).toBeLessThanOrEqual(SANTA_TUNING.maxSpeed + 1e-9);
  });

  it('is stopped by walls mid-dash', () => {
    const santa = new Santa({ x: 0, z: 0 });
    const wall = boxAt(2.5, 0, 1, 8); // minX = 2
    santa.update(DT, { move: { x: 1, z: 0 }, aim: null, dash: true }, [wall]);
    run(santa, SANTA_TUNING.dashDuration, { ...idle, move: { x: 1, z: 0 } }, [wall]);
    expect(santa.pos.x).toBeLessThanOrEqual(2 - SANTA_TUNING.radius + 1e-5);
  });
});
