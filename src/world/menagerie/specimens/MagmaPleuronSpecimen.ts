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
import { createMagmaPleuronModel, type MagmaPleuronAnimationState } from './MagmaPleuronModel';

export interface MagmaStratumState {
  readonly activeRoute: readonly number[];
  readonly channelHeat: readonly number[];
  readonly channelCrust: readonly number[];
  readonly totalFormations: number;
}

const CHANNEL_COUNT = 5;

/**
 * Deterministic bounded geological channel/stratum transition ("The New Stratum").
 * Introduced magma is routed into a specimen-chosen channel subset, raising new
 * basalt strata that subsequently cool over time.
 */
export function stepMagmaStratumState(
  prev: MagmaStratumState,
  valveQuantity: number,
  seed: number,
): MagmaStratumState {
  const qty = Math.max(0.15, Math.min(1.0, valveQuantity));
  const primary = Math.abs(Math.floor(seed)) % CHANNEL_COUNT;
  const secondary = (primary + (qty > 0.6 ? 2 : 1)) % CHANNEL_COUNT;
  const route = qty > 0.75 ? [primary, secondary, (secondary + 1) % CHANNEL_COUNT] : [primary, secondary];

  const heat = [...prev.channelHeat];
  const crust = [...prev.channelCrust];
  for (const idx of route) {
    heat[idx] = Math.min(1.0, heat[idx] + 0.55 + qty * 0.45);
    crust[idx] = Math.min(1.0, crust[idx] + 0.35 + qty * 0.35);
  }
  return {
    activeRoute: route,
    channelHeat: heat,
    channelCrust: crust,
    totalFormations: prev.totalFormations + 1,
  };
}

export class MagmaPleuronSpecimen implements MenagerieSpecimenController {
  readonly id = 'magma-pleuron' as const;
  readonly revision = MENAGERIE_BY_ID.get('magma-pleuron')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:magma-pleuron');

  private readonly model = createMagmaPleuronModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 4.4,
    refusalDuration: 2.2,
    recoveryDuration: 1.6,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.16,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private routeSeed = 1;
  private stratum: MagmaStratumState = {
    activeRoute: [0, 2],
    channelHeat: [0.4, 0.1, 0.35, 0.08, 0.12],
    channelCrust: [0.25, 0.1, 0.2, 0.1, 0.1],
    totalFormations: 0,
  };
  private lastSummary = 'Autonomous faultline traversal across cooling basalt channels.';

  private readonly animState: MagmaPleuronAnimationState = {
    elapsed: 0,
    thermalPulse: 0.35,
    channelHeat: [...this.stratum.channelHeat],
    channelCrust: [...this.stratum.channelCrust],
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-magma-pleuron';
    this.root.add(this.model.root);
    this.scope.track(this.model);
    this.model.update(0, this.animState);
  }

  getStratumState(): MagmaStratumState {
    return this.stratum;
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
    this.routeSeed = Math.abs(Math.floor(seed)) || 1;
  }

  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome {
    const qty = Math.max(0.15, Math.min(1.0, input.valveQuantity ?? 0.65));
    const decision = this.machine.requestStimulus(input.forceRefusal ?? false);

    if (decision === 'ignored') {
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: 'The brass valve released a small melt stream into the standard drain.',
        nonAuditoryTranscript: `Valve turned (${Math.round(qty * 100)}%); Magma Pleuron ignored the release.`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.lastSummary = 'Magma Pleuron sealed the upper faultline and let the valve stream cool unused.';
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: this.lastSummary,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.routeSeed += 1;
    this.stratum = stepMagmaStratumState(this.stratum, qty, this.routeSeed);
    this.animState.thermalPulse = 0.95;
    this.lastSummary = `Magma Pleuron redirected ${Math.round(qty * 100)}% melt into channels [${this.stratum.activeRoute.join(', ')}], raising new cooling strata.`;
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
    const coolRate = safeDt * 0.08;
    const nextHeat = this.stratum.channelHeat.map((h, idx) => {
      const floor = idx === 0 ? 0.18 : 0.05;
      return Math.max(floor, h - coolRate);
    });
    this.stratum = {
      ...this.stratum,
      channelHeat: nextHeat,
    };
    this.animState.channelHeat = nextHeat;
    this.animState.channelCrust = this.stratum.channelCrust;
    this.animState.thermalPulse += (0.35 - this.animState.thermalPulse) * Math.min(1, safeDt * 1.4);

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
    this.routeSeed = 1;
    this.stratum = {
      activeRoute: [0, 2],
      channelHeat: [0.4, 0.1, 0.35, 0.08, 0.12],
      channelCrust: [0.25, 0.1, 0.2, 0.1, 0.1],
      totalFormations: 0,
    };
    this.animState.channelHeat = [...this.stratum.channelHeat];
    this.animState.channelCrust = [...this.stratum.channelCrust];
    this.animState.thermalPulse = 0.35;
    this.lastSummary = 'Autonomous faultline traversal across cooling basalt channels.';
    this.model.update(0, this.animState);
  }

  dispose(): void {
    this.scope.dispose();
  }
}
