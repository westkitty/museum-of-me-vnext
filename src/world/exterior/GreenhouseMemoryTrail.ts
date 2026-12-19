import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import type { Vec3 } from '../layout';
import { ROOF_WAYPOINTS } from './rooftopLayout';

const TRAIL_NAME = 'forge-w05-greenhouse-memory-trail';
const SEED_COUNT = 16;
const MOTE_COUNT = 6;
const LOOP_SECONDS = 12;
const SAMPLES_PER_SECOND = 20;
const VISIBILITY_RADIUS_SQ = 20 * 20;
const NO_PICK = () => {};

const door = ROOF_WAYPOINTS.greenhouseDoor;
const flowerApproach = ROOF_WAYPOINTS.greenhouseFlowerApproach;

/**
 * A low, off-centre decorative edge of the existing walk. Neither the door
 * threshold nor the flower's collar receives geometry. The trail starts 0.9 m
 * inside the door and ends 1.1 m before the flower approach, on the same deck.
 */
export function sampleGreenhouseMemoryTrail(progress: number): Vec3 {
  const u = Number.isFinite(progress) ? Math.max(0, Math.min(progress, 1)) : 0;
  return [
    door[0] + (flowerApproach[0] - door[0]) * u + 0.74 + 0.26 * Math.sin(Math.PI * u),
    door[1],
    door[2] - 0.90 + ((flowerApproach[2] + 1.10) - (door[2] - 0.90)) * u,
  ];
}

/** Cosmetic rooftop effect. The established W05 bloom parent owns visibility. */
export class GreenhouseMemoryTrail {
  readonly root = new THREE.Group();
  private readonly flecks: THREE.InstancedMesh;
  private readonly pollen: THREE.InstancedMesh;
  private readonly scratch = new THREE.Object3D();
  private elapsed = 0;
  private lastSample = -1;

  constructor(scope: ResourceScope) {
    this.root.name = TRAIL_NAME;
    this.flecks = scope.track(new THREE.InstancedMesh(
      scope.track(new THREE.CircleGeometry(1, 6)),
      scope.track(new THREE.MeshBasicMaterial({ color: 0xffffff })),
      SEED_COUNT,
    ));
    this.flecks.name = 'greenhouse-memory-still-seed-flecks';
    this.flecks.raycast = NO_PICK;
    const gold = new THREE.Color(0xdcbf72);
    const soft = new THREE.Color(0xb68743);
    for (let i = 0; i < SEED_COUNT; i++) {
      const u = Math.floor(i / 2) / (SEED_COUNT / 2 - 1);
      const [x, y, z] = sampleGreenhouseMemoryTrail(u);
      const isEcho = i % 2 === 1;
      this.scratch.position.set(x + (isEcho ? 0.17 : 0), y + 0.045, z + (isEcho ? -0.12 : 0));
      this.scratch.rotation.set(-Math.PI / 2, 0, i * 0.37);
      this.scratch.scale.set(isEcho ? 0.052 : 0.086, isEcho ? 0.10 : 0.18, 1);
      this.scratch.updateMatrix();
      this.flecks.setMatrixAt(i, this.scratch.matrix);
      this.flecks.setColorAt(i, isEcho ? soft : gold);
    }
    this.flecks.instanceMatrix.needsUpdate = true;
    this.flecks.computeBoundingSphere();
    this.root.add(this.flecks);

    this.pollen = scope.track(new THREE.InstancedMesh(
      scope.track(new THREE.OctahedronGeometry(1, 0)),
      scope.track(new THREE.MeshBasicMaterial({ color: 0xead391 })),
      MOTE_COUNT,
    ));
    this.pollen.name = 'greenhouse-memory-drifting-pollen';
    this.pollen.visible = false;
    this.pollen.raycast = NO_PICK;
    this.pollen.frustumCulled = false; // Eye-distance gate below bounds this moving mesh.
    this.pollen.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.root.add(this.pollen);
  }

  update(dt: number, eye: Vec3, reducedMotion: boolean, bloomVisible: boolean): void {
    const dx = eye[0] - door[0];
    const dz = eye[2] - (door[2] + flowerApproach[2]) / 2;
    const nearRoof = Math.abs(eye[1] - door[1]) <= 4 && dx * dx + dz * dz <= VISIBILITY_RADIUS_SQ;
    const animate = bloomVisible && nearRoof && !reducedMotion;
    this.pollen.visible = animate;
    if (!animate) return; // The same still flecks remain; dormant motes do no work.

    if (Number.isFinite(dt) && dt > 0) this.elapsed = (this.elapsed + Math.min(dt, 0.1)) % LOOP_SECONDS;
    const step = Math.floor(this.elapsed * SAMPLES_PER_SECOND);
    if (this.lastSample === step) return;
    this.lastSample = step;
    const phase = step / (LOOP_SECONDS * SAMPLES_PER_SECOND);
    for (let i = 0; i < MOTE_COUNT; i++) {
      const u = (phase + i / MOTE_COUNT) % 1;
      const [x, y, z] = sampleGreenhouseMemoryTrail(1 - u);
      // Both endpoints shrink to zero, so the wrap is not a jump or bright flash.
      const envelope = Math.sin(Math.PI * u) ** 2;
      this.scratch.position.set(x + 0.14 * Math.sin(Math.PI * 2 * u), y + 0.36 + 0.28 * envelope, z);
      this.scratch.rotation.set(0, 0, 0);
      this.scratch.scale.setScalar(0.056 * envelope);
      this.scratch.updateMatrix();
      this.pollen.setMatrixAt(i, this.scratch.matrix);
    }
    this.pollen.instanceMatrix.needsUpdate = true;
  }
}
