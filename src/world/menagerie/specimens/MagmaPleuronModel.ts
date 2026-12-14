import * as THREE from 'three';

export interface MagmaPleuronAnimationState {
  elapsed: number;
  thermalPulse: number;
  /** Heat [0..1] for each of the 5 geological stratum channels below the specimen. */
  channelHeat: readonly number[];
  /** Crust uplift [0..1] for each of the 5 geological stratum channels. */
  channelCrust: readonly number[];
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface MagmaPleuronModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: MagmaPleuronAnimationState): void;
  dispose(): void;
}

const SEGMENT_COUNT = 12;
const CHANNEL_COUNT = 5;
const EMBER_COUNT = 72;

const _dummy = new THREE.Object3D();

function createBasaltBarcodeTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inBarcodeStrip = x >= 44 && x <= 84 && y >= 24 && y <= 104;
      const bar = inBarcodeStrip && (((y * 3 + x) % 11) < 5);
      const crack = ((x * 7 + y * 13) % 53) === 0;
      if (bar) {
        data[i] = 48;
        data[i + 1] = 205;
        data[i + 2] = 255;
      } else if (crack) {
        data[i] = 242;
        data[i + 1] = 98;
        data[i + 2] = 28;
      } else {
        const shade = 34 + ((x * 17 + y * 31) % 24);
        data[i] = shade;
        data[i + 1] = shade + 2;
        data[i + 2] = shade + 6;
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
 * Pure Three.js procedural model for 001 — Magma Pleuron (Basalt Vanguard).
 * Zero museum/DOM dependencies so Museum and DEX//SCULPT share byte-identical source.
 */
export function createMagmaPleuronModel(): MagmaPleuronModelInstance {
  const root = new THREE.Group();
  root.name = 'magma-pleuron-model-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'magma-pleuron-anatomy';
  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'magma-pleuron-effects';
  root.add(anatomyGroup, effectsGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => { geometries.push(g); return g; };
  const trackMat = <T extends THREE.Material>(m: T): T => { materials.push(m); return m; };

  const basaltTex = createBasaltBarcodeTexture();
  textures.push(basaltTex);

  const basaltArmorMat = trackMat(new THREE.MeshStandardMaterial({
    map: basaltTex,
    color: 0x3b4048,
    roughness: 0.78,
    metalness: 0.35,
  }));
  const darkSlateMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x1a1c20,
    roughness: 0.88,
    metalness: 0.2,
  }));
  const magmaSeamMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0xff7028,
    emissive: 0xff5212,
    emissiveIntensity: 1.5,
    roughness: 0.35,
  }));
  const azureBarcodeMat = trackMat(new THREE.MeshStandardMaterial({
    color: 0x5be3ff,
    emissive: 0x24b8f0,
    emissiveIntensity: 1.35,
    roughness: 0.25,
  }));

  // ── Articulated 12-Segment Centipede Body ──
  const spineGroup = new THREE.Group();
  spineGroup.name = 'magma-pleuron-body';
  spineGroup.position.set(0, -0.45, 0);
  anatomyGroup.add(spineGroup);

  const segments: THREE.Group[] = [];
  const legPairs: [THREE.Group, THREE.Group][] = [];

  const armorGeo = trackGeo(new THREE.CylinderGeometry(0.68, 0.78, 0.74, 7));
  const coreGeo = trackGeo(new THREE.SphereGeometry(0.46, 10, 8));
  const barcodeGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.06, 0.44));
  const upperLegGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.06, 0.72, 5));
  const lowerLegGeo = trackGeo(new THREE.ConeGeometry(0.06, 0.65, 5));

  for (let i = 0; i < SEGMENT_COUNT; i++) {
    const taper = 1 - (i / SEGMENT_COUNT) * 0.58;
    const seg = new THREE.Group();
    seg.name = `magma-pleuron-segment-${i}`;

    const shell = new THREE.Mesh(armorGeo, basaltArmorMat);
    shell.rotation.x = Math.PI * 0.5;
    shell.scale.set(1.18 * taper, 1.0, 0.78 * taper);

    const innerMagma = new THREE.Mesh(coreGeo, magmaSeamMat);
    innerMagma.scale.set(0.95 * taper, 0.72 * taper, 1.15 * taper);

    const barcodePlate = new THREE.Mesh(barcodeGeo, azureBarcodeMat);
    barcodePlate.position.set(0, 0.56 * taper, 0);
    barcodePlate.scale.setScalar(taper);

    seg.add(shell, innerMagma, barcodePlate);

    const leftLeg = new THREE.Group();
    const rightLeg = new THREE.Group();
    for (const [side, leg] of [[-1, leftLeg], [1, rightLeg]] as const) {
      leg.position.set(side * 0.66 * taper, -0.08, 0);
      const upper = new THREE.Mesh(upperLegGeo, darkSlateMat);
      upper.position.set(side * 0.24 * taper, -0.18, 0);
      upper.rotation.z = side * 0.85;
      const lower = new THREE.Mesh(lowerLegGeo, magmaSeamMat);
      lower.position.set(side * 0.48 * taper, -0.58, 0);
      lower.rotation.z = side * 0.18 + Math.PI;
      leg.add(upper, lower);
      seg.add(leg);
    }

    spineGroup.add(seg);
    segments.push(seg);
    legPairs.push([leftLeg, rightLeg]);
  }

  // Head carapace & heavy curved excavation mandibles on segment 0
  const head = segments[0];
  const crownPlate = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.74, 1.35, 6)), basaltArmorMat);
  crownPlate.rotation.x = Math.PI * 0.44;
  crownPlate.position.set(0, 0.12, 0.85);
  crownPlate.name = 'magma-pleuron-head-crest';
  head.add(crownPlate);

  for (const side of [-1, 1]) {
    const mandible = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.16, 1.15, 5)), darkSlateMat);
    mandible.rotation.x = Math.PI * 0.58;
    mandible.rotation.z = -side * 0.28;
    mandible.position.set(side * 0.46, -0.22, 1.18);
    const eye = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.08, 8, 8)), magmaSeamMat);
    eye.position.set(side * 0.44, 0.16, 0.72);
    head.add(mandible, eye);
  }

  // ── Bounded 5-Channel Geological Stratum Bed beneath specimen ──
  const bedGroup = new THREE.Group();
  bedGroup.name = 'magma-pleuron-stratum-bed';
  bedGroup.position.set(0, -1.65, 0);
  anatomyGroup.add(bedGroup);

  const bedBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.2, 4.5, 0.34, 12)), darkSlateMat);
  bedBase.position.y = -0.2;
  bedGroup.add(bedBase);

  const channelMats: THREE.MeshStandardMaterial[] = [];
  const channelBars: THREE.Mesh[] = [];
  const crustBlocks: THREE.Mesh[] = [];

  for (let c = 0; c < CHANNEL_COUNT; c++) {
    const angle = ((c - 2) / 2) * 0.55;
    const chMat = trackMat(new THREE.MeshStandardMaterial({
      color: 0x2a1812,
      emissive: 0xff5414,
      emissiveIntensity: 0.15,
      roughness: 0.55,
    }));
    channelMats.push(chMat);

    const channel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.12, 6.2)), chMat);
    channel.position.set(Math.sin(angle) * 1.5, 0.02, 0);
    channel.rotation.y = angle * 0.4;
    channel.name = `magma-channel-${c}`;
    bedGroup.add(channel);
    channelBars.push(channel);

    const crust = new THREE.Mesh(trackGeo(new THREE.DodecahedronGeometry(0.42, 0)), basaltArmorMat);
    crust.position.set(Math.sin(angle) * 1.9, 0.08, 1.3 - (c % 2) * 0.9);
    crust.scale.set(1.2, 0.35, 1.5);
    crust.name = `magma-stratum-crust-${c}`;
    bedGroup.add(crust);
    crustBlocks.push(crust);
  }

  // ── Rising Thermal Embers (Effects layer) ──
  const emberGeo = trackGeo(new THREE.OctahedronGeometry(0.055, 0));
  const emberMat = trackMat(new THREE.MeshBasicMaterial({
    color: 0xff8c3a,
    transparent: true,
    opacity: 0.85,
  }));
  const emberInst = new THREE.InstancedMesh(emberGeo, emberMat, EMBER_COUNT);
  emberInst.name = 'magma-pleuron-embers';
  effectsGroup.add(emberInst);

  return {
    root,
    anatomyGroup,
    effectsGroup,
    update(_dt: number, state: MagmaPleuronAnimationState): void {
      const t = state.reducedMotion ? 0 : state.elapsed;
      effectsGroup.visible = state.effectsEnabled;

      magmaSeamMat.emissiveIntensity = state.refusing ? 0.25 : 1.15 + state.thermalPulse * 0.95;
      azureBarcodeMat.emissiveIntensity = state.refusing ? 0.2 : 1.2 + state.thermalPulse * 0.5;

      // Sequential serpentine centipede articulation along a curved trench path
      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const seg = segments[i];
        const phase = t * 1.45 - i * 0.42;
        const pathZ = 2.6 - i * 0.56;
        const pathX = Math.sin(phase * 0.65) * 0.95;
        const heave = state.reducedMotion ? 0 : Math.abs(Math.sin(phase)) * 0.14;
        seg.position.set(pathX, heave, pathZ);
        seg.rotation.y = Math.cos(phase * 0.65) * 0.36;
        seg.rotation.x = state.reducedMotion ? 0 : Math.cos(phase) * 0.08;

        const [lLeg, rLeg] = legPairs[i];
        const stride = state.reducedMotion ? 0 : Math.sin(t * 4.2 - i * 0.7) * 0.32;
        lLeg.rotation.x = stride;
        rLeg.rotation.x = -stride;
      }

      // Update bounded geological channel heat & raised cooling crust
      for (let c = 0; c < CHANNEL_COUNT; c++) {
        const heat = state.channelHeat[c] ?? 0;
        const crust = state.channelCrust[c] ?? 0;
        channelMats[c].emissiveIntensity = 0.08 + heat * 1.85;
        channelBars[c].scale.y = 1 + heat * 0.8;
        crustBlocks[c].scale.y = 0.25 + crust * 1.25;
        crustBlocks[c].position.y = 0.05 + crust * 0.22;
      }

      if (!state.effectsEnabled) return;

      for (let i = 0; i < EMBER_COUNT; i++) {
        const rise = ((t * 0.48 + i * 0.137) % 1);
        const angle = i * 2.399;
        const rad = 0.8 + (i % 7) * 0.42;
        _dummy.position.set(
          Math.cos(angle + t * 0.2) * rad,
          -1.4 + rise * 3.4,
          Math.sin(angle) * rad * 1.3,
        );
        _dummy.rotation.set(t + i, t * 0.7, 0);
        const s = state.qualityTier === 'low' && i % 2 === 1 ? 0 : (1 - rise * 0.65);
        _dummy.scale.setScalar(s);
        _dummy.updateMatrix();
        emberInst.setMatrixAt(i, _dummy.matrix);
      }
      emberInst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      for (const g of geometries) g.dispose();
      for (const m of materials) m.dispose();
      for (const tx of textures) tx.dispose();
    },
  };
}
