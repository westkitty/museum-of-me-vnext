import type { AssetRecord } from '../assets/manifest';
import type { ZoneId } from '../world/layout';
import { AudioAssetLoader } from './AudioAssetLoader';
import type { MusicCueSheet } from './cueSheet';
import {
  MusicSession,
  type CreateMusicSessionOptions,
  type MusicCueDescriptionEvent,
  type MusicSessionHost,
} from './MusicSession';

interface ZoneBed {
  readonly base: number;
  readonly cutoff: number;
  readonly level: number;
  readonly noise: number;
  readonly label: string;
}

/**
 * Wing ambience: one identity per wing, not one track per exhibit. Playback
 * starts only after a visitor gesture and the default master gain is zero.
 */
const BEDS: Record<ZoneId, ZoneBed> = {
  rotunda:   { base: 62,  cutoff: 520, level: 0.42, noise: 0.10, label: 'A wide stone room under glass' },
  balcony:   { base: 68,  cutoff: 620, level: 0.34, noise: 0.09, label: 'The gallery above the atrium' },
  north:     { base: 46,  cutoff: 340, level: 0.50, noise: 0.06, label: 'Low celestial tone' },
  east:      { base: 96,  cutoff: 900, level: 0.30, noise: 0.13, label: 'Quiet electronics' },
  south:     { base: 74,  cutoff: 700, level: 0.36, noise: 0.11, label: 'Warm room, distant activity' },
  west:      { base: 54,  cutoff: 400, level: 0.24, noise: 0.07, label: 'Near-silence, paper and wood' },
  media:     { base: 88,  cutoff: 780, level: 0.32, noise: 0.09, label: 'Treated studio room tone' },
  infra:     { base: 41,  cutoff: 300, level: 0.44, noise: 0.16, label: 'Low machine hum' },
  plaza:     { base: 110, cutoff: 1400, level: 0.26, noise: 0.22, label: 'Outside, open air' },
  sanctuary: { base: 58,  cutoff: 260, level: 0.20, noise: 0.04, label: 'Very quiet' },
  // Room tone only (no music): a hushed, carpeted auditorium.
  cinema:    { base: 52,  cutoff: 240, level: 0.14, noise: 0.03, label: 'A hushed, carpeted auditorium' },
  // WorldsVault graybox (development opt-in): silent by design. Its acoustic
  // discovery is a separate, unstarted piece of work, not part of this bed.
  worldsvault: { base: 40, cutoff: 200, level: 0, noise: 0, label: 'Silence below the museum' },
};

const CROSSFADE_SECONDS = 2.2;

interface Voice {
  readonly gain: GainNode;
  readonly stop: () => void;
  /** Outstanding cleanup timer scheduled for when this bed fades out;
   *  cancelled if the visitor re-enters the zone before it fires. */
  cleanupTimer: ReturnType<typeof setTimeout> | null;
}

export interface AudioManagerOptions {
  readonly fetchFn?: typeof fetch;
  readonly resolveAsset?: (assetId: string) => AssetRecord | undefined;
}

export interface AudioVolumes {
  readonly master: number;
  readonly ambience: number;
  readonly music: number;
  readonly sfx: number;
}

export interface AudioBuses {
  readonly master: GainNode | null;
  readonly ambience: GainNode | null;
  readonly sfx: GainNode | null;
  readonly music: GainNode | null;
}

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

/** About −6 dB under narration. */
export const NARRATION_DUCK = 0.5;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambienceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private readonly voices = new Map<ZoneId, Voice>();

  private currentZone: ZoneId | null = null;
  private masterVolume = 0;
  private ambienceVolume = 0;
  private musicVolume = 0;
  private sfxVolume = 1;
  /** Multiplier on ambience and music while narration is audible (1 = not ducked). */
  private narrationDuck = 1;
  private started = false;
  private museumAmbiencePaused = false;
  private lifecycleSuspended = false;

  private readonly loader: AudioAssetLoader;
  private readonly musicSessions = new Set<MusicSession>();
  private readonly musicDescriptionListeners = new Set<(event: MusicCueDescriptionEvent) => void>();
  private readonly musicStateListeners = new Set<() => void>();
  private ctxStateListener: (() => void) | null = null;

  private readonly sessionHost: MusicSessionHost = {
    getContext: () => this.ctx,
    getMusicBus: () => this.musicGain,
    isMusicAudible: () => this.isMusicAudible(),
    isLifecycleSuspended: () => this.lifecycleSuspended,
    getAssetLoader: () => this.loader,
    onSessionDisposed: (session) => {
      this.musicSessions.delete(session);
    },
    emitDescription: (event) => {
      for (const fn of [...this.musicDescriptionListeners]) fn(event);
    },
    emitStateChange: () => {
      for (const fn of [...this.musicStateListeners]) fn();
    },
  };

  constructor(options: AudioManagerOptions = {}) {
    this.loader = new AudioAssetLoader({
      getContext: () => this.ctx,
      fetchFn: options.fetchFn,
      resolveAsset: options.resolveAsset,
    });
  }

  /** Deferred until a real gesture; browsers refuse audio before one. */
  start(): void {
    if (typeof window === 'undefined') return;
    if (this.started) {
      if (this.ctx?.state === 'suspended' && this.masterVolume > 0 && !this.lifecycleSuspended) {
        this.syncPlaybackState();
      }
      return;
    }
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.masterVolume;
      this.master.connect(this.ctx.destination);

      this.ambienceGain = this.ctx.createGain();
      this.ambienceGain.gain.value = this.ambienceVolume;
      this.ambienceGain.connect(this.master);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = this.musicVolume;
      this.musicGain.connect(this.master);

      if (typeof this.ctx.addEventListener === 'function') {
        this.ctxStateListener = () => {
          this.syncAllMusicSessions(this.lifecycleSuspended);
        };
        this.ctx.addEventListener('statechange', this.ctxStateListener);
      }

      this.started = true;
      this.syncPlaybackState();
    } catch (err) {
      console.warn('[Audio] unavailable; the museum continues silently', err);
    }
  }

  get isRunning(): boolean {
    return this.started && this.ctx?.state === 'running';
  }

  get isAudioAvailable(): boolean {
    return this.started && this.ctx !== null && this.ctx.state !== 'closed';
  }

  get context(): AudioContext | null {
    return this.ctx;
  }

  get buses(): AudioBuses {
    return {
      master: this.master,
      ambience: this.ambienceGain,
      sfx: this.sfxGain,
      music: this.musicGain,
    };
  }

  get assetLoader(): AudioAssetLoader {
    return this.loader;
  }

  get activeMusicSessionCount(): number {
    return this.musicSessions.size;
  }

  getVolumes(): AudioVolumes {
    return {
      master: this.masterVolume,
      ambience: this.ambienceVolume,
      music: this.musicVolume,
      sfx: this.sfxVolume,
    };
  }

  isMusicAudible(): boolean {
    return this.masterVolume > 0 && this.musicVolume > 0;
  }

  setVolumes(master: number, ambience: number, music = this.musicVolume, sfx = this.sfxVolume): void {
    this.masterVolume = clampVolume(master);
    this.ambienceVolume = clampVolume(ambience);
    this.musicVolume = clampVolume(music);
    this.sfxVolume = clampVolume(sfx);
    if (this.master) this.master.gain.value = this.masterVolume;
    const t = this.ctx?.currentTime;
    for (const [bus, target] of [
      [this.ambienceGain, this.ambienceVolume * this.narrationDuck],
      [this.musicGain, this.musicVolume * this.narrationDuck],
    ] as const) {
      if (!bus) continue;
      if (t !== undefined) {
        bus.gain.cancelScheduledValues?.(t);
        bus.gain.setValueAtTime?.(target, t);
      }
      bus.gain.value = target;
    }
    if (this.sfxGain) this.sfxGain.gain.value = this.sfxVolume;
    if (this.started) this.syncPlaybackState();
    else this.syncAllMusicSessions(this.lifecycleSuspended);
  }

  /**
   * Lower ambience and music while a narrator line is actually audible, and
   * bring them back smoothly afterwards. The soundtrack keeps running; only its
   * level changes. Called by NarrationPlayer when a line starts and ends.
   */
  setNarrationDuck(active: boolean): void {
    const factor = active ? NARRATION_DUCK : 1;
    if (factor === this.narrationDuck) return;
    this.narrationDuck = factor;
    const ctx = this.ctx;
    for (const [bus, volume] of [[this.ambienceGain, this.ambienceVolume], [this.musicGain, this.musicVolume]] as const) {
      if (!bus) continue;
      const target = volume * factor;
      const param = bus.gain;
      if (ctx && typeof param.setTargetAtTime === 'function') {
        const t = ctx.currentTime;
        param.cancelScheduledValues?.(t);
        param.setValueAtTime?.(param.value, t);
        param.setTargetAtTime(target, t, active ? 0.05 : 0.15);
      } else {
        param.value = target;
      }
    }
  }

  get narrationDucked(): boolean {
    return this.narrationDuck !== 1;
  }

  setMusicVolume(music: number): void {
    this.setVolumes(this.masterVolume, this.ambienceVolume, music, this.sfxVolume);
  }

  setSfxVolume(sfx: number): void {
    this.setVolumes(this.masterVolume, this.ambienceVolume, this.musicVolume, sfx);
  }

  /** Create a synchronized multitrack music session routed through `musicGain`. */
  createMusicSession(
    cueSheet: MusicCueSheet,
    options: CreateMusicSessionOptions = {},
  ): MusicSession {
    const session = new MusicSession(this.sessionHost, cueSheet, options);
    if (!session.isDisposed) {
      this.musicSessions.add(session);
      this.sessionHost.emitStateChange();
    }
    return session;
  }

  /** Crossfade from one active music session to another over `durationSeconds`. */
  async crossfadeMusic(
    from: MusicSession | null,
    to: MusicSession,
    durationSeconds = 0.8,
    playTo = true,
  ): Promise<boolean> {
    const safeFade = Number.isFinite(durationSeconds) && durationSeconds > 0 ? durationSeconds : 0;
    if (from && from !== to && !from.isDisposed) {
      from.fadeOutAndStop(safeFade);
    }
    if (to.isDisposed) return false;
    if (safeFade > 0) {
      to.setSessionGain(0, 0);
    }
    const started = playTo ? await to.play() : true;
    if (started && !to.isDisposed) {
      to.setSessionGain(1, safeFade);
    }
    return started;
  }

  stopAllMusic(): void {
    for (const session of [...this.musicSessions]) {
      session.stop();
    }
  }

  /** Advance active music sessions and scheduled fade envelopes from the single Loop. */
  update(dt: number): void {
    for (const session of [...this.musicSessions]) {
      session.update(dt);
    }
  }

  /** Freeze music transport timelines and suspend Web Audio during lifecycle pause/tab hide. */
  suspendForLifecycle(_reason = 'hidden'): void {
    const wasSuspended = this.lifecycleSuspended;
    this.lifecycleSuspended = true;
    this.syncAllMusicSessions(wasSuspended);
    if (this.ctx && this.ctx.state === 'running') {
      void this.ctx.suspend().catch(() => {});
    }
  }

  /** Resume music transport timelines and Web Audio when visibility/context returns. */
  resumeFromLifecycle(_reason = 'visible'): void {
    const wasSuspended = this.lifecycleSuspended;
    this.lifecycleSuspended = false;
    if (this.started && this.ctx && this.masterVolume > 0 && this.ctx.state !== 'running') {
      void this.ctx.resume()
        .then(() => {
          this.syncPlaybackState();
          this.syncAllMusicSessions(wasSuspended);
        })
        .catch(() => {});
    }
    this.syncAllMusicSessions(wasSuspended);
    if (this.started) this.syncPlaybackState();
  }

  onMusicDescription(fn: (event: MusicCueDescriptionEvent) => void): () => void {
    this.musicDescriptionListeners.add(fn);
    return () => this.musicDescriptionListeners.delete(fn);
  }

  onMusicStateChange(fn: () => void): () => void {
    this.musicStateListeners.add(fn);
    return () => this.musicStateListeners.delete(fn);
  }

  /** Accessible plain-text summary of active music playback and latest descriptive cue. */
  activeMusicStatusText(): string | null {
    for (const session of this.musicSessions) {
      if (session.state === 'playing' || session.state === 'loading' || session.state === 'paused') {
        const snap = session.snapshot();
        const stateLabel = snap.state === 'paused' ? 'Paused' : snap.state === 'loading' ? 'Loading' : 'Playing';
        const modeNote = snap.isMuted ? ' (muted · visual cues active)' : '';
        return snap.currentDescription
          ? `${stateLabel}: ${snap.title}${modeNote} — ${snap.currentDescription}`
          : `${stateLabel}: ${snap.title}${modeNote}`;
      }
    }
    return null;
  }

  /** Crossfade to a zone's bed. Called when the visitor changes zone. */
  pauseMuseumAmbience(): void {
    this.museumAmbiencePaused = true;
    this.stopAllVoices();
  }

  resumeMuseumAmbience(zone: ZoneId): void {
    this.museumAmbiencePaused = false;
    this.setZone(zone);
  }

  setZone(zone: ZoneId): void {
    this.currentZone = zone;
    if (!this.started || !this.ctx || !this.ambienceGain) return;
    if (this.museumAmbiencePaused || !this.isAmbienceAudible()) {
      this.stopAllVoices();
      return;
    }

    for (const [id, voice] of this.voices) {
      if (id === zone) {
        // The visitor returned before the previous fade-out cleanup ran.
        // Cancel that cleanup and leave the voice resident so it can be
        // re-ramped smoothly.
        if (voice.cleanupTimer !== null) {
          clearTimeout(voice.cleanupTimer);
          voice.cleanupTimer = null;
        }
        continue;
      }
      if (voice.cleanupTimer !== null) continue; // already fading out
      this.rampTo(voice.gain, 0, CROSSFADE_SECONDS);
      // Schedule disposal after the crossfade completes so idle beds do not
      // accumulate oscillators/buffers across every zone the visitor has
      // entered. If they return before the timer fires, the block above
      // cancels it and the bed is reused.
      voice.cleanupTimer = setTimeout(() => {
        voice.cleanupTimer = null;
        voice.stop();
        try { voice.gain.disconnect(); } catch { /* already disconnected */ }
        if (this.voices.get(id) === voice) this.voices.delete(id);
      }, (CROSSFADE_SECONDS + 0.1) * 1000);
    }

    let voice = this.voices.get(zone);
    if (!voice) {
      const created = this.createBed(zone);
      if (!created) return;
      voice = { ...created, cleanupTimer: null };
      this.voices.set(zone, voice);
    }
    this.rampTo(voice.gain, BEDS[zone].level, CROSSFADE_SECONDS);
  }

  /** A short, quiet confirmation for an exhibit interaction. */
  tick(pitch = 660): void {
    if (!this.started || !this.ctx || !this.sfxGain) return;
    if (this.masterVolume <= 0 || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => this.playTick(pitch)).catch(() => {});
      return;
    }
    this.playTick(pitch);
  }

  /** A short rising chime for a found secret. Silent when sound is off. */
  secretChime(): void {
    if (!this.started || !this.ctx || !this.sfxGain) return;
    if (this.masterVolume <= 0 || this.sfxVolume <= 0) return;
    if (this.ctx.state !== 'running') {
      void this.ctx.resume().then(() => this.playSecretChime()).catch(() => {});
      return;
    }
    this.playSecretChime();
  }

  private playSecretChime(): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const start = this.ctx.currentTime;
    // An original rising arpeggio: D, G, B, then the high D held a little longer.
    const notes: readonly [number, number][] = [[587.33, 0], [783.99, 0.09], [987.77, 0.18], [1174.66, 0.3]];
    for (const [frequency, offset] of notes) {
      const at = start + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      const last = offset >= 0.3;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(last ? 0.075 : 0.055, at + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + (last ? 0.9 : 0.26));
      osc.connect(gain).connect(this.sfxGain);
      osc.onended = () => {
        try { gain.disconnect(); } catch { /* already disconnected */ }
      };
      osc.start(at);
      osc.stop(at + (last ? 0.95 : 0.3));
    }
  }

  private playTick(pitch: number): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = pitch;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain).connect(this.sfxGain);
    osc.onended = () => {
      try { gain.disconnect(); } catch { /* already disconnected */ }
    };
    osc.start(now);
    osc.stop(now + 0.24);
  }

  private isAmbienceAudible(): boolean {
    return this.masterVolume > 0 && this.ambienceVolume > 0;
  }

  private syncPlaybackState(): void {
    if (!this.ctx) return;
    if (this.masterVolume > 0 && !this.lifecycleSuspended) {
      if (this.ctx.state !== 'running') {
        void this.ctx.resume()
          .then(() => {
            this.syncAllMusicSessions(this.lifecycleSuspended);
            if (!this.museumAmbiencePaused && this.isAmbienceAudible() && this.currentZone) {
              this.setZone(this.currentZone);
            }
          })
          .catch(() => {});
      }
    } else if (this.ctx.state === 'running') {
      this.syncAllMusicSessions(this.lifecycleSuspended);
      void this.ctx.suspend().catch(() => {});
    }

    if (this.museumAmbiencePaused || !this.isAmbienceAudible()) {
      this.stopAllVoices();
    } else if (this.currentZone) {
      this.setZone(this.currentZone);
    }

    this.syncAllMusicSessions(this.lifecycleSuspended);
  }

  private syncAllMusicSessions(wasSuspended: boolean): void {
    for (const session of [...this.musicSessions]) {
      session.syncEnvironmentState(wasSuspended);
    }
  }

  private stopAllVoices(): void {
    for (const voice of this.voices.values()) {
      if (voice.cleanupTimer !== null) clearTimeout(voice.cleanupTimer);
      voice.stop();
      try { voice.gain.disconnect(); } catch { /* already disconnected */ }
    }
    this.voices.clear();
  }

  zoneDescription(zone: ZoneId): string {
    return BEDS[zone].label;
  }

  private rampTo(gain: GainNode, value: number, seconds: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(value, now + seconds);
  }

  /** Two detuned oscillators plus filtered noise. Cheap, and it reads as a room. */
  private createBed(zone: ZoneId): { gain: GainNode; stop: () => void } | null {
    if (!this.ctx || !this.ambienceGain) return null;
    const bed = BEDS[zone];
    const ctx = this.ctx;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.ambienceGain);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = bed.cutoff;
    filter.Q.value = 0.7;
    filter.connect(gain);

    const oscillators: OscillatorNode[] = [];
    for (const [ratio, detune, level] of [[1, -6, 0.5], [2.004, 5, 0.22], [3.01, -11, 0.1]] as const) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = bed.base * ratio;
      osc.detune.value = detune;
      const oscGain = ctx.createGain();
      oscGain.gain.value = level;
      osc.connect(oscGain).connect(filter);
      osc.start();
      oscillators.push(osc);
    }

    const seconds = 4;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    let peak = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      last = 0.97 * last + 0.03 * white;
      data[i] = last;
      if (Math.abs(last) > peak) peak = Math.abs(last);
    }
    const scale = peak > 0 ? 0.5 / peak : 0;
    for (let i = 0; i < data.length; i++) data[i] *= scale;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = bed.noise;
    noise.connect(noiseGain).connect(filter);
    noise.start();

    return {
      gain,
      stop: () => {
        for (const osc of oscillators) {
          try { osc.stop(); } catch { /* already stopped */ }
          try { if (typeof osc.disconnect === 'function') osc.disconnect(); } catch { /* already disconnected */ }
        }
        try { noise.stop(); } catch { /* already stopped */ }
        try { if (typeof noise.disconnect === 'function') noise.disconnect(); } catch { /* already disconnected */ }
      },
    };
  }

  dispose(): void {
    for (const session of [...this.musicSessions]) {
      session.dispose();
    }
    this.musicSessions.clear();
    this.loader.dispose();
    this.musicDescriptionListeners.clear();
    this.musicStateListeners.clear();
    this.stopAllVoices();
    if (this.ctx && this.ctxStateListener && typeof this.ctx.removeEventListener === 'function') {
      this.ctx.removeEventListener('statechange', this.ctxStateListener);
    }
    this.ctxStateListener = null;
    try { this.ambienceGain?.disconnect(); } catch { /* already disconnected */ }
    try { this.sfxGain?.disconnect(); } catch { /* already disconnected */ }
    try { this.musicGain?.disconnect(); } catch { /* already disconnected */ }
    try { this.master?.disconnect(); } catch { /* already disconnected */ }
    void this.ctx?.close();
    this.ctx = null;
    this.master = null;
    this.ambienceGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.started = false;
    this.narrationDuck = 1;
    this.lifecycleSuspended = false;
    this.museumAmbiencePaused = false;
    this.currentZone = null;
  }
}
