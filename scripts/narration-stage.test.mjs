import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from './narration-import-lib.mjs';
import { isSafeRelativePath, provisionalApprovals, reconcile, selectBigMacTakes, verifyPackIndex } from './narration-stage-lib.mjs';

// Synthetic data only: a five-line script and made-up triage records.
const script = [
  { number: 1, id: 'arr-01', text: 'One.' },
  { number: 2, id: 'arr-02', text: 'Two.' },
  { number: 3, id: 'arr-03', text: 'Three.' },
  { number: 4, id: 'arr-04', text: 'Four.' },
  { number: 5, id: 'arr-05', text: 'Five.' },
];
const wav = (n) => Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE', 'latin1'), Buffer.from([n])]);

test('pack index: verified by number, ID and checksum; each failure left out and named', () => {
  const files = { 'arr-01.wav': wav(1), 'arr-02.wav': wav(2), 'arr-03.wav': Buffer.from('not audio') };
  const index = { items: [
    { number: 1, id: 'arr-01', sha256: sha256(files['arr-01.wav']), text: 'One.' },
    { number: 2, id: 'arr-02', sha256: sha256(wav(9)) },
    { number: 3, id: 'arr-03', sha256: sha256(files['arr-03.wav']) },
    { number: 4, id: 'arr-05', sha256: 'x' },
    { number: 5, id: 'arr-05', sha256: 'x' },
    { number: 9, id: 'arr-09', sha256: 'x' },
  ] };
  const readFile = (name) => { if (!files[name]) throw new Error('missing'); return files[name]; };
  const { takes, problems } = verifyPackIndex({ index, script, readFile, packName: 'P' });
  assert.deepEqual(takes.map((t) => t.id), ['arr-01']);
  assert.deepEqual(problems.map((p) => p.problem.replace(/[0-9a-f]{64}/g, 'SHA')), [
    'P #2: arr-02.wav is SHA, index says SHA',
    'P #3: arr-03.wav is not a WAV',
    'P #4: index says arr-05, script says arr-04',
    'P #5: arr-05.wav missing from pack',
    'P #9: number not in script',
  ]);
});

test('Big Mac selection: usable, flagged split and replacement takes; reference rows are not clips', () => {
  const manifest = script.map(({ number, id }) => ({ number, id }));
  const triage = { usable: { 1: { id: 'arr-01', path: 'tight/1-arr-01.wav' } }, shortlist: [2], rerender: [3, 4] };
  const reviewSpec = [
    { number: 5, path: '../clips/arr-05.wav', reference: true },
    { number: 2, path: 'mid/2-arr-02.wav', reason: 'check by ear', reference: false },
  ];
  const qaByNumber = { 3: { number: 3, id: 'arr-03', flag: false }, 4: { number: 4, id: 'arr-04', flag: true } };
  const recoveredById = { 'arr-03': { state: 'complete', sha256: 'a'.repeat(64) }, 'arr-04': { state: 'complete', sha256: 'b'.repeat(64) } };
  const { selections, problems } = selectBigMacTakes({ manifest, triage, reviewSpec, qaByNumber, recoveredById, from: 1, to: 5 });
  assert.deepEqual(problems, []);
  assert.deepEqual(selections.map((s) => [s.number, s.id, s.path, s.origin, s.reviewFlag?.queue ?? null, s.expectedSha256 ?? null]), [
    [1, 'arr-01', 'tight/1-arr-01.wav', 'bigmac-split', null, null],
    [2, 'arr-02', 'mid/2-arr-02.wav', 'bigmac-split', 'flagged-split', null],
    [3, 'arr-03', 'recovered-renders/arr-03.wav', 'bigmac-replacement', null, 'a'.repeat(64)],
    [4, 'arr-04', 'recovered-renders/arr-04.wav', 'bigmac-replacement', 'replacement-needs-listening', 'b'.repeat(64)],
  ]);
});

test('Big Mac selection reports conflicts, ID mismatches, unsafe paths and missing records instead of guessing', () => {
  const manifest = script.map(({ number, id }) => ({ number, id }));
  const triage = {
    usable: { 1: { id: 'arr-02', path: 'a/1.wav' }, 2: { id: 'arr-02', path: '../escape.wav' }, 3: { id: 'arr-03', path: 'a/3.wav' } },
    shortlist: [5],
    rerender: [3, 4],
  };
  const { selections, problems } = selectBigMacTakes({ manifest, triage, reviewSpec: [], qaByNumber: {}, recoveredById: {}, from: 1, to: 5 });
  assert.deepEqual(selections.map((s) => s.number), [3]);
  assert.deepEqual(problems.map((p) => `${p.number}:${p.problem.split(' ')[0]}`), [
    '1:usable', '2:unsafe', '3:no', '4:no', '5:shortlisted',
  ]);
});

test('reconcile names absent IDs; provisional approvals bind each exact checksum and keep flags separate', () => {
  const takes = [
    { id: 'arr-01', sha256: 'a'.repeat(64), source: 'p', reviewFlag: null },
    { id: 'arr-02', sha256: 'b'.repeat(64), source: 'q', reviewFlag: { queue: 'flagged-split', reason: 'r' } },
  ];
  assert.deepEqual(reconcile(script, takes).absent.map((a) => a.id), ['arr-03', 'arr-04', 'arr-05']);
  const approvals = provisionalApprovals(takes, { approvedBy: 'o', approvedAt: '2026-12-04', scope: 'local preview' });
  assert.equal(approvals.schema, 'museum-narration-approvals/1');
  assert.deepEqual(approvals.clips.map((c) => [c.id, c.sha256, c.decision, c.provisional, c.reviewFlag?.queue ?? null]), [
    ['arr-01', 'a'.repeat(64), 'approved', true, null],
    ['arr-02', 'b'.repeat(64), 'approved', true, 'flagged-split'],
  ]);
});

test('safe relative paths', () => {
  for (const ok of ['a.wav', 'staged-candidates-tight/250-bye-03.wav']) assert.equal(isSafeRelativePath(ok), true, ok);
  for (const bad of ['../clips/a.wav', '/abs.wav', 'a b.wav', "a';rm.wav", 'a/../b.wav', '']) assert.equal(isSafeRelativePath(bad), false, bad);
});
