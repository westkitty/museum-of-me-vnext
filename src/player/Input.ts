import { DEFAULT_PAD, type PadAction } from './GamepadLayout';
/**
 * Action-based input. Systems ask for actions, never for keys, so rebinding and
 * alternative input paths (touch, gamepad) plug in without touching consumers.
 */
export type Action =
  | 'forward' | 'back' | 'left' | 'right'
  | 'lookLeft' | 'lookRight' | 'lookUp' | 'lookDown'
  | 'run' | 'jump' | 'descend' | 'interact' | 'confirm' | 'uiBack' | 'menu'
  | 'map' | 'journal' | 'passport' | 'replay'
  | 'settings' | 'diagnostics' | 'accessibility'
  | 'curator' | 'study' | 'thread' | 'command';

/**
 * Directional keys are movement. WASD and the arrow cluster are deliberately
 * redundant so either hand can drive the visitor. Q/E provide keyboard yaw;
 * PageUp/PageDown retain keyboard-only vertical look without stealing arrows
 * from movement. Mouse/touch look remain available in parallel.
 */
const BINDINGS: Record<string, Action> = {
  KeyW: 'forward', ArrowUp: 'forward',
  KeyS: 'back', ArrowDown: 'back',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyQ: 'lookLeft',
  KeyE: 'lookRight',
  PageUp: 'lookUp',
  PageDown: 'lookDown',
  ShiftLeft: 'run', ShiftRight: 'run',
  ControlLeft: 'descend', ControlRight: 'descend',
  Space: 'jump',
  KeyF: 'interact', Enter: 'interact',
  KeyM: 'map',
  KeyJ: 'journal',
  KeyP: 'passport',
  KeyL: 'replay',
  KeyO: 'settings',
  KeyC: 'curator',
  KeyY: 'study',
  KeyT: 'thread',
  Backquote: 'diagnostics',
  KeyH: 'accessibility',
};

/** Degrees per second when looking with the keyboard. */
export const KEYBOARD_LOOK_SPEED = 110;

/** Radial dead zone for analog gamepad sticks (standard mapping). */
export const GAMEPAD_STICK_DEADZONE = 0.18;

/** Degrees per second at full right-stick deflection. */
export const GAMEPAD_LOOK_SPEED = 140;

/** Apply a radial dead zone and rescale the remaining travel smoothly to 0..1. */
export function applyStickDeadzone(
  x: number,
  y: number,
  deadzone = GAMEPAD_STICK_DEADZONE,
): { x: number; y: number } {
  const safeX = Number.isFinite(x) ? x : 0;
  const safeY = Number.isFinite(y) ? y : 0;
  const mag = Math.hypot(safeX, safeY);
  if (mag <= deadzone || deadzone >= 1) return { x: 0, y: 0 };
  const rescaled = (Math.min(1, mag) - deadzone) / (1 - deadzone);
  const scale = rescaled / mag;
  return { x: safeX * scale, y: safeY * scale };
}

/** Touch-drag pixels are amplified relative to mouse counts at default settings. */
export const TOUCH_LOOK_BASE_GAIN = 1.6;

/**
 * Multiplier for the touch look delta. The player controller scales every
 * look delta by the mouse sensitivity, so that is divided back out here: the
 * visitor's touch sensitivity alone decides how far a drag turns the view.
 * At the defaults (both 1) this is exactly the historical 1.6.
 */
export function touchLookGain(touchSensitivity: number, mouseSensitivity: number): number {
  const touch = Number.isFinite(touchSensitivity) && touchSensitivity > 0 ? touchSensitivity : 1;
  const mouse = Number.isFinite(mouseSensitivity) && mouseSensitivity > 0 ? mouseSensitivity : 1;
  return TOUCH_LOOK_BASE_GAIN * touch / mouse;
}

/** Actions that fire once per physical key press rather than being held. */
/** Keys a focused button uses to activate itself. */
const ACTIVATION_CODES = new Set(['Enter', 'NumpadEnter', 'Space']);

const EDGE_ACTIONS = new Set<Action>([
  'jump', 'interact', 'confirm', 'uiBack', 'menu',
  'map', 'journal', 'passport', 'settings', 'diagnostics', 'accessibility',
  'curator', 'study', 'thread', 'command', 'replay',
]);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class InputManager {
  private readonly held = new Set<Action>();
  /**
   * Edge actions can have more than one physical binding (for example F and
   * Enter both interact). Track the physical key code, not just the action, so
   * one binding never suppresses another and keyboard auto-repeat still fires
   * only once until that specific key is released.
   */
  private readonly edgeHeldCodes = new Set<string>();
  private readonly listeners = new Map<Action, Set<() => void>>();
  private readonly keyboardLookDelta = { dx: 0, dy: 0 };
  private readonly gamepadLookDelta = { dx: 0, dy: 0 };
  private readonly gamepadHeld = new Set<Action>();
  private readonly padEdges = new Set<Action>();
  private readonly gamepadButtonPrev = new Map<number, boolean>();
  private gamepadLookX = 0;
  private gamepadLookY = 0;

  mouseDeltaX = 0;
  mouseDeltaY = 0;
  pointerLocked = false;
  /** Touch look delta, in the same units as the mouse delta. */
  touchDeltaX = 0;
  touchDeltaY = 0;
  /** Virtual stick, -1..1 on each axis. Zero when no touch is active. */
  touchMoveX = 0;
  touchMoveY = 0;
  /** True once any touch has been seen; switches the HUD to touch affordances. */
  touchActive = false;
  /** Standard gamepad left stick, -1..1 on each axis. Zero when idle/disconnected. */
  gamepadMoveX = 0;
  gamepadMoveY = 0;
  /** True once a connected standard gamepad has been seen. */
  gamepadActive = false;

  /** True while a modal owns input; entering capture discards stale gestures. */
  private capturedByUi = false;
  private readonly captureOwners = new Set<symbol>();

  get uiCaptured(): boolean { return this.capturedByUi || this.captureOwners.size > 0; }

  set uiCaptured(captured: boolean) {
    if (captured && !this.capturedByUi) this.resetTransient();
    this.capturedByUi = captured;
  }

  /** Independent modal ownership cannot clear an existing UI capture. */
  acquireUiCapture(): () => void {
    const owner = Symbol('input capture');
    this.captureOwners.add(owner);
    this.resetTransient();
    return () => { this.captureOwners.delete(owner); };
  }

  private readonly canvas: HTMLElement;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('gamepadconnected', this.onGamepadConnected);
    window.addEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('click', this.onCanvasClick);
    canvas.addEventListener('touchstart', this.onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', this.onTouchMove, { passive: false });
    canvas.addEventListener('touchend', this.onTouchEnd);
    canvas.addEventListener('touchcancel', this.onTouchEnd);
  }

  /** Keyboard look contribution for ordinary value-style callers. */
  keyboardLook(dt: number, sensitivity: number): { dx: number; dy: number } {
    return this.keyboardLookInto(dt, sensitivity, { dx: 0, dy: 0 });
  }

  /** Allocation-free keyboard-look path for the application frame loop. */
  keyboardLookReusable(dt: number, sensitivity: number): { dx: number; dy: number } {
    return this.keyboardLookInto(dt, sensitivity, this.keyboardLookDelta);
  }

  private keyboardLookInto(
    dt: number,
    sensitivity: number,
    out: { dx: number; dy: number },
  ): { dx: number; dy: number } {
    const step = (KEYBOARD_LOOK_SPEED * dt * Math.PI) / 180;
    // The player controller multiplies by LOOK_SCALE and sensitivity, so undo
    // both here to keep keyboard turning speed independent of mouse settings.
    const scale = 1 / (0.0022 * Math.max(0.0001, sensitivity));
    let dx = 0;
    let dy = 0;
    if (this.isDown('lookLeft')) dx -= step * scale;
    if (this.isDown('lookRight')) dx += step * scale;
    if (this.isDown('lookUp')) dy -= step * scale;
    if (this.isDown('lookDown')) dy += step * scale;
    out.dx = dx;
    out.dy = dy;
    return out;
  }

  /** Allocation-free gamepad-look path for the application frame loop. */
  gamepadLookReusable(dt: number, sensitivity: number): { dx: number; dy: number } {
    const out = this.gamepadLookDelta;
    if (this.uiCaptured || (this.gamepadLookX === 0 && this.gamepadLookY === 0)) {
      out.dx = 0;
      out.dy = 0;
      return out;
    }
    const step = (GAMEPAD_LOOK_SPEED * dt * Math.PI) / 180;
    const scale = 1 / (0.0022 * Math.max(0.0001, sensitivity));
    out.dx = this.gamepadLookX * step * scale;
    out.dy = this.gamepadLookY * step * scale;
    return out;
  }

  /** Poll the first connected standard-mapping gamepad once per frame. */
  pollGamepad(layout: readonly PadAction[] = DEFAULT_PAD, promptOpen = false): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    if (
      typeof document !== 'undefined'
      && (document.visibilityState === 'hidden'
        || (typeof document.hasFocus === 'function' && !document.hasFocus()))
    ) {
      this.clearGamepadState(false);
      return;
    }

    const pads = navigator.getGamepads();
    let pad: Gamepad | null = null;
    for (let i = 0; i < pads.length; i++) {
      const candidate = pads[i];
      if (candidate && candidate.connected) {
        pad = candidate;
        break;
      }
    }
    if (!pad) {
      this.clearGamepadState(true);
      return;
    }

    const move = applyStickDeadzone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
    const look = applyStickDeadzone(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
    this.gamepadMoveX = move.x;
    this.gamepadMoveY = move.y;
    this.gamepadLookX = look.x;
    this.gamepadLookY = look.y;

    const captured = this.uiCaptured;
    this.gamepadHeld.clear();
    this.padEdges.clear();
    if (move.x || move.y || look.x || look.y) this.gamepadActive = true;
    for (let i = 0; i < DEFAULT_PAD.length; i++) {
      const button = pad.buttons[i];
      const down = Boolean(button?.pressed || ((i === 6 || i === 7) && button?.value > 0.25));
      const edge = down && !this.gamepadButtonPrev.get(i);
      this.gamepadButtonPrev.set(i, down);
      if (!down) continue;
      this.gamepadActive = true;
      if (i === 9) {
        if (edge) this.padEdges.add('menu');
        continue;
      }
      if (captured || promptOpen) {
        if (edge && i === 0) this.padEdges.add('confirm');
        if (edge && i === 1) this.padEdges.add('uiBack');
        continue;
      }
      const action = layout[i] ?? DEFAULT_PAD[i];
      if (action === 'none') continue;
      if (action === 'run' || action === 'jump' || action === 'descend') this.gamepadHeld.add(action);
      if (edge && action !== 'run' && action !== 'descend') this.padEdges.add(action);
    }
    // Several buttons may mean Interact. Dispatch it once per frame, and
    // never carry the same press through a newly opened or closed panel.
    for (const action of this.padEdges) {
      if (captured !== this.uiCaptured) break;
      this.emit(action);
    }
  }

  private emit(action: Action): void {
    for (const fn of this.listeners.get(action) ?? []) fn();
  }

  isDown(action: Action): boolean {
    return !this.uiCaptured && (this.held.has(action) || this.gamepadHeld.has(action));
  }

  /**
   * Raw key-code capture for an engaged source installation. The handler
   * returns true when it consumed the code; anything it declines falls through
   * to the ordinary action bindings, so movement and the UI keys keep working.
   */
  setCodeCapture(fn: ((code: string, down: boolean, repeat: boolean) => boolean) | null): void {
    this.codeCapture = fn;
  }

  private codeCapture: ((code: string, down: boolean, repeat: boolean) => boolean) | null = null;

  /** Subscribe to an edge action. Returns an unsubscribe function. */
  on(action: Action, fn: () => void): () => void {
    let set = this.listeners.get(action);
    if (!set) this.listeners.set(action, (set = new Set()));
    set.add(fn);
    return () => set.delete(fn);
  }

  /** Make a center touch tap follow the same interaction listeners as F. */
  triggerInteract(): void {
    if (this.uiCaptured) return;
    for (const fn of this.listeners.get('interact') ?? []) fn();
  }

  /** Called once per frame by the loop, after systems have read input. */
  endFrame(): void {
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.touchDeltaX = 0;
    this.touchDeltaY = 0;
  }

  requestPointerLock(): void {
    if (this.uiCaptured) return;
    // The "Enter the museum" prompt is a focusable role="button" div, so a
    // click leaves it focused. If the request is then rejected -- the Escape
    // cooldown, a permissions policy, any of the several legitimate reasons
    // requestPointerLock can reject -- pointerlockchange never fires, the
    // prompt is never hidden, and every subsequent keydown still targets that
    // focused element. isSemanticControlTarget() treats a focused
    // role="button" as owning its own keys, so WASD, jump and interact would
    // silently stop working with no visible error. Blurring immediately, and
    // handling rejection instead of leaving it an unhandled promise, means
    // keyboard movement works whether or not mouse look ever engages.
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && active !== this.canvas) active.blur();
    this.canvas.requestPointerLock?.()?.catch(() => {});
  }

  releasePointerLock(): void {
    document.exitPointerLock?.();
  }

  dispose(): void {
    this.canvas.removeEventListener('touchstart', this.onTouchStart);
    this.canvas.removeEventListener('touchmove', this.onTouchMove);
    this.canvas.removeEventListener('touchend', this.onTouchEnd);
    this.canvas.removeEventListener('touchcancel', this.onTouchEnd);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('gamepadconnected', this.onGamepadConnected);
    window.removeEventListener('gamepaddisconnected', this.onGamepadDisconnected);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('click', this.onCanvasClick);
    this.listeners.clear();
  }

  /** Clear held keys after blur, freeze, or pointer-lock loss. */
  resetTransient(): void {
    this.held.clear();
    this.edgeHeldCodes.clear();
    this.mouseDeltaX = 0;
    this.mouseDeltaY = 0;
    this.touchDeltaX = 0;
    this.touchDeltaY = 0;
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.clearGamepadState(false);
    // An interrupted gesture may never deliver touchend/touchcancel.
    // Release ownership so the next finger can claim either control.
    this.moveTouchId = null;
    this.lookTouchId = null;
  }

  private clearGamepadState(clearPrev: boolean): void {
    this.gamepadMoveX = 0;
    this.gamepadMoveY = 0;
    this.gamepadLookX = 0;
    this.gamepadLookY = 0;
    this.gamepadHeld.clear();
    if (clearPrev) {
      this.gamepadButtonPrev.clear();
      this.gamepadActive = false;
    }
  }

  private readonly onGamepadConnected = (): void => {
    this.gamepadActive = true;
  };

  private readonly onGamepadDisconnected = (): void => {
    this.clearGamepadState(true);
  };

  /**
   * True when a keyboard event belongs to a semantic or custom UI control.
   *
   * Those controls own their own keys. Without this, Enter on a panel button
   * also fired the museum's global `interact`, Space on a checkbox also fired
   * `jump` behind the UI, and — once installations became operable — a digit
   * pressed inside a panel could mutate an engaged installation behind it.
   * This is the single gate for BOTH the global bindings and the raw
   * installation code capture, so the two can never disagree.
   */
  private isSemanticControlTarget(e: KeyboardEvent): boolean {
    const target = e.target as {
      tagName?: string;
      isContentEditable?: boolean;
      getAttribute?: (name: string) => string | null;
    } | null;
    const tag = target?.tagName?.toUpperCase() ?? '';
    const semantic = /^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(tag)
      || Boolean(target?.isContentEditable)
      || target?.getAttribute?.('role') === 'button';
    // A HUD control that stays on screen while the visitor walks (the Museum
    // button) gets focus back when its panel closes. Marked
    // data-game-keys="pass", it owns only its activation keys; movement and
    // the other museum keys still reach the museum, so walking resumes at once.
    if (semantic && target?.getAttribute?.('data-game-keys') === 'pass') return ACTIVATION_CODES.has(e.code);
    return semantic;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    // Decided once, before anything can act on the key.
    const fromSemanticControl = this.isSemanticControlTarget(e);

    if ((e.ctrlKey || e.metaKey) && e.code === 'KeyK' && !e.repeat) {
      if (fromSemanticControl) return;
      e.preventDefault();
      for (const fn of this.listeners.get('command') ?? []) fn();
      return;
    }
    if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'ControlLeft' && e.code !== 'ControlRight')) return;

    // A source installation the visitor has engaged takes its own control keys
    // first, exactly as the historical Reliquary did while operating an
    // installation in place. Nothing is captured unless something engaged, and
    // never from a UI control or while a modal surface holds input.
    if (this.codeCapture && !fromSemanticControl && !this.uiCaptured) {
      if (this.codeCapture(e.code, true, e.repeat)) {
        e.preventDefault();
        return;
      }
    }

    const action = BINDINGS[e.code];
    if (!action) return;
    if (fromSemanticControl) return;
    if (this.uiCaptured && !['map', 'journal', 'passport', 'settings', 'help', 'thread', 'command'].includes(action)) return;
    // An engaged installation owns the keyboard: L never replays narration over it.
    if (action === 'replay' && this.codeCapture) return;

    if (EDGE_ACTIONS.has(action)) {
      if (this.edgeHeldCodes.has(e.code)) return;
      this.edgeHeldCodes.add(e.code);
      // Space remains a jump edge for visitors and a held climb for dev flight.
      if (action === 'jump') this.held.add('jump');
      for (const fn of this.listeners.get(action) ?? []) fn();
      e.preventDefault();
      return;
    }
    this.held.add(action);
    e.preventDefault();
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    // Releasing is always allowed, whatever the target. A release only clears
    // held state and can never mutate an installation, and suppressing it would
    // strand a key as permanently held if focus moved into a panel mid-press.
    if (this.codeCapture) this.codeCapture(e.code, false, false);
    const action = BINDINGS[e.code];
    if (!action) return;
    if (EDGE_ACTIONS.has(action)) {
      this.edgeHeldCodes.delete(e.code);
      if (action === 'jump') this.held.delete('jump');
    } else this.held.delete(action);
  };

  private readonly onBlur = (): void => {
    this.resetTransient();
  };

  private readonly onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    if (!this.pointerLocked) {
      this.held.clear();
      this.edgeHeldCodes.clear();
    }
  };

  private readonly onMouseMove = (e: MouseEvent): void => {
    if (!this.pointerLocked) return;
    this.mouseDeltaX += e.movementX;
    this.mouseDeltaY += e.movementY;
  };

  private readonly onCanvasClick = (): void => {
    // Touch devices cannot hold a pointer lock and do not need one.
    if (this.touchActive) return;
    if (!this.pointerLocked) this.requestPointerLock();
  };

  // -- touch: left half is a virtual stick, right half looks --
  private moveTouchId: number | null = null;
  private lookTouchId: number | null = null;
  private moveOrigin = { x: 0, y: 0 };
  private lookLast = { x: 0, y: 0 };

  private readonly onTouchStart = (e: TouchEvent): void => {
    this.touchActive = true;
    if (this.uiCaptured) {
      this.resetTransient();
      return;
    }
    for (const touch of Array.from(e.changedTouches)) {
      const left = touch.clientX < window.innerWidth / 2;
      if (left && this.moveTouchId === null) {
        this.moveTouchId = touch.identifier;
        this.moveOrigin = { x: touch.clientX, y: touch.clientY };
      } else if (!left && this.lookTouchId === null) {
        this.lookTouchId = touch.identifier;
        this.lookLast = { x: touch.clientX, y: touch.clientY };
      }
    }
    e.preventDefault();
  };

  private readonly onTouchMove = (e: TouchEvent): void => {
    if (this.uiCaptured) {
      this.resetTransient();
      return;
    }
    for (const touch of Array.from(e.changedTouches)) {
      if (touch.identifier === this.moveTouchId) {
        const radius = 70;
        this.touchMoveX = clamp((touch.clientX - this.moveOrigin.x) / radius, -1, 1);
        this.touchMoveY = clamp((touch.clientY - this.moveOrigin.y) / radius, -1, 1);
      } else if (touch.identifier === this.lookTouchId) {
        this.touchDeltaX += touch.clientX - this.lookLast.x;
        this.touchDeltaY += touch.clientY - this.lookLast.y;
        this.lookLast = { x: touch.clientX, y: touch.clientY };
      }
    }
    e.preventDefault();
  };

  private readonly onTouchEnd = (e: TouchEvent): void => {
    for (const touch of Array.from(e.changedTouches)) {
      if (touch.identifier === this.moveTouchId) {
        this.moveTouchId = null;
        this.touchMoveX = 0;
        this.touchMoveY = 0;
      } else if (touch.identifier === this.lookTouchId) {
        this.lookTouchId = null;
      }
    }
  };
}
