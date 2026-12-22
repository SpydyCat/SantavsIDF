import { describe, expect, it } from 'vitest';
import { type Vec2, distance } from '../src/core/math';
import { IRON_DOME } from '../src/content/bosses/ironDome';
import { CALIBERS } from '../src/entities/ballistics';
import { DOME, DomeCore } from '../src/entities/DomeCore';
import type { Enemy } from '../src/entities/Enemy';
import { InterceptorDrone } from '../src/entities/InterceptorDrone';
import { LAUNCHER, LauncherBattery } from '../src/entities/LauncherBattery';
import { makePresent, makeRound } from '../src/entities/Projectile';
import { RADAR_TRUCK, RadarTruck } from '../src/entities/RadarTruck';
import { STARTING_RIFLE as RIFLE } from '../src/entities/weapon';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { ABSORB_SPIRIT, CRACK_DELAY, IronDomeRunner, LAUNCH_COST, PHASE_BEAT } from '../src/game/IronDomeRunner';
import { GAME_OVER_DELAY, type PlayEvent } from '../src/game/Mission';
import { perimeter, wall } from '../src/world/geometry';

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

/** An empty 40 × 40 room with Santa at `spawn`. */
function room(spawn: Vec2 = { x: 0, z: 15 }, extra = [] as ReturnType<typeof wall>[]): Game {
  return new Game({ width: 40, depth: 40, groundColor: 0, solids: [...perimeter(40, 40), ...extra], spawn });
}

function step(game: Game, steps: number, screen: ScreenTest = onScreen, controls = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, screen);
    events.push(...game.drainEvents());
  }
  return events;
}

const count = (events: readonly { type: string }[], type: string) => events.filter((e) => e.type === type).length;

/** A present flying straight at `target` from `from`. */
function shoot(game: Game, from: Vec2, target: Vec2): void {
  const d = distance(from, target);
  game.projectiles.push(makePresent(from, { x: (target.x - from.x) / d, z: (target.z - from.z) / d }));
}

function kill(game: Game, enemy: Enemy): void {
  game.hitEnemy(enemy, { kind: 'present', damage: 10_000, from: enemy.pos });
}

describe('launcher battery: interception', () => {
  function battery(game: Game, at: Vec2 = { x: 0, z: 0 }): LauncherBattery {
    // A long first salvo keeps the missiles out of these tests.
    const b = new LauncherBattery(at, 0, 1000);
    game.addEnemy(b);
    return b;
  }

  it('shoots a present out of the air inside its coverage ring: no explosion, no damage', () => {
    const game = room();
    const b = battery(game);
    shoot(game, { x: 0, z: 8.5 }, b.pos);
    const events = step(game, 40);
    expect(count(events, 'interceptorLaunched')).toBe(1);
    expect(count(events, 'presentIntercepted')).toBe(1);
    expect(count(events, 'explosion')).toBe(0);
    expect(b.health.current).toBe(LAUNCHER.health);
  });

  it('cannot touch a present fired from inside its minimum range', () => {
    const game = room();
    const b = battery(game);
    shoot(game, { x: 0, z: LAUNCHER.minRange - 0.5 }, b.pos);
    const events = step(game, 30);
    expect(count(events, 'interceptorLaunched')).toBe(0);
    expect(b.health.current).toBeLessThan(LAUNCHER.health);
  });

  it('never targets rifle rounds, and its armor lets only a fifth of their damage through', () => {
    const game = room();
    const b = battery(game);
    game.projectiles.push(makeRound({ x: 0, z: 8.5 }, { x: 0, z: -1 }, 0));
    const events = step(game, 30);
    expect(count(events, 'interceptorLaunched')).toBe(0);
    expect(events.find((e) => e.type === 'enemyHit')).toMatchObject({ blocked: true });
    expect(b.health.current).toBeCloseTo(LAUNCHER.health - CALIBERS[RIFLE.caliber].damage * (1 - LAUNCHER.armor), 9);
    expect(b.flashTimer).toBe(0);
    expect(b.receiveHit({ kind: 'explosion', damage: 40, from: b.pos })).toEqual({ dealt: 40, blocked: false });
    expect(b.flashTimer).toBeGreaterThan(0);
  });

  it('ignores presents outside its coverage', () => {
    const game = room();
    battery(game);
    shoot(game, { x: -15, z: 12 }, { x: 15, z: 12 });
    expect(count(step(game, 20), 'interceptorLaunched')).toBe(0);
  });

  it('runs dry after a full magazine and reloads one interceptor at a time', () => {
    const game = room();
    const b = battery(game);
    // Eight presents hanging still in a ring around the battery, all in coverage at once.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      shoot(game, { x: 6 * Math.sin(a), z: 6 * Math.cos(a) }, b.pos);
      game.projectiles.at(-1)!.vel = { x: 0, z: 0 };
    }
    const burst = step(game, Math.ceil((LAUNCHER.launchInterval * LAUNCHER.magazine) / DT) + 3);
    expect(count(burst, 'interceptorLaunched')).toBe(LAUNCHER.magazine);
    expect(b.magazine).toBe(0);
    // The rest burn out unchased; then the magazine refills one round per reload.
    step(game, 60);
    const refilled = b.magazine;
    expect(refilled).toBeGreaterThanOrEqual(1);
    step(game, Math.ceil(LAUNCHER.reload / DT) + 1);
    expect(b.magazine).toBe(refilled + 1);
  });

  it('never sends two interceptors after one present, even from two batteries', () => {
    const game = room();
    battery(game, { x: -3, z: 0 });
    battery(game, { x: 3, z: 0 });
    shoot(game, { x: 0, z: 8 }, { x: 0, z: 0 });
    expect(count(step(game, 30), 'interceptorLaunched')).toBe(1);
  });

  it('does nothing while scrambled or off screen', () => {
    const game = room();
    const b = battery(game);
    b.scramble(5);
    shoot(game, { x: 0, z: 8 }, b.pos);
    expect(count(step(game, 30), 'interceptorLaunched')).toBe(0);
    const unseen = room();
    const hidden = battery(unseen);
    shoot(unseen, { x: 0, z: 8 }, hidden.pos);
    expect(count(step(unseen, 30, offScreen), 'interceptorLaunched')).toBe(0);
  });

  it('shrugs off the hook stun but not Silent Night', () => {
    const b = new LauncherBattery({ x: 0, z: 0 }, 0, 1);
    expect(b.resistsHookStun).toBe(true);
    b.stun(4);
    expect(b.stunned).toBe(true);
  });
});

describe('launcher battery: missile salvos', () => {
  it('winds up on screen, then lands telegraphed missiles around Santa', () => {
    const game = room({ x: 0, z: 10 });
    game.addEnemy(new LauncherBattery({ x: 0, z: 0 }, 0, 0.5));
    const events = step(game, Math.ceil((0.5 + LAUNCHER.windup + LAUNCHER.salvoSpacing * 2) / DT) + 6);
    const attacks = events.filter((e) => e.type === 'enemyAttack');
    expect(attacks[0]).toMatchObject({ phase: 'windup' });
    expect(attacks.filter((e) => e.type === 'enemyAttack' && e.phase === 'strike')).toHaveLength(LAUNCHER.salvoSize);
    expect(count(events, 'missileLaunched')).toBe(LAUNCHER.salvoSize);
    expect(game.blasts.every((b) => b.kind === 'missile' && distance(b.pos, game.santa.pos) <= LAUNCHER.spread + 0.01)).toBe(true);
  });

  it('never starts a salvo off screen', () => {
    const game = room({ x: 0, z: 10 });
    game.addEnemy(new LauncherBattery({ x: 0, z: 0 }, 0, 0.5));
    const events = step(game, 600, offScreen);
    expect(count(events, 'enemyAttack')).toBe(0);
    expect(game.blasts).toHaveLength(0);
  });
});

describe('radar truck', () => {
  const route: Vec2[] = [
    { x: -10, z: 0 },
    { x: 10, z: 0 },
  ];

  it('drives its loop', () => {
    const game = room({ x: 0, z: 18 });
    const truck = new RadarTruck(route, { x: 0, z: -15 });
    game.addEnemy(truck);
    step(game, 60, offScreen);
    expect(truck.pos.x).toBeCloseTo(-10 + RADAR_TRUCK.speed, 1);
  });

  it('locks on after holding Santa in its cone, then strikes and launches a drone', () => {
    const game = room({ x: -10, z: 8 });
    const truck = new RadarTruck(route, { x: 0, z: -15 });
    truck.radarAngle = 0; // pointing +Z, straight at Santa
    game.addEnemy(truck);
    // Santa keeps pace with the truck so he stays in the frozen cone.
    const follow: PlayerControls = { ...idle, move: { x: RADAR_TRUCK.speed / 6.5, z: 0 } };
    const events = step(game, Math.ceil(RADAR_TRUCK.lockTime / DT) + 3, onScreen, follow);
    expect(count(events, 'radarLock')).toBe(1);
    expect(truck.state).toBe('tracking');
    expect(game.blasts.some((b) => b.kind === 'missile')).toBe(true);
    expect(game.enemies.filter((e) => e instanceof InterceptorDrone)).toHaveLength(1);
  });

  it('cannot see Santa behind cover', () => {
    const game = room({ x: -10, z: 8 }, [wall(-10, 4, 6, 1)]);
    const truck = new RadarTruck(route, { x: 0, z: -15 });
    truck.radarAngle = 0;
    game.addEnemy(truck);
    expect(count(step(game, 60), 'radarLock')).toBe(0);
  });

  it('stops and goes blind while scrambled', () => {
    const game = room({ x: -10, z: 8 });
    const truck = new RadarTruck(route, { x: 0, z: -15 });
    truck.radarAngle = 0;
    game.addEnemy(truck);
    truck.scramble(3);
    const events = step(game, 120);
    expect(truck.pos).toEqual(route[0]);
    expect(truck.radarOn).toBe(false);
    expect(count(events, 'radarLock')).toBe(0);
  });

  it('launches at most three drones', () => {
    const game = room({ x: -10, z: 8 });
    const truck = new RadarTruck(route, { x: 0, z: -15 });
    game.addEnemy(truck);
    // Santa never moves; the truck keeps driving and sweeping. Over a minute it locks on many times.
    for (let i = 0; i < 3600; i++) {
      game.step(DT, idle, onScreen);
      game.santa.health.heal(100);
    }
    expect(game.enemies.filter((e) => e instanceof InterceptorDrone).length).toBeLessThanOrEqual(RADAR_TRUCK.maxDrones);
  });
});

describe('interceptor drone', () => {
  it('hangs in the line of fire between Santa and the truck it guards', () => {
    const game = room({ x: 0, z: 15 });
    const truck = new RadarTruck([{ x: 0, z: 0 }], { x: 0, z: -15 });
    const drone = new InterceptorDrone({ x: 5, z: -5 }, truck);
    drone.alert();
    game.addEnemy(truck);
    game.addEnemy(drone);
    step(game, 240, offScreen);
    expect(Math.abs(drone.pos.x)).toBeLessThan(0.3);
    expect(drone.pos.z).toBeGreaterThan(truck.radius);
    expect(drone.pos.z).toBeLessThan(truck.radius + 2);
  });
});

describe('dome core', () => {
  function activeDome(santa: Vec2): { game: Game; core: DomeCore } {
    const game = room(santa);
    const core = new DomeCore({ x: 0, z: 0 });
    game.addEnemy(core);
    core.activate(0);
    game.barriers.push(core.shell);
    return { game, core };
  }

  it('takes no damage and only overloads from explosions it absorbs', () => {
    const { game, core } = activeDome({ x: 0, z: 15 });
    expect(game.hitEnemy(core, { kind: 'present', damage: 50, from: { x: 0, z: 3 } }).dealt).toBe(0);
    expect(core.alive).toBe(true);
    core.absorb();
    core.absorb();
    expect(core.overload).toBeCloseTo(DOME.overloadPerExplosion * 2, 9);
  });

  it('drains the overload once Santa lets up', () => {
    const { game, core } = activeDome({ x: 0, z: 15 });
    core.absorb();
    step(game, Math.ceil(DOME.drainDelay / DT), offScreen);
    expect(core.overload).toBeCloseTo(DOME.overloadPerExplosion, 9);
    step(game, 60, offScreen);
    expect(core.overload).toBeLessThan(DOME.overloadPerExplosion);
  });

  it('stops presents fired from outside the shell, away from the gap', () => {
    const { game, core } = activeDome({ x: 0, z: -15 });
    core.shell.gapAngle = 0; // gap faces +Z; Santa is north, at -Z
    shoot(game, { x: 0, z: -9 }, { x: 0, z: 0 });
    const events = step(game, 30, offScreen);
    const blast = events.find((e) => e.type === 'explosion');
    expect(blast && blast.type === 'explosion' && distance(blast.pos, { x: 0, z: 0 })).toBeGreaterThan(DOME.shellRadius);
  });

  it('keeps Santa out except through the gap', () => {
    const { game } = activeDome({ x: 0, z: -9 });
    const walkIn: PlayerControls = { ...idle, move: { x: 0, z: 1 } };
    step(game, 120, offScreen, walkIn);
    expect(distance(game.santa.pos, { x: 0, z: 0 })).toBeGreaterThanOrEqual(DOME.shellRadius + game.santa.radius - 1e-6);
  });

  const enemyBullets = (game: Game) => game.projectiles.filter((p) => p.team === 'enemy').length;
  const attacks = (events: GameEvent[]) => events.filter((e): e is Extract<GameEvent, { type: 'enemyAttack' }> => e.type === 'enemyAttack');

  it('fires bullet rings only on screen, each after a visible flare', () => {
    const { game, core } = activeDome({ x: 0, z: 4 });
    expect(count(step(game, 240, offScreen), 'enemyAttack')).toBe(0);
    let first: ReturnType<typeof attacks> = [];
    for (let i = 0; i < Math.ceil(DOME.ringInterval / DT) && first.length === 0; i++) first = attacks(step(game, 1));
    expect(first.map((e) => e.phase)).toEqual(['windup']);
    expect(enemyBullets(game)).toBe(0);
    expect(core.ringCharge).toBeGreaterThan(0);

    const flare = step(game, Math.ceil(DOME.ringWindup / DT));
    expect(attacks(flare).map((e) => e.phase)).toEqual(['strike']);
    expect(enemyBullets(game)).toBe(DOME.ringBullets);
    expect(core.ringCharge).toBe(0);
  });

  it('starts the flare again if the core leaves the screen during it', () => {
    const { game, core } = activeDome({ x: 0, z: 4 });
    let windup: ReturnType<typeof attacks> = [];
    for (let i = 0; i < Math.ceil(DOME.ringInterval / DT) && windup.length === 0; i++) windup = attacks(step(game, 1));
    step(game, 10);
    expect(core.ringCharge).toBeGreaterThan(0);
    step(game, 60, offScreen);
    expect(core.ringCharge).toBe(0);
    expect(enemyBullets(game)).toBe(0);
    // Back in view: a whole new flare before the ring.
    const back = attacks(step(game, Math.ceil(DOME.ringWindup / DT) - 2));
    expect(back.map((e) => e.phase)).toEqual(['windup']);
    expect(enemyBullets(game)).toBe(0);
    expect(attacks(step(game, 4)).map((e) => e.phase)).toEqual(['strike']);
  });
});

describe('IronDomeRunner', () => {
  function run(runner: IronDomeRunner, steps: number, screen: ScreenTest = offScreen): PlayEvent[] {
    const events: PlayEvent[] = [];
    for (let i = 0; i < steps; i++) {
      runner.update(DT, idle, screen);
      events.push(...runner.drainEvents());
    }
    return events;
  }
  const texts = (events: PlayEvent[]) => events.flatMap((e) => (e.type === 'announcement' ? [e.text] : []));
  /** Santa is down: wait for the game-over menu, then pick "Restart phase". */
  function retryAfterDeath(runner: IronDomeRunner): PlayEvent[] {
    const events = run(runner, Math.ceil(GAME_OVER_DELAY / DT) + 2);
    expect(runner.gameOver).toBe(true);
    runner.retry();
    return [...events, ...runner.drainEvents()];
  }
  // A couple of steps' slack: the phase falls on the step after the kill.
  const beat = Math.ceil(PHASE_BEAT / DT) + 3;

  function toPhase(runner: IronDomeRunner, phase: 2 | 3): void {
    for (const b of runner.batteries) kill(runner.game, b);
    run(runner, beat);
    if (phase === 2) return;
    if (runner.truck) kill(runner.game, runner.truck);
    run(runner, beat);
  }

  it('lets slip that presents beat the armor, the first time a rifle round bounces off it', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    run(runner, 1);
    const target = runner.batteries[0]!;
    const fireAtTarget = () => runner.game.projectiles.push(makeRound({ x: target.pos.x, z: target.pos.z + 3 }, { x: 0, z: -1 }, 0));
    fireAtTarget();
    expect(texts(run(runner, 20))).toEqual(IRON_DOME.lines.armorHint);
    fireAtTarget();
    expect(texts(run(runner, 20))).toEqual([]);
  });

  it('opens with the dome introducing itself, and phase 1 batteries in place', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    expect(texts(run(runner, 1))).toEqual(IRON_DOME.lines.start);
    expect(runner.phase).toBe(1);
    expect(runner.batteries).toHaveLength(IRON_DOME.batteries.length);
    expect(runner.phaseHealth).toBe(1);
  });

  it('moves through the phases with a beat in between', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    for (const b of runner.batteries) kill(runner.game, b);
    const toTwo = run(runner, 2);
    expect(toTwo).toContainEqual({ type: 'bossPhase', phase: 2 });
    expect(runner.truck).toBeNull();
    run(runner, beat);
    expect(runner.truck?.alive).toBe(true);
    expect(runner.game.devices.filter((d) => d.kind === 'empCanister')).toHaveLength(IRON_DOME.canisters.length);

    kill(runner.game, runner.truck!);
    expect(run(runner, 2)).toContainEqual({ type: 'bossPhase', phase: 3 });
    expect(runner.game.barriers).toHaveLength(0);
    run(runner, beat);
    expect(runner.core.state).toBe('active');
    expect(runner.game.barriers).toEqual([runner.core.shell]);
  });

  it('drops the drones out of the sky when the truck dies', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    toPhase(runner, 2);
    const drone = new InterceptorDrone({ x: 0, z: 0 }, runner.truck!);
    runner.game.addEnemy(drone);
    kill(runner.game, runner.truck!);
    run(runner, 2);
    expect(drone.alive).toBe(false);
  });

  it('counts only Santa explosions inside the shell toward the overload, and cracks at full', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    toPhase(runner, 3);
    const core = runner.core;
    runner.game.explode({ x: 0, z: 10 }, { radius: 1.5, damage: 9 }, 'santa');
    runner.game.explode({ x: 0, z: -2 }, { radius: 1.5, damage: 9 }, 'enemy');
    run(runner, 1);
    expect(core.overload).toBe(0);
    // Killing the earlier phases' parts in one blow filled the meter; empty it to see the absorb's share.
    runner.game.spirit.value = 0;
    runner.game.explode({ x: 2, z: -3 }, { radius: 1.5, damage: 9 }, 'santa');
    run(runner, 1);
    expect(core.overload).toBeCloseTo(DOME.overloadPerExplosion, 9);
    expect(runner.game.spirit.value).toBe(ABSORB_SPIRIT);

    const needed = Math.ceil(1 / DOME.overloadPerExplosion);
    for (let i = 0; i < needed; i++) runner.game.explode({ x: 2, z: -3 }, { radius: 1.5, damage: 9 }, 'santa');
    const cracked = run(runner, 2);
    expect(cracked).toContainEqual({ type: 'bossPhase', phase: 4 });
    expect(core.alive).toBe(false);
    expect(runner.game.barriers).toHaveLength(0);
    const ending = run(runner, Math.ceil(CRACK_DELAY / DT) + 1);
    expect(ending.at(-1)).toEqual({ type: 'levelComplete' });
    expect(runner.complete).toBe(true);
  });

  it('restarts the current phase after a death, keeping what was already destroyed', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    toPhase(runner, 2);
    runner.truck!.health.damage(200);
    runner.game.santa.health.damage(1000);
    retryAfterDeath(runner);
    expect(runner.deaths).toBe(1);
    expect(runner.phase).toBe(2);
    expect(runner.truck?.health.current).toBe(RADAR_TRUCK.health);
    expect(runner.game.enemies.some((e) => e.type === 'launcherBattery')).toBe(false);
    expect(runner.game.santa.pos).toEqual(IRON_DOME.start);
  });

  it('restarts phase 3 with the shell up and the overload back at zero', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    toPhase(runner, 3);
    runner.core.absorb();
    runner.game.santa.health.damage(1000);
    retryAfterDeath(runner);
    expect(runner.core.state).toBe('active');
    expect(runner.core.overload).toBe(0);
    expect(runner.game.barriers).toEqual([runner.core.shell]);
  });

  it('adds up what the dome spends, across attempts', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    const battery = runner.batteries[0]!;
    shoot(runner.game, { x: battery.pos.x, z: battery.pos.z + 8 }, battery.pos);
    run(runner, 30, onScreen);
    expect(runner.spend).toBeGreaterThanOrEqual(LAUNCH_COST);
    expect(runner.spend % LAUNCH_COST).toBe(0);
  });

  it('plays each of its lines once, and rotates its respawn lines', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    const lines: string[] = texts(run(runner, 1));
    for (let i = 0; i < 4; i++) {
      runner.game.santa.health.damage(1000);
      lines.push(...texts(retryAfterDeath(runner)));
    }
    const respawns = IRON_DOME.lines.respawn;
    expect(lines.filter((l) => IRON_DOME.lines.start.includes(l))).toHaveLength(IRON_DOME.lines.start.length);
    expect(lines.filter((l) => respawns.includes(l))).toEqual([...respawns, respawns[0]]);
  });

  it('cannot be retried once the dome has cracked', () => {
    const runner = new IronDomeRunner(IRON_DOME);
    toPhase(runner, 3);
    for (let i = 0; i < 60; i++) runner.core.absorb();
    run(runner, 1);
    expect(runner.canRetry).toBe(false);
    const game = runner.game;
    runner.retry();
    expect(runner.game).toBe(game);
    expect(runner.retries).toBe(0);
  });
});

describe('IRON_DOME data', () => {
  it('keeps the truck loop clear of cover and of the core', () => {
    const game = new Game(IRON_DOME.geometry);
    const route = IRON_DOME.truckRoute;
    for (let i = 0; i < route.length; i++) {
      const a = route[i]!;
      const b = route[(i + 1) % route.length]!;
      for (let t = 0; t <= 1; t += 0.02) {
        const p = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
        expect(distance(p, IRON_DOME.dome)).toBeGreaterThan(RADAR_TRUCK.radius + DOME.coreRadius);
        for (const box of game.solids) {
          const cx = Math.max(box.minX, Math.min(p.x, box.maxX));
          const cz = Math.max(box.minZ, Math.min(p.z, box.maxZ));
          expect(Math.hypot(p.x - cx, p.z - cz)).toBeGreaterThan(RADAR_TRUCK.radius);
        }
      }
    }
  });

  it('places every battery and canister on open ground, outside the shell for the canisters', () => {
    const game = new Game(IRON_DOME.geometry);
    const spots = [...IRON_DOME.batteries.map((b) => ({ at: b.at, r: LAUNCHER.radius })), ...IRON_DOME.canisters.map((at) => ({ at, r: 0.4 }))];
    for (const { at, r } of spots) {
      for (const box of game.solids) {
        const cx = Math.max(box.minX, Math.min(at.x, box.maxX));
        const cz = Math.max(box.minZ, Math.min(at.z, box.maxZ));
        expect(Math.hypot(at.x - cx, at.z - cz)).toBeGreaterThan(r);
      }
    }
    for (const at of IRON_DOME.canisters) expect(distance(at, IRON_DOME.dome)).toBeGreaterThan(DOME.shellRadius);
  });

  it('keeps every line short enough for the PA banner', () => {
    for (const lines of Object.values(IRON_DOME.lines)) for (const line of lines) expect(line.length).toBeLessThanOrEqual(120);
  });
});
