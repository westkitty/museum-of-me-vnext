import { expect, it, vi } from 'vitest';
import { hasPocketScore, PocketAudio } from '../src/audio/PocketAudio';
import { PRODUCTION_ACTIVE_WORLDS } from '../src/world/pocket/productionWorlds';

function setup() {
  const voice = { stop: vi.fn(), play: vi.fn(async () => null), registerClip: vi.fn() };
  return { voice, audio: new PocketAudio(voice) };
}

it('reserves the music bus only for the lagoon and supplies missing entry dialogue', () => {
  expect(hasPocketScore(null)).toBe(false);
  for (const id of PRODUCTION_ACTIVE_WORLDS) {
    const { voice, audio } = setup();
    expect(hasPocketScore(id)).toBe(id === 'W01');
    audio.sync(null);
    expect(voice.stop).not.toHaveBeenCalled();
    audio.sync(id);
    audio.sync(id);
    if (['W01', 'W02', 'W09'].includes(id)) {
      expect(voice.play).not.toHaveBeenCalled();
      continue;
    }
    expect(voice.play.mock.calls).toEqual([['pkt-03']]);
    audio.sync(null);
    audio.sync(id);
    expect(voice.play.mock.calls).toEqual([['pkt-03'], ['pkt-07']]);
  }
});

it('allows replay and revisits without leaking a voice across the exit', () => {
  const { voice, audio } = setup();
  const clip = { id: 'w02-01', url: 'fern.m4a', sha256: '0'.repeat(64), caption: 'The fern island.' };
  audio.sync('W02');
  audio.cue(clip);
  audio.cue(clip);
  expect(voice.play).toHaveBeenCalledTimes(1);
  audio.replay();
  expect(voice.play).toHaveBeenCalledTimes(2);
  audio.sync(null);
  expect(voice.stop).toHaveBeenCalledTimes(2);
  audio.replay();
  audio.cue(clip);
  expect(voice.play).toHaveBeenCalledTimes(2);
  audio.sync('W02');
  audio.cue(clip);
  expect(voice.play).toHaveBeenCalledTimes(3);
});
