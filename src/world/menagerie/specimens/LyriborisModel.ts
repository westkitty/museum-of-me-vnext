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

const RIBBON_SEGMENTS = 200;
const RIBBON_RADIAL = 16;
const FORK2_COUNT = 22;
const FORK3_COUNT = 12;
const LOOP_AERIAL_COUNT = 12;
const SPIRE_COUNT = 24;
const RING_COUNT = 18;
const DUST_COUNT = 320;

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
  const w = 512;
  const h = 512;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const eqStripe = Math.sin(v * Math.PI * 52) > 0.0;
      const seam = Math.abs(Math.sin(v * Math.PI * 16)) > 0.955;
      const isBelly = Math.sin(u * Math.PI * 2) < -0.05;

      if (isBelly && eqStripe) {
        albedo[i] = 56;
        albedo[i + 1] = 248;
        albedo[i + 2] = 236;
        emissive[i] = 44;
        emissive[i + 1] = 242;
        emissive[i + 2] = 230;
      } else if (isBelly) {
        albedo[i] = 24;
        albedo[i + 1] = 34;
        albedo[i + 2] = 48;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
      } else if (seam) {
        albedo[i] = 62;
        albedo[i + 1] = 74;
        albedo[i + 2] = 92;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
      } else {
        const brushed = 144 + Math.round(Math.sin(u * 68 + v * 14) * 18);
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

function createMistRibbonShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uResonance: { value: 0.3 },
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
      uniform float uResonance;
      varying vec2 vUv;

      void main() {
        float edgeX = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x);
        float edgeY = smoothstep(0.0, 0.16, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float wave = sin(vUv.y * 28.0 - uTime * 2.4 + sin(vUv.x * 8.0)) * 0.5 + 0.5;
        float alpha = edgeX * edgeY * (0.12 + wave * 0.42) * (0.65 + uResonance * 0.65);
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.18, 0.85, 0.82), vec3(0.75, 1.0, 0.98), wave);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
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
  const freq = (1.6 + pitch * 1.45) * motion;
  const amp = (0.48 + resonance * 0.36) * (reducedMotion ? 0.35 : 1.0);
  const overtone = Math.sin(u * Math.PI * (4.0 + Math.round(pitch * 3.0))) * Math.sin(t * 2.4 * motion) * 0.14 * resonance * (reducedMotion ? 0.25 : 1.0);
  const x = -4.2 + u * 8.4;
  const y =
    Math.sin(u * Math.PI * 2.5 - t * freq) * amp +
    Math.cos(u * Math.PI * 1.2 + t * 0.55 * motion) * 0.28 +
    overtone +
    (refusing ? -0.48 * (1 - u) : 0);
  const z =
    Math.cos(u * Math.PI * 2.1 - t * freq * 0.8) * (0.85 + resonance * 0.35) * (reducedMotion ? 0.45 : 1.0) +
    (refusing ? -0.68 * (1 - u) : 0);
  return out.set(x, y, z);
}

function buildTuningFork2Geometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.045, 0);
  shape.lineTo(0.045, 0);
  shape.lineTo(0.055, 0.24);
  shape.lineTo(0.15, 0.34);
  shape.lineTo(0.15, 1.05);
  shape.lineTo(0.085, 1.05);
  shape.lineTo(0.085, 0.4);
  shape.lineTo(-0.085, 0.4);
  shape.lineTo(-0.085, 1.05);
  shape.lineTo(-0.15, 1.05);
  shape.lineTo(-0.15, 0.34);
  shape.lineTo(-0.055, 0.24);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geo.translate(0, 0, -0.0225);
  geo.computeVertexNormals();
  return geo;
}

function buildTuningFork3Geometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.05, 0);
  shape.lineTo(0.05, 0);
  shape.lineTo(0.06, 0.22);
  shape.lineTo(0.2, 0.34);
  shape.lineTo(0.2, 1.12);
  shape.lineTo(0.14, 1.12);
  shape.lineTo(0.14, 0.42);
  shape.lineTo(0.03, 0.42);
  shape.lineTo(0.03, 1.18);
  shape.lineTo(-0.03, 1.18);
  shape.lineTo(-0.03, 0.42);
  shape.lineTo(-0.14, 0.42);
  shape.lineTo(-0.14, 1.12);
  shape.lineTo(-0.2, 1.12);
  shape.lineTo(-0.2, 0.34);
  shape.lineTo(-0.06, 0.22);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  geo.translate(0, 0, -0.0225);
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
      emissiveIntensity: 0.95,
      roughness: 0.22,
      metalness: 0.76,
    }),
  );

  const metalForkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xd4e0ec,
      emissive: 0x26828a,
      emissiveIntensity: 0.24,
      roughness: 0.2,
      metalness: 0.88,
    }),
  );

  const apertureMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x74fcf0,
      emissive: 0x2be8da,
      emissiveIntensity: 1.4,
      roughness: 0.18,
    }),
  );

  // 1. High-res 200x16 metallic harmonic ribbon body (`lyriboris-ribbon-body`)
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

  // Sculpted acoustic prow head crest + parabolic resonators + whisker antennae
  const prowGroup = new THREE.Group();
  prowGroup.name = 'lyriboris-acoustic-prow';
  anatomyGroup.add(prowGroup);

  const prowConeGeo = track(new THREE.ConeGeometry(0.32, 0.88, 8));
  prowConeGeo.rotateZ(Math.PI * 0.5);
  prowConeGeo.scale(1.0, 0.52, 1.35);
  prowGroup.add(new THREE.Mesh(prowConeGeo, metalForkMat));

  const portGeo = track(new THREE.TorusGeometry(0.11, 0.026, 8, 18));
  const dishGeo = track(new THREE.ConeGeometry(0.18, 0.12, 12, 1, true));
  dishGeo.rotateZ(-Math.PI * 0.5);
  const whiskerGeo = track(new THREE.CylinderGeometry(0.008, 0.02, 0.92, 5));
  whiskerGeo.rotateZ(-Math.PI * 0.5);
  const prowDishes: { mesh: THREE.Mesh; side: number }[] = [];
  const prowWhiskers: { mesh: THREE.Mesh; side: number; idx: number }[] = [];
  for (const side of [-1, 1]) {
    const port = new THREE.Mesh(portGeo, apertureMat);
    port.position.set(0.06, 0.02, side * 0.24);
    port.rotation.y = Math.PI * 0.5;
    prowGroup.add(port);

    const dish = new THREE.Mesh(dishGeo, metalForkMat);
    dish.position.set(0.02, 0.14, side * 0.28);
    dish.rotation.y = side * 0.45;
    prowGroup.add(dish);
    prowDishes.push({ mesh: dish, side });

    for (let wIdx = 0; wIdx < 3; wIdx++) {
      const whisker = new THREE.Mesh(whiskerGeo, metalForkMat);
      whisker.position.set(-0.22 - wIdx * 0.05, 0.12 + wIdx * 0.05, side * (0.18 + wIdx * 0.04));
      whisker.rotation.set(0, side * (0.28 + wIdx * 0.12), 0.14 + wIdx * 0.08);
      prowGroup.add(whisker);
      prowWhiskers.push({ mesh: whisker, side, idx: wIdx });
    }
  }

  // 2. Stepped dorsal mechanical socket housings + 4 acoustic resonator arrays + forked tail finial
  const socketGeo = track(new THREE.BoxGeometry(0.28, 0.14, 0.24));
  const SOCKET_COUNT = 28;
  const socketInst = new THREE.InstancedMesh(socketGeo, metalForkMat, SOCKET_COUNT);
  socketInst.name = 'lyriboris-dorsal-sockets';
  socketInst.frustumCulled = false;

  const fork2Inst = new THREE.InstancedMesh(track(buildTuningFork2Geometry()), metalForkMat, FORK2_COUNT);
  fork2Inst.name = 'lyriboris-tuning-forks';
  fork2Inst.frustumCulled = false;

  const fork3Inst = new THREE.InstancedMesh(track(buildTuningFork3Geometry()), metalForkMat, FORK3_COUNT);
  fork3Inst.name = 'lyriboris-concert-forks';
  fork3Inst.frustumCulled = false;

  const loopGeo = track(new THREE.TorusGeometry(0.22, 0.028, 6, 18));
  loopGeo.translate(0, 0.48, 0);
  const loopInst = new THREE.InstancedMesh(loopGeo, metalForkMat, LOOP_AERIAL_COUNT);
  loopInst.name = 'lyriboris-loop-aerials';
  loopInst.frustumCulled = false;

  const spireGeo = track(new THREE.CylinderGeometry(0.014, 0.068, 1.28, 6));
  spireGeo.translate(0, 0.64, 0);
  const spireInst = new THREE.InstancedMesh(spireGeo, metalForkMat, SPIRE_COUNT);
  spireInst.name = 'lyriboris-harmonic-spires';
  spireInst.frustumCulled = false;

  const tailFinial = new THREE.Mesh(track(buildTuningFork2Geometry()), metalForkMat);
  tailFinial.name = 'lyriboris-tail-finial';
  tailFinial.scale.setScalar(0.58);
  anatomyGroup.add(socketInst, fork2Inst, fork3Inst, loopInst, spireInst, tailFinial);

  // 3. 18 Concentric multi-ring orbital resonance halos + 2 GLSL feathered mist ribbons
  const ringMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x6cfdf0,
      transparent: true,
      opacity: 0.58,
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

  // 2 Live dynamically spine-tracking GLSL mist ribbons
  const mistMat = track(createMistRibbonShaderMaterial());
  const MIST_SEGS = 48;
  const mistRibbons: { side: number; posAttr: THREE.BufferAttribute }[] = [];
  for (const side of [-1, 1]) {
    const mPos = new Float32Array((MIST_SEGS + 1) * 2 * 3);
    const mUv = new Float32Array((MIST_SEGS + 1) * 2 * 2);
    const mIdx: number[] = [];
    for (let k = 0; k <= MIST_SEGS; k++) {
      const f = k / MIST_SEGS;
      mUv[k * 4] = 0;
      mUv[k * 4 + 1] = f;
      mUv[k * 4 + 2] = 1;
      mUv[k * 4 + 3] = f;
      if (k < MIST_SEGS) {
        const a = k * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        mIdx.push(a, c, b, b, c, d);
      }
    }
    const mGeo = track(new THREE.BufferGeometry());
    const posAttr = new THREE.BufferAttribute(mPos, 3);
    mGeo.setAttribute('position', posAttr);
    mGeo.setAttribute('uv', new THREE.BufferAttribute(mUv, 2));
    mGeo.setIndex(mIdx);
    const mMesh = new THREE.Mesh(mGeo, mistMat);
    mMesh.frustumCulled = false;
    effectsGroup.add(mMesh);
    mistRibbons.push({ side, posAttr });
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
      color: 0x86fdf4,
      map: softGlowTex,
      size: 0.17,
      transparent: true,
      opacity: 0.84,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  dustPoints.name = 'lyriboris-harmonic-dust';
  effectsGroup.add(dustPoints);

  const placeDorsalArray = (inst: THREE.InstancedMesh, count: number, uOffset: number, scaleBias: number, t: number, motion: number, state: LyriborisAnimationState) => {
    for (let i = 0; i < count; i++) {
      const u = 0.03 + ((i + uOffset) / count) * 0.9;
      sampleLyriborisSpine(u, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
      sampleLyriborisSpine(Math.min(1, u + 0.01), t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
      _tangent.subVectors(_pNext, _p).normalize();
      _side.crossVectors(_up, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const taper = 1.0 - u * 0.7;
      const burst = Math.pow(Math.max(0, Math.sin(u * Math.PI * 3.0 - t * (2.6 + state.pitchNormalized * 2.5) * motion)), 3.0);
      const vib =
        Math.sin(t * (7.5 + state.pitchNormalized * 11.0) * motion - i * 0.72) *
        (0.055 + state.resonanceIntensity * 0.18 + burst * 0.12);

      _pos.copy(_p).addScaledVector(_normal, 0.14 * taper);
      _basis.makeBasis(_tangent, _normal, _side);
      _quat.setFromRotationMatrix(_basis);
      _euler.set(vib, 0, vib * 0.55);
      _extraQuat.setFromEuler(_euler);
      _quat.multiply(_extraQuat);
      _scale.setScalar(scaleBias * (0.8 + (i % 3) * 0.18) * taper * (1 + burst * state.resonanceIntensity * 0.18));
      _mat4.compose(_pos, _quat, _scale);
      inst.setMatrixAt(i, _mat4);
    }
    inst.instanceMatrix.needsUpdate = true;
  };

  const update = (_dt: number, state: LyriborisAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    ribbonTex.emissiveMap!.offset.y = -(t * (0.3 + state.resonanceIntensity * 0.7) * motion) % 1;
    ribbonMat.emissiveIntensity = 0.7 + state.resonanceIntensity * 1.15;
    metalForkMat.emissiveIntensity = 0.2 + state.resonanceIntensity * 0.48;
    ringMat.opacity = 0.34 + state.resonanceIntensity * 0.48;
    mistMat.uniforms.uTime.value = t * motion;
    mistMat.uniforms.uResonance.value = state.resonanceIntensity;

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
        Math.min(1, u + 0.006),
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

      const taper = 1.08 - u * 0.78;
      const rx = 0.62 * taper;
      const ry = 0.22 * taper;

      for (let j = 0; j <= RIBBON_RADIAL; j++) {
        const theta = (j / RIBBON_RADIAL) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const keel = sin > 0.7 ? 1.18 : 1.0;
        _pos
          .copy(_p)
          .addScaledVector(_side, cos * rx)
          .addScaledVector(_normal, sin * ry * keel);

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

    sampleLyriborisSpine(0, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
    sampleLyriborisSpine(0.02, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
    prowGroup.position.copy(_p);
    _tangent.subVectors(_pNext, _p).normalize();
    prowGroup.rotation.set(0, -Math.atan2(_tangent.z, _tangent.x), Math.asin(Math.max(-0.8, Math.min(0.8, _tangent.y))));
    for (const d of prowDishes) {
      d.mesh.rotation.y = d.side * (0.42 + Math.sin(t * 1.8 * motion) * 0.16 + state.resonanceIntensity * 0.2);
    }
    for (const w of prowWhiskers) {
      w.mesh.rotation.z = 0.14 + w.idx * 0.08 + Math.sin(t * (4.2 + state.pitchNormalized * 4.0) * motion + w.idx) * (0.06 + state.resonanceIntensity * 0.12);
    }

    placeDorsalArray(socketInst, SOCKET_COUNT, 0.15, 0.96, t, motion, state);
    placeDorsalArray(fork2Inst, FORK2_COUNT, 0.0, 1.24, t, motion, state);
    placeDorsalArray(fork3Inst, FORK3_COUNT, 0.35, 1.22, t, motion, state);
    placeDorsalArray(loopInst, LOOP_AERIAL_COUNT, 0.65, 1.18, t, motion, state);
    placeDorsalArray(spireInst, SPIRE_COUNT, 0.5, 0.96, t, motion, state);

    sampleLyriborisSpine(1.0, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
    sampleLyriborisSpine(0.985, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _pNext);
    _tangent.subVectors(_p, _pNext).normalize();
    tailFinial.position.copy(_p);
    tailFinial.quaternion.setFromUnitVectors(_up, _tangent);

    if (state.effectsEnabled) {
      for (const mr of mistRibbons) {
        const arr = mr.posAttr.array as Float32Array;
        for (let k = 0; k <= MIST_SEGS; k++) {
          const u = k / MIST_SEGS;
          sampleLyriborisSpine(u, t, state.resonanceIntensity, state.pitchNormalized, state.refusing, state.reducedMotion, _p);
          const halfW = (0.34 + Math.sin(u * Math.PI) * 0.28) * (0.85 + state.resonanceIntensity * 0.45);
          const drift = Math.sin(t * 1.5 * motion - u * 5.0 + mr.side) * 0.22;
          arr[k * 6] = _p.x;
          arr[k * 6 + 1] = _p.y - halfW * 0.5;
          arr[k * 6 + 2] = _p.z + mr.side * 0.58 + drift;
          arr[k * 6 + 3] = _p.x;
          arr[k * 6 + 4] = _p.y + halfW * 0.5;
          arr[k * 6 + 5] = _p.z + mr.side * 0.58 + drift;
        }
        mr.posAttr.needsUpdate = true;
      }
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

      const activeDust = state.qualityTier === 'low' ? 110 : DUST_COUNT;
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
