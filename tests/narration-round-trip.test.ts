import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/audio/AudioManager';
import { NarrationPlayer } from '../src/audio/NarrationPlayer';
import { buildNarrationCatalog } from '../src/audio/narrationCatalog';
// @ts-expect-error plain ESM script library without type declarations
import { applyDecision, emptyDecisions } from '../scripts/narration-review-lib.mjs';
// @ts-expect-error plain ESM script library without type declarations
import { provisionalApprovals } from '../scripts/narration-stage-lib.mjs';
import { fileFetch, installAudioContext, localRegistry, makeFakeAudioContext, sha256, syntheticWav } from './helpers/narrationHarness';

// Synthetic fixtures through the real tools: staging approvals -> review ->
// importer CLI -> runtime catalog -> NarrationPlayer on the real AudioManager.
const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const importer = join(repoRoot, 'scripts/import-narration.mjs');
const ARR_01 = 'Good evening, and welcome to the Museum of Me. You have arrived on time. Everyone does.';

interface Take { id: string; sha256: string; source: string; reviewFlag: { queue: string; reason: string | null } | null }

function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'museum-narration-round-trip-'));
  const takes = join(dir, 'takes');
  const out = join(dir, 'out');
  mkdirSync(takes);
  const write = (id: string, hz: number, flag: Take['reviewFlag'] = null): Take => {
    const bytes = syntheticWav(hz);
    writeFileSync(join(takes, `${id}.wav`), bytes);
    return { id, sha256: sha256(bytes), source: `synthetic:${hz}`, reviewFlag: flag };
  };
  const writeJson = (name: string, value: unknown) => { const path = join(dir, name); writeFileSync(path, JSON.stringify(value)); return path; };
  const runImport = (approvals: string, reviews: string[] = []) => spawnSync(process.execPath,
    [importer, '--approvals', approvals, '--clips', takes, '--out', out, ...reviews.flatMap((r) => ['--review', r])],
    { cwd: repoRoot, encoding: 'utf8' });
  const outManifest = () => JSON.parse(readFileSync(join(out, 'narration-clips.json'), 'utf8'));
  return { dir, takes, out, write, writeJson, runImport, outManifest };
}

/** The museum side: catalog from the importer's output folder, played through AudioManager. */
function museumFrom(out: string) {
  const urls: Record<string, string> = {};
  for (const name of readdirSync(out)) if (name.endsWith('.wav')) urls[name] = join(out, name);
  const registry = localRegistry();
  const catalog = buildNarrationCatalog(JSON.parse(readFileSync(join(out, 'narration-clips.json'), 'utf8')), urls, registry.register);
  const fake = makeFakeAudioContext();
  const restore = installAudioContext(fake.ctx);
  const audio = new AudioManager({ fetchFn: fileFetch().fetchFn, resolveAsset: registry.resolve });
  audio.start();
  audio.setVolumes(1, 0, 0, 1);
  const announced: string[] = [];
  const narration = new NarrationPlayer(audio, { announce: (text) => { announced.push(text); }, subtitlesEnabled: () => true }, catalog);
  return { catalog, narration, announced, fake, dispose: () => { narration.dispose(); audio.dispose(); restore(); } };
}

const approvalsFor = (takes: Take[]) => provisionalApprovals(takes, { approvedBy: 'test owner', approvedAt: '2026-12-04', scope: 'local preview only' });

describe('narration round trip with synthetic takes', () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => { for (const fn of cleanups.splice(0)) fn(); vi.restoreAllMocks(); });

  it('review -> export -> import -> play from the museum trigger path', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = workspace();
    cleanups.push(() => rmSync(w.dir, { recursive: true, force: true }));
    const takes = [w.write('arr-01', 220, { queue: 'flagged-split', reason: 'check' }), w.write('ctl-07', 330), w.write('ctl-13', 440, { queue: 'replacement-needs-listening', reason: null })];
    const approvalsPath = w.writeJson('approvals.json', approvalsFor(takes));

    // Review: arr-01 acceptable, ctl-13 needs re-render, ctl-07 never reviewed.
    const actualSha = new Map(takes.map((t) => [t.id, t.sha256]));
    const approvals = JSON.parse(readFileSync(approvalsPath, 'utf8'));
    let decisions = applyDecision(emptyDecisions(), { approvals, actualSha, id: 'arr-01', sha256: takes[0].sha256, verdict: 'acceptable' });
    decisions = applyDecision(decisions, { approvals, actualSha, id: 'ctl-13', sha256: takes[2].sha256, verdict: 'needs-rerender' });
    const reviewPath = w.writeJson('review-decisions.json', decisions);

    const run = w.runImport(approvalsPath, [reviewPath]);
    expect(run.status, run.stderr).toBe(0);
    expect(run.stdout).toMatch(/review decisions applied to 2 exact take/);
    const manifest = w.outManifest();
    expect(manifest.clips.map((c: { id: string; provisional: boolean; review: { decision: string } | null }) => [c.id, c.provisional, c.review?.decision ?? null]))
      .toEqual([['arr-01', false, 'approved'], ['ctl-07', true, null]]);
    expect(readdirSync(w.out).sort()).toEqual(['arr-01.wav', 'ctl-07.wav', 'narration-clips.json']);

    const museum = museumFrom(w.out);
    cleanups.push(museum.dispose);
    expect(await museum.narration.playOnce('arr-01')).toMatchObject({ audio: 'played', captioned: true });
    expect(museum.fake.startedSources().map((s) => s.buffer?.sourceSha256)).toEqual([takes[0].sha256]);
    expect(museum.announced[0]).toBe(ARR_01);
    expect(await museum.narration.playOnce('ctl-13')).toBeNull(); // marked Needs re-render: not in the museum
  });

  it('a replacement take needs fresh approval; an old review never carries over to it', () => {
    const w = workspace();
    cleanups.push(() => rmSync(w.dir, { recursive: true, force: true }));
    const original = w.write('arr-01', 220);
    const approvalsPath = w.writeJson('approvals.json', approvalsFor([original]));
    const approvals = JSON.parse(readFileSync(approvalsPath, 'utf8'));
    const reviewPath = w.writeJson('review.json', applyDecision(emptyDecisions(), { approvals, actualSha: new Map([['arr-01', original.sha256]]), id: 'arr-01', sha256: original.sha256, verdict: 'acceptable' }));
    expect(w.runImport(approvalsPath, [reviewPath]).status).toBe(0);
    const before = readFileSync(join(w.out, 'narration-clips.json'), 'utf8');

    const replacement = w.write('arr-01', 523); // same ID, new audio
    const refused = w.runImport(approvalsPath, [reviewPath]);
    expect(refused.status).toBe(1);
    expect(refused.stderr).toMatch(/ERROR bad-checksum arr-01/);
    expect(readFileSync(join(w.out, 'narration-clips.json'), 'utf8')).toBe(before); // nothing written

    const fresh = w.writeJson('approvals-2.json', approvalsFor([replacement]));
    const reimported = w.runImport(fresh, [reviewPath]);
    expect(reimported.status, reimported.stderr).toBe(0);
    expect(reimported.stderr).toMatch(/STALE review arr-01/);
    const clip = w.outManifest().clips[0];
    expect([clip.sha256, clip.provisional, clip.review]).toEqual([replacement.sha256, true, null]);
    expect(sha256(readFileSync(join(w.out, 'arr-01.wav')))).toBe(replacement.sha256);
  });

  it('re-importing the same batch changes nothing; dropping a clip leaves no stale file or reference', () => {
    const w = workspace();
    cleanups.push(() => rmSync(w.dir, { recursive: true, force: true }));
    const takes = [w.write('arr-01', 220), w.write('ctl-07', 330)];
    const approvalsPath = w.writeJson('approvals.json', approvalsFor(takes));
    expect(w.runImport(approvalsPath).stdout).toMatch(/copied 2, unchanged 0, removed 0 stale/);
    const first = readFileSync(join(w.out, 'narration-clips.json'), 'utf8');
    expect(w.runImport(approvalsPath).stdout).toMatch(/copied 0, unchanged 2, removed 0 stale/);
    expect(readFileSync(join(w.out, 'narration-clips.json'), 'utf8')).toBe(first);
    expect(new Set(w.outManifest().clips.map((c: { id: string }) => c.id)).size).toBe(2);

    const smaller = w.writeJson('approvals-2.json', approvalsFor([takes[0]]));
    expect(w.runImport(smaller).stdout).toMatch(/copied 0, unchanged 1, removed 1 stale/);
    expect(readdirSync(w.out).sort()).toEqual(['arr-01.wav', 'narration-clips.json']);
    expect(w.outManifest().clips.map((c: { id: string }) => c.id)).toEqual(['arr-01']);
  });

  it('missing audio after import leaves the caption usable', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const w = workspace();
    cleanups.push(() => rmSync(w.dir, { recursive: true, force: true }));
    const approvalsPath = w.writeJson('approvals.json', approvalsFor([w.write('arr-01', 220)]));
    expect(w.runImport(approvalsPath).status).toBe(0);
    unlinkSync(join(w.out, 'arr-01.wav'));
    const museum = museumFrom(w.out);
    cleanups.push(museum.dispose);
    expect(museum.catalog.get('arr-01')?.assetId).toBeNull();
    expect(await museum.narration.playOnce('arr-01')).toMatchObject({ audio: 'no-file', captioned: true });
    expect(museum.announced).toEqual([ARR_01]);
  });
});
