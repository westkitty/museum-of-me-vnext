import { describe, it, expect, vi } from 'vitest';
import { ResourceScope } from '../src/assets/ResourceScope';
import * as THREE from 'three';

function disposable() {
  return { dispose: vi.fn() };
}

describe('ResourceScope', () => {
  it('tracks and returns the resource unchanged', () => {
    const scope = new ResourceScope('t');
    const r = disposable();
    expect(scope.track(r)).toBe(r);
    expect(scope.size).toBe(1);
  });

  it('ignores non-disposable values', () => {
    const scope = new ResourceScope('t');
    scope.track(42);
    scope.track({ notDisposable: true });
    expect(scope.size).toBe(0);
  });

  it('drains to zero on dispose', () => {
    const scope = new ResourceScope('t');
    const a = disposable();
    const b = disposable();
    scope.trackAll(a, b);
    expect(scope.size).toBe(2);
    scope.dispose();
    expect(a.dispose).toHaveBeenCalledOnce();
    expect(b.dispose).toHaveBeenCalledOnce();
    expect(scope.size).toBe(0);
    expect(scope.isDisposed).toBe(true);
  });

  it('is idempotent', () => {
    const scope = new ResourceScope('t');
    const a = disposable();
    scope.track(a);
    scope.dispose();
    scope.dispose();
    expect(a.dispose).toHaveBeenCalledOnce();
  });

  it('refuses to track after disposal', () => {
    const scope = new ResourceScope('t');
    scope.dispose();
    expect(() => scope.track(disposable())).toThrow(/after dispose/);
  });

  it('survives a resource that throws on dispose', () => {
    const scope = new ResourceScope('t');
    const bad = { dispose: () => { throw new Error('boom'); } };
    const good = disposable();
    scope.trackAll(bad, good);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    scope.dispose();
    expect(good.dispose).toHaveBeenCalledOnce();
    expect(scope.size).toBe(0);
  });

  it('untrack removes one resource without disposing it or the rest (regression)', () => {
    // A subsystem that replaces one of its own resources at runtime (a
    // retextured lectern, a swapped wall label) must be able to detach the
    // stale one after disposing it, or `size` keeps growing forever even
    // though the underlying GPU/canvas memory was freed correctly.
    const scope = new ResourceScope('t');
    const a = disposable();
    const b = disposable();
    scope.trackAll(a, b);
    a.dispose();
    scope.untrack(a);
    expect(scope.size).toBe(1);
    expect(a.dispose).toHaveBeenCalledOnce();
    scope.dispose();
    expect(b.dispose).toHaveBeenCalledOnce();
    // untrack()ing a already-untracked/never-tracked resource is a no-op.
    expect(() => scope.untrack(a)).not.toThrow();
  });

  it('releaseAll empties without closing the scope', () => {
    const scope = new ResourceScope('t');
    scope.track(disposable());
    scope.releaseAll();
    expect(scope.size).toBe(0);
    expect(scope.isDisposed).toBe(false);
    scope.track(disposable());
    expect(scope.size).toBe(1);
  });

  it('leaves an instanced mesh with its existing asset lease owner', () => {
    const lease = new ResourceScope('asset-lease');
    const world = new ResourceScope('pocket');
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
    const dispose = vi.spyOn(mesh, 'dispose');
    const root = new THREE.Group();
    root.add(mesh);
    lease.track(mesh);
    world.trackWorldOwnedBuffers(root);
    expect(world.size).toBe(0);
    world.dispose();
    expect(dispose).not.toHaveBeenCalled();
    lease.dispose();
    expect(dispose).toHaveBeenCalledOnce();
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });

  it('releases mesh ownership when a scope releases its resources', () => {
    const first = new ResourceScope('first');
    const second = new ResourceScope('second');
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 1);
    const root = new THREE.Group();
    root.add(mesh);
    first.track(mesh);
    first.releaseAll();
    second.trackWorldOwnedBuffers(root);
    expect(second.size).toBe(1);
    second.dispose();
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });
});
