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

/** Where scripts/import-narration.mjs writes the private local preview (git-ignored). */
export const LOCAL_PREVIEW_DIR = 'src/assets/audio/narration-local/';

/**
 * Development only, and only with `?narration=local`: the private local
 * preview, fetched from the dev server's own file paths. It is deliberately
 * not an import: anything in the module graph has its audio emitted by a
 * production build, even when the code itself is tree-shaken away.
 */
export async function localPreviewNarrationCatalog(search: string, fetchFn: typeof fetch = fetch): Promise<NarrationCatalog | null> {
  if (!import.meta.env.DEV || new URLSearchParams(search).get('narration') !== 'local') return null;
  const base = `${import.meta.env.BASE_URL}${LOCAL_PREVIEW_DIR}`;
  const response = await fetchFn(`${base}narration-clips.json`, { cache: 'no-store' });
  if (!response.ok) return null;
  const manifest = await response.json() as { clips?: { file?: unknown }[] };
  const urls: Record<string, string> = {};
  for (const clip of manifest.clips ?? []) if (typeof clip?.file === 'string' && /^[a-z0-9-]+\.(wav|ogg|m4a)$/.test(clip.file)) urls[clip.file] = `${base}${clip.file}`;
  return buildNarrationCatalog(manifest, urls, registerOnce, 'narration-local');
}
