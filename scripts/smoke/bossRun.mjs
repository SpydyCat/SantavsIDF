// M8 smoke: a scripted kill of THE IRON DOME (src/content/bosses/ironDome.ts), all three phases.
// Phase 1: walk inside each battery's minimum range (where it cannot intercept) and shoot it down.
// Phase 2: chase the radar truck, popping EMP canisters as it drives past them. Phase 3: circle the
// shell to its gap, step inside and overload the core. Santa's blood is topped up with the `heal`
// testing cheat and lethal wounds are cancelled by the `undying` one, so the run cannot fail on bad
// luck (it reports how many deaths were cancelled); everything else is played for real.

import { autopilot, frameWaiter } from './pilot.mjs';
import { cheatHeal, cheatUndying, reportPlay, soundCounts } from './telemetry.mjs';

const RUN_TIMEOUT = 300_000;
/** Phase 1: how close to stand to a battery (its minimum range is 3.5). */
const POINT_BLANK = 2.6;
/** Phase 2: how far to keep from the truck, and when a canister is close enough to it to be worth popping. */
const TRUCK_DISTANCE = 5.5;
const CANISTER_TRIGGER = 3.5;
/** Phase 3: the radius to circle outside the shell, and to stand at inside it. */
const OUTSIDE_GAP = 1.1;
const INSIDE_RADIUS = 3.4;

export const bossRun = {
  name: 'boss',
  query: '?boss=iron-dome',
  async run({ page, assert, waitSteps, shot }) {
    const snapshot = () =>
      page.evaluate(() => {
        const g = window.__game;
        return {
          santa: g.santa(),
          boss: g.boss(),
          enemies: g.enemies(),
          devices: g.devices(),
          offscreen: g.offscreenAttacks(),
          menu: g.menu(),
        };
      });
    const pilot = autopilot(page);
    const waitFrames = frameWaiter(page);
    const shots = new Set();
    const shotOnce = async (name) => {
      if (shots.has(name)) return;
      shots.add(name);
      await shot(name);
    };

    assert((await page.evaluate(() => window.__game.mode)) === 'boss', 'the boss screen should be running');
    // Counted from here, so the checks hold when the fight is played as part of the whole slice.
    const soundsBefore = await soundCounts(page);
    await cheatUndying(page);
    let cheatHealed = 0;
    let state = await snapshot();
    assert(state.boss.phase === 1 && state.boss.batteries.length === 3, `the fight should open on three batteries: ${JSON.stringify(state.boss)}`);
    await waitSteps(30);
    await shotOnce('boss-start');

    const deadline = Date.now() + RUN_TIMEOUT;
    while (Date.now() < deadline) {
      state = await snapshot();
      if (state.boss.complete) break;
      if (!state.santa.alive) {
        await pilot.release();
        // Bad luck despite the heals: take the game-over menu's retry.
        if (state.menu?.id === 'gameOver' && !state.menu.locked) await page.keyboard.press('Enter');
        await waitFrames(20);
        continue;
      }
      if (state.santa.hp < 60) cheatHealed += await cheatHeal(page);

      if (state.boss.phase === 1) await batteries(pilot, state);
      else if (state.boss.phase === 2) await radar(pilot, state);
      else if (state.boss.phase === 3) await dome(pilot, state);
      else await pilot.release();

      if (state.boss.interceptions > 0) await shotOnce('boss-intercept');
      if (state.boss.truck && state.boss.truck.state === 'sweep') await shotOnce('boss-radar');
      if (state.boss.truck && state.boss.truck.state === 'tracking') await shotOnce('boss-lock');
      if (state.boss.dome.state === 'active') await shotOnce('boss-dome');
      if (state.boss.dome.overload > 0.4) await shotOnce('boss-inside');
      if (state.boss.dome.ringCharge > 0) await shotOnce('boss-ring-flare');
      if (state.boss.phase === 4) {
        await waitFrames(12);
        await shotOnce('boss-crack');
      }
      await waitFrames(2);
    }
    await pilot.release();

    state = await snapshot();
    assert(state.boss.complete, `the fight did not finish: ${JSON.stringify(state.boss)}`);
    assert(shots.has('boss-ring-flare'), 'the core should flare before its bullet rings');
    const counts = await page.evaluate(() => window.__game.eventCounts());
    assert((counts.levelComplete ?? 0) === 1, 'the fight should report completion');
    assert((counts.domeCracked ?? 0) === 1, 'the dome should have cracked once');
    assert((counts.interceptorLaunched ?? 0) >= 1 && (counts.presentIntercepted ?? 0) >= 1, 'the batteries should have intercepted presents');
    assert((counts.missileLaunched ?? 0) >= 3, `expected missile salvos, got ${counts.missileLaunched ?? 0}`);
    assert((counts.radarLock ?? 0) >= 1, 'the radar should have locked on at least once');
    assert((counts.bossPhase ?? 0) === 3, `expected three phase changes, got ${counts.bossPhase ?? 0}`);
    assert(state.offscreen === 0, `${state.offscreen} attack(s) started off screen`);
    assert(state.boss.spend > 0, 'the dome should have spent money');
    const music = await page.evaluate(() => window.__game.music());
    assert(music.track.includes('THE%20IRON%20DOME') && music.playing, `the boss track should be playing, got ${JSON.stringify(music)}`);
    const lines = await page.evaluate(() => window.__game.announcements());
    assert(lines.length >= 8, `expected the dome to keep talking, got ${lines.length} lines`);
    const sounds = await page.evaluate(() => window.__audio.counts());
    const heard = ['santaRifle', 'throw', 'presentPop', 'interceptor', 'intercept', 'missile', 'radarLock', 'blast', 'bossPhase', 'domeCracked', 'paChime', 'levelComplete'];
    const unheard = heard.filter((id) => !(sounds[id] > 0));
    assert(unheard.length === 0, `sounds never played: ${unheard.join(', ')}`);
    // The ending card is the Rudolph motif: the music fades to silence and one bell rings.
    const bells = (sounds.rudolphBell ?? 0) - (soundsBefore.rudolphBell ?? 0);
    assert(bells === 1, `the ending should ring the Rudolph bell once, got ${bells}`);
    await page.waitForFunction(() => window.__game.music().fade === 0, null, { timeout: 30_000, polling: 50 });
    await reportPlay(page, 'THE IRON DOME', cheatHealed);
    await waitFrames(10);
    await shot('boss-complete');

    // The closing card, then the end of the slice, then back to the title.
    await page.waitForFunction(() => window.__game.menu()?.id === 'complete' && !window.__game.menu().locked, null, {
      timeout: 30_000,
      polling: 50,
    });
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game.mode === 'sliceComplete' && window.__game.menu()?.locked === false, null, {
      timeout: 30_000,
      polling: 50,
    });
    const slice = await page.evaluate(() => window.__game.menu());
    assert(JSON.stringify(slice.items) === JSON.stringify(['Back to title', 'Credits']), `slice-complete items: ${slice.items}`);
    const summary = await page.locator('.menu-sliceComplete .menu-body').textContent();
    assert(summary.includes('Spent by the Dome: $') && summary.includes('Times Santa went down'), `slice summary: ${summary}`);
    await page.waitForTimeout(500);
    await shot('slice-complete');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => window.__game.mode === 'title' && window.__game.menu()?.id === 'title', null, {
      timeout: 30_000,
      polling: 50,
    });
    const title = await page.evaluate(() => window.__game.menu());
    assert(title.items[0] === 'Continue: THE IRON DOME', `the title should offer the boss again: ${title.items}`);
  },
};

/** M8/M9 smoke: Santa stands still in front of the batteries, goes down, and restarts the phase with the mouse. */
export const bossRespawn = {
  name: 'boss-respawn',
  query: '?boss=iron-dome',
  async run({ page, assert, waitSteps, shot }) {
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => window.__game.santa().z < 4, null, { timeout: 15_000, polling: 50 });
    await page.keyboard.up('KeyW');
    await page.waitForFunction(() => !window.__game.santa().alive, null, { timeout: 120_000, polling: 50 });
    await page.waitForFunction(() => window.__game.menu()?.id === 'gameOver' && !window.__game.menu().locked, null, {
      timeout: 15_000,
      polling: 50,
    });
    await shot('boss-down');
    await page.getByRole('button', { name: 'Restart phase', exact: true }).click();
    await page.waitForFunction(() => window.__game.santa().alive && window.__game.menu() === null, null, { timeout: 15_000, polling: 50 });
    assert((await page.evaluate(() => window.__game.boss().deaths)) === 1, 'the death should be counted');
    await waitSteps(10);
    const santa = await page.evaluate(() => window.__game.santa());
    const boss = await page.evaluate(() => window.__game.boss());
    assert(santa.alive && santa.hp === 100, `Santa should be back at full health: ${JSON.stringify(santa)}`);
    assert(Math.hypot(santa.x, santa.z - 12) < 1, `Santa should respawn at the start, got ${santa.x}, ${santa.z}`);
    assert(boss.phase === 1 && boss.batteries.length === 3 && boss.batteries.every((b) => b.hp === 200), `phase 1 should restart: ${JSON.stringify(boss)}`);
    const lines = await page.evaluate(() => window.__game.announcements());
    assert(lines.some((l) => l.includes('Victory remains announced')), 'the dome should comment on the respawn');
    assert((await page.evaluate(() => window.__game.offscreenAttacks())) === 0, 'an attack started off screen');
    await shot('boss-respawned');
  },
};

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Phase 1: the nearest battery, from inside its minimum range. */
async function batteries(pilot, state) {
  const santa = state.santa;
  const target = state.boss.batteries.reduce((best, b) => (!best || distance(b, santa) < distance(best, santa) ? b : best), null);
  if (!target) {
    await pilot.release();
    return;
  }
  const d = distance(target, santa);
  const stand = d > 1e-6 ? { x: target.x + ((santa.x - target.x) / d) * POINT_BLANK, z: target.z + ((santa.z - target.z) / d) * POINT_BLANK } : target;
  await pilot.walk(stand, state);
  await pilot.fire(d < 9);
  if (d >= 9) return;
  // The rifle barely scratches the armor. The first present on the way in gets intercepted; the next lands.
  await pilot.aim(target.x, target.z);
  if (state.santa.presentReady) await pilot.throwPresent();
}

/** Phase 2: keep near the truck and shoot it; pop a canister when the truck drives past one. */
async function radar(pilot, state) {
  const santa = state.santa;
  const truck = state.boss.truck;
  if (!truck) {
    await pilot.release();
    await pilot.walk({ x: 0, z: 9 }, state);
    return;
  }
  const canister = state.devices.find(
    (c) => c.kind === 'empCanister' && distance(c, truck) < CANISTER_TRIGGER && distance(c, santa) < 11 && !truck.scrambled,
  );
  const d = distance(truck, santa);
  const stand = { x: truck.x + ((santa.x - truck.x) / Math.max(d, 1e-6)) * TRUCK_DISTANCE, z: truck.z + ((santa.z - truck.z) / Math.max(d, 1e-6)) * TRUCK_DISTANCE };
  await pilot.walk(stand, state);
  const aimAt = canister ?? truck;
  await pilot.aim(aimAt.x, aimAt.z);
  const inRange = distance(aimAt, santa) < 11;
  await pilot.fire(inRange);
  if (inRange && state.santa.presentReady) await pilot.throwPresent();
}

/** Phase 3: round the outside of the shell to the gap, then in, then hold a spot inside and fire at the core. */
async function dome(pilot, state) {
  const santa = state.santa;
  const core = state.boss.dome;
  const offset = { x: santa.x - core.x, z: santa.z - core.z };
  const d = Math.hypot(offset.x, offset.z);
  const radial = { x: offset.x / Math.max(d, 1e-6), z: offset.z / Math.max(d, 1e-6) };
  const r = core.shellRadius;

  if (core.state === 'active' && d < r - 0.3) {
    const toward = d > INSIDE_RADIUS + 0.4 ? -1 : d < INSIDE_RADIUS - 0.4 ? 1 : 0;
    await pilot.steer(toward === 0 ? null : { x: radial.x * toward, z: radial.z * toward });
    await pilot.aim(core.x, core.z);
    await pilot.fire(true);
    // Only explosions inside the shell overload it.
    if (state.santa.presentReady) await pilot.throwPresent();
    return;
  }
  await pilot.fire(false);
  if (core.state !== 'active') {
    await pilot.walk({ x: core.x + radial.x * (r + OUTSIDE_GAP + 1), z: core.z + radial.z * (r + OUTSIDE_GAP + 1) }, state);
    return;
  }
  const heading = Math.atan2(offset.x, offset.z);
  const diff = angleDifference(heading, core.gapAngle);
  if (Math.abs(diff) < core.gapHalfWidth - 0.15) {
    await pilot.steer({ x: -radial.x, z: -radial.z });
    return;
  }
  // Round the shell toward the gap, holding a little way off the wall.
  const side = Math.sign(diff);
  const tangent = { x: Math.cos(heading) * side, z: -Math.sin(heading) * side };
  const correction = (r + OUTSIDE_GAP - d) * 0.8;
  const dir = { x: tangent.x + radial.x * correction, z: tangent.z + radial.z * correction };
  const len = Math.hypot(dir.x, dir.z);
  await pilot.steer({ x: dir.x / len, z: dir.z / len });
}

function angleDifference(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d <= -Math.PI) d += Math.PI * 2;
  else if (d > Math.PI) d -= Math.PI * 2;
  return d;
}
