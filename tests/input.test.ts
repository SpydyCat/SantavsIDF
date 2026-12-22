import { describe, expect, it } from 'vitest';
import { Input, type PointerSurface, applyRadialDeadzone, keyboardMove } from '../src/core/Input';

describe('applyRadialDeadzone', () => {
  it('zeroes readings inside the deadzone', () => {
    expect(applyRadialDeadzone(0.1, 0.1, 0.2)).toEqual({ x: 0, z: 0 });
  });

  it('maps the deadzone edge to 0 and full tilt to 1, keeping direction', () => {
    const full = applyRadialDeadzone(0, 1, 0.2);
    expect(full.z).toBeCloseTo(1);
    const edge = applyRadialDeadzone(0.2, 0, 0.2);
    expect(edge.x).toBeCloseTo(0);
    const diag = applyRadialDeadzone(0.6, 0.6, 0.2);
    expect(diag.x).toBeCloseTo(diag.z);
  });

  it('never returns more than full tilt', () => {
    const v = applyRadialDeadzone(1, 1, 0.2);
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(1);
  });
});

describe('keyboardMove', () => {
  it('normalizes diagonals', () => {
    const v = keyboardMove(new Set(['KeyW', 'KeyD']));
    expect(Math.hypot(v.x, v.z)).toBeCloseTo(1);
    expect(v.x).toBeGreaterThan(0);
    expect(v.z).toBeLessThan(0);
  });

  it('cancels opposite keys', () => {
    expect(keyboardMove(new Set(['KeyA', 'KeyD']))).toEqual({ x: 0, z: 0 });
  });

  it('counts WASD and the matching arrow key once', () => {
    expect(keyboardMove(new Set(['KeyD', 'ArrowRight']))).toEqual({ x: 1, z: 0 });
  });
});

/** Minimal stand-ins for the DOM so Input can run under Node. */
function fakeEvent(type: string, props: Record<string, unknown>): Event {
  const event = new Event(type, { cancelable: true });
  for (const [key, value] of Object.entries(props)) Object.defineProperty(event, key, { value });
  return event;
}

function setup(pads: (Gamepad | null)[] = []) {
  const keys = new EventTarget();
  const pointer = Object.assign(new EventTarget(), {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 200, height: 100 }),
  }) as PointerSurface;
  const input = new Input({ keys, pointer, gamepads: () => pads });
  return { input, keys, pointer };
}

function pad(axes: number[], pressed: number[] = []): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: pressed.includes(i),
    touched: pressed.includes(i),
    value: pressed.includes(i) ? 1 : 0,
  }));
  return { connected: true, axes, buttons } as unknown as Gamepad;
}

describe('Input', () => {
  it('reports a key press exactly once', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Space', repeat: false }));
    expect(input.sample().pressed.has('dash')).toBe(true);
    expect(input.sample().pressed.has('dash')).toBe(false);
  });

  it('ignores auto-repeat keydowns', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Space', repeat: false }));
    input.sample();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Space', repeat: true }));
    expect(input.sample().pressed.has('dash')).toBe(false);
  });

  it('keeps a press until the next sample even if the key is released first', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyQ', repeat: false }));
    keys.dispatchEvent(fakeEvent('keyup', { code: 'KeyQ' }));
    expect(input.sample().pressed.has('special')).toBe(true);
  });

  it('moves with held keys and releases everything on blur', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyD', repeat: false }));
    expect(input.sample().move).toEqual({ x: 1, z: 0 });
    keys.dispatchEvent(new Event('blur'));
    expect(input.sample().move).toEqual({ x: 0, z: 0 });
  });

  it('turns the cursor position into normalized screen coordinates', () => {
    const { input, pointer } = setup();
    pointer.dispatchEvent(fakeEvent('mousemove', { clientX: 150, clientY: 25 }));
    const aim = input.sample().aim;
    expect(aim).toEqual({ kind: 'pointer', ndcX: 0.5, ndcY: 0.5 });
  });

  it('holds fire while the left button is down', () => {
    const { input, keys, pointer } = setup();
    pointer.dispatchEvent(fakeEvent('mousedown', { button: 0, clientX: 100, clientY: 50 }));
    const first = input.sample();
    expect(first.firing).toBe(true);
    expect(first.pressed.has('fire')).toBe(true);
    expect(input.sample().firing).toBe(true);
    keys.dispatchEvent(fakeEvent('mouseup', { button: 0 }));
    expect(input.sample().firing).toBe(false);
  });

  it('holds aim while the right button is down, without firing the hook', () => {
    const { input, keys, pointer } = setup();
    pointer.dispatchEvent(fakeEvent('mousedown', { button: 2, clientX: 0, clientY: 0 }));
    const first = input.sample();
    expect(first.aiming).toBe(true);
    expect(first.firing).toBe(false);
    expect(first.pressed.has('hook')).toBe(false);
    expect(input.sample().aiming).toBe(true);
    keys.dispatchEvent(fakeEvent('mouseup', { button: 2 }));
    expect(input.sample().aiming).toBe(false);
  });

  it('throws the hook on F', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyF', repeat: false }));
    expect(input.sample().pressed.has('hook')).toBe(true);
  });

  it('switches to the gamepad when a stick moves, and aims with the right stick', () => {
    const pads: (Gamepad | null)[] = [pad([1, 0, 0, -1])];
    const { input } = setup(pads);
    const frame = input.sample();
    expect(frame.device).toBe('gamepad');
    expect(frame.move.x).toBeCloseTo(1);
    expect(frame.aim?.kind).toBe('stick');
    if (frame.aim?.kind === 'stick') expect(frame.aim.direction.z).toBeCloseTo(-1);
  });

  it('queues menu presses in order, repeating held arrows but not confirm', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'ArrowDown', repeat: false }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'ArrowDown', repeat: true }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Enter', repeat: false }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Enter', repeat: true }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Escape', repeat: false }));
    expect(input.sampleMenu()).toEqual(['down', 'down', 'confirm', 'back']);
    expect(input.sampleMenu()).toEqual([]);
  });

  it('keeps only the latest menu presses while nothing samples them', () => {
    const { input, keys } = setup();
    for (let i = 0; i < 100; i++) keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', repeat: i > 0 }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Escape', repeat: false }));
    const sampled = input.sampleMenu();
    expect(sampled.length).toBeLessThanOrEqual(16);
    expect(sampled.at(-1)).toBe('back');
  });

  it('flush drops pending game and menu presses alike', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Space', repeat: false }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'Escape', repeat: false }));
    input.flush();
    expect(input.sampleMenu()).toEqual([]);
    expect(input.sample().pressed.size).toBe(0);
  });

  it('navigates menus with the d-pad and stick on the press edge, and flush swallows held buttons', () => {
    const pads: (Gamepad | null)[] = [pad([0, -0.9, 0, 0], [0])];
    const { input } = setup(pads);
    input.flush();
    expect(input.sampleMenu()).toEqual([]);
    pads[0] = pad([0, 0, 0, 0], [13]);
    expect(input.sampleMenu()).toEqual(['down']);
    expect(input.sampleMenu()).toEqual([]);
    pads[0] = pad([0, 0, 0, 0], [1]);
    expect(input.sampleMenu()).toEqual(['back']);
    pads[0] = pad([0, 0, 0, 0], [0, 1]);
    expect(input.sampleMenu()).toEqual(['confirm']);
  });

  it('a flushed held button does not fire the game action either', () => {
    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [0])];
    const { input } = setup(pads);
    input.flush();
    expect(input.sample().pressed.has('dash')).toBe(false);
  });

  it('reports gamepad buttons on the press edge only', () => {
    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [0])];
    const { input } = setup(pads);
    expect(input.sample().pressed.has('dash')).toBe(true);
    expect(input.sample().pressed.has('dash')).toBe(false);
    pads[0] = pad([0, 0, 0, 0]);
    input.sample();
    pads[0] = pad([0, 0, 0, 0], [0]);
    expect(input.sample().pressed.has('dash')).toBe(true);
  });

  it('throws a present on G or the left bumper, and reloads on R or B', () => {
    const { input, keys } = setup();
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyG', repeat: false }));
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyR', repeat: false }));
    const pressed = input.sample().pressed;
    expect(pressed.has('present') && pressed.has('reload')).toBe(true);

    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [4, 1])];
    const padPressed = setup(pads).input.sample().pressed;
    expect(padPressed.has('present') && padPressed.has('reload')).toBe(true);
    expect(padPressed.has('dash')).toBe(false);
    expect(padPressed.has('hook')).toBe(false);
  });

  it('holds aim on the left trigger, which is no action of its own', () => {
    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [6])];
    const { input } = setup(pads);
    const frame = input.sample();
    expect(frame.aiming).toBe(true);
    expect(frame.firing).toBe(false);
    expect(frame.pressed.size).toBe(0);
    pads[0] = pad([0, 0, 0, 0]);
    expect(input.sample().aiming).toBe(false);
  });

  it('throws the hook on the right bumper', () => {
    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [5])];
    expect(setup(pads).input.sample().pressed.has('hook')).toBe(true);
  });

  it('holds fire on the right trigger', () => {
    const pads: (Gamepad | null)[] = [pad([0, 0, 0, 0], [7])];
    const { input } = setup(pads);
    expect(input.sample().firing).toBe(true);
  });

  it('keyboard input takes the device back from the gamepad', () => {
    const pads: (Gamepad | null)[] = [pad([1, 0, 0, 0])];
    const { input, keys } = setup(pads);
    input.sample();
    pads[0] = pad([0, 0, 0, 0]);
    keys.dispatchEvent(fakeEvent('keydown', { code: 'KeyW', repeat: false }));
    expect(input.sample().device).toBe('keyboardMouse');
  });
});
