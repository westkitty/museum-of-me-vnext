#!/usr/bin/env node
// Stages already-rendered narration takes into a private folder: one verified
// take per narrator script ID, plus a provisional approval file for the importer.
//
//   node scripts/narration-stage.mjs --stage <new private dir>
//        [--pack <Projector ZIP>]...                       numbers covered by each pack's index
//        [--remote <ssh target> --remote-root <narrator project root>]   Big Mac takes 126–250
//        [--from 126 --to 250] [--script docs/plans/NARRATOR_SCRIPT_250_20261201.md]
//        [--approved-by <name>]
//
// It copies only the selected WAVs and their index files. It never renders,
// re-splits or edits audio, and never edits the script. Keep --stage outside
// the repository and outside iCloud-synced folders.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { audioFormat, sha256 } from './narration-import-lib.mjs';
import {
  STAGING_SCHEMA, isSafeRelativePath, parseScriptEntries, provisionalApprovals, readJson, reconcile, selectBigMacTakes, verifyPackIndex,
} from './narration-stage-lib.mjs';

const SSH_OPTIONS = ['-o', 'BatchMode=yes', '-o', 'StrictHostKeyChecking=yes', '-o', 'ConnectTimeout=20'];

function parseArgs(argv) {
  const args = { packs: [], script: 'docs/plans/NARRATOR_SCRIPT_250_20261201.md', from: 126, to: 250, approvedBy: 'owner (provisional, local preview)' };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (!value) throw new Error(`missing value for ${flag}`);
    if (flag === '--pack') args.packs.push(value);
    else if (flag === '--stage') args.stage = value;
    else if (flag === '--remote') args.remote = value;
    else if (flag === '--remote-root') args.remoteRoot = value;
    else if (flag === '--script') args.script = value;
    else if (flag === '--from') args.from = Number(value);
    else if (flag === '--to') args.to = Number(value);
    else if (flag === '--approved-by') args.approvedBy = value;
    else throw new Error(`unknown argument ${flag}`);
    i++;
  }
  if (!args.stage) throw new Error('--stage is required');
  if (Boolean(args.remote) !== Boolean(args.remoteRoot)) throw new Error('--remote and --remote-root go together');
  if (args.remoteRoot && !/^\/[A-Za-z0-9._/-]+$/.test(args.remoteRoot)) throw new Error('--remote-root must be a plain absolute path');
  if (args.remote && !/^[A-Za-z0-9._@-]+$/.test(args.remote)) throw new Error('--remote must be a plain ssh target');
  return args;
}

const quote = (path) => `'${path}'`;

/** Streams the named files (relative to root) from the remote into `dest`, keeping their paths. */
function fetchRemote(args, relativePaths, dest) {
  for (const path of relativePaths) if (!isSafeRelativePath(path)) throw new Error(`unsafe remote path ${path}`);
  mkdirSync(dest, { recursive: true });
  const archive = execFileSync('ssh', [...SSH_OPTIONS, args.remote, `tar -cf - -C ${quote(args.remoteRoot)} ${relativePaths.map(quote).join(' ')}`], { maxBuffer: 1 << 30 });
  execFileSync('tar', ['-xf', '-', '-C', dest], { input: archive });
}

function remoteHashes(args, relativePaths) {
  const out = execFileSync('ssh', [...SSH_OPTIONS, args.remote, `cd ${quote(args.remoteRoot)} && shasum -a 256 ${relativePaths.map(quote).join(' ')}`], { encoding: 'utf8' });
  const hashes = new Map();
  for (const line of out.trim().split('\n')) {
    const match = /^([0-9a-f]{64}) {2}(.+)$/.exec(line);
    if (match) hashes.set(match[2], match[1]);
  }
  return hashes;
}

function stagePacks(args, stage, script, problems) {
  const takes = [];
  for (const zip of args.packs) {
    const name = basename(zip, '.zip');
    const entries = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).trim().split('\n');
    const unsafe = entries.filter((entry) => !/^[A-Za-z0-9._-]+$/.test(entry) || !/(\.wav|-Index\.json)$/.test(entry));
    if (unsafe.length) { problems.push({ pack: name, problem: `unexpected entries: ${unsafe.join(', ')}` }); continue; }
    const dir = join(stage, 'packs', name);
    mkdirSync(dir, { recursive: true });
    execFileSync('unzip', ['-q', '-n', zip, '-d', dir]);
    const indexName = entries.find((entry) => entry.endsWith('-Index.json'));
    if (!indexName) { problems.push({ pack: name, problem: 'no index' }); continue; }
    const result = verifyPackIndex({ index: readJson(join(dir, indexName)), script, readFile: (file) => readFileSync(join(dir, file)), packName: name });
    for (const take of result.takes) takes.push({ ...take, path: join(dir, take.file) });
    problems.push(...result.problems);
    console.log(`pack ${name}: ${result.takes.length} verified, ${result.problems.length} problem(s)`);
  }
  return takes;
}

function stageBigMac(args, stage, script, problems) {
  if (!args.remote) return [];
  const local = join(stage, 'bigmac');
  fetchRemote(args, ['manifest.json', 'master-split/triage-result.json', 'master-split/final-review-spec.json', 'master-split/qa-renders-by-id'], local);
  const manifest = readJson(join(local, 'manifest.json'));
  const triage = readJson(join(local, 'master-split/triage-result.json'));
  const reviewSpec = readJson(join(local, 'master-split/final-review-spec.json'));
  const scriptById = new Map(script.map((e) => [e.number, e.id]));
  for (const row of manifest) {
    if (scriptById.get(row.number) !== row.id) problems.push({ number: row.number, id: row.id, problem: `Big Mac manifest says ${row.id}, script says ${scriptById.get(row.number)}` });
  }
  const idByNumber = new Map(manifest.map((row) => [row.number, row.id]));
  const rerenderIds = (triage.rerender ?? []).map((n) => idByNumber.get(n)).filter(Boolean);
  fetchRemote(args, rerenderIds.map((id) => `master-split/recovered-renders/${id}.json`), local);
  const qaByNumber = {};
  for (const file of readdirSync(join(local, 'master-split/qa-renders-by-id'))) {
    const row = readJson(join(local, 'master-split/qa-renders-by-id', file));
    qaByNumber[row.number] = row;
  }
  const recoveredById = Object.fromEntries(rerenderIds.map((id) => [id, readJson(join(local, `master-split/recovered-renders/${id}.json`))]));
  const { selections, problems: selectionProblems } = selectBigMacTakes({ manifest, triage, reviewSpec, qaByNumber, recoveredById, from: args.from, to: args.to });
  problems.push(...selectionProblems);

  const remotePaths = selections.map((s) => `master-split/${s.path}`);
  const sourceHashes = remoteHashes(args, remotePaths);
  fetchRemote(args, remotePaths, local);
  const takes = [];
  for (const selection of selections) {
    const remotePath = `master-split/${selection.path}`;
    const where = `Big Mac #${selection.number} ${selection.id}`;
    const source = sourceHashes.get(remotePath);
    if (!source) { problems.push({ number: selection.number, id: selection.id, problem: `${where}: ${selection.path} not found on Big Mac` }); continue; }
    if (selection.expectedSha256 && source !== selection.expectedSha256) { problems.push({ number: selection.number, id: selection.id, problem: `${where}: source is ${source}, its record says ${selection.expectedSha256}` }); continue; }
    const path = join(local, remotePath);
    const bytes = existsSync(path) ? readFileSync(path) : null;
    if (!bytes) { problems.push({ number: selection.number, id: selection.id, problem: `${where}: copy missing` }); continue; }
    const copy = sha256(bytes);
    if (copy !== source) { problems.push({ number: selection.number, id: selection.id, problem: `${where}: copy ${copy} differs from source ${source}` }); continue; }
    if (audioFormat(bytes) !== 'wav') { problems.push({ number: selection.number, id: selection.id, problem: `${where}: not a WAV` }); continue; }
    takes.push({ number: selection.number, id: selection.id, file: `${selection.id}.wav`, sha256: copy, bytes: bytes.length, path, source: `bigmac:${remotePath}`, origin: selection.origin, reviewFlag: selection.reviewFlag, note: null });
  }
  console.log(`Big Mac ${args.from}–${args.to}: ${selections.length} selected, ${takes.length} verified`);
  return takes;
}

function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (error) { console.error(`narration-stage: ${error.message}`); return 2; }
  const stage = resolve(args.stage);
  if (existsSync(stage) && readdirSync(stage).length) { console.error(`narration-stage: ${stage} is not empty; choose a new folder`); return 2; }
  const repo = resolve('.');
  if (stage === repo || stage.startsWith(`${repo}/`)) { console.error('narration-stage: --stage must be outside the repository'); return 2; }
  mkdirSync(stage, { recursive: true });

  const script = parseScriptEntries(readFileSync(args.script, 'utf8'));
  const problems = [];
  const candidates = [...stagePacks(args, stage, script, problems), ...stageBigMac(args, stage, script, problems)];

  // One take per script ID: the first verified one wins; a second is reported, never silently swapped.
  const takes = [];
  const seen = new Map();
  for (const take of candidates.sort((a, b) => a.number - b.number)) {
    if (seen.has(take.id)) { problems.push({ number: take.number, id: take.id, problem: `second take from ${take.source} ignored; kept ${seen.get(take.id)}` }); continue; }
    seen.set(take.id, take.source);
    takes.push(take);
  }
  const takesDir = join(stage, 'takes');
  mkdirSync(takesDir, { recursive: true });
  for (const take of takes) copyFileSync(take.path, join(takesDir, take.file));

  const { absent, unknown, duplicates } = reconcile(script, takes);
  const flagged = takes.filter((t) => t.reviewFlag);
  const index = {
    schema: STAGING_SCHEMA,
    stagedAt: new Date().toISOString(),
    scriptEntries: script.length,
    verifiedTakes: takes.length,
    flaggedTakes: flagged.length,
    takes: takes.map(({ number, id, file, sha256: sum, bytes, source, origin, reviewFlag, note }) => ({ number, id, file, sha256: sum, bytes, source, origin, reviewFlag, note })),
    absent,
    unknown,
    duplicates,
    problems,
  };
  writeFileSync(join(stage, 'staging-index.json'), `${JSON.stringify(index, null, 2)}\n`);
  writeFileSync(join(stage, 'review-flags.json'), `${JSON.stringify({ schema: 'museum-narration-review-flags/1', takes: flagged.map(({ number, id, sha256: sum, reviewFlag, source }) => ({ number, id, sha256: sum, ...reviewFlag, source })) }, null, 2)}\n`);
  const approvals = provisionalApprovals(takes, { approvedBy: args.approvedBy, approvedAt: new Date().toISOString().slice(0, 10), scope: 'local preview only; not final audio sign-off or permission to publish' });
  writeFileSync(join(stage, 'approvals.provisional.json'), `${JSON.stringify(approvals, null, 2)}\n`);

  console.log(`verified ${takes.length} of ${script.length} script IDs; flagged ${flagged.length}; absent ${absent.length}; problems ${problems.length}`);
  for (const problem of problems) console.log(`PROBLEM ${JSON.stringify(problem)}`);
  for (const missing of absent) console.log(`ABSENT  #${missing.number} ${missing.id}`);
  return 0;
}

process.exitCode = main();
