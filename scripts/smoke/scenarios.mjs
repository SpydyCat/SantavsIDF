// Smoke scenarios. Each one gets a fresh page with the game already booted.
// ctx: { page, assert, waitSteps, shot }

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
    name: 'boot',
    async run({ page, assert, waitSteps, shot }) {
      await waitSteps(60);
      const stats = await shot('boot');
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
    },
  },
  {
    // Training dummies (src/world/testArena.ts): A (2, 5), B (-8, 2), C (4, -8). 60 HP each.
    name: 'combat',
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
      assert((afterKill.presentFired ?? 0) >= 3, `expected several presents fired, got ${afterKill.presentFired}`);
      assert((afterKill.explosion ?? 0) >= 3, `expected presents to explode, got ${afterKill.explosion}`);
      assert(afterKill.enemyKilled === 1, `expected one kill, got ${afterKill.enemyKilled}`);
      assert((await page.evaluate(() => window.__game.pickups())) === 1, 'the dummy should drop cookies and milk');
      assert((await page.evaluate(() => window.__game.spirit())) > 0, 'combat should fill the Christmas Spirit meter');

      // Hook dummy B (8.2 units away, inside the 9-unit range).
      await aimAt(-8, 2);
      await waitSteps(5);
      await page.mouse.down({ button: 'right' });
      await page.mouse.up({ button: 'right' });
      await page.waitForFunction(() => (window.__game.eventCounts().hookLatched ?? 0) >= 1, null, { timeout: 10_000, polling: 16 });
      const hooked = (await enemies()).find((e) => Math.abs(e.x + 8) < 0.01 && Math.abs(e.z - 2) < 0.01);
      assert(hooked && hooked.stunned, 'the hooked dummy should be stunned (dummies are immovable, so it stays put)');
      await shot('combat-hook');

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

      // Santa stands still. The squad closes in and attacks, always from on screen.
      await waitFor(() => window.__game.enemies().some((e) => e.type === 'techSoldier' && e.state === 'windup'), 'a laser windup');
      await shot('encounter-laser');
      await waitFor(() => window.__game.blasts() > 0, 'a drone bomb telegraph');
      await shot('encounter-bomb');
      await waitFor(() => (window.__game.eventCounts().santaHit ?? 0) > 0, 'Santa to take a hit');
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
          await page.mouse.down({ button: 'right' });
          await page.mouse.up({ button: 'right' });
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
];

function nearest(enemies, santa) {
  let best = null;
  for (const e of enemies) {
    const distance = Math.hypot(e.x - santa.x, e.z - santa.z);
    if (!best || distance < best.distance) best = { ...e, distance };
  }
  return best;
}
