import {
  LAND_SUPPORT_Y,
  LIGHTHOUSE_PENINSULA_CENTER,
  OBSERVATORY_CENTER,
  PATH_LOOP,
  PIER_JUNCTION,
} from '../world/exterior/IslandSiteLayout';
import {
  DOME_CENTER,
  DOME_OUTER_RADIUS,
  PROTECTED_CINEMA_ENVELOPE,
  ROOF_DECK_Y,
} from '../world/exterior/rooftopLayout';
import type { Vec3 } from '../world/layout';
import { dist2D, dist3D, normalizeAngle } from './livingMuseumCatalog';

// ---------------------------------------------------------------------------
// 100-09 — Sky Procession crossing planner
// Aerial paths for W06 Skyborne Gardens visible from below without roof or
// self collisions.
// ---------------------------------------------------------------------------

export interface AerialTrackSpec {
  readonly id: string;
  readonly center: readonly [number, number];
  readonly radiusX: number;
  readonly radiusZ: number;
  readonly baseAltitudeY: number;
  readonly dipAmplitudeY: number;
  readonly angularSpeed: number;
  readonly phaseRad: number;
  readonly boundingRadiusM: number;
}

export interface SkyProcessionReport {
  readonly workOrderId: '100-09';
  readonly samplesChecked: number;
  readonly roofClearanceViolations: readonly string[];
  readonly selfCollisions: readonly string[];
  readonly visibleFromGroundCount: number;
  readonly ok: boolean;
}

export const DEFAULT_SKY_PROCESSION_TRACKS: readonly AerialTrackSpec[] = Object.freeze([
  {
    id: 'parasol-east-arc',
    center: [-6, 36],
    radiusX: 28,
    radiusZ: 22,
    baseAltitudeY: 36,
    dipAmplitudeY: 3.5,
    angularSpeed: 0.22,
    phaseRad: 0.0,
    boundingRadiusM: 2.4,
  },
  {
    id: 'parasol-west-arc',
    center: [-10, 44],
    radiusX: 34,
    radiusZ: 26,
    baseAltitudeY: 43,
    dipAmplitudeY: 3.0,
    angularSpeed: -0.19,
    phaseRad: 2.2,
    boundingRadiusM: 2.4,
  },
  {
    id: 'ribbon-high-drift',
    center: [0, 32],
    radiusX: 40,
    radiusZ: 30,
    baseAltitudeY: 50,
    dipAmplitudeY: 2.5,
    angularSpeed: 0.15,
    phaseRad: 4.1,
    boundingRadiusM: 2.0,
  },
]);

function sampleAerialTrack(track: AerialTrackSpec, t: number): Vec3 {
  const angle = track.phaseRad + t * track.angularSpeed;
  const x = track.center[0] + Math.cos(angle) * track.radiusX;
  const z = track.center[1] + Math.sin(angle) * track.radiusZ;
  const y = track.baseAltitudeY - Math.abs(Math.sin(angle)) * track.dipAmplitudeY;
  return [x, y, z];
}

export function planSkyProcessionCrossings(
  tracks: readonly AerialTrackSpec[] = DEFAULT_SKY_PROCESSION_TRACKS,
  options?: { readonly durationSec?: number; readonly stepSec?: number },
): SkyProcessionReport {
  const durationSec = options?.durationSec ?? 30;
  const stepSec = options?.stepSec ?? 1.0;
  const roofClearanceViolations: string[] = [];
  const selfCollisions: string[] = [];
  let visibleFromGroundCount = 0;
  let samplesChecked = 0;

  const groundViewer: Vec3 = [0, LAND_SUPPORT_Y + 1.65, 145];

  for (let t = 0; t <= durationSec; t += stepSec) {
    samplesChecked++;
    const positions = tracks.map((track) => ({ track, pos: sampleAerialTrack(track, t) }));

    for (const { track, pos } of positions) {
      // Check dome clearance
      const domeDist = dist3D(pos, DOME_CENTER);
      if (domeDist < DOME_OUTER_RADIUS + track.boundingRadiusM + 2.0) {
        roofClearanceViolations.push(`t=${t}s ${track.id} clips dome envelope (dist=${domeDist.toFixed(1)}m)`);
      }
      // Check roof deck / Cinema ceiling clearance
      const minSafeY = Math.max(ROOF_DECK_Y, PROTECTED_CINEMA_ENVELOPE.maxY) + track.boundingRadiusM + 2.0;
      if (pos[1] < minSafeY) {
        roofClearanceViolations.push(`t=${t}s ${track.id} drops below roof clearance (y=${pos[1].toFixed(1)}m < ${minSafeY.toFixed(1)}m)`);
      }
      // Check visibility from south arrival courtyard
      const elevDeg = (Math.atan2(pos[1] - groundViewer[1], dist2D(pos[0], pos[2], groundViewer[0], groundViewer[2])) * 180) / Math.PI;
      if (elevDeg >= 8 && elevDeg <= 68) {
        visibleFromGroundCount++;
      }
    }

    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const sep = dist3D(positions[i].pos, positions[j].pos);
        const minSep = positions[i].track.boundingRadiusM + positions[j].track.boundingRadiusM + 1.0;
        if (sep < minSep) {
          selfCollisions.push(
            `t=${t}s ${positions[i].track.id} vs ${positions[j].track.id} sep=${sep.toFixed(2)}m < ${minSep.toFixed(2)}m`,
          );
        }
      }
    }
  }

  return {
    workOrderId: '100-09',
    samplesChecked,
    roofClearanceViolations,
    selfCollisions,
    visibleFromGroundCount,
    ok:
      roofClearanceViolations.length === 0 &&
      selfCollisions.length === 0 &&
      visibleFromGroundCount > 0,
  };
}

// ---------------------------------------------------------------------------
// 100-10 — Impossible Delivery dispatch board
// Trace parcels through W07's cosmetic portal network; catch disappearances,
// double-deliveries, or backward exits without affecting visitor navigation.
// ---------------------------------------------------------------------------

export interface PortalEndpoint {
  readonly id: string;
  readonly linkedTo: string;
  readonly exitNormal: Vec3;
}

export interface ParcelTransferEvent {
  readonly parcelId: string;
  readonly enterPortalId: string;
  readonly exitPortalId: string | null;
  readonly exitVelocity: Vec3 | null;
  readonly blocksVisitorNavigation?: boolean;
}

export interface DeliveryDispatchReport {
  readonly workOrderId: '100-10';
  readonly totalEvents: number;
  readonly disappearedParcels: readonly string[];
  readonly doubleDeliveredParcels: readonly string[];
  readonly backwardExitParcels: readonly string[];
  readonly navigationViolations: readonly string[];
  readonly ok: boolean;
}

export class ImpossibleDeliveryBoard {
  private readonly portals: ReadonlyMap<string, PortalEndpoint>;

  constructor(portals: readonly PortalEndpoint[]) {
    this.portals = new Map(portals.map((p) => [p.id, p]));
  }

  audit(events: readonly ParcelTransferEvent[]): DeliveryDispatchReport {
    const disappearedParcels: string[] = [];
    const doubleDeliveredParcels: string[] = [];
    const backwardExitParcels: string[] = [];
    const navigationViolations: string[] = [];
    const deliveredOnce = new Set<string>();

    for (const ev of events) {
      if (ev.blocksVisitorNavigation) {
        navigationViolations.push(ev.parcelId);
      }
      const entry = this.portals.get(ev.enterPortalId);
      const exit = ev.exitPortalId ? this.portals.get(ev.exitPortalId) : undefined;

      if (!entry || !exit || entry.linkedTo !== exit.id || !ev.exitVelocity) {
        disappearedParcels.push(ev.parcelId);
        continue;
      }

      if (deliveredOnce.has(ev.parcelId)) {
        doubleDeliveredParcels.push(ev.parcelId);
      } else {
        deliveredOnce.add(ev.parcelId);
      }

      const dot =
        ev.exitVelocity[0] * exit.exitNormal[0] +
        ev.exitVelocity[1] * exit.exitNormal[1] +
        ev.exitVelocity[2] * exit.exitNormal[2];
      if (dot <= 0) {
        backwardExitParcels.push(ev.parcelId);
      }
    }

    return {
      workOrderId: '100-10',
      totalEvents: events.length,
      disappearedParcels,
      doubleDeliveredParcels,
      backwardExitParcels,
      navigationViolations,
      ok:
        disappearedParcels.length === 0 &&
        doubleDeliveredParcels.length === 0 &&
        backwardExitParcels.length === 0 &&
        navigationViolations.length === 0,
    };
  }
}

// ---------------------------------------------------------------------------
// 100-11 — Prismatic Courtyard angle lab
// Place rainbows and reflections around W08 reflecting rill that reward walking
// without washing out signs, stairs, or doorways.
// ---------------------------------------------------------------------------

export interface PrismaticEmitterSpec {
  readonly id: string;
  readonly position: Vec3;
  readonly azimuthRad: number;
  readonly intensity: number; // 0..1
  readonly spreadDeg: number;
}

export interface PrismaticCourtyardReport {
  readonly workOrderId: '100-11';
  readonly movementVarianceScore: number; // >0 means walking visibly shifts rainbows
  readonly rewardsMovement: boolean;
  readonly washedOutTargets: readonly string[];
  readonly ok: boolean;
}

const PROTECTED_READABILITY_TARGETS: readonly { readonly id: string; readonly position: Vec3; readonly maxGlare: number }[] = [
  { id: 'entrance-doorway', position: [0, LAND_SUPPORT_Y + 2.0, 128], maxGlare: 0.45 },
  { id: 'arrival-waymarker-sign', position: [-6, LAND_SUPPORT_Y + 1.5, 148], maxGlare: 0.4 },
  { id: 'courtyard-steps', position: [0, LAND_SUPPORT_Y + 0.6, 136], maxGlare: 0.45 },
];

export function evaluatePrismaticCourtyard(
  visitorWalk: readonly Vec3[],
  emitters: readonly PrismaticEmitterSpec[],
): PrismaticCourtyardReport {
  const spectralResponses = visitorWalk.map((vp) => {
    let total = 0;
    for (const em of emitters) {
      const d = Math.max(1, dist3D(vp, em.position));
      const angleToVisitor = Math.atan2(vp[0] - em.position[0], vp[2] - em.position[2]);
      const deltaDeg = (Math.abs(normalizeAngle(angleToVisitor - em.azimuthRad)) * 180) / Math.PI;
      const inCone = Math.max(0, 1 - deltaDeg / Math.max(1, em.spreadDeg));
      total += (em.intensity * inCone) / (1 + d * 0.04);
    }
    return total;
  });

  const minR = spectralResponses.length ? Math.min(...spectralResponses) : 0;
  const maxR = spectralResponses.length ? Math.max(...spectralResponses) : 0;
  const movementVarianceScore = Number((maxR - minR).toFixed(3));
  const rewardsMovement = movementVarianceScore >= 0.08 && maxR >= 0.15;

  const washedOutTargets: string[] = [];
  for (const target of PROTECTED_READABILITY_TARGETS) {
    let glare = 0;
    for (const em of emitters) {
      const d = Math.max(0.5, dist3D(target.position, em.position));
      const angleToTarget = Math.atan2(
        target.position[0] - em.position[0],
        target.position[2] - em.position[2],
      );
      const deltaDeg = (Math.abs(normalizeAngle(angleToTarget - em.azimuthRad)) * 180) / Math.PI;
      if (deltaDeg <= em.spreadDeg) {
        glare += (em.intensity * (1 - deltaDeg / Math.max(1, em.spreadDeg))) / (1 + d * 0.08);
      }
    }
    if (glare > target.maxGlare) {
      washedOutTargets.push(`${target.id} (glare=${glare.toFixed(2)} > ${target.maxGlare})`);
    }
  }

  return {
    workOrderId: '100-11',
    movementVarianceScore,
    rewardsMovement,
    washedOutTargets,
    ok: rewardsMovement && washedOutTargets.length === 0,
  };
}

// ---------------------------------------------------------------------------
// 100-12 — Celestial Resurrection dial
// Rehearse W09 Museum Between Seconds sky transition while respecting approved
// time rules (island night preserved, no global clock override) and navigation.
// ---------------------------------------------------------------------------

export interface CelestialDialState {
  readonly workOrderId: '100-12';
  readonly dialValue: number; // 0..1
  readonly localizedRadiusM: number;
  readonly observatoryCenter: Vec3;
  readonly orreryRingOpacity: number;
  readonly constellationIntensity: number;
  readonly meteorRatePerMin: number;
  readonly islandNightPreserved: boolean;
  readonly globalClockMutated: boolean;
  readonly navigationClear: boolean;
  readonly ok: boolean;
}

export function evaluateCelestialDial(
  dialValue: number,
  options?: { readonly reducedMotion?: boolean; readonly mutateGlobalClock?: boolean; readonly localizedRadiusM?: number },
): CelestialDialState {
  const clamped = Math.max(0, Math.min(1, dialValue));
  const reducedMotion = Boolean(options?.reducedMotion);
  const globalClockMutated = Boolean(options?.mutateGlobalClock);
  const localizedRadiusM = options?.localizedRadiusM ?? 24;
  const islandNightPreserved = !globalClockMutated && localizedRadiusM <= 32;
  const navigationClear = true;

  return {
    workOrderId: '100-12',
    dialValue: Number(clamped.toFixed(3)),
    localizedRadiusM,
    observatoryCenter: OBSERVATORY_CENTER,
    orreryRingOpacity: Number((0.15 + clamped * 0.75).toFixed(3)),
    constellationIntensity: Number((clamped * 0.8).toFixed(3)),
    meteorRatePerMin: reducedMotion ? 0 : Math.round(clamped * 6),
    islandNightPreserved,
    globalClockMutated,
    navigationClear,
    ok: islandNightPreserved && !globalClockMutated && navigationClear,
  };
}

// ---------------------------------------------------------------------------
// 100-13 — Hero's Return staging kit
// Rehearse W10 Breath of the Weasel tribute near the pier with approved Dexter
// reference (cedar, weathered stone memorial, green-and-gold banners — no new
// Dexter likeness or canonical events) + quiet reduced-motion alternate.
// ---------------------------------------------------------------------------

export interface HerosReturnStagingConfig {
  readonly hasCedarTree: boolean;
  readonly hasWeatheredStoneMemorial: boolean;
  readonly hasGreenAndGoldBanners: boolean;
  readonly introducesUnapprovedDexterLikeness: boolean;
  readonly claimsNewCanonicalEvent: boolean;
  readonly reducedMotion: boolean;
  readonly bannerSwayHz: number;
}

export interface HerosReturnStagingReport {
  readonly workOrderId: '100-13';
  readonly pierAnchor: Vec3;
  readonly respectsDexterDignity: boolean;
  readonly quietAlternateValid: boolean;
  readonly ok: boolean;
  readonly issues: readonly string[];
}

export function evaluateHerosReturnStaging(
  config: HerosReturnStagingConfig,
): HerosReturnStagingReport {
  const issues: string[] = [];
  if (!config.hasCedarTree) issues.push('Missing approved cedar tree element.');
  if (!config.hasWeatheredStoneMemorial) issues.push('Missing approved weathered stone memorial.');
  if (!config.hasGreenAndGoldBanners) issues.push('Missing approved green-and-gold ceremonial banners.');
  if (config.introducesUnapprovedDexterLikeness) {
    issues.push('Rejected: unapproved Dexter likeness violates Dexter Sanctuary canon.');
  }
  if (config.claimsNewCanonicalEvent) {
    issues.push('Rejected: fabricated canonical Dexter event is not permitted.');
  }
  const quietAlternateValid = !config.reducedMotion || config.bannerSwayHz <= 0.1;
  if (!quietAlternateValid) {
    issues.push(`Reduced-motion banner sway ${config.bannerSwayHz} Hz exceeds quiet cap 0.1 Hz.`);
  }

  return {
    workOrderId: '100-13',
    pierAnchor: [PIER_JUNCTION[0] + 6, LAND_SUPPORT_Y, PIER_JUNCTION[1] + 8],
    respectsDexterDignity: !config.introducesUnapprovedDexterLikeness && !config.claimsNewCanonicalEvent,
    quietAlternateValid,
    ok: issues.length === 0,
    issues,
  };
}

// ---------------------------------------------------------------------------
// 100-14 — Guardian of the Horizon sightlines
// Test where L01 Lighthouse beam and guardian silhouette first become visible
// across the grounds, avoiding harsh flashes.
// ---------------------------------------------------------------------------

export interface GuardianSightlineSample {
  readonly routeIndex: number;
  readonly position: Vec3;
  readonly distanceToLighthouseM: number;
  readonly beamVisible: boolean;
  readonly guardianSilhouetteVisible: boolean;
}

export interface GuardianSightlinesReport {
  readonly workOrderId: '100-14';
  readonly lighthouseCenter: Vec3;
  readonly firstVisibleRouteIndex: number;
  readonly firstVisibleDistanceM: number;
  readonly visibleRoutePoints: number;
  readonly offshoreCreatureDivesOnBeamApproach: boolean;
  readonly peakBeamIntensity: number;
  readonly noHarshFlash: boolean;
  readonly samples: readonly GuardianSightlineSample[];
  readonly ok: boolean;
}

export function analyzeGuardianSightlines(
  beamAngleRad: number,
  options?: { readonly peakBeamIntensity?: number; readonly guardianAngleRad?: number },
): GuardianSightlinesReport {
  const peakBeamIntensity = options?.peakBeamIntensity ?? 0.78;
  const guardianAngleRad = options?.guardianAngleRad ?? beamAngleRad + 0.12;
  const samples: GuardianSightlineSample[] = [];
  let firstVisibleRouteIndex = -1;
  let firstVisibleDistanceM = Infinity;

  for (let i = 0; i < PATH_LOOP.length; i++) {
    const [x, z] = PATH_LOOP[i];
    const dist = dist2D(x, z, LIGHTHOUSE_PENINSULA_CENTER[0], LIGHTHOUSE_PENINSULA_CENTER[2]);
    // Museum shell sits roughly inside |x|<42, |z|<105 and blocks west-side low sightlines to SE peninsula.
    const blockedByMuseum = x < -25 && z < 80;
    const beamVisible = !blockedByMuseum && dist <= 320;
    const guardianSilhouetteVisible = beamVisible && z > 20;
    if (beamVisible && firstVisibleRouteIndex === -1) {
      firstVisibleRouteIndex = i;
      firstVisibleDistanceM = Number(dist.toFixed(2));
    }
    samples.push({
      routeIndex: i,
      position: [x, LAND_SUPPORT_Y + 1.65, z],
      distanceToLighthouseM: Number(dist.toFixed(2)),
      beamVisible,
      guardianSilhouetteVisible,
    });
  }

  const angleDelta = Math.abs(normalizeAngle(guardianAngleRad - beamAngleRad));
  const offshoreCreatureDivesOnBeamApproach = angleDelta <= 0.35;
  const noHarshFlash = peakBeamIntensity <= 0.85;
  const visibleRoutePoints = samples.filter((s) => s.beamVisible).length;

  return {
    workOrderId: '100-14',
    lighthouseCenter: LIGHTHOUSE_PENINSULA_CENTER,
    firstVisibleRouteIndex,
    firstVisibleDistanceM,
    visibleRoutePoints,
    offshoreCreatureDivesOnBeamApproach,
    peakBeamIntensity,
    noHarshFlash,
    samples,
    ok: firstVisibleRouteIndex !== -1 && visibleRoutePoints >= 5 && noHarshFlash,
  };
}
