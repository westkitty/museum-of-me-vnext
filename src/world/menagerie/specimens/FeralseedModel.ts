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

const SPIKE_COUNT = 32;
const OUTER_PETALS = 8;
const INNER_PETALS = 6;
const CHAIN_COUNT = 4;
const LINKS_PER_CHAIN = 16;
const TOTAL_LINKS = CHAIN_COUNT * LINKS_PER_CHAIN;
const FLORA_COUNT = 24;
const SAP_DROP_COUNT = 32;
const SPORE_COUNT = 180;

const _dummy = new THREE.Object3D();

/**
 * Deterministic bounded growth grammar for Feralseed's Countergarden transformation.
 */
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
      const a = Math.pow(Math.max(0, 1 - r), 2.0);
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
  const w = 128;
  const h = 128;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      const crack = Math.abs(Math.sin(nx * 24 + Math.cos(ny * 16)) * Math.cos(ny * 20));
      const sapVein = crack < 0.05;
      if (sapVein) {
        albedo[i] = 255;
        albedo[i + 1] = 46;
        albedo[i + 2] = 196;
        emissive[i] = 255;
        emissive[i + 1] = 46;
        emissive[i + 2] = 196;
      } else {
        const shade = 36 + Math.round(Math.sin(nx * 40 + ny * 35) * 10);
        albedo[i] = shade;
        albedo[i + 1] = Math.round(shade * 0.45);
        albedo[i + 2] = Math.round(shade * 1.6);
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
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const sapDrip = Math.sin(u * 26 + v * 10) > 0.72 || v > 0.84;
      if (sapDrip) {
        data[i] = 255;
        data[i + 1] = 46;
        data[i + 2] = 196;
      } else {
        const lime = 186 + Math.round(Math.sin(u * 18 - v * 14) * 28);
        data[i] = lime;
        data[i + 1] = Math.min(255, lime + 46);
        data[i + 2] = 36;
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

function buildScythePetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.46, 0.35, 0.24, 1.32);
  shape.lineTo(0.02, 1.56);
  shape.quadraticCurveTo(-0.18, 0.84, -0.24, 0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.024,
    bevelThickness: 0.024,
  });
  geo.translate(0, 0, -0.045);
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
      emissiveIntensity: 0.65,
      roughness: 0.48,
      metalness: 0.24,
    }),
  );

  const spikeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b2a5a,
      emissive: 0x26123c,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.58,
      flatShading: true,
    }),
  );

  const collarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff54d8,
      emissive: 0xd930b8,
      emissiveIntensity: 0.95,
      roughness: 0.28,
    }),
  );

  const petalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: petalTex,
      emissive: 0x366612,
      emissiveIntensity: 0.34,
      roughness: 0.42,
      metalness: 0.14,
      side: THREE.DoubleSide,
    }),
  );

  const chainLinkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5ae6ff,
      emissive: 0x1688a8,
      emissiveIntensity: 0.62,
      roughness: 0.26,
      metalness: 0.78,
    }),
  );

  const floraStalkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3a244f,
      roughness: 0.65,
      metalness: 0.18,
    }),
  );

  const floraCrownMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xc2f24d,
      emissive: 0x5c8c14,
      emissiveIntensity: 0.48,
      roughness: 0.38,
      flatShading: true,
    }),
  );

  // 1. Museum cradle ring (non-mobile containment mount)
  const cradleGeo = track(new THREE.TorusGeometry(1.72, 0.055, 10, 48));
  const cradleMat = track(new THREE.MeshStandardMaterial({ color: 0x48505a, roughness: 0.4, metalness: 0.75 }));
  const cradleRing = new THREE.Mesh(cradleGeo, cradleMat);
  cradleRing.position.y = 0.22;
  cradleRing.name = 'feralseed-museum-cradle';
  anatomyGroup.add(cradleRing);

  // 2. Central spiked violet orb + glowing magenta-collared metallic spikes
  const orbGeo = track(new THREE.IcosahedronGeometry(0.68, 3));
  const orb = new THREE.Mesh(orbGeo, orbMat);
  orb.position.y = 0.22;
  orb.name = 'feralseed-central-orb';
  anatomyGroup.add(orb);

  const spikeGeo = track(new THREE.ConeGeometry(0.088, 0.42, 6));
  spikeGeo.translate(0, 0.21, 0);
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
    _dummy.position.copy(dir).multiplyScalar(0.64).add(new THREE.Vector3(0, 0.22, 0));
    _dummy.quaternion.setFromUnitVectors(up, dir);
    _dummy.scale.setScalar(0.9 + (i % 3) * 0.14);
    _dummy.updateMatrix();
    spikeInst.setMatrixAt(i, _dummy.matrix);
    collarInst.setMatrixAt(i, _dummy.matrix);
  }
  spikeInst.instanceMatrix.needsUpdate = true;
  collarInst.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(spikeInst, collarInst);

  // 3. Outer & Inner sculpted curved scythe calyx petals
  const petalGeo = track(buildScythePetalGeometry());
  const outerRing = new THREE.Group();
  outerRing.position.y = 0.22;
  outerRing.name = 'feralseed-outer-petals';
  anatomyGroup.add(outerRing);

  const innerRing = new THREE.Group();
  innerRing.position.y = 0.22;
  innerRing.name = 'feralseed-inner-petals';
  anatomyGroup.add(innerRing);

  const outerPetals: THREE.Mesh[] = [];
  for (let i = 0; i < OUTER_PETALS; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / OUTER_PETALS) * Math.PI * 2;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(0.84, -0.22, 0);
    petal.rotation.set(0.18, 0.2, -0.52);
    petal.scale.set(0.96, 1.05, 1.0);
    pivot.add(petal);
    outerRing.add(pivot);
    outerPetals.push(petal);
  }

  const innerPetals: THREE.Mesh[] = [];
  for (let i = 0; i < INNER_PETALS; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = (i / INNER_PETALS) * Math.PI * 2 + 0.35;
    const petal = new THREE.Mesh(petalGeo, petalMat);
    petal.position.set(0.64, -0.05, 0);
    petal.rotation.set(-0.15, -0.25, -0.28);
    petal.scale.set(0.72, 0.78, 0.85);
    pivot.add(petal);
    innerRing.add(pivot);
    innerPetals.push(petal);
  }

  // 4. Sweeping 3D metallic-cyan hollow barcode link chains
  const linkGeo = track(buildHollowChainLinkGeometry());
  const chainInst = new THREE.InstancedMesh(linkGeo, chainLinkMat, TOTAL_LINKS);
  chainInst.name = 'feralseed-barcode-chains';
  chainInst.frustumCulled = false;
  anatomyGroup.add(chainInst);

  // 5. Multi-part mutated Countergarden alien flora (24 stalks + spiked blossoms)
  const stalkGeo = track(new THREE.CylinderGeometry(0.032, 0.068, 0.72, 6));
  stalkGeo.translate(0, 0.36, 0);
  const stalkInst = new THREE.InstancedMesh(stalkGeo, floraStalkMat, FLORA_COUNT);
  stalkInst.name = 'feralseed-countergarden-stalks';

  const crownGeo = track(new THREE.OctahedronGeometry(0.22, 0));
  const crownInst = new THREE.InstancedMesh(crownGeo, floraCrownMat, FLORA_COUNT);
  crownInst.name = 'feralseed-countergarden-blossoms';
  anatomyGroup.add(stalkInst, crownInst);

  // 6. Volatile magenta sap droplets & mutagenic spore cloud (effectsGroup)
  const sapGeo = track(new THREE.ConeGeometry(0.045, 0.14, 6));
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
      opacity: 0.85,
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
    orbMat.emissiveIntensity = 0.55 + state.mutationPulse * 0.85 + Math.sin(t * 2.1) * 0.1;
    collarMat.emissiveIntensity = 0.85 + state.mutationPulse * 0.95;

    // Breathing + counter-rotating scythe petal whorls
    const breathe = Math.sin(t * 1.45 * motion) * 0.16 + state.mutationPulse * 0.24 - (state.refusing ? 0.3 : 0);
    outerRing.rotation.y = t * 0.42 * state.petalSpeed * motion;
    innerRing.rotation.y = -t * 0.68 * state.petalSpeed * motion;
    orb.rotation.y = t * 0.22 * motion;

    for (let i = 0; i < outerPetals.length; i++) {
      outerPetals[i].rotation.z = -0.92 - breathe + Math.sin(t * 2.0 * motion + i) * 0.05;
    }
    for (let i = 0; i < innerPetals.length; i++) {
      innerPetals[i].rotation.z = -0.58 - breathe * 0.8 + Math.cos(t * 2.3 * motion + i) * 0.06;
    }

    // Articulated undulating 3D hollow link chains
    let linkIdx = 0;
    for (let c = 0; c < CHAIN_COUNT; c++) {
      const baseAngle = (c / CHAIN_COUNT) * Math.PI * 2 + t * 0.18 * motion;
      for (let l = 0; l < LINKS_PER_CHAIN; l++) {
        const f = l / (LINKS_PER_CHAIN - 1);
        const rad = 1.05 + f * 0.95 + Math.sin(t * 1.6 * motion + f * 3.5 + c) * 0.12;
        const y = -0.95 + f * 2.45 + Math.cos(t * 1.3 * motion + f * 2.8 + c) * 0.1;
        const a = baseAngle + f * 0.95;
        _dummy.position.set(Math.cos(a) * rad, y, Math.sin(a) * rad);
        _dummy.rotation.set(0.35 + f * 0.5, a + (l % 2 === 0 ? 0 : Math.PI * 0.5), 0.28);
        _dummy.scale.setScalar(0.95);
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

      // Tip blossom sits at top of tilted stalk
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
    }
    stalkInst.instanceMatrix.needsUpdate = true;
    crownInst.instanceMatrix.needsUpdate = true;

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

      const count = state.qualityTier === 'low' ? 75 : SPORE_COUNT;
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
