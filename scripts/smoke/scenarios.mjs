// Smoke scenarios. Each one gets a fresh page with the game already booted.
// ctx: { page, assert, waitSteps, shot }

export const scenarios = [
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
];
