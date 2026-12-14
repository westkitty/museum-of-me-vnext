import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  APPROVALS_SCHEMA, DEFAULT_SCRIPT, audioFormat, dormantWorldLines, parseScript, sha256, validateNarrationImport,
} from './narration-import-lib.mjs';

// Every clip here is a synthetic sine tone; no real narration is read.
const cli = fileURLToPath(new URL('./import-narration.mjs', import.meta.url));
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const script = parseScript(readFileSync(join(repoRoot, DEFAULT_SCRIPT), 'utf8'));

/** A short mono 16-bit PCM WAV tone; `hz` varies the bytes so checksums differ. */
function syntheticWav(hz, seconds = 0.05, rate = 8000) {
  const samples = Math.round(seconds * rate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 8000), i * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1'); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8, 'latin1');
  header.write('fmt ', 12, 'latin1'); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1'); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'museum-narration-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clips = join(dir, 'clips');
  const write = (name, bytes) => { writeFileSync(join(clips, name), bytes); return sha256(bytes); };
  mkdirSync(clips);
  return { dir, clips, write };
}

const approved = (id, file, sum) => ({ id, file, sha256: sum, decision: 'approved' });
const manifest = (clips) => ({ schema: APPROVALS_SCHEMA, approvedBy: 'test owner', clips });
const codes = (list) => list.map((item) => `${item.code}:${item.id}`);

test('reads all 250 script IDs and captions without changing the script', () => {
  assert.equal(script.size, 250);
  assert.equal(script.get('arr-01'), 'Good evening, and welcome to the Museum of Me. You have arrived on time. Everyone does.');
  assert.ok(script.has('ctl-10'));
});

test('imports only clips explicitly marked approved, with captions from the script', (t) => {
  const { clips, write } = fixture(t);
  const a = write('arr-01.wav', syntheticWav(220));
  write('arr-02.wav', syntheticWav(330));
  write('arr-03.wav', syntheticWav(440));
  const result = validateNarrationImport({
    approvals: manifest([
      approved('arr-01', 'arr-01.wav', a),
      { id: 'arr-02', file: 'arr-02.wav', sha256: sha256(syntheticWav(330)), decision: 'flagged' },
      { id: 'arr-03', file: 'arr-03.wav', sha256: sha256(syntheticWav(440)) },
    ]),
    script,
    clipsDir: clips,
  });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.accepted.map((c) => [c.id, c.file, c.caption]), [['arr-01', 'arr-01.wav', script.get('arr-01')]]);
  assert.deepEqual(result.skipped, [{ id: 'arr-02', reason: 'flagged' }, { id: 'arr-03', reason: 'no decision recorded' }]);
});

test('catches wrong IDs: not in the script, and a file named for another clip', (t) => {
  const { clips, write } = fixture(t);
  const x = write('arr-99.wav', syntheticWav(220));
  const y = write('arr-02.wav', syntheticWav(330));
  const result = validateNarrationImport({
    approvals: manifest([approved('arr-99', 'arr-99.wav', x), approved('arr-01', 'arr-02.wav', y)]),
    script,
    clipsDir: clips,
  });
  assert.deepEqual(codes(result.errors), ['unknown-id:arr-99', 'id-file-mismatch:arr-01']);
});

test('catches duplicates: a repeated ID and the same audio under two IDs', (t) => {
  const { clips, write } = fixture(t);
  const tone = syntheticWav(220);
  const a = write('arr-01.wav', tone);
  write('arr-02.wav', tone);
  const result = validateNarrationImport({
    approvals: manifest([approved('arr-01', 'arr-01.wav', a), approved('arr-01', 'arr-01.wav', a), approved('arr-02', 'arr-02.wav', a)]),
    script,
    clipsDir: clips,
  });
  assert.deepEqual(codes(result.errors), ['duplicate-id:arr-01', 'duplicate-audio:arr-02']);
});

test('catches bad checksums: a changed file and a missing or malformed sum', (t) => {
  const { clips, write } = fixture(t);
  const original = sha256(syntheticWav(220));
  write('arr-01.wav', syntheticWav(221));
  write('arr-02.wav', syntheticWav(330));
  const result = validateNarrationImport({
    approvals: manifest([approved('arr-01', 'arr-01.wav', original), approved('arr-02', 'arr-02.wav', 'not-a-sum')]),
    script,
    clipsDir: clips,
  });
  assert.deepEqual(codes(result.errors), ['bad-checksum:arr-01', 'bad-checksum:arr-02']);
});

test('a missing file leaves only that clip out, unless strict', (t) => {
  const { clips, write } = fixture(t);
  const a = write('arr-01.wav', syntheticWav(220));
  const approvals = manifest([approved('arr-01', 'arr-01.wav', a), approved('arr-02', 'arr-02.wav', sha256(syntheticWav(330)))]);
  const lenient = validateNarrationImport({ approvals, script, clipsDir: clips });
  assert.deepEqual(lenient.errors, []);
  assert.deepEqual(codes(lenient.warnings), ['missing-file:arr-02']);
  assert.deepEqual(lenient.accepted.map((c) => c.id), ['arr-01']);
  const strict = validateNarrationImport({ approvals, script, clipsDir: clips, strict: true });
  assert.deepEqual(codes(strict.errors), ['missing-file:arr-02']);
});

test('rejects paths outside the clip folder, non-audio bytes and a bad manifest', (t) => {
  const { clips, write } = fixture(t);
  const text = write('arr-02.wav', Buffer.from('this is not audio'));
  const result = validateNarrationImport({
    approvals: manifest([approved('arr-01', '../arr-01.wav', sha256(syntheticWav(220))), approved('arr-02', 'arr-02.wav', text)]),
    script,
    clipsDir: clips,
  });
  assert.deepEqual(codes(result.errors), ['bad-path:arr-01', 'bad-format:arr-02']);
  assert.deepEqual(codes(validateNarrationImport({ approvals: { clips: [] }, script, clipsDir: clips }).errors), ['bad-manifest:null']);
  assert.equal(audioFormat(syntheticWav(220)), 'wav');
});

test('CLI writes nothing on any error, and writes clips plus a manifest on success', (t) => {
  const { dir, clips, write } = fixture(t);
  const a = write('arr-01.wav', syntheticWav(220));
  const run = (approvals, out) => {
    const file = join(dir, `approvals-${out}.json`);
    writeFileSync(file, JSON.stringify(approvals));
    return spawnSync(process.execPath, [cli, '--approvals', file, '--clips', clips, '--out', join(dir, out)], { cwd: repoRoot, encoding: 'utf8' });
  };
  const bad = run(manifest([approved('arr-01', 'arr-01.wav', a), approved('nope-01', 'nope-01.wav', a)]), 'bad');
  assert.equal(bad.status, 1, bad.stderr);
  assert.match(bad.stderr, /ERROR unknown-id nope-01/);
  assert.equal(existsSync(join(dir, 'bad')), false);

  const good = run(manifest([approved('arr-01', 'arr-01.wav', a), approved('arr-02', 'arr-02.wav', sha256(syntheticWav(330)))]), 'good');
  assert.equal(good.status, 0, good.stderr);
  assert.match(good.stderr, /WARN {2}missing-file arr-02/);
  assert.deepEqual(readdirSync(join(dir, 'good')).sort(), ['arr-01.wav', 'narration-clips.json']);
  const out = JSON.parse(readFileSync(join(dir, 'good', 'narration-clips.json'), 'utf8'));
  assert.deepEqual(out.clips.map((c) => [c.id, c.file, c.sha256, c.caption]), [['arr-01', 'arr-01.wav', a, script.get('arr-01')]]);
});

test('lines for pocket worlds that are not active are held back from publishing', () => {
  const ids = ['arr-01', 'w01-01', 'w01-04', 'w02-03', 'w09-02', 'pw-01'];
  assert.deepEqual(dormantWorldLines(ids, []), ['w01-01', 'w01-04', 'w02-03', 'w09-02']);
  assert.deepEqual(dormantWorldLines(ids, ['W01', 'W02']), ['w09-02']);
  assert.deepEqual(dormantWorldLines(ids, ['W01', 'W02', 'W09']), []);
});
