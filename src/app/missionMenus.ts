import type { CauseOfDeath } from '../entities/Wounds';
import type { Mission } from '../game/Mission';
import { button } from '../ui/MenuStack';
import type { Engine } from './Engine';
import { controlsPanel, settingsPanel } from './menus';
import type { PlaySource } from './playLoop';

/** What a finished stage reports for the slice-complete screen. */
export interface StageSummary {
  deaths: number;
  /** What the Iron Dome spent (boss stages only). */
  spend?: number;
}

/** Where a level or boss screen goes next. The flow decides what that means. */
export interface StageExits {
  /** The stage is won and its closing card dismissed. */
  onComplete(summary: StageSummary): void;
  onQuit(): void;
}

export interface MissionMenuText {
  /** "Retry from checkpoint" or "Restart phase". */
  retry: string;
  /** The game-over card's line under SANTA IS DOWN. */
  gameOverBody: string;
}

/** The game-over card's first line: what killed Santa. Jolly does not stop a bullet. */
const CAUSE_LINES: Record<CauseOfDeath, string> = {
  head: 'Headshot. Jolly does not stop a bullet.',
  chest: 'Shot through the chest.',
  stomach: 'Gut-shot one time too many. Christmas is ruined.',
  blast: 'Caught at the heart of the blast.',
  bloodLoss: 'Bled out. Dress your wounds: H / D-pad down.',
};

/** Seconds the game-over and complete cards ignore input, so a held fire or dash cannot skip them. */
const CARD_READ_LOCK = 0.8;

/** The mission as the play loop sees it: also held while any menu is open. */
export function missionSource(runner: Mission, engine: Engine): PlaySource {
  return {
    get game() {
      return runner.game;
    },
    get paused() {
      return runner.paused || engine.menus.open;
    },
    update: (dt, controls, screen) => runner.update(dt, controls, screen),
    drainEvents: () => runner.drainEvents(),
  };
}

/** The pause menu, the game-over card and the mission-complete card, shared by every level and boss. */
export class MissionMenus {
  constructor(
    private readonly engine: Engine,
    private readonly runner: Mission,
    private readonly text: MissionMenuText,
    private readonly exits: StageExits,
  ) {}

  pause(): void {
    const { menus } = this.engine;
    if (this.runner.paused || menus.open) return;
    menus.push({
      id: 'pause',
      title: 'PAUSED',
      items: [
        button('Resume', () => menus.pop()),
        // Once the mission is won there is nothing left to retry.
        ...(this.runner.canRetry ? [button(this.text.retry, () => this.retry())] : []),
        button('Settings', () => menus.push(settingsPanel(this.engine))),
        button('Controls', () => menus.push(controlsPanel(this.engine))),
        button('Quit to title', () => this.exits.onQuit()),
      ],
    });
  }

  gameOver(): void {
    this.engine.menus.push({
      id: 'gameOver',
      title: 'SANTA IS DOWN',
      body: this.gameOverBody(),
      items: [button(this.text.retry, () => this.retry()), button('Quit to title', () => this.exits.onQuit())],
      onBack: null,
      readLock: CARD_READ_LOCK,
    });
  }

  /** What killed Santa (when known), then the stage's own line. */
  private gameOverBody(): string {
    const cause = this.runner.game.santa.wounds.cause;
    return cause ? `${CAUSE_LINES[cause]}\n${this.text.gameOverBody}` : this.text.gameOverBody;
  }

  complete(title: string, body: string, summary: StageSummary): void {
    this.engine.menus.push({
      id: 'complete',
      title,
      body,
      items: [button('Continue', () => this.exits.onComplete(summary))],
      onBack: null,
      readLock: CARD_READ_LOCK,
    });
  }

  private retry(): void {
    this.engine.menus.clear();
    this.runner.retry();
  }
}
