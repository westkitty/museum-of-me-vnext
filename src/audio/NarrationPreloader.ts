// Downloads the visitor-route narration ahead of time, so a line is ready before
// the visitor can reach its cue (no download starts when they step into a place).
//
// Only the compressed bytes are kept in memory (about 20 KB a line); each line is
// decoded when it plays, through the AudioAssetLoader's memory provider, and the
// loader's lease releases the decoded buffer when the line ends. A line whose
// download failed simply falls back to the loader's normal on-demand fetch.

import type { AudioAssetLoader } from './AudioAssetLoader';

export interface PreloadResult {
  readonly ready: number;
  readonly bytes: number;
  readonly failed: readonly string[];
}

export class NarrationPreloader {
  private readonly registered = new Set<string>();
  private result: PreloadResult | null = null;

  constructor(
    private readonly loader: Pick<AudioAssetLoader, 'registerMemoryBuffer' | 'hasMemoryBuffer'>,
    private readonly urlFor: (assetId: string) => string | undefined,
    private readonly fetchFn: typeof fetch = (input, init) => globalThis.fetch(input, init),
    private readonly concurrency = 3,
  ) {}

  get status(): PreloadResult | null {
    return this.result;
  }

  /** Fetch the given assets in order, a few at a time. Resolves when all have settled. */
  async preload(assetIds: readonly string[], signal?: AbortSignal): Promise<PreloadResult> {
    const queue = assetIds.filter((id) => !this.registered.has(id) && !this.loader.hasMemoryBuffer(id));
    let ready = 0;
    let bytes = 0;
    const failed: string[] = [];
    const worker = async () => {
      for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
        if (signal?.aborted) return;
        const url = this.urlFor(id);
        try {
          if (!url) throw new Error('no url');
          const response = await this.fetchFn(url, { signal });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.arrayBuffer();
          if (this.loader.hasMemoryBuffer(id)) continue;
          // Slice per decode: decodeAudioData detaches the buffer it is given.
          this.loader.registerMemoryBuffer(id, (ctx) => ctx.decodeAudioData(data.slice(0)));
          this.registered.add(id);
          ready++;
          bytes += data.byteLength;
        } catch {
          if (!signal?.aborted) failed.push(id);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, this.concurrency) }, worker));
    this.result = { ready, bytes, failed };
    return this.result;
  }
}
