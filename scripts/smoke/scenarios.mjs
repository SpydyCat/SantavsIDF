// Smoke scenarios. Each one gets a fresh page with the game already booted.
// ctx: { page, assert, waitSteps, shot }

import { audio } from './audioRun.mjs';
import { bossRespawn, bossRun } from './bossRun.mjs';
import { campaign } from './campaignRun.mjs';
import { levelRespawn, levelRun } from './levelRun.mjs';
import { menusGamepad, menusKeyboard, menusMouse } from './menuRun.mjs';

export const scenarios = [
  {
    // Asset check: every manifest model loads (no 404s, no loader errors) and renders.
    name: 'gallery',
    query: '?sandbox=gallery',
    async run({ page, assert, waitSteps, shot }) {
      await waitSteps(10);
      assert((await page.evaluate(() => window.__game.mode)) === 'gallery', 'gallery sandbox should be running');
      const stats = await shot('gallery');
      assert(stats.distinctColors > 500, `gallery frame looks empty (${stats.distinctColors} colors)`);
    },
  },
  {
    // Gun check (src/sandbox/gunGallery.ts): the showcase builds drawn from their parts; the stockless bullpup is refused.
    name: 'gun',
    query: '?sandbox=gun',
    async run({ page, assert, waitSteps, shot }) {
      await waitSteps(10);
      const guns = await page.evaluate(() => window.__game.guns());
      const refused = guns.filter((g) => g.problem !== null).map((g) => g.name);
      assert(guns.length === 8, `the showcase should show 8 builds, got ${guns.length}`);
      assert(refused.length === 1 && refused[0] === 'Stockless bullpup', `only the stockless bullpup should be refused: ${JSON.stringify(refused)}`);
      const stats = await shot('gun-gallery');
      assert(stats.distinctColors > 300, `gun gallery frame looks empty (${stats.distinctColors} colors)`);
    },
  },
  {
    // The game boots into the title screen.
    name: 'boot',
    async run({ page, assert, shot }) {
      const state = await page.evaluate(() => ({ mode: window.__game.mode, menu: window.__game.menu() }));
      assert(state.mode === 'title' && state.menu?.id === 'title', `the title screen should open: ${JSON.stringify(state)}`);
      const stats = await shot('boot');
      assert(stats.distinctColors > 200, `title frame looks blank (${stats.distinctColors} distinct colors)`);
    },
  },
  {
    // The test yard renders and its loop runs.
    name: 'yard',
    query: '?sandbox=dummies',
    async run({ page, assert, waitSteps, shot }) {
      await waitSteps(60);
      const stats = await shot('yard');
      // Flat toon ground legitimately covers most of the frame; a blank or failed render covers all of it.
      assert(stats.distinctColors > 200, `frame looks blank (${stats.distinctColors} distinct colors)`);
      assert(stats.dominantFraction < 0.97, `one color fills ${(stats.dominantFraction * 100).toFixed(1)}% of the frame`);
      const state = await page.evaluate(() => ({ frames: window.__game.frames, steps: window.__game.steps }));
      assert(state.frames > 1 && state.steps >= 60, `game loop is not running (${JSON.stringify(state)})`);
    },
  },
  {
    // Test arena (src/world/testArena.ts): spawn at the origin, wall face at x = 8, Santa radius 0.45.
    name: 'movement',
    query: '?sandbox=dummies',
    async run({ page, assert, waitSteps, shot }) {
      const santa = () => page.evaluate(() => window.__game.santa());

      const start = await santa();
      assert(Math.abs(start.x) < 1e-6 && Math.abs(start.z) < 1e-6, `Santa should spawn at the origin, got ${start.x}, ${start.z}`);

      await page.keyboard.down('KeyD');
      await waitSteps(240);
      await page.keyboard.up('KeyD');
      const blocked = await santa();
      assert(Math.abs(blocked.x - 7.55) < 0.01, `Santa should stop flush against the wall at x = 7.55, got ${blocked.x}`);
      assert(Math.abs(blocked.z) < 0.01, `walking straight right should not drift in z, got ${blocked.z}`);

      await page.keyboard.down('KeyA');
      await waitSteps(5);
      await page.keyboard.press('Space');
      await page.waitForFunction(() => window.__game.santa().dashCooldown > 0, null, { timeout: 10_000, polling: 16 });
      await waitSteps(30);
      await page.keyboard.up('KeyA');
      const afterDash = await santa();
      assert(afterDash.x < blocked.x - 4, `dash plus walking left should cover more than 4 units, moved ${blocked.x - afterDash.x}`);

      // Cursor far to the right of Santa: he should face +X (heading π/2).
      await page.mouse.move(1260, 360);
      await waitSteps(10);
      const aimed = await santa();
      assert(Math.abs(aimed.facing - Math.PI / 2) < 0.35, `Santa should face the cursor (≈1.57 rad), got ${aimed.facing}`);
      await shot('movement-aim');

      // Hold aim (right mouse): the gun comes up, the crosshair tightens, and the
      // camera pushes on toward the cursor with Santa still on screen.
      await waitSteps(60);
      const hip = await page.evaluate(() => ({ gap: window.__game.crosshairGap(), focus: window.__game.cameraFocus() }));
      await page.mouse.down({ button: 'right' });
      await page.waitForFunction(() => window.__game.santa().aimed === 1, null, { timeout: 10_000, polling: 16 });
      await waitSteps(60);
      const steady = await santa();
      const sighted = await page.evaluate(() => ({ gap: window.__game.crosshairGap(), focus: window.__game.cameraFocus() }));
      assert(hip.gap !== null && sighted.gap !== null && sighted.gap < hip.gap / 2, `aiming should tighten the crosshair: hip ${hip.gap}px, aimed ${sighted.gap}px`);
      assert(sighted.focus.x - hip.focus.x > 2, `the camera should push toward the cursor: focus x ${hip.focus.x} → ${sighted.focus.x}`);
      const view = await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }));
      const feet = await page.evaluate(([x, z]) => window.__game.toScreen(x, z), [steady.x, steady.z]);
      assert(feet.x > 0 && feet.x < view.width && feet.y > 0 && feet.y < view.height, `Santa should stay on screen while aiming, at ${feet.x}, ${feet.y}`);
      await shot('movement-aimed');
      await page.mouse.up({ button: 'right' });
    },
  },
  {
    // Training dummies (src/world/testArena.ts): A (2, 5), B (-8, 2), C (4, -8). 60 HP each.
    name: 'combat',
    query: '?sandbox=dummies',
    async run({ page, assert, waitSteps, shot }) {
      const enemies = () => page.evaluate(() => window.__game.enemies());
      const counts = () => page.evaluate(() => window.__game.eventCounts());
      // The camera leans toward the aim, which shifts the world point under a still cursor,
      // so re-aim until Santa's facing settles on the target.
      const aimAt = async (x, z) => {
        const wanted = Math.atan2(x - (await page.evaluate(() => window.__game.santa().x)), z - (await page.evaluate(() => window.__game.santa().z)));
        for (let attempt = 0; attempt < 8; attempt++) {
          const p = await page.evaluate(([wx, wz]) => window.__game.toScreen(wx, wz), [x, z]);
          await page.mouse.move(p.x, p.y);
          await waitSteps(20);
          const facing = await page.evaluate(() => window.__game.santa().facing);
          const error = Math.abs(Math.atan2(Math.sin(facing - wanted), Math.cos(facing - wanted)));
          if (error < 0.02) return;
        }
        throw new Error(`could not settle aim on (${x}, ${z})`);
      };

      assert((await enemies()).length === 3, 'the test arena should start with 3 dummies');

      // Shoot dummy A until it dies.
      await aimAt(2, 5);
      await waitSteps(5);
      await page.mouse.down();
      await waitSteps(20);
      await shot('combat-firing');
      await page.waitForFunction(() => window.__game.enemies().length === 2, null, { timeout: 30_000, polling: 50 });
      await page.mouse.up();
      const afterKill = await counts();
      assert((afterKill.shotFired ?? 0) >= 3, `expected several rifle rounds fired, got ${afterKill.shotFired}`);
      assert(!afterKill.explosion && !afterKill.presentFired, 'holding the trigger should fire the rifle, not presents');
      assert(afterKill.enemyKilled === 1, `expected one kill, got ${afterKill.enemyKilled}`);
      assert((await page.evaluate(() => window.__game.pickups())) === 1, 'the dummy should drop cookies and milk');
      assert((await page.evaluate(() => window.__game.spirit())) > 0, 'combat should fill the Christmas Spirit meter');

      // Reload by hand, with the magazine part spent.
      const spent = await page.evaluate(() => window.__game.santa());
      assert(spent.rounds < 30 && !spent.reloading, `the magazine should be part spent: ${JSON.stringify(spent)}`);
      await page.keyboard.press('KeyR');
      await page.waitForFunction(() => window.__game.santa().reloading, null, { timeout: 5_000, polling: 16 });
      await waitSteps(30);
      await shot('combat-reload');
      await page.waitForFunction(() => !window.__game.santa().reloading && window.__game.santa().rounds === 30, null, { timeout: 10_000, polling: 16 });
      const reloaded = await counts();
      assert(reloaded.reloadStarted === 1 && reloaded.reloadFinished === 1, `expected one reload: ${JSON.stringify(reloaded)}`);

      // Hook dummy B (8.2 units away, inside the 9-unit range).
      await aimAt(-8, 2);
      await waitSteps(5);
      await page.keyboard.press('KeyF');
      await page.waitForFunction(() => (window.__game.eventCounts().hookLatched ?? 0) >= 1, null, { timeout: 10_000, polling: 16 });
      const hooked = (await enemies()).find((e) => Math.abs(e.x + 8) < 0.01 && Math.abs(e.z - 2) < 0.01);
      assert(hooked && hooked.stunned, 'the hooked dummy should be stunned (dummies are immovable, so it stays put)');
      await shot('combat-hook');

      // Throw a present at dummy C: one blast, and the sack goes on cooldown.
      await aimAt(4, -8);
      await page.keyboard.press('KeyG');
      await page.waitForFunction(() => (window.__game.eventCounts().explosion ?? 0) >= 1, null, { timeout: 5_000, polling: 16 });
      await shot('combat-present');
      const thrown = await counts();
      assert(thrown.presentFired === 1 && thrown.explosion === 1, `expected one present and one blast: ${JSON.stringify(thrown)}`);
      assert(!(await page.evaluate(() => window.__game.santa().presentReady)), 'the sack should be on cooldown after a throw');

      // Silent Night.
      await page.evaluate(() => window.__game.fillSpirit());
      await waitSteps(80); // let the hook stun wear off
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(() => (window.__game.eventCounts().silentNight ?? 0) === 1, null, { timeout: 10_000, polling: 16 });
      const stunned = (await enemies()).filter((e) => e.stunned);
      assert(stunned.length >= 1, 'Silent Night should stun the dummies on screen');
      assert((await page.evaluate(() => window.__game.spirit())) === 0, 'Silent Night should empty the meter');
      await shot('combat-silent-night');
    },
  },
  {
    // M5: the EMP squad (two Tech Soldiers, a Shield Operator, a Drone) attacks, then Santa clears it.
    name: 'encounter',
    query: '?sandbox=encounter',
    async run({ page, assert, waitSteps, shot }) {
      const game = () => page.evaluate(() => ({
        santa: window.__game.santa(),
        enemies: window.__game.enemies(),
        spirit: window.__game.spirit(),
        hook: window.__game.hookState(),
        counts: window.__game.eventCounts(),
        offscreen: window.__game.offscreenAttacks(),
      }));
      const waitFor = (fn, what, timeout = 20_000) =>
        page.waitForFunction(fn, null, { timeout, polling: 16 }).catch(() => {
          throw new Error(`timed out waiting for ${what}`);
        });

      const squad = (await game()).enemies.map((e) => e.type).sort().join(',');
      assert(squad === 'drone,shieldOperator,techSoldier,techSoldier', `unexpected squad: ${squad}`);
      // Santa stands in the open on purpose: the scenario checks the attacks, not his survival.
      await page.evaluate(() => window.__game.undying(true));

      // Santa stands still. The squad closes in and attacks, always from on screen.
      await waitFor(() => window.__game.enemies().some((e) => e.type === 'techSoldier' && e.state === 'windup'), 'a laser windup');
      await shot('encounter-laser');
      await waitFor(() => window.__game.blasts() > 0, 'a drone bomb telegraph');
      await shot('encounter-bomb');
      await waitFor(() => (window.__game.eventCounts().santaHit ?? 0) > 0, 'Santa to take a hit');
      await shot('encounter-wounded');
      let state = await game();
      assert((state.counts.bark ?? 0) > 0, 'enemies should bark');
      assert(state.offscreen === 0, `${state.offscreen} enemy attack(s) started off screen`);

      // Santa runs for the far corner; the slower pursuers drop out of frame and get arrows.
      await page.evaluate(() => window.__game.heal());
      await page.keyboard.down('KeyW');
      await page.keyboard.down('KeyD');
      await waitFor(() => window.__game.threatArrows() > 0, 'an off-screen threat arrow', 8_000);
      await shot('encounter-arrows');
      await page.keyboard.up('KeyW');
      await page.keyboard.up('KeyD');

      // Santa fights back: fire at the nearest enemy, hook the shield, keep moving.
      await page.mouse.down();
      const moves = ['KeyA', 'KeyS', 'KeyD', 'KeyW'];
      let moveKey = null;
      const deadline = Date.now() + 90_000;
      for (let i = 0; Date.now() < deadline; i++) {
        state = await game();
        if (state.enemies.length === 0) break;
        if (state.santa.hp < 50) await page.evaluate(() => window.__game.heal());
        const target = nearest(state.enemies, state.santa);
        const p = await page.evaluate(([x, z]) => window.__game.toScreen(x, z), [target.x, target.z]);
        await page.mouse.move(p.x, p.y);
        if (target.type === 'shieldOperator' && target.distance < 8.5 && state.hook === 'ready') {
          await page.keyboard.press('KeyF');
        }
        if (state.spirit >= 100) await page.keyboard.press('KeyQ');
        if (i % 25 === 0) {
          if (moveKey) await page.keyboard.up(moveKey);
          moveKey = moves[(i / 25) % moves.length];
          await page.keyboard.down(moveKey);
        }
        await waitSteps(4);
      }
      if (moveKey) await page.keyboard.up(moveKey);
      await page.mouse.up();

      state = await game();
      assert(state.enemies.length === 0, `squad not cleared: ${JSON.stringify(state.enemies)}`);
      assert(state.counts.enemyKilled === 4, `expected 4 kills, got ${state.counts.enemyKilled}`);
      assert((state.counts.shieldBroken ?? 0) === 1, 'the hook should have broken the riot shield');
      assert(state.offscreen === 0, `${state.offscreen} enemy attack(s) started off screen`);
      await waitSteps(90); // let the death animations finish
      await shot('encounter-cleared');
    },
  },
  {
    // M6: EMP devices (src/world/testArena.ts TEST_EMP_SPOTS): canisters at (3, 5) and (6.5, 7) with a
    // Shield Operator and a Drone closing in, a relay at (-9, 0), a jammer at (16, -13) off screen from the spawn.
    name: 'emp',
    query: '?sandbox=emp',
    async run({ page, assert, waitSteps, shot }) {
      const game = () => page.evaluate(() => ({
        santa: window.__game.santa(),
        enemies: window.__game.enemies(),
        devices: window.__game.devices(),
        pulses: window.__game.empPulses(),
        counts: window.__game.eventCounts(),
        offscreen: window.__game.offscreenAttacks(),
      }));
      const waitFor = (fn, what, timeout = 20_000) =>
        page.waitForFunction(fn, null, { timeout, polling: 16 }).catch(() => {
          throw new Error(`timed out waiting for ${what}`);
        });
      const pointAt = async (x, z) => {
        const p = await page.evaluate(([wx, wz]) => window.__game.toScreen(wx, wz), [x, z]);
        await page.mouse.move(p.x, p.y);
      };
      // Steers with the movement keys until Santa is within `tolerance` of (x, z) on both axes.
      const walkTo = async (x, z, tolerance = 0.4, timeout = 15_000) => {
        const held = new Set();
        const hold = async (key, on) => {
          if (on && !held.has(key)) await page.keyboard.down(key);
          if (!on && held.has(key)) await page.keyboard.up(key);
          if (on) held.add(key);
          else held.delete(key);
        };
        const deadline = Date.now() + timeout;
        try {
          while (Date.now() < deadline) {
            const santa = await page.evaluate(() => window.__game.santa());
            const dx = x - santa.x;
            const dz = z - santa.z;
            if (Math.abs(dx) <= tolerance && Math.abs(dz) <= tolerance) return;
            await hold('KeyD', dx > tolerance);
            await hold('KeyA', dx < -tolerance);
            await hold('KeyS', dz > tolerance);
            await hold('KeyW', dz < -tolerance);
            await waitSteps(2);
          }
          throw new Error(`could not walk to (${x}, ${z})`);
        } finally {
          for (const key of [...held]) await hold(key, false);
        }
      };
      const fightNearest = async (type, timeout = 30_000) => {
        await page.mouse.down();
        const deadline = Date.now() + timeout;
        try {
          while (Date.now() < deadline) {
            const state = await game();
            const targets = state.enemies.filter((e) => e.type === type);
            if (targets.length === 0) return;
            if (state.santa.hp < 50) await page.evaluate(() => window.__game.heal());
            const target = nearest(targets, state.santa);
            await pointAt(target.x, target.z);
            await waitSteps(3);
          }
          throw new Error(`could not defeat the ${type}`);
        } finally {
          await page.mouse.up();
        }
      };

      let state = await game();
      const kinds = state.devices.map((d) => d.kind).sort().join(',');
      assert(kinds === 'empCanister,empCanister,jammer,relay', `unexpected devices: ${kinds}`);
      // The scenario checks the EMP devices; a lucky drone bomb must not end it.
      await page.evaluate(() => window.__game.undying(true));

      // 1. Silent Night freezes the pair on their way in, so the shot is not a race against their AI. Their
      //    approach paths stay inside the canister's pulse, wherever they stop.
      await page.evaluate(() => window.__game.fillSpirit());
      await page.keyboard.press('KeyQ');
      await waitFor(() => window.__game.enemies().every((e) => e.stunned), 'Silent Night to freeze the pair', 3_000);
      state = await game();
      for (const e of state.enemies) {
        const reach = Math.hypot(e.x - 3, e.z - 5);
        assert(reach < 5, `the ${e.type} stopped ${reach.toFixed(2)} from the canister, outside its 5-unit pulse`);
      }

      // Shoot the canister. Its pulse sets off the second one, crashes the drone and fries the riot shield.
      await pointAt(3, 5);
      await waitSteps(6);
      await pointAt(3, 5);
      await page.mouse.down();
      await waitFor(() => window.__game.empPulses().includes('empCanister'), 'the canister pulse', 8_000);
      await page.mouse.up();
      await waitSteps(12);
      await shot('emp-pulse');
      await waitFor(() => window.__game.empPulses().filter((s) => s === 'empCanister').length === 2, 'the chained canister', 3_000);
      await waitFor(() => !window.__game.enemies().some((e) => e.type === 'drone'), 'the drone to crash', 3_000);
      state = await game();
      assert((state.counts.shieldBroken ?? 0) === 1, 'the pulse should break the riot shield');
      assert(state.enemies.some((e) => e.type === 'shieldOperator'), 'the pulse alone should not kill the Shield Operator');
      assert(!state.santa.scrambled, 'Santa stood outside the pulse and should not be scrambled');
      await waitSteps(20);
      await shot('emp-disabled');

      // 2. Without its shield the operator goes down to the rifle.
      await fightNearest('shieldOperator');
      await page.evaluate(() => window.__game.heal());

      // 3. Sabotage the relay. Its overload pulse catches Santa, who stayed too close.
      await walkTo(-6.5, 0, 0.4);
      await page.keyboard.down('KeyA');
      await waitFor(() => window.__game.interactPrompt(), 'the sabotage prompt', 5_000);
      await page.keyboard.up('KeyA');
      await waitSteps(10);
      await shot('emp-relay-prompt');
      await page.keyboard.press('KeyE');
      await waitFor(() => (window.__game.eventCounts().relaySabotaged ?? 0) === 1, 'the relay to be sabotaged', 3_000);
      assert(!(await page.evaluate(() => window.__game.interactPrompt())), 'a sabotaged relay should not offer the prompt again');
      await waitFor(() => window.__game.empPulses().includes('relay'), 'the relay overload pulse', 3_000);
      await waitFor(() => window.__game.santa().scrambled, 'Santa to be scrambled', 2_000);
      // Each round has a 30% chance to jam: hold the trigger until one does.
      await page.mouse.down();
      await waitFor(() => (window.__game.eventCounts().roundJammed ?? 0) >= 1, 'a scrambled round to jam', 6_000);
      await waitSteps(10);
      await shot('emp-scrambled');
      await page.mouse.up();
      state = await game();

      // 4. The jammer wakes up once it is on screen, telegraphs, and pulses.
      assert(!state.pulses.includes('jammer'), 'the jammer should stay quiet while off screen');
      await walkTo(0, -3);
      await walkTo(11, -10);
      await waitFor(() => window.__game.devices().some((d) => d.kind === 'jammer' && d.charge > 0.6), 'the jammer telegraph', 8_000);
      await shot('emp-jammer-telegraph');
      await waitFor(() => window.__game.empPulses().includes('jammer'), 'the jammer pulse', 3_000);
      await waitFor(() => window.__game.santa().scrambled, 'Santa to be scrambled by the jammer', 2_000);

      // 5. Shoot the jammer down.
      await pointAt(16, -13);
      await page.mouse.down();
      const deadline = Date.now() + 30_000;
      while (Date.now() < deadline && (await page.evaluate(() => window.__game.devices().some((d) => d.kind === 'jammer')))) {
        await pointAt(16, -13);
        await waitSteps(5);
      }
      await page.mouse.up();
      state = await game();
      assert(!state.devices.some((d) => d.kind === 'jammer'), 'the jammer should be shot down');
      assert((state.counts.deviceDestroyed ?? 0) === 1, `expected one destroyed device, got ${state.counts.deviceDestroyed}`);
      assert(state.offscreen === 0, `${state.offscreen} attack(s) or jammer pulse(s) started off screen`);
      await waitSteps(20);
      await shot('emp-jammer-down');
    },
  },
  {
    // M16: the drone range (src/world/testArena.ts testDronesSetup). Santa sits in a closed bunker. A kamikaze
    // drone locks on and is shot at; then the soldiers outside, who cannot see him, radio for a bomb drone,
    // which flies over the walls, drops, and is shot down overhead.
    name: 'drones',
    query: '?sandbox=drones',
    async run({ page, assert, waitSteps, shot }) {
      const game = () => page.evaluate(() => ({
        santa: window.__game.santa(),
        enemies: window.__game.enemies(),
        blasts: window.__game.blasts(),
        radio: window.__game.radioLine(),
        counts: window.__game.eventCounts(),
        offscreen: window.__game.offscreenAttacks(),
      }));
      const waitFor = (fn, what, timeout = 20_000) =>
        page.waitForFunction(fn, null, { timeout, polling: 16 }).catch(() => {
          throw new Error(`timed out waiting for ${what}`);
        });
      const pointAt = async (x, z) => {
        const p = await page.evaluate(([wx, wz]) => window.__game.toScreen(wx, wz), [x, z]);
        await page.mouse.move(p.x, p.y);
      };
      /** Holds fire on the first enemy of `type` until none is left. */
      const shootDown = async (type, timeout) => {
        await page.mouse.down();
        try {
          const deadline = Date.now() + timeout;
          while (Date.now() < deadline) {
            const target = (await game()).enemies.find((e) => e.type === type);
            if (!target) return;
            await pointAt(target.x, target.z);
            await waitSteps(2);
          }
          throw new Error(`could not shoot down the ${type}`);
        } finally {
          await page.mouse.up();
        }
      };
      await page.evaluate(() => window.__game.undying(true));

      // 1. The kamikaze drone locks on: a red line and a whine, from on screen. Santa opens fire.
      await waitFor(() => window.__game.enemies().some((e) => e.type === 'fpvDrone' && e.state === 'lock'), 'the kamikaze drone to lock on');
      await shot('drones-fpv-lock');
      await shootDown('fpvDrone', 10_000);
      let state = await game();
      const downed = (state.counts.enemyKilled ?? 0) > 0;
      console.log(`  kamikaze drone ${downed ? 'shot down' : 'dived before it was shot'}`);

      // 2. With it gone, the soldiers outside, who cannot see Santa, radio for a bomb drone.
      await waitFor(() => window.__game.radioLine() !== null, 'a squad to radio for a drone', 15_000);
      state = await game();
      assert(state.counts.droneCalled === 1, `expected one drone call, got ${state.counts.droneCalled}`);
      assert(state.enemies.some((e) => e.type === 'drone'), 'the called drone should be in the air');
      await shot('drones-radio');

      // 3. It flies over the walls and drops on him; Santa shoots it down overhead.
      await waitFor(() => window.__game.blasts() > 0, 'the called drone to drop its bomb', 15_000);
      await shot('drones-bomb');
      await shootDown('drone', 15_000);
      state = await game();
      assert(!state.enemies.some((e) => e.type === 'drone'), 'the bomb drone should be shot down');
      assert(state.offscreen === 0, `${state.offscreen} attack(s) started off screen`);
      await waitSteps(30);
      await shot('drones-clear');
    },
  },
  levelRespawn,
  levelRun,
  bossRespawn,
  bossRun,
  menusKeyboard,
  menusMouse,
  menusGamepad,
  audio,
  campaign,
];

function nearest(enemies, santa) {
  let best = null;
  for (const e of enemies) {
    const distance = Math.hypot(e.x - santa.x, e.z - santa.z);
    if (!best || distance < best.distance) best = { ...e, distance };
  }
  return best;
}
