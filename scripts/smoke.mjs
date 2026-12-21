// Smoke test runner: serves the production build, opens it in the locally
// installed Chrome (headless), runs each scenario, and fails on any console
// error, page error, failed request or failed assertion. Screenshots go to
// smoke-output/ so a human can look at them.
import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { preview } from 'vite';
import { scenarios } from './smoke/scenarios.mjs';

const OUT_DIR = 'smoke-output';
const VIEWPORT = { width: 1280, height: 720 };
/** Scenario names to run; none runs them all. */
const only = process.argv.slice(2);
const unknown = only.filter((name) => !scenarios.some((s) => s.name === name));
if (unknown.length > 0) {
  console.error(`Unknown smoke scenario(s): ${unknown.join(', ')}`);
  process.exit(1);
}

await mkdir(OUT_DIR, { recursive: true });
const server = await preview({ preview: { port: 4173, strictPort: false, open: false }, logLevel: 'warn' });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Preview server did not report a URL');

const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

let failures = 0;
try {
  for (const scenario of scenarios) {
    if (only.length > 0 && !only.includes(scenario.name)) continue;
    failures += (await runScenario(scenario)) ? 0 : 1;
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(failures === 0 ? 'Smoke: all scenarios passed.' : `Smoke: ${failures} scenario(s) failed.`);
process.exit(failures === 0 ? 0 : 1);

async function runScenario(scenario) {
  const page = await browser.newPage({ viewport: VIEWPORT });
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console.error: ${msg.text()}`);
  });
  page.on('pageerror', (err) => problems.push(`page error: ${err.message}`));
  page.on('response', (res) => {
    if (res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url()}`);
  });
  page.on('requestfailed', (req) => {
    const reason = req.failure()?.errorText ?? 'unknown';
    // Media elements routinely abort range requests; that is not a failure.
    if (reason !== 'net::ERR_ABORTED') problems.push(`request failed (${reason}): ${req.url()}`);
  });

  const ctx = {
    page,
    assert(condition, message) {
      if (!condition) throw new Error(`Assertion failed: ${message}`);
    },
    /** Waits until the game has run `count` more fixed simulation steps. */
    async waitSteps(count, timeoutMs = 60_000) {
      const start = await page.evaluate(() => window.__game.steps);
      await page.waitForFunction((target) => window.__game.steps >= target, start + count, {
        timeout: timeoutMs,
        polling: 50,
      });
    },
    /** Saves a screenshot and returns simple pixel statistics for it. */
    async shot(name) {
      const buffer = await page.screenshot();
      await writeFile(`${OUT_DIR}/${name}.png`, buffer);
      return imageStats(buffer);
    },
  };

  try {
    // Runs in the page before the game boots (a scenario's fake gamepad).
    if (scenario.init) await page.addInitScript(scenario.init);
    await page.goto(url + (scenario.query ?? ''));
    await page.waitForFunction(() => window.__game?.ready === true, null, { timeout: 60_000 });
    await scenario.run(ctx);
    if (problems.length > 0) throw new Error(problems.join('\n  '));
    console.log(`PASS ${scenario.name}`);
    return true;
  } catch (err) {
    console.error(`FAIL ${scenario.name}\n  ${err.message}`);
    if (problems.length > 0) console.error(`  Also seen:\n  ${problems.join('\n  ')}`);
    await page.screenshot({ path: `${OUT_DIR}/FAIL-${scenario.name}.png` }).catch(() => {});
    return false;
  } finally {
    await page.close();
  }
}

/** Distinct colors and the share of the most common color, to catch blank or single-color frames. */
function imageStats(buffer) {
  const png = PNG.sync.read(buffer);
  const counts = new Map();
  for (let i = 0; i < png.data.length; i += 4) {
    const key = (png.data[i] << 16) | (png.data[i + 1] << 8) | png.data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const pixels = png.width * png.height;
  const dominant = Math.max(...counts.values());
  return { distinctColors: counts.size, dominantFraction: dominant / pixels };
}
