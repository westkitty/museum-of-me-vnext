import { ResourceScope } from '../assets/ResourceScope';
import { getAsset, registerRuntimeAsset } from '../assets/manifest';
import type { AudioAssetLoader } from './AudioAssetLoader';
import type { AudioBuses, AudioVolumes } from './AudioManager';
import type { NarrationCatalog, NarrationLine } from './narrationCatalog';

/** The slice of the existing AudioManager narration needs; nothing more. */
export interface NarrationAudio {
  readonly context: AudioContext | null;
  readonly buses: AudioBuses;
  readonly assetLoader: Pick<AudioAssetLoader, 'load'>;
  readonly isAudioAvailable: boolean;
  getVolumes(): AudioVolumes;
  /** Dip the soundtrack while a line is audible (AudioManager.setNarrationDuck). */
  setNarrationDuck?(active: boolean): void;
}

export interface NarrationCaptions {
  announce(text: string, seconds: number): void;
  subtitlesEnabled(): boolean;
}

export type NarrationAudioResult =
  | 'played'          // the clip started through the existing audio graph
  | 'muted'           // master or effects volume is zero: nothing fetched
  | 'unavailable'     // sound not started or no AudioContext
  | 'no-file'         // approved line whose clip file is not present
  | 'failed'          // the clip could not be loaded or decoded
  | 'interrupted';    // a newer line, stop() or dispose() replaced it first

export interface NarrationOutcome {
  readonly id: string;
  readonly audio: NarrationAudioResult;
  readonly captioned: boolean;
  readonly durationSeconds: number | null;
  readonly error: string | null;
}

const MAX_HISTORY = 32;

/** Caption time when the clip's own length is unknown: about 2.6 words a second. */
export function captionSeconds(caption: string): number {
  const words = caption.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(14, Math.max(4, words / 2.6 + 1.5));
}

/**
 * Says approved narrator lines through the museum's existing audio system:
 * clips come from AudioManager's AudioAssetLoader (manifest-governed, local
 * only, cancellable) and play on its effects bus, so master mute, effects
 * volume and lifecycle suspension all apply unchanged. The caption is shown
 * first and does not depend on audio; a missing, muted or failed clip leaves
 * the caption alone. Nothing here is awaited by movement or world changes.
 */
export class NarrationPlayer {
  private catalog: Map<string, NarrationLine>;
  private generation = 0;
  private current: { source: AudioBufferSourceNode | null; gain: GainNode | null; scope: ResourceScope; abort: AbortController } | null = null;
  private lastId: string | null = null;
  private readonly heard = new Set<string>();
  private disposed = false;
  readonly history: NarrationOutcome[] = [];

  constructor(
    private readonly audio: NarrationAudio,
    private readonly captions: NarrationCaptions,
    catalog: NarrationCatalog,
  ) {
    this.catalog = new Map(catalog);
  }

  setCatalog(catalog: NarrationCatalog): void {
    this.catalog = new Map(catalog);
  }

  /** Register a lazy pocket-world narrator clip on demand. */
  registerClip(clip: { id: string; url: string; caption: string; sha256: string }): void {
    const assetId = `narration-${clip.id}`;
    if (!getAsset(assetId)) {
      registerRuntimeAsset({
        id: assetId,
        title: `Narrator line ${clip.id}`,
        kind: 'audio',
        source: 'original-museum',
        project: null,
        creator: 'Museum of Me narrator (owner-commissioned)',
        license: 'Owner-approved narration for the museum.',
        url: clip.url,
        processedHash: clip.sha256,
        budgetKB: 25,
        streamingGroup: 'shell',
        attribution: null,
      });
    }
    this.catalog.set(clip.id, {
      id: clip.id,
      caption: clip.caption,
      assetId,
      sha256: clip.sha256,
      provisional: false,
      reviewFlag: null,
    });
  }

  get lineCount(): number {
    return this.catalog.size;
  }

  get lastLineId(): string | null {
    return this.lastId;
  }

  get isSpeaking(): boolean {
    return Boolean(this.current?.source);
  }

  has(id: string): boolean {
    return this.catalog.has(id);
  }

  /** The audio asset for a line in the current catalog, if it has a clip. */
  assetIdFor(id: string): string | null {
    return this.catalog.get(id)?.assetId ?? null;
  }

  /** Plays a line the first time its trigger fires in this visit; later calls do nothing. */
  playOnce(id: string): Promise<NarrationOutcome | null> {
    if (this.heard.has(id) || !this.catalog.has(id)) return Promise.resolve(null);
    this.heard.add(id);
    return this.play(id);
  }

  /** Says the last line again. */
  replay(): Promise<NarrationOutcome | null> {
    return this.lastId ? this.play(this.lastId) : Promise.resolve(null);
  }

  /** Forget which lines were heard, so each may play once more. */
  resetHeard(): void {
    this.heard.clear();
  }

  /** Stop the current line (its caption fades on its own timer). */
  stop(): void {
    this.generation++;
    const current = this.current;
    this.current = null;
    if (!current) return;
    current.abort.abort();
    if (current.source) {
      current.source.onended = null;
      try { current.source.stop(); } catch { /* already stopped */ }
      try { current.source.disconnect(); } catch { /* already disconnected */ }
    }
    try { current.gain?.disconnect(); } catch { /* already disconnected */ }
    current.scope.dispose();
    if (current.source) this.audio.setNarrationDuck?.(false);
  }

  async play(id: string): Promise<NarrationOutcome | null> {
    const line = this.catalog.get(id);
    if (!line || this.disposed) return null;
    this.stop();
    const generation = this.generation;
    this.lastId = id;
    const captioned = this.captions.subtitlesEnabled();
    if (captioned) this.captions.announce(line.caption, captionSeconds(line.caption));

    const finish = (audio: NarrationAudioResult, durationSeconds: number | null = null, error: string | null = null): NarrationOutcome => {
      const outcome = { id, audio, captioned, durationSeconds, error };
      this.history.push(outcome);
      if (this.history.length > MAX_HISTORY) this.history.shift();
      return outcome;
    };

    const ctx = this.audio.context;
    const bus = this.audio.buses.sfx;
    if (!this.audio.isAudioAvailable || !ctx || !bus) return finish('unavailable');
    const volumes = this.audio.getVolumes();
    if (volumes.master <= 0 || volumes.sfx <= 0) return finish('muted');
    if (ctx.state !== 'running') return finish('unavailable');
    if (!line.assetId) return finish('no-file');

    const scope = new ResourceScope(`narration:${id}`);
    const abort = new AbortController();
    this.current = { source: null, gain: null, scope, abort };
    let buffer: AudioBuffer;
    try {
      buffer = await this.audio.assetLoader.load(line.assetId, scope, abort.signal);
    } catch (error) {
      if (generation !== this.generation) return finish('interrupted');
      this.current = null;
      scope.dispose();
      const message = error instanceof Error ? error.message : String(error);
      console.warn(`[Narration] ${id}: audio unavailable, caption only`, message);
      return finish('failed', null, message);
    }
    if (generation !== this.generation || this.disposed) {
      scope.dispose();
      return finish('interrupted');
    }

    const gain = ctx.createGain();
    gain.gain.value = 1;
    gain.connect(bus);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(gain);
    source.onended = () => {
      if (this.current?.source !== source) return;
      this.current = null;
      try { gain.disconnect(); } catch { /* already disconnected */ }
      scope.dispose();
      this.audio.setNarrationDuck?.(false);
    };
    this.current = { source, gain, scope, abort };
    try {
      source.start();
    } catch (error) {
      if (this.current?.source === source) this.current = null;
      try { gain.disconnect(); } catch { /* already disconnected */ }
      scope.dispose();
      const message = error instanceof Error ? error.message : String(error);
      return finish('failed', null, message);
    }
    this.audio.setNarrationDuck?.(true);
    if (captioned) this.captions.announce(line.caption, Math.max(captionSeconds(line.caption), buffer.duration + 1));
    return finish('played', buffer.duration);
  }

  dispose(): void {
    this.stop();
    this.disposed = true;
  }
}
