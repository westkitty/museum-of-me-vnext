import * as THREE from 'three';

export interface GridsaintAnimationState {
  elapsed: number;
  supplyLevel: number;
  districtLit: readonly boolean[];
  districtIntensity: readonly number[];
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface GridsaintModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: GridsaintAnimationState): void;
  dispose(): void;
}

const DISTRICT_COUNT = 6;
const BUILDINGS_PER_DISTRICT = 26;
const RING_COUNT = 6;
const BOLT_SEGMENTS = 20;

function createPorcelainLatticeTexture(): THREE.DataTexture {
  const w = 512;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const seamX = x % 48 === 0 || x % 48 === 1;
      const seamY = y % 48 === 0 || y % 48 === 1;
      const chevron = Math.abs((x % 96) - 48) + Math.abs((y % 96) - 48) < 16;
      if (chevron) {
        data[i] = 16;
        data[i + 1] = 30;
        data[i + 2] = 62;
      } else if (seamX || seamY) {
        data[i] = 96;
        data[i + 1] = 114;
        data[i + 2] = 136;
      } else {
        data[i] = 230;
        data[i + 1] = 232;
        data[i + 2] = 222;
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

function createCityWindowTexture(): { map: THREE.DataTexture; emissiveMap: THREE.DataTexture } {
  const w = 256;
  const h = 256;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const winX = x % 10 >= 2 && x % 10 <= 6;
      const winY = y % 16 >= 4 && y % 16 <= 10;
      const lit = winX && winY && ((x * 13 + y * 29) % 11) > 2;
      if (lit) {
        albedo[i] = 138;
        albedo[i + 1] = 220;
        albedo[i + 2] = 255;
        emissive[i] = 116;
        emissive[i + 1] = 212;
        emissive[i + 2] = 255;
      } else {
        albedo[i] = 22;
        albedo[i + 1] = 30;
        albedo[i + 2] = 44;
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

export function createGridsaintModel(): GridsaintModelInstance {
  const root = new THREE.Group();
  root.name = 'gridsaint-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'gridsaint-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'gridsaint-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const porcelainTex = track(createPorcelainLatticeTexture());
  const cityTex = createCityWindowTexture();
  track(cityTex.map);
  track(cityTex.emissiveMap);

  const porcelainMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: porcelainTex,
      roughness: 0.32,
      metalness: 0.22,
    }),
  );

  const darkCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x101c34,
      emissive: 0x0b264d,
      emissiveIntensity: 0.44,
      roughness: 0.34,
      metalness: 0.58,
    }),
  );

  const insulatorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9ce8ff,
      emissive: 0x35c0f0,
      emissiveIntensity: 0.78,
      roughness: 0.14,
      metalness: 0.16,
      transparent: true,
      opacity: 0.82,
    }),
  );

  const lightningCoreMat = track(
    new THREE.LineBasicMaterial({
      color: 0xe6fbff,
      transparent: true,
      opacity: 0.96,
    }),
  );

  const lightningForkMat = track(
    new THREE.LineBasicMaterial({
      color: 0x3bd2ff,
      transparent: true,
      opacity: 0.78,
    }),
  );

  const entityGroup = new THREE.Group();
  entityGroup.name = 'gridsaint-cruciform-entity';
  entityGroup.position.y = 0.65;
  anatomyGroup.add(entityGroup);

  const spineProfile = [
    new THREE.Vector2(0.0, -2.02),
    new THREE.Vector2(0.045, -1.42),
    new THREE.Vector2(0.11, -0.72),
    new THREE.Vector2(0.14, 0.05),
    new THREE.Vector2(0.38, 0.68),
    new THREE.Vector2(0.24, 1.02),
    new THREE.Vector2(0.13, 1.24),
    new THREE.Vector2(0.17, 1.44),
    new THREE.Vector2(0.0, 1.88),
  ];
  entityGroup.add(new THREE.Mesh(track(new THREE.LatheGeometry(spineProfile, 18)), porcelainMat));

  const diamondGeo = track(new THREE.OctahedronGeometry(0.24, 0));
  diamondGeo.scale(0.9, 1.48, 0.8);
  const chestPlate = new THREE.Mesh(diamondGeo, darkCoreMat);
  chestPlate.position.set(0, 0.58, 0.1);
  const lowerPlate = new THREE.Mesh(diamondGeo, darkCoreMat);
  lowerPlate.position.set(0, -0.05, 0.08);
  lowerPlate.scale.setScalar(0.68);
  entityGroup.add(chestPlate, lowerPlate);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.34, 0);
  entityGroup.add(headGroup);

  const visorGeo = track(new THREE.OctahedronGeometry(0.13, 0));
  visorGeo.scale(0.8, 1.45, 0.92);
  const visor = new THREE.Mesh(visorGeo, darkCoreMat);
  visor.position.set(0, 0, 0.12);
  headGroup.add(visor);

  const hornGeo = track(new THREE.ConeGeometry(0.095, 0.76, 5));
  for (const side of [-1, 1]) {
    const horn = new THREE.Mesh(hornGeo, porcelainMat);
    horn.position.set(side * 0.22, 0.3, -0.04);
    horn.rotation.set(-0.24, 0, -side * 0.44);
    headGroup.add(horn);
  }
  const crownSpire = new THREE.Mesh(track(new THREE.ConeGeometry(0.045, 0.85, 6)), porcelainMat);
  crownSpire.position.set(0, 0.62, 0);
  headGroup.add(crownSpire);

  const leftArmRig = new THREE.Group();
  leftArmRig.position.set(-0.34, 0.76, 0);
  const rightArmRig = new THREE.Group();
  rightArmRig.position.set(0.34, 0.76, 0);
  entityGroup.add(leftArmRig, rightArmRig);

  const pauldronGeo = track(new THREE.ConeGeometry(0.22, 0.45, 6));
  pauldronGeo.rotateZ(-Math.PI * 0.5);
  const armGeo = track(new THREE.CylinderGeometry(0.055, 0.11, 1.54, 8));
  armGeo.rotateZ(-Math.PI * 0.5);
  const fingerGeo = track(new THREE.ConeGeometry(0.02, 0.36, 4));
  fingerGeo.rotateZ(-Math.PI * 0.5);
  const fingers: { mesh: THREE.Mesh; side: number; idx: number }[] = [];

  for (const [side, rig] of [
    [-1, leftArmRig],
    [1, rightArmRig],
  ] as const) {
    const pld = new THREE.Mesh(pauldronGeo, porcelainMat);
    pld.position.set(side * 0.04, 0.06, 0);
    pld.scale.set(side, 1, 1);
    rig.add(pld);

    const arm = new THREE.Mesh(armGeo, porcelainMat);
    arm.position.set(side * 0.64, 0, 0);
    arm.scale.set(side, 1, 1);
    rig.add(arm);

    for (let f = -2; f <= 2; f++) {
      const finger = new THREE.Mesh(fingerGeo, darkCoreMat);
      finger.position.set(side * 1.46, f * 0.036, Math.abs(f) * 0.02);
      finger.rotation.z = side * f * 0.12;
      finger.scale.set(side, 1, 1);
      rig.add(finger);
      fingers.push({ mesh: finger, side, idx: f });
    }
  }

  // Pulsing spinal distribution filament
  const filamentCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -1.65, 0.07),
    new THREE.Vector3(0, -0.5, 0.16),
    new THREE.Vector3(0, 0.65, 0.24),
    new THREE.Vector3(0, 1.32, 0.16),
  ]);
  const spinalFilament = new THREE.Mesh(track(new THREE.TubeGeometry(filamentCurve, 20, 0.024, 6, false)), insulatorMat);
  spinalFilament.name = 'gridsaint-spinal-filament';
  entityGroup.add(spinalFilament);

  // 6 Multi-layered astrolabe glass-insulator halo assemblies
  const ringSpecs = [
    { y: 1.58, r: 0.44, speed: 0.95 },
    { y: 1.24, r: 0.62, speed: -0.75 },
    { y: 0.78, r: 0.78, speed: 0.58 },
    { y: 0.25, r: 0.64, speed: -0.68 },
    { y: -0.35, r: 0.48, speed: 0.84 },
    { y: -1.05, r: 0.34, speed: -1.05 },
  ];
  const haloRings: THREE.Group[] = [];
  const insulatorNodeGeo = track(new THREE.OctahedronGeometry(0.055, 0));
  const spokeTickGeo = track(new THREE.BoxGeometry(0.015, 0.015, 0.22));

  for (let i = 0; i < RING_COUNT; i++) {
    const spec = ringSpecs[i];
    const g = new THREE.Group();
    g.position.y = spec.y;
    const outer = new THREE.Mesh(track(new THREE.TorusGeometry(spec.r, 0.016, 6, 36)), insulatorMat);
    outer.rotation.x = Math.PI * 0.5;
    const inner = new THREE.Mesh(track(new THREE.TorusGeometry(spec.r * 0.72, 0.01, 6, 30)), insulatorMat);
    inner.rotation.x = Math.PI * 0.5;
    g.add(outer, inner);

    for (let n = 0; n < 4; n++) {
      const a = (n / 4) * Math.PI * 2;
      const node = new THREE.Mesh(insulatorNodeGeo, insulatorMat);
      node.position.set(Math.cos(a) * spec.r, 0, Math.sin(a) * spec.r);
      const tick = new THREE.Mesh(spokeTickGeo, insulatorMat);
      tick.position.set(Math.cos(a) * spec.r * 0.85, 0, Math.sin(a) * spec.r * 0.85);
      tick.rotation.y = -a;
      g.add(node, tick);
    }
    entityGroup.add(g);
    haloRings.push(g);
  }

  // Dense 120-Building 6-District Illuminated Night Metropolis
  const cityGroup = new THREE.Group();
  cityGroup.name = 'gridsaint-miniature-city';
  cityGroup.position.y = -1.62;
  anatomyGroup.add(cityGroup);

  const basePlinth = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.65, 2.75, 0.14, 24)),
    track(new THREE.MeshStandardMaterial({ color: 0x0f1520, roughness: 0.84, metalness: 0.24 })),
  );
  basePlinth.position.y = -0.07;
  cityGroup.add(basePlinth);

  const districtBuildingMats: THREE.MeshStandardMaterial[] = [];
  const districtConduitMats: THREE.MeshStandardMaterial[] = [];
  const districtSparkRings: THREE.Mesh[] = [];
  const districtCenters: THREE.Vector3[] = [];
  const bldgGeo = track(new THREE.BoxGeometry(1, 1, 1));
  const spireGeo = track(new THREE.ConeGeometry(0.18, 0.48, 4));
  const conduitGeo = track(new THREE.BoxGeometry(0.07, 0.024, 1.9));
  const sparkRingGeo = track(new THREE.TorusGeometry(0.24, 0.018, 6, 18));
  sparkRingGeo.rotateX(Math.PI * 0.5);

  for (let d = 0; d < DISTRICT_COUNT; d++) {
    const angle = (d / DISTRICT_COUNT) * Math.PI * 2;
    const dist = 1.62;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    districtCenters.push(new THREE.Vector3(cx, -1.18, cz));

    const bMat = track(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cityTex.map,
        emissive: 0x82dcff,
        emissiveMap: cityTex.emissiveMap,
        emissiveIntensity: 0.1,
        roughness: 0.46,
        metalness: 0.35,
      }),
    );
    districtBuildingMats.push(bMat);

    const cMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x1e344e,
        emissive: 0x3ad2ff,
        emissiveIntensity: 0.08,
        roughness: 0.35,
      }),
    );
    districtConduitMats.push(cMat);

    const conduit = new THREE.Mesh(conduitGeo, cMat);
    conduit.position.set(cx * 0.5, 0.015, cz * 0.5);
    conduit.rotation.y = -angle + Math.PI * 0.5;
    cityGroup.add(conduit);

    const inst = new THREE.InstancedMesh(bldgGeo, bMat, BUILDINGS_PER_DISTRICT);
    inst.name = `gridsaint-district-${d}-skyscrapers`;
    const dummy = new THREE.Object3D();
    for (let b = 0; b < BUILDINGS_PER_DISTRICT; b++) {
      const subA = (b / BUILDINGS_PER_DISTRICT) * Math.PI * 2 + d * 0.4;
      const subR = 0.1 + (b % 5) * 0.12;
      const h = 0.2 + ((b * 17 + d * 7) % 12) * 0.068;
      const w = 0.09 + (b % 3) * 0.036;
      dummy.position.set(cx + Math.cos(subA) * subR, h * 0.5, cz + Math.sin(subA) * subR);
      dummy.rotation.set(0, subA, 0);
      dummy.scale.set(w, h, w);
      dummy.updateMatrix();
      inst.setMatrixAt(b, dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    cityGroup.add(inst);

    const towerCap = new THREE.Mesh(spireGeo, bMat);
    towerCap.position.set(cx, 0.94, cz);
    cityGroup.add(towerCap);

    const sparkRing = new THREE.Mesh(sparkRingGeo, insulatorMat);
    sparkRing.position.set(cx, 1.02, cz);
    cityGroup.add(sparkRing);
    districtSparkRings.push(sparkRing);
  }

  // Double-layered branching high-voltage lightning bolts (visible toggle, zero -99 coords!)
  const bolts: {
    coreLine: THREE.Line;
    forkLine: THREE.Line;
    coreArr: Float32Array;
    forkArr: Float32Array;
    coreAttr: THREE.BufferAttribute;
    forkAttr: THREE.BufferAttribute;
  }[] = [];

  for (let d = 0; d < DISTRICT_COUNT; d++) {
    const coreArr = new Float32Array((BOLT_SEGMENTS + 1) * 3);
    const coreAttr = new THREE.BufferAttribute(coreArr, 3);
    const coreGeo = track(new THREE.BufferGeometry());
    coreGeo.setAttribute('position', coreAttr);
    const coreLine = new THREE.Line(coreGeo, lightningCoreMat);
    coreLine.name = `gridsaint-lightning-core-${d}`;
    coreLine.frustumCulled = false;

    const forkArr = new Float32Array((BOLT_SEGMENTS + 1) * 3);
    const forkAttr = new THREE.BufferAttribute(forkArr, 3);
    const forkGeo = track(new THREE.BufferGeometry());
    forkGeo.setAttribute('position', forkAttr);
    const forkLine = new THREE.Line(forkGeo, lightningForkMat);
    forkLine.name = `gridsaint-lightning-fork-${d}`;
    forkLine.frustumCulled = false;

    effectsGroup.add(coreLine, forkLine);
    bolts.push({ coreLine, forkLine, coreArr, forkArr, coreAttr, forkAttr });
  }

  const update = (_dt: number, state: GridsaintAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    entityGroup.position.y = 0.65 + Math.sin(t * 1.15 * motion) * 0.14;
    entityGroup.rotation.y = state.refusing ? 0.72 : Math.sin(t * 0.35 * motion) * 0.16;
    const armDrop = state.refusing ? -0.34 : 0;
    leftArmRig.rotation.z = armDrop + Math.sin(t * 1.05 * motion) * 0.11;
    rightArmRig.rotation.z = -armDrop - Math.cos(t * 0.95 * motion) * 0.11;
    headGroup.rotation.x = Math.sin(t * 0.8 * motion) * 0.08 + (state.refusing ? -0.18 : 0.08);

    for (const fg of fingers) {
      fg.mesh.rotation.z = fg.side * fg.idx * (0.12 + Math.sin(t * 2.5 * motion + fg.idx) * 0.03);
    }

    insulatorMat.emissiveIntensity = 0.45 + state.supplyLevel * 0.95;

    for (let i = 0; i < RING_COUNT; i++) {
      haloRings[i].rotation.y = t * ringSpecs[i].speed * motion;
      haloRings[i].rotation.z = Math.sin(t * 0.65 * motion + i) * 0.08;
    }

    for (let d = 0; d < DISTRICT_COUNT; d++) {
      const lit = Boolean(state.districtLit[d]);
      const intensity = state.districtIntensity[d] ?? 0;
      const bMat = districtBuildingMats[d];
      const cMat = districtConduitMats[d];

      if (lit && !state.refusing) {
        bMat.emissiveIntensity = 0.48 + intensity * 1.38;
        cMat.emissiveIntensity = 0.42 + intensity * 1.32;
      } else {
        bMat.emissiveIntensity = 0.02;
        cMat.emissiveIntensity = 0.02;
      }

      const bolt = bolts[d];
      const active = state.effectsEnabled && lit && !state.refusing && state.supplyLevel > 0.05;
      bolt.coreLine.visible = active;
      bolt.forkLine.visible = active;
      districtSparkRings[d].visible = active;
      if (active) {
        const pulseS = 0.85 + Math.sin(t * 14.0 * motion + d) * 0.3;
        districtSparkRings[d].scale.setScalar(pulseS);
      }

      if (active) {
        const handX = (d % 2 === 0 ? -1 : 1) * (1.42 + (d % 3) * 0.14);
        const handY = entityGroup.position.y + 0.74;
        const target = districtCenters[d];
        const frameSeed = Math.floor(t * 15 * motion) + d * 31;

        for (let k = 0; k <= BOLT_SEGMENTS; k++) {
          const f = k / BOLT_SEGMENTS;
          const env = Math.sin(f * Math.PI);
          // Deterministic fractal crooked plasma jitter
          const h1 = Math.sin(frameSeed * 12.9898 + k * 78.233) * 43758.5453;
          const r1 = (h1 - Math.floor(h1)) * 2 - 1;
          const h2 = Math.sin(frameSeed * 39.346 + k * 19.13) * 24634.6345;
          const r2 = (h2 - Math.floor(h2)) * 2 - 1;
          const jagX = r1 * 0.24 * env;
          const jagZ = r2 * 0.24 * env;
          bolt.coreArr[k * 3] = handX + (target.x - handX) * f + jagX;
          bolt.coreArr[k * 3 + 1] = handY + (target.y - handY) * f;
          bolt.coreArr[k * 3 + 2] = target.z * f + jagZ;

          const forkBias = f > 0.35 ? (f - 0.35) * 0.72 : 0;
          const forkX = (r2 * 0.28 + forkBias * (d % 2 === 0 ? -0.45 : 0.45)) * env;
          const forkZ = (r1 * 0.28 + forkBias * 0.28) * env;
          bolt.forkArr[k * 3] = handX + (target.x - handX) * f + forkX;
          bolt.forkArr[k * 3 + 1] = handY + (target.y - handY) * f;
          bolt.forkArr[k * 3 + 2] = target.z * f + forkZ;
        }
        bolt.coreAttr.needsUpdate = true;
        bolt.forkAttr.needsUpdate = true;
      }
    }
  };

  update(0, {
    elapsed: 0,
    supplyLevel: 0.75,
    districtLit: [true, true, false, true, false, true],
    districtIntensity: [0.85, 0.72, 0.0, 0.9, 0.0, 0.65],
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
