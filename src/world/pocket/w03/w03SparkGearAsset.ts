import { getAsset, registerAsset } from '../../../assets/manifest';
import sparkGearUrl from './w03-spark-gallery-gear.glb';

export const W03_SPARK_GEAR_ID = 'w03-spark-gallery-gear';

/** Register the owner-supplied W03 gallery gear candidate idempotently. */
export function registerW03SparkGear(): void {
  if (getAsset(W03_SPARK_GEAR_ID)) return;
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
