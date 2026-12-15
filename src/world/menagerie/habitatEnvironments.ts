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
import type { EnrichmentOutcome } from './types';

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
  update(elapsed: number, dt: number, reducedMotion: boolean, observerAzimuth?: number): void;
  onEnrichment(outcome: EnrichmentOutcome): void;
}

export interface BespokeApparatusHandle {
  readonly group: THREE.Group;
  trigger(decision: EnrichmentOutcome['decision']): void;
  update(dt: number, elapsed: number, reducedMotion: boolean): void;
}

/**
 * Builds the confining museum containment frame + bespoke themed interior stage,
 * architectural props, and interactive shader/emissive surfaces for one habitat.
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

  // 2. Heavy Corner Containment Piers + Mid-Height Compression Collar + Connected Eaves Ring
  const pierW = id === 'skymourn' ? 0.62 : 0.38;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = cx + sx * halfX;
      const pz = cz + sz * halfZ;
      batch.addBox('bronze', [px, cy + h / 2, pz], [pierW, h, pierW]);
      // Clamping base gusset
      batch.addBox('darkSteel', [px, cy + 0.72, pz], [pierW + 0.18, 0.6, pierW + 0.18]);
    }
  }

  // Connected upper eaves frame on every habitat (no floating corners!)
  const eavesY = cy + h - 0.14;
  batch.addBox('bronze', [cx, eavesY, cz - halfZ], [w, 0.26, 0.34]);
  batch.addBox('bronze', [cx, eavesY, cz + halfZ], [w, 0.26, 0.34]);
  batch.addBox('bronze', [cx - halfX, eavesY, cz], [0.34, 0.26, d]);
  batch.addBox('bronze', [cx + halfX, eavesY, cz], [0.34, 0.26, d]);

  // Intermediate vertical steel containment mullions (make the enclosure feel genuinely confining)
  const mullionH = h - 0.42 - coamingH - 0.26;
  const mullionY = cy + 0.42 + coamingH + mullionH / 2;
  for (const sx of [-0.34, 0.34]) {
    batch.addBox('darkSteel', [cx + sx * w, mullionY, cz - halfZ], [0.10, mullionH, 0.12]);
    batch.addBox('darkSteel', [cx + sx * w, mullionY, cz + halfZ], [0.10, mullionH, 0.12]);
  }
  for (const sz of [-0.34, 0.34]) {
    batch.addBox('darkSteel', [cx - halfX, mullionY, cz + sz * d], [0.12, mullionH, 0.10]);
    batch.addBox('darkSteel', [cx + halfX, mullionY, cz + sz * d], [0.12, mullionH, 0.10]);
  }

  // Mid-height compression belt on taller habitats (Gridsaint, Cradle.exe, Skymourn, Feralseed)
  if (h >= 6.5) {
    const midY = cy + h * 0.52;
    batch.addBox('darkSteel', [cx, midY, cz - halfZ], [w, 0.14, 0.20]);
    batch.addBox('darkSteel', [cx, midY, cz + halfZ], [w, 0.14, 0.20]);
    batch.addBox('darkSteel', [cx - halfX, midY, cz], [0.20, 0.14, d]);
    batch.addBox('darkSteel', [cx + halfX, midY, cz], [0.20, 0.14, d]);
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

  // Helper to place a textured interior stage surface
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
  let foldhowlMovingRibs: THREE.Object3D[] = [];
  let enrichmentBoost = 0;

  // 4. Specimen-Specific Interior Worlds
  if (id === 'magma-pleuron') {
    // THE TECTONIC NURSERY: stepped volcanic basalt caldera, GLSL magma feeder troughs, low steel blast-baffle ceiling
    addTexturedSlab('tectonic-caldera-floor', w - 0.7, 0.24, d - 0.7, cx, cy + 0.54, cz, createBasaltVolcanicTexture(scope), 0.9, 0.12);
    batch.addBox('basalt', [cx, cy + 0.80, cz], [7.4, 0.30, 7.4]);
    // Stepped basalt strata crags around perimeter
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rad = 4.15 + (i % 2) * 0.45;
      const bh = 0.45 + (i % 3) * 0.22;
      batch.addBox('basalt', [cx + Math.cos(a) * rad, cy + 0.66 + bh * 0.5, cz + Math.sin(a) * rad], [1.15, bh, 0.95], [0, a * 0.7, 0]);
    }

    // 5 Glowing GLSL magma feeder troughs radiating into the central caldera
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

    // Physical armored magma conduit pipe from Brass Thermal Valve pedestal (east) into bulkhead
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

    // Oppressive low steel blast-baffle ceiling beams pressing over Magma Pleuron
    for (let i = -3; i <= 3; i++) {
      batch.addBox('darkSteel', [cx + i * 1.45, cy + h - 0.24, cz], [0.22, 0.34, d - 0.3]);
    }
  } else if (id === 'lyriboris') {
    // THE RESONANCE PAVILION: Chladni acoustic soundboard stage + 7 arched ceiling baffles + corner parabolic reflectors
    addTexturedSlab('lyriboris-soundboard', w - 0.9, 0.28, d - 0.9, cx, cy + 0.56, cz, createAcousticResonanceTexture(scope), 0.58, 0.28);

    // Concentric raised brass nodal rings on the soundboard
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

    // 7 Vaulted overhead acoustic baffle ribs arching tightly across the ceiling
    for (let i = -3; i <= 3; i++) {
      const rx = cx + i * 1.9;
      batch.addBox('bronze', [rx, cy + h - 0.18, cz], [0.24, 0.28, d - 0.3]);
      batch.addBox('darkSteel', [rx, cy + h - 0.42, cz], [0.12, 0.22, d * 0.74]);
      // Hanging harmonic dampening rods at ends
      for (const side of [-1, 1]) {
        batch.addCyl([rx, cy + h - 0.85, cz + side * (d * 0.36)], 0.045, 0.75);
      }
    }

    // East rear acoustic parabolic reflector slats (keeps West visitor wall clear)
    for (let i = -3; i <= 3; i++) {
      batch.addBox('bronze', [cx + halfX - 0.32, cy + 2.6, cz + i * 1.35], [0.16, 3.4, 0.55], [0, i * 0.08, 0]);
    }
  } else if (id === 'feralseed') {
    // THE COUNTERGARDEN: radial tiered conservatory planter bed + bio-dome iron cage arches + brass seed chute
    addTexturedSlab('countergarden-floor', w - 0.7, 0.16, d - 0.7, cx, cy + 0.50, cz, createCountergardenSoilTexture(scope), 0.92, 0.05);

    // Outer tidy conservatory moss planter ring vs inner mutated loam drum
    const outerRim = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(4.2, 4.4, 0.24, 24)), mats.mossMat);
    outerRim.position.set(cx, cy + 0.68, cz);
    parent.add(outerRim);
    batch.addCyl([cx, cy + 0.78, cz], 2.55, 0.32, undefined, 0x2a2026);

    // 8 Brass specimen misting/injection nozzles around the inner planter
    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0xd068ff,
      emissive: 0x8a24c4,
      emissiveIntensity: 0.7,
      roughness: 0.35,
    }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const nx = cx + Math.cos(a) * 3.1;
      const nz = cz + Math.sin(a) * 3.1;
      batch.addCyl([nx, cy + 0.95, nz], 0.06, 0.55);
      const tip = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.075, 8, 6)), accentMat);
      tip.position.set(nx, cy + 1.24, nz);
      parent.add(tip);
    }

    // 4 Curved dark-bronze bio-dome arch ribs structurally locking corner piers into overhead oculus ring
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

    // Botanical sample feed tube from Sample Tray pedestal into planter
    const [ax, ay, az] = spec.apparatusPos;
    batch.addBeam('bronze', [ax - 0.34, ay + 0.62, az], [cx + halfX, cy + 0.72, az], 0.11, 0.11);
  } else if (id === 'foldhowl') {
    // THE IMPOSSIBLE KENNEL: stepped fractured-concrete dais + Escher corner staircases + offset doorways
    addTexturedSlab('foldhowl-dais-base', w - 0.7, 0.24, d - 0.7, cx, cy + 0.54, cz, createImpossibleGridTexture(scope), 0.75, 0.12);
    addTexturedSlab('foldhowl-dais-top', 6.8, 0.41, 6.2, cx, cy + 0.865, cz, createImpossibleGridTexture(scope), 0.72, 0.15);

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x4ae8ff,
      emissive: 0x1bb8d8,
      emissiveIntensity: 0.82,
      roughness: 0.28,
    }));

    // Cantilevered Escher staircase #1 (SE corner, climbing into blank wall)
    for (let s = 0; s < 7; s++) {
      batch.addBox('concrete', [cx + 2.95, cy + 0.82 + s * 0.34, cz + 3.55 - s * 0.42], [1.15, 0.16, 0.46]);
    }
    // Inverted Escher staircase #2 (NW upper corner, hanging upside down)
    for (let s = 0; s < 6; s++) {
      batch.addBox('concrete', [cx - 3.05 + s * 0.44, cy + h - 0.65 - s * 0.26, cz - 3.35], [0.46, 0.16, 1.05]);
    }

    // Offset impossible concrete doorways tucked in NE & SW corners (keeps E/N/W center views crystal clear!)
    for (const [dx, dz, yaw] of [
      [3.05, -3.15, 0.35],
      [-3.05, 3.15, -0.35],
    ] as const) {
      batch.addBox('concrete', [cx + dx - 0.55, cy + 2.1, cz + dz], [0.22, 2.9, 0.28], [0, yaw, 0]);
      batch.addBox('concrete', [cx + dx + 0.55, cy + 2.1, cz + dz], [0.22, 2.9, 0.28], [0, yaw, 0]);
      batch.addBox('concrete', [cx + dx, cy + 3.55, cz + dz], [1.35, 0.24, 0.30], [0, yaw, 0]);
      const voidStrip = new THREE.Mesh(
        scope.track(new THREE.BoxGeometry(0.86, 2.65, 0.06)),
        accentMat,
      );
      voidStrip.position.set(cx + dx, cy + 2.1, cz + dz);
      voidStrip.rotation.y = yaw;
      parent.add(voidStrip);
    }

    // Tight staggered overhead concrete/bronze phase ribs that shift subtly with observerAzimuth
    foldhowlMovingRibs = [];
    const ribGeo = scope.track(new THREE.BoxGeometry(0.22, 0.22, d - 1.2));
    for (let i = -2; i <= 2; i++) {
      const rib = new THREE.Mesh(ribGeo, mats.bronze);
      rib.position.set(cx + i * 1.55, cy + h - 0.38, cz);
      parent.add(rib);
      foldhowlMovingRibs.push(rib);
    }
  } else if (id === 'gridsaint') {
    // THE CITY OF GOOD BEHAVIOR: heavy tiered obsidian substation plinth + 4 transformer pylons + armored power feed
    addTexturedSlab('gridsaint-substation-floor', w - 0.7, 0.26, d - 0.7, cx, cy + 0.55, cz, createSubstationGrateTexture(scope), 0.65, 0.38);
    // Tiered dark substation foundation directly meeting Gridsaint's floating city disc (top at cy + 1.89)
    batch.addBox('darkSteel', [cx, cy + 1.02, cz], [7.8, 0.68, 7.8]);
    batch.addCyl([cx, cy + 1.62, cz], 3.7, 0.54, undefined, 0x161b22);

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x5cd8ff,
      emissive: 0x1c98d8,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    }));

    // 4 Corner industrial transformer pylons with stacked insulator collars & overhead tension cross-trusses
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
    // Overhead high-voltage cross-trusses
    batch.addBeam('bronze', [cx - halfX, cy + h - 0.2, cz - halfZ], [cx + halfX, cy + h - 0.2, cz + halfZ], 0.20, 0.20);
    batch.addBeam('bronze', [cx - halfX, cy + h - 0.2, cz + halfZ], [cx + halfX, cy + h - 0.2, cz - halfZ], 0.20, 0.20);

    // Glowing busbar strips on substation plinth + armored power cable from Hand-Crank Generator
    const [ax, ay, az] = spec.apparatusPos;
    batch.addBeam('darkSteel', [ax + 0.34, ay + 0.14, az], [cx - halfX, cy + 0.52, az], 0.12, 0.12);
    const busRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(3.85, 0.045, 8, 32)), accentMat);
    busRing.rotation.x = Math.PI * 0.5;
    busRing.position.set(cx, cy + 1.38, cz);
    parent.add(busRing);
  } else if (id === 'cradle-exe') {
    // THE SAFE LITTLE PLACE: immaculate cream/sage nursery dais + wainscoted crib rails + coffered ceiling grille
    addTexturedSlab('cradle-nursery-floor', w - 0.7, 0.28, d - 0.7, cx, cy + 0.56, cz, createNurseryFloorTexture(scope), 0.55, 0.06);
    addTexturedSlab('cradle-nursery-dais', 6.4, 0.45, 6.4, cx, cy + 0.925, cz, createNurseryFloorTexture(scope), 0.52, 0.05);

    // Wainscoted pale-ivory institutional crib rails on North, East, South inner walls (West visitor glass open!)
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

    // Coffered sterile nursery ceiling grille + soft warm institutional cove strip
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
  } else if (id === 'skymourn') {
    // THE MONUMENT TO CONTAINED GRIEF: 18m obsidian cathedral buttress ribs + recessed glacial drainage basin
    addTexturedSlab('skymourn-obsidian-plaza', w - 0.7, 0.30, d - 0.7, cx, cy + 0.57, cz, createGlacialBasinTexture(scope), 0.75, 0.22);

    // Stepped octagonal glacial drainage basin rim catching Skymourn's perpetual icy waterfalls
    const basinOuter = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(5.6, 6.0, 0.44, 16)), mats.darkSteel);
    basinOuter.position.set(cx, cy + 0.94, cz);
    parent.add(basinOuter);

    glacialPoolMat = createGlacialPoolMaterial(scope);
    const pool = new THREE.Mesh(scope.track(new THREE.CircleGeometry(5.15, 28)), glacialPoolMat);
    pool.rotation.x = -Math.PI * 0.5;
    pool.position.set(cx, cy + 1.17, cz);
    parent.add(pool);

    // Frost-rimmed radial stone runoff channels & jagged basalt monoliths around basin
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const rad = 5.95;
      batch.addBox('basalt', [cx + Math.cos(a) * rad, cy + 1.12, cz + Math.sin(a) * rad], [0.85, 0.95, 0.85], [0, a, 0]);
    }

    // Soaring cathedral crown ring + 8 vaulted diagonal buttress ribs structurally tying piers to the oculus
    const oculusR = w * 0.42;
    const crown = new THREE.Mesh(scope.track(new THREE.TorusGeometry(oculusR, 0.30, 8, 12)), mats.bronze);
    crown.rotation.x = Math.PI * 0.5;
    crown.position.set(cx, cy + h - 0.14, cz);
    parent.add(crown);

    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const ang = Math.atan2(sz, sx);
        const pierMid: [number, number, number] = [cx + sx * halfX, cy + h * 0.58, cz + sz * halfZ];
        const pierTop: [number, number, number] = [cx + sx * halfX, cy + h - 0.2, cz + sz * halfZ];
        const crownPt: [number, number, number] = [cx + Math.cos(ang) * oculusR, cy + h - 0.14, cz + Math.sin(ang) * oculusR];
        batch.addBeam('bronze', pierMid, crownPt, 0.26, 0.26);
        batch.addBeam('darkSteel', pierTop, crownPt, 0.20, 0.20);
      }
    }

    accentMat = scope.track(new THREE.MeshStandardMaterial({
      color: 0x72d8ff,
      emissive: 0x2ca2e0,
      emissiveIntensity: 0.72,
      roughness: 0.3,
    }));
    const frostRing = new THREE.Mesh(scope.track(new THREE.TorusGeometry(5.3, 0.055, 8, 32)), accentMat);
    frostRing.rotation.x = Math.PI * 0.5;
    frostRing.position.set(cx, cy + 1.18, cz);
    parent.add(frostRing);
  }

  return {
    update(elapsed, dt, reducedMotion, observerAzimuth = 0) {
      enrichmentBoost = Math.max(0, enrichmentBoost - dt * 0.45);
      if (magmaMat) {
        magmaMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
        magmaMat.uniforms.uHeat.value = 0.52 + enrichmentBoost * 0.48;
      }
      if (glacialPoolMat) {
        glacialPoolMat.uniforms.uTime.value = reducedMotion ? 0 : elapsed;
      }
      if (accentMat) {
        accentMat.emissiveIntensity = 0.65 + enrichmentBoost * 0.55 + (reducedMotion ? 0 : Math.sin(elapsed * 2.0) * 0.08);
      }
      if (id === 'foldhowl' && foldhowlMovingRibs.length > 0 && !reducedMotion) {
        for (let i = 0; i < foldhowlMovingRibs.length; i++) {
          const rib = foldhowlMovingRibs[i];
          const phase = observerAzimuth * 1.4 + i * 0.85;
          rib.position.y = cy + h - 0.38 + Math.sin(phase) * (0.14 + enrichmentBoost * 0.16);
          rib.rotation.y = Math.cos(phase) * 0.07;
        }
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
 * Replaces the generic gold button cone with a canon-grounded "Court of Small Requests" console.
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

  // Pedestal base + stepped brass collar
  const ped = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.74, 1.02, 0.74)), mats.bronze);
  ped.position.set(0, 0.51, 0);
  ped.castShadow = true;
  ped.receiveShadow = true;
  const cap = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.84, 0.08, 0.84)), mats.darkSteel);
  cap.position.set(0, 1.05, 0);
  group.add(ped, cap);

  const beaconMat = scope.track(new THREE.MeshStandardMaterial({
    color: 0x6ce2ff,
    emissive: 0x26a8cc,
    emissiveIntensity: 0.78,
    roughness: 0.25,
  }));
  const beacon = new THREE.Mesh(scope.track(new THREE.BoxGeometry(0.32, 0.05, 0.06)), beaconMat);
  beacon.position.set(0, 1.05, 0.43);
  group.add(beacon);

  let animSpin = 0;
  let animTime = 0;
  let activePart: THREE.Object3D = cap;
  let secondaryPart: THREE.Object3D | null = null;
  const keys: THREE.Mesh[] = [];

  if (spec.specimenId === 'magma-pleuron') {
    // Brass Thermal Valve: spoked wheel + pressure gauge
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
    // Miniature Chamber Keyboard: sloped console + 8 ivory keys + 5 ebony keys + brass resonator horn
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
    // Countergarden Sample Tray: brass specimen cylinder + injector plunger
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
    // Geometric Twist Toy: dual brass gimbal rings + faceted nested octahedron puzzle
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
    // Hand-Crank Generator: cheerful dynamo housing + copper coil + voltage dial + side brass crank arm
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
    // Mechanical Music Box: warm-ivory cabinet + pinned brass cylinder + T-winding key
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
    // Disproportionately Tiny Institutional Thermal Dial: humble brass dial + frost/ember arc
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
        decision === 'refused' ? 0xe05848 : decision === 'responded' ? 0x5eead4 : 0x8ea4b5,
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
