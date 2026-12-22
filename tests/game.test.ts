import { describe, expect, it } from 'vitest';
import type { Vec2 } from '../src/core/math';
import { CALIBERS } from '../src/entities/ballistics';
import { HOOK_TUNING } from '../src/entities/CandyCaneHook';
import { Enemy } from '../src/entities/Enemy';
import { cookies } from '../src/entities/Pickup';
import { PRESENT, makeBullet } from '../src/entities/Projectile';
import { STARTING_RIFLE as RIFLE } from '../src/entities/weapon';
import { SANTA_TUNING } from '../src/entities/Santa';
import { TrainingDummy } from '../src/entities/TrainingDummy';
import { WOUNDS } from '../src/entities/Wounds';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, SILENT_NIGHT_STUN, type ScreenTest } from '../src/game/Game';
import { SpiritMeter } from '../src/systems/SpiritMeter';
import { boxAt } from '../src/world/collision';
import { type LevelGeometry, perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const everywhere: ScreenTest = { isOnScreen: () => true };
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
const down: Vec2 = { x: 0, z: 1 };

/** A movable enemy that does nothing, for testing weapons on things that can be pushed and pulled. */
class Grunt extends Enemy {
  readonly type = 'techSoldier' as const;
  shieldBroken = false;
  constructor(spawn: Vec2, health: number | 'person' = 100) {
    super(spawn, 0.45, health);
  }
  override breakShield(): void {
    this.shieldBroken = true;
  }
  protected think(): void {}
}

function emptyLevel(extra: LevelGeometry['solids'] = []): LevelGeometry {
  return { width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: [...perimeter(40, 40), ...extra] };
}

function run(game: Game, steps: number, controls: PlayerControls = idle, screen = everywhere): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, screen);
    events.push(...game.drainEvents());
  }
  return events;
}

const count = (events: GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length;

describe('rifle', () => {
  const shoot: PlayerControls = { ...idle, aim: down, firing: true };

  it('a round hits a dummy for its damage and fills spirit, without exploding', () => {
    const game = new Game(emptyLevel());
    const dummy = new TrainingDummy({ x: 0, z: 5 });
    game.addEnemy(dummy);
    const events = [...run(game, 1, shoot), ...run(game, 30)];
    expect(count(events, 'shotFired')).toBe(1);
    const damage = CALIBERS[RIFLE.caliber].damage;
    expect(dummy.health.current).toBe(60 - damage);
    expect(count(events, 'explosion')).toBe(0);
    expect(game.spirit.value).toBeCloseTo(damage * SpiritMeter.PER_DAMAGE, 9);
  });

  it('fires ten rounds a second while the trigger is held', () => {
    const game = new Game(emptyLevel());
    expect(count(run(game, 60, shoot), 'shotFired')).toBe(10);
    expect(game.santa.rifle.rounds).toBe(RIFLE.magazine - 10);
  });

  it('reloads by itself after the last round, and fires again 1.5 s later', () => {
    const game = new Game(emptyLevel());
    const shots: number[] = [];
    const reloads: { started: number[]; finished: number[] } = { started: [], finished: [] };
    for (let step = 0; step < 300; step++) {
      for (const e of run(game, 1, shoot)) {
        if (e.type === 'shotFired') shots.push(step);
        if (e.type === 'reloadStarted') reloads.started.push(step);
        if (e.type === 'reloadFinished') reloads.finished.push(step);
      }
    }
    const last = shots[RIFLE.magazine - 1]!;
    expect(reloads.started).toEqual([last]);
    expect(reloads.finished).toEqual([last + RIFLE.reloadTime * 60]);
    expect(shots[RIFLE.magazine]).toBe(last + RIFLE.reloadTime * 60);
  });

  it('reloads early when asked, but not with a full magazine', () => {
    const game = new Game(emptyLevel());
    expect(count(run(game, 1, { ...idle, reload: true }), 'reloadStarted')).toBe(0);
    run(game, 20, shoot);
    expect(game.santa.rifle.rounds).toBe(RIFLE.magazine - 4);
    expect(count(run(game, 1, { ...idle, reload: true }), 'reloadStarted')).toBe(1);
    expect(count(run(game, 60, shoot), 'shotFired')).toBe(0);
    run(game, 30);
    expect(game.santa.rifle.reloading).toBe(false);
    expect(game.santa.rifle.rounds).toBe(RIFLE.magazine);
  });

  it('stops a round at a wall, without an explosion', () => {
    const game = new Game(emptyLevel([{ box: boxAt(0, 3.5, 10, 1), height: 2, color: 0, style: 'wall' }]));
    const dummy = new TrainingDummy({ x: 0, z: 6 });
    game.addEnemy(dummy);
    const events = [...run(game, 1, shoot), ...run(game, 30)];
    expect(dummy.health.current).toBe(60);
    expect(count(events, 'explosion')).toBe(0);
    expect(game.projectiles.length).toBe(0);
  });

  it('kills a dummy, which drops cookies and milk and gives kill spirit', () => {
    const game = new Game(emptyLevel());
    game.addEnemy(new TrainingDummy({ x: 0, z: 5 }));
    const events = run(game, 150, shoot);
    expect(count(events, 'enemyKilled')).toBe(1);
    expect(game.enemies.length).toBe(0);
    expect(game.pickups.length).toBe(1);
    expect(game.spirit.value).toBeGreaterThanOrEqual(SpiritMeter.PER_KILL);
  });
});

describe('presents', () => {
  const toss: PlayerControls = { ...idle, aim: down, throwPresent: true };

  it('a present hits a dummy for direct damage plus splash, and fills spirit', () => {
    const game = new Game(emptyLevel());
    const dummy = new TrainingDummy({ x: 0, z: 5 });
    game.addEnemy(dummy);
    const events = [...run(game, 1, toss), ...run(game, 40)];
    // Impact is 0.72 from the center (0.5 body + 0.22 present), so the blast edge distance is 0.22.
    const splash = PRESENT.explosion.damage * (1 - 0.5 * (0.22 / PRESENT.explosion.radius));
    expect(dummy.health.current).toBeCloseTo(60 - PRESENT.damage - splash, 5);
    expect(count(events, 'explosion')).toBe(1);
    expect(game.spirit.value).toBeCloseTo((PRESENT.damage + splash) * SpiritMeter.PER_DAMAGE, 5);
  });

  it('throws one present every 1.8 s at most, alongside the rifle', () => {
    const game = new Game(emptyLevel());
    const events = run(game, 120, { ...toss, firing: true });
    expect(count(events, 'presentFired')).toBe(2);
    expect(count(events, 'shotFired')).toBe(20);
  });

  it('bursts against a wall', () => {
    const game = new Game(emptyLevel([{ box: boxAt(0, 3.5, 10, 1), height: 2, color: 0, style: 'wall' }]));
    const events = [...run(game, 1, toss), ...run(game, 30)];
    const blast = events.find((e) => e.type === 'explosion');
    expect(blast && blast.type === 'explosion' && blast.pos.z).toBeCloseTo(2.95, 5);
  });

  it('explodes when it reaches the end of its range', () => {
    const game = new Game(emptyLevel());
    const events = [...run(game, 1, toss), ...run(game, 70)];
    const blast = events.find((e) => e.type === 'explosion');
    expect(blast?.type).toBe('explosion');
    if (blast?.type === 'explosion') expect(blast.pos.z).toBeCloseTo(SANTA_TUNING.radius + 0.15 + PRESENT.speed * PRESENT.life, 0);
    expect(game.projectiles.length).toBe(0);
  });
});

describe('candy-cane hook', () => {
  it('latches onto an enemy, breaks its shield, stuns it and pulls it in', () => {
    const game = new Game(emptyLevel());
    const grunt = new Grunt({ x: 0, z: 6 });
    game.addEnemy(grunt);
    const events = [...run(game, 1, { ...idle, aim: down, hook: true }), ...run(game, 40)];
    expect(count(events, 'hookLatched')).toBe(1);
    expect(grunt.shieldBroken).toBe(true);
    expect(grunt.stunned).toBe(true);
    expect(grunt.health.current).toBe(100 - HOOK_TUNING.damage);
    const stopAt = SANTA_TUNING.radius + grunt.radius + HOOK_TUNING.pullGap;
    expect(grunt.pos.z).toBeCloseTo(stopAt, 2);
  });

  it('flies its full range when it misses, comes back, then cools down', () => {
    const game = new Game(emptyLevel());
    run(game, 1, { ...idle, aim: down, hook: true });
    const states = new Set<string>();
    let farthest = 0;
    for (let i = 0; i < 40; i++) {
      run(game, 1);
      states.add(game.hook.state);
      farthest = Math.max(farthest, game.hook.tip.z);
    }
    expect(farthest).toBeCloseTo(HOOK_TUNING.range, 5);
    expect(states.has('retracting')).toBe(true);
    expect(game.hook.state).toBe('ready');
    expect(game.hook.ready).toBe(false);
    run(game, Math.ceil(HOOK_TUNING.cooldown / DT) + 1);
    expect(game.hook.ready).toBe(true);
  });

  it('stops at a wall and retracts', () => {
    const game = new Game(emptyLevel([{ box: boxAt(0, 3.5, 10, 1), height: 2, color: 0, style: 'wall' }]));
    run(game, 1, { ...idle, aim: down, hook: true });
    let maxZ = 0;
    for (let i = 0; i < 20; i++) {
      run(game, 1);
      maxZ = Math.max(maxZ, game.hook.tip.z);
    }
    expect(maxZ).toBeCloseTo(3, 5);
  });

  it('cannot be fired again while out', () => {
    const game = new Game(emptyLevel());
    const events = [...run(game, 1, { ...idle, aim: down, hook: true }), ...run(game, 5, { ...idle, aim: down, hook: true })];
    expect(count(events, 'hookFired')).toBe(1);
  });
});

describe('Silent Night', () => {
  it('does nothing without a full meter', () => {
    const game = new Game(emptyLevel());
    const grunt = new Grunt({ x: 0, z: 5 });
    game.addEnemy(grunt);
    const events = run(game, 1, { ...idle, special: true });
    expect(count(events, 'silentNight')).toBe(0);
    expect(grunt.stunned).toBe(false);
  });

  it('stuns on-screen enemies, clears enemy shots, and empties the meter', () => {
    const game = new Game(emptyLevel());
    const near = new Grunt({ x: 0, z: 5 });
    const far = new Grunt({ x: 15, z: 15 });
    game.addEnemy(near);
    game.addEnemy(far);
    game.projectiles.push(makeBullet({ x: 5, z: 5 }, { x: 1, z: 0 }, 10, 10));
    game.spirit.add(SpiritMeter.MAX);
    const nearOnly: ScreenTest = { isOnScreen: (p) => Math.hypot(p.x, p.z) < 10 };
    const events = run(game, 1, { ...idle, special: true }, nearOnly);
    expect(count(events, 'silentNight')).toBe(1);
    // Applied during Santa's part of the step, then ticked once by the enemy's own update.
    expect(near.stunTimer).toBeCloseTo(SILENT_NIGHT_STUN - DT, 5);
    expect(far.stunned).toBe(false);
    expect(game.projectiles.filter((p) => p.team === 'enemy').length).toBe(0);
    expect(game.spirit.value).toBe(0);
  });
});

describe('Santa taking damage', () => {
  /** A level round at `height`, flying at Santa from `z` units south. */
  const roundAt = (height: number, z = 3) => makeBullet({ x: 0, z }, { x: 0, z: -1 }, 12, 0, { height });

  it('a round wounds the zone it strikes, and a second one lands right after: no invulnerability', () => {
    const game = new Game(emptyLevel());
    game.projectiles.push(roundAt(0.5));
    const events = run(game, 30);
    const hits = events.filter((e) => e.type === 'santaHit');
    expect(hits).toEqual([{ type: 'santaHit', damage: WOUNDS.limb.blood, zone: 'rightLeg', blocked: false }]);
    expect(game.santa.wounds.bleeding).toBe(WOUNDS.limb.bleed);
    game.projectiles.push(roundAt(0.5, 2));
    run(game, 10);
    expect(game.santa.wounds.hitsOn('rightLeg')).toBe(2);
  });

  it('a round over Santa\'s head flies on', () => {
    const game = new Game(emptyLevel());
    game.projectiles.push(roundAt(1.9));
    const events = run(game, 30);
    expect(count(events, 'santaHit')).toBe(0);
    expect(game.santa.health.current).toBe(SANTA_TUNING.maxHealth);
  });

  it('a headshot kills Santa, and the death names it', () => {
    const game = new Game(emptyLevel());
    game.projectiles.push(roundAt(1.6));
    const events = run(game, 30);
    expect(game.santa.alive).toBe(false);
    expect(events.filter((e) => e.type === 'santaDied')).toEqual([{ type: 'santaDied', cause: 'head' }]);
  });

  it('a dashing Santa is hit all the same', () => {
    const game = new Game(emptyLevel());
    game.projectiles.push(makeBullet({ x: 0, z: 1.5 }, { x: 0, z: -1 }, 30, 0, { height: 0.5 }));
    run(game, 1, { ...idle, move: { x: 0, z: 1 }, dash: true });
    run(game, 8, { ...idle, move: { x: 0, z: 1 } });
    expect(game.santa.health.current).toBeLessThan(SANTA_TUNING.maxHealth);
  });

  it('reports death exactly once', () => {
    const game = new Game(emptyLevel());
    game.santa.health.damage(1000);
    const events = run(game, 5);
    expect(count(events, 'santaDied')).toBe(1);
  });

  it('an enemy explosion kills Santa near its center and wounds his leg toward its edge', () => {
    const near = new Game(emptyLevel());
    near.explode({ x: 0, z: 0.5 }, { radius: 2, damage: 20 }, 'enemy');
    expect(near.santa.alive).toBe(false);
    expect(near.santa.wounds.cause).toBe('blast');
    const far = new Game(emptyLevel());
    far.explode({ x: 0, z: 1.9 }, { radius: 2, damage: 20 }, 'enemy');
    expect(far.santa.alive).toBe(true);
    expect(far.santa.health.current).toBeLessThan(SANTA_TUNING.maxHealth);
    expect(far.santa.wounds.bleeding).toBeGreaterThan(0);
  });

  it('a field dressing stops the bleeding; meanwhile Santa cannot shoot', () => {
    const game = new Game(emptyLevel());
    game.projectiles.push(roundAt(0.5));
    run(game, 30);
    const started = run(game, 1, { ...idle, firstAid: true, firing: true, aim: down });
    expect(count(started, 'firstAidStarted')).toBe(1);
    expect(count(started, 'shotFired')).toBe(0);
    const events = run(game, Math.ceil(SANTA_TUNING.firstAidTime / DT) + 1, { ...idle, firing: true, aim: down });
    expect(count(events, 'firstAidFinished')).toBe(1);
    expect(game.santa.wounds.bleeding).toBe(0);
    expect(game.santa.dressings).toBe(SANTA_TUNING.dressings - 1);
    expect(count(events, 'shotFired')).toBeGreaterThan(0);
  });

  it('an enemy that bleeds out still counts as a kill', () => {
    const game = new Game(emptyLevel());
    const grunt = new Grunt({ x: 0, z: 5 }, 'person');
    game.addEnemy(grunt);
    grunt.wounds!.bleeding = 50;
    const events = run(game, 150);
    expect(events.filter((e) => e.type === 'enemyKilled').map((e) => e.type === 'enemyKilled' && e.enemyId)).toEqual([grunt.id]);
  });
});

describe('cookies and milk', () => {
  it('stays put while Santa is at full health and heals him once he is hurt', () => {
    const game = new Game(emptyLevel());
    game.pickups.push(cookies({ x: 0, z: 1 }));
    run(game, 1);
    expect(game.pickups.length).toBe(1);
    game.santa.health.damage(50);
    const events = run(game, 1);
    expect(count(events, 'pickup')).toBe(1);
    expect(game.pickups.length).toBe(0);
    expect(game.santa.health.current).toBe(80);
  });
});

describe('body separation', () => {
  it('Santa shoves a movable enemy', () => {
    const game = new Game(emptyLevel());
    const grunt = new Grunt({ x: 1.5, z: 0 });
    game.addEnemy(grunt);
    run(game, 60, { ...idle, move: { x: 1, z: 0 } });
    expect(grunt.pos.x).toBeGreaterThan(1.5);
    expect(grunt.pos.x - game.santa.pos.x).toBeGreaterThanOrEqual(SANTA_TUNING.radius + grunt.radius - 1e-6);
  });

  it('an immovable dummy blocks Santa', () => {
    const game = new Game(emptyLevel());
    game.addEnemy(new TrainingDummy({ x: 2, z: 0 }));
    run(game, 60, { ...idle, move: { x: 1, z: 0 } });
    expect(game.santa.pos.x).toBeCloseTo(2 - 0.5 - SANTA_TUNING.radius, 3);
  });
});
