import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { sha256 } from './narration-import-lib.mjs';

const prefixFile = 'src/world/pocket/activeWorlds.json';
const voiceFile = 'src/assets/audio/pocket-narration/release-manifest.json';
const active = existsSync(prefixFile) ? JSON.parse(readFileSync(prefixFile, 'utf8')) : [];
const voice = existsSync(voiceFile) ? JSON.parse(readFileSync(voiceFile, 'utf8')) : null;
const exactHex = /^[0-9a-f]{64}$/;
export const activePocketVoices = new Map();
if (voice) {
  if (voice.schema !== 'museum-pocket-voice/1' || !Array.isArray(voice.clips)) throw new Error('invalid pocket voice manifest');
  const seen = new Set();
  for (const clip of voice.clips) {
    if (!/^w(?:01|02|09)-\d{2}\.m4a$/.test(clip.file) || clip.world !== clip.file.slice(0, 3).toUpperCase()
      || !exactHex.test(clip.sha256) || seen.has(clip.file)) throw new Error('invalid or duplicate pocket voice manifest record');
    seen.add(clip.file);
    if (active.includes(clip.world)) activePocketVoices.set(clip.file, clip.sha256);
  }
}

export function pocketVoiceKey(path) {
  const m = /^(w\d\d-\d\d)-[\w-]+\.m4a$/.exec(basename(path));
  return m ? m[1] + '.m4a' : null;
}

export function isDeferredPocketAudio(path) {
  const file = basename(path);
  const key = pocketVoiceKey(path);
  if (key && activePocketVoices.has(key)) return sha256(readFileSync(path)) === activePocketVoices.get(key);
  if (!active.includes('W01')) return false;
  const stem = /^(w01-(?:bass|drums|other))-[\w-]+\.m4a$/.exec(file);
  if (!stem) return false;
  const source = join('src/assets/audio', stem[1] + '.m4a');
  return existsSync(source) && sha256(readFileSync(path)) === sha256(readFileSync(source));
}
