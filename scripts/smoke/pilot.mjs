// The scripted playthroughs' hands: movement keys and the mouse, driven from the game's debug hook.

/** Below this, a direction's component does not press its key (keeps diagonals clean). */
const KEY_THRESHOLD = 0.38;

export function autopilot(page) {
  const held = new Set();
  let firing = false;

  const hold = async (key, on) => {
    if (on && !held.has(key)) {
      held.add(key);
      await page.keyboard.down(key);
    } else if (!on && held.has(key)) {
      held.delete(key);
      await page.keyboard.up(key);
    }
  };

  const pilot = {
    get firing() {
      return firing;
    },
    /** Holds the movement keys for a direction on the ground ({ x, z }, roughly unit length), or none for null. */
    async steer(dir) {
      await hold('KeyD', !!dir && dir.x > KEY_THRESHOLD);
      await hold('KeyA', !!dir && dir.x < -KEY_THRESHOLD);
      await hold('KeyS', !!dir && dir.z > KEY_THRESHOLD);
      await hold('KeyW', !!dir && dir.z < -KEY_THRESHOLD);
    },
    /** Walks toward `goal` around walls (the game's own path query). */
    async walk(goal, state) {
      const close = Math.hypot(goal.x - state.santa.x, goal.z - state.santa.z) < 0.6;
      const dir = close ? null : await page.evaluate(([x, z]) => window.__game.pathDirection(x, z), [goal.x, goal.z]);
      await pilot.steer(dir);
      if (!firing && dir) await pilot.aim(state.santa.x + dir.x * 4, state.santa.z + dir.z * 4);
    },
    async aim(x, z) {
      const p = await page.evaluate(([wx, wz]) => window.__game.toScreen(wx, wz), [x, z]);
      await page.mouse.move(p.x, p.y);
    },
    async fire(on) {
      if (on === firing) return;
      firing = on;
      if (on) await page.mouse.down();
      else await page.mouse.up();
    },
    /** Throws a present at the cursor (G); a no-op while the sack is on cooldown. */
    async throwPresent() {
      await page.keyboard.press('KeyG');
    },
    async release() {
      for (const key of [...held]) await hold(key, false);
      await pilot.fire(false);
    },
  };
  return pilot;
}

/** Waits for rendered frames (they keep coming while the simulation is paused, unlike steps). */
export function frameWaiter(page) {
  return async (count) => {
    const start = await page.evaluate(() => window.__game.frames);
    await page.waitForFunction((target) => window.__game.frames >= target, start + count, { timeout: 30_000, polling: 50 });
  };
}
