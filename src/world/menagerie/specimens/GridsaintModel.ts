import * as THREE from 'three';

export interface GridsaintAnimationState {
  elapsed: number;
  supplyLevel: number;
  /** Bitmask/array of 6 municipal districts currently illuminated by Gridsaint's graph decision. */
  districtLit: readonly boolean[];
  /** Allocation intensity [0..1] per district. */
  districtIntensity: readonly number[];
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface GridsaintModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: GridsaintAnimationState): void;
  dispose(): void;
}

const DISTRICT_COUNT = 6;
const RING_COUNT = 5;
const FILAMENT_POINTS = 14;

const _tmpV = new THREE.Vector3();

function createPorcelainLatticeTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const seamX = x % 32 === 0 || x % 32 === 31;
      const seamY = y % 32 === 0 || y % 32 === 31;
      const chevron = Math.abs((x % 64) - 32) + Math.abs((y % 64) - 32) < 14;
      if (chevron) {
        data[i] = 20;
        data[i + 1] = 36;
        data[i + 2] = 66;
        data[i + 3] = 255;
      } else if (seamX || seamY) {
        data[i] = 86;
        data[i + 1] = 104;
        data[i + 2] = 124;
        data[i + 3] = 255;
      } else {
        data[i] = 224;
        data[i + 1] = 226;
        data[i + 2] = 216;
        data[i + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure Three.js procedural model for 038 — Gridsaint (Power-Lattice Regulator).
 * Zero museum/DOM dependencies so Museum and DEX//SCULPT share byte-identical source.
 */
export function createGridsaintModel(): GridsaintModelInstance {
  const root = new THREE.Group();
  root.name = 'gridsaint-model-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'gridsaint-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'gridsaint-effects';
  root.add(anatomyGroup, effectsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  const shellTex = createPorcelainLatticeTexture();
  textures.push(shellTex);

  const porcelainMat = trackMat(new THREE.MeshStandardMaterial({
    map: shellTex,
    color: 0xe6e6dc,
    roughness: 0.42,
    metalness: 0.28,
  }));
  const darkCoreMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x16243a,
    emissive: 0x123254,
    emissiveIntensity: 0.45,
    roughness: 0.36,
    metalness: 0.65,
  }));
  const insulatorMat = trackMat(new THREE.MeshPhysicalMaterial({
    color: 0xc2f0ff,
    emissive: 0x3ec6ff,
    emissiveIntensity: 0.65,
    roughness: 0.1,
    metalness: 0.08,
    transparent: true,
    opacity: 0.72,
    transmission: 0.35,
    side: THREE.DoubleSide,
  }));
  const cityStoneMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x171d26,
    roughness: 0.85,
    metalness: 0.15,
  }));

  // ── Cruciform Body (centered around Y = +1.8, spire Y = -2.2 .. +5.8) ──
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'gridsaint-cruciform-body';
  bodyGroup.position.set(0, 1.8, 0);
  anatomyGroup.add(bodyGroup);

  // Tapered vertical spine column
  const upperSpine = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.46, 0.24, 3.6, 8)), porcelainMat);
  upperSpine.position.y = 0.6;
  upperSpine.name = 'gridsaint-upper-spine';
  const lowerSpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32, 3.4, 8)), porcelainMat);
  lowerSpire.rotation.x = Math.PI;
  lowerSpire.position.y = -2.6;
  lowerSpire.name = 'gridsaint-lower-spire';
  const coreChest = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.56, 1)), darkCoreMat);
  coreChest.scale.set(0.85, 1.45, 0.75);
  coreChest.position.y = 1.1;
  coreChest.name = 'gridsaint-chest-core';
  bodyGroup.add(upperSpine, lowerSpire, coreChest);

  // Crown & horned dorsal crest
  const crownSpire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 1.5, 6)), porcelainMat);
  crownSpire.position.y = 3.1;
  crownSpire.name = 'gridsaint-crown-spire';
  const headMask = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(0.38, 0)), darkCoreMat);
  headMask.scale.set(0.75, 1.25, 0.75);
  headMask.position.y = 2.35;
  bodyGroup.add(crownSpire, headMask);

  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.95, 5)), porcelainMat);
    horn.position.set(side * 0.44, 2.7, 0);
    horn.rotation.z = -side * 0.42;
    bodyGroup.add(horn);

    // Extended cruciform arms
    const armUpper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.22, 0.14, 2.8, 6)), porcelainMat);
    armUpper.rotation.z = side * Math.PI * 0.5;
    armUpper.position.set(side * 1.6, 1.65, 0);
    armUpper.name = `gridsaint-arm-${side < 0 ? 'left' : 'right'}`;

    const armTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.14, 0.9, 6)), darkCoreMat);
    armTip.rotation.z = -side * Math.PI * 0.5;
    armTip.position.set(side * 3.45, 1.65, 0);
    bodyGroup.add(armUpper, armTip);
  }

  // Orbiting glass insulator rings along spine tiers
  const insulatorGroup = new THREE.Group();
  insulatorGroup.name = 'gridsaint-insulator-rings';
  bodyGroup.add(insulatorGroup);
  const ringYs = [2.85, 1.95, 0.65, -0.45, -1.75];
  const ringRadii = [0.75, 1.05, 0.92, 0.8, 0.62];
  const insulatorRings: THREE.Mesh[] = [];
  for (let i = 0; i < RING_COUNT; i++) {
    const ring = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(ringRadii[i], 0.065, 8, 28)), insulatorMat);
    ring.rotation.x = Math.PI * 0.5;
    ring.position.y = ringYs[i];
    ring.name = `gridsaint-insulator-${i}`;
    insulatorGroup.add(ring);
    insulatorRings.push(ring);
  }

  // ── Miniature Municipal City Base (6 addressable districts) ──
  const cityGroup = new THREE.Group();
  cityGroup.name = 'gridsaint-miniature-city';
  cityGroup.position.set(0, -3.55, 0);
  anatomyGroup.add(cityGroup);

  const plinth = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.4, 3.6, 0.36, 24)), cityStoneMat);
  plinth.position.y = -0.18;
  plinth.name = 'gridsaint-city-plinth';
  cityGroup.add(plinth);

  const districtAnchors: readonly [number, number][] = [
    [0.0, 0.0],     // 0: Core Exchange
    [-1.8, -1.2],   // 1: North Quay
    [1.8, -1.2],    // 2: Glass Ward
    [-2.0, 1.1],    // 3: Market Row
    [2.0, 1.1],     // 4: South Tenement
    [0.0, 2.25],    // 5: Reservoir Line
  ];

  const districtMaterials: THREE.MeshStandardMaterial[] = [];
  const busLineMaterials: THREE.LineBasicMaterial[] = [];
  const districtCenters: THREE.Vector3[] = [];

  for (let d = 0; d < DISTRICT_COUNT; d++) {
    const [dx, dz] = districtAnchors[d];
    districtCenters.push(new THREE.Vector3(dx, 0.25, dz));
    const dMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x243447,
      emissive: 0x56d8ff,
      emissiveIntensity: 0.05,
      roughness: 0.45,
      metalness: 0.35,
    }));
    districtMaterials.push(dMat);

    const cluster = new THREE.Group();
    cluster.name = `gridsaint-district-${d}`;
    cluster.position.set(dx, 0, dz);
    const towerCount = d === 0 ? 4 : 3;
    for (let b = 0; b < towerCount; b++) {
      const h = d === 0 ? 0.65 + (b % 2) * 0.32 : 0.32 + ((b + d) % 3) * 0.18;
      const bw = 0.28 + (b % 2) * 0.08;
      const building = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(bw, h, bw)), dMat);
      const angle = (b / towerCount) * Math.PI * 2 + d * 0.5;
      const r = d === 0 ? 0.32 : 0.28;
      building.position.set(Math.cos(angle) * r, h * 0.5, Math.sin(angle) * r);
      cluster.add(building);
    }
    cityGroup.add(cluster);

    // Surface distribution bus line from central plinth to each district
    if (d > 0) {
      const busMat = trackMat(new THREE.LineBasicMaterial({
        color: 0x45c4ff,
        transparent: true,
        opacity: 0.22,
      }));
      busLineMaterials.push(busMat);
      const busGeo = trackGeo(new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0.04, 0),
        new THREE.Vector3(dx * 0.5, 0.04, dz * 0.5),
        new THREE.Vector3(dx, 0.04, dz),
      ]));
      const busLine = new THREE.Line(busGeo, busMat);
      busLine.name = `gridsaint-bus-${d}`;
      cityGroup.add(busLine);
    }
  }

  // ── Blue-White Electrical Filaments (Effects layer) ──
  const filamentGeometries: THREE.BufferGeometry[] = [];
  const filamentMaterials: THREE.LineBasicMaterial[] = [];
  const filamentAnchorArm: number[] = [];

  for (let f = 0; f < DISTRICT_COUNT; f++) {
    const fMat = trackMat(new THREE.LineBasicMaterial({
      color: 0xa6eeff,
      transparent: true,
      opacity: 0.78,
    }));
    filamentMaterials.push(fMat);
    const pts: THREE.Vector3[] = [];
    for (let p = 0; p < FILAMENT_POINTS; p++) pts.push(new THREE.Vector3());
    const fGeo = trackGeo(new THREE.BufferGeometry().setFromPoints(pts));
    filamentGeometries.push(fGeo);
    const line = new THREE.Line(fGeo, fMat);
    line.name = `gridsaint-filament-${f}`;
    effectsGroup.add(line);
    filamentAnchorArm.push(districtAnchors[f][0] < 0 ? -1 : 1);
  }

  // Infrastructure diagram halo rings around crossbars
  const diagramMat = trackMat(new THREE.LineBasicMaterial({
    color: 0x6cdbff,
    transparent: true,
    opacity: 0.42,
  }));
  const diagramPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    diagramPts.push(new THREE.Vector3(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0));
  }
  const diagramRing = new THREE.Line(trackGeo(new THREE.BufferGeometry().setFromPoints(diagramPts)), diagramMat);
  diagramRing.position.set(0, 2.7, -0.2);
  diagramRing.name = 'gridsaint-infrastructure-diagram';
  effectsGroup.add(diagramRing);

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: GridsaintAnimationState): void {
      const t = state.reducedMotion ? 0 : state.elapsed;
      effectsGroup.visible = state.effectsEnabled;

      // Subtle floating cruciform poise
      bodyGroup.position.y = 1.8 + Math.sin(t * 0.85) * (state.reducedMotion ? 0 : 0.14);
      bodyGroup.rotation.y = Math.sin(t * 0.35) * (state.reducedMotion ? 0 : 0.08);
      coreChest.scale.setScalar(1 + Math.sin(t * 2.4) * (state.reducedMotion ? 0 : 0.06));
      darkCoreMat.emissiveIntensity = state.refusing ? 0.18 : 0.45 + state.supplyLevel * 0.55;

      for (let i = 0; i < insulatorRings.length; i++) {
        const ring = insulatorRings[i];
        const dir = i % 2 === 0 ? 1 : -1;
        ring.rotation.z = t * (0.45 + i * 0.12) * dir;
        ring.rotation.y = Math.sin(t * 0.6 + i) * 0.18;
      }

      // Drive miniature city district emissives directly from graph state
      for (let d = 0; d < DISTRICT_COUNT; d++) {
        const lit = Boolean(state.districtLit[d]);
        const intensity = state.districtIntensity[d] ?? (lit ? 1 : 0);
        const mat = districtMaterials[d];
        if (lit) {
          mat.emissive.setHex(0x6be5ff);
          mat.emissiveIntensity = 0.45 + intensity * 1.25;
        } else {
          mat.emissive.setHex(0x0b1624);
          mat.emissiveIntensity = 0.04;
        }
        if (d > 0) {
          const bMat = busLineMaterials[d - 1];
          bMat.opacity = lit ? 0.85 : 0.12;
          bMat.color.setHex(lit ? 0x99f0ff : 0x264159);
        }
      }

      if (!state.effectsEnabled) return;

      diagramRing.rotation.z = t * 0.25;
      diagramMat.opacity = state.refusing ? 0.12 : 0.32 + state.supplyLevel * 0.35;

      // Update electrical filaments from outstretched arms to illuminated districts
      for (let f = 0; f < DISTRICT_COUNT; f++) {
        const lit = Boolean(state.districtLit[f]);
        const fMat = filamentMaterials[f];
        fMat.opacity = lit ? (state.refusing ? 0.2 : 0.82) : 0.12;
        fMat.color.setHex(lit ? 0xb5f3ff : 0x244966);

        const attr = filamentGeometries[f].getAttribute('position') as THREE.BufferAttribute;
        const armSide = filamentAnchorArm[f];
        const startX = armSide * 2.9;
        const startY = bodyGroup.position.y + 1.55;
        const end = districtCenters[f];
        const endX = end.x;
        const endY = -3.25;
        const endZ = end.z;

        for (let p = 0; p < FILAMENT_POINTS; p++) {
          const u = p / (FILAMENT_POINTS - 1);
          const jag = state.reducedMotion ? 0 : Math.sin(u * Math.PI) * Math.sin(t * 9.5 + f * 1.9 + p * 2.3) * (lit ? 0.24 : 0.05);
          _tmpV.set(
            startX + (endX - startX) * u + jag,
            startY + (endY - startY) * u - Math.sin(u * Math.PI) * 0.35,
            endZ * u + jag * 0.6,
          );
          attr.setXYZ(p, _tmpV.x, _tmpV.y, _tmpV.z);
        }
        attr.needsUpdate = true;
      }
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const tx of textures) tx.dispose();
    },
  };
}
