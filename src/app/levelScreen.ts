import { Music } from '../audio/Music';
import type { Vec2 } from '../core/math';
import type { LevelDebugHook } from '../debug';
import type { Game } from '../game/Game';
import type { LevelDefinition } from '../game/level';
import { LevelRunner, type PlayEvent } from '../game/LevelRunner';
import { MemoryBells } from '../render/views/MemoryBells';
import { LevelHud } from '../ui/LevelHud';
import { MemoryScene } from '../ui/MemoryScene';
import { SignLabels } from '../ui/SignLabels';
import { NavGrid } from '../world/NavGrid';
import type { Engine } from './Engine';
import { runPlay } from './playLoop';

/** Plays one level: the shared play loop plus the level's objective HUD, PA, memories, signs and music. */
export function startLevel(engine: Engine, level: LevelDefinition): void {
  const runner = new LevelRunner(level);
  const levelHud = new LevelHud(engine.uiRoot, level.title);
  const scene = new MemoryScene(engine.uiRoot);
  const signs = new SignLabels(engine.uiRoot, level.signs);
  const bells = new MemoryBells(engine.stage.scene, engine.assets, level.memories);
  const music = new Music();
  music.play(level.music);
  const announcements: string[] = [];
  const paths = pathQuery();

  const react = (event: PlayEvent): void => {
    switch (event.type) {
      case 'announcement':
        levelHud.announce(event.text);
        announcements.push(event.text);
        break;
      case 'checkpoint':
        levelHud.showToast('CHECKPOINT');
        break;
      case 'memoryFound': {
        const memory = level.memories.find((m) => m.id === event.id);
        if (memory) scene.show(memory);
        break;
      }
      case 'santaDied':
        levelHud.showCard('SANTA IS DOWN', 'Back to the last checkpoint...');
        break;
      case 'respawned':
        levelHud.showCard(null);
        break;
      case 'levelComplete':
        levelHud.showCard('SECTOR BLIND', completionText(runner));
        break;
      default:
        break;
    }
  };

  const debug: Partial<LevelDebugHook> = {
    mode: 'level',
    level: () => ({
      step: runner.step,
      objective: runner.objectiveText(),
      relaysDone: runner.relaysDone.size,
      checkpoint: runner.checkpoint.id,
      deaths: runner.deaths,
      memoriesFound: runner.memoriesFound.size,
      charge: runner.empBomb?.progress ?? 0,
      contested: runner.empBomb?.contested ?? false,
      sceneOpen: scene.open,
    }),
    pathDirection: (x, z) => paths(runner.game, { x, z }),
    announcements: () => [...announcements],
    signsVisible: () => signs.visibleCount,
    music: () => ({ track: music.track, playing: music.playing }),
  };

  runPlay(engine, runner, {
    debug,
    onFrame: ({ dt, events, pressedWhilePaused, project }) => {
      for (const event of events) react(event);
      if (scene.open && scene.update(dt, pressedWhilePaused)) runner.closeScene();
      levelHud.setObjective(runner.objectiveText());
      levelHud.update(dt);
      signs.update(runner.game.santa.pos, project);
      bells.update(runner.memoriesFound, runner.game.time);
    },
  });
}

function completionText(runner: LevelRunner): string {
  const found = runner.memoriesFound.size;
  const total = runner.level.memories.length;
  return [
    "Sector 7's air defenses are down. Nothing in the sky can be seen from here now.",
    `Rudolph memories found: ${found} / ${total}`,
    'Next: THE IRON DOME',
  ].join('\n');
}

/**
 * Walking directions for the scripted playthrough: a nav grid over the
 * current solids (rebuilt when a gate opens or Santa respawns), queried from
 * Santa's position. Changes nothing in the game.
 */
function pathQuery(): (game: Game, target: Vec2) => Vec2 | null {
  let solids: Game['solids'] | null = null;
  let grid: NavGrid | null = null;
  return (game, target) => {
    if (!grid || solids !== game.solids) {
      solids = game.solids;
      grid = new NavGrid(game.level.width, game.level.depth, game.solids, 0.5);
    }
    grid.update(target);
    return grid.direction(game.santa.pos);
  };
}
