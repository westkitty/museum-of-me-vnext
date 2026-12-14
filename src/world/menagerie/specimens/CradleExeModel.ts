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

const RUBBLE_COUNT = 36;
const REBAR_COUNT = 16;
const SHARD_COUNT = 64;
const _dummy = new THREE.Object3D();

function createWeatheredEggshellTextures(): {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  const w = 256;
  const h = 256;
  const albedo = new Uint8Array(w * h * 4);
  const bump = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      const crackA = Math.abs(Math.sin(nx * 19 + Math.sin(ny * 23) * 1.4));
      const crackB = Math.abs(Math.cos(ny * 27 - Math.cos(nx * 15) * 1.2));
      const crack = crackA * crackB < 0.036;
      const moss = ny > 0.72 && Math.sin(nx * 32 + ny * 18) > 0.35;
      const speck = ((x * 37 + y * 19) % 17) < 3;

      if (crack) {
        albedo[i] = 74;
        albedo[i + 1] = 66;
        albedo[i + 2] = 60;
        bump[i] = 40;
      } else if (moss) {
        albedo[i] = 164;
        albedo[i + 1] = 176;
        albedo[i + 2] = 142;
        bump[i] = 145;
      } else if (speck) {
        albedo[i] = 194;
        albedo[i + 1] = 186;
        albedo[i + 2] = 164;
        bump[i] = 165;
      } else {
        albedo[i] = 226;
        albedo[i + 1] = 218;
        albedo[i + 2] = 196;
        bump[i] = 155;
      }
      albedo[i + 3] = 255;
      bump[i + 1] = bump[i];
      bump[i + 2] = bump[i];
      bump[i + 3] = 255;
    }
  }
  const map = new THREE.DataTexture(albedo, w, h, THREE.RGBAFormat);
  const bumpMap = new THREE.DataTexture(bump, w, h, THREE.RGBAFormat);
  for (const t of [map, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }
  return { map, bumpMap };
}

/**
 * Builds a thick-walled hollow ovoid eggshell with an organic jagged fracture opening
 * across the front (+Z) so the 3-story violet sanctuary cutaway sits inside true shell depth.
 */
function buildThickFracturedEggGeometry(): THREE.BufferGeometry {
  const latSegs = 40;
  const lonSegs = 56;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const isInsideShell = (vLat: number, uLon: number): boolean => {
    const phi = (uLon - 0.5) * Math.PI * 2; // 0 is +Z front center
    const lat = (vLat - 0.5) * Math.PI; // -PI/2 bottom .. +PI/2 top
    const jag =
      Math.sin(lat * 7.5 + phi * 2.0) * 0.14 +
      Math.cos(lat * 13.0 - phi * 3.0) * 0.08 +
      Math.sin(lat * 21.0) * 0.04;
    const frontOpen = Math.abs(phi) < 0.88 + jag && vLat > 0.14 && vLat < 0.9;
    return !frontOpen;
  };

  const evalEggPoint = (vLat: number, uLon: number, radiusScale: number): [number, number, number] => {
    const v = vLat * Math.PI; // 0 top .. PI bottom
    const phi = (uLon - 0.5) * Math.PI * 2;
    const y = Math.cos(v) * 1.92;
    const eggWidth = Math.sin(v) * (1.28 + 0.22 * (1 - Math.cos(v)));
    const x = Math.sin(phi) * eggWidth * radiusScale;
    const z = Math.cos(phi) * eggWidth * radiusScale;
    return [x, y, z];
  };

  const stride = lonSegs + 1;
  // Outer wall (0) and inner wall (1)
  for (let layer = 0; layer < 2; layer++) {
    const rScale = layer === 0 ? 1.0 : 0.89;
    for (let i = 0; i <= latSegs; i++) {
      const v = i / latSegs;
      for (let j = 0; j <= lonSegs; j++) {
        const u = j / lonSegs;
        const [x, y, z] = evalEggPoint(v, u, rScale);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
  }

  const layerVerts = (latSegs + 1) * stride;
  for (let i = 0; i < latSegs; i++) {
    for (let j = 0; j < lonSegs; j++) {
      const vMid = (i + 0.5) / latSegs;
      const uMid = (j + 0.5) / lonSegs;
      if (!isInsideShell(vMid, uMid)) continue;

      // Outer quad
      const a0 = i * stride + j;
      const b0 = a0 + 1;
      const d0 = (i + 1) * stride + j;
      const e0 = d0 + 1;
      indices.push(a0, d0, b0, b0, d0, e0);

      // Inner quad (reversed winding)
      const a1 = layerVerts + a0;
      const b1 = layerVerts + b0;
      const d1 = layerVerts + d0;
      const e1 = layerVerts + e0;
      indices.push(a1, b1, d1, b1, e1, d1);

      // Bridge fracture rim where neighbors are open
      if (i > 0 && !isInsideShell((i - 0.5) / latSegs, uMid)) {
        indices.push(a0, b0, a1, b0, b1, a1);
      }
      if (i + 1 < latSegs && !isInsideShell((i + 1.5) / latSegs, uMid)) {
        indices.push(d0, d1, e0, e0, d1, e1);
      }
      if (!isInsideShell(vMid, ((j - 0.5 + lonSegs) % lonSegs) / lonSegs)) {
        indices.push(a0, a1, d0, d0, a1, d1);
      }
      if (!isInsideShell(vMid, ((j + 1.5) % lonSegs) / lonSegs)) {
        indices.push(b0, e0, b1, e0, e1, b1);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function buildChildConstruct(mat: THREE.Material, geoList: { dispose(): void }[]): THREE.Group {
  const fig = new THREE.Group();
  const headGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const torsoGeo = new THREE.CylinderGeometry(0.052, 0.068, 0.22, 8);
  const armGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6);
  geoList.push(headGeo, torsoGeo, armGeo);

  const head = new THREE.Mesh(headGeo, mat);
  head.position.y = 0.28;
  const torso = new THREE.Mesh(torsoGeo, mat);
  torso.position.y = 0.11;
  const leftArm = new THREE.Mesh(armGeo, mat);
  leftArm.position.set(-0.08, 0.15, 0);
  leftArm.rotation.z = 0.45;
  const rightArm = new THREE.Mesh(armGeo, mat);
  rightArm.position.set(0.08, 0.15, 0);
  rightArm.rotation.z = -0.45;
  fig.add(head, torso, leftArm, rightArm);
  return fig;
}

export function createCradleExeModel(): CradleExeModelInstance {
  const root = new THREE.Group();
  root.name = 'cradle-exe-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'cradle-exe-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'cradle-exe-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const eggTex = createWeatheredEggshellTextures();
  track(eggTex.map);
  track(eggTex.bumpMap);

  const shellMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: eggTex.map,
      bumpMap: eggTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.78,
      metalness: 0.08,
    }),
  );

  const innerCavernMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x201536,
      emissive: 0x3b1f66,
      emissiveIntensity: 0.55,
      roughness: 0.68,
    }),
  );

  const rebarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f434a,
      roughness: 0.58,
      metalness: 0.72,
    }),
  );

  const shelterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb99aff,
      emissive: 0x7c4dff,
      emissiveIntensity: 0.78,
      roughness: 0.25,
      transparent: true,
      opacity: 0.72,
    }),
  );

  const lampMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4e4ff,
      emissive: 0xd09cff,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );

  const constructMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xede6ff,
      emissive: 0x9b6eff,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      transparent: true,
      opacity: 0.86,
    }),
  );

  const glitchMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xc59eff,
      transparent: true,
      opacity: 0.75,
      side: THREE.DoubleSide,
    }),
  );

  // 1. Thick weathered fractured eggshell + inner void backdrop
  const shellGroup = new THREE.Group();
  shellGroup.name = 'cradle-fractured-shell';
  shellGroup.position.y = 0.28;
  anatomyGroup.add(shellGroup);

  const eggMesh = new THREE.Mesh(track(buildThickFracturedEggGeometry()), shellMat);
  shellGroup.add(eggMesh);

  const innerCore = new THREE.Mesh(track(new THREE.SphereGeometry(1.12, 20, 16)), innerCavernMat);
  innerCore.scale.set(0.92, 1.32, 0.58);
  innerCore.position.set(0, 0, -0.35);
  shellGroup.add(innerCore);

  // Shattered base rubble & exposed structural struts/rebar
  const rubbleGeo = track(new THREE.DodecahedronGeometry(0.18, 0));
  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, shellMat, RUBBLE_COUNT);
  rubbleInst.name = 'cradle-shattered-rubble';
  for (let i = 0; i < RUBBLE_COUNT; i++) {
    const a = (i / RUBBLE_COUNT) * Math.PI * 2;
    const rad = 1.05 + (i % 4) * 0.24;
    _dummy.position.set(Math.cos(a) * rad, -1.62 + (i % 2) * 0.04, Math.sin(a) * rad);
    _dummy.rotation.set(i * 0.4, a, i * 0.3);
    _dummy.scale.set(1.3, 0.42, 1.0);
    _dummy.updateMatrix();
    rubbleInst.setMatrixAt(i, _dummy.matrix);
  }
  rubbleInst.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rubbleInst);

  const rebarGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.95, 6));
  const rebarInst = new THREE.InstancedMesh(rebarGeo, rebarMat, REBAR_COUNT);
  rebarInst.name = 'cradle-structural-rebar';
  for (let i = 0; i < REBAR_COUNT; i++) {
    const a = -0.9 + (i / REBAR_COUNT) * 1.8;
    _dummy.position.set(Math.sin(a) * 1.15, -1.34, Math.cos(a) * 0.95);
    _dummy.rotation.set(0.35, a, (i % 2 === 0 ? 1 : -1) * 0.45);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    rebarInst.setMatrixAt(i, _dummy.matrix);
  }
  rebarInst.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rebarInst);

  // 2. 3-Story glowing violet-holographic nursery cutaway + 3 articulated constructs
  const shelterGroup = new THREE.Group();
  shelterGroup.name = 'cradle-manifested-shelter';
  shelterGroup.position.set(0, -0.15, 0.14);
  anatomyGroup.add(shelterGroup);

  const floorGeo = track(new THREE.BoxGeometry(1.18, 0.05, 0.62));
  const wallGeo = track(new THREE.BoxGeometry(0.05, 0.56, 0.56));
  const roofGeo = track(new THREE.ConeGeometry(0.86, 0.52, 4));
  roofGeo.rotateY(Math.PI * 0.25);
  const lampGeo = track(new THREE.CylinderGeometry(0.05, 0.08, 0.14, 8));

  for (let level = 0; level < 3; level++) {
    const y = -0.58 + level * 0.58;
    const wScale = level === 2 ? 0.78 : 1.0;
    const floor = new THREE.Mesh(floorGeo, shelterMat);
    floor.position.set(0, y, 0);
    floor.scale.set(wScale, 1, 1);
    shelterGroup.add(floor);

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(wallGeo, shelterMat);
      wall.position.set(side * 0.55 * wScale, y + 0.28, -0.02);
      shelterGroup.add(wall);

      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(side * 0.36 * wScale, y + 0.18, 0.14);
      shelterGroup.add(lamp);
    }
  }

  const atticRoof = new THREE.Mesh(roofGeo, shelterMat);
  atticRoof.position.set(0, 1.05, 0);
  shelterGroup.add(atticRoof);

  const constructs: THREE.Group[] = [];
  const constructAnchors: [number, number, number][] = [
    [-0.18, -0.55, 0.16],
    [0.24, 0.03, 0.15],
    [-0.04, 0.61, 0.12],
  ];
  for (let c = 0; c < constructAnchors.length; c++) {
    const fig = buildChildConstruct(constructMat, disposables);
    fig.position.set(...constructAnchors[c]);
    shelterGroup.add(fig);
    constructs.push(fig);
  }

  // 3. Digital glitch shards & fractured telemetry (effectsGroup)
  const shardGeo = track(new THREE.PlaneGeometry(0.28, 0.045));
  const shardInst = new THREE.InstancedMesh(shardGeo, glitchMat, SHARD_COUNT);
  shardInst.name = 'cradle-glitch-shards';
  shardInst.frustumCulled = false;
  effectsGroup.add(shardInst);

  const update = (_dt: number, state: CradleExeAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;

    // Subtle perpetual hatching tremor of fractured egg shell
    const tremor = (state.stage === 'Unstable' ? 0.035 : 0.012) * motion;
    shellGroup.rotation.z = Math.sin(t * 2.1 * motion) * tremor;
    shellGroup.rotation.y = Math.cos(t * 1.4 * motion) * tremor * 1.4;

    let presence = 0.38;
    let instability = 0.08;
    switch (state.stage) {
      case 'Dormant':
        presence = 0.25;
        instability = 0.05;
        break;
      case 'Initiating':
        presence = 0.35 + state.stageProgress * 0.35;
        instability = 0.14;
        break;
      case 'Forming':
        presence = 0.7 + state.stageProgress * 0.28;
        instability = 0.12;
        break;
      case 'Persistent':
        presence = 1.0;
        instability = 0.1;
        break;
      case 'Unstable':
        presence = 0.85 - state.stageProgress * 0.25;
        instability = 0.45 + state.stageProgress * 0.45;
        break;
      case 'Retiring':
        presence = Math.max(0.18, (1.0 - state.stageProgress) * 0.65);
        instability = 0.35;
        break;
    }

    if (state.refusing) {
      presence = 0.18;
      instability = 0.6;
    }

    shelterMat.opacity = 0.25 + presence * 0.56;
    shelterMat.emissiveIntensity = 0.35 + presence * 0.85;
    lampMat.emissiveIntensity = (0.45 + presence * 1.15) * (0.85 + Math.sin(t * 7.0) * instability * 0.35);
    shelterGroup.scale.setScalar(0.82 + presence * 0.22);

    constructMat.opacity = 0.2 + presence * 0.75;
    for (let c = 0; c < constructs.length; c++) {
      const fig = constructs[c];
      const [bx, by, bz] = constructAnchors[c];
      const jitterX = Math.sin(t * (9.5 + c * 3.1) * motion) * instability * 0.18;
      fig.position.set(bx + jitterX, by + Math.sin(t * 1.8 * motion + c) * 0.03, bz);
      fig.rotation.y = Math.sin(t * 1.2 * motion + c * 1.5) * 0.28;
    }

    if (state.effectsEnabled) {
      const count = state.qualityTier === 'low' ? 28 : SHARD_COUNT;
      shardInst.count = count;
      for (let i = 0; i < count; i++) {
        const y = -1.1 + (i / count) * 2.55;
        const x = Math.sin(t * 2.6 * motion + i * 1.9) * (0.55 + instability * 0.65);
        const z = 0.45 + Math.cos(i * 2.7) * 0.58;
        _dummy.position.set(x, y, z);
        _dummy.rotation.set(0, Math.sin(i) * 0.3, 0);
        _dummy.scale.set(0.5 + (i % 4) * 0.35, 0.8 + instability * 0.5, 1);
        _dummy.updateMatrix();
        shardInst.setMatrixAt(i, _dummy.matrix);
      }
      shardInst.instanceMatrix.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    stage: 'Persistent',
    stageProgress: 0.5,
    melodyIndex: 0,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  });

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update,
    dispose() {
      for (const d of disposables) d.dispose();
      disposables.length = 0;
    },
  };
}
