import * as THREE from 'three';
import type { AssetManager } from '../../assets/AssetManager';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { QualityTier } from '../../render/QualityTiers';
import { GROUND_Y } from '../layout';
import { LAGOON_OUTLINE, lagoonWaterClearance } from './IslandSiteLayout';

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
    }
  });
  return wrapper;
}

function buildFallbackFish(scope: ResourceScope, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(scope.track(new THREE.SphereGeometry(0.055, 8, 6)), material);
  body.scale.set(0.65, 0.85, 2.4);
  const tail = new THREE.Mesh(scope.track(new THREE.ConeGeometry(0.048, 0.1, 4)), material);
  tail.rotation.x = Math.PI / 2;
  tail.position.z = -0.15;
  group.add(body, tail);
  group.traverse((o) => { o.raycast = () => {}; });
  return group;
}

function buildFallbackCrab(scope: ResourceScope, material: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(scope.track(new THREE.CylinderGeometry(0.14, 0.16, 0.08, 8)), material);
  shell.scale.set(1.2, 1, 0.9);
  shell.position.y = 0.05;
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
  private readonly fishStandInMat: THREE.MeshStandardMaterial;
  private readonly crabStandInMat: THREE.MeshStandardMaterial;
  private readonly crabPatrolPoints: readonly (readonly [number, number])[];
  private quality: QualityTier;
  private elapsed = 0;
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
      color: 0xaabcc6, roughness: 0.35, metalness: 0.45,
    }));
    this.crabStandInMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x7c412f, roughness: 0.78, metalness: 0.05,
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
      color: 0x2f5a3f, roughness: 0.86, metalness: 0.02, side: THREE.DoubleSide,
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
      const y = WATER_SURFACE_Y - (0.24 + seed01(i * 17 + 4) * 0.28);
      const cx = (i % 2 === 0 ? -1.4 : 1.4) + (seed01(i * 13 + 1) - 0.5) * 1.4;
      const cz = 182 + (i % 5) * 6.5;
      g.position.set(cx, y, cz);
      g.add(buildFallbackFish(this.scope, this.fishStandInMat));
      pierShoalGroup.add(g);
      this.pierFish.push({
        group: g,
        cx,
        cz,
        rx: 1.5 + seed01(i * 7 + 2) * 1.1,
        rz: 2.2 + seed01(i * 9 + 3) * 1.4,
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

    this.applyQualityCounts();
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
        this.pierFish.forEach((f, i) => swap(f, 0.26 + (i % 3) * 0.03));
        this.lagoonFish.forEach((f, i) => swap(f, 0.28 + (i % 3) * 0.03));
      }
    } catch { /* keep stand-in fallback */ }

    try {
      const crabGltf = await assets.load('aquatic-crab', this.scope);
      if (!this.disposed && crabGltf?.object) {
        this.crabGroup.clear();
        this.crabGroup.add(cloneNormalizedModel(crabGltf.object, 0.36));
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
          const star = cloneNormalizedModel(starGltf.object!, 0.26);
          star.position.set(sx, sy, sz);
          star.rotation.set(0.08, i * 1.7, 0.05);
          this.seastarGroup.add(star);
        });
      }
    } catch { /* optional detail */ }
  }

  private applyQualityCounts(): void {
    this.eelgrass.count = this.quality === 'low' ? 48 : this.quality === 'medium' ? 84 : 120;
    this.eelgrass.instanceMatrix.needsUpdate = true;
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
    this.eelgrass.computeBoundingSphere();
  }

  setQuality(tier: QualityTier): void {
    this.quality = tier;
    this.applyQualityCounts();
  }

  update(dt: number, reducedMotion: boolean, eye?: readonly [number, number, number]): void {
    if (!this.modelsRequested && this.assets && eye && dt > 0) {
      const nearPier = eye[2] > 165 && Math.abs(eye[0]) < 45;
      const nearLagoon = Math.hypot(eye[0] - 88, eye[2] - 4) < 85;
      if (nearPier || nearLagoon) {
        this.modelsRequested = true;
        void this.loadModels(this.assets);
      }
    }
    if (!reducedMotion) {
      this.elapsed = (this.elapsed + Math.min(dt, 0.1)) % 4096;
      this.applyEelgrassTransforms(this.elapsed);
    }
    const t = this.elapsed;
    const moveFish = (agent: FishAgent) => {
      if (!agent.group.visible) return;
      const a = t * agent.speed + agent.phase;
      const x = agent.cx + Math.cos(a) * agent.rx;
      const z = agent.cz + Math.sin(a) * agent.rz;
      const dx = -Math.sin(a) * agent.rx;
      const dz = Math.cos(a) * agent.rz;
      agent.group.position.set(x, agent.y + Math.sin(a * 2.1) * 0.04, z);
      agent.group.rotation.y = Math.atan2(dx, dz) + agent.yawOffset;
    };
    this.pierFish.forEach(moveFish);
    this.lagoonFish.forEach(moveFish);

    // Slow sideways crab patrol back and forth along the sand-rock edge
    const u = (Math.sin(t * 0.18) + 1) * 0.5 * (this.crabPatrolPoints.length - 1);
    const idx = Math.min(this.crabPatrolPoints.length - 2, Math.floor(u));
    const frac = u - idx;
    const [ax, az] = this.crabPatrolPoints[idx];
    const [bx, bz] = this.crabPatrolPoints[idx + 1];
    this.crabGroup.position.set(ax + (bx - ax) * frac, GROUND_Y - 1.54, az + (bz - az) * frac);
    this.crabGroup.rotation.y = Math.atan2(bx - ax, bz - az) + Math.PI * 0.5;
  }

  /** Diagnostic snapshot for unit tests verifying depth and habitat bounds. */
  getBoundsSnapshot(): {
    readonly maxEelgrassTipY: number;
    readonly crabPosition: readonly [number, number, number];
    readonly fishMaxY: number;
    readonly lagoonFishAllInside: boolean;
  } {
    let maxEelgrassTipY = -Infinity;
    for (let i = 0; i < this.eelgrass.count; i++) {
      const b = this.eelgrassBlades[i];
      if (b) maxEelgrassTipY = Math.max(maxEelgrassTipY, LAGOON_BED_Y + 0.62 * b.sy);
    }
    let fishMaxY = -Infinity;
    for (const f of this.pierFish) if (f.group.visible) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    for (const f of this.lagoonFish) if (f.group.visible) fishMaxY = Math.max(fishMaxY, f.group.position.y);
    const lagoonFishAllInside = this.lagoonFish.every(
      (f) => lagoonWaterClearance(f.group.position.x, f.group.position.z) > 0,
    );
    return {
      maxEelgrassTipY,
      crabPosition: [this.crabGroup.position.x, this.crabGroup.position.y, this.crabGroup.position.z],
      fishMaxY,
      lagoonFishAllInside,
    };
  }

  dispose(): void {
    this.disposed = true;
  }
}
