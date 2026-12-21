import { Music } from '../audio/Music';
import { ironDomeEnding } from '../content/bosses/ironDome';
import type { BossDebugHook } from '../debug';
import { type IronDomeDefinition, IronDomeRunner } from '../game/IronDomeRunner';
import type { PlayEvent } from '../game/Mission';
import { BossHud } from '../ui/BossHud';
import { LevelHud } from '../ui/LevelHud';
import type { Engine } from './Engine';
import { pathQuery } from './pathQuery';
import { runPlay } from './playLoop';

const PHASE_NAMES = ['LAUNCHER BATTERIES', 'MOBILE RADAR', 'THE DOME'];

/** The whole arena stays readable: a wider view, leaning toward the dome. */
const BOSS_VIEW = { width: 30, depth: 19 };
const DOME_PULL = 0.3;

/** Plays THE IRON DOME: the shared play loop plus the boss bar, the dome's voice and the music. */
export function startBoss(engine: Engine, fight: IronDomeDefinition): void {
  const runner = new IronDomeRunner(fight);
  const hud = new LevelHud(engine.uiRoot, 'BOSS', { speaker: 'IRON DOME', boss: true });
  const bossHud = new BossHud(engine.uiRoot, fight.title, PHASE_NAMES);
  const music = new Music();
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
      case 'santaDied':
        hud.showCard('SANTA IS DOWN', 'Back to the start of this phase...');
        break;
      case 'respawned':
        hud.showCard(null);
        break;
      case 'levelComplete':
        hud.showCard('THE DOME CRACKED', ironDomeEnding(runner.spend));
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
    music: () => ({ track: music.track, playing: music.playing }),
  };

  runPlay(engine, runner, {
    debug,
    camera: { minView: BOSS_VIEW, anchor: fight.dome, pull: DOME_PULL },
    onFrame: ({ dt, events }) => {
      for (const event of events) react(event);
      hud.setObjective(runner.objectiveText());
      hud.update(dt);
      bossHud.update(runner.phase, runner.phaseHealth, runner.spend);
    },
  });
}
