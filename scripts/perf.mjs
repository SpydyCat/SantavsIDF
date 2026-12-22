// Performance check: serves the production build, opens it in the locally
// installed Chrome on the real GPU (the smoke tests use a software renderer),
// fights the two busiest scenes for a while and reports frame times.
// Run it on an otherwise idle machine: `npm run perf`.
//
// Headless Chrome paces frames unevenly even on an empty page (intervals of
// 17 to 22 ms around the 16.7 ms beat), so percentiles of the frame interval
// are noise. A fight passes when it misses almost no screen refreshes and its
// own CPU work leaves half of each 60 fps frame free. The idle baseline is
// printed for comparison.
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const VIEWPORT = { width: 1280, height: 720 };
const WARM_UP_MS = 3_000;
const MEASURE_MS = 20_000;
/** At most this share of frames may miss a refresh... */
const MAX_MISSED_SHARE = 0.01;
/** ...and the simulation step plus draw must stay under half a 60 fps frame at the 95th percentile. */
const CPU_BUDGET_MS = 1000 / 60 / 2;

const scenes = [
  // A baseline: the empty test yard with nothing driving the page, to show what the browser itself allows.
  { name: 'Baseline: idle test yard', query: '?sandbox=dummies', drive: idle },
  { name: 'EMP squad (encounter)', query: '?sandbox=encounter', drive: fight },
  { name: 'THE IRON DOME, phase 1', query: '?boss=iron-dome', drive: fight },
];

const server = await preview({ preview: { port: 4174, strictPort: false, open: false }, logLevel: 'warn' });
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error('Preview server did not report a URL');
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--ignore-gpu-blocklist'] });

let slow = 0;
try {
  for (const scene of scenes) {
    const page = await browser.newPage({ viewport: VIEWPORT });
    await page.goto(new URL(scene.query, url).href);
    await page.waitForFunction(() => window.__game?.ready && window.__game.perf, null, { timeout: 60_000 });
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
    });
    await scene.drive(page, WARM_UP_MS);
    const from = await page.evaluate(() => ({ steps: window.__game.steps, frames: window.__game.frames }));
    await scene.drive(page, MEASURE_MS);
    const perf = await page.evaluate(([s, f]) => window.__game.perf(s, f), [from.steps, from.frames]);
    report(scene.name, gpu, perf);
    const problems = judge(perf);
    for (const problem of problems) console.log(`  SLOW: ${problem}`);
    if (problems.length > 0) slow++;
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(slow === 0 ? 'Perf: every scene held 60 fps.' : `Perf: ${slow} scene(s) were too slow.`);
process.exit(slow === 0 ? 0 : 1);

async function idle(page, ms) {
  await page.waitForTimeout(ms);
}

/** Holds fire on the nearest enemy, strafing, with Santa's health topped up so the fight lasts. */
async function fight(page, ms) {
  const moves = ['KeyA', 'KeyD'];
  let held = null;
  await page.mouse.down();
  const end = Date.now() + ms;
  for (let i = 0; Date.now() < end; i++) {
    const target = await page.evaluate(() => {
      const game = window.__game;
      if (game.santa().hp < 60) game.heal();
      const santa = game.santa();
      const enemies = game.enemies().filter((e) => e.type !== 'domeCore');
      enemies.sort((a, b) => Math.hypot(a.x - santa.x, a.z - santa.z) - Math.hypot(b.x - santa.x, b.z - santa.z));
      const e = enemies[0];
      return e ? game.toScreen(e.x, e.z) : null;
    });
    if (target) await page.mouse.move(target.x, target.y);
    if (i % 20 === 0) {
      if (held) await page.keyboard.up(held);
      held = moves[(i / 20) % moves.length];
      await page.keyboard.down(held);
    }
    await page.waitForTimeout(50);
  }
  if (held) await page.keyboard.up(held);
  await page.mouse.up();
}

function judge(perf) {
  const problems = [];
  if (perf.missedFrames > perf.frame.count * MAX_MISSED_SHARE) {
    problems.push(`${perf.missedFrames} of ${perf.frame.count} frames missed a refresh`);
  }
  const cpu = perf.step.p95 + perf.draw.p95;
  if (cpu > CPU_BUDGET_MS) problems.push(`CPU work ${cpu.toFixed(1)} ms per frame at the 95th percentile`);
  return problems;
}

function report(name, gpu, perf) {
  const ms = (s) => `p50 ${s.p50.toFixed(2)}  p95 ${s.p95.toFixed(2)}  max ${s.max.toFixed(2)} ms`;
  console.log(`${name}  [${gpu}]`);
  console.log(`  frame interval  ${ms(perf.frame)}  (${perf.frame.count} frames, ${perf.missedFrames} missed a refresh)`);
  console.log(`  simulation step ${ms(perf.step)}  (${perf.step.count} steps)`);
  console.log(`  draw (CPU side) ${ms(perf.draw)}`);
  console.log(`  last frame      ${perf.drawCalls} draw calls, ${perf.triangles.toLocaleString('en-US')} triangles`);
}
