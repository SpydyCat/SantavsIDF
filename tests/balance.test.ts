import { describe, expect, it } from 'vitest';
import { type Vec2, normalize, sub } from '../src/core/math';
import { JAMMER, RELAY } from '../src/entities/devices';
import { DOME } from '../src/entities/DomeCore';
import { DRONE, Drone } from '../src/entities/Drone';
import type { Enemy } from '../src/entities/Enemy';
import { LAUNCHER, LauncherBattery } from '../src/entities/LauncherBattery';
import { cookies } from '../src/entities/Pickup';
import { PRESENT } from '../src/entities/Projectile';
import { RADAR_TRUCK } from '../src/entities/RadarTruck';
import { SANTA_TUNING } from '../src/entities/Santa';
import { SHIELD_OPERATOR, ShieldOperator } from '../src/entities/ShieldOperator';
import { TECH_SOLDIER, TechSoldier } from '../src/entities/TechSoldier';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { perimeter } from '../src/world/geometry';

// The balance rules come from the Design Doc's pillars, chiefly "Fair, readable
// combat: every hit the player takes is one they could have seen coming".

const DT = 1 / 60;
const ON_SCREEN: ScreenTest = { isOnScreen: () => true };
const TOWARD_SANTA = Math.PI; // facing -Z, toward Santa at the origin
const AWAY_FROM_SANTA = 0;

const idle: PlayerControls = { move: { x: 0, z: 0 }, aim: null, dash: false, firing: false, throwPresent: false, reload: false, hook: false, special: false, interact: false };

function arena(): Game {
  return new Game({ width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: perimeter(40, 40) });
}

/** Seconds of Santa's rifle fire (aimed, health kept full) until `enemy` dies; Infinity past `limit`. `extra` adds presents. */
function timeToKill(enemy: Enemy, limit = 8, extra: Partial<PlayerControls> = {}): number {
  const game = arena();
  game.addEnemy(enemy);
  for (let t = 0; t < limit; t += DT) {
    const aim = normalize(sub(enemy.pos, game.santa.pos));
    game.step(DT, { ...idle, aim, firing: true, ...extra }, ON_SCREEN);
    game.drainEvents();
    game.santa.health.heal(SANTA_TUNING.maxHealth);
    if (!enemy.alive) return t + DT;
  }
  return Infinity;
}

/** Seconds a Santa who never moves or fires lasts against `enemy`; Infinity past `limit`. */
function timeToDie(enemy: Enemy, limit = 60): number {
  const game = arena();
  game.addEnemy(enemy);
  for (let t = 0; t < limit; t += DT) {
    game.step(DT, idle, ON_SCREEN);
    game.drainEvents();
    if (!game.santa.alive) return t + DT;
  }
  return Infinity;
}

const at = (z: number): Vec2 => ({ x: 0, z });

/** Every way Santa can be hurt, with its damage and the warning before it lands. */
const ATTACKS: { name: string; damage: number; warning: number }[] = [
  { name: 'Tech Soldier burst', damage: TECH_SOLDIER.bulletDamage, warning: TECH_SOLDIER.windup },
  { name: 'Shield Operator shove', damage: SHIELD_OPERATOR.shoveDamage, warning: SHIELD_OPERATOR.windup },
  { name: 'Drone bomb', damage: DRONE.blastDamage, warning: DRONE.blastFuse },
  { name: 'Battery missile', damage: LAUNCHER.missileDamage, warning: LAUNCHER.windup + LAUNCHER.missileFuse },
  { name: 'Radar strike', damage: RADAR_TRUCK.missileDamage, warning: RADAR_TRUCK.lockTime + RADAR_TRUCK.missileFuse },
  { name: 'Dome bullet ring', damage: DOME.bulletDamage, warning: DOME.ringWindup },
  { name: 'Dome purge', damage: DOME.purgeDamage, warning: DOME.purgeFuse },
];

/** The blasts a dash should carry Santa out of from anywhere inside. The purge is escaped through the shell's gap instead. */
const DODGEABLE_BLASTS: { name: string; radius: number }[] = [
  { name: 'Drone bomb', radius: DRONE.blastRadius },
  { name: 'Battery missile', radius: LAUNCHER.missileRadius },
  { name: 'Radar strike', radius: RADAR_TRUCK.missileRadius },
];

describe('balance rules', () => {
  it('has no one-shots: every hit leaves Santa at least two more', () => {
    for (const attack of ATTACKS) {
      expect(attack.damage, attack.name).toBeLessThanOrEqual(SANTA_TUNING.maxHealth * 0.35);
    }
  });

  it('telegraphs every attack for at least half a second', () => {
    for (const attack of ATTACKS) expect(attack.warning, attack.name).toBeGreaterThanOrEqual(0.5);
    // EMP pulses do no damage but scramble the presents; they are telegraphed too.
    expect(JAMMER.telegraph).toBeGreaterThanOrEqual(0.5);
    expect(RELAY.overload).toBeGreaterThanOrEqual(0.5);
  });

  it('lets one dash clear any telegraphed blast from its center', () => {
    const dash = SANTA_TUNING.dashSpeed * SANTA_TUNING.dashDuration;
    for (const blast of DODGEABLE_BLASTS) expect(dash, blast.name).toBeGreaterThan(blast.radius + SANTA_TUNING.radius);
    expect(SANTA_TUNING.dashInvulnerability).toBeGreaterThan(SANTA_TUNING.dashDuration);
  });

  it('makes cookies worth more than any regular enemy hit', () => {
    const heal = cookies({ x: 0, z: 0 }).heal;
    for (const damage of [TECH_SOLDIER.bulletDamage, SHIELD_OPERATOR.shoveDamage, DRONE.blastDamage]) {
      expect(heal).toBeGreaterThan(damage);
    }
  });
});

describe('balance, measured in the simulation', () => {
  it('drops the regular enemies within about a second of steady fire', () => {
    const soldier = timeToKill(new TechSoldier(at(7), TOWARD_SANTA));
    expect(soldier).toBeGreaterThan(0.5);
    expect(soldier).toBeLessThan(1.5);
    expect(timeToKill(new Drone(at(6)))).toBeLessThan(1);
  });

  it('makes the riot shield matter: flank it, or rip it away with the hook or an EMP', () => {
    expect(timeToKill(new ShieldOperator(at(6), TOWARD_SANTA))).toBe(Infinity);
    expect(timeToKill(new ShieldOperator(at(6), AWAY_FROM_SANTA))).toBeLessThan(1.5);
    const broken = new ShieldOperator(at(6), TOWARD_SANTA);
    broken.breakShield();
    expect(timeToKill(broken)).toBeLessThan(1.5);
  });

  it('lets one present kill a Tech Soldier it hits', () => {
    const soldier = new TechSoldier(at(6), TOWARD_SANTA);
    expect(PRESENT.damage + PRESENT.explosion.damage * 0.9).toBeGreaterThan(TECH_SOLDIER.health);
    expect(timeToKill(soldier, 1, { firing: false, throwPresent: true })).toBeLessThan(1);
  });

  it('makes presents the answer to armor: the rifle barely scratches a launcher battery', () => {
    // Close enough that the battery cannot intercept the presents (inside its minimum range).
    const pointBlank = LAUNCHER.minRange + SANTA_TUNING.radius;
    const battery = () => new LauncherBattery(at(pointBlank), TOWARD_SANTA, LAUNCHER.salvoInterval);
    expect(timeToKill(battery(), 12)).toBe(Infinity);
    expect(timeToKill(battery(), 12, { throwPresent: true })).toBeLessThan(8);
  });

  it('wears an idle Santa down slowly: deaths come from many hits, not from one enemy', () => {
    expect(timeToDie(new TechSoldier(at(7), TOWARD_SANTA))).toBeGreaterThan(15);
    expect(timeToDie(new ShieldOperator(at(4), TOWARD_SANTA))).toBeGreaterThan(10);
    expect(timeToDie(new Drone(at(6)))).toBeGreaterThan(10);
  });
});
