import * as THREE from 'three';

export interface MagmaPleuronAnimationState {
  elapsed: number;
  thermalPulse: number;
  channelHeat: readonly number[];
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

const SEGMENT_COUNT = 22;
const CHANNEL_COUNT = 5;
const ROCK_COUNT = 64;
const EMBER_COUNT = 200;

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

function createBasaltArmorTextures(): {
  map: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  const w = 512;
  const h = 512;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  const bump = new Uint8Array(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const nx = x / w;
      const ny = y / h;
      const crackA = Math.abs(Math.sin(nx * 16 + Math.sin(ny * 12) * 1.1));
      const crackB = Math.abs(Math.cos(ny * 18 - Math.cos(nx * 11) * 1.0));
      const crack = crackA * crackB;
      const grain = 0.5 + 0.5 * Math.sin(nx * 44 + ny * 38) * Math.cos(nx * 29 - ny * 25);

      const inDorsalStrip = nx >= 0.34 && nx <= 0.66 && ny >= 0.12 && ny <= 0.88;
      const barCol = Math.floor(nx * 92);
      const barRow = Math.floor(ny * 12);
      const barHash = (barCol * 37 + barRow * 17) % 11;
      const barCode = inDorsalStrip && barHash < 5 && (ny % 0.2 < 0.14);
      const edgeSeam = ny < 0.045 || ny > 0.955;
      const microFissure = crack < 0.0055 && ny > 0.1 && ny < 0.9;
      const lavaCrack = !inDorsalStrip && (edgeSeam || microFissure);

      if (barCode) {
        albedo[i] = 36;
        albedo[i + 1] = 228;
        albedo[i + 2] = 255;
        emissive[i] = 24;
        emissive[i + 1] = 216;
        emissive[i + 2] = 255;
        bump[i] = 175;
      } else if (lavaCrack) {
        albedo[i] = 255;
        albedo[i + 1] = 92;
        albedo[i + 2] = 16;
        emissive[i] = 255;
        emissive[i + 1] = 76;
        emissive[i + 2] = 10;
        bump[i] = 30;
      } else {
        const shade = 22 + Math.round(grain * 12);
        albedo[i] = shade;
        albedo[i + 1] = shade + 3;
        albedo[i + 2] = shade + 7;
        emissive[i] = 0;
        emissive[i + 1] = 0;
        emissive[i + 2] = 0;
        bump[i] = 118 + Math.round(grain * 52);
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

function createLavaShaderMaterial(initialHeat: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeat: { value: initialHeat },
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
      uniform float uHeat;
      varying vec2 vUv;

      void main() {
        float flow = vUv.x * 3.0 - uTime * 0.42;
        float crust = sin(flow * 6.5 + sin(vUv.y * 14.0)) * cos(vUv.y * 16.0 - flow * 3.2);
        float vein = sin(flow * 14.0 + vUv.y * 10.0) * 0.5 + 0.5;
        float molten = smoothstep(0.32, -0.36, crust);
        vec3 darkBasalt = vec3(0.09, 0.07, 0.08);
        vec3 orangeLava = vec3(1.0, 0.34, 0.04) * (0.45 + uHeat * 1.45);
        vec3 hotCore = vec3(1.0, 0.85, 0.28) * uHeat * (0.85 + vein * 0.55);
        vec3 col = mix(darkBasalt, orangeLava, molten);
        col += hotCore * pow(molten, 2.6);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function createHeatShimmerMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeat: { value: 0.35 },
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
      uniform float uHeat;
      varying vec2 vUv;
      void main() {
        float ex = smoothstep(0.0, 0.3, vUv.x) * smoothstep(1.0, 0.7, vUv.x);
        float ey = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
        float w = sin(vUv.y * 12.0 - uTime * 2.2 + sin(vUv.x * 8.0)) * 0.5 + 0.5;
        float alpha = ex * ey * (0.1 + w * 0.24) * (0.4 + uHeat * 0.85);
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.95, 0.32, 0.05), vec3(1.0, 0.72, 0.22), w);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function normalizePlanarUVs(geo: THREE.BufferGeometry, minX: number, maxX: number, minZ: number, maxZ: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const spanX = Math.max(0.001, maxX - minX);
  const spanZ = Math.max(0.001, maxZ - minZ);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(
      i,
      THREE.MathUtils.clamp((pos.getX(i) - minX) / spanX, 0, 1),
      THREE.MathUtils.clamp((pos.getZ(i) - minZ) / spanZ, 0, 1),
    );
  }
  uv.needsUpdate = true;
}

function buildCarapaceArchGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.78, -0.2);
  shape.lineTo(-0.65, 0.28);
  shape.lineTo(-0.24, 0.46);
  shape.lineTo(0.24, 0.46);
  shape.lineTo(0.65, 0.28);
  shape.lineTo(0.78, -0.2);
  shape.lineTo(0.58, -0.14);
  shape.lineTo(0.46, 0.16);
  shape.lineTo(-0.46, 0.16);
  shape.lineTo(-0.58, -0.14);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.045,
  });
  geo.translate(0, 0, -0.2);
  normalizePlanarUVs(geo, -0.82, 0.82, -0.25, 0.25);
  geo.computeVertexNormals();
  return geo;
}

function buildWedgeHeadGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.72, -0.35);
  shape.lineTo(-0.56, 0.28);
  shape.lineTo(0, 0.92);
  shape.lineTo(0.56, 0.28);
  shape.lineTo(0.72, -0.35);
  shape.lineTo(0.42, -0.18);
  shape.lineTo(-0.42, -0.18);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.05,
    bevelThickness: 0.05,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0.16, 0);
  normalizePlanarUVs(geo, -0.78, 0.78, -0.4, 0.98);
  geo.computeVertexNormals();
  return geo;
}

function buildScytheFemurGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.11, 0);
  shape.lineTo(0.11, 0);
  shape.lineTo(0.08, -0.56);
  shape.lineTo(-0.08, -0.56);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  geo.translate(0, 0, -0.07);
  geo.computeVertexNormals();
  return geo;
}

function buildScytheClawGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.09, 0);
  shape.quadraticCurveTo(-0.14, -0.35, -0.02, -0.72);
  shape.lineTo(0.05, -0.78);
  shape.quadraticCurveTo(0.08, -0.34, 0.09, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSegments: 1,
    steps: 1,
    bevelSize: 0.02,
    bevelThickness: 0.02,
  });
  geo.translate(0, 0, -0.05);
  geo.computeVertexNormals();
  return geo;
}

function buildHorizontalMandibleGeometry(): THREE.BufferGeometry {
  // Lies flat in XZ plane, curving strongly forward (+Z) and inward
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.46, 0.56, 0.14, 1.46);
  shape.lineTo(-0.1, 1.68);
  shape.quadraticCurveTo(0.1, 0.84, -0.14, 0.12);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.1,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0.05, 0);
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

  const basaltArmorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: armorTex.map,
      emissive: 0xffffff,
      emissiveMap: armorTex.emissiveMap,
      emissiveIntensity: 0.78,
      bumpMap: armorTex.bumpMap,
      bumpScale: 0.09,
      roughness: 0.72,
      metalness: 0.3,
    }),
  );

  const basaltLegMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1a1f28,
      roughness: 0.68,
      metalness: 0.42,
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
      color: 0xffcc66,
      emissive: 0xff7a18,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    }),
  );

  const cyanBarcodeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x4ae8ff,
      emissive: 0x1ad2ff,
      emissiveIntensity: 1.45,
      roughness: 0.2,
    }),
  );

  const rockBedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x181c23,
      roughness: 0.88,
      metalness: 0.16,
      flatShading: true,
    }),
  );

  // 1. 64 Hexagonal-columnar basalt rock crags framing 5 GLSL lava fissure channels
  const hexCragGeo = track(new THREE.CylinderGeometry(0.28, 0.36, 0.55, 6));
  const rockBed = new THREE.InstancedMesh(hexCragGeo, rockBedMat, ROCK_COUNT);
  rockBed.name = 'magma-basalt-rock-bed';
  for (let i = 0; i < ROCK_COUNT; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.82 + ((i * 19) % 100) * 0.022;
    _dummy.position.set(Math.cos(angle) * rad, -0.94 + (i % 4) * 0.06, Math.sin(angle) * rad * 0.92);
    _dummy.rotation.set((i % 3) * 0.08, angle, (i % 5) * 0.07);
    const s = 0.72 + (i % 4) * 0.25;
    _dummy.scale.set(s, s * (0.65 + (i % 3) * 0.28), s);
    _dummy.updateMatrix();
    rockBed.setMatrixAt(i, _dummy.matrix);
  }
  rockBed.instanceMatrix.needsUpdate = true;
  anatomyGroup.add(rockBed);

  const channelMats: THREE.ShaderMaterial[] = [];
  const crustMeshes: THREE.Mesh[] = [];
  const crustGeo = track(new THREE.CylinderGeometry(0.18, 0.24, 0.42, 6));

  for (let c = 0; c < CHANNEL_COUNT; c++) {
    const spread = (c - (CHANNEL_COUNT - 1) * 0.5) * 0.92;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(spread * 0.5, -0.78, -1.9),
      new THREE.Vector3(spread * 0.85, -0.78, -0.2),
      new THREE.Vector3(spread * 1.15, -0.78, 1.3),
      new THREE.Vector3(spread * 1.25, -0.78, 2.55),
    ]);
    const tubeGeo = track(new THREE.TubeGeometry(curve, 24, 0.15, 6, false));
    tubeGeo.scale(1.45, 0.34, 1);

    const chMat = track(createLavaShaderMaterial(0.3));
    channelMats.push(chMat);

    const mesh = new THREE.Mesh(tubeGeo, chMat);
    mesh.name = `magma-stratum-channel-${c}`;
    anatomyGroup.add(mesh);

    const crustMesh = new THREE.Mesh(crustGeo, rockBedMat);
    crustMesh.position.set(spread * 1.08, -0.72, 1.55);
    crustMesh.scale.set(1.6, 0.35, 1.9);
    anatomyGroup.add(crustMesh);
    crustMeshes.push(crustMesh);
  }

  // 2. Fierce armored basalt wedge head shield + 6 pulsing eyes + 4 horizontal scythe mandibles
  const headGroup = new THREE.Group();
  headGroup.name = 'magma-head';
  anatomyGroup.add(headGroup);

  const headArch = new THREE.Mesh(track(buildWedgeHeadGeometry()), basaltArmorMat);
  headArch.scale.set(1.06, 1.0, 1.12);
  headGroup.add(headArch);

  const eyeGeo = track(new THREE.SphereGeometry(0.088, 10, 10));
  for (const side of [-1, 1]) {
    for (let e = 0; e < 3; e++) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * (0.48 + e * 0.08), 0.14 - e * 0.02, 0.38 - e * 0.18);
      eye.scale.setScalar(1.05 - e * 0.14);
      headGroup.add(eye);
    }
  }

  const mandibleGeo = track(buildHorizontalMandibleGeometry());
  const mandibles: { mesh: THREE.Mesh; side: number; inner: boolean }[] = [];
  for (const side of [-1, 1]) {
    const outer = new THREE.Mesh(mandibleGeo, basaltLegMat);
    outer.position.set(side * 0.44, -0.04, 0.46);
    outer.scale.set(side, 1, 1);
    headGroup.add(outer);
    mandibles.push({ mesh: outer, side, inner: false });

    const inner = new THREE.Mesh(mandibleGeo, magmaCoreMat);
    inner.position.set(side * 0.22, -0.06, 0.52);
    inner.scale.set(side * 0.62, 0.62, 0.65);
    headGroup.add(inner);
    mandibles.push({ mesh: inner, side, inner: true });
  }

  // Articulated frontal sensory antennae & rear tail-cerci pincers
  const antennaGeo = track(new THREE.ConeGeometry(0.032, 0.88, 5));
  antennaGeo.rotateX(Math.PI * 0.5);
  antennaGeo.translate(0, 0, 0.44);
  const antennae: { mesh: THREE.Mesh; side: number }[] = [];
  for (const side of [-1, 1]) {
    const ant = new THREE.Mesh(antennaGeo, basaltLegMat);
    ant.position.set(side * 0.26, 0.14, 0.55);
    ant.rotation.y = side * 0.35;
    headGroup.add(ant);
    antennae.push({ mesh: ant, side });
  }

  const cercusGeo = track(new THREE.ConeGeometry(0.055, 1.05, 5));
  cercusGeo.rotateX(-Math.PI * 0.5);
  cercusGeo.translate(0, 0, -0.52);
  const cerci: { mesh: THREE.Mesh; side: number }[] = [];
  for (const side of [-1, 1]) {
    const cer = new THREE.Mesh(cercusGeo, basaltLegMat);
    cer.name = `magma-tail-cercus-${side < 0 ? 'left' : 'right'}`;
    anatomyGroup.add(cer);
    cerci.push({ mesh: cer, side });
  }

  // 3. 22 Sculpted curved beveled basalt carapace arch segments + 66 3D cyan barcode bars + molten bellows
  const archGeo = track(buildCarapaceArchGeometry());
  const carapaceInst = new THREE.InstancedMesh(archGeo, basaltArmorMat, SEGMENT_COUNT);
  carapaceInst.name = 'magma-carapace-segments';
  carapaceInst.frustumCulled = false;
  anatomyGroup.add(carapaceInst);

  const barcodeGeo = track(new THREE.BoxGeometry(0.065, 0.035, 0.32));
  const barcodeInst = new THREE.InstancedMesh(barcodeGeo, cyanBarcodeMat, SEGMENT_COUNT * 3);
  barcodeInst.name = 'magma-dorsal-barcodes';
  barcodeInst.frustumCulled = false;
  anatomyGroup.add(barcodeInst);

  const coreGeo = track(new THREE.SphereGeometry(0.34, 10, 8));
  const coreInst = new THREE.InstancedMesh(coreGeo, magmaCoreMat, SEGMENT_COUNT);
  coreInst.name = 'magma-intersegment-cores';
  coreInst.frustumCulled = false;
  anatomyGroup.add(coreInst);

  // 4. 44 Muscular 3-part scythe centipede legs + armored coxa shoulder bosses
  const totalLegs = SEGMENT_COUNT * 2;
  const coxaGeo = track(new THREE.DodecahedronGeometry(0.11, 0));
  const coxaInst = new THREE.InstancedMesh(coxaGeo, basaltLegMat, totalLegs);
  coxaInst.name = 'magma-leg-coxae';
  coxaInst.frustumCulled = false;

  const femurGeo = track(buildScytheFemurGeometry());
  const femurInst = new THREE.InstancedMesh(femurGeo, basaltLegMat, totalLegs);
  femurInst.name = 'magma-leg-femurs';
  femurInst.frustumCulled = false;

  const clawGeo = track(buildScytheClawGeometry());
  const clawInst = new THREE.InstancedMesh(clawGeo, basaltLegMat, totalLegs);
  clawInst.name = 'magma-leg-claws';
  clawInst.frustumCulled = false;

  const jointGeo = track(new THREE.SphereGeometry(0.085, 8, 8));
  const jointInst = new THREE.InstancedMesh(jointGeo, magmaCoreMat, totalLegs);
  jointInst.name = 'magma-leg-joints';
  jointInst.frustumCulled = false;
  anatomyGroup.add(coxaInst, femurInst, clawInst, jointInst);

  // 5. LCG-randomized soft glowing volcanic embers
  const emberPositions = new Float32Array(EMBER_COUNT * 3);
  const emberSeeds = new Float32Array(EMBER_COUNT * 3);
  let eSeed = 9187;
  const nextRand = () => {
    eSeed = (eSeed * 1664525 + 1013904223) >>> 0;
    return ((eSeed >>> 16) & 0xffff) / 65535;
  };
  for (let i = 0; i < EMBER_COUNT; i++) {
    const ang = nextRand() * Math.PI * 2;
    const rad = 0.4 + nextRand() * 2.4;
    emberSeeds[i * 3] = Math.cos(ang) * rad;
    emberSeeds[i * 3 + 1] = -0.6 + nextRand() * 2.6;
    emberSeeds[i * 3 + 2] = Math.sin(ang) * rad;
    emberPositions[i * 3] = emberSeeds[i * 3];
    emberPositions[i * 3 + 1] = emberSeeds[i * 3 + 1];
    emberPositions[i * 3 + 2] = emberSeeds[i * 3 + 2];
  }
  const emberGeo = track(new THREE.BufferGeometry());
  const emberAttr = new THREE.BufferAttribute(emberPositions, 3);
  emberGeo.setAttribute('position', emberAttr);
  const emberMat = track(
    new THREE.PointsMaterial({
      color: 0xffaa56,
      map: softGlowTex,
      size: 0.18,
      transparent: true,
      opacity: 0.88,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  embers.name = 'magma-embers';
  effectsGroup.add(embers);

  const shimmerMat = track(createHeatShimmerMaterial());
  const shimmerGeo = track(new THREE.PlaneGeometry(3.4, 1.8));
  for (let s = 0; s < 3; s++) {
    const sh = new THREE.Mesh(shimmerGeo, shimmerMat);
    sh.position.set((s - 1) * 1.1, 0.1, (s % 2 === 0 ? -0.4 : 0.4));
    sh.rotation.y = s * 0.65;
    sh.name = `magma-heat-shimmer-${s}`;
    effectsGroup.add(sh);
  }

  const update = (_dt: number, state: MagmaPleuronAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.14 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    basaltArmorMat.emissiveIntensity = 0.68 + state.thermalPulse * 0.85;
    magmaCoreMat.emissiveIntensity = 0.95 + state.thermalPulse * 1.15 + Math.sin(t * 2.2) * 0.14;
    eyeMat.emissiveIntensity = state.refusing ? 0.55 : 1.25 + state.thermalPulse * 0.65;
    cyanBarcodeMat.emissiveIntensity = 1.1 + Math.sin(t * 3.2 * motion) * 0.35 + state.thermalPulse * 0.5;
    shimmerMat.uniforms.uTime.value = t * motion;
    shimmerMat.uniforms.uHeat.value = 0.3 + state.thermalPulse * 0.8;

    for (let c = 0; c < CHANNEL_COUNT; c++) {
      const heat = state.channelHeat[c] ?? 0.12;
      const crust = state.channelCrust[c] ?? 0.12;
      channelMats[c].uniforms.uTime.value = t * motion;
      channelMats[c].uniforms.uHeat.value = heat;
      crustMeshes[c].scale.set(1.4 + crust * 1.2, 0.25 + crust * 1.15, 1.8 + crust * 0.9);
      crustMeshes[c].position.y = -0.72 + crust * 0.24;
    }

    const evalSpine = (sIdx: number, out: THREE.Vector3) => {
      const u = sIdx / (SEGMENT_COUNT - 1);
      const baseX = -1.25 * (1 - u) + Math.sin(u * Math.PI * 1.35) * 2.35 - u * 0.65;
      const wave = Math.sin(t * 1.35 * motion - sIdx * 0.48) * 0.42 * (0.25 + u * 0.75);
      const lift = Math.sin(u * Math.PI * 0.92) * 0.62;
      const z = 1.65 - u * 3.85;
      const y = 0.22 + lift + Math.sin(t * 1.8 * motion - sIdx * 0.4) * 0.08;
      return out.set(baseX + wave, y, z);
    };

    evalSpine(0, _vA);
    evalSpine(1, _vB);
    const headYaw = Math.atan2(_vA.x - _vB.x, _vA.z - _vB.z) + (state.refusing ? 0.42 : 0);
    const rearUp = state.thermalPulse * 0.24 - (state.refusing ? 0.15 : 0);
    headGroup.position.set(_vA.x + Math.sin(headYaw) * 0.48, _vA.y + 0.14 + rearUp, _vA.z + Math.cos(headYaw) * 0.48);
    headGroup.rotation.set(0.14 + Math.sin(t * 1.3 * motion) * 0.09 - rearUp * 0.8, headYaw, 0);

    const chomp = 0.24 + Math.sin(t * 2.8 * motion) * 0.2 + state.thermalPulse * 0.18;
    for (const m of mandibles) {
      m.mesh.rotation.y = m.side * (m.inner ? chomp * 0.75 : chomp);
    }
    for (const ant of antennae) {
      ant.mesh.rotation.y = ant.side * (0.35 + Math.sin(t * 2.1 * motion + ant.side) * 0.18);
      ant.mesh.rotation.x = Math.cos(t * 1.7 * motion) * 0.12;
    }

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

      for (let b = 0; b < 3; b++) {
        const bOff = (b - 1) * 0.13 * taper;
        _dummy.position.set(_vA.x + Math.cos(yaw) * bOff, _vA.y + 0.44 * taper, _vA.z - Math.sin(yaw) * bOff);
        _dummy.rotation.set(0.08 * Math.cos(u * Math.PI), yaw, 0);
        _dummy.scale.set(taper * 0.9, taper * 0.9, (1.0 - u * 0.35) * 0.85);
        _dummy.updateMatrix();
        barcodeInst.setMatrixAt(i * 3 + b, _dummy.matrix);
      }

      _dummy.position.set(_vA.x, _vA.y - 0.06, _vA.z - 0.12);
      _dummy.scale.setScalar(taper * 0.82);
      _dummy.updateMatrix();
      coreInst.setMatrixAt(i, _dummy.matrix);

      for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
        const side = sideIdx === 0 ? -1 : 1;
        const legIdx = i * 2 + sideIdx;
        const stride = Math.sin(t * 4.2 * motion - i * 0.72 + sideIdx * Math.PI);
        const lift = Math.max(0, Math.cos(t * 4.2 * motion - i * 0.72 + sideIdx * Math.PI));

        const hipX = _vA.x + side * (0.62 * taper);
        const hipY = _vA.y - 0.1;
        const hipZ = _vA.z + stride * 0.16;

        _dummy.position.set(hipX, hipY, hipZ);
        _dummy.rotation.set(0, yaw, 0);
        _dummy.scale.setScalar(taper);
        _dummy.updateMatrix();
        coxaInst.setMatrixAt(legIdx, _dummy.matrix);

        const femurTiltZ = side * (0.92 + lift * 0.32);
        _dummy.position.set(hipX, hipY, hipZ);
        _dummy.rotation.set(stride * 0.34, yaw, femurTiltZ);
        _dummy.scale.setScalar(taper * 0.92);
        _dummy.updateMatrix();
        femurInst.setMatrixAt(legIdx, _dummy.matrix);

        const kneeX = hipX + Math.sin(femurTiltZ) * 0.54 * taper;
        const kneeY = hipY - Math.cos(femurTiltZ) * 0.54 * taper;
        const kneeZ = hipZ + stride * 0.08;

        _dummy.position.set(kneeX, kneeY, kneeZ);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(taper * 0.85);
        _dummy.updateMatrix();
        jointInst.setMatrixAt(legIdx, _dummy.matrix);

        _dummy.position.set(kneeX, kneeY, kneeZ);
        _dummy.rotation.set(stride * 0.18, yaw, side * -0.18);
        _dummy.scale.setScalar(taper * 0.92);
        _dummy.updateMatrix();
        clawInst.setMatrixAt(legIdx, _dummy.matrix);
      }
    }
    carapaceInst.instanceMatrix.needsUpdate = true;
    barcodeInst.instanceMatrix.needsUpdate = true;
    coreInst.instanceMatrix.needsUpdate = true;
    coxaInst.instanceMatrix.needsUpdate = true;
    femurInst.instanceMatrix.needsUpdate = true;
    jointInst.instanceMatrix.needsUpdate = true;
    clawInst.instanceMatrix.needsUpdate = true;

    evalSpine(SEGMENT_COUNT - 1, _vA);
    evalSpine(SEGMENT_COUNT - 2, _vB);
    const tailYaw = Math.atan2(_vB.x - _vA.x, _vB.z - _vA.z);
    for (const c of cerci) {
      c.mesh.position.set(_vA.x + c.side * 0.14, _vA.y, _vA.z - 0.1);
      c.mesh.rotation.set(0.12, tailYaw + c.side * (0.38 + Math.sin(t * 1.9 * motion) * 0.12), 0);
    }

    if (state.effectsEnabled) {
      const count = state.qualityTier === 'low' ? 80 : EMBER_COUNT;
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
