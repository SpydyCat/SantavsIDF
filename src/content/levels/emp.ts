import type { LevelDefinition } from '../../game/level';
import { type Solid, crate, fence, gate, perimeter, prop, wall } from '../../world/geometry';

/**
 * Level 2, "EMP" (Design Doc §13, Level & Boss Drafts #2): a radar and
 * electronic-warfare complex on the edge of the Strip. Santa breaks in at the
 * south fence, takes three relay nodes offline (which drops the force field
 * around the radar plaza), plants an EMP device at the mast, holds the area
 * while it charges and detonates it.
 *
 * Layout, south (+z, bottom of the screen) to north:
 *   z  60 → 42  the breach in the perimeter fence
 *   z  42 → 13  container yard (relay A, west)
 *   z  13 → -15 comms block (relay B, inside the east building)
 *   z -15 → -37 motor pool (relay C, west)
 *   z -37 → -60 radar plaza, behind the relay-powered gate
 *
 * This is the vertical-slice cut, about 6–8 minutes. The Design Doc's
 * 20–25 minute version is a content pass for after the slice.
 */

const WIDTH = 44;
const DEPTH = 120;

/** Radians about Y for enemy placements: 0 faces south (+Z, toward the camera). */
const SOUTH = 0;
const EAST = Math.PI / 2;
const WEST = -Math.PI / 2;

function breach(): Solid[] {
  return [
    // The perimeter fence, cut open in the middle.
    fence(-12.5, 47, 19, 0.2),
    fence(12.5, 47, 19, 0.2),
    prop('sandbags', -8, 51, 2.48, 0.8, 1),
    prop('sandbags', 8, 52, 2.48, 0.8, 1),
    prop('guardTower', -17, 44, 1.95, 1.95, 5),
    prop('sandbags', 7, 41.5, 2.48, 0.8, 1),
    prop('barrierLarge', -7.5, 42, 2.8, 0.3, 1.2),
    crate(-12, 40, 1.4, 'crateB'),
  ];
}

function containerYard(): Solid[] {
  return [
    // West bay with relay A, entered through the gap between two containers.
    prop('containerGreen', -7, 30, 2.56, 5.7, 2.6),
    prop('containerGreen', -7, 18.5, 2.56, 5.7, 2.6),
    prop('containerSmall', -18, 31.5, 2.47, 2.35, 2.4),
    crate(-12.5, 20.5, 1.4),
    crate(-18.5, 18.5, 1.4, 'crateC'),
    // East side.
    prop('containerGreen', 8, 24, 2.56, 5.7, 2.6),
    prop('containerSmall', 13.5, 30, 2.47, 2.35, 2.4),
    prop('containerGreen', 16, 18, 5.7, 2.56, 2.6),
    crate(2.5, 27, 1.2, 'crateB'),
    // The wall between the yard and the comms block.
    wall(-16, 12.5, 12, 1),
    wall(16, 12.5, 12, 1),
  ];
}

function commsBlock(): Solid[] {
  return [
    // The east building (relay B), door on its west side.
    wall(13, 9, 15, 1),
    wall(13, -5, 15, 1),
    wall(20, 2, 1, 13),
    wall(6, 6.25, 1, 4.5),
    wall(6, -2.75, 1, 3.5),
    prop('serverBank', 10, 7.9, 1.03, 0.55, 1.9),
    prop('serverBank', 12, 7.9, 1.03, 0.55, 1.9),
    prop('serverBank', 11, 1.5, 1.03, 0.55, 1.9),
    prop('serverBank', 12.1, 1.5, 1.03, 0.55, 1.9),
    // West: the PR uplink dishes, and a pocket behind the second one.
    prop('satelliteDish', -14, 5, 2.73, 2.73, 2.4),
    prop('satelliteDish', -15, -8, 2.73, 2.73, 2.4),
    wall(-9, -1, 1, 8),
    crate(-2.5, -4, 1.4, 'crateC'),
    // The wall between the comms block and the motor pool.
    wall(-14, -14.5, 16, 1),
    wall(14, -14.5, 16, 1),
  ];
}

function motorPool(): Solid[] {
  return [
    // Relay C's sandbag nest.
    prop('sandbags', -15, -23.5, 2.48, 0.8, 1),
    prop('sandbags', -11.5, -27, 0.8, 2.48, 1),
    prop('containerSmall', -6, -24, 2.47, 2.35, 2.4),
    prop('containerSmall', 6, -29, 2.47, 2.35, 2.4),
    crate(2, -21.5, 1.4),
    crate(3.4, -22, 1.2, 'crateB'),
    prop('guardTower', 17, -20, 1.95, 1.95, 5),
    // The east pocket.
    prop('containerGreen', 15, -30, 5.7, 2.56, 2.6),
    // The plaza wall, with the relay-powered force field across its opening.
    wall(-13, -37, 18, 1),
    wall(13, -37, 18, 1),
    gate('plaza', 0, -37, 8, 1),
  ];
}

function radarPlaza(): Solid[] {
  return [
    prop('radarMast', 0, -52, 3, 3, 5),
    prop('sandbags', -6, -44, 2.48, 0.8, 1),
    prop('sandbags', 6, -44, 2.48, 0.8, 1),
    prop('sandbags', -9.5, -51, 0.8, 2.48, 1),
    prop('sandbags', 9.5, -51, 0.8, 2.48, 1),
    prop('containerSmall', -18, -42, 2.47, 2.35, 2.4),
    prop('containerSmall', 18, -42, 2.47, 2.35, 2.4),
    crate(-13, -47, 1.4, 'crateC'),
    crate(13, -47, 1.4),
  ];
}

/** Where the plaza's reinforcements come from: its back corners and the opened gate. */
const NORTH_WEST = { x: -19, z: -58 };
const NORTH_EAST = { x: 19, z: -58 };
const THROUGH_GATE = { x: 0, z: -33 };

export const EMP_LEVEL: LevelDefinition = {
  id: 'emp',
  title: 'EMP',
  music: 'Music/11 - Santa VS the IDF - EMP.mp3',
  geometry: {
    width: WIDTH,
    depth: DEPTH,
    groundColor: 0x6b675f,
    spawn: { x: 0, z: 55 },
    solids: [
      ...perimeter(WIDTH, DEPTH),
      ...breach(),
      ...containerYard(),
      ...commsBlock(),
      ...motorPool(),
      ...radarPlaza(),
    ],
  },
  relays: [
    { id: 'relayA', at: { x: -15, z: 24 } },
    { id: 'relayB', at: { x: 16, z: 6 } },
    { id: 'relayC', at: { x: -15, z: -27 } },
  ],
  relayGate: 'plaza',
  plantSite: { x: 0, z: -48.5 },
  encounters: [
    {
      id: 'breach',
      enemies: [
        { type: 'techSoldier', at: { x: -4, z: 38 }, facing: SOUTH },
        { type: 'techSoldier', at: { x: 4, z: 38 }, facing: SOUTH },
      ],
      devices: [{ id: 'canister-breach', kind: 'empCanister', at: { x: 0, z: 39.5 } }],
    },
    {
      id: 'yard',
      enemies: [
        { type: 'shieldOperator', at: { x: -11, z: 24 }, facing: EAST },
        { type: 'techSoldier', at: { x: -17, z: 27.5 }, facing: EAST },
        { type: 'drone', at: { x: 2, z: 21 } },
      ],
      devices: [
        { id: 'canister-yard', kind: 'empCanister', at: { x: -9.5, z: 26.5 } },
        { id: 'jammer-yard', kind: 'jammer', at: { x: -19.5, z: 22 }, firstDelay: 1.5 },
      ],
    },
    {
      id: 'comms',
      enemies: [
        { type: 'techSoldier', at: { x: 17, z: 0 }, facing: WEST },
        { type: 'techSoldier', at: { x: 15, z: -3 }, facing: WEST },
        { type: 'shieldOperator', at: { x: 3.5, z: 1.5 }, facing: SOUTH },
        { type: 'drone', at: { x: -4, z: 2 } },
      ],
      devices: [{ id: 'canister-comms', kind: 'empCanister', at: { x: 15.5, z: 0.5 } }],
    },
    {
      id: 'motorpool',
      enemies: [
        { type: 'techSoldier', at: { x: -9, z: -31 }, facing: SOUTH },
        { type: 'techSoldier', at: { x: 8, z: -26 }, facing: SOUTH },
        { type: 'shieldOperator', at: { x: -10, z: -25 }, facing: SOUTH },
        { type: 'drone', at: { x: 0, z: -30 } },
        { type: 'drone', at: { x: -14, z: -33 } },
      ],
      devices: [
        { id: 'canister-motorpool-a', kind: 'empCanister', at: { x: -12, z: -29.5 } },
        { id: 'canister-motorpool-b', kind: 'empCanister', at: { x: -8.5, z: -32.5 } },
        { id: 'jammer-motorpool', kind: 'jammer', at: { x: -19, z: -31 }, firstDelay: 1 },
      ],
    },
    {
      id: 'plaza',
      enemies: [
        { type: 'techSoldier', at: { x: -8, z: -55 }, facing: SOUTH },
        { type: 'shieldOperator', at: { x: 7, z: -47 }, facing: SOUTH },
      ],
      devices: [
        { id: 'jammer-plaza-west', kind: 'jammer', at: { x: -16, z: -56 }, firstDelay: 2 },
        { id: 'jammer-plaza-east', kind: 'jammer', at: { x: 16, z: -56 }, firstDelay: 5 },
      ],
    },
  ],
  defendWaves: [
    {
      at: 4,
      enemies: [
        { type: 'techSoldier', at: NORTH_WEST, facing: SOUTH },
        { type: 'techSoldier', at: NORTH_EAST, facing: SOUTH },
      ],
    },
    {
      at: 15,
      enemies: [
        { type: 'drone', at: NORTH_EAST },
        { type: 'drone', at: NORTH_WEST },
        { type: 'shieldOperator', at: THROUGH_GATE },
      ],
    },
    {
      at: 27,
      enemies: [
        { type: 'techSoldier', at: THROUGH_GATE },
        { type: 'shieldOperator', at: NORTH_WEST, facing: SOUTH },
        { type: 'drone', at: NORTH_EAST },
      ],
    },
  ],
  checkpoints: [
    { id: 'breach', at: { x: 0, z: 55 }, zone: { x: 0, z: 55, width: WIDTH, depth: 6 } },
    { id: 'yard', at: { x: 0, z: 34 }, zone: { x: 0, z: 34, width: WIDTH, depth: 3 } },
    { id: 'comms', at: { x: 0, z: 10.5 }, zone: { x: 0, z: 10.5, width: WIDTH, depth: 3 } },
    { id: 'motorpool', at: { x: 0, z: -17 }, zone: { x: 0, z: -17, width: WIDTH, depth: 3 } },
    { id: 'plaza', at: { x: 0, z: -40 }, zone: { x: 0, z: -40, width: WIDTH, depth: 3 } },
  ],
  memories: [
    {
      id: 'fog',
      at: { x: 19.5, z: 37 },
      title: 'The First Foggy Night',
      lines: [
        "Rudolph's first Christmas Eve at the front of the team, the fog was so thick Santa couldn't see his own mittens.",
        'Rudolph never bragged about the nose. He just looked back and said, "Stay close. I\'ve got you."',
        'He said it every year after that. Every single takeoff. "I\'ve got you."',
      ],
    },
    {
      id: 'carrots',
      at: { x: -19.5, z: -11.5 },
      title: 'The Carrot Ledger',
      lines: [
        'Rudolph kept a tiny notebook of every carrot left out for the team, house by house.',
        "Last year's page for Gaza was the longest in the book. Kids with almost nothing had still left something out.",
        'He wanted to bring them double this year. He had already planned the route.',
      ],
    },
    {
      id: 'takeoff',
      at: { x: 19.5, z: -33.5 },
      title: 'The Last Takeoff',
      lines: [
        'The radar lock came two seconds before the first missile. Rudolph heard it before Santa did.',
        'He pulled the whole team hard to the left: away from the rooftops, out over the dark.',
        'Santa still does not know if he was trying to save the sleigh, or the people asleep below it.',
      ],
    },
  ],
  announcements: [
    {
      id: 'start',
      text: 'Attention Sector 7: a sleigh was intercepted last night. A review has found the sleigh responsible for being shot down.',
      when: { moment: 'start' },
    },
    {
      id: 'yard',
      text: 'Reminder: the container yard is a humanitarian zone until further notice. Further notice: now.',
      when: { zone: { x: 0, z: 30, width: WIDTH, depth: 4 } },
    },
    {
      id: 'relay1',
      text: 'Relay node offline. Technicians will describe this as a planned maintenance window.',
      when: { moment: 'relay1' },
    },
    {
      id: 'comms',
      text: 'Comms block: please stop asking the targeting computer to approve its own targets. It already does.',
      when: { zone: { x: 0, z: 7, width: WIDTH, depth: 4 } },
    },
    {
      id: 'relay2',
      text: 'Second relay offline. Do not call it sabotage. The approved term is "unscheduled self-defense event".',
      when: { moment: 'relay2' },
    },
    {
      id: 'motorpool',
      text: 'Motor pool: drones are to be returned with the same number of rotors they left with.',
      when: { zone: { x: 0, z: -20, width: WIDTH, depth: 4 } },
    },
    {
      id: 'relay3',
      text: 'All relay nodes offline. The radar plaza is no longer secure. Neither is anyone else, but that is policy.',
      when: { moment: 'relay3' },
    },
    {
      id: 'gate',
      text: 'Plaza lockdown has failed open. Command would like to clarify it was always designed to fail open.',
      when: { moment: 'gateOpen' },
    },
    {
      id: 'planted',
      text: 'Unauthorized device at the radar mast. All units converge. Collateral damage is pre-approved.',
      when: { moment: 'planted' },
    },
    {
      id: 'contested',
      text: 'Units at the mast: stand next to the device. Standing next to it is the strategy.',
      when: { moment: 'contested' },
    },
    {
      id: 'half',
      text: 'Device at fifty percent. Command assures the public it is well under fifty percent.',
      when: { moment: 'halfCharged' },
    },
    {
      id: 'armed',
      text: 'The device is armed. Command is preparing a statement on why this was the plan all along.',
      when: { moment: 'armed' },
    },
    {
      id: 'detonated',
      text: 'Sector 7 air defense is offline. The radar sees nothing. In fairness, it only ever saw what it was told to.',
      when: { moment: 'detonated' },
    },
    {
      id: 'respawn1',
      text: 'Intruder neutralized. Correction: intruder un-neutralized. Correction to follow.',
      when: { moment: 'respawn' },
    },
    {
      id: 'respawn2',
      text: 'An internal inquiry has cleared us of any responsibility for the intruder getting back up.',
      when: { moment: 'respawn' },
    },
    {
      id: 'respawn3',
      text: 'Intruder confirmed dead for the third time. Casualty figures will be revised to zero.',
      when: { moment: 'respawn' },
    },
  ],
  signs: [
    { at: { x: 0, z: 47 }, height: 2.8, text: 'SECTOR 7 ELECTRONIC WARFARE · Precision guaranteed or your outrage back' },
    { at: { x: -15, z: 24 }, height: 1.9, text: 'RELAY NODE A · Keeps the radar honest. Well. Keeps the radar.' },
    { at: { x: 8, z: 24 }, height: 3, text: 'CONTENTS: "DUAL USE" (all of them, including this sign)' },
    { at: { x: 6, z: 1.5 }, height: 3, text: 'TARGET BANK · Now generating 100 targets a day. Approving 100 a day.' },
    { at: { x: 11.5, z: 1.5 }, height: 2.3, text: 'PROPORTIONALITY CALCULATOR · Out of order since installation' },
    { at: { x: -14, z: 5 }, height: 2.9, text: "PR UPLINK · Statements pre-written for events that haven't happened yet" },
    { at: { x: 17, z: -20 }, height: 5.4, text: 'OBSERVATION POST · Observed: nothing. Reason: policy.' },
    { at: { x: -15, z: -27 }, height: 1.9, text: 'RELAY NODE C · Report sabotage to the Office of It Was Fine' },
    { at: { x: 0, z: -52 }, height: 5.4, text: 'SECTOR 7 AIR DEFENSE RADAR · Sees everything. Remembers what it is told.' },
    { at: { x: -18, z: -42 }, height: 2.8, text: 'DAYS SINCE AN INTERNAL INQUIRY FOUND NO WRONGDOING: 0' },
  ],
};
