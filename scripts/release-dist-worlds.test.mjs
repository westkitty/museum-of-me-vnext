import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { DEFAULT_SCRIPT, sha256 } from './narration-import-lib.mjs';
import { fileURLToPath } from 'node:url';

// Regression: an empty production prefix must never carry a pocket-world chunk,
// a W01 stem (even an orphan nobody imports) or rehearsal activation code.
const verifier = fileURLToPath(new URL('./verify-release-dist.mjs', import.meta.url));
const headers = [
  '/assets/*', '  Cache-Control: public, max-age=31536000, immutable',
  '/*', '  X-Content-Type-Options: nosniff', "  Content-Security-Policy: default-src 'self'; frame-ancestors 'none'",
].join('\n');

function fixture(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'museum-dist-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<script type="module" src="./assets/museum-AbCd1234.js"></script><link rel="stylesheet" href="./assets/museum-AbCd1234.css">');
  writeFileSync(join(dir, '_headers'), headers);
  writeFileSync(join(dir, 'assets/museum-AbCd1234.js'), 'export{}');
  writeFileSync(join(dir, 'assets/three-AbCd1234.js'), 'export{}');
  writeFileSync(join(dir, 'assets/museum-AbCd1234.css'), 'body{}');
  for (const [name, body] of Object.entries(extra)) writeFileSync(join(dir, name), body);
  return dir;
}

function verify(dir, { worldIds = [], voices = [] } = {}) {
  const prefix = 'src/world/pocket/activeWorlds.json';
  const voice = 'src/assets/audio/pocket-narration/release-manifest.json';
  const narration = 'src/assets/audio/narration/narration-clips.json';
  const files = {
    [prefix]: JSON.stringify(worldIds),
    [voice]: JSON.stringify({ schema: 'museum-pocket-voice/1', clips: voices }),
    [DEFAULT_SCRIPT]: readFileSync(new URL('../' + DEFAULT_SCRIPT, import.meta.url)),
    [narration]: readFileSync(new URL('../' + narration, import.meta.url)),
  };
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  const run = spawnSync(process.execPath, [verifier, dir], { encoding: 'utf8', cwd: dir });
  rmSync(dir, { recursive: true, force: true });
  return { code: run.status, out: `${run.stdout}${run.stderr}` };
}

test('a clean ordinary build passes', () => {
  const { code, out } = verify(fixture());
  assert.equal(code, 0, out);
  assert.match(out, /0 production pocket worlds; no inactive world chunk or rehearsal activation code/);
});

test('an orphan W01 stem fails the release check', () => {
  const { code, out } = verify(fixture({ 'assets/w01-bass-BaA6VaRV.m4a': 'x' }));
  assert.equal(code, 1);
  assert.match(out, /pocket-world files leaked into the dormant build: assets\/w01-bass-BaA6VaRV\.m4a/);
});

test('a pocket-world chunk or the production activation module fails the release check', () => {
  for (const name of ['assets/createW09World-D6H22rHu.js', 'assets/createL01World-AffEb_iz.js', 'assets/productionWorlds-DZklhnxG.js']) {
    const { code, out } = verify(fixture({ [name]: 'export{}' }));
    assert.equal(code, 1, name);
    assert.match(out, /pocket-world files leaked/, name);
  }
});

test('rehearsal activation code inside an ordinary chunk fails the release check', () => {
  const { code, out } = verify(fixture({ 'assets/main-AbCd9999.js': 'const q=new URLSearchParams(location.search).get("rehearsalPrefix")' }));
  assert.equal(code, 1);
  assert.match(out, /rehearsal activation code leaked into assets\/main-AbCd9999\.js: rehearsalPrefix/);
});

test('narration audio that was not published, or private preview code, fails the release check', () => {
  // arr-01 is published as .m4a, so a .wav of it is not the published take; w01-01 belongs to a dormant world and is not published at all.
  const audio = verify(fixture({ 'assets/arr-01-B_qvPK7M.wav': 'x', 'assets/w01-01-Q1w2E3r4.ogg': 'x' }));
  assert.equal(audio.code, 1);
  assert.match(audio.out, /narration audio not in the published narration manifest leaked into the build: assets\/arr-01-B_qvPK7M\.wav/);
  assert.match(audio.out, /narration audio not in the published narration manifest leaked into the build: assets\/w01-01-Q1w2E3r4\.ogg/);
  const altered = verify(fixture({ 'assets/arr-01-Zz9Yy8Xx.m4a': 'not the approved take' }));
  assert.equal(altered.code, 1);
  assert.match(altered.out, /narration audio differs from its published take: assets\/arr-01-Zz9Yy8Xx\.m4a/);
  const code = verify(fixture({ 'assets/main-AbCd8888.js': 'fetch("src/assets/audio/narration-local/narration-clips.json")' }));
  assert.equal(code.code, 1);
  assert.match(code.out, /private narration preview code leaked into assets\/main-AbCd8888\.js/);
});

test('pocket narration requires an active world, an exact hash, and one copy', () => {
  const path = 'assets/w01-01-AbCd1234.m4a';
  const body = 'approved take';
  const voices = [{ world: 'W01', file: 'w01-01.m4a', sha256: sha256(Buffer.from(body)) }];
  const world = 'assets/createW01World-AbCd1234.js';
  const opts = { worldIds: ['W01'], voices };
  const accepted = verify(fixture({ [path]: body, [world]: 'export{}' }), opts);
  assert.equal(accepted.code, 0, accepted.out);
  assert.match(verify(fixture({ [path]: body }), { voices }).out, /leaked into the dormant build/);
  assert.match(verify(fixture({ [world]: 'export{}' }), opts).out, /missing active pocket-world narration/);
  assert.match(verify(fixture({ [path]: 'wrong', [world]: 'export{}' }), opts).out, /differs from its published take/);
  assert.match(verify(fixture({ [path]: body, [world]: 'export{}', 'assets/w01-01-EfGh5678.m4a': body }), opts).out, /duplicate pocket-world narration/);
});

test('asset budget verifies Vite GLBs declared by a semantic runtime ID and exact hash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'museum-glb-budget-'));
  const checker = fileURLToPath(new URL('./check-budgets.mjs', import.meta.url));
  const expected = 'fixture binary';
  const digest = sha256(Buffer.from(expected));
  const shipped = join(dir, 'dist/assets/shore-crab-AbCd1234.glb');
  try {
    for (const sub of ['src/assets', 'data', 'dist/assets', 'public/assets']) {
      mkdirSync(join(dir, sub), { recursive: true });
    }
    writeFileSync(join(dir, 'data/exhibit-mapping.json'), '{"exhibits":[]}');
    writeFileSync(join(dir, 'src/assets/shore-crab.glb'), expected);
    writeFileSync(join(dir, 'src/assets/kit.ts'),
      "import crab from './shore-crab.glb';\n"
      + "registerAsset({ id: 'aquatic-crab', url: crab, "
      + "processedHash: '" + digest + "', });");
    const run = () => spawnSync(process.execPath, [checker], { cwd: dir, encoding: 'utf8' });
    writeFileSync(shipped, expected);
    const match = run();
    assert.equal(match.status, 0, match.stdout + match.stderr);
    writeFileSync(shipped, 'different binary');
    const mismatch = run();
    assert.equal(mismatch.status, 1, mismatch.stdout + mismatch.stderr);
    assert.match(mismatch.stdout + mismatch.stderr, /shore-crab-AbCd1234[.]glb: shipped binary has no matching/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
