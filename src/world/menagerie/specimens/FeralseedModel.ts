import * as THREE from 'three';

export type BotanicalSampleKind = 'fern' | 'moss' | 'orchid';

export interface FeralseedOrganSpec {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly rotY: number;
  readonly rotZ: number;
  readonly hueKind: 0 | 1 | 2;
}

export interface FeralseedAnimationState {
  elapsed: number;
  petalSpeed: number;
  mutationPulse: number;
  sampleKind: BotanicalSampleKind;
  mutationSeed: number;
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

const POOL_SIZE = 24;
const SAP_COUNT = 56;
const _dummy = new THREE.Object3D();

/**
 * Compact deterministic growth grammar ("The Unfamiliar Garden") transforming
 * a small botanical sample into bounded mutated radial/helical/crystalline organs.
 */
export function generateFeralseedMutation(
  sampleKind: BotanicalSampleKind,
  seed: number,
): FeralseedOrganSpec[] {
  const specs: FeralseedOrganSpec[] = [];
  const s = Math.abs(Math.floor(seed)) + 1;
  for (let i = 0; i < POOL_SIZE; i++) {
    const u = i / POOL_SIZE;
    if (sampleKind === 'fern') {
      // Spiral helical tendrils with serrated chartreuse/magenta forks
      const angle = i * 0.68 + s * 0.4;
      const r = 0.35 + u * 2.15;
      specs.push({
        x: Math.cos(angle) * r,
        y: 0.18 + Math.sin(u * Math.PI) * 0.85,
        z: Math.sin(angle) * r,
        scale: 0.42 + (1 - u) * 0.55,
        rotY: -angle,
        rotZ: 0.35 + u * 0.5,
        hueKind: (i % 3) as 0 | 1 | 2,
      });
    } else if (sampleKind === 'moss') {
      // Dense radial crystalline spore clusters hugging the tray
      const ring = Math.floor(i / 6);
      const angle = (i % 6) * (Math.PI / 3) + ring * 0.32 + s * 0.2;
      const r = 0.45 + ring * 0.52;
      specs.push({
        x: Math.cos(angle) * r,
        y: 0.14 + (i % 3) * 0.18,
        z: Math.sin(angle) * r,
        scale: 0.5 + (i % 4) * 0.16,
        rotY: angle,
        rotZ: 0.12 * ((i % 2) ? 1 : -1),
        hueKind: ((i + 1) % 3) as 0 | 1 | 2,
      });
    } else {
      // Tall alien orchid-like geometric spires & hooked petals
      const angle = (i / POOL_SIZE) * Math.PI * 2 + s * 0.3;
      const r = 0.55 + (i % 3) * 0.68;
      specs.push({
        x: Math.cos(angle) * r,
        y: 0.32 + (i % 4) * 0.34,
        z: Math.sin(angle) * r,
        scale: 0.45 + (i % 3) * 0.28,
        rotY: angle + 0.5,
        rotZ: -0.25 + (i % 2) * 0.5,
        hueKind: ((i + 2) % 3) as 0 | 1 | 2,
      });
    }
  }
  return specs;
}

function createBarcodeChainTexture(): THREE.DataTexture {
  const w = 64;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const link = ((y + Math.floor(x / 8) * 3) % 16) < 9;
      if (link && x > 10 && x < 54) {
        data[i] = 74;
        data[i + 1] = 224;
        data[i + 2] = 235;
      } else {
        data[i] = 30;
        data[i + 1] = 36;
        data[i + 2] = 52;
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
 * Pure Three.js procedural model for 021 — Feralseed (Mutation Vector).
 * Original source-grounded construction from S4 folio drk-021 and verified plates.
 * Zero museum/DOM dependencies so Museum and DEX//SCULPT share byte-identical source.
 */
export function createFeralseedModel(): FeralseedModelInstance {
  const root = new THREE.Group();
  root.name = 'feralseed-model-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'feralseed-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'feralseed-effects';
  root.add(anatomyGroup, effectsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  const chainTex = createBarcodeChainTexture();
  textures.push(chainTex);

  const orbMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x261d36,
    emissive: 0x2b1240,
    emissiveIntensity: 0.45,
    roughness: 0.55,
    metalness: 0.25,
  }));
  const petalMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x99d63c,
    emissive: 0x2e4a12,
    emissiveIntensity: 0.38,
    roughness: 0.48,
    metalness: 0.15,
    side: THREE.DoubleSide,
  }));
  const sapMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xd9359e,
    emissive: 0xb0187b,
    emissiveIntensity: 1.05,
    roughness: 0.22,
    transparent: true,
    opacity: 0.9,
  }));
  const chainMat = trackMat(new THREE.MeshStandardMaterial({
    map: chainTex,
    color: 0x89eef7,
    emissive: 0x1d7080,
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.45,
  }));
  const cradleMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x3b332b,
    roughness: 0.48,
    metalness: 0.72,
  }));

  // ── Museum Suspension Cradle (Feralseed is canonically launched, not ambulatory) ──
  const cradleGroup = new THREE.Group();
  cradleGroup.name = 'feralseed-suspension-cradle';
  anatomyGroup.add(cradleGroup);

  const ringFrame = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(2.55, 0.08, 8, 36)), cradleMat);
  ringFrame.position.y = 0.8;
  const trayBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.75, 2.95, 0.28, 24)), cradleMat);
  trayBase.position.y = -2.1;
  trayBase.name = 'feralseed-countergarden-tray';
  cradleGroup.add(ringFrame, trayBase);

  for (const side of [-1, 1]) {
    const strut = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.09, 2.9, 8)), cradleMat);
    strut.position.set(side * 2.55, -0.65, 0);
    cradleGroup.add(strut);
  }

  // ── Central Spiked Orb (at Y = +0.8) ──
  const orbGroup = new THREE.Group();
  orbGroup.name = 'feralseed-spiked-orb';
  orbGroup.position.set(0, 0.8, 0);
  anatomyGroup.add(orbGroup);

  const coreSphere = new THREE.Mesh(trackGeo(new THREE.IcosahedronGeometry(0.95, 1)), orbMat);
  orbGroup.add(coreSphere);

  const spikeGeo = trackGeo(new THREE.ConeGeometry(0.14, 0.75, 5));
  const spikeDirs: readonly [number, number, number][] = [
    [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
    [0.7, 0.7, 0], [-0.7, 0.7, 0], [0.7, -0.7, 0], [-0.7, -0.7, 0],
    [0, 0.7, 0.7], [0, 0.7, -0.7], [0, -0.7, 0.7], [0, -0.7, -0.7],
  ];
  for (const [dx, dy, dz] of spikeDirs) {
    const spike = new THREE.Mesh(spikeGeo, orbMat);
    spike.position.set(dx * 1.12, dy * 1.12, dz * 1.12);
    spike.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    orbGroup.add(spike);

    // Volatile sap pore at spike base
    const pore = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.11, 8, 6)), sapMat);
    pore.position.set(dx * 0.92, dy * 0.92, dz * 0.92);
    orbGroup.add(pore);
  }

  // Two independently rotating petal rings
  const innerPetalRing = new THREE.Group();
  innerPetalRing.name = 'feralseed-inner-petals';
  const outerPetalRing = new THREE.Group();
  outerPetalRing.name = 'feralseed-outer-petals';
  orbGroup.add(innerPetalRing, outerPetalRing);

  const petalGeo = trackGeo(new THREE.ConeGeometry(0.48, 1.85, 4));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p1 = new THREE.Mesh(petalGeo, petalMat);
    p1.position.set(Math.cos(a) * 1.45, Math.sin(i * 1.1) * 0.18, Math.sin(a) * 1.45);
    p1.rotation.z = Math.PI * 0.25;
    p1.rotation.y = -a;
    innerPetalRing.add(p1);

    const p2 = new THREE.Mesh(petalGeo, petalMat);
    p2.scale.set(1.18, 1.28, 0.82);
    p2.position.set(Math.cos(a + 0.52) * 1.92, 0.25, Math.sin(a + 0.52) * 1.92);
    p2.rotation.z = -Math.PI * 0.34;
    p2.rotation.y = -(a + 0.52);
    outerPetalRing.add(p2);
  }

  // ── Pooled Mutated Countergarden Flora (24 bounded meshes) ──
  const floraGroup = new THREE.Group();
  floraGroup.name = 'feralseed-mutated-flora';
  floraGroup.position.set(0, -1.96, 0);
  anatomyGroup.add(floraGroup);

  const floraGeos = [
    trackGeo(new THREE.ConeGeometry(0.16, 0.95, 5)),
    trackGeo(new THREE.OctahedronGeometry(0.24, 0)),
    trackGeo(new THREE.CylinderGeometry(0.06, 0.14, 0.85, 5)),
  ];
  const floraMats = [petalMat, sapMat, chainMat];
  const floraPool: THREE.Mesh[] = [];
  for (let i = 0; i < POOL_SIZE; i++) {
    const mesh = new THREE.Mesh(floraGeos[i % 3], floraMats[i % 3]);
    mesh.name = `feralseed-flora-organ-${i}`;
    floraGroup.add(mesh);
    floraPool.push(mesh);
  }

  // ── Barcode Chains & Volatile Sap Droplets (Effects layer) ──
  for (const side of [-1, 1]) {
    const chain = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.26, 3.6, 0.04)), chainMat);
    chain.position.set(side * 1.75, 0.75, side * 0.8);
    chain.rotation.z = side * 0.38;
    chain.name = `feralseed-barcode-chain-${side < 0 ? 'l' : 'r'}`;
    effectsGroup.add(chain);
  }

  const sapGeo = trackGeo(new THREE.SphereGeometry(0.065, 6, 6));
  const sapInst = new THREE.InstancedMesh(sapGeo, sapMat, SAP_COUNT);
  sapInst.name = 'feralseed-volatile-sap';
  effectsGroup.add(sapInst);

  let lastAppliedSample: BotanicalSampleKind | null = null;
  let lastAppliedSeed = -1;
  let currentSpecs: FeralseedOrganSpec[] = generateFeralseedMutation('fern', 1);

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: FeralseedAnimationState): void {
      const t = state.reducedMotion ? 0 : state.elapsed;
      effectsGroup.visible = state.effectsEnabled;

      if (state.sampleKind !== lastAppliedSample || state.mutationSeed !== lastAppliedSeed) {
        lastAppliedSample = state.sampleKind;
        lastAppliedSeed = state.mutationSeed;
        currentSpecs = generateFeralseedMutation(state.sampleKind, state.mutationSeed);
      }

      // Orb remains cradle-mounted (never walks/flies), rotating petals independently
      innerPetalRing.rotation.y = t * 0.55 * state.petalSpeed;
      innerPetalRing.rotation.x = state.reducedMotion ? 0 : Math.sin(t * 0.7) * 0.12;
      outerPetalRing.rotation.y = -t * 0.38 * state.petalSpeed;
      outerPetalRing.rotation.z = state.reducedMotion ? 0 : Math.cos(t * 0.5) * 0.14;
      sapMat.emissiveIntensity = state.refusing ? 0.25 : 0.95 + state.mutationPulse * 0.85;

      for (let i = 0; i < POOL_SIZE; i++) {
        const spec = currentSpecs[i];
        const m = floraPool[i];
        const sway = state.reducedMotion ? 0 : Math.sin(t * 1.6 + i * 0.5) * 0.06;
        m.position.set(spec.x, spec.y, spec.z);
        m.rotation.set(sway, spec.rotY, spec.rotZ + sway);
        m.scale.setScalar(spec.scale * (0.9 + state.mutationPulse * 0.2));
      }

      if (!state.effectsEnabled) return;

      for (let i = 0; i < SAP_COUNT; i++) {
        const angle = i * 2.399 + t * 0.35;
        const drop = (t * 0.42 + i * 0.11) % 1;
        const r = 0.5 + (i % 5) * 0.34;
        _dummy.position.set(
          Math.cos(angle) * r,
          0.95 - drop * 2.85,
          Math.sin(angle) * r,
        );
        _dummy.rotation.set(0, 0, 0);
        const s = state.qualityTier === 'low' && i % 2 === 1 ? 0 : 1 - drop * 0.45;
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        sapInst.setMatrixAt(i, _dummy.matrix);
      }
      sapInst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const tx of textures) tx.dispose();
    },
  };
}
