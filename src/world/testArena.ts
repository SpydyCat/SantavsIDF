import { angleOf } from '../core/math';
import { type Device, EmpCanister, JammerPylon, Relay } from '../entities/devices';
import { Drone } from '../entities/Drone';
import type { Enemy } from '../entities/Enemy';
import { FpvDrone } from '../entities/FpvDrone';
import { ShieldOperator } from '../entities/ShieldOperator';
import { TechSoldier } from '../entities/TechSoldier';
import { TrainingDummy } from '../entities/TrainingDummy';
import { type LevelGeometry, crate, fence, perimeter, prop, wall } from './geometry';

/** Positions of the training dummies; smoke tests aim at these. */
export const TEST_DUMMY_SPOTS = [
  { x: 2, z: 5 },
  { x: -8, z: 2 },
  { x: 4, z: -8 },
] as const;

export function testArenaEnemies(): Enemy[] {
  return TEST_DUMMY_SPOTS.map((spot) => new TrainingDummy(spot));
}

/**
 * The EMP level's squad in the test yard (?sandbox=encounter): two Tech
 * Soldiers, a Shield Operator and a Drone, already hunting Santa.
 */
export function testEncounterEnemies(): Enemy[] {
  const facingOrigin = (x: number, z: number) => angleOf({ x: -x, z: -z });
  const squad: Enemy[] = [
    new TechSoldier({ x: 14, z: -9 }, facingOrigin(14, -9)),
    new TechSoldier({ x: -14, z: 2 }, facingOrigin(-14, 2)),
    new ShieldOperator({ x: 4, z: 10 }, facingOrigin(4, 10)),
    new Drone({ x: -6, z: -13 }),
  ];
  for (const enemy of squad) enemy.alert();
  return squad;
}

/** Where the EMP sandbox puts its devices; smoke tests walk to and aim at these. */
export const TEST_EMP_SPOTS = {
  canister: { x: 3, z: 5 },
  /** Close enough to the first canister to be set off by its pulse. */
  chainedCanister: { x: 6.5, z: 7 },
  relay: { x: -9, z: 0 },
  /** Off screen from the spawn, so it stays quiet until Santa goes near it. */
  jammer: { x: 16, z: -13 },
} as const;

/**
 * The EMP sandbox (?sandbox=emp): a Shield Operator and a Drone standing by a
 * pair of EMP canisters, a relay to sabotage and a jammer pylon.
 */
export function testEmpSetup(): { enemies: Enemy[]; devices: Device[] } {
  const spots = TEST_EMP_SPOTS;
  return {
    // Both close in on Santa from about 30° either side of the canister, so they stay
    // inside its pulse without wandering into the line of fire.
    enemies: [new ShieldOperator({ x: 6, z: 3.5 }, angleOf({ x: -6, z: -3.5 })), new Drone({ x: -0.5, z: 6.5 })],
    devices: [
      new EmpCanister(spots.canister),
      new EmpCanister(spots.chainedCanister),
      new Relay(spots.relay),
      new JammerPylon(spots.jammer),
    ],
  };
}

/**
 * The drone range (?sandbox=drones): Santa starts in a closed, roofless
 * bunker that no soldier can see into or reach. A kamikaze drone comes in
 * from the north; once it is gone, the two soldiers outside call a bomb
 * drone on him. Smoke tests watch both and shoot them down.
 */
export function testDronesSetup(): { level: LevelGeometry; enemies: Enemy[] } {
  const soldiers = [new TechSoldier({ x: 9, z: -7 }, angleOf({ x: -9, z: 7 })), new TechSoldier({ x: -9, z: -7 }, angleOf({ x: 9, z: 7 }))];
  for (const soldier of soldiers) soldier.alert();
  return {
    level: {
      width: 40,
      depth: 30,
      groundColor: 0x6f6a62,
      spawn: { x: 0, z: 0 },
      solids: [...perimeter(40, 30), wall(0, -3.3, 7.2, 0.6), wall(0, 3.3, 7.2, 0.6), wall(-3.3, 0, 0.6, 6), wall(3.3, 0, 0.6, 6)],
    },
    enemies: [...soldiers, new FpvDrone({ x: 0, z: -13 })],
  };
}

/**
 * A small walled yard for testing movement and combat before real levels exist.
 * Smoke tests rely on these numbers: Santa spawns at the origin, and the wall
 * directly to his right starts at x = 8.
 */
export function testArena(): LevelGeometry {
  return {
    width: 40,
    depth: 30,
    groundColor: 0x6f6a62,
    spawn: { x: 0, z: 0 },
    solids: [
      ...perimeter(40, 30),
      wall(8.5, 0, 1, 8),
      wall(-6, -6, 8, 1),
      crate(-4, 4),
      crate(-2.6, 4.2, 1.2, 'crateB'),
      crate(4, -3, 1.6, 'crateC'),
      crate(12, 6, 1.4, 'crateB'),
      crate(13.4, 6.4, 1.2),
      fence(-5, -11, 14, 0.2),
      prop('containerGreen', -14, 9, 5.7, 2.56, 2.6),
      prop('barrierSingle', 12, -6, 3, 1.05, 1.0),
    ],
  };
}
