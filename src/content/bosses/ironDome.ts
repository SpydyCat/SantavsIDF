import type { IronDomeDefinition } from '../../game/IronDomeRunner';
import { type Solid, crate, perimeter, prop } from '../../world/geometry';

/**
 * Boss 1, THE IRON DOME (Design Doc §13, Level & Boss Drafts #3): the air
 * defense system itself in a monstrous, three-phase form. Satire target: the
 * system that makes the sky lethal for anything that isn't authorized.
 *
 * Arena, 36 × 32, the dome in the middle of the north half:
 *   phase 1  launcher batteries west, east and north of the dome
 *   phase 2  the radar truck drives a loop around it (x ±11, z 4.5 → -12)
 *   phase 3  the shell rises: radius 6.5 around the core at (0, -4)
 * Cover stays off the truck's loop, so it never has to steer round anything.
 */
const WIDTH = 36;
const DEPTH = 32;

const solids: Solid[] = [
  ...perimeter(WIDTH, DEPTH),
  // South: where Santa comes in.
  prop('sandbags', -6, 8.5, 2.48, 0.8, 1),
  prop('sandbags', 6, 8.5, 2.48, 0.8, 1),
  prop('barrierLarge', -10.5, 8, 2.8, 0.3, 1.2),
  prop('barrierLarge', 10.5, 8, 2.8, 0.3, 1.2),
  crate(-3, 13.5, 1.2, 'crateB'),
  crate(3, 13.5, 1.2),
  prop('containerSmall', -15.5, 10, 2.47, 2.35, 2.4),
  prop('containerSmall', 15.5, 10, 2.47, 2.35, 2.4),
  // Flanks, outside the loop: somewhere to break the radar's line of sight.
  prop('sandbags', -15.5, 2.5, 0.8, 2.48, 1),
  prop('sandbags', 15.5, 2.5, 0.8, 2.48, 1),
  prop('barrierLarge', -14.5, -4, 2.8, 0.3, 1.2),
  prop('barrierLarge', 14.5, -4, 2.8, 0.3, 1.2),
  crate(-15.5, -9.5, 1.2, 'crateC'),
  crate(15.5, -9.5, 1.2, 'crateC'),
  // North corners.
  prop('guardTower', -16.5, -14.5, 1.95, 1.95, 5),
  prop('guardTower', 16.5, -14.5, 1.95, 1.95, 5),
  crate(-14.5, -14, 1.4, 'crateB'),
  crate(14.5, -14, 1.4, 'crateC'),
];

export const IRON_DOME: IronDomeDefinition = {
  title: 'THE IRON DOME',
  music: 'Music/04 - Santa VS the IDF official ost - THE IRON DOME.mp3',
  geometry: { width: WIDTH, depth: DEPTH, groundColor: 0x625d55, solids, spawn: { x: 0, z: 12 } },
  dome: { x: 0, z: -4 },
  start: { x: 0, z: 12 },
  batteries: [
    { at: { x: -12, z: -6 }, firstSalvo: 2.5 },
    { at: { x: 12, z: -6 }, firstSalvo: 4 },
    { at: { x: 0, z: -13 }, firstSalvo: 5.5 },
  ],
  truckRoute: [
    { x: -11, z: 4.5 },
    { x: 11, z: 4.5 },
    { x: 11, z: -12 },
    { x: -11, z: -12 },
  ],
  canisters: [
    { x: -8, z: 1.5 },
    { x: 8, z: 1.5 },
    { x: -8, z: -9 },
    { x: 8, z: -9 },
  ],
  lines: {
    start: [
      'IRON DOME online. Airspace status: closed. Authorized aircraft: ours.',
      'Hostile detected: one man, red suit, one of our rifles, a sack. Contents assumed to be weapons. Correctly, for once.',
    ],
    firstIntercept: ['Present intercepted. Cost: fifty thousand dollars. Contents: one sock. Budget impact: none. It never is.'],
    armorHint: ['Our hardware is armored against small arms. Explosive presents were not in the threat model. This is classified.'],
    interceptHint: ['Reminder: batteries cannot intercept anything fired at point-blank range. This information is classified.'],
    batteryLost: ['Battery lost. Emergency funding requested. Emergency funding approved before the request was finished.'],
    radar: ['Mobile radar deployed. If it moves, it is a threat. If it does not move, it is hiding.'],
    radarHint: ['Note: the radar cannot see through cover, or through an EMP. Both facts are classified.'],
    radarLock: ['Target acquired: man in red suit. Collateral damage assessment: pending. Forever.'],
    radarBlind: ['Radar blind. Switching to backup protocol: everything is a target.'],
    dome: ['Dome shield raised. Nothing gets in. Nothing gets out. We call this security.'],
    domeHint: ['The Dome is impenetrable. Except through the opening. The opening is classified.'],
    inside: ['Breach inside the Dome. This scenario was not in the sales brochure.'],
    overloadHalf: ['Overload at fifty percent. Please stop delivering presents inside the Dome.'],
    overloadCritical: ['Critical overload. Requesting a ceasefire. Ceasefires are for other people. Request withdrawn.'],
    cracked: ['Dome integrity: zero. Airspace status: open. This was not supposed to be possible.'],
    respawn: [
      'Threat eliminated. Victory announced. Threat has returned. Victory remains announced.',
      'Threat neutralized again. Threats neutralized this year: all of them. Threats remaining: all of them.',
      'Hostile down. Requesting a bigger budget anyway.',
    ],
  },
};

/** The end card after the dome cracks: sincere, with the bill attached. */
export function ironDomeEnding(spend: number): string {
  return [
    'The sky over this part of Gaza is open tonight.',
    'Santa looks up for a long time. Out of habit, he waits for a red glow to lead the way. It does not come.',
    `Spent by the Dome on interceptors and missiles: $${spend.toLocaleString('en-US')}`,
  ].join('\n');
}
