import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './narration-import-lib.mjs';
import { ENCODING, checkEncoded, encodeArgs, encodedApprovals, parseEbur128 } from './narration-encode-lib.mjs';

// Synthetic tones only. The script file is the real one (IDs and captions).
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const hasFfmpeg = spawnSync('ffmpeg', ['-version']).status === 0;

function toneWav(hz, seconds, amplitude, channels = 1) {
  const rate = 24000, n = Math.round(rate * seconds), data = Buffer.alloc(n * 2 * channels);
  for (let i = 0; i < n; i++) for (let c = 0; c < channels; c++) data.writeInt16LE(Math.round(amplitude * 32767 * Math.sin((2 * Math.PI * hz * i) / rate)), (i * channels + c) * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'latin1'); h.writeUInt32LE(36 + data.length, 4); h.write('WAVEfmt ', 8, 'latin1');
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2 * channels, 28);
  h.writeUInt16LE(2 * channels, 32); h.writeUInt16LE(16, 34); h.write('data', 36, 'latin1'); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

test('encode rules: gain to the target, gentle limiter, mono AAC; checks and sign-off binding', () => {
  const { gainDb, args } = encodeArgs({ input: 'in.wav', output: 'out.m4a', measuredLufs: -22.75, encoder: 'aac' });
  assert.equal(gainDb, 4.75);
  const filter = args[args.indexOf('-af') + 1];
  assert.match(filter, /^volume=4\.75dB,alimiter=limit=0\.7499:.*,aresample=24000$/);
  assert.deepEqual([args[args.indexOf('-ac') + 1], args[args.indexOf('-c:a') + 1], args[args.indexOf('-b:a') + 1]], ['1', 'aac', '24k']);
  assert.throws(() => encodeArgs({ input: 'x', output: 'y', measuredLufs: NaN }), /no loudness/);

  const summary = 'blah\n  Summary:\n\n  Integrated loudness:\n    I:         -18.1 LUFS\n\n  True peak:\n    Peak:       -2.4 dBFS\n';
  assert.deepEqual(parseEbur128(summary), { lufs: -18.1, truePeak: -2.4 });

  const source = { duration: 6.0 };
  assert.deepEqual(checkEncoded({ id: 'a', source, encoded: { lufs: -18.4, truePeak: -1.6, duration: 6.02 } }), []);
  assert.equal(checkEncoded({ id: 'a', source, encoded: { lufs: -20, truePeak: -0.5, duration: 6.5 } }).length, 3);

  assert.throws(() => encodedApprovals({ results: [], signoff: {} }), /sign-off/);
  const m = encodedApprovals({ results: [{ id: 'arr-01', sha256: 'e'.repeat(64), sourceFile: 'arr-01.wav', sourceSha256: 's'.repeat(64) }], signoff: { by: 'owner', at: '2026-12-04' }, derivedFrom: {}, encoder: 'aac' });
  assert.deepEqual(m.clips[0], { ...m.clips[0], file: 'arr-01.m4a', decision: 'approved', provisional: false, source: { file: 'arr-01.wav', sha256: 's'.repeat(64) } });
});

test('encode CLI: signed-off takes become checked m4a files the importer accepts', { skip: !hasFfmpeg && 'ffmpeg not installed' }, (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'museum-narration-encode-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clips = join(dir, 'takes');
  mkdirSync(clips);
  // One quiet mono take, one loud stereo take (published mono, so measured as mono).
  const takes = { 'arr-01': toneWav(220, 2.5, 0.05), 'arr-02': toneWav(330, 3, 0.5, 2) };
  for (const [id, b] of Object.entries(takes)) writeFileSync(join(clips, `${id}.wav`), b);
  const approvals = { schema: 'museum-narration-approvals/1', clips: [
    { id: 'arr-01', file: 'arr-01.wav', sha256: sha256(takes['arr-01']), decision: 'approved', provisional: true },
    { id: 'arr-02', file: 'arr-02.wav', sha256: sha256(takes['arr-02']), decision: 'uncertain' },
  ] };
  const review = { schema: 'museum-narration-approvals/1', clips: [{ id: 'arr-02', sha256: sha256(takes['arr-02']), decision: 'approved', verdict: 'acceptable' }] };
  writeFileSync(join(dir, 'approvals.json'), JSON.stringify(approvals));
  writeFileSync(join(dir, 'review.json'), JSON.stringify(review));
  const out = join(dir, 'encoded');
  const run = spawnSync(process.execPath, [join(repoRoot, 'scripts/narration-encode.mjs'), '--approvals', join(dir, 'approvals.json'), '--clips', clips,
    '--review', join(dir, 'review.json'), '--out', out, '--signed-off-by', 'test owner', '--signed-off-at', '2026-12-04'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  const manifest = JSON.parse(readFileSync(join(out, 'approvals.encoded.json'), 'utf8'));
  assert.deepEqual(manifest.clips.map((c) => [c.id, c.file, c.provisional, c.source.sha256]), [
    ['arr-01', 'arr-01.m4a', false, sha256(takes['arr-01'])], ['arr-02', 'arr-02.m4a', false, sha256(takes['arr-02'])]]);
  for (const c of manifest.clips) {
    assert.ok(Math.abs(c.loudness.lufs - ENCODING.targetLufs) <= 1, `${c.id} ${c.loudness.lufs}`);
    assert.ok(c.loudness.truePeak <= ENCODING.maxTruePeakDbtp, `${c.id} ${c.loudness.truePeak}`);
  }
  assert.deepEqual(readdirSync(out).sort(), ['approvals.encoded.json', 'arr-01.m4a', 'arr-02.m4a']);

  const again = spawnSync(process.execPath, [join(repoRoot, 'scripts/narration-encode.mjs'), '--approvals', join(dir, 'approvals.json'), '--clips', clips,
    '--out', out, '--signed-off-by', 'o', '--signed-off-at', '2026-12-04'], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(again.status, 2); // never overwrites an earlier batch
  const imported = spawnSync(process.execPath, [join(repoRoot, 'scripts/import-narration.mjs'), '--approvals', join(out, 'approvals.encoded.json'), '--clips', out, '--out', join(dir, 'published')], { cwd: repoRoot, encoding: 'utf8' });
  assert.equal(imported.status, 0, imported.stderr);
  assert.match(imported.stdout, /accepted 2 \(provisional 0/);
});
