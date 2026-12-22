import { describe, expect, it } from 'vitest';
import type { PlayEvent } from '../src/game/Mission';
import { MAX_SHAKE, Shake, juiceFor } from '../src/render/juice';

const SANTA = { x: 0, z: 0 };

function blast(team: 'santa' | 'enemy', x: number): PlayEvent {
  return { type: 'explosion', pos: { x, z: 0 }, radius: 2, team };
}

describe('juiceFor', () => {
  it("never shakes or stops for Santa's rifle; his presents only kick a little, without a stop", () => {
    expect(juiceFor({ type: 'shotFired', pos: SANTA, dir: { x: 0, z: 1 } }, SANTA)).toEqual({ shake: 0, hitStop: 0 });
    expect(juiceFor({ type: 'presentFired', pos: SANTA }, SANTA)).toEqual({ shake: 0, hitStop: 0 });
    const present = juiceFor(blast('santa', 0), SANTA);
    expect(present.hitStop).toBe(0);
    expect(present.shake).toBeGreaterThan(0);
    expect(present.shake).toBeLessThan(juiceFor(blast('enemy', 3), SANTA).shake);
  });

  it('shakes harder for an enemy blast close to Santa', () => {
    const near = juiceFor(blast('enemy', 3), SANTA).shake;
    const far = juiceFor(blast('enemy', 12), SANTA).shake;
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(0);
  });

  it('lands a hit on Santa with a shake and a short stop, harder for bigger hits', () => {
    const small = juiceFor({ type: 'santaHit', damage: 8, zone: 'leftArm', blocked: false }, SANTA);
    const big = juiceFor({ type: 'santaHit', damage: 30, zone: 'stomach', blocked: false }, SANTA);
    expect(small.hitStop).toBeGreaterThan(0);
    expect(big.shake).toBeGreaterThan(small.shake);
  });

  it('makes a boss part going down feel bigger than a soldier', () => {
    const soldier = juiceFor({ type: 'enemyKilled', enemyId: 1, enemyType: 'techSoldier', pos: SANTA }, SANTA);
    const battery = juiceFor({ type: 'enemyKilled', enemyId: 2, enemyType: 'launcherBattery', pos: SANTA }, SANTA);
    expect(battery.shake).toBeGreaterThan(soldier.shake);
    expect(battery.hitStop).toBeGreaterThan(soldier.hitStop);
  });

  it('gives the cracked dome the biggest moment, within limits', () => {
    const crack = juiceFor({ type: 'domeCracked', pos: SANTA }, SANTA);
    expect(crack.shake).toBe(1);
    expect(crack.hitStop).toBeLessThanOrEqual(0.25);
  });

  it('never stops the game long enough to cost a dodge', () => {
    const events: PlayEvent[] = [
      { type: 'santaHit', damage: 100, zone: 'head', blocked: false },
      { type: 'santaDied', cause: 'head' },
      { type: 'enemyKilled', enemyId: 1, enemyType: 'radarTruck', pos: SANTA },
      { type: 'shieldBroken', enemyId: 1, pos: SANTA, facing: 0 },
      { type: 'empDetonated', pos: SANTA },
      { type: 'domeCracked', pos: SANTA },
    ];
    for (const event of events) {
      const juice = juiceFor(event, SANTA);
      expect(juice.hitStop).toBeLessThanOrEqual(0.25);
      expect(juice.shake).toBeLessThanOrEqual(1);
    }
  });
});

describe('Shake', () => {
  it('stays still with no trauma', () => {
    expect(new Shake().update(1 / 60, 1)).toEqual({ x: 0, y: 0 });
  });

  it('never moves the camera more than the on-screen margin allows', () => {
    const shake = new Shake();
    let largest = 0;
    for (let i = 0; i < 120; i++) {
      shake.add(1);
      const { x, y } = shake.update(1 / 60, 1);
      largest = Math.max(largest, Math.abs(x), Math.abs(y));
    }
    expect(largest).toBeGreaterThan(0);
    expect(largest).toBeLessThanOrEqual(MAX_SHAKE);
  });

  it('settles within a second of the biggest hit', () => {
    const shake = new Shake();
    shake.add(1);
    for (let i = 0; i < 60; i++) shake.update(1 / 60, 1);
    expect(shake.trauma).toBe(0);
  });

  it('turns off with the screen-shake setting at zero', () => {
    const shake = new Shake();
    shake.add(1);
    expect(shake.update(1 / 60, 0)).toEqual({ x: 0, y: 0 });
  });
});
