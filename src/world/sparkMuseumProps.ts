import * as THREE from 'three';
import { getAsset, registerAsset } from '../assets/manifest';
import { ResourceScope } from '../assets/ResourceScope';
import type { AssetManager } from '../assets/AssetManager';
import stanchionUrl from './spark-stanchion-post.glb';

export const SPARK_STANCHION_ID = 'museum-spark-stanchion-post';

export function registerSparkMuseumProps(): void {
  if (!getAsset(SPARK_STANCHION_ID)) {
    registerAsset({
      id: 'museum-spark-stanchion-post',
      title: 'Museum Rotunda brass stanchion post',
      kind: 'glb',
      source: 'derived:museum-owner-spark-export',
      project: null,
      creator: 'Museum of Me (owner-exported Unity Spark source); Spark Web Prefab derivative',
      license: 'Owner-supplied candidate restricted to this Museum project.',
      url: stanchionUrl,
      sourceHash: 'f192bb3407446793be0eadcd1b21b24856c99ea81d10084349dc13d3a1d74cc4',
      processedHash: 'f192bb3407446793be0eadcd1b21b24856c99ea81d10084349dc13d3a1d74cc4',
      budgetKB: 500,
      streamingGroup: 'shell',
      attribution: null,
    });
  }
}

const ROTUNDA_STANCHION_POSITIONS: readonly [number, number, number][] = [
  [-5.2, 0, 14.5],
  [5.2, 0, 14.5],
  [-5.2, 0, 10.5],
  [5.2, 0, 10.5],
];

/**
 * Lazily mount Spark 3D brass stanchion posts framing the Rotunda grand
 * entrance. Non-colliding, zero ray hits, owned by a child ResourceScope.
 */
export async function mountSparkRotundaProps(
  assets: AssetManager,
  parentScope: ResourceScope,
  parentRoot: THREE.Group,
): Promise<boolean> {
  if (parentScope.isDisposed || typeof assets?.load !== 'function') return false;
  registerSparkMuseumProps();
  const scope = parentScope.track(new ResourceScope('spark-rotunda-props'));
  let mounted = false;
  try {
    const group = new THREE.Group();
    group.name = 'spark-rotunda-stanchions';
    const first = await assets.load(SPARK_STANCHION_ID, scope);
    if (parentScope.isDisposed) return false;

    const bounds = new THREE.Box3().setFromObject(first.object, true);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = size.y > 0 && Number.isFinite(size.y) ? 0.98 / size.y : 1;

    for (const [idx, [x, y, z]] of ROTUNDA_STANCHION_POSITIONS.entries()) {
      const inst = idx === 0 ? first.object : (await assets.load(SPARK_STANCHION_ID, scope)).object;
      if (parentScope.isDisposed) return false;
      inst.scale.setScalar(scale);
      inst.position.set(x, y - bounds.min.y * scale, z);
      inst.traverse((child) => { child.raycast = () => {}; });
      group.add(inst);
    }

    parentRoot.add(group);
    scope.track({ dispose: () => { group.removeFromParent(); } });
    mounted = true;
    return true;
  } catch {
    return false;
  } finally {
    if (!mounted) {
      scope.dispose();
      parentScope.untrack(scope);
    }
  }
}
