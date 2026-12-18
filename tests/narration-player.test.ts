import { mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../src/audio/AudioManager';
import { NarrationPlayer, captionSeconds } from '../src/audio/NarrationPlayer';
import { buildNarrationCatalog, NARRATION_CLIPS_SCHEMA } from '../src/audio/narrationCatalog';
import { fileFetch, installAudioContext, localRegistry, makeFakeAudioContext, sha256, syntheticWav } from './helpers/narrationHarness';

// Isolated harness: the real AudioManager and AudioAssetLoader, a fake
// AudioContext, synthetic WAVs on disk, and the importer's manifest shape.
const CAPTIONS = {
  'arr-01': 'Good evening, and welcome to the Museum of Me. You have arrived on time. Everyone does.',
  'ctl-07': 'Your visitor menu.',
  'ctl-13': 'Your passport.',
} as const;

function setup({ withFiles = ['arr-01', 'ctl-07'] as string[], subtitles = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'museum-narration-player-'));
  const shas: Record<string, string> = {};
  const urls: Record<string, string> = {};
  for (const [i, id] of withFiles.entries()) {
    const bytes = syntheticWav(220 + i * 110);
    writeFileSync(join(dir, `${id}.wav`), bytes);
    shas[id] = sha256(bytes);
    urls[`${id}.wav`] = join(dir, `${id}.wav`);
  }
  const manifest = {
    schema: NARRATION_CLIPS_SCHEMA,
    clips: Object.entries(CAPTIONS).map(([id, caption]) => ({ id, file: `${id}.wav`, sha256: shas[id] ?? '0'.repeat(64), bytes: 0, caption })),
  };
  const registry = localRegistry();
  const catalog = buildNarrationCatalog(manifest, urls, registry.register);
  const { fetchFn, calls } = fileFetch();
  const fake = makeFakeAudioContext();
  const restore = installAudioContext(fake.ctx);
  const audio = new AudioManager({ fetchFn, resolveAsset: registry.resolve });
  const announced: { text: string; seconds: number }[] = [];
  const captions = { announce: (text: string, seconds: number) => { announced.push({ text, seconds }); }, subtitlesEnabled: () => subtitles };
  const narration = new NarrationPlayer(audio, captions, catalog);
  const cleanup = () => { narration.dispose(); audio.dispose(); restore(); rmSync(dir, { recursive: true, force: true }); };
  return { dir, shas, audio, narration, announced, calls, fake, cleanup };
}

const unmute = (audio: AudioManager) => { audio.start(); audio.setVolumes(1, 0, 0, 1); };

describe('NarrationPlayer through the existing AudioManager / AudioAssetLoader', () => {
  let env: ReturnType<typeof setup>;
  beforeEach(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => { env?.cleanup(); vi.restoreAllMocks(); });

  it('plays exactly the right clip, captioned before the audio arrives', async () => {
    env = setup();
    unmute(env.audio);
    const pending = env.narration.play('arr-01');
    expect(env.announced.map((a) => a.text)).toEqual([CAPTIONS['arr-01']]); // caption first, synchronously
    const outcome = await pending;
    expect(outcome).toMatchObject({ id: 'arr-01', audio: 'played', captioned: true });
    const started = env.fake.startedSources();
    expect(started).toHaveLength(1);
    expect(started[0].buffer?.sourceSha256).toBe(env.shas['arr-01']);
    expect(env.calls).toEqual([join(env.dir, 'arr-01.wav')]);
    expect(env.announced.at(-1)!.seconds).toBeGreaterThanOrEqual(captionSeconds(CAPTIONS['arr-01']));
  });

  it('starts muted by default: caption only, nothing fetched', async () => {
    env = setup();
    env.audio.start(); // master volume stays 0, as in DEFAULT_PREFERENCES
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'muted', captioned: true });
    expect(env.calls).toEqual([]);
    expect(env.fake.startedSources()).toHaveLength(0);
  });

  it('with captions off and sound muted, shows and plays nothing', async () => {
    env = setup({ subtitles: false });
    env.audio.start();
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'muted', captioned: false });
    expect(env.announced).toEqual([]);
    expect(env.calls).toEqual([]);
  });

  it('before sound is unlocked, the caption still shows', async () => {
    env = setup();
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'unavailable', captioned: true });
  });

  it('an approved line without its file keeps the caption', async () => {
    env = setup({ withFiles: ['arr-01'] });
    unmute(env.audio);
    expect(await env.narration.play('ctl-07')).toMatchObject({ audio: 'no-file', captioned: true });
    expect(env.announced.map((a) => a.text)).toEqual([CAPTIONS['ctl-07']]);
  });

  it('a clip that fails to load falls back to its caption without throwing, and the next line still plays', async () => {
    env = setup();
    unmute(env.audio);
    unlinkSync(join(env.dir, 'arr-01.wav'));
    const failed = await env.narration.play('arr-01');
    expect(failed).toMatchObject({ audio: 'failed', captioned: true });
    expect(failed?.error).toMatch(/HTTP 404/);
    expect(await env.narration.play('ctl-07')).toMatchObject({ audio: 'played' });
  });

  it('a newer line interrupts one still loading; stop() silences one playing', async () => {
    env = setup();
    unmute(env.audio);
    const first = env.narration.play('arr-01');
    const second = env.narration.play('ctl-07');
    expect(await first).toMatchObject({ audio: 'interrupted' });
    expect(await second).toMatchObject({ audio: 'played' });
    const started = env.fake.startedSources();
    expect(started.map((s) => s.buffer?.sourceSha256)).toEqual([env.shas['ctl-07']]);
    env.narration.stop();
    expect(started[0].stopped).toBe(true);
    expect(env.narration.isSpeaking).toBe(false);
  });

  it('replay says the last line again; playOnce says each line once until reset', async () => {
    env = setup();
    unmute(env.audio);
    expect(await env.narration.playOnce('arr-01')).toMatchObject({ audio: 'played' });
    expect(await env.narration.playOnce('arr-01')).toBeNull();
    expect(await env.narration.replay()).toMatchObject({ id: 'arr-01', audio: 'played' });
    env.narration.resetHeard();
    expect(await env.narration.playOnce('arr-01')).toMatchObject({ audio: 'played' });
    expect(env.fake.startedSources().map((s) => s.buffer?.sourceSha256)).toEqual(Array(3).fill(env.shas['arr-01']));
  });

  it('lines outside the catalog (unapproved script lines) are never shown or played', async () => {
    env = setup();
    unmute(env.audio);
    expect(await env.narration.play('arr-02')).toBeNull();
    expect(await env.narration.playOnce('arr-02')).toBeNull();
    expect(env.announced).toEqual([]);
  });

  it('keeps the existing mute and lifecycle behaviour: muting later and tab suspension', async () => {
    env = setup();
    unmute(env.audio);
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'played' });
    const suspendsBefore = env.fake.stats.suspends;
    env.audio.suspendForLifecycle('hidden');
    expect(env.fake.ctx.state).toBe('suspended'); // the shared context, so the playing line pauses with it
    expect(env.fake.stats.suspends).toBe(suspendsBefore + 1);
    env.audio.resumeFromLifecycle('visible');
    await Promise.resolve();
    expect(env.fake.stats.resumes).toBeGreaterThan(0);
    env.audio.setVolumes(0, 0, 0, 1);
    expect(env.audio.buses.master?.gain.value).toBe(0);
    expect(await env.narration.play('ctl-07')).toMatchObject({ audio: 'muted' });
    expect(env.fake.startedSources()).toHaveLength(1); // nothing new started while muted
  });

  it('ducks the soundtrack only while a line is audible, and restores it after', async () => {
    env = setup({ withFiles: ['arr-01'] });
    env.audio.start();
    env.audio.setVolumes(1, 0.6, 0.8, 1);
    const level = () => ({ ambience: env.audio.buses.ambience?.gain.value, music: env.audio.buses.music?.gain.value });
    expect(level()).toEqual({ ambience: 0.6, music: 0.8 });
    expect(await env.narration.play('ctl-07')).toMatchObject({ audio: 'no-file' }); // caption only: no duck
    expect(env.audio.narrationDucked).toBe(false);
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'played' });
    expect(env.audio.narrationDucked).toBe(true);
    expect(level()).toEqual({ ambience: 0.3, music: 0.4 });
    env.audio.setVolumes(1, 0.6, 1, 1);                // a volume change while ducked stays ducked
    expect(level()).toEqual({ ambience: 0.3, music: 0.5 });
    env.fake.startedSources()[0].onended?.();          // the line ends
    expect(env.audio.narrationDucked).toBe(false);
    expect(level()).toEqual({ ambience: 0.6, music: 1 });
    expect(await env.narration.play('arr-01')).toMatchObject({ audio: 'played' });
    env.narration.stop();                              // stopped: restored too
    expect(env.audio.narrationDucked).toBe(false);
  });
});
