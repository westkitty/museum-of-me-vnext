import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { AssetRecord } from '../../src/assets/manifest';

/** A short mono 16-bit PCM WAV sine tone; `hz` changes the bytes (and checksum). */
export function syntheticWav(hz: number, seconds = 0.25, rate = 8000): Buffer {
  const samples = Math.round(seconds * rate);
  const data = Buffer.alloc(samples * 2);
  for (let i = 0; i < samples; i++) data.writeInt16LE(Math.round(Math.sin((2 * Math.PI * hz * i) / rate) * 8000), i * 2);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'latin1'); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8, 'latin1');
  header.write('fmt ', 12, 'latin1'); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * 2, 28); header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36, 'latin1'); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

export const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** A decoded buffer that remembers the checksum of the bytes it came from. */
export interface FakeBuffer { readonly duration: number; readonly sourceSha256: string }

export interface FakeSource {
  buffer: FakeBuffer | null;
  onended: (() => void) | null;
  started: boolean;
  stopped: boolean;
  connect<T>(node: T): T;
  disconnect(): void;
  start(): void;
  stop(): void;
}

/**
 * Just enough of AudioContext for the real AudioManager and AudioAssetLoader:
 * decodeAudioData reads the WAV header for duration and tags the buffer with
 * the checksum of its bytes, so a test can see exactly which clip started.
 */
export function makeFakeAudioContext() {
  const sources: FakeSource[] = [];
  const stats = { suspends: 0, resumes: 0, decodes: 0 };
  const param = () => {
    const p = { value: 0, setValueAtTime: () => p, linearRampToValueAtTime: () => p, cancelScheduledValues: () => p, exponentialRampToValueAtTime: () => p };
    return p;
  };
  const node = () => {
    const n = { gain: param(), frequency: param(), detune: param(), Q: param(), type: '', connect: <T>(target: T) => target ?? n, disconnect: () => {}, start: () => {}, stop: () => {} };
    return n;
  };
  const ctx = {
    state: 'running' as AudioContextState,
    destination: {},
    currentTime: 0,
    sampleRate: 8000,
    createGain: node,
    createBiquadFilter: node,
    createOscillator: node,
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource(): FakeSource {
      const source: FakeSource = {
        buffer: null, onended: null, started: false, stopped: false,
        connect: <T>(target: T) => target,
        disconnect: () => {},
        start() { source.started = true; },
        stop() { source.stopped = true; },
      };
      sources.push(source);
      return source;
    },
    async decodeAudioData(raw: ArrayBuffer): Promise<FakeBuffer> {
      stats.decodes++;
      const bytes = new Uint8Array(raw);
      const view = new DataView(raw);
      if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'RIFF') throw new Error('not a WAV');
      const rate = view.getUint32(24, true);
      const dataBytes = view.getUint32(40, true);
      return { duration: dataBytes / (rate * 2), sourceSha256: sha256(bytes) };
    },
    suspend: async () => { stats.suspends++; ctx.state = 'suspended'; },
    resume: async () => { stats.resumes++; ctx.state = 'running'; },
    close: async () => { ctx.state = 'closed'; },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const startedSources = () => sources.filter((s) => s.started);
  return { ctx, sources, startedSources, stats };
}

/** Installs `ctx` as window.AudioContext for AudioManager.start() in the node test environment. */
export function installAudioContext(ctx: unknown): () => void {
  const g = globalThis as unknown as { window?: Record<string, unknown> };
  const hadWindow = 'window' in g;
  if (!g.window) g.window = globalThis as unknown as Record<string, unknown>;
  const win = g.window;
  const previous = win.AudioContext;
  win.AudioContext = function FakeAudioContext() { return ctx; } as unknown;
  return () => {
    win.AudioContext = previous;
    if (!hadWindow) delete g.window;
  };
}

/** fetch() over local file paths: 404 when the file is gone. Counts calls. */
export function fileFetch() {
  const calls: string[] = [];
  const fetchFn = (async (input: RequestInfo | URL) => {
    const path = String(input);
    calls.push(path);
    if (!existsSync(path)) return new Response(null, { status: 404 });
    return new Response(readFileSync(path));
  }) as typeof fetch;
  return { fetchFn, calls };
}

/** A local asset registry, standing in for src/assets/manifest.ts in tests. */
export function localRegistry() {
  const records = new Map<string, AssetRecord>();
  return {
    register: (record: AssetRecord) => { records.set(record.id, record); },
    resolve: (id: string) => records.get(id),
    records,
  };
}
