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

const SEGMENT_COUNT = 18;
const CHANNEL_COUNT = 5;
const ROCK_COUNT = 48;
const EMBER_COUNT = 160;

const _dummy = new THREE.Object3D();
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();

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

function createBasaltArmorTextures(): {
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
      const crackA = Math.abs(Math.sin(nx * 24 + Math.sin(ny * 18) * 1.3));
      const crackB = Math.abs(Math.cos(ny * 28 - Math.cos(nx * 16) * 1.1));
      const crack = crackA * crackB;
      const grain = 0.5 + 0.5 * Math.sin(nx * 60 + ny * 45);

      const inDorsalStrip = nx >= 0.37 && nx <= 0.63 && ny >= 0.14 && ny <= 0.86;
      const barCode = inDorsalStrip && ((Math.floor(nx * 64) + Math.floor(ny * 18)) % 5 < 2);
      const lavaCrack = !inDorsalStrip && crack < 0.042;

      if (barCode) {
        albedo[i] = 44;
        albedo[i + 1] = 220;
        albedo[i + 2] = 255;
        emissive[i] = 36;
        emissive[i + 1] = 205;
        emissive[i + 2] = 255;
        bump[i] = 180;
      } else if (lavaCrack) {
        albedo[i] = 250;
        albedo[i + 1] = 110;
        albedo[i + 2] = 28;
        emissive[i] = 255;
        emissive[i + 1] = 95;
        emissive[i + 2] = 18;
        bump[i] = 45;
      } else {
        const shade = 26 + Math.round(grain * 22);
        albedo[i] = shade;
        albedo[i + 1] = shade + 3;
        albedo[i + 2] = shade + 8;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
        bump[i] = 120 + Math.round(grain * 110);
      }
      albedo[i + 3] = 255;
      emissive[i + 3] = 255;
      bump[i + 1] = bump[i];
      bump[i + 2] = bump[i];
      bump[i + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, w, h, THREE.RGBAFormat);
  const emissiveMap = new THREE.DataTexture(emissive, w, h, THREE.RGBAFormat);
  const bumpMap = new THREE.DataTexture(bump, w, h, THREE.RGBAFormat);
  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }
  return { map, emissiveMap, bumpMap };
}

function createMoltenFlowTexture(): THREE.DataTexture {
  const w = 128;
  const h = 128;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const u = x / w;
      const v = y / h;
      const crust = Math.sin(u * 18 + Math.sin(v * 14) * 1.4) * Math.cos(v * 22);
      const hot = crust > 0.15 ? 0.25 : 0.95;
      data[i] = Math.round(255 * hot);
      data[i + 1] = Math.round((crust > 0.15 ? 45 : 155) * hot);
      data[i + 2] = Math.round(24 * hot);
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function buildCurvedMandibleGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.32, 0.45, 0.18, 1.18);
  shape.lineTo(0.05, 1.38);
  shape.quadraticCurveTo(0.02, 0.72, -0.1, 0.08);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.03,
    bevelThickness: 0.03,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.computeVertexNormals();
  return geo;
}

function buildBasaltRockGeometry(): THREE.BufferGeometry {
  const geo = new THREE.DodecahedronGeometry(0.45, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const crag = 0.78 + 0.35 * Math.sin(x * 7 + z * 5);
    pos.setXYZ(i, x * 1.2 * crag, Math.max(-0.2, y * 0.65 * crag), z * 1.2 * crag);
  }
  geo.computeVertexNormals();
  return geo;
}

export function createMagmaPleuronModel(): MagmaPleuronModelInstance {
  const root = new THREE.Group();
  root.name = 'magma-pleuron-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'magma-pleuron-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'magma-pleuron-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const armorTex = createBasaltArmorTextures();
  track(armorTex.map);
  track(armorTex.emissiveMap);
  track(armorTex.bumpMap);
  const lavaFlowTex = track(createMoltenFlowTexture());

  const basaltArmorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: armorTex.map,
      emissive: 0xffffff,
      emissiveMap: armorTex.emissiveMap,
      emissiveIntensity: 0.72,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.76,
      metalness: 0.28,
    }),
  );

  const basaltLegMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1d222a,
      roughness: 0.72,
      metalness: 0.38,
      flatShading: true,
    }),
  );

  const magmaCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff621a,
      emissive: 0xff4c0d,
      emissiveIntensity: 1.25,
      roughness: 0.32,
    }),
  );

  const eyeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffc65c,
      emissive: 0xff7818,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    }),
  );

  const rockBedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1e25,
      roughness: 0.9,
      metalness: 0.14,
      flatShading: true,
    }),
  );

  // 1. Fractured basalt rock landscape bed & 5 curved sunken lava fissure channels
  const rockGeo = track(buildBasaltRockGeometry());
  const rockBed = new THREE.InstancedMesh(rockGeo, rockBedMat, ROCK_COUNT);
  rockBed.name = 'magma-basalt-rock-bed';
  for (let i = 0; i < ROCK_COUNT; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.78 + ((i * 17) % 100) * 0.02;
    _dummy.position.set(Math.cos(angle) * rad, -0.94 + (i % 3) * 0.04, Math.sin(angle) * rad * 0.92);
    _dummy.rotation.set((i % 5) * 0.12, angle, (i % 3) * 0.1);
    const s = 0.65 + (i % 4) * 0.22;
    _dummy.scale.set(s * 1.25, s * 0.65, s * 1.1);
    _dummy.updateMatrix();
    rockBed.setMatrixAt(i, _dummy.matrix);
  }
  rockBed.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rockBed);

  const channelMats: THREE.MeshStandardMaterial[] = [];
  const crustMeshes: THREE.Mesh[] = [];
  const crustGeo = track(new THREE.DodecahedronGeometry(0.24, 0));

  for (let c = 0; c < CHANNEL_COUNT; c++) {
    const spread = (c - (CHANNEL_COUNT - 1) * 0.5) * 0.92;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spread * 0.5, -0.76, -1.8),
      new THREE.Vector3(spread * 0.85, -0.76, -0.2),
      new THREE.Vector3(spread * 1.15, -0.76, 1.3),
      new THREE.Vector3(spread * 1.25, -0.76, 2.5),
    ]);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 22, 0.14, 6, false));
    tubeGeo.scale(1.4, 0.35, 1);

    const chMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x3b1810,
        map: lavaFlowTex,
        emissive: 0xff5a18,
        emissiveMap: lavaFlowTex,
        emissiveIntensity: 0.45,
        roughness: 0.55,
      }),
    );
    channelMats.push(chMat);

    const mesh = new THREE.Mesh(tubeGeo, chMat);
    mesh.name = `magma-stratum-channel-${c}`;
    anatomyGroup.add(mesh);

    const crustMesh = new THREE.Mesh(crustGeo, rockBedMat);
    crustMesh.position.set(spread * 1.08, -0.68, 1.55);
    crustMesh.scale.set(1.8, 0.35, 2.2);
    anatomyGroup.add(crustMesh);
    crustMeshes.push(crustMesh);
  }

  // 2. Sculpted armored head carapace, 6 glowing lateral eyes, and 4 articulated mandibles
  const headGroup = new THREE.Group();
  headGroup.name = 'magma-head';
  anatomyGroup.add(headGroup);

  const headShellGeo = track(new THREE.CylinderGeometry(0.32, 0.66, 1.15, 7));
  headShellGeo.rotateX(Math.PI * 0.5);
  headShellGeo.scale(1.22, 0.72, 1.0);
  const headShell = new THREE.Mesh(headShellGeo, basaltArmorMat);
  headGroup.add(headShell);

  const eyeGeo = track(new THREE.SphereGeometry(0.068, 10, 10));
  for (const side of [-1, 1]) {
    for (let e = 0; e < 3; e++) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * (0.48 + e * 0.08), 0.1 - e * 0.03, 0.34 - e * 0.18);
      eye.scale.setScalar(1.0 - e * 0.14);
      headGroup.add(eye);
    }
  }

  const mandibleGeo = track(buildCurvedMandibleGeometry());
  const mandibles: { mesh: THREE.Mesh; side: number; inner: boolean }[] = [];
  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(mandibleGeo, basaltLegMat);
    outer.position.set(side * 0.44, -0.08, 0.46);
    outer.scale.set(side, 1, 1);
    headGroup.add(outer);
    mandibles.push({ mesh: outer, side, inner: false });

    const inner = new THREE.Mesh(mandibleGeo, magmaCoreMat);
    inner.position.set(side * 0.22, -0.1, 0.52);
    inner.scale.set(side * 0.62, 0.62, 0.65);
    headGroup.add(inner);
    mandibles.push({ mesh: inner, side, inner: true });
  }

  // 3. 18 Articulated basalt carapace segments + glowing inter-segment molten core spheres
  const plateGeo = track(new THREE.CylinderGeometry(0.56, 0.68, 0.48, 8));
  plateGeo.rotateX(Math.PI * 0.5);
  plateGeo.scale(1.18, 0.72, 1.0);
  const carapaceInst = new THREE.InstancedMesh(plateGeo, basaltArmorMat, SEGMENT_COUNT);
  carapaceInst.name = 'magma-carapace-segments';
  carapaceInst.frustumCulled = false;
  anatomyGroup.add(carapaceInst);

  const coreGeo = track(new THREE.SphereGeometry(0.32, 10, 8));
  const coreInst = new THREE.InstancedMesh(coreGeo, magmaCoreMat, SEGMENT_COUNT);
  coreInst.name = 'magma-intersegment-cores';
  coreInst.frustumCulled = false;
  anatomyGroup.add(coreInst);

  // 4. 36 multi-jointed 3-part centipede legs (coxa/femur + knee joint + curved claw)
  const totalLegs = SEGMENT_COUNT * 2;
  const femurGeo = track(new THREE.CylinderGeometry(0.055, 0.085, 0.58, 6));
  femurGeo.translate(0, -0.29, 0);
  const femurInst = new THREE.InstancedMesh(femurGeo, basaltLegMat, totalLegs);
  femurInst.name = 'magma-leg-femurs';
  femurInst.frustumCulled = false;
  anatomyGroup.add(femurInst);

  const clawGeo = track(new THREE.ConeGeometry(0.068, 0.64, 5));
  clawGeo.rotateX(Math.PI);
  clawGeo.translate(0, -0.32, 0);
  const clawInst = new THREE.InstancedMesh(clawGeo, basaltLegMat, totalLegs);
  clawInst.name = 'magma-leg-claws';
  clawInst.frustumCulled = false;
  anatomyGroup.add(clawInst);

  const jointGeo = track(new THREE.SphereGeometry(0.065, 8, 8));
  const jointInst = new THREE.InstancedMesh(jointGeo, magmaCoreMat, totalLegs);
  jointInst.name = 'magma-leg-joints';
  jointInst.frustumCulled = false;
  anatomyGroup.add(jointInst);

  // 5. Soft glowing volcanic embers
  const emberPositions = new Float32Array(EMBER_COUNT * 3);
  const emberSeeds = new Float32Array(EMBER_COUNT * 3);
  for (let i = 0; i < EMBER_COUNT; i++) {
    emberSeeds[i * 3] = (((i * 29) % 100) / 100 - 0.5) * 4.4;
    emberSeeds[i * 3 + 1] = -0.6 + ((i * 13) % 100) * 0.024;
    emberSeeds[i * 3 + 2] = (((i * 43) % 100) / 100 - 0.5) * 4.8;
    emberPositions[i * 3] = emberSeeds[i * 3];
    emberPositions[i * 3 + 1] = emberSeeds[i * 3 + 1];
    emberPositions[i * 3 + 2] = emberSeeds[i * 3 + 2];
  }
  const emberGeo = track(new THREE.BufferGeometry());
  const emberAttr = new THREE.BufferAttribute(emberPositions, 3);
  emberGeo.setAttribute('position', emberAttr);
  const emberMat = track(
    new THREE.PointsMaterial({
      color: 0xffa852,
      map: softGlowTex,
      size: 0.18,
      transparent: true,
      opacity: 0.85,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.name = 'magma-embers';
  effectsGroup.add(embers);

  const update = (_dt: number, state: MagmaPleuronAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    lavaFlowTex.offset.y = -(t * 0.25 * motion) % 1;

    basaltArmorMat.emissiveIntensity = 0.65 + state.thermalPulse * 0.85;
    magmaCoreMat.emissiveIntensity = 0.95 + state.thermalPulse * 1.15 + Math.sin(t * 2.2) * 0.14;
    eyeMat.emissiveIntensity = state.refusing ? 0.55 : 1.25 + state.thermalPulse * 0.65;

    for (let c = 0; c < CHANNEL_COUNT; c++) {
      const heat = state.channelHeat[c] ?? 0.12;
      const crust = state.channelCrust[c] ?? 0.12;
      channelMats[c].emissiveIntensity = 0.22 + heat * 1.55;
      crustMeshes[c].scale.set(1.4 + crust * 1.2, 0.25 + crust * 1.15, 1.8 + crust * 0.9);
      crustMeshes[c].position.y = -0.72 + crust * 0.24;
    }

    const evalSpine = (sIdx: number, out: THREE.Vector3) => {
      const u = sIdx / (SEGMENT_COUNT - 1);
      // Bold sweeping 3/4 C/S-coil across X and Z so all 18 segments and 36 legs read cleanly
      const baseX = -1.15 * (1 - u) + Math.sin(u * Math.PI * 1.15) * 2.25 - u * 0.55;
      const wave = Math.sin(t * 1.15 * motion - sIdx * 0.48) * 0.28 * (0.25 + u * 0.75);
      const lift = Math.sin(u * Math.PI * 0.9) * 0.42;
      const z = 1.55 - u * 3.55;
      const y = 0.18 + lift + Math.sin(t * 1.6 * motion - sIdx * 0.38) * 0.05;
      return out.set(baseX + wave, y, z);
    };

    // Head follows segment 0 smoothly
    evalSpine(0, _vA);
    evalSpine(1, _vB);
    const headYaw = Math.atan2(_vA.x - _vB.x, _vA.z - _vB.z) + (state.refusing ? 0.42 : 0);
    headGroup.position.set(_vA.x + Math.sin(headYaw) * 0.48, _vA.y + 0.14, _vA.z + Math.cos(headYaw) * 0.48);
    headGroup.rotation.set(0.14 + Math.sin(t * 1.3 * motion) * 0.06, headYaw, 0);

    const chomp = 0.22 + Math.sin(t * 2.4 * motion) * 0.18 + state.thermalPulse * 0.16;
    for (const m of mandibles) {
      m.mesh.rotation.y = m.side * (m.inner ? chomp * 0.75 : chomp);
    }

    // Articulated segments & 36 metachronal legs
    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const u = i / (SEGMENT_COUNT - 1);
      evalSpine(i, _vA);
      evalSpine(Math.min(SEGMENT_COUNT - 1, i + 1), _vB);
      const yaw = Math.atan2(_vA.x - _vB.x, _vA.z - _vB.z);
      const taper = 1.08 - u * 0.66;

      _dummy.position.copy(_vA);
      _dummy.rotation.set(0.08 * Math.cos(u * Math.PI), yaw, Math.sin(t * 1.1 * motion - i * 0.5) * 0.07);
      _dummy.scale.set(taper, taper, 1.0 - u * 0.35);
      _dummy.updateMatrix();
      carapaceInst.setMatrixAt(i, _dummy.matrix);

      _dummy.position.set(_vA.x, _vA.y - 0.06, _vA.z - 0.12);
      _dummy.scale.setScalar(taper * 0.82);
      _dummy.updateMatrix();
      coreInst.setMatrixAt(i, _dummy.matrix);

      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        const legIdx = i * 2 + sideIdx;
        const stride = Math.sin(t * 3.8 * motion - i * 0.72 + sideIdx * Math.PI);
        const lift = Math.max(0, Math.cos(t * 3.8 * motion - i * 0.72 + sideIdx * Math.PI));

        const hipX = _vA.x + side * (0.58 * taper);
        const hipY = _vA.y - 0.1;
        const hipZ = _vA.z + stride * 0.12;

        // Upper femur angled outward
        const femurTiltZ = side * (0.85 + lift * 0.25);
        _dummy.position.set(hipX, hipY, hipZ);
        _dummy.rotation.set(stride * 0.25, yaw, femurTiltZ);
        _dummy.scale.setScalar(taper * 0.92);
        _dummy.updateMatrix();
        femurInst.setMatrixAt(legIdx, _dummy.matrix);

        // Knee joint at tip of femur
        const kneeX = hipX + Math.sin(femurTiltZ) * 0.54 * taper;
        const kneeY = hipY - Math.cos(femurTiltZ) * 0.54 * taper;
        const kneeZ = hipZ + stride * 0.08;

        _dummy.position.set(kneeX, kneeY, kneeZ);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(taper * 0.85);
        _dummy.updateMatrix();
        jointInst.setMatrixAt(legIdx, _dummy.matrix);

        // Lower curved claw pointing downward into basalt floor
        _dummy.position.set(kneeX, kneeY, kneeZ);
        _dummy.rotation.set(stride * 0.18, yaw, side * -0.18);
        _dummy.scale.setScalar(taper * 0.92);
        _dummy.updateMatrix();
        clawInst.setMatrixAt(legIdx, _dummy.matrix);
      }
    }
    carapaceInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    femurInst.instanceMatrix.needsUpdate = true;
    jointInst.instanceMatrix.needsUpdate = true;
    clawInst.instanceMatrix.needsUpdate = true;

    if (state.effectsEnabled) {
      const count = state.qualityTier === 'low' ? 64 : EMBER_COUNT;
      emberGeo.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        const bx = emberSeeds[i * 3];
        const by = emberSeeds[i * 3 + 1];
        const bz = emberSeeds[i * 3 + 2];
        const rise = ((by + t * (0.55 + state.thermalPulse * 0.7) * motion + 2.4) % 2.8) - 0.65;
        emberPositions[i * 3] = bx + Math.sin(t * 1.4 * motion + i) * 0.14;
        emberPositions[i * 3 + 1] = rise;
        emberPositions[i * 3 + 2] = bz + Math.cos(t * 1.2 * motion + i) * 0.14;
      }
      emberAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    thermalPulse: 0.25,
    channelHeat: [0.35, 0.2, 0.45, 0.15, 0.25],
    channelCrust: [0.2, 0.15, 0.3, 0.1, 0.2],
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
