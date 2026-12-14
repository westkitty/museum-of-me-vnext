// Narration review: pure queue and decision rules for scripts/narration-review.mjs.
//
// A review decision is about one exact take: its ID and its sha256. Decisions
// are written in the importer's approval format, so the importer can apply
// them with --review. Acceptable -> "approved"; Needs re-render -> "flagged".
// A take nobody reviewed has no entry, so the review never approves it.
import { APPROVALS_SCHEMA } from './narration-import-lib.mjs';

export const VERDICTS = { acceptable: 'approved', 'needs-rerender': 'flagged' };

export function emptyDecisions() {
  return { schema: APPROVALS_SCHEMA, approvedBy: 'owner listening review', kind: 'review-decisions', clips: [] };
}

/**
 * One row per take in the approval file: its caption, review flag, current
 * checksum and the decision (if any) for exactly that checksum. `actualSha`
 * maps id -> the checksum of the file on disk now (null when missing).
 */
export function buildReviewQueue({ approvals, decisions, script, actualSha }) {
  const decided = new Map((decisions?.clips ?? []).map((d) => [d.id, d]));
  const rows = [];
  for (const clip of approvals?.clips ?? []) {
    const decision = decided.get(clip.id) ?? null;
    const onDisk = actualSha.get(clip.id) ?? null;
    const fileState = onDisk === null ? 'missing' : onDisk === clip.sha256 ? 'ok' : 'changed';
    const current = decision && decision.sha256 === clip.sha256 ? decision : null;
    rows.push({
      id: clip.id,
      caption: script.get(clip.id) ?? null,
      sha256: clip.sha256,
      reviewFlag: clip.reviewFlag ?? null,
      fileState,
      verdict: current?.verdict ?? null,
      note: current?.note ?? null,
      staleVerdict: decision && !current ? decision.verdict : null,
      needsReview: Boolean(clip.reviewFlag) && !current,
    });
  }
  return rows;
}

/** Default view: flagged takes only; `all` shows every take. */
export function visibleRows(rows, { all = false } = {}) {
  return all ? rows : rows.filter((row) => row.reviewFlag);
}

/**
 * Records a verdict for the exact take now in the approval file. Refuses a
 * take whose file is missing or no longer matches its approved checksum, an
 * unknown ID, or an unknown verdict. Returns the new decisions object.
 */
export function applyDecision(decisions, { approvals, actualSha, id, sha256, verdict, note = null, now = new Date() }) {
  const clip = (approvals?.clips ?? []).find((c) => c.id === id);
  if (!clip) throw new Error(`unknown take ${id}`);
  if (!Object.hasOwn(VERDICTS, verdict)) throw new Error(`unknown verdict ${verdict}`);
  if (sha256 !== clip.sha256) throw new Error(`${id}: decision is for ${sha256}, the take under review is ${clip.sha256}`);
  if (actualSha.get(id) !== clip.sha256) throw new Error(`${id}: the file on disk is missing or differs from the take under review`);
  const entry = {
    id,
    file: clip.file ?? `${id}.wav`,
    sha256: clip.sha256,
    decision: VERDICTS[verdict],
    verdict,
    note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : null,
    reviewedAt: now.toISOString(),
  };
  const clips = (decisions?.clips ?? []).filter((d) => d.id !== id);
  clips.push(entry);
  clips.sort((a, b) => a.id.localeCompare(b.id));
  return { ...(decisions ?? emptyDecisions()), schema: APPROVALS_SCHEMA, clips };
}
