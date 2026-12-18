import { describe, expect, it } from 'vitest';
import { NarrationPreloader } from '../src/audio/NarrationPreloader';

function fakeLoader() {
  const providers = new Map<string, (ctx: { decodeAudioData(b: ArrayBuffer): Promise<unknown> }) => unknown>();
  return {
    providers,
    hasMemoryBuffer: (id: string) => providers.has(id),
    registerMemoryBuffer: (id: string, p: unknown) => { providers.set(id, p as never); return () => providers.delete(id); },
  };
}

describe('NarrationPreloader', () => {
  it('downloads in order, a few at a time, keeps compressed bytes and decodes only on demand', async () => {
    const loader = fakeLoader();
    const requested: string[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const fetchFn = (async (url: string) => {
      requested.push(url);
      inFlight++; maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((r) => setTimeout(r, 1));
      inFlight--;
      if (url.endsWith('missing')) return new Response('', { status: 404 });
      return new Response(new Uint8Array(100));
    }) as unknown as typeof fetch;
    const pre = new NarrationPreloader(loader as never, (id) => `/assets/${id}`, fetchFn, 2);
    const result = await pre.preload(['a', 'b', 'missing', 'c']);
    expect(requested.slice(0, 2)).toEqual(['/assets/a', '/assets/b']);
    expect(maxInFlight).toBeLessThanOrEqual(2);
    expect(result).toEqual({ ready: 3, bytes: 300, failed: ['missing'] });
    expect([...loader.providers.keys()].sort()).toEqual(['a', 'b', 'c']);
    // Nothing is decoded until a line plays.
    let decodes = 0;
    const ctx = { decodeAudioData: async (b: ArrayBuffer) => { decodes++; return b.byteLength; } };
    expect(decodes).toBe(0);
    expect(await loader.providers.get('a')!(ctx)).toBe(100);
    expect(await loader.providers.get('a')!(ctx)).toBe(100); // a fresh copy each time (decode detaches)
    expect(decodes).toBe(2);
    // A second preload does not fetch again.
    requested.length = 0;
    await pre.preload(['a', 'b', 'c']);
    expect(requested).toEqual([]);
  });
});
