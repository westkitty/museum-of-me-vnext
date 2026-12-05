import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NARRATION_SCRIPT, type NarrationEntry } from '../src/content/narrationScript';

// Every one of the 250 approved script IDs is accounted for exactly once:
// wired, gated, waiting for a feature, an alternate take, or blocked with a reason.
const scriptIds = readFileSync('docs/plans/NARRATOR_SCRIPT_250_20261201.md', 'utf8')
  .split('\n')
  .map((line) => /^\d+\. `([a-z0-9-]+)` · /.exec(line)?.[1])
  .filter((id): id is string => Boolean(id));
const published = JSON.parse(readFileSync('src/assets/audio/narration/narration-clips.json', 'utf8')) as { clips: { id: string }[] };
const publishedIds = new Set(published.clips.map((c) => c.id));
const byStatus = (status: NarrationEntry['status']) => NARRATION_SCRIPT.filter((e) => e.status === status).map((e) => e.id);

describe('narration coverage', () => {
  it('accounts for every script ID exactly once, and nothing else', () => {
    expect(scriptIds).toHaveLength(250);
    const ids = NARRATION_SCRIPT.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...scriptIds].sort());
  });

  it('every exception names what is missing', () => {
    for (const e of NARRATION_SCRIPT) {
      if (e.status === 'blocked') expect(e.missing.length, e.id).toBeGreaterThan(10);
      if (e.status === 'feature') expect(e.feature.length, e.id).toBeGreaterThan(3);
      if (e.status === 'gated') expect(e.gate.length, e.id).toBeGreaterThan(10);
      if (e.status === 'alternate') expect(e.missing.length, e.id).toBeGreaterThan(10);
    }
  });

  it('every wired line ships in the published build; dormant-world lines stay out', () => {
    expect(byStatus('wired').filter((id) => !publishedIds.has(id))).toEqual([]);
    expect([...publishedIds].filter((id) => /^w\d\d-/.test(id))).toEqual([]);
    for (const id of scriptIds.filter((i) => /^w\d\d-/.test(i))) expect(NARRATION_SCRIPT.find((e) => e.id === id)?.status, id).toBe('gated');
  });

  it('reports the coverage counts', () => {
    const counts = Object.fromEntries((['wired', 'gated', 'feature', 'alternate', 'blocked'] as const).map((s) => [s, byStatus(s).length]));
    console.log('NARRATION COVERAGE', JSON.stringify(counts));
    expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(250);
  });
});
