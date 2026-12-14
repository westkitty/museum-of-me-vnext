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
  computeFoldhowlViewState,
  createFoldhowlModel,
  type FoldhowlAnimationState,
  type FoldhowlViewState,
} from './FoldhowlModel';

export { computeFoldhowlViewState, type FoldhowlViewState };

export class FoldhowlSpecimen implements MenagerieSpecimenController {
  readonly id = 'foldhowl' as const;
  readonly revision = MENAGERIE_BY_ID.get('foldhowl')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:foldhowl');

  private readonly model = createFoldhowlModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 3.8,
    refusalDuration: 2.2,
    recoveryDuration: 1.4,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.18,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private toyPhase = 0;
  private distortionLevel = 0.45;
  private targetDistortion = 0.45;
  private observerAzimuth = 0.6;
  private lastSummary = 'Phase-fail lupine geometry holding contradictory observer sectors.';

  private readonly animState: FoldhowlAnimationState = {
    elapsed: 0,
    observerAzimuth: 0.6,
    toyPhase: 0,
    distortionLevel: 0.45,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-foldhowl';
    this.root.add(this.model.root);
    this.scope.track(this.model);
    this.model.update(0, this.animState);
  }

  getViewState(): FoldhowlViewState {
    return computeFoldhowlViewState(
      this.animState.observerAzimuth,
      this.animState.toyPhase,
      this.animState.distortionLevel,
      this.animState.reducedMotion,
    );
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
    const decision = this.machine.requestStimulus(input.forceRefusal ?? false);

    if (decision === 'ignored') {
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: 'The geometric toy clicked into a new facet, but Foldhowl kept its current fold.',
        nonAuditoryTranscript: `Geometric toy rotated (cooldown ${this.machine.cooldownRemaining.toFixed(1)}s).`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.targetDistortion = 0.18;
      this.lastSummary = 'Foldhowl refused the geometric toy, locking its seams flat.';
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: 'Toy rotated; Foldhowl collapsed its phase-displaced sectors in refusal.',
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.toyPhase = input.toyPhase !== undefined ? input.toyPhase : (this.toyPhase + 1) % 6;
    this.targetDistortion = 0.96;
    this.lastSummary = `Foldhowl reorganized internal sectors to toy phase ${this.toyPhase}; walk around to observe spatial disagreement.`;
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

    if (ctx.observerPosition) {
      const dx = ctx.observerPosition[0] - this.root.position.x;
      const dz = ctx.observerPosition[2] - this.root.position.z;
      if (dx * dx + dz * dz > 0.01) {
        this.observerAzimuth = Math.atan2(dz, dx);
      }
    }

    if (this.machine.state === 'autonomous' || this.machine.state === 'recovering') {
      this.targetDistortion = 0.45;
    }
    this.distortionLevel += (this.targetDistortion - this.distortionLevel) * Math.min(1, dt * 3.5);

    this.animState.elapsed = ctx.elapsed;
    this.animState.observerAzimuth = this.observerAzimuth;
    this.animState.toyPhase = this.toyPhase;
    this.animState.distortionLevel = this.distortionLevel;
    this.animState.refusing = this.machine.state === 'refusing';
    this.animState.effectsEnabled = this.effectsEnabled;
    this.animState.reducedMotion = ctx.reducedMotion;
    this.animState.qualityTier = ctx.qualityTier;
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
    this.toyPhase = 0;
    this.distortionLevel = 0.45;
    this.targetDistortion = 0.45;
    this.observerAzimuth = 0.6;
    this.animState.toyPhase = 0;
    this.animState.distortionLevel = 0.45;
    this.animState.observerAzimuth = 0.6;
    this.lastSummary = 'Phase-fail lupine geometry holding contradictory observer sectors.';
    this.model.update(0, this.animState);
  }

  dispose(): void {
    this.scope.dispose();
  }
}
