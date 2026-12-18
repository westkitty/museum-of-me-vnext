// Narration clip importer: validation core (no file writes here).
//
// Only clips the owner has explicitly marked `"decision": "approved"` in an
// approval manifest are imported. A rendered clip, a zip, an index file or a
// passing machine check is never treated as approval. IDs and captions come
// from the narrator script; this importer never edits the script, guesses an
// ID or renders audio.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, isAbsolute, normalize, resolve, sep } from 'node:path';

export const APPROVALS_SCHEMA = 'museum-narration-approvals/1';
export const OUTPUT_SCHEMA = 'museum-narration-clips/1';
export const DEFAULT_SCRIPT = 'docs/plans/NARRATOR_SCRIPT_250_20261201.md';
const DECISIONS = new Set(['approved', 'flagged', 'uncertain', 'rejected']);
const SCRIPT_LINE = /^\d+\. `([a-z0-9-]+)` · .+ — "(.+)"$/;

/** Script ID -> caption, from lines like: 1. `arr-01` · trigger — "Line." */
export function parseScript(markdown) {
  const lines = new Map();
  for (const raw of markdown.split('\n')) {
    const match = SCRIPT_LINE.exec(raw.trim());
    if (!match) continue;
    if (lines.has(match[1])) throw new Error(`narrator script repeats ID ${match[1]}`);
    lines.set(match[1], match[2]);
  }
  return lines;
}

/** Which container the bytes are, by magic number; null when unsupported. */
export function audioFormat(bytes) {
  const ascii = (start, end) => bytes.subarray(start, end).toString('latin1');
  if (bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return 'wav';
  if (bytes.length >= 4 && ascii(0, 4) === 'OggS') return 'ogg';
  if (bytes.length >= 8 && ascii(4, 8) === 'ftyp') return 'm4a';
  return null;
}

/** The published narration folder: only active pocket worlds' lines may go there. */
export const PUBLISHED_DIR = 'src/assets/audio/narration';
export const ACTIVE_WORLDS_FILE = 'src/world/pocket/activeWorlds.json';

/**
 * Narration lines for pocket worlds that are not active (IDs like `w01-02` for
 * world W01). A dormant world's material must not ship, so these lines are held
 * back from the published folder until their world is activated.
 */
export function dormantWorldLines(ids, activeWorlds) {
  const active = new Set(activeWorlds);
  return ids.filter((id) => {
    const m = /^w(\d\d)-\d\d$/.exec(id);
    return Boolean(m && !active.has(`W${m[1]}`));
  });
}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Checks an approval manifest against the script and the clip folder.
 *
 * Returns { errors, warnings, skipped, accepted }. Any error means nothing may
 * be imported. A missing file for an approved clip is a warning (that clip is
 * left out, so a visitor never meets a reference to a file that is not there)
 * unless `strict` is set, when it is an error.
 */
export function validateNarrationImport({ approvals, script, clipsDir, strict = false }) {
  const errors = [];
  const warnings = [];
  const skipped = [];
  const accepted = [];
  const fail = (code, id, detail) => errors.push({ code, id, detail });

  if (!approvals || typeof approvals !== 'object' || approvals.schema !== APPROVALS_SCHEMA || !Array.isArray(approvals.clips)) {
    fail('bad-manifest', null, `expected { schema: "${APPROVALS_SCHEMA}", clips: [...] }`);
    return { errors, warnings, skipped, accepted };
  }

  const seenIds = new Set();
  const seenAudio = new Map();
  const root = resolve(clipsDir);

  for (const [index, entry] of approvals.clips.entries()) {
    const id = typeof entry?.id === 'string' ? entry.id : null;
    if (!id) { fail('bad-entry', null, `clips[${index}] has no string id`); continue; }
    if (seenIds.has(id)) { fail('duplicate-id', id, `clips[${index}] repeats ${id}`); continue; }
    seenIds.add(id);
    if (!script.has(id)) { fail('unknown-id', id, 'not a narrator script ID'); continue; }

    const decision = DECISIONS.has(entry.decision) ? entry.decision : 'uncertain';
    if (decision !== 'approved') { skipped.push({ id, reason: entry.decision ? decision : 'no decision recorded' }); continue; }

    const file = typeof entry.file === 'string' ? entry.file : '';
    const full = resolve(root, file);
    if (!file || isAbsolute(file) || normalize(file).startsWith('..') || !(full === root || full.startsWith(root + sep))) {
      fail('bad-path', id, `file must be a relative path inside the clip folder: ${JSON.stringify(entry.file)}`);
      continue;
    }
    if (basename(file, extname(file)) !== id) { fail('id-file-mismatch', id, `file ${file} is not named for ${id}`); continue; }
    if (typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
      fail('bad-checksum', id, 'approved entry needs the 64-hex sha256 of the approved file');
      continue;
    }
    if (!existsSync(full) || !statSync(full).isFile()) {
      (strict ? fail : (code, clip, detail) => warnings.push({ code, id: clip, detail }))('missing-file', id, `${file} not found`);
      continue;
    }
    const bytes = readFileSync(full);
    const actual = sha256(bytes);
    if (actual !== entry.sha256) { fail('bad-checksum', id, `${file} is ${actual}, approved ${entry.sha256}`); continue; }
    const format = audioFormat(bytes);
    if (!format || `.${format}` !== extname(file).toLowerCase()) { fail('bad-format', id, `${file} is not a ${extname(file) || 'known'} audio file`); continue; }
    const sameAudio = seenAudio.get(actual);
    if (sameAudio) { fail('duplicate-audio', id, `${file} is the same audio as ${sameAudio}`); continue; }
    seenAudio.set(actual, id);
    accepted.push({
      id, source: full, file: `${id}.${format}`, sha256: actual, bytes: bytes.length, caption: script.get(id),
      provisional: entry.provisional === true,
      reviewFlag: entry.reviewFlag ?? null,
      review: entry.review ?? null,
    });
  }
  return { errors, warnings, skipped, accepted };
}

/**
 * Applies later review files on top of a base approval file. A review decision
 * overrides the base only for the exact take: same ID and same sha256. A
 * decision about a different take of that ID is stale and is reported, never
 * applied. Returns { approvals, errors, stale, applied }.
 */
export function mergeApprovals(base, reviews) {
  const errors = [];
  const stale = [];
  let applied = 0;
  if (!base || base.schema !== APPROVALS_SCHEMA || !Array.isArray(base.clips)) {
    return { approvals: base, errors: [{ code: 'bad-manifest', id: null, detail: 'base approval file' }], stale, applied };
  }
  const clips = base.clips.map((clip) => ({ ...clip }));
  const byId = new Map();
  for (const clip of clips) if (typeof clip?.id === 'string' && !byId.has(clip.id)) byId.set(clip.id, clip);
  for (const [n, review] of reviews.entries()) {
    if (!review || review.schema !== APPROVALS_SCHEMA || !Array.isArray(review.clips)) {
      errors.push({ code: 'bad-manifest', id: null, detail: `review file ${n + 1}` });
      continue;
    }
    const seen = new Set();
    for (const decision of review.clips) {
      if (seen.has(decision?.id)) { errors.push({ code: 'duplicate-id', id: decision?.id, detail: `review file ${n + 1} repeats it` }); continue; }
      seen.add(decision?.id);
      const target = byId.get(decision?.id);
      if (!target) { stale.push({ id: decision?.id, detail: 'no such take in the base file' }); continue; }
      if (decision.sha256 !== target.sha256) { stale.push({ id: decision.id, detail: `review is for take ${decision.sha256}, current take is ${target.sha256}` }); continue; }
      target.decision = decision.decision;
      target.provisional = false;
      target.review = { decision: decision.decision, reviewedAt: decision.reviewedAt ?? null, note: decision.note ?? null };
      applied++;
    }
  }
  return { approvals: { ...base, clips }, errors, stale, applied };
}
