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
];
