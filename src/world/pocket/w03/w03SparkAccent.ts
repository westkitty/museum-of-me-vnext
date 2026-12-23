import * as THREE from 'three';
import { ResourceScope } from '../../../assets/ResourceScope';
import type { PocketWorldContext } from '../types';
import { ESCAPEMENT_GALLERY } from './w03Layout';

export const W03_SPARK_GEAR_NAME = 'w03-spark-gallery-accent';
const OUTSIDE_WALL = ESCAPEMENT_GALLERY.maxZ;
const GEAR_SPIN_RAD_PER_SEC = 0.22;

export interface W03SparkAccentHandle {
  readonly mounted: boolean;
  update(machineTime: number, reducedMotion: boolean): void;
}

/** Reversible runtime flag (`?w03SparkGear=0` disables the optional pilot). */
export function isW03SparkAccentEnabled(search?: string): boolean {
  const query = search ?? (typeof window !== 'undefined' ? (window.location?.search ?? '') : '');
  if (!query) return true;
  return new URLSearchParams(query).get('w03SparkGear') !== '0';
}

/**
 * Mount the optional bronze Spark gear centered between the two existing
 * procedural clocks on the Escapement Gallery south wall, driven by `machine.t`
 * with zero extra colliders, ray hits, timers, or persistent GPU cost.
 */
export async function mountW03SparkAccent(
  ctx: PocketWorldContext,
  signal: AbortSignal,
  assetId: string,
  opts: { x?: number; y?: number; diameter?: number; speed?: number; name?: string } = {},
): Promise<W03SparkAccentHandle> {
  const noopHandle: W03SparkAccentHandle = { mounted: false, update: () => {} };
  if (signal.aborted || ctx.scope.isDisposed || typeof ctx.assets?.load !== 'function') return noopHandle;

  const scope = ctx.scope.track(new ResourceScope(assetId));
  let mounted = false;
  try {
    const { object } = await ctx.assets.load(assetId, scope, { signal });
    if (signal.aborted || ctx.scope.isDisposed) return noopHandle;

    const pivot = new THREE.Group();
    pivot.name = opts.name ?? W03_SPARK_GEAR_NAME;
    pivot.position.set(opts.x ?? 16, opts.y ?? 3.25, OUTSIDE_WALL + 0.065);

    const fitted = new THREE.Group();
    fitted.add(object);
    // The approved Spark gear is flat in XZ. Turn its upper face toward the plaza.
    fitted.rotation.x = Math.PI / 2;

    const bounds = new THREE.Box3().setFromObject(fitted, true);
    const size = bounds.getSize(new THREE.Vector3());
    if (bounds.isEmpty() || !size.toArray().every((n) => Number.isFinite(n) && n > 0)) return noopHandle;

    const targetDiameter = opts.diameter ?? 1.65;
    const scale = targetDiameter / Math.max(size.x, size.y);
    if (size.z * scale > 0.6) return noopHandle;

    const center = bounds.getCenter(new THREE.Vector3());
    fitted.scale.setScalar(scale);
    fitted.position.set(-scale * center.x, -scale * center.y, -scale * bounds.min.z);
    pivot.add(fitted);
    pivot.traverse((child) => { child.raycast = () => {}; });

    ctx.root.add(pivot);
    scope.track({ dispose: () => { pivot.removeFromParent(); } });
    mounted = true;

    const spinRate = opts.speed ?? GEAR_SPIN_RAD_PER_SEC;
    return {
      mounted: true,
      update(machineTime: number, reducedMotion: boolean): void {
        pivot.rotation.z = reducedMotion ? 0 : machineTime * spinRate;
      },
    };
  } catch {
    // Cosmetic only. The two established procedural clocks never disappear.
    return noopHandle;
  } finally {
    if (!mounted) {
      scope.dispose();
      ctx.scope.untrack(scope);
    }
  }
}
