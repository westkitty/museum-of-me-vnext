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

const GLITCH_STRIP_COUNT = 48;
const STATIC_MOTE_COUNT = 200;
const _dummy = new THREE.Object3D();

/**
 * Computes bounded view-dependent spatial arrangement.
 * Distinct observer azimuths yield irreconcilable apparent offsets and portal tilts
 * while the specimen's real collision envelope remains completely invariant.
 */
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

function createStaticFurTexture(): THREE.DataTexture {
  const w = 256;
  const h = 256;
  const data = new Uint8Array(w * h * 4);
  let seed = 1337;
  for (let y = 0; y < h; y++) {
    const scanBand = (y % 11) < 2;
    for (let x = 0; x < w; x++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = (seed >>> 24) & 0xff;
      const i = (y * w + x) * 4;
      if (scanBand && n > 195) {
        data[i] = 56;
        data[i + 1] = 225;
        data[i + 2] = 255;
      } else if (scanBand && n < 24) {
        data[i] = 248;
        data[i + 1] = 48;
        data[i + 2] = 175;
      } else {
        const lum = 28 + Math.round((n / 255) * 145);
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

  const furMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: staticTex,
      roughness: 0.72,
      metalness: 0.16,
      flatShading: true,
    }),
  );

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
      opacity: 0.82,
      side: THREE.DoubleSide,
    }),
  );

  const cyanShearMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x35e0ff,
      transparent: true,
      opacity: 0.78,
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

  // 1. Sculpted lupine thorax (Sector A: shoulders, arched neck, wolf head + hinged jaw)
  const sectorA = new THREE.Group();
  sectorA.name = 'foldhowl-sector-fore';
  anatomyGroup.add(sectorA);

  // Sculpted muscular oval ribcage & shoulder ruff (no flat barrel cylinder)
  const chestGeo = track(new THREE.SphereGeometry(0.48, 12, 10));
  chestGeo.scale(1.45, 1.05, 0.72);
  const chest = new THREE.Mesh(chestGeo, furMat);
  chest.position.set(0.58, 0.16, 0);
  sectorA.add(chest);

  const shoulderRuffGeo = track(new THREE.ConeGeometry(0.36, 0.92, 7));
  shoulderRuffGeo.rotateZ(-0.95);
  const ruff = new THREE.Mesh(shoulderRuffGeo, furMat);
  ruff.position.set(0.86, 0.48, 0);
  sectorA.add(ruff);

  // Articulated wolf head group
  const headGroup = new THREE.Group();
  headGroup.position.set(1.16, 0.72, 0);
  headGroup.scale.setScalar(1.25);
  sectorA.add(headGroup);

  const craniumGeo = track(new THREE.DodecahedronGeometry(0.34, 1));
  craniumGeo.scale(1.22, 0.92, 0.88);
  const cranium = new THREE.Mesh(craniumGeo, furMat);
  headGroup.add(cranium);

  const muzzleGeo = track(new THREE.ConeGeometry(0.18, 0.64, 6));
  muzzleGeo.rotateZ(-Math.PI * 0.5);
  muzzleGeo.scale(1.0, 0.68, 0.85);
  const muzzle = new THREE.Mesh(muzzleGeo, furMat);
  muzzle.position.set(0.48, -0.02, 0);
  headGroup.add(muzzle);

  // Hinged lower jaw
  const jawGeo = track(new THREE.ConeGeometry(0.12, 0.52, 5));
  jawGeo.rotateZ(-Math.PI * 0.5);
  jawGeo.translate(0.24, 0, 0);
  const jaw = new THREE.Mesh(jawGeo, darkCoreMat);
  jaw.position.set(0.14, -0.14, 0);
  headGroup.add(jaw);

  // Tall pointed swept-back wolf ears + cyan inner edge highlights
  const earGeo = track(new THREE.ConeGeometry(0.12, 0.48, 4));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, furMat);
    ear.position.set(-0.08, 0.36, side * 0.18);
    ear.rotation.set(side * 0.16, 0, -0.22);
    headGroup.add(ear);

    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 10, 8)), cyanGlowMat);
    eye.position.set(0.28, 0.08, side * 0.16);
    headGroup.add(eye);
  }

  // 2. Sculpted hindquarters (Sector B: tapered waist, haunches, 5-segment bushy tail)
  const sectorB = new THREE.Group();
  sectorB.name = 'foldhowl-sector-aft';
  anatomyGroup.add(sectorB);

  const flankGeo = track(new THREE.SphereGeometry(0.42, 12, 10));
  flankGeo.scale(1.5, 0.95, 0.66);
  const flank = new THREE.Mesh(flankGeo, furMat);
  flank.position.set(-0.56, 0.1, 0);
  sectorB.add(flank);

  const tailSegs: THREE.Mesh[] = [];
  const tailGeo = track(new THREE.ConeGeometry(0.15, 0.44, 6));
  tailGeo.rotateZ(Math.PI * 0.5);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(tailGeo, furMat);
    seg.position.set(-1.14 - i * 0.22, 0.04 - i * 0.07, 0);
    seg.scale.setScalar(1.0 - i * 0.14);
    sectorB.add(seg);
    tailSegs.push(seg);
  }

  // Internal phase-discontinuity spine bridge
  const spineCoreGeo = track(new THREE.BoxGeometry(0.65, 0.24, 0.24));
  const spineCore = new THREE.Mesh(spineCoreGeo, darkCoreMat);
  spineCore.position.set(0.02, 0.12, 0);
  anatomyGroup.add(spineCore);

  // 3. 4 Multi-jointed articulated lupine legs (upper shoulder/thigh + lower cannon + paw)
  const upperLegGeo = track(new THREE.CylinderGeometry(0.11, 0.075, 0.58, 6));
  upperLegGeo.translate(0, -0.29, 0);
  const lowerLegGeo = track(new THREE.CylinderGeometry(0.065, 0.048, 0.56, 6));
  lowerLegGeo.translate(0, -0.28, 0);
  const pawGeo = track(new THREE.BoxGeometry(0.18, 0.08, 0.13));

  const legs: {
    hip: THREE.Group;
    knee: THREE.Group;
    fore: boolean;
    side: number;
    basePos: [number, number, number];
  }[] = [];
  for (const [fore, side, x, z] of [
    [true, -1, 0.72, -0.24],
    [true, 1, 0.72, 0.24],
    [false, -1, -0.74, -0.22],
    [false, 1, -0.74, 0.22],
  ] as const) {
    const hip = new THREE.Group();
    hip.position.set(x, -0.06, z);
    const upper = new THREE.Mesh(upperLegGeo, furMat);
    const knee = new THREE.Group();
    knee.position.set(0, -0.54, 0);
    const lower = new THREE.Mesh(lowerLegGeo, darkCoreMat);
    const paw = new THREE.Mesh(pawGeo, furMat);
    paw.position.set(0.04, -0.54, 0);
    knee.add(lower, paw);
    hip.add(upper, knee);
    (fore ? sectorA : sectorB).add(hip);
    legs.push({ hip, knee, fore, side, basePos: [x, -0.06, z] });
  }

  // 4. Crisp cyan & magenta horizontal glitch-shear data strips (`foldhowl-effects`)
  const stripGeo = track(new THREE.PlaneGeometry(0.85, 0.065));
  const cyanStrips = new THREE.InstancedMesh(stripGeo, cyanShearMat, GLITCH_STRIP_COUNT / 2);
  cyanStrips.name = 'foldhowl-cyan-shear-strips';
  cyanStrips.frustumCulled = false;

  const magentaStrips = new THREE.InstancedMesh(stripGeo, magentaShearMat, GLITCH_STRIP_COUNT / 2);
  magentaStrips.name = 'foldhowl-magenta-shear-strips';
  magentaStrips.frustumCulled = false;
  effectsGroup.add(cyanStrips, magentaStrips);

  // Ghost phase echo & impossible kennel brutalist architectural fragments
  const echoGroup = new THREE.Group();
  echoGroup.name = 'foldhowl-phase-echo';
  const echoBody = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.75, 1)), echoWireMat);
  echoBody.scale.set(1.9, 0.9, 0.75);
  echoGroup.add(echoBody);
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
  const impossibleDoorGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(0.72, 1.6)), cyanShearMat);
  impossibleDoorGlow.position.set(-0.85, 0.15, -0.95);
  portalFrameGroup.add(leftBeam, rightBeam, topLintel, impossibleDoorGlow);
  effectsGroup.add(portalFrameGroup);

  // Soft static motes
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
    staticTex.offset.y = (t * 0.85 * motion) % 1;
    staticTex.offset.x = (t * 0.35 * motion) % 1;

    const view = computeFoldhowlViewState(
      state.observerAzimuth,
      state.toyPhase,
      state.refusing ? 0.12 : state.distortionLevel,
      state.reducedMotion,
    );

    const splitFactor = state.effectsEnabled ? 1.0 : 0.08;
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

    // Living prowling stance & alert wolf head / codec-snarl jaw
    headGroup.rotation.set(
      Math.sin(t * 0.9 * motion) * 0.06,
      (state.refusing ? -0.58 : Math.sin(t * 0.6 * motion) * 0.18),
      Math.sin(t * 0.75 * motion) * 0.06,
    );
    jaw.rotation.z = -0.06 - Math.max(0, Math.sin(t * 1.45 * motion)) * 0.24;

    for (let i = 0; i < tailSegs.length; i++) {
      tailSegs[i].rotation.y = Math.sin(t * 1.8 * motion - i * 0.55) * 0.18;
    }

    for (let i = 0; i < legs.length; i++) {
      const l = legs[i];
      const phase = t * 1.55 * motion + (l.fore ? 0 : Math.PI) + (l.side > 0 ? 0.6 : 0);
      l.hip.rotation.z = Math.sin(phase) * 0.14 + (l.fore ? 0.08 : -0.12);
      l.knee.rotation.z = -Math.abs(Math.sin(phase)) * 0.16 + (l.fore ? -0.12 : 0.18);
    }

    if (state.effectsEnabled) {
      echoGroup.position.set(view.echoSplitX * 0.72, 0.2, -0.18);
      portalFrameGroup.rotation.y = view.portalTilt;
      archFrameMat.opacity = view.impossibleWallOpacity;

      const half = GLITCH_STRIP_COUNT / 2;
      for (let i = 0; i < half; i++) {
        const y = -0.68 + (i / half) * 1.72;
        const xOff = Math.sin(t * 3.4 * motion + i * 1.7) * 0.62;
        const zOff = Math.cos(i * 2.3) * 0.28;
        _dummy.position.set(xOff, y, zOff);
        _dummy.rotation.set(0, view.portalTilt * 0.4, 0);
        _dummy.scale.set(0.48 + (i % 4) * 0.26, 0.85, 1);
        _dummy.updateMatrix();
        cyanStrips.setMatrixAt(i, _dummy.matrix);

        _dummy.position.set(-xOff * 0.9, y + 0.05, -zOff);
        _dummy.rotation.set(0, -view.portalTilt * 0.35, 0);
        _dummy.scale.set(0.42 + ((i + 2) % 4) * 0.24, 0.85, 1);
        _dummy.updateMatrix();
        magentaStrips.setMatrixAt(i, _dummy.matrix);
      }
      cyanStrips.instanceMatrix.needsUpdate = true;
      magentaStrips.instanceMatrix.needsUpdate = true;

      const count = state.qualityTier === 'low' ? 70 : STATIC_MOTE_COUNT;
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
