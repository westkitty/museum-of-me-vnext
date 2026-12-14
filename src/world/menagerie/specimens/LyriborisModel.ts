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

const RIBBON_SEGMENTS = 156;
const RIBBON_RADIAL = 12;
const FORK_COUNT = 32;
const SPIRE_COUNT = 32;
const RING_COUNT = 14;
const DUST_COUNT = 260;

const _p = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tmpV = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _extraQuat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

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

function createHarmonicRibbonTextures(): {
  map: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
} {
  const w = 256;
  const h = 256;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w; // radial around tube (0=side, 0.25=top metallic spine, 0.75=cyan underside)
      const v = y / h; // along ribbon length
      const eqStripe = Math.sin(v * Math.PI * 56) > -0.08;
      const seam = Math.abs(Math.sin(v * Math.PI * 14)) > 0.96;
      const isBelly = Math.sin(u * Math.PI * 2) < -0.15;

      if (isBelly && eqStripe) {
        albedo[i] = 74;
        albedo[i + 1] = 240;
        albedo[i + 2] = 232;
        emissive[i] = 48;
        emissive[i + 1] = 232;
        emissive[i + 2] = 222;
      } else if (seam) {
        albedo[i] = 68;
        albedo[i + 1] = 78;
        albedo[i + 2] = 94;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
      } else {
        const brushed = 136 + Math.round(Math.sin(u * 60 + v * 12) * 18);
        albedo[i] = brushed;
        albedo[i + 1] = brushed + 6;
        albedo[i + 2] = brushed + 18;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
      }
      albedo[i + 3] = 255;
      emissive[i + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, w, h, THREE.RGBAFormat);
  const emissiveMap = new THREE.DataTexture(emissive, w, h, THREE.RGBAFormat);
  for (const t of [map, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }
  return { map, emissiveMap };
}

function sampleLyriborisSpine(
  u: number,
  t: number,
  resonance: number,
  pitch: number,
  refusing: boolean,
  reducedMotion: boolean,
  out: THREE.Vector3,
): THREE.Vector3 {
  const motion = reducedMotion ? 0.14 : 1.0;
  const freq = (1.6 + pitch * 1.4) * motion;
  const amp = (0.48 + resonance * 0.34) * (reducedMotion ? 0.35 : 1.0);
  const x = -4.2 + u * 8.4;
  const y =
    Math.sin(u * Math.PI * 2.5 - t * freq) * amp +
    Math.cos(u * Math.PI * 1.2 + t * 0.55 * motion) * 0.28 +
    (refusing ? -0.45 * (1 - u) : 0);
  const z =
    Math.cos(u * Math.PI * 2.1 - t * freq * 0.8) * (0.85 + resonance * 0.35) * (reducedMotion ? 0.45 : 1.0) +
    (refusing ? -0.65 * (1 - u) : 0);
  return out.set(x, y, z);
}

/**
 * Builds a true stepped 2-pronged metallic tuning fork mesh (base socket + yoke + twin tines).
 */
function buildTuningForkGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.04, 0);
  shape.lineTo(0.04, 0);
  shape.lineTo(0.05, 0.24);
  shape.lineTo(0.14, 0.34);
  shape.lineTo(0.14, 1.0);
  shape.lineTo(0.08, 1.0);
  shape.lineTo(0.08, 0.4);
  shape.lineTo(-0.08, 0.4);
  shape.lineTo(-0.08, 1.0);
  shape.lineTo(-0.14, 1.0);
  shape.lineTo(-0.14, 0.34);
  shape.lineTo(-0.05, 0.24);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.04,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geo.translate(0, 0, -0.02);
  geo.computeVertexNormals();
  return geo;
}

export function createLyriborisModel(): LyriborisModelInstance {
  const root = new THREE.Group();
  root.name = 'lyriboris-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'lyriboris-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'lyriboris-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const ribbonTex = createHarmonicRibbonTextures();
  track(ribbonTex.map);
  track(ribbonTex.emissiveMap);

  const ribbonMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: ribbonTex.map,
      emissive: 0x3ef2e4,
      emissiveMap: ribbonTex.emissiveMap,
      emissiveIntensity: 0.9,
      roughness: 0.24,
      metalness: 0.72,
    }),
  );

  const metalForkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd0dce8,
      emissive: 0x26828a,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.86,
    }),
  );

  const apertureMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x6ffcf0,
      emissive: 0x2be8da,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );

  // 1. Deforming metallic harmonic ribbon body (`lyriboris-ribbon-body`)
  const vCount = (RIBBON_SEGMENTS + 1) * (RIBBON_RADIAL + 1);
  const positions = new Float32Array(vCount * 3);
  const normals = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
    const v = i / RIBBON_SEGMENTS;
    for (let j = 0; j <= RIBBON_RADIAL; j++) {
      const idx = i * (RIBBON_RADIAL + 1) + j;
      uvs[idx * 2] = j / RIBBON_RADIAL;
      uvs[idx * 2 + 1] = v;
    }
  }
  for (let i = 0; i < RIBBON_SEGMENTS; i++) {
    for (let j = 0; j < RIBBON_RADIAL; j++) {
      const a = i * (RIBBON_RADIAL + 1) + j;
      const b = a + RIBBON_RADIAL + 1;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  const ribbonGeo = track(new THREE.BufferGeometry());
  ribbonGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  ribbonGeo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  ribbonGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  ribbonGeo.setIndex(indices);

  const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonMesh.name = 'lyriboris-ribbon-body';
  ribbonMesh.frustumCulled = false;
  anatomyGroup.add(ribbonMesh);

  // Sculpted acoustic prow head crest with twin cyan resonator ports
  const prowGroup = new THREE.Group();
  prowGroup.name = 'lyriboris-acoustic-prow';
  anatomyGroup.add(prowGroup);

  const prowConeGeo = track(new THREE.ConeGeometry(0.32, 0.85, 8));
  prowConeGeo.rotateZ(Math.PI * 0.5);
  prowConeGeo.scale(1.0, 0.55, 1.35);
  const prowMesh = new THREE.Mesh(prowConeGeo, metalForkMat);
  prowGroup.add(prowMesh);

  const portGeo = track(new THREE.TorusGeometry(0.09, 0.024, 8, 16));
  for (const side of [-1, 1]) {
    const port = new THREE.Mesh(portGeo, apertureMat);
    port.position.set(0.05, 0.02, side * 0.22);
    port.rotation.y = Math.PI * 0.5;
    prowGroup.add(port);
  }

  // 2. Sculpted dorsal tuning forks & tiered harmonic spires
  const forkGeo = track(buildTuningForkGeometry());
  const forkInst = new THREE.InstancedMesh(forkGeo, metalForkMat, FORK_COUNT);
  forkInst.name = 'lyriboris-tuning-forks';
  forkInst.frustumCulled = false;
  anatomyGroup.add(forkInst);

  const spireGeo = track(new THREE.CylinderGeometry(0.012, 0.055, 0.92, 6));
  spireGeo.translate(0, 0.46, 0);
  const spireInst = new THREE.InstancedMesh(spireGeo, metalForkMat, SPIRE_COUNT);
  spireInst.name = 'lyriboris-harmonic-spires';
  spireInst.frustumCulled = false;
  anatomyGroup.add(spireInst);

  // 3. Concentric expanding teal orbital resonance rings & bioluminescent mist ribbons
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x6cfdf0,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const ringGeo = track(new THREE.TorusGeometry(1.15, 0.018, 6, 42));
  const rings: { mesh: THREE.Mesh; uOffset: number; baseScale: number }[] = [];
  for (let i = 0; i < RING_COUNT; i++) {
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.name = `lyriboris-resonance-ring-${i}`;
    effectsGroup.add(ring);
    rings.push({ mesh: ring, uOffset: i / RING_COUNT, baseScale: 0.72 + (i % 4) * 0.35 });
  }

  // Soft radial harmonic dust motes
  const dustPositions = new Float32Array(DUST_COUNT * 3);
  const dustSeeds = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i++) {
    dustSeeds[i * 3] = -4.5 + ((i * 31) % 100) * 0.09;
    dustSeeds[i * 3 + 1] = (((i * 17) % 100) / 100 - 0.5) * 2.8;
    dustSeeds[i * 3 + 2] = (((i * 43) % 100) / 100 - 0.5) * 2.8;
    dustPositions[i * 3] = dustSeeds[i * 3];
    dustPositions[i * 3 + 1] = dustSeeds[i * 3 + 1];
    dustPositions[i * 3 + 2] = dustSeeds[i * 3 + 2];
  }
  const dustGeo = track(new THREE.BufferGeometry());
  const dustAttr = new THREE.BufferAttribute(dustPositions, 3);
  dustGeo.setAttribute('position', dustAttr);
  const dustMat = track(
    new THREE.PointsMaterial({
      color: 0x7efdf2,
      map: softGlowTex,
      size: 0.16,
      transparent: true,
      opacity: 0.8,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'lyriboris-harmonic-dust';
  effectsGroup.add(dustPoints);

  const update = (_dt: number, state: LyriborisAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    ribbonTex.emissiveMap!.offset.y = -(t * (0.28 + state.resonanceIntensity * 0.65) * motion) % 1;
    ribbonMat.emissiveIntensity = 0.68 + state.resonanceIntensity * 1.15;
    metalForkMat.emissiveIntensity = 0.18 + state.resonanceIntensity * 0.45;
    ringMat.opacity = 0.32 + state.resonanceIntensity * 0.48;

    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const u = i / RIBBON_SEGMENTS;
      sampleLyriborisSpine(
        u,
        t,
        state.resonanceIntensity,
        state.pitchNormalized,
        state.refusing,
        state.reducedMotion,
        _p,
      );
      sampleLyriborisSpine(
        Math.min(1, u + 0.008),
        t,
        state.resonanceIntensity,
        state.pitchNormalized,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_up, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const taper = 1.05 - u * 0.8;
      const rx = 0.46 * taper;
      const ry = 0.14 * taper;

      for (let j = 0; j <= RIBBON_RADIAL; j++) {
        const theta = (j / RIBBON_RADIAL) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        _pos
          .copy(_p)
          .addScaledVector(_side, cos * rx)
          .addScaledVector(_normal, sin * ry);

        const idx = i * (RIBBON_RADIAL + 1) + j;
        positions[idx * 3] = _pos.x;
        positions[idx * 3 + 1] = _pos.y;
        positions[idx * 3 + 2] = _pos.z;

        _tmpV
          .set(0, 0, 0)
          .addScaledVector(_side, cos)
          .addScaledVector(_normal, sin)
          .normalize();
        normals[idx * 3] = _tmpV.x;
        normals[idx * 3 + 1] = _tmpV.y;
        normals[idx * 3 + 2] = _tmpV.z;
      }
    }
    (ribbonGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (ribbonGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;

    // Prow crest follows u = 0
    sampleLyriborisSpine(0, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
    sampleLyriborisSpine(0.02, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
    prowGroup.position.copy(_p);
    _tangent.subVectors(_pNext, _p).normalize();
    prowGroup.rotation.set(0, -Math.atan2(_tangent.z, _tangent.x), Math.asin(Math.max(-0.8, Math.min(0.8, _tangent.y))));

    // Dorsal tuning forks & harmonic spires with traveling resonance vibration
    for (let i = 0; i < FORK_COUNT; i++) {
      const u = 0.03 + (i / FORK_COUNT) * 0.9;
      sampleLyriborisSpine(u, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
      sampleLyriborisSpine(Math.min(1, u + 0.01), t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_up, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const taper = 1.0 - u * 0.72;
      const vib = Math.sin(t * (6.0 + state.pitchNormalized * 9.0) * motion - i * 0.65) * (0.04 + state.resonanceIntensity * 0.14);

      _pos.copy(_p).addScaledVector(_normal, 0.11 * taper);
      _basis.makeBasis(_tangent, _normal, _side);
      _quat.setFromRotationMatrix(_basis);
      _euler.set(vib, 0, vib * 0.5);
      _extraQuat.setFromEuler(_euler);
      _quat.multiply(_extraQuat);
      _scale.setScalar((0.78 + (i % 3 === 0 ? 0.42 : 0.12)) * taper);
      _mat4.compose(_pos, _quat, _scale);
      forkInst.setMatrixAt(i, _mat4);

      // Paired intermediate spire mast
      const uS = u + 0.014;
      sampleLyriborisSpine(uS, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
      _pos.copy(_p).addScaledVector(_normal, 0.1 * taper);
      _euler.set(-vib * 0.7, 0, 0);
      _extraQuat.setFromEuler(_euler);
      _quat.multiply(_extraQuat);
      _scale.setScalar((0.52 + (i % 2) * 0.3) * taper);
      _mat4.compose(_pos, _quat, _scale);
      spireInst.setMatrixAt(i, _mat4);
    }
    forkInst.instanceMatrix.needsUpdate = true;
    spireInst.instanceMatrix.needsUpdate = true;

    if (state.effectsEnabled) {
      for (let i = 0; i < RING_COUNT; i++) {
        const r = rings[i];
        const u = (r.uOffset + t * (0.08 + state.resonanceIntensity * 0.14) * motion) % 1;
        sampleLyriborisSpine(u, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
        sampleLyriborisSpine(Math.min(1, u + 0.015), t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
        r.mesh.position.copy(_p);
        r.mesh.lookAt(_pNext);
        const pulse = r.baseScale * (1.0 - u * 0.48) * (1 + state.resonanceIntensity * 0.28 * Math.sin(t * 3.0 - i));
        r.mesh.scale.setScalar(pulse);
      }

      const activeDust = state.qualityTier === 'low' ? 90 : DUST_COUNT;
      dustGeo.setDrawRange(0, activeDust);
      for (let i = 0; i < activeDust; i++) {
        const bx = dustSeeds[i * 3];
        const by = dustSeeds[i * 3 + 1];
        const bz = dustSeeds[i * 3 + 2];
        const wave = t * (0.9 + state.resonanceIntensity) * motion + bx * 0.7;
        dustPositions[i * 3] = bx;
        dustPositions[i * 3 + 1] = by + Math.sin(wave + i * 0.2) * 0.25;
        dustPositions[i * 3 + 2] = bz + Math.cos(wave + i * 0.17) * 0.25;
      }
      dustAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    resonanceIntensity: 0.25,
    pitchNormalized: 0.4,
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
