import { describe, expect, it } from 'vitest';
import { type Vec2, fromAngle, normalize, sub } from '../src/core/math';
import { CALIBERS, type Caliber } from '../src/entities/ballistics';
import { ARMS, LEGS } from '../src/entities/body';
import { JAMMER, RELAY } from '../src/entities/devices';
import { DOME } from '../src/entities/DomeCore';
import { DRONE, Drone } from '../src/entities/Drone';
import type { Enemy } from '../src/entities/Enemy';
import { FPV, FpvDrone } from '../src/entities/FpvDrone';
import { Health } from '../src/entities/Health';
import { LAUNCHER, LauncherBattery } from '../src/entities/LauncherBattery';
import { cookies } from '../src/entities/Pickup';
import { makeBullet } from '../src/entities/Projectile';
import { RADAR_TRUCK } from '../src/entities/RadarTruck';
import { SANTA_TUNING } from '../src/entities/Santa';
import { SHIELD_OPERATOR, ShieldOperator } from '../src/entities/ShieldOperator';
import { TECH_SOLDIER, TechSoldier } from '../src/entities/TechSoldier';
import { WOUNDS, Wounds } from '../src/entities/Wounds';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { type Solid, crate, perimeter } from '../src/world/geometry';

// The balance rules come from the Design Doc's pillars and the hardcore direction:
// "Santa dies fast", but "every hit the player takes is one they could have seen coming".

const DT = 1 / 60;
const ON_SCREEN: ScreenTest = { isOnScreen: () => true };
const TOWARD_SANTA = Math.PI; // facing -Z, toward Santa at the origin
const AWAY_FROM_SANTA = 0;
const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);
const ALL_CALIBERS = Object.keys(CALIBERS) as Caliber[];

const idle: PlayerControls = { move: { x: 0, z: 0 }, aim: null, dash: false, firing: false, throwPresent: false, reload: false, hook: false, special: false, interact: false };

function arena(seed = 1225, extra: Solid[] = []): Game {
  return new Game({ width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: [...perimeter(40, 40), ...extra] }, { seed });
}

/**
 * Seconds of Santa's rifle fire until `enemy` dies; Infinity past `limit`. Santa
 * is patched up every step and cannot die, so only his weapons are measured.
 */
function timeToKill(enemy: Enemy, seed = 1225, limit = 8, extra: Partial<PlayerControls> = {}): number {
  const game = arena(seed);
  game.addEnemy(enemy);
  game.santa.wounds.undying = true;
  for (let t = 0; t < limit; t += DT) {
    const aim = normalize(sub(enemy.pos, game.santa.pos));
    game.step(DT, { ...idle, aim, firing: true, ...extra }, ON_SCREEN);
    game.drainEvents();
    game.santa.wounds.patchUp();
    if (!enemy.alive) return t + DT;
  }
  return Infinity;
}

const enemyRounds = (game: Game) => game.projectiles.filter((p) => p.team === 'enemy').length;

/** Whether one burst from a Tech Soldier `distance` away kills a Santa standing in the open. */
function burstKills(seed: number, distance: number): boolean {
  const game = arena(seed);
  game.addEnemy(new TechSoldier(at(distance), TOWARD_SANTA));
  let fired = 0;
  for (let t = 0; t < 6; t += DT) {
    const before = enemyRounds(game);
    game.step(DT, idle, ON_SCREEN);
    game.drainEvents();
    fired += Math.max(0, enemyRounds(game) - before);
    if (!game.santa.alive) return true;
    if (fired >= TECH_SOLDIER.burstCount && enemyRounds(game) === 0) return false;
  }
  throw new Error('the soldier never finished a burst');
}

/** Fires a fan of rounds at Santa from 8 units, at heights from his shins to over his head; returns how many hit him. */
function hitsFromSpray(game: Game): number {
  game.santa.wounds.undying = true;
  for (let heading = -0.3; heading <= 0.3; heading += 0.05) {
    for (const slope of [-0.1, -0.05, 0, 0.05, 0.1]) {
      game.projectiles.push(makeBullet(at(8), fromAngle(TOWARD_SANTA + heading), TECH_SOLDIER.bulletSpeed, slope));
    }
  }
  let hits = 0;
  for (let i = 0; i < 90; i++) {
    game.step(DT, idle, ON_SCREEN);
    hits += game.drainEvents().filter((e) => e.type === 'santaHit').length;
  }
  return hits;
}

/** Whether a kamikaze drone that locks on from 6 units survives Santa's rifle, opened at the start of the lock, until its dive. */
function lockSurvives(seed: number): boolean {
  const game = arena(seed);
  const fpv = new FpvDrone(at(6));
  fpv.alert();
  game.addEnemy(fpv);
  game.santa.wounds.undying = true;
  for (let t = 0; t < 5 && fpv.alive && fpv.state !== 'dive'; t += DT) {
    const firing = fpv.state === 'lock';
    game.step(DT, { ...idle, aim: normalize(sub(fpv.pos, game.santa.pos)), firing }, ON_SCREEN);
    game.drainEvents();
  }
  return fpv.alive;
}

const at = (z: number): Vec2 => ({ x: 0, z });
const person = () => new Wounds(new Health(WOUNDS.maxBlood));

/** Every attack that can kill Santa, with the warning before it lands. */
const ATTACKS: { name: string; warning: number }[] = [
  { name: 'Tech Soldier burst', warning: TECH_SOLDIER.windup },
  { name: 'Shield Operator shove', warning: SHIELD_OPERATOR.windup },
  { name: 'Drone bomb', warning: DRONE.blastFuse },
  { name: 'Kamikaze drone dive', warning: FPV.windup },
  { name: 'Battery missile', warning: LAUNCHER.windup + LAUNCHER.missileFuse },
  { name: 'Radar strike', warning: RADAR_TRUCK.lockTime + RADAR_TRUCK.missileFuse },
  { name: 'Dome bullet ring', warning: DOME.ringWindup },
  { name: 'Dome purge', warning: DOME.purgeFuse },
];

/** The blasts a dash should carry Santa out of from anywhere inside. The purge is escaped through the shell's gap instead. */
const DODGEABLE_BLASTS: { name: string; radius: number }[] = [
  { name: 'Drone bomb', radius: DRONE.blastRadius },
  { name: 'Battery missile', radius: LAUNCHER.missileRadius },
  { name: 'Radar strike', radius: RADAR_TRUCK.missileRadius },
];

describe('balance rules', () => {
  it('telegraphs every attack that can kill for at least half a second', () => {
    for (const attack of ATTACKS) expect(attack.warning, attack.name).toBeGreaterThanOrEqual(0.5);
    // The bomb drone's circle is the one warning a drone gives that cover cannot answer.
    expect(DRONE.blastFuse).toBeGreaterThanOrEqual(0.9);
    // EMP pulses do no harm but scramble the presents; they are telegraphed too.
    expect(JAMMER.telegraph).toBeGreaterThanOrEqual(0.5);
    expect(RELAY.overload).toBeGreaterThanOrEqual(0.5);
  });

  it('kills with every headshot that gets through, and never with a first stomach hit', () => {
    for (const caliber of ALL_CALIBERS) {
      for (const roll of [0, 0.5, 0.999]) {
        expect(person().takeRound('head', caliber, 1, roll).fatal, `${caliber} head`).toBe(true);
        expect(person().takeRound('stomach', caliber, 1, roll).fatal, `${caliber} stomach`).toBe(false);
      }
    }
  });

  it('never kills with one limb hit, whatever the caliber: only the bleeding can', () => {
    for (const caliber of ALL_CALIBERS) {
      for (const zone of [...ARMS, ...LEGS]) {
        const wounds = person();
        expect(wounds.takeRound(zone, caliber, 1, 0).fatal, `${caliber} ${zone}`).toBe(false);
        expect(wounds.blood.current, `${caliber} ${zone}`).toBeGreaterThan(WOUNDS.maxBlood / 2);
        expect(wounds.bleeding).toBeGreaterThan(0);
      }
    }
  });

  it('lets one dash on sound legs clear any telegraphed blast from its center', () => {
    const dash = SANTA_TUNING.dashSpeed * SANTA_TUNING.dashDuration;
    for (const blast of DODGEABLE_BLASTS) expect(dash, blast.name).toBeGreaterThan(blast.radius + SANTA_TUNING.radius);
  });

  it('makes cookies worth any 5.56 wound short of the chest', () => {
    const heal = cookies({ x: 0, z: 0 }).heal;
    const blood = CALIBERS['5.56'].blood;
    expect(heal).toBeGreaterThan(WOUNDS.stomach.blood * blood);
    expect(heal).toBeGreaterThan(WOUNDS.limb.blood * blood);
  });
});

describe('balance, measured in the simulation', () => {
  it('lets one Tech Soldier burst from 8 units kill a Santa in the open more often than not', () => {
    const kills = SEEDS.filter((seed) => burstKills(seed, 8)).length;
    expect(kills).toBeGreaterThan(SEEDS.length / 2);
  });

  it('stops every round with cover, even rounds that would clear a crate', () => {
    const covered = arena(1225, [crate(0, 4)]);
    expect(hitsFromSpray(covered)).toBe(0);
    expect(covered.santa.health.current).toBe(WOUNDS.maxBlood);
    // The same spray in the open finds him.
    expect(hitsFromSpray(arena())).toBeGreaterThan(0);
  });

  it('drops an armored Tech Soldier with the starting rifle within a second of steady fire at 8 units', () => {
    for (const seed of SEEDS) expect(timeToKill(new TechSoldier(at(8), TOWARD_SANTA), seed), `seed ${seed}`).toBeLessThan(1);
  });

  it('drops a drone within a second', () => {
    expect(timeToKill(new Drone(at(6)))).toBeLessThan(1);
  });

  it('lets Santa shoot each kind of drone down during its warning', () => {
    // The bomb drone: while its circle's fuse runs (the bomb still falls, but no second one will).
    expect(timeToKill(new Drone(at(2)))).toBeLessThan(DRONE.blastFuse);
    // The kamikaze drone: before its lock ends, on every seed.
    for (const seed of SEEDS) expect(lockSurvives(seed), `seed ${seed}`).toBe(false);
  });

  it('makes the riot shield matter: flank it, or rip it away with the hook or an EMP', () => {
    expect(timeToKill(new ShieldOperator(at(6), TOWARD_SANTA))).toBe(Infinity);
    expect(timeToKill(new ShieldOperator(at(6), AWAY_FROM_SANTA))).toBeLessThan(1);
    const broken = new ShieldOperator(at(6), TOWARD_SANTA);
    broken.breakShield();
    expect(timeToKill(broken)).toBeLessThan(1);
  });

  it('lets one present kill a Tech Soldier it hits', () => {
    expect(timeToKill(new TechSoldier(at(6), TOWARD_SANTA), 1225, 1, { firing: false, throwPresent: true })).toBeLessThan(1);
  });

  it('makes presents the answer to armor: the rifle barely scratches a launcher battery', () => {
    // Close enough that the battery cannot intercept the presents (inside its minimum range).
    const pointBlank = LAUNCHER.minRange + SANTA_TUNING.radius;
    const battery = () => new LauncherBattery(at(pointBlank), TOWARD_SANTA, LAUNCHER.salvoInterval);
    expect(timeToKill(battery(), 1225, 12)).toBe(Infinity);
    expect(timeToKill(battery(), 1225, 12, { throwPresent: true })).toBeLessThan(8);
  });
});
