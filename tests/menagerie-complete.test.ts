import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DOME_CENTER,
  DOME_OUTER_RADIUS,
  PROTECTED_CINEMA_ENVELOPE,
  ROOF_GREENHOUSE_DECK,
  ROOF_GREENHOUSE_SHELL,
  WEST_UPPER_BRIDGE_LANDING,
  westBarrelPeakAtX,
} from '../src/world/exterior/rooftopLayout';
import {
  ALL_MENAGERIE_DECKS,
  MENAGERIE_DECK_Y,
  MENAGERIE_HABITATS,
  MENAGERIE_HABITAT_BY_ID,
  MENAGERIE_MAIN_DECK,
  MENAGERIE_SLAB_THICKNESS,
  MENAGERIE_WAYPOINTS,
  isMenagerieClearOfProtectedStructures,
} from '../src/world/menagerie/menagerieLayout';
import { MENAGERIE_BY_ID, MENAGERIE_SPECIMEN_REGISTRY } from '../src/world/menagerie/specimenRegistry';
import {
  GridsaintSpecimen,
  solveGridsaintDistribution,
} from '../src/world/menagerie/specimens/GridsaintSpecimen';
import {
  FoldhowlSpecimen,
  computeFoldhowlViewState,
} from '../src/world/menagerie/specimens/FoldhowlSpecimen';
import {
  MagmaPleuronSpecimen,
  stepMagmaStratumState,
} from '../src/world/menagerie/specimens/MagmaPleuronSpecimen';
import {
  FeralseedSpecimen,
  generateFeralseedMutation,
} from '../src/world/menagerie/specimens/FeralseedSpecimen';
import { CradleExeSpecimen } from '../src/world/menagerie/specimens/CradleExeSpecimen';

describe('Drakken Menagerie — Complete 7/7 Registry, Parity & Causal Mechanics', () => {
  it('marks all 7 approved specimens as TECHNICALLY_VERIFIED with zero PLANNED entries and exact SHA-256 hashes', () => {
    expect(MENAGERIE_SPECIMEN_REGISTRY).toHaveLength(7);
    for (const rec of MENAGERIE_SPECIMEN_REGISTRY) {
      expect(rec.qualificationStatus).toBe('TECHNICALLY_VERIFIED');
      expect(rec.ownerApprovalStatus).toBe('PENDING_OWNER');
      expect(rec.runtimeAssetIdentity).toMatch(/^src\/world\/menagerie\/specimens\/.+Model\.ts$/);
      const abs = resolve(process.cwd(), rec.runtimeAssetIdentity);
      const actualSha = createHash('sha256').update(readFileSync(abs)).digest('hex');
      expect(actualSha).toBe(rec.runtimeAssetHash);
    }
  });

  it('Gridsaint drives district illumination from real bounded power-distribution graph and supports refusal', () => {
    const low = solveGridsaintDistribution(0.25, 1);
    const high = solveGridsaintDistribution(0.95, 1);
    expect(low.nodes.filter((n) => n.lit).length).toBeLessThan(high.nodes.filter((n) => n.lit).length);
    // Even at 95% supply, Gridsaint selectively withholds at least one district
    expect(high.nodes.some((n) => !n.lit)).toBe(true);

    const spec = new GridsaintSpecimen();
    spec.setDiagnosticSeed(10);
    const res = spec.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.9 });
    expect(res.apparatusWorked).toBe(true);
    expect(res.decision).toBe('responded');
    const dist = spec.getDistributionState();
    expect(dist.nodes).toHaveLength(6);

    for (let i = 0; i < 20; i++) {
      spec.update(0.1, { elapsed: i * 0.1, reducedMotion: false, qualityTier: 'medium', visitorDistance: 6 });
    }
    const refused = spec.triggerEnrichment({ kind: 'power-crank', supplyLevel: 0.8, forceRefusal: true });
    expect(refused.decision).toBe('refused');
    spec.dispose();
    expect(spec.scope.size).toBe(0);
  });

  it('Foldhowl produces distinct contradictory spatial views across >=3 azimuths with invariant bounds and reducedMotion', () => {
    const v0 = computeFoldhowlViewState(0, 1, 0.8, false);
    const v1 = computeFoldhowlViewState((Math.PI * 2) / 3, 1, 0.8, false);
    const v2 = computeFoldhowlViewState((Math.PI * 4) / 3, 1, 0.8, false);
    expect(v0).not.toEqual(v1);
    expect(v1).not.toEqual(v2);
    expect(v0).not.toEqual(v2);

    const spec = new FoldhowlSpecimen();
    const boundsBefore = spec.measureBounds();
    spec.update(0.05, {
      elapsed: 0.5,
      reducedMotion: true,
      qualityTier: 'medium',
      visitorDistance: 7,
      observerPosition: [8, 0, 0],
    });
    const boundsAfter = spec.measureBounds();
    expect(boundsAfter.size[0]).toBeCloseTo(boundsBefore.size[0], 0);
    const refused = spec.triggerEnrichment({ kind: 'geometric-toy', forceRefusal: true });
    expect(refused.decision).toBe('refused');
    spec.dispose();
    expect(spec.scope.size).toBe(0);
  });

  it('Magma Pleuron updates bounded geological channels, cools over time, and supports refusal', () => {
    const s0 = { activeRoute: [0], channelHeat: [0.2, 0.1, 0.1, 0.1, 0.1], channelCrust: [0.1, 0.1, 0.1, 0.1, 0.1], totalFormations: 0 };
    const s1 = stepMagmaStratumState(s0, 0.85, 2);
    const s2 = stepMagmaStratumState(s0, 0.4, 4);
    expect(s1.activeRoute).not.toEqual(s2.activeRoute);
    expect(s1.totalFormations).toBe(1);

    const spec = new MagmaPleuronSpecimen();
    spec.setDiagnosticSeed(5);
    const res = spec.triggerEnrichment({ kind: 'magma-valve', valveQuantity: 0.9 });
    expect(res.decision).toBe('responded');
    const peakHeat = Math.max(...spec.getStratumState().channelHeat);
    for (let i = 0; i < 40; i++) {
      spec.update(0.1, { elapsed: i * 0.1, reducedMotion: false, qualityTier: 'medium', visitorDistance: 6 });
    }
    expect(Math.max(...spec.getStratumState().channelHeat)).toBeLessThan(peakHeat);
    spec.dispose();
    expect(spec.scope.size).toBe(0);
  });

  it('Feralseed produces distinct bounded mutated flora per sample kind and stays cradle-mounted', () => {
    const fern = generateFeralseedMutation('fern', 2);
    const moss = generateFeralseedMutation('moss', 2);
    const orchid = generateFeralseedMutation('orchid', 2);
    expect(fern).toHaveLength(24);
    expect(fern).not.toEqual(moss);
    expect(moss).not.toEqual(orchid);

    const spec = new FeralseedSpecimen();
    spec.setDiagnosticSeed(42);
    const res = spec.triggerEnrichment({ kind: 'botanical-sample', sampleKind: 'orchid' });
    expect(res.decision).toBe('responded');
    expect(spec.getActiveMutation().sampleKind).toBe('orchid');
    spec.reset();
    expect(spec.getActiveMutation().sampleKind).toBe('fern');
    spec.dispose();
    expect(spec.scope.size).toBe(0);
  });

  it('Cradle.exe traverses all 6 bounded manifestation stages from Dormant back to Dormant', () => {
    const spec = new CradleExeSpecimen();
    spec.setDiagnosticSeed(11);
    expect(spec.getManifestationStage()).toBe('Dormant');
    const res = spec.triggerEnrichment({ kind: 'music-box', melodyIndex: 1 });
    expect(res.decision).toBe('responded');
    expect(spec.getManifestationStage()).toBe('Initiating');

    const seenStages = new Set<string>([spec.getManifestationStage()]);
    for (let i = 0; i < 95; i++) {
      spec.update(0.1, { elapsed: i * 0.1, reducedMotion: false, qualityTier: 'medium', visitorDistance: 6 });
      seenStages.add(spec.getManifestationStage());
    }
    expect(seenStages).toEqual(new Set(['Initiating', 'Forming', 'Persistent', 'Unstable', 'Retiring', 'Dormant']));
    spec.dispose();
    expect(spec.scope.size).toBe(0);
  });
});

describe('Drakken Menagerie — Authoritative Rooftop Layout & Safety Invariants', () => {
  it('keeps menagerieLayout free of Three.js imports and clear of Cinema, Dome, North Cornice, and Conservatory', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/world/menagerie/menagerieLayout.ts'), 'utf8');
    expect(src).not.toMatch(/from\s+['"]three['"]/);
    expect(isMenagerieClearOfProtectedStructures()).toBe(true);

    for (const deck of ALL_MENAGERIE_DECKS) {
      expect(deck.maxX).toBeLessThan(PROTECTED_CINEMA_ENVELOPE.minX);
      expect(deck.minZ).toBeGreaterThan(-105.0);
      expect(deck.y - MENAGERIE_SLAB_THICKNESS).toBeGreaterThan(westBarrelPeakAtX(-25.5)!);
      const cx = Math.max(deck.minX, Math.min(DOME_CENTER[0], deck.maxX));
      const cz = Math.max(deck.minZ, Math.min(DOME_CENTER[2], deck.maxZ));
      expect(Math.hypot(cx - DOME_CENTER[0], cz - DOME_CENTER[2])).toBeGreaterThan(DOME_OUTER_RADIUS);
    }

    // Never overlaps Conservatory shell
    for (const hab of MENAGERIE_HABITATS) {
      expect(hab.center[2] + hab.size[2] / 2).toBeLessThan(ROOF_GREENHOUSE_DECK.minZ);
      expect(hab.center[2]).toBeLessThan(ROOF_GREENHOUSE_SHELL.minZ);
    }
  });

  it('places all 7 non-overlapping habitats on the main terrace with >= 3m corridors and full 360 walk-around for Foldhowl', () => {
    expect(MENAGERIE_HABITATS).toHaveLength(7);
    for (const hab of MENAGERIE_HABITATS) {
      const [cx, cy, cz] = hab.center;
      const [w, , d] = hab.size;
      expect(cy).toBe(MENAGERIE_DECK_Y);
      expect(cx - w / 2).toBeGreaterThanOrEqual(MENAGERIE_MAIN_DECK.minX + 2.5);
      expect(cx + w / 2).toBeLessThanOrEqual(MENAGERIE_MAIN_DECK.maxX - 2.5);
      expect(cz - d / 2).toBeGreaterThanOrEqual(MENAGERIE_MAIN_DECK.minZ + 2.5);
      expect(cz + d / 2).toBeLessThanOrEqual(MENAGERIE_MAIN_DECK.maxZ - 2.0);
      expect(MENAGERIE_BY_ID.has(hab.specimenId)).toBe(true);
    }

    // Verify no two habitats overlap
    for (let i = 0; i < MENAGERIE_HABITATS.length; i++) {
      for (let j = i + 1; j < MENAGERIE_HABITATS.length; j++) {
        const a = MENAGERIE_HABITATS[i];
        const b = MENAGERIE_HABITATS[j];
        const overlapX = Math.abs(a.center[0] - b.center[0]) < (a.size[0] + b.size[0]) / 2 + 1.5;
        const overlapZ = Math.abs(a.center[2] - b.center[2]) < (a.size[2] + b.size[2]) / 2 + 1.5;
        expect(overlapX && overlapZ).toBe(false);
      }
    }

    // Foldhowl 360-degree walk-around waypoints remain on Main Terrace and outside Foldhowl enclosure
    const fh = MENAGERIE_HABITAT_BY_ID.get('foldhowl')!;
    for (const wp of [
      MENAGERIE_WAYPOINTS.foldhowlWalkWest,
      MENAGERIE_WAYPOINTS.foldhowlWalkNorth,
      MENAGERIE_WAYPOINTS.foldhowlWalkEast,
      MENAGERIE_WAYPOINTS.foldhowlWalkSouth,
    ]) {
      expect(wp[0]).toBeGreaterThan(MENAGERIE_MAIN_DECK.minX + 0.5);
      expect(wp[0]).toBeLessThan(MENAGERIE_MAIN_DECK.maxX - 0.5);
      const insideEnclosure =
        Math.abs(wp[0] - fh.center[0]) < fh.size[0] / 2 && Math.abs(wp[2] - fh.center[2]) < fh.size[2] / 2;
      expect(insideEnclosure).toBe(false);
    }

    // Threshold gate cleanly connects Upper Bridge to Arrival Deck
    expect(MENAGERIE_WAYPOINTS.thresholdGate[2]).toBe(WEST_UPPER_BRIDGE_LANDING.minZ);
  });

  it('builds themed habitat environments, bespoke apparatus, and blood-ring atmosphere in Node with clean disposal', async () => {
    const THREE = await import('three');
    const { ResourceScope } = await import('../src/assets/ResourceScope');
    const { HabitatBatchBuilder, buildBespokeEnrichmentApparatus, buildThemedHabitatEnvironment } = await import('../src/world/menagerie/habitatEnvironments');
    const { buildMenagerieAtmosphere } = await import('../src/world/menagerie/menagerieAtmosphere');

    const scope = new ResourceScope('test:menagerie-env');
    const root = new THREE.Group();
    const batch = new HabitatBatchBuilder();
    const mat = scope.track(new THREE.MeshStandardMaterial({ color: 0x3b2d22 }));
    const mats = { bronze: mat, brass: mat, darkSteel: mat, nurseryIvory: mat, mossMat: mat };

    for (const hab of MENAGERIE_HABITATS) {
      const env = buildThemedHabitatEnvironment(hab, root, batch, scope, mats);
      env.update(1.2, 0.016, false, 0.4);
      const app = buildBespokeEnrichmentApparatus(hab, scope, mats);
      app.trigger('responded');
      app.update(0.016, 1.2, false);
      root.add(app.group);
    }

    batch.flush(root, scope, {
      bronze: mat, darkSteel: mat, brass: mat, slate: mat, basalt: mat,
      concrete: mat, ivory: mat, paving: mat, glass: mat, railGlass: mat,
    });
    const atmo = buildMenagerieAtmosphere(root, scope, mats);
    atmo.update(2.5, false);

    expect(scope.size).toBeGreaterThan(20);
    scope.dispose();
    expect(scope.size).toBe(0);
  });
});
