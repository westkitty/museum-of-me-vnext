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
  readonly apparatusKnob: THREE.Object3D;
  readonly statusBeaconMat: THREE.MeshStandardMaterial;
  readonly updateCtx: SpecimenUpdateContext;
  readonly observerLocal: [number, number, number];
  accumulatedDt: number;
  frameCounter: number;
  knobAngle: number;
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
  private readonly scratchObj = new THREE.Object3D();

  private readonly deckStoneMat: THREE.MeshStandardMaterial;
  private readonly pavingTrimMat: THREE.MeshStandardMaterial;
  private readonly bronzeMat: THREE.MeshStandardMaterial;
  private readonly brassMat: THREE.MeshStandardMaterial;
  private readonly darkSlateMat: THREE.MeshStandardMaterial;
  private readonly nurseryIvoryMat: THREE.MeshStandardMaterial;
  private readonly glassMat: THREE.MeshStandardMaterial;
  private readonly railGlassMat: THREE.MeshStandardMaterial;
  private readonly accentGlowMat: THREE.MeshStandardMaterial;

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
    this.nurseryIvoryMat = s.track(new THREE.MeshStandardMaterial({
      color: 0xd9d4c8,
      emissive: 0x2c2822,
      emissiveIntensity: 0.25,
      roughness: 0.62,
      metalness: 0.06,
    }));
    this.glassMat = s.track(new THREE.MeshStandardMaterial({
      color: 0xaadce6,
      emissive: 0x0b222a,
      emissiveIntensity: 0.14,
      roughness: 0.14,
      metalness: 0.1,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      side: THREE.DoubleSide,
    }));
    this.railGlassMat = s.track(new THREE.MeshStandardMaterial({
      color: 0x90c4d4,
      roughness: 0.18,
      metalness: 0.1,
      transparent: true,
      opacity: 0.28,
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
    this.flushInstancedSupports();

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

    // Central promenade runner & threshold trim
    this.box(
      this.root,
      'menagerie-promenade-runner',
      [6.2, 0.02, 71.0],
      [-13.0, MENAGERIE_DECK_Y + 0.008, -58.5],
      this.pavingTrimMat,
      false,
    );

    // Grounded support piers seated on West Barrel Roof (X <= -12.1) or Central Spine (Y = 11.5)
    for (const x of [-36.5, -25.5, -15.5, -5.0, 5.0, 10.5]) {
      const barrelY = westBarrelPeakAtX(x);
      const yBottom = barrelY !== null ? barrelY - 0.04 : CENTRAL_SPINE_TOP_Y;
      for (const z of [-16, -28, -42, -56, -70, -84, -95]) {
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

    this.box(this.root, `${id}-top`, [sx, 0.08, sz], [cx, y + MENAGERIE_RAIL_HEIGHT - 0.04, cz], this.bronzeMat);
    this.box(this.root, `${id}-mid`, [sx * (alongX ? 1 : 0.45), 0.04, sz * (alongX ? 0.45 : 1)], [cx, y + 0.54, cz], this.bronzeMat, false);
    this.box(
      this.root,
      `${id}-glass`,
      [alongX ? Math.max(0.05, length - 0.08) : 0.03, MENAGERIE_RAIL_HEIGHT - 0.22, alongX ? 0.03 : Math.max(0.05, length - 0.08)],
      [cx, y + 0.56, cz],
      this.railGlassMat,
      false,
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

    // Arrival neck rails (open at north gate X in [-39.5..-35.0] at Z = -10.0, and open into Main at Z = -20.0)
    this.addRail('menagerie-rail-arr-south-e', MENAGERIE_NORTH_GATE.maxX, A.maxZ - h, A.maxX, A.maxZ - h);
    this.addRail('menagerie-rail-arr-west', A.minX - h, A.minZ, A.minX - h, A.maxZ);
    this.addRail('menagerie-rail-arr-east', A.maxX + h, A.minZ, A.maxX + h, A.maxZ);

    // Main terrace perimeter
    this.addRail('menagerie-rail-main-south-e', A.maxX, M.maxZ + h, M.maxX, M.maxZ + h);
    this.addRail('menagerie-rail-main-west', M.minX - h, M.minZ, M.minX - h, M.maxZ);
    this.addRail('menagerie-rail-main-east', M.maxX + h, M.minZ, M.maxX + h, M.maxZ);
    this.addRail('menagerie-rail-main-north', M.minX, M.minZ - h, M.maxX, M.minZ - h);

    // Monumental bronze threshold arch at Z = -10.0
    const archGroup = new THREE.Group();
    archGroup.name = 'menagerie-arrival-arch';
    const gx = (MENAGERIE_NORTH_GATE.minX + MENAGERIE_NORTH_GATE.maxX) / 2;
    this.box(archGroup, 'arch-pillar-w', [0.55, 4.4, 0.55], [MENAGERIE_NORTH_GATE.minX - 0.25, MENAGERIE_DECK_Y + 2.2, -10.0], this.bronzeMat);
    this.box(archGroup, 'arch-pillar-e', [0.55, 4.4, 0.55], [MENAGERIE_NORTH_GATE.maxX + 0.25, MENAGERIE_DECK_Y + 2.2, -10.0], this.bronzeMat);
    this.box(archGroup, 'arch-lintel', [5.6, 0.75, 0.65], [gx, MENAGERIE_DECK_Y + 4.45, -10.0], this.bronzeMat);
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
    this.box(belv, 'belvedere-plinth', [4.2, 0.14, 2.2], [bx, by + 0.07, bz], this.pavingTrimMat, false);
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

  private buildHabitatArchitecture(spec: MenagerieHabitatSpec): THREE.Group {
    const g = new THREE.Group();
    g.name = `menagerie-habitat-${spec.specimenId}`;
    const [cx, cy, cz] = spec.center;
    const [w, h, d] = spec.size;

    // Base plinth + containment collar
    const baseMat = spec.specimenId === 'cradle-exe' ? this.nurseryIvoryMat : this.darkSlateMat;
    this.box(g, `${spec.specimenId}-plinth`, [w, 0.42, d], [cx, cy + 0.21, cz], baseMat);

    // Corner structural bronze/metal piers + perimeter glass containment barriers
    const halfX = w / 2 - 0.25;
    const halfZ = d / 2 - 0.25;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * halfX;
        const pz = cz + sz * halfZ;
        const pillarW = spec.specimenId === 'skymourn' ? 0.55 : 0.34;
        this.box(g, `${spec.specimenId}-pier-${sx}-${sz}`, [pillarW, h, pillarW], [px, cy + h / 2, pz], this.bronzeMat);
      }
    }

    // Perimeter containment glass (clear viewing panes on all 4 sides)
    const glassH = Math.min(h - 0.6, spec.specimenId === 'magma-pleuron' ? 2.4 : h * 0.72);
    const glassY = cy + 0.42 + glassH / 2;
    this.box(g, `${spec.specimenId}-glass-n`, [w - 0.5, glassH, 0.06], [cx, glassY, cz - halfZ], this.glassMat, false);
    this.box(g, `${spec.specimenId}-glass-s`, [w - 0.5, glassH, 0.06], [cx, glassY, cz + halfZ], this.glassMat, false);
    this.box(g, `${spec.specimenId}-glass-w`, [0.06, glassH, d - 0.5], [cx - halfX, glassY, cz], this.glassMat, false);
    this.box(g, `${spec.specimenId}-glass-e`, [0.06, glassH, d - 0.5], [cx + halfX, glassY, cz], this.glassMat, false);

    // Habitat-specific architectural crown / identity elements
    if (spec.specimenId === 'feralseed') {
      const ring = new THREE.Mesh(this.scope.track(new THREE.TorusGeometry(w * 0.38, 0.16, 8, 28)), this.bronzeMat);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, cy + h - 0.35, cz);
      g.add(ring);
    } else if (spec.specimenId === 'magma-pleuron') {
      this.box(g, 'tectonic-rim', [w + 0.3, 0.22, d + 0.3], [cx, cy + 0.52, cz], this.pavingTrimMat);
    } else if (spec.specimenId === 'foldhowl') {
      // Staggered contradictory open portal frames inside the kennel (never occlude East/West sightlines)
      for (let i = 0; i < 3; i++) {
        const rx = cx + (i - 1) * 1.9;
        const rz = cz + (i === 1 ? 0.35 : -0.25);
        const halfFrameD = d * 0.36;
        const topBeam = this.box(g, `kennel-rib-top-${i}`, [0.18, 0.18, d * 0.76], [rx, cy + h * 0.74, rz], this.bronzeMat, false);
        const postN = this.box(g, `kennel-rib-n-${i}`, [0.18, h * 0.72, 0.18], [rx, cy + h * 0.38, rz - halfFrameD], this.bronzeMat, false);
        const postS = this.box(g, `kennel-rib-s-${i}`, [0.18, h * 0.72, 0.18], [rx, cy + h * 0.38, rz + halfFrameD], this.bronzeMat, false);
        const yaw = (i - 1) * 0.14;
        topBeam.rotation.y = yaw;
        postN.rotation.y = yaw;
        postS.rotation.y = yaw;
      }
    } else if (spec.specimenId === 'lyriboris') {
      // Curved acoustic bronze canopy ribs
      for (let i = -2; i <= 2; i++) {
        this.box(g, `acoustic-rib-${i}`, [0.22, 0.24, d], [cx + i * 2.4, cy + h, cz], this.bronzeMat);
      }
    } else if (spec.specimenId === 'gridsaint') {
      // Stacked open perimeter pylon crossbars
      for (const tierY of [cy + h * 0.45, cy + h * 0.78, cy + h]) {
        this.box(g, `gridsaint-tier-n-${tierY}`, [w, 0.22, 0.32], [cx, tierY, cz - halfZ], this.bronzeMat);
        this.box(g, `gridsaint-tier-s-${tierY}`, [w, 0.22, 0.32], [cx, tierY, cz + halfZ], this.bronzeMat);
        this.box(g, `gridsaint-tier-w-${tierY}`, [0.32, 0.22, d], [cx - halfX, tierY, cz], this.bronzeMat);
        this.box(g, `gridsaint-tier-e-${tierY}`, [0.32, 0.22, d], [cx + halfX, tierY, cz], this.bronzeMat);
      }
    } else if (spec.specimenId === 'cradle-exe') {
      // Immaculate institutional nursery open perimeter cornice
      this.box(g, 'nursery-cornice-n', [w + 0.2, 0.42, 0.48], [cx, cy + h, cz - halfZ], this.nurseryIvoryMat);
      this.box(g, 'nursery-cornice-s', [w + 0.2, 0.42, 0.48], [cx, cy + h, cz + halfZ], this.nurseryIvoryMat);
      this.box(g, 'nursery-cornice-w', [0.48, 0.42, d + 0.2], [cx - halfX, cy + h, cz], this.nurseryIvoryMat);
      this.box(g, 'nursery-cornice-e', [0.48, 0.42, d + 0.2], [cx + halfX, cy + h, cz], this.nurseryIvoryMat);
    } else if (spec.specimenId === 'skymourn') {
      // Monumental octagonal sky-frame ribs framing the weeping bone-white mask
      const crown = new THREE.Mesh(this.scope.track(new THREE.TorusGeometry(w * 0.44, 0.28, 8, 8)), this.bronzeMat);
      crown.rotation.x = Math.PI * 0.5;
      crown.position.set(cx, cy + h, cz);
      g.add(crown);
    }

    // Solid enclosure collider (keeps visitors safely outside glass barriers)
    this.addDynamicWall(
      `menagerie-enclosure-${spec.specimenId}`,
      [cx, cy + h / 2, cz],
      [w / 2, h / 2, d / 2],
    );

    return g;
  }

  private buildAllHabitats(): void {
    for (const spec of MENAGERIE_HABITATS) {
      const rec = MENAGERIE_BY_ID.get(spec.specimenId)!;
      const habitatGroup = this.buildHabitatArchitecture(spec);
      this.root.add(habitatGroup);

      // Mount specimen controller
      const controller = createController(spec.specimenId);
      controller.root.position.set(spec.center[0], spec.center[1] + spec.modelOffsetY, spec.center[2]);
      controller.root.scale.setScalar(spec.modelScale);
      controller.root.rotation.y = spec.facingYaw;
      this.root.add(controller.root);
      this.scope.track(controller);

      // Physical enrichment apparatus pedestal
      const [ax, ay, az] = spec.apparatusPos;
      const appGroup = new THREE.Group();
      appGroup.name = `menagerie-apparatus-${spec.specimenId}`;
      this.box(appGroup, `${spec.specimenId}-pedestal`, [0.72, 1.05, 0.72], [ax, ay + 0.525, az], this.bronzeMat);
      const knob = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 12)), this.brassMat);
      knob.position.set(ax, ay + 1.15, az);
      knob.name = `${spec.specimenId}-apparatus-knob`;
      const beaconMat = this.scope.track(new THREE.MeshStandardMaterial({
        color: 0x6ce2ff,
        emissive: 0x26a8cc,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      }));
      const beacon = new THREE.Mesh(this.scope.track(new THREE.BoxGeometry(0.38, 0.08, 0.14)), beaconMat);
      beacon.position.set(ax, ay + 1.09, az + 0.24);
      appGroup.add(knob, beacon);
      this.root.add(appGroup);
      this.addDynamicWall(`menagerie-apparatus-col-${spec.specimenId}`, [ax, ay + 0.6, az], [0.42, 0.6, 0.42]);

      // Physical two-layer bronze interpretive plaque
      const [px, py, pz] = spec.plaquePos;
      const plaqueGroup = new THREE.Group();
      plaqueGroup.name = `menagerie-plaque-${spec.specimenId}`;
      const plaqueStand = this.box(plaqueGroup, `${spec.specimenId}-plaque-stand`, [0.95, 1.15, 0.18], [px, py + 0.575, pz], this.bronzeMat);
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
      plaqueFace.position.set(px, py + 0.9, pz + 0.1);
      plaqueGroup.add(plaqueFace);
      this.root.add(plaqueGroup);
      this.addDynamicWall(`menagerie-plaque-col-${spec.specimenId}`, [px, py + 0.6, pz], [0.5, 0.6, 0.16]);

      const runtime: HabitatRuntime = {
        spec,
        controller,
        apparatusKnob: knob,
        statusBeaconMat: beaconMat,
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
        knobAngle: 0,
      };
      this.habitats.set(spec.specimenId, runtime);

      this.unregisterFns.push(
        this.app.interaction.register(`menagerie-enrich:${spec.specimenId}`, {
          object: appGroup,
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

  private flushInstancedSupports(): void {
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
  }

  triggerEnrichment(id: MenagerieSpecimenId, input?: EnrichmentInput): EnrichmentOutcome | null {
    const rt = this.habitats.get(id);
    if (!rt) return null;
    this.interactionStep += 1;
    rt.knobAngle += 0.9;
    rt.apparatusKnob.rotation.y = rt.knobAngle;
    const outcome = rt.controller.triggerEnrichment(input ?? defaultEnrichmentInput(id, this.interactionStep));
    rt.statusBeaconMat.emissive.setHex(
      outcome.decision === 'refused' ? 0xe05848 : outcome.decision === 'responded' ? 0x5eead4 : 0x8ea4b5,
    );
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
    this.elapsed += Math.min(dt, 0.1);
    const camPos = this.app.camera.position;
    const tier = this.qualityTier();
    const reduced = this.app.preferences.reducedMotion;

    // Restrained day/night architectural emissive balance (no neon light show)
    const nightBias = this.app.sky.horizon.r < 0.25 ? 1.0 : 0.45;
    this.accentGlowMat.emissiveIntensity = 0.42 + nightBias * 0.45;

    for (const rt of this.habitats.values()) {
      const dx = camPos.x - rt.spec.center[0];
      const dy = camPos.y - (rt.spec.center[1] + rt.spec.modelOffsetY);
      const dz = camPos.z - rt.spec.center[2];
      const dist = Math.hypot(dx, dy, dz);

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
