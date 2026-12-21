// M10 smoke: every synthesized sound renders (not silent, not clipping), and the
// live audio starts on the player's first key press, as browsers require.

const TIMEOUT = 30_000;
/** Below this a sound is effectively silent. */
const MIN_PEAK = 0.02;
/** A sample at or past full scale clips. */
const MAX_PEAK = 1;

export const audio = {
  name: 'audio',
  async run({ page, assert }) {
    await page.waitForFunction(() => window.__game?.mode === 'title' && window.__audio, null, { timeout: TIMEOUT });
    const before = await page.evaluate(() => window.__audio.state());
    assert(before === 'none', `no audio should start before the player presses anything (state ${before})`);

    await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => window.__audio.state() === 'running', null, { timeout: TIMEOUT, polling: 50 });
    // The first tick can land while the context is still starting; the next one plays.
    await page.keyboard.press('ArrowUp');
    await page.waitForFunction(() => (window.__audio.counts().uiMove ?? 0) >= 2, null, { timeout: TIMEOUT, polling: 50 });

    const ids = await page.evaluate(() => window.__audio.ids());
    assert(ids.length >= 40, `expected the full sound set, got ${ids.length}`);
    const bad = [];
    for (const id of ids) {
      const m = await page.evaluate((sound) => window.__audio.measure(sound), id);
      if (!(m.length > 0 && m.peak >= MIN_PEAK && m.peak < MAX_PEAK && m.rms > 0)) bad.push(`${id} ${JSON.stringify(m)}`);
    }
    assert(bad.length === 0, `sounds that are silent or clip:\n  ${bad.join('\n  ')}`);
  },
};
