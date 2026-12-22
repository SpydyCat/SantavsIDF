import creditsText from '../../Credits.txt?raw';
import { type PanelSpec, type SliderItem, button } from '../ui/MenuStack';
import type { Engine } from './Engine';
import type { Settings } from './save';

/** Matches the bindings in src/core/Input.ts. */
const CONTROLS: readonly [action: string, keyboardMouse: string, gamepad: string][] = [
  ['Move', 'WASD / arrow keys', 'Left stick'],
  ['Point the gun', 'Mouse', 'Right stick'],
  ['Aim down the sights (hold)', 'Right mouse button', 'LT'],
  ['Shoot the rifle (hold)', 'Left mouse button', 'RT'],
  ['Reload', 'R', 'B'],
  ['Throw a present (explodes)', 'G', 'LB'],
  ['Candy-cane hook', 'F', 'RB'],
  ['Sleigh-bell dash', 'Space / Left Shift', 'A'],
  ['Silent Night (full spirit)', 'Q', 'Y'],
  ['Field dressing (stops the bleeding)', 'H', 'D-pad down'],
  ['Interact', 'E', 'X'],
  ['Pause', 'Esc / P', 'Start'],
  ['Menus', 'Arrows, Enter, Esc, or the mouse', 'D-pad, A, B'],
];

export function settingsPanel(engine: Engine): PanelSpec {
  return {
    id: 'settings',
    title: 'SETTINGS',
    items: [
      percentSlider(engine, 'Music volume', 'musicVolume', (level) => (engine.music.volume = level)),
      percentSlider(engine, 'Sound effects', 'sfxVolume', (level) => (engine.sfx.volume = level)),
      percentSlider(engine, 'Screen shake', 'screenShake'),
      button('Back', () => engine.menus.pop()),
    ],
  };
}

/** A 0 to 100% slider over one saved setting. `apply` puts the change into effect at once. */
function percentSlider(engine: Engine, label: string, key: keyof Settings, apply?: (level: number) => void): SliderItem {
  return {
    kind: 'slider',
    label,
    value: Math.round(engine.save.data.settings[key] * 100),
    min: 0,
    max: 100,
    step: 5,
    format: (value) => `${value}%`,
    onChange: (value) => {
      apply?.(value / 100);
      engine.save.setSetting(key, value / 100);
    },
  };
}

export function controlsPanel(engine: Engine): PanelSpec {
  const table = document.createElement('table');
  table.className = 'controls-table';
  table.append(row('th', ['', 'Keyboard and mouse', 'Gamepad']));
  for (const binding of CONTROLS) table.append(row('td', binding));
  return { id: 'controls', title: 'CONTROLS', body: table, items: [button('Back', () => engine.menus.pop())] };
}

/** Everyone in Credits.txt, as written there. */
export function creditsPanel(engine: Engine): PanelSpec {
  const text = document.createElement('div');
  text.className = 'credits-text';
  text.textContent = creditsText.replace(/\r\n/g, '\n').trim();
  return { id: 'credits', title: 'CREDITS', body: text, items: [button('Back', () => engine.menus.pop())] };
}

function row(cell: 'th' | 'td', values: readonly string[]): HTMLTableRowElement {
  const tr = document.createElement('tr');
  for (const value of values) {
    const el = document.createElement(cell);
    el.textContent = value;
    tr.append(el);
  }
  return tr;
}
