import test from 'node:test';
import assert from 'node:assert/strict';
import { inlineStandaloneRuntime, readStandaloneRuntime } from './standalone-inline-runtime.mjs';

const ENTRY = './assets/index-Abc-123.js';
const tag = `<script type="module" crossorigin src="${ENTRY}"></script>`;
const html = `<!doctype html><html><head>${tag}<link rel="stylesheet" href="./assets/style-Abc.css"></head></html>`;
const js = Buffer.from('const bytes = "data:audio/mp4;base64,AAECAw==";\nconst here = import.meta.url;\n');

test('preserves every byte of the module and leaves unrelated asset tags untouched', () => {
  const { html: packaged, asset } = inlineStandaloneRuntime(html, (path) => {
    assert.equal(path, 'assets/index-Abc-123.js');
    return js;
  });
  assert.equal(asset, 'assets/index-Abc-123.js');
  assert.equal(readStandaloneRuntime(packaged), js.toString('utf8'));
  assert.ok(packaged.includes('<link rel="stylesheet" href="./assets/style-Abc.css">'));
  assert.ok(!packaged.includes('data:text/javascript;base64'));
});

test('rejects missing, mismatched, foreign or duplicate module tags', () => {
  for (const markup of ['', html.replace(ENTRY, '../index.js'), html.replace(ENTRY, 'https://example.invalid/index.js'), html + tag]) {
    assert.throws(() => inlineStandaloneRuntime(markup, () => js), /one local module entry/);
  }
  const { html: packaged } = inlineStandaloneRuntime(html, () => js);
  assert.throws(() => readStandaloneRuntime(packaged + packaged), /one sealed runtime module/);
  assert.throws(() => readStandaloneRuntime(packaged.replace('AAECAw==', 'AAECAA==')), /checksum/);
});

test('fails closed at parser boundaries without silently editing the source', () => {
  for (const unsafe of ['const text = "</ScRiPt >";', 'const text = "<!--";', 'const text = "<script >";']) {
    assert.throws(() => inlineStandaloneRuntime(html, () => Buffer.from(unsafe)), /script boundary/);
  }
  assert.throws(() => inlineStandaloneRuntime(html, () => Buffer.from([0xff, 0xfe])), /UTF-8/);
  assert.throws(() => inlineStandaloneRuntime(html, () => Buffer.alloc(0)), /empty/);
});
