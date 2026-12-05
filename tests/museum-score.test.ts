import { describe, expect, it } from 'vitest';
import { MUSEUM_SCORE_LOOP, MuseumScore, ensureMuseumScoreRegistered, museumScoreCueSheet } from '../src/audio/MuseumScore';
import { validateMusicCueSheet } from '../src/audio/cueSheet';
import type { AudioManager } from '../src/audio/AudioManager';

function fakeAudio(loadResult = true) {
  const calls: string[] = [];
  let master = 0;
  let music = 0.5;
  let available = false;
  let state = 'idle';
  const session = {
    get state() { return state; },
    load: async () => { calls.push('load'); return loadResult; },
    play: async () => { calls.push('play'); state = 'playing'; return true; },
    pause: () => { calls.push('pause'); state = 'paused'; },
    resume: async () => { calls.push('resume'); state = 'playing'; return true; },
    snapshot: () => ({ positionSeconds: 12 }),
    dispose: () => { calls.push('dispose'); },
  };
  const audio = {
    get isAudioAvailable() { return available; },
    getVolumes: () => ({ master, ambience: 0, music, sfx: 1 }),
    createMusicSession: () => { calls.push('create'); return session; },
  };
  return {
    audio: audio as unknown as AudioManager,
    calls,
    soundOn: () => { available = true; master = 1; },
    musicOff: () => { music = 0; },
  };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('MuseumScore', () => {
  it('is a valid looping cue sheet that skips the silent edges', () => {
    ensureMuseumScoreRegistered();
    const sheet = museumScoreCueSheet();
    expect(validateMusicCueSheet(sheet)).toMatchObject({ ok: true });
    expect(sheet.stems).toHaveLength(1);
    expect(MUSEUM_SCORE_LOOP.startSeconds).toBeGreaterThan(0);
    expect(MUSEUM_SCORE_LOOP.endSeconds).toBeLessThan(262.36);
  });

  it('loads nothing while silent; decodes when sound is on; plays only when ready and in the museum', async () => {
    const f = fakeAudio();
    const score = new MuseumScore(f.audio);
    score.update({ inPocketWorld: false, filmPlaying: false });
    await flush();
    expect(f.calls).toEqual([]);                        // silent entry: no download, no decode
    f.soundOn();
    score.update({ inPocketWorld: true, filmPlaying: false });   // in a pocket world: decode, but don't start
    await flush();
    expect(score.isReady).toBe(true);
    score.update({ inPocketWorld: true, filmPlaying: false });
    expect(f.calls).toEqual(['create', 'load']);
    score.update({ inPocketWorld: false, filmPlaying: false });
    expect(f.calls.at(-1)).toBe('play');
  });

  it('pauses for a pocket world or a film and resumes in place, never restarting', async () => {
    const f = fakeAudio();
    const score = new MuseumScore(f.audio);
    f.soundOn();
    score.update({ inPocketWorld: false, filmPlaying: false }); await flush();
    score.update({ inPocketWorld: false, filmPlaying: false });
    score.update({ inPocketWorld: false, filmPlaying: true });
    score.update({ inPocketWorld: false, filmPlaying: true });
    score.update({ inPocketWorld: false, filmPlaying: false });
    score.update({ inPocketWorld: true, filmPlaying: false });
    score.update({ inPocketWorld: false, filmPlaying: false });
    expect(f.calls).toEqual(['create', 'load', 'play', 'pause', 'resume', 'pause', 'resume']);
  });

  it('a failed load is reported, and is retried only when asked', async () => {
    const f = fakeAudio(false);
    const score = new MuseumScore(f.audio);
    f.soundOn();
    score.update({ inPocketWorld: false, filmPlaying: false }); await flush();
    expect(score.state).toBe('failed');
    score.update({ inPocketWorld: false, filmPlaying: false }); await flush();
    expect(f.calls.filter((c) => c === 'load')).toHaveLength(1);
    score.retry();
    score.update({ inPocketWorld: false, filmPlaying: false }); await flush();
    expect(f.calls.filter((c) => c === 'load')).toHaveLength(2);
  });

  it('with Music at 0 the score is never decoded', async () => {
    const f = fakeAudio();
    const score = new MuseumScore(f.audio);
    f.soundOn(); f.musicOff();
    score.update({ inPocketWorld: false, filmPlaying: false }); await flush();
    expect(f.calls).toEqual([]);
  });
});

