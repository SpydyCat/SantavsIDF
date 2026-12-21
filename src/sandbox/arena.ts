import type { Engine } from '../app/Engine';
import { gameSource, runPlay } from '../app/playLoop';
import type { Device } from '../entities/devices';
import type { Enemy } from '../entities/Enemy';
import { Game } from '../game/Game';
import { testArena, testArenaEnemies, testEmpSetup, testEncounterEnemies } from '../world/testArena';

export const ARENA_VARIANTS = ['dummies', 'encounter', 'emp'] as const;
export type ArenaVariant = (typeof ARENA_VARIANTS)[number];

function arenaSetup(variant: ArenaVariant): { enemies: Enemy[]; devices: Device[] } {
  switch (variant) {
    case 'dummies':
      return { enemies: testArenaEnemies(), devices: [] };
    case 'encounter':
      return { enemies: testEncounterEnemies(), devices: [] };
    case 'emp':
      return testEmpSetup();
  }
}

/** The test yard: training dummies, a live enemy squad, or EMP devices. */
export function startArena(engine: Engine, variant: ArenaVariant): void {
  const game = new Game(testArena());
  const { enemies, devices } = arenaSetup(variant);
  for (const enemy of enemies) game.addEnemy(enemy);
  for (const device of devices) game.addDevice(device);
  runPlay(engine, gameSource(game));
}
