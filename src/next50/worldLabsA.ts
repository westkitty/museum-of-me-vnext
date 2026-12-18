import {
  LAGOON_SURFACE_OUTLINE,
  LAND_SUPPORT_Y,
  lagoonWaterClearance,
} from '../world/exterior/IslandSiteLayout';
import {
  PROTECTED_CINEMA_ENVELOPE,
  ROOF_DECK_Y,
  ROOF_GREENHOUSE_DECK,
  ROOF_GREENHOUSE_SHELL,
} from '../world/exterior/rooftopLayout';
import type { Vec3 } from '../world/layout';
import type { PocketWorldId } from '../world/pocket/types';
import type { Passport } from '../state/Passport';
import {
  dist2D,
  dist3D,
  hasAllElevenCompleted,
  listCompletedWorlds,
  normalizeAngle,
  TRANSFORMATION_BY_WORLD,
} from './livingMuseumCatalog';

// ---------------------------------------------------------------------------
// 100-02 — Finale conductor
// Director for the persistent completion finale (The Eleventh Wonder), with a
// distinct cue per finished world and one readable climax instead of noise.
// ---------------------------------------------------------------------------

export interface FinaleCueSlice {
  readonly worldId: PocketWorldId;
  readonly approvedName: string;
  readonly startSec: number;
  readonly endSec: number;
  readonly peakIntensity: number;
}

export interface FinaleSchedule {
  readonly workOrderId: '100-02';
  readonly eleventhWonderEligible: boolean;
  readonly totalDurationSec: number;
  readonly climaxWindowSec: readonly [number, number];
  readonly cues: readonly FinaleCueSlice[];
  readonly maxSimultaneousCues: number;
  readonly reducedMotion: boolean;
}

export interface FinaleSample {
  readonly timeSec: number;
  readonly activeWorldIds: readonly PocketWorldId[];
  readonly inClimax: boolean;
  readonly combinedLightIntensity: number;
}

export class FinaleConductor {
  readonly schedule: FinaleSchedule;

  constructor(passport: Passport, options?: { readonly reducedMotion?: boolean }) {
    const reducedMotion = Boolean(options?.reducedMotion);
    const completed = listCompletedWorlds(passport);
    const slotDuration = reducedMotion ? 2.0 : 3.2;
    const overlap = reducedMotion ? 0.0 : 0.6;
    const cues: FinaleCueSlice[] = [];
    let cursor = 0;

    for (const worldId of completed) {
      const spec = TRANSFORMATION_BY_WORLD.get(worldId);
      const startSec = Number(cursor.toFixed(2));
      const endSec = Number((cursor + slotDuration).toFixed(2));
      cues.push({
        worldId,
        approvedName: spec?.approvedName ?? worldId,
        startSec,
        endSec,
        peakIntensity: reducedMotion ? 0.35 : 0.72,
      });
      cursor += slotDuration - overlap;
    }

    const climaxStart = completed.length > 0 ? Number((cursor + 0.5).toFixed(2)) : 0;
    const climaxEnd = completed.length > 0 ? Number((climaxStart + (reducedMotion ? 3.0 : 4.5)).toFixed(2)) : 0;

    this.schedule = {
      workOrderId: '100-02',
      eleventhWonderEligible: hasAllElevenCompleted(passport),
      totalDurationSec: climaxEnd,
      climaxWindowSec: [climaxStart, climaxEnd],
      cues,
      maxSimultaneousCues: reducedMotion ? 1 : 2,
      reducedMotion,
    };
  }

  sample(timeSec: number): FinaleSample {
    const t = Math.max(0, timeSec);
    const [cStart, cEnd] = this.schedule.climaxWindowSec;
    const inClimax = this.schedule.cues.length > 0 && t >= cStart && t <= cEnd;
    if (inClimax) {
      const progress = (t - cStart) / Math.max(0.001, cEnd - cStart);
      const envelope = Math.sin(progress * Math.PI);
      const cap = this.schedule.reducedMotion ? 0.45 : 0.92;
      return {
        timeSec: t,
        activeWorldIds: this.schedule.cues.map((c) => c.worldId),
        inClimax: true,
        combinedLightIntensity: Number((envelope * cap).toFixed(3)),
      };
    }

    const active = this.schedule.cues.filter((c) => t >= c.startSec && t < c.endSec);
    const intensity = active.reduce((sum, cue) => {
      const local = (t - cue.startSec) / Math.max(0.001, cue.endSec - cue.startSec);
      return sum + Math.sin(local * Math.PI) * cue.peakIntensity;
    }, 0);

    return {
      timeSec: t,
      activeWorldIds: active.map((c) => c.worldId),
      inClimax: false,
      combinedLightIntensity: Number(Math.min(1, intensity).toFixed(3)),
    };
  }
}

// ---------------------------------------------------------------------------
// 100-04 — Lagoon water choreography
// Whale, turtle, and manta ray emerge in sequence, weave around one another
// inside the real lagoon surface, then leave the fountain calmer permanently.
// ---------------------------------------------------------------------------

export type LagoonCreatureId = 'whale' | 'turtle' | 'manta-ray';

export interface LagoonCreaturePose {
  readonly id: LagoonCreatureId;
  readonly emerged: boolean;
  readonly emergenceProgress: number; // 0..1
  readonly position: Vec3;
  readonly insideLagoonWater: boolean;
  readonly waterClearanceM: number;
}

export interface LagoonChoreographyState {
  readonly workOrderId: '100-04';
  readonly timeSec: number;
  readonly reducedMotion: boolean;
  readonly creatures: readonly LagoonCreaturePose[];
  readonly minPairwiseSeparationM: number;
  readonly fountainTurbulence: number; // starts high during reveal, settles calmer permanently
  readonly settledPermanentCalm: boolean;
  readonly allInsideWater: boolean;
}

const LAGOON_CENTER_X =
  LAGOON_SURFACE_OUTLINE.reduce((s, [x]) => s + x, 0) / LAGOON_SURFACE_OUTLINE.length;
const LAGOON_CENTER_Z =
  LAGOON_SURFACE_OUTLINE.reduce((s, [, z]) => s + z, 0) / LAGOON_SURFACE_OUTLINE.length;

const CREATURE_SPECS: readonly {
  readonly id: LagoonCreatureId;
  readonly emergeAtSec: number;
  readonly orbitRadius: number;
  readonly angularSpeed: number;
  readonly phaseOffset: number;
  readonly heightOffset: number;
}[] = [
  { id: 'whale', emergeAtSec: 0.0, orbitRadius: 12.0, angularSpeed: 0.42, phaseOffset: 0.0, heightOffset: 1.6 },
  { id: 'turtle', emergeAtSec: 2.2, orbitRadius: 8.5, angularSpeed: -0.58, phaseOffset: 2.1, heightOffset: 0.9 },
  { id: 'manta-ray', emergeAtSec: 4.4, orbitRadius: 15.0, angularSpeed: 0.51, phaseOffset: 4.2, heightOffset: 2.1 },
];

export function evaluateLagoonChoreography(
  timeSec: number,
  options?: { readonly reducedMotion?: boolean; readonly revealDurationSec?: number },
): LagoonChoreographyState {
  const reducedMotion = Boolean(options?.reducedMotion);
  const revealDurationSec = options?.revealDurationSec ?? 12.0;
  const t = Math.max(0, timeSec);
  const settleProgress = Math.min(1, Math.max(0, (t - revealDurationSec * 0.75) / (revealDurationSec * 0.25)));

  const creatures: LagoonCreaturePose[] = CREATURE_SPECS.map((spec) => {
    const emergenceProgress = reducedMotion
      ? 1
      : Math.min(1, Math.max(0, (t - spec.emergeAtSec) / 1.8));
    const angle = reducedMotion
      ? spec.phaseOffset
      : spec.phaseOffset + t * spec.angularSpeed * (1 - 0.55 * settleProgress);
    const x = LAGOON_CENTER_X + Math.cos(angle) * spec.orbitRadius;
    const z = LAGOON_CENTER_Z + Math.sin(angle) * spec.orbitRadius;
    const y = -0.3 + emergenceProgress * spec.heightOffset * (1 - 0.35 * settleProgress);
    const clearance = lagoonWaterClearance(x, z);
    return {
      id: spec.id,
      emerged: emergenceProgress > 0,
      emergenceProgress: Number(emergenceProgress.toFixed(3)),
      position: [Number(x.toFixed(2)), Number(y.toFixed(2)), Number(z.toFixed(2))],
      insideLagoonWater: clearance > 0,
      waterClearanceM: Number(clearance.toFixed(2)),
    };
  });

  let minPairwiseSeparationM = Infinity;
  for (let i = 0; i < creatures.length; i++) {
    for (let j = i + 1; j < creatures.length; j++) {
      minPairwiseSeparationM = Math.min(
        minPairwiseSeparationM,
        dist3D(creatures[i].position, creatures[j].position),
      );
    }
  }

  const fountainTurbulence = reducedMotion
    ? 0.18
    : Number((0.92 * (1 - settleProgress) + 0.22 * settleProgress).toFixed(3));

  return {
    workOrderId: '100-04',
    timeSec: t,
    reducedMotion,
    creatures,
    minPairwiseSeparationM: Number(minPairwiseSeparationM.toFixed(2)),
    fountainTurbulence,
    settledPermanentCalm: reducedMotion || settleProgress >= 1,
    allInsideWater: creatures.every((c) => c.insideLagoonWater),
  };
}

// ---------------------------------------------------------------------------
// 100-05 — Impossible Bloom sightline lab
// Tune dense greenery until completed greenhouse glass is obscured without
// hiding the entrance or trapping the camera, staying strictly outside Cinema.
// ---------------------------------------------------------------------------

export interface BloomTuningConfig {
  readonly greeneryDensity: number; // 0..1
  readonly entranceClearanceM: number; // meters around south greenhouse doorway
  readonly cameraBoomClearanceM: number; // meters around visitor camera
  readonly eastOverhangX?: number; // rightmost X reached by foliage
}

export interface BloomSightlineReport {
  readonly workOrderId: '100-05';
  readonly glassObscurationRatio: number; // 0..1
  readonly obscuresGlassSufficiently: boolean;
  readonly entranceClear: boolean;
  readonly cameraUntrapped: boolean;
  readonly clearsProtectedCinema: boolean;
  readonly greenhouseFootprintWidthM: number;
  readonly ok: boolean;
  readonly issues: readonly string[];
}

export function evaluateImpossibleBloomSightlines(
  config: BloomTuningConfig,
): BloomSightlineReport {
  const density = Math.max(0, Math.min(1, config.greeneryDensity));
  const eastOverhangX = config.eastOverhangX ?? ROOF_GREENHOUSE_DECK.maxX;
  const glassObscurationRatio = Number((1 - Math.pow(1 - density, 1.85)).toFixed(3));
  const obscuresGlassSufficiently = glassObscurationRatio >= 0.72;
  const entranceClear = config.entranceClearanceM >= 1.8;
  const cameraUntrapped = config.cameraBoomClearanceM >= 0.9 && density <= 0.96;
  const clearsProtectedCinema = eastOverhangX < PROTECTED_CINEMA_ENVELOPE.minX;

  const issues: string[] = [];
  if (!obscuresGlassSufficiently) {
    issues.push(`Glass obscuration ${glassObscurationRatio} is below target 0.72.`);
  }
  if (!entranceClear) {
    issues.push(`Entrance clearance ${config.entranceClearanceM} m is below minimum 1.8 m.`);
  }
  if (!cameraUntrapped) {
    issues.push('Camera clearance is too tight or foliage density traps camera.');
  }
  if (!clearsProtectedCinema) {
    issues.push(
      `Foliage east overhang X=${eastOverhangX} encroaches on Protected Cinema Envelope (minX=${PROTECTED_CINEMA_ENVELOPE.minX}).`,
    );
  }

  return {
    workOrderId: '100-05',
    glassObscurationRatio,
    obscuresGlassSufficiently,
    entranceClear,
    cameraUntrapped,
    clearsProtectedCinema,
    greenhouseFootprintWidthM: Number(
      (ROOF_GREENHOUSE_SHELL.maxX - ROOF_GREENHOUSE_SHELL.minX).toFixed(2),
    ),
    ok: issues.length === 0,
    issues,
  };
}

// ---------------------------------------------------------------------------
// 100-06 — Echoes from the Fern Island
// Stage prehistoric shadows through Western Fern Ravine foliage at full scale;
// test noticeability without requiring a sign.
// ---------------------------------------------------------------------------

export interface FernEchoNoticeabilityReport {
  readonly workOrderId: '100-06';
  readonly silhouettePosition: Vec3;
  readonly silhouetteHeightM: number;
  readonly angularSpanDeg: number;
  readonly inVisitorFov: boolean;
  readonly mistContrast: number; // 0..1
  readonly noticeableWithoutSign: boolean;
  readonly reducedMotion: boolean;
}

const RAVINE_ANCHOR: Vec3 = [-134.5, LAND_SUPPORT_Y, -5.1];

export function evaluateFernIslandEchoes(
  timeSec: number,
  visitorPos: Vec3,
  visitorYawRad: number,
  options?: { readonly reducedMotion?: boolean; readonly silhouetteHeightM?: number; readonly mistDensity?: number },
): FernEchoNoticeabilityReport {
  const reducedMotion = Boolean(options?.reducedMotion);
  const silhouetteHeightM = options?.silhouetteHeightM ?? 6.2; // full-scale prehistoric stature
  const mistDensity = Math.max(0, Math.min(1, options?.mistDensity ?? 0.35));

  const driftZ = reducedMotion ? 0 : Math.sin(timeSec * 0.28) * 9.0;
  const silhouettePosition: Vec3 = [
    RAVINE_ANCHOR[0] - 12.0,
    RAVINE_ANCHOR[1] + silhouetteHeightM * 0.5,
    RAVINE_ANCHOR[2] + driftZ,
  ];

  const dist = Math.max(0.5, dist3D(visitorPos, silhouettePosition));
  const angularSpanDeg = Number(((2 * Math.atan(silhouetteHeightM / (2 * dist)) * 180) / Math.PI).toFixed(2));
  const bearing = Math.atan2(
    silhouettePosition[0] - visitorPos[0],
    silhouettePosition[2] - visitorPos[2],
  );
  const yawDelta = Math.abs(normalizeAngle(bearing - visitorYawRad));
  const inVisitorFov = yawDelta <= (65 * Math.PI) / 180;
  const mistContrast = Number(((1 - mistDensity * 0.65) * 0.88).toFixed(3));
  const noticeableWithoutSign = inVisitorFov && angularSpanDeg >= 10 && mistContrast >= 0.4;

  return {
    workOrderId: '100-06',
    silhouettePosition,
    silhouetteHeightM,
    angularSpanDeg,
    inVisitorFov,
    mistContrast,
    noticeableWithoutSign,
    reducedMotion,
  };
}

// ---------------------------------------------------------------------------
// 100-07 — Mechanical Heartbeat propagation
// Lace W03 sundial rhythm into nearby gears and courtyard architecture so one
// beat visibly travels across the courtyard without harsh strobing.
// ---------------------------------------------------------------------------

export interface HeartbeatNodeSample {
  readonly id: string;
  readonly position: Vec3;
  readonly distanceFromSundialM: number;
  readonly phaseRad: number;
  readonly pulseIntensity: number; // soft envelope 0..0.85
}

export interface MechanicalHeartbeatReport {
  readonly workOrderId: '100-07';
  readonly timeSec: number;
  readonly bpm: number;
  readonly reducedMotion: boolean;
  readonly nodes: readonly HeartbeatNodeSample[];
  readonly monotonicPhaseLag: boolean;
  readonly maxPulseIntensity: number;
  readonly noHarshStrobe: boolean;
}

const SUNDIAL_ORIGIN: Vec3 = [-38.5, LAND_SUPPORT_Y + 1.4, 134];
const HEARTBEAT_NODES: readonly { readonly id: string; readonly position: Vec3 }[] = [
  { id: 'sundial-gnomon', position: SUNDIAL_ORIGIN },
  { id: 'terrace-gear-west', position: [-34.0, LAND_SUPPORT_Y + 1.8, 130.0] },
  { id: 'courtyard-column-sw', position: [-22.0, LAND_SUPPORT_Y + 3.2, 128.0] },
  { id: 'facade-floodlight-west', position: [-10.0, ROOF_DECK_Y * 0.45, 124.0] },
  { id: 'facade-floodlight-east', position: [10.0, ROOF_DECK_Y * 0.45, 124.0] },
];

export function evaluateMechanicalHeartbeat(
  timeSec: number,
  options?: { readonly bpm?: number; readonly propagationSpeedMps?: number; readonly reducedMotion?: boolean },
): MechanicalHeartbeatReport {
  const bpm = Math.max(20, Math.min(90, options?.bpm ?? 48));
  const propagationSpeedMps = Math.max(4, options?.propagationSpeedMps ?? 18);
  const reducedMotion = Boolean(options?.reducedMotion);
  const omega = (bpm / 60) * Math.PI * 2;

  const nodes: HeartbeatNodeSample[] = HEARTBEAT_NODES.map((node) => {
    const distanceFromSundialM = Number(
      dist2D(SUNDIAL_ORIGIN[0], SUNDIAL_ORIGIN[2], node.position[0], node.position[2]).toFixed(2),
    );
    const lag = distanceFromSundialM / propagationSpeedMps;
    const phaseRad = reducedMotion ? 0 : Number((omega * (timeSec - lag)).toFixed(4));
    const rawWave = 0.5 + 0.5 * Math.sin(phaseRad);
    const pulseIntensity = reducedMotion
      ? 0.32
      : Number((0.2 + rawWave * 0.58).toFixed(3));
    return {
      id: node.id,
      position: node.position,
      distanceFromSundialM,
      phaseRad,
      pulseIntensity,
    };
  });

  let monotonicPhaseLag = true;
  if (!reducedMotion) {
    for (let i = 1; i < nodes.length; i++) {
      if (nodes[i].distanceFromSundialM > nodes[i - 1].distanceFromSundialM && nodes[i].phaseRad >= nodes[i - 1].phaseRad) {
        monotonicPhaseLag = false;
      }
    }
  }
  const maxPulseIntensity = Math.max(...nodes.map((n) => n.pulseIntensity));

  return {
    workOrderId: '100-07',
    timeSec,
    bpm,
    reducedMotion,
    nodes,
    monotonicPhaseLag,
    maxPulseIntensity,
    noHarshStrobe: maxPulseIntensity <= 0.85,
  };
}

// ---------------------------------------------------------------------------
// 100-08 — Kinetic Symphony without audio
// Motion timing editor making W04 Digital Beat World readable muted and
// keeping music cue sheets replaceable later.
// ---------------------------------------------------------------------------

export interface SymphonyTrackSpec {
  readonly id: string;
  readonly role: 'bass' | 'melody' | 'rhythm';
  readonly beatSubdivision: number; // e.g. 1, 2, 4
  readonly displacementM: number;
  readonly luminanceSwing: number; // 0..0.8
}

export interface KineticCueSheetRef {
  readonly cueSheetId: string;
  readonly bpm: number;
  readonly audioEnabled: boolean;
}

export interface KineticFrameOutput {
  readonly workOrderId: '100-08';
  readonly cueSheetId: string;
  readonly audioEnabled: boolean;
  readonly reducedMotion: boolean;
  readonly readableMuted: boolean;
  readonly channels: readonly {
    readonly id: string;
    readonly role: SymphonyTrackSpec['role'];
    readonly offsetY: number;
    readonly luminance: number;
  }[];
}

export const DEFAULT_SYMPHONY_TRACKS: readonly SymphonyTrackSpec[] = Object.freeze([
  { id: 'sculpture-bass', role: 'bass', beatSubdivision: 1, displacementM: 0.9, luminanceSwing: 0.55 },
  { id: 'sculpture-melody', role: 'melody', beatSubdivision: 2, displacementM: 0.65, luminanceSwing: 0.48 },
  { id: 'sculpture-rhythm', role: 'rhythm', beatSubdivision: 4, displacementM: 0.45, luminanceSwing: 0.42 },
]);

export class KineticSymphonyEditor {
  private cueSheet: KineticCueSheetRef;
  private tracks: SymphonyTrackSpec[];

  constructor(
    cueSheet: KineticCueSheetRef = { cueSheetId: 'silent-visual-default', bpm: 96, audioEnabled: false },
    tracks: readonly SymphonyTrackSpec[] = DEFAULT_SYMPHONY_TRACKS,
  ) {
    this.cueSheet = { ...cueSheet };
    this.tracks = tracks.map((t) => ({ ...t }));
  }

  replaceMusicCueSheet(next: KineticCueSheetRef): void {
    if (!next.cueSheetId.trim()) {
      throw new Error('cueSheetId must be non-empty');
    }
    if (!Number.isFinite(next.bpm) || next.bpm < 30 || next.bpm > 220) {
      throw new Error(`Invalid BPM: ${next.bpm}`);
    }
    this.cueSheet = { ...next };
  }

  setTrackTiming(trackId: string, patch: Partial<Pick<SymphonyTrackSpec, 'beatSubdivision' | 'displacementM' | 'luminanceSwing'>>): boolean {
    const idx = this.tracks.findIndex((t) => t.id === trackId);
    if (idx === -1) return false;
    const prev = this.tracks[idx];
    this.tracks[idx] = {
      ...prev,
      beatSubdivision: patch.beatSubdivision ?? prev.beatSubdivision,
      displacementM: patch.displacementM ?? prev.displacementM,
      luminanceSwing: patch.luminanceSwing ?? prev.luminanceSwing,
    };
    return true;
  }

  evaluate(timeSec: number, options?: { readonly reducedMotion?: boolean }): KineticFrameOutput {
    const reducedMotion = Boolean(options?.reducedMotion);
    const beatsElapsed = (Math.max(0, timeSec) * this.cueSheet.bpm) / 60;
    const channels = this.tracks.map((track) => {
      const phase = beatsElapsed * track.beatSubdivision * Math.PI * 2;
      const wave = 0.5 + 0.5 * Math.sin(phase);
      const offsetY = reducedMotion ? 0 : Number(((wave - 0.5) * 2 * track.displacementM).toFixed(3));
      const luminance = reducedMotion
        ? Number((0.45 + track.luminanceSwing * 0.25).toFixed(3))
        : Number((0.3 + wave * track.luminanceSwing).toFixed(3));
      return {
        id: track.id,
        role: track.role,
        offsetY,
        luminance,
      };
    });

    const distinctRoles = new Set(channels.map((c) => c.role)).size;
    const visualRange = Math.max(...this.tracks.map((t) => t.luminanceSwing));
    const readableMuted = distinctRoles >= 3 && visualRange >= 0.35;

    return {
      workOrderId: '100-08',
      cueSheetId: this.cueSheet.cueSheetId,
      audioEnabled: this.cueSheet.audioEnabled,
      reducedMotion,
      readableMuted,
      channels,
    };
  }
}
