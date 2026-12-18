import * as THREE from 'three';
import type { ResourceScope } from '../../../assets/ResourceScope';

export type NaturePocketBiome =
  | 'lagoon'
  | 'fern'
  | 'greenhouse'
  | 'skyborne'
  | 'raindrop'
  | 'lighthouse'
  | 'wild-island';

interface OrbitAgent {
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly rx: number;
  readonly rz: number;
  readonly bob: number;
  readonly speed: number;
  readonly phase: number;
  readonly scale: number;
}

interface SwayBlade {
  readonly x: number;
  readonly y: number;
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

/**
 * Shared, lightweight instanced wildlife kit for nature-themed pocket worlds:
 * - W01 ('lagoon'): schooling reef fish, swaying kelp/eelgrass, sea stars
 * - W02 ('fern'): gliding woodland birds + fluttering butterflies/dragonflies
 * - W05 ('greenhouse'): conservatory butterflies + pollinator bees
 * - W06 ('skyborne'): soaring sky gulls + drifting meadow butterflies
 * - W08 ('raindrop'): shimmering aquatic minnows + luminous plankton motes
 * - L01 ('lighthouse'): banking sea gulls + coastal schooling fish below
 * - W10 ('wild-island'): wild-island birds + butterflies + woodland pollinators
 */
export class NaturePocketWildlife {
  readonly group = new THREE.Group();
  private readonly dummy = new THREE.Object3D();
  private readonly fishMesh: THREE.InstancedMesh | null = null;
  private readonly fishAgents: OrbitAgent[] = [];
  private readonly birdMesh: THREE.InstancedMesh | null = null;
  private readonly birdAgents: OrbitAgent[] = [];
  private readonly flutterMesh: THREE.InstancedMesh | null = null;
  private readonly flutterAgents: OrbitAgent[] = [];
  private readonly kelpMesh: THREE.InstancedMesh | null = null;
  private readonly kelpBlades: SwayBlade[] = [];
  private elapsed = 0;

  constructor(
    private readonly scope: ResourceScope,
    readonly biome: NaturePocketBiome,
    anchor: readonly [number, number, number],
  ) {
    this.group.name = `pocket-wildlife-${biome}`;
    const [ax, ay, az] = anchor;

    // 1. Aquatic schooling fish (lagoon, raindrop, lighthouse)
    if (biome === 'lagoon' || biome === 'raindrop' || biome === 'lighthouse') {
      const count = biome === 'lagoon' ? 28 : biome === 'raindrop' ? 18 : 14;
      const fishGeo = this.scope.track(new THREE.ConeGeometry(0.11, 0.42, 5));
      fishGeo.rotateX(Math.PI / 2);
      const fishColor = biome === 'raindrop' ? 0x9ef0ff : biome === 'lagoon' ? 0xb5e6f5 : 0x9bc4d9;
      const fishMat = this.scope.track(new THREE.MeshStandardMaterial({
        color: fishColor,
        roughness: 0.3,
        metalness: 0.45,
        emissive: biome === 'raindrop' ? 0x3ba8c4 : 0x2f687d,
        emissiveIntensity: 0.45,
      }));
      this.fishMesh = this.scope.track(new THREE.InstancedMesh(fishGeo, fishMat, count));
      this.fishMesh.name = `pocket-fish-${biome}`;
      this.fishMesh.frustumCulled = false;
      this.fishMesh.raycast = () => {};

      const baseY = biome === 'lighthouse' ? ay - 6.5 : ay + 1.2;
      for (let i = 0; i < count; i++) {
        const ring = i % 2;
        this.fishAgents.push({
          cx: ax + (ring === 0 ? 0 : 4.5),
          cy: baseY + (seed01(i * 11 + 1) - 0.3) * 2.4,
          cz: az - (biome === 'lagoon' ? 7 + ring * 8 : biome === 'raindrop' ? 4 : 12),
          rx: (biome === 'lighthouse' ? 14 : 6.5) + seed01(i * 7 + 2) * 3.5,
          rz: (biome === 'lighthouse' ? 11 : 4.5) + seed01(i * 9 + 3) * 3.0,
          bob: 0.16 + seed01(i * 13 + 4) * 0.14,
          speed: 0.48 + seed01(i * 17 + 5) * 0.32,
          phase: seed01(i * 19 + 6) * Math.PI * 2,
          scale: biome === 'raindrop' ? 0.78 : 1.0 + seed01(i * 23 + 7) * 0.35,
        });
      }
      this.group.add(this.fishMesh);
    }

    // 2. Swaying underwater kelp/eelgrass + sea stars (lagoon)
    if (biome === 'lagoon') {
      const kelpCount = 48;
      const bladeGeo = this.scope.track(new THREE.PlaneGeometry(0.18, 1.35, 1, 3));
      bladeGeo.translate(0, 0.675, 0);
      const bladeMat = this.scope.track(new THREE.MeshStandardMaterial({
        color: 0x3b8c5c,
        roughness: 0.78,
        emissive: 0x17452b,
        emissiveIntensity: 0.35,
        side: THREE.DoubleSide,
      }));
      this.kelpMesh = this.scope.track(new THREE.InstancedMesh(bladeGeo, bladeMat, kelpCount));
      this.kelpMesh.name = 'pocket-kelp-lagoon';
      this.kelpMesh.frustumCulled = false;
      this.kelpMesh.raycast = () => {};
      for (let i = 0; i < kelpCount; i++) {
        const angle = seed01(i * 13 + 3) * Math.PI * 2;
        const rad = 4.5 + seed01(i * 17 + 9) * 14.0;
        this.kelpBlades.push({
          x: ax + Math.cos(angle) * rad,
          y: ay - 2.4,
          z: az - 6 + Math.sin(angle) * rad,
          yaw: seed01(i * 7 + 1) * Math.PI * 2,
          sx: 0.8 + seed01(i * 23 + 4) * 0.6,
          sy: 0.75 + seed01(i * 29 + 5) * 0.7,
          phase: seed01(i * 31 + 8) * Math.PI * 2,
        });
      }
      this.group.add(this.kelpMesh);
    }

    // 3. Soaring/gliding birds (fern, skyborne, lighthouse, wild-island)
    if (biome === 'fern' || biome === 'skyborne' || biome === 'lighthouse' || biome === 'wild-island') {
      const count = biome === 'fern' ? 4 : 5;
      const birdGeo = this.scope.track(new THREE.BoxGeometry(1.1, 0.06, 0.32));
      const birdMat = this.scope.track(new THREE.MeshStandardMaterial({
        color: biome === 'lighthouse' ? 0xf2f6fa : biome === 'fern' ? 0x9ec7b0 : 0xeef2f7,
        roughness: 0.65,
        emissive: biome === 'lighthouse' ? 0x455b73 : 0x2f4b3e,
        emissiveIntensity: 0.4,
      }));
      this.birdMesh = this.scope.track(new THREE.InstancedMesh(birdGeo, birdMat, count));
      this.birdMesh.name = `pocket-birds-${biome}`;
      this.birdMesh.frustumCulled = false;
      this.birdMesh.raycast = () => {};

      for (let i = 0; i < count; i++) {
        this.birdAgents.push({
          cx: ax + (i - 1.5) * 3.5,
          cy: ay + 7.5 + (i % 3) * 2.4,
          cz: az - 10 + (i % 2) * 6,
          rx: 12 + seed01(i * 11 + 3) * 7,
          rz: 10 + seed01(i * 19 + 5) * 6,
          bob: 0.65,
          speed: 0.24 + seed01(i * 23 + 7) * 0.12,
          phase: i * 1.45,
          scale: 0.9 + seed01(i * 29 + 2) * 0.35,
        });
      }
      this.group.add(this.birdMesh);
    }

    // 4. Fluttering butterflies, bees, or luminous motes (fern, greenhouse, skyborne, raindrop, wild-island)
    if (
      biome === 'fern'
      || biome === 'greenhouse'
      || biome === 'skyborne'
      || biome === 'raindrop'
      || biome === 'wild-island'
    ) {
      const count = 14;
      const flutterGeo = this.scope.track(new THREE.PlaneGeometry(0.28, 0.22));
      const flutterColor = biome === 'greenhouse'
        ? 0xf7cf5c
        : biome === 'raindrop'
          ? 0x9ff6ff
          : biome === 'fern'
            ? 0x8be8a4
            : 0xf4c868;
      const flutterMat = this.scope.track(new THREE.MeshBasicMaterial({
        color: flutterColor,
        side: THREE.DoubleSide,
        transparent: biome === 'raindrop',
        opacity: biome === 'raindrop' ? 0.85 : 1.0,
      }));
      this.flutterMesh = this.scope.track(new THREE.InstancedMesh(flutterGeo, flutterMat, count));
      this.flutterMesh.name = `pocket-pollinators-${biome}`;
      this.flutterMesh.frustumCulled = false;
      this.flutterMesh.raycast = () => {};

      for (let i = 0; i < count; i++) {
        this.flutterAgents.push({
          cx: ax + (seed01(i * 13 + 1) - 0.5) * 14,
          cy: ay + 0.9 + seed01(i * 17 + 2) * 2.2,
          cz: az - 4 + (seed01(i * 19 + 3) - 0.5) * 14,
          rx: 1.4 + seed01(i * 23 + 4) * 2.4,
          rz: 1.4 + seed01(i * 29 + 5) * 2.4,
          bob: 0.32,
          speed: 0.85 + seed01(i * 31 + 6) * 0.65,
          phase: seed01(i * 37 + 7) * Math.PI * 2,
          scale: 0.85 + seed01(i * 41 + 8) * 0.45,
        });
      }
      this.group.add(this.flutterMesh);
    }

    this.applyTransforms(0);
  }

  private applyTransforms(time: number): void {
    if (this.fishMesh) {
      for (let i = 0; i < this.fishAgents.length; i++) {
        const a = this.fishAgents[i];
        const ang = time * a.speed + a.phase;
        const x = a.cx + Math.cos(ang) * a.rx;
        const z = a.cz + Math.sin(ang) * a.rz;
        const y = a.cy + Math.sin(ang * 2.1) * a.bob;
        const dx = -Math.sin(ang) * a.rx;
        const dz = Math.cos(ang) * a.rz;
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, Math.atan2(dx, dz), 0);
        this.dummy.scale.setScalar(a.scale);
        this.dummy.updateMatrix();
        this.fishMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.fishMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.kelpMesh) {
      for (let i = 0; i < this.kelpBlades.length; i++) {
        const b = this.kelpBlades[i];
        const sway = Math.sin(time * 0.95 + b.phase) * 0.16;
        this.dummy.position.set(b.x, b.y, b.z);
        this.dummy.rotation.set(sway, b.yaw, sway * 0.6);
        this.dummy.scale.set(b.sx, b.sy, 1);
        this.dummy.updateMatrix();
        this.kelpMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.kelpMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.birdMesh) {
      for (let i = 0; i < this.birdAgents.length; i++) {
        const a = this.birdAgents[i];
        const ang = time * a.speed + a.phase;
        const x = a.cx + Math.cos(ang) * a.rx;
        const z = a.cz + Math.sin(ang) * a.rz;
        const y = a.cy + Math.sin(ang * 1.6) * a.bob;
        const dx = -Math.sin(ang) * a.rx;
        const dz = Math.cos(ang) * a.rz;
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0, Math.atan2(dx, dz), Math.sin(ang * 2.2) * 0.18);
        this.dummy.scale.setScalar(a.scale);
        this.dummy.updateMatrix();
        this.birdMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.birdMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.flutterMesh) {
      for (let i = 0; i < this.flutterAgents.length; i++) {
        const a = this.flutterAgents[i];
        const ang = time * a.speed + a.phase;
        const x = a.cx + Math.cos(ang) * a.rx;
        const z = a.cz + Math.sin(ang * 1.25) * a.rz;
        const y = a.cy + Math.sin(time * 3.8 + a.phase) * a.bob;
        this.dummy.position.set(x, y, z);
        this.dummy.rotation.set(0.35 + Math.sin(time * 14 + a.phase) * 0.55, ang, 0);
        this.dummy.scale.setScalar(a.scale);
        this.dummy.updateMatrix();
        this.flutterMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.flutterMesh.instanceMatrix.needsUpdate = true;
    }
  }

  update(dt: number, reducedMotion = false): void {
    if (reducedMotion) return;
    this.elapsed = (this.elapsed + Math.max(0, Math.min(dt, 0.1))) % 4096;
    this.applyTransforms(this.elapsed);
  }
}
