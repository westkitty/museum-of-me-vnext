#!/usr/bin/env node
// Private local listening review for narration takes.
//
//   node scripts/narration-review.mjs --approvals <stage>/approvals.provisional.json
//        --clips <stage>/takes --decisions <private>/review-decisions.json [--port 0]
//
// Serves one page on 127.0.0.1 only, behind a random per-run token, listing
// flagged takes by default (Show all for the rest), each with its audio, script
// ID, caption and Acceptable / Needs re-render. Every click is saved at once to
// --decisions in the importer's approval format, bound to the take's exact
// sha256. Apply them with: import-narration.mjs ... --review <decisions file>.
// It is not part of the museum, not a Vite route, and never writes into the repo.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_SCRIPT, parseScript, sha256 } from './narration-import-lib.mjs';
import { applyDecision, buildReviewQueue, emptyDecisions } from './narration-review-lib.mjs';

const MAX_BODY = 16 * 1024;

function readJson(path, fallback) {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : fallback;
}

/** Creates (but does not start) the review server. Exported for tests. */
export function createReviewServer({ approvalsPath, clipsDir, decisionsPath, scriptPath = DEFAULT_SCRIPT, repoRoot = process.cwd(), token = randomBytes(16).toString('hex') }) {
  const decisionsFile = resolve(decisionsPath);
  const repo = resolve(repoRoot);
  if (decisionsFile === repo || decisionsFile.startsWith(`${repo}/`)) throw new Error('--decisions must be outside the repository');
  const approvals = readJson(approvalsPath, null);
  if (!approvals || !Array.isArray(approvals.clips)) throw new Error('approval file has no clips');
  const script = parseScript(readFileSync(scriptPath, 'utf8'));
  const clipById = new Map(approvals.clips.map((c) => [c.id, c]));
  const clipsRoot = resolve(clipsDir);
  const fileFor = (clip) => join(clipsRoot, `${clip.id}.wav`);
  // Checksums of files on disk, refreshed when a file's size or mtime changes.
  const hashCache = new Map();
  const actualSha = () => {
    const out = new Map();
    for (const clip of approvals.clips) {
      const path = fileFor(clip);
      if (!existsSync(path)) { out.set(clip.id, null); continue; }
      const { size, mtimeMs } = statSync(path);
      const key = `${size}:${mtimeMs}`;
      let cached = hashCache.get(clip.id);
      if (!cached || cached.key !== key) {
        cached = { key, sum: sha256(readFileSync(path)) };
        hashCache.set(clip.id, cached);
      }
      out.set(clip.id, cached.sum);
    }
    return out;
  };
  const decisions = () => readJson(decisionsFile, emptyDecisions());

  let port = 0;
  const allowedHost = (host) => host === `127.0.0.1:${port}` || host === `localhost:${port}`;
  const send = (res, status, type, body) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'self'; media-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'" });
    res.end(body);
  };

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (!allowedHost(req.headers.host ?? '')) return send(res, 403, 'text/plain', 'forbidden host');
    const given = url.searchParams.get('t') ?? req.headers['x-review-token'];
    if (given !== token) return send(res, 403, 'text/plain', 'missing or wrong token');

    if (req.method === 'GET' && url.pathname === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
    if (req.method === 'GET' && url.pathname === '/queue.json') {
      const rows = buildReviewQueue({ approvals, decisions: decisions(), script, actualSha: actualSha() });
      return send(res, 200, 'application/json', JSON.stringify(rows));
    }
    if (req.method === 'GET' && url.pathname === '/decisions.json') return send(res, 200, 'application/json', JSON.stringify(decisions(), null, 2));
    const audio = /^\/audio\/([a-z0-9-]+)$/.exec(url.pathname);
    if (req.method === 'GET' && audio) {
      const clip = clipById.get(audio[1]);
      if (!clip || !existsSync(fileFor(clip))) return send(res, 404, 'text/plain', 'no such take');
      return send(res, 200, 'audio/wav', readFileSync(fileFor(clip)));
    }
    if (req.method === 'POST' && url.pathname === '/decision') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; if (body.length > MAX_BODY) req.destroy(); });
      req.on('end', () => {
        try {
          const input = JSON.parse(body);
          const next = applyDecision(decisions(), { approvals, actualSha: actualSha(), ...input });
          const tmp = `${decisionsFile}.tmp`;
          writeFileSync(tmp, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
          renameSync(tmp, decisionsFile);
          send(res, 200, 'application/json', JSON.stringify({ ok: true }));
        } catch (error) {
          send(res, 400, 'application/json', JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
        }
      });
      return undefined;
    }
    return send(res, 404, 'text/plain', 'not found');
  });

  return {
    server,
    token,
    listen: (requested = 0) => new Promise((resolveListen) => {
      server.listen(requested, '127.0.0.1', () => {
        port = server.address().port;
        resolveListen(`http://127.0.0.1:${port}/?t=${token}`);
      });
    }),
    close: () => new Promise((resolveClose) => server.close(() => resolveClose())),
  };
}

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Narration review (private)</title>
<style>
body{font:15px/1.45 system-ui,sans-serif;margin:24px auto;max-width:900px;padding:0 16px;color:#1d1d1f}
h1{font-size:20px}.row{border:1px solid #ccc;border-radius:8px;padding:12px;margin:10px 0}
.id{font-weight:600}.flag{color:#8a4b00}.meta{color:#555;font-size:13px}.ok{color:#126b2e}.bad{color:#a11}
button{font:inherit;padding:6px 12px;margin-right:8px}audio{width:100%;margin:8px 0}
</style>
<h1>Narration review <small>(private, this computer only)</small></h1>
<p>Each decision applies only to this exact take (its checksum). Unreviewed takes stay as they are.
<label><input type="checkbox" id="all"> Show all takes</label> · <span id="count"></span> · <a id="dl" href="#">decisions file</a></p>
<div id="list"></div>
<script>
const t = new URLSearchParams(location.search).get('t');
const api = (p) => p + (p.includes('?') ? '&' : '?') + 't=' + encodeURIComponent(t);
document.getElementById('dl').href = api('/decisions.json');
const list = document.getElementById('list');
const text = (tag, cls, value) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = value; return e; };
async function load() {
  const rows = await (await fetch(api('/queue.json'))).json();
  const all = document.getElementById('all').checked;
  const shown = all ? rows : rows.filter((r) => r.reviewFlag);
  document.getElementById('count').textContent = shown.length + ' shown, ' + rows.filter((r) => r.needsReview).length + ' flagged awaiting review';
  list.replaceChildren(...shown.map((r) => {
    const box = document.createElement('div'); box.className = 'row';
    box.append(text('div', 'id', r.id), text('div', '', r.caption ?? '(no caption)'));
    if (r.reviewFlag) box.append(text('div', 'flag', 'Flag: ' + r.reviewFlag.queue + (r.reviewFlag.reason ? ' — ' + r.reviewFlag.reason : '')));
    const audio = document.createElement('audio'); audio.controls = true; audio.preload = 'none'; audio.src = api('/audio/' + r.id); box.append(audio);
    const state = r.fileState !== 'ok' ? 'File ' + r.fileState + ': cannot be reviewed' : r.verdict ? 'Decision: ' + r.verdict : r.staleVerdict ? 'Earlier decision was for a different take; review again' : 'Not reviewed';
    box.append(text('div', r.fileState !== 'ok' ? 'meta bad' : r.verdict ? 'meta ok' : 'meta', state + ' · ' + r.sha256.slice(0, 12)));
    const note = document.createElement('input'); note.placeholder = 'note (optional)'; note.value = r.note ?? ''; note.style.width = '60%';
    for (const [verdict, label] of [['acceptable', 'Acceptable'], ['needs-rerender', 'Needs re-render']]) {
      const b = document.createElement('button'); b.textContent = label; b.disabled = r.fileState !== 'ok';
      b.onclick = async () => {
        const res = await fetch(api('/decision'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: r.id, sha256: r.sha256, verdict, note: note.value }) });
        if (!res.ok) alert((await res.json()).error); else load();
      };
      box.append(b);
    }
    box.append(note);
    return box;
  }));
}
document.getElementById('all').onchange = load;
load();
</script></html>`;

function parseArgs(argv) {
  const args = { port: 0, script: DEFAULT_SCRIPT };
  for (let i = 0; i < argv.length; i += 2) {
    const [flag, value] = [argv[i], argv[i + 1]];
    if (!value) throw new Error(`missing value for ${flag}`);
    if (flag === '--approvals') args.approvals = value;
    else if (flag === '--clips') args.clips = value;
    else if (flag === '--decisions') args.decisions = value;
    else if (flag === '--port') args.port = Number(value);
    else if (flag === '--script') args.script = value;
    else throw new Error(`unknown argument ${flag}`);
  }
  if (!args.approvals || !args.clips || !args.decisions) throw new Error('--approvals, --clips and --decisions are required');
  return args;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const review = createReviewServer({ approvalsPath: args.approvals, clipsDir: args.clips, decisionsPath: args.decisions, scriptPath: args.script });
    review.listen(args.port).then((url) => {
      console.log(`Narration review (this computer only): ${url}`);
      console.log(`Decisions are saved to ${resolve(args.decisions)}. Press Ctrl+C to stop.`);
    });
  } catch (error) {
    console.error(`narration-review: ${error.message}`);
    process.exitCode = 2;
  }
}
