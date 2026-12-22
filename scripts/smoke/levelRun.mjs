// M7 smoke: a scripted run through the EMP level (src/content/levels/emp.ts) from the breach to detonation.
// An autopilot walks the nav grid between goals, fights whatever is close, reads the memory scenes,
// sabotages the relays, then plants, defends and detonates the EMP device. Santa's blood is topped up
// with the `heal` testing cheat and lethal wounds are cancelled by the `undying` one, so the run cannot
// fail on bad luck (it reports how many deaths were cancelled); everything else is played for real.

import { autopilot, frameWaiter } from './pilot.mjs';
import { cheatHeal, cheatUndying, reportPlay, soundCounts } from './telemetry.mjs';

/** The route: three memories picked up on the way, three relays, then the plant site. */
const ROUTE = [
  { name: 'memory fog', x: 19.5, z: 37, until: (s) => s.level.memoriesFound >= 1 },
  { name: 'relay A', x: -15, z: 25.4, interact: true, until: (s) => s.level.relaysDone >= 1 },
  { name: 'relay B', x: 16, z: 4.6, interact: true, until: (s) => s.level.relaysDone >= 2 },
  { name: 'memory carrots', x: -19.5, z: -11.5, until: (s) => s.level.memoriesFound >= 2 },
  { name: 'relay C', x: -15, z: -25.6, interact: true, until: (s) => s.level.relaysDone >= 3 },
  { name: 'memory takeoff', x: 19.5, z: -33.5, until: (s) => s.level.memoriesFound >= 3 },
  { name: 'plant', x: 0, z: -47, interact: true, until: (s) => s.level.step !== 'plant' && s.level.step !== 'relays' },
];
const PLANT = { x: 0, z: -47 };
/** Enemies closer than this get shot at. */
const ENGAGE_RANGE = 11;
/** Presents go to enemies in this band: not so close that the blast is wasted, not past their 13.5-unit flight. */
const PRESENT_MIN_RANGE = 2.5;
const PRESENT_MAX_RANGE = 10;
const RUN_TIMEOUT = 360_000;

export const levelRun = {
  name: 'level',
  query: '?level=emp',
  async run({ page, assert, waitSteps, shot }) {
    const snapshot = () =>
      page.evaluate(() => {
        const g = window.__game;
        return {
          santa: g.santa(),
          enemies: g.enemies(),
          level: g.level(),
          prompt: g.interactPrompt(),
          spirit: g.spirit(),
          hook: g.hookState(),
          offscreen: g.offscreenAttacks(),
          menu: g.menu(),
        };
      });
    const pilot = autopilot(page);
    // The simulation (and its step counter) stands still while a memory scene is open; frames keep coming.
    const waitFrames = frameWaiter(page);

    // Counted from here, so the checks hold when the level is played as part of the whole slice.
    const soundsBefore = await soundCounts(page);
    await cheatUndying(page);
    let cheatHealed = 0;
    let state = await snapshot();
    assert(state.level.step === 'relays', `the level should start on the relays, got ${state.level.step}`);
    assert((await page.evaluate(() => window.__game.mode)) === 'level', 'the level screen should be running');
    await waitSteps(30);
    assert((await page.evaluate(() => window.__game.announcements().length)) >= 1, 'the PA should open the level');
    await shot('level-start');

    const shots = new Set();
    const shotOnce = async (name) => {
      if (shots.has(name)) return;
      shots.add(name);
      await shot(name);
    };
    const deadline = Date.now() + RUN_TIMEOUT;
    let leg = 0;
    while (Date.now() < deadline) {
      state = await snapshot();
      if (state.level.step === 'complete') break;
      if (state.level.sceneOpen) {
        await pilot.release();
        await shotOnce(`level-memory-${state.level.memoriesFound}`);
        await page.keyboard.press('KeyE');
        await waitFrames(45);
        continue;
      }
      if (!state.santa.alive) {
        await pilot.release();
        // Bad luck despite the heals: take the game-over menu's retry.
        if (state.menu?.id === 'gameOver' && !state.menu.locked) await page.keyboard.press('Enter');
        await waitFrames(20);
        continue;
      }
      if (state.santa.hp < 60) cheatHealed += await cheatHeal(page);

      while (leg < ROUTE.length && ROUTE[leg].until(state)) leg++;
      const goal = goalFor(state, leg);
      await fight(page, pilot, state);
      await pilot.walk(goal, state);
      if (goal.interact && state.prompt) await page.keyboard.press('KeyE');

      if (state.level.relaysDone >= 1) await shotOnce('level-relay');
      if (state.level.step === 'defend' && state.level.charge > 0.3) await shotOnce('level-defend');
      if (state.level.step === 'detonate') await shotOnce('level-armed');
      await waitFrames(3);
    }
    await pilot.release();

    state = await snapshot();
    assert(state.level.step === 'complete', `the run did not finish: ${JSON.stringify(state.level)}`);
    const counts = await page.evaluate(() => window.__game.eventCounts());
    assert(state.level.relaysDone === 3, 'all three relays should be down');
    assert(state.level.memoriesFound === 3, 'all three memories should have been found');
    assert((counts.gateOpened ?? 0) === 1, 'the plaza gate should have opened once');
    assert((counts.empDetonated ?? 0) === 1, 'the EMP device should have detonated');
    assert((counts.levelComplete ?? 0) === 1, 'the level should report completion');
    assert((counts.enemyKilled ?? 0) >= 6, `expected real fighting, only ${counts.enemyKilled ?? 0} kills`);
    assert((counts.empPulse ?? 0) >= 4, 'relay and detonation pulses should have gone off');
    assert(state.offscreen === 0, `${state.offscreen} attack(s) started off screen`);
    const music = await page.evaluate(() => window.__game.music());
    assert(music.track.includes('EMP.mp3') && music.playing, `the EMP track should be playing, got ${JSON.stringify(music)}`);
    assert(music.fade === 1, `the music should be back after the memories, fade ${music.fade}`);
    const lines = await page.evaluate(() => window.__game.announcements());
    assert(lines.length >= 8, `expected the PA to follow the objectives, got ${lines.length} lines`);
    const audio = await page.evaluate(() => ({ state: window.__audio.state(), counts: window.__audio.counts() }));
    assert(audio.state === 'running', `the sound effects should be playing, state ${audio.state}`);
    const heard = ['santaRifle', 'magOut', 'magIn', 'throw', 'presentPop', 'enemyHit', 'enemyKilled', 'windup', 'rifle', 'emp', 'sabotage', 'paChime', 'empDetonated', 'levelComplete'];
    const unheard = heard.filter((id) => !(audio.counts[id] > 0));
    assert(unheard.length === 0, `sounds never played: ${unheard.join(', ')}`);
    const bells = (audio.counts.rudolphBell ?? 0) - (soundsBefore.rudolphBell ?? 0);
    assert(bells === 3, `each memory should ring the Rudolph bell once, got ${bells}`);
    const juice = await page.evaluate(() => window.__game.juice());
    assert(juice.hitStops > 0 && juice.heldSeconds < 10, `hit-stop should land but stay short: ${JSON.stringify(juice)}`);
    await reportPlay(page, 'EMP level', cheatHealed);
    await waitFrames(10);
    await shot('level-complete');

    // The closing card leads straight into the boss.
    await page.waitForFunction(() => window.__game.menu()?.id === 'complete' && !window.__game.menu().locked, null, {
      timeout: 30_000,
      polling: 50,
    });
    assert((await page.evaluate(() => window.__game.menu().items[0])) === 'Continue', 'the level card should offer Continue');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game.mode === 'boss' && window.__game.ready, null, { timeout: 60_000, polling: 50 });
    await waitSteps(30);
    const boss = await page.evaluate(() => window.__game.boss());
    assert(boss.phase === 1 && boss.batteries.length === 3, `THE IRON DOME should follow the level: ${JSON.stringify(boss)}`);
    assert((await page.evaluate(() => window.__game.menu())) === null, 'no menu should be left over');
    await shot('level-to-boss');
  },
};

/** M7/M9 smoke: Santa stands in front of the breach guards without fighting back, goes down, and retries from the game-over menu by keyboard. */
export const levelRespawn = {
  name: 'level-respawn',
  query: '?level=emp',
  async run({ page, assert, waitSteps, shot }) {
    const santa = () => page.evaluate(() => window.__game.santa());
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__game.santa().z < 43, null, { timeout: 15_000, polling: 50 });
    await page.keyboard.up('KeyW');
    await page.waitForFunction(() => !window.__game.santa().alive, null, { timeout: 90_000, polling: 50 });
    await page.waitForFunction(() => window.__game.menu()?.id === 'gameOver' && !window.__game.menu().locked, null, {
      timeout: 15_000,
      polling: 50,
    });
    const menu = await page.evaluate(() => window.__game.menu());
    assert(JSON.stringify(menu.items) === JSON.stringify(['Retry from checkpoint', 'Quit to title']), `game-over items: ${menu.items}`);
    assert((await page.evaluate(() => window.__game.level().deaths)) === 1, 'the death should be counted');
    await shot('level-down');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game.santa().alive && window.__game.menu() === null, null, { timeout: 15_000, polling: 50 });
    await waitSteps(10);

    const after = await santa();
    const level = await page.evaluate(() => window.__game.level());
    const guards = await page.evaluate(() => window.__game.enemies().filter((e) => e.type === 'techSoldier' && e.z > 35));
    assert(after.alive && after.hp === 100, `Santa should be back at full health, got ${JSON.stringify(after)}`);
    assert(Math.hypot(after.x, after.z - 55) < 1, `Santa should respawn at the breach checkpoint, got ${after.x}, ${after.z}`);
    assert(level.step === 'relays' && level.checkpoint === 'breach', `unexpected level state ${JSON.stringify(level)}`);
    assert(
      guards.length === 3 && guards.every((g) => g.hp === 100),
      `the uncleared breach guards should be back at full health: ${JSON.stringify(guards)}`,
    );
    const lines = await page.evaluate(() => window.__game.announcements());
    assert(lines.some((l) => l.includes('un-neutralized')), 'the PA should comment on the respawn');
    assert((await page.evaluate(() => window.__game.offscreenAttacks())) === 0, 'an attack started off screen');
    await shot('level-respawned');
  },
};

/** Where to go: the next route leg, or the EMP device once planted. */
function goalFor(state, leg) {
  if (leg < ROUTE.length) return ROUTE[leg];
  const step = state.level.step;
  return { name: step, ...PLANT, interact: step === 'detonate' };
}

/** Shoots the nearest enemy in range, throws presents, hooks shield operators, and uses Silent Night on a crowd. */
async function fight(page, pilot, state) {
  const target = nearestThreat(state);
  await pilot.fire(!!target);
  if (!target) return;
  await pilot.aim(target.x, target.z);
  if (state.santa.presentReady && target.distance > PRESENT_MIN_RANGE && target.distance < PRESENT_MAX_RANGE) await pilot.throwPresent();
  if (target.type === 'shieldOperator' && target.distance < 8.5 && state.hook === 'ready') {
    await page.mouse.down({ button: 'right' });
    await page.mouse.up({ button: 'right' });
  }
  const crowd = state.enemies.filter((e) => Math.hypot(e.x - state.santa.x, e.z - state.santa.z) < 9).length;
  if (state.spirit >= 100 && crowd >= 2) await page.keyboard.press('KeyQ');
}

function nearestThreat(state) {
  let best = null;
  for (const e of state.enemies) {
    const distance = Math.hypot(e.x - state.santa.x, e.z - state.santa.z);
    if (distance > ENGAGE_RANGE) continue;
    if (!best || distance < best.distance) best = { ...e, distance };
  }
  return best;
}
