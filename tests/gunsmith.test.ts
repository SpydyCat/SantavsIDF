import { describe, expect, it } from 'vitest';
import { type Vec2, distance } from '../src/core/math';
import {
  type GunBuild,
  SLOT_CHOICES,
  STARTING_BUILD,
  buildProblem,
  formatBuild,
  parseBuild,
} from '../src/content/gunParts';
import { IDF_ARMOR } from '../src/entities/armor';
import { Enemy } from '../src/entities/Enemy';
import { Rifle } from '../src/entities/Rifle';
import { TECH_SOLDIER } from '../src/entities/TechSoldier';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { STARTING_RIFLE, gunLength, gunStats, magazineRounds, velocityShare } from '../src/game/gunStats';
import { type LevelGeometry, perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const ON_SCREEN: ScreenTest = { isOnScreen: () => true };
const down: Vec2 = { x: 0, z: 1 };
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
const aiming: PlayerControls = { ...idle, aim: down, aiming: true };

const build = (text: string): GunBuild => parseBuild(text);
const stats = (text: string) => gunStats(build(text));
/** The user's example: a fully automatic .50 with a top magazine and a 2.5-inch barrel. */
const MONSTER = 'caliber:.50,action:auto,barrel:2.5,magazinePosition:top';
const SUPPRESSED = 'muzzle:suppressor';
const MARKSMAN = 'caliber:7.62,action:semi,barrel:24,optic:x8';

/** A Tech Soldier's body and armor that stands still and does nothing. */
class Target extends Enemy {
  readonly type = 'techSoldier' as const;
  constructor(spawn: Vec2) {
    super(spawn, TECH_SOLDIER.radius, 'person', IDF_ARMOR);
  }
  protected think(): void {}
}

function range(seed: number, gun: GunBuild): Game {
  const level: LevelGeometry = { width: 70, depth: 70, groundColor: 0, spawn: { x: 0, z: 0 }, solids: perimeter(70, 70) };
  const game = new Game(level, { seed, gun });
  game.santa.wounds.undying = true;
  return game;
}

function run(game: Game, steps: number, controls: PlayerControls): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, ON_SCREEN);
    events.push(...game.drainEvents());
  }
  return events;
}

const stepsToAim = (game: Game) => Math.ceil(game.santa.rifle.stats.aimTime / DT) + 1;

/** Rounds fired and rounds that landed on a soldier `distance` away, through one magazine of held, aimed fire. */
function sustainedBurst(gun: GunBuild, seed: number, distance: number): { fired: number; landed: number } {
  const game = range(seed, gun);
  const target = new Target({ x: 0, z: distance });
  target.wounds!.undying = true;
  game.addEnemy(target);
  run(game, stepsToAim(game), aiming);
  let fired = 0;
  let landed = 0;
  const count = (events: GameEvent[]) => {
    fired += events.filter((e) => e.type === 'shotFired').length;
    landed += events.filter((e) => e.type === 'enemyHit' && e.enemyId === target.id).length;
    target.wounds!.patchUp();
  };
  while (!game.santa.rifle.reloading) count(run(game, 1, { ...aiming, firing: true }));
  for (let i = 0; i < 60; i++) count(run(game, 1, aiming));
  return { fired, landed };
}

/** Seconds of aimed fire (pulling once per two steps, so semi-autos fire as fast as they can) until a soldier `distance` away dies. */
function aimedKillTime(gun: GunBuild, seed: number, distance: number, limit = 4): number {
  const game = range(seed, gun);
  const target = new Target({ x: 0, z: distance });
  game.addEnemy(target);
  run(game, stepsToAim(game), aiming);
  for (let step = 0; step * DT < limit; step++) {
    run(game, 1, { ...aiming, firing: step % 2 === 0 });
    if (!target.alive) return (step + 1) * DT;
  }
  return Infinity;
}

/** Seconds of held hip fire until a soldier 8 units away dies. */
function hipKillTime(gun: GunBuild, seed: number, limit = 8): number {
  const game = range(seed, gun);
  const target = new Target({ x: 0, z: 8 });
  game.addEnemy(target);
  for (let step = 0; step * DT < limit; step++) {
    run(game, 1, { ...idle, aim: down, firing: true });
    game.santa.wounds.patchUp();
    if (!target.alive) return (step + 1) * DT;
  }
  return Infinity;
}

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

describe('gun parts', () => {
  it('build the starting rifle exactly as tuned in M17', () => {
    expect(STARTING_RIFLE).toMatchObject({
      caliber: '5.56',
      action: 'auto',
      interval: 0.1,
      magazine: 30,
      reloadTime: 1.5,
      muzzleVelocity: 38,
      roundLife: 0.5,
      power: 1,
      hipSpread: 0.03,
      hipVerticalSpread: 0.045,
      aimedSpread: 0.008,
      aimedVerticalSpread: 0.012,
      recoilClimb: 0.015,
      recoilSide: 0.006,
      recoilRecovery: 6,
      aimTime: 0.25,
      scopeReach: 3,
      walkSpeed: 1,
      aimWalkSpeed: 0.5,
      braced: 1,
      noise: 12,
    });
  });

  it('refuse one build only: a bullpup without a stock', () => {
    const bullpup = { ...STARTING_BUILD, magazinePosition: 'bullpup' as const };
    expect(buildProblem({ ...bullpup, stock: 'none' })).toMatch(/stock/);
    expect(() => gunStats({ ...bullpup, stock: 'none' })).toThrow(/stock/);
    for (const stock of ['folding', 'fixed', 'heavy'] as const) expect(buildProblem({ ...bullpup, stock })).toBeNull();
  });

  it('keep barrels between 2.5 and 30 inches', () => {
    expect(buildProblem({ ...STARTING_BUILD, barrel: 2.5 })).toBeNull();
    expect(buildProblem({ ...STARTING_BUILD, barrel: 30 })).toBeNull();
    expect(buildProblem({ ...STARTING_BUILD, barrel: 2 })).not.toBeNull();
    expect(buildProblem({ ...STARTING_BUILD, barrel: 31 })).not.toBeNull();
  });

  it('make a working gun from every other combination', () => {
    let builds = 0;
    for (const caliber of SLOT_CHOICES.caliber)
      for (const action of SLOT_CHOICES.action)
        for (const magazinePosition of SLOT_CHOICES.magazinePosition)
          for (const magazineSize of SLOT_CHOICES.magazineSize)
            for (const stock of SLOT_CHOICES.stock)
              for (const optic of SLOT_CHOICES.optic)
                for (const muzzle of SLOT_CHOICES.muzzle)
                  for (const foregrip of SLOT_CHOICES.foregrip)
                    for (const barrel of [2.5, 14.5, 30]) {
                      const gun = { caliber, action, barrel, magazinePosition, magazineSize, stock, optic, muzzle, foregrip };
                      if (buildProblem(gun)) continue;
                      const s = gunStats(gun);
                      builds++;
                      const numbers = Object.values(s).filter((v): v is number => typeof v === 'number');
                      if (!numbers.every((v) => Number.isFinite(v) && v > 0)) throw new Error(`bad stats for ${formatBuild(gun)}`);
                      if (!Number.isInteger(s.magazine)) throw new Error(`half a round in ${formatBuild(gun)}`);
                    }
    // Every combination but the stockless bullpups, at three barrel lengths.
    expect(builds).toBe(4 * 3 * 4 * 4 * 4 * 5 * 5 * 4 * 3 - 4 * 3 * 1 * 4 * 1 * 5 * 5 * 4 * 3);
  });

  it('write a build as text and read it back, filling missing slots from the starting build', () => {
    const monster = build(MONSTER);
    expect(parseBuild(formatBuild(monster))).toEqual(monster);
    expect(monster).toEqual({ ...STARTING_BUILD, caliber: '.50', barrel: 2.5, magazinePosition: 'top' });
    expect(parseBuild('')).toEqual(STARTING_BUILD);
    expect(() => parseBuild('caliber:.45')).toThrow(/caliber/);
    expect(() => parseBuild('stokc:none')).toThrow(/stokc/);
    expect(() => parseBuild('barrel:long')).toThrow(/barrel/);
  });
});

describe('stats from parts', () => {
  it('raise muzzle velocity with barrel length, paying less for each extra inch', () => {
    expect(velocityShare(1)).toBe(1);
    const shares = [0.2, 0.4, 0.6, 0.8, 1, 1.2, 1.4].map(velocityShare);
    const gains = shares.slice(1).map((v, i) => v - shares[i]!);
    expect(gains.every((g) => g > 0)).toBe(true);
    expect(gains.every((g, i) => i === 0 || g < gains[i - 1]!)).toBe(true);
    // A 2.5-inch barrel loses a lot: speed, penetration and lethality alike.
    const stubby = stats('barrel:2.5');
    expect(stubby.power).toBeLessThan(0.6);
    expect(stubby.muzzleVelocity).toBeLessThan(STARTING_RIFLE.muzzleVelocity * 0.6);
  });

  it('kick harder with a bigger round, and softer with weight, a stock, a brake or a grip', () => {
    const kick = (text: string) => stats(text).recoilClimb;
    expect(kick('caliber:9mm')).toBeLessThan(kick(''));
    expect(kick('caliber:7.62')).toBeGreaterThan(kick(''));
    expect(kick('caliber:.50,barrel:29')).toBeGreaterThan(kick('caliber:7.62'));
    expect(kick('stock:none')).toBeGreaterThan(kick(''));
    expect(kick('stock:heavy')).toBeLessThan(kick(''));
    expect(kick('muzzle:brake')).toBeLessThan(kick('muzzle:compensator'));
    expect(kick('muzzle:compensator')).toBeLessThan(kick(''));
    expect(kick('foregrip:vertical')).toBeLessThan(kick(''));
    expect(stats('foregrip:bipod').braced).toBeLessThan(0.5);
  });

  it('make a bullpup a hand shorter, and quicker to aim, for the same barrel', () => {
    const bullpup = build('magazinePosition:bullpup');
    expect(gunLength(STARTING_BUILD) - gunLength(bullpup)).toBe(9);
    expect(gunStats(bullpup).aimTime).toBeLessThan(STARTING_RIFLE.aimTime);
  });

  it('push the sights aside for a top magazine, which is slower to aim', () => {
    expect(stats('magazinePosition:top').aimTime).toBeGreaterThan(STARTING_RIFLE.aimTime * 1.2);
  });

  it('fit few big rounds in a grip, and a hundred small ones in a drum', () => {
    expect(magazineRounds(build('caliber:.50,magazinePosition:grip'))).toBeLessThanOrEqual(3);
    expect(magazineRounds(build('caliber:9mm,magazinePosition:grip'))).toBe(30);
    expect(magazineRounds(build('magazineSize:drum'))).toBe(100);
  });

  it('get louder with a bigger round or a shorter barrel, and quiet with a suppressor', () => {
    const noise = (text: string) => stats(text).noise;
    expect(noise('caliber:9mm')).toBeLessThan(noise(''));
    expect(noise('caliber:.50,barrel:29')).toBeGreaterThan(noise('caliber:7.62'));
    expect(noise('barrel:7')).toBeGreaterThan(noise(''));
    expect(noise(SUPPRESSED)).toBeLessThan(noise('') * 0.4);
  });

  it('fire semi-auto slower than full auto, and bursts of three', () => {
    expect(stats('action:semi').interval).toBeGreaterThan(STARTING_RIFLE.interval);
    expect(stats('action:burst').burstRounds).toBe(3);
    expect(stats('caliber:.50,barrel:29').interval).toBeGreaterThan(stats('caliber:9mm').interval);
  });

  it('slow Santa down under a heavy gun', () => {
    const heavy = stats('caliber:.50,barrel:30,stock:heavy,magazineSize:drum,optic:x8,foregrip:bipod');
    expect(heavy.walkSpeed).toBeLessThan(0.9);
    expect(heavy.aimWalkSpeed).toBeLessThan(STARTING_RIFLE.aimWalkSpeed);
    expect(stats('caliber:9mm,barrel:8,stock:folding').walkSpeed).toBe(1);
  });
});

describe('trigger actions', () => {
  /** Steps a rifle with the trigger as `held(step)` says; returns the steps that fired. */
  function fireSteps(gun: string, steps: number, held: (step: number) => boolean): number[] {
    const rifle = new Rifle(build(gun));
    const fired: number[] = [];
    for (let step = 0; step < steps; step++) {
      rifle.update(DT);
      if (rifle.pull(held(step))) fired.push(step);
    }
    return fired;
  }

  it('fires every interval while held on full auto', () => {
    expect(fireSteps('', 60, () => true)).toHaveLength(10);
  });

  it('fires once per pull on semi-auto, and keeps a pull made too soon until the gun is ready', () => {
    expect(fireSteps('action:semi', 60, () => true)).toEqual([0]);
    const interval = Math.round(stats('action:semi').interval / DT);
    // Pulled again two steps after the first shot: it fires as soon as the interval is up.
    expect(fireSteps('action:semi', 30, (step) => step === 0 || step === 2)).toEqual([0, interval]);
  });

  it('fires a whole burst per pull, then pauses', () => {
    const gun = stats('action:burst');
    const fired = fireSteps('action:burst', 60, () => true);
    const gap = Math.round(gun.interval / DT);
    expect(fired).toEqual([0, gap, 2 * gap]);
    // Three short pulls, three bursts.
    const pulls = fireSteps('action:burst', 120, (step) => step % 40 < 2);
    expect(pulls).toEqual([0, gap, 2 * gap, 40, 40 + gap, 40 + 2 * gap, 80, 80 + gap, 80 + 2 * gap]);
  });

  it('forgets a pull made during a reload', () => {
    const rifle = new Rifle(build('action:semi,magazineSize:short,caliber:.50,barrel:29'));
    rifle.rounds = 1;
    expect(rifle.pull(true)).toBe(true);
    expect(rifle.reloading).toBe(true);
    rifle.pull(false);
    rifle.pull(true);
    for (let t = 0; t < rifle.stats.reloadTime + DT; t += DT) rifle.update(DT);
    expect(rifle.reloading).toBe(false);
    expect(rifle.pull(true)).toBe(false);
  });
});

describe('gunsmith balance rules', () => {
  it('lets the .50 full-auto top-magazine 2.5-inch build fire, but lands under a fifth of a sustained burst at 8 units', () => {
    expect(buildProblem(build(MONSTER))).toBeNull();
    let fired = 0;
    let landed = 0;
    for (const seed of SEEDS) {
      const burst = sustainedBurst(build(MONSTER), seed, 8);
      fired += burst.fired;
      landed += burst.landed;
    }
    expect(fired).toBe(SEEDS.length * stats(MONSTER).magazine);
    expect(landed / fired).toBeLessThan(0.2);
  });

  it('lets the whole area hear the .50 build, while the starting carbine carries only so far', () => {
    const corners = [
      { x: -30, z: -30 },
      { x: 30, z: -30 },
      { x: -30, z: 30 },
      { x: 30, z: 30 },
    ];
    for (const [gun, heard] of [
      [MONSTER, true],
      ['', false],
    ] as const) {
      const game = range(1, build(gun));
      const listeners = corners.map((pos) => new Target(pos));
      for (const listener of listeners) game.addEnemy(listener);
      run(game, 1, { ...idle, aim: down, firing: true });
      expect(listeners.every((l) => l.alerted === heard), gun || 'starting build').toBe(true);
    }
  });

  it('makes a suppressed carbine quiet but weaker', () => {
    const listenerAt = { x: 6, z: 0 };
    for (const [gun, heard] of [
      [SUPPRESSED, false],
      ['', true],
    ] as const) {
      const game = range(1, build(gun));
      const listener = new Target(listenerAt);
      game.addEnemy(listener);
      run(game, 60, { ...idle, aim: down, firing: true });
      expect(listener.alerted, gun || 'starting build').toBe(heard);
    }
    expect(distance(listenerAt, { x: 0, z: 0 })).toBeGreaterThan(4);
    expect(stats(SUPPRESSED).power).toBeLessThan(1);
    const suppressed = mean(SEEDS.map((seed) => hipKillTime(build(SUPPRESSED), seed)));
    const bare = mean(SEEDS.map((seed) => hipKillTime(STARTING_BUILD, seed)));
    expect(suppressed).toBeGreaterThan(bare);
  });

  it('makes a long 7.62 with an 8x scope deadly at range, where the carbine cannot reach', () => {
    const times = SEEDS.map((seed) => aimedKillTime(build(MARKSMAN), seed, 25));
    expect(Math.max(...times)).toBeLessThan(2);
    expect(STARTING_RIFLE.muzzleVelocity * STARTING_RIFLE.roundLife).toBeLessThan(25);
    expect(aimedKillTime(STARTING_BUILD, 1, 25)).toBe(Infinity);
  });

  it('makes the long 7.62 slow up close', () => {
    const marksman = stats(MARKSMAN);
    expect(marksman.aimTime).toBeGreaterThan(STARTING_RIFLE.aimTime * 2);
    expect(marksman.hipSpread).toBeGreaterThan(STARTING_RIFLE.hipSpread * 1.3);
    expect(marksman.aimWalkSpeed).toBeLessThan(STARTING_RIFLE.aimWalkSpeed);
    expect(marksman.interval).toBeGreaterThan(STARTING_RIFLE.interval);
  });
});
