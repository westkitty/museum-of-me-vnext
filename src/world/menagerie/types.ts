import type * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';

export type MenagerieSpecimenId =
  | 'magma-pleuron'
  | 'lyriboris'
  | 'feralseed'
  | 'foldhowl'
  | 'gridsaint'
  | 'cradle-exe'
  | 'skymourn';

export type EnclosureClass = 'small' | 'medium' | 'monumental';

export type QualificationStatus =
  | 'SOURCE_IDENTIFIED'
  | 'SOURCE_BYTES_VERIFIED'
  | 'PLANNED'
  | 'IMPLEMENTED'
  | 'TECHNICALLY_VERIFIED'
  | 'VISUALLY_APPROVED'
  | 'INTEGRATED'
  | 'UNVERIFIED'
  | 'BLOCKED'
  | 'SUPERSEDED';

export type OwnerApprovalStatus = 'PENDING_OWNER' | 'APPROVED' | 'REVISION_REQUESTED';

export type SpecimenLifecycleState =
  | 'dormant'
  | 'autonomous'
  | 'acknowledging'
  | 'responding'
  | 'refusing'
  | 'recovering';

export type SpecimenQualityTier = 'low' | 'medium' | 'high';

export interface SpecimenBounds {
  readonly min: readonly [number, number, number];
  readonly max: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly center: readonly [number, number, number];
}

export interface EnrichmentInput {
  readonly kind:
    | 'musical-motif'
    | 'thermal-dial'
    | 'power-crank'
    | 'geometric-toy'
    | 'magma-valve'
    | 'botanical-sample'
    | 'music-box'
    | 'generic';
  readonly notes?: readonly number[];
  readonly thermalDelta?: number;
  readonly supplyLevel?: number;
  readonly toyPhase?: number;
  readonly valveQuantity?: number;
  readonly sampleKind?: 'fern' | 'moss' | 'orchid';
  readonly melodyIndex?: number;
  readonly forceRefusal?: boolean;
}

export interface EnrichmentOutcome {
  readonly apparatusWorked: boolean;
  readonly decision: 'responded' | 'refused' | 'ignored';
  readonly summary: string;
  readonly nonAuditoryTranscript: string;
  readonly responseNotes?: readonly number[];
  readonly thermalShift?: number;
  readonly cooldownRemaining: number;
}

export interface SpecimenUpdateContext {
  readonly elapsed: number;
  readonly reducedMotion: boolean;
  readonly qualityTier: SpecimenQualityTier;
  readonly visitorDistance: number;
  readonly observerPosition?: readonly [number, number, number];
}

export interface SpecimenDiagnostics {
  readonly specimenId: MenagerieSpecimenId;
  readonly state: SpecimenLifecycleState;
  readonly effectsEnabled: boolean;
  readonly qualityTier: SpecimenQualityTier;
  readonly triangles: number;
  readonly meshes: number;
  readonly materials: number;
  readonly textures: number;
  readonly scopeSize: number;
  readonly bounds: SpecimenBounds;
  readonly lastInteractionSummary: string;
  readonly cooldownRemaining: number;
}

export interface SpecimenInterpretiveCopy {
  readonly publicDescription: string;
  readonly enrichmentPrompt: string;
  readonly incidentTitle: string;
  readonly historicalNote: string;
}

export interface SpecimenRegistryRecord {
  readonly specimenId: MenagerieSpecimenId;
  readonly folioId: string;
  readonly canonAnchor: string;
  readonly displayName: string;
  readonly family: string;
  readonly classification: string;
  readonly affinity: string;
  readonly threat: string;
  readonly enclosureClass: EnclosureClass;
  readonly fieldGuideAlias: string | null;
  readonly sourceRevision: string;
  readonly sourceModel: string;
  readonly generationEntryPoint: string;
  readonly runtimeAssetIdentity: string;
  readonly runtimeAssetHash: string;
  readonly referenceAuthority: string;
  readonly modelBounds: SpecimenBounds;
  readonly motionBounds: SpecimenBounds;
  readonly animationCapabilities: readonly string[];
  readonly interactionCapabilities: readonly string[];
  readonly qualificationStatus: QualificationStatus;
  readonly ownerApprovalStatus: OwnerApprovalStatus;
  readonly knownDefects: readonly string[];
  readonly museumRevision: string;
  readonly dexSculptRevision: string;
  readonly interpretive: SpecimenInterpretiveCopy;
}

export interface MenagerieSpecimenController {
  readonly id: MenagerieSpecimenId;
  readonly revision: string;
  readonly root: THREE.Group;
  readonly scope: ResourceScope;
  measureBounds(): SpecimenBounds;
  update(dt: number, ctx: SpecimenUpdateContext): void;
  setProximity(distance: number): void;
  triggerEnrichment(input: EnrichmentInput): EnrichmentOutcome;
  setEffectsEnabled(enabled: boolean): void;
  setQualityTier(tier: SpecimenQualityTier): void;
  setDiagnosticSeed(seed: number): void;
  getDiagnostics(): SpecimenDiagnostics;
  reset(): void;
  dispose(): void;
}
