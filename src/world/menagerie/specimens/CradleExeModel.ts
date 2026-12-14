import * as THREE from 'three';

export type CradleManifestationStage =
  | 'Dormant'
  | 'Initiating'
  | 'Forming'
  | 'Persistent'
  | 'Unstable'
  | 'Retiring';

export interface CradleExeAnimationState {
  elapsed: number;
  stage: CradleManifestationStage;
  stageProgress: number; // 0..1 within current stage
  melodyIndex: number;
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface CradleExeModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: CradleExeAnimationState): void;
  dispose(): void;
}

const CONSTRUCT_COUNT = 4;
const GLITCH_SHARD_COUNT = 48;
const _dummy = new THREE.Object3D();

function createEggshellTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const crack = ((x * 13 + y * 29) % 89) === 0 || ((x * 5 - y * 17 + 400) % 103) === 0;
      const speck = ((x * 37 + y * 19) % 17) < 3;
      if (crack) {
        data[i] = 88;
        data[i + 1] = 80;
        data[i + 2] = 74;
      } else if (speck) {
        data[i] = 186;
        data[i + 1] = 178;
        data[i + 2] = 158;
      } else {
        data[i] = 222;
        data[i + 1] = 214;
        data[i + 2] = 192;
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
 * Pure Three.js procedural model for 054 — Cradle.exe (Error-Shelter Spawner).
 * Zero museum/DOM dependencies so Museum and DEX//SCULPT share byte-identical source.
 */
export function createCradleExeModel(): CradleExeModelInstance {
  const root = new THREE.Group();
  root.name = 'cradle-exe-model-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'cradle-exe-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'cradle-exe-effects';
  root.add(anatomyGroup, effectsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  const shellTex = createEggshellTexture();
  textures.push(shellTex);

  const outerShellMat = trackMat(new THREE.MeshStandardMaterial({
    map: shellTex,
    color: 0xddd4bc,
    roughness: 0.78,
    metalness: 0.08,
    side: THREE.FrontSide,
  }));
  const innerCavityMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x241738,
    emissive: 0x4b2478,
    emissiveIntensity: 0.55,
    roughness: 0.65,
    side: THREE.BackSide,
  }));
  const rimShardMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xc2b89f,
    roughness: 0.82,
    metalness: 0.06,
  }));
  const shelterWallMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x8f7bc2,
    emissive: 0x5c3ea8,
    emissiveIntensity: 0.65,
    roughness: 0.35,
    transparent: true,
    opacity: 0.88,
  }));
  const constructMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xf4f0ff,
    emissive: 0xb79cff,
    emissiveIntensity: 1.35,
    roughness: 0.2,
    transparent: true,
    opacity: 0.9,
  }));
  const glitchMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xb67dff,
    transparent: true,
    opacity: 0.62,
  }));

  // ── Genuinely Fractured Hollow Egg Shell (open toward +Z / front-right) ──
  const eggGroup = new THREE.Group();
  eggGroup.name = 'cradle-exe-hollow-shell';
  eggGroup.position.set(0, 0.25, 0);
  anatomyGroup.add(eggGroup);

  // Open partial sphere leaving a large jagged viewing cavity facing +Z
  const outerGeo = trackGeo(new THREE.SphereGeometry(2.15, 28, 22, 2.25, Math.PI * 1.48, 0.16, Math.PI - 0.32));
  outerGeo.scale(1.0, 1.38, 1.0);
  const outerMesh = new THREE.Mesh(outerGeo, outerShellMat);
  outerMesh.name = 'cradle-exe-outer-shell';

  const innerGeo = trackGeo(new THREE.SphereGeometry(2.06, 28, 22, 2.25, Math.PI * 1.48, 0.16, Math.PI - 0.32));
  innerGeo.scale(1.0, 1.38, 1.0);
  const innerMesh = new THREE.Mesh(innerGeo, innerCavityMat);
  innerMesh.name = 'cradle-exe-inner-cavity';

  // Lower base nest of broken shell rubble anchoring the egg
  const baseNest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.75, 2.35, 0.55, 14)), rimShardMat);
  baseNest.position.y = -2.65;
  baseNest.name = 'cradle-exe-fracture-base';
  eggGroup.add(outerMesh, innerMesh, baseNest);

  // Jagged fracture teeth framing the split opening
  const toothGeo = trackGeo(new THREE.ConeGeometry(0.24, 0.72, 4));
  for (let i = 0; i < 14; i++) {
    const phi = i < 7 ? 2.25 : 2.25 + Math.PI * 1.48;
    const theta = 0.45 + (i % 7) * 0.34;
    const r = 2.12;
    const tooth = new THREE.Mesh(toothGeo, rimShardMat);
    tooth.position.set(
      -r * Math.cos(phi) * Math.sin(theta),
      r * 1.36 * Math.cos(theta),
      r * Math.sin(phi) * Math.sin(theta),
    );
    tooth.rotation.set((i % 3) * 0.4, phi, (i < 7 ? 1 : -1) * 0.65);
    eggGroup.add(tooth);
  }

  // ── Pooled Internal Miniature Shelter Fragment (inside cavity) ──
  const shelterGroup = new THREE.Group();
  shelterGroup.name = 'cradle-exe-shelter-fragment';
  shelterGroup.position.set(0, -0.55, 0.22);
  eggGroup.add(shelterGroup);

  const floorSlab = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.9, 0.14, 1.4)), shelterWallMat);
  floorSlab.position.y = -0.6;
  const backWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.7, 1.15, 0.12)), shelterWallMat);
  backWall.position.set(0, 0.05, -0.52);
  const sideWall = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 1.15, 1.2)), shelterWallMat);
  sideWall.position.set(-0.78, 0.05, 0.02);
  const pitchedRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(1.35, 0.75, 4)), shelterWallMat);
  pitchedRoof.position.set(0, 0.96, 0);
  pitchedRoof.rotation.y = Math.PI * 0.25;
  const windowLight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.42, 0.14)), constructMat);
  windowLight.position.set(0.25, 0.12, -0.46);
  const treeTrunk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 0.65, 6)), shelterWallMat);
  treeTrunk.position.set(0.72, -0.22, 0.25);
  const treeCanopy = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.28, 0)), constructMat);
  treeCanopy.position.set(0.72, 0.18, 0.25);
  shelterGroup.add(floorSlab, backWall, sideWall, pitchedRoof, windowLight, treeTrunk, treeCanopy);

  // ── Pooled Childlike Silhouettes inside cavity ──
  const constructPool: THREE.Group[] = [];
  const headGeo = trackGeo(new THREE.SphereGeometry(0.14, 10, 8));
  const torsoGeo = trackGeo(new THREE.CapsuleGeometry(0.12, 0.34, 4, 8));
  for (let i = 0; i < CONSTRUCT_COUNT; i++) {
    const fig = new THREE.Group();
    fig.name = `cradle-exe-construct-${i}`;
    const hd = new THREE.Mesh(headGeo, constructMat);
    hd.position.y = 0.38;
    const bd = new THREE.Mesh(torsoGeo, constructMat);
    fig.add(hd, bd);
    fig.position.set((i - 1.5) * 0.42, -0.25 + (i % 2) * 0.35, 0.1 + (i % 2) * 0.22);
    shelterGroup.add(fig);
    constructPool.push(fig);
  }

  // ── Glitch Dust / Error Fragments (Effects layer) ──
  const shardGeo = trackGeo(new THREE.BoxGeometry(0.12, 0.05, 0.12));
  const shardInst = new THREE.InstancedMesh(shardGeo, glitchMat, GLITCH_SHARD_COUNT);
  shardInst.name = 'cradle-exe-glitch-shards';
  effectsGroup.add(shardInst);

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: CradleExeAnimationState): void {
      const t = state.reducedMotion ? 0 : state.elapsed;
      effectsGroup.visible = state.effectsEnabled;

      // Compute stage-driven shelter visibility & stability
      let shelterScale = 0.32;
      let shelterOpacity = 0.25;
      let jitter = 0;

      if (state.stage === 'Dormant') {
        shelterScale = 0.35;
        shelterOpacity = 0.22;
      } else if (state.stage === 'Initiating') {
        shelterScale = 0.35 + state.stageProgress * 0.35;
        shelterOpacity = 0.35 + state.stageProgress * 0.35;
      } else if (state.stage === 'Forming') {
        shelterScale = 0.7 + state.stageProgress * 0.3;
        shelterOpacity = 0.7 + state.stageProgress * 0.25;
      } else if (state.stage === 'Persistent') {
        shelterScale = 1.0;
        shelterOpacity = 0.95;
      } else if (state.stage === 'Unstable') {
        shelterScale = 1.0 + Math.sin(t * 9.0) * 0.08;
        shelterOpacity = 0.68;
        jitter = state.reducedMotion ? 0.08 : Math.sin(t * 15.0) * 0.18;
      } else if (state.stage === 'Retiring') {
        shelterScale = Math.max(0.28, 1.0 - state.stageProgress * 0.72);
        shelterOpacity = Math.max(0.2, 0.85 - state.stageProgress * 0.65);
      }

      shelterWallMat.opacity = state.refusing ? 0.15 : shelterOpacity;
      constructMat.opacity = state.refusing ? 0.12 : Math.min(1, shelterOpacity + 0.12);
      innerCavityMat.emissiveIntensity = state.refusing ? 0.15 : 0.45 + shelterOpacity * 0.65;

      shelterGroup.scale.setScalar(shelterScale);
      shelterGroup.position.set(jitter, -0.55 + Math.sin(t * 0.9) * 0.05, 0.22);
      pitchedRoof.rotation.z = state.stage === 'Unstable' ? 0.26 : 0;

      for (let i = 0; i < CONSTRUCT_COUNT; i++) {
        const fig = constructPool[i];
        const flicker = state.stage === 'Unstable' && !state.reducedMotion
          ? Math.sin(t * 7.5 + i * 2.1) > -0.25
          : true;
        fig.visible = flicker && !state.refusing;
        fig.position.y = -0.25 + (i % 2) * 0.32 + Math.sin(t * 1.4 + i) * 0.06;
      }

      if (!state.effectsEnabled) return;

      for (let i = 0; i < GLITCH_SHARD_COUNT; i++) {
        const a = i * 2.399 + t * 0.45;
        const r = 1.3 + (i % 5) * 0.28;
        const y = -1.6 + ((i * 0.19 + t * 0.25) % 3.2);
        _dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r * 0.6 + 0.4);
        _dummy.rotation.set(0, a, t * 0.8);
        const s = state.qualityTier === 'low' && i % 2 === 1 ? 0 : (0.6 + shelterOpacity * 0.6);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        shardInst.setMatrixAt(i, _dummy.matrix);
      }
      shardInst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const tx of textures) tx.dispose();
    },
  };
}
