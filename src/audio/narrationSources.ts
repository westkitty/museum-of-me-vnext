import { getAsset, registerAsset, type AssetRecord } from '../assets/manifest';
import { buildNarrationCatalog, urlsByFileName, type NarrationCatalog } from './narrationCatalog';

function registerOnce(record: AssetRecord): void {
  if (!getAsset(record.id)) registerAsset(record);
}

// Published narration: whatever scripts/import-narration.mjs last wrote to
// src/assets/audio/narration/. Empty until owner-signed-off clips are imported
// there, in which case the museum simply has no narrator lines.
const publishedManifest = import.meta.glob('../assets/audio/narration/narration-clips.json', { eager: true, import: 'default' });
const publishedUrls = import.meta.glob('../assets/audio/narration/*.{wav,ogg,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function publishedNarrationCatalog(): NarrationCatalog {
  return buildNarrationCatalog(Object.values(publishedManifest)[0] ?? null, urlsByFileName(publishedUrls), registerOnce, 'narration');
}

/**
 * Development only, and only with `?narration=local`: the private local preview
 * in src/assets/audio/narration-local/ (git-ignored). The dynamic import sits
 * behind import.meta.env.DEV, so production builds never contain it.
 */
export async function localPreviewNarrationCatalog(search: string): Promise<NarrationCatalog | null> {
  if (!import.meta.env.DEV || new URLSearchParams(search).get('narration') !== 'local') return null;
  const local = await import('./narrationLocalSource');
  return buildNarrationCatalog(local.manifest, urlsByFileName(local.urls), registerOnce, 'narration-local');
}
