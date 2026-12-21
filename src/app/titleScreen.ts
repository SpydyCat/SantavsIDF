import { EMP_LEVEL } from '../content/levels/emp';
import { type TitleDebugHook, installDebugHook } from '../debug';
import { button } from '../ui/MenuStack';
import { TitleBackdrop } from '../ui/TitleBackdrop';
import { STAGE_TITLES, type StageId } from './campaign';
import type { Engine } from './Engine';
import { controlsPanel, creditsPanel, settingsPanel } from './menus';

const MAIN_MENU_TRACK = 'Music/01 - Santa VS the IDF official ost - Main Menu.mp3';
const MOTTO = 'Bad kids get coal, but bad adults get LEAD.';

export interface TitleActions {
  newGame(): void;
  continueFrom(stage: StageId): void;
}

/** What one play-through of the slice adds up to. */
export interface RunSummary {
  deaths: number;
  /** What the Iron Dome spent; null if the run never reached it. */
  spend: number | null;
}

/** The title screen: Main Menu track, night sky, and the way into everything else. */
export function startTitle(engine: Engine, actions: TitleActions): () => void {
  const backdrop = openBackdrop(engine);
  const { reached } = engine.save.data.progress;
  const items = [
    ...(reached ? [button(`Continue: ${STAGE_TITLES[reached]}`, () => actions.continueFrom(reached))] : []),
    button(reached ? 'New game' : 'Start', () => actions.newGame()),
    button('Settings', () => engine.menus.push(settingsPanel(engine))),
    button('Controls', () => engine.menus.push(controlsPanel(engine))),
    button('Credits', () => engine.menus.push(creditsPanel(engine))),
  ];
  engine.menus.push({
    id: 'title',
    className: 'menu-title',
    title: 'SANTA VS THE IDF',
    body: [MOTTO, memoriesLine(engine)].filter(Boolean).join('\n'),
    items,
    onBack: null,
  });
  installDebugHook(screenDebug(engine, 'title'));
  return () => backdrop.dispose();
}

/** The end of the vertical slice: the run's numbers, the credits, and back to the title. */
export function startSliceComplete(engine: Engine, run: RunSummary, onTitle: () => void): () => void {
  const backdrop = openBackdrop(engine);
  const lines = [
    'The radar is blind and the Dome is open. The first layer of the machine is down.',
    "More levels and bosses are on the way, built from the community's ideas.",
    '',
    memoriesLine(engine, true),
    `Times Santa went down: ${run.deaths}`,
    ...(run.spend === null ? [] : [`Spent by the Dome: $${run.spend.toLocaleString('en-US')}`]),
  ];
  engine.menus.push({
    id: 'sliceComplete',
    className: 'menu-title',
    kicker: 'END OF THE VERTICAL SLICE',
    title: 'THANK YOU FOR PLAYING',
    body: lines.join('\n'),
    items: [button('Back to title', onTitle), button('Credits', () => engine.menus.push(creditsPanel(engine)))],
    onBack: null,
  });
  installDebugHook(screenDebug(engine, 'sliceComplete'));
  return () => backdrop.dispose();
}

function openBackdrop(engine: Engine): TitleBackdrop {
  engine.music.play(MAIN_MENU_TRACK);
  return new TitleBackdrop(engine.uiRoot);
}

/** "Rudolph memories found: 2 / 3", or nothing before the first one (unless `always`). */
function memoriesLine(engine: Engine, always = false): string {
  const found = engine.save.data.progress.memories.length;
  if (found === 0 && !always) return '';
  return `Rudolph memories found: ${found} / ${EMP_LEVEL.memories.length}`;
}

function screenDebug(engine: Engine, mode: string): TitleDebugHook {
  return {
    mode,
    ready: true,
    frames: 0,
    steps: 0,
    menu: () => engine.menus.state(),
    music: () => ({ track: engine.music.track, playing: engine.music.playing, volume: engine.music.volume }),
  };
}
