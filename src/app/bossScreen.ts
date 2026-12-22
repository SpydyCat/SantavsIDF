import { rudolphMotif } from '../audio/motif';
import { ironDomeEnding } from '../content/bosses/ironDome';
import type { BossDebugHook } from '../debug';
import { type IronDomeDefinition, IronDomeRunner } from '../game/IronDomeRunner';
import type { PlayEvent } from '../game/Mission';
import { BossHud } from '../ui/BossHud';
import { LevelHud } from '../ui/LevelHud';
import type { Engine } from './Engine';
import { MissionMenus, type StageExits, missionSource } from './missionMenus';
import { pathQuery } from './pathQuery';
import { runPlay } from './playLoop';

const PHASE_NAMES = ['LAUNCHER BATTERIES', 'MOBILE RADAR', 'THE DOME'];
/** Seconds after the ending card opens before the Rudolph bell, once the level-complete fanfare has finished. */
const ENDING_BELL_DELAY = 1.6;

/** The whole arena stays readable: a wider view, leaning toward the dome. */
const BOSS_VIEW = { width: 30, depth: 19 };
const DOME_PULL = 0.3;

/**
 * Plays THE IRON DOME: the shared play loop plus the boss bar, the dome's
 * voice, the music and the menus. Returns a function that ends it.
 */
export function startBoss(engine: Engine, fight: IronDomeDefinition, exits: StageExits): () => void {
  const runner = new IronDomeRunner(fight);
  const menus = new MissionMenus(
    engine,
    runner,
    { retry: 'Restart phase', gameOverBody: 'The Dome thanks you for your contribution to its budget.' },
    exits,
  );
  const hud = new LevelHud(engine.uiRoot, 'BOSS', {
    speaker: 'IRON DOME',
    boss: true,
    onPause: () => menus.pause(),
    onBannerOpen: () => engine.sfx.play('paChime'),
  });
  const bossHud = new BossHud(engine.uiRoot, fight.title, PHASE_NAMES);
  const { music } = engine;
  music.play(fight.music);
  const announcements: string[] = [];
  const paths = pathQuery();

  const react = (event: PlayEvent): void => {
    switch (event.type) {
      case 'announcement':
        hud.announce(event.text);
        announcements.push(event.text);
        break;
      case 'bossPhase':
        // Hints still queued from the last phase are stale; each phase opens on its own line.
        hud.interruptAnnouncements();
        if (event.phase <= PHASE_NAMES.length) hud.showToast(`PHASE ${event.phase}`);
        break;
      case 'gameOver':
        menus.gameOver();
        break;
      case 'levelComplete':
        menus.complete('THE DOME CRACKED', ironDomeEnding(runner.spend), { deaths: runner.deaths, spend: runner.spend });
        // The ending card waits for a red glow that does not come; the bell rings after the fanfare.
        rudolphMotif(music, engine.sfx, ENDING_BELL_DELAY);
        break;
      default:
        break;
    }
  };

  const debug: Partial<BossDebugHook> = {
    mode: 'boss',
    boss: () => {
      const core = runner.core;
      const truck = runner.truck;
      return {
        phase: runner.phase,
        phaseHealth: runner.phaseHealth,
        objective: runner.objectiveText(),
        deaths: runner.deaths,
        spend: runner.spend,
        interceptions: runner.interceptions,
        complete: runner.complete,
        dome: {
          x: core.pos.x,
          z: core.pos.z,
          state: core.state,
          overload: core.overload,
          ringCharge: core.ringCharge,
          shellRadius: core.shell.radius,
          gapAngle: core.shell.gapAngle,
          gapHalfWidth: core.shell.gapHalfWidth,
        },
        batteries: runner.batteries
          .filter((b) => b.alive)
          .map((b) => ({ x: b.pos.x, z: b.pos.z, hp: b.health.current, magazine: b.magazine })),
        truck:
          truck && truck.alive
            ? { x: truck.pos.x, z: truck.pos.z, hp: truck.health.current, state: truck.state, scrambled: truck.scrambled }
            : null,
      };
    },
    pathDirection: (x, z) => paths(runner.game, { x, z }),
    announcements: () => [...announcements],
    music: () => ({ track: music.track, playing: music.playing, fade: music.fadeLevel }),
  };

  const stopPlay = runPlay(engine, missionSource(runner, engine), {
    debug,
    onPause: () => menus.pause(),
    camera: { minView: BOSS_VIEW, anchor: fight.dome, pull: DOME_PULL },
    onFrame: ({ dt, events }) => {
      for (const event of events) react(event);
      hud.setObjective(runner.objectiveText());
      hud.update(dt);
      bossHud.update(runner.phase, runner.phaseHealth, runner.spend);
    },
  });

  return () => {
    stopPlay();
    hud.dispose();
    bossHud.dispose();
  };
}
