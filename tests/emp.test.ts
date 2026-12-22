import { describe, expect, it } from 'vitest';
import { type Vec2, angleOf, angleDifference, sub } from '../src/core/math';
import { EMP_CANISTER, EmpCanister, JAMMER, JammerPylon, RELAY, Relay } from '../src/entities/devices';
import { Drone } from '../src/entities/Drone';
import { makePresent } from '../src/entities/Projectile';
import { STARTING_RIFLE as RIFLE } from '../src/entities/weapon';
import { ShieldOperator } from '../src/entities/ShieldOperator';
import { TECH_SOLDIER, TechSoldier } from '../src/entities/TechSoldier';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { EMP, EmpPulse } from '../src/systems/Emp';
import { type LevelGeometry, perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const idle: PlayerControls = {
  move: { x: 0, z: 0 },
  aim: null,
  dash: false,
  firing: false,
  throwPresent: false,
  reload: false,
  hook: false,
  special: false,
  interact: false,
};
const onScreen: ScreenTest = { isOnScreen: () => true };
const offScreen: ScreenTest = { isOnScreen: () => false };

function level(): LevelGeometry {
  return { width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: perimeter(40, 40) };
}

function run(game: Game, steps: number, screen: ScreenTest = onScreen, controls: PlayerControls = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, screen);
    events.push(...game.drainEvents());
  }
  return events;
}

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

/** Steps until the pulse has fully spread. */
const PULSE_STEPS = Math.ceil(EMP.expandTime / DT) + 1;

/** The most sideways recoil held fire can stack up: each shot adds up to the side kick, and it settles between shots. */
function mostSideKick(): number {
  return RIFLE.recoilSide / (1 - Math.exp(-RIFLE.recoilRecovery * RIFLE.interval));
}

describe('EMP pulse', () => {
  it('spreads over its expand time and touches each body once', () => {
    const pulse = new EmpPulse({ x: 0, z: 0 }, 6);
    const body = {};
    expect(pulse.touches(body, { x: 4, z: 0 }, 0.5)).toBe(false);
    pulse.age = EMP.expandTime / 2; // reach 3
    expect(pulse.touches(body, { x: 4, z: 0 }, 0.5)).toBe(false);
    pulse.age = EMP.expandTime;
    expect(pulse.touches(body, { x: 4, z: 0 }, 0.5)).toBe(true);
    expect(pulse.touches(body, { x: 4, z: 0 }, 0.5)).toBe(false);
    expect(pulse.touches({}, { x: 7, z: 0 }, 0.5)).toBe(false);
    expect(pulse.done).toBe(true);
  });

  it('scrambles Santa inside it, friend or foe, and the status wears off', () => {
    const game = new Game(level());
    game.emitPulse({ x: 2, z: 0 }, 5, 'empCanister');
    const events = run(game, PULSE_STEPS);
    expect(ofType(events, 'santaScrambled')).toHaveLength(1);
    expect(game.santa.scrambled).toBe(true);
    run(game, Math.ceil(EMP.scrambleTime / DT));
    expect(game.santa.scrambled).toBe(false);
  });

  it('leaves things outside its radius alone', () => {
    const game = new Game(level());
    const drone = new Drone({ x: 10, z: 10 });
    game.addEnemy(drone);
    game.emitPulse({ x: 0, z: 6 }, 3, 'jammer');
    run(game, PULSE_STEPS, offScreen);
    expect(game.santa.scrambled).toBe(false);
    expect(drone.alive).toBe(true);
  });
});

describe('scrambled effects', () => {
  it('a scrambled rifle sprays, and some rounds jam', () => {
    const aim: Vec2 = { x: 0, z: 1 };
    const game = new Game(level());
    game.santa.scramble(100);
    const events = run(game, 600, offScreen, { ...idle, aim, firing: true });
    const fired = ofType(events, 'shotFired').length;
    const jammed = ofType(events, 'roundJammed').length;
    expect(fired + jammed).toBeGreaterThan(50);
    expect(jammed / (fired + jammed)).toBeGreaterThan(0.15);
    expect(jammed / (fired + jammed)).toBeLessThan(0.45);

    // Fire a few more and look at the directions of the rounds in flight.
    const spray = new Game(level());
    spray.santa.scramble(100);
    run(spray, 40, offScreen, { ...idle, aim, firing: true });
    const errors = spray.projectiles.map((p) => Math.abs(angleDifference(angleOf(aim), angleOf(p.vel))));
    expect(errors.length).toBeGreaterThan(2);
    expect(Math.max(...errors)).toBeGreaterThan(0.05);
    expect(Math.max(...errors)).toBeLessThanOrEqual(EMP.santaSpread + 1e-9);
  });

  it('scrambled presents fizzle too', () => {
    const game = new Game(level());
    game.santa.scramble(100);
    const events = run(game, 3600, offScreen, { ...idle, aim: { x: 0, z: 1 }, throwPresent: true });
    const thrown = ofType(events, 'presentFired').length;
    const fizzled = ofType(events, 'presentFizzled').length;
    expect(thrown + fizzled).toBeGreaterThan(30);
    expect(fizzled).toBeGreaterThan(3);
    expect(thrown).toBeGreaterThan(15);
  });

  it('unscrambled weapons never misfire: presents fly dead straight, rounds within the rifle\'s spread and recoil', () => {
    const game = new Game(level());
    const events = run(game, 120, offScreen, { ...idle, aim: { x: 0, z: 1 }, firing: true, throwPresent: true });
    expect(ofType(events, 'roundJammed')).toHaveLength(0);
    expect(ofType(events, 'presentFizzled')).toHaveLength(0);
    for (const p of game.projectiles) {
      const allowed = p.kind === 'present' ? 0 : RIFLE.hipSpread + mostSideKick() + 1e-9;
      expect(Math.abs(Math.atan2(p.vel.x, p.vel.z))).toBeLessThanOrEqual(allowed);
    }
  });

  it('drones drop out of the sky', () => {
    const game = new Game(level());
    const drone = new Drone({ x: 0, z: 5 });
    game.addEnemy(drone);
    game.emitPulse({ x: 0, z: 5 }, 3, 'empCanister');
    const events = run(game, PULSE_STEPS, offScreen);
    expect(drone.alive).toBe(false);
    expect(ofType(events, 'enemyKilled').map((e) => e.enemyType)).toEqual(['drone']);
  });

  it('shields fail, without hurting the operator', () => {
    const game = new Game(level());
    const op = new ShieldOperator({ x: 0, z: 8 }, Math.PI);
    game.addEnemy(op);
    game.emitPulse({ x: 0, z: 6 }, 4, 'jammer');
    const events = run(game, PULSE_STEPS, offScreen);
    expect(op.shielded).toBe(false);
    expect(op.health.current).toBe(op.health.max);
    expect(ofType(events, 'shieldBroken')).toHaveLength(1);
  });

  it('laser sights wobble and bursts go wide', () => {
    const game = new Game(level());
    const soldier = new TechSoldier({ x: 0, z: 8 }, Math.PI);
    game.addEnemy(soldier);
    soldier.scramble(100);
    const errors: number[] = [];
    for (let i = 0; i < 240 && game.projectiles.length < TECH_SOLDIER.burstCount; i++) {
      run(game, 1);
      if (soldier.state !== 'windup') continue;
      const toSanta = angleOf(sub(game.santa.pos, soldier.pos));
      errors.push(Math.abs(angleDifference(toSanta, angleOf(soldier.aim))));
    }
    expect(errors.length).toBeGreaterThan(20);
    expect(Math.max(...errors)).toBeGreaterThan(0.2);

    const calm = new Game(level());
    const steady = new TechSoldier({ x: 0, z: 8 }, Math.PI);
    calm.addEnemy(steady);
    for (let i = 0; i < 120; i++) {
      run(calm, 1);
      if (steady.state === 'windup' && !steady.aimLocked) {
        const toSanta = angleOf(sub(calm.santa.pos, steady.pos));
        expect(Math.abs(angleDifference(toSanta, angleOf(steady.aim)))).toBeLessThan(1e-9);
      }
    }
  });
});

describe('EMP devices', () => {
  it('shooting a canister sets off a pulse, and nearby canisters chain', () => {
    const game = new Game(level());
    const first = new EmpCanister({ x: 0, z: 4 });
    const second = new EmpCanister({ x: 3, z: 6 });
    const far = new EmpCanister({ x: 0, z: 15 });
    [first, second, far].forEach((c) => game.addDevice(c));
    game.projectiles.push(makePresent({ x: 0, z: 1 }, { x: 0, z: 1 }));
    const events = run(game, 60, offScreen);
    const pulses = ofType(events, 'empPulse');
    expect(pulses.map((p) => p.pos)).toEqual([first.pos, second.pos]);
    expect(pulses[0]?.radius).toBe(EMP_CANISTER.pulseRadius);
    expect(game.devices).toEqual([far]);
  });

  it('Santa sabotages a relay in reach; it overloads into a big pulse', () => {
    const game = new Game(level());
    const relay = new Relay({ x: 5, z: 0 });
    game.addDevice(relay);
    expect(game.interactTarget()).toBeNull();
    run(game, 1, offScreen, { ...idle, interact: true });
    expect(relay.state).toBe('active');

    const near = new Game(level());
    const nearRelay = new Relay({ x: 1.5, z: 0 });
    near.addDevice(nearRelay);
    expect(near.interactTarget()).toBe(nearRelay);
    const events = run(near, 1, offScreen, { ...idle, interact: true });
    expect(ofType(events, 'relaySabotaged')).toHaveLength(1);
    expect(nearRelay.state).toBe('overloading');
    const later = run(near, Math.ceil(RELAY.overload / DT) + 1, offScreen);
    expect(ofType(later, 'empPulse').map((e) => e.radius)).toEqual([RELAY.pulseRadius]);
    expect(nearRelay.state).toBe('sabotaged');
    expect(near.interactTarget()).toBeNull();
  });

  it('a jammer pylon pulses on its timer after a telegraph, only while on screen', () => {
    const hidden = new Game(level());
    hidden.addDevice(new JammerPylon({ x: 4, z: 4 }, 1));
    expect(ofType(run(hidden, 600, offScreen), 'empPulse')).toHaveLength(0);

    const game = new Game(level());
    const jammer = new JammerPylon({ x: 4, z: 4 }, 1);
    game.addDevice(jammer);
    let charging = 0;
    const events: GameEvent[] = [];
    // Two full cycles plus half a second of slack (a third charge would not start for another period).
    for (let i = 0; i < Math.ceil((1 + JAMMER.telegraph + JAMMER.period + JAMMER.telegraph + 0.5) / DT); i++) {
      events.push(...run(game, 1));
      if (jammer.charge > 0) charging++;
    }
    expect(ofType(events, 'empPulse')).toHaveLength(2);
    expect(charging * DT).toBeCloseTo(JAMMER.telegraph * 2, 1);
  });

  it('a jammer can be shot down', () => {
    const game = new Game(level());
    const jammer = new JammerPylon({ x: 0, z: 5 }, 100);
    game.addDevice(jammer);
    const events = run(game, 300, offScreen, { ...idle, aim: { x: 0, z: 1 }, firing: true });
    expect(ofType(events, 'deviceDestroyed').map((e) => e.kind)).toEqual(['jammer']);
    expect(ofType(events, 'empPulse')).toHaveLength(0);
    expect(game.devices).toHaveLength(0);
  });

  it('Santa cannot walk through a device', () => {
    const game = new Game(level());
    game.addDevice(new JammerPylon({ x: 0, z: 2 }, 100));
    run(game, 120, offScreen, { ...idle, move: { x: 0, z: 1 } });
    expect(game.santa.pos.z).toBeLessThanOrEqual(2 - JAMMER.radius - game.santa.radius + 1e-6);
  });
});
