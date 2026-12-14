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
  createFeralseedModel,
  generateFeralseedMutation,
  type BotanicalSampleKind,
  type FeralseedAnimationState,
  type FeralseedOrganSpec,
} from './FeralseedModel';

export { generateFeralseedMutation, type BotanicalSampleKind, type FeralseedOrganSpec };

const SAMPLE_CYCLE: readonly BotanicalSampleKind[] = ['fern', 'moss', 'orchid'];

export class FeralseedSpecimen implements MenagerieSpecimenController {
  readonly id = 'feralseed' as const;
  readonly revision = MENAGERIE_BY_ID.get('feralseed')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:feralseed');

  private readonly model = createFeralseedModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 4.2,
    refusalDuration: 2.2,
    recoveryDuration: 1.5,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.15,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private sampleIndex = 0;
  private mutationSeed = 1;
  private lastSummary = 'Cradle-suspended Mutation Vector rotating over the countergarden tray.';

  private readonly animState: FeralseedAnimationState = {
    elapsed: 0,
    petalSpeed: 1.0,
    mutationPulse: 0.3,
    sampleKind: 'fern',
    mutationSeed: 1,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-feralseed';
    this.root.add(this.model.root);
    this.scope.track(this.model);
    this.model.update(0, this.animState);
  }

  getActiveMutation(): { sampleKind: BotanicalSampleKind; seed: number; organs: FeralseedOrganSpec[] } {
    return {
      sampleKind: this.animState.sampleKind,
      seed: this.mutationSeed,
      organs: generateFeralseedMutation(this.animState.sampleKind, this.mutationSeed),
    };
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
    const chosenKind: BotanicalSampleKind =
      input.sampleKind ?? SAMPLE_CYCLE[(this.sampleIndex + 1) % SAMPLE_CYCLE.length];
    const decision = this.machine.requestStimulus(input.forceRefusal ?? false);

    if (decision === 'ignored') {
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: `The countergarden tray presented a ${chosenKind} sample, which Feralseed left untransformed.`,
        nonAuditoryTranscript: `Botanical sample (${chosenKind}) unacknowledged (cooldown ${this.machine.cooldownRemaining.toFixed(1)}s).`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.lastSummary = 'Feralseed folded its petals closed and declined to rewrite the introduced sample.';
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: this.lastSummary,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.sampleIndex = SAMPLE_CYCLE.indexOf(chosenKind);
    this.mutationSeed += 1;
    this.animState.sampleKind = chosenKind;
    this.animState.mutationSeed = this.mutationSeed;
    this.animState.mutationPulse = 1.0;
    this.animState.petalSpeed = 1.9;
    this.lastSummary = `Feralseed rewrote the ${chosenKind} sample into an unfamiliar radial countergarden form (apparatus resettable; planetary deployments are not).`;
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
    this.animState.mutationPulse += (0.3 - this.animState.mutationPulse) * Math.min(1, safeDt * 1.4);
    this.animState.petalSpeed += (1.0 - this.animState.petalSpeed) * Math.min(1, safeDt * 1.2);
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
    this.sampleIndex = 0;
    this.mutationSeed = 1;
    this.animState.sampleKind = 'fern';
    this.animState.mutationSeed = 1;
    this.animState.mutationPulse = 0.3;
    this.animState.petalSpeed = 1.0;
    this.lastSummary = 'Cradle-suspended Mutation Vector rotating over the countergarden tray.';
    this.model.update(0, this.animState);
  }

  dispose(): void {
    this.scope.dispose();
  }
}
