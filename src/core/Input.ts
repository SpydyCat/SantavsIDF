import type { Vec2 } from './math';

/** Discrete things the player can do. Each is reported once per press in {@link InputFrame.pressed}. */
export type Action = 'fire' | 'hook' | 'dash' | 'special' | 'interact' | 'pause';

export type Device = 'keyboardMouse' | 'gamepad';

/** Where the player is aiming: a screen point (mouse) or a stick direction (gamepad). */
export type Aim = { kind: 'pointer'; ndcX: number; ndcY: number } | { kind: 'stick'; direction: Vec2 };

/** Everything the simulation needs from the player for one fixed step. */
export interface InputFrame {
  /** Movement intent, length 0–1. +x is screen right, +z is screen down. */
  move: Vec2;
  aim: Aim | null;
  /** Fire is held (the present launcher is automatic). */
  firing: boolean;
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
  Escape: 'pause',
  KeyP: 'pause',
};

const MOUSE_ACTIONS: Record<number, Action> = { 0: 'fire', 2: 'hook' };

/** Standard-mapping gamepad button indices. */
const PAD_ACTIONS: Record<number, Action> = {
  0: 'dash', // A
  2: 'interact', // X
  3: 'special', // Y
  4: 'dash', // LB
  5: 'hook', // RB
  6: 'hook', // LT
  7: 'fire', // RT
  9: 'pause', // Start
};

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
  private readonly padHeldLastSample = new Set<number>();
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
    const firing =
      this.heldMouse.has(0) || (pad !== null && ((pad.buttons[7]?.value ?? 0) > TRIGGER_THRESHOLD));

    const frame: InputFrame = {
      move,
      aim: this.currentAim(padAim),
      firing,
      pressed: new Set(this.pressedSinceSample),
      device: this.device,
    };
    this.pressedSinceSample.clear();
    return frame;
  }

  private currentAim(padAim: Vec2): Aim | null {
    if (this.device === 'gamepad') {
      return Math.hypot(padAim.x, padAim.z) >= AIM_STICK_THRESHOLD ? { kind: 'stick', direction: padAim } : null;
    }
    return this.pointer ? { kind: 'pointer', ndcX: this.pointer.ndcX, ndcY: this.pointer.ndcY } : null;
  }

  private onKeyDown(e: KeyboardEvent): void {
    this.device = 'keyboardMouse';
    if (e.repeat) return;
    this.heldKeys.add(e.code);
    const action = KEY_ACTIONS[e.code];
    if (action) this.pressedSinceSample.add(action);
    // Keep Space and arrows from scrolling or clicking focused buttons.
    if (action || MOVE_KEYS[e.code]) e.preventDefault();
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
      const isDown = index === 6 || index === 7 ? button.value > TRIGGER_THRESHOLD : button.pressed;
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
