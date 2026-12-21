import { IRON_DOME } from '../content/bosses/ironDome';
import { EMP_LEVEL } from '../content/levels/emp';
import { ACT_0 } from '../content/story/act0';
import { startBoss } from './bossScreen';
import { STAGES, type StageId, nextStage } from './campaign';
import type { Engine } from './Engine';
import { startIntro } from './introScreen';
import { startLevel } from './levelScreen';
import type { StageExits, StageSummary } from './missionMenus';
import { type RunSummary, startSliceComplete, startTitle } from './titleScreen';

type StageScreen = (engine: Engine, exits: StageExits) => () => void;

const STAGE_SCREENS: Record<StageId, StageScreen> = {
  emp: (engine, exits) => startLevel(engine, EMP_LEVEL, exits),
  ironDome: (engine, exits) => startBoss(engine, IRON_DOME, exits),
};

/**
 * Which screen is running, and what comes next: Title → Act 0 → EMP →
 * THE IRON DOME → slice complete → Title. Each screen is stopped before the
 * next one starts.
 */
export class GameFlow {
  private stopScreen: (() => void) | null = null;
  private run: RunSummary = { deaths: 0, spend: null };

  constructor(private readonly engine: Engine) {}

  title(): void {
    this.show(() =>
      startTitle(this.engine, {
        newGame: () => this.newGame(),
        continueFrom: (stage) => this.startRun(stage),
      }),
    );
  }

  /** Act 0, then the first stage. */
  newGame(): void {
    this.show(() => startIntro(this.engine, ACT_0, () => this.startRun(STAGES[0])));
  }

  /** A fresh run from `stage`: Continue on the title, or a dev query string. */
  startRun(stage: StageId): void {
    this.run = { deaths: 0, spend: null };
    this.play(stage);
  }

  private play(stage: StageId): void {
    this.engine.save.reach(stage);
    const exits: StageExits = {
      onComplete: (summary) => this.finishStage(stage, summary),
      onQuit: () => this.title(),
    };
    this.show(() => STAGE_SCREENS[stage](this.engine, exits));
  }

  private finishStage(stage: StageId, summary: StageSummary): void {
    this.run.deaths += summary.deaths;
    if (summary.spend !== undefined) this.run.spend = summary.spend;
    const next = nextStage(stage);
    if (next) {
      this.play(next);
      return;
    }
    this.engine.save.completeSlice();
    this.show(() => startSliceComplete(this.engine, this.run, () => this.title()));
  }

  private show(start: () => () => void): void {
    this.stopScreen?.();
    this.engine.menus.clear();
    this.stopScreen = start();
  }
}
