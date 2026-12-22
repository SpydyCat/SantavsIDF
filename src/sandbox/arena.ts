import type { Engine } from '../app/Engine';
import type { GunBuild } from '../content/gunParts';
import { gameSource, runPlay } from '../app/playLoop';
import type { Device } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import { Game } from '../game/Game';
import type { LevelGeometry } from '../world/geometry';
import { testArena, testArenaEnemies, testDronesSetup, testEmpSetup, testEncounterEnemies } from '../world/testArena';

export const ARENA_VARIANTS = ['dummies', 'encounter', 'emp', 'drones'] as const;
export type ArenaVariant = (typeof ARENA_VARIANTS)[number];

interface ArenaSetup {
  level: LevelGeometry;
  enemies: Enemy[];
  devices: Device[];
}

function arenaSetup(variant: ArenaVariant): ArenaSetup {
  switch (variant) {
    case 'dummies':
      return { level: testArena(), enemies: testArenaEnemies(), devices: [] };
    case 'encounter':
      return { level: testArena(), enemies: testEncounterEnemies(), devices: [] };
    case 'emp':
      return { level: testArena(), ...testEmpSetup() };
    case 'drones':
      return { ...testDronesSetup(), devices: [] };
  }
}

/** The test yard: training dummies, a live enemy squad, EMP devices, or the drone range. Santa carries `gun` (default: the starting rifle). */
export function startArena(engine: Engine, variant: ArenaVariant, gun?: GunBuild): void {
  const { level, enemies, devices } = arenaSetup(variant);
  const game = new Game(level, { gun });
  for (const enemy of enemies) game.addEnemy(enemy);
  for (const device of devices) game.addDevice(device);
  runPlay(engine, gameSource(game));
}
