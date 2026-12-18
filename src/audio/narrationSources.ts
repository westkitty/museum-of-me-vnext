import { getAsset, registerAsset, type AssetRecord } from '../assets/manifest';
import { buildNarrationCatalog, urlsByFileName, type NarrationCatalog } from './narrationCatalog';

function registerOnce(record: AssetRecord): void {
  if (!getAsset(record.id)) registerAsset(record);
}

// Published narration: whatever scripts/import-narration.mjs last wrote to
// src/assets/audio/narration/. Empty until owner-signed-off clips are imported
// there, in which case the museum simply has no narrator lines.
const publishedManifest = import.meta.glob('../assets/audio/narration/narration-clips.json', { eager: true, import: 'default' });
const publishedUrls = import.meta.glob('../assets/audio/narration/*.m4a', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function publishedNarrationCatalog(): NarrationCatalog {
  return buildNarrationCatalog(Object.values(publishedManifest)[0] ?? null, urlsByFileName(publishedUrls), registerOnce, 'narration');
}
