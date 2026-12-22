import { describe, expect, it } from 'vitest';
import type { Aim } from '../src/core/Input';
import { type Vec2, add, scale } from '../src/core/math';
import { seededRng } from '../src/core/random';
import { Enemy } from '../src/entities/Enemy';
import { SANTA_TUNING, Santa } from '../src/entities/Santa';
import { Sights } from '../src/entities/Sights';
import { STARTING_RIFLE as GUN } from '../src/entities/weapon';
import { type AimBody, type GroundPicker, SHOT_HEIGHT, aimDirection, pickAimTarget } from '../src/game/aim';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { CameraRig } from '../src/render/CameraRig';
import { type LevelGeometry, perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const everywhere: ScreenTest = { isOnScreen: () => true };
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
const aimedFire: PlayerControls = { ...aiming, firing: true };
const hipFire: PlayerControls = { ...idle, aim: down, firing: true };
const stepsToAim = Math.ceil(GUN.aimTime / DT) + 1;

/** A person who stands still and does nothing. */
class Stander extends Enemy {
  readonly type = 'techSoldier' as const;
  constructor(spawn: Vec2) {
    super(spawn, 0.45, 'person');
  }
  protected think(): void {}
}

function emptyLevel(): LevelGeometry {
  return { width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: perimeter(40, 40) };
}

function run(game: Game, steps: number, controls: PlayerControls = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, everywhere);
    events.push(...game.drainEvents());
  }
  return events;
}

/** The first round fired, after `before` steps of `warmup`: its sideways angle off straight down, and its slope. */
function firstRound(seed: number, warmup: PlayerControls, before: number, fire: PlayerControls): { angle: number; slope: number } {
  const game = new Game(emptyLevel(), { seed });
  run(game, before, warmup);
  run(game, 1, fire);
  const round = game.projectiles[0];
  if (!round) throw new Error('no round fired');
  return { angle: Math.atan2(round.vel.x, round.vel.z), slope: round.slope };
}

describe('sights', () => {
  it('come up over the aim time and go down twice as fast', () => {
    const sights = new Sights();
    sights.update(GUN.aimTime / 2, true, GUN);
    expect(sights.amount).toBeCloseTo(0.5, 9);
    sights.update(GUN.aimTime, true, GUN);
    expect(sights.amount).toBe(1);
    sights.update(GUN.aimTime / 4, false, GUN);
    expect(sights.amount).toBeCloseTo(0.5, 9);
  });

  it('narrow the spread from the hip to fully aimed', () => {
    const sights = new Sights();
    expect(sights.spread(GUN)).toEqual({ across: GUN.hipSpread, up: GUN.hipVerticalSpread });
    sights.update(GUN.aimTime, true, GUN);
    expect(sights.spread(GUN).across).toBeCloseTo(GUN.aimedSpread, 12);
    expect(sights.spread(GUN).up).toBeCloseTo(GUN.aimedVerticalSpread, 12);
  });

  it('kick up with each shot and settle at the recovery rate', () => {
    const sights = new Sights();
    const rng = seededRng(7);
    sights.kick(GUN, rng, 1);
    expect(sights.kickUp).toBeCloseTo(GUN.recoilClimb, 12);
    expect(Math.abs(sights.kickSide)).toBeLessThanOrEqual(GUN.recoilSide);
    sights.update(0.25, false, GUN);
    expect(sights.kickUp).toBeCloseTo(GUN.recoilClimb * Math.exp(-GUN.recoilRecovery * 0.25), 12);
    sights.update(1, false, GUN);
    expect(sights.kickUp).toBeLessThan(GUN.recoilClimb * 0.01);
  });

  it('kick harder and sway with wounded arms, and hold steady with sound ones', () => {
    const steady = new Sights();
    const shaky = new Sights();
    steady.kick(GUN, seededRng(3), 1);
    shaky.kick(GUN, seededRng(3), 1.75);
    expect(shaky.kickUp).toBeCloseTo(steady.kickUp * 1.75, 12);
    shaky.update(0.4, false, GUN);
    expect(shaky.sway(1)).toBe(0);
    expect(Math.abs(shaky.sway(1.75))).toBeGreaterThan(0);
  });
});

describe('aiming down the sights', () => {
  it('slows Santa to the gun\'s aimed walking speed', () => {
    const santa = new Santa({ x: 0, z: 0 });
    const walk = { move: { x: 1, z: 0 }, aim: down, dash: false };
    for (let i = 0; i < 60; i++) santa.update(DT, { ...walk, aiming: true }, []);
    expect(santa.sights.amount).toBe(1);
    expect(santa.vel.x).toBeCloseTo(SANTA_TUNING.maxSpeed * GUN.aimWalkSpeed, 6);
    for (let i = 0; i < 60; i++) santa.update(DT, walk, []);
    expect(santa.sights.amount).toBe(0);
    expect(santa.vel.x).toBeCloseTo(SANTA_TUNING.maxSpeed, 6);
  });

  it('cannot come up mid-dash', () => {
    const santa = new Santa({ x: 0, z: 0 });
    santa.update(DT, { move: { x: 1, z: 0 }, aim: down, dash: true, aiming: true }, []);
    expect(santa.isDashing).toBe(true);
    expect(santa.sights.amount).toBe(0);
  });

  it('keeps every first round within the spread: wide from the hip, tight when aimed', () => {
    const hip = SEEDS.map((seed) => firstRound(seed, idle, 1, hipFire));
    const aimed = SEEDS.map((seed) => firstRound(seed, aiming, stepsToAim, aimedFire));
    const widest = (rounds: { angle: number }[]) => Math.max(...rounds.map((r) => Math.abs(r.angle)));
    expect(widest(hip)).toBeLessThanOrEqual(GUN.hipSpread + 1e-9);
    expect(widest(aimed)).toBeLessThanOrEqual(GUN.aimedSpread + 1e-9);
    expect(widest(hip)).toBeGreaterThan(GUN.aimedSpread * 2);
  });

  it('climbs over a burst: the sixth round flies higher than the first by five settling kicks', () => {
    let firstSlopes = 0;
    let sixthSlopes = 0;
    for (const seed of SEEDS) {
      const game = new Game(emptyLevel(), { seed });
      run(game, stepsToAim, aiming);
      const slopes: number[] = [];
      for (let step = 0; step < 60 && slopes.length < 6; step++) {
        // The new round is the last one pushed (an old one may expire the same step).
        if (run(game, 1, aimedFire).some((e) => e.type === 'shotFired')) slopes.push(game.projectiles.at(-1)!.slope);
      }
      firstSlopes += slopes[0]!;
      sixthSlopes += slopes[5]!;
    }
    const settle = Math.exp(-GUN.recoilRecovery * GUN.interval);
    let expected = 0;
    for (let kick = 1; kick <= 5; kick++) expected += GUN.recoilClimb * settle ** kick;
    const climb = (sixthSlopes - firstSlopes) / SEEDS.length;
    expect(climb).toBeGreaterThan(expected * 0.75);
    expect(climb).toBeLessThan(expected * 1.25);
  });

  it('puts aimed rounds where the crosshair picked: a head', () => {
    let headshots = 0;
    for (const seed of SEEDS) {
      const game = new Game(emptyLevel(), { seed });
      const target = new Stander({ x: 0, z: 6 });
      game.addEnemy(target);
      run(game, stepsToAim, aiming);
      const events = [...run(game, 1, { ...aimedFire, aimTarget: { enemyId: target.id, height: 1.62 } }), ...run(game, 30, aiming)];
      const hit = events.find((e) => e.type === 'enemyHit');
      if (hit?.type === 'enemyHit' && hit.zone === 'head') headshots++;
    }
    expect(headshots).toBe(SEEDS.length);
  });
});

describe('gunfire noise', () => {
  it('alerts every enemy within the gun\'s noise radius, and none beyond it', () => {
    const game = new Game(emptyLevel());
    const near = new Stander({ x: GUN.noise - 1, z: 0 });
    const far = new Stander({ x: -(GUN.noise + 1), z: 0 });
    game.addEnemy(near);
    game.addEnemy(far);
    run(game, 1, hipFire);
    expect(near.alerted).toBe(true);
    expect(far.alerted).toBe(false);
  });
});

/**
 * A camera like the game's from far above: the cursor's ray meets height h at
 * the screen point's ground spot, shifted toward the camera (+z) as it rises.
 */
const picker: GroundPicker = {
  groundPointAt: (ndcX, ndcY, height = 0) => ({ x: ndcX * 10, z: -ndcY * 10 + height * 0.7 }),
};
const pointerAt = (ground: Vec2, height: number): Aim => ({ kind: 'pointer', ndcX: ground.x / 10, ndcY: -(ground.z - height * 0.7) / 10 });
const body = (id: number, pos: Vec2): AimBody => ({ id, pos, radius: 0.45, bottom: 0, top: 1.8 });

describe('the crosshair on a body', () => {
  it('picks the height the cursor points at', () => {
    const target = body(4, { x: 2, z: -3 });
    expect(pickAimTarget(pointerAt(target.pos, 1.65), picker, [target])).toEqual({ enemyId: 4, height: expect.closeTo(1.65, 9) });
    expect(pickAimTarget(pointerAt(target.pos, 0.4), picker, [target])?.height).toBeCloseTo(0.4, 9);
  });

  it('picks nothing beside a body, or for a stick', () => {
    const target = body(1, { x: 0, z: 0 });
    expect(pickAimTarget(pointerAt({ x: 1, z: 0 }, 1), picker, [target])).toBeNull();
    expect(pickAimTarget({ kind: 'stick', direction: down }, picker, [target])).toBeNull();
  });

  it('aims through the spot it picked, not the shot plane in front of it', () => {
    const target = body(3, { x: 6, z: 0 });
    const cursor = pointerAt(target.pos, 1.62);
    const picked = pickAimTarget(cursor, picker, [target]);
    const through = aimDirection(cursor, { x: 0, z: 0 }, picker, picked?.height);
    const plane = aimDirection(cursor, { x: 0, z: 0 }, picker, SHOT_HEIGHT);
    // How far beside the body's axis each direction passes.
    const miss = (dir: Vec2 | null) => Math.abs(dir!.z * target.pos.x - dir!.x * target.pos.z);
    expect(miss(through)).toBeLessThan(1e-9);
    expect(miss(plane)).toBeGreaterThan(0.4);
  });

  it('picks the body in front where two overlap on screen', () => {
    const behind = body(1, { x: 0, z: -1 });
    const front = body(2, { x: 0, z: 0 });
    expect(pickAimTarget(pointerAt(front.pos, 1.2), picker, [behind, front])?.enemyId).toBe(2);
  });
});

describe('the camera pushing toward the aim', () => {
  it('leaves a small push alone', () => {
    const rig = new CameraRig(16 / 9);
    const santa = { x: 3, z: -2 };
    expect(rig.keepInView(santa, { x: 5, z: 1 })).toEqual({ x: 5, z: 1 });
  });

  it('never pushes Santa off screen, head to toe, however far the scope reaches', () => {
    for (const aspect of [21 / 9, 16 / 9, 4 / 3, 9 / 16]) {
      const rig = new CameraRig(aspect);
      const santa = { x: 4, z: -6 };
      for (let i = 0; i < 16; i++) {
        const dir = { x: Math.sin((i / 16) * Math.PI * 2), z: Math.cos((i / 16) * Math.PI * 2) };
        rig.snapTo(rig.keepInView(santa, add(santa, scale(dir, 50))));
        const label = `aspect ${aspect.toFixed(2)}, direction ${i}`;
        expect(rig.isOnScreen(santa, 0), label).toBe(true);
        expect(rig.isOnScreen(santa, 1.8), label).toBe(true);
      }
    }
  });
});
