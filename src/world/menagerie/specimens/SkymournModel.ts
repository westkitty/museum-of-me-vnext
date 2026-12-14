import * as THREE from 'three';

export interface SkymournAnimationState {
  elapsed: number;
  thermalShift: number; // -1 (cooler/frost) .. 0 (neutral) .. +1 (warmer/ember)
  attentionShift: number; // 0 .. 1 deliberate posture shift toward visitor
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface SkymournModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: SkymournAnimationState): void;
  dispose(): void;
}

const BODY_SEGMENTS = 160;
const BODY_RADIAL = 14;
const CORE_SEGMENTS = 120;
const CORE_RADIAL = 8;
const CROWN_BLADES = 64;
const BLADE_COUNT = 300;
const FROST_COUNT = 140;
const EYE_STREAM_COUNT = 8;
const COIL_CURTAIN_COUNT = 14;
const WISP_COUNT = 4;
const SNOW_COUNT = 420;

const _p = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _ref = new THREE.Vector3(0, 0, 1);
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _extraQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tmpV = new THREE.Vector3();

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

function createObsidianEmberTexture(): {
  map: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  const w = 256;
  const h = 256;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  const bump = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      const crackA = Math.abs(Math.sin(nx * 22 + Math.sin(ny * 17) * 1.4));
      const crackB = Math.abs(Math.cos(ny * 31 - Math.cos(nx * 19) * 1.2));
      const fissure = crackA * crackB;
      const ridge = 0.5 + 0.5 * Math.sin(nx * 44 + ny * 26);

      // Ventral side sits around u/nx near 0.25 or 0.75 in tube UV
      const ventralFactor = Math.max(0, Math.sin(nx * Math.PI * 2) * -0.5 + 0.5);
      const emberStrength = fissure < 0.055 ? (1 - fissure / 0.055) * (0.25 + ventralFactor * 0.95) : 0;

      const baseShade = 12 + Math.round(ridge * 16 + (fissure > 0.2 ? 6 : 0));
      albedo[i] = baseShade;
      albedo[i + 1] = baseShade + 2;
      albedo[i + 2] = baseShade + 7;
      albedo[i + 3] = 255;

      emissive[i] = Math.min(255, Math.round(emberStrength * 255));
      emissive[i + 1] = Math.min(255, Math.round(emberStrength * 112));
      emissive[i + 2] = Math.min(255, Math.round(emberStrength * 24));
      emissive[i + 3] = 255;

      const bumpVal = fissure < 0.08 ? 40 : Math.min(255, Math.round(135 + ridge * 95));
      bump[i] = bumpVal;
      bump[i + 1] = bumpVal;
      bump[i + 2] = bumpVal;
      bump[i + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, w, h, THREE.RGBAFormat);
  const emissiveMap = new THREE.DataTexture(emissive, w, h, THREE.RGBAFormat);
  const bumpMap = new THREE.DataTexture(bump, w, h, THREE.RGBAFormat);
  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 8);
    t.needsUpdate = true;
  }
  return { map, emissiveMap, bumpMap };
}

function createWaterfallStreakTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const vFade = Math.sin((y / (h - 1)) * Math.PI);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w;
      const streak =
        0.5 +
        0.3 * Math.sin(u * Math.PI * 16 + Math.sin((y / h) * Math.PI * 6) * 0.7) +
        0.2 * Math.cos(u * Math.PI * 28 - (y / h) * Math.PI * 10);
      const bright = Math.max(0, Math.min(1, streak)) * (0.35 + 0.65 * vFade);
      data[i] = Math.round(130 + bright * 115);
      data[i + 1] = Math.round(210 + bright * 45);
      data[i + 2] = 255;
      data[i + 3] = Math.round(bright * 235);
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Evaluates Skymourn's monumental coiling S-curve spine from u = 0 (head/neck crest)
 * to u = 1 (tapering tail), staying comfortably inside the 15x18x15 monumental enclosure.
 */
function sampleSkymournSpine(
  u: number,
  t: number,
  attention: number,
  refusing: boolean,
  reducedMotion: boolean,
  out: THREE.Vector3,
): THREE.Vector3 {
  const motion = reducedMotion ? 0.12 : 1.0;
  const phase = t * 0.44 * motion;
  const waveTravel = Math.sin(u * 4.2 - phase * 1.15) * 0.34 * motion;
  const y = 5.15 - u * 11.1 + Math.sin(u * 3.1 + phase * 0.72) * 0.32 * motion;
  const coilRadius = (0.95 + Math.sin(u * Math.PI * 0.9) * 2.85) * (1.0 - u * 0.32);
  const angle = u * Math.PI * 2.65 + Math.sin(phase) * 0.16 * motion + (refusing ? 0.58 : 0);
  const x = Math.sin(angle) * coilRadius + Math.sin(u * 2.3) * 0.45 + waveTravel * 0.45;
  const z = Math.cos(angle) * coilRadius * 0.8 - 0.55 + attention * (1.0 - u) * 0.62;
  return out.set(x, y, z);
}

/**
 * Sculpted porcelain teardrop Noh mask with convex forehead, cheekbones, pointed chin,
 * true carved recessed eye sockets, and beveled solid thickness shell.
 */
function buildSculptedPorcelainMaskGeometry(): THREE.BufferGeometry {
  const rows = 28;
  const cols = 32;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalMaskPoint = (vRow: number, uCol: number, backShell: boolean): [number, number, number] => {
    // vRow: 0 (forehead crown) -> 1 (pointed chin)
    // uCol: -1 (left cheek) -> +1 (right cheek)
    const yNorm = 1 - vRow * 2; // +1 top .. -1 bottom
    let widthProfile: number;
    if (vRow <= 0.42) {
      const tTop = (0.42 - vRow) / 0.42;
      widthProfile = Math.sqrt(Math.max(0.01, 1 - tTop * tTop)) * 1.02;
    } else {
      widthProfile = Math.pow(Math.max(0.02, 1 - (vRow - 0.42) / 0.58), 0.78) * 1.02;
    }

    const r = Math.abs(uCol);
    const phi = uCol * Math.PI * 0.5; // -PI/2 .. +PI/2 across front face
    const x = Math.sin(phi) * widthProfile * 0.78;
    const y = yNorm * 1.12 - Math.pow(r, 2.0) * 0.08 * (1 - vRow * 0.5);

    // Base convex dome
    let z = Math.cos(phi) * 0.44 * (0.55 + 0.45 * Math.sin(vRow * Math.PI));
    // Subtle brow ridge & chin point
    z += Math.exp(-Math.pow((vRow - 0.32) / 0.12, 2)) * 0.06;
    z += Math.exp(-Math.pow((vRow - 0.88) / 0.14, 2)) * 0.07;

    // Carve two true recessed almond eye sockets on the front surface
    if (!backShell) {
      const eyeY = 0.08;
      const eyeX = 0.28;
      const dLeft = Math.hypot((x + eyeX) / 0.135, (y - eyeY) / 0.175);
      const dRight = Math.hypot((x - eyeX) / 0.135, (y - eyeY) / 0.175);
      const eyeWell = Math.max(
        dLeft < 1 ? Math.pow(1 - dLeft * dLeft, 1.35) : 0,
        dRight < 1 ? Math.pow(1 - dRight * dRight, 1.35) : 0,
      );
      z -= eyeWell * 0.21;
    } else {
      z = -0.14 - Math.cos(phi) * 0.08;
    }

    return [x, y, z];
  };

  // Front shell vertices
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const [x, y, z] = evalMaskPoint(v, u, false);
      positions.push(x, y, z);
      uvs.push(c / cols, 1 - v);
    }
  }

  const frontStride = cols + 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * frontStride + c;
      const b = a + 1;
      const d = (r + 1) * frontStride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  // Back thickness cap so rear/side views see a solid sculpted porcelain mask
  const backOffset = positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const [x, y, z] = evalMaskPoint(v, u, true);
      positions.push(x, y, z);
      uvs.push(c / cols, 1 - v);
    }
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = backOffset + r * frontStride + c;
      const b = a + 1;
      const d = backOffset + (r + 1) * frontStride + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Multi-faceted jagged volcanic-glass crystal spear blade for crown and shingled body armor.
 */
function buildObsidianCrystalBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.16, 1.32, 5, 2);
  geo.translate(0, 0.56, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // Flatten into a sharp razor blade with curved swept-back tip
    const curve = (y / 1.32) * (y / 1.32) * 0.28;
    const pinch = 1 - Math.min(0.65, y * 0.32);
    pos.setXYZ(i, x * 0.72 * pinch, y, z * 1.48 - curve);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Craggy organic snow-shelf / frost-rime cluster geometry for dorsal coils.
 */
function buildFrostShelfGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.32, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const jagged = 0.8 + 0.42 * Math.sin(x * 11 + y * 9) * Math.cos(z * 13);
    pos.setXYZ(i, x * 1.35 * jagged, Math.max(-0.12, y * 0.68 * jagged), z * 1.15 * jagged);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createSkymournModel(): SkymournModelInstance {
  const root = new THREE.Group();
  root.name = 'skymourn-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'skymourn-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'skymourn-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const obsidianTex = createObsidianEmberTexture();
  track(obsidianTex.map);
  track(obsidianTex.emissiveMap);
  track(obsidianTex.bumpMap);
  const waterfallTex = track(createWaterfallStreakTexture());

  const obsidianBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: obsidianTex.map,
      emissive: 0xff7b28,
      emissiveMap: obsidianTex.emissiveMap,
      emissiveIntensity: 0.75,
      bumpMap: obsidianTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.34,
      metalness: 0.58,
    }),
  );

  const obsidianBladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b0e14,
      emissive: 0x080c12,
      emissiveIntensity: 0.2,
      roughness: 0.24,
      metalness: 0.74,
      flatShading: true,
    }),
  );

  const maskMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf6f3ec,
      emissive: 0x38455c,
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.06,
    }),
  );

  const eyeSocketMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x040609,
      roughness: 0.92,
      metalness: 0.05,
    }),
  );

  const eyeEmberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff9b3e,
      emissive: 0xff6a1a,
      emissiveIntensity: 1.15,
      roughness: 0.25,
    }),
  );

  const emberCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2a1008,
      emissive: 0xd9480f,
      emissiveIntensity: 0.42,
      roughness: 0.55,
    }),
  );

  const frostMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf4f9ff,
      emissive: 0x8bbde6,
      emissiveIntensity: 0.42,
      roughness: 0.58,
      metalness: 0.08,
      flatShading: true,
    }),
  );

  // 1. Main serpentine body mesh (deformed dynamically along spine)
  const bodyVertexCount = (BODY_SEGMENTS + 1) * (BODY_RADIAL + 1);
  const bodyPositions = new Float32Array(bodyVertexCount * 3);
  const bodyNormals = new Float32Array(bodyVertexCount * 3);
  const bodyUvs = new Float32Array(bodyVertexCount * 2);
  const bodyIndices: number[] = [];

  for (let i = 0; i <= BODY_SEGMENTS; i++) {
    const v = i / BODY_SEGMENTS;
    for (let j = 0; j <= BODY_RADIAL; j++) {
      const u = j / BODY_RADIAL;
      const idx = i * (BODY_RADIAL + 1) + j;
      bodyUvs[idx * 2] = u;
      bodyUvs[idx * 2 + 1] = v;
    }
  }
  for (let i = 0; i < BODY_SEGMENTS; i++) {
    for (let j = 0; j < BODY_RADIAL; j++) {
      const a = i * (BODY_RADIAL + 1) + j;
      const b = a + BODY_RADIAL + 1;
      const c = a + 1;
      const d = b + 1;
      bodyIndices.push(a, c, b, c, d, b);
    }
  }

  const bodyGeo = track(new THREE.BufferGeometry());
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPositions, 3));
  bodyGeo.setAttribute('normal', new THREE.BufferAttribute(bodyNormals, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUvs, 2));
  bodyGeo.setIndex(bodyIndices);

  const bodyMesh = new THREE.Mesh(bodyGeo, obsidianBodyMat);
  bodyMesh.name = 'skymourn-serpentine-body';
  bodyMesh.frustumCulled = false;
  anatomyGroup.add(bodyMesh);

  // 2. Ventral molten ember core tube nestled along the lower belly seam
  const coreVertexCount = (CORE_SEGMENTS + 1) * (CORE_RADIAL + 1);
  const corePositions = new Float32Array(coreVertexCount * 3);
  const coreNormals = new Float32Array(coreVertexCount * 3);
  const coreIndices: number[] = [];
  for (let i = 0; i < CORE_SEGMENTS; i++) {
    for (let j = 0; j < CORE_RADIAL; j++) {
      const a = i * (CORE_RADIAL + 1) + j;
      const b = a + CORE_RADIAL + 1;
      const c = a + 1;
      const d = b + 1;
      coreIndices.push(a, b, c, c, b, d);
    }
  }
  const coreGeo = track(new THREE.BufferGeometry());
  coreGeo.setAttribute('position', new THREE.BufferAttribute(corePositions, 3));
  coreGeo.setAttribute('normal', new THREE.BufferAttribute(coreNormals, 3));
  coreGeo.setIndex(coreIndices);
  const coreMesh = new THREE.Mesh(coreGeo, emberCoreMat);
  coreMesh.name = 'skymourn-ember-core';
  coreMesh.frustumCulled = false;
  anatomyGroup.add(coreMesh);

  // 3. Sculpted bone-white Noh mask + recessed obsidian eye sockets + ember glint cores + sweeping crown
  const headGroup = new THREE.Group();
  headGroup.name = 'skymourn-head';
  anatomyGroup.add(headGroup);

  const maskGeo = track(buildSculptedPorcelainMaskGeometry());
  const maskMesh = new THREE.Mesh(maskGeo, maskMat);
  maskMesh.name = 'skymourn-white-mask';
  headGroup.add(maskMesh);

  const socketGeo = track(new THREE.SphereGeometry(0.165, 16, 14));
  socketGeo.scale(0.86, 1.24, 0.45);
  const leftSocket = new THREE.Mesh(socketGeo, eyeSocketMat);
  leftSocket.position.set(-0.275, 0.08, 0.27);
  leftSocket.rotation.z = 0.14;
  const rightSocket = new THREE.Mesh(socketGeo, eyeSocketMat);
  rightSocket.position.set(0.275, 0.08, 0.27);
  rightSocket.rotation.z = -0.14;
  headGroup.add(leftSocket, rightSocket);

  const glintGeo = track(new THREE.SphereGeometry(0.042, 10, 10));
  const leftGlint = new THREE.Mesh(glintGeo, eyeEmberMat);
  leftGlint.position.set(-0.275, 0.075, 0.295);
  const rightGlint = new THREE.Mesh(glintGeo, eyeEmberMat);
  rightGlint.position.set(0.275, 0.075, 0.295);
  headGroup.add(leftGlint, rightGlint);

  // Massive jagged obsidian crystal crown & cheek-fin ruff strictly behind mask rim (z <= -0.24)
  const bladeGeo = track(buildObsidianCrystalBladeGeometry());
  const crownMesh = new THREE.InstancedMesh(bladeGeo, obsidianBladeMat, CROWN_BLADES);
  crownMesh.name = 'skymourn-crown-ruff';
  crownMesh.frustumCulled = false;
  headGroup.add(crownMesh);

  const crownSpecs = Array.from({ length: CROWN_BLADES }, (_, i) => {
    const tier = i % 3;
    const frac = i / CROWN_BLADES;
    // Fan predominantly across top crest and swept-back cheeks, leaving chin open for weeping curtain
    const angle = -Math.PI * 0.72 + frac * Math.PI * 1.44;
    const radial = 0.68 + tier * 0.16;
    const zBack = -0.22 - tier * 0.18;
    const scaleLen = (1.1 + tier * 0.48) * (0.75 + 0.35 * Math.cos(angle * 0.8));
    const scaleThick = 0.85 + tier * 0.22;
    const flare = 0.58 + tier * 0.24;
    return { angle, radial, zBack, scaleLen, scaleThick, flare };
  });

  // 4. Densely shingled jagged obsidian body blades (260 instances)
  const bodyBlades = new THREE.InstancedMesh(bladeGeo, obsidianBladeMat, BLADE_COUNT);
  bodyBlades.name = 'skymourn-obsidian-blades';
  bodyBlades.frustumCulled = false;
  anatomyGroup.add(bodyBlades);

  const bladeSpecs = Array.from({ length: BLADE_COUNT }, (_, i) => {
    const u = 0.025 + (i / BLADE_COUNT) * 0.94;
    const ringSlot = i % 7;
    // Distribute evenly around upper & lateral 280 deg arc with swept-back obsidian plumage
    const around = ((ringSlot - 3) * 0.68) + ((i * 1.37) % 0.45);
    const sweepBack = 1.05 + ((i * 7) % 5) * 0.06;
    const scale = (1.18 - u * 0.65) * (0.72 + ((i * 13) % 5) * 0.13);
    return { u, around, sweepBack, scale };
  });

  // 5. Organic dorsal snow-drift & rime frost shelves (140 instances)
  const frostGeo = track(buildFrostShelfGeometry());
  const frostRidges = new THREE.InstancedMesh(frostGeo, frostMat, FROST_COUNT);
  frostRidges.name = 'skymourn-frost-ridges';
  frostRidges.frustumCulled = false;
  anatomyGroup.add(frostRidges);

  const frostSpecs = Array.from({ length: FROST_COUNT }, (_, i) => ({
    u: 0.035 + (i / FROST_COUNT) * 0.92,
    sideShift: ((i % 3) - 1) * 0.24,
    rotY: (i * 1.1) % (Math.PI * 2),
    scale: (1.15 - (i / FROST_COUNT) * 0.62) * (0.7 + ((i * 7) % 4) * 0.16),
  }));

  // 6. Cascading glacial weeping curtains & soft snow (skymourn-effects)
  const streamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x9de6ff,
      map: waterfallTex,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );

  // Direct eye & chin tear curtains attached under headGroup
  const eyeStreamGeo = track(new THREE.PlaneGeometry(0.16, 4.8, 1, 14));
  const eyeStreamPos = eyeStreamGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < eyeStreamPos.count; i++) {
    const py = eyeStreamPos.getY(i);
    // Shift origin to top edge (y = 0 down to -4.8)
    eyeStreamPos.setY(i, py - 2.4);
  }
  eyeStreamGeo.computeVertexNormals();

  const eyeStreams: THREE.Mesh[] = [];
  for (let i = 0; i < EYE_STREAM_COUNT; i++) {
    const m = new THREE.Mesh(eyeStreamGeo, streamMat);
    const side = i < 3 ? -1 : i < 6 ? 1 : 0;
    const lane = i < 6 ? (i % 3) - 1 : i - 6.5;
    m.position.set(
      side === 0 ? lane * 0.14 : side * (0.275 + lane * 0.05),
      side === 0 ? -0.92 : -0.02,
      side === 0 ? 0.22 : 0.28,
    );
    m.rotation.y = side * 0.25 + lane * 0.18;
    m.scale.set(side === 0 ? 1.25 : 0.85, 0.85 + (i % 3) * 0.24, 1);
    headGroup.add(m);
    eyeStreams.push(m);
  }

  // Note: eyeStreams are in headGroup, so mirror effectsEnabled visibility on them directly
  const coilCurtainGeo = track(new THREE.PlaneGeometry(0.95, 5.4, 2, 12));
  const curtainPos = coilCurtainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < curtainPos.count; i++) {
    curtainPos.setY(i, curtainPos.getY(i) - 2.7);
  }
  coilCurtainGeo.computeVertexNormals();

  const coilCurtains: { mesh: THREE.Mesh; u: number; baseLength: number; yaw: number }[] = [];
  for (let i = 0; i < COIL_CURTAIN_COUNT; i++) {
    const m = new THREE.Mesh(coilCurtainGeo, streamMat);
    m.frustumCulled = false;
    const u = 0.12 + (i / COIL_CURTAIN_COUNT) * 0.72;
    const yaw = (i * 0.9) % Math.PI;
    m.rotation.y = yaw;
    effectsGroup.add(m);
    coilCurtains.push({ mesh: m, u, baseLength: 0.72 + (i % 4) * 0.22, yaw });
  }

  // Ethereal icy-blue atmospheric mist wisps (subtle vertical veils, no rigid rings)
  const wispMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x62cbff,
      map: waterfallTex,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
  );
  for (let w = 0; w < WISP_COUNT; w++) {
    const pts: THREE.Vector3[] = [];
    const baseAngle = w * (Math.PI * 0.5) + 0.4;
    for (let k = 0; k <= 20; k++) {
      const f = k / 20;
      const a = baseAngle + Math.sin(f * Math.PI * 1.5) * 0.45;
      const rad = 2.8 + Math.sin(f * Math.PI) * 0.9;
      pts.push(new THREE.Vector3(Math.sin(a) * rad, 4.2 - f * 9.8, Math.cos(a) * rad * 0.85));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = track(new THREE.TubeGeometry(curve, 32, 0.04, 5, false));
    const mesh = new THREE.Mesh(tube, wispMat);
    mesh.name = `skymourn-glacial-wisp-${w}`;
    effectsGroup.add(mesh);
  }

  // Soft radial frost snow particles
  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.2 + ((i * 19) % 100) * 0.036;
    snowSeeds[i * 3] = Math.cos(theta) * rad;
    snowSeeds[i * 3 + 1] = -6.0 + ((i * 37) % 120) * 0.1;
    snowSeeds[i * 3 + 2] = Math.sin(theta) * rad;
    snowPositions[i * 3] = snowSeeds[i * 3];
    snowPositions[i * 3 + 1] = snowSeeds[i * 3 + 1];
    snowPositions[i * 3 + 2] = snowSeeds[i * 3 + 2];
  }
  const snowGeo = track(new THREE.BufferGeometry());
  const snowAttr = new THREE.BufferAttribute(snowPositions, 3);
  snowGeo.setAttribute('position', snowAttr);
  const snowMat = track(
    new THREE.PointsMaterial({
      color: 0xdff4ff,
      map: softGlowTex,
      size: 0.24,
      transparent: true,
      opacity: 0.82,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'skymourn-frost-snow';
  effectsGroup.add(snowPoints);

  const update = (_dt: number, state: SkymournAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.12 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    for (const m of eyeStreams) m.visible = state.effectsEnabled;

    // Continuous downward scrolling glacial weep texture
    waterfallTex.offset.y = -(t * 0.55 * motion) % 1;

    // Thermal polarization modulation
    const warm = Math.max(0, state.thermalShift);
    const cool = Math.max(0, -state.thermalShift);
    obsidianBodyMat.emissiveIntensity = 0.45 + warm * 0.85 - cool * 0.24 + Math.sin(t * 1.4) * 0.06;
    emberCoreMat.emissiveIntensity = 0.35 + warm * 0.95 - cool * 0.2 + Math.sin(t * 1.9) * 0.08;
    eyeEmberMat.emissiveIntensity = 0.75 + warm * 1.15 + state.attentionShift * 0.5;
    frostMat.emissiveIntensity = 0.22 + cool * 0.52;
    streamMat.opacity = 0.6 + cool * 0.28 - warm * 0.12;
    snowMat.opacity = state.qualityTier === 'low' ? 0.45 : 0.78 + cool * 0.18;

    // 1. Deform serpentine body & inner ventral ember core along spine
    for (let i = 0; i <= BODY_SEGMENTS; i++) {
      const u = i / BODY_SEGMENTS;
      sampleSkymournSpine(u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, u + 0.008),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      // Muscular tapering obsidian body profile
      const radius = 0.88 * Math.pow(1.0 - u * 0.84, 0.72) + Math.sin(u * Math.PI) * 0.22;

      for (let j = 0; j <= BODY_RADIAL; j++) {
        const theta = (j / BODY_RADIAL) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        // Flatten belly slightly, sharpen dorsal crest
        const rx = radius * 0.92;
        const ry = radius * (sin > 0 ? 1.16 : 0.82);

        _pos
          .copy(_p)
          .addScaledVector(_side, cos * rx)
          .addScaledVector(_normal, sin * ry);

        const idx = i * (BODY_RADIAL + 1) + j;
        bodyPositions[idx * 3] = _pos.x;
        bodyPositions[idx * 3 + 1] = _pos.y;
        bodyPositions[idx * 3 + 2] = _pos.z;

        _tmpV
          .set(0, 0, 0)
          .addScaledVector(_side, cos)
          .addScaledVector(_normal, sin)
          .normalize();
        bodyNormals[idx * 3] = _tmpV.x;
        bodyNormals[idx * 3 + 1] = _tmpV.y;
        bodyNormals[idx * 3 + 2] = _tmpV.z;
      }
    }
    (bodyGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (bodyGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;

    for (let i = 0; i <= CORE_SEGMENTS; i++) {
      const u = i / CORE_SEGMENTS;
      sampleSkymournSpine(u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, u + 0.01),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const bodyRad = 0.88 * Math.pow(1.0 - u * 0.84, 0.72) + Math.sin(u * Math.PI) * 0.22;
      const coreRad = bodyRad * 0.15;
      _pos.copy(_p).addScaledVector(_normal, -bodyRad * 0.18);

      for (let j = 0; j <= CORE_RADIAL; j++) {
        const theta = (j / CORE_RADIAL) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const idx = i * (CORE_RADIAL + 1) + j;
        corePositions[idx * 3] = _pos.x + _side.x * cos * coreRad + _normal.x * sin * coreRad;
        corePositions[idx * 3 + 1] = _pos.y + _side.y * cos * coreRad + _normal.y * sin * coreRad;
        corePositions[idx * 3 + 2] = _pos.z + _side.z * cos * coreRad + _normal.z * sin * coreRad;

        _tmpV
          .set(0, 0, 0)
          .addScaledVector(_side, cos)
          .addScaledVector(_normal, sin)
          .normalize();
        coreNormals[idx * 3] = _tmpV.x;
        coreNormals[idx * 3 + 1] = _tmpV.y;
        coreNormals[idx * 3 + 2] = _tmpV.z;
      }
    }
    (coreGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (coreGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;

    // 2. Head mask orientation & symmetrical sweeping obsidian crown ruff
    sampleSkymournSpine(0, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
    headGroup.position.copy(_p).add(new THREE.Vector3(0, 0.22, 0.58));
    headGroup.scale.setScalar(1.32);
    headGroup.rotation.set(
      0.16 + Math.sin(t * 0.55 * motion) * 0.04 + state.attentionShift * 0.08,
      (state.refusing ? 0.65 : -0.18) + Math.sin(t * 0.32 * motion) * 0.1 - state.attentionShift * 0.06,
      Math.sin(t * 0.42 * motion) * 0.04,
    );

    for (let i = 0; i < CROWN_BLADES; i++) {
      const c = crownSpecs[i];
      const breathe = Math.sin(t * 1.15 * motion + i * 0.37) * 0.08;
      _pos.set(Math.sin(c.angle) * c.radial, Math.cos(c.angle) * c.radial * 1.15 + 0.08, c.zBack);
      _tmpV.set(Math.sin(c.angle) * (c.flare + breathe), Math.cos(c.angle) * (c.flare + breathe), -0.78).normalize();
      _quat.setFromUnitVectors(_up, _tmpV);
      _scale.set(c.scaleThick, c.scaleLen * (1 + cool * 0.12), c.scaleThick);
      _mat4.compose(_pos, _quat, _scale);
      crownMesh.setMatrixAt(i, _mat4);
    }
    crownMesh.instanceMatrix.needsUpdate = true;

    // 3. Densely shingled jagged obsidian body blades
    for (let i = 0; i < BLADE_COUNT; i++) {
      const b = bladeSpecs[i];
      sampleSkymournSpine(b.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, b.u + 0.01),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const bodyRad = 0.88 * Math.pow(1.0 - b.u * 0.84, 0.72) + Math.sin(b.u * Math.PI) * 0.22;
      const cos = Math.sin(b.around);
      const sin = Math.cos(b.around);

      _pos
        .copy(_p)
        .addScaledVector(_side, cos * bodyRad * 0.84)
        .addScaledVector(_normal, sin * bodyRad * 0.92);

      _basis.makeBasis(_side, _normal, _tangent);
      _quat.setFromRotationMatrix(_basis);
      _euler.set(b.sweepBack + Math.sin(t * 0.9 * motion + i) * 0.04, 0, -b.around * 0.82);
      _extraQuat.setFromEuler(_euler);
      _quat.multiply(_extraQuat);
      _scale.set(b.scale * 0.9, b.scale * (1.1 + cool * 0.16), b.scale * 1.05);
      _mat4.compose(_pos, _quat, _scale);
      bodyBlades.setMatrixAt(i, _mat4);
    }
    bodyBlades.instanceMatrix.needsUpdate = true;

    // 4. Organic dorsal snow-drift & frost shelves clinging atop upper coils
    for (let i = 0; i < FROST_COUNT; i++) {
      const f = frostSpecs[i];
      sampleSkymournSpine(f.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, f.u + 0.01),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const bodyRad = 0.88 * Math.pow(1.0 - f.u * 0.84, 0.72) + Math.sin(f.u * Math.PI) * 0.22;
      _pos
        .copy(_p)
        .addScaledVector(_up, bodyRad * 0.94)
        .addScaledVector(_side, f.sideShift * bodyRad);
      _euler.set(0.15, f.rotY + t * 0.05 * motion, 0);
      _quat.setFromEuler(_euler);
      const frostGrow = (1 + cool * 0.42 - warm * 0.22) * f.scale * 1.35;
      _scale.set(frostGrow * 1.15, frostGrow * 0.85, frostGrow * 1.1);
      _mat4.compose(_pos, _quat, _scale);
      frostRidges.setMatrixAt(i, _mat4);
    }
    frostRidges.instanceMatrix.needsUpdate = true;

    // 5. Dynamic coil-hung glacial waterfall curtains & falling frost snow
    if (state.effectsEnabled) {
      for (let i = 0; i < COIL_CURTAIN_COUNT; i++) {
        const cur = coilCurtains[i];
        sampleSkymournSpine(cur.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
        cur.mesh.position.set(_p.x, _p.y - 0.15, _p.z);
        cur.mesh.rotation.y = cur.yaw + Math.sin(t * 0.22 * motion + i) * 0.12;
        cur.mesh.scale.set(0.85 + (i % 3) * 0.22, cur.baseLength * (1 + cool * 0.25), 1);
      }

      const activeSnow = state.qualityTier === 'low' ? 160 : SNOW_COUNT;
      snowGeo.setDrawRange(0, activeSnow);
      for (let i = 0; i < activeSnow; i++) {
        const bx = snowSeeds[i * 3];
        const by = snowSeeds[i * 3 + 1];
        const bz = snowSeeds[i * 3 + 2];
        const fall = ((by - t * (0.68 + cool * 0.5) * motion + 18) % 12) - 6.0;
        const swirl = t * 0.28 * motion + i * 0.19;
        snowPositions[i * 3] = bx + Math.sin(swirl) * 0.38;
        snowPositions[i * 3 + 1] = fall;
        snowPositions[i * 3 + 2] = bz + Math.cos(swirl) * 0.38;
      }
      snowAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    thermalShift: 0,
    attentionShift: 0,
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
