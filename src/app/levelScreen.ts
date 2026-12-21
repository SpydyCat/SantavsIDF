import { MOTIF_RETURN, rudolphMotif } from '../audio/motif';
import type { LevelDebugHook } from '../debug';
import type { LevelDefinition } from '../game/level';
import { LevelRunner } from '../game/LevelRunner';
import type { PlayEvent } from '../game/Mission';
import { MemoryBells } from '../render/views/MemoryBells';
import { LevelHud } from '../ui/LevelHud';
import { MemoryScene } from '../ui/MemoryScene';
import { SignLabels } from '../ui/SignLabels';
import type { Engine } from './Engine';
import { MissionMenus, type StageExits, missionSource } from './missionMenus';
import { pathQuery } from './pathQuery';
import { runPlay } from './playLoop';

/**
 * Plays one level: the shared play loop plus the level's objective HUD, PA,
 * memories, signs, music and menus. Returns a function that ends it.
 */
export function startLevel(engine: Engine, level: LevelDefinition, exits: StageExits): () => void {
  const runner = new LevelRunner(level);
  const menus = new MissionMenus(
    engine,
    runner,
    { retry: 'Retry from checkpoint', gameOverBody: 'The last checkpoint is still standing.' },
    exits,
  );
  const levelHud = new LevelHud(engine.uiRoot, level.title, {
    onPause: () => menus.pause(),
    onBannerOpen: () => engine.sfx.play('paChime'),
  });
  const scene = new MemoryScene(engine.uiRoot);
  const signs = new SignLabels(engine.uiRoot, level.signs);
  const bells = new MemoryBells(engine.stage.scene, engine.assets, level.memories);
  const { music } = engine;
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
        engine.save.findMemory(event.id);
        const memory = level.memories.find((m) => m.id === event.id);
        if (memory) {
          scene.show(memory);
          rudolphMotif(music, engine.sfx);
        }
        break;
      }
      case 'gameOver':
        menus.gameOver();
        break;
      case 'levelComplete':
        menus.complete('SECTOR BLIND', completionText(runner), { deaths: runner.deaths });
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
    music: () => ({ track: music.track, playing: music.playing, fade: music.fadeLevel }),
  };

  const stopPlay = runPlay(engine, missionSource(runner, engine), {
    debug,
    onPause: () => menus.pause(),
    onFrame: ({ dt, events, pressedWhilePaused, project }) => {
      for (const event of events) react(event);
      if (scene.open && scene.update(dt, pressedWhilePaused)) {
        runner.closeScene();
        music.fadeTo(1, MOTIF_RETURN);
      }
      levelHud.setObjective(runner.objectiveText());
      levelHud.update(dt);
      signs.update(runner.game.santa.pos, project);
      bells.update(runner.memoriesFound, runner.game.time);
    },
  });

  return () => {
    stopPlay();
    levelHud.dispose();
    scene.dispose();
    signs.dispose();
    bells.dispose();
  };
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
