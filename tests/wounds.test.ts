import { describe, expect, it } from 'vitest';
import { IDF_ARMOR, stopChance } from '../src/entities/armor';
import { CALIBERS, MUZZLE_HEIGHT } from '../src/entities/ballistics';
import { sideOf, zoneAt } from '../src/entities/body';
import { Drone } from '../src/entities/Drone';
import { Health } from '../src/entities/Health';
import { makeBullet } from '../src/entities/Projectile';
import { TechSoldier } from '../src/entities/TechSoldier';
import { TrainingDummy } from '../src/entities/TrainingDummy';
import { WOUNDS, Wounds, woundPerson } from '../src/entities/Wounds';
import type { GameEvent } from '../src/game/events';
import { Game, type PlayerControls, type ScreenTest } from '../src/game/Game';
import { perimeter } from '../src/world/geometry';

const DT = 1 / 60;
const everywhere: ScreenTest = { isOnScreen: () => true };
const idle: PlayerControls = { move: { x: 0, z: 0 }, aim: null, dash: false, firing: false, throwPresent: false, reload: false, hook: false, special: false, interact: false };

const person = () => new Wounds(new Health(WOUNDS.maxBlood));

function arena(): Game {
  return new Game({ width: 40, depth: 40, groundColor: 0, spawn: { x: 0, z: 0 }, solids: perimeter(40, 40) });
}

function run(game: Game, steps: number, controls: PlayerControls = idle): GameEvent[] {
  const events: GameEvent[] = [];
  for (let i = 0; i < steps; i++) {
    game.step(DT, controls, everywhere);
    events.push(...game.drainEvents());
  }
  return events;
}

describe('body zones', () => {
  it('splits a person into legs, stomach, chest and head from the ground up', () => {
    expect(zoneAt(0.4, 0.3)).toBe('rightLeg');
    expect(zoneAt(0.4, -0.3)).toBe('leftLeg');
    expect(zoneAt(0.95, 0)).toBe('stomach');
    expect(zoneAt(1.3, 0)).toBe('chest');
    expect(zoneAt(1.6, 0)).toBe('head');
  });

  it('puts the arms at the torso\'s sides, and lets rounds past the head and legs', () => {
    expect(zoneAt(1.3, 0.8)).toBe('rightArm');
    expect(zoneAt(0.95, -0.8)).toBe('leftArm');
    expect(zoneAt(1.6, 0.6)).toBeNull();
    expect(zoneAt(0.4, 0.9)).toBeNull();
  });

  it('misses over the head and under the ground', () => {
    expect(zoneAt(1.9, 0)).toBeNull();
    expect(zoneAt(-0.1, 0)).toBeNull();
  });

  it('measures the side from the body\'s own point of view', () => {
    // Facing south (+Z), the body's right hand is to the west (-X).
    expect(sideOf({ x: -0.3, z: -5 }, { x: 0, z: 1 }, { x: 0, z: 0 }, 0.45, 0)).toBeCloseTo(0.3 / 0.45, 9);
    // Turned to face north, the same round passes its left.
    expect(sideOf({ x: -0.3, z: -5 }, { x: 0, z: 1 }, { x: 0, z: 0 }, 0.45, Math.PI)).toBeCloseTo(-0.3 / 0.45, 9);
  });
});

describe('armor', () => {
  it('always stops rounds rated clearly below it, half of those that match it, and none clearly above', () => {
    expect(stopChance(3, 2)).toBe(1);
    expect(stopChance(2, 2)).toBe(0.5);
    expect(stopChance(1, 2)).toBe(0);
    expect(stopChance(IDF_ARMOR.chest ?? 0, CALIBERS['.50'].penetration)).toBe(0);
  });

  it('turns a stopped round into a bruise', () => {
    const wounds = person();
    wounds.armor = { head: 2 };
    const outcome = wounds.takeRound('head', '5.56', 0.4, 0);
    expect(outcome).toEqual({ dealt: WOUNDS.bruise, stopped: true, zone: 'head', fatal: false });
    expect(wounds.dead).toBe(false);
    expect(wounds.takeRound('head', '5.56', 0.6, 0).fatal).toBe(true);
  });
});

describe('wounds', () => {
  it('kills with every head hit that gets through', () => {
    const wounds = person();
    expect(wounds.takeRound('head', '9mm', 0, 0.99)).toMatchObject({ fatal: true, zone: 'head' });
    expect(wounds.cause).toBe('head');
  });

  it('kills with a chest hit as often as the caliber\'s lethality, and bleeds heavily otherwise', () => {
    expect(person().takeRound('chest', '5.56', 0, 0.74).fatal).toBe(true);
    const survivor = person();
    expect(survivor.takeRound('chest', '5.56', 0, 0.76)).toMatchObject({ fatal: false, dealt: WOUNDS.chest.blood });
    expect(survivor.bleeding).toBe(WOUNDS.chest.bleed);
  });

  it('never kills with the first stomach hit, sometimes with the second, always with the third', () => {
    const wounds = person();
    expect(wounds.takeRound('stomach', '.50', 0, 0).fatal).toBe(false);
    expect(wounds.dead).toBe(false);
    const lucky = person();
    lucky.takeRound('stomach', '5.56', 0, 0);
    expect(lucky.takeRound('stomach', '5.56', 0, 0.6).fatal).toBe(false);
    expect(lucky.takeRound('stomach', '5.56', 0, 0.99).fatal).toBe(true);
    const unlucky = person();
    unlucky.takeRound('stomach', '5.56', 0, 0);
    expect(unlucky.takeRound('stomach', '5.56', 0, 0.4).fatal).toBe(true);
  });

  it('makes a wounded leg limp and shortens the dash; two take the dash away', () => {
    const wounds = person();
    expect(wounds.takeRound('leftLeg', '5.56', 0, 0)).toMatchObject({ fatal: false, dealt: WOUNDS.limb.blood });
    expect(wounds.speedFactor).toBe(WOUNDS.legSpeed);
    expect(wounds.dashFactor).toBe(WOUNDS.oneLegDash);
    wounds.takeRound('rightLeg', '5.56', 0, 0);
    expect(wounds.dashFactor).toBe(0);
  });

  it('makes a wounded arm shake the aim and slow the reload', () => {
    const wounds = person();
    wounds.takeRound('rightArm', '5.56', 0, 0);
    expect(wounds.spreadFactor).toBe(1 + WOUNDS.armSpread);
    expect(wounds.reloadFactor).toBe(1 + WOUNDS.armReload);
  });

  it('scales the blood a wound costs with the caliber', () => {
    const wounds = person();
    wounds.takeRound('leftArm', '7.62', 0, 0);
    expect(wounds.blood.current).toBeCloseTo(WOUNDS.maxBlood - WOUNDS.limb.blood * CALIBERS['7.62'].blood, 9);
  });

  it('bleeds until dressed, and bleeding out kills', () => {
    const wounds = person();
    wounds.takeRound('leftLeg', '5.56', 0, 0);
    wounds.takeRound('chest', '5.56', 0, 0.99);
    const bleeding = WOUNDS.limb.bleed + WOUNDS.chest.bleed;
    expect(wounds.bleeding).toBe(bleeding);
    const before = wounds.blood.current;
    wounds.update(2);
    expect(wounds.blood.current).toBeCloseTo(before - 2 * bleeding, 9);
    wounds.update(1000);
    expect(wounds.dead).toBe(true);
    expect(wounds.cause).toBe('bloodLoss');
  });

  it('dresses wounds: the bleeding stops and the limp eases, but the wound stays', () => {
    const wounds = person();
    wounds.takeRound('leftLeg', '5.56', 0, 0);
    expect(wounds.needsDressing).toBe(true);
    wounds.dress();
    expect(wounds.bleeding).toBe(0);
    expect(wounds.needsDressing).toBe(false);
    expect(wounds.speedFactor).toBe(WOUNDS.dressedLegSpeed);
    // A new hit on the same leg opens it again.
    wounds.takeRound('leftLeg', '5.56', 0, 0);
    expect(wounds.needsDressing).toBe(true);
    expect(wounds.speedFactor).toBe(WOUNDS.legSpeed);
  });

  it('kills near a blast\'s center, and wounds the leg facing it further out', () => {
    const near = person();
    expect(near.takeBlast(30, true, 'leftLeg').fatal).toBe(true);
    expect(near.cause).toBe('blast');
    const far = person();
    far.takeBlast(12, false, 'rightLeg');
    expect(far.hitsOn('rightLeg')).toBe(1);
    expect(far.hitsOn('stomach')).toBe(0);
    const bad = person();
    bad.takeBlast(WOUNDS.blastStomachBlood, false, 'rightLeg');
    expect(bad.hitsOn('stomach')).toBe(1);
  });

  it('leaves the shrapnel in the leg on the blast\'s side', () => {
    const wounds = person();
    // Facing south, a blast to the west is on the right.
    woundPerson(wounds, { kind: 'explosion', damage: 10, from: { x: -2, z: 0 } }, { x: 0, z: 0 }, 0);
    expect(wounds.hitsOn('rightLeg')).toBe(1);
  });

  it('only bruises for blows, and EMP pulses do nothing to people', () => {
    const wounds = person();
    expect(woundPerson(wounds, { kind: 'melee', damage: 12, from: { x: 0, z: 1 } }, { x: 0, z: 0 }, 0)).toEqual({ dealt: 12, blocked: false, zone: null });
    expect(woundPerson(wounds, { kind: 'emp', damage: 0, from: { x: 0, z: 1 } }, { x: 0, z: 0 }, 0).dealt).toBe(0);
    expect(wounds.bleeding).toBe(0);
  });

  it('lets the undying test cheat cancel a death and count it', () => {
    const wounds = person();
    wounds.undying = true;
    wounds.takeRound('leftLeg', '5.56', 0, 0);
    expect(wounds.takeRound('head', '5.56', 0, 0).fatal).toBe(false);
    expect(wounds.dead).toBe(false);
    expect(wounds.blood.current).toBe(1);
    expect(wounds.bleeding).toBe(0);
    expect(wounds.cheatedDeaths).toBe(1);
  });
});

describe('rounds in the air', () => {
  it('a round that dips into the ground stops there and never reaches the target', () => {
    const game = arena();
    const dummy = new TrainingDummy({ x: 0, z: 10 });
    game.addEnemy(dummy);
    game.santa.pos = { x: 0, z: -15 };
    game.projectiles.push(makeBullet({ x: 0, z: 0 }, { x: 0, z: 1 }, 20, -MUZZLE_HEIGHT / 4));
    const events = run(game, 60);
    expect(events.filter((e) => e.type === 'roundGrounded')).toHaveLength(1);
    expect(dummy.health.current).toBe(dummy.health.max);
  });

  it('Santa\'s rounds climb to a drone in front of him', () => {
    const game = arena();
    const drone = new Drone({ x: 0, z: 5 });
    drone.stun(10);
    game.addEnemy(drone);
    run(game, 30, { ...idle, aim: { x: 0, z: 1 }, firing: true });
    expect(drone.alive).toBe(false);
  });

  it('a Tech Soldier\'s helmet and plate spark off some of Santa\'s rounds', () => {
    const game = arena();
    const soldier = new TechSoldier({ x: 0, z: 6 }, Math.PI);
    soldier.stun(30);
    game.addEnemy(soldier);
    const hits: GameEvent[] = [];
    for (let i = 0; i < 600 && soldier.alive; i++) {
      hits.push(...run(game, 1, { ...idle, aim: { x: 0, z: 1 }, firing: true }).filter((e) => e.type === 'enemyHit'));
      soldier.health.heal(WOUNDS.maxBlood);
    }
    const sparked = hits.filter((e) => e.type === 'enemyHit' && e.blocked);
    expect(sparked.length).toBeGreaterThan(0);
    expect(sparked.every((e) => e.type === 'enemyHit' && (e.zone === 'head' || e.zone === 'chest'))).toBe(true);
  });
});
