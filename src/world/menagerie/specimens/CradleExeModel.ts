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
  stageProgress: number;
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

const RUBBLE_COUNT = 48;
const REBAR_COUNT = 20;
const FLOATING_CHIP_COUNT = 14;
const SHARD_COUNT = 72;
const _dummy = new THREE.Object3D();

function createSoftGlowTexture(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const a = Math.pow(Math.max(0, 1 - r), 2.1);
      const i = (y * size + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(a * 255);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function createWeatheredEggshellTextures(): {
  map: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  const w = 512;
  const h = 512;
  const albedo = new Uint8Array(w * h * 4);
  const bump = new Uint8Array(w * h * 4);

  const grid = 8;
  const ptsX = new Float32Array(grid * grid);
  const ptsY = new Float32Array(grid * grid);
  let seed = 7717;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const rx = ((seed >>> 16) & 0xff) / 255;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const ry = ((seed >>> 16) & 0xff) / 255;
      ptsX[gy * grid + gx] = gx + 0.14 + rx * 0.72;
      ptsY[gy * grid + gx] = gy + 0.14 + ry * 0.72;
    }
  }

  for (let y = 0; y < h; y++) {
    const py = (y / h) * grid;
    const cy = Math.floor(py);
    const ny = y / h;
    for (let x = 0; x < w; x++) {
      const px = (x / w) * grid;
      const cx = Math.floor(px);
      let d1 = 99;
      let d2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        const nyIdx = (cy + oy + grid) % grid;
        const wy = cy + oy < 0 ? -grid : cy + oy >= grid ? grid : 0;
        for (let ox = -1; ox <= 1; ox++) {
          const nxIdx = (cx + ox + grid) % grid;
          const wx = cx + ox < 0 ? -grid : cx + ox >= grid ? grid : 0;
          const d = Math.hypot(ptsX[nyIdx * grid + nxIdx] + wx - px, ptsY[nyIdx * grid + nxIdx] + wy - py);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }

      const i = (y * w + x) * 4;
      const edge = d2 - d1;
      const crack = edge < 0.042;
      const moss = ny > 0.74 && d1 < 0.34;
      const speck = ((x * 37 + y * 19) % 19) < 3;

      if (crack) {
        albedo[i] = 66;
        albedo[i + 1] = 58;
        albedo[i + 2] = 52;
        bump[i] = 32;
      } else if (moss) {
        albedo[i] = 154;
        albedo[i + 1] = 172;
        albedo[i + 2] = 132;
        bump[i] = 148;
      } else if (speck) {
        albedo[i] = 198;
        albedo[i + 1] = 190;
        albedo[i + 2] = 168;
        bump[i] = 166;
      } else {
        albedo[i] = 230;
        albedo[i + 1] = 222;
        albedo[i + 2] = 200;
        bump[i] = 156;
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
 * Analytically builds a smooth-edged double-walled hollow fractured eggshell where every
 * latitude ring terminates EXACTLY on the continuous jagged fracture contour (ZERO stair-stepping).
 */
function buildSmoothJaggedFracturedEggGeometry(): THREE.BufferGeometry {
  const latSegs = 54;
  const lonSegs = 48;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const vOpenStart = 0.14;
  const vOpenEnd = 0.9;

  const evalOpeningHalfPhi = (vLat: number): number => {
    if (vLat <= vOpenStart || vLat >= vOpenEnd) return 0;
    const f = (vLat - vOpenStart) / (vOpenEnd - vOpenStart);
    const base = Math.sin(f * Math.PI) * 0.92;
    const jag =
      Math.sin(f * Math.PI * 7.0) * 0.09 +
      Math.cos(f * Math.PI * 15.0) * 0.05 +
      Math.sin(f * Math.PI * 23.0) * 0.03;
    return Math.max(0.02, base + jag);
  };

  const evalEggPoint = (vLat: number, phi: number, radiusScale: number): [number, number, number] => {
    const v = vLat * Math.PI;
    const y = Math.cos(v) * 1.94;
    const eggWidth = Math.sin(v) * (1.28 + 0.22 * (1 - Math.cos(v)));
    const x = Math.sin(phi) * eggWidth * radiusScale;
    const z = Math.cos(phi) * eggWidth * radiusScale;
    return [x, y, z];
  };

  const stride = lonSegs + 1;
  // Layer 0: outer wall, Layer 1: inner wall
  for (let layer = 0; layer < 2; layer++) {
    const rScale = layer === 0 ? 1.0 : 0.89;
    for (let i = 0; i <= latSegs; i++) {
      const v = i / latSegs;
      const halfOpen = evalOpeningHalfPhi(v);
      const phiStart = halfOpen;
      const phiEnd = Math.PI * 2 - halfOpen;
      for (let j = 0; j <= lonSegs; j++) {
        const u = j / lonSegs;
        const phi = phiStart + u * (phiEnd - phiStart);
        const [x, y, z] = evalEggPoint(v, phi, rScale);
        positions.push(x, y, z);
        uvs.push(u, v);
      }
    }
  }

  const layerVerts = (latSegs + 1) * stride;
  for (let i = 0; i < latSegs; i++) {
    for (let j = 0; j < lonSegs; j++) {
      // Outer quad
      const a0 = i * stride + j;
      const b0 = a0 + 1;
      const d0 = (i + 1) * stride + j;
      const e0 = d0 + 1;
      indices.push(a0, d0, b0, b0, d0, e0);

      // Inner quad
      const a1 = layerVerts + a0;
      const b1 = layerVerts + b0;
      const d1 = layerVerts + d0;
      const e1 = layerVerts + e0;
      indices.push(a1, b1, d1, b1, e1, d1);
    }

    // Bridge exact left & right jagged fracture rims cleanly from outer to inner wall
    const aL0 = i * stride;
    const dL0 = (i + 1) * stride;
    const aL1 = layerVerts + aL0;
    const dL1 = layerVerts + dL0;
    indices.push(aL0, aL1, dL0, dL0, aL1, dL1);

    const aR0 = i * stride + lonSegs;
    const dR0 = (i + 1) * stride + lonSegs;
    const aR1 = layerVerts + aR0;
    const dR1 = layerVerts + dR0;
    indices.push(aR0, dR0, aR1, dR0, dR1, aR1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createHolographicAuraShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPresence: { value: 0.7 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uPresence;
      varying vec2 vUv;

      void main() {
        vec2 c = vUv - 0.5;
        float r = length(c * vec2(1.15, 0.85));
        float glow = smoothstep(0.5, 0.08, r);
        float scan = sin(vUv.y * 46.0 - uTime * 3.0) * 0.5 + 0.5;
        float alpha = glow * (0.15 + scan * 0.22) * uPresence;
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.48, 0.28, 0.96), vec3(0.84, 0.68, 1.0), scan);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function buildChildConstruct(mat: THREE.Material, geoList: { dispose(): void }[]): {
  group: THREE.Group;
  torsoPivot: THREE.Group;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const group = new THREE.Group();
  const torsoPivot = new THREE.Group();
  torsoPivot.position.y = 0.08;
  group.add(torsoPivot);

  const headGeo = new THREE.SphereGeometry(0.072, 10, 8);
  const torsoGeo = new THREE.CylinderGeometry(0.048, 0.064, 0.2, 8);
  const limbGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.15, 6);
  limbGeo.translate(0, -0.065, 0);
  geoList.push(headGeo, torsoGeo, limbGeo);

  const head = new THREE.Mesh(headGeo, mat);
  head.position.y = 0.2;
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), mat);
  hairCap.position.set(0, 0.215, -0.01);
  geoList.push(hairCap.geometry);
  const torso = new THREE.Mesh(torsoGeo, mat);
  torso.position.y = 0.04;
  const leftArm = new THREE.Mesh(limbGeo, mat);
  leftArm.position.set(-0.068, 0.12, 0);
  leftArm.rotation.z = 0.45;
  const rightArm = new THREE.Mesh(limbGeo, mat);
  rightArm.position.set(0.068, 0.12, 0);
  rightArm.rotation.z = -0.45;
  torsoPivot.add(head, hairCap, torso, leftArm, rightArm);

  const leftLeg = new THREE.Mesh(limbGeo, mat);
  leftLeg.position.set(-0.032, 0.06, 0);
  const rightLeg = new THREE.Mesh(limbGeo, mat);
  rightLeg.position.set(0.032, 0.06, 0);
  group.add(leftLeg, rightLeg);
  return { group, torsoPivot, leftArm, rightArm, leftLeg, rightLeg };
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

  const softGlowTex = track(createSoftGlowTexture());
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
      emissiveIntensity: 0.58,
      roughness: 0.68,
    }),
  );

  const rebarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3f434a,
      roughness: 0.56,
      metalness: 0.74,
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
      emissiveIntensity: 1.45,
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
      opacity: 0.88,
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

  const shellGroup = new THREE.Group();
  shellGroup.name = 'cradle-fractured-shell';
  shellGroup.position.y = 0.28;
  anatomyGroup.add(shellGroup);

  shellGroup.add(new THREE.Mesh(track(buildSmoothJaggedFracturedEggGeometry()), shellMat));

  const innerCore = new THREE.Mesh(track(new THREE.SphereGeometry(1.12, 20, 16)), innerCavernMat);
  innerCore.scale.set(0.92, 1.32, 0.58);
  innerCore.position.set(0, 0, -0.35);
  shellGroup.add(innerCore);

  // Shattered base rubble & asymmetric bent structural struts/rebar
  const rubbleGeo = track(new THREE.DodecahedronGeometry(0.18, 0));
  const rubbleInst = new THREE.InstancedMesh(rubbleGeo, shellMat, RUBBLE_COUNT);
  rubbleInst.name = 'cradle-shattered-rubble';
  for (let i = 0; i < RUBBLE_COUNT; i++) {
    const a = (i / RUBBLE_COUNT) * Math.PI * 2;
    const rad = 1.02 + (i % 5) * 0.2;
    _dummy.position.set(Math.cos(a) * rad, -1.62 + (i % 3) * 0.04, Math.sin(a) * rad);
    _dummy.rotation.set(i * 0.4, a, i * 0.3);
    _dummy.scale.set(1.25, 0.4, 1.0);
    _dummy.updateMatrix();
    rubbleInst.setMatrixAt(i, _dummy.matrix);
  }
  rubbleInst.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rubbleInst);

  const rebarCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.5, 0),
    new THREE.Vector3(0.06, -0.1, 0.04),
    new THREE.Vector3(-0.05, 0.3, -0.03),
    new THREE.Vector3(0.08, 0.58, 0.05),
  ]);
  const rebarGeo = track(new THREE.TubeGeometry(rebarCurve, 8, 0.022, 5, false));
  const rebarInst = new THREE.InstancedMesh(rebarGeo, rebarMat, REBAR_COUNT);
  rebarInst.name = 'cradle-structural-rebar';
  for (let i = 0; i < REBAR_COUNT; i++) {
    const a = -1.35 + (i / Math.max(1, REBAR_COUNT - 1)) * 2.7;
    const rad = 1.08 + (i % 3) * 0.14;
    _dummy.position.set(Math.sin(a) * rad, -1.36 + (i % 4) * 0.05, Math.cos(a) * rad * 0.88);
    _dummy.rotation.set(0.36 + (i % 5) * 0.12, a, (i % 2 === 0 ? 1 : -1) * (0.42 + (i % 4) * 0.11));
    _dummy.scale.set(1, 0.85 + (i % 3) * 0.22, 1);
    _dummy.updateMatrix();
    rebarInst.setMatrixAt(i, _dummy.matrix);
  }
  rebarInst.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rebarInst);

  // Hanging jagged ceramic fracture teeth at upper arch
  const toothGeo = track(new THREE.ConeGeometry(0.08, 0.34, 4));
  toothGeo.rotateX(Math.PI);
  for (let tIdx = 0; tIdx < 5; tIdx++) {
    const tooth = new THREE.Mesh(toothGeo, shellMat);
    tooth.position.set(-0.36 + tIdx * 0.18, 1.56 - Math.abs(tIdx - 2) * 0.06, 0.72);
    tooth.rotation.z = (tIdx - 2) * 0.08;
    shellGroup.add(tooth);
  }

  // Floating detached shell chips near the fracture rim
  const chipGeo = track(new THREE.TetrahedronGeometry(0.11, 0));
  const chipInst = new THREE.InstancedMesh(chipGeo, shellMat, FLOATING_CHIP_COUNT);
  chipInst.name = 'cradle-floating-chips';
  chipInst.frustumCulled = false;
  anatomyGroup.add(chipInst);

  // Detailed 3-story glowing violet holographic nursery cutaway
  const shelterGroup = new THREE.Group();
  shelterGroup.name = 'cradle-manifested-shelter';
  shelterGroup.position.set(0, -0.15, 0.14);
  anatomyGroup.add(shelterGroup);

  const floorGeo = track(new THREE.BoxGeometry(1.18, 0.05, 0.62));
  const wallGeo = track(new THREE.BoxGeometry(0.05, 0.56, 0.56));
  const railGeo = track(new THREE.BoxGeometry(1.06, 0.14, 0.025));
  const stairGeo = track(new THREE.BoxGeometry(0.16, 0.58, 0.12));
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

    const rail = new THREE.Mesh(railGeo, shelterMat);
    rail.position.set(0, y + 0.09, 0.28);
    rail.scale.set(wScale, 1, 1);
    shelterGroup.add(rail);

    if (level < 2) {
      const stair = new THREE.Mesh(stairGeo, shelterMat);
      stair.position.set(level === 0 ? 0.34 : -0.34, y + 0.29, 0.02);
      stair.rotation.z = level === 0 ? 0.42 : -0.42;
      shelterGroup.add(stair);
    }

    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(wallGeo, shelterMat);
      wall.position.set(side * 0.55 * wScale, y + 0.28, -0.02);
      shelterGroup.add(wall);

      const lamp = new THREE.Mesh(lampGeo, lampMat);
      lamp.position.set(side * 0.36 * wScale, y + 0.18, 0.14);
      shelterGroup.add(lamp);
    }

    if (level < 2) {
      const desk = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.14, 0.16)), shelterMat);
      desk.position.set(level === 0 ? 0.22 : -0.22, y + 0.09, -0.06);
      shelterGroup.add(desk);
    }
  }

  const atticRoof = new THREE.Mesh(roofGeo, shelterMat);
  atticRoof.position.set(0, 1.05, 0);
  shelterGroup.add(atticRoof);

  const constructs: {
    group: THREE.Group;
    torsoPivot: THREE.Group;
    leftArm: THREE.Mesh;
    rightArm: THREE.Mesh;
    leftLeg: THREE.Mesh;
    rightLeg: THREE.Mesh;
  }[] = [];
  const constructAnchors: [number, number, number][] = [
    [-0.18, -0.55, 0.16],
    [0.24, 0.03, 0.15],
    [-0.04, 0.61, 0.12],
  ];
  for (let c = 0; c < constructAnchors.length; c++) {
    const fig = buildChildConstruct(constructMat, disposables);
    fig.group.position.set(...constructAnchors[c]);
    shelterGroup.add(fig.group);
    constructs.push(fig);
  }

  // GLSL feathered violet volumetric holographic aura + 72 drifting pixel glitch shards
  const auraMat = track(createHolographicAuraShaderMaterial());
  const auraPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(2.3, 3.1)), auraMat);
  auraPlane.position.set(0, 0.18, 0.22);
  effectsGroup.add(auraPlane);

  const shardGeo = track(new THREE.PlaneGeometry(0.28, 0.045));
  const shardInst = new THREE.InstancedMesh(shardGeo, glitchMat, SHARD_COUNT);
  shardInst.name = 'cradle-glitch-shards';
  shardInst.frustumCulled = false;
  effectsGroup.add(shardInst);

  // Drifting violet lullaby light-motes rising from the fractured egg
  const MOTE_COUNT = 120;
  const motePositions = new Float32Array(MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(MOTE_COUNT * 3);
  for (let i = 0; i < MOTE_COUNT; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rad = 0.25 + ((i * 19) % 100) * 0.011;
    moteSeeds[i * 3] = Math.cos(a) * rad;
    moteSeeds[i * 3 + 1] = -0.8 + ((i * 29) % 100) * 0.026;
    moteSeeds[i * 3 + 2] = 0.15 + Math.sin(a) * rad * 0.65;
    motePositions[i * 3] = moteSeeds[i * 3];
    motePositions[i * 3 + 1] = moteSeeds[i * 3 + 1];
    motePositions[i * 3 + 2] = moteSeeds[i * 3 + 2];
  }
  const moteGeo = track(new THREE.BufferGeometry());
  const moteAttr = new THREE.BufferAttribute(motePositions, 3);
  moteGeo.setAttribute('position', moteAttr);
  const moteMat = track(
    new THREE.PointsMaterial({
      color: 0xd4b2ff,
      map: softGlowTex,
      size: 0.14,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const lullabyMotes = new THREE.Points(moteGeo, moteMat);
  lullabyMotes.name = 'cradle-lullaby-motes';
  effectsGroup.add(lullabyMotes);

  const update = (_dt: number, state: CradleExeAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;

    const tremor = (state.stage === 'Unstable' ? 0.035 : 0.012) * motion;
    shellGroup.rotation.z = Math.sin(t * 2.1 * motion) * tremor;
    shellGroup.rotation.y = Math.cos(t * 1.4 * motion) * tremor * 1.4;

    for (let i = 0; i < FLOATING_CHIP_COUNT; i++) {
      const a = -0.8 + (i / FLOATING_CHIP_COUNT) * 1.6;
      const y = -0.6 + (i % 7) * 0.34 + Math.sin(t * 1.3 * motion + i) * 0.07;
      _dummy.position.set(Math.sin(a) * 1.18, y, Math.cos(a) * 1.12);
      _dummy.rotation.set(t * 0.5 * motion + i, i, t * 0.3 * motion);
      _dummy.scale.setScalar(0.75 + (i % 3) * 0.2);
      _dummy.updateMatrix();
      chipInst.setMatrixAt(i, _dummy.matrix);
    }
    chipInst.instanceMatrix.needsUpdate = true;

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

    auraMat.uniforms.uTime.value = t * motion;
    auraMat.uniforms.uPresence.value = presence;

    shelterMat.opacity = 0.25 + presence * 0.56;
    shelterMat.emissiveIntensity = 0.35 + presence * 0.85;
    lampMat.emissiveIntensity = (0.45 + presence * 1.15) * (0.85 + Math.sin(t * 7.0) * instability * 0.35);
    shelterGroup.scale.setScalar(0.82 + presence * 0.22);

    constructMat.opacity = 0.2 + presence * 0.75;
    for (let c = 0; c < constructs.length; c++) {
      const fig = constructs[c];
      const [bx, by, bz] = constructAnchors[c];
      const pace = c === 0 ? Math.sin(t * 0.85 * motion) * 0.18 : 0;
      const jitterX = Math.sin(t * (9.5 + c * 3.1) * motion) * instability * 0.18;
      fig.group.position.set(bx + pace + jitterX, by + Math.sin(t * 1.8 * motion + c) * 0.035, bz);
      fig.group.rotation.y = Math.sin(t * 1.2 * motion + c * 1.5) * 0.36;
      fig.torsoPivot.rotation.z = Math.sin(t * 1.4 * motion + c) * 0.08;
      fig.leftArm.rotation.z = 0.45 + Math.sin(t * (2.4 + c * 0.5) * motion + c) * (c === 1 ? 0.55 : 0.35);
      fig.rightArm.rotation.z = -0.45 - Math.cos(t * (2.1 + c * 0.4) * motion + c) * 0.38;
      const walkSwing = c === 0 ? Math.sin(t * 2.6 * motion) * 0.32 : Math.sin(t * 1.2 * motion + c) * 0.08;
      fig.leftLeg.rotation.x = walkSwing;
      fig.rightLeg.rotation.x = -walkSwing;
    }

    if (state.effectsEnabled) {
      const count = state.qualityTier === 'low' ? 32 : SHARD_COUNT;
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

      const activeMotes = state.qualityTier === 'low' ? 50 : MOTE_COUNT;
      moteGeo.setDrawRange(0, activeMotes);
      for (let i = 0; i < activeMotes; i++) {
        const rise = ((moteSeeds[i * 3 + 1] + t * 0.38 * motion + 2.4) % 2.6) - 0.85;
        motePositions[i * 3] = moteSeeds[i * 3] + Math.sin(t * 1.1 * motion + i) * 0.14;
        motePositions[i * 3 + 1] = rise;
        motePositions[i * 3 + 2] = moteSeeds[i * 3 + 2] + Math.cos(t * 0.95 * motion + i) * 0.12;
      }
      moteAttr.needsUpdate = true;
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
