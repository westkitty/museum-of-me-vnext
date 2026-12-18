// DRAFT, NOT RUN (host below 11 GiB free on 2026-12-05). Move to tests/ in a safe worktree, run it against main
// 6d55845 first: each case is expected to FAIL there if the suspected W10 bug is real. Only then apply the fix.
// Harness copied from tests/w10-breath-of-the-weasel.test.ts (main 6d55845); same step order as App.ts:895-896
// (player.fixedUpdate, then the pocket world's fixedUpdate).
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import { PlayerController } from '../src/player/PlayerController';
import { QUALITY } from '../src/render/QualityTiers';
import { CollisionWorld } from '../src/world/CollisionWorld';
import type { PocketWorldContext } from '../src/world/pocket/types';
import { createW10WorldFactory, type W10PreviewHandle } from '../src/world/pocket/w10/createW10World';

function setup() {
  const scope = new ResourceScope('test-w10-integrity');
  const collision = new CollisionWorld();
  const root = new THREE.Group();
  const keys = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();
  const input = { isDown: (key: string) => keys.has(key), uiCaptured: false, touchMoveX: 0, touchMoveY: 0,
    on: (key: string, cb: () => void) => { const set = listeners.get(key) ?? new Set(); set.add(cb); listeners.set(key, set); return () => set.delete(cb); } };
  const player = new PlayerController(collision, input as never);
  player.teleport([0, 12, 36], 0);
  let saved: [number, number, number] = [0, 12, 36];
  const resets: [number, number, number][] = [];
  const ctx = {
    scope, collision, root, player, input, quality: QUALITY.low, reducedMotion: () => false,
    announce: () => undefined,
    // Mirrors PocketWorldHost.saveCheckpoint/isSupported (main 6d55845): refused unless ground is within 0.1 m.
    saveCheckpoint: () => {
      const { x, y, z } = player.position;
      const support = collision.supportHeight(x, z, y, 0.1);
      if (support === null || Math.abs(support - y) > 0.1) return false;
      saved = [x, y, z]; return true;
    },
    resetToCheckpoint: () => { resets.push([...saved]); player.teleport(saved, 0); return true; },
    markCompletionEligible: () => undefined,
    requestComplete: () => undefined,
  } as unknown as PocketWorldContext;
  let handle: W10PreviewHandle | undefined;
  const instance = createW10WorldFactory((h) => { handle = h; })(ctx, new AbortController().signal);
  if (instance instanceof Promise) throw new Error('Unexpected async W10 factory');
  const step = (n = 1) => { for (let i = 0; i < n; i++) { player.fixedUpdate(1 / 60); instance.fixedUpdate?.(1 / 60, [0, 0, 0]); } };
  const press = () => { for (const fn of listeners.get('interact') ?? []) fn(); };
  return { scope, keys, player, instance, step, press, resets, saved: () => saved, snapshot: () => handle!.getSnapshot() };
}

describe('W10 route integrity (suspected bugs, 2026-12-05)', () => {
  it('lets go of the cliff when the visitor walks away from the grip', () => {
    const w = setup();
    w.player.teleport([0, 12, 32], 0); w.press();                 // glider
    w.player.teleport([15, 0, -28], 0); w.step(); w.press();      // grip
    expect(w.snapshot().climbing).toBe(true);
    w.keys.add('forward'); w.step(45); w.keys.clear();            // part-way up
    w.keys.add('back'); w.step(240); w.keys.clear();              // walk away from the face for 4 s
    expect(w.player.position.z).toBeGreaterThan(-20);              // really left the cliff
    expect(w.snapshot().climbing).toBe(false);                     // suspected: stays true on main
    w.keys.add('forward'); w.step(120); w.keys.clear();           // in the open valley
    expect(w.player.position.y).toBeLessThan(2);                   // suspected: rises through open air on main
    w.instance.dispose?.(); w.scope.dispose();
  });

  it('keeps trying to save a checkpoint the host refused while the visitor was airborne', () => {
    const w = setup();
    w.player.teleport([0, 12, 32], 0); w.press();                 // glider
    w.player.teleport([26, 5, -84], 0);                            // gliding east of the overlook (|x| > 17)
    w.keys.add('forward'); w.step(30); w.keys.clear();            // crosses z -85 airborne: host refuses the save
    w.player.teleport([0, 3, -95], 0); w.step(30);                // now standing on the overlook
    expect(w.saved()[2]).toBeLessThan(-82);                        // suspected: still the earlier camp on main
    w.instance.dispose?.(); w.scope.dispose();
  });
});
