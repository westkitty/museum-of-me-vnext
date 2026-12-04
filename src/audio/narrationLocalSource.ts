// Development-only private narration preview (see narrationSources.ts).
// src/assets/audio/narration-local/ is git-ignored and filled by
// scripts/import-narration.mjs --out src/assets/audio/narration-local.
const manifests = import.meta.glob('../assets/audio/narration-local/narration-clips.json', { eager: true, import: 'default' });

export const manifest: unknown = Object.values(manifests)[0] ?? null;
export const urls = import.meta.glob('../assets/audio/narration-local/*.{wav,ogg,m4a}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
