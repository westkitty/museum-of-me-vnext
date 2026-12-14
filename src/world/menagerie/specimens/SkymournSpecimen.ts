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
import { createSkymournModel, type SkymournAnimationState } from './SkymournModel';

export class SkymournSpecimen implements MenagerieSpecimenController {
  readonly id = 'skymourn' as const;
  readonly revision = MENAGERIE_BY_ID.get('skymourn')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:skymourn');

  private readonly model = createSkymournModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 4.0,
    refusalDuration: 2.5,
    recoveryDuration: 2.2,
    cooldownSeconds: 1.2,
    baseRefusalChance: 0.22,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private thermalShift = 0;
  private targetThermal = 0;
  private attentionShift = 0;
  private targetAttention = 0;
  private lastSummary = 'Autonomous weightless coiling; perpetual weeping streams.';
  private readonly animState: SkymournAnimationState = {
    elapsed: 0,
    thermalShift: 0,
    attentionShift: 0,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-skymourn';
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
    const delta = Math.max(-1, Math.min(1, input.thermalDelta ?? -0.8));
    const dirLabel = delta < -0.15 ? 'Cooler' : delta > 0.15 ? 'Warmer' : 'Neutral';
    const decision = this.machine.requestStimulus(input.forceRefusal === true);

    if (decision === 'ignored') {
      this.lastSummary = `Thermal dial turned (${dirLabel}); apparatus cooling down.`;
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: this.lastSummary,
        nonAuditoryTranscript: `[Thermal Dial] ${dirLabel} (${delta.toFixed(2)}) -> [Skymourn] Unresponsive (cooldown active).`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.targetAttention = 0;
      this.lastSummary = `Thermal dial turned (${dirLabel}); Skymourn turned its mask away and refused.`;
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: `[Thermal Dial] ${dirLabel} -> [Skymourn] Refusal: coils remain aloof, mask averted.`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.targetThermal = delta;
    this.targetAttention = 0.85;
    this.lastSummary = `Thermal dial (${dirLabel}) shifted weeping streams and ${delta < 0 ? 'frost rime' : 'ventral ember'} balance.`;
    return {
      apparatusWorked: true,
      decision: 'responded',
      summary: this.lastSummary,
      nonAuditoryTranscript: `[Thermal Dial] ${dirLabel} -> [Skymourn] Posture & streams shifted (${delta < 0 ? 'frost deepened' : 'ventral ember surfaced'}).`,
      thermalShift: delta,
      cooldownRemaining: this.machine.cooldownRemaining,
    };
  }

  update(dt: number, ctx: SpecimenUpdateContext): void {
    this.machine.step(dt);
    if (this.machine.state === 'autonomous' || this.machine.state === 'recovering') {
      this.targetThermal = 0;
      this.targetAttention = 0;
    } else if (this.machine.state === 'acknowledging') {
      this.targetAttention = 0.35;
    }

    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 2.2);
    this.thermalShift += (this.targetThermal - this.thermalShift) * k;
    this.attentionShift += (this.targetAttention - this.attentionShift) * k;

    this.animState.elapsed = ctx.elapsed;
    this.animState.thermalShift = this.thermalShift;
    this.animState.attentionShift = this.attentionShift;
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
    this.thermalShift = 0;
    this.targetThermal = 0;
    this.attentionShift = 0;
    this.targetAttention = 0;
    this.lastSummary = 'Autonomous weightless coiling; perpetual weeping streams.';
    this.animState.elapsed = 0;
    this.animState.thermalShift = 0;
    this.animState.attentionShift = 0;
    this.animState.refusing = false;
    this.model.update(0, this.animState);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.scope.dispose();
  }
}
