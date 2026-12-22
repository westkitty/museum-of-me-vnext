import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import {
  isW03SparkAccentEnabled,
  mountW03SparkAccent,
  W03_SPARK_GEAR_NAME,
} from '../src/world/pocket/w03/w03SparkAccent';
import type { PocketWorldContext } from '../src/world/pocket/types';

function fixture(load: (assetId: string, scope: ResourceScope, opts: { signal: AbortSignal }) => Promise<{ object: THREE.Object3D }>) {
  const root = new THREE.Group();
  const existing = new THREE.Group();
  existing.name = 'w03-existing-procedural-clocks';
  root.add(existing);
  const scope = new ResourceScope('W03 isolated test');
  const controller = new AbortController();
  const context = { root, scope, assets: { load } } as unknown as PocketWorldContext;
  return { root, existing, scope, controller, context, mount: () => mountW03SparkAccent(context, controller.signal, 'w03-test') };
}

describe('W03 optional gallery accent', () => {
  it('loads through an owned lease, never adds collision or ray hits, rotates with machine time, and leaves the existing clocks visible', async () => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.1, 0.4));
    const leaseDisposed = vi.fn();
    const f = fixture(async (id, scope, { signal }) => {
      expect(id).toBe('w03-test');
      expect(signal.aborted).toBe(false);
      scope.track({ dispose: leaseDisposed });
      return { object: mesh };
    });
    const handle = await f.mount();
    expect(handle.mounted).toBe(true);
    const accent = f.root.getObjectByName(W03_SPARK_GEAR_NAME)!;
    const bounds = new THREE.Box3().setFromObject(accent, true);
    expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(16);
    expect(bounds.getCenter(new THREE.Vector3()).y).toBeCloseTo(3.25);
    expect(bounds.min.z).toBeGreaterThan(2);
    expect(bounds.getSize(new THREE.Vector3()).z).toBeLessThan(0.6);
    expect(new THREE.Raycaster(new THREE.Vector3(16, 3.25, 6), new THREE.Vector3(0, 0, -1)).intersectObject(accent, true)).toHaveLength(0);
    expect(f.existing.visible).toBe(true);

    handle.update(2.5, false);
    expect(accent.rotation.z).toBeCloseTo(2.5 * 0.22);
    handle.update(2.5, true);
    expect(accent.rotation.z).toBe(0);

    f.scope.dispose();
    expect(leaseDisposed).toHaveBeenCalledTimes(1);
    expect(accent.parent).toBeNull();
  });

  it('preserves the existing scene when the model request fails', async () => {
    const f = fixture(async () => { throw new Error('invalid GLB'); });
    const handle = await f.mount();
    expect(handle.mounted).toBe(false);
    expect(f.root.children).toEqual([f.existing]);
    expect(f.scope.size).toBe(0);
  });

  it('does not mount even if a loader resolves after exit', async () => {
    let resume: ((v: { object: THREE.Object3D }) => void) | undefined;
    const f = fixture(() => new Promise((resolvePromise) => { resume = resolvePromise; }));
    const pending = f.mount();
    f.controller.abort();
    f.scope.dispose();
    resume?.({ object: new THREE.Group() });
    const handle = await pending;
    expect(handle.mounted).toBe(false);
    expect(f.root.children).toEqual([f.existing]);
  });

  it('rejects an oversized unfit silhouette and disposes its lease', async () => {
    const leaseDisposed = vi.fn();
    const f = fixture(async (_id, scope) => {
      scope.track({ dispose: leaseDisposed });
      return { object: new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.4)) };
    });
    const handle = await f.mount();
    expect(handle.mounted).toBe(false);
    expect(leaseDisposed).toHaveBeenCalledTimes(1);
    expect(f.root.children).toEqual([f.existing]);
  });

  it('supports reversible ?w03SparkGear=0 flag', () => {
    expect(isW03SparkAccentEnabled('')).toBe(true);
    expect(isW03SparkAccentEnabled('?w03SparkGear=1')).toBe(true);
    expect(isW03SparkAccentEnabled('?w03SparkGear=0')).toBe(false);
  });

  it('ships the exact verified W03 Spark gear GLB bytes and SHA-256', () => {
    const glbPath = resolve(__dirname, '../src/world/pocket/w03/w03-spark-gallery-gear.glb');
    const bytes = readFileSync(glbPath);
    expect(bytes.byteLength).toBe(616952);
    const sha = createHash('sha256').update(bytes).digest('hex');
    expect(sha).toBe('c7007736c7aba68fe5d6160c091526f41a1e8525013cef96360b2923703662a8');
  });
});
