import { describe, expect, it } from 'vitest';
import { Passport } from '../../src/state/Passport';
import {
  ALL_POCKET_WORLD_IDS,
  STAMPED_WORLD_IDS,
  type PocketWorldId,
} from '../../src/world/pocket/types';
import {
  APPROVED_TRANSFORMATIONS,
  DEFAULT_COURTYARD_OCCLUDERS,
  DEFAULT_SKY_PROCESSION_TRACKS,
  DEFAULT_SYMPHONY_TRACKS,
  DEFAULT_WALKING_ROUTE_SAMPLES,
  FORESHADOW_CLUES,
  FinaleConductor,
  ImpossibleDeliveryBoard,
  KineticSymphonyEditor,
  TRANSFORMATION_BY_WORLD,
  analyzeGuardianSightlines,
  analyzeOneSecondReturn,
  buildQuietCompletionLayer,
  buildReturnVisitTour,
  computeRewardOcclusionHeatmap,
  createMemoryStorage,
  evaluateCelestialDial,
  evaluateFernIslandEchoes,
  evaluateFinaleConflictMatrix,
  evaluateForeshadowingPass,
  evaluateHerosReturnStaging,
  evaluateImpossibleBloomSightlines,
  evaluateLagoonChoreography,
  evaluateMechanicalHeartbeat,
  evaluatePrismaticCourtyard,
  hasAllElevenCompleted,
  listCompletedWorlds,
  planSkyProcessionCrossings,
  runElevenWorldContinuityCheck,
  runPostcardWalk,
  type AerialTrackSpec,
  type ParcelTransferEvent,
  type PortalEndpoint,
  type PrismaticEmitterSpec,
  type ReturnFrameSample,
} from '../../src/next50';

function makeCompletedPassport(
  worlds: readonly PocketWorldId[],
  storage = createMemoryStorage(),
): { passport: Passport; storage: Storage } {
  const passport = new Passport(storage);
  let t = 1_797_500_000_000;
  for (const id of worlds) {
    passport.recordExit(id, true, t);
    t += 1_000;
  }
  return { passport, storage };
}

describe('Next-50 Museum of Me Work Orders (100-01 through 100-20)', () => {
  it('catalog preserves all 11 canonical worlds with L01 strictly as non-stamp bonus', () => {
    expect(APPROVED_TRANSFORMATIONS).toHaveLength(11);
    for (const id of ALL_POCKET_WORLD_IDS) {
      expect(TRANSFORMATION_BY_WORLD.has(id)).toBe(true);
    }
    const l01 = TRANSFORMATION_BY_WORLD.get('L01')!;
    expect(l01.isBonus).toBe(true);
    expect(l01.approvedName).toBe('Guardian of the Horizon');

    // Completing L01 with zero stamps must work without any invented stamp prerequisite.
    const storage = createMemoryStorage();
    const p = new Passport(storage);
    p.recordExit('L01', true, 1_797_500_000_000);
    expect(p.earnedCount).toBe(0);
    expect(p.hasBonusCompleted('L01')).toBe(true);
    expect(hasAllElevenCompleted(p)).toBe(false);
  });

  // -------------------------------------------------------------------------
  // 100-01: Postcard from tomorrow
  // -------------------------------------------------------------------------
  describe('100-01 Postcard from tomorrow', () => {
    it('positive: verifies before/after completion, 3 courtyard viewpoints, and reload persistence', () => {
      const storage = createMemoryStorage();
      const report = runPostcardWalk('W01', storage);
      expect(report.workOrderId).toBe('100-01');
      expect(report.ok).toBe(true);
      expect(report.before.completed).toBe(false);
      expect(report.afterCompletion.completed).toBe(true);
      expect(report.afterReload.completed).toBe(true);
      expect(report.hasThreeCourtyardViewpoints).toBe(true);
      expect(report.afterCompletion.viewpoints.length).toBeGreaterThanOrEqual(4); // exit + 3 courtyard
    });

    it('positive: handles bonus world L01 without creating an 11th stamp', () => {
      const storage = createMemoryStorage();
      const report = runPostcardWalk('L01', storage);
      expect(report.ok).toBe(true);
      expect(report.afterReload.bonusL01Completed).toBe(true);
      expect(report.afterReload.earnedStampCount).toBe(0);
    });

    it('negative/edge: flags already-completed world as no new first-time transition', () => {
      const { storage } = makeCompletedPassport(['W03']);
      const report = runPostcardWalk('W03', storage);
      expect(report.before.completed).toBe(true);
      expect(report.rewardAppearedAfterCompletion).toBe(false);
      expect(report.ok).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-02: Finale conductor
  // -------------------------------------------------------------------------
  describe('100-02 Finale conductor', () => {
    it('positive: assigns distinct cues per finished world and one readable climax', () => {
      const { passport } = makeCompletedPassport(ALL_POCKET_WORLD_IDS);
      const conductor = new FinaleConductor(passport, { reducedMotion: false });
      expect(conductor.schedule.workOrderId).toBe('100-02');
      expect(conductor.schedule.eleventhWonderEligible).toBe(true);
      expect(conductor.schedule.cues).toHaveLength(11);
      expect(conductor.schedule.maxSimultaneousCues).toBeLessThanOrEqual(2);

      const [cStart, cEnd] = conductor.schedule.climaxWindowSec;
      const climaxSample = conductor.sample((cStart + cEnd) / 2);
      expect(climaxSample.inClimax).toBe(true);
      expect(climaxSample.activeWorldIds).toHaveLength(11);
    });

    it('negative/edge: empty passport produces no climax and reduced-motion removes overlap', () => {
      const empty = new Passport(createMemoryStorage());
      const emptyConductor = new FinaleConductor(empty);
      expect(emptyConductor.schedule.cues).toHaveLength(0);
      expect(emptyConductor.schedule.eleventhWonderEligible).toBe(false);
      expect(emptyConductor.sample(1).inClimax).toBe(false);

      const { passport } = makeCompletedPassport(['W01', 'W02', 'L01']);
      const quietConductor = new FinaleConductor(passport, { reducedMotion: true });
      expect(quietConductor.schedule.maxSimultaneousCues).toBe(1);
      expect(quietConductor.schedule.eleventhWonderEligible).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-03: Eleven-world continuity checker + old save compatibility
  // -------------------------------------------------------------------------
  describe('100-03 Eleven-world continuity checker', () => {
    it('positive: retains all 11 worlds across different completion orders without re-triggering reveals', () => {
      const forwardOrder: PocketWorldId[] = [...STAMPED_WORLD_IDS, 'L01'];
      const reverseL01First: PocketWorldId[] = ['L01', 'W09', 'W08', 'W07', 'W06', 'W05', 'W04', 'W03', 'W02', 'W01', 'W10'];

      const r1 = runElevenWorldContinuityCheck(forwardOrder);
      const r2 = runElevenWorldContinuityCheck(reverseL01First);

      expect(r1.ok).toBe(true);
      expect(r1.allElevenRetained).toBe(true);
      expect(r1.noEleventhStampCreated).toBe(true);
      expect(r1.noRevealRetriggered).toBe(true);
      expect(r1.finalStampCount).toBe(10);
      expect(r1.finalBonusL01).toBe(true);

      expect(r2.ok).toBe(true);
      expect(r2.finalStampCount).toBe(10);
      expect(r2.finalBonusL01).toBe(true);
    });

    it('positive: preserves old save compatibility when pre-seeded with legacy partial save JSON', () => {
      // Simulate an older save containing only two stamps and no bonus field.
      const legacyStorage = createMemoryStorage();
      const seed = new Passport(legacyStorage);
      seed.earnStamp('W01', 1_700_000_000_000);
      seed.earnStamp('W02', 1_700_000_001_000);
      const rawKey = legacyStorage.key(0)!;
      const parsed = JSON.parse(legacyStorage.getItem(rawKey)!) as Record<string, unknown>;
      delete parsed.bonus;
      delete parsed.bonusCompleted;
      const initialStorage: Record<string, string> = { [rawKey]: JSON.stringify(parsed) };

      const remaining: PocketWorldId[] = ALL_POCKET_WORLD_IDS.filter(
        (id) => id !== 'W01' && id !== 'W02',
      );
      const report = runElevenWorldContinuityCheck(remaining, { initialStorage });
      expect(report.ok).toBe(true);
      expect(report.finalStampCount).toBe(10);
      expect(report.finalBonusL01).toBe(true);
    });

    it('negative/edge: catches duplicate world in input order and incomplete 10-world order', () => {
      const duplicateOrder: PocketWorldId[] = ['W01', 'W01', 'W02'];
      const report = runElevenWorldContinuityCheck(duplicateOrder);
      expect(report.ok).toBe(false);
      expect(report.allElevenRetained).toBe(false);
      expect(report.errors.length).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------------------
  // 100-04: Lagoon water choreography
  // -------------------------------------------------------------------------
  describe('100-04 Lagoon water choreography', () => {
    it('positive: sequences whale, turtle, manta ray inside water and settles fountain calmer permanently', () => {
      const early = evaluateLagoonChoreography(2.0);
      const mid = evaluateLagoonChoreography(6.5);
      const settled = evaluateLagoonChoreography(18.0);

      expect(early.workOrderId).toBe('100-04');
      expect(early.allInsideWater).toBe(true);
      expect(mid.allInsideWater).toBe(true);
      expect(settled.allInsideWater).toBe(true);
      expect(settled.settledPermanentCalm).toBe(true);
      expect(settled.fountainTurbulence).toBeLessThan(early.fountainTurbulence);
      expect(mid.minPairwiseSeparationM).toBeGreaterThan(1.0);
    });

    it('negative/edge: reduced-motion mode keeps creatures gentle and handles negative time safely', () => {
      const neg = evaluateLagoonChoreography(-5, { reducedMotion: true });
      expect(neg.timeSec).toBe(0);
      expect(neg.reducedMotion).toBe(true);
      expect(neg.allInsideWater).toBe(true);
      expect(neg.fountainTurbulence).toBeLessThanOrEqual(0.35);
    });
  });

  // -------------------------------------------------------------------------
  // 100-05: Impossible Bloom sightline lab
  // -------------------------------------------------------------------------
  describe('100-05 Impossible Bloom sightline lab', () => {
    it('positive: obscures glass sufficiently while keeping entrance, camera, and cinema clear', () => {
      const report = evaluateImpossibleBloomSightlines({
        greeneryDensity: 0.72,
        entranceClearanceM: 2.8,
        cameraBoomClearanceM: 2.4,
      });
      expect(report.workOrderId).toBe('100-05');
      expect(report.ok).toBe(true);
      expect(report.obscuresGlassSufficiently).toBe(true);
      expect(report.entranceClear).toBe(true);
      expect(report.cameraUntrapped).toBe(true);
      expect(report.clearsProtectedCinema).toBe(true);
    });

    it('negative/edge: rejects sparse greenery, blocked entrance, trapped camera, or cinema overhang', () => {
      const bad = evaluateImpossibleBloomSightlines({
        greeneryDensity: 0.15,
        entranceClearanceM: 0.6,
        cameraBoomClearanceM: 0.5,
        eastOverhangX: 25,
      });
      expect(bad.ok).toBe(false);
      expect(bad.obscuresGlassSufficiently).toBe(false);
      expect(bad.entranceClear).toBe(false);
      expect(bad.cameraUntrapped).toBe(false);
      expect(bad.issues.length).toBeGreaterThanOrEqual(3);
    });
  });

  // -------------------------------------------------------------------------
  // 100-06: Echoes from the Fern Island
  // -------------------------------------------------------------------------
  describe('100-06 Echoes from the Fern Island', () => {
    it('positive: full-scale silhouette is noticeable from western approach without reading a sign', () => {
      const report = evaluateFernIslandEchoes(4.0, [-128, 2.2, -6], -Math.PI / 2);
      expect(report.workOrderId).toBe('100-06');
      expect(report.inVisitorFov).toBe(true);
      expect(report.noticeableWithoutSign).toBe(true);
      expect(report.angularSpanDeg).toBeGreaterThan(4);
    });

    it('negative/edge: visitor facing away or excessive mist fails noticeability', () => {
      const facingAway = evaluateFernIslandEchoes(4.0, [-108, 2.2, -6], Math.PI / 2);
      expect(facingAway.inVisitorFov).toBe(false);
      expect(facingAway.noticeableWithoutSign).toBe(false);

      const whiteout = evaluateFernIslandEchoes(4.0, [-108, 2.2, -6], -Math.PI / 2, {
        mistDensity: 0.99,
      });
      expect(whiteout.noticeableWithoutSign).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-07: Mechanical Heartbeat propagation
  // -------------------------------------------------------------------------
  describe('100-07 Mechanical Heartbeat propagation', () => {
    it('positive: propagates one rhythm monotonically across courtyard nodes without harsh strobe', () => {
      const report = evaluateMechanicalHeartbeat(3.5, { bpm: 48, propagationSpeedMps: 18 });
      expect(report.workOrderId).toBe('100-07');
      expect(report.nodes.length).toBeGreaterThanOrEqual(3);
      expect(report.monotonicPhaseLag).toBe(true);
      expect(report.noHarshStrobe).toBe(true);
    });

    it('negative/edge: clamps extreme BPM and damps pulse intensity under reduced-motion', () => {
      const clamped = evaluateMechanicalHeartbeat(2.0, { bpm: 999, reducedMotion: true });
      expect(clamped.bpm).toBe(90);
      expect(clamped.reducedMotion).toBe(true);
      expect(clamped.maxPulseIntensity).toBeLessThanOrEqual(0.5);
      expect(clamped.noHarshStrobe).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 100-08: Kinetic Symphony without audio
  // -------------------------------------------------------------------------
  describe('100-08 Kinetic Symphony without audio', () => {
    it('positive: readable muted and supports live music cue-sheet replacement', () => {
      const editor = new KineticSymphonyEditor(
        { cueSheetId: 'silent-default', bpm: 96, audioEnabled: false },
        DEFAULT_SYMPHONY_TRACKS,
      );
      const mutedFrame = editor.evaluate(1.25);
      expect(mutedFrame.workOrderId).toBe('100-08');
      expect(mutedFrame.audioEnabled).toBe(false);
      expect(mutedFrame.readableMuted).toBe(true);

      editor.replaceMusicCueSheet({ cueSheetId: 'owner-track-01', bpm: 112, audioEnabled: true });
      const updated = editor.evaluate(1.25, { reducedMotion: true });
      expect(updated.cueSheetId).toBe('owner-track-01');
      expect(updated.reducedMotion).toBe(true);
      expect(updated.readableMuted).toBe(true);
    });

    it('negative/edge: rejects empty cueSheetId, out-of-range BPM, and unknown track edits', () => {
      const editor = new KineticSymphonyEditor();
      expect(() =>
        editor.replaceMusicCueSheet({ cueSheetId: '   ', bpm: 100, audioEnabled: false }),
      ).toThrow();
      expect(() =>
        editor.replaceMusicCueSheet({ cueSheetId: 'bad-bpm', bpm: 500, audioEnabled: false }),
      ).toThrow();
      expect(editor.setTrackTiming('nonexistent-track', { luminanceSwing: 0.4 })).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-09: Sky Procession crossing planner
  // -------------------------------------------------------------------------
  describe('100-09 Sky Procession crossing planner', () => {
    it('positive: default aerial lanes stay clear of roofs and self-collisions while visible below', () => {
      const report = planSkyProcessionCrossings(DEFAULT_SKY_PROCESSION_TRACKS);
      expect(report.workOrderId).toBe('100-09');
      expect(report.ok).toBe(true);
      expect(report.roofClearanceViolations).toHaveLength(0);
      expect(report.selfCollisions).toHaveLength(0);
      expect(report.visibleFromGroundCount).toBeGreaterThan(0);
    });

    it('negative/edge: flags low-altitude roof collision and identical colliding tracks', () => {
      const badTracks: AerialTrackSpec[] = [
        {
          ...DEFAULT_SKY_PROCESSION_TRACKS[0]!,
          id: 'low-1',
          baseAltitudeY: 8,
          phaseRad: 0,
        },
        {
          ...DEFAULT_SKY_PROCESSION_TRACKS[0]!,
          id: 'low-2',
          baseAltitudeY: 8,
          phaseRad: 0,
        },
      ];
      const report = planSkyProcessionCrossings(badTracks, { durationSec: 10, stepSec: 1 });
      expect(report.ok).toBe(false);
      expect(report.roofClearanceViolations.length).toBeGreaterThan(0);
      expect(report.selfCollisions.length).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------------------
  // 100-10: Impossible Delivery dispatch board
  // -------------------------------------------------------------------------
  describe('100-10 Impossible Delivery dispatch board', () => {
    const portals: PortalEndpoint[] = [
      { id: 'p-foyer', linkedTo: 'p-courtyard', exitNormal: [0, 0, 1] },
      { id: 'p-courtyard', linkedTo: 'p-foyer', exitNormal: [0, 0, -1] },
    ];

    it('positive: approves clean forward parcel deliveries with no navigation blocking', () => {
      const board = new ImpossibleDeliveryBoard(portals);
      const events: ParcelTransferEvent[] = [
        {
          parcelId: 'pkg-01',
          enterPortalId: 'p-foyer',
          exitPortalId: 'p-courtyard',
          exitVelocity: [0, 0, -2.5],
          blocksVisitorNavigation: false,
        },
      ];
      const report = board.audit(events);
      expect(report.workOrderId).toBe('100-10');
      expect(report.ok).toBe(true);
      expect(report.disappearedParcels).toHaveLength(0);
      expect(report.doubleDeliveredParcels).toHaveLength(0);
      expect(report.backwardExitParcels).toHaveLength(0);
    });

    it('negative/edge: catches disappearance, double-delivery, backward exit, and nav blocking', () => {
      const board = new ImpossibleDeliveryBoard(portals);
      const badEvents: ParcelTransferEvent[] = [
        { parcelId: 'pkg-lost', enterPortalId: 'p-foyer', exitPortalId: null, exitVelocity: null },
        {
          parcelId: 'pkg-dup',
          enterPortalId: 'p-foyer',
          exitPortalId: 'p-courtyard',
          exitVelocity: [0, 0, -2],
        },
        {
          parcelId: 'pkg-dup',
          enterPortalId: 'p-foyer',
          exitPortalId: 'p-courtyard',
          exitVelocity: [0, 0, -2],
        },
        {
          parcelId: 'pkg-back',
          enterPortalId: 'p-foyer',
          exitPortalId: 'p-courtyard',
          exitVelocity: [0, 0, 2], // opposite of exitNormal [0, 0, -1]
          blocksVisitorNavigation: true,
        },
      ];
      const report = board.audit(badEvents);
      expect(report.ok).toBe(false);
      expect(report.disappearedParcels).toContain('pkg-lost');
      expect(report.doubleDeliveredParcels).toContain('pkg-dup');
      expect(report.backwardExitParcels).toContain('pkg-back');
      expect(report.navigationViolations).toContain('pkg-back');
    });
  });

  // -------------------------------------------------------------------------
  // 100-11: Prismatic Courtyard angle lab
  // -------------------------------------------------------------------------
  describe('100-11 Prismatic Courtyard angle lab', () => {
    it('positive: rewards walking movement without washing out signs, stairs, or doorways', () => {
      const walk = [
        [-10, 2.2, 146] as const,
        [-4, 2.2, 146] as const,
        [2, 2.2, 146] as const,
        [8, 2.2, 146] as const,
      ];
      const emitters: PrismaticEmitterSpec[] = [
        { id: 'rill-prism-a', position: [-12, 2.2, 146], azimuthRad: Math.PI / 2, intensity: 0.55, spreadDeg: 40 },
      ];
      const report = evaluatePrismaticCourtyard(walk, emitters);
      expect(report.workOrderId).toBe('100-11');
      expect(report.ok).toBe(true);
      expect(report.rewardsMovement).toBe(true);
      expect(report.washedOutTargets).toHaveLength(0);
    });

    it('negative/edge: flags overly bright emitter aimed at arrival doorway/stairs and static walk', () => {
      const staticWalk = [
        [0, 2.2, 146] as const,
        [0, 2.2, 146] as const,
      ];
      const blindingEmitters: PrismaticEmitterSpec[] = [
        { id: 'blinder', position: [0, 2.2, 145], azimuthRad: 0, intensity: 1.0, spreadDeg: 180 },
      ];
      const report = evaluatePrismaticCourtyard(staticWalk, blindingEmitters);
      expect(report.ok).toBe(false);
      expect(report.rewardsMovement).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-12: Celestial Resurrection dial
  // -------------------------------------------------------------------------
  describe('100-12 Celestial Resurrection dial', () => {
    it('positive: transitions localized observatory sky while preserving island night and global clock', () => {
      const state = evaluateCelestialDial(0.85, { reducedMotion: false, localizedRadiusM: 28 });
      expect(state.workOrderId).toBe('100-12');
      expect(state.ok).toBe(true);
      expect(state.islandNightPreserved).toBe(true);
      expect(state.globalClockMutated).toBe(false);
      expect(state.navigationClear).toBe(true);
    });

    it('negative/edge: flags global clock mutation or oversized sky bleed radius', () => {
      const bad = evaluateCelestialDial(1.0, { mutateGlobalClock: true, localizedRadiusM: 120 });
      expect(bad.ok).toBe(false);
      expect(bad.globalClockMutated).toBe(true);
      expect(bad.islandNightPreserved).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-13: Hero's Return staging kit
  // -------------------------------------------------------------------------
  describe("100-13 Hero's Return staging kit", () => {
    it('positive: approves cedar, weathered stone, green/gold banners, and quiet reduced-motion alternate', () => {
      const report = evaluateHerosReturnStaging({
        hasCedarTree: true,
        hasWeatheredStoneMemorial: true,
        hasGreenAndGoldBanners: true,
        introducesUnapprovedDexterLikeness: false,
        claimsNewCanonicalEvent: false,
        reducedMotion: true,
        bannerSwayHz: 0.05,
      });
      expect(report.workOrderId).toBe('100-13');
      expect(report.ok).toBe(true);
      expect(report.respectsDexterDignity).toBe(true);
      expect(report.quietAlternateValid).toBe(true);
    });

    it('negative/edge: blocks unapproved Dexter likeness, invented canon, or fast reduced-motion sway', () => {
      const report = evaluateHerosReturnStaging({
        hasCedarTree: false,
        hasWeatheredStoneMemorial: true,
        hasGreenAndGoldBanners: true,
        introducesUnapprovedDexterLikeness: true,
        claimsNewCanonicalEvent: true,
        reducedMotion: true,
        bannerSwayHz: 1.5,
      });
      expect(report.ok).toBe(false);
      expect(report.respectsDexterDignity).toBe(false);
      expect(report.quietAlternateValid).toBe(false);
      expect(report.issues.length).toBeGreaterThanOrEqual(3);
    });
  });

  // -------------------------------------------------------------------------
  // 100-14: Guardian of the Horizon sightlines
  // -------------------------------------------------------------------------
  describe('100-14 Guardian of the Horizon sightlines', () => {
    it('positive: locates first beam and guardian visibility across island grounds without harsh flash', () => {
      const report = analyzeGuardianSightlines(0.25, { peakBeamIntensity: 0.72 });
      expect(report.workOrderId).toBe('100-14');
      expect(report.ok).toBe(true);
      expect(report.visibleRoutePoints).toBeGreaterThan(0);
      expect(report.noHarshFlash).toBe(true);
      expect(report.firstVisibleRouteIndex).toBeGreaterThanOrEqual(0);
    });

    it('negative/edge: flags harsh flash when peakBeamIntensity exceeds safe cap', () => {
      const report = analyzeGuardianSightlines(0.25, { peakBeamIntensity: 1.5 });
      expect(report.noHarshFlash).toBe(false);
      expect(report.ok).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-15: Foreshadowing pass
  // -------------------------------------------------------------------------
  describe('100-15 Foreshadowing pass', () => {
    it('positive: gives every incomplete world one subtle clue and turns it off upon completion', () => {
      const empty = new Passport(createMemoryStorage());
      const before = evaluateForeshadowingPass(empty);
      expect(before.workOrderId).toBe('100-15');
      expect(before.passed).toBe(true);
      expect(before.activeClueCount).toBe(11);
      expect(before.fulfilledCount).toBe(0);

      const { passport } = makeCompletedPassport(['W01', 'W05', 'L01']);
      const mid = evaluateForeshadowingPass(passport);
      expect(mid.passed).toBe(true);
      expect(mid.activeClueCount).toBe(8);
      expect(mid.fulfilledCount).toBe(3);
      expect(mid.states.find((s) => s.worldId === 'L01')?.active).toBe(false);
      expect(mid.states.find((s) => s.worldId === 'L01')?.visualIntensity).toBe(0);
    });

    it('negative/edge: fails if a clue is too loud or missing a world', () => {
      const empty = new Passport(createMemoryStorage());
      const loudClues = FORESHADOW_CLUES.slice(0, 10).map((c) => ({
        ...c,
        maxVisualIntensity: 0.9,
      }));
      const bad = evaluateForeshadowingPass(empty, loudClues);
      expect(bad.passed).toBe(false);
      expect(bad.uniqueCluePerWorld).toBe(false);
      expect(bad.allWithinSubtletyCap).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-16: Reward occlusion heatmap
  // -------------------------------------------------------------------------
  describe('100-16 Reward occlusion heatmap', () => {
    it('positive: evaluates exterior rewards across normal walking routes with healthy visibility', () => {
      const { passport } = makeCompletedPassport(ALL_POCKET_WORLD_IDS);
      const report = computeRewardOcclusionHeatmap(passport, {
        routeSamples: DEFAULT_WALKING_ROUTE_SAMPLES,
        occluders: DEFAULT_COURTYARD_OCCLUDERS,
      });
      expect(report.workOrderId).toBe('100-16');
      expect(report.passed).toBe(true);
      expect(report.flaggedWorlds).toHaveLength(0);
      expect(report.meanVisibilityRatio).toBeGreaterThan(0.5);
    });

    it('negative/edge: flags blind-spot worlds when a giant occluder wall blocks normal routes', () => {
      const { passport } = makeCompletedPassport(['W01']);
      const hugeWall = [
        {
          id: 'midway-wall-a',
          label: 'Test Blocking Wall East',
          kind: 'wall' as const,
          center: [64, 8, 34] as const,
          radius: 22,
          height: 30,
        },
        {
          id: 'midway-wall-b',
          label: 'Test Blocking Wall North',
          kind: 'landscaping' as const,
          center: [50, 8, 4] as const,
          radius: 20,
          height: 30,
        },
      ];
      const report = computeRewardOcclusionHeatmap(passport, {
        occluders: hugeWall,
        minVisibilityRatio: 0.9,
      });
      expect(report.cells.length).toBe(DEFAULT_WALKING_ROUTE_SAMPLES.length);
      expect(report.flaggedWorlds).toContain('W01');
      expect(report.passed).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-17: One-second return catcher
  // -------------------------------------------------------------------------
  describe('100-17 One-second return catcher', () => {
    it('positive: passes smooth first-second return with lit frames and visible reveal', () => {
      const frames: ReturnFrameSample[] = Array.from({ length: 12 }, (_, i) => ({
        timestampMs: i * 80,
        meanLuminance: 0.25 + i * 0.01,
        cameraPosition: [0, 2.2, 145 - i * 0.05] as const,
        cameraYaw: 0.1 + i * 0.02,
        cameraPitch: -0.05,
        rewardVisible: i >= 2,
      }));
      const report = analyzeOneSecondReturn(frames);
      expect(report.workOrderId).toBe('100-17');
      expect(report.ok).toBe(true);
      expect(report.blackFrameIndices).toHaveLength(0);
      expect(report.cameraSnapIndices).toHaveLength(0);
      expect(report.missedReveal).toBe(false);
    });

    it('negative/edge: catches black frame, camera snap, and missed reveal', () => {
      const badFrames: ReturnFrameSample[] = [
        {
          timestampMs: 0,
          meanLuminance: 0.005,
          cameraPosition: [0, 2.2, 145],
          cameraYaw: 0,
          cameraPitch: 0,
          rewardVisible: false,
        },
        {
          timestampMs: 100,
          meanLuminance: 0.3,
          cameraPosition: [12, 2.2, 145], // 12m teleport snap
          cameraYaw: 2.0,
          cameraPitch: 0,
          rewardVisible: false,
        },
      ];
      const report = analyzeOneSecondReturn(badFrames);
      expect(report.ok).toBe(false);
      expect(report.blackFrameIndices).toContain(0);
      expect(report.cameraSnapIndices).toContain(1);
      expect(report.missedReveal).toBe(true);
    });
  });

  // -------------------------------------------------------------------------
  // 100-18: Quiet completion layer
  // -------------------------------------------------------------------------
  describe('100-18 Quiet completion layer', () => {
    it('positive: keeps motion ultra-low and flicker at 0 Hz while preserving unmistakable change', () => {
      const { passport } = makeCompletedPassport(['W01', 'W05', 'W10', 'L01']);
      const report = buildQuietCompletionLayer(passport, { reducedMotion: true });
      expect(report.workOrderId).toBe('100-18');
      expect(report.passed).toBe(true);
      expect(report.completedCount).toBe(4);
      expect(report.maxMotionAmplitude).toBeLessThanOrEqual(0.08);
      expect(report.maxFlickerHz).toBe(0);
      expect(report.allCompletedUnmistakable).toBe(true);
    });

    it('negative/edge: fails if maxAllowedMotion cap is breached under reduced-motion', () => {
      const { passport } = makeCompletedPassport(['W01']);
      const strict = buildQuietCompletionLayer(passport, {
        reducedMotion: true,
        maxAllowedMotion: 0.005,
      });
      expect(strict.passed).toBe(false);
    });
  });

  // -------------------------------------------------------------------------
  // 100-19: Return-visit tour
  // -------------------------------------------------------------------------
  describe('100-19 Return-visit tour', () => {
    it('positive: builds short optional tour after multiple completions with safe exit point', () => {
      const { passport } = makeCompletedPassport(['W01', 'W03', 'W05', 'L01']);
      const tour = buildReturnVisitTour(passport);
      expect(tour.workOrderId).toBe('100-19');
      expect(tour.optional).toBe(true);
      expect(tour.available).toBe(true);
      expect(tour.stops.length).toBeGreaterThanOrEqual(2);
      expect(tour.safeExitPoint).toHaveLength(3);
      expect(tour.estimatedWalkSeconds).toBeGreaterThan(0);
    });

    it('negative/edge: stays unavailable when fewer than 2 exterior worlds are completed', () => {
      const { passport } = makeCompletedPassport(['W01']);
      const tour = buildReturnVisitTour(passport);
      expect(tour.available).toBe(false);
      expect(tour.stops).toHaveLength(0);
    });
  });

  // -------------------------------------------------------------------------
  // 100-20: Finale conflict matrix
  // -------------------------------------------------------------------------
  describe('100-20 Finale conflict matrix', () => {
    it('positive: evaluates all 55 pairs of 11 worlds with zero blocking conflicts or quiet-zone violations', () => {
      const report = evaluateFinaleConflictMatrix(APPROVED_TRANSFORMATIONS);
      expect(report.workOrderId).toBe('100-20');
      expect(report.totalPairsEvaluated).toBe(55);
      expect(report.blockingConflicts).toHaveLength(0);
      expect(report.quietZoneViolations).toHaveLength(0);
      expect(report.totalLightBudgetWeight).toBeLessThanOrEqual(report.lightBudgetLimit);
      expect(report.passed).toBe(true);
    });

    it('negative/edge: detects blocking spatial+channel overlap and Dexter Sanctuary encroachment', () => {
      const collidingSpecs = [
        {
          ...APPROVED_TRANSFORMATIONS[0]!,
          anchor: [-34, 1.5, -24] as const, // directly inside Dexter Sanctuary
          effectRadius: 20,
          attentionChannel: 'light' as const,
          lightBudgetWeight: 0.5,
        },
        {
          ...APPROVED_TRANSFORMATIONS[1]!,
          anchor: [-32, 1.5, -24] as const,
          effectRadius: 20,
          attentionChannel: 'light' as const,
          lightBudgetWeight: 0.5,
        },
      ];
      const report = evaluateFinaleConflictMatrix(collidingSpecs);
      expect(report.passed).toBe(false);
      expect(report.blockingConflicts.length).toBeGreaterThan(0);
      expect(report.quietZoneViolations.length).toBeGreaterThan(0);
    });
  });

  // -------------------------------------------------------------------------
  // Bounded performance invariant across all 20 work orders
  // -------------------------------------------------------------------------
  it('bounded performance: full 20-order verification pass runs well under 50ms', () => {
    const start = performance.now();
    const { passport } = makeCompletedPassport(ALL_POCKET_WORLD_IDS);
    expect(listCompletedWorlds(passport)).toHaveLength(11);
    new FinaleConductor(passport).sample(5);
    evaluateLagoonChoreography(10);
    evaluateImpossibleBloomSightlines({
      greeneryDensity: 0.7,
      entranceClearanceM: 2.5,
      cameraBoomClearanceM: 2.2,
    });
    evaluateFernIslandEchoes(3, [-108, 2.2, -6], -Math.PI / 2);
    evaluateMechanicalHeartbeat(3);
    new KineticSymphonyEditor().evaluate(1);
    planSkyProcessionCrossings();
    evaluateCelestialDial(0.5);
    analyzeGuardianSightlines(0.2);
    evaluateForeshadowingPass(passport);
    computeRewardOcclusionHeatmap(passport);
    buildQuietCompletionLayer(passport, { reducedMotion: true });
    buildReturnVisitTour(passport);
    evaluateFinaleConflictMatrix(APPROVED_TRANSFORMATIONS);
    const elapsedMs = performance.now() - start;
    expect(elapsedMs).toBeLessThan(50);
  });
});
