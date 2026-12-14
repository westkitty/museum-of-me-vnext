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
import {
  createCradleExeModel,
  type CradleExeAnimationState,
  type CradleManifestationStage,
} from './CradleExeModel';

export type { CradleManifestationStage };

const STAGE_DURATIONS: Record<CradleManifestationStage, number> = {
  Dormant: Infinity,
  Initiating: 0.9,
  Forming: 1.5,
  Persistent: 2.6,
  Unstable: 2.0,
  Retiring: 1.2,
};

const NEXT_STAGE: Record<CradleManifestationStage, CradleManifestationStage> = {
  Dormant: 'Dormant',
  Initiating: 'Forming',
  Forming: 'Persistent',
  Persistent: 'Unstable',
  Unstable: 'Retiring',
  Retiring: 'Dormant',
};

const LULLABY_FREQS = [523.25, 659.25, 587.33, 493.88, 523.25] as const;

export class CradleExeSpecimen implements MenagerieSpecimenController {
  readonly id = 'cradle-exe' as const;
  readonly revision = MENAGERIE_BY_ID.get('cradle-exe')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:cradle-exe');

  private readonly model = createCradleExeModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 8.2,
    refusalDuration: 2.2,
    recoveryDuration: 1.4,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.15,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private stage: CradleManifestationStage = 'Dormant';
  private stageElapsed = 0;
  private melodyIndex = 0;
  private audioCtx: AudioContext | null = null;
  private lastSummary = 'Fractured hollow shell resting in dormant incubation.';

  private readonly animState: CradleExeAnimationState = {
    elapsed: 0,
    stage: 'Dormant',
    stageProgress: 0,
    melodyIndex: 0,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-cradle-exe';
    this.root.add(this.model.root);
    this.scope.track(this.model);
    this.model.update(0, this.animState);
  }

  getManifestationStage(): CradleManifestationStage {
    return this.stage;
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

  private playLullabyBox(): void {
    if (typeof window === 'undefined') return;
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    try {
      if (!this.audioCtx) this.audioCtx = new Ctor();
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      const now = this.audioCtx.currentTime;
      for (let i = 0; i < LULLABY_FREQS.length; i++) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = LULLABY_FREQS[(i + this.melodyIndex) % LULLABY_FREQS.length];
        const t0 = now + i * 0.24;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(0.032, t0 + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.34);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.36);
      }
    } catch {
      // Ignore blocked audio in headless browsers
    }
  }

  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome {
    const decision = this.machine.requestStimulus(input.forceRefusal ?? false);

    if (decision === 'ignored') {
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: 'The brass music box chimed softly, but the shell cavity stayed dim.',
        nonAuditoryTranscript: `Music box wound (cooldown ${this.machine.cooldownRemaining.toFixed(1)}s).`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.stage = 'Dormant';
      this.stageElapsed = 0;
      this.lastSummary = 'Cradle.exe silenced the lullaby cavity and refused to manifest a shelter.';
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: this.lastSummary,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.melodyIndex = input.melodyIndex !== undefined ? input.melodyIndex : (this.melodyIndex + 1) % 5;
    this.stage = 'Initiating';
    this.stageElapsed = 0;
    this.playLullabyBox();
    this.lastSummary = `Music box lullaby #${this.melodyIndex + 1} initiated a miniature shelter manifestation (stage: Initiating).`;
    return {
      apparatusWorked: true,
      decision: 'responded',
      summary: this.lastSummary,
      nonAuditoryTranscript: this.lastSummary,
      cooldownRemaining: this.machine.cooldownRemaining,
    };
  }

  update(dt: number, ctx: SpecimenUpdateContext): void {
    this.machine.setProximity(ctx.visitorDistance);
    this.machine.step(dt);

    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    if (this.stage !== 'Dormant') {
      this.stageElapsed += safeDt;
      const dur = STAGE_DURATIONS[this.stage];
      if (this.stageElapsed >= dur) {
        this.stageElapsed -= dur;
        this.stage = NEXT_STAGE[this.stage];
        this.lastSummary = `Cradle.exe manifestation stage: ${this.stage}.`;
      }
    }

    const dur = STAGE_DURATIONS[this.stage];
    this.animState.stage = this.stage;
    this.animState.stageProgress = Number.isFinite(dur) ? Math.min(1, this.stageElapsed / dur) : 0;
    this.animState.melodyIndex = this.melodyIndex;
    this.animState.elapsed = ctx.elapsed;
    this.animState.reducedMotion = ctx.reducedMotion;
    this.animState.qualityTier = ctx.qualityTier;
    this.animState.refusing = this.machine.state === 'refusing';
    this.animState.effectsEnabled = this.effectsEnabled;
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
      cooldownRemaining: this.machine.cooldownRemaining,
    };
  }

  reset(): void {
    this.machine.reset();
    this.stage = 'Dormant';
    this.stageElapsed = 0;
    this.melodyIndex = 0;
    this.animState.stage = 'Dormant';
    this.animState.stageProgress = 0;
    this.lastSummary = 'Fractured hollow shell resting in dormant incubation.';
    this.model.update(0, this.animState);
  }

  dispose(): void {
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => undefined);
      this.audioCtx = null;
    }
    this.scope.dispose();
  }
}
