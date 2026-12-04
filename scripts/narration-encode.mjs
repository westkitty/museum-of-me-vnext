#!/usr/bin/env node
// Encodes owner-signed-off narration takes for publication.
//
//   node scripts/narration-encode.mjs --approvals <approvals.json> --clips <dir> [--review <decisions.json>]...
//        --out <new dir> --signed-off-by <who> --signed-off-at <YYYY-MM-DD> [--script <path>]
//
// Every approved take (after review decisions, exact take only) is checked
// against its checksum, evened out to the target loudness with gain and a peak
// limiter, and encoded as mono AAC (.m4a). Each encoded file is checked for
// loudness, true peak and duration. The output folder gets the .m4a files and
// approvals.encoded.json, which binds every encoded file to the approved source
// take it came from. Import that with scripts/import-narration.mjs.
// Nothing is written unless every take encodes and passes. Exit 1 on any problem.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_SCRIPT, mergeApprovals, parseScript, sha256, validateNarrationImport } from './narration-import-lib.mjs';
import { ENCODING, checkEncoded, encodeArgs, encodedApprovals, parseEbur128 } from './narration-encode-lib.mjs';

function parseArgs(argv) {
  const args = { script: DEFAULT_SCRIPT, review: [] };
  const names = ['--approvals', '--clips', '--out', '--script', '--signed-off-by', '--signed-off-at'];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--review' && argv[i + 1]) args.review.push(argv[++i]);
    else if (names.includes(argv[i]) && argv[i + 1]) args[argv[i].slice(2)] = argv[++i];
    else throw new Error(`unknown or incomplete argument: ${argv[i]}`);
  }
  for (const k of ['approvals', 'clips', 'out', 'signed-off-by', 'signed-off-at']) if (!args[k]) throw new Error(`--${k} is required`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args['signed-off-at'])) throw new Error('--signed-off-at must be YYYY-MM-DD');
  return args;
}

function ffmpeg(args) {
  const run = spawnSync('ffmpeg', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (run.error) throw new Error(`ffmpeg is required: ${run.error.message}`);
  return run;
}

function measure(file) {
  const run = ffmpeg(['-hide_banner', '-nostdin', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-']);
  if (run.status !== 0) throw new Error(`could not measure ${file}`);
  const probe = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  return { ...parseEbur128(run.stderr), duration: Number(probe.stdout.trim()) };
}

function pickEncoder() {
  const list = ffmpeg(['-hide_banner', '-encoders']).stdout;
  return /\baac_at\b/.test(list) ? 'aac_at' : 'aac';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const out = resolve(args.out);
  if (existsSync(out)) throw new Error(`${out} already exists; give a new folder`);
  const approvalsText = readFileSync(args.approvals, 'utf8');
  const reviewTexts = args.review.map((p) => readFileSync(p, 'utf8'));
  const merged = mergeApprovals(JSON.parse(approvalsText), reviewTexts.map((t) => JSON.parse(t)));
  for (const s of merged.stale) console.error(`STALE review ${s.id}: ${s.detail} (not applied)`);
  const script = parseScript(readFileSync(args.script, 'utf8'));
  const check = validateNarrationImport({ approvals: merged.approvals, script, clipsDir: args.clips, strict: true });
  const errors = [...merged.errors, ...check.errors];
  for (const e of errors) console.error(`ERROR ${e.code} ${e.id ?? ''}: ${e.detail}`);
  for (const s of check.skipped) console.error(`SKIP  ${s.id}: ${s.reason}`);
  if (errors.length) { process.exitCode = 1; return; }

  const encoder = pickEncoder();
  const work = `${out}.partial`;
  rmSync(work, { recursive: true, force: true });
  mkdirSync(work, { recursive: true, mode: 0o700 });
  const results = [];
  const problems = [];
  for (const take of check.accepted) {
    // Published clips are mono. Downmix once to a temporary mono WAV and measure
    // and encode that same signal, so the loudness gain fits what is published.
    const mono = join(work, `${take.id}.mono.wav`);
    const down = ffmpeg(['-hide_banner', '-nostdin', '-v', 'error', '-y', '-i', take.source, '-ac', '1', '-c:a', 'pcm_s24le', mono]);
    if (down.status !== 0) { problems.push(`${take.id}: downmix failed`); continue; }
    const source = measure(mono);
    const output = join(work, `${take.id}.${ENCODING.container}`);
    const { args: ffArgs, gainDb } = encodeArgs({ input: mono, output, measuredLufs: source.lufs, encoder });
    const run = ffmpeg(ffArgs);
    rmSync(mono);
    if (run.status !== 0) { problems.push(`${take.id}: ffmpeg failed: ${run.stderr.trim().slice(0, 200)}`); continue; }
    const encoded = measure(output);
    problems.push(...checkEncoded({ id: take.id, source, encoded }));
    results.push({
      id: take.id, sha256: sha256(readFileSync(output)), review: take.review,
      sourceFile: take.file, sourceSha256: take.sha256, sourceLufs: source.lufs, gainDb, lufs: encoded.lufs, truePeak: encoded.truePeak,
    });
  }
  if (problems.length) {
    for (const p of problems) console.error(`ERROR encode ${p}`);
    rmSync(work, { recursive: true, force: true });
    process.exitCode = 1;
    return;
  }
  const manifest = encodedApprovals({
    results, encoder,
    signoff: { by: args['signed-off-by'], at: args['signed-off-at'], scope: 'final audio sign-off for publication' },
    derivedFrom: { approvalsSha256: sha256(Buffer.from(approvalsText)), reviewSha256: reviewTexts.map((t) => sha256(Buffer.from(t))) },
  });
  writeFileSync(join(work, 'approvals.encoded.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
  renameSync(work, out);
  const bytes = results.reduce((n, r) => n + readFileSync(join(out, `${r.id}.${ENCODING.container}`)).length, 0);
  console.log(`encoded ${results.length} take(s) with ${encoder}, ${ENCODING.bitrateKbps} kbps mono, ${ENCODING.targetLufs} LUFS: ${(bytes / 1048576).toFixed(2)} MB`);
  console.log(`wrote ${join(out, 'approvals.encoded.json')}`);
}

try { main(); } catch (error) { console.error(`narration-encode: ${error.message}`); process.exitCode = 2; }
