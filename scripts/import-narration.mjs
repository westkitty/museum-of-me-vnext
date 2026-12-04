#!/usr/bin/env node
// Imports owner-approved narration clips into a local output folder.
//
//   node scripts/import-narration.mjs --approvals <approvals.json> --clips <dir> --out <dir>
//        [--script docs/plans/NARRATOR_SCRIPT_250_20261201.md] [--strict] [--dry-run]
//
// See docs/plans/NARRATION_IMPORTER.md. Exit 0: imported (warnings, if any,
// are listed). Exit 1: validation errors, nothing written. Exit 2: bad usage.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DEFAULT_SCRIPT, OUTPUT_SCHEMA, parseScript, sha256, validateNarrationImport } from './narration-import-lib.mjs';

function parseArgs(argv) {
  const args = { script: DEFAULT_SCRIPT, strict: false, dryRun: false };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    if (flag === '--strict') args.strict = true;
    else if (flag === '--dry-run') args.dryRun = true;
    else if (['--approvals', '--clips', '--out', '--script'].includes(flag) && argv[i + 1]) args[flag.slice(2)] = argv[++i];
    else throw new Error(`unknown or incomplete argument: ${flag}`);
  }
  if (!args.approvals || !args.clips || (!args.out && !args.dryRun)) throw new Error('--approvals, --clips and --out (or --dry-run) are required');
  return args;
}

function main() {
  let args;
  try { args = parseArgs(process.argv.slice(2)); } catch (error) {
    console.error(`import-narration: ${error.message}`);
    return 2;
  }
  const approvalsText = readFileSync(args.approvals, 'utf8');
  let approvals;
  try { approvals = JSON.parse(approvalsText); } catch (error) {
    console.error(`import-narration: approvals file is not JSON: ${error.message}`);
    return 1;
  }
  const script = parseScript(readFileSync(args.script, 'utf8'));
  const result = validateNarrationImport({ approvals, script, clipsDir: args.clips, strict: args.strict });

  for (const { code, id, detail } of result.errors) console.error(`ERROR ${code}${id ? ` ${id}` : ''}: ${detail}`);
  for (const { code, id, detail } of result.warnings) console.warn(`WARN  ${code} ${id}: ${detail} (left out)`);
  for (const { id, reason } of result.skipped) console.log(`SKIP  ${id}: ${reason}`);
  console.log(`accepted ${result.accepted.length}, skipped ${result.skipped.length}, warnings ${result.warnings.length}, errors ${result.errors.length}`);
  if (result.errors.length) { console.error('import-narration: nothing written'); return 1; }
  if (args.dryRun) return 0;

  const out = resolve(args.out);
  mkdirSync(out, { recursive: true });
  for (const clip of result.accepted) copyFileSync(clip.source, join(out, clip.file));
  const manifest = {
    schema: OUTPUT_SCHEMA,
    approvalsSha256: sha256(Buffer.from(approvalsText)),
    clips: result.accepted.map(({ id, file, sha256: sum, bytes, caption }) => ({ id, file, sha256: sum, bytes, caption })),
  };
  writeFileSync(join(out, 'narration-clips.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wrote ${result.accepted.length} clip(s) and narration-clips.json to ${out}`);
  return 0;
}

process.exitCode = main();
