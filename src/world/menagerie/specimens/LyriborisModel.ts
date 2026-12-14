import * as THREE from 'three';

export interface LyriborisAnimationState {
  elapsed: number;
  resonanceIntensity: number;
  pitchNormalized: number;
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface LyriborisModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: LyriborisAnimationState): void;
  dispose(): void;
}

const RIBBON_SEGMENTS = 144;
const PROFILE_POINTS = 10;
const RIDGE_COUNT = 43;
const ANTENNA_COUNT = 28;
const ARC_COUNT = 6;
const DUST_COUNT = 240;

const _p = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tmpV = new THREE.Vector3();

function createRibbonStripeTexture(): THREE.DataTexture {
  const w = 256;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  const stripes = 32;
  const sw = w / stripes;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const stripe = Math.floor(x / sw);
      const even = stripe % 2 === 0;
      let r = 123;
      let g = 143;
      let b = 163;
      if (y < 4 || (y >= 29 && y < 32) || y >= 60) {
        r = 51; g = 67; b = 84; // dark longitudinal plate seam
      } else if (y >= 33 && y < 59) {
        if (even) { r = 42; g = 232; b = 216; } // turquoise harmonic stripe
        else { r = 24; g = 40; b = 62; } // deep navy band
      } else {
        if (even) { r = 151; g = 172; b = 192; } // slate-silver dorsal armor
        else { r = 101; g = 120; b = 140; }
      }
      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createRibbonEmissiveTexture(): THREE.DataTexture {
  const w = 256;
  const h = 64;
  const data = new Uint8Array(w * h * 4);
  const stripes = 32;
  const sw = w / stripes;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const stripe = Math.floor(x / sw);
      const even = stripe % 2 === 0;
      const idx = (y * w + x) * 4;
      if (even && y >= 34 && y < 58) {
        data[idx] = 37; data[idx + 1] = 228; data[idx + 2] = 212; data[idx + 3] = 255;
      } else {
        data[idx] = 4; data[idx + 1] = 9; data[idx + 2] = 16; data[idx + 3] = 255;
      }
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Evaluates the continuous Lyriboris spine curve at normalized parameter u in [0, 1].
 * Left shoulder rises into a high arch, then descends into tapering sinuous waves.
 */
function sampleLyriborisSpine(
  u: number,
  t: number,
  resonance: number,
  refusing: boolean,
  reducedMotion: boolean,
  out: THREE.Vector3,
): THREE.Vector3 {
  const motion = reducedMotion ? 0.12 : 1.0;
  const x = (u - 0.5) * 12.4;
  // High arch near u = 0.24, tapering harmonic waves toward u = 1.0
  const arch = Math.exp(-Math.pow((u - 0.23) / 0.17, 2)) * 2.15;
  const taper = 1.0 - u * 0.72;
  const waveFreq = 13.5;
  const waveSpeed = refusing ? 1.4 : 2.6 + resonance * 3.8;
  const waveAmp = (0.36 + resonance * 0.28) * taper * motion;
  const y = arch - 0.55 + Math.sin(u * waveFreq - t * waveSpeed) * waveAmp;
  const zAmp = (0.55 + resonance * 0.35) * (0.35 + 0.65 * Math.sin(u * Math.PI)) * motion;
  const z = Math.sin(u * 8.2 - t * (waveSpeed * 0.72)) * zAmp + (refusing ? Math.cos(u * 3.1) * 0.45 : 0);
  return out.set(x, y, z);
}

function ribbonHalfWidth(u: number): number {
  const shoulder = Math.exp(-Math.pow((u - 0.18) / 0.2, 2)) * 0.48;
  const base = 0.68 * (1.0 - Math.pow(u, 1.35) * 0.84);
  return Math.max(0.08, base + shoulder);
}

function ribbonHalfThickness(u: number): number {
  return Math.max(0.03, 0.14 * (1.0 - u * 0.76));
}

export function createLyriborisModel(): LyriborisModelInstance {
  const root = new THREE.Group();
  root.name = 'drk-032-lyriboris';
  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'lyriboris-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'lyriboris-effects';
  root.add(anatomyGroup, effectsGroup);

  const disposables: Array<{ dispose(): void }> = [];
  const track = <T extends { dispose(): void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  // 1. Continuous deforming thickened ribbon mesh
  const ringStride = PROFILE_POINTS + 1;
  const vertCount = (RIBBON_SEGMENTS + 1) * ringStride;
  const positions = new Float32Array(vertCount * 3);
  const normals = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  // Cross-section profile: flattened hexagonal/oval ribbon (width along side, thickness along normal)
  const profileSide = new Float32Array(ringStride);
  const profileNorm = new Float32Array(ringStride);
  for (let j = 0; j <= PROFILE_POINTS; j++) {
    const theta = (j / PROFILE_POINTS) * Math.PI * 2;
    profileSide[j] = Math.cos(theta);
    profileNorm[j] = Math.sin(theta);
  }

  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const u = i / RIBBON_SEGMENTS;
    for (let j = 0; j <= PROFILE_POINTS; j++) {
      const idx = i * ringStride + j;
      uvs[idx * 2] = u * 2.0;
      uvs[idx * 2 + 1] = j / PROFILE_POINTS;
    }
  }

  for (let i = 0; i < RIBBON_SEGMENTS; i++) {
    for (let j = 0; j < PROFILE_POINTS; j++) {
      const a = i * ringStride + j;
      const b = (i + 1) * ringStride + j;
      const c = (i + 1) * ringStride + (j + 1);
      const d = i * ringStride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const ribbonGeo = track(new THREE.BufferGeometry());
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  const normAttr = new THREE.BufferAttribute(normals, 3);
  normAttr.setUsage(THREE.DynamicDrawUsage);
  ribbonGeo.setAttribute('position', posAttr);
  ribbonGeo.setAttribute('normal', normAttr);
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  ribbonGeo.setIndex(indices);

  const stripeTex = track(createRibbonStripeTexture());
  const emissiveTex = track(createRibbonEmissiveTexture());
  const ribbonMat = track(new THREE.MeshStandardMaterial({
    name: 'lyriboris-ribbon',
    map: stripeTex,
    emissiveMap: emissiveTex,
    emissive: new THREE.Color('#2ce6d6'),
    emissiveIntensity: 0.42,
    metalness: 0.45,
    roughness: 0.32,
  }));
  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.name = 'lyriboris-ribbon-body';
  ribbonMesh.castShadow = true;
  ribbonMesh.receiveShadow = true;
  anatomyGroup.add(ribbonMesh);

  // 2. 43 raised transverse armor ridges
  const ridgeGeo = track(new THREE.BoxGeometry(0.11, 0.08, 1.0));
  const ridgeMat = track(new THREE.MeshStandardMaterial({
    name: 'lyriboris-ridge',
    color: '#9db1c4',
    emissive: '#176670',
    emissiveIntensity: 0.28,
    metalness: 0.62,
    roughness: 0.28,
  }));
  const ridgesInst = new THREE.InstancedMesh(ridgeGeo, ridgeMat, RIDGE_COUNT);
  ridgesInst.name = 'lyriboris-transverse-ridges';
  anatomyGroup.add(ridgesInst);

  // 3. 28 dorsal tuning-fork antennae (socket + central stem + dual prongs)
  const socketGeo = track(new THREE.CylinderGeometry(0.06, 0.085, 0.14, 8));
  const socketMat = track(new THREE.MeshStandardMaterial({
    name: 'lyriboris-antenna-socket',
    color: '#223142',
    metalness: 0.5,
    roughness: 0.42,
  }));
  const socketsInst = new THREE.InstancedMesh(socketGeo, socketMat, ANTENNA_COUNT);
  socketsInst.name = 'lyriboris-antenna-sockets';

  const prongGeo = track(new THREE.CylinderGeometry(0.018, 0.028, 0.9, 6));
  prongGeo.translate(0, 0.45, 0);
  const prongMat = track(new THREE.MeshStandardMaterial({
    name: 'lyriboris-antenna-prong',
    color: '#d4e2ef',
    emissive: '#2be0d2',
    emissiveIntensity: 0.22,
    metalness: 0.78,
    roughness: 0.22,
  }));
  const prongsL = new THREE.InstancedMesh(prongGeo, prongMat, ANTENNA_COUNT);
  const prongsR = new THREE.InstancedMesh(prongGeo, prongMat, ANTENNA_COUNT);
  const stemsInst = new THREE.InstancedMesh(prongGeo, socketMat, ANTENNA_COUNT);
  prongsL.name = 'lyriboris-antenna-prongs-left';
  prongsR.name = 'lyriboris-antenna-prongs-right';
  stemsInst.name = 'lyriboris-antenna-stems';
  anatomyGroup.add(socketsInst, stemsInst, prongsL, prongsR);

  // 4. Effects group: concentric open harmonic arcs + harmonic dust cloud
  const arcMat = track(new THREE.MeshBasicMaterial({
    name: 'lyriboris-harmonic-arc',
    color: '#38f0e0',
    transparent: true,
    opacity: 0.42,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const arcMeshes: THREE.Mesh[] = [];
  for (let a = 0; a < ARC_COUNT; a++) {
    const r = 1.05 + a * 0.48;
    const arcGeo = track(new THREE.TorusGeometry(r, 0.026, 6, 48, Math.PI * 1.45));
    const mesh = new THREE.Mesh(arcGeo, arcMat);
    mesh.name = `lyriboris-harmonic-arc-${a}`;
    effectsGroup.add(mesh);
    arcMeshes.push(mesh);
  }

  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustBaseOffsets = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i++) {
    const ang = i * 2.39996;
    const rad = 0.65 + (i % 11) * 0.14;
    dustBaseOffsets[i * 3] = ((i % 7) - 3) * 0.12;
    dustBaseOffsets[i * 3 + 1] = Math.sin(ang) * rad;
    dustBaseOffsets[i * 3 + 2] = Math.cos(ang) * rad;
  }
  const dustGeo = track(new THREE.BufferGeometry());
  const dustPosAttr = new THREE.BufferAttribute(dustPositions, 3);
  dustPosAttr.setUsage(THREE.DynamicDrawUsage);
  dustGeo.setAttribute('position', dustPosAttr);
  const dustMat = track(new THREE.PointsMaterial({
    name: 'lyriboris-harmonic-dust',
    color: '#63f5e8',
    size: 0.09,
    transparent: true,
    opacity: 0.65,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'lyriboris-harmonic-dust';
  effectsGroup.add(dustPoints);

  const updateGeometry = (state: LyriborisAnimationState) => {
    const t = state.elapsed;
    const res = state.resonanceIntensity;
    const red = state.reducedMotion;

    // Deform ribbon vertices continuously with zero allocations
    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const u = i / RIBBON_SEGMENTS;
      const uNext = Math.min(1.0, u + 0.008);
      sampleLyriborisSpine(u, t, res, state.refusing, red, _p);
      sampleLyriborisSpine(uNext, t, res, state.refusing, red, _pNext);
      if (uNext === u) {
        sampleLyriborisSpine(u - 0.008, t, res, state.refusing, red, _pNext);
        _tangent.subVectors(_p, _pNext).normalize();
      } else {
        _tangent.subVectors(_pNext, _p).normalize();
      }
      _side.crossVectors(_tangent, _up).normalize();
      if (_side.lengthSq() < 0.001) _side.set(0, 0, 1);
      _normal.crossVectors(_side, _tangent).normalize();

      const hw = ribbonHalfWidth(u);
      const ht = ribbonHalfThickness(u);
      // Gentle banking twist along the ribbon
      const bank = Math.sin(u * 4.5 - t * (red ? 0.2 : 1.1)) * 0.28;
      const cb = Math.cos(bank);
      const sb = Math.sin(bank);

      for (let j = 0; j <= PROFILE_POINTS; j++) {
        const s = profileSide[j] * hw;
        const n = profileNorm[j] * ht;
        const bs = s * cb - n * sb;
        const bn = s * sb + n * cb;

        const idx = i * ringStride + j;
        positions[idx * 3] = _p.x + _side.x * bs + _normal.x * bn;
        positions[idx * 3 + 1] = _p.y + _side.y * bs + _normal.y * bn;
        positions[idx * 3 + 2] = _p.z + _side.z * bs + _normal.z * bn;

        _tmpV.set(
          _side.x * (profileSide[j] * cb - profileNorm[j] * sb) + _normal.x * (profileSide[j] * sb + profileNorm[j] * cb),
          _side.y * (profileSide[j] * cb - profileNorm[j] * sb) + _normal.y * (profileSide[j] * sb + profileNorm[j] * cb),
          _side.z * (profileSide[j] * cb - profileNorm[j] * sb) + _normal.z * (profileSide[j] * sb + profileNorm[j] * cb),
        ).normalize();
        normals[idx * 3] = _tmpV.x;
        normals[idx * 3 + 1] = _tmpV.y;
        normals[idx * 3 + 2] = _tmpV.z;
      }
    }
    posAttr.needsUpdate = true;
    normAttr.needsUpdate = true;

    // Emissive harmonic pulse traveling along the ribbon
    ribbonMat.emissiveIntensity = (state.refusing ? 0.14 : 0.38 + res * 0.75);
    prongMat.emissiveIntensity = state.refusing ? 0.08 : 0.2 + res * 0.8;

    // Update 43 transverse ridges
    for (let r = 0; r < RIDGE_COUNT; r++) {
      const u = 0.04 + (r / (RIDGE_COUNT - 1)) * 0.9;
      sampleLyriborisSpine(u, t, res, state.refusing, red, _p);
      sampleLyriborisSpine(Math.min(1, u + 0.008), t, res, state.refusing, red, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_tangent, _up).normalize();
      if (_side.lengthSq() < 0.001) _side.set(0, 0, 1);
      _normal.crossVectors(_side, _tangent).normalize();

      const hw = ribbonHalfWidth(u);
      const ht = ribbonHalfThickness(u);
      const pulse = 1.0 + Math.sin(t * (red ? 1.0 : 5.0 + state.pitchNormalized * 4.0) - u * 16.0) * (0.1 + res * 0.35);

      _basis.makeBasis(_tangent, _normal, _side);
      _quat.setFromRotationMatrix(_basis);
      _pos.copy(_p).addScaledVector(_normal, ht * 0.92);
      _scale.set(1.0, pulse, hw * 1.95);
      _mat4.compose(_pos, _quat, _scale);
      ridgesInst.setMatrixAt(r, _mat4);
    }
    ridgesInst.instanceMatrix.needsUpdate = true;

    // Update 28 graduated dorsal tuning-fork antennae
    for (let a = 0; a < ANTENNA_COUNT; a++) {
      const u = 0.05 + (a / (ANTENNA_COUNT - 1)) * 0.86;
      sampleLyriborisSpine(u, t, res, state.refusing, red, _p);
      sampleLyriborisSpine(Math.min(1, u + 0.008), t, res, state.refusing, red, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_tangent, _up).normalize();
      if (_side.lengthSq() < 0.001) _side.set(0, 0, 1);
      _normal.crossVectors(_side, _tangent).normalize();

      const ht = ribbonHalfThickness(u);
      const heightScale = Math.max(0.24, 1.32 - u * 1.04);
      const vib = red ? 0 : Math.sin(t * (6.0 + res * 10.0) + a * 0.85) * (0.04 + res * 0.14);

      _basis.makeBasis(_tangent, _normal, _side);
      _quat.setFromRotationMatrix(_basis);
      _pos.copy(_p).addScaledVector(_normal, ht * 0.85);
      _scale.set(heightScale, heightScale, heightScale);
      _mat4.compose(_pos, _quat, _scale);
      socketsInst.setMatrixAt(a, _mat4);

      // Stem
      _scale.set(heightScale * 0.8, heightScale * 0.42, heightScale * 0.8);
      _pos.copy(_p).addScaledVector(_normal, ht * 0.85 + 0.05 * heightScale);
      _mat4.compose(_pos, _quat, _scale);
      stemsInst.setMatrixAt(a, _mat4);

      // Left & Right tuning-fork prongs
      const prongBaseOffset = ht * 0.85 + 0.42 * heightScale;
      const spread = (0.14 + vib) * heightScale;
      _scale.set(heightScale * 0.75, heightScale * 0.88, heightScale * 0.75);

      _pos.copy(_p).addScaledVector(_normal, prongBaseOffset).addScaledVector(_side, spread);
      _mat4.compose(_pos, _quat, _scale);
      prongsL.setMatrixAt(a, _mat4);

      _pos.copy(_p).addScaledVector(_normal, prongBaseOffset).addScaledVector(_side, -spread);
      _mat4.compose(_pos, _quat, _scale);
      prongsR.setMatrixAt(a, _mat4);
    }
    socketsInst.instanceMatrix.needsUpdate = true;
    stemsInst.instanceMatrix.needsUpdate = true;
    prongsL.instanceMatrix.needsUpdate = true;
    prongsR.instanceMatrix.needsUpdate = true;

    // Effects layer
    effectsGroup.visible = state.effectsEnabled;
    if (state.effectsEnabled) {
      arcMat.opacity = state.refusing ? 0.12 : 0.28 + res * 0.36;
      for (let a = 0; a < ARC_COUNT; a++) {
        const u = 0.2 + (a / (ARC_COUNT - 1)) * 0.65;
        sampleLyriborisSpine(u, t, res, state.refusing, red, _p);
        const mesh = arcMeshes[a];
        mesh.position.copy(_p);
        const pulse = 1.0 + Math.sin(t * (red ? 0.5 : 2.2) - a * 0.8) * (0.06 + res * 0.14);
        mesh.scale.setScalar(pulse);
        mesh.rotation.set(0.35 + a * 0.22, Math.PI * 0.5 + Math.sin(t * 0.3 + a) * 0.25, t * (red ? 0 : 0.25) + a * 0.6);
      }

      const dustStep = state.qualityTier === 'low' ? 2 : 1;
      dustMat.opacity = state.refusing ? 0.18 : 0.42 + res * 0.35;
      for (let i = 0; i < DUST_COUNT; i += dustStep) {
        const u = (i % 120) / 119;
        sampleLyriborisSpine(u, t, res, state.refusing, red, _p);
        const drift = red ? 0 : Math.sin(t * 1.1 + i * 0.37) * 0.16;
        dustPositions[i * 3] = _p.x + dustBaseOffsets[i * 3];
        dustPositions[i * 3 + 1] = _p.y + dustBaseOffsets[i * 3 + 1] + drift;
        dustPositions[i * 3 + 2] = _p.z + dustBaseOffsets[i * 3 + 2];
      }
      dustPosAttr.needsUpdate = true;
    }
  };

  // Initialize default pose immediately so bounds are valid before first frame
  updateGeometry({
    elapsed: 0,
    resonanceIntensity: 0.25,
    pitchNormalized: 0.5,
    refusing: false,
    effectsEnabled: true,
    reducedMotion: false,
    qualityTier: 'medium',
  });

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: LyriborisAnimationState): void {
      updateGeometry(state);
    },
    dispose(): void {
      for (const d of disposables) d.dispose();
    },
  };
}
