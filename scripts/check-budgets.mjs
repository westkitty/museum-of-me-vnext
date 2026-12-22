#!/usr/bin/env node
// Gate (plan §24): every exhibit declares a known tier (A/B/C, each with its
// own MB ceiling), and the shipped bundle stays inside the initial-visit
// budget. There is no per-exhibit asset-weight measurement: the current data
// model (data/exhibit-mapping.json) carries no per-exhibit byte figure to
// check against a ceiling, so this validates tier categorization only, not
// that any given exhibit's actual assets fit inside its tier's MB budget.
import { statSync, existsSync, readFileSync } from 'node:fs';
import { isDeferredPocketAudio } from './pocket-release-assets.mjs';
import { basename, dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { readJson, walk, report } from './_lib.mjs';

const TIER_MB = { A: 15, B: 8, C: 4 };
/** Plan §24: application shell + Rotunda, first visit. */
const INITIAL_VISIT_MB = 20;
/** The complete visitor package (everything a visitor could download). */
const PACKAGE_MB = 300;
// Finished first-party applications are fetched only when a visitor explicitly
// opens their iframe. They are physically present in the release/standalone
// package for offline use, but are not part of the Museum's initial transfer.
const DEFERRED_EMBEDDED_ARTIFACTS = ['embedded/full-weasel'];

const errors = [];
const notes = [];

const map = readJson('data/exhibit-mapping.json');
for (const e of map.exhibits) {
  const ceiling = TIER_MB[e.tier];
  if (ceiling === undefined) errors.push(`${e.id}: unknown tier "${e.tier}"`);
}

const tiers = map.exhibits.reduce((acc, e) => ((acc[e.tier] = (acc[e.tier] ?? 0) + 1), acc), {});
notes.push(`tiers: ${Object.entries(tiers).map(([t, n]) => `${t}=${n}`).join(', ')}`);
notes.push(`ceilings: A=${TIER_MB.A} MB, B=${TIER_MB.B} MB, C=${TIER_MB.C} MB`);

// If a production build exists, hold it to the initial-visit budget.
// Pre-entry audio: the published narration clips and the museum score. They are fetched after
// the opening is on screen (sound-on visitors wait for them before entering), so they count
// toward the complete package, not the 20 MB opening.
const preEntryNarration = new Set(existsSync('src/assets/audio/narration/narration-clips.json')
  ? (JSON.parse(readFileSync('src/assets/audio/narration/narration-clips.json', 'utf8')).clips ?? []).map((c) => c.file)
  : []);
const isPreEntryAudio = (file) => {
  const name = basename(file);
  if (/^museum-score-[A-Za-z0-9_-]+\.m4a$/.test(name)) return true;
  const m = /^([a-z0-9]+-\d\d)-[A-Za-z0-9_-]+\.(m4a|ogg|wav)$/i.exec(name);
  return Boolean(m && preEntryNarration.has(`${m[1]}.${m[2].toLowerCase()}`));
};
const isDeferredLazyGlb = (normalized) => {
  const name = basename(normalized);
  return /^(w03-spark-|dexter-w10-|spark-stanchion-).*\.glb$/i.test(name);
};
if (existsSync('dist')) {
  let bytes = 0;
  let deferredBytes = 0;
  let preEntryBytes = 0;
  let deferredPocketAudioBytes = 0;
  let deferredLazyModelBytes = 0;
  let packageBytes = 0;
  for (const f of walk('dist', [
    '.js', '.css', '.html', '.wasm', '.glb', '.ktx2', '.png', '.jpg',
    '.jpeg', '.webp', '.avif', '.ogg', '.mp3', '.m4a', '.opus', '.wav', '.mp4',
  ])) {
    if (f.endsWith('.map')) continue;
    const normalized = f.split('\\').join('/');
    const size = statSync(f).size;
    packageBytes += size;
    if (DEFERRED_EMBEDDED_ARTIFACTS.some((dir) => normalized.startsWith(`dist/${dir}/`))) {
      deferredBytes += size;
    } else if (isDeferredPocketAudio(normalized)) {
      deferredPocketAudioBytes += size;
    } else if (isPreEntryAudio(normalized)) {
      preEntryBytes += size;
    } else if (isDeferredLazyGlb(normalized)) {
      deferredLazyModelBytes += size;
    } else {
      bytes += size;
    }
  }
  const mb = bytes / (1024 * 1024);
  notes.push(`initial visit bundle: ${mb.toFixed(2)} MB of ${INITIAL_VISIT_MB} MB budget`);
  if (mb > INITIAL_VISIT_MB) {
    errors.push(`initial visit bundle is ${mb.toFixed(2)} MB, over the ${INITIAL_VISIT_MB} MB budget`);
  }
  notes.push(`pre-entry audio (narration and score, fetched after the opening): ${(preEntryBytes / (1024 * 1024)).toFixed(2)} MB`);
  if (deferredPocketAudioBytes) notes.push(`pocket audio (fetched on entry, still in total): ${(deferredPocketAudioBytes / 1048576).toFixed(2)} MB`);
  if (deferredLazyModelBytes) notes.push(`lazy-loaded 3D GLBs (fetched on zone/world entry, still in total): ${(deferredLazyModelBytes / 1048576).toFixed(2)} MB`);
  const packageMb = packageBytes / (1024 * 1024);
  notes.push(`complete visitor package: ${packageMb.toFixed(2)} MB of ${PACKAGE_MB} MB`);
  if (packageMb > PACKAGE_MB) errors.push(`complete visitor package is ${packageMb.toFixed(2)} MB, over the ${PACKAGE_MB} MB ceiling`);
  if (deferredBytes > 0) {
    notes.push(`deferred local iframe artifact: ${(deferredBytes / (1024 * 1024)).toFixed(2)} MB; fetched only on E27 engagement (or one cinema film at a time, when a visitor chooses it)`);
  }
} else {
  notes.push('no dist/ — run npm run build first to check the transfer budget');
}

// Any shipped binary asset must be declared in the manifest. This previously
// built both `declared` and `shipped` but never actually compared them --
// an undeclared multi-megabyte binary in public/assets would pass silently.
const declared = new Set();
// A Vite GLB import may use a semantic registration ID unrelated to the
// source basename. Bind that declaration to the imported file and its bytes,
// rather than exempting a directory or loosening the transfer limits.
const importedGlbs = new Map();
const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
for (const f of walk('src', ['.ts'])) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(/register(?:Procedural|Asset)\(\s*\{?\s*(?:id:\s*)?'([^']+)'/g)) {
    declared.add(m[1]);
  }
  const urls = new Map([...text.matchAll(/^import\s+(\w+)\s+from\s+'(\.\.?\/[^']+\.glb)';/gm)]
    .map(([, binding, file]) => [binding, resolve(dirname(f), file)]));
  if (!urls.size) continue;
  for (const [, body] of text.matchAll(/registerAsset\(\s*\{([\s\S]*?)\}\s*\)/g)) {
    const binding = /\burl:\s*(\w+)\s*,/.exec(body)?.[1];
    const hash = /\bprocessedHash:\s*'([a-f0-9]{64})'/.exec(body)?.[1];
    const id = /\bid:\s*'([^']+)'/.exec(body)?.[1];
    const source = urls.get(binding);
    if (!source || !id || !hash || !existsSync(source)) continue;
    const key = basename(source, '.glb');
    const hashes = importedGlbs.get(key) ?? new Set();
    if (sha256(source) === hash) hashes.add(hash);
    importedGlbs.set(key, hashes);
  }
}
// Vite copies imports to hashed `dist/assets` names rather than `public/assets`.
// Check those runtime GLBs too: they are the governed third-party model path.
const shipped = [
  ...walk('public/assets', ['.glb', '.ktx2', '.png', '.jpg', '.ogg', '.mp3', '.m4a', '.opus', '.wav']),
  ...(existsSync('dist/assets') ? walk('dist/assets', ['.glb', '.ogg', '.mp3', '.m4a', '.opus', '.wav']) : []),
];
// Narration clips are registered at runtime from the published narration
// manifest (src/audio/narrationCatalog.ts), not by a literal registerAsset call.
// That manifest is their declaration: a shipped narrator clip counts as declared
// only when its ID and format match a published entry exactly.
const narrationManifest = 'src/assets/audio/narration/narration-clips.json';
const narrationFiles = new Set(existsSync(narrationManifest)
  ? (JSON.parse(readFileSync(narrationManifest, 'utf8')).clips ?? []).map((clip) => clip.file)
  : []);
const isPublishedNarration = (file) => {
  const m = /^([a-z0-9]+-\d\d)-[^/]+\.(m4a|ogg|wav)$/i.exec(basename(file));
  return Boolean(m && narrationFiles.has(`${m[1]}.${m[2].toLowerCase()}`));
};
let undeclared = 0;
let narrationShipped = 0;
for (const f of shipped) {
  if (f.startsWith('dist/') && (isPublishedNarration(f) || isDeferredPocketAudio(f))) { narrationShipped++; continue; }
  // Declared ids are semantic (e.g. "kit.plinth"), not filenames, so this
  // accepts any declared id whose final segment matches the file's stem.
  const stem = basename(f).replace(/\.[^.]+$/, '');
  const glbImportHashes = f.startsWith('dist/assets/') && f.endsWith('.glb')
    ? importedGlbs.get(stem.replace(/-[A-Za-z0-9_-]{8}$/, '')) : undefined;
  const isDeclared = glbImportHashes
    ? glbImportHashes.has(sha256(f))
    : [...declared].some((id) => (
    id === stem || id.endsWith(`.${stem}`) || id.endsWith(`/${stem}`)
      || stem.startsWith(`${id}-`)
  ));
  if (!isDeclared) { errors.push(`${f}: shipped binary has no matching registerAsset/registerProcedural id`); undeclared++; }
  notes.push(`shipped binary: ${f}${isDeclared ? '' : ' (undeclared)'}`);
}
notes.push(`${declared.size} declared assets, ${shipped.length} shipped binaries (${narrationShipped} published narration clips, declared by ${narrationManifest}), ${undeclared} undeclared`);

process.exit(report('budgets', errors, notes));
