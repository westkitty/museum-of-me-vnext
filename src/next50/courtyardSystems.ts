import type { Passport } from '../state/Passport';
import type { Vec3 } from '../world/layout';
import {
  ALL_POCKET_WORLD_IDS,
  type PocketWorldId,
} from '../world/pocket/types';
import {
  APPROVED_TRANSFORMATIONS,
  PROTECTED_QUIET_ZONES,
  TRANSFORMATION_BY_WORLD,
  dist2D,
  dist3D,
  isWorldCompleted,
  listCompletedWorlds,
  segmentIntersectsCircle2D,
  type ApprovedTransformationSpec,
  type AttentionChannel,
} from './livingMuseumCatalog';

// ============================================================================
// 100-15 — Foreshadowing Pass
// ============================================================================

export interface ForeshadowClueSpec {
  readonly workOrderId: '100-15';
  readonly worldId: PocketWorldId;
  readonly approvedRewardName: string;
  readonly clueId: string;
  readonly clueAnchor: Vec3;
  readonly subtleVisualCue: string;
  readonly payoffConnection: string;
  /** Must stay subtle: low opacity/intensity so it never competes with earned rewards. */
  readonly maxVisualIntensity: number;
  readonly requiresTextSign: false;
}

export interface ForeshadowClueState {
  readonly worldId: PocketWorldId;
  readonly clueId: string;
  readonly active: boolean;
  readonly fulfilled: boolean;
  readonly visualIntensity: number;
  readonly subtleVisualCue: string;
  readonly payoffConnection: string;
}

export interface ForeshadowPassReport {
  readonly workOrderId: '100-15';
  readonly states: readonly ForeshadowClueState[];
  readonly activeClueCount: number;
  readonly fulfilledCount: number;
  readonly uniqueCluePerWorld: boolean;
  readonly allWithinSubtletyCap: boolean;
  readonly respectsProtectedQuietZones: boolean;
  readonly passed: boolean;
}

export const FORESHADOW_CLUES: readonly ForeshadowClueSpec[] = Object.freeze([
  {
    workOrderId: '100-15',
    worldId: 'W01',
    approvedRewardName: 'Ocean Procession',
    clueId: 'clue-w01-ripple-ring',
    clueAnchor: [88, -0.15, 2],
    subtleVisualCue: 'Concentric slow surface ripples around the still east lagoon fountain basin',
    payoffConnection: 'Whale, turtle, and manta ray emerge along those exact concentric rings',
    maxVisualIntensity: 0.28,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W02',
    approvedRewardName: 'Echoes of Prehistory',
    clueId: 'clue-w02-fern-frond-sway',
    clueAnchor: [-136, 3.2, -6],
    subtleVisualCue: 'Oversized fern fronds parting briefly along the western ravine treeline',
    payoffConnection: 'Full-scale prehistoric silhouettes later pass behind those same fronds',
    maxVisualIntensity: 0.25,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W03',
    approvedRewardName: 'Mechanical Heartbeat',
    clueId: 'clue-w03-brass-hairline',
    clueAnchor: [-38.5, 2.4, 134],
    subtleVisualCue: 'Fine inlaid brass expansion seam tracing from the sundial toward the facade',
    payoffConnection: 'Clockwork gear pulses travel along that inlaid brass seam once awakened',
    maxVisualIntensity: 0.24,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W04',
    approvedRewardName: 'Kinetic Symphony',
    clueId: 'clue-w04-dormant-baffles',
    clueAnchor: [0, 8.5, 18],
    subtleVisualCue: 'Suspended acoustic brass fins aligned in a silent radial chord overhead',
    payoffConnection: 'The silent chord turns into a readable mute-safe visual rhythm wave',
    maxVisualIntensity: 0.26,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W05',
    approvedRewardName: 'Impossible Bloom',
    clueId: 'clue-w05-condensation-veins',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('W05')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('W05')!.anchor[1],
      TRANSFORMATION_BY_WORLD.get('W05')!.anchor[2],
    ],
    subtleVisualCue: 'Dew-traced botanical leaf veins etched on the upper greenhouse panes',
    payoffConnection: 'Lush canopy growth fills those exact upper panes while keeping the door clear',
    maxVisualIntensity: 0.27,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W06',
    approvedRewardName: 'Sky Procession',
    clueId: 'clue-w06-wind-vane-arc',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('W06')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('W06')!.anchor[1] - 4,
      TRANSFORMATION_BY_WORLD.get('W06')!.anchor[2],
    ],
    subtleVisualCue: 'Updraft ribbons curling quietly above the rooftop cafe wind vanes',
    payoffConnection: 'Aerial Skyborne procession lanes bank cleanly along those updraft arcs',
    maxVisualIntensity: 0.22,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W07',
    approvedRewardName: 'Impossible Delivery',
    clueId: 'clue-w07-brass-tube-cap',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('W07')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('W07')!.anchor[1],
      TRANSFORMATION_BY_WORLD.get('W07')!.anchor[2],
    ],
    subtleVisualCue: 'Sealed brass pneumatic dispatch caps seated flush beside the foyer gate',
    payoffConnection: 'Caps unseal to route numbered parcels cleanly across the portal network',
    maxVisualIntensity: 0.25,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W08',
    approvedRewardName: 'Prismatic Courtyard',
    clueId: 'clue-w08-cut-prism-groove',
    clueAnchor: [-2, 2.2, 146],
    subtleVisualCue: 'Beveled quartz edge along the reflecting rill catching a faint white glint',
    payoffConnection: 'Walking past splits that faint glint into controlled courtyard rainbows',
    maxVisualIntensity: 0.26,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W09',
    approvedRewardName: 'Celestial Resurrection',
    clueId: 'clue-w09-star-notch',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('W09')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('W09')!.anchor[1],
      TRANSFORMATION_BY_WORLD.get('W09')!.anchor[2],
    ],
    subtleVisualCue: 'Aligned meridian notches cut into the ruined southern observatory dome ring',
    payoffConnection: 'The restored celestial sky band locks cleanly into those meridian notches',
    maxVisualIntensity: 0.28,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'W10',
    approvedRewardName: "Hero's Return",
    clueId: 'clue-w10-empty-plinth-pawprint',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('W10')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('W10')!.anchor[1],
      TRANSFORMATION_BY_WORLD.get('W10')!.anchor[2],
    ],
    subtleVisualCue: 'Small sun-warmed stone stepping pad at the arrival pier edge',
    payoffConnection: 'Holds the approved Dexter memorial tribute with gentle dignity after W10',
    maxVisualIntensity: 0.24,
    requiresTextSign: false,
  },
  {
    workOrderId: '100-15',
    worldId: 'L01',
    approvedRewardName: 'Guardian of the Horizon',
    clueId: 'clue-l01-dormant-fresnel-glint',
    clueAnchor: [
      TRANSFORMATION_BY_WORLD.get('L01')!.anchor[0],
      TRANSFORMATION_BY_WORLD.get('L01')!.anchor[1],
      TRANSFORMATION_BY_WORLD.get('L01')!.anchor[2],
    ],
    subtleVisualCue: 'Single unlit Fresnel glass facet catching daylight on the southeast headland',
    payoffConnection: 'Becomes the sweeping horizon beam and distant guardian silhouette after L01',
    maxVisualIntensity: 0.29,
    requiresTextSign: false,
  },
]);

export function evaluateForeshadowingPass(
  passport: Passport,
  clues: readonly ForeshadowClueSpec[] = FORESHADOW_CLUES,
): ForeshadowPassReport {
  const seenWorlds = new Set<PocketWorldId>();
  const seenIds = new Set<string>();
  let uniqueCluePerWorld = true;
  let allWithinSubtletyCap = true;
  let respectsProtectedQuietZones = true;

  const states: ForeshadowClueState[] = [];
  for (const clue of clues) {
    if (seenWorlds.has(clue.worldId) || seenIds.has(clue.clueId)) {
      uniqueCluePerWorld = false;
    }
    seenWorlds.add(clue.worldId);
    seenIds.add(clue.clueId);

    if (clue.maxVisualIntensity <= 0 || clue.maxVisualIntensity > 0.35) {
      allWithinSubtletyCap = false;
    }

    for (const qz of PROTECTED_QUIET_ZONES) {
      if (dist3D(clue.clueAnchor, qz.center) < qz.radius) {
        respectsProtectedQuietZones = false;
      }
    }

    const completed = isWorldCompleted(passport, clue.worldId);
    states.push({
      worldId: clue.worldId,
      clueId: clue.clueId,
      active: !completed,
      fulfilled: completed,
      visualIntensity: completed ? 0 : clue.maxVisualIntensity,
      subtleVisualCue: clue.subtleVisualCue,
      payoffConnection: clue.payoffConnection,
    });
  }

  for (const id of ALL_POCKET_WORLD_IDS) {
    if (!seenWorlds.has(id)) uniqueCluePerWorld = false;
  }

  const activeClueCount = states.filter((s) => s.active).length;
  const fulfilledCount = states.filter((s) => s.fulfilled).length;

  return {
    workOrderId: '100-15',
    states,
    activeClueCount,
    fulfilledCount,
    uniqueCluePerWorld,
    allWithinSubtletyCap,
    respectsProtectedQuietZones,
    passed: uniqueCluePerWorld && allWithinSubtletyCap && respectsProtectedQuietZones,
  };
}

// ============================================================================
// 100-16 — Reward Occlusion Heatmap
// ============================================================================

export interface OccluderVolume {
  readonly id: string;
  readonly label: string;
  readonly kind: 'wall' | 'landscaping' | 'reward';
  readonly center: Vec3;
  readonly radius: number;
  readonly height: number;
}

export interface WalkingRouteSample {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
}

export interface HeatmapCell {
  readonly sampleId: string;
  readonly worldId: PocketWorldId;
  readonly occluded: boolean;
  readonly blockedBy: readonly string[];
  readonly distanceMeters: number;
}

export interface WorldOcclusionSummary {
  readonly worldId: PocketWorldId;
  readonly visibleSamples: number;
  readonly totalSamples: number;
  readonly visibilityRatio: number;
  readonly topOccluders: readonly string[];
  readonly flaggedBlindSpot: boolean;
}

export interface RewardOcclusionHeatmapReport {
  readonly workOrderId: '100-16';
  readonly cells: readonly HeatmapCell[];
  readonly summaries: readonly WorldOcclusionSummary[];
  readonly flaggedWorlds: readonly PocketWorldId[];
  readonly meanVisibilityRatio: number;
  readonly passed: boolean;
}

export const DEFAULT_WALKING_ROUTE_SAMPLES: readonly WalkingRouteSample[] = Object.freeze([
  { id: 'route-pier-arrival', label: 'Arrival Pier Landing', position: [0, 2.2, 168] },
  { id: 'route-forecourt-center', label: 'Arrival Forecourt Center', position: [0, 2.2, 146] },
  { id: 'route-sundial-walk', label: 'Southwest Sundial Walk', position: [-28, 2.2, 128] },
  { id: 'route-east-promenade', label: 'East Lagoon Promenade', position: [62, 2.2, 42] },
  { id: 'route-west-trail', label: 'Western Fern Trail', position: [-96, 2.6, 12] },
  { id: 'route-rooftop-bridge', label: 'Rooftop Central Bridge', position: [0, 16.5, 4] },
  { id: 'route-south-ridge', label: 'Southern Observatory Ridge', position: [44, 3.0, 96] },
  { id: 'route-headland-approach', label: 'Lighthouse Headland Path', position: [108, 3.2, 76] },
]);

export const DEFAULT_COURTYARD_OCCLUDERS: readonly OccluderVolume[] = Object.freeze([
  {
    id: 'occ-museum-main-mass',
    label: 'Museum Main Building Mass',
    kind: 'wall',
    center: [0, 6, 44],
    radius: 24,
    height: 14,
  },
  {
    id: 'occ-west-grove-canopy',
    label: 'Western Grove Dense Canopy',
    kind: 'landscaping',
    center: [-74, 4, 62],
    radius: 14,
    height: 11,
  },
  {
    id: 'occ-east-cypress-screen',
    label: 'Eastern Cypress Hedgerow',
    kind: 'landscaping',
    center: [56, 3.5, 92],
    radius: 10,
    height: 9,
  },
]);

export function computeRewardOcclusionHeatmap(
  passport: Passport,
  options?: {
    readonly routeSamples?: readonly WalkingRouteSample[];
    readonly occluders?: readonly OccluderVolume[];
    readonly minVisibilityRatio?: number;
    readonly includeAllWorlds?: boolean;
  },
): RewardOcclusionHeatmapReport {
  const routeSamples = options?.routeSamples ?? DEFAULT_WALKING_ROUTE_SAMPLES;
  const occluders = options?.occluders ?? DEFAULT_COURTYARD_OCCLUDERS;
  const minVisibilityRatio = options?.minVisibilityRatio ?? 0.25;
  const targetWorlds = options?.includeAllWorlds
    ? APPROVED_TRANSFORMATIONS.filter((t) => t.hostWorld === 'exterior')
    : APPROVED_TRANSFORMATIONS.filter(
        (t) => t.hostWorld === 'exterior' && isWorldCompleted(passport, t.worldId),
      );

  const cells: HeatmapCell[] = [];
  const summaries: WorldOcclusionSummary[] = [];

  for (const spec of targetWorlds) {
    let visibleSamples = 0;
    const occluderHits = new Map<string, number>();

    for (const sample of routeSamples) {
      const blockedBy: string[] = [];
      for (const occ of occluders) {
        // Ignore occluders that sit lower than both eye and target elevation.
        const maxElevation = Math.max(sample.position[1], spec.anchor[1]);
        if (occ.center[1] + occ.height * 0.5 < maxElevation - 6) continue;

        // Ignore if target or observer is inside the occluder's own footprint.
        if (
          dist2D(sample.position[0], sample.position[2], occ.center[0], occ.center[2]) <= occ.radius ||
          dist2D(spec.anchor[0], spec.anchor[2], occ.center[0], occ.center[2]) <= occ.radius
        ) {
          continue;
        }

        if (
          segmentIntersectsCircle2D(
            sample.position[0],
            sample.position[2],
            spec.anchor[0],
            spec.anchor[2],
            occ.center[0],
            occ.center[2],
            occ.radius,
          )
        ) {
          blockedBy.push(occ.id);
          occluderHits.set(occ.id, (occluderHits.get(occ.id) ?? 0) + 1);
        }
      }

      const occluded = blockedBy.length > 0;
      if (!occluded) visibleSamples += 1;

      cells.push({
        sampleId: sample.id,
        worldId: spec.worldId,
        occluded,
        blockedBy,
        distanceMeters: Number(dist3D(sample.position, spec.anchor).toFixed(2)),
      });
    }

    const totalSamples = routeSamples.length;
    const visibilityRatio = totalSamples === 0 ? 0 : Number((visibleSamples / totalSamples).toFixed(3));
    const topOccluders = [...occluderHits.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([id]) => id);

    summaries.push({
      worldId: spec.worldId,
      visibleSamples,
      totalSamples,
      visibilityRatio,
      topOccluders,
      flaggedBlindSpot: visibilityRatio < minVisibilityRatio,
    });
  }

  const flaggedWorlds = summaries.filter((s) => s.flaggedBlindSpot).map((s) => s.worldId);
  const meanVisibilityRatio =
    summaries.length === 0
      ? 1
      : Number(
          (
            summaries.reduce((acc, s) => acc + s.visibilityRatio, 0) / summaries.length
          ).toFixed(3),
        );

  return {
    workOrderId: '100-16',
    cells,
    summaries,
    flaggedWorlds,
    meanVisibilityRatio,
    passed: flaggedWorlds.length === 0,
  };
}

// ============================================================================
// 100-18 — Quiet Completion Layer (Reduced-Motion Permanent Change)
// ============================================================================

export interface QuietRewardState {
  readonly worldId: PocketWorldId;
  readonly approvedName: string;
  readonly completed: boolean;
  readonly reducedMotion: boolean;
  /** 0 = completely still; <= 0.15 = ultra-gentle breathing only. */
  readonly motionAmplitude: number;
  /** Flicker frequency in Hz; must be 0 in quiet layer. */
  readonly flickerHz: number;
  /** Unmistakable permanent visual change strength (0..1); >= 0.75 when completed. */
  readonly permanentVisualDelta: number;
  readonly staticLandmarkDescription: string;
}

export interface QuietCompletionLayerReport {
  readonly workOrderId: '100-18';
  readonly reducedMotion: boolean;
  readonly completedCount: number;
  readonly states: readonly QuietRewardState[];
  readonly maxMotionAmplitude: number;
  readonly maxFlickerHz: number;
  readonly allCompletedUnmistakable: boolean;
  readonly passed: boolean;
}

const QUIET_LANDMARKS: Readonly<Record<PocketWorldId, string>> = Object.freeze({
  W01: 'Calm glass-clear lagoon basin with resting sculpted whale, turtle, and manta silhouettes',
  W02: 'Permanent fern-filtered prehistoric silhouette relief along the western ravine treeline',
  W03: 'Warm golden brass clockwork alignment frozen at harmonic noon across the sundial and facade',
  W04: 'Illuminated radial chord of settled acoustic brass fins overhead in the rotunda',
  W05: 'Lush static canopy pressing visibly against the upper greenhouse panes with clear doorway',
  W06: 'Suspended sky-lantern banners and poised aerial sculptures framed cleanly above the roofline',
  W07: 'Open brass dispatch arches with neatly staged glowing parcels at each portal plinth',
  W08: 'Steady low-glare spectral prism bands laid across the reflecting rill stone edge',
  W09: 'Restored deep twilight star-chart dome settled cleanly in the observatory meridian',
  W10: 'Quiet sun-lit Dexter memorial tribute seated peacefully on the arrival pier plinth',
  L01: 'Steady warm horizon beacon glow with a crisp static offshore guardian silhouette',
});

export function buildQuietCompletionLayer(
  passport: Passport,
  options?: { readonly reducedMotion?: boolean; readonly maxAllowedMotion?: number },
): QuietCompletionLayerReport {
  const reducedMotion = options?.reducedMotion ?? true;
  const maxAllowedMotion = options?.maxAllowedMotion ?? 0.08;

  const states: QuietRewardState[] = APPROVED_TRANSFORMATIONS.map((spec) => {
    const completed = isWorldCompleted(passport, spec.worldId);
    const motionAmplitude = !completed ? 0 : reducedMotion ? 0.02 : 0.65;
    const flickerHz = 0;
    const permanentVisualDelta = completed ? 0.88 : 0;

    return {
      worldId: spec.worldId,
      approvedName: spec.approvedName,
      completed,
      reducedMotion,
      motionAmplitude,
      flickerHz,
      permanentVisualDelta,
      staticLandmarkDescription: QUIET_LANDMARKS[spec.worldId],
    };
  });

  const completedStates = states.filter((s) => s.completed);
  const maxMotionAmplitude = states.reduce((m, s) => Math.max(m, s.motionAmplitude), 0);
  const maxFlickerHz = states.reduce((m, s) => Math.max(m, s.flickerHz), 0);
  const allCompletedUnmistakable = completedStates.every((s) => s.permanentVisualDelta >= 0.75);

  const motionBounded = reducedMotion ? maxMotionAmplitude <= maxAllowedMotion : true;

  return {
    workOrderId: '100-18',
    reducedMotion,
    completedCount: completedStates.length,
    states,
    maxMotionAmplitude,
    maxFlickerHz,
    allCompletedUnmistakable,
    passed: motionBounded && maxFlickerHz === 0 && allCompletedUnmistakable,
  };
}

// ============================================================================
// 100-20 — Finale Conflict Matrix
// ============================================================================

export type ConflictSeverity = 'none' | 'advisory' | 'blocking';

export interface RewardPairConflict {
  readonly worldA: PocketWorldId;
  readonly worldB: PocketWorldId;
  readonly distanceMeters: number;
  readonly spatialOverlapMeters: number;
  readonly combinedLightWeight: number;
  readonly sameAttentionChannel: boolean;
  readonly channel: AttentionChannel | null;
  readonly severity: ConflictSeverity;
  readonly reason: string;
}

export interface FinaleConflictMatrixReport {
  readonly workOrderId: '100-20';
  readonly evaluatedWorlds: readonly PocketWorldId[];
  readonly totalPairsEvaluated: number;
  readonly pairs: readonly RewardPairConflict[];
  readonly blockingConflicts: readonly RewardPairConflict[];
  readonly advisoryConflicts: readonly RewardPairConflict[];
  readonly totalLightBudgetWeight: number;
  readonly lightBudgetLimit: number;
  readonly quietZoneViolations: readonly string[];
  readonly passed: boolean;
}

export function evaluateFinaleConflictMatrix(
  specs: readonly ApprovedTransformationSpec[] = APPROVED_TRANSFORMATIONS,
  options?: {
    readonly passport?: Passport;
    readonly lightBudgetLimit?: number;
    readonly pairLightCap?: number;
  },
): FinaleConflictMatrixReport {
  const activeSpecs = options?.passport
    ? specs.filter((s) => isWorldCompleted(options.passport!, s.worldId))
    : specs;
  const lightBudgetLimit = options?.lightBudgetLimit ?? 3.2;
  const pairLightCap = options?.pairLightCap ?? 0.65;

  const pairs: RewardPairConflict[] = [];
  for (let i = 0; i < activeSpecs.length; i += 1) {
    for (let j = i + 1; j < activeSpecs.length; j += 1) {
      const a = activeSpecs[i]!;
      const b = activeSpecs[j]!;
      const sameHost = a.hostWorld === b.hostWorld;
      const distanceMeters = sameHost ? dist3D(a.anchor, b.anchor) : Number.POSITIVE_INFINITY;
      const spatialOverlapMeters = sameHost
        ? Math.max(0, a.effectRadius + b.effectRadius - distanceMeters)
        : 0;
      const combinedLightWeight = Number((a.lightBudgetWeight + b.lightBudgetWeight).toFixed(3));
      const sameAttentionChannel = a.attentionChannel === b.attentionChannel;

      let severity: ConflictSeverity = 'none';
      let reason = 'Clear separation across space, light, and attention.';

      if (spatialOverlapMeters > 8 && (sameAttentionChannel || combinedLightWeight > pairLightCap)) {
        severity = 'blocking';
        reason =
          `Spatial overlap (${spatialOverlapMeters.toFixed(1)}m) with competing ` +
          (sameAttentionChannel ? `${a.attentionChannel} channel` : `light budget (${combinedLightWeight})`);
      } else if (spatialOverlapMeters > 0) {
        severity = 'advisory';
        reason = `Peripheral radius overlap (${spatialOverlapMeters.toFixed(1)}m); verify sightline separation.`;
      } else if (sameHost && sameAttentionChannel && distanceMeters < 45 && combinedLightWeight > pairLightCap) {
        severity = 'advisory';
        reason = `Shared ${a.attentionChannel} channel within ${distanceMeters.toFixed(1)}m.`;
      }

      pairs.push({
        worldA: a.worldId,
        worldB: b.worldId,
        distanceMeters: Number.isFinite(distanceMeters) ? Number(distanceMeters.toFixed(2)) : -1,
        spatialOverlapMeters: Number(spatialOverlapMeters.toFixed(2)),
        combinedLightWeight,
        sameAttentionChannel,
        channel: sameAttentionChannel ? a.attentionChannel : null,
        severity,
        reason,
      });
    }
  }

  const quietZoneViolations: string[] = [];
  for (const spec of activeSpecs) {
    for (const qz of PROTECTED_QUIET_ZONES) {
      if (dist3D(spec.anchor, qz.center) < qz.radius) {
        quietZoneViolations.push(`${spec.worldId} encroaches on ${qz.label}`);
      }
    }
  }

  const totalLightBudgetWeight = Number(
    activeSpecs.reduce((sum, s) => sum + s.lightBudgetWeight, 0).toFixed(3),
  );
  const blockingConflicts = pairs.filter((p) => p.severity === 'blocking');
  const advisoryConflicts = pairs.filter((p) => p.severity === 'advisory');

  return {
    workOrderId: '100-20',
    evaluatedWorlds: activeSpecs.map((s) => s.worldId),
    totalPairsEvaluated: pairs.length,
    pairs,
    blockingConflicts,
    advisoryConflicts,
    totalLightBudgetWeight,
    lightBudgetLimit,
    quietZoneViolations,
    passed:
      blockingConflicts.length === 0 &&
      totalLightBudgetWeight <= lightBudgetLimit &&
      quietZoneViolations.length === 0,
  };
}

export function listActiveNext50Summary(passport: Passport): {
  completed: PocketWorldId[];
  foreshadowing: ForeshadowPassReport;
  quietLayer: QuietCompletionLayerReport;
  conflictMatrix: FinaleConflictMatrixReport;
} {
  return {
    completed: listCompletedWorlds(passport),
    foreshadowing: evaluateForeshadowingPass(passport),
    quietLayer: buildQuietCompletionLayer(passport, { reducedMotion: true }),
    conflictMatrix: evaluateFinaleConflictMatrix(APPROVED_TRANSFORMATIONS, { passport }),
  };
}
