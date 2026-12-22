import type { Vec2 } from './math';

/** Discrete things the player can do. Each is reported once per press in {@link InputFrame.pressed}. */
export type Action = 'fire' | 'present' | 'reload' | 'hook' | 'dash' | 'special' | 'interact' | 'firstAid' | 'pause';

/** Menu navigation. Reported apart from game actions, by {@link Input.sampleMenu}. */
export type MenuAction = 'up' | 'down' | 'left' | 'right' | 'confirm' | 'back';

export type Device = 'keyboardMouse' | 'gamepad';

/** Where the player is aiming: a screen point (mouse) or a stick direction (gamepad). */
export type Aim = { kind: 'pointer'; ndcX: number; ndcY: number } | { kind: 'stick'; direction: Vec2 };

/** Everything the simulation needs from the player for one fixed step. */
export interface InputFrame {
  /** Movement intent, length 0–1. +x is screen right, +z is screen down. */
  move: Vec2;
  aim: Aim | null;
  /** Fire is held (the rifle is automatic). */
  firing: boolean;
  /** Aim is held: right mouse button or the left trigger. */
  aiming: boolean;
  /** Actions pressed since the previous frame was sampled. */
  pressed: ReadonlySet<Action>;
  device: Device;
}

/** The subset of DOM elements Input needs, so tests can pass plain EventTargets. */
export interface PointerSurface extends EventTarget {
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
}

export interface InputSources {
  keys: EventTarget;
  pointer: PointerSurface;
  gamepads: () => readonly (Gamepad | null)[];
}

const STICK_DEADZONE = 0.22;
/** The right stick must be pushed this far before it takes over aiming. */
const AIM_STICK_THRESHOLD = 0.35;
const TRIGGER_THRESHOLD = 0.35;

const MOVE_KEYS: Record<string, Vec2> = {
  KeyW: { x: 0, z: -1 },
  ArrowUp: { x: 0, z: -1 },
  KeyS: { x: 0, z: 1 },
  ArrowDown: { x: 0, z: 1 },
  KeyA: { x: -1, z: 0 },
  ArrowLeft: { x: -1, z: 0 },
  KeyD: { x: 1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
};

const KEY_ACTIONS: Record<string, Action> = {
  Space: 'dash',
  ShiftLeft: 'dash',
  KeyQ: 'special',
  KeyE: 'interact',
  KeyF: 'hook',
  KeyG: 'present',
  KeyR: 'reload',
  KeyH: 'firstAid',
  Escape: 'pause',
  KeyP: 'pause',
};

const MENU_KEYS: Record<string, MenuAction> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  Enter: 'confirm',
  NumpadEnter: 'confirm',
  Space: 'confirm',
  KeyE: 'confirm',
  Escape: 'back',
  Backspace: 'back',
};

/** The right mouse button is not an action: it is held to aim (see {@link InputFrame.aiming}). */
const MOUSE_ACTIONS: Record<number, Action> = { 0: 'fire' };
const MOUSE_FIRE = 0;
const MOUSE_AIM = 2;

/** Standard-mapping gamepad button indices. The left trigger (6) is held to aim. */
const PAD_ACTIONS: Record<number, Action> = {
  0: 'dash', // A
  1: 'reload', // B
  2: 'interact', // X
  3: 'special', // Y
  4: 'present', // LB
  5: 'hook', // RB
  7: 'fire', // RT
  9: 'pause', // Start
  13: 'firstAid', // d-pad down
};
const PAD_AIM = 6;
const PAD_FIRE = 7;

/** Standard-mapping gamepad buttons in menus: d-pad, A, B and Start. */
const PAD_MENU: Record<number, MenuAction> = { 12: 'up', 13: 'down', 14: 'left', 15: 'right', 0: 'confirm', 1: 'back', 9: 'back' };
/** Menu presses kept while no menu samples them (a held W repeats all level long). */
const MENU_QUEUE_LIMIT = 16;
/** The left stick moves menu focus once it is pushed this far. */
const MENU_STICK_THRESHOLD = 0.5;

const isDirection = (action: MenuAction): boolean => action !== 'confirm' && action !== 'back';

/** Scales a stick reading so the deadzone maps to 0 and full tilt to 1, keeping direction. */
export function applyRadialDeadzone(x: number, z: number, deadzone: number): Vec2 {
  const magnitude = Math.hypot(x, z);
  if (magnitude < deadzone) return { x: 0, z: 0 };
  const scaled = (Math.min(magnitude, 1) - deadzone) / (1 - deadzone);
  return { x: (x / magnitude) * scaled, z: (z / magnitude) * scaled };
}

/** Movement vector from the held keys, normalized so diagonals are not faster. */
export function keyboardMove(held: ReadonlySet<string>): Vec2 {
  let x = 0;
  let z = 0;
  const counted = new Set<string>();
  for (const code of held) {
    const dir = MOVE_KEYS[code];
    // WASD and arrows can both be held; count each direction once.
    if (!dir) continue;
    const key = `${dir.x},${dir.z}`;
    if (counted.has(key)) continue;
    counted.add(key);
    x += dir.x;
    z += dir.z;
  }
  const magnitude = Math.hypot(x, z);
  return magnitude > 0 ? { x: x / magnitude, z: z / magnitude } : { x: 0, z: 0 };
}

/** Collects keyboard, mouse and gamepad input and hands it out as one {@link InputFrame} per simulation step. */
export class Input {
  private readonly heldKeys = new Set<string>();
  private readonly heldMouse = new Set<number>();
  private readonly pressedSinceSample = new Set<Action>();
  private padHeldLastSample = new Set<number>();
  private menuQueue: MenuAction[] = [];
  private padMenuHeld = new Set<MenuAction>();
  private pointer: { ndcX: number; ndcY: number } | null = null;
  private device: Device = 'keyboardMouse';

  constructor(private readonly sources: InputSources) {
    sources.keys.addEventListener('keydown', (e) => this.onKeyDown(e as KeyboardEvent));
    sources.keys.addEventListener('keyup', (e) => this.heldKeys.delete((e as KeyboardEvent).code));
    sources.keys.addEventListener('blur', () => this.releaseAll());
    sources.pointer.addEventListener('mousemove', (e) => this.onPointerMove(e as MouseEvent));
    sources.pointer.addEventListener('mousedown', (e) => this.onMouseDown(e as MouseEvent));
    sources.keys.addEventListener('mouseup', (e) => this.heldMouse.delete((e as MouseEvent).button));
    sources.pointer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get activeDevice(): Device {
    return this.device;
  }

  /** Reads the current state and clears the pressed-since-last-sample set. Call once per simulation step. */
  sample(): InputFrame {
    const pad = this.firstGamepad();
    const padPressed = pad ? this.pollGamepadButtons(pad) : new Set<Action>();
    for (const action of padPressed) this.pressedSinceSample.add(action);

    const keyMove = keyboardMove(this.heldKeys);
    const padMove = pad ? applyRadialDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0, STICK_DEADZONE) : { x: 0, z: 0 };
    const padAim = pad ? applyRadialDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0, STICK_DEADZONE) : { x: 0, z: 0 };
    if (padMove.x !== 0 || padMove.z !== 0 || padAim.x !== 0 || padAim.z !== 0 || padPressed.size > 0) {
      this.device = 'gamepad';
    }

    const move = keyMove.x !== 0 || keyMove.z !== 0 ? keyMove : padMove;
    const frame: InputFrame = {
      move,
      aim: this.currentAim(padAim),
      firing: this.heldMouse.has(MOUSE_FIRE) || triggerHeld(pad, PAD_FIRE),
      aiming: this.heldMouse.has(MOUSE_AIM) || triggerHeld(pad, PAD_AIM),
      pressed: new Set(this.pressedSinceSample),
      device: this.device,
    };
    this.pressedSinceSample.clear();
    return frame;
  }

  /** Menu presses since the last call, in order. Held arrow keys repeat; gamepad presses do not. */
  sampleMenu(): MenuAction[] {
    const pad = this.firstGamepad();
    if (pad) {
      const held = padMenuActions(pad);
      for (const action of held) if (!this.padMenuHeld.has(action)) this.menuQueue.push(action);
      this.padMenuHeld = held;
    }
    const sampled = this.menuQueue;
    this.menuQueue = [];
    return sampled;
  }

  /**
   * Forgets every press not sampled yet, game and menu alike, and counts the
   * gamepad buttons held right now as already seen. Menus call it when they
   * open or close, so the press that changed screens does nothing on the next one.
   */
  flush(): void {
    this.pressedSinceSample.clear();
    this.menuQueue = [];
    const pad = this.firstGamepad();
    this.padMenuHeld = pad ? padMenuActions(pad) : new Set();
    this.padHeldLastSample = new Set();
    pad?.buttons.forEach((button, index) => {
      if (button.pressed || button.value > TRIGGER_THRESHOLD) this.padHeldLastSample.add(index);
    });
  }

  private currentAim(padAim: Vec2): Aim | null {
    if (this.device === 'gamepad') {
      return Math.hypot(padAim.x, padAim.z) >= AIM_STICK_THRESHOLD ? { kind: 'stick', direction: padAim } : null;
    }
    return this.pointer ? { kind: 'pointer', ndcX: this.pointer.ndcX, ndcY: this.pointer.ndcY } : null;
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.device = 'keyboardMouse';
    const menu = MENU_KEYS[e.code];
    if (menu && (!e.repeat || isDirection(menu))) {
      this.menuQueue.push(menu);
      if (this.menuQueue.length > MENU_QUEUE_LIMIT) this.menuQueue.shift();
    }
    const action = KEY_ACTIONS[e.code];
    // Keep Space, Enter and arrows from scrolling the page or working a focused control a second time.
    if (action || menu || MOVE_KEYS[e.code]) e.preventDefault();
    if (e.repeat) return;
    this.heldKeys.add(e.code);
    if (action) this.pressedSinceSample.add(action);
  }

  private onPointerMove(e: MouseEvent): void {
    const rect = this.sources.pointer.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.pointer = {
      ndcX: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      ndcY: -(((e.clientY - rect.top) / rect.height) * 2 - 1),
    };
    this.device = 'keyboardMouse';
  }

  private onMouseDown(e: MouseEvent): void {
    this.onPointerMove(e);
    this.heldMouse.add(e.button);
    const action = MOUSE_ACTIONS[e.button];
    if (action) this.pressedSinceSample.add(action);
  }

  private releaseAll(): void {
    this.heldKeys.clear();
    this.heldMouse.clear();
  }

  private firstGamepad(): Gamepad | null {
    for (const pad of this.sources.gamepads()) if (pad && pad.connected) return pad;
    return null;
  }

  /** Returns actions whose button went from released to pressed since the last poll. */
  private pollGamepadButtons(pad: Gamepad): Set<Action> {
    const pressed = new Set<Action>();
    pad.buttons.forEach((button, index) => {
      const isDown = index === PAD_AIM || index === PAD_FIRE ? button.value > TRIGGER_THRESHOLD : button.pressed;
      const wasDown = this.padHeldLastSample.has(index);
      if (isDown && !wasDown) {
        const action = PAD_ACTIONS[index];
        if (action) pressed.add(action);
      }
      if (isDown) this.padHeldLastSample.add(index);
      else this.padHeldLastSample.delete(index);
    });
    return pressed;
  }
}

function triggerHeld(pad: Gamepad | null, index: number): boolean {
  return pad !== null && (pad.buttons[index]?.value ?? 0) > TRIGGER_THRESHOLD;
}

/** The menu directions and buttons a gamepad is holding right now. */
function padMenuActions(pad: Gamepad): Set<MenuAction> {
  const held = new Set<MenuAction>();
  pad.buttons.forEach((button, index) => {
    const action = PAD_MENU[index];
    if (action && button.pressed) held.add(action);
  });
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  if (y <= -MENU_STICK_THRESHOLD) held.add('up');
  if (y >= MENU_STICK_THRESHOLD) held.add('down');
  if (x <= -MENU_STICK_THRESHOLD) held.add('left');
  if (x >= MENU_STICK_THRESHOLD) held.add('right');
  return held;
}
