// The museum's background score: "The Stars Remember", the owner-approved playback
// AAC (from Drive › museum_clips, SHA-256 e702fb67…2d9a), played through the
// existing MusicSession on the music bus. The visitor's Music volume, master mute,
// tab suspension and the narration duck all apply unchanged.
//
// It plays in the museum and on the island only: a pocket world (which has its
// own score) or a cinema film pauses it, keeping its place, and it resumes after.

import scoreUrl from '../assets/audio/museum-score.m4a';
import { getAsset, registerAsset } from '../assets/manifest';
import type { AudioManager } from './AudioManager';
import { MUSIC_CUE_SHEET_VERSION, type MusicCueSheet } from './cueSheet';
import type { MusicSession } from './MusicSession';

export const MUSEUM_SCORE_ASSET_ID = 'museum-score';
export const MUSEUM_SCORE_SHA256 = 'e702fb67991d3544c4c569b17baaf3166dee5b7abecaa30c61e9d31f5f2e3d9a';
export const MUSEUM_SCORE_SECONDS = 262.36;

/**
 * The track opens with about two seconds of near-silence and fades out over its last
 * seconds, so the loop skips the silent edges and crossfades the fade into the opening.
 * Not yet confirmed seamless by ear: flagged for the owner's listening review.
 */
export const MUSEUM_SCORE_LOOP = { startSeconds: 0.4, endSeconds: 261.6, crossfadeSeconds: 2.5 } as const;

export function ensureMuseumScoreRegistered(): void {
  if (getAsset(MUSEUM_SCORE_ASSET_ID)) return;
  registerAsset({
    id: 'museum-score',
    title: 'The Stars Remember — Museum of Me (playback)',
    kind: 'audio',
    source: 'original-museum',
    project: null,
    creator: 'Andrew (Museum of Me owner)',
    license: 'Owner-approved score for the Museum of Me; owned by the project.',
    url: scoreUrl,
    sourceHash: MUSEUM_SCORE_SHA256,
    processedHash: MUSEUM_SCORE_SHA256,
    budgetKB: 4300,
    streamingGroup: 'shell',
    attribution: null,
  });
}

export function museumScoreCueSheet(): MusicCueSheet {
  return {
    version: MUSIC_CUE_SHEET_VERSION,
    id: 'museum-score',
    title: 'The Stars Remember',
    durationSeconds: MUSEUM_SCORE_SECONDS,
    loop: true,
    loopRegion: { id: 'whole', ...MUSEUM_SCORE_LOOP },
    // The stem loops on the sheet's region (the engine's crossfade is scheduled from the sheet).
    stems: [{ id: 'score', assetId: MUSEUM_SCORE_ASSET_ID, loop: true }],
  };
}

export type MuseumScoreState = 'idle' | 'loading' | 'ready' | 'failed';

export interface MuseumScoreContext {
  /** A pocket world (with its own score) is active. */
  readonly inPocketWorld: boolean;
  /** A cinema film is playing. */
  readonly filmPlaying: boolean;
}

export class MuseumScore {
  private session: MusicSession | null = null;
  private loadState: MuseumScoreState = 'idle';
  private started = false;
  private paused = false;

  constructor(private readonly audio: AudioManager) {
    ensureMuseumScoreRegistered();
  }

  get state(): MuseumScoreState { return this.loadState; }
  get isReady(): boolean { return this.loadState === 'ready'; }
  get isPlaying(): boolean { return this.started && !this.paused && this.session?.state === 'playing'; }
  get position(): number | null { return this.session ? this.session.snapshot().positionSeconds ?? null : null; }

  /** Decode the score. Needs a running audio system; with sound off nothing is loaded. */
  async prepare(): Promise<boolean> {
    if (this.loadState === 'loading' || this.loadState === 'ready') return this.loadState === 'ready';
    if (!this.audio.isAudioAvailable) return false;
    this.loadState = 'loading';
    this.session ??= this.audio.createMusicSession(museumScoreCueSheet());
    const ok = await this.session.load({ forceAudioLoad: true }).catch(() => false);
    this.loadState = ok ? 'ready' : 'failed';
    return ok;
  }

  /** Try a failed load again (the visitor chose "Try again"). */
  retry(): void {
    if (this.loadState === 'failed') this.loadState = 'idle';
  }

  /** Call every frame. Plays when sound is on and the visitor is in the museum or on the island. */
  update(ctx: MuseumScoreContext): void {
    // Only when music is actually audible: with Music at 0 the score is never decoded.
    const volumes = this.audio.getVolumes();
    const soundOn = this.audio.isAudioAvailable && volumes.master > 0 && volumes.music > 0;
    if (soundOn && this.loadState === 'idle') void this.prepare();
    if (!this.session || this.loadState !== 'ready') return;
    const elsewhere = ctx.inPocketWorld || ctx.filmPlaying;
    if (!this.started) {
      if (soundOn && !elsewhere) { this.started = true; void this.session.play(); }
      return;
    }
    if (elsewhere && !this.paused) { this.paused = true; this.session.pause(); }
    else if (!elsewhere && this.paused) { this.paused = false; void this.session.resume(); }
  }

  dispose(): void {
    this.session?.dispose();
    this.session = null;
  }
}
