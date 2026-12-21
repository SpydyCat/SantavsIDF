import creditsText from '../../Credits.txt?raw';
import { type PanelSpec, button } from '../ui/MenuStack';
import type { Engine } from './Engine';

/** Matches the bindings in src/core/Input.ts. */
const CONTROLS: readonly [action: string, keyboardMouse: string, gamepad: string][] = [
  ['Move', 'WASD / arrow keys', 'Left stick'],
  ['Aim', 'Mouse', 'Right stick'],
  ['Throw presents (hold)', 'Left mouse button', 'RT'],
  ['Candy-cane hook', 'Right mouse button', 'RB / LT'],
  ['Sleigh-bell dash', 'Space / Left Shift', 'A / LB'],
  ['Silent Night (full spirit)', 'Q', 'Y'],
  ['Interact', 'E', 'X'],
  ['Pause', 'Esc / P', 'Start'],
  ['Menus', 'Arrows, Enter, Esc, or the mouse', 'D-pad, A, B'],
];

export function settingsPanel(engine: Engine): PanelSpec {
  return {
    id: 'settings',
    title: 'SETTINGS',
    items: [
      {
        kind: 'slider',
        label: 'Music volume',
        value: Math.round(engine.save.data.settings.musicVolume * 100),
        min: 0,
        max: 100,
        step: 5,
        format: (value) => `${value}%`,
        onChange: (value) => {
          engine.music.volume = value / 100;
          engine.save.setMusicVolume(value / 100);
        },
      },
      button('Back', () => engine.menus.pop()),
    ],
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
