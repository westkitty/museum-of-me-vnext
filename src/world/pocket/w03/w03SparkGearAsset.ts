import { getAsset, registerAsset } from '../../../assets/manifest';
import sparkGearUrl from './w03-spark-gallery-gear.glb';
import sparkGearLargeUrl from './w03-spark-gear-large.glb';

export const W03_SPARK_GEAR_ID = 'w03-spark-gallery-gear';
export const W03_SPARK_GEAR_LARGE_ID = 'w03-spark-gear-large';

/** Register the owner-supplied W03 gallery gear candidates idempotently. */
export function registerW03SparkGear(): void {
  if (!getAsset(W03_SPARK_GEAR_ID)) {
    registerAsset({
      id: 'w03-spark-gallery-gear',
      title: 'Clockwork Sundial: small gallery gear',
      kind: 'glb',
      source: 'derived:museum-owner-spark-export',
      project: null,
      creator: 'Museum of Me (owner-exported Unity Spark source); Dex//Forge web derivative',
      license: 'Owner-supplied candidate restricted to this Museum project.',
      url: sparkGearUrl,
      sourceHash: '3eb2a9910e63e08b4fac9740b838ed55f6c8b2f82d9c1b3489aebac026227963',
      processedHash: 'c7007736c7aba68fe5d6160c091526f41a1e8525013cef96360b2923703662a8',
      budgetKB: 700,
      streamingGroup: 'exhibit:W03',
      attribution: null,
    });
  }
  if (!getAsset(W03_SPARK_GEAR_LARGE_ID)) {
    registerAsset({
      id: 'w03-spark-gear-large',
      title: 'Clockwork Sundial: large gallery gear',
      kind: 'glb',
      source: 'derived:museum-owner-spark-export',
      project: null,
      creator: 'Museum of Me (owner-exported Unity Spark source); Spark Web Prefab derivative',
      license: 'Owner-supplied candidate restricted to this Museum project.',
      url: sparkGearLargeUrl,
      sourceHash: '8cf3de491ba1b92bc5096539c1abd5c0e99f18275dbf21118f0bce701b13b130',
      processedHash: '8cf3de491ba1b92bc5096539c1abd5c0e99f18275dbf21118f0bce701b13b130',
      budgetKB: 700,
      streamingGroup: 'exhibit:W03',
      attribution: null,
    });
  }
}
