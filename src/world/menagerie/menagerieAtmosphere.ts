import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import { walkerPoseAt } from '../AmbientVisitors';
import type { Vec3 } from '../layout';
import { MENAGERIE_DECK_Y } from './menagerieLayout';
import { SPECIMEN_THEME_PALETTE } from './habitatEnvironments';
import { createPlanetBalloonTexture } from './menagerieTextures';

interface AnchorBalloon {
  readonly basePos: readonly [number, number, number];
  readonly radius: number;
  readonly tetherLen: number;
  readonly planetColor: number;
  readonly tiltX: number;
  readonly tiltZ: number;
  readonly phase: number;
  readonly heldByWalkerIndex?: number;
}

interface WalkerSpec {
  readonly path: readonly Vec3[];
  readonly speed: number;
  readonly pauses: readonly number[];
  readonly startOffset: number;
  readonly coatColor: number;
  readonly trouserColor: number;
  readonly skinColor: number;
  readonly hairColor: number;
  readonly heightScale: number;
}

interface ObserverSpec {
  readonly pos: Vec3;
  readonly yaw: number;
  readonly coatColor: number;
  readonly trouserColor: number;
  readonly skinColor: number;
  readonly hairColor: number;
  readonly heightScale: number;
}

const Y = MENAGERIE_DECK_Y;

const ANCHORED_BALLOONS: readonly AnchorBalloon[] = [
  // Arrival Arch & Arrival Plaza flanks (Drakken exhibit palette matched)
  { basePos: [-39.0, Y, -11.8], radius: 0.28, tetherLen: 2.8, planetColor: SPECIMEN_THEME_PALETTE.skymourn.primary, tiltX: 0.42, tiltZ: 0.28, phase: 0.2 },
  { basePos: [-35.5, Y, -11.8], radius: 0.27, tetherLen: 2.7, planetColor: SPECIMEN_THEME_PALETTE.lyriboris.primary, tiltX: -0.38, tiltZ: 0.34, phase: 1.1 },
  { basePos: [-32.5, Y, -16.5], radius: 0.30, tetherLen: 3.1, planetColor: SPECIMEN_THEME_PALETTE.feralseed.primary, tiltX: 0.32, tiltZ: -0.42, phase: 2.0 },
  { basePos: [-22.5, Y, -16.5], radius: 0.26, tetherLen: 2.6, planetColor: SPECIMEN_THEME_PALETTE['cradle-exe'].primary, tiltX: -0.45, tiltZ: -0.25, phase: 2.9 },
  // Belvedere Overlook flanks
  { basePos: [-16.6, Y, -22.5], radius: 0.31, tetherLen: 3.2, planetColor: SPECIMEN_THEME_PALETTE['magma-pleuron'].primary, tiltX: 0.36, tiltZ: 0.35, phase: 0.7 },
  { basePos: [-9.4, Y, -22.5], radius: 0.31, tetherLen: 3.2, planetColor: SPECIMEN_THEME_PALETTE.gridsaint.primary, tiltX: -0.34, tiltZ: 0.38, phase: 1.8 },
  // Central Promenade exhibit-matched planet balloons
  { basePos: [-16.8, Y, -36.5], radius: 0.29, tetherLen: 2.9, planetColor: SPECIMEN_THEME_PALETTE.feralseed.primary, tiltX: 0.48, tiltZ: -0.22, phase: 2.5 },
  { basePos: [-9.2, Y, -39.5], radius: 0.29, tetherLen: 3.0, planetColor: SPECIMEN_THEME_PALETTE.lyriboris.primary, tiltX: -0.40, tiltZ: 0.30, phase: 3.4 },
  { basePos: [-16.8, Y, -56.0], radius: 0.29, tetherLen: 2.9, planetColor: SPECIMEN_THEME_PALETTE['magma-pleuron'].primary, tiltX: 0.35, tiltZ: 0.40, phase: 4.1 },
  { basePos: [-9.2, Y, -59.0], radius: 0.29, tetherLen: 3.0, planetColor: SPECIMEN_THEME_PALETTE.gridsaint.primary, tiltX: -0.32, tiltZ: -0.38, phase: 4.9 },
  // Skymourn Monument Plaza flanks (clear of expanded 26m x 20m cathedral)
  { basePos: [-28.5, Y, -79.0], radius: 0.34, tetherLen: 3.5, planetColor: SPECIMEN_THEME_PALETTE.skymourn.primary, tiltX: 0.44, tiltZ: 0.26, phase: 1.3 },
  { basePos: [3.0, Y, -79.0], radius: 0.34, tetherLen: 3.5, planetColor: SPECIMEN_THEME_PALETTE.skymourn.secondary, tiltX: -0.42, tiltZ: -0.28, phase: 2.7 },
  // Outer corridor exhibit-matched balloons
  { basePos: [-36.2, Y, -36.5], radius: 0.27, tetherLen: 2.8, planetColor: SPECIMEN_THEME_PALETTE.foldhowl.primary, tiltX: 0.38, tiltZ: -0.34, phase: 3.8 },
  { basePos: [9.6, Y, -40.0], radius: 0.27, tetherLen: 2.8, planetColor: SPECIMEN_THEME_PALETTE['cradle-exe'].primary, tiltX: -0.36, tiltZ: 0.32, phase: 4.4 },
  { basePos: [-36.2, Y, -78.0], radius: 0.29, tetherLen: 3.0, planetColor: SPECIMEN_THEME_PALETTE.foldhowl.secondary, tiltX: 0.40, tiltZ: 0.28, phase: 5.1 },
  // Held balloons attached to walking visitors (indices 0, 2, 5)
  { basePos: [0, Y, 0], radius: 0.24, tetherLen: 1.48, planetColor: SPECIMEN_THEME_PALETTE['magma-pleuron'].primary, tiltX: 0.40, tiltZ: 0.32, phase: 0.5, heldByWalkerIndex: 0 },
  { basePos: [0, Y, 0], radius: 0.23, tetherLen: 1.42, planetColor: SPECIMEN_THEME_PALETTE.skymourn.primary, tiltX: -0.36, tiltZ: 0.36, phase: 1.9, heldByWalkerIndex: 2 },
  { basePos: [0, Y, 0], radius: 0.24, tetherLen: 1.48, planetColor: SPECIMEN_THEME_PALETTE.feralseed.primary, tiltX: 0.34, tiltZ: -0.38, phase: 3.2, heldByWalkerIndex: 5 },
];

const WALKERS: readonly WalkerSpec[] = [
  // 0: Promenade West stresser/visitor carrying a Blood-Ring balloon
  {
    path: [[-16.2, Y, -25.0], [-16.2, Y, -44.0], [-16.2, Y, -64.0], [-14.2, Y, -64.0], [-14.2, Y, -25.0]],
    speed: 1.12,
    pauses: [2.2, 2.8, 2.5, 1.4, 2.0],
    startOffset: 3.0,
    coatColor: 0x2e4c68,
    trouserColor: 0x1c222b,
    skinColor: 0xd9ad8e,
    hairColor: 0x2b211a,
    heightScale: 1.0,
  },
  // 1: Promenade East docent
  {
    path: [[-9.8, Y, -28.0], [-9.8, Y, -48.0], [-9.8, Y, -69.0], [-11.6, Y, -69.0], [-11.6, Y, -28.0]],
    speed: 1.08,
    pauses: [2.4, 2.6, 2.2, 1.5, 2.0],
    startOffset: 14.0,
    coatColor: 0x5c362e,
    trouserColor: 0x23252c,
    skinColor: 0xc28f6c,
    hairColor: 0x1a1817,
    heightScale: 0.96,
  },
  // 2: Arrival Plaza -> Belvedere -> Promenade North visitor carrying a Blood-Ring balloon
  {
    path: [[-35.0, Y, -15.5], [-20.0, Y, -15.5], [-13.0, Y, -25.0], [-13.0, Y, -42.0], [-20.0, Y, -19.0], [-35.0, Y, -19.0]],
    speed: 1.18,
    pauses: [2.0, 1.8, 2.8, 2.2, 1.5, 1.8],
    startOffset: 8.5,
    coatColor: 0x7c6244,
    trouserColor: 0x282c34,
    skinColor: 0xe2bfa4,
    hairColor: 0x5c3d28,
    heightScale: 0.94,
  },
  // 3: Skymourn Monument Plaza loop
  {
    path: [[-18.5, Y, -73.0], [-7.5, Y, -73.0], [-7.5, Y, -76.5], [-18.5, Y, -76.5]],
    speed: 1.02,
    pauses: [3.0, 2.5, 3.2, 2.6],
    startOffset: 5.0,
    coatColor: 0x3b483d,
    trouserColor: 0x1e2226,
    skinColor: 0x9b6e50,
    hairColor: 0x161414,
    heightScale: 1.04,
  },
  // 4: Foldhowl 360 perimeter walk-around observer
  {
    path: [[-35.5, Y, -58.5], [-35.5, Y, -73.5], [-18.6, Y, -73.5], [-18.6, Y, -58.5]],
    speed: 1.15,
    pauses: [2.5, 2.8, 2.4, 2.2],
    startOffset: 11.0,
    coatColor: 0x4e425e,
    trouserColor: 0x1e2028,
    skinColor: 0xd6a686,
    hairColor: 0x3a2a20,
    heightScale: 0.98,
  },
  // 5: East outer corridor visitor carrying a Blood-Ring balloon
  {
    path: [[9.8, Y, -24.0], [9.8, Y, -73.0], [8.2, Y, -73.0], [8.2, Y, -24.0]],
    speed: 1.05,
    pauses: [2.0, 2.6, 1.6, 2.2],
    startOffset: 22.0,
    coatColor: 0x864c42,
    trouserColor: 0x22262e,
    skinColor: 0xdfb89a,
    hairColor: 0x8a6d48,
    heightScale: 0.92,
  },
  // 6: West outer corridor visitor
  {
    path: [[-36.5, Y, -22.0], [-36.5, Y, -54.0], [-35.0, Y, -54.0], [-35.0, Y, -22.0]],
    speed: 1.10,
    pauses: [2.0, 2.4, 1.6, 2.2],
    startOffset: 17.0,
    coatColor: 0x36585e,
    trouserColor: 0x20242c,
    skinColor: 0xb68262,
    hairColor: 0x1f1b18,
    heightScale: 1.01,
  },
  // 7: Mid-terrace promenade visitor
  {
    path: [[-13.0, Y, -32.0], [-13.0, Y, -71.0], [-15.2, Y, -71.0], [-15.2, Y, -32.0]],
    speed: 1.16,
    pauses: [2.4, 2.8, 1.8, 2.2],
    startOffset: 29.0,
    coatColor: 0x565a62,
    trouserColor: 0x22252b,
    skinColor: 0xd9b092,
    hairColor: 0x423228,
    heightScale: 0.97,
  },
];

const OBSERVERS: readonly ObserverSpec[] = [
  // Belvedere Overlook docent (beside podium, clear of [-13, Y, -22.5] camera)
  { pos: [-10.2, Y, -21.2], yaw: Math.PI * 0.92, coatColor: 0x28384a, trouserColor: 0x1a1e24, skinColor: 0xd8aa8c, hairColor: 0x2a2018, heightScale: 1.02 },
  // Skymourn plaza observer (west of visitorSpot [-13, Y, -75.4])
  { pos: [-16.6, Y, -75.8], yaw: Math.PI * 0.88, coatColor: 0x62423a, trouserColor: 0x202228, skinColor: 0xb48060, hairColor: 0x191615, heightScale: 0.95 },
  // Arrival Arch greeter (just north-east of arrival gate)
  { pos: [-34.2, Y, -12.6], yaw: -Math.PI * 0.32, coatColor: 0x3a4d42, trouserColor: 0x1e2226, skinColor: 0xe0bca2, hairColor: 0x523928, heightScale: 0.99 },
];

export interface MenagerieAtmosphereHandle {
  update(elapsed: number, reducedMotion: boolean): void;
}

export function buildMenagerieAtmosphere(
  parent: THREE.Group,
  scope: ResourceScope,
  mats: {
    bronze: THREE.MeshStandardMaterial;
    brass: THREE.MeshStandardMaterial;
    darkSteel: THREE.MeshStandardMaterial;
  },
): MenagerieAtmosphereHandle {
  const atmoGroup = new THREE.Group();
  atmoGroup.name = 'menagerie-atmosphere';
  parent.add(atmoGroup);

  // 1. Batched Blood-Ring Planet Balloons (5 InstancedMeshes total)
  const bCount = ANCHORED_BALLOONS.length;
  const planetTex = createPlanetBalloonTexture(scope);
  const planetMat = scope.track(new THREE.MeshStandardMaterial({
    map: planetTex,
    roughness: 0.42,
    metalness: 0.12,
  }));
  const ringMat = scope.track(new THREE.MeshStandardMaterial({
    color: 0xe0162e,
    emissive: 0xc40e24,
    emissiveIntensity: 1.35,
    roughness: 0.22,
    metalness: 0.32,
    side: THREE.DoubleSide,
  }));

  const sphereInst = new THREE.InstancedMesh(scope.track(new THREE.SphereGeometry(1, 16, 12)), planetMat, bCount);
  const ringInst = new THREE.InstancedMesh(scope.track(new THREE.TorusGeometry(1.82, 0.17, 8, 28)), ringMat, bCount);
  const knotInst = new THREE.InstancedMesh(scope.track(new THREE.CylinderGeometry(0.16, 0.26, 0.28, 8)), mats.brass, bCount);
  const tetherInst = new THREE.InstancedMesh(scope.track(new THREE.CylinderGeometry(0.012, 0.012, 1, 6)), mats.darkSteel, bCount);
  const cleatInst = new THREE.InstancedMesh(scope.track(new THREE.CylinderGeometry(0.14, 0.18, 0.12, 10)), mats.bronze, bCount);

  sphereInst.name = 'menagerie-planet-balloons';
  ringInst.name = 'menagerie-planet-blood-rings';
  const color = new THREE.Color();
  for (let i = 0; i < bCount; i++) {
    color.setHex(ANCHORED_BALLOONS[i].planetColor);
    sphereInst.setColorAt(i, color);
  }
  if (sphereInst.instanceColor) sphereInst.instanceColor.needsUpdate = true;
  atmoGroup.add(sphereInst, ringInst, knotInst, tetherInst, cleatInst);

  // 2. Batched Populated Menagerie NPCs (7 InstancedMeshes total)
  const totalNpcs = WALKERS.length + OBSERVERS.length;
  const npcMat = scope.track(new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.06 }));

  const torsoInst = new THREE.InstancedMesh(scope.track(new THREE.BoxGeometry(0.42, 0.62, 0.24)), npcMat, totalNpcs);
  const headInst = new THREE.InstancedMesh(scope.track(new THREE.SphereGeometry(0.145, 10, 8)), npcMat, totalNpcs);
  const hairInst = new THREE.InstancedMesh(scope.track(new THREE.SphereGeometry(0.156, 10, 8)), npcMat, totalNpcs);
  const armLInst = new THREE.InstancedMesh(scope.track(new THREE.BoxGeometry(0.12, 0.52, 0.12)), npcMat, totalNpcs);
  const armRInst = new THREE.InstancedMesh(scope.track(new THREE.BoxGeometry(0.12, 0.52, 0.12)), npcMat, totalNpcs);
  const legLInst = new THREE.InstancedMesh(scope.track(new THREE.BoxGeometry(0.15, 0.74, 0.16)), npcMat, totalNpcs);
  const legRInst = new THREE.InstancedMesh(scope.track(new THREE.BoxGeometry(0.15, 0.74, 0.16)), npcMat, totalNpcs);

  torsoInst.name = 'menagerie-npc-torsos';
  torsoInst.castShadow = true;
  legLInst.castShadow = true;
  legRInst.castShadow = true;

  for (let i = 0; i < totalNpcs; i++) {
    const spec = i < WALKERS.length ? WALKERS[i] : OBSERVERS[i - WALKERS.length];
    torsoInst.setColorAt(i, color.setHex(spec.coatColor));
    armLInst.setColorAt(i, color.setHex(spec.coatColor));
    armRInst.setColorAt(i, color.setHex(spec.coatColor));
    headInst.setColorAt(i, color.setHex(spec.skinColor));
    hairInst.setColorAt(i, color.setHex(spec.hairColor));
    legLInst.setColorAt(i, color.setHex(spec.trouserColor));
    legRInst.setColorAt(i, color.setHex(spec.trouserColor));
  }
  for (const inst of [torsoInst, headInst, hairInst, armLInst, armRInst, legLInst, legRInst]) {
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    atmoGroup.add(inst);
  }

  const dummy = new THREE.Object3D();
  const walkerPoses = WALKERS.map((w) => walkerPoseAt(w.path, w.speed, w.pauses, w.startOffset));

  const sync = (elapsed: number, reducedMotion: boolean) => {
    const animT = reducedMotion ? 0 : elapsed;

    // Update NPCs first so held balloons can read walker positions
    for (let i = 0; i < totalNpcs; i++) {
      const isWalker = i < WALKERS.length;
      const spec = isWalker ? WALKERS[i] : OBSERVERS[i - WALKERS.length];
      let px: number;
      let py: number;
      let pz: number;
      let yaw: number;
      let moving = false;

      if (isWalker) {
        const w = WALKERS[i];
        const pose = walkerPoseAt(w.path, w.speed, w.pauses, w.startOffset + animT);
        walkerPoses[i] = pose;
        px = pose.x;
        py = pose.y;
        pz = pose.z;
        yaw = pose.yaw;
        moving = pose.moving && !reducedMotion;
      } else {
        const obs = OBSERVERS[i - WALKERS.length];
        px = obs.pos[0];
        py = obs.pos[1];
        pz = obs.pos[2];
        yaw = obs.yaw;
      }

      const h = spec.heightScale;
      const stridePhase = animT * 4.8 + i * 1.3;
      const swing = moving ? Math.sin(stridePhase) * 0.42 : 0;
      const bob = moving ? Math.abs(Math.cos(stridePhase)) * 0.03 : 0;
      const sinY = Math.sin(yaw);
      const cosY = Math.cos(yaw);

      // Torso
      dummy.position.set(px, py + (1.05 + bob) * h, pz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      torsoInst.setMatrixAt(i, dummy.matrix);

      // Head + Hair
      dummy.position.set(px, py + (1.51 + bob) * h, pz);
      dummy.rotation.set(0, yaw + (moving ? 0 : Math.sin(animT * 0.6 + i) * 0.14), 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      headInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px - sinY * 0.02 * h, py + (1.55 + bob) * h, pz - cosY * 0.02 * h);
      dummy.scale.set(h * 1.02, h * 0.92, h * 1.04);
      dummy.updateMatrix();
      hairInst.setMatrixAt(i, dummy.matrix);

      // Arms (right arm holds balloon upward if assigned)
      const holdingBalloon = i === 0 || i === 2 || i === 5;
      dummy.position.set(px - cosY * 0.28 * h, py + (1.06 + bob) * h, pz + sinY * 0.28 * h);
      dummy.rotation.set(swing * 0.75, yaw, 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      armLInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + cosY * 0.28 * h, py + (holdingBalloon ? 1.18 + bob : 1.06 + bob) * h, pz - sinY * 0.28 * h);
      dummy.rotation.set(holdingBalloon ? -0.95 : -swing * 0.75, yaw, 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      armRInst.setMatrixAt(i, dummy.matrix);

      // Legs
      dummy.position.set(px - cosY * 0.11 * h, py + 0.37 * h, pz + sinY * 0.11 * h);
      dummy.rotation.set(-swing, yaw, 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      legLInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + cosY * 0.11 * h, py + 0.37 * h, pz - sinY * 0.11 * h);
      dummy.rotation.set(swing, yaw, 0);
      dummy.scale.set(h, h, h);
      dummy.updateMatrix();
      legRInst.setMatrixAt(i, dummy.matrix);
    }

    for (const inst of [torsoInst, headInst, hairInst, armLInst, armRInst, legLInst, legRInst]) {
      inst.instanceMatrix.needsUpdate = true;
    }

    // Update Blood-Ring Planet Balloons
    for (let i = 0; i < bCount; i++) {
      const b = ANCHORED_BALLOONS[i];
      let anchorX = b.basePos[0];
      let anchorY = b.basePos[1];
      let anchorZ = b.basePos[2];

      if (b.heldByWalkerIndex !== undefined) {
        const pose = walkerPoses[b.heldByWalkerIndex];
        const h = WALKERS[b.heldByWalkerIndex].heightScale;
        const cosY = Math.cos(pose.yaw);
        const sinY = Math.sin(pose.yaw);
        anchorX = pose.x + cosY * 0.28 * h + sinY * 0.24 * h;
        anchorY = pose.y + 1.15 * h;
        anchorZ = pose.z - sinY * 0.28 * h + cosY * 0.24 * h;
      }

      // Buoyant multi-harmonic helium float + lazy figure-8 drift + trailing lag on carried balloons
      const swayX = Math.sin(animT * 0.95 + b.phase) * 0.14 + Math.cos(animT * 0.47 + b.phase * 1.7) * 0.06;
      const swayZ = Math.cos(animT * 0.82 + b.phase * 1.3) * 0.14 + Math.sin(animT * 0.41 + b.phase) * 0.06;
      const bobY = Math.sin(animT * 1.35 + b.phase) * 0.13 + Math.sin(animT * 2.6 + b.phase * 0.7) * 0.035;
      const lagX = b.heldByWalkerIndex !== undefined ? -Math.sin(walkerPoses[b.heldByWalkerIndex].yaw) * 0.18 : 0;
      const lagZ = b.heldByWalkerIndex !== undefined ? -Math.cos(walkerPoses[b.heldByWalkerIndex].yaw) * 0.18 : 0;
      const bx = anchorX + swayX + lagX;
      const by = anchorY + b.tetherLen + bobY;
      const bz = anchorZ + swayZ + lagZ;

      // Planet sphere with gentle buoyant pitch/roll
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(swayZ * 0.32, animT * 0.35 + b.phase, -swayX * 0.32);
      dummy.scale.setScalar(b.radius);
      dummy.updateMatrix();
      sphereInst.setMatrixAt(i, dummy.matrix);

      // Enlarged Crimson Blood Ring orbiting the planet balloon
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(Math.PI * 0.5 + b.tiltX + swayZ * 0.35, animT * 0.4 + b.phase, b.tiltZ - swayX * 0.35);
      dummy.scale.setScalar(b.radius);
      dummy.updateMatrix();
      ringInst.setMatrixAt(i, dummy.matrix);

      // Brass neck knot
      const knotX = bx;
      const knotY = by - b.radius * 1.05;
      const knotZ = bz;
      dummy.position.set(knotX, knotY, knotZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(b.radius);
      dummy.updateMatrix();
      knotInst.setMatrixAt(i, dummy.matrix);

      // Taut tether cord aligned from anchor to balloon knot
      const dxT = knotX - anchorX;
      const dyT = knotY - anchorY;
      const dzT = knotZ - anchorZ;
      const distT = Math.max(0.2, Math.hypot(dxT, dyT, dzT));
      dummy.position.set((anchorX + knotX) * 0.5, (anchorY + knotY) * 0.5, (anchorZ + knotZ) * 0.5);
      dummy.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        new THREE.Vector3(dxT / distT, dyT / distT, dzT / distT),
      );
      dummy.scale.set(1, distT, 1);
      dummy.updateMatrix();
      tetherInst.setMatrixAt(i, dummy.matrix);

      // Deck stanchion cleat (hidden beneath walker's hand if held)
      dummy.position.set(anchorX, anchorY + 0.06, anchorZ);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(b.heldByWalkerIndex !== undefined ? 0.001 : 1.0);
      dummy.updateMatrix();
      cleatInst.setMatrixAt(i, dummy.matrix);
    }

    for (const inst of [sphereInst, ringInst, knotInst, tetherInst, cleatInst]) {
      inst.instanceMatrix.needsUpdate = true;
    }
  };

  sync(0, true);

  return {
    update(elapsed, reducedMotion) {
      sync(elapsed, reducedMotion);
    },
  };
}
