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

const BODY_SEGMENTS = 136;
const BODY_RADIAL = 10;
const BLADE_COUNT = 120;
const COLLAR_BLADES = 26;
const FROST_COUNT = 68;
const STREAM_COUNT = 9;
const MIST_COUNT = 260;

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

/**
 * Evaluates Skymourn's monumental coiling S-curve spine from u = 0 (head/neck crest)
 * to u = 1 (lower tapering tail).
 */
function sampleSkymournSpine(
  u: number,
  t: number,
  attention: number,
  refusing: boolean,
  reducedMotion: boolean,
  out: THREE.Vector3,
): THREE.Vector3 {
  const motion = reducedMotion ? 0.1 : 1.0;
  const phase = t * 0.42 * motion;
  // Ascending helical / S-curve monument: head aloft at (+0.2, +4.7, +0.9), coiling downward to -5.6
  const y = 4.75 - u * 10.4 + Math.sin(u * 3.1 + phase * 0.7) * 0.28 * motion;
  const coilRadius = (0.85 + Math.sin(u * Math.PI * 0.92) * 2.55) * (1.0 - u * 0.35);
  const angle = u * Math.PI * 2.55 + Math.sin(phase) * 0.14 * motion + (refusing ? 0.55 : 0);
  const x = Math.sin(angle) * coilRadius + Math.sin(u * 2.2) * 0.45;
  const z = Math.cos(angle) * coilRadius * 0.78 - 0.5 + attention * (1.0 - u) * 0.55;
  return out.set(x, y, z);
}

function bodyRadiusAt(u: number): number {
  const neck = Math.exp(-Math.pow((u - 0.12) / 0.14, 2)) * 0.22;
  const base = 0.72 * (1.0 - Math.pow(u, 1.25) * 0.78);
  return Math.max(0.11, base + neck);
}

function createObsidianEmberTexture(): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const row = y % 8;
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (row === 2 && x >= 54 && x < 74) {
        data[idx] = 184; data[idx + 1] = 73; data[idx + 2] = 24; data[idx + 3] = 255;
      } else if (row === 5 && x >= 46 && x < 82) {
        data[idx] = 104; data[idx + 1] = 36; data[idx + 2] = 11; data[idx + 3] = 255;
      } else {
        data[idx] = 0; data[idx + 1] = 0; data[idx + 2] = 0; data[idx + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createSharpBladeGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.24, 1.45, 4);
  geo.scale(0.52, 1.0, 1.35);
  geo.translate(0, 0.55, 0);
  return geo;
}

function createMaskGeometry(): THREE.BufferGeometry {
  // Smooth teardrop/ovoid mask tapering cleanly to a narrowed chin
  const geo = new THREE.SphereGeometry(0.92, 36, 28);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    // Taper lower hemisphere toward chin, broaden upper brow slightly
    const yNorm = y / 0.92;
    const widthScale = yNorm < 0 ? 1.0 + yNorm * 0.46 : 1.0 + yNorm * 0.08;
    x *= 0.92 * widthScale;
    const yScaled = y * 1.34;
    // Flatten back of mask, keep smooth convex front
    z = z < 0 ? z * 0.24 : z * 0.56;
    pos.setXYZ(i, x, yScaled, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const STREAM_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const STREAM_FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform float uTime;
uniform float uOpacity;
uniform vec3 uColor;
void main() {
  float scroll = fract(vUv.y * 3.5 + uTime * 0.55);
  float streakA = sin(vUv.x * 28.0) * 0.5 + 0.5;
  float streakB = sin(vUv.x * 53.0 + 1.7) * 0.5 + 0.5;
  float pulse = 0.55 + 0.45 * sin(scroll * 6.28318);
  float edgeX = sin(vUv.x * 3.14159);
  float fadeY = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.05, vUv.y);
  float alpha = edgeX * edgeX * fadeY * (0.35 + 0.65 * streakA * streakB) * pulse * uOpacity;
  gl_FragColor = vec4(uColor, alpha);
}
`;

export function createSkymournModel(): SkymournModelInstance {
  const root = new THREE.Group();
  root.name = 'drk-014-skymourn';
  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'skymourn-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'skymourn-effects';
  root.add(anatomyGroup, effectsGroup);

  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  // 1. Deforming obsidian serpentine core body
  const ringStride = BODY_RADIAL + 1;
  const vertCount = (BODY_SEGMENTS + 1) * ringStride;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= BODY_SEGMENTS; i++) {
    const u = i / BODY_SEGMENTS;
    for (let j = 0; j <= BODY_RADIAL; j++) {
      const idx = i * ringStride + j;
      uvs[idx * 2] = j / BODY_RADIAL;
      uvs[idx * 2 + 1] = u * 8.0;
    }
  }
  for (let i = 0; i < BODY_SEGMENTS; i++) {
    for (let j = 0; j < BODY_RADIAL; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const bodyGeo = track(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  bodyGeo.setAttribute('position', posAttr);
  bodyGeo.setAttribute('normal', normAttr);
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  bodyGeo.setIndex(indices);

  const emberTex = track(createObsidianEmberTexture());
  const obsidianMat = track(new THREE.MeshStandardMaterial({
    name: 'skymourn-obsidian',
    color: '#0c1017',
    emissiveMap: emberTex,
    emissive: new THREE.Color('#c8541c'),
    emissiveIntensity: 0.45,
    metalness: 0.55,
    roughness: 0.26,
    flatShading: true,
  }));
  const bodyMesh = new THREE.Mesh(bodyGeo, obsidianMat);
  bodyMesh.name = 'skymourn-serpentine-body';
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  anatomyGroup.add(bodyMesh);

  // 2. Jagged overlapping black obsidian blades (body + collar)
  const bladeGeo = track(createSharpBladeGeometry());
  const bladeMat = track(new THREE.MeshStandardMaterial({
    name: 'skymourn-obsidian-blade',
    color: '#090c12',
    metalness: 0.65,
    roughness: 0.22,
    flatShading: true,
  }));
  const bodyBlades = new THREE.InstancedMesh(bladeGeo, bladeMat, BLADE_COUNT);
  bodyBlades.name = 'skymourn-obsidian-blades';
  anatomyGroup.add(bodyBlades);

  // 3. Irregular white frost/rime crystalline dorsal ridges (visible even with effects OFF)
  const frostGeo = track(new THREE.ConeGeometry(0.22, 0.72, 5));
  frostGeo.translate(0, 0.3, 0);
  const frostMat = track(new THREE.MeshStandardMaterial({
    name: 'skymourn-frost-rime',
    color: '#e1effa',
    emissive: '#3b6c8c',
    emissiveIntensity: 0.16,
    roughness: 0.34,
    metalness: 0.15,
    flatShading: true,
  }));
  const frostRidges = new THREE.InstancedMesh(frostGeo, frostMat, FROST_COUNT);
  frostRidges.name = 'skymourn-frost-ridges';
  anatomyGroup.add(frostRidges);

  // 4. Bone-white smooth mask face + recessed dark eye sockets + obsidian head collar
  const headGroup = new THREE.Group();
  headGroup.name = 'skymourn-head-crest';
  anatomyGroup.add(headGroup);

  const maskGeo = track(createMaskGeometry());
  const maskMat = track(new THREE.MeshStandardMaterial({
    name: 'skymourn-bone-mask',
    color: '#eef4fb',
    emissive: '#223042',
    emissiveIntensity: 0.08,
    roughness: 0.24,
    metalness: 0.06,
  }));
  const maskMesh = new THREE.Mesh(maskGeo, maskMat);
  maskMesh.name = 'skymourn-white-mask';
  maskMesh.castShadow = true;
  headGroup.add(maskMesh);

  // Deeply recessed dark eye sockets (slightly mournfully angled)
  const eyeGeo = track(new THREE.SphereGeometry(0.16, 16, 12));
  eyeGeo.scale(0.85, 1.35, 0.42);
  const eyeMat = track(new THREE.MeshStandardMaterial({
    name: 'skymourn-eye-socket',
    color: '#05070b',
    roughness: 0.9,
    metalness: 0.0,
  }));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.34, 0.16, 0.45);
  leftEye.rotation.set(0.08, -0.22, -0.18);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.34, 0.16, 0.45);
  rightEye.rotation.set(0.08, 0.22, 0.18);
  headGroup.add(leftEye, rightEye);

  // Subtle deep amber glint inside sockets (matches owner-03 close-up)
  const glintGeo = track(new THREE.SphereGeometry(0.042, 10, 8));
  const glintMat = track(new THREE.MeshBasicMaterial({
    name: 'skymourn-eye-glint',
    color: '#d46b26',
  }));
  const glintL = new THREE.Mesh(glintGeo, glintMat);
  glintL.position.set(-0.33, 0.15, 0.46);
  const glintR = new THREE.Mesh(glintGeo, glintMat);
  glintR.position.set(0.33, 0.15, 0.46);
  headGroup.add(glintL, glintR);

  // Radiating obsidian blade cowl sweeping backward behind the bone-white mask
  const collarBlades = new THREE.InstancedMesh(bladeGeo, bladeMat, COLLAR_BLADES);
  collarBlades.name = 'skymourn-collar-blades';
  for (let c = 0; c < COLLAR_BLADES; c++) {
    const frac = c / (COLLAR_BLADES - 1);
    const angle = -Math.PI * 0.72 + frac * Math.PI * 1.44;
    const rad = 0.62 + (c % 2) * 0.14;
    _pos.set(Math.sin(angle) * rad, Math.cos(angle) * rad * 1.15 + 0.18, -0.18 - (c % 3) * 0.14);
    // Sweep backward (-Z) and slightly outward
    _euler.set(-1.12 - (c % 2) * 0.14, Math.sin(angle) * 0.28, -angle * 0.42);
    _quat.setFromEuler(_euler);
    const s = 0.88 + Math.cos(angle * 0.5) * 0.42;
    _scale.set(0.85, s * 1.35, 1.05);
    _mat4.compose(_pos, _quat, _scale);
    collarBlades.setMatrixAt(c, _mat4);
  }
  collarBlades.instanceMatrix.needsUpdate = true;
  headGroup.add(collarBlades);

  // 5. Effects group: descending vertical icy-blue weeping streams + frost sublimation mist
  const streamUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.72 },
    uColor: { value: new THREE.Color('#66d9ff') },
  };
  const streamMat = track(new THREE.ShaderMaterial({
    name: 'skymourn-weeping-streams',
    uniforms: streamUniforms,
    vertexShader: STREAM_VERTEX,
    fragmentShader: STREAM_FRAGMENT,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  }));

  const streamAnchors: Array<{ u: number; offsetX: number; offsetY: number; offsetZ: number; height: number; width: number }> = [
    { u: 0.0, offsetX: -0.34, offsetY: -0.05, offsetZ: 0.44, height: 6.4, width: 0.22 }, // left eye tear stream
    { u: 0.0, offsetX: 0.34, offsetY: -0.05, offsetZ: 0.44, height: 6.4, width: 0.22 }, // right eye tear stream
    { u: 0.0, offsetX: 0.0, offsetY: -0.95, offsetZ: 0.22, height: 7.2, width: 0.34 }, // mask chin stream
    { u: 0.22, offsetX: 0.0, offsetY: -0.35, offsetZ: 0.0, height: 5.2, width: 0.42 },
    { u: 0.38, offsetX: 0.0, offsetY: -0.3, offsetZ: 0.0, height: 4.8, width: 0.38 },
    { u: 0.52, offsetX: 0.0, offsetY: -0.25, offsetZ: 0.0, height: 4.4, width: 0.34 },
    { u: 0.68, offsetX: 0.0, offsetY: -0.2, offsetZ: 0.0, height: 3.8, width: 0.28 },
    { u: 0.82, offsetX: 0.0, offsetY: -0.15, offsetZ: 0.0, height: 3.2, width: 0.22 },
    { u: 0.92, offsetX: 0.0, offsetY: -0.1, offsetZ: 0.0, height: 2.4, width: 0.16 },
  ];
  const streamMeshes: THREE.Mesh[] = [];
  for (let s = 0; s < STREAM_COUNT; s++) {
    const cfg = streamAnchors[s];
    const planeGeo = track(new THREE.PlaneGeometry(cfg.width, cfg.height, 1, 8));
    // Shift pivot to top edge so stream hangs downward under gravity
    planeGeo.translate(0, -cfg.height * 0.5, 0);
    const mesh = new THREE.Mesh(planeGeo, streamMat);
    mesh.name = `skymourn-weeping-stream-${s}`;
    effectsGroup.add(mesh);
    streamMeshes.push(mesh);
  }

  const mistPositions = new Float32Array(MIST_COUNT * 3);
  const mistOffsets = new Float32Array(MIST_COUNT * 3);
  for (let i = 0; i < MIST_COUNT; i++) {
    const ang = i * 2.39996;
    const rad = 0.75 + (i % 10) * 0.16;
    mistOffsets[i * 3] = Math.cos(ang) * rad;
    mistOffsets[i * 3 + 1] = ((i % 9) - 4) * 0.18;
    mistOffsets[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const mistGeo = track(new THREE.BufferGeometry());
  const mistPosAttr = new THREE.BufferAttribute(mistPositions, 3);
  mistPosAttr.setUsage(THREE.DynamicDrawUsage);
  mistGeo.setAttribute('position', mistPosAttr);
  const mistMat = track(new THREE.PointsMaterial({
    name: 'skymourn-frost-mist',
    color: '#cdeeff',
    size: 0.11,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const mistPoints = new THREE.Points(mistGeo, mistMat);
  mistPoints.name = 'skymourn-frost-mist';
  effectsGroup.add(mistPoints);

  const updateGeometry = (state: SkymournAnimationState) => {
    const t = state.elapsed;
    const att = state.attentionShift;
    const red = state.reducedMotion;
    const thermal = state.thermalShift;

    // 1. Deform serpentine body
    for (let i = 0; i <= BODY_SEGMENTS; i++) {
      const u = i / BODY_SEGMENTS;
      const uNext = Math.min(1.0, u + 0.008);
      sampleSkymournSpine(u, t, att, state.refusing, red, _p);
      sampleSkymournSpine(uNext, t, att, state.refusing, red, _pNext);
      if (uNext === u) {
        sampleSkymournSpine(u - 0.008, t, att, state.refusing, red, _pNext);
        _tangent.subVectors(_p, _pNext).normalize();
      } else {
        _tangent.subVectors(_pNext, _p).normalize();
      }
      _side.crossVectors(_tangent, _up);
      if (_side.lengthSq() < 0.001) _side.crossVectors(_tangent, _ref);
      _side.normalize();
      _normal.crossVectors(_side, _tangent).normalize();

      const rad = bodyRadiusAt(u);
      for (let j = 0; j <= BODY_RADIAL; j++) {
        const theta = (j / BODY_RADIAL) * Math.PI * 2;
        const cs = Math.cos(theta);
        const sn = Math.sin(theta);
        const idx = i * ringStride + j;
        positions[idx * 3] = _p.x + (_side.x * cs + _normal.x * sn) * rad;
        positions[idx * 3 + 1] = _p.y + (_side.y * cs + _normal.y * sn) * rad;
        positions[idx * 3 + 2] = _p.z + (_side.z * cs + _normal.z * sn) * rad;

        _tmpV.set(
          _side.x * cs + _normal.x * sn,
          _side.y * cs + _normal.y * sn,
          _side.z * cs + _normal.z * sn,
        ).normalize();
        normals[idx * 3] = _tmpV.x;
        normals[idx * 3 + 1] = _tmpV.y;
        normals[idx * 3 + 2] = _tmpV.z;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    // Thermal balance: cooler amplifies frost rime; warmer amplifies restrained ventral ember
    obsidianMat.emissiveIntensity = Math.max(0.18, 0.42 + thermal * 0.45);
    frostMat.emissiveIntensity = Math.max(0.08, 0.18 - thermal * 0.14);

    // 2. Position bone-white mask cleanly forward of the neck crest so the chin never clips
    sampleSkymournSpine(0.0, t, att, state.refusing, red, _p);
    headGroup.position.copy(_p);
    headGroup.position.y += 0.42;
    headGroup.position.z += 0.72;
    headGroup.rotation.set(
      0.14 - att * 0.08,
      (state.refusing ? -0.45 : Math.sin(t * (red ? 0.1 : 0.38)) * 0.14) + att * 0.12,
      Math.sin(t * (red ? 0.05 : 0.27)) * 0.04,
    );

    // 3. Update overlapping jagged black obsidian blades along body
    for (let b = 0; b < BLADE_COUNT; b++) {
      const u = 0.03 + (b / (BLADE_COUNT - 1)) * 0.92;
      sampleSkymournSpine(u, t, att, state.refusing, red, _p);
      sampleSkymournSpine(Math.min(1, u + 0.008), t, att, state.refusing, red, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_tangent, _up);
      if (_side.lengthSq() < 0.001) _side.crossVectors(_tangent, _ref);
      _side.normalize();
      _normal.crossVectors(_side, _tangent).normalize();

      const rad = bodyRadiusAt(u);
      const ringAng = ((b * 137.5) * Math.PI) / 180;
      const cs = Math.cos(ringAng);
      const sn = Math.sin(ringAng);
      _pos.copy(_p)
        .addScaledVector(_side, cs * rad * 0.85)
        .addScaledVector(_normal, sn * rad * 0.85);

      _basis.makeBasis(_side, _normal, _tangent);
      _quat.setFromRotationMatrix(_basis);
      // Angle blades backward along the body
      _euler.set(-0.68, ringAng * 0.4, cs * 0.55);
      _extraQuat.setFromEuler(_euler);
      _quat.multiply(_extraQuat);

      const s = Math.max(0.28, (1.0 - u * 0.72) * (0.85 + (b % 3) * 0.24));
      _scale.set(s, s * 1.15, s);
      _mat4.compose(_pos, _quat, _scale);
      bodyBlades.setMatrixAt(b, _mat4);
    }
    bodyBlades.instanceMatrix.needsUpdate = true;

    // 4. Update white frost/rime crystalline dorsal ridges
    for (let f = 0; f < FROST_COUNT; f++) {
      const u = 0.04 + (f / (FROST_COUNT - 1)) * 0.88;
      sampleSkymournSpine(u, t, att, state.refusing, red, _p);
      sampleSkymournSpine(Math.min(1, u + 0.008), t, att, state.refusing, red, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_tangent, _up);
      if (_side.lengthSq() < 0.001) _side.crossVectors(_tangent, _ref);
      _side.normalize();
      _normal.crossVectors(_side, _tangent).normalize();

      const rad = bodyRadiusAt(u);
      const lateral = ((f % 3) - 1) * 0.32;
      _pos.copy(_p)
        .addScaledVector(_normal, rad * 0.82)
        .addScaledVector(_side, lateral * rad);
      _basis.makeBasis(_tangent, _normal, _side);
      _quat.setFromRotationMatrix(_basis);
      const fs = Math.max(0.22, (1.0 - u * 0.75) * (0.7 + (f % 4) * 0.18) * (1.0 - thermal * 0.15));
      _scale.set(fs, fs * 1.1, fs);
      _mat4.compose(_pos, _quat, _scale);
      frostRidges.setMatrixAt(f, _mat4);
    }
    frostRidges.instanceMatrix.needsUpdate = true;

    // 5. Effects layer: descending vertical icy-blue weeping streams & frost mist
    effectsGroup.visible = state.effectsEnabled;
    if (state.effectsEnabled) {
      streamUniforms.uTime.value = red ? 0 : t;
      streamUniforms.uOpacity.value = Math.max(0.25, 0.7 - thermal * 0.28);

      for (let s = 0; s < STREAM_COUNT; s++) {
        const cfg = streamAnchors[s];
        const mesh = streamMeshes[s];
        if (s < 3) {
          // Eye & chin tear streams anchored in head space, hanging straight down in world -Y
          _tmpV.set(cfg.offsetX, cfg.offsetY, cfg.offsetZ).applyEuler(headGroup.rotation).add(headGroup.position);
          mesh.position.copy(_tmpV);
        } else {
          sampleSkymournSpine(cfg.u, t, att, state.refusing, red, _p);
          mesh.position.set(_p.x + cfg.offsetX, _p.y + cfg.offsetY, _p.z + cfg.offsetZ);
        }
        mesh.rotation.set(0, s * 0.35, 0);
      }

      const mistStep = state.qualityTier === 'low' ? 2 : 1;
      mistMat.opacity = Math.max(0.15, 0.42 - thermal * 0.18);
      for (let i = 0; i < MIST_COUNT; i += mistStep) {
        const u = (i % 130) / 129;
        sampleSkymournSpine(u, t, att, state.refusing, red, _p);
        const fall = red ? 0 : ((t * 0.45 + i * 0.13) % 1.4) * 0.6;
        mistPositions[i * 3] = _p.x + mistOffsets[i * 3];
        mistPositions[i * 3 + 1] = _p.y + mistOffsets[i * 3 + 1] - fall;
        mistPositions[i * 3 + 2] = _p.z + mistOffsets[i * 3 + 2];
      }
      mistPosAttr.needsUpdate = true;
    }
  };

  updateGeometry({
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
    update(_dt: number, state: SkymournAnimationState): void {
      updateGeometry(state);
    },
    dispose(): void {
      for (const d of disposables) d.dispose();
    },
  };
}
