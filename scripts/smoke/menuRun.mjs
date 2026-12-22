// M9 smoke: every menu, driven by the keyboard alone, the mouse alone, and a gamepad.
// Title → Settings / Controls / Credits → Act 0 → the EMP level → pause → its sub-menus → quit to title.
// The game-over, level-complete and slice-complete cards are covered by the level and boss runs.

const MENU_TIMEOUT = 30_000;

/** The menu panel on top, or null. */
const menuState = (page) => page.evaluate(() => window.__game.menu());

/** Waits until panel `id` is on top and taking input. */
async function waitMenu(page, id) {
  await page.waitForFunction(
    (wanted) => {
      const menu = window.__game?.menu?.();
      return menu?.id === wanted && !menu.locked;
    },
    id,
    { timeout: MENU_TIMEOUT, polling: 50 },
  );
  return menuState(page);
}

async function waitMode(page, mode) {
  await page.waitForFunction((wanted) => window.__game?.mode === wanted && window.__game.ready, mode, {
    timeout: 60_000,
    polling: 50,
  });
}

async function waitFocus(page, index) {
  await page.waitForFunction((wanted) => window.__game.menu()?.focused === wanted, index, { timeout: MENU_TIMEOUT, polling: 30 });
}

async function waitNoMenu(page) {
  await page.waitForFunction(() => window.__game.menu() === null, null, { timeout: MENU_TIMEOUT, polling: 50 });
}

/** True if the simulation stands still for a few frames (paused). */
async function isFrozen(page) {
  const before = await page.evaluate(() => ({ steps: window.__game.steps, frames: window.__game.frames }));
  await page.waitForFunction((f) => window.__game.frames >= f + 15, before.frames, { timeout: MENU_TIMEOUT, polling: 30 });
  return (await page.evaluate(() => window.__game.steps)) === before.steps;
}

async function stepsAdvance(page) {
  const steps = await page.evaluate(() => window.__game.steps);
  await page.waitForFunction((s) => window.__game.steps >= s + 30, steps, { timeout: MENU_TIMEOUT, polling: 50 });
}

/** Moves keyboard focus to the item labelled `label` and presses Enter. */
async function choose(page, label) {
  const menu = await menuState(page);
  const target = menu.items.findIndex((item) => item === label);
  if (target < 0) throw new Error(`no "${label}" in ${JSON.stringify(menu)}`);
  const key = target > menu.focused ? 'ArrowDown' : 'ArrowUp';
  for (let i = 0; i < Math.abs(target - menu.focused); i++) await page.keyboard.press(key);
  await waitFocus(page, target);
  await page.keyboard.press('Enter');
}

/** Clicks the item labelled `label` on the panel on top. */
async function click(page, label) {
  await page.getByRole('button', { name: label, exact: true }).click();
}

export const menusKeyboard = {
  name: 'menus-keyboard',
  async run({ page, assert, shot }) {
    await waitMode(page, 'title');
    let menu = await waitMenu(page, 'title');
    assert(JSON.stringify(menu.items) === JSON.stringify(['Start', 'Settings', 'Controls', 'Credits']), `title items: ${menu.items}`);
    const music = await page.evaluate(() => window.__game.music());
    assert(music.track.includes('Main%20Menu') && music.playing, `the Main Menu track should play: ${JSON.stringify(music)}`);
    await shot('menu-title');

    await choose(page, 'Settings');
    menu = await waitMenu(page, 'settings');
    const defaults = ['Music volume: 45%', 'Sound effects: 70%', 'Screen shake: 100%', 'Back'];
    assert(JSON.stringify(menu.items) === JSON.stringify(defaults), `default settings: ${menu.items}`);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.__game.menu().items[0] === 'Music volume: 55%', null, { timeout: MENU_TIMEOUT });
    const volume = await page.evaluate(() => window.__game.music().volume);
    assert(Math.abs(volume - 0.55) < 1e-6, `the music volume should follow the slider, got ${volume}`);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await waitFocus(page, 2);
    await page.keyboard.press('ArrowLeft');
    await page.waitForFunction(() => window.__game.menu().items[2] === 'Screen shake: 95%', null, { timeout: MENU_TIMEOUT });
    const audioState = await page.evaluate(() => window.__audio.state());
    assert(audioState === 'running', `the menus should have started the sound effects, state ${audioState}`);
    await shot('menu-settings');
    await page.keyboard.press('Escape');
    menu = await waitMenu(page, 'title');
    assert(menu.focused === 1, 'going back should keep the focus on Settings');

    await choose(page, 'Controls');
    await waitMenu(page, 'controls');
    const rows = await page.locator('.controls-table tr').count();
    assert(rows >= 10, `the controls table looks short (${rows} rows)`);
    await shot('menu-controls');
    await page.keyboard.press('Escape');
    await waitMenu(page, 'title');

    await choose(page, 'Credits');
    await waitMenu(page, 'credits');
    const credits = await page.locator('.credits-text').textContent();
    assert(credits.includes('Raven Vector') && credits.includes('J-Toastie') && credits.includes('Zsky'), 'the credits should come from Credits.txt');
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowDown');
    await page.waitForFunction(() => document.querySelector('.menu-credits .menu-body').scrollTop > 0, null, { timeout: MENU_TIMEOUT });
    await shot('menu-credits');
    await page.keyboard.press('Escape');
    await waitMenu(page, 'title');

    // Act 0, card by card.
    await choose(page, 'Start');
    await waitMode(page, 'story');
    assert(!(await page.evaluate(() => window.__game.music().playing)), 'Act 0 should play in silence');
    const total = (await page.evaluate(() => window.__game.story())).total;
    const storyShots = { 1: 'story-crash', 2: 'story-terminal', 4: 'story-rudolph', 5: 'story-statement', [total]: 'story-motto' };
    for (let beat = 1; beat <= total; beat++) {
      menu = await waitMenu(page, 'story');
      assert((await page.evaluate(() => window.__game.story().beat)) === beat, `expected story card ${beat}`);
      if (storyShots[beat]) {
        await page.waitForTimeout(1400); // let the lines fade in
        await shot(storyShots[beat]);
      }
      assert(menu.items[0] === (beat === total ? 'Begin' : 'Continue'), `card ${beat} items: ${menu.items}`);
      await page.keyboard.press('Enter');
      if (beat < total) await page.waitForFunction((b) => window.__game.story?.().beat === b + 1, beat, { timeout: MENU_TIMEOUT });
    }

    // The level, its pause menu and back out.
    await waitMode(page, 'level');
    await stepsAdvance(page);
    await page.keyboard.press('Escape');
    menu = await waitMenu(page, 'pause');
    assert(
      JSON.stringify(menu.items) === JSON.stringify(['Resume', 'Retry from checkpoint', 'Settings', 'Controls', 'Quit to title']),
      `pause items: ${menu.items}`,
    );
    assert(await isFrozen(page), 'the game should stand still while paused');
    await shot('menu-pause');
    await choose(page, 'Settings');
    menu = await waitMenu(page, 'settings');
    assert(
      menu.items[0] === 'Music volume: 55%' && menu.items[2] === 'Screen shake: 95%',
      `the settings should be shared with the title: ${menu.items}`,
    );
    await page.keyboard.press('Escape');
    await waitMenu(page, 'pause');
    await page.keyboard.press('Escape');
    await waitNoMenu(page);
    await stepsAdvance(page);
    const santa = await page.evaluate(() => window.__game.santa());
    assert(!santa.dashing, 'closing the menu should not leak a press into the game');

    await page.keyboard.press('KeyP');
    await waitMenu(page, 'pause');
    await choose(page, 'Quit to title');
    await waitMode(page, 'title');
    menu = await waitMenu(page, 'title');
    assert(menu.items[0] === 'Continue: EMP' && menu.items[1] === 'New game', `the title should offer Continue: ${menu.items}`);

    // The save survives a reload.
    await page.reload();
    await waitMode(page, 'title');
    menu = await waitMenu(page, 'title');
    assert(menu.items[0] === 'Continue: EMP', `Continue should survive a reload: ${menu.items}`);
    const saved = await page.evaluate(() => window.__game.music().volume);
    assert(Math.abs(saved - 0.55) < 1e-6, `the volume should survive a reload, got ${saved}`);
  },
};

export const menusMouse = {
  name: 'menus-mouse',
  async run({ page, assert, shot }) {
    await waitMode(page, 'title');
    await waitMenu(page, 'title');

    await click(page, 'Settings');
    await waitMenu(page, 'settings');
    const sliders = page.locator('.menu-slider input');
    const music = await sliders.nth(0).boundingBox();
    await page.mouse.click(music.x + music.width * 0.2, music.y + music.height / 2);
    await page.waitForFunction(() => window.__game.music().volume < 0.4, null, { timeout: MENU_TIMEOUT });
    const effects = await sliders.nth(1).boundingBox();
    await page.mouse.click(effects.x + effects.width * 0.9, effects.y + effects.height / 2);
    await page.waitForFunction(() => Number.parseInt(window.__game.menu().items[1].split(': ')[1]) >= 80, null, { timeout: MENU_TIMEOUT });
    await click(page, 'Back');
    await waitMenu(page, 'title');

    await click(page, 'Controls');
    await waitMenu(page, 'controls');
    await click(page, 'Back');
    await waitMenu(page, 'title');

    await click(page, 'Credits');
    await waitMenu(page, 'credits');
    await page.locator('.menu-credits .menu-body').hover();
    await page.mouse.wheel(0, 400);
    await page.waitForFunction(() => document.querySelector('.menu-credits .menu-body').scrollTop > 0, null, { timeout: MENU_TIMEOUT });
    await click(page, 'Back');
    await waitMenu(page, 'title');

    await click(page, 'Start');
    await waitMode(page, 'story');
    await waitMenu(page, 'story');
    await click(page, 'Continue');
    await page.waitForFunction(() => window.__game.story().beat === 2, null, { timeout: MENU_TIMEOUT });
    await waitMenu(page, 'story');
    await click(page, 'Skip intro');

    await waitMode(page, 'level');
    await stepsAdvance(page);
    await page.locator('.pause-button').click();
    await waitMenu(page, 'pause');
    assert(await isFrozen(page), 'the pause button should pause the game');
    await click(page, 'Controls');
    await waitMenu(page, 'controls');
    await click(page, 'Back');
    await waitMenu(page, 'pause');
    await click(page, 'Resume');
    await waitNoMenu(page);
    await stepsAdvance(page);

    await page.locator('.pause-button').click();
    await waitMenu(page, 'pause');
    await click(page, 'Quit to title');
    await waitMode(page, 'title');
    const menu = await waitMenu(page, 'title');
    assert(menu.items[0] === 'Continue: EMP', `the title should offer Continue: ${menu.items}`);
    await shot('menu-title-continue');
  },
};

/** A standard-mapping gamepad the test presses buttons on (navigator.getGamepads is replaced before boot). */
function installFakePad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = { id: 'smoke pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons, timestamp: 0 };
  window.__pad = pad;
  navigator.getGamepads = () => [pad];
}

/** Holds a gamepad button for a few animation frames, so the game is sure to sample it, then lets go. */
async function tap(page, button) {
  const hold = (down) =>
    page.evaluate(
      async ([index, isDown]) => {
        const b = window.__pad.buttons[index];
        b.pressed = isDown;
        b.value = isDown ? 1 : 0;
        for (let i = 0; i < 4; i++) await new Promise((resolve) => requestAnimationFrame(resolve));
      },
      [button, down],
    );
  await hold(true);
  await hold(false);
}

const PAD = { a: 0, b: 1, start: 9, up: 12, down: 13, right: 15 };

export const menusGamepad = {
  name: 'menus-gamepad',
  init: installFakePad,
  async run({ page, assert }) {
    await waitMode(page, 'title');
    await waitMenu(page, 'title');
    await tap(page, PAD.down);
    await waitFocus(page, 1);
    await tap(page, PAD.a);
    await waitMenu(page, 'settings');
    await tap(page, PAD.right);
    await page.waitForFunction(() => window.__game.menu().items[0] === 'Music volume: 50%', null, { timeout: MENU_TIMEOUT });
    await tap(page, PAD.b);
    await waitMenu(page, 'title');
    await tap(page, PAD.up);
    await waitFocus(page, 0);
    await tap(page, PAD.a);
    await waitMode(page, 'story');
    await waitMenu(page, 'story');
    await tap(page, PAD.b);

    await waitMode(page, 'level');
    await stepsAdvance(page);
    await tap(page, PAD.start);
    await waitMenu(page, 'pause');
    assert(await isFrozen(page), 'Start should pause the game');
    await tap(page, PAD.start);
    await waitNoMenu(page);
    await stepsAdvance(page);
    const santa = await page.evaluate(() => window.__game.santa());
    assert(!santa.dashing, 'closing the pause menu with Start should not make Santa dash');
  },
};
