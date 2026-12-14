import type { AssetRecord } from '../assets/manifest';

/** One clip as written by scripts/import-narration.mjs (narration-clips.json). */
export interface NarrationClipEntry {
  readonly id: string;
  readonly file: string;
  readonly sha256: string;
  readonly bytes: number;
  readonly caption: string;
  readonly provisional?: boolean;
  readonly reviewFlag?: { readonly queue: string; readonly reason: string | null } | null;
}

/** A narrator line the museum may say: its caption always, its audio when available. */
export interface NarrationLine {
  readonly id: string;
  readonly caption: string;
  /** Registered audio asset, or null when the clip's file is not present. */
  readonly assetId: string | null;
  readonly sha256: string;
  readonly provisional: boolean;
  readonly reviewFlag: string | null;
}

export type NarrationCatalog = ReadonlyMap<string, NarrationLine>;

export const NARRATION_CLIPS_SCHEMA = 'museum-narration-clips/1';

/**
 * Builds the catalog from the importer's manifest and the clip URLs the
 * bundler found beside it (keyed by file name). Only lines in the manifest
 * exist: unapproved script lines are never shown or played. A manifest entry
 * whose file is absent keeps its caption with no audio, so a missing clip can
 * never stop a visitor. Malformed input yields an empty catalog.
 */
export function buildNarrationCatalog(
  manifest: unknown,
  urlsByFile: Readonly<Record<string, string>>,
  register: (record: AssetRecord) => void,
  assetPrefix = 'narration',
): NarrationCatalog {
  const catalog = new Map<string, NarrationLine>();
  const file = manifest as { schema?: unknown; clips?: unknown } | null;
  if (!file || file.schema !== NARRATION_CLIPS_SCHEMA || !Array.isArray(file.clips)) return catalog;
  for (const raw of file.clips as NarrationClipEntry[]) {
    if (!raw || typeof raw.id !== 'string' || typeof raw.caption !== 'string' || catalog.has(raw.id)) continue;
    const url = typeof raw.file === 'string' ? urlsByFile[raw.file] : undefined;
    let assetId: string | null = null;
    if (url) {
      assetId = `${assetPrefix}-${raw.id}`;
      register({
        id: assetId,
        title: `Narrator line ${raw.id}`,
        kind: 'audio',
        source: 'original-museum',
        project: null,
        creator: 'Museum of Me narrator (owner-commissioned)',
        license: 'Owner-approved narration for the museum.',
        url,
        processedHash: raw.sha256,
        budgetKB: Math.max(1, Math.ceil((raw.bytes ?? 0) / 1024)),
        streamingGroup: 'shell',
        attribution: null,
      });
    }
    catalog.set(raw.id, {
      id: raw.id,
      caption: raw.caption,
      assetId,
      sha256: raw.sha256,
      provisional: raw.provisional === true,
      reviewFlag: raw.reviewFlag?.queue ?? null,
    });
  }
  return catalog;
}

/** File name -> URL from an import.meta.glob result keyed by path. */
export function urlsByFileName(globbed: Readonly<Record<string, string>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, url] of Object.entries(globbed)) out[path.slice(path.lastIndexOf('/') + 1)] = url;
  return out;
}
