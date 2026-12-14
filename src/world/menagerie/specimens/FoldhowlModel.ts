import * as THREE from 'three';

export interface FoldhowlViewState {
  readonly sectorAOffset: readonly [number, number, number];
  readonly sectorBOffset: readonly [number, number, number];
  readonly portalTilt: number;
  readonly echoSplitX: number;
  readonly apparentDepthSign: number;
}

export interface FoldhowlAnimationState {
  elapsed: number;
  observerAzimuth: number;
  toyPhase: number;
  distortionLevel: number;
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface FoldhowlModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: FoldhowlAnimationState): void;
  dispose(): void;
}

const STATIC_MOTE_COUNT = 220;
const SLICE_COUNT = 10;

const _dummy = new THREE.Object3D();

/**
 * Computes Foldhowl's view-dependent contradictory interior spatial arrangement.
 * Distinct observer azimuths yield irreconcilable apparent offsets and portal tilts
 * while the specimen's real collision envelope remains completely invariant.
 */
export function computeFoldhowlViewState(
  observerAzimuth: number,
  toyPhase: number,
  distortionLevel: number,
  reducedMotion: boolean,
): FoldhowlViewState {
  const amp = 0.35 + Math.max(0, Math.min(1, distortionLevel)) * 0.65;
  const theta = observerAzimuth + toyPhase * 1.04719755; // + 60 deg per toy step
  const s1 = Math.sin(theta * 1.5);
  const c1 = Math.cos(theta * 1.5);
  const s2 = Math.sin(theta * 2.0 + 0.9);
  const motionScale = reducedMotion ? 0.85 : 1.0;

  return {
    sectorAOffset: [
      Number((s1 * 0.58 * amp * motionScale).toFixed(4)),
      Number((c1 * 0.16 * amp * motionScale).toFixed(4)),
      Number((c1 * 0.42 * amp * motionScale).toFixed(4)),
    ],
    sectorBOffset: [
      Number((-s2 * 0.62 * amp * motionScale).toFixed(4)),
      Number((-s1 * 0.18 * amp * motionScale).toFixed(4)),
      Number((s2 * 0.48 * amp * motionScale).toFixed(4)),
    ],
    portalTilt: Number((Math.sin(theta) * 0.62 * amp).toFixed(4)),
    echoSplitX: Number((Math.cos(theta * 1.5) * 0.54 * amp).toFixed(4)),
    apparentDepthSign: Math.cos(theta) >= 0 ? 1 : -1,
  };
}

function createStaticFurTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  let seed = 0x55f01d;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed >>> 24) & 0xff;
  };
  for (let y = 0; y < h; y++) {
    const rowJitter = (nextRand() % 3) === 0 ? 14 : -10;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const n = nextRand();
      const base = Math.max(16, Math.min(220, 48 + Math.floor(n * 0.48) + rowJitter));
      // Subtle cyan/magenta codec grain on ~8% of pixels
      if (n > 246) {
        data[i] = 35;
        data[i + 1] = 220;
        data[i + 2] = 248;
      } else if (n < 10) {
        data[i] = 228;
        data[i + 1] = 40;
        data[i + 2] = 148;
      } else {
        data[i] = base;
        data[i + 1] = base + 4;
        data[i + 2] = Math.min(255, base + 12);
      }
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Pure Three.js procedural model for 055 — Foldhowl (Phase-Fail Lupine).
 * Zero museum/DOM dependencies so Museum and DEX//SCULPT share byte-identical source.
 */
export function createFoldhowlModel(): FoldhowlModelInstance {
  const root = new THREE.Group();
  root.name = 'foldhowl-model-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'foldhowl-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'foldhowl-effects';
  root.add(anatomyGroup, effectsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  const furTex = createStaticFurTexture();
  textures.push(furTex);

  const furMat = trackMat(new THREE.MeshStandardMaterial({
    map: furTex,
    color: 0x768394,
    roughness: 0.78,
    metalness: 0.14,
  }));
  const darkVoidMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x0b0e14,
    roughness: 0.9,
    metalness: 0.08,
  }));
  const eyeGlowMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x86f5ff,
    emissive: 0x35d9ff,
    emissiveIntensity: 1.85,
    roughness: 0.15,
  }));
  const cyanEchoMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0x2de2ff,
    transparent: true,
    opacity: 0.34,
    wireframe: false,
  }));
  const magentaEchoMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xf4299e,
    transparent: true,
    opacity: 0.28,
  }));
  const portalFrameMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x263242,
    emissive: 0x16415c,
    emissiveIntensity: 0.45,
    roughness: 0.45,
    metalness: 0.5,
  }));

  // ── Core Quadrupedal Lupine Anatomy (feet grounded around Y = -2.2) ──
  const wolfGroup = new THREE.Group();
  wolfGroup.name = 'foldhowl-lupine-body';
  wolfGroup.position.set(0, 0.35, 0);
  anatomyGroup.add(wolfGroup);

  // Front & rear torso segments (intentionally phase-separated across a mid-body seam)
  const chestGroup = new THREE.Group();
  chestGroup.name = 'foldhowl-chest-sector';
  chestGroup.position.set(0.75, 0.15, 0);
  const chestMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 1.45, 1.35)), furMat);
  chestMesh.name = 'foldhowl-chest';
  const ruff = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.92, 1.55, 6)), furMat);
  ruff.rotation.z = -Math.PI * 0.42;
  ruff.position.set(0.55, 0.35, 0);
  chestGroup.add(chestMesh, ruff);

  const hipGroup = new THREE.Group();
  hipGroup.name = 'foldhowl-hip-sector';
  hipGroup.position.set(-1.15, 0.05, 0);
  const hipMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.8, 1.25, 1.18)), furMat);
  hipMesh.name = 'foldhowl-hindquarters';
  const voidRib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 1.08, 1.05)), darkVoidMat);
  voidRib.position.set(0.85, 0, 0);
  hipGroup.add(hipMesh, voidRib);

  // Sweeping jagged tail
  const tailGroup = new THREE.Group();
  tailGroup.position.set(-0.95, 0.28, 0);
  for (let i = 0; i < 4; i++) {
    const seg = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.32 - i * 0.06, 0.9, 5)), furMat);
    seg.rotation.z = Math.PI * 0.65 + i * 0.1;
    seg.position.set(-0.45 * (i + 1), -0.14 * i, (i % 2 ? 0.06 : -0.06));
    tailGroup.add(seg);
  }
  hipGroup.add(tailGroup);

  // Lupine head, snout, jaw, ears & glowing cyan eyes
  const headGroup = new THREE.Group();
  headGroup.name = 'foldhowl-head';
  headGroup.position.set(1.2, 0.85, 0);
  const skull = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.62, 0)), furMat);
  skull.scale.set(1.25, 0.92, 0.88);
  const snout = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.34, 1.15, 5)), furMat);
  snout.rotation.z = -Math.PI * 0.5;
  snout.position.set(0.88, -0.1, 0);
  const lowerJaw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.75, 0.18, 0.34)), darkVoidMat);
  lowerJaw.position.set(0.66, -0.32, 0);
  lowerJaw.name = 'foldhowl-jaw';
  headGroup.add(skull, snout, lowerJaw);

  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.22, 0.88, 4)), furMat);
    ear.position.set(-0.18, 0.72, side * 0.34);
    ear.rotation.x = side * 0.16;
    ear.rotation.z = -0.12;
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.09, 8, 8)), eyeGlowMat);
    eye.position.set(0.42, 0.12, side * 0.28);
    headGroup.add(ear, eye);
  }
  chestGroup.add(headGroup);

  // Four articulated quadrupedal limbs (front pair attached to chest, rear pair to hips)
  const buildLeg = (name: string, parent: THREE.Group, x: number, z: number) => {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(x, -0.55, z);
    const upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.24, 0.18, 1.15, 6)), furMat);
    upper.position.y = -0.52;
    upper.rotation.z = 0.16;
    const lower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.16, 0.11, 1.15, 6)), darkVoidMat);
    lower.position.set(-0.12, -1.52, 0);
    lower.rotation.z = -0.12;
    const paw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38, 0.16, 0.28)), furMat);
    paw.position.set(0.04, -2.05, 0);
    leg.add(upper, lower, paw);
    parent.add(leg);
    return leg;
  };

  const frontLegs = [
    buildLeg('foldhowl-leg-fl', chestGroup, 0.55, -0.54),
    buildLeg('foldhowl-leg-fr', chestGroup, 0.55, 0.54),
  ];
  const rearLegs = [
    buildLeg('foldhowl-leg-rl', hipGroup, -0.45, -0.48),
    buildLeg('foldhowl-leg-rr', hipGroup, -0.45, 0.48),
  ];

  // View-dependent contradictory architectural frame ("impossible corridor" inside Foldhowl)
  const contradictionPortal = new THREE.Group();
  contradictionPortal.name = 'foldhowl-contradiction-portal';
  contradictionPortal.position.set(-0.15, 0.15, 0);
  const frameOuter = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(1.15, 0.08, 4, 4)), portalFrameMat);
  frameOuter.rotation.z = Math.PI * 0.25;
  const frameInner = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.65, 1.45)), darkVoidMat);
  contradictionPortal.add(frameOuter, frameInner);

  wolfGroup.add(chestGroup, hipGroup, contradictionPortal);

  // ── Phase-Fail Horizontal Slice Echoes & Static Particles (Effects layer) ──
  const echoGroup = new THREE.Group();
  echoGroup.name = 'foldhowl-phase-echoes';
  effectsGroup.add(echoGroup);

  const sliceMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < SLICE_COUNT; i++) {
    const isCyan = i % 2 === 0;
    const w = 1.4 + (i % 4) * 0.65;
    const h = 0.09 + (i % 3) * 0.04;
    const d = 0.85 + (i % 2) * 0.35;
    const slice = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), isCyan ? cyanEchoMat : magentaEchoMat);
    slice.position.set(-1.5 + (i % 5) * 0.85, -1.3 + i * 0.34, ((i % 3) - 1) * 0.38);
    slice.name = `foldhowl-slice-${i}`;
    echoGroup.add(slice);
    sliceMeshes.push(slice);
  }

  const staticGeo = trackGeo(new THREE.BoxGeometry(0.06, 0.06, 0.06));
  const staticInst = new THREE.InstancedMesh(staticGeo, cyanEchoMat, STATIC_MOTE_COUNT);
  staticInst.name = 'foldhowl-static-motes';
  const moteBase: { x: number; y: number; z: number; phase: number }[] = [];
  for (let i = 0; i < STATIC_MOTE_COUNT; i++) {
    const u = (i * 0.6180339887) % 1;
    const v = ((i * 1.324717957) % 1) - 0.5;
    const w = ((i * 2.2469796) % 1) - 0.5;
    moteBase.push({ x: (u - 0.5) * 4.8, y: v * 2.8 + 0.1, z: w * 2.2, phase: i * 0.7 });
  }
  effectsGroup.add(staticInst);

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: FoldhowlAnimationState): void {
      const t = state.reducedMotion ? 0 : state.elapsed;
      effectsGroup.visible = state.effectsEnabled;

      const view = computeFoldhowlViewState(
        state.observerAzimuth,
        state.toyPhase,
        state.distortionLevel,
        state.reducedMotion,
      );

      // Apply view-dependent contradictory interior sector displacements
      chestGroup.position.set(
        0.75 + view.sectorAOffset[0],
        0.15 + view.sectorAOffset[1] + Math.sin(t * 1.1) * 0.05,
        view.sectorAOffset[2],
      );
      hipGroup.position.set(
        -1.15 + view.sectorBOffset[0],
        0.05 + view.sectorBOffset[1] - Math.sin(t * 1.1) * 0.05,
        view.sectorBOffset[2],
      );
      contradictionPortal.rotation.y = view.portalTilt;
      contradictionPortal.rotation.z = view.apparentDepthSign * 0.18;
      contradictionPortal.position.x = -0.15 + view.echoSplitX * 0.45;

      // Coherent lupine breathing & jaw motion
      lowerJaw.rotation.z = state.reducedMotion ? -0.1 : -0.12 - Math.abs(Math.sin(t * 1.8)) * 0.18;
      for (let i = 0; i < frontLegs.length; i++) {
        frontLegs[i].rotation.z = state.reducedMotion ? 0 : Math.sin(t * 1.4 + i * Math.PI) * 0.08;
      }
      for (let i = 0; i < rearLegs.length; i++) {
        rearLegs[i].rotation.z = state.reducedMotion ? 0 : Math.sin(t * 1.4 + (i + 1) * Math.PI) * 0.08;
      }

      eyeGlowMat.emissiveIntensity = state.refusing ? 0.35 : 1.75;

      if (!state.effectsEnabled) return;

      for (let i = 0; i < sliceMeshes.length; i++) {
        const s = sliceMeshes[i];
        const dir = i % 2 === 0 ? 1 : -1;
        const stutter = state.reducedMotion ? 0 : Math.sin(t * 3.4 + i * 1.3) * 0.22;
        s.position.x = -1.1 + (i % 5) * 0.72 + dir * view.echoSplitX + stutter;
        s.position.z = ((i % 3) - 1) * 0.35 + dir * view.sectorAOffset[2] * 0.6;
      }

      for (let i = 0; i < STATIC_MOTE_COUNT; i++) {
        const b = moteBase[i];
        const drift = state.reducedMotion ? 0 : Math.sin(t * 2.2 + b.phase) * 0.16;
        _dummy.position.set(b.x + drift, b.y, b.z + view.sectorBOffset[2] * 0.3);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(state.qualityTier === 'low' && i % 2 === 1 ? 0 : 1);
        _dummy.updateMatrix();
        staticInst.setMatrixAt(i, _dummy.matrix);
      }
      staticInst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const tx of textures) tx.dispose();
    },
  };
}
