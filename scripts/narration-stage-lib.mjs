// Narration staging: pure selection and verification rules (no I/O beyond reads).
//
// Staging turns already-rendered narration packs into one verified take per
// narrator script ID, in a private folder outside the repository. It never
// renders, re-splits or edits audio, and never edits the narrator script.
import { readFileSync } from 'node:fs';
import { audioFormat, sha256 } from './narration-import-lib.mjs';

export const STAGING_SCHEMA = 'museum-narration-staging/1';
const SCRIPT_ENTRY = /^(\d+)\. `([a-z0-9-]+)` · .+ — "(.+)"$/;
const SAFE_RELATIVE = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;

/** Numbered narrator script entries: [{ number, id, text }]. */
export function parseScriptEntries(markdown) {
  const entries = [];
  for (const raw of markdown.split('\n')) {
    const match = SCRIPT_ENTRY.exec(raw.trim());
    if (match) entries.push({ number: Number(match[1]), id: match[2], text: match[3] });
  }
  return entries;
}

/** A relative path with no `..`, no absolute root and no shell-special characters. */
export function isSafeRelativePath(path) {
  return typeof path === 'string' && SAFE_RELATIVE.test(path) && !path.split('/').includes('..');
}

/**
 * Checks one Projector pack index against the script. `readFile(name)` reads a
 * file from the unpacked pack. Returns { takes, problems } where each take is
 * { number, id, file, sha256, bytes, source } and problems name what was left out.
 */
export function verifyPackIndex({ index, script, readFile, packName }) {
  const byNumber = new Map(script.map((entry) => [entry.number, entry]));
  const takes = [];
  const problems = [];
  const items = Array.isArray(index?.items) ? index.items : [];
  if (!items.length) problems.push({ pack: packName, problem: 'index has no items' });
  for (const item of items) {
    const where = `${packName} #${item?.number}`;
    const entry = byNumber.get(item?.number);
    if (!entry) { problems.push({ pack: packName, number: item?.number, id: item?.id, problem: `${where}: number not in script` }); continue; }
    if (item.id !== entry.id) { problems.push({ pack: packName, number: item.number, id: item.id, problem: `${where}: index says ${item.id}, script says ${entry.id}` }); continue; }
    const file = `${item.id}.wav`;
    let bytes;
    try { bytes = readFile(file); } catch { problems.push({ pack: packName, number: item.number, id: item.id, problem: `${where}: ${file} missing from pack` }); continue; }
    const actual = sha256(bytes);
    if (actual !== item.sha256) { problems.push({ pack: packName, number: item.number, id: item.id, problem: `${where}: ${file} is ${actual}, index says ${item.sha256}` }); continue; }
    if (audioFormat(bytes) !== 'wav') { problems.push({ pack: packName, number: item.number, id: item.id, problem: `${where}: ${file} is not a WAV` }); continue; }
    const note = item.text !== undefined && item.text !== entry.text ? 'index caption differs from script' : null;
    takes.push({ number: item.number, id: item.id, file, sha256: actual, bytes: bytes.length, source: `${packName}/${file}`, origin: 'projector-pack', reviewFlag: null, note });
  }
  return { takes, problems };
}

/**
 * Selects one Big Mac take per number in [from, to] from the narrator project's
 * own triage files. Paths are relative to master-split/. Returns { selections,
 * problems }; each selection is { number, id, path, origin, reviewFlag,
 * expectedSha256? }. Reference rows in the review spec are never clips.
 */
export function selectBigMacTakes({ manifest, triage, reviewSpec, qaByNumber, recoveredById, from = 126, to = 250 }) {
  const idByNumber = new Map(manifest.map((row) => [row.number, row.id]));
  const selections = [];
  const problems = [];
  const claimed = new Map();
  const take = (number, selection) => {
    if (number < from || number > to) return;
    const id = idByNumber.get(number);
    if (!id) { problems.push({ number, problem: 'number not in manifest' }); return; }
    if (claimed.has(number)) { problems.push({ number, id, problem: `selected by both ${claimed.get(number)} and ${selection.origin}` }); return; }
    if (!isSafeRelativePath(selection.path)) { problems.push({ number, id, problem: `unsafe path ${JSON.stringify(selection.path)}` }); return; }
    claimed.set(number, selection.origin);
    selections.push({ number, id, ...selection });
  };

  for (const [key, row] of Object.entries(triage.usable ?? {})) {
    const number = Number(key);
    if (row?.id && row.id !== idByNumber.get(number)) { problems.push({ number, id: row.id, problem: `usable row says ${row.id}, manifest says ${idByNumber.get(number)}` }); continue; }
    take(number, { path: row?.path, origin: 'bigmac-split', reviewFlag: null });
  }
  for (const row of reviewSpec ?? []) {
    if (row?.reference) continue;
    take(row.number, { path: row.path, origin: 'bigmac-split', reviewFlag: { queue: 'flagged-split', reason: row.reason ?? null } });
  }
  for (const number of triage.rerender ?? []) {
    const id = idByNumber.get(number);
    const recovered = id ? recoveredById[id] : undefined;
    const qa = qaByNumber[number];
    if (!recovered || recovered.state !== 'complete' || !/^[0-9a-f]{64}$/.test(recovered.sha256 ?? '')) {
      problems.push({ number, id, problem: 'no complete recovered render record with a sha256' });
      continue;
    }
    if (!qa || qa.id !== id) { problems.push({ number, id, problem: 'no matching QA record' }); continue; }
    take(number, {
      path: `recovered-renders/${id}.wav`,
      origin: 'bigmac-replacement',
      expectedSha256: recovered.sha256,
      reviewFlag: qa.flag === true ? { queue: 'replacement-needs-listening', reason: 'Replacement render; automated checks flagged it for listening.' } : null,
    });
  }
  for (const shortlisted of triage.shortlist ?? []) {
    if (shortlisted >= from && shortlisted <= to && !claimed.has(shortlisted)) {
      problems.push({ number: shortlisted, id: idByNumber.get(shortlisted), problem: 'shortlisted but absent from the review spec' });
    }
  }
  selections.sort((a, b) => a.number - b.number);
  return { selections, problems };
}

/** Script IDs with no verified take, and take IDs the script does not know. */
export function reconcile(script, takes) {
  const have = new Map(takes.map((t) => [t.id, t]));
  const known = new Set(script.map((e) => e.id));
  return {
    absent: script.filter((e) => !have.has(e.id)).map((e) => ({ number: e.number, id: e.id })),
    unknown: takes.filter((t) => !known.has(t.id)).map((t) => t.id),
    duplicates: takes.length - have.size,
  };
}

/**
 * Importer approval file marking every verified take provisionally approved
 * for local preview, bound to its exact checksum. Review flags travel along
 * but stay separate from the decision.
 */
export function provisionalApprovals(takes, { approvedBy, approvedAt, scope }) {
  return {
    schema: 'museum-narration-approvals/1',
    approvedBy,
    approvedAt,
    scope,
    provisional: true,
    clips: takes.map((t) => ({
      id: t.id,
      file: `${t.id}.wav`,
      sha256: t.sha256,
      decision: 'approved',
      provisional: true,
      reviewFlag: t.reviewFlag ?? null,
      source: t.source,
    })),
  };
}

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}
