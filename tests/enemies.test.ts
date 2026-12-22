import { describe, expect, it } from 'vitest';
import { type Vec2, distance } from '../src/core/math';
import { DRONE, Drone } from '../src/entities/Drone';
import { makePresent } from '../src/entities/Projectile';
import { SANTA_TUNING } from '../src/entities/Santa';
import { SHIELD_OPERATOR, ShieldOperator } from '../src/entities/ShieldOperator';
import { TECH_SOLDIER, TechSoldier } from '../src/entities/TechSoldier';
import { WOUNDS } from '../src/entities/Wounds';
import type { GameEvent } from '../src/game/events';
import { BARK_GAP, Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { boxAt, hasLineOfSight } from '../src/world/collision';
import { type LevelGeometry, type Solid, perimeter } from '../src/world/geometry';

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
const UP_FACING = Math.PI; // facing -Z, toward Santa at the origin from +Z

/** A screen test the test can switch on and off. */
class Screen implements ScreenTest {
  constructor(public visible = true) {}
  isOnScreen(): boolean {
    return this.visible;
  }
}

function level(extra: Solid[] = []): LevelGeometry {
  return { width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: [...perimeter(40, 40), ...extra] };
}

function wallAt(cx: number, cz: number, width: number, depth: number): Solid {
  return { box: boxAt(cx, cz, width, depth), height: 2, color: 0, style: 'wall' };
}

function run(game: Game, steps: number, screen: ScreenTest, controls: PlayerControls = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, screen);
    events.push(...game.drainEvents());
  }
  return events;
}

/** Steps until `done` is true (or fails after `limit` steps), collecting events. */
function runUntil(game: Game, screen: ScreenTest, done: () => boolean, limit = 600): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < limit && !done(); i++) events.push(...run(game, 1, screen));
  if (!done()) throw new Error('condition never became true');
  return events;
}

const ofType = <T extends GameEvent['type']>(events: GameEvent[], type: T) =>
  events.filter((e): e is Extract<GameEvent, { type: T }> => e.type === type);

function soldierGame(spawn: Vec2, walls: Solid[] = []): { game: Game; soldier: TechSoldier } {
  const game = new Game(level(walls));
  const soldier = new TechSoldier(spawn, UP_FACING);
  game.addEnemy(soldier);
  return { game, soldier };
}

describe('Tech Soldier', () => {
  it('stays idle while Santa is out of sight, and alerts once it sees him', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 8 }, [wallAt(0, 4, 6, 1)]);
    run(game, 120, new Screen());
    expect(soldier.state).toBe('idle');

    const open = soldierGame({ x: 0, z: 8 });
    run(open.game, 2, new Screen());
    expect(open.soldier.alerted).toBe(true);
    expect(open.soldier.state).not.toBe('idle');
  });

  it('never winds up or fires while off screen', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 8 });
    const states = new Set<string>();
    const events: GameEvent[] = [];
    for (let i = 0; i < 600; i++) {
      events.push(...run(game, 1, new Screen(false)));
      states.add(soldier.state);
    }
    expect(soldier.alerted).toBe(true);
    expect(states.has('windup')).toBe(false);
    expect(states.has('burst')).toBe(false);
    expect(ofType(events, 'enemyAttack')).toHaveLength(0);
    expect(game.projectiles).toHaveLength(0);
  });

  it('shows its laser for the whole windup, then fires a three-round burst along the locked aim', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 8 });
    const screen = new Screen();
    const windupEvents = runUntil(game, screen, () => soldier.state === 'windup');
    expect(ofType(windupEvents, 'enemyAttack').map((e) => e.phase)).toEqual(['windup']);
    // The laser ends on Santa's body, not on the wall behind him.
    expect(distance(soldier.laserEnd, game.santa.pos)).toBeCloseTo(SANTA_TUNING.radius, 2);

    let windupSteps = 0;
    const events = runUntil(game, screen, () => {
      if (soldier.state === 'windup') windupSteps++;
      return soldier.state === 'cooldown';
    });
    expect(windupSteps * DT).toBeCloseTo(TECH_SOLDIER.windup, 1);
    const strikes = ofType(events, 'enemyAttack').filter((e) => e.phase === 'strike');
    expect(strikes).toHaveLength(TECH_SOLDIER.burstCount);
    const firstWindupBullet = game.projectiles[0];
    expect(firstWindupBullet?.team).toBe('enemy');
    expect(firstWindupBullet?.vel.z).toBeLessThan(0);
  });

  it('cancels its windup when it leaves the screen', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 8 });
    const screen = new Screen();
    runUntil(game, screen, () => soldier.state === 'windup');
    screen.visible = false;
    const events = run(game, 120, screen);
    expect(soldier.state).not.toBe('windup');
    expect(ofType(events, 'enemyAttack')).toHaveLength(0);
    expect(game.projectiles).toHaveLength(0);
  });

  it('is interrupted by a stun', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 8 });
    const screen = new Screen();
    runUntil(game, screen, () => soldier.state === 'windup');
    soldier.stun(1);
    expect(soldier.state).toBe('cooldown');
    run(game, 55, screen);
    expect(game.projectiles).toHaveLength(0);
  });

  it('alerts when hit, and its shout alerts allies in range', () => {
    // A wall hides Santa from everyone.
    const walls = [wallAt(0, 4, 30, 1)];
    const game = new Game(level(walls));
    const hit = new TechSoldier({ x: 0, z: 8 });
    const near = new TechSoldier({ x: 5, z: 9 });
    const far = new TechSoldier({ x: -12, z: 14 });
    [hit, near, far].forEach((s) => game.addEnemy(s));
    run(game, 10, new Screen());
    expect([hit.alerted, near.alerted, far.alerted]).toEqual([false, false, false]);

    game.hitEnemy(hit, { kind: 'present', damage: 1, from: { x: 0, z: 0 } });
    run(game, 2, new Screen());
    expect([hit.alerted, near.alerted, far.alerted]).toEqual([true, true, false]);
  });

  it('walks around a wall to reach Santa', () => {
    const { game, soldier } = soldierGame({ x: 0, z: 10 }, [wallAt(0, 5, 12, 1)]);
    soldier.alert();
    runUntil(game, new Screen(false), () => hasLineOfSight(soldier.pos, game.santa.pos, game.solids), 900);
    expect(soldier.pos.z).toBeLessThan(10);
  });
});

describe('Shield Operator', () => {
  const covers = (op: ShieldOperator, from: Vec2) => op.receiveHit({ kind: 'present', damage: 10, from });

  it('blocks presents and explosions from the front arc only', () => {
    const op = new ShieldOperator({ x: 0, z: 5 }, UP_FACING);
    expect(covers(op, { x: 0, z: 4 })).toEqual({ dealt: 0, blocked: true });
    expect(op.receiveHit({ kind: 'explosion', damage: 9, from: { x: 0.5, z: 3.5 } }).blocked).toBe(true);
    // 60° off the facing is still inside the 70° half-arc.
    expect(covers(op, { x: Math.sin(Math.PI / 3), z: 5 - Math.cos(Math.PI / 3) }).blocked).toBe(true);
    expect(op.health.current).toBe(WOUNDS.maxBlood);

    expect(covers(op, { x: 1.5, z: 5 }).dealt).toBe(10); // side, 90°
    expect(covers(op, { x: 0, z: 6 }).dealt).toBe(10); // behind
    expect(op.receiveHit({ kind: 'hook', damage: 6, from: { x: 0, z: 4 } }).dealt).toBe(6); // the hook goes around
  });

  it('takes full damage from the front once the shield is broken', () => {
    const op = new ShieldOperator({ x: 0, z: 5 }, UP_FACING);
    op.breakShield();
    expect(op.shielded).toBe(false);
    expect(covers(op, { x: 0, z: 4 }).dealt).toBe(10);
  });

  it('a present thrown at its shield does nothing', () => {
    const game = new Game(level());
    const op = new ShieldOperator({ x: 0, z: 5 }, UP_FACING);
    game.addEnemy(op);
    game.projectiles.push(makePresent({ x: 0, z: 1 }, { x: 0, z: 1 }));
    const events = run(game, 30, new Screen(false));
    expect(ofType(events, 'enemyHit').every((e) => e.blocked)).toBe(true);
    expect(ofType(events, 'explosion')).toHaveLength(1);
    expect(op.health.current).toBe(WOUNDS.maxBlood);
  });

  it('the candy-cane hook breaks the shield and reports it straight away', () => {
    const game = new Game(level());
    const op = new ShieldOperator({ x: 0, z: 6 }, UP_FACING);
    game.addEnemy(op);
    const events = [
      ...run(game, 1, new Screen(), { ...idle, aim: { x: 0, z: 1 }, hook: true }),
      ...run(game, 30, new Screen()),
    ];
    expect(op.shielded).toBe(false);
    expect(op.stunned).toBe(true);
    expect(ofType(events, 'shieldBroken')).toHaveLength(1);
  });

  it('only winds up a shove on screen; the shove hurts and knocks Santa back', () => {
    const game = new Game(level());
    const op = new ShieldOperator({ x: 0, z: 2 }, UP_FACING);
    game.addEnemy(op);
    const screen = new Screen(false);
    const hidden = run(game, 120, screen);
    expect(ofType(hidden, 'enemyAttack')).toHaveLength(0);
    expect(op.state).toBe('advance');

    screen.visible = true;
    const events = runUntil(game, screen, () => op.state === 'recover');
    expect(ofType(events, 'enemyAttack').map((e) => e.phase)).toEqual(['windup', 'strike']);
    expect(game.santa.health.current).toBe(SANTA_TUNING.maxHealth - SHIELD_OPERATOR.shoveDamage);
    const before = game.santa.pos.z;
    run(game, 10, screen);
    expect(game.santa.pos.z).toBeLessThan(before - 0.5);
  });

  it('turns slowly, so Santa can get behind it', () => {
    const op = new ShieldOperator({ x: 0, z: 5 }, 0); // facing +Z, away from Santa
    const game = new Game(level());
    game.addEnemy(op);
    op.alert();
    run(game, 30, new Screen(false)); // half a second
    expect(Math.abs(op.facing)).toBeLessThanOrEqual(SHIELD_OPERATOR.turnRate * 0.5 + 1e-9);
  });
});

describe('Drone', () => {
  function droneGame(spawn: Vec2 = { x: 0, z: 6 }, walls: Solid[] = []): { game: Game; drone: Drone } {
    const game = new Game(level(walls));
    const drone = new Drone(spawn);
    game.addEnemy(drone);
    return { game, drone };
  }

  it('only marks a blast while on screen', () => {
    const { game } = droneGame();
    const screen = new Screen(false);
    const hidden = run(game, 300, screen);
    expect(game.blasts).toHaveLength(0);
    expect(ofType(hidden, 'enemyAttack')).toHaveLength(0);

    screen.visible = true;
    const events = runUntil(game, screen, () => game.blasts.length > 0);
    const strike = ofType(events, 'enemyAttack')[0];
    expect(strike?.phase).toBe('strike');
    expect(game.blasts[0]?.pos).toEqual(game.santa.pos);
  });

  it('flies over walls', () => {
    const { game, drone } = droneGame({ x: 0, z: 8 }, [wallAt(0, 4, 30, 1)]);
    runUntil(game, new Screen(), () => game.blasts.length > 0);
    expect(drone.pos.z).toBeLessThan(DRONE.dropRange + 0.01);
  });

  it('its blast goes off after the fuse and kills a Santa who stayed at its center', () => {
    const { game } = droneGame();
    const screen = new Screen();
    runUntil(game, screen, () => game.blasts.length > 0);
    const events = run(game, Math.ceil(DRONE.blastFuse / DT) + 1, screen);
    expect(ofType(events, 'explosion')).toHaveLength(1);
    expect(game.santa.alive).toBe(false);
    expect(game.santa.wounds.cause).toBe('blast');
    expect(game.blasts).toHaveLength(0);
  });

  it('a blast still lands after the drone is shot down', () => {
    const { game, drone } = droneGame();
    const screen = new Screen();
    runUntil(game, screen, () => game.blasts.length > 0);
    game.hitEnemy(drone, { kind: 'present', damage: 999, from: drone.pos });
    const events = run(game, Math.ceil(DRONE.blastFuse / DT) + 1, screen);
    expect(ofType(events, 'explosion')).toHaveLength(1);
  });

  it('dashing out of the ring avoids the blast', () => {
    const { game } = droneGame();
    const screen = new Screen();
    runUntil(game, screen, () => game.blasts.length > 0);
    run(game, 1, screen, { ...idle, move: { x: 1, z: 0 }, dash: true });
    run(game, 40, screen, { ...idle, move: { x: 1, z: 0 } });
    run(game, Math.ceil(DRONE.blastFuse / DT), screen);
    expect(game.santa.health.current).toBe(SANTA_TUNING.maxHealth);
  });

  it('Silent Night clears blasts that have not gone off', () => {
    const { game } = droneGame();
    const screen = new Screen();
    runUntil(game, screen, () => game.blasts.length > 0);
    game.spirit.add(1000);
    run(game, 1, screen, { ...idle, special: true });
    expect(game.blasts).toHaveLength(0);
  });

  it('does not bump into Santa', () => {
    const { game, drone } = droneGame({ x: 0, z: 0.2 });
    run(game, 1, new Screen(false));
    expect(game.santa.pos).toEqual({ x: 0, z: 0 });
    expect(drone.flying).toBe(true);
  });
});

describe('barks', () => {
  it('only one enemy speaks at a time, and only on screen', () => {
    const game = new Game(level());
    game.addEnemy(new TechSoldier({ x: 0, z: 6 }, UP_FACING));
    game.addEnemy(new TechSoldier({ x: 3, z: 6 }, UP_FACING));
    const hidden = run(game, 30, new Screen(false));
    expect(ofType(hidden, 'bark')).toHaveLength(0);

    const other = new Game(level());
    other.addEnemy(new TechSoldier({ x: 0, z: 6 }, UP_FACING));
    other.addEnemy(new TechSoldier({ x: 3, z: 6 }, UP_FACING));
    const shown = run(other, Math.floor(BARK_GAP / DT) - 5, new Screen());
    expect(ofType(shown, 'bark')).toHaveLength(1);
  });
});
