import { getAsset, registerAsset } from '../../../assets/manifest';

import dexterW10Url from './dexter-w10.glb';

export const W10_DEXTER_ASSET_ID = 'w10-dexter';

/** SHA-256 of the shipped GLB; provenance in docs/W10_DEXTER_ASSET_PROVENANCE.md. */
export const W10_DEXTER_SHA256 = '4bfcfb8217854e2f16b056cbbd304c03c2f352a9bc836fca414b90ae15444537';
export const W10_DEXTER_BYTES = 840_184;

/**
 * The owner-chosen Dexter (Dexter2_Rigged, 2026-12-20), fitted to W10's
 * DEXTER_ASSET_CONTRACT with six pose clips plus a lying-down `rest` clip that
 * the Dexter Sanctuary (the Stink Weasel Den) uses. Registration is idempotent
 * so both places can call it.
 */
export function registerW10DexterAsset(): void {
  if (getAsset(W10_DEXTER_ASSET_ID)) return;
  registerAsset({
    id: 'w10-dexter', title: 'Dexter (W10 character and Sanctuary figure)',
    kind: 'glb', source: 'derived:owner-dexter2-rigged', project: null,
    creator: 'Andrew (owner model); fitting and clips by Claude', license: 'Owner-supplied asset for this museum.',
    url: dexterW10Url,
    sourceHash: 'd0faaa32cb22f8e4bc653cfab60d93e6bb03b1c2490d43239a865181b90f9043',
    processedHash: '4bfcfb8217854e2f16b056cbbd304c03c2f352a9bc836fca414b90ae15444537',
    budgetKB: 800, streamingGroup: 'exhibit:W10', attribution: null,
  });
}
