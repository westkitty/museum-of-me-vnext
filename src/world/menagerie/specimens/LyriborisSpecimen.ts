import * as THREE from 'three';
import { ResourceScope } from '../../../assets/ResourceScope';
import { MENAGERIE_BY_ID } from '../specimenRegistry';
import {
  SpecimenBehaviorMachine,
  countObjectResources,
  measureObjectBounds,
} from '../specimenRuntime';
import type {
  EnrichmentInput,
  EnrichmentOutcome,
  MenagerieSpecimenController,
  SpecimenBounds,
  SpecimenDiagnostics,
  SpecimenQualityTier,
  SpecimenUpdateContext,
} from '../types';
import { createLyriborisModel, type LyriborisAnimationState } from './LyriborisModel';

const NOTE_NAMES = ['C4', 'D4', 'Eb4', 'F4', 'G4', 'Ab4', 'Bb4', 'C5'] as const;
const NOTE_FREQS = [261.63, 293.66, 311.13, 349.23, 392.0, 415.3, 466.16, 523.25] as const;

export function formatMotifNames(notes: readonly number[]): string {
  return notes.map((n) => NOTE_NAMES[((n % NOTE_NAMES.length) + NOTE_NAMES.length) % NOTE_NAMES.length]).join('–');
}

/**
 * Deterministic local musical motif transformation ("The Answer").
 * Produces a richer, structurally related counterpoint/inversion phrase from
 * the visitor's short input motif. Different input motifs produce distinct outputs.
 */
export function transformLyriborisMotif(inputNotes: readonly number[], seed: number): number[] {
  const clean = inputNotes.length > 0 ? inputNotes.slice(0, 8) : [0, 2, 4];
  const anchor = clean[0];
  const out: number[] = [];
  const shift = (seed % 3) + 1;
  for (let i = 0; i < clean.length; i++) {
    const n = clean[i];
    // Inverted contour + modal answer step
    const inverted = ((anchor * 2 - n) % 8 + 8) % 8;
    out.push(inverted);
    out.push((inverted + 4) % 8); // fifth resonance
  }
  // Closing harmonic cadence derived from final note and seed
  const tail = clean[clean.length - 1];
  out.push((tail + shift) % 8);
  out.push((tail + 7) % 8);
  return out;
}

export class LyriborisSpecimen implements MenagerieSpecimenController {
  readonly id = 'lyriboris' as const;
  readonly revision = MENAGERIE_BY_ID.get('lyriboris')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:lyriboris');

  private readonly model = createLyriborisModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 3.4,
    refusalDuration: 2.2,
    recoveryDuration: 1.6,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.18,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private resonanceIntensity = 0.25;
  private targetResonance = 0.25;
  private pitchNormalized = 0.5;
  private lastSummary = 'Autonomous deepsong oscillation.';
  private audioCtx: AudioContext | null = null;
  private readonly animState: LyriborisAnimationState = {
    elapsed: 0,
    resonanceIntensity: 0.25,
    pitchNormalized: 0.5,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-lyriboris';
    this.root.add(this.model.root);
    this.scope.track(this.model);
  }

  measureBounds(): SpecimenBounds {
    return measureObjectBounds(this.root);
  }

  setProximity(distance: number): void {
    this.machine.setProximity(distance);
  }

  setEffectsEnabled(enabled: boolean): void {
    this.effectsEnabled = enabled;
    this.animState.effectsEnabled = enabled;
    this.model.update(0, this.animState);
  }

  setQualityTier(tier: SpecimenQualityTier): void {
    this.qualityTier = tier;
    this.animState.qualityTier = tier;
  }

  setDiagnosticSeed(seed: number): void {
    this.machine.setSeed(seed);
  }

  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome {
    const notes = input.notes && input.notes.length > 0 ? input.notes : [0, 2, 4];
    const inputNames = formatMotifNames(notes);
    const decision = this.machine.requestStimulus(input.forceRefusal === true);

    if (decision === 'ignored') {
      this.lastSummary = `Keyboard struck (${inputNames}); apparatus resetting cooldown.`;
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: this.lastSummary,
        nonAuditoryTranscript: `[Key Input] ${inputNames} -> [Lyriboris] Unresponsive (cooling down)`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.targetResonance = 0.08;
      this.lastSummary = `Keys struck (${inputNames}); Lyriboris dampened its ridges and refused.`;
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: `[Key Input] ${inputNames} -> [Lyriboris] Refusal: harmonic ridges dampened in silence.`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    const answer = transformLyriborisMotif(notes, Math.round(this.animState.elapsed * 10) + notes.length);
    const answerNames = formatMotifNames(answer);
    this.targetResonance = 0.98;
    this.pitchNormalized = (answer[0] ?? 4) / 7;
    this.playSubduedPhrase(answer);
    this.lastSummary = `Answered ${inputNames} with ${answerNames}.`;
    return {
      apparatusWorked: true,
      decision: 'responded',
      summary: this.lastSummary,
      nonAuditoryTranscript: `[Key Input] ${inputNames} -> [Lyriboris Answer] ${answerNames}`,
      responseNotes: answer,
      cooldownRemaining: this.machine.cooldownRemaining,
    };
  }

  private playSubduedPhrase(notes: readonly number[]): void {
    if (typeof window === 'undefined') return;
    const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;
    try {
      if (!this.audioCtx) this.audioCtx = new AudioCtor();
      if (this.audioCtx.state === 'suspended') void this.audioCtx.resume();
      const now = this.audioCtx.currentTime;
      notes.slice(0, 6).forEach((noteIdx, idx) => {
        if (!this.audioCtx) return;
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        const freq = NOTE_FREQS[((noteIdx % NOTE_FREQS.length) + NOTE_FREQS.length) % NOTE_FREQS.length];
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.035, now + idx * 0.14 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.24);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.26);
      });
    } catch {
      // Headless or audio-restricted environments remain gracefully silent.
    }
  }

  update(dt: number, ctx: SpecimenUpdateContext): void {
    this.machine.step(dt);
    if (this.machine.state === 'autonomous') {
      this.targetResonance = 0.24;
    } else if (this.machine.state === 'acknowledging') {
      this.targetResonance = 0.42;
    } else if (this.machine.state === 'recovering') {
      this.targetResonance = 0.26;
    }
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 4.5);
    this.resonanceIntensity += (this.targetResonance - this.resonanceIntensity) * k;

    this.animState.elapsed = ctx.elapsed;
    this.animState.resonanceIntensity = this.resonanceIntensity;
    this.animState.pitchNormalized = this.pitchNormalized;
    this.animState.refusing = this.machine.state === 'refusing';
    this.animState.effectsEnabled = this.effectsEnabled;
    this.animState.reducedMotion = ctx.reducedMotion;
    this.animState.qualityTier = this.qualityTier;
    this.model.update(dt, this.animState);
  }

  getDiagnostics(): SpecimenDiagnostics {
    const counts = countObjectResources(this.root);
    return {
      specimenId: this.id,
      state: this.machine.state,
      effectsEnabled: this.effectsEnabled,
      qualityTier: this.qualityTier,
      triangles: counts.triangles,
      meshes: counts.meshes,
      materials: counts.materials,
      textures: counts.textures,
      scopeSize: this.scope.size,
      bounds: this.measureBounds(),
      lastInteractionSummary: this.lastSummary,
      cooldownRemaining: Math.round(this.machine.cooldownRemaining * 100) / 100,
    };
  }

  reset(): void {
    this.machine.reset();
    this.resonanceIntensity = 0.25;
    this.targetResonance = 0.25;
    this.pitchNormalized = 0.5;
    this.lastSummary = 'Autonomous deepsong oscillation.';
    this.animState.elapsed = 0;
    this.animState.resonanceIntensity = 0.25;
    this.animState.refusing = false;
    this.model.update(0, this.animState);
  }

  dispose(): void {
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.root.removeFromParent();
    this.scope.dispose();
  }
}
