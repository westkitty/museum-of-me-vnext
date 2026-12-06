#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { activePocketVoices } from './pocket-release-assets.mjs';
import { DEFAULT_SCRIPT, parseScript, sha256 } from './narration-import-lib.mjs';

// The release dist by default; a directory argument checks another build (used by its regression test).
const root = process.argv[2] ?? 'dist';
const errors = [];

function filesUnder(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...filesUnder(full));
    else out.push(full);
  }
  return out;
}

if (!existsSync(root)) {
  console.error('release dist: FAIL\n  - dist/ does not exist; run npm run build first');
  process.exit(1);
}

for (const required of [join(root, 'index.html'), join(root, '_headers')]) {
  if (!existsSync(required)) errors.push(`missing ${required}`);
}

const files = filesUnder(root);
const rel = files.map((file) => relative(root, file).replaceAll('\\', '/'));
const suspicious = rel.filter((name) => /(^|\/)(\.env|id_rsa|id_ed25519)|\.(pem|key|p12|log)$/i.test(name));
if (suspicious.length) errors.push(`suspicious files in dist: ${suspicious.join(', ')}`);
const privateImports = rel.filter((name) => /^(?:workshop-models|workshop-media)\//.test(name));
if (privateImports.length) errors.push('private Workshop imports must not be included in public distribution');

const index = existsSync(join(root, 'index.html')) ? readFileSync(join(root, 'index.html'), 'utf8') : '';
const shellBase = process.env.VITE_PUBLIC_BASE === '/museum-of-me-vnext/' ? '/museum-of-me-vnext/' : './';
const hasHashedShellAsset = (extension) => [...index.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
  .some(([, url]) => url.startsWith(shellBase + 'assets/') && new RegExp('-[A-Za-z0-9_-]+[.]' + extension + '$').test(url));
if (!hasHashedShellAsset('js')) {
  errors.push('index.html does not reference a hashed JavaScript asset');
}
if (!hasHashedShellAsset('css')) {
  errors.push('index.html does not reference a hashed CSS asset');
}

const headers = existsSync(join(root, '_headers')) ? readFileSync(join(root, '_headers'), 'utf8') : '';
for (const required of [
  'Cache-Control: public, max-age=31536000, immutable',
  'X-Content-Type-Options: nosniff',
  'Content-Security-Policy:',
  "frame-ancestors 'none'",
]) {
  if (!headers.includes(required)) errors.push(`_headers is missing required release rule: ${required}`);
}

// The ordinary build contains only the accepted ordered production prefix.
// With an empty prefix, the Vite production gate excludes every world module.
const promotionOrder = ['W01', 'W02', 'W03', 'W04', 'W05', 'W06', 'W07', 'W08', 'W09', 'L01', 'W10'];
const activeInput = JSON.parse(readFileSync('src/world/pocket/activeWorlds.json', 'utf8'));
const active = Array.isArray(activeInput) ? activeInput : [];
if (!Array.isArray(activeInput) || active.some((id, index) => id !== promotionOrder[index])) {
  errors.push('activeWorlds.json must be an ordered prefix of the canonical world roster');
}
const worldFiles = rel.filter((name) => /(^|\/)(create(W\d\d|L01)World|productionWorlds|w01-(bass|drums|other))-[^/]+\.(js|m4a)$/.test(name)
  || /\.m4a$/i.test(name) && /(^|\/)w\d\d-/i.test(name));
if (active.length === 0 && worldFiles.length) errors.push(`pocket-world files leaked into the dormant build: ${worldFiles.join(', ')}`);
for (const id of promotionOrder) {
  const present = rel.some((name) => new RegExp(`(^|/)create${id}World-[^/]+\\.js$`).test(name));
  if (active.includes(id) !== present) errors.push(`${id} world chunk does not match its production activation state`);
}
if (!active.includes('W01') && worldFiles.some((name) => /w01-(bass|drums|other)-[^/]+\.m4a$/.test(name))) {
  errors.push('W01 music stems leaked into a build without W01');
}

// Narration: a release may carry only the exact clips imported into the
// published folder (same ID, format and bytes). The private local preview
// (src/assets/audio/narration-local/) must never ship.
const narratorIds = new Set(parseScript(readFileSync(DEFAULT_SCRIPT, 'utf8')).keys());
const publishedNarration = 'src/assets/audio/narration/narration-clips.json';
const publishedClips = existsSync(publishedNarration) ? (JSON.parse(readFileSync(publishedNarration, 'utf8')).clips ?? []) : [];
const publishedIds = new Set(publishedClips.map((clip) => clip.id));
const publishedFiles = new Map(publishedClips.map((clip) => [clip.file, clip.sha256]));
const checkedPocketVoices = new Set();
for (const name of rel) {
  const match = /(?:^|\/)([a-z0-9]+-\d\d)-[^/]+\.(wav|ogg|m4a)$/i.exec(name);
  if (!match || !narratorIds.has(match[1])) continue;
  const key = `${match[1]}.${match[2].toLowerCase()}`;
  const pocket = activePocketVoices.get(key);
  if (pocket) {
    if (checkedPocketVoices.has(key)) errors.push(`duplicate pocket-world narration: ${key}`);
    checkedPocketVoices.add(key);
  }
  const expected = pocket ?? publishedFiles.get(key);
  if (!expected) errors.push(`narration audio not in the published narration manifest leaked into the build: ${name}`);
  else if (sha256(readFileSync(join(root, name))) !== expected) errors.push(`narration audio differs from its published take: ${name}`);
}
for (const key of activePocketVoices.keys()) {
  if (!checkedPocketVoices.has(key)) errors.push(`missing active pocket-world narration: ${key}`);
}
const jsChunks = rel.filter((name) => /^assets\/.+\.js$/.test(name));
for (const chunk of jsChunks) {
  const text = readFileSync(join(root, chunk), 'utf8');
  for (const marker of ['rehearsalPrefix', 'rehearsalObserve']) {
    if (text.includes(marker)) errors.push(`rehearsal activation code leaked into ${chunk}: ${marker}`);
  }
  if (text.includes('narration-local')) errors.push(`private narration preview code leaked into ${chunk}`);
}
const cssChunks = rel.filter((name) => /^assets\/.+\.css$/.test(name));
if (jsChunks.length < 2) errors.push(`expected multiple production JavaScript chunks, found ${jsChunks.length}`);

// Museum Workshop is a local development authoring tool. The declarative
// placement runtime belongs in production; editor UI and the filesystem write
// endpoint absolutely do not. Build-time dead-code elimination must prove that
// separation on every release build.
const workshopRuntimeMarkers = [
  'Visitor Choreographer',
  'Nominal source-route evidence',
  'choreo-launcher',
  '/__museum-workshop/save',
  '/__museum-cinema/programme',
  '/__museum-workshop/tge-thumbnail',
  '/__museum-workshop/tge-import',
  '/__museum-workshop/tge-status',
  'museum-workshop-source',
  'blaster-kit/blaster-a',
  'Museum Workshop development editor',
  'museum-workshop-transform-controls',
  // The shared Three.js DevTools bridge hook is development-only.
  'museumDevtools',
];
for (const chunk of jsChunks) {
  const text = readFileSync(join(root, chunk), 'utf8');
  for (const marker of workshopRuntimeMarkers) {
    if (text.includes(marker)) errors.push(`development-only editor marker leaked into ${chunk}: ${marker}`);
  }
}
for (const chunk of cssChunks) {
  const text = readFileSync(join(root, chunk), 'utf8');
  if (text.includes('.museum-workshop') || text.includes('.choreo-')) {
    errors.push(`development-only editor styles leaked into ${chunk}`);
  }
}

if (errors.length) {
  console.error('release dist: FAIL');
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

const bytes = files.reduce((sum, file) => sum + statSync(file).size, 0);
console.log('release dist: PASS');
console.log(`  - ${rel.length} files`);
console.log(`  - ${(bytes / 1024 / 1024).toFixed(2)} MB uncompressed build output`);
console.log(`  - ${jsChunks.length} JavaScript chunks`);
console.log('  - hashed assets, cache policy, CSP and secret-file denylist verified');
console.log('  - development-only Workshop, Choreographer and DevTools hook excluded from production');
console.log(`  - ${active.length} production pocket worlds; no inactive world chunk or rehearsal activation code`);
console.log(`  - narration: ${publishedIds.size} published clip(s); no private preview audio or code`);
