import * as THREE from 'three';

export type BotanicalSampleKind = 'fern' | 'moss' | 'orchid';

export interface FeralseedOrganSpec {
  readonly index: number;
  readonly radius: number;
  readonly angle: number;
  readonly height: number;
  readonly tilt: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly variant: 0 | 1 | 2;
}

export interface FeralseedAnimationState {
  elapsed: number;
  sampleKind: BotanicalSampleKind;
  mutationSeed: number;
  mutationPulse: number;
  petalSpeed: number;
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface FeralseedModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: FeralseedAnimationState): void;
  dispose(): void;
}

const SPIKE_COUNT = 42;
const OUTER_PETALS = 8;
const MIDDLE_PETALS = 6;
const INNER_PETALS = 4;
const CHAIN_COUNT = 4;
const LINKS_PER_CHAIN = 20;
const TOTAL_LINKS = CHAIN_COUNT * LINKS_PER_CHAIN;
const FLORA_COUNT = 24;
const ROOT_TENDRIL_COUNT = 18;
const SAP_DROP_COUNT = 48;
const SPORE_COUNT = 240;

const _dummy = new THREE.Object3D();
const _chainP0 = new THREE.Vector3();
const _chainP1 = new THREE.Vector3();
const _chainTan = new THREE.Vector3();
const _chainUp = new THREE.Vector3(0, 1, 0);
const _chainQuat = new THREE.Quaternion();
const _chainRoll = new THREE.Quaternion();
const _chainAxisY = new THREE.Vector3(0, 1, 0);

function createSapPoolShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulse: { value: 0.2 },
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
      uniform float uPulse;
      varying vec2 vUv;
      void main() {
        vec2 c = (vUv - 0.5) * 2.0;
        float r = length(c);
        if (r > 1.0) discard;
        float ang = atan(c.y, c.x);
        float ripple = sin(r * 18.0 - uTime * 2.8 + sin(ang * 4.0) * 0.8) * 0.5 + 0.5;
        float vein = sin(ang * 6.0 + r * 8.0 - uTime * 1.4) * 0.5 + 0.5;
        vec3 deepViolet = vec3(0.24, 0.04, 0.34);
        vec3 hotMagenta = vec3(1.0, 0.22, 0.78) * (0.78 + uPulse * 0.55);
        vec3 col = mix(deepViolet, hotMagenta, clamp(ripple * 0.65 + vein * 0.35 + (1.0 - r) * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.94);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
  });
}

export function generateFeralseedMutation(
  sampleKind: BotanicalSampleKind,
  cycle: number,
): FeralseedOrganSpec[] {
  const kindSeed = sampleKind === 'fern' ? 1.13 : sampleKind === 'moss' ? 2.41 : 3.79;
  const items: FeralseedOrganSpec[] = [];
  for (let i = 0; i < FLORA_COUNT; i++) {
    const t = i / FLORA_COUNT;
    const hash = Math.abs(Math.sin((i + 1) * kindSeed + cycle * 0.77));
    if (sampleKind === 'fern') {
      items.push({
        index: i,
        radius: 0.75 + (i % 4) * 0.42 + hash * 0.25,
        angle: t * Math.PI * 2 + (i % 2) * 0.14,
        height: 0.55 + hash * 0.72,
        tilt: 0.34 + hash * 0.48,
        scaleX: 0.75 + hash * 0.45,
        scaleY: 1.0 + hash * 0.75,
        variant: (i % 3) as 0 | 1 | 2,
      });
    } else if (sampleKind === 'moss') {
      items.push({
        index: i,
        radius: 0.52 + (i % 5) * 0.38,
        angle: t * Math.PI * 2 + hash * 0.3,
        height: 0.26 + hash * 0.34,
        tilt: 0.14 + hash * 0.24,
        scaleX: 1.25 + hash * 0.58,
        scaleY: 0.58 + hash * 0.32,
        variant: (i % 3) as 0 | 1 | 2,
      });
    } else {
      items.push({
        index: i,
        radius: 0.68 + (i % 3) * 0.56 + hash * 0.18,
        angle: t * Math.PI * 2 * 1.5,
        height: 0.72 + hash * 0.88,
        tilt: -0.22 + hash * 0.54,
        scaleX: 0.66 + hash * 0.4,
        scaleY: 1.22 + hash * 0.68,
        variant: (i % 3) as 0 | 1 | 2,
      });
    }
  }
  return items;
}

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

function createChitinOrbTexture(): { map: THREE.DataTexture; emissiveMap: THREE.DataTexture } {
  const w = 512;
  const h = 512;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      const crack = Math.abs(Math.sin(nx * 28 + Math.cos(ny * 20)) * Math.cos(ny * 24));
      const sapVein = crack < 0.045;
      if (sapVein) {
        albedo[i] = 255;
        albedo[i + 1] = 46;
        albedo[i + 2] = 196;
        emissive[i] = 255;
        emissive[i + 1] = 46;
        emissive[i + 2] = 196;
      } else {
        const shade = 34 + Math.round(Math.sin(nx * 44 + ny * 38) * 12);
        albedo[i] = shade;
        albedo[i + 1] = Math.round(shade * 0.42);
        albedo[i + 2] = Math.round(shade * 1.65);
        emissive[i] = 10;
        emissive[i + 1] = 2;
        emissive[i + 2] = 20;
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

function createPetalSapTexture(): THREE.DataTexture {
  const w = 256;
  const h = 256;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const rimDist = Math.abs(u - 0.5) * 2;
      const vein = Math.exp(-Math.pow((u - 0.5) * 6.5, 2)) * (1 - v * 0.4);
      const sapEdge = rimDist > 0.78 || (v > 0.78 && Math.sin(u * 18 + v * 9) > 0.15) || (v > 0.9);
      if (sapEdge) {
        data[i] = 248;
        data[i + 1] = 44;
        data[i + 2] = 192;
      } else {
        const lime = 178 + Math.round(vein * 42 + Math.sin(u * 14 - v * 10) * 16);
        data[i] = Math.min(255, lime);
        data[i + 1] = Math.min(255, lime + 48);
        data[i + 2] = 28 + Math.round(vein * 18);
      }
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildCurvedScythePetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.48, 0.36, 0.25, 1.36);
  shape.lineTo(0.02, 1.62);
  shape.quadraticCurveTo(-0.2, 0.86, -0.25, 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 2,
    bevelSize: 0.024,
    bevelThickness: 0.024,
  });
  geo.translate(0, 0, -0.045);
  // Normalize UVs [0, 1] and add longitudinal predatory cup curve along Z
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const cup = (y / 1.62) * (y / 1.62) * 0.28 - Math.abs(x) * 0.14;
    pos.setZ(i, z + cup);
    uv.setXY(
      i,
      THREE.MathUtils.clamp((x + 0.3) / 0.82, 0, 1),
      THREE.MathUtils.clamp(y / 1.66, 0, 1),
    );
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function buildStarBlossomGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.18, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    // Pull alternating vertices outward into alien spiked star-flora points
    const spike = (Math.abs(Math.sin(x * 19 + y * 23 + z * 17)) > 0.48) ? 1.72 : 0.72;
    pos.setXYZ(i, (x / len) * 0.18 * spike, (y / len) * 0.18 * spike, (z / len) * 0.18 * spike);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildHollowChainLinkGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.1, -0.17);
  shape.lineTo(0.1, -0.17);
  shape.lineTo(0.1, 0.17);
  shape.lineTo(-0.1, 0.17);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.048, -0.11);
  hole.lineTo(0.048, -0.11);
  hole.lineTo(0.048, 0.11);
  hole.lineTo(-0.048, 0.11);
  hole.closePath();
  shape.holes.push(hole);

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

export function createFeralseedModel(): FeralseedModelInstance {
  const root = new THREE.Group();
  root.name = 'feralseed-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'feralseed-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'feralseed-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const orbTex = createChitinOrbTexture();
  track(orbTex.map);
  track(orbTex.emissiveMap);
  const petalTex = track(createPetalSapTexture());

  const orbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: orbTex.map,
      emissive: 0xffffff,
      emissiveMap: orbTex.emissiveMap,
      emissiveIntensity: 0.68,
      roughness: 0.44,
      metalness: 0.26,
    }),
  );

  const spikeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b265e,
      emissive: 0x26103e,
      emissiveIntensity: 0.35,
      roughness: 0.32,
      metalness: 0.62,
      flatShading: true,
    }),
  );

  const collarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff4ad4,
      emissive: 0xe028b8,
      emissiveIntensity: 1.0,
      roughness: 0.26,
    }),
  );

  const petalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: petalTex,
      emissive: 0x386a12,
      emissiveIntensity: 0.34,
      roughness: 0.4,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const chainLinkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5ae6ff,
      emissive: 0x1688a8,
      emissiveIntensity: 0.64,
      roughness: 0.24,
      metalness: 0.8,
    }),
  );

  const floraStalkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x341e4a,
      roughness: 0.62,
      metalness: 0.2,
    }),
  );

  const floraCrownMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2f24d,
      emissive: 0x5c8c14,
      emissiveIntensity: 0.5,
      roughness: 0.36,
      flatShading: true,
    }),
  );

  const cradleGeo = track(new THREE.CylinderGeometry(1.55, 1.72, 0.14, 18));
  const cradleMat = track(new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.48, metalness: 0.68 }));
  const cradlePlinth = new THREE.Mesh(cradleGeo, cradleMat);
  cradlePlinth.position.y = -1.24;
  cradlePlinth.name = 'feralseed-museum-cradle';
  anatomyGroup.add(cradlePlinth);

  const sapPoolMat = track(createSapPoolShaderMaterial());
  const sapPoolGeo = track(new THREE.CircleGeometry(1.44, 32));
  sapPoolGeo.rotateX(-Math.PI * 0.5);
  const sapPool = new THREE.Mesh(sapPoolGeo, sapPoolMat);
  sapPool.position.y = -1.165;
  sapPool.name = 'feralseed-sap-pool';
  anatomyGroup.add(sapPool);

  const coreRig = new THREE.Group();
  coreRig.position.y = 0.22;
  coreRig.name = 'feralseed-core-rig';
  anatomyGroup.add(coreRig);

  const orbGeo = track(new THREE.IcosahedronGeometry(0.68, 3));
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.name = 'feralseed-central-orb';
  coreRig.add(orb);

  const spikeGeo = track(new THREE.ConeGeometry(0.085, 0.44, 6));
  spikeGeo.translate(0, 0.22, 0);
  const spikeInst = new THREE.InstancedMesh(spikeGeo, spikeMat, SPIKE_COUNT);
  spikeInst.name = 'feralseed-orb-spikes';

  const collarGeo = track(new THREE.TorusGeometry(0.095, 0.025, 6, 12));
  collarGeo.rotateX(Math.PI * 0.5);
  const collarInst = new THREE.InstancedMesh(collarGeo, collarMat, SPIKE_COUNT);
  collarInst.name = 'feralseed-spike-collars';

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const dir = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < SPIKE_COUNT; i++) {
    const y = 1 - (i / (SPIKE_COUNT - 1)) * 2;
    const radAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    dir.set(Math.cos(theta) * radAtY, y, Math.sin(theta) * radAtY).normalize();
    _dummy.position.copy(dir).multiplyScalar(0.64);
    _dummy.quaternion.setFromUnitVectors(up, dir);
    _dummy.scale.setScalar(0.88 + (i % 3) * 0.14);
    _dummy.updateMatrix();
    spikeInst.setMatrixAt(i, _dummy.matrix);
    collarInst.setMatrixAt(i, _dummy.matrix);
  }
  spikeInst.instanceMatrix.needsUpdate = true;
  collarInst.instanceMatrix.needsUpdate = true;
  coreRig.add(spikeInst, collarInst);

  // 3 Concentric Whorls (18 sculpted curved cupped scythe petals)
  const petalGeo = track(buildCurvedScythePetalGeometry());
  const makeWhorl = (name: string, count: number, rad: number, yOff: number, tiltZ: number, scale: number) => {
    const ring = new THREE.Group();
    ring.position.y = 0.22;
    ring.name = name;
    anatomyGroup.add(ring);
    const meshes: THREE.Mesh[] = [];
    for (let i = 0; i < count; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / count) * Math.PI * 2 + tiltZ * 0.4;
      const p = new THREE.Mesh(petalGeo, petalMat);
      p.position.set(rad, yOff, 0);
      p.rotation.set(0.16, 0.18, tiltZ);
      p.scale.setScalar(scale);
      pivot.add(p);
      ring.add(pivot);
      meshes.push(p);
    }
    return { ring, meshes, baseTilt: tiltZ };
  };

  const outerWhorl = makeWhorl('feralseed-outer-petals', OUTER_PETALS, 0.86, -0.22, -0.92, 1.0);
  const middleWhorl = makeWhorl('feralseed-middle-petals', MIDDLE_PETALS, 0.74, -0.1, -0.66, 0.82);
  const innerWhorl = makeWhorl('feralseed-inner-petals', INNER_PETALS, 0.58, 0.0, -0.44, 0.64);

  // 4 Sweeping 3D metallic-cyan hollow link chains
  const linkGeo = track(buildHollowChainLinkGeometry());
  const chainInst = new THREE.InstancedMesh(linkGeo, chainLinkMat, TOTAL_LINKS);
  chainInst.name = 'feralseed-barcode-chains';
  chainInst.frustumCulled = false;
  anatomyGroup.add(chainInst);

  // 24 Multi-part Countergarden alien flora + 18 gnarled curling root tendrils
  const stalkGeo = track(new THREE.CylinderGeometry(0.032, 0.068, 0.72, 6));
  stalkGeo.translate(0, 0.36, 0);
  const stalkInst = new THREE.InstancedMesh(stalkGeo, floraStalkMat, FLORA_COUNT);
  stalkInst.name = 'feralseed-countergarden-stalks';

  const crownGeo = track(buildStarBlossomGeometry());
  const crownInst = new THREE.InstancedMesh(crownGeo, floraCrownMat, FLORA_COUNT);
  crownInst.name = 'feralseed-countergarden-blossoms';
  const stamenGeo = track(new THREE.SphereGeometry(0.068, 8, 8));
  const stamenInst = new THREE.InstancedMesh(stamenGeo, collarMat, FLORA_COUNT);
  stamenInst.name = 'feralseed-countergarden-stamens';
  anatomyGroup.add(stalkInst, crownInst, stamenInst);

  for (let r = 0; r < ROOT_TENDRIL_COUNT; r++) {
    const a = (r / ROOT_TENDRIL_COUNT) * Math.PI * 2;
    const pts = [
      new THREE.Vector3(Math.cos(a) * 0.45, -1.12, Math.sin(a) * 0.45),
      new THREE.Vector3(Math.cos(a + 0.25) * 1.15, -1.04, Math.sin(a + 0.25) * 1.15),
      new THREE.Vector3(Math.cos(a - 0.15) * 1.85, -1.16, Math.sin(a - 0.15) * 1.85),
    ];
    const rootGeo = track(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.04, 5, false));
    anatomyGroup.add(new THREE.Mesh(rootGeo, floraStalkMat));
  }

  // Volatile magenta sap droplets & mutagenic spore cloud (effectsGroup)
  const sapGeo = track(new THREE.ConeGeometry(0.045, 0.15, 6));
  const sapInst = new THREE.InstancedMesh(sapGeo, collarMat, SAP_DROP_COUNT);
  sapInst.name = 'feralseed-volatile-sap';
  sapInst.frustumCulled = false;
  effectsGroup.add(sapInst);

  const sporePositions = new Float32Array(SPORE_COUNT * 3);
  const sporeSeeds = new Float32Array(SPORE_COUNT * 3);
  for (let i = 0; i < SPORE_COUNT; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const rad = 0.75 + ((i * 17) % 100) * 0.018;
    sporeSeeds[i * 3] = Math.cos(a) * rad;
    sporeSeeds[i * 3 + 1] = -0.9 + ((i * 23) % 100) * 0.028;
    sporeSeeds[i * 3 + 2] = Math.sin(a) * rad;
    sporePositions[i * 3] = sporeSeeds[i * 3];
    sporePositions[i * 3 + 1] = sporeSeeds[i * 3 + 1];
    sporePositions[i * 3 + 2] = sporeSeeds[i * 3 + 2];
  }
  const sporeGeo = track(new THREE.BufferGeometry());
  const sporeAttr = new THREE.BufferAttribute(sporePositions, 3);
  sporeGeo.setAttribute('position', sporeAttr);
  const sporeMat = track(
    new THREE.PointsMaterial({
      color: 0xff6ee6,
      map: softGlowTex,
      size: 0.17,
      transparent: true,
      opacity: 0.86,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const sporePoints = new THREE.Points(sporeGeo, sporeMat);
  sporePoints.name = 'feralseed-mutagenic-spores';
  effectsGroup.add(sporePoints);

  let cachedKind: BotanicalSampleKind | null = null;
  let cachedCycle = -1;
  let cachedOrgans: FeralseedOrganSpec[] = [];

  const update = (_dt: number, state: FeralseedAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    orbMat.emissiveIntensity = 0.58 + state.mutationPulse * 0.85 + Math.sin(t * 2.1) * 0.1;
    collarMat.emissiveIntensity = 0.88 + state.mutationPulse * 0.95;
    sapPoolMat.uniforms.uTime.value = t * motion;
    sapPoolMat.uniforms.uPulse.value = state.mutationPulse;

    const breathe = Math.sin(t * 1.75 * motion) * 0.24 + state.mutationPulse * 0.34 - (state.refusing ? 0.3 : 0);
    outerWhorl.ring.rotation.y = t * 0.54 * state.petalSpeed * motion;
    middleWhorl.ring.rotation.y = -t * 0.68 * state.petalSpeed * motion;
    innerWhorl.ring.rotation.y = t * 0.86 * state.petalSpeed * motion;
    coreRig.rotation.y = t * 0.28 * motion;
    coreRig.position.y = 0.22 + Math.sin(t * 1.5 * motion) * 0.05;
    coreRig.scale.setScalar(1.0 + Math.sin(t * 2.4 * motion) * 0.04 + state.mutationPulse * 0.08);

    for (const w of [outerWhorl, middleWhorl, innerWhorl]) {
      for (let i = 0; i < w.meshes.length; i++) {
        w.meshes[i].rotation.z = w.baseTilt - breathe + Math.sin(t * 2.1 * motion + i) * 0.05;
      }
    }

    const evalChainPt = (c: number, f: number, out: THREE.Vector3) => {
      const baseAngle = (c / CHAIN_COUNT) * Math.PI * 2 + t * 0.2 * motion;
      const rad = 1.02 + f * 0.98 + Math.sin(t * 1.8 * motion + f * 3.8 + c) * 0.14;
      const y = -0.98 + f * 2.52 + Math.cos(t * 1.4 * motion + f * 3.0 + c) * 0.11;
      const a = baseAngle + f * 0.98;
      return out.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
    };

    let linkIdx = 0;
    for (let c = 0; c < CHAIN_COUNT; c++) {
      for (let l = 0; l < LINKS_PER_CHAIN; l++) {
        const f = l / (LINKS_PER_CHAIN - 1);
        evalChainPt(c, f, _chainP0);
        evalChainPt(c, Math.min(1, f + 0.04), _chainP1);
        _chainTan.subVectors(_chainP1, _chainP0).normalize();
        _chainQuat.setFromUnitVectors(_chainUp, _chainTan);
        _chainRoll.setFromAxisAngle(_chainAxisY, l % 2 === 0 ? 0 : Math.PI * 0.5);
        _chainQuat.multiply(_chainRoll);
        _dummy.position.copy(_chainP0);
        _dummy.quaternion.copy(_chainQuat);
        _dummy.scale.setScalar(0.96);
        _dummy.updateMatrix();
        chainInst.setMatrixAt(linkIdx++, _dummy.matrix);
      }
    }
    chainInst.instanceMatrix.needsUpdate = true;

    if (cachedKind !== state.sampleKind || cachedCycle !== state.mutationSeed) {
      cachedKind = state.sampleKind;
      cachedCycle = state.mutationSeed;
      cachedOrgans = generateFeralseedMutation(state.sampleKind, state.mutationSeed);
    }

    for (let i = 0; i < cachedOrgans.length; i++) {
      const org = cachedOrgans[i];
      const sway = Math.sin(t * 1.35 * motion + org.index * 0.6) * 0.08;
      const gx = Math.cos(org.angle) * org.radius;
      const gz = Math.sin(org.angle) * org.radius;
      const gy = -1.16;

      _dummy.position.set(gx, gy, gz);
      _dummy.rotation.set(org.tilt + sway, org.angle, sway * 0.7);
      _dummy.scale.set(org.scaleX, org.height * (0.88 + state.mutationPulse * 0.28), org.scaleX);
      _dummy.updateMatrix();
      stalkInst.setMatrixAt(i, _dummy.matrix);

      const stalkLen = 0.72 * org.height * (0.88 + state.mutationPulse * 0.28);
      _dummy.position.set(
        gx + Math.sin(org.angle) * Math.sin(org.tilt + sway) * stalkLen * 0.45,
        gy + Math.cos(org.tilt + sway) * stalkLen,
        gz + Math.cos(org.angle) * Math.sin(org.tilt + sway) * stalkLen * 0.45,
      );
      _dummy.rotation.set(t * 0.4 * motion + i, org.angle, sway);
      _dummy.scale.set(
        org.scaleX * (org.variant === 1 ? 1.35 : 0.92),
        org.scaleY * (0.85 + state.mutationPulse * 0.32),
        org.scaleX * (org.variant === 1 ? 1.35 : 0.92),
      );
      _dummy.updateMatrix();
      crownInst.setMatrixAt(i, _dummy.matrix);
      _dummy.scale.setScalar(0.85 + state.mutationPulse * 0.45);
      _dummy.updateMatrix();
      stamenInst.setMatrixAt(i, _dummy.matrix);
    }
    stalkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;
    stamenInst.instanceMatrix.needsUpdate = true;

    if (state.effectsEnabled) {
      for (let i = 0; i < SAP_DROP_COUNT; i++) {
        const a = (i / SAP_DROP_COUNT) * Math.PI * 2 + t * 0.35 * motion;
        const cycle = (t * 0.65 * motion + i * 0.23) % 1;
        const rad = 0.85 + cycle * 0.92;
        const y = 0.45 - cycle * 1.45;
        _dummy.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
        _dummy.rotation.set(0, a, 0.4);
        _dummy.scale.setScalar(0.75 + (1 - cycle) * 0.45);
        _dummy.updateMatrix();
        sapInst.setMatrixAt(i, _dummy.matrix);
      }
      sapInst.instanceMatrix.needsUpdate = true;

      const count = state.qualityTier === 'low' ? 90 : SPORE_COUNT;
      sporeGeo.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const bx = sporeSeeds[i * 3];
        const by = sporeSeeds[i * 3 + 1];
        const bz = sporeSeeds[i * 3 + 2];
        const rise = ((by + t * (0.45 + state.mutationPulse * 0.5) * motion + 2.8) % 2.9) - 1.05;
        sporePositions[i * 3] = bx + Math.sin(t * 1.2 * motion + i) * 0.16;
        sporePositions[i * 3 + 1] = rise;
        sporePositions[i * 3 + 2] = bz + Math.cos(t * 1.05 * motion + i) * 0.16;
      }
      sporeAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    sampleKind: 'fern',
    mutationSeed: 0,
    mutationPulse: 0.2,
    petalSpeed: 1.0,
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
