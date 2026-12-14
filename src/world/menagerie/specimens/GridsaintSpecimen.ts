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
import { createGridsaintModel, type GridsaintAnimationState } from './GridsaintModel';

export interface GridsaintDistrictNode {
  readonly id: string;
  readonly label: string;
  readonly demand: number;
  readonly priority: number;
  readonly allocated: number;
  readonly lit: boolean;
}

export interface GridsaintDistributionState {
  readonly supplyLevel: number;
  readonly policySeed: number;
  readonly nodes: readonly GridsaintDistrictNode[];
  readonly activeEdges: readonly [number, number][];
}

const DISTRICT_SPECS: readonly { id: string; label: string; demand: number; basePriority: number }[] = [
  { id: 'core-exchange', label: 'Core Exchange', demand: 0.24, basePriority: 10 },
  { id: 'north-quay', label: 'North Quay', demand: 0.2, basePriority: 7 },
  { id: 'glass-ward', label: 'Glass Ward', demand: 0.22, basePriority: 8 },
  { id: 'market-row', label: 'Market Row', demand: 0.18, basePriority: 5 },
  { id: 'south-tenement', label: 'South Tenement', demand: 0.18, basePriority: 3 },
  { id: 'reservoir-line', label: 'Reservoir Line', demand: 0.22, basePriority: 6 },
];

/**
 * Deterministic bounded power-distribution solver for Gridsaint ("The Selective City").
 * Gridsaint allocates supplied current according to shifting compliance priorities,
 * deliberately blacking out non-compliant districts even when reserve capacity exists.
 */
export function solveGridsaintDistribution(supplyLevel: number, policySeed: number): GridsaintDistributionState {
  const clampedSupply = Math.max(0.08, Math.min(1.0, supplyLevel));
  const seed = Math.abs(Math.floor(policySeed));

  // Rank non-core districts according to the active compliance policy
  const scored = DISTRICT_SPECS.map((spec, index) => {
    const shift = ((index * 3 + seed * 5) % 7) - 3;
    return {
      index,
      spec,
      priority: index === 0 ? 99 : Math.max(1, spec.basePriority + shift),
    };
  });

  // Deliberately withhold the lowest-priority district(s) as an institutional tithe
  const withheldCount = clampedSupply < 0.35 ? 3 : clampedSupply < 0.72 ? 2 : 1;
  const sorted = [...scored].sort((a, b) => b.priority - a.priority);
  const withheldIndices = new Set(sorted.slice(sorted.length - withheldCount).map((entry) => entry.index));

  let remaining = clampedSupply;
  const nodes: GridsaintDistrictNode[] = scored.map((entry) => {
    if (withheldIndices.has(entry.index) || remaining < entry.spec.demand * 0.6) {
      return {
        id: entry.spec.id,
        label: entry.spec.label,
        demand: entry.spec.demand,
        priority: entry.priority,
        allocated: 0,
        lit: false,
      };
    }
    const allocated = Math.min(entry.spec.demand, remaining);
    remaining = Math.max(0, remaining - allocated);
    return {
      id: entry.spec.id,
      label: entry.spec.label,
      demand: entry.spec.demand,
      priority: entry.priority,
      allocated,
      lit: allocated >= entry.spec.demand * 0.55,
    };
  });

  const activeEdges: [number, number][] = [];
  for (let i = 1; i < nodes.length; i++) {
    if (nodes[i].lit) activeEdges.push([0, i]);
  }

  return { supplyLevel: clampedSupply, policySeed: seed, nodes, activeEdges };
}

export class GridsaintSpecimen implements MenagerieSpecimenController {
  readonly id = 'gridsaint' as const;
  readonly revision = MENAGERIE_BY_ID.get('gridsaint')!.runtimeAssetHash;
  readonly root = new THREE.Group();
  readonly scope = new ResourceScope('menagerie:gridsaint');

  private readonly model = createGridsaintModel();
  private readonly machine = new SpecimenBehaviorMachine({
    responseDuration: 4.0,
    refusalDuration: 2.2,
    recoveryDuration: 1.4,
    cooldownSeconds: 1.0,
    baseRefusalChance: 0.16,
  });

  private effectsEnabled = true;
  private qualityTier: SpecimenQualityTier = 'medium';
  private supplyLevel = 0.52;
  private policySeed = 1;
  private lastAutonomousShift = 0;
  private distribution: GridsaintDistributionState = solveGridsaintDistribution(0.52, 1);
  private lastSummary = 'Autonomous lattice triage active across six municipal districts.';

  private readonly animState: GridsaintAnimationState = {
    elapsed: 0,
    supplyLevel: 0.52,
    districtLit: this.distribution.nodes.map((n) => n.lit),
    districtIntensity: this.distribution.nodes.map((n) => (n.lit ? Math.min(1, n.allocated / n.demand) : 0)),
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  };

  constructor() {
    this.root.name = 'specimen-gridsaint';
    this.root.add(this.model.root);
    this.scope.track(this.model);
    this.syncAnimationState();
  }

  private syncAnimationState(): void {
    this.animState.supplyLevel = this.distribution.supplyLevel;
    this.animState.districtLit = this.distribution.nodes.map((n) => n.lit);
    this.animState.districtIntensity = this.distribution.nodes.map((n) =>
      n.lit ? Math.min(1, n.allocated / n.demand) : 0,
    );
  }

  getDistributionState(): GridsaintDistributionState {
    return this.distribution;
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
    this.policySeed = Math.abs(Math.floor(seed)) || 1;
    this.distribution = solveGridsaintDistribution(this.supplyLevel, this.policySeed);
    this.syncAnimationState();
  }

  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome {
    const level = Math.max(0.15, Math.min(1.0, input.supplyLevel ?? 0.78));
    const decision = this.machine.requestStimulus(input.forceRefusal ?? false);

    if (decision === 'ignored') {
      return {
        apparatusWorked: true,
        decision: 'ignored',
        summary: 'The hand crank spun cleanly, but Gridsaint left the current grid allocation unchanged.',
        nonAuditoryTranscript: `Hand-crank supply ${Math.round(level * 100)}% unacknowledged (cooldown ${this.machine.cooldownRemaining.toFixed(1)}s).`,
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    if (decision === 'refused') {
      this.distribution = solveGridsaintDistribution(0.16, this.policySeed + 1);
      this.syncAnimationState();
      this.lastSummary = 'Gridsaint withheld generated current from five of six districts.';
      return {
        apparatusWorked: true,
        decision: 'refused',
        summary: this.lastSummary,
        nonAuditoryTranscript: 'Supply accepted by crank; Gridsaint darkened outer districts in refusal.',
        cooldownRemaining: this.machine.cooldownRemaining,
      };
    }

    this.supplyLevel = level;
    this.policySeed += 1;
    this.distribution = solveGridsaintDistribution(level, this.policySeed);
    this.syncAnimationState();

    const litNames = this.distribution.nodes.filter((n) => n.lit).map((n) => n.label).join(', ');
    const darkNames = this.distribution.nodes.filter((n) => !n.lit).map((n) => n.label).join(', ');
    this.lastSummary = `Gridsaint routed ${Math.round(level * 100)}% current to [${litNames}] while withholding [${darkNames || 'none'}].`;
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

    // Autonomous grid consecration re-routing every ~11s when idle
    if (this.machine.state === 'autonomous' && ctx.elapsed - this.lastAutonomousShift > 11.0) {
      this.lastAutonomousShift = ctx.elapsed;
      this.policySeed += 1;
      this.distribution = solveGridsaintDistribution(this.supplyLevel, this.policySeed);
      this.syncAnimationState();
    }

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
    this.supplyLevel = 0.52;
    this.policySeed = 1;
    this.lastAutonomousShift = 0;
    this.distribution = solveGridsaintDistribution(0.52, 1);
    this.syncAnimationState();
    this.lastSummary = 'Autonomous lattice triage active across six municipal districts.';
    this.model.update(0, this.animState);
  }

  dispose(): void {
    this.scope.dispose();
  }
}
