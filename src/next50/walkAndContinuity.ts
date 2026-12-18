import {
  LAND_SUPPORT_Y,
  PATH_LOOP,
  PIER_JUNCTION,
} from '../world/exterior/IslandSiteLayout';
import type { Vec3 } from '../world/layout';
import {
  ALL_POCKET_WORLD_IDS,
  isStampedWorldId,
  STAMPED_WORLD_IDS,
  type PocketWorldId,
} from '../world/pocket/types';
import { PASSPORT_KEY, Passport } from '../state/Passport';
import {
  dist2D,
  dist3D,
  isWorldCompleted,
  listCompletedWorlds,
  normalizeAngle,
  TRANSFORMATION_BY_WORLD,
} from './livingMuseumCatalog';

// ---------------------------------------------------------------------------
// 100-01 — Postcard from tomorrow
// Replayable before/after walk checking a pocket-world reward from its exit,
// three courtyard viewpoints, and after a reload.
// ---------------------------------------------------------------------------

export interface WalkViewpoint {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
  readonly lookAt: Vec3;
  readonly distanceToReward: number;
}

export interface PostcardWalkSnapshot {
  readonly worldId: PocketWorldId;
  readonly approvedName: string;
  readonly completed: boolean;
  readonly earnedStampCount: number;
  readonly bonusL01Completed: boolean;
  readonly rewardVisibleFromExit: boolean;
  readonly viewpoints: readonly WalkViewpoint[];
}

export interface PostcardWalkReport {
  readonly workOrderId: '100-01';
  readonly worldId: PocketWorldId;
  readonly before: PostcardWalkSnapshot;
  readonly afterCompletion: PostcardWalkSnapshot;
  readonly afterReload: PostcardWalkSnapshot;
  readonly rewardAppearedAfterCompletion: boolean;
  readonly persistedAfterReload: boolean;
  readonly hasThreeCourtyardViewpoints: boolean;
  readonly ok: boolean;
}

export const COURTYARD_VIEWPOINTS: readonly {
  readonly id: string;
  readonly label: string;
  readonly position: Vec3;
}[] = Object.freeze([
  { id: 'courtyard-pier-fork', label: 'Pier Junction Courtyard', position: [PIER_JUNCTION[0], LAND_SUPPORT_Y + 1.65, PIER_JUNCTION[1]] },
  { id: 'courtyard-south-lawn', label: 'South Arrival Forecourt', position: [0, LAND_SUPPORT_Y + 1.65, 145] },
  { id: 'courtyard-east-promenade', label: 'East Lagoon Overlook', position: [46, LAND_SUPPORT_Y + 1.65, 54] },
]);

export function buildPostcardSnapshot(
  worldId: PocketWorldId,
  passport: Passport,
): PostcardWalkSnapshot {
  const spec = TRANSFORMATION_BY_WORLD.get(worldId);
  if (!spec) {
    throw new Error(`Unknown pocket world ID: ${worldId}`);
  }
  const completed = isWorldCompleted(passport, worldId);
  const exitViewpoint: WalkViewpoint = {
    id: 'portal-exit',
    label: `${worldId} Return Anchor`,
    position: spec.returnAnchor,
    lookAt: spec.anchor,
    distanceToReward: Number(dist3D(spec.returnAnchor, spec.anchor).toFixed(2)),
  };
  const courtyardViews: WalkViewpoint[] = COURTYARD_VIEWPOINTS.map((vp) => ({
    id: vp.id,
    label: vp.label,
    position: vp.position,
    lookAt: spec.anchor,
    distanceToReward: Number(dist3D(vp.position, spec.anchor).toFixed(2)),
  }));
  return {
    worldId,
    approvedName: spec.approvedName,
    completed,
    earnedStampCount: passport.earnedCount,
    bonusL01Completed: passport.hasBonusCompleted('L01'),
    rewardVisibleFromExit: completed,
    viewpoints: [exitViewpoint, ...courtyardViews],
  };
}

export function runPostcardWalk(
  worldId: PocketWorldId,
  storage: Storage,
  now = 1_797_500_000_000,
): PostcardWalkReport {
  const passportBefore = new Passport(storage);
  const before = buildPostcardSnapshot(worldId, passportBefore);

  // Use actual Passport exit/completion path (no parallel demo save).
  if (worldId === 'W10' && !passportBefore.canEnterW10()) {
    passportBefore.recordExit('W01', true, now - 10_000);
  }
  passportBefore.recordExit(worldId, true, now);
  const afterCompletion = buildPostcardSnapshot(worldId, passportBefore);

  // Reload from real storage key into a brand-new Passport instance.
  const passportReloaded = new Passport(storage);
  const afterReload = buildPostcardSnapshot(worldId, passportReloaded);

  const rewardAppearedAfterCompletion = !before.completed && afterCompletion.completed;
  const persistedAfterReload =
    afterReload.completed === afterCompletion.completed &&
    afterReload.earnedStampCount === afterCompletion.earnedStampCount &&
    afterReload.bonusL01Completed === afterCompletion.bonusL01Completed;
  const hasThreeCourtyardViewpoints =
    afterReload.viewpoints.filter((v) => v.id !== 'portal-exit').length === 3;

  return {
    workOrderId: '100-01',
    worldId,
    before,
    afterCompletion,
    afterReload,
    rewardAppearedAfterCompletion,
    persistedAfterReload,
    hasThreeCourtyardViewpoints,
    ok:
      rewardAppearedAfterCompletion &&
      persistedAfterReload &&
      hasThreeCourtyardViewpoints &&
      storage.getItem(PASSPORT_KEY) !== null,
  };
}

// ---------------------------------------------------------------------------
// 100-03 — Eleven-world continuity checker
// Try different completion orders; confirm all 10 worlds and Lighthouse keep
// earned changes without re-triggering first reveal.
// ---------------------------------------------------------------------------

export interface ContinuityStepResult {
  readonly worldId: PocketWorldId;
  readonly firstRevealTriggered: boolean;
  readonly duplicateReplayTriggeredReveal: boolean;
  readonly persistedAfterReload: boolean;
  readonly stampCountAfter: number;
  readonly bonusL01After: boolean;
}

export interface ElevenWorldContinuityReport {
  readonly workOrderId: '100-03';
  readonly order: readonly PocketWorldId[];
  readonly steps: readonly ContinuityStepResult[];
  readonly finalStampCount: number;
  readonly finalBonusL01: boolean;
  readonly allElevenRetained: boolean;
  readonly noEleventhStampCreated: boolean;
  readonly noRevealRetriggered: boolean;
  readonly errors: readonly string[];
  readonly ok: boolean;
}

export function createMemoryStorage(initial?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

export function runElevenWorldContinuityCheck(
  order: readonly PocketWorldId[],
  options?: { readonly initialStorage?: Record<string, string>; readonly baseTime?: number },
): ElevenWorldContinuityReport {
  const storage = createMemoryStorage(options?.initialStorage);
  const baseTime = options?.baseTime ?? 1_797_500_000_000;
  const errors: string[] = [];
  const steps: ContinuityStepResult[] = [];
  const revealedOnce = new Set<PocketWorldId>();

  // Pre-seed already-completed worlds from old save if present.
  const initialPassport = new Passport(storage);
  for (const id of listCompletedWorlds(initialPassport)) {
    revealedOnce.add(id);
  }

  for (let i = 0; i < order.length; i++) {
    const worldId = order[i];
    const passport = new Passport(storage);

    if (worldId === 'W10' && !passport.canEnterW10()) {
      errors.push(`Order violation at index ${i}: W10 attempted before at least 1 other stamp was earned.`);
      continue;
    }

    const wasCompleted = isWorldCompleted(passport, worldId);
    const outcome = passport.recordExit(worldId, true, baseTime + i * 1_000);
    const newlyEarned = outcome.stampEarned || outcome.bonusCompleted;
    const firstRevealTriggered = !wasCompleted && newlyEarned && !revealedOnce.has(worldId);
    if (firstRevealTriggered) {
      revealedOnce.add(worldId);
    }

    // Re-entering and completing again must NEVER re-trigger first reveal.
    const replayOutcome = passport.recordExit(worldId, true, baseTime + i * 1_000 + 500);
    const duplicateReplayTriggeredReveal = replayOutcome.stampEarned || replayOutcome.bonusCompleted;
    if (duplicateReplayTriggeredReveal) {
      errors.push(`${worldId} re-triggered first reveal on duplicate completion.`);
    }

    // Reload from storage and verify every previously earned world is still retained.
    const reloaded = new Passport(storage);
    const persistedAfterReload = isWorldCompleted(reloaded, worldId);
    if (!persistedAfterReload) {
      errors.push(`${worldId} did not persist after reload.`);
    }
    if (reloaded.earnedCount > STAMPED_WORLD_IDS.length) {
      errors.push(`Stamp count exceeded 10 (${reloaded.earnedCount}) after ${worldId}.`);
    }

    steps.push({
      worldId,
      firstRevealTriggered,
      duplicateReplayTriggeredReveal,
      persistedAfterReload,
      stampCountAfter: reloaded.earnedCount,
      bonusL01After: reloaded.hasBonusCompleted('L01'),
    });
  }

  const finalPassport = new Passport(storage);
  const allElevenRetained = ALL_POCKET_WORLD_IDS.every((id) => isWorldCompleted(finalPassport, id));
  const noEleventhStampCreated = finalPassport.earnedCount === 10 && finalPassport.totalStamps === 10;
  const noRevealRetriggered = steps.every((s) => !s.duplicateReplayTriggeredReveal);

  if (!allElevenRetained) {
    const missing = ALL_POCKET_WORLD_IDS.filter((id) => !isWorldCompleted(finalPassport, id));
    errors.push(`Missing completed worlds at end of sequence: ${missing.join(', ')}`);
  }

  return {
    workOrderId: '100-03',
    order,
    steps,
    finalStampCount: finalPassport.earnedCount,
    finalBonusL01: finalPassport.hasBonusCompleted('L01'),
    allElevenRetained,
    noEleventhStampCreated,
    noRevealRetriggered,
    errors,
    ok: errors.length === 0 && allElevenRetained && noEleventhStampCreated && noRevealRetriggered,
  };
}

// ---------------------------------------------------------------------------
// 100-17 — One-second return catcher
// Record the first second after stepping out of a portal to check for black
// frames, camera snaps, or a missed reveal.
// ---------------------------------------------------------------------------

export interface ReturnFrameSample {
  readonly timestampMs: number;
  readonly meanLuminance: number; // 0..1
  readonly cameraPosition: Vec3;
  readonly cameraYaw: number;
  readonly cameraPitch: number;
  readonly rewardVisible: boolean;
}

export interface ReturnCatcherThresholds {
  readonly windowMs?: number;
  readonly minLuminance?: number;
  readonly maxPositionJumpM?: number;
  readonly maxYawJumpRad?: number;
  readonly maxPitchJumpRad?: number;
  readonly minRevealVisibleFrames?: number;
}

export interface ReturnCatcherReport {
  readonly workOrderId: '100-17';
  readonly analyzedFrames: number;
  readonly blackFrameIndices: readonly number[];
  readonly cameraSnapIndices: readonly number[];
  readonly revealVisibleFrameCount: number;
  readonly missedReveal: boolean;
  readonly ok: boolean;
  readonly issues: readonly string[];
}

export function analyzeOneSecondReturn(
  frames: readonly ReturnFrameSample[],
  thresholds?: ReturnCatcherThresholds,
): ReturnCatcherReport {
  const windowMs = thresholds?.windowMs ?? 1000;
  const minLuminance = thresholds?.minLuminance ?? 0.04;
  const maxPositionJumpM = thresholds?.maxPositionJumpM ?? 1.25;
  const maxYawJumpRad = thresholds?.maxYawJumpRad ?? 0.45;
  const maxPitchJumpRad = thresholds?.maxPitchJumpRad ?? 0.35;
  const minRevealVisibleFrames = thresholds?.minRevealVisibleFrames ?? 3;

  const issues: string[] = [];
  if (frames.length === 0) {
    return {
      workOrderId: '100-17',
      analyzedFrames: 0,
      blackFrameIndices: [],
      cameraSnapIndices: [],
      revealVisibleFrameCount: 0,
      missedReveal: true,
      ok: false,
      issues: ['No return frames captured in the first-second window.'],
    };
  }

  const t0 = frames[0].timestampMs;
  const inWindow = frames.filter((f) => f.timestampMs - t0 >= 0 && f.timestampMs - t0 <= windowMs);
  const blackFrameIndices: number[] = [];
  const cameraSnapIndices: number[] = [];
  let revealVisibleFrameCount = 0;

  for (let i = 0; i < inWindow.length; i++) {
    const f = inWindow[i];
    if (!Number.isFinite(f.meanLuminance) || f.meanLuminance < minLuminance) {
      blackFrameIndices.push(i);
    }
    if (f.rewardVisible) {
      revealVisibleFrameCount++;
    }
    if (i > 0) {
      const prev = inWindow[i - 1];
      const posJump = dist3D(prev.cameraPosition, f.cameraPosition);
      const yawJump = Math.abs(normalizeAngle(f.cameraYaw - prev.cameraYaw));
      const pitchJump = Math.abs(f.cameraPitch - prev.cameraPitch);
      if (
        posJump > maxPositionJumpM ||
        yawJump > maxYawJumpRad ||
        pitchJump > maxPitchJumpRad
      ) {
        cameraSnapIndices.push(i);
      }
    }
  }

  const missedReveal = revealVisibleFrameCount < minRevealVisibleFrames;
  if (blackFrameIndices.length > 0) {
    issues.push(`Detected ${blackFrameIndices.length} black frame(s) during return window.`);
  }
  if (cameraSnapIndices.length > 0) {
    issues.push(`Detected ${cameraSnapIndices.length} camera snap(s) during return window.`);
  }
  if (missedReveal) {
    issues.push(
      `Missed reveal: reward visible in only ${revealVisibleFrameCount} frame(s) (minimum ${minRevealVisibleFrames}).`,
    );
  }

  return {
    workOrderId: '100-17',
    analyzedFrames: inWindow.length,
    blackFrameIndices,
    cameraSnapIndices,
    revealVisibleFrameCount,
    missedReveal,
    ok: issues.length === 0,
    issues,
  };
}

// ---------------------------------------------------------------------------
// 100-19 — Return-visit tour
// Add a short optional route from one changed exhibit to another so the full
// Museum feels connected after multiple completions.
// ---------------------------------------------------------------------------

export interface ReturnTourStop {
  readonly worldId: PocketWorldId;
  readonly approvedName: string;
  readonly siteLabel: string;
  readonly waypoint: Vec3;
  readonly legDistanceFromPrevM: number;
}

export interface ReturnVisitTourPlan {
  readonly workOrderId: '100-19';
  readonly optional: true;
  readonly available: boolean;
  readonly startPoint: Vec3;
  readonly stops: readonly ReturnTourStop[];
  readonly totalDistanceM: number;
  readonly estimatedWalkSeconds: number;
  readonly safeExitPoint: Vec3;
}

function nearestPathPoint(x: number, z: number): Vec3 {
  let best = PATH_LOOP[0];
  let bestD = Infinity;
  for (const pt of PATH_LOOP) {
    const d = dist2D(x, z, pt[0], pt[1]);
    if (d < bestD) {
      bestD = d;
      best = pt;
    }
  }
  return [best[0], LAND_SUPPORT_Y, best[1]];
}

export function buildReturnVisitTour(
  passport: Passport,
  options?: { readonly startPoint?: Vec3; readonly maxStops?: number; readonly walkSpeedMps?: number },
): ReturnVisitTourPlan {
  const startPoint: Vec3 = options?.startPoint ?? [PIER_JUNCTION[0], LAND_SUPPORT_Y, PIER_JUNCTION[1]];
  const maxStops = Math.max(2, options?.maxStops ?? 5);
  const walkSpeedMps = options?.walkSpeedMps ?? 4.2;

  const completedExterior = listCompletedWorlds(passport)
    .map((id) => TRANSFORMATION_BY_WORLD.get(id))
    .filter((spec): spec is NonNullable<typeof spec> => Boolean(spec && spec.hostWorld === 'exterior'));

  if (completedExterior.length < 2) {
    return {
      workOrderId: '100-19',
      optional: true,
      available: false,
      startPoint,
      stops: [],
      totalDistanceM: 0,
      estimatedWalkSeconds: 0,
      safeExitPoint: startPoint,
    };
  }

  // Nearest-neighbor greedy ordering starting from startPoint to keep the tour short.
  const remaining = [...completedExterior];
  const stops: ReturnTourStop[] = [];
  let cursor = startPoint;
  let totalDistanceM = 0;

  while (remaining.length > 0 && stops.length < maxStops) {
    let bestIdx = 0;
    let bestDist = Infinity;
    let bestWaypoint: Vec3 = cursor;
    for (let i = 0; i < remaining.length; i++) {
      const candidate = remaining[i];
      const wp = nearestPathPoint(candidate.anchor[0], candidate.anchor[2]);
      const d = dist2D(cursor[0], cursor[2], wp[0], wp[2]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
        bestWaypoint = wp;
      }
    }
    const chosen = remaining.splice(bestIdx, 1)[0];
    totalDistanceM += bestDist;
    stops.push({
      worldId: chosen.worldId,
      approvedName: chosen.approvedName,
      siteLabel: chosen.siteLabel,
      waypoint: bestWaypoint,
      legDistanceFromPrevM: Number(bestDist.toFixed(2)),
    });
    cursor = bestWaypoint;
  }

  return {
    workOrderId: '100-19',
    optional: true,
    available: true,
    startPoint,
    stops,
    totalDistanceM: Number(totalDistanceM.toFixed(2)),
    estimatedWalkSeconds: Number((totalDistanceM / walkSpeedMps).toFixed(1)),
    safeExitPoint: startPoint,
  };
}

export function isStampedOrBonus(id: PocketWorldId): 'stamped' | 'bonus' {
  return isStampedWorldId(id) ? 'stamped' : 'bonus';
}
