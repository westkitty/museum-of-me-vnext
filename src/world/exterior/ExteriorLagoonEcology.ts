import * as THREE from 'three';
import type { AssetManager } from '../../assets/AssetManager';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { QualityTier } from '../../render/QualityTiers';
import { GROUND_Y } from '../layout';
import { LAGOON_OUTLINE, lagoonWaterClearance } from './IslandSiteLayout';
import type { SquirtleReview } from './SquirtleReview';

const WATER_SURFACE_Y = GROUND_Y - 0.95;
const LAGOON_BED_Y = GROUND_Y - 1.68;

interface FishAgent {
  readonly group: THREE.Group;
  readonly cx: number;
  readonly cz: number;
  readonly rx: number;
  readonly rz: number;
  readonly y: number;
  readonly speed: number;
  readonly phase: number;
  readonly yawOffset: number;
}

interface EelgrassBlade {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly sx: number;
  readonly sy: number;
  readonly phase: number;
}

function seed01(n: number): number {
  const v = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function cloneNormalizedModel(source: THREE.Object3D, targetLength: number): THREE.Group {
  const clone = source.clone(true);
  clone.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(clone);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
  const scale = targetLength / maxDim;
  clone.scale.setScalar(scale);
  clone.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
  const wrapper = new THREE.Group();
  wrapper.add(clone);
  wrapper.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.raycast = () => {};
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      for (const mat of mats) {
        const std = mat as THREE.MeshStandardMaterial;
        if (std && std.emissive && std.emissiveIntensity === 0) {
          std.emissive.setHex(0x2a4e5e);
          std.emissiveIntensity = 0.34;
        }
      }
    }
  });
  return wrapper;
}

function buildFallbackFish(scope: ResourceScope, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.085, 8, 6)), material);
  body.scale.set(0.65, 0.85, 2.4);
  const tail = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.072, 0.15, 4)), material);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -0.22;
  group.add(body, tail);
  group.traverse((o) => { o.raycast = () => {}; });
  return group;
}

function buildFallbackCrab(scope: ResourceScope, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.19, 0.22, 0.11, 8)), material);
  shell.scale.set(1.2, 1, 0.9);
  shell.position.y = 0.06;
  group.add(shell);
  group.traverse((o) => { o.raycast = () => {}; });
  return group;
}

/**
 * Pacific Northwest temperate inlet ecology for the exterior lagoon and under-pier water:
 * 1) A silver forage fish shoal turning under the south pier + cruising the lagoon shallows
 * 2) Instanced eelgrass ribbons swaying gently in sheltered shallows
 * 3) One shore crab patrolling the submerged sand-rock edge
 * 4) Fixed mussel clusters and occasional sea stars on the submerged basin slope
 */
export class ExteriorLagoonEcology {
  readonly group = new THREE.Group();
  private readonly eelgrass: THREE.InstancedMesh;
  private readonly eelgrassBlades: EelgrassBlade[] = [];
  private readonly eelgrassDummy = new THREE.Object3D();
  private readonly pierFish: FishAgent[] = [];
  private readonly lagoonFish: FishAgent[] = [];
  private readonly crabGroup = new THREE.Group();
  private readonly musselGroup = new THREE.Group();
  private readonly seastarGroup = new THREE.Group();
  private readonly tidepoolGroup = new THREE.Group();
  private readonly anemoneGroup = new THREE.Group();
  private readonly hermitCrabGroup = new THREE.Group();
  private readonly flatfishGroup = new THREE.Group();
  private readonly sealGroup = new THREE.Group();
  private readonly sealWakeRing: THREE.Mesh;
  private readonly sealWakeMat: THREE.MeshBasicMaterial;
  // Pass 3 (doubled encounters: 7 -> 14)
  private readonly eelgrassEdgeFish: FishAgent[] = [];
  private readonly chinookPair: FishAgent[] = [];
  private readonly shrimpInstanced: THREE.InstancedMesh;
  private readonly shrimpDummy = new THREE.Object3D();
  private readonly creviceFishGroup = new THREE.Group();
  private readonly stillMinnows: THREE.InstancedMesh;
  private readonly minnowDummy = new THREE.Object3D();
  private readonly pierPilingGroup = new THREE.Group();
  private readonly tidepoolSculpinGroup = new THREE.Group();
  private reviewSlot: SquirtleReview | null = null;
  private readonly fishStandInMat: THREE.MeshStandardMaterial;
  private readonly crabStandInMat: THREE.MeshStandardMaterial;
  private readonly crabPatrolPoints: readonly (readonly [number, number])[];
  private quality: QualityTier;
  private elapsed = 0;
  private eelgrassAccum = 0;
  private eelgrassInitialApplied = false;
  private disposed = false;
  private modelsRequested = false;
  private readonly assets?: Pick<AssetManager, 'load'>;

  constructor(
    private readonly scope: ResourceScope,
    tier: QualityTier,
    assets?: Pick<AssetManager, 'load'>,
  ) {
    this.quality = tier;
    this.assets = assets;
    this.group.name = 'exterior-lagoon-ecology';

    this.fishStandInMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0xc2dce8, roughness: 0.3, metalness: 0.4, emissive: 0x3b6e82, emissiveIntensity: 0.42,
    }));
    this.crabStandInMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0xa3543c, roughness: 0.72, metalness: 0.05, emissive: 0x522618, emissiveIntensity: 0.32,
    }));

    // 1. Sheltered shallows eelgrass (1 instanced draw call, strictly below water surface)
    const maxBlades = 120;
    const bladeGeo = this.scope.track(new THREE.PlaneGeometry(0.11, 0.62, 1, 3));
    bladeGeo.translate(0, 0.31, 0);
    const pos = bladeGeo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = y / 0.62;
      pos.setX(i, pos.getX(i) * (1 - 0.65 * t));
      pos.setZ(i, Math.sin(t * Math.PI) * 0.05);
    }
    bladeGeo.computeVertexNormals();
    const bladeMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x3b7852, roughness: 0.82, metalness: 0.02, emissive: 0x1a422b, emissiveIntensity: 0.28, side: THREE.DoubleSide,
    }));
    this.eelgrass = this.scope.track(new THREE.InstancedMesh(bladeGeo, bladeMat, maxBlades));
    this.eelgrass.name = 'lagoon-eelgrass-beds';
    this.eelgrass.castShadow = false;
    this.eelgrass.receiveShadow = false;
    this.eelgrass.raycast = () => {};

    const minX = Math.min(...LAGOON_OUTLINE.map(([x]) => x));
    const maxX = Math.max(...LAGOON_OUTLINE.map(([x]) => x));
    const minZ = Math.min(...LAGOON_OUTLINE.map(([, z]) => z));
    const maxZ = Math.max(...LAGOON_OUTLINE.map(([, z]) => z));

    for (let attempt = 0; attempt < 3000 && this.eelgrassBlades.length < maxBlades; attempt++) {
      const x = minX + seed01(attempt * 17 + 3) * (maxX - minX);
      const z = minZ + seed01(attempt * 29 + 7) * (maxZ - minZ);
      const clr = lagoonWaterClearance(x, z);
      if (clr < 1.3 || clr > 5.8) continue;
      this.eelgrassBlades.push({
        x,
        z,
        yaw: seed01(attempt * 11 + 5) * Math.PI * 2,
        sx: 0.8 + seed01(attempt * 7 + 13) * 0.5,
        sy: 0.65 + seed01(attempt * 19 + 23) * 0.4, // max height ~0.65 m -> tip at -1.03 < -0.95
        phase: seed01(attempt * 31 + 17) * Math.PI * 2,
      });
    }
    this.group.add(this.eelgrass);
    this.applyEelgrassTransforms(0);

    // 2. Under-pier silver fish shoal (10) + east lagoon shallows (8)
    const pierShoalGroup = new THREE.Group();
    pierShoalGroup.name = 'pier-fish-shoal';
    for (let i = 0; i < 10; i++) {
      const g = new THREE.Group();
      const besidePier = i < 4;
      const y = WATER_SURFACE_Y - (besidePier ? 0.16 + (i % 2) * 0.08 : 0.22 + seed01(i * 17 + 4) * 0.22);
      const cx = besidePier
        ? (i % 2 === 0 ? -6.8 : 6.8)
        : (i % 2 === 0 ? -1.4 : 1.4) + (seed01(i * 13 + 1) - 0.5) * 1.4;
      const cz = besidePier ? 190 + i * 5.2 : 182 + (i % 5) * 6.5;
      g.position.set(cx, y, cz);
      g.add(buildFallbackFish(this.scope, this.fishStandInMat));
      pierShoalGroup.add(g);
      this.pierFish.push({
        group: g,
        cx,
        cz,
        rx: besidePier ? 1.4 : 1.5 + seed01(i * 7 + 2) * 1.1,
        rz: besidePier ? 2.8 : 2.2 + seed01(i * 9 + 3) * 1.4,
        y,
        speed: 0.52 + seed01(i * 23 + 5) * 0.25,
        phase: seed01(i * 31 + 6) * Math.PI * 2,
        yawOffset: 0,
      });
    }
    this.group.add(pierShoalGroup);

    const lagoonShoalGroup = new THREE.Group();
    lagoonShoalGroup.name = 'lagoon-silver-fish';
    const lagoonCenters: readonly (readonly [number, number])[] = [
      [74, 24], [84, 34], [96, 28], [104, 14], [76, -18], [94, -26], [108, -8], [86, 8],
    ];
    for (let i = 0; i < lagoonCenters.length; i++) {
      const [cx, cz] = lagoonCenters[i];
      const g = new THREE.Group();
      const y = WATER_SURFACE_Y - (0.26 + seed01(i * 19 + 13) * 0.26);
      g.position.set(cx, y, cz);
      g.add(buildFallbackFish(this.scope, this.fishStandInMat));
      lagoonShoalGroup.add(g);
      this.lagoonFish.push({
        group: g,
        cx,
        cz,
        rx: 2.2 + seed01(i * 11 + 9) * 1.4,
        rz: 2.0 + seed01(i * 15 + 11) * 1.2,
        y,
        speed: 0.36 + seed01(i * 21 + 15) * 0.18,
        phase: seed01(i * 27 + 17) * Math.PI * 2,
        yawOffset: 0,
      });
    }
    this.group.add(lagoonShoalGroup);

    // 3. One shore crab moving slowly along the submerged sand-rock edge
    this.crabGroup.name = 'lagoon-shore-crab';
    this.crabGroup.add(buildFallbackCrab(this.scope, this.crabStandInMat));
    this.crabPatrolPoints = [
      [66.2, 2.5], [68.4, 8.0], [70.0, 14.5], [73.5, 22.0],
    ];
    this.crabGroup.position.set(this.crabPatrolPoints[0][0], GROUND_Y - 1.54, this.crabPatrolPoints[0][1]);
    this.group.add(this.crabGroup);

    // 4. Fixed mussel clusters & occasional sea stars along submerged basin edge
    this.musselGroup.name = 'lagoon-mussel-clusters';
    this.seastarGroup.name = 'lagoon-sea-stars';
    this.group.add(this.musselGroup, this.seastarGroup);

    // 5. Tidepool rocky pocket (coastal-tidepool-garden at [135, 34, -0.65] & [138, 37, -0.76])
    this.tidepoolGroup.name = 'tidepool-life';
    this.anemoneGroup.name = 'tidepool-anemones';
    const anemoneFallbackMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x3f7b6e, roughness: 0.72, metalness: 0.04,
    }));
    for (const [ax, ay, az] of [[134.4, -0.78, 33.6], [135.2, -0.79, 34.4], [137.8, -0.89, 37.3]] as const) {
      const a = new THREE.Group();
      const crown = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.11, 0.07, 0.14, 7)), anemoneFallbackMat);
      crown.position.y = 0.07;
      crown.raycast = () => {};
      a.add(crown);
      a.position.set(ax, ay, az);
      this.anemoneGroup.add(a);
    }
    this.tidepoolGroup.add(this.anemoneGroup);

    // 2 original-silhouette purple sea urchins
    const urchinMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x4c2e56, roughness: 0.85, flatShading: true,
    }));
    const urchinGeo = this.scope.track(new THREE.IcosahedronGeometry(0.11, 0));
    for (const [ux, uy, uz] of [[135.7, -0.77, 33.9], [138.4, -0.88, 36.6]] as const) {
      const urchin = new THREE.Mesh(urchinGeo, urchinMat);
      urchin.position.set(ux, uy, uz);
      urchin.raycast = () => {};
      this.tidepoolGroup.add(urchin);
    }

    // 1 hermit crab emerging briefly from cover in the tidepool pocket
    this.hermitCrabGroup.name = 'tidepool-hermit-crab';
    const shellMat = this.scope.track(new THREE.MeshStandardMaterial({ color: 0x8d7b66, roughness: 0.86 }));
    const hermitShell = new THREE.Mesh(this.scope.track(new THREE.ConeGeometry(0.08, 0.17, 7)), shellMat);
    hermitShell.rotation.x = -Math.PI * 0.35;
    hermitShell.position.set(0, 0.06, -0.02);
    const hermitBody = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.045, 6, 5)), this.crabStandInMat);
    hermitBody.position.set(0, 0.03, 0.05);
    hermitShell.raycast = () => {};
    hermitBody.raycast = () => {};
    this.hermitCrabGroup.add(hermitShell, hermitBody);
    this.hermitCrabGroup.position.set(134.1, -0.78, 34.8);
    this.tidepoolGroup.add(this.hermitCrabGroup);
    this.group.add(this.tidepoolGroup);

    // 6. Camouflaged sandy-bottom flatfish (resting ~82% of cycle, then short low swim)
    this.flatfishGroup.name = 'lagoon-flatfish';
    const flatfishMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x8f8862, roughness: 0.84, metalness: 0.04, emissive: 0x3b3826, emissiveIntensity: 0.3,
    }));
    const flatBody = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.16, 0.14, 0.03, 8)), flatfishMat);
    flatBody.scale.set(0.85, 1, 1.55);
    const flatTail = new THREE.Mesh(this.scope.track(new THREE.ConeGeometry(0.08, 0.11, 3)), flatfishMat);
    flatTail.rotation.x = Math.PI / 2;
    flatTail.scale.set(1, 0.3, 1);
    flatTail.position.z = -0.24;
    flatBody.raycast = () => {};
    flatTail.raycast = () => {};
    this.flatfishGroup.add(flatBody, flatTail);
    this.flatfishGroup.position.set(82, GROUND_Y - 1.64, 18);
    this.group.add(this.flatfishGroup);

    // 7. Occasional harbor seal surfacing beyond the south pier with wake ring
    this.sealGroup.name = 'outer-water-seal';
    const sealMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x65717a, roughness: 0.45, metalness: 0.1, emissive: 0x263440, emissiveIntensity: 0.32,
    }));
    const sealHead = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.26, 10, 8)), sealMat);
    sealHead.scale.set(0.95, 1.15, 1.35);
    sealHead.position.y = 0.22;
    sealHead.raycast = () => {};
    this.sealGroup.add(sealHead);
    this.sealGroup.position.set(14, GROUND_Y - 1.4, 236);
    this.sealWakeMat = this.scope.track(new THREE.MeshBasicMaterial({
      color: 0x9fd8ec, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.sealWakeRing = new THREE.Mesh(this.scope.track(new THREE.RingGeometry(0.55, 0.72, 24)), this.sealWakeMat);
    this.sealWakeRing.name = 'seal-wake-ring';
    this.sealWakeRing.rotation.x = -Math.PI / 2;
    this.sealWakeRing.position.set(14, GROUND_Y - 0.52, 236);
    this.sealWakeRing.raycast = () => {};
    this.group.add(this.sealGroup, this.sealWakeRing);

    // 8. Second shoal moving along the northern eelgrass margin (burst-and-hold)
    const eelgrassShoalGroup = new THREE.Group();
    eelgrassShoalGroup.name = 'eelgrass-edge-shoal';
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const y = WATER_SURFACE_Y - (0.28 + (i % 3) * 0.08);
      const cx = 92 + (i - 2.5) * 2.2;
      const cz = -28 + (i % 2) * 3.0;
      g.position.set(cx, y, cz);
      g.add(buildFallbackFish(this.scope, this.fishStandInMat));
      eelgrassShoalGroup.add(g);
      this.eelgrassEdgeFish.push({
        group: g,
        cx,
        cz,
        rx: 2.8,
        rz: 1.2,
        y,
        speed: 0.45 + (i % 3) * 0.1,
        phase: i * 0.9,
        yawOffset: 0,
      });
    }
    this.group.add(eelgrassShoalGroup);

    // 9. Tiny translucent stone shrimp retreating under submerged pebbles
    const shrimpMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0xe3dac6, roughness: 0.5, transparent: true, opacity: 0.88, emissive: 0x5c5546, emissiveIntensity: 0.38,
    }));
    const shrimpGeo = this.scope.track(new THREE.CylinderGeometry(0.028, 0.018, 0.14, 5));
    shrimpGeo.rotateX(Math.PI / 2);
    this.shrimpInstanced = this.scope.track(new THREE.InstancedMesh(shrimpGeo, shrimpMat, 5));
    this.shrimpInstanced.name = 'lagoon-stone-shrimp';
    this.shrimpInstanced.raycast = () => {};
    const shelterStone = new THREE.Mesh(
      this.scope.track(new THREE.DodecahedronGeometry(0.45, 0)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x3b484f, roughness: 0.92, flatShading: true })),
    );
    shelterStone.scale.set(1.3, 0.45, 1.1);
    shelterStone.position.set(66.5, LAGOON_BED_Y + 0.08, 28);
    shelterStone.raycast = () => {};
    this.group.add(this.shrimpInstanced, shelterStone);

    // 10. Bottom crevice fish peeking out and retreating into shaded rock overhang
    this.creviceFishGroup.name = 'lagoon-crevice-fish';
    const creviceMat = this.scope.track(new THREE.MeshStandardMaterial({ color: 0x4b4a3e, roughness: 0.85 }));
    const creviceBody = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.1, 7, 6)), creviceMat);
    creviceBody.scale.set(0.8, 0.7, 1.9);
    creviceBody.raycast = () => {};
    const overhang = new THREE.Mesh(
      this.scope.track(new THREE.BoxGeometry(0.95, 0.35, 0.75)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x344248, roughness: 0.95 })),
    );
    overhang.position.set(115.6, LAGOON_BED_Y + 0.28, -6);
    overhang.raycast = () => {};
    this.creviceFishGroup.add(creviceBody);
    this.creviceFishGroup.position.set(115.2, LAGOON_BED_Y + 0.12, -6);
    this.group.add(this.creviceFishGroup, overhang);

    // 11. Separate still, shallow viewing patch in north-west lagoon cove ([68, -24])
    const stillPatchGroup = new THREE.Group();
    stillPatchGroup.name = 'lagoon-still-viewing-patch';
    const sandShelf = new THREE.Mesh(
      this.scope.track(new THREE.CircleGeometry(2.6, 16)),
      this.scope.track(new THREE.MeshStandardMaterial({ color: 0x676e66, roughness: 0.92 })),
    );
    sandShelf.rotation.x = -Math.PI / 2;
    sandShelf.position.set(68, GROUND_Y - 1.32, -24);
    sandShelf.raycast = () => {};
    const minnowGeo = this.scope.track(new THREE.ConeGeometry(0.04, 0.19, 4));
    minnowGeo.rotateX(Math.PI / 2);
    this.stillMinnows = this.scope.track(new THREE.InstancedMesh(minnowGeo, this.fishStandInMat, 3));
    this.stillMinnows.raycast = () => {};
    stillPatchGroup.add(sandShelf, this.stillMinnows);
    this.group.add(stillPatchGroup);

    // 12. Pier piling life (mussels + sea star on east piling [4.7, -1.18, 192])
    this.pierPilingGroup.name = 'pier-piling-life';
    this.group.add(this.pierPilingGroup);

    // 13. Juvenile Chinook pair cruising north lagoon pocket
    const chinookGroup = new THREE.Group();
    chinookGroup.name = 'lagoon-chinook-pair';
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      g.position.set(94 + i * 1.4, WATER_SURFACE_Y - 0.52, -36);
      g.add(buildFallbackFish(this.scope, this.fishStandInMat));
      chinookGroup.add(g);
      this.chinookPair.push({
        group: g,
        cx: 94,
        cz: -36,
        rx: 4.2,
        rz: 2.6,
        y: WATER_SURFACE_Y - 0.52,
        speed: 0.26,
        phase: i * 0.45,
        yawOffset: 0,
      });
    }
    this.group.add(chinookGroup);

    // 14. Tidepool lower-basin sculpin ([134, 39, -0.88])
    this.tidepoolSculpinGroup.name = 'tidepool-lower-basin-sculpin';
    const sculpinBody = new THREE.Mesh(this.scope.track(new THREE.SphereGeometry(0.055, 6, 5)), creviceMat);
    sculpinBody.scale.set(0.8, 0.6, 2.0);
    sculpinBody.raycast = () => {};
    this.tidepoolSculpinGroup.add(sculpinBody);
    this.tidepoolSculpinGroup.position.set(134, -0.98, 39);
    this.group.add(this.tidepoolSculpinGroup);

    this.applyQualityCounts();
    if (import.meta.env.VITE_LOCAL_REVIEW_SQUIRTLE === '1') {
      void import('./SquirtleReview').then(({ isLoopbackReviewHost, SquirtleReview: ReviewClass }) => {
        if (this.disposed || !isLoopbackReviewHost()) return;
        const review = new ReviewClass(this.scope);
        this.reviewSlot = review;
        this.group.add(review.group);
      });
    }
    this.update(0, true);
  }

  private async loadModels(assets: Pick<AssetManager, 'load'>): Promise<void> {
    try {
      const fishGltf = await assets.load('aquatic-fish-silver', this.scope);
      if (!this.disposed && fishGltf?.object) {
        const swap = (agent: FishAgent, scale: number) => {
          agent.group.clear();
          const model = cloneNormalizedModel(fishGltf.object!, scale);
          agent.group.add(model);
        };
        this.pierFish.forEach((f, i) => swap(f, 0.42 + (i % 3) * 0.04));
        this.lagoonFish.forEach((f, i) => swap(f, 0.44 + (i % 3) * 0.04));
        this.eelgrassEdgeFish.forEach((f, i) => swap(f, 0.40 + (i % 2) * 0.04));
        this.chinookPair.forEach((f) => swap(f, 0.58));
      }
    } catch { /* keep stand-in fallback */ }

    try {
      const crabGltf = await assets.load('aquatic-crab', this.scope);
      if (!this.disposed && crabGltf?.object) {
        this.crabGroup.clear();
        this.crabGroup.add(cloneNormalizedModel(crabGltf.object, 0.52));
      }
    } catch { /* keep stand-in fallback */ }

    try {
      const musselGltf = await assets.load('aquatic-mussel', this.scope);
      if (!this.disposed && musselGltf?.object) {
        const sites: readonly (readonly [number, number, number])[] = [
          [64.8, GROUND_Y - 1.48, 6.2],
          [71.5, GROUND_Y - 1.5, 29.0],
          [66.0, GROUND_Y - 1.48, -19.5],
        ];
        for (const [sx, sy, sz] of sites) {
          for (let k = 0; k < 3; k++) {
            const m = cloneNormalizedModel(musselGltf.object, 0.17);
            m.position.set(sx + (k - 1) * 0.14, sy, sz + (k % 2) * 0.12);
            // Tilt upright/nested so shells read as clustered mussels rather than open mouths.
            m.rotation.set(0.55 + k * 0.2, k * 2.1, 0.2);
            this.musselGroup.add(m);
          }
        }
        // Also cluster mussels onto the south pier east piling at [4.7, -1.18, 192]
        for (let k = 0; k < 4; k++) {
          const pm = cloneNormalizedModel(musselGltf.object, 0.16);
          pm.position.set(4.7 + Math.cos(k * 1.5) * 0.64, -1.18 - k * 0.06, 192 + Math.sin(k * 1.5) * 0.64);
          pm.rotation.set(0.6, k * 1.5, 0.2);
          this.pierPilingGroup.add(pm);
        }
      }
    } catch { /* optional detail */ }

    try {
      const starGltf = await assets.load('aquatic-seastar', this.scope);
      if (!this.disposed && starGltf?.object) {
        const sites: readonly (readonly [number, number, number])[] = [
          [67.2, GROUND_Y - 1.56, 12.0],
          [88.0, GROUND_Y - 1.58, 39.5],
          [73.0, GROUND_Y - 1.56, -34.0],
        ];
        sites.forEach(([sx, sy, sz], i) => {
          const star = cloneNormalizedModel(starGltf.object!, 0.42);
          star.position.set(sx, sy, sz);
          star.rotation.set(0.08, i * 1.7, 0.05);
          this.seastarGroup.add(star);
        });
        const pilingStar = cloneNormalizedModel(starGltf.object, 0.22);
        pilingStar.position.set(4.7 - 0.66, -1.24, 192);
        pilingStar.rotation.set(Math.PI / 2, 0, Math.PI / 2);
        this.pierPilingGroup.add(pilingStar);
      }
    } catch { /* optional detail */ }

    try {
      const anemoneGltf = await assets.load('aquatic-anemone', this.scope);
      if (!this.disposed && anemoneGltf?.object) {
        const children = [...this.anemoneGroup.children];
        children.forEach((slot) => {
          slot.clear();
          slot.add(cloneNormalizedModel(anemoneGltf.object!, 0.28));
        });
      }
    } catch { /* keep stand-in fallback */ }

    try {
      const sealGltf = await assets.load('aquatic-seal', this.scope);
      if (!this.disposed && sealGltf?.object) {
        this.sealGroup.clear();
        this.sealGroup.add(cloneNormalizedModel(sealGltf.object, 1.35));
      }
    } catch { /* keep stand-in fallback */ }
  }

  private applyQualityCounts(): void {
    this.eelgrass.count = this.quality === 'low' ? 48 : this.quality === 'medium' ? 84 : 120;
    this.eelgrass.instanceMatrix.needsUpdate = true;
    this.eelgrass.computeBoundingSphere();
    const activePier = this.quality === 'low' ? 5 : this.quality === 'medium' ? 8 : 10;
    const activeLagoon = this.quality === 'low' ? 4 : this.quality === 'medium' ? 6 : 8;
    this.pierFish.forEach((f, i) => { f.group.visible = i < activePier; });
    this.lagoonFish.forEach((f, i) => { f.group.visible = i < activeLagoon; });
  }

  private applyEelgrassTransforms(time: number): void {
    const count = this.eelgrass.count;
    for (let i = 0; i < count; i++) {
      const b = this.eelgrassBlades[i];
      if (!b) break;
      const sway = time === 0 ? 0 : Math.sin(time * 0.85 + b.phase) * 0.14;
      this.eelgrassDummy.position.set(b.x, LAGOON_BED_Y, b.z);
      this.eelgrassDummy.rotation.set(sway, b.yaw, sway * 0.6);
      this.eelgrassDummy.scale.set(b.sx, b.sy, 1);
      this.eelgrassDummy.updateMatrix();
      this.eelgrass.setMatrixAt(i, this.eelgrassDummy.matrix);
    }
    this.eelgrass.instanceMatrix.needsUpdate = true;
  }

  private moveFish(agent: FishAgent, t: number): void {
    if (!agent.group.visible) return;
    const a = t * agent.speed + agent.phase;
    const x = agent.cx + Math.cos(a) * agent.rx;
    const z = agent.cz + Math.sin(a) * agent.rz;
    const dx = -Math.sin(a) * agent.rx;
    const dz = Math.cos(a) * agent.rz;
    agent.group.position.set(x, agent.y + Math.sin(a * 2.1) * 0.04, z);
    agent.group.rotation.y = Math.atan2(dx, dz) + agent.yawOffset;
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    this.applyQualityCounts();
  }

  update(dt: number, reducedMotion: boolean, eye?: readonly [number, number, number]): void {
    const nearPier = !eye || (eye[2] > 140 && Math.abs(eye[0]) < 70);
    const nearLagoon = !eye || Math.hypot(eye[0] - 88, eye[2] - 4) < 105;
    if (!this.modelsRequested && this.assets && eye && dt > 0 && (nearPier || nearLagoon)) {
      if ((eye[2] > 165 && Math.abs(eye[0]) < 45) || Math.hypot(eye[0] - 88, eye[2] - 4) < 85) {
        this.modelsRequested = true;
        void this.loadModels(this.assets);
      }
    }
    if (!reducedMotion) {
      this.elapsed = (this.elapsed + Math.min(dt, 0.1)) % 4096;
      if (nearLagoon) {
        this.eelgrassAccum += dt;
        if (!this.eelgrassInitialApplied || dt === 0 || this.eelgrassAccum >= 1 / 30) {
          this.eelgrassInitialApplied = true;
          this.eelgrassAccum = 0;
          this.applyEelgrassTransforms(this.elapsed);
        }
      }
      this.reviewSlot?.update(dt, eye);
    }
    const t = this.elapsed;
    if (nearPier) {
      for (let i = 0; i < this.pierFish.length; i++) this.moveFish(this.pierFish[i], t);
    }
    if (nearLagoon) {
      for (let i = 0; i < this.lagoonFish.length; i++) this.moveFish(this.lagoonFish[i], t);

      // Slow sideways crab patrol back and forth along the sand-rock edge
      const u = (Math.sin(t * 0.18) + 1) * 0.5 * (this.crabPatrolPoints.length - 1);
      const idx = Math.min(this.crabPatrolPoints.length - 2, Math.floor(u));
      const frac = u - idx;
      const [ax, az] = this.crabPatrolPoints[idx];
      const [bx, bz] = this.crabPatrolPoints[idx + 1];
      this.crabGroup.position.set(ax + (bx - ax) * frac, GROUND_Y - 1.54, az + (bz - az) * frac);
      this.crabGroup.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI * 0.5;

      // Tidepool hermit crab: emerges briefly from rock cover on a 19 s staggered cycle
      const hc = (t + 4.3) % 19;
      const hEmergence = hc < 4 ? Math.sin((hc / 4) * Math.PI) : 0;
      this.hermitCrabGroup.position.set(134.1 + hEmergence * 0.55, -0.78, 34.8 - hEmergence * 0.45);
      this.hermitCrabGroup.rotation.y = Math.atan2(0.55, -0.45);
    }

    // Subtle anemone pulse only when visitor is nearby (<= 40 m from tidepool)
    if (!eye || Math.hypot(eye[0] - 136, eye[2] - 36) < 40) {
      const pulse = 1 + Math.sin(t * 1.4) * 0.06;
      this.anemoneGroup.children.forEach((a, i) => {
        const p = 1 + Math.sin(t * 1.4 + i * 1.3) * 0.06;
        a.scale.set(p, pulse, p);
      });
    }

    if (nearLagoon) {
      // Camouflaged sandy-bottom flatfish: still ~82% of 23 s cycle, then short low swim
      const fc = (t + 7.1) % 23;
      const swimU = fc > 18.8 ? (fc - 18.8) / 4.2 : 0;
      const leg = Math.floor((t + 7.1) / 23) % 2;
      const fFromX = leg === 0 ? 82 : 84.4;
      const fToX = leg === 0 ? 84.4 : 82;
      const fFromZ = leg === 0 ? 18 : 19.2;
      const fToZ = leg === 0 ? 19.2 : 18;
      const easeSwim = swimU * swimU * (3 - 2 * swimU);
      this.flatfishGroup.position.set(
        fFromX + (fToX - fFromX) * easeSwim,
        GROUND_Y - 1.64 + Math.sin(swimU * Math.PI) * 0.08,
        fFromZ + (fToZ - fFromZ) * easeSwim,
      );
      this.flatfishGroup.rotation.y = Math.atan2(fToX - fFromX, fToZ - fFromZ);
    }

    if (nearPier) {
      // Outer-water harbor seal surfacing beyond the south pier on a rare 47 s staggered cycle
      const sc = (t + 11.7) % 47;
      const surfaced = sc < 6.5 ? Math.sin((sc / 6.5) * Math.PI) : 0;
      this.sealGroup.position.set(14, GROUND_Y - 1.35 + surfaced * 1.15, 236);
      this.sealGroup.rotation.y = Math.sin(t * 0.5) * 0.35 - Math.PI * 0.7;
      if (sc < 8.5) {
        const wakeU = sc / 8.5;
        this.sealWakeRing.visible = true;
        this.sealWakeRing.scale.setScalar(1 + wakeU * 2.6);
        this.sealWakeMat.opacity = (1 - wakeU) * 0.34;
      } else {
        this.sealWakeRing.visible = false;
        this.sealWakeMat.opacity = 0;
      }
    }

    // 8. Northern eelgrass-edge shoal (sleeps > 55 m away)
    if (!eye || Math.hypot(eye[0] - 96, eye[2] + 28) < 55) {
      this.eelgrassEdgeFish.forEach((f, i) => {
        const burst = Math.sin(t * 0.9 + i) > 0.2 ? t : Math.floor(t * 0.9 + i) / 0.9;
        const a = burst * f.speed + f.phase;
        const x = f.cx + Math.cos(a) * f.rx;
        const z = f.cz + Math.sin(a) * f.rz;
        f.group.position.set(x, f.y, z);
        f.group.rotation.y = Math.atan2(-Math.sin(a) * f.rx, Math.cos(a) * f.rz);
      });
    }

    // 9. Stone shrimp retreating under pebbles when visitor approaches (< 10 m) or on 13 s cycle
    if (!eye || Math.hypot(eye[0] - 66.5, eye[2] - 28) < 40) {
      const closeDist = eye ? Math.hypot(eye[0] - 66.5, eye[2] - 28) : 99;
      const cycle = (t + 2.1) % 13;
      const out = closeDist < 10 ? 0.08 : cycle < 8 ? 1 : 0.1;
      for (let i = 0; i < 5; i++) {
        const a = i * 1.25 + t * 0.3;
        const r = 0.22 + out * (0.42 + (i % 2) * 0.18);
        this.shrimpDummy.position.set(66.5 + Math.cos(a) * r, LAGOON_BED_Y + 0.04, 28 + Math.sin(a) * r);
        this.shrimpDummy.rotation.set(0, a + Math.PI * 0.5, 0);
        this.shrimpDummy.updateMatrix();
        this.shrimpInstanced.setMatrixAt(i, this.shrimpDummy.matrix);
      }
      this.shrimpInstanced.instanceMatrix.needsUpdate = true;
    }

    // 10. Crevice fish peering out and retreating into overhang on 21 s cycle
    if (!eye || Math.hypot(eye[0] - 115, eye[2] + 6) < 45) {
      const cc = (t + 5.0) % 21;
      const emerge = cc < 6.5 ? Math.sin((cc / 6.5) * Math.PI) : 0;
      this.creviceFishGroup.position.set(115.4 - emerge * 0.75, LAGOON_BED_Y + 0.12, -6 + emerge * 0.2);
      this.creviceFishGroup.rotation.y = -Math.PI * 0.5;
    }

    // 11. Still shallow viewing patch minnows ([68, -24])
    if (!eye || Math.hypot(eye[0] - 68, eye[2] + 24) < 40) {
      for (let i = 0; i < 3; i++) {
        const a = t * (0.65 + i * 0.12) + i * 2.1;
        this.minnowDummy.position.set(68 + Math.cos(a) * 0.9, GROUND_Y - 1.24, -24 + Math.sin(a) * 0.7);
        this.minnowDummy.rotation.set(0, Math.atan2(-Math.sin(a) * 0.9, Math.cos(a) * 0.7), 0);
        this.minnowDummy.updateMatrix();
        this.stillMinnows.setMatrixAt(i, this.minnowDummy.matrix);
      }
      this.stillMinnows.instanceMatrix.needsUpdate = true;
    }

    // 13. Juvenile Chinook pair cruising north lagoon pocket
    if (!eye || Math.hypot(eye[0] - 94, eye[2] + 36) < 55) {
      for (let i = 0; i < this.chinookPair.length; i++) this.moveFish(this.chinookPair[i], t);
    }

    // 14. Tidepool lower-basin sculpin
    if (!eye || Math.hypot(eye[0] - 134, eye[2] - 39) < 35) {
      const sculpinU = Math.sin(t * 0.75);
      this.tidepoolSculpinGroup.position.set(134 + sculpinU * 0.65, -0.98, 39 + Math.cos(t * 0.75) * 0.35);
      this.tidepoolSculpinGroup.rotation.y = Math.atan2(Math.cos(t * 0.75) * 0.65, -Math.sin(t * 0.75) * 0.35);
    }
  }

  /** Step internal clock for deterministic unit/browser verification of rare sightings. */
  advanceForVerification(seconds: number, eye?: readonly [number, number, number]): void {
    this.elapsed = (this.elapsed + seconds) % 4096;
    this.update(0, true, eye);
  }

  /** Diagnostic snapshot for unit tests verifying depth and habitat bounds. */
  getBoundsSnapshot(): {
    readonly maxEelgrassTipY: number;
    readonly crabPosition: readonly [number, number, number];
    readonly fishMaxY: number;
    readonly lagoonFishAllInside: boolean;
    readonly flatfishPosition: readonly [number, number, number];
    readonly hasTidepoolAndSeal: boolean;
    readonly sealSurfacedY: number;
    readonly encounterCount: number;
  } {
    let maxEelgrassTipY = -Infinity;
    for (let i = 0; i < this.eelgrass.count; i++) {
      const b = this.eelgrassBlades[i];
      if (b) maxEelgrassTipY = Math.max(maxEelgrassTipY, LAGOON_BED_Y + 0.62 * b.sy);
    }
    let fishMaxY = -Infinity;
    for (const f of this.pierFish) if (f.group.visible) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    for (const f of this.lagoonFish) if (f.group.visible) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    for (const f of this.eelgrassEdgeFish) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    for (const f of this.chinookPair) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    const lagoonFishAllInside = this.lagoonFish.every(
      (f) => lagoonWaterClearance(f.group.position.x, f.group.position.z) > 0,
    ) && this.chinookPair.every(
      (f) => lagoonWaterClearance(f.group.position.x, f.group.position.z) > 0,
    );
    const encounterNames = [
      'pier-fish-shoal', 'lagoon-silver-fish', 'lagoon-eelgrass-beds', 'lagoon-shore-crab',
      'lagoon-mussel-clusters', 'lagoon-sea-stars', 'tidepool-life', 'lagoon-flatfish',
      'outer-water-seal', 'eelgrass-edge-shoal', 'lagoon-stone-shrimp', 'lagoon-crevice-fish',
      'lagoon-still-viewing-patch', 'pier-piling-life', 'lagoon-chinook-pair', 'tidepool-lower-basin-sculpin',
    ];
    return {
      maxEelgrassTipY,
      crabPosition: [this.crabGroup.position.x, this.crabGroup.position.y, this.crabGroup.position.z],
      fishMaxY,
      lagoonFishAllInside,
      flatfishPosition: [this.flatfishGroup.position.x, this.flatfishGroup.position.y, this.flatfishGroup.position.z],
      hasTidepoolAndSeal: Boolean(
        this.group.getObjectByName('tidepool-life')
        && this.group.getObjectByName('lagoon-flatfish')
        && this.group.getObjectByName('outer-water-seal'),
      ),
      sealSurfacedY: this.sealGroup.position.y,
      encounterCount: encounterNames.filter((n) => Boolean(this.group.getObjectByName(n))).length,
    };
  }

  dispose(): void {
    this.disposed = true;
    this.reviewSlot?.dispose();
  }
}
