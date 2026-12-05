import { describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/audio/AudioManager';
import { DEFAULT_PREFERENCES, sanitizePreferences } from '../src/state/Preferences';
import { RESTORABLE_SETTINGS } from '../src/ui/SettingsPanel';
import { CollisionWorld } from '../src/world/CollisionWorld';

describe('Bug-sweep critical regressions', () => {
  it('AudioManager.setVolumes cancels scheduled setTargetAtTime ducking automation on music and ambience buses', () => {
    const cancelCalls: number[] = [];
    const setValueCalls: [number, number][] = [];
    const makeParam = () => ({
      value: 0,
      setTargetAtTime: vi.fn(),
      cancelScheduledValues: vi.fn((t: number) => cancelCalls.push(t)),
      setValueAtTime: vi.fn((v: number, t: number) => setValueCalls.push([v, t])),
    });
    const fakeGain = () => ({ gain: makeParam(), connect: vi.fn(), disconnect: vi.fn() });
    const fakeCtx = {
      state: 'running',
      currentTime: 4.5,
      destination: {},
      createGain: vi.fn(() => fakeGain()),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      resume: vi.fn(() => Promise.resolve()),
      suspend: vi.fn(() => Promise.resolve()),
      close: vi.fn(() => Promise.resolve()),
    };
    const orig = (globalThis as { AudioContext?: unknown }).AudioContext;
    const origWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { AudioContext?: unknown }).AudioContext = vi.fn(() => fakeCtx);
    (globalThis as { window?: unknown }).window = globalThis;
    try {
      const audio = new AudioManager();
      audio.setVolumes(0.8, 0.5, 0.6, 1);
      audio.start();
      audio.setNarrationDuck(true);
      audio.setNarrationDuck(false);
      cancelCalls.length = 0;
      setValueCalls.length = 0;

      audio.setVolumes(0.8, 0.25, 0.4, 1);
      expect(cancelCalls.length).toBeGreaterThanOrEqual(2);
      expect(setValueCalls).toContainEqual([0.25, 4.5]);
      expect(setValueCalls).toContainEqual([0.4, 4.5]);
      expect(audio.buses.ambience?.gain.value).toBeCloseTo(0.25);
      expect(audio.buses.music?.gain.value).toBeCloseTo(0.4);
      audio.dispose();
    } finally {
      (globalThis as { AudioContext?: unknown }).AudioContext = orig;
      (globalThis as { window?: unknown }).window = origWindow;
    }
  });

  it('sanitizePreferences allows turning reducedMotion off even when stored motion was reduce', () => {
    const off = sanitizePreferences({ reducedMotion: false, motion: 'reduce' });
    expect(off.reducedMotion).toBe(false);
    expect(off.motion).toBe('full');

    const on = sanitizePreferences({ reducedMotion: true, motion: 'full' });
    expect(on.reducedMotion).toBe(true);
  });

  it('CollisionWorld rejects invalid bounds and guards degenerate oriented ramps and infinite queries', () => {
    const world = new CollisionWorld();
    expect(() => world.add({ kind: 'floor', minX: -Infinity, maxX: 5, minZ: 0, maxZ: 5, y: 0 })).toThrow();
    expect(() => world.add({ kind: 'floor', minX: 10, maxX: 2, minZ: 0, maxZ: 5, y: 0 })).toThrow();

    world.add({
      kind: 'ramp',
      minX: -2,
      maxX: 2,
      minZ: -2,
      maxZ: 2,
      axis: 'x',
      yAtMin: 0,
      yAtMax: 2,
      oriented: { centerX: 0, centerZ: 0, halfX: 0, halfZ: 2, yaw: 0 },
    });
    expect(world.supportHeight(0, 0, 1)).toBeNull();
    expect(world.supportHeight(Infinity, 0, 1)).toBeNull();
  });

  it('fullscreen is enabled by default, restorable, and can be toggled off', () => {
    expect(DEFAULT_PREFERENCES.fullscreen).toBe(true);
    expect(sanitizePreferences({}).fullscreen).toBe(true);
    expect(sanitizePreferences({ fullscreen: false }).fullscreen).toBe(false);
    expect(RESTORABLE_SETTINGS).toContain('fullscreen');
  });
});
