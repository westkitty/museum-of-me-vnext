import { createHash } from 'node:crypto';

const VITE_ENTRY = /<script type="module" crossorigin src="\.\/(assets\/[A-Za-z0-9_-]+\.js)"><\/script>/g;
const MODULE_TAG = /<script\b[^>]*\stype\s*=\s*["']module["'][^>]*>/gi;
const SCRIPT_BOUNDARY = /<\/?script(?=[\s/>])|<!--|[\x00\r]/i;
const SEAL = /<script type="module" data-museum-runtime-sha256="([a-f0-9]{64})">/g;
const digest = (value) => createHash('sha256').update(value).digest('hex');

function assertScriptText(code) {
  if (!code.length) throw new Error('standalone: empty module entry');
  if (SCRIPT_BOUNDARY.test(code)) throw new Error('standalone: unsafe inline script boundary');
}

export function inlineStandaloneRuntime(html, readAsset) {
  const entries = [...html.matchAll(VITE_ENTRY)];
  if (entries.length !== 1 || [...html.matchAll(MODULE_TAG)].length !== 1) {
    throw new Error('standalone: expected one local module entry');
  }
  const entry = entries[0];
  const asset = entry[1];
  const bytes = Buffer.from(readAsset(asset));
  // Fail closed rather than mutate a quote, template literal, or script ending.
  let code;
  try {
    code = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('standalone: module entry is not valid UTF-8');
  }
  assertScriptText(code);
  if (!Buffer.from(code, 'utf8').equals(bytes)) throw new Error('standalone: UTF-8 round-trip changed module bytes');
  const block = `<script type="module" data-museum-runtime-sha256="${digest(bytes)}">${code}</script>`;
  return { asset, html: html.slice(0, entry.index) + block + html.slice(entry.index + entry[0].length) };
}

export function readStandaloneRuntime(html) {
  const seals = [...html.matchAll(SEAL)];
  if (seals.length !== 1 || [...html.matchAll(MODULE_TAG)].length !== 1) {
    throw new Error('standalone: expected one sealed runtime module');
  }
  const seal = seals[0];
  const start = seal.index + seal[0].length;
  const end = html.indexOf('</script>', start);
  if (end < start) throw new Error('standalone: missing module closing tag');
  const code = html.slice(start, end);
  assertScriptText(code);
  if (digest(code) !== seal[1]) throw new Error('standalone: inline module checksum mismatch');
  return code;
}
