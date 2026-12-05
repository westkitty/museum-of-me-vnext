import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './narration-import-lib.mjs';
import { applyDecision, buildReviewQueue, emptyDecisions, visibleRows } from './narration-review-lib.mjs';
import { createReviewServer } from './narration-review.mjs';

// Synthetic takes only. The script file is the real one (IDs and captions).
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const tone = (n) => Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVEfmt ', 'latin1'), Buffer.alloc(32, n)]);

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'museum-narration-review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clips = join(dir, 'takes');
  mkdirSync(clips);
  const files = { 'arr-01': tone(1), 'arr-02': tone(2), 'arr-03': tone(3) };
  for (const [id, bytes] of Object.entries(files)) writeFileSync(join(clips, `${id}.wav`), bytes);
  const approvals = {
    schema: 'museum-narration-approvals/1',
    clips: [
      { id: 'arr-01', file: 'arr-01.wav', sha256: sha256(files['arr-01']), decision: 'approved', provisional: true, reviewFlag: null },
      { id: 'arr-02', file: 'arr-02.wav', sha256: sha256(files['arr-02']), decision: 'approved', provisional: true, reviewFlag: { queue: 'flagged-split', reason: 'check by ear' } },
      { id: 'arr-03', file: 'arr-03.wav', sha256: sha256(files['arr-03']), decision: 'approved', provisional: true, reviewFlag: { queue: 'replacement-needs-listening', reason: null } },
    ],
  };
  const approvalsPath = join(dir, 'approvals.json');
  writeFileSync(approvalsPath, JSON.stringify(approvals));
  return { dir, clips, files, approvals, approvalsPath, decisionsPath: join(dir, 'review-decisions.json') };
}

function call(url, { method = 'GET', host, body, token } = {}) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const req = request({ hostname: target.hostname, port: target.port, path: target.pathname + target.search, method,
      headers: { ...(host ? { Host: host } : {}), ...(token ? { 'X-Review-Token': token } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks) }));
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

test('queue: flagged takes by default; a decision counts only for the exact checksum', (t) => {
  const f = fixture(t);
  const script = new Map([['arr-01', 'One'], ['arr-02', 'Two'], ['arr-03', 'Three']]);
  const actualSha = new Map(Object.entries(f.files).map(([id, b]) => [id, sha256(b)]));
  let decisions = applyDecision(emptyDecisions(), { approvals: f.approvals, actualSha, id: 'arr-02', sha256: sha256(f.files['arr-02']), verdict: 'needs-rerender', note: ' pace ' });
  const rows = buildReviewQueue({ approvals: f.approvals, decisions, script, actualSha });
  assert.deepEqual(visibleRows(rows).map((r) => r.id), ['arr-02', 'arr-03']);
  assert.equal(visibleRows(rows, { all: true }).length, 3);
  assert.deepEqual(rows.map((r) => [r.id, r.verdict, r.needsReview]), [['arr-01', null, false], ['arr-02', 'needs-rerender', false], ['arr-03', null, true]]);
  assert.deepEqual(decisions.clips[0], { ...decisions.clips[0], decision: 'flagged', note: 'pace', sha256: sha256(f.files['arr-02']) });

  // A new take of arr-02 (different checksum) makes the old decision stale: it needs fresh review.
  const replaced = { ...f.approvals, clips: f.approvals.clips.map((c) => (c.id === 'arr-02' ? { ...c, sha256: sha256(tone(9)) } : c)) };
  const after = buildReviewQueue({ approvals: replaced, decisions, script, actualSha: new Map([...actualSha, ['arr-02', sha256(tone(9))]]) });
  assert.deepEqual(after.find((r) => r.id === 'arr-02'), { ...after.find((r) => r.id === 'arr-02'), verdict: null, staleVerdict: 'needs-rerender', needsReview: true });

  assert.throws(() => applyDecision(decisions, { approvals: f.approvals, actualSha, id: 'arr-01', sha256: 'f'.repeat(64), verdict: 'acceptable' }), /decision is for/);
  assert.throws(() => applyDecision(decisions, { approvals: f.approvals, actualSha: new Map([['arr-01', null]]), id: 'arr-01', sha256: f.approvals.clips[0].sha256, verdict: 'acceptable' }), /missing or differs/);
  assert.throws(() => applyDecision(decisions, { approvals: f.approvals, actualSha, id: 'arr-01', sha256: f.approvals.clips[0].sha256, verdict: 'great' }), /unknown verdict/);
  decisions = applyDecision(decisions, { approvals: f.approvals, actualSha, id: 'arr-02', sha256: sha256(f.files['arr-02']), verdict: 'acceptable' });
  assert.deepEqual(decisions.clips.map((c) => [c.id, c.decision]), [['arr-02', 'approved']]); // one entry per take, latest wins
});

test('server: loopback only, token and Host required, saves decisions outside the repo in importer format', async (t) => {
  const f = fixture(t);
  assert.throws(() => createReviewServer({ approvalsPath: f.approvalsPath, clipsDir: f.clips, decisionsPath: join(repoRoot, 'x.json'), scriptPath: join(repoRoot, 'docs/plans/NARRATOR_SCRIPT_250_20261201.md'), repoRoot }), /outside the repository/);
  const review = createReviewServer({ approvalsPath: f.approvalsPath, clipsDir: f.clips, decisionsPath: f.decisionsPath, scriptPath: join(repoRoot, 'docs/plans/NARRATOR_SCRIPT_250_20261201.md'), repoRoot });
  const url = await review.listen(0);
  t.after(() => review.close());
  const base = new URL(url);
  assert.equal(base.hostname, '127.0.0.1');
  const origin = `${base.origin}`;
  const token = review.token;

  assert.equal((await call(`${origin}/queue.json`)).status, 403);
  assert.equal((await call(`${origin}/queue.json?t=wrong`)).status, 403);
  assert.equal((await call(`${origin}/queue.json?t=${token}`, { host: 'evil.example:80' })).status, 403);
  const page = await call(url);
  assert.equal(page.status, 200);
  assert.match(page.body.toString(), /Acceptable[\s\S]*Needs re-render/);

  const queue = JSON.parse((await call(`${origin}/queue.json?t=${token}`)).body.toString());
  assert.equal(queue.find((r) => r.id === 'arr-01').caption, 'Good evening, and welcome to the Museum of Me. You have arrived on time. Everyone does.');
  const audio = await call(`${origin}/audio/arr-02?t=${token}`);
  assert.equal(audio.status, 200);
  assert.equal(sha256(audio.body), sha256(f.files['arr-02']));
  assert.equal((await call(`${origin}/audio/arr-99?t=${token}`)).status, 404);
  assert.equal((await call(`${origin}/audio/..%2Fapprovals?t=${token}`)).status, 404);

  const ok = await call(`${origin}/decision`, { method: 'POST', token, body: { id: 'arr-03', sha256: sha256(f.files['arr-03']), verdict: 'acceptable' } });
  assert.equal(ok.status, 200);
  const saved = JSON.parse(readFileSync(f.decisionsPath, 'utf8'));
  assert.equal(saved.schema, 'museum-narration-approvals/1');
  assert.deepEqual(saved.clips.map((c) => [c.id, c.file, c.sha256, c.decision]), [['arr-03', 'arr-03.wav', sha256(f.files['arr-03']), 'approved']]);

  writeFileSync(join(f.clips, 'arr-01.wav'), tone(7)); // the file changed after approval
  const refused = await call(`${origin}/decision`, { method: 'POST', token, body: { id: 'arr-01', sha256: sha256(f.files['arr-01']), verdict: 'acceptable' } });
  assert.equal(refused.status, 400);
  const rows = JSON.parse((await call(`${origin}/queue.json?t=${token}`)).body.toString());
  assert.equal(rows.find((r) => r.id === 'arr-01').fileState, 'changed');
});
