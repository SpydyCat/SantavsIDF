import { describe, expect, it } from 'vitest';
import { type Vec2, distance, normalize, sub } from '../src/core/math';
import { DRONE_CALLS } from '../src/content/barks';
import { Drone } from '../src/entities/Drone';
import type { Enemy } from '../src/entities/Enemy';
import { FPV, FpvDrone } from '../src/entities/FpvDrone';
import { TechSoldier } from '../src/entities/TechSoldier';
import { DRONE_SUPPORT, DroneSupport } from '../src/game/DroneSupport';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { type Solid, perimeter, wall } from '../src/world/geometry';

const DT = 1 / 60;
const everywhere: ScreenTest = { isOnScreen: () => true };
const nowhere: ScreenTest = { isOnScreen: () => false };
const idle: PlayerControls = { move: { x: 0, z: 0 }, aim: null, dash: false, firing: false, throwPresent: false, reload: false, hook: false, special: false, interact: false };

/** A closed, roofless room around the origin: nobody on the ground can see or reach Santa inside. */
const BUNKER: Solid[] = [wall(0, -3.3, 7.2, 0.6), wall(0, 3.3, 7.2, 0.6), wall(-3.3, 0, 0.6, 6), wall(3.3, 0, 0.6, 6)];

function arena(extra: Solid[] = []): Game {
  return new Game({ width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: [...perimeter(40, 40), ...extra] });
}

function run(game: Game, steps: number, controls: PlayerControls = idle, screen = everywhere): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, screen);
    events.push(...game.drainEvents());
  }
  return events;
}

/** Steps until `done` holds (true) or `limit` seconds pass (false); Santa cannot die meanwhile. */
function runUntil(game: Game, done: (events: GameEvent[]) => boolean, limit: number, controls: PlayerControls = idle): boolean {
  game.santa.wounds.undying = true;
  for (let t = 0; t < limit; t += DT) {
    if (done(run(game, 1, controls))) return true;
  }
  return false;
}

function hunter(at: Vec2): TechSoldier {
  const soldier = new TechSoldier(at, Math.PI);
  soldier.alert();
  return soldier;
}

const aimAt = (game: Game, p: Vec2) => normalize(sub(p, game.santa.pos));

describe('drone support', () => {
  it('flushes out a Santa who hides from every soldier: a drone is on him within 10 seconds', () => {
    const game = arena(BUNKER);
    game.addEnemy(hunter({ x: 0, z: 12 }));
    const calls: GameEvent[] = [];
    let time = 0;
    const bombed = runUntil(
      game,
      (events) => {
        time += DT;
        calls.push(...events.filter((e) => e.type === 'droneCalled'));
        return game.blasts.some((b) => distance(b.pos, game.santa.pos) < 0.5);
      },
      10,
    );
    expect(bombed).toBe(true);
    expect(time).toBeGreaterThan(DRONE_SUPPORT.hiddenTime);
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.type === 'droneCalled' && DRONE_CALLS.includes(call.text)).toBe(true);
  });

  it('launches the drone from the soldier who called it', () => {
    const game = arena(BUNKER);
    const soldier = hunter({ x: 0, z: 12 });
    game.addEnemy(soldier);
    runUntil(game, (events) => events.some((e) => e.type === 'droneCalled'), 6);
    const drone = game.enemies.find((e) => e instanceof Drone);
    expect(drone).toBeDefined();
    expect(distance(drone!.pos, soldier.pos)).toBeLessThan(0.5);
    expect(drone!.alerted).toBe(true);
  });

  it('never calls while a hunting soldier can see Santa', () => {
    const support = new DroneSupport();
    const game = arena();
    const soldier = hunter({ x: 0, z: 8 });
    for (let i = 0; i < 600; i++) expect(support.update(DT, [soldier], game.santa, () => true)).toBeNull();
  });

  it('only calls for soldiers who are hunting Santa: alerted, awake and near', () => {
    const game = arena();
    const blind = () => false;
    const steps = Math.ceil((DRONE_SUPPORT.hiddenTime + 1) / DT);
    const cases: Enemy[] = [new TechSoldier({ x: 0, z: 8 }), hunter({ x: 0, z: DRONE_SUPPORT.huntRange + 1 })];
    const stunned = hunter({ x: 0, z: 8 });
    stunned.stun(1000);
    cases.push(stunned);
    for (const soldier of cases) {
      const support = new DroneSupport();
      for (let i = 0; i < steps; i++) expect(support.update(DT, [soldier], game.santa, blind)).toBeNull();
    }
  });

  it('calls one drone at a time, and no more often than its cooldown', () => {
    const support = new DroneSupport();
    const game = arena();
    const soldier = hunter({ x: 0, z: 8 });
    const blind = () => false;
    const enemies: Enemy[] = [soldier];
    const callTimes: number[] = [];
    for (let t = 0; t < 40; t += DT) {
      const call = support.update(DT, enemies, game.santa, blind);
      if (!call) continue;
      callTimes.push(t);
      enemies.push(call.drone);
      // The first drone is shot down at once; the second stays up.
      if (callTimes.length === 1) call.drone.health.damage(1000);
    }
    expect(callTimes).toHaveLength(2);
    expect(callTimes[0]).toBeCloseTo(DRONE_SUPPORT.hiddenTime, 1);
    expect(callTimes[1]! - callTimes[0]!).toBeGreaterThanOrEqual(DRONE_SUPPORT.cooldown - DT);
  });
});

describe('kamikaze drone', () => {
  /** The drone comes in from 6 units north, already hunting. */
  function fpvGame(): { game: Game; fpv: FpvDrone } {
    const game = arena();
    const fpv = new FpvDrone({ x: 0, z: -6 });
    fpv.alert();
    game.addEnemy(fpv);
    return { game, fpv };
  }

  it('warns with its lock for 0.8 s, then dives into a Santa who stands still and kills him', () => {
    const { game, fpv } = fpvGame();
    const events = run(game, 180);
    const attacks = events.flatMap((e, i) => (e.type === 'enemyAttack' && e.enemyId === fpv.id ? [{ phase: e.phase, i }] : []));
    expect(attacks.map((a) => a.phase)).toEqual(['windup', 'strike']);
    expect(game.santa.alive).toBe(false);
    expect(game.santa.wounds.cause).toBe('blast');
    expect(fpv.spent).toBe(true);
  });

  it('holds the lock for its full warning before the dive', () => {
    const { game, fpv } = fpvGame();
    let locked = 0;
    for (let i = 0; i < 180 && fpv.state !== 'dive'; i++) {
      run(game, 1);
      if (fpv.state === 'lock') locked += DT;
    }
    expect(fpv.state).toBe('dive');
    expect(locked).toBeGreaterThanOrEqual(FPV.windup - DT);
  });

  it('never locks on from off screen', () => {
    const { game, fpv } = fpvGame();
    const events = run(game, 300, idle, nowhere);
    expect(events.some((e) => e.type === 'enemyAttack')).toBe(false);
    expect(fpv.state).toBe('approach');
    expect(game.santa.health.current).toBe(game.santa.health.max);
  });

  it('goes down to one round during its lock, without exploding', () => {
    const { game, fpv } = fpvGame();
    runUntil(game, () => fpv.state === 'lock', 5);
    const events = run(game, Math.floor(FPV.windup / DT) - 1, { ...idle, aim: aimAt(game, fpv.pos), firing: true });
    expect(fpv.alive).toBe(false);
    expect(fpv.spent).toBe(false);
    expect(events.some((e) => e.type === 'explosion' && e.team === 'enemy')).toBe(false);
    expect(events.some((e) => e.type === 'enemyKilled' && e.enemyId === fpv.id)).toBe(true);
  });

  it('misses a Santa who dashes sideways as it dives, and blows harmlessly past him', () => {
    const { game, fpv } = fpvGame();
    runUntil(game, () => fpv.state === 'dive', 5);
    game.santa.wounds.undying = false;
    const sideways: PlayerControls = { ...idle, move: { x: 1, z: 0 }, dash: true };
    const events = [...run(game, 1, sideways), ...run(game, 60, { ...idle, move: { x: 1, z: 0 } })];
    expect(events.some((e) => e.type === 'explosion' && e.team === 'enemy')).toBe(true);
    expect(events.some((e) => e.type === 'santaHit')).toBe(false);
    expect(game.santa.alive).toBe(true);
  });

  it('blew itself up: it is gone, but no kill is counted for Santa', () => {
    const { game, fpv } = fpvGame();
    const events: GameEvent[] = [];
    runUntil(game, (step) => {
      events.push(...step);
      return fpv.spent;
    }, 5);
    expect(game.enemies).not.toContain(fpv);
    expect(events.some((e) => e.type === 'enemyKilled')).toBe(false);
  });
});

describe('shooting drones overhead', () => {
  it('brings down a bomb drone hovering right over Santa', () => {
    const game = arena();
    const drone = new Drone({ x: 0, z: 1 });
    drone.stun(10);
    game.addEnemy(drone);
    run(game, 60, { ...idle, aim: { x: 0, z: 1 }, firing: true });
    expect(drone.alive).toBe(false);
  });
});
