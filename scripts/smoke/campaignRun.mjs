// M11 smoke: the whole vertical slice as a new player meets it, with no query string and no
// shortcuts: the title screen, Start, every Act 0 card, the EMP level, Continue, THE IRON DOME,
// the end of the slice and back to the title. The level and the fight use their own scripted runs.

import { bossRun } from './bossRun.mjs';
import { levelRun } from './levelRun.mjs';

const TIMEOUT = 60_000;

export const campaign = {
  name: 'campaign',
  async run(ctx) {
    const { page, assert } = ctx;
    const play = { ...ctx, shot: (name) => ctx.shot(`campaign-${name}`) };

    await page.waitForFunction(() => window.__game?.mode === 'title' && window.__game.menu()?.locked === false, null, {
      timeout: TIMEOUT,
      polling: 50,
    });
    const title = await page.evaluate(() => window.__game.menu());
    assert(title.items[0] === 'Start' && title.focused === 0, `a new player should be offered Start: ${JSON.stringify(title)}`);
    await page.keyboard.press('Enter');

    await page.waitForFunction(() => window.__game?.mode === 'story', null, { timeout: TIMEOUT, polling: 50 });
    const total = await page.evaluate(() => window.__game.story().total);
    for (let beat = 1; beat <= total; beat++) {
      await page.waitForFunction(
        (b) => window.__game.mode === 'story' && window.__game.story().beat === b && window.__game.menu()?.locked === false,
        beat,
        { timeout: TIMEOUT, polling: 50 },
      );
      await page.keyboard.press('Enter');
    }
    const bells = (await page.evaluate(() => window.__audio.counts())).rudolphBell ?? 0;
    assert(bells === 1, `the card where Rudolph dies should ring the bell once, got ${bells}`);

    await page.waitForFunction(() => window.__game?.mode === 'level' && window.__game.ready, null, { timeout: TIMEOUT, polling: 50 });
    // The level run ends inside the boss fight; the boss run ends back on the title screen.
    await levelRun.run(play);
    await bossRun.run(play);
  },
};
