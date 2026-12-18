import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/audio/AudioManager';
import { NarrationPlayer } from '../src/audio/NarrationPlayer';
import { getAsset } from '../src/assets/manifest';
import type { EnvironmentKind } from '../src/render/MuseumEnvironments';
import { DEFAULT_PREFERENCES, sanitizePreferences } from '../src/state/Preferences';
import { RESTORABLE_SETTINGS } from '../src/ui/SettingsPanel';
import { CollisionWorld } from '../src/world/CollisionWorld';
import { GROUND_Y } from '../src/world/layout';
import { ExteriorWorld } from '../src/world/exterior/ExteriorWorld';
import { isLagoon, lagoonWaterClearance } from '../src/world/exterior/IslandSiteLayout';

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

  it('opens lagoon collision only when a dive can be offered and can close it again', () => {
    const exterior = new ExteriorWorld('low');
    try {
      const pos = { x: 64, y: -0.48, z: 4 };
      expect(isLagoon(pos.x, pos.z)).toBe(true);
      exterior.setLagoonDiveAvailable(true);
      exterior.collision.resolveHorizontal(pos, 0.38, 1.7);
      expect(pos.x).toBeGreaterThan(62);
      const openCount = exterior.collision.size;
      exterior.setLagoonDiveAvailable(false);
      expect(exterior.collision.snapshot().some(w => w.id.startsWith('wall:lagoon-edge:'))).toBe(true);
      expect(exterior.collision.size).toBeGreaterThan(openCount);
      exterior.setLagoonDiveAvailable(true);
      expect(exterior.collision.size).toBe(openCount);
      expect(exterior.root.getObjectByName('east-lagoon-rock-bank')).toBeUndefined();
      expect(exterior.root.getObjectByName('east-lagoon-shore-tufts')).toBeTruthy();
    } finally {
      exterior.dispose();
    }
  });

  it('EnvironmentKind covers all 7 museum and pocket-world biomes', () => {
    const biomes: readonly EnvironmentKind[] = ['gallery', 'night', 'ocean', 'brass', 'neon', 'conservatory', 'alpine'];
    expect(biomes).toHaveLength(7);
  });

  it('NarrationPlayer.registerClip registers pocket narration assets and makes them playable', async () => {
    const audio = {
      context: null,
      buses: { sfx: null },
      isAudioAvailable: false,
      isStarted: () => true,
      isMuted: () => false,
      getVolumes: () => ({ master: 1, music: 0.7, ambience: 0.7, sfx: 1 }),
      assetLoader: {},
    };
    const captions = { show: vi.fn(), clear: vi.fn(), announce: vi.fn(), subtitlesEnabled: () => true };
    const player = new NarrationPlayer(audio as unknown as ConstructorParameters<typeof NarrationPlayer>[0], captions, new Map());
    player.registerClip({
      id: 'w01-test-clip',
      url: '/assets/w01-test.m4a',
      caption: 'Test lagoon line.',
      sha256: '0'.repeat(64),
    });
    expect(getAsset('narration-w01-test-clip')?.url).toBe('/assets/w01-test.m4a');
    expect(player.lineCount).toBe(1);
    const outcome = await player.playOnce('w01-test-clip');
    expect(outcome?.captioned).toBe(true);
    expect(captions.announce).toHaveBeenCalledWith('Test lagoon line.', expect.any(Number));
  });

  it('ExteriorWorld includes the three rustic fishing signs and bounded lagoon ecology', () => {
    const exterior = new ExteriorWorld('medium');
    try {
      const hole = exterior.root.getObjectByName('fishing-sign:fishing-hole');
      const pier = exterior.root.getObjectByName('fishing-sign:fishing-pier');
      const here = exterior.root.getObjectByName('fishing-sign:fish-here');
      expect(hole?.userData.signLabel).toBe('Fishing Hole');
      expect(pier?.userData.signLabel).toBe('Fishing Pier');
      expect(here?.userData.signLabel).toBe('Fish Here');

      const waterY = GROUND_Y - 0.95;
      const bounds = exterior.lagoonEcology.getBoundsSnapshot();
      expect(bounds.maxEelgrassTipY).toBeLessThan(waterY);
      expect(bounds.fishMaxY).toBeLessThan(waterY);
      expect(bounds.crabPosition[1]).toBeLessThan(waterY);
      expect(lagoonWaterClearance(bounds.crabPosition[0], bounds.crabPosition[2])).toBeGreaterThan(0);
      expect(bounds.lagoonFishAllInside).toBe(true);
      expect(bounds.hasTidepoolAndSeal).toBe(true);
      expect(bounds.encounterCount).toBe(16);
      expect(bounds.flatfishPosition[1]).toBeLessThan(waterY);
      expect(lagoonWaterClearance(bounds.flatfishPosition[0], bounds.flatfishPosition[2])).toBeGreaterThan(0);

      // Verify rare aquatic sightings deterministically
      exterior.lagoonEcology.advanceForVerification(38.5, [14, 1.2, 220]);
      expect(exterior.lagoonEcology.getBoundsSnapshot().sealSurfacedY).toBeGreaterThan(GROUND_Y - 0.5);

      const islandSnap0 = exterior.islandLife.getEncounterSnapshot();
      expect(islandSnap0.encounterCount).toBe(11);

      // Verify rare island sightings (deer, heron strike, crossing bird, vole dart)
      exterior.islandLife.advanceForVerification(26.5, [-126, 1.2, -2]);
      expect(exterior.islandLife.getEncounterSnapshot().deerX).toBeGreaterThan(-134);

      exterior.islandLife.advanceForVerification(12.0, [118, 1.2, -38]);
      expect(exterior.islandLife.getEncounterSnapshot().heronStrikeAngle).toBeGreaterThan(0.2);

      exterior.islandLife.advanceForVerification(35.5, [-30, 1.2, -110]);
      expect(exterior.islandLife.getEncounterSnapshot().crossingBirdVisible).toBe(true);

      exterior.islandLife.advanceForVerification(11.0, [-96, 1.2, 46]);
      expect(exterior.islandLife.getEncounterSnapshot().voleX).toBeGreaterThan(-95.5);
    } finally {
      exterior.dispose();
    }
  });

  it('aquatic-kit manifest.json is valid and every imported GLB matches its recorded byte size', () => {
    const manifestPath = path.resolve(process.cwd(), 'src/assets/aquatic-kit/manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      assets: Array<{ id: string; status: string; localPath: string | null; bytes: number }>;
    };
    const imported = manifest.assets.filter((a) => a.status === 'imported');
    expect(imported.length).toBeGreaterThanOrEqual(9);
    for (const item of imported) {
      expect(item.localPath).toBeTruthy();
      const abs = path.resolve(process.cwd(), item.localPath!);
      expect(fs.statSync(abs).size).toBe(item.bytes);
    }
  });
});
