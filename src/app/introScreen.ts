import type { StoryBeat } from '../content/story/act0';
import { type StoryDebugHook, installDebugHook } from '../debug';
import { type PanelSpec, button } from '../ui/MenuStack';
import type { Engine } from './Engine';

/** A moment on each card before a press moves on, so a double press cannot skip one unread. */
const CARD_READ_LOCK = 0.4;

/**
 * A story told in cards (Act 0), played in silence except for the Rudolph
 * bell. Continue moves on; Skip or Esc jumps to the end. `onDone` runs once.
 */
export function startIntro(engine: Engine, story: readonly StoryBeat[], onDone: () => void): () => void {
  engine.music.stop();
  let index = 0;
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    onDone();
  };
  const ringBell = (): void => {
    const delay = story[index]?.bell;
    if (delay !== undefined) engine.sfx.play('rudolphBell', { delay });
  };
  const next = (): void => {
    index++;
    if (index >= story.length) return finish();
    engine.menus.replace(card(story, index, next, finish));
    ringBell();
  };
  engine.menus.push(card(story, 0, next, finish));
  ringBell();
  const debug: StoryDebugHook = {
    mode: 'story',
    ready: true,
    frames: 0,
    steps: 0,
    menu: () => engine.menus.state(),
    music: () => ({ track: engine.music.track, playing: engine.music.playing, volume: engine.music.volume }),
    story: () => ({ beat: index + 1, total: story.length }),
  };
  installDebugHook(debug);
  return () => engine.menus.clear();
}

function card(story: readonly StoryBeat[], index: number, next: () => void, skip: () => void): PanelSpec {
  const beat = story[index]!;
  const last = index === story.length - 1;
  const body = document.createElement('div');
  body.className = 'story-lines';
  beat.lines.forEach((line, i) => {
    const el = document.createElement('div');
    el.className = 'story-line';
    el.textContent = line;
    el.style.animationDelay = `${(i * 0.35).toFixed(2)}s`;
    body.append(el);
  });
  return {
    id: 'story',
    className: `menu-story story-${beat.style}`,
    kicker: beat.kicker,
    body,
    items: [button(last ? 'Begin' : 'Continue', next), ...(last ? [] : [button('Skip intro', skip)])],
    onBack: skip,
    readLock: CARD_READ_LOCK,
  };
}
