import * as THREE from 'three';

export interface FoldhowlViewState {
  readonly sectorAOffset: readonly [number, number, number];
  readonly sectorBOffset: readonly [number, number, number];
  readonly portalTilt: number;
  readonly echoSplitX: number;
  readonly impossibleWallOpacity: number;
}

export interface FoldhowlAnimationState {
  elapsed: number;
  observerAzimuth: number;
  toyPhase: number;
  distortionLevel: number;
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface FoldhowlModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: FoldhowlAnimationState): void;
  dispose(): void;
}

const GLITCH_STRIP_COUNT = 64;
const STATIC_MOTE_COUNT = 240;
const _dummy = new THREE.Object3D();

export function computeFoldhowlViewState(
  observerAzimuth: number,
  toyPhase: number,
  distortionLevel: number,
  reducedMotion: boolean,
): FoldhowlViewState {
  const amp = 0.35 + Math.max(0, Math.min(1, distortionLevel)) * 0.65;
  const theta = observerAzimuth + toyPhase * 1.04719755;
  const s1 = Math.sin(theta * 1.5);
  const c1 = Math.cos(theta * 1.5);
  const s2 = Math.sin(theta * 2.0 + 0.9);
  const motionScale = reducedMotion ? 0.85 : 1.0;

  return {
    sectorAOffset: [
      Number((s1 * 0.58 * amp * motionScale).toFixed(4)),
      Number((c1 * 0.16 * amp * motionScale).toFixed(4)),
      Number((c1 * 0.42 * amp * motionScale).toFixed(4)),
    ],
    sectorBOffset: [
      Number((-s2 * 0.62 * amp * motionScale).toFixed(4)),
      Number((-s1 * 0.18 * amp * motionScale).toFixed(4)),
      Number((s2 * 0.48 * amp * motionScale).toFixed(4)),
    ],
    portalTilt: Number((Math.sin(theta) * 0.62 * amp).toFixed(4)),
    echoSplitX: Number((Math.cos(theta * 1.5) * 0.54 * amp).toFixed(4)),
    impossibleWallOpacity: Number((0.28 + 0.45 * Math.abs(Math.sin(theta * 0.75)) * amp).toFixed(4)),
  };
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

function createStaticFurTexture(): THREE.DataTexture {
  const w = 512;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  let seed = 1337;
  for (let y = 0; y < h; y++) {
    const scanBand = (y % 14) < 2;
    for (let x = 0; x < w; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (seed >>> 24) & 0xff;
      const i = (y * w + x) * 4;
      if (scanBand && n > 202) {
        data[i] = 56;
        data[i + 1] = 225;
        data[i + 2] = 255;
      } else if (scanBand && n < 22) {
        data[i] = 248;
        data[i + 1] = 48;
        data[i + 2] = 175;
      } else {
        const lum = 22 + Math.round((n / 255) * 140);
        data[i] = lum;
        data[i + 1] = lum + 4;
        data[i + 2] = lum + 10;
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

function createStaticFurShaderMaterial(staticTex: THREE.DataTexture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uStaticMap: { value: staticTex },
      uGlitch: { value: 0.65 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalW = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uStaticMap;
      uniform float uGlitch;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      void main() {
        float scanJitter = sin(vUv.y * 42.0 + uTime * 9.0) * 0.018 * uGlitch;
        vec2 suv = fract(vUv * vec2(2.2, 2.2) + vec2(uTime * 0.42 + scanJitter, uTime * 1.15));
        vec3 texCol = texture2D(uStaticMap, suv).rgb;
        float fresnel = pow(1.0 - max(0.0, abs(dot(normalize(vNormalW), normalize(vViewDir)))), 2.4);
        vec3 cyanRim = vec3(0.22, 0.88, 1.0) * fresnel * (0.55 + uGlitch * 0.6);
        vec3 lit = texCol * (0.72 + 0.28 * max(0.0, vNormalW.y)) + cyanRim;
        gl_FragColor = vec4(lit, 1.0);
      }
    `,
  });
}

/**
 * Multi-station lofted canine body geometry (no spheres or flat barrels).
 */
function buildLoftedCanineSection(
  stations: readonly { x: number; y: number; rx: number; ry: number; rz: number }[],
): THREE.BufferGeometry {
  const radial = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = radial + 1;

  for (let s = 0; s < stations.length; s++) {
    const st = stations[s];
    const v = s / (stations.length - 1);
    for (let j = 0; j <= radial; j++) {
      const u = j / radial;
      const a = u * Math.PI * 2;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      // Slightly deeper chest keel on bottom and arched dorsal ridge on top
      const py = st.y + sin * (sin > 0 ? st.ry * 0.92 : st.ry * 1.08);
      const pz = cos * st.rz;
      positions.push(st.x, py, pz);
      uvs.push(u, v);
    }
  }

  for (let s = 0; s < stations.length - 1; s++) {
    for (let j = 0; j < radial; j++) {
      const a = s * stride + j;
      const b = a + stride;
      const c = a + 1;
      const d = b + 1;
      indices.push(a, c, b, c, d, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createFoldhowlModel(): FoldhowlModelInstance {
  const root = new THREE.Group();
  root.name = 'foldhowl-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'foldhowl-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'foldhowl-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const staticTex = track(createStaticFurTexture());

  const furMat = track(createStaticFurShaderMaterial(staticTex));

  const darkCoreMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0b1019,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );

  const cyanGlowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5ae8ff,
      emissive: 0x2fd4ff,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
  );

  const magentaShearMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xff3ea5,
      transparent: true,
      opacity: 0.68,
      side: THREE.DoubleSide,
    }),
  );

  const cyanShearMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x35e0ff,
      transparent: true,
      opacity: 0.64,
      side: THREE.DoubleSide,
    }),
  );

  const doorVoidMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x2bdcff,
      transparent: true,
      opacity: 0.24,
      side: THREE.DoubleSide,
    }),
  );

  const echoWireMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x38e2ff,
      wireframe: true,
      transparent: true,
      opacity: 0.26,
    }),
  );

  const archFrameMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2c3645,
      emissive: 0x102838,
      emissiveIntensity: 0.45,
      roughness: 0.62,
      metalness: 0.35,
      transparent: true,
      opacity: 0.65,
    }),
  );

  // 1. Lofted Forequarters (Sector A: tucked waist -> deep athletic wolf ribcage -> arched hackle neck)
  const sectorA = new THREE.Group();
  sectorA.name = 'foldhowl-sector-fore';
  anatomyGroup.add(sectorA);

  const foreBodyGeo = track(
    buildLoftedCanineSection([
      { x: 0.02, y: 0.14, rx: 0, ry: 0.23, rz: 0.19 },
      { x: 0.34, y: 0.11, rx: 0, ry: 0.36, rz: 0.28 },
      { x: 0.68, y: 0.18, rx: 0, ry: 0.48, rz: 0.34 },
      { x: 0.96, y: 0.36, rx: 0, ry: 0.38, rz: 0.3 },
      { x: 1.16, y: 0.62, rx: 0, ry: 0.28, rz: 0.22 },
      { x: 1.28, y: 0.82, rx: 0, ry: 0.19, rz: 0.17 },
    ]),
  );
  sectorA.add(new THREE.Mesh(foreBodyGeo, furMat));

  // Jagged dorsal wolf hackle-mane tufts along neck & shoulders
  const hackleGeo = track(new THREE.ConeGeometry(0.09, 0.34, 4));
  for (let h = 0; h < 6; h++) {
    const tH = h / 5;
    const hackle = new THREE.Mesh(hackleGeo, furMat);
    hackle.position.set(0.62 + tH * 0.62, 0.56 + tH * 0.42, 0);
    hackle.rotation.z = 0.68 + tH * 0.18;
    hackle.scale.set(0.85, 0.85 + (h % 2) * 0.28, 0.7);
    sectorA.add(hackle);
  }

  // Fierce sculpted dire-wolf head: angular lofted skull + strong wolf snout + hinged jaw + swept ears
  const headGroup = new THREE.Group();
  headGroup.position.set(1.26, 0.86, 0);
  headGroup.scale.setScalar(1.18);
  sectorA.add(headGroup);

  const skullGeo = track(
    buildLoftedCanineSection([
      { x: -0.18, y: 0.02, rx: 0, ry: 0.22, rz: 0.21 },
      { x: 0.04, y: 0.06, rx: 0, ry: 0.26, rz: 0.24 },
      { x: 0.22, y: 0.02, rx: 0, ry: 0.19, rz: 0.17 },
      { x: 0.44, y: -0.02, rx: 0, ry: 0.11, rz: 0.1 },
      { x: 0.66, y: -0.04, rx: 0, ry: 0.068, rz: 0.065 },
    ]),
  );
  headGroup.add(new THREE.Mesh(skullGeo, furMat));

  const nosePad = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.062, 0)), darkCoreMat);
  nosePad.position.set(0.67, -0.02, 0);
  nosePad.scale.set(1.1, 0.85, 0.95);
  headGroup.add(nosePad);

  const jawGeo = track(
    buildLoftedCanineSection([
      { x: 0.0, y: 0.0, rx: 0, ry: 0.08, rz: 0.1 },
      { x: 0.24, y: -0.01, rx: 0, ry: 0.06, rz: 0.075 },
      { x: 0.45, y: 0.0, rx: 0, ry: 0.038, rz: 0.045 },
    ]),
  );
  const jaw = new THREE.Mesh(jawGeo, darkCoreMat);
  jaw.position.set(0.14, -0.12, 0);
  headGroup.add(jaw);

  const earGeo = track(new THREE.ConeGeometry(0.13, 0.48, 4));
  const cheekRuffGeo = track(new THREE.ConeGeometry(0.11, 0.3, 4));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(-0.04, 0.36, side * 0.16);
    ear.rotation.set(side * 0.14, 0, -0.26);
    ear.scale.set(0.75, 1.05, 0.9);
    headGroup.add(ear);

    const ruff = new THREE.Mesh(cheekRuffGeo, furMat);
    ruff.position.set(-0.02, -0.06, side * 0.21);
    ruff.rotation.set(side * 0.45, 0, 1.15);
    headGroup.add(ruff);

    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 10, 8)), cyanGlowMat);
    eye.position.set(0.24, 0.09, side * 0.145);
    eye.scale.set(1.3, 0.85, 0.7);
    headGroup.add(eye);
  }

  // 2. Lofted Hindquarters (Sector B: narrow waist -> muscular haunches -> 7-segment bushy tail)
  const sectorB = new THREE.Group();
  sectorB.name = 'foldhowl-sector-aft';
  anatomyGroup.add(sectorB);

  const aftBodyGeo = track(
    buildLoftedCanineSection([
      { x: -1.16, y: 0.08, rx: 0, ry: 0.16, rz: 0.14 },
      { x: -0.92, y: 0.12, rx: 0, ry: 0.34, rz: 0.28 },
      { x: -0.56, y: 0.14, rx: 0, ry: 0.38, rz: 0.32 },
      { x: -0.22, y: 0.12, rx: 0, ry: 0.28, rz: 0.24 },
      { x: -0.04, y: 0.12, rx: 0, ry: 0.24, rz: 0.2 },
    ]),
  );
  sectorB.add(new THREE.Mesh(aftBodyGeo, furMat));

  // Chained 7-bone articulated tail rig
  const tailJoints: THREE.Group[] = [];
  const tailGeo = track(new THREE.ConeGeometry(0.14, 0.36, 6));
  tailGeo.rotateZ(Math.PI * 0.5);
  tailGeo.translate(-0.14, 0, 0);
  let tailParent: THREE.Object3D = sectorB;
  for (let i = 0; i < 7; i++) {
    const joint = new THREE.Group();
    joint.position.set(i === 0 ? -1.16 : -0.17, i === 0 ? 0.06 : -0.02, 0);
    const seg = new THREE.Mesh(tailGeo, furMat);
    seg.scale.setScalar(1.0 - i * 0.095);
    joint.add(seg);
    tailParent.add(joint);
    tailJoints.push(joint);
    tailParent = joint;
  }

  // 3. 4 Long Athletic Digitigrade Canine Legs (muscular upper -> angled hock/elbow -> pastern -> paw)
  const upperLegGeo = track(new THREE.CylinderGeometry(0.14, 0.085, 0.62, 7));
  upperLegGeo.translate(0, -0.31, 0);
  const midLegGeo = track(new THREE.CylinderGeometry(0.075, 0.048, 0.54, 6));
  midLegGeo.translate(0, -0.27, 0);
  const pawGeo = track(new THREE.BoxGeometry(0.22, 0.075, 0.13));

  const legs: {
    hip: THREE.Group;
    knee: THREE.Group;
    ankle: THREE.Group;
    fore: boolean;
    side: number;
  }[] = [];
  for (const [fore, side, x, z] of [
    [true, -1, 0.74, -0.24],
    [true, 1, 0.74, 0.24],
    [false, -1, -0.82, -0.22],
    [false, 1, -0.82, 0.22],
  ] as const) {
    const hip = new THREE.Group();
    hip.position.set(x, 0.02, z);
    const upper = new THREE.Mesh(upperLegGeo, furMat);
    const knee = new THREE.Group();
    knee.position.set(0, -0.58, 0);
    const mid = new THREE.Mesh(midLegGeo, darkCoreMat);
    const ankle = new THREE.Group();
    ankle.position.set(0, -0.52, 0);
    const paw = new THREE.Mesh(pawGeo, furMat);
    paw.position.set(0.05, 0, 0);
    ankle.add(paw);
    knee.add(mid, ankle);
    hip.add(upper, knee);
    (fore ? sectorA : sectorB).add(hip);
    legs.push({ hip, knee, ankle, fore, side });
  }

  // 4. Tightly hugging cyan & magenta horizontal glitch-shear strips (`foldhowl-effects`)
  const stripGeo = track(new THREE.PlaneGeometry(0.75, 0.055));
  const cyanStrips = new THREE.InstancedMesh(stripGeo, cyanShearMat, GLITCH_STRIP_COUNT / 2);
  cyanStrips.name = 'foldhowl-cyan-shear-strips';
  cyanStrips.frustumCulled = false;

  const magentaStrips = new THREE.InstancedMesh(stripGeo, magentaShearMat, GLITCH_STRIP_COUNT / 2);
  magentaStrips.name = 'foldhowl-magenta-shear-strips';
  magentaStrips.frustumCulled = false;
  effectsGroup.add(cyanStrips, magentaStrips);

  const echoGroup = new THREE.Group();
  echoGroup.name = 'foldhowl-phase-echo';
  const echoFore = new THREE.Mesh(foreBodyGeo, echoWireMat);
  const echoAft = new THREE.Mesh(aftBodyGeo, echoWireMat);
  const echoSkull = new THREE.Mesh(skullGeo, echoWireMat);
  echoSkull.position.set(1.26, 0.86, 0);
  echoSkull.scale.setScalar(1.18);
  echoGroup.add(echoFore, echoAft, echoSkull);
  effectsGroup.add(echoGroup);

  const portalFrameGroup = new THREE.Group();
  portalFrameGroup.name = 'foldhowl-impossible-frames';
  const beamGeo = track(new THREE.BoxGeometry(0.14, 2.1, 0.14));
  const lintelGeo = track(new THREE.BoxGeometry(1.75, 0.14, 0.18));
  const leftBeam = new THREE.Mesh(beamGeo, archFrameMat);
  leftBeam.position.set(-0.8, 0.25, -0.95);
  const rightBeam = new THREE.Mesh(beamGeo, archFrameMat);
  rightBeam.position.set(0.8, 0.45, 0.95);
  const topLintel = new THREE.Mesh(lintelGeo, archFrameMat);
  topLintel.position.set(0, 1.35, 0);
  const impossibleDoorGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.68, 1.75)), doorVoidMat);
  impossibleDoorGlow.position.set(-1.12, 0.2, -1.12);
  portalFrameGroup.add(leftBeam, rightBeam, topLintel, impossibleDoorGlow);
  effectsGroup.add(portalFrameGroup);

  const motePositions = new Float32Array(STATIC_MOTE_COUNT * 3);
  const moteSeeds = new Float32Array(STATIC_MOTE_COUNT * 3);
  for (let i = 0; i < STATIC_MOTE_COUNT; i++) {
    moteSeeds[i * 3] = (((i * 23) % 100) / 100 - 0.5) * 3.8;
    moteSeeds[i * 3 + 1] = (((i * 17) % 100) / 100 - 0.5) * 2.4;
    moteSeeds[i * 3 + 2] = (((i * 41) % 100) / 100 - 0.5) * 2.4;
    motePositions[i * 3] = moteSeeds[i * 3];
    motePositions[i * 3 + 1] = moteSeeds[i * 3 + 1];
    motePositions[i * 3 + 2] = moteSeeds[i * 3 + 2];
  }
  const moteGeo = track(new THREE.BufferGeometry());
  const moteAttr = new THREE.BufferAttribute(motePositions, 3);
  moteGeo.setAttribute('position', moteAttr);
  const moteMat = track(
    new THREE.PointsMaterial({
      color: 0x6ce8ff,
      map: softGlowTex,
      size: 0.14,
      transparent: true,
      opacity: 0.78,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  effectsGroup.add(new THREE.Points(moteGeo, moteMat));

  const update = (_dt: number, state: FoldhowlAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.12 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    furMat.uniforms.uTime.value = t * motion;
    furMat.uniforms.uGlitch.value = state.refusing ? 0.2 : state.distortionLevel;

    const view = computeFoldhowlViewState(
      state.observerAzimuth,
      state.toyPhase,
      state.refusing ? 0.12 : state.distortionLevel,
      state.reducedMotion,
    );

    const splitFactor = state.effectsEnabled ? 1.0 : 0.06;
    sectorA.position.set(
      view.sectorAOffset[0] * 0.42 * splitFactor,
      view.sectorAOffset[1] * 0.42 * splitFactor,
      view.sectorAOffset[2] * 0.42 * splitFactor,
    );
    sectorB.position.set(
      view.sectorBOffset[0] * 0.42 * splitFactor,
      view.sectorBOffset[1] * 0.42 * splitFactor,
      view.sectorBOffset[2] * 0.42 * splitFactor,
    );

    const howl = Math.pow(Math.max(0, Math.sin(t * 0.72 * motion)), 2.2);
    headGroup.rotation.set(
      Math.sin(t * 0.9 * motion) * 0.08,
      state.refusing ? -0.58 : Math.sin(t * 0.65 * motion) * 0.22,
      Math.sin(t * 0.75 * motion) * 0.06 + howl * 0.24,
    );
    jaw.rotation.z = -0.06 - Math.max(0, Math.sin(t * 1.55 * motion)) * 0.22 - howl * 0.14;

    for (let i = 0; i < tailJoints.length; i++) {
      tailJoints[i].rotation.y = Math.sin(t * 2.2 * motion - i * 0.55) * 0.16;
      tailJoints[i].rotation.z = Math.cos(t * 1.6 * motion - i * 0.45) * 0.05;
    }

    for (let i = 0; i < legs.length; i++) {
      const l = legs[i];
      const phase = t * 1.95 * motion + (l.fore ? 0 : Math.PI) + (l.side > 0 ? 0.65 : 0);
      l.hip.rotation.z = Math.sin(phase) * 0.24 + (l.fore ? 0.12 : -0.22);
      l.knee.rotation.z = -Math.abs(Math.sin(phase)) * 0.26 + (l.fore ? -0.16 : 0.36);
      l.ankle.rotation.z = -(l.hip.rotation.z + l.knee.rotation.z) * 0.8;
    }

    if (state.effectsEnabled) {
      echoGroup.position.set(view.echoSplitX * 0.68, 0.06, -0.14);
      portalFrameGroup.rotation.y = view.portalTilt;
      archFrameMat.opacity = view.impossibleWallOpacity;

      const half = GLITCH_STRIP_COUNT / 2;
      for (let i = 0; i < half; i++) {
        // Silhouette-hugging codec-tear slices along back ridge, tail, and phase seam (never hiding body)
        const zone = i % 3;
        const baseX = zone === 0 ? -0.05 : zone === 1 ? -1.45 - (i % 4) * 0.18 : 0.45 + (i % 3) * 0.22;
        const y = zone === 0 ? -0.35 + (i / half) * 1.15 : zone === 1 ? -0.18 + (i % 5) * 0.12 : 0.48 + (i % 4) * 0.16;
        const xOff = baseX + Math.sin(t * 3.4 * motion + i * 1.7) * 0.26;
        const zOff = (i % 2 === 0 ? 1 : -1) * (0.28 + (i % 3) * 0.08);
        _dummy.position.set(xOff, y, zOff);
        _dummy.rotation.set(0, view.portalTilt * 0.3, 0);
        _dummy.scale.set(0.32 + (i % 4) * 0.16, 0.36, 1);
        _dummy.updateMatrix();
        cyanStrips.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(baseX - Math.sin(t * 3.1 * motion + i) * 0.24, y + 0.03, -zOff);
        _dummy.rotation.set(0, -view.portalTilt * 0.25, 0);
        _dummy.scale.set(0.28 + ((i + 2) % 4) * 0.14, 0.34, 1);
        _dummy.updateMatrix();
        magentaStrips.setMatrixAt(i, _dummy.matrix);
      }
      cyanStrips.instanceMatrix.needsUpdate = true;
      magentaStrips.instanceMatrix.needsUpdate = true;

      const count = state.qualityTier === 'low' ? 85 : STATIC_MOTE_COUNT;
      moteGeo.setDrawRange(0, count);
      for (let i = 0; i < count; i++) {
        motePositions[i * 3] = moteSeeds[i * 3] + Math.sin(t * 2.2 * motion + i) * 0.18;
        motePositions[i * 3 + 1] = moteSeeds[i * 3 + 1] + Math.cos(t * 1.5 * motion + i) * 0.1;
        motePositions[i * 3 + 2] = moteSeeds[i * 3 + 2];
      }
      moteAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    observerAzimuth: 0,
    toyPhase: 0,
    distortionLevel: 0.65,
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
