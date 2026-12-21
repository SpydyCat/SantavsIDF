import { angleOf } from '../core/math';
import { Drone } from '../entities/Drone';
import type { Enemy } from '../entities/Enemy';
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
