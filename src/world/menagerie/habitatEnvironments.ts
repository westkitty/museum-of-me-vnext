import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { MenagerieHabitatSpec } from './menagerieLayout';
import {
  createAcousticResonanceTexture,
  createBasaltVolcanicTexture,
  createCountergardenSoilTexture,
  createGlacialBasinTexture,
  createGlacialPoolMaterial,
  createImpossibleGridTexture,
  createMagmaTroughMaterial,
  createNurseryFloorTexture,
  createSubstationGrateTexture,
} from './menagerieTextures';
import type { CradleExeSpecimen } from './specimens/CradleExeSpecimen';
import type { FeralseedSpecimen } from './specimens/FeralseedSpecimen';
import type { FoldhowlSpecimen } from './specimens/FoldhowlSpecimen';
import type { GridsaintSpecimen } from './specimens/GridsaintSpecimen';
import type { MagmaPleuronSpecimen } from './specimens/MagmaPleuronSpecimen';
import type {
  EnrichmentOutcome,
  MenagerieSpecimenController,
  MenagerieSpecimenId,
} from './types';

export interface SpecimenThemeColors {
  readonly primary: number;
  readonly secondary: number;
}

/** Unique signature color scheme per Drakken exhibit, shared across enclosure trims, promenade grid conduits, and planet balloons. */
export const SPECIMEN_THEME_PALETTE: Readonly<Record<MenagerieSpecimenId, SpecimenThemeColors>> = {
  feralseed: { primary: 0x74e86a, secondary: 0xb452f0 },
  'magma-pleuron': { primary: 0xff6a1a, secondary: 0xffb438 },
  foldhowl: { primary: 0x3ee8ff, secondary: 0xe848a8 },
  lyriboris: { primary: 0x3ae0d8, secondary: 0x9af4f8 },
  gridsaint: { primary: 0x3aa8ff, secondary: 0x9ce2ff },
  'cradle-exe': { primary: 0xb88cff, secondary: 0xffe2b0 },
  skymourn: { primary: 0x64d2ff, secondary: 0xff6e3a },
};

export type BatchPoolKind =
  | 'bronze'
  | 'darkSteel'
  | 'brass'
  | 'slate'
  | 'basalt'
  | 'concrete'
  | 'ivory'
  | 'paving'
  | 'glass'
  | 'railGlass';

interface BatchTransform {
  readonly pos: readonly [number, number, number];
  readonly size: readonly [number, number, number];
  readonly rot?: readonly [number, number, number];
  readonly color?: number;
}

/**
 * Collects static architectural boxes & glass panes into shared InstancedMesh pools
 * so rich confining architecture across 7 habitats stays well under draw-call budgets.
 */
export class HabitatBatchBuilder {
  private readonly pools = new Map<BatchPoolKind, BatchTransform[]>();
  private readonly cylTransforms: BatchTransform[] = [];
  private readonly scratch = new THREE.Object3D();

  addBox(
    kind: BatchPoolKind,
    pos: readonly [number, number, number],
    size: readonly [number, number, number],
    rot?: readonly [number, number, number],
    color?: number,
  ): void {
    let list = this.pools.get(kind);
    if (!list) {
      list = [];
      this.pools.set(kind, list);
    }
    list.push({ pos, size, rot, color });
  }

  addCyl(
    pos: readonly [number, number, number],
    radius: number,
    height: number,
    rot?: readonly [number, number, number],
    color?: number,
  ): void {
    this.cylTransforms.push({ pos, size: [radius, height, radius], rot, color });
  }

  /** Helper to add a beam/strut between two 3D points into a box pool. */
  addBeam(
    kind: BatchPoolKind,
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    thickness: number,
    depth = thickness,
    color?: number,
  ): void {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const dz = b[2] - a[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 0.02) return;
    const mid: [number, number, number] = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5];
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const euler = new THREE.Euler().setFromQuaternion(quat);
    this.addBox(kind, mid, [thickness, len, depth], [euler.x, euler.y, euler.z], color);
  }

  flush(
    root: THREE.Group,
    scope: ResourceScope,
    materials: Record<BatchPoolKind, THREE.Material>,
  ): void {
    const boxGeo = scope.track(new THREE.BoxGeometry(1, 1, 1));
    for (const [kind, items] of this.pools.entries()) {
      if (items.length === 0) continue;
      const inst = new THREE.InstancedMesh(boxGeo, materials[kind], items.length);
      inst.name = `menagerie-batch-${kind}`;
      const isGlass = kind === 'glass' || kind === 'railGlass';
      inst.castShadow = !isGlass;
      inst.receiveShadow = !isGlass;
      const col = new THREE.Color();
      let hasColor = false;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        this.scratch.position.set(it.pos[0], it.pos[1], it.pos[2]);
        if (it.rot) {
          this.scratch.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
        } else {
          this.scratch.rotation.set(0, 0, 0);
        }
        this.scratch.scale.set(it.size[0], it.size[1], it.size[2]);
        this.scratch.updateMatrix();
        inst.setMatrixAt(i, this.scratch.matrix);
        if (it.color !== undefined) {
          col.setHex(it.color);
          inst.setColorAt(i, col);
          hasColor = true;
        } else if (hasColor) {
          col.setHex(0xffffff);
          inst.setColorAt(i, col);
        }
      }
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.computeBoundingSphere();
      root.add(inst);
    }

    if (this.cylTransforms.length > 0) {
      const cylGeo = scope.track(new THREE.CylinderGeometry(1, 1, 1, 12));
      const cylInst = new THREE.InstancedMesh(cylGeo, materials.bronze, this.cylTransforms.length);
      cylInst.name = 'menagerie-batch-cylinders';
      cylInst.castShadow = true;
      cylInst.receiveShadow = true;
      const col = new THREE.Color();
      let hasColor = false;
      for (let i = 0; i < this.cylTransforms.length; i++) {
        const it = this.cylTransforms[i];
        this.scratch.position.set(it.pos[0], it.pos[1], it.pos[2]);
        if (it.rot) {
          this.scratch.rotation.set(it.rot[0], it.rot[1], it.rot[2]);
        } else {
          this.scratch.rotation.set(0, 0, 0);
        }
        this.scratch.scale.set(it.size[0], it.size[1], it.size[2]);
        this.scratch.updateMatrix();
        cylInst.setMatrixAt(i, this.scratch.matrix);
        if (it.color !== undefined) {
          col.setHex(it.color);
          cylInst.setColorAt(i, col);
          hasColor = true;
        } else if (hasColor) {
          col.setHex(0xffffff);
          cylInst.setColorAt(i, col);
        }
      }
      cylInst.instanceMatrix.needsUpdate = true;
      if (cylInst.instanceColor) cylInst.instanceColor.needsUpdate = true;
      cylInst.computeBoundingSphere();
      root.add(cylInst);
    }
  }
}

export interface ThemedHabitatEnvHandle {
  update(
    elapsed: number,
    dt: number,
    reducedMotion: boolean,
    observerAzimuth?: number,
    controller?: MenagerieSpecimenController,
  ): void;
  onEnrichment(outcome: EnrichmentOutcome, controller?: MenagerieSpecimenController): void;
}

export interface BespokeApparatusHandle {
  readonly group: THREE.Group;
  trigger(decision: EnrichmentOutcome['decision']): void;
  update(dt: number, elapsed: number, reducedMotion: boolean): void;
}

/**
 * Builds the confining museum containment frame + bespoke themed interior stage,
 * signature Drakken color trim, and causally reactive interior effects for one habitat.
 */
export function buildThemedHabitatEnvironment(
  spec: MenagerieHabitatSpec,
  parent: THREE.Group,
  batch: HabitatBatchBuilder,
  scope: ResourceScope,
  mats: {
    bronze: THREE.MeshStandardMaterial;
    brass: THREE.MeshStandardMaterial;
    darkSteel: THREE.MeshStandardMaterial;
    nurseryIvory: THREE.MeshStandardMaterial;
    mossMat: THREE.MeshStandardMaterial;
  },
): ThemedHabitatEnvHandle {
  const [cx, cy, cz] = spec.center;
  const [w, h, d] = spec.size;
  const halfX = w / 2 - 0.24;
  const halfZ = d / 2 - 0.24;
  const id = spec.specimenId;
  const theme = SPECIMEN_THEME_PALETTE[id];

  // 1. Confining Base Plinth & Lower Bulkhead Coaming Wall (all 4 sides)
  const plinthKind: BatchPoolKind = id === 'cradle-exe' ? 'ivory' : id === 'magma-pleuron' ? 'basalt' : 'slate';
  batch.addBox(plinthKind, [cx, cy + 0.21, cz], [w, 0.42, d]);

  const coamingH = id === 'magma-pleuron' ? 0.56 : id === 'cradle-exe' ? 0.72 : 0.48;
  const coamingY = cy + 0.42 + coamingH / 2;
  const coamingKind: BatchPoolKind = id === 'cradle-exe' ? 'ivory' : 'darkSteel';
  batch.addBox(coamingKind, [cx, coamingY, cz - halfZ], [w - 0.1, coamingH, 0.24]);
  batch.addBox(coamingKind, [cx, coamingY, cz + halfZ], [w - 0.1, coamingH, 0.24]);
  batch.addBox(coamingKind, [cx - halfX, coamingY, cz], [0.24, coamingH, d - 0.1]);
  batch.addBox(coamingKind, [cx + halfX, coamingY, cz], [0.24, coamingH, d - 0.1]);

  // Bronze cap rail atop coaming
  const capY = cy + 0.42 + coamingH + 0.04;
  batch.addBox('bronze', [cx, capY, cz - halfZ], [w, 0.08, 0.30]);
  batch.addBox('bronze', [cx, capY, cz + halfZ], [w, 0.08, 0.30]);
  batch.addBox('bronze', [cx - halfX, capY, cz], [0.30, 0.08, d]);
  batch.addBox('bronze', [cx + halfX, capY, cz], [0.30, 0.08, d]);

  const dummy = new THREE.Object3D();

  // Signature per-Drakken glowing architectural collar band on the plinth (batched into 1 InstancedMesh)
  const trimMat = scope.track(new THREE.MeshStandardMaterial({
    color: theme.primary,
    emissive: theme.primary,
    emissiveIntensity: 0.72,
    roughness: 0.3,
  }));
  const collarStripGeo = scope.track(new THREE.BoxGeometry(1, 0.045, 1));
  const collarInst = new THREE.InstancedMesh(collarStripGeo, trimMat, 4);
  collarInst.name = `${id}-collar-strips`;
  const collarSpecs: Array<[number, number, number, number, number]> = [
    [cx, cy + 0.43, cz - halfZ - 0.13, w + 0.08, 0.06],
    [cx, cy + 0.43, cz + halfZ + 0.13, w + 0.08, 0.06],
    [cx - halfX - 0.13, cy + 0.43, cz, 0.06, d + 0.08],
    [cx + halfX + 0.13, cy + 0.43, cz, 0.06, d + 0.08],
  ];
  for (let i = 0; i < 4; i++) {
    const [px, py, pz, sx, sz] = collarSpecs[i];
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(sx, 1, sz);
    dummy.updateMatrix();
    collarInst.setMatrixAt(i, dummy.matrix);
  }
  collarInst.instanceMatrix.needsUpdate = true;
  collarInst.computeBoundingSphere();
  parent.add(collarInst);

  // 2. Heavy Corner Containment Piers + Mid-Height Compression Collar + Connected Eaves Ring
  const pierW = id === 'skymourn' ? 0.72 : 0.38;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = cx + sx * halfX;
      const pz = cz + sz * halfZ;
      batch.addBox('bronze', [px, cy + h / 2, pz], [pierW, h, pierW]);
      batch.addBox('darkSteel', [px, cy + 0.72, pz], [pierW + 0.18, 0.6, pierW + 0.18]);
    }
  }

  // Connected upper eaves frame on every habitat
  const eavesY = cy + h - 0.14;
  batch.addBox('bronze', [cx, eavesY, cz - halfZ], [w, 0.26, 0.34]);
  batch.addBox('bronze', [cx, eavesY, cz + halfZ], [w, 0.26, 0.34]);
  batch.addBox('bronze', [cx - halfX, eavesY, cz], [0.34, 0.26, d]);
  batch.addBox('bronze', [cx + halfX, eavesY, cz], [0.34, 0.26, d]);

  // Intermediate vertical steel containment mullions
  const mullionH = h - 0.42 - coamingH - 0.26;
  const mullionY = cy + 0.42 + coamingH + mullionH / 2;
  const mullionOffsets = id === 'skymourn' ? [-0.26, 0, 0.26] : [-0.34, 0.34];
  for (const sx of mullionOffsets) {
    batch.addBox('darkSteel', [cx + sx * w, mullionY, cz - halfZ], [0.11, mullionH, 0.13]);
    batch.addBox('darkSteel', [cx + sx * w, mullionY, cz + halfZ], [0.11, mullionH, 0.13]);
  }
  for (const sz of [-0.34, 0.34]) {
    batch.addBox('darkSteel', [cx - halfX, mullionY, cz + sz * d], [0.13, mullionH, 0.11]);
    batch.addBox('darkSteel', [cx + halfX, mullionY, cz + sz * d], [0.13, mullionH, 0.11]);
  }

  if (h >= 6.5) {
    const midY = cy + h * 0.52;
    batch.addBox('darkSteel', [cx, midY, cz - halfZ], [w, 0.16, 0.22]);
    batch.addBox('darkSteel', [cx, midY, cz + halfZ], [w, 0.16, 0.22]);
    batch.addBox('darkSteel', [cx - halfX, midY, cz], [0.22, 0.16, d]);
    batch.addBox('darkSteel', [cx + halfX, midY, cz], [0.22, 0.16, d]);
  }

  // 3. Crisp Museum Glazing (batched)
  const glassBottom = cy + 0.42 + coamingH + 0.08;
  const glassTop = eavesY - 0.14;
  const glassH = Math.max(1.2, glassTop - glassBottom);
  const glassY = glassBottom + glassH / 2;
  batch.addBox('glass', [cx, glassY, cz - halfZ], [w - 0.48, glassH, 0.05]);
  batch.addBox('glass', [cx, glassY, cz + halfZ], [w - 0.48, glassH, 0.05]);
  batch.addBox('glass', [cx - halfX, glassY, cz], [0.05, glassH, d - 0.48]);
  batch.addBox('glass', [cx + halfX, glassY, cz], [0.05, glassH, d - 0.48]);

  const addTexturedSlab = (
    name: string,
    sx: number,
    sy: number,
    sz: number,
    px: number,
    py: number,
    pz: number,
    tex: THREE.DataTexture,
    roughness = 0.78,
    metalness = 0.14,
  ) => {
    const mat = scope.track(new THREE.MeshStandardMaterial({ map: tex, roughness, metalness }));
    const mesh = new THREE.Mesh(scope.track(new THREE.BoxGeometry(sx, sy, sz)), mat);
    mesh.name = name;
    mesh.position.set(px, py, pz);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  let accentMat: THREE.MeshStandardMaterial | null = null;
  let magmaMat: THREE.ShaderMaterial | null = null;
  let glacialPoolMat: THREE.ShaderMaterial | null = null;
  let enrichmentBoost = 0;

  // Interactive per-specimen handle hooks
  const magmaStrataPillars: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
  const lyriborisWaves: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; phase: number }[] = [];
  const lyriborisRibGlows: THREE.Mesh[] = [];
  let feralseedBeamMat: THREE.MeshStandardMaterial | null = null;
  let feralseedPodsInst: THREE.InstancedMesh | null = null;
  let foldhowlStepsInst: THREE.InstancedMesh | null = null;
  const foldhowlInteractiveProps: { mesh: THREE.Object3D; baseX: number; baseY: number; baseZ: number; baseRotY: number; role: number }[] = [];
  const gridsaintDistrictSpokes: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial }[] = [];
  const cradleShelterArches: THREE.Mesh[] = [];
  let cradleShelterMat: THREE.MeshStandardMaterial | null = null;
  let skymournCairnMat: THREE.MeshStandardMaterial | null = null;
  let skymournThermalRing: THREE.Mesh | null = null;

  // 4. Specimen-Specific Interior Worlds + Real Interactive Enclosure Effects
  if (id === 'magma-pleuron') {
    addTexturedSlab('tectonic-caldera-floor', w - 0.7, 0.24, d - 0.7, cx, cy + 0.54, cz, createBasaltVolcanicTexture(scope), 0.9, 0.12);
    batch.addBox('basalt', [cx, cy + 0.80, cz], [7.4, 0.30, 7.4]);
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rad = 4.15 + (i % 2) * 0.45;
      const bh = 0.45 + (i % 3) * 0.22;
      batch.addBox('basalt', [cx + Math.cos(a) * rad, cy + 0.66 + bh * 0.5, cz + Math.sin(a) * rad], [1.15, bh, 0.95], [0, a * 0.7, 0]);
    }

    magmaMat = createMagmaTroughMaterial(scope);
    const troughGeo = scope.track(new THREE.PlaneGeometry(0.46, 4.3));
    for (let i = 0; i < 5; i++) {
      const a = ((i - 2) / 5) * Math.PI * 1.1;
      const trough = new THREE.Mesh(troughGeo, magmaMat);
      trough.rotation.x = -Math.PI * 0.5;
      trough.rotation.z = -a + Math.PI * 0.5;
      trough.position.set(cx + Math.cos(a) * 2.55, cy + 0.97, cz + Math.sin(a) * 2.55);
      parent.add(trough);
    }

    // 5 Interactive basalt strata columns rising & glowing molten orange per active channel!
    const colGeo = scope.track(new THREE.CylinderGeometry(0.32, 0.44, 1.0, 6));
    for (let i = 0; i < 5; i++) {
      const a = ((i - 2) / 5) * Math.PI * 1.1;
      const colMat = scope.track(new THREE.MeshStandardMaterial({
        color: 0x261c1a,
        emissive: 0xff5a12,
        emissiveIntensity: 0.25,
        roughness: 0.75,
      }));
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(cx + Math.cos(a) * 3.85, cy + 0.95, cz + Math.sin(a) * 3.85);
      parent.add(col);
      magmaStrataPillars.push({ mesh: col, mat: colMat });
    }

    const [ax, ay, az] = spec.apparatusPos;
    batch.addBeam('bronze', [ax - 0.35, ay + 0.58, az], [cx + halfX, cy + 0.66, az], 0.14, 0.14);
    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xe64a12,
      emissiveIntensity: 0.95,
      roughness: 0.35,
    }));
    const conduitSight = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.95, 0.08, 0.08)), accentMat);
    conduitSight.position.set((ax + cx + halfX) * 0.5, ay + 0.66, az);
    parent.add(conduitSight);

    for (let i = -3; i <= 3; i++) {
      batch.addBox('darkSteel', [cx + i * 1.45, cy + h - 0.24, cz], [0.22, 0.34, d - 0.3]);
    }
  } else if (id === 'lyriboris') {
    addTexturedSlab('lyriboris-soundboard', w - 0.9, 0.28, d - 0.9, cx, cy + 0.56, cz, createAcousticResonanceTexture(scope), 0.58, 0.28);

    for (const r of [2.1, 3.85]) {
      const ring = new THREE.Mesh(scope.track(new THREE.TorusGeometry(r, 0.055, 8, 36)), mats.brass);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.set(cx, cy + 0.72, cz);
      parent.add(ring);
    }

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x62e6e0,
      emissive: 0x20b8c8,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    }));
    const innerRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(1.15, 0.04, 8, 28)), accentMat);
    innerRing.rotation.x = Math.PI * 0.5;
    innerRing.position.set(cx, cy + 0.72, cz);
    parent.add(innerRing);

    // 3 Expanding concentric harmonic shockwave rings across the Chladni floor
    const waveGeo = scope.track(new THREE.TorusGeometry(1.0, 0.035, 8, 36));
    for (let i = 0; i < 3; i++) {
      const wMat = scope.track(new THREE.MeshStandardMaterial({
        color: 0x8ef7f0,
        emissive: 0x2de0d4,
        emissiveIntensity: 0.9,
        transparent: true,
        opacity: 0.0,
      }));
      const wave = new THREE.Mesh(waveGeo, wMat);
      wave.rotation.x = Math.PI * 0.5;
      wave.position.set(cx, cy + 0.74, cz);
      parent.add(wave);
      lyriborisWaves.push({ mesh: wave, mat: wMat, phase: i / 3 });
    }

    // 7 Vaulted overhead acoustic baffle ribs + sequential glowing strips
    const ribGlowGeo = scope.track(new THREE.BoxGeometry(0.10, 0.06, d * 0.7));
    for (let i = -3; i <= 3; i++) {
      const rx = cx + i * 1.9;
      batch.addBox('bronze', [rx, cy + h - 0.18, cz], [0.24, 0.28, d - 0.3]);
      batch.addBox('darkSteel', [rx, cy + h - 0.42, cz], [0.12, 0.22, d * 0.74]);
      const rg = new THREE.Mesh(ribGlowGeo, accentMat);
      rg.position.set(rx, cy + h - 0.55, cz);
      parent.add(rg);
      lyriborisRibGlows.push(rg);
      for (const side of [-1, 1]) {
        batch.addCyl([rx, cy + h - 0.85, cz + side * (d * 0.36)], 0.045, 0.75);
      }
    }

    for (let i = -3; i <= 3; i++) {
      batch.addBox('bronze', [cx + halfX - 0.32, cy + 2.6, cz + i * 1.35], [0.16, 3.4, 0.55], [0, i * 0.08, 0]);
    }
  } else if (id === 'feralseed') {
    addTexturedSlab('countergarden-floor', w - 0.7, 0.16, d - 0.7, cx, cy + 0.50, cz, createCountergardenSoilTexture(scope), 0.92, 0.05);

    const outerRim = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(4.2, 4.4, 0.24, 24)), mats.mossMat);
    outerRim.position.set(cx, cy + 0.68, cz);
    parent.add(outerRim);
    batch.addCyl([cx, cy + 0.78, cz], 2.55, 0.32, undefined, 0x2a2026);

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0xd068ff,
      emissive: 0x8a24c4,
      emissiveIntensity: 0.7,
      roughness: 0.35,
    }));
    feralseedBeamMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x88f478,
      emissive: 0x6ce858,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.0,
    }));
    const tipInst = new THREE.InstancedMesh(scope.track(new THREE.SphereGeometry(0.075, 8, 6)), accentMat, 8);
    tipInst.name = 'feralseed-nozzle-tips';
    const beamGeo = scope.track(new THREE.CylinderGeometry(0.025, 0.06, 1.5, 6));
    const beamInst = new THREE.InstancedMesh(beamGeo, feralseedBeamMat, 8);
    beamInst.name = 'feralseed-spore-beams';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const nx = cx + Math.cos(a) * 3.1;
      const nz = cz + Math.sin(a) * 3.1;
      batch.addCyl([nx, cy + 0.95, nz], 0.06, 0.55);
      dummy.position.set(nx, cy + 1.24, nz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      tipInst.setMatrixAt(i, dummy.matrix);

      // Interactive spore-mist spray beam firing inward when sample is introduced
      dummy.position.set(cx + Math.cos(a) * 2.4, cy + 1.38, cz + Math.sin(a) * 2.4);
      dummy.lookAt(cx, cy + 1.65, cz);
      dummy.rotateX(Math.PI * 0.5);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      beamInst.setMatrixAt(i, dummy.matrix);
    }
    tipInst.instanceMatrix.needsUpdate = true;
    tipInst.computeBoundingSphere();
    beamInst.instanceMatrix.needsUpdate = true;
    beamInst.computeBoundingSphere();
    parent.add(tipInst, beamInst);

    // 12 Interactive Countergarden alien flora pods blooming around the outer moss ring
    const podMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x90f07a,
      emissive: 0x3c9e44,
      emissiveIntensity: 0.45,
      roughness: 0.5,
    }));
    feralseedPodsInst = new THREE.InstancedMesh(scope.track(new THREE.OctahedronGeometry(0.24, 1)), podMat, 12);
    feralseedPodsInst.name = 'feralseed-habitat-pods';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      dummy.position.set(cx + Math.cos(a) * 3.65, cy + 0.92, cz + Math.sin(a) * 3.65);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, 1.3, 1);
      dummy.updateMatrix();
      feralseedPodsInst.setMatrixAt(i, dummy.matrix);
    }
    feralseedPodsInst.instanceMatrix.needsUpdate = true;
    parent.add(feralseedPodsInst);

    const oculusR = w * 0.32;
    const oculusRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(oculusR, 0.18, 8, 28)), mats.bronze);
    oculusRing.rotation.x = Math.PI * 0.5;
    oculusRing.position.set(cx, cy + h - 0.14, cz);
    const outerCageRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(w * 0.44, 0.10, 8, 32)), mats.darkSteel);
    outerCageRing.rotation.x = Math.PI * 0.5;
    outerCageRing.position.set(cx, cy + h - 0.42, cz);
    parent.add(oculusRing, outerCageRing);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const start: [number, number, number] = [cx + sx * halfX, cy + h - 0.2, cz + sz * halfZ];
        const ang = Math.atan2(sz, sx);
        const end: [number, number, number] = [cx + Math.cos(ang) * oculusR, cy + h - 0.14, cz + Math.sin(ang) * oculusR];
        batch.addBeam('bronze', start, end, 0.18, 0.18);
      }
    }

    const [ax, ay, az] = spec.apparatusPos;
    batch.addBeam('bronze', [ax - 0.34, ay + 0.62, az], [cx + halfX, cy + 0.72, az], 0.11, 0.11);
  } else if (id === 'foldhowl') {
    addTexturedSlab('foldhowl-dais-base', w - 0.7, 0.24, d - 0.7, cx, cy + 0.54, cz, createImpossibleGridTexture(scope), 0.75, 0.12);
    addTexturedSlab('foldhowl-dais-top', 6.8, 0.41, 6.2, cx, cy + 0.865, cz, createImpossibleGridTexture(scope), 0.72, 0.15);

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x4ae8ff,
      emissive: 0x1bb8d8,
      emissiveIntensity: 0.82,
      roughness: 0.28,
    }));

    // Interactive cantilevered Escher staircases & doorways that reconfigure when twist toy turns (steps batched into 1 InstancedMesh)
    const stepGeo = scope.track(new THREE.BoxGeometry(1.15, 0.16, 0.46));
    foldhowlStepsInst = new THREE.InstancedMesh(stepGeo, mats.darkSteel, 13);
    foldhowlStepsInst.name = 'foldhowl-escher-steps';
    for (let s = 0; s < 7; s++) {
      dummy.position.set(cx + 2.95, cy + 0.82 + s * 0.34, cz + 3.55 - s * 0.42);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      foldhowlStepsInst.setMatrixAt(s, dummy.matrix);
    }
    for (let s = 0; s < 6; s++) {
      dummy.position.set(cx - 3.05 + s * 0.44, cy + h - 0.65 - s * 0.26, cz - 3.35);
      dummy.rotation.set(0, Math.PI * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      foldhowlStepsInst.setMatrixAt(7 + s, dummy.matrix);
    }
    foldhowlStepsInst.instanceMatrix.needsUpdate = true;
    foldhowlStepsInst.computeBoundingSphere();
    parent.add(foldhowlStepsInst);

    const postGeo = scope.track(new THREE.BoxGeometry(0.22, 2.9, 0.28));
    const lintelGeo = scope.track(new THREE.BoxGeometry(1.35, 0.24, 0.30));
    const voidGeo = scope.track(new THREE.BoxGeometry(0.86, 2.65, 0.06));
    for (const [dx, dz, yaw] of [
      [3.05, -3.15, 0.35],
      [-3.05, 3.15, -0.35],
    ] as const) {
      const door = new THREE.Group();
      door.position.set(cx + dx, cy + 2.1, cz + dz);
      door.rotation.y = yaw;
      const pL = new THREE.Mesh(postGeo, mats.darkSteel);
      pL.position.set(-0.55, 0, 0);
      const pR = new THREE.Mesh(postGeo, mats.darkSteel);
      pR.position.set(0.55, 0, 0);
      const top = new THREE.Mesh(lintelGeo, mats.darkSteel);
      top.position.set(0, 1.45, 0);
      const voidStrip = new THREE.Mesh(voidGeo, accentMat);
      door.add(pL, pR, top, voidStrip);
      parent.add(door);
      foldhowlInteractiveProps.push({ mesh: door, baseX: cx + dx, baseY: cy + 2.1, baseZ: cz + dz, baseRotY: yaw, role: 2 });
    }

    const ribGeo = scope.track(new THREE.BoxGeometry(0.22, 0.22, d - 1.2));
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(ribGeo, mats.bronze);
      const bx = cx + i * 1.55;
      const by = cy + h - 0.38;
      rib.position.set(bx, by, cz);
      parent.add(rib);
      foldhowlInteractiveProps.push({ mesh: rib, baseX: bx, baseY: by, baseZ: cz, baseRotY: 0, role: 3 });
    }
  } else if (id === 'gridsaint') {
    addTexturedSlab('gridsaint-substation-floor', w - 0.7, 0.26, d - 0.7, cx, cy + 0.55, cz, createSubstationGrateTexture(scope), 0.65, 0.38);
    batch.addBox('darkSteel', [cx, cy + 1.02, cz], [7.8, 0.68, 7.8]);
    batch.addCyl([cx, cy + 1.62, cz], 3.7, 0.54, undefined, 0x161b22);

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x5cd8ff,
      emissive: 0x1c98d8,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }));

    // 6 Real interactive district power-grid busbar spokes & substation nodes driven by GridsaintSpecimen.getDistributionState()
    const spokeGeo = scope.track(new THREE.BoxGeometry(0.24, 0.08, 4.4));
    const nodeGeo = scope.track(new THREE.CylinderGeometry(0.32, 0.38, 0.75, 8));
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const spMat = scope.track(new THREE.MeshStandardMaterial({
        color: 0x4cd4ff,
        emissive: 0x1b9de0,
        emissiveIntensity: 0.85,
        roughness: 0.25,
      }));
      const spoke = new THREE.Mesh(spokeGeo, spMat);
      spoke.position.set(cx + Math.cos(a) * 2.8, cy + 0.72, cz + Math.sin(a) * 2.8);
      spoke.rotation.y = -a + Math.PI * 0.5;
      const node = new THREE.Mesh(nodeGeo, spMat);
      node.position.set(cx + Math.cos(a) * 4.5, cy + 1.05, cz + Math.sin(a) * 4.5);
      parent.add(spoke, node);
      gridsaintDistrictSpokes.push({ mesh: spoke, mat: spMat });
    }

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = cx + sx * (halfX - 0.85);
        const pz = cz + sz * (halfZ - 0.85);
        batch.addBox('darkSteel', [px, cy + h * 0.5, pz], [0.34, h - 0.5, 0.34]);
        for (const iy of [2.4, 4.8, 7.2, 9.4]) {
          batch.addCyl([px, cy + iy, pz], 0.34, 0.14);
        }
      }
    }
    batch.addBeam('bronze', [cx - halfX, cy + h - 0.2, cz - halfZ], [cx + halfX, cy + h - 0.2, cz + halfZ], 0.20, 0.20);
    batch.addBeam('bronze', [cx - halfX, cy + h - 0.2, cz + halfZ], [cx + halfX, cy + h - 0.2, cz - halfZ], 0.20, 0.20);

    const [ax, ay, az] = spec.apparatusPos;
    batch.addBeam('darkSteel', [ax + 0.34, ay + 0.14, az], [cx - halfX, cy + 0.52, az], 0.12, 0.12);
    const busRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(3.85, 0.045, 8, 32)), accentMat);
    busRing.rotation.x = Math.PI * 0.5;
    busRing.position.set(cx, cy + 1.38, cz);
    parent.add(busRing);
  } else if (id === 'cradle-exe') {
    addTexturedSlab('cradle-nursery-floor', w - 0.7, 0.28, d - 0.7, cx, cy + 0.56, cz, createNurseryFloorTexture(scope), 0.55, 0.06);
    addTexturedSlab('cradle-nursery-dais', 6.4, 0.45, 6.4, cx, cy + 0.925, cz, createNurseryFloorTexture(scope), 0.52, 0.05);

    const railTopY = cy + 2.35;
    batch.addBox('ivory', [cx, railTopY, cz - halfZ + 0.35], [w - 1.2, 0.14, 0.18]);
    batch.addBox('ivory', [cx, railTopY, cz + halfZ - 0.35], [w - 1.2, 0.14, 0.18]);
    batch.addBox('ivory', [cx + halfX - 0.35, railTopY, cz], [0.18, 0.14, d - 1.2]);
    for (let i = -4; i <= 4; i++) {
      const off = i * 1.05;
      batch.addBox('ivory', [cx + off, cy + 1.48, cz - halfZ + 0.35], [0.09, 1.65, 0.09]);
      batch.addBox('ivory', [cx + off, cy + 1.48, cz + halfZ - 0.35], [0.09, 1.65, 0.09]);
      batch.addBox('ivory', [cx + halfX - 0.35, cy + 1.48, cz + off], [0.09, 1.65, 0.09]);
    }

    for (let i = -2; i <= 2; i++) {
      batch.addBox('ivory', [cx + i * 2.1, cy + h - 0.18, cz], [0.28, 0.28, d - 0.4]);
      batch.addBox('ivory', [cx, cy + h - 0.18, cz + i * 2.0], [w - 0.4, 0.28, 0.28]);
    }
    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0xffe4c4,
      emissive: 0xd8a878,
      emissiveIntensity: 0.55,
      roughness: 0.4,
    }));
    const coveRim = new THREE.Mesh(scope.track(new THREE.TorusGeometry(2.9, 0.045, 8, 28)), accentMat);
    coveRim.rotation.x = Math.PI * 0.5;
    coveRim.position.set(cx, cy + 1.16, cz);
    parent.add(coveRim);

    // Interactive manifested shelter arches pulsing inside the nursery per CradleExeSpecimen stage
    cradleShelterMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0xc29eff,
      emissive: 0x8e5ce8,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
    }));
    const archGeo = scope.track(new THREE.TorusGeometry(3.4, 0.07, 8, 24, Math.PI));
    for (let i = 0; i < 3; i++) {
      const arch = new THREE.Mesh(archGeo, cradleShelterMat);
      arch.position.set(cx, cy + 1.15, cz);
      arch.rotation.y = (i / 3) * Math.PI;
      parent.add(arch);
      cradleShelterArches.push(arch);
    }
  } else if (id === 'skymourn') {
    // EXPANDED MONUMENT TO CONTAINED GRIEF (26m wide x 26m tall x 20m deep)
    addTexturedSlab('skymourn-obsidian-plaza', w - 0.7, 0.30, d - 0.7, cx, cy + 0.57, cz, createGlacialBasinTexture(scope), 0.75, 0.22);

    const basinOuter = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(8.6, 9.2, 0.46, 20)), mats.darkSteel);
    basinOuter.position.set(cx, cy + 0.94, cz);
    parent.add(basinOuter);

    glacialPoolMat = createGlacialPoolMaterial(scope);
    const pool = new THREE.Mesh(scope.track(new THREE.CircleGeometry(8.1, 36)), glacialPoolMat);
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(cx, cy + 1.18, cz);
    parent.add(pool);

    // Frost-rimmed basalt cairn monoliths around expanded basin reacting to Thermal Dial
    skymournCairnMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x1b222a,
      emissive: 0x2a88c8,
      emissiveIntensity: 0.35,
      roughness: 0.72,
    }));
    const cairnGeo = scope.track(new THREE.BoxGeometry(1.15, 1.35, 1.15));
    const cairnInst = new THREE.InstancedMesh(cairnGeo, skymournCairnMat, 12);
    cairnInst.name = 'skymourn-cairn-monoliths';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
      const rad = 9.05;
      dummy.position.set(cx + Math.cos(a) * rad, cy + 1.28, cz + Math.sin(a) * rad);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cairnInst.setMatrixAt(i, dummy.matrix);
    }
    cairnInst.instanceMatrix.needsUpdate = true;
    cairnInst.computeBoundingSphere();
    parent.add(cairnInst);

    const oculusR = Math.min(w, d) * 0.42;
    const crown = new THREE.Mesh(scope.track(new THREE.TorusGeometry(oculusR, 0.34, 8, 16)), mats.bronze);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.set(cx, cy + h - 0.14, cz);
    parent.add(crown);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ang = Math.atan2(sz, sx);
        const pierMid: [number, number, number] = [cx + sx * halfX, cy + h * 0.56, cz + sz * halfZ];
        const pierTop: [number, number, number] = [cx + sx * halfX, cy + h - 0.2, cz + sz * halfZ];
        const crownPt: [number, number, number] = [cx + Math.cos(ang) * oculusR, cy + h - 0.14, cz + Math.sin(ang) * oculusR];
        batch.addBeam('bronze', pierMid, crownPt, 0.30, 0.30);
        batch.addBeam('darkSteel', pierTop, crownPt, 0.22, 0.22);
      }
    }

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x72d8ff,
      emissive: 0x2ca2e0,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    }));
    skymournThermalRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(8.25, 0.065, 8, 40)), accentMat);
    skymournThermalRing.rotation.x = Math.PI * 0.5;
    skymournThermalRing.position.set(cx, cy + 1.2, cz);
    parent.add(skymournThermalRing);
  }

  return {
    update(elapsed, dt, reducedMotion, observerAzimuth = 0, controller) {
      enrichmentBoost = Math.max(0, enrichmentBoost - dt * 0.38);
      trimMat.emissiveIntensity = 0.62 + enrichmentBoost * 0.65;

      if (magmaMat) {
        magmaMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
        magmaMat.uniforms.uHeat.value = 0.52 + enrichmentBoost * 0.48;
      }
      if (id === 'magma-pleuron' && magmaStrataPillars.length > 0 && controller) {
        const stratum = (controller as MagmaPleuronSpecimen).getStratumState();
        for (let i = 0; i < magmaStrataPillars.length; i++) {
          const heat = stratum.channelHeat[i] ?? 0.2;
          const crust = stratum.channelCrust[i] ?? 0.2;
          const p = magmaStrataPillars[i];
          const hScale = 0.65 + crust * 1.45;
          p.mesh.scale.set(1, hScale, 1);
          p.mesh.position.y = cy + 0.8 + hScale * 0.5;
          p.mat.emissiveIntensity = 0.15 + heat * 1.65;
        }
      }

      if (id === 'lyriboris') {
        for (let i = 0; i < lyriborisWaves.length; i++) {
          const wv = lyriborisWaves[i];
          if (enrichmentBoost > 0.02 && !reducedMotion) {
            const p = ((elapsed * 0.85 + wv.phase) % 1);
            wv.mesh.scale.setScalar(1.0 + p * 3.8);
            wv.mat.opacity = (1 - p) * Math.min(0.85, enrichmentBoost * 1.2);
          } else {
            wv.mat.opacity = 0;
          }
        }
        for (let i = 0; i < lyriborisRibGlows.length; i++) {
          const pulse = Math.sin(elapsed * 3.6 - i * 0.7) * 0.5 + 0.5;
          lyriborisRibGlows[i].scale.y = 0.8 + pulse * (0.4 + enrichmentBoost * 1.4);
        }
      }

      if (id === 'feralseed') {
        if (feralseedBeamMat) {
          feralseedBeamMat.opacity = enrichmentBoost > 0.05 ? Math.min(0.85, enrichmentBoost * 1.2) : 0.0;
        }
        if (feralseedPodsInst && controller) {
          const mut = (controller as FeralseedSpecimen).getActiveMutation();
          const kindScale = mut.sampleKind === 'orchid' ? 1.45 : mut.sampleKind === 'fern' ? 1.18 : 0.88;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            const pulse = reducedMotion ? 1 : 1 + Math.sin(elapsed * 2.2 + i) * 0.12 * (0.4 + enrichmentBoost);
            dummy.position.set(cx + Math.cos(a) * 3.65, cy + 0.88 + kindScale * 0.16, cz + Math.sin(a) * 3.65);
            dummy.rotation.set(0, a + (reducedMotion ? 0 : elapsed * 0.4), 0);
            dummy.scale.set(kindScale, kindScale * 1.3 * pulse, kindScale);
            dummy.updateMatrix();
            feralseedPodsInst.setMatrixAt(i, dummy.matrix);
          }
          feralseedPodsInst.instanceMatrix.needsUpdate = true;
        }
      }

      if (id === 'foldhowl' && (foldhowlInteractiveProps.length > 0 || foldhowlStepsInst)) {
        const view = controller ? (controller as FoldhowlSpecimen).getViewState() : null;
        const shift = view ? view.echoSplitX : 0;
        const motion = reducedMotion ? 0 : 1;
        if (foldhowlStepsInst) {
          foldhowlStepsInst.position.y = shift * 0.18 * motion;
        }
        for (let i = 0; i < foldhowlInteractiveProps.length; i++) {
          const fp = foldhowlInteractiveProps[i];
          if (fp.role === 3) {
            const phase = observerAzimuth * 1.4 + i * 0.85;
            fp.mesh.position.y = fp.baseY + Math.sin(phase) * (0.18 + enrichmentBoost * 0.25) * motion;
            fp.mesh.rotation.y = Math.cos(phase) * 0.12 * motion;
          } else if (fp.role === 2) {
            fp.mesh.rotation.y = fp.baseRotY + shift * 0.35 * motion;
            fp.mesh.position.y = fp.baseY + Math.sin(observerAzimuth * 2.0 + i) * 0.22 * motion;
          }
        }
      }

      if (id === 'gridsaint' && gridsaintDistrictSpokes.length > 0 && controller) {
        const dist = (controller as GridsaintSpecimen).getDistributionState();
        for (let i = 0; i < gridsaintDistrictSpokes.length; i++) {
          const node = dist.nodes[i];
          const lit = Boolean(node?.lit);
          const sp = gridsaintDistrictSpokes[i];
          sp.mat.emissiveIntensity = lit ? 1.15 + enrichmentBoost * 0.95 : 0.04;
          sp.mat.color.setHex(lit ? 0x5ce0ff : 0x1b242c);
        }
      }

      if (id === 'cradle-exe' && cradleShelterMat) {
        const stage = controller ? (controller as CradleExeSpecimen).getManifestationStage() : 'Dormant';
        const active = stage !== 'Dormant';
        const targetOp =
          stage === 'Persistent' ? 0.52 : stage === 'Forming' ? 0.36 : stage === 'Unstable' ? 0.42 : stage === 'Initiating' || stage === 'Retiring' ? 0.22 : 0.0;
        cradleShelterMat.opacity = targetOp;
        for (let i = 0; i < cradleShelterArches.length; i++) {
          const arch = cradleShelterArches[i];
          arch.visible = active;
          if (active && !reducedMotion) {
            arch.rotation.y = (i / 3) * Math.PI + elapsed * 0.18;
          }
        }
      }

      if (glacialPoolMat) {
        glacialPoolMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      }
      if (id === 'skymourn' && skymournCairnMat && skymournThermalRing && accentMat) {
        const shift = glacialPoolMat ? (glacialPoolMat.uniforms.uThermalShift.value as number) : 0;
        skymournCairnMat.emissive.setHex(shift > 0.15 ? 0xe05820 : 0x2a88c8);
        skymournCairnMat.emissiveIntensity = 0.35 + enrichmentBoost * 0.85;
        accentMat.color.setHex(shift > 0.15 ? 0xff924c : 0x72d8ff);
        accentMat.emissive.setHex(shift > 0.15 ? 0xe05018 : 0x2ca2e0);
      }

      if (accentMat) {
        accentMat.emissiveIntensity = 0.65 + enrichmentBoost * 0.55 + (reducedMotion ? 0 : Math.sin(elapsed * 2.0) * 0.08);
      }
    },
    onEnrichment(outcome) {
      if (outcome.decision === 'responded') {
        enrichmentBoost = 1.0;
        if (glacialPoolMat && outcome.thermalShift !== undefined) {
          glacialPoolMat.uniforms.uThermalShift.value = Math.max(0, outcome.thermalShift);
        }
      }
    },
  };
}

/**
 * Builds the bespoke, tactile, animated physical enrichment apparatus for a habitat pedestal.
 */
export function buildBespokeEnrichmentApparatus(
  spec: MenagerieHabitatSpec,
  scope: ResourceScope,
  mats: {
    bronze: THREE.MeshStandardMaterial;
    brass: THREE.MeshStandardMaterial;
    darkSteel: THREE.MeshStandardMaterial;
    nurseryIvory: THREE.MeshStandardMaterial;
  },
): BespokeApparatusHandle {
  const [ax, ay, az] = spec.apparatusPos;
  const [vx, , vz] = spec.visitorSpot;
  const group = new THREE.Group();
  group.name = `menagerie-apparatus-${spec.specimenId}`;
  group.position.set(ax, ay, az);
  group.rotation.y = Math.atan2(vx - ax, vz - az);

  const theme = SPECIMEN_THEME_PALETTE[spec.specimenId];

  const ped = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.74, 1.02, 0.74)), mats.bronze);
  ped.position.set(0, 0.51, 0);
  ped.castShadow = true;
  ped.receiveShadow = true;
  const cap = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.08, 0.84)), mats.darkSteel);
  cap.position.set(0, 1.05, 0);
  group.add(ped, cap);

  const beaconMat = scope.track(new THREE.MeshStandardMaterial({
    color: theme.primary,
    emissive: theme.primary,
    emissiveIntensity: 0.82,
    roughness: 0.25,
  }));
  const beacon = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.36, 0.05, 0.06)), beaconMat);
  beacon.position.set(0, 1.05, 0.43);
  group.add(beacon);

  let animSpin = 0;
  let animTime = 0;
  let activePart: THREE.Object3D = cap;
  let secondaryPart: THREE.Object3D | null = null;
  const keys: THREE.Mesh[] = [];

  if (spec.specimenId === 'magma-pleuron') {
    const stem = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.06, 0.08, 0.22, 10)), mats.darkSteel);
    stem.position.set(0, 1.18, 0);
    const wheel = new THREE.Group();
    wheel.position.set(0, 1.29, 0);
    const rim = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.24, 0.032, 8, 20)), mats.brass);
    rim.rotation.x = Math.PI * 0.5;
    wheel.add(rim);
    const spokeGeo = scope.track(new THREE.BoxGeometry(0.46, 0.025, 0.025));
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(spokeGeo, mats.brass);
      sp.rotation.y = (i / 3) * Math.PI;
      wheel.add(sp);
    }
    const gauge = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12)), mats.brass);
    gauge.rotation.x = Math.PI * 0.5;
    gauge.position.set(-0.26, 1.18, 0.16);
    group.add(stem, wheel, gauge);
    activePart = wheel;
  } else if (spec.specimenId === 'lyriboris') {
    const body = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.68, 0.12, 0.44)), mats.darkSteel);
    body.position.set(0, 1.15, 0.02);
    body.rotation.x = 0.18;
    group.add(body);
    const wKeyGeo = scope.track(new THREE.BoxGeometry(0.062, 0.035, 0.20));
    const bKeyGeo = scope.track(new THREE.BoxGeometry(0.036, 0.04, 0.12));
    for (let i = 0; i < 8; i++) {
      const k = new THREE.Mesh(wKeyGeo, mats.nurseryIvory);
      k.position.set(-0.245 + i * 0.07, 1.22, 0.10);
      k.rotation.x = 0.18;
      group.add(k);
      keys.push(k);
    }
    for (const bi of [0, 1, 3, 4, 5]) {
      const bk = new THREE.Mesh(bKeyGeo, mats.darkSteel);
      bk.position.set(-0.21 + bi * 0.07, 1.245, 0.04);
      bk.rotation.x = 0.18;
      group.add(bk);
    }
    const horn = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.11, 0.24, 12, 1, true)), mats.brass);
    horn.rotation.x = -Math.PI * 0.38;
    horn.position.set(0.24, 1.32, -0.14);
    group.add(horn);
    activePart = horn;
  } else if (spec.specimenId === 'feralseed') {
    const tray = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.24, 0.26, 0.12, 16)), mats.brass);
    tray.position.set(0, 1.15, 0.02);
    const dome = new THREE.Mesh(
      scope.track(new THREE.CylinderGeometry(0.16, 0.16, 0.28, 12)),
      scope.track(new THREE.MeshStandardMaterial({ color: 0xa8e8d8, roughness: 0.15, transparent: true, opacity: 0.45 })),
    );
    dome.position.set(0, 1.34, 0.02);
    const plunger = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.03, 0.03, 0.20, 8)), mats.brass);
    plunger.position.set(0.26, 1.24, 0.05);
    group.add(tray, dome, plunger);
    activePart = plunger;
  } else if (spec.specimenId === 'foldhowl') {
    const gimbal = new THREE.Group();
    gimbal.position.set(0, 1.38, 0);
    const ringA = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.24, 0.022, 8, 24)), mats.brass);
    const poly = new THREE.Mesh(scope.track(new THREE.OctahedronGeometry(0.14, 0)), mats.darkSteel);
    gimbal.add(ringA, poly);
    const post = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.035, 0.05, 0.18, 8)), mats.bronze);
    post.position.set(0, 1.16, 0);
    group.add(post, gimbal);
    activePart = poly;
    secondaryPart = ringA;
  } else if (spec.specimenId === 'gridsaint') {
    const body = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.16, 0.16, 0.36, 14)), mats.brass);
    body.rotation.z = Math.PI * 0.5;
    body.position.set(-0.04, 1.28, 0);
    const dial = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12)), mats.nurseryIvory);
    dial.rotation.x = Math.PI * 0.5;
    dial.position.set(-0.04, 1.46, 0.06);
    const crank = new THREE.Group();
    crank.position.set(0.20, 1.28, 0);
    const arm = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.045, 0.24, 0.045)), mats.brass);
    arm.position.set(0, 0.10, 0);
    const handle = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 8)), mats.bronze);
    handle.rotation.z = Math.PI * 0.5;
    handle.position.set(0.07, 0.20, 0);
    crank.add(arm, handle);
    group.add(body, dial, crank);
    activePart = crank;
  } else if (spec.specimenId === 'cradle-exe') {
    const box = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.46, 0.24, 0.34)), mats.nurseryIvory);
    box.position.set(0, 1.21, 0);
    const cyl = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.065, 0.065, 0.24, 12)), mats.brass);
    cyl.rotation.z = Math.PI * 0.5;
    cyl.position.set(0, 1.34, 0);
    const key = new THREE.Group();
    key.position.set(0.26, 1.24, 0);
    const shaft = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 8)), mats.brass);
    shaft.rotation.z = Math.PI * 0.5;
    const bow = new THREE.Mesh(scope.track(new THREE.TorusGeometry(0.052, 0.016, 6, 12)), mats.brass);
    bow.position.set(0.07, 0, 0);
    key.add(shaft, bow);
    group.add(box, cyl, key);
    activePart = key;
    secondaryPart = cyl;
  } else if (spec.specimenId === 'skymourn') {
    const dialHousing = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.18, 0.20, 0.08, 16)), mats.brass);
    dialHousing.rotation.x = Math.PI * 0.35;
    dialHousing.position.set(0, 1.18, 0);
    const needle = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.025, 0.14, 0.02)), mats.darkSteel);
    needle.position.set(0, 1.21, 0.04);
    needle.rotation.x = -0.35;
    group.add(dialHousing, needle);
    activePart = needle;
  }

  return {
    group,
    trigger(decision) {
      animSpin = decision === 'refused' ? 0.35 : 1.0;
      animTime = 1.6;
      beaconMat.emissive.setHex(
        decision === 'refused' ? 0xe05848 : decision === 'responded' ? theme.primary : 0x8ea4b5,
      );
    },
    update(dt, _elapsed, reducedMotion) {
      if (animTime <= 0) return;
      animTime = Math.max(0, animTime - dt);
      const step = reducedMotion ? 0 : dt * 5.2 * animSpin;
      if (spec.specimenId === 'magma-pleuron') {
        activePart.rotation.y += step;
      } else if (spec.specimenId === 'lyriboris') {
        for (let i = 0; i < keys.length; i++) {
          const wave = Math.max(0, Math.sin(animTime * 14 - i * 0.8));
          keys[i].position.y = 1.22 - wave * 0.022;
        }
      } else if (spec.specimenId === 'feralseed') {
        activePart.position.y = 1.24 - Math.sin((1.6 - animTime) * 4) * 0.05;
      } else if (spec.specimenId === 'foldhowl') {
        activePart.rotation.y += step * 1.1;
        activePart.rotation.x += step * 0.7;
        if (secondaryPart) secondaryPart.rotation.z -= step * 0.6;
      } else if (spec.specimenId === 'gridsaint') {
        activePart.rotation.x += step * 2.1;
      } else if (spec.specimenId === 'cradle-exe') {
        activePart.rotation.x += step * 1.4;
        if (secondaryPart) secondaryPart.rotation.x += step * 0.6;
      } else if (spec.specimenId === 'skymourn') {
        activePart.rotation.z += step * 0.9;
      }
    },
  };
}
