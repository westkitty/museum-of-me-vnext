import { DEFAULT_PAD, sanitizePad } from '../src/player/GamepadLayout';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyStickDeadzone, GAMEPAD_STICK_DEADZONE, InputManager } from '../src/player/Input';
import { PlayerController } from '../src/player/PlayerController';
import { CollisionWorld } from '../src/world/CollisionWorld';

class FakeElement {
  addEventListener(): void {}
  removeEventListener(): void {}
  requestPointerLock(): void {}
}

function makePad(overrides?: {
  connected?: boolean;
  axes?: number[];
  pressed?: Record<number, boolean>;
}): Gamepad {
  const buttons = Array.from({ length: 17 }, (_, i) => ({
    pressed: Boolean(overrides?.pressed?.[i]),
    touched: Boolean(overrides?.pressed?.[i]),
    value: overrides?.pressed?.[i] ? 1 : 0,
  }));
  return {
    id: 'Generic Standard Gamepad',
    index: 0,
    connected: overrides?.connected ?? true,
    mapping: 'standard',
    timestamp: 0,
    axes: overrides?.axes ?? [0, 0, 0, 0],
    buttons,
    vibrationActuator: null as unknown as GamepadHapticActuator,
    hapticActuators: [],
  } as unknown as Gamepad;
}

describe('gamepad input layer', () => {
  let input: InputManager;
  let fireWindow: (type: string, event: unknown) => void;
  let currentPads: (Gamepad | null)[];
  let docFocused: boolean;
  let visibility: DocumentVisibilityState;

  beforeEach(() => {
    currentPads = [];
    docFocused = true;
    visibility = 'visible';
    const canvas = new FakeElement();
    const listeners = new Map<string, ((event: unknown) => void)[]>();
    fireWindow = (type, event) => {
      for (const fn of listeners.get(type) ?? []) fn(event);
    };

    vi.stubGlobal('window', {
      innerWidth: 1280,
      innerHeight: 720,
      addEventListener: (type: string, fn: (event: unknown) => void) => {
        const list = listeners.get(type) ?? [];
        list.push(fn);
        listeners.set(type, list);
      },
      removeEventListener: () => {},
    });
    vi.stubGlobal('document', {
      addEventListener: () => {},
      removeEventListener: () => {},
      pointerLockElement: null,
      exitPointerLock: () => {},
      hasFocus: () => docFocused,
      get visibilityState() { return visibility; },
    });
    vi.stubGlobal('navigator', {
      getGamepads: () => currentPads,
    });

    input = new InputManager(canvas as unknown as HTMLElement);
  });

  afterEach(() => {
    input.dispose();
    vi.unstubAllGlobals();
  });

  it('applies radial deadzone and rescales travel smoothly', () => {
    expect(applyStickDeadzone(0.1, -0.1)).toEqual({ x: 0, y: 0 });
    expect(applyStickDeadzone(GAMEPAD_STICK_DEADZONE, 0)).toEqual({ x: 0, y: 0 });
    const mid = applyStickDeadzone(0.59, 0);
    expect(mid.x).toBeGreaterThan(0.49);
    expect(mid.x).toBeLessThan(0.51);
    expect(mid.y).toBe(0);
    expect(applyStickDeadzone(2, 0)).toEqual({ x: 1, y: 0 });
  });

  it('drives PlayerController movement and look without pointer lock', () => {
    const world = new CollisionWorld();
    world.addFloor(-50, 50, -50, 50, 0);
    const player = new PlayerController(world, input);
    player.teleport([0, 0, 0], 0);

    currentPads = [makePad({ axes: [0, -0.9, 0.8, -0.5] })];
    input.pollGamepad();

    expect(input.pointerLocked).toBe(false);
    expect(input.gamepadMoveY).toBeLessThan(-0.8);
    const look = input.gamepadLookReusable(1 / 30, 1);
    expect(look.dx).toBeGreaterThan(0);
    expect(look.dy).toBeLessThan(0);

    const startZ = player.position.z;
    const startYaw = player.yaw;
    const startPitch = player.pitch;
    player.applyLook(look.dx, look.dy, 1, false);
    player.fixedUpdate(1 / 30);

    expect(player.position.z).toBeLessThan(startZ);
    expect(player.yaw).toBeLessThan(startYaw);
    expect(player.pitch).toBeGreaterThan(startPitch);
  });

  it('fires one edge per button press and ignores held buttons across uiCaptured transitions', () => {
    let interacts = 0;
    let confirms = 0;
    let backs = 0;
    let menus = 0;
    let jumps = 0;
    input.on('interact', () => { interacts++; });
    input.on('confirm', () => { confirms++; });
    input.on('uiBack', () => { backs++; });
    input.on('menu', () => { menus++; });
    input.on('jump', () => { jumps++; });

    currentPads = [makePad({ pressed: { 0: true, 1: true, 2: true, 9: true } })];
    input.pollGamepad();
    input.pollGamepad();
    input.pollGamepad();

    expect(interacts).toBe(1);
    expect(backs).toBe(0);
    expect(jumps).toBe(1);
    expect(menus).toBe(1);
    expect(confirms).toBe(0);

    // Holding Options while uiCaptured becomes true must not re-fire menu.
    input.uiCaptured = true;
    input.pollGamepad();
    expect(menus).toBe(1);

    // Release all, then press Cross while uiCaptured=true -> fires confirm, not interact.
    currentPads = [makePad()];
    input.pollGamepad();
    currentPads = [makePad({ pressed: { 0: true } })];
    input.pollGamepad();
    expect(confirms).toBe(1);
    currentPads = [makePad({ pressed: { 1: true } })];
    input.pollGamepad();
    expect(backs).toBe(1);
    expect(jumps).toBe(1);
    expect(interacts).toBe(1);
  });

  it('jumps on X, interacts on each other face button and runs while either trigger is held', () => {
    const jump = vi.fn(), interact = vi.fn();
    input.on('jump', jump);
    input.on('interact', interact);
    for (const index of [0, 1, 2, 3, 6, 7]) {
      currentPads = [makePad({ pressed: { [index]: true } })];
      input.pollGamepad();
      input.pollGamepad();
      expect(input.isDown('run')).toBe(index >= 6);
      expect(input.isDown('jump')).toBe(index === 0);
      currentPads = [makePad()];
      input.pollGamepad();
      expect(input.isDown('run')).toBe(false);
    }
    expect(jump).toHaveBeenCalledTimes(1);
    expect(interact).toHaveBeenCalledTimes(3);
  });

  it('sanitizes saved buttons and keeps prompt controls independent of remaps', () => {
    const layout = sanitizePad(['run', 'jump', 'invalid', null]);
    expect(layout.slice(2)).toEqual(DEFAULT_PAD.slice(2));
    const jump = vi.fn(), confirm = vi.fn(), back = vi.fn();
    input.on('jump', jump);
    input.on('confirm', confirm);
    input.on('uiBack', back);
    currentPads = [makePad({ pressed: { 0: true, 1: true } })];
    input.pollGamepad(layout);
    expect(input.isDown('run')).toBe(true);
    expect(jump).toHaveBeenCalledTimes(1);
    currentPads = [makePad()];
    input.pollGamepad(layout);
    currentPads = [makePad({ pressed: { 0: true, 1: true } })];
    input.pollGamepad(layout, true);
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
    expect(input.isDown('run')).toBe(false);
    expect(jump).toHaveBeenCalledTimes(1);
  });

  it('clears stick and held actions on blur and disconnect', () => {
    currentPads = [makePad({ axes: [0.8, -0.8, 0.7, 0], pressed: { 6: true } })];
    input.pollGamepad();
    expect(input.isDown('run')).toBe(true);
    expect(input.gamepadMoveX).toBeGreaterThan(0);

    docFocused = false;
    input.pollGamepad();
    expect(input.isDown('run')).toBe(false);
    expect(input.gamepadMoveX).toBe(0);
    expect(input.gamepadLookReusable(1 / 60, 1)).toEqual({ dx: 0, dy: 0 });

    docFocused = true;
    input.pollGamepad();
    expect(input.isDown('run')).toBe(true);

    fireWindow('gamepaddisconnected', {});
    expect(input.isDown('run')).toBe(false);
    expect(input.gamepadActive).toBe(false);
  });

  it('preserves keyboard WASD and F alongside gamepad', () => {
    let interacts = 0;
    input.on('interact', () => { interacts++; });

    fireWindow('keydown', { code: 'KeyW', target: null, preventDefault: vi.fn() });
    fireWindow('keydown', { code: 'KeyF', target: null, preventDefault: vi.fn() });
    expect(input.isDown('forward')).toBe(true);
    expect(interacts).toBe(1);
  });
});
