// Narration encoding for publication: pure rules (no ffmpeg calls here).
//
// Encoding never changes which take is used. Each encoded clip names the exact
// approved source take (ID + sha256) it was made from, and the owner's final
// sign-off is recorded with the batch. Loudness is evened out with plain gain
// and a gentle peak limiter, never dynamic processing.
import { APPROVALS_SCHEMA } from './narration-import-lib.mjs';

export const ENCODING = Object.freeze({
  container: 'm4a',
  codec: 'aac',
  channels: 1,
  sampleRate: 24000,
  bitrateKbps: 24,
  targetLufs: -18,
  // The limiter works on samples; AAC adds a little overshoot, so it sits
  // below the true-peak check.
  limitDbtp: -2.5,
  // Checks on the encoded file.
  lufsTolerance: 1,
  maxTruePeakDbtp: -1,
  maxDurationDriftSeconds: 0.1,
});

const dbToLinear = (db) => 10 ** (db / 20);

/** ffmpeg arguments that encode one approved take. */
export function encodeArgs({ input, output, measuredLufs, encoder = 'aac_at', settings = ENCODING }) {
  if (!Number.isFinite(measuredLufs)) throw new Error(`no loudness measurement for ${input}`);
  const gainDb = Math.round((settings.targetLufs - measuredLufs) * 100) / 100;
  const filter = [
    `volume=${gainDb}dB`,
    `alimiter=limit=${dbToLinear(settings.limitDbtp).toFixed(4)}:attack=5:release=50:level=false`,
    `aresample=${settings.sampleRate}`,
  ].join(',');
  return {
    gainDb,
    args: ['-hide_banner', '-nostdin', '-v', 'error', '-y', '-i', input, '-af', filter,
      '-ac', String(settings.channels), '-c:a', encoder, '-b:a', `${settings.bitrateKbps}k`,
      '-map_metadata', '-1', '-movflags', '+faststart', output],
  };
}

/** Reads integrated loudness and true peak out of ffmpeg's ebur128 summary. */
export function parseEbur128(stderr) {
  const summary = stderr.slice(stderr.lastIndexOf('Summary:'));
  const lufs = Number(summary.match(/I:\s+(-?[\d.]+|-inf) LUFS/)?.[1]);
  const peak = Number(summary.match(/True peak:\s+Peak:\s+(-?[\d.]+|-inf) dBFS/)?.[1]);
  return { lufs, truePeak: peak };
}

/** Problems with one encoded clip, compared to its source; empty when it passes. */
export function checkEncoded({ id, source, encoded, settings = ENCODING }) {
  const problems = [];
  if (!(Math.abs(encoded.lufs - settings.targetLufs) <= settings.lufsTolerance)) problems.push(`${id}: ${encoded.lufs} LUFS, target ${settings.targetLufs} ±${settings.lufsTolerance}`);
  if (!(encoded.truePeak <= settings.maxTruePeakDbtp)) problems.push(`${id}: true peak ${encoded.truePeak} dBTP, limit ${settings.maxTruePeakDbtp}`);
  if (!(Math.abs(encoded.duration - source.duration) <= settings.maxDurationDriftSeconds)) problems.push(`${id}: ${encoded.duration}s, source ${source.duration}s`);
  return problems;
}

/**
 * The approval file for the encoded clips. Every entry is bound to the encoded
 * file's checksum and names the approved source take it was made from; the
 * owner's final sign-off makes none of them provisional.
 */
export function encodedApprovals({ results, signoff, derivedFrom, settings = ENCODING, encoder }) {
  if (!signoff?.by || !signoff?.at) throw new Error('final sign-off needs who and when');
  return {
    schema: APPROVALS_SCHEMA,
    kind: 'encoded-signed-off',
    approvedBy: signoff.by,
    signoff,
    derivedFrom,
    encoding: { ...settings, encoder },
    clips: results.map((r) => ({
      id: r.id,
      file: `${r.id}.${settings.container}`,
      sha256: r.sha256,
      decision: 'approved',
      provisional: false,
      review: r.review ?? null,
      reviewFlag: null,
      source: { file: r.sourceFile, sha256: r.sourceSha256 },
      loudness: { sourceLufs: r.sourceLufs, gainDb: r.gainDb, lufs: r.lufs, truePeak: r.truePeak },
    })),
  };
}
