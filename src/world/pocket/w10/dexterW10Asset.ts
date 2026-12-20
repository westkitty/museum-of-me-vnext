import { getAsset, registerAsset } from '../../../assets/manifest';

import dexterW10Url from './dexter-w10.glb';

export const W10_DEXTER_ASSET_ID = 'w10-dexter';

/** SHA-256 of the shipped GLB; provenance in docs/W10_DEXTER_ASSET_PROVENANCE.md. */
export const W10_DEXTER_SHA256 = '6b77f013eb580ca8b38f1c9a5c47ccbaf4bccb8683b3a672988a793b180d0b34';
export const W10_DEXTER_BYTES = 816_480;

/**
 * W10's owner-chosen Dexter (Dexter2_Rigged, 2026-12-20), fitted to the
 * DEXTER_ASSET_CONTRACT with six authored clips. Registered from W10's own
 * module so the file is fetched only when a visitor enters W10.
 */
export function registerW10DexterAsset(): void {
  if (getAsset(W10_DEXTER_ASSET_ID)) return;
  registerAsset({
    id: 'w10-dexter', title: 'Dexter, W10 playable character',
    kind: 'glb', source: 'derived:owner-dexter2-rigged', project: null,
    creator: 'Andrew (owner model); fitting and clips by Claude', license: 'Owner-supplied asset for this museum.',
    url: dexterW10Url,
    sourceHash: 'd0faaa32cb22f8e4bc653cfab60d93e6bb03b1c2490d43239a865181b90f9043',
    processedHash: '6b77f013eb580ca8b38f1c9a5c47ccbaf4bccb8683b3a672988a793b180d0b34',
    budgetKB: 800, streamingGroup: 'exhibit:W10', attribution: null,
  });
}
