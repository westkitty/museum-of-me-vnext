#!/usr/bin/env node
// Imports owner-approved narration clips into a local output folder.
//
//   node scripts/import-narration.mjs --approvals <approvals.json> --clips <dir> --out <dir>
//        [--review <review-decisions.json>]... [--script docs/plans/NARRATOR_SCRIPT_250_20261201.md]
//        [--strict] [--dry-run]
//
// Review files (same format, written by scripts/narration-review.mjs) override
// the approval file for the exact take only (same ID and sha256).
//
// The output folder belongs to the importer: each run leaves exactly the
// accepted clips plus narration-clips.json there. Clip files named for a script
// ID that this run did not accept are removed, so no stale take survives a
// re-import. Identical files already in place are not copied again.
//
// See docs/plans/NARRATION_IMPORTER.md. Exit 0: imported (warnings, if any,
// are listed). Exit 1: validation errors, nothing written. Exit 2: bad usage.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { ACTIVE_WORLDS_FILE, DEFAULT_SCRIPT, OUTPUT_SCHEMA, PUBLISHED_DIR, dormantWorldLines, mergeApprovals, parseScript, sha256, validateNarrationImport } from './narration-import-lib.mjs';

const AUDIO_EXTENSIONS = new Set(['.wav', '.ogg', '.m4a']);

function parseArgs(argv) {
  const args = { script: DEFAULT_SCRIPT, strict: false, dryRun: false, review: [] };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--strict') args.strict = true;
    else if (flag === '--dry-run') args.dryRun = true;
    else if (flag === '--review' && argv[i + 1]) args.review.push(argv[++i]);
    else if (['--approvals', '--clips', '--out', '--script'].includes(flag) && argv[i + 1]) args[flag.slice(2)] = argv[++i];
    else throw new Error(`unknown or incomplete argument: ${flag}`);
  }
  if (!args.approvals || !args.clips || (!args.out && !args.dryRun)) throw new Error('--approvals, --clips and --out (or --dry-run) are required');
  return args;
}

function readJsonFile(path) {
  const text = readFileSync(path, 'utf8');
  return { text, json: JSON.parse(text) };
}

function sameFile(path, expected) {
  return existsSync(path) && statSync(path).isFile() && sha256(readFileSync(path)) === expected;
}

function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (error) {
    console.error(`import-narration: ${error.message}`);
    return 2;
  }
  let base;
  let reviews;
  try {
    base = readJsonFile(args.approvals);
    reviews = args.review.map(readJsonFile);
  } catch (error) {
    console.error(`import-narration: approval or review file is not readable JSON: ${error.message}`);
    return 1;
  }
  const merged = mergeApprovals(base.json, reviews.map((r) => r.json));
  for (const { code, id, detail } of merged.errors) console.error(`ERROR ${code}${id ? ` ${id}` : ''}: ${detail}`);
  if (merged.errors.length) { console.error('import-narration: nothing written'); return 1; }
  for (const { id, detail } of merged.stale) console.warn(`STALE review ${id}: ${detail} (not applied)`);
  if (args.review.length) console.log(`review decisions applied to ${merged.applied} exact take(s)`);

  const script = parseScript(readFileSync(args.script, 'utf8'));
  const result = validateNarrationImport({ approvals: merged.approvals, script, clipsDir: args.clips, strict: args.strict });

  for (const { code, id, detail } of result.errors) console.error(`ERROR ${code}${id ? ` ${id}` : ''}: ${detail}`);
  for (const { code, id, detail } of result.warnings) console.warn(`WARN  ${code} ${id}: ${detail} (left out)`);
  for (const { id, reason } of result.skipped) console.log(`SKIP  ${id}: ${reason}`);
  // The published folder ships: hold back lines for pocket worlds that are not active.
  if (args.out && resolve(args.out) === resolve(PUBLISHED_DIR)) {
    const active = JSON.parse(readFileSync(ACTIVE_WORLDS_FILE, 'utf8'));
    const held = new Set(dormantWorldLines(result.accepted.map((c) => c.id), Array.isArray(active) ? active : []));
    for (const id of held) console.log(`HOLD  ${id}: pocket world W${id.slice(1, 3)} is not active; not published`);
    result.accepted = result.accepted.filter((c) => !held.has(c.id));
  }
  const flagged = result.accepted.filter((c) => c.reviewFlag && !c.review).length;
  console.log(`accepted ${result.accepted.length} (provisional ${result.accepted.filter((c) => c.provisional).length}, still flagged for review ${flagged}), skipped ${result.skipped.length}, warnings ${result.warnings.length}, errors ${result.errors.length}`);
  if (result.errors.length) { console.error('import-narration: nothing written'); return 1; }
  if (args.dryRun) return 0;

  const out = resolve(args.out);
  mkdirSync(out, { recursive: true });
  const keep = new Set(result.accepted.map((c) => c.file));
  let removed = 0;
  for (const name of readdirSync(out)) {
    const ext = extname(name).toLowerCase();
    if (AUDIO_EXTENSIONS.has(ext) && script.has(name.slice(0, -ext.length)) && !keep.has(name)) {
      rmSync(join(out, name));
      removed++;
    }
  }
  let copied = 0;
  for (const clip of result.accepted) {
    const target = join(out, clip.file);
    if (sameFile(target, clip.sha256)) continue;
    copyFileSync(clip.source, target);
    copied++;
  }
  const manifest = {
    schema: OUTPUT_SCHEMA,
    approvalsSha256: sha256(Buffer.from(base.text)),
    reviewSha256: reviews.map((r) => sha256(Buffer.from(r.text))),
    clips: result.accepted.map(({ id, file, sha256: sum, bytes, caption, provisional, reviewFlag, review }) => ({
      id, file, sha256: sum, bytes, caption, provisional, reviewFlag, review,
    })),
  };
  writeFileSync(join(out, 'narration-clips.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote narration-clips.json with ${result.accepted.length} clip(s) to ${out} (copied ${copied}, unchanged ${result.accepted.length - copied}, removed ${removed} stale)`);
  return 0;
}

process.exitCode = main();
