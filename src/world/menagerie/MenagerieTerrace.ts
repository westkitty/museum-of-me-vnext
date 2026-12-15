import * as THREE from 'three';
import type { App } from '../../app/App';
import { ResourceScope } from '../../assets/ResourceScope';
import { canRenderText, createFallbackTexture, createTextTexture } from '../../assets/TextTexture';
import { applyLandscape } from '../../render/LandscapeShading';
import {
  CENTRAL_SPINE_TOP_Y,
  ROOF_DECK_UNDERSIDE_Y,
  ROOF_RAIL_THICKNESS,
  ROOF_SLAB_THICKNESS,
  westBarrelPeakAtX,
  type DeckRect,
} from '../exterior/rooftopLayout';
import {
  HabitatBatchBuilder,
  SPECIMEN_THEME_PALETTE,
  buildBespokeEnrichmentApparatus,
  buildThemedHabitatEnvironment,
  type BespokeApparatusHandle,
  type ThemedHabitatEnvHandle,
} from './habitatEnvironments';
import {
  buildMenagerieAtmosphere,
  type MenagerieAtmosphereHandle,
} from './menagerieAtmosphere';
import {
  MENAGERIE_ARRIVAL_DECK,
  MENAGERIE_BELVEDERE,
  MENAGERIE_DECK_Y,
  MENAGERIE_HABITATS,
  MENAGERIE_MAIN_DECK,
  MENAGERIE_NORTH_GATE,
  MENAGERIE_RAIL_COLLIDER_HEIGHT,
  MENAGERIE_RAIL_HEIGHT,
  MENAGERIE_RAIL_THICKNESS,
  MENAGERIE_SLAB_THICKNESS,
  type MenagerieHabitatSpec,
} from './menagerieLayout';
import { MENAGERIE_BY_ID } from './specimenRegistry';
import { CradleExeSpecimen } from './specimens/CradleExeSpecimen';
import { FeralseedSpecimen } from './specimens/FeralseedSpecimen';
import { FoldhowlSpecimen } from './specimens/FoldhowlSpecimen';
import { GridsaintSpecimen } from './specimens/GridsaintSpecimen';
import { LyriborisSpecimen } from './specimens/LyriborisSpecimen';
import { MagmaPleuronSpecimen } from './specimens/MagmaPleuronSpecimen';
import { SkymournSpecimen } from './specimens/SkymournSpecimen';
import type {
  EnrichmentInput,
  EnrichmentOutcome,
  MenagerieSpecimenController,
  MenagerieSpecimenId,
  SpecimenQualityTier,
  SpecimenUpdateContext,
} from './types';

export interface MenagerieTerraceHandle {
  readonly specimenIds: readonly MenagerieSpecimenId[];
  triggerEnrichment(id: MenagerieSpecimenId, input?: EnrichmentInput): EnrichmentOutcome | null;
  getDiagnostics(): {
    habitatCount: number;
    specimenCount: number;
    scopeSize: number;
    drawCalls: number;
    geometries: number;
    textures: number;
    specimens: Record<string, ReturnType<MenagerieSpecimenController['getDiagnostics']>>;
  };
  dispose(): void;
}

interface HabitatRuntime {
  readonly spec: MenagerieHabitatSpec;
  readonly controller: MenagerieSpecimenController;
  readonly envHandle: ThemedHabitatEnvHandle;
  readonly apparatusHandle: BespokeApparatusHandle;
  readonly updateCtx: SpecimenUpdateContext;
  readonly observerLocal: [number, number, number];
  accumulatedDt: number;
  frameCounter: number;
}

function createController(id: MenagerieSpecimenId): MenagerieSpecimenController {
  switch (id) {
    case 'magma-pleuron': return new MagmaPleuronSpecimen();
    case 'lyriboris': return new LyriborisSpecimen();
    case 'feralseed': return new FeralseedSpecimen();
    case 'foldhowl': return new FoldhowlSpecimen();
    case 'gridsaint': return new GridsaintSpecimen();
    case 'cradle-exe': return new CradleExeSpecimen();
    case 'skymourn': return new SkymournSpecimen();
  }
}

function defaultEnrichmentInput(id: MenagerieSpecimenId, step: number): EnrichmentInput {
  switch (id) {
    case 'feralseed': {
      const kinds = ['fern', 'moss', 'orchid'] as const;
      return { kind: 'botanical-sample', sampleKind: kinds[step % kinds.length] };
    }
    case 'magma-pleuron':
      return { kind: 'magma-valve', valveQuantity: step % 2 === 0 ? 0.85 : 0.42 };
    case 'foldhowl':
      return { kind: 'geometric-toy', toyPhase: (step + 1) % 6 };
    case 'lyriboris':
      return { kind: 'musical-motif', notes: step % 2 === 0 ? [0, 2, 4, 7] : [1, 3, 5, 6] };
    case 'gridsaint':
      return { kind: 'power-crank', supplyLevel: step % 2 === 0 ? 0.92 : 0.55 };
    case 'cradle-exe':
      return { kind: 'music-box', melodyIndex: step % 5 };
    case 'skymourn':
      return { kind: 'thermal-dial', thermalDelta: step % 2 === 0 ? -0.85 : 0.75 };
  }
}

export class MenagerieTerrace implements MenagerieTerraceHandle {
  readonly scope = new ResourceScope('menagerie:terrace');
  readonly root = new THREE.Group();
  readonly specimenIds: readonly MenagerieSpecimenId[] = MENAGERIE_HABITATS.map((h) => h.specimenId);

  private readonly habitats = new Map<MenagerieSpecimenId, HabitatRuntime>();
  private readonly unregisterFns: (() => void)[] = [];
  private readonly dynamicFloorIds: string[] = [];
  private readonly dynamicWallIds: string[] = [];
  private readonly pierTransforms: THREE.Matrix4[] = [];
  private readonly postTransforms: THREE.Matrix4[] = [];
  private readonly conduitTransforms: { matrix: THREE.Matrix4; color: number }[] = [];
  private readonly scratchObj = new THREE.Object3D();
  private readonly batch = new HabitatBatchBuilder();

  private readonly deckStoneMat: THREE.MeshStandardMaterial;
  private readonly pavingTrimMat: THREE.MeshStandardMaterial;
  private readonly bronzeMat: THREE.MeshStandardMaterial;
  private readonly brassMat: THREE.MeshStandardMaterial;
  private readonly darkSlateMat: THREE.MeshStandardMaterial;
  private readonly darkSteelMat: THREE.MeshStandardMaterial;
  private readonly basaltMat: THREE.MeshStandardMaterial;
  private readonly concreteMat: THREE.MeshStandardMaterial;
  private readonly nurseryIvoryMat: THREE.MeshStandardMaterial;
  private readonly mossMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly railGlassMat: THREE.MeshStandardMaterial;
  private readonly accentGlowMat: THREE.MeshStandardMaterial;

  private atmosphere!: MenagerieAtmosphereHandle;
  private elapsed = 0;
  private interactionStep = 0;
  private disposed = false;

  constructor(private readonly app: App) {
    this.root.name = 'drakken-menagerie-terrace';
    this.root.userData.visualRole = 'menagerie-rooftop-extension';

    const s = this.scope;
    this.deckStoneMat = applyLandscape(
      s.track(new THREE.MeshStandardMaterial({ color: 0x222933, roughness: 0.85, metalness: 0.1 })),
      'paving',
    );
    this.pavingTrimMat = applyLandscape(
      s.track(new THREE.MeshStandardMaterial({ color: 0x5c574d, roughness: 0.8, metalness: 0.12 })),
      'paving',
    );
    this.bronzeMat = s.track(new THREE.MeshStandardMaterial({ color: 0x3b2d22, roughness: 0.42, metalness: 0.76 }));
    this.brassMat = s.track(new THREE.MeshStandardMaterial({ color: 0xc9a24f, roughness: 0.3, metalness: 0.86 }));
    this.darkSlateMat = s.track(new THREE.MeshStandardMaterial({ color: 0x161b22, roughness: 0.72, metalness: 0.25 }));
    this.darkSteelMat = s.track(new THREE.MeshStandardMaterial({ color: 0x1f252d, roughness: 0.52, metalness: 0.62 }));
    this.basaltMat = s.track(new THREE.MeshStandardMaterial({ color: 0x201d1c, roughness: 0.9, metalness: 0.08 }));
    this.concreteMat = s.track(new THREE.MeshStandardMaterial({ color: 0x585d64, roughness: 0.84, metalness: 0.08 }));
    this.nurseryIvoryMat = s.track(new THREE.MeshStandardMaterial({
      color: 0xd9d4c8,
      emissive: 0x2c2822,
      emissiveIntensity: 0.25,
      roughness: 0.62,
      metalness: 0.06,
    }));
    this.mossMat = s.track(new THREE.MeshStandardMaterial({ color: 0x2c4b2d, roughness: 0.9, metalness: 0.04 }));
    this.glassMat = s.track(new THREE.MeshStandardMaterial({
      color: 0xc4e6f0,
      emissive: 0x091d24,
      emissiveIntensity: 0.04,
      roughness: 0.10,
      metalness: 0.12,
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.railGlassMat = s.track(new THREE.MeshStandardMaterial({
      color: 0x90c4d4,
      roughness: 0.16,
      metalness: 0.1,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.accentGlowMat = s.track(new THREE.MeshStandardMaterial({
      color: 0x8ad8ea,
      emissive: 0x34a8c4,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    }));

    this.buildDecksAndSupports();
    this.buildGuardrailsAndArch();
    this.buildBelvedere();
    this.buildAllHabitats();
    this.flushInstancedGeometry();
    this.atmosphere = buildMenagerieAtmosphere(this.root, this.scope, {
      bronze: this.bronzeMat,
      brass: this.brassMat,
      darkSteel: this.darkSteelMat,
    });

    this.app.exteriorWorld.rooftop.setMenagerieGateOpen(true);
    this.app.exteriorWorld.root.add(this.root);
    this.syncVisibility();

    window.__museumMenagerieTerrace = this;
  }

  private box(
    parent: THREE.Object3D,
    name: string,
    size: readonly [number, number, number],
    pos: readonly [number, number, number],
    mat: THREE.Material,
    castShadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(size[0], size[1], size[2])), mat);
    mesh.name = name;
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private addDynamicFloor(id: string, minX: number, maxX: number, minZ: number, maxZ: number, y: number): void {
    this.dynamicFloorIds.push(id);
    this.app.exteriorWorld.collision.setDynamicFloor(id, { kind: 'floor', minX, maxX, minZ, maxZ, y });
  }

  private addDynamicWall(
    id: string,
    center: readonly [number, number, number],
    half: readonly [number, number, number],
  ): void {
    this.dynamicWallIds.push(id);
    this.app.exteriorWorld.collision.setDynamicWall(id, {
      kind: 'wall',
      minX: center[0] - half[0],
      maxX: center[0] + half[0],
      minY: center[1] - half[1],
      maxY: center[1] + half[1],
      minZ: center[2] - half[2],
      maxZ: center[2] + half[2],
    });
  }

  private addDeck(id: string, rect: DeckRect): void {
    const w = rect.maxX - rect.minX;
    const d = rect.maxZ - rect.minZ;
    const cx = (rect.minX + rect.maxX) / 2;
    const cz = (rect.minZ + rect.maxZ) / 2;
    this.box(
      this.root,
      id,
      [w, MENAGERIE_SLAB_THICKNESS, d],
      [cx, rect.y - MENAGERIE_SLAB_THICKNESS / 2, cz],
      this.deckStoneMat,
    );
    this.addDynamicFloor(id, rect.minX, rect.maxX, rect.minZ, rect.maxZ, rect.y);
  }

  private buildDecksAndSupports(): void {
    this.addDeck('menagerie-arrival-deck', MENAGERIE_ARRIVAL_DECK);
    this.addDeck('menagerie-main-deck', MENAGERIE_MAIN_DECK);

    // Central promenade runner & bronze curbing + color-coded grid pattern from entrance to all 7 exhibits
    this.box(
      this.root,
      'menagerie-promenade-runner',
      [6.2, 0.02, 71.0],
      [-13.0, MENAGERIE_DECK_Y + 0.008, -55.5],
      this.pavingTrimMat,
      false,
    );
    for (const side of [-1, 1]) {
      this.batch.addBox('bronze', [-13.0 + side * 3.15, MENAGERIE_DECK_Y + 0.03, -50.0], [0.14, 0.06, 62.0]);
    }
    // Cross-axis visitor plaza inlays & dark grid ribs linking West & East habitats
    for (const z of [-27.0, -30.0, -46.0, -50.0, -66.0, -68.5, -77.5]) {
      this.batch.addBox('paving', [-13.0, MENAGERIE_DECK_Y + 0.012, z], [15.5, 0.016, 1.8]);
    }
    for (let z = -12; z >= -78; z -= 6) {
      this.batch.addBox('darkSteel', [-13.0, MENAGERIE_DECK_Y + 0.016, z], [6.0, 0.012, 0.09]);
    }

    // Glowing color-coded promenade grid conduits leading from entrance (-37.25, -10) -> central spine (-13) -> each exhibit
    const addConduitSeg = (x0: number, z0: number, x1: number, z1: number, color: number, width = 0.085) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      if (len < 0.05) return;
      this.scratchObj.position.set((x0 + x1) * 0.5, MENAGERIE_DECK_Y + 0.024, (z0 + z1) * 0.5);
      this.scratchObj.rotation.set(0, Math.atan2(x1 - x0, z1 - z0), 0);
      this.scratchObj.scale.set(width, 0.014, len);
      this.scratchObj.updateMatrix();
      this.conduitTransforms.push({ matrix: this.scratchObj.matrix.clone(), color });
    };
    // Arrival threshold collector trunk feeding into central promenade grid
    addConduitSeg(-37.25, -10.5, -37.25, -16.0, 0x64d2ff, 0.12);
    addConduitSeg(-37.25, -16.0, -13.0, -16.0, 0x64d2ff, 0.12);
    addConduitSeg(-13.0, -16.0, -13.0, -81.5, 0x64d2ff, 0.11);

    const spineLaneOffsets: Record<string, number> = {
      feralseed: -1.65,
      'magma-pleuron': -1.15,
      foldhowl: -0.65,
      lyriboris: 0.65,
      gridsaint: 1.15,
      'cradle-exe': 1.65,
      skymourn: 0.0,
    };
    for (const hab of MENAGERIE_HABITATS) {
      const color = SPECIMEN_THEME_PALETTE[hab.specimenId].primary;
      const laneX = -13.0 + (spineLaneOffsets[hab.specimenId] ?? 0);
      const [ax, , az] = hab.apparatusPos;
      addConduitSeg(laneX, -16.0, laneX, az, color, 0.085);
      addConduitSeg(laneX, az, ax, az, color, 0.085);
      addConduitSeg(ax, az, hab.center[0], hab.center[2], color, 0.075);
    }

    // Grounded support piers seated on West Barrel Roof (X <= -12.1) or Central Spine (Y = 11.5)
    for (const x of [-36.5, -25.5, -15.5, -5.0, 5.0, 10.5]) {
      const barrelY = westBarrelPeakAtX(x);
      const yBottom = barrelY !== null ? barrelY - 0.04 : CENTRAL_SPINE_TOP_Y;
      for (const z of [-16, -28, -42, -56, -70, -84, -95, -102]) {
        if (z > -20 && x > -17) continue;
        const h = ROOF_DECK_UNDERSIDE_Y - yBottom;
        if (h <= 0.15) continue;
        this.scratchObj.position.set(x, (yBottom + ROOF_DECK_UNDERSIDE_Y) / 2, z);
        this.scratchObj.rotation.set(0, 0, 0);
        this.scratchObj.scale.set(0.62, h, 0.62);
        this.scratchObj.updateMatrix();
        this.pierTransforms.push(this.scratchObj.matrix.clone());
      }
    }
  }

  private addRail(id: string, x0: number, z0: number, x1: number, z1: number): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const length = Math.hypot(dx, dz);
    if (length < 0.05) return;
    const cx = (x0 + x1) / 2;
    const cz = (z0 + z1) / 2;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const sx = alongX ? length : MENAGERIE_RAIL_THICKNESS;
    const sz = alongX ? MENAGERIE_RAIL_THICKNESS : length;
    const y = MENAGERIE_DECK_Y;

    this.batch.addBox('bronze', [cx, y + MENAGERIE_RAIL_HEIGHT - 0.04, cz], [sx, 0.08, sz]);
    this.batch.addBox('bronze', [cx, y + 0.54, cz], [sx * (alongX ? 1 : 0.45), 0.04, sz * (alongX ? 0.45 : 1)]);
    this.batch.addBox(
      'railGlass',
      [cx, y + 0.56, cz],
      [alongX ? Math.max(0.05, length - 0.08) : 0.03, MENAGERIE_RAIL_HEIGHT - 0.22, alongX ? 0.03 : Math.max(0.05, length - 0.08)],
    );

    const posts = Math.max(2, Math.ceil(length / 5.0) + 1);
    for (let i = 0; i < posts; i++) {
      const f = i / (posts - 1);
      this.scratchObj.position.set(x0 + dx * f, y + MENAGERIE_RAIL_HEIGHT / 2, z0 + dz * f);
      this.scratchObj.rotation.set(0, 0, 0);
      this.scratchObj.scale.set(0.09, MENAGERIE_RAIL_HEIGHT, 0.09);
      this.scratchObj.updateMatrix();
      this.postTransforms.push(this.scratchObj.matrix.clone());
    }

    this.addDynamicWall(
      id,
      [cx, y + (MENAGERIE_RAIL_COLLIDER_HEIGHT - ROOF_SLAB_THICKNESS) / 2, cz],
      [sx / 2, (MENAGERIE_RAIL_COLLIDER_HEIGHT + ROOF_SLAB_THICKNESS) / 2, sz / 2],
    );
  }

  private buildGuardrailsAndArch(): void {
    const h = ROOF_RAIL_THICKNESS / 2;
    const A = MENAGERIE_ARRIVAL_DECK;
    const M = MENAGERIE_MAIN_DECK;

    this.addRail('menagerie-rail-arr-south-e', MENAGERIE_NORTH_GATE.maxX, A.maxZ - h, A.maxX, A.maxZ - h);
    this.addRail('menagerie-rail-arr-west', A.minX - h, A.minZ, A.minX - h, A.maxZ);
    this.addRail('menagerie-rail-arr-east', A.maxX + h, A.minZ, A.maxX + h, A.maxZ);

    this.addRail('menagerie-rail-main-south-e', A.maxX, M.maxZ + h, M.maxX, M.maxZ + h);
    this.addRail('menagerie-rail-main-west', M.minX - h, M.minZ, M.minX - h, M.maxZ);
    this.addRail('menagerie-rail-main-east', M.maxX + h, M.minZ, M.maxX + h, M.maxZ);
    this.addRail('menagerie-rail-main-north', M.minX, M.minZ - h, M.maxX, M.minZ - h);

    // Monumental bronze threshold arch at Z = -10.0
    const archGroup = new THREE.Group();
    archGroup.name = 'menagerie-arrival-arch';
    const gx = (MENAGERIE_NORTH_GATE.minX + MENAGERIE_NORTH_GATE.maxX) / 2;
    this.batch.addBox('bronze', [MENAGERIE_NORTH_GATE.minX - 0.25, MENAGERIE_DECK_Y + 2.2, -10.0], [0.55, 4.4, 0.55]);
    this.batch.addBox('bronze', [MENAGERIE_NORTH_GATE.maxX + 0.25, MENAGERIE_DECK_Y + 2.2, -10.0], [0.55, 4.4, 0.55]);
    this.batch.addBox('bronze', [gx, MENAGERIE_DECK_Y + 4.45, -10.0], [5.6, 0.75, 0.65]);
    this.batch.addBox('brass', [gx, MENAGERIE_DECK_Y + 4.86, -10.0], [5.7, 0.08, 0.70]);
    const titleTex = canRenderText()
      ? createTextTexture(this.scope, ['THE DRAKKEN MENAGERIE'], {
          width: 640,
          height: 112,
          background: '#1c242e',
          color: '#e8cd93',
          titleSize: 36,
        })
      : createFallbackTexture(this.scope, 0x1c242e);
    const signMat = this.scope.track(new THREE.MeshBasicMaterial({ map: titleTex }));
    const signPlane = new THREE.Mesh(this.scope.track(new THREE.PlaneGeometry(4.4, 0.62)), signMat);
    signPlane.position.set(gx, MENAGERIE_DECK_Y + 4.45, -9.66);
    archGroup.add(signPlane);
    this.root.add(archGroup);
  }

  private buildBelvedere(): void {
    const [bx, by, bz] = MENAGERIE_BELVEDERE.center;
    const belv = new THREE.Group();
    belv.name = 'menagerie-shared-belvedere';
    this.batch.addBox('paving', [bx, by + 0.07, bz], [4.6, 0.14, 2.4]);
    this.batch.addBox('bronze', [bx, by + 0.16, bz], [4.72, 0.06, 2.52]);
    const podium = this.box(belv, 'belvedere-podium', [0.85, 1.05, 0.5], [bx, by + 0.52, bz - 0.85], this.bronzeMat);
    this.root.add(belv);

    this.unregisterFns.push(
      this.app.interaction.register('menagerie-belvedere-overlook', {
        object: podium,
        label: 'Menagerie Panorama Overlook',
        description: 'Viewpoint framing all seven containment habitats beyond the conservatory.',
        activate: () => {
          this.app.ui.hud.announce(
            'The Drakken Menagerie: seven planetary transformation intelligences housed in bespoke containment beyond the conservatory.',
          );
        },
      }),
    );
  }

  private buildAllHabitats(): void {
    for (const spec of MENAGERIE_HABITATS) {
      const rec = MENAGERIE_BY_ID.get(spec.specimenId)!;
      const habitatGroup = new THREE.Group();
      habitatGroup.name = `menagerie-habitat-${spec.specimenId}`;
      const [cx, cy, cz] = spec.center;
      const [w, h, d] = spec.size;

      const envHandle = buildThemedHabitatEnvironment(spec, habitatGroup, this.batch, this.scope, {
        bronze: this.bronzeMat,
        brass: this.brassMat,
        darkSteel: this.darkSteelMat,
        nurseryIvory: this.nurseryIvoryMat,
        mossMat: this.mossMat,
      });

      // Solid enclosure collider (keeps visitors safely outside glass barriers)
      this.addDynamicWall(
        `menagerie-enclosure-${spec.specimenId}`,
        [cx, cy + h / 2, cz],
        [w / 2, h / 2, d / 2],
      );
      this.root.add(habitatGroup);

      // Mount enlarged specimen controller
      const controller = createController(spec.specimenId);
      controller.root.position.set(spec.center[0], spec.center[1] + spec.modelOffsetY, spec.center[2]);
      controller.root.scale.setScalar(spec.modelScale);
      controller.root.rotation.y = spec.facingYaw;
      this.root.add(controller.root);
      this.scope.track(controller);

      // Bespoke physical enrichment apparatus console facing visitorSpot
      const apparatusHandle = buildBespokeEnrichmentApparatus(spec, this.scope, {
        bronze: this.bronzeMat,
        brass: this.brassMat,
        darkSteel: this.darkSteelMat,
        nurseryIvory: this.nurseryIvoryMat,
      });
      this.root.add(apparatusHandle.group);
      const [ax, ay, az] = spec.apparatusPos;
      this.addDynamicWall(`menagerie-apparatus-col-${spec.specimenId}`, [ax, ay + 0.6, az], [0.42, 0.6, 0.42]);

      // Physical two-layer bronze interpretive plaque oriented toward visitorSpot
      const [px, py, pz] = spec.plaquePos;
      const [vx, , vz] = spec.visitorSpot;
      const plaqueGroup = new THREE.Group();
      plaqueGroup.name = `menagerie-plaque-${spec.specimenId}`;
      plaqueGroup.position.set(px, py, pz);
      plaqueGroup.rotation.y = Math.atan2(vx - px, vz - pz);
      const plaqueStand = this.box(plaqueGroup, `${spec.specimenId}-plaque-stand`, [0.95, 1.15, 0.18], [0, 0.575, 0], this.bronzeMat);
      const plaqueTrim = this.box(plaqueGroup, `${spec.specimenId}-plaque-trim`, [0.98, 0.48, 0.21], [0, 0.9, 0], this.brassMat, false);
      plaqueTrim.scale.set(1, 1, 0.96);
      const plaqueText = canRenderText()
        ? createTextTexture(
            this.scope,
            [`${rec.displayName} (${rec.folioId.toUpperCase()})`, `${rec.classification} · ${rec.interpretive.incidentTitle}`],
            {
              width: 512,
              height: 192,
              background: '#131b24',
              color: '#e8cd93',
              titleSize: 28,
              bodySize: 20,
            },
          )
        : createFallbackTexture(this.scope, 0x131b24);
      const plaqueFace = new THREE.Mesh(
        this.scope.track(new THREE.PlaneGeometry(0.88, 0.42)),
        this.scope.track(new THREE.MeshBasicMaterial({ map: plaqueText })),
      );
      plaqueFace.position.set(0, 0.9, 0.11);
      plaqueGroup.add(plaqueFace);
      this.root.add(plaqueGroup);
      this.addDynamicWall(`menagerie-plaque-col-${spec.specimenId}`, [px, py + 0.6, pz], [0.5, 0.6, 0.16]);

      const runtime: HabitatRuntime = {
        spec,
        controller,
        envHandle,
        apparatusHandle,
        updateCtx: {
          elapsed: 0,
          reducedMotion: false,
          qualityTier: 'medium',
          visitorDistance: 15,
          observerPosition: [0, 0, 10],
        },
        observerLocal: [0, 0, 10],
        accumulatedDt: 0,
        frameCounter: 0,
      };
      this.habitats.set(spec.specimenId, runtime);

      this.unregisterFns.push(
        this.app.interaction.register(`menagerie-enrich:${spec.specimenId}`, {
          object: apparatusHandle.group,
          label: `Use ${spec.apparatusLabel} (${rec.displayName})`,
          description: rec.interpretive.enrichmentPrompt,
          activate: () => {
            const outcome = this.triggerEnrichment(spec.specimenId);
            if (outcome) {
              this.app.ui.hud.announce(`${rec.displayName}: ${outcome.nonAuditoryTranscript}`);
            }
          },
        }),
      );

      this.unregisterFns.push(
        this.app.interaction.register(`menagerie-plaque:${spec.specimenId}`, {
          object: plaqueStand,
          label: `Read ${rec.displayName} Plaque`,
          description: `${rec.classification} · ${rec.interpretive.incidentTitle}`,
          activate: () => {
            this.app.ui.hud.announce(
              `${rec.displayName} [${rec.classification}] — ${rec.interpretive.publicDescription} Historical record (${rec.interpretive.incidentTitle}): ${rec.interpretive.historicalNote}`,
            );
          },
        }),
      );
    }
  }

  private flushInstancedGeometry(): void {
    this.batch.flush(this.root, this.scope, {
      bronze: this.bronzeMat,
      darkSteel: this.darkSteelMat,
      brass: this.brassMat,
      slate: this.darkSlateMat,
      basalt: this.basaltMat,
      concrete: this.concreteMat,
      ivory: this.nurseryIvoryMat,
      paving: this.pavingTrimMat,
      glass: this.glassMat,
      railGlass: this.railGlassMat,
    });

    if (this.pierTransforms.length > 0) {
      const pierGeo = this.scope.track(new THREE.BoxGeometry(1, 1, 1));
      const piers = new THREE.InstancedMesh(pierGeo, this.bronzeMat, this.pierTransforms.length);
      piers.name = 'menagerie-support-piers';
      for (let i = 0; i < this.pierTransforms.length; i++) {
        piers.setMatrixAt(i, this.pierTransforms[i]);
      }
      piers.instanceMatrix.needsUpdate = true;
      piers.computeBoundingSphere();
      this.root.add(piers);
    }
    if (this.postTransforms.length > 0) {
      const postGeo = this.scope.track(new THREE.BoxGeometry(1, 1, 1));
      const posts = new THREE.InstancedMesh(postGeo, this.bronzeMat, this.postTransforms.length);
      posts.name = 'menagerie-rail-posts';
      for (let i = 0; i < this.postTransforms.length; i++) {
        posts.setMatrixAt(i, this.postTransforms[i]);
      }
      posts.instanceMatrix.needsUpdate = true;
      posts.computeBoundingSphere();
      this.root.add(posts);
    }
    if (this.conduitTransforms.length > 0) {
      const conduitGeo = this.scope.track(new THREE.BoxGeometry(1, 1, 1));
      const conduitMat = this.scope.track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
      const conduits = new THREE.InstancedMesh(conduitGeo, conduitMat, this.conduitTransforms.length);
      conduits.name = 'menagerie-promenade-grid-conduits';
      const col = new THREE.Color();
      for (let i = 0; i < this.conduitTransforms.length; i++) {
        conduits.setMatrixAt(i, this.conduitTransforms[i].matrix);
        conduits.setColorAt(i, col.setHex(this.conduitTransforms[i].color));
      }
      conduits.instanceMatrix.needsUpdate = true;
      if (conduits.instanceColor) conduits.instanceColor.needsUpdate = true;
      conduits.computeBoundingSphere();
      this.root.add(conduits);
    }
  }

  triggerEnrichment(id: MenagerieSpecimenId, input?: EnrichmentInput): EnrichmentOutcome | null {
    const rt = this.habitats.get(id);
    if (!rt) return null;
    this.interactionStep += 1;
    const outcome = rt.controller.triggerEnrichment(input ?? defaultEnrichmentInput(id, this.interactionStep));
    rt.apparatusHandle.trigger(outcome.decision);
    rt.envHandle.onEnrichment(outcome, rt.controller);
    return outcome;
  }

  private qualityTier(): SpecimenQualityTier {
    const q = this.app.renderer.quality.tier;
    if (q === 'low' || q === 'medium' || q === 'high') return q;
    return 'medium';
  }

  private syncVisibility(): boolean {
    if (this.app.activeWorld !== 'exterior') {
      this.root.visible = false;
      return false;
    }
    const p = this.app.player.position;
    // From ground level south of the museum center (z > 0, y < 12), the north
    // rooftop Menagerie terrace (z = -20..-98, y = 18.6) is completely occluded
    // behind the museum building and central dome. Key off authoritative player
    // position (camera trails by one frame across world switches) while keeping
    // elevated aerial/top-down cameras (camera.y >= 16) visible.
    const occludedBehindMuseum = p.z > 0 && p.y < 12 && this.app.camera.position.y < 16;
    this.root.visible = !occludedBehindMuseum;
    return this.root.visible;
  }

  update(dt: number): void {
    if (this.disposed) return;
    if (!this.syncVisibility()) return;
    const safeDt = Math.min(dt, 0.1);
    this.elapsed += safeDt;
    const camPos = this.app.camera.position;
    const tier = this.qualityTier();
    const reduced = this.app.preferences.reducedMotion;

    const nightBias = this.app.sky.horizon.r < 0.25 ? 1.0 : 0.45;
    this.accentGlowMat.emissiveIntensity = 0.42 + nightBias * 0.45;

    this.atmosphere.update(this.elapsed, reduced);

    for (const rt of this.habitats.values()) {
      const dx = camPos.x - rt.spec.center[0];
      const dy = camPos.y - (rt.spec.center[1] + rt.spec.modelOffsetY);
      const dz = camPos.z - rt.spec.center[2];
      const dist = Math.hypot(dx, dy, dz);

      rt.apparatusHandle.update(safeDt, this.elapsed, reduced);
      const az = Math.atan2(dz, dx);
      rt.envHandle.update(this.elapsed, safeDt, reduced, az, rt.controller);

      // Distance-aware throttling for distant specimens (> 48 m)
      rt.frameCounter += 1;
      rt.accumulatedDt += dt;
      if (dist > 48 && rt.frameCounter % 2 === 1) {
        continue;
      }

      const stepDt = rt.accumulatedDt;
      rt.accumulatedDt = 0;

      rt.observerLocal[0] = dx;
      rt.observerLocal[1] = dy;
      rt.observerLocal[2] = dz;

      const ctx = rt.updateCtx as {
        elapsed: number;
        reducedMotion: boolean;
        qualityTier: SpecimenQualityTier;
        visitorDistance: number;
        observerPosition: [number, number, number];
      };
      ctx.elapsed = this.elapsed;
      ctx.reducedMotion = reduced;
      ctx.qualityTier = tier;
      ctx.visitorDistance = dist;
      ctx.observerPosition = rt.observerLocal;
      rt.controller.update(stepDt, rt.updateCtx);
    }
  }

  getDiagnostics() {
    const info = this.app.renderer.renderer.info;
    const specimens: Record<string, ReturnType<MenagerieSpecimenController['getDiagnostics']>> = {};
    for (const [id, rt] of this.habitats) {
      specimens[id] = rt.controller.getDiagnostics();
    }
    return {
      habitatCount: this.habitats.size,
      specimenCount: this.habitats.size,
      scopeSize: this.scope.size,
      drawCalls: info.render.calls,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      specimens,
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const unregister of this.unregisterFns) {
      unregister();
    }
    this.unregisterFns.length = 0;

    for (const id of this.dynamicFloorIds) {
      this.app.exteriorWorld.collision.setDynamicFloor(id, null);
    }
    for (const id of this.dynamicWallIds) {
      this.app.exteriorWorld.collision.setDynamicWall(id, null);
    }
    this.app.exteriorWorld.rooftop.setMenagerieGateOpen(false);
    this.root.removeFromParent();
    this.scope.dispose();
    this.habitats.clear();

    if (window.__museumMenagerieTerrace === this) {
      delete window.__museumMenagerieTerrace;
    }
  }
}
