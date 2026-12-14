import * as THREE from 'three';
import type { SpecimenBounds, SpecimenLifecycleState } from './types';

/** Deterministic 32-bit PRNG (Mulberry32) for reproducible specimen tests. */
export function createSeededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface BehaviorMachineConfig {
  readonly responseDuration: number;
  readonly refusalDuration: number;
  readonly recoveryDuration: number;
  readonly cooldownSeconds: number;
  readonly baseRefusalChance: number;
}

/**
 * Bounded state machine shared by Menagerie specimens. Enforces stimulus
 * cooldowns, valid autonomous refusal, timed recovery, and zero per-frame
 * allocations.
 */
export class SpecimenBehaviorMachine {
  state: SpecimenLifecycleState = 'autonomous';
  stateElapsed = 0;
  cooldownRemaining = 0;
  proximityDistance = 12;
  private rng: () => number;
  private seed: number;

  constructor(private readonly config: BehaviorMachineConfig, seed = 20261213) {
    this.seed = seed;
    this.rng = createSeededRng(seed);
  }

  setSeed(seed: number): void {
    this.seed = seed;
    this.rng = createSeededRng(seed);
  }

  reset(): void {
    this.state = 'autonomous';
    this.stateElapsed = 0;
    this.cooldownRemaining = 0;
    this.rng = createSeededRng(this.seed);
  }

  setProximity(distance: number): void {
    this.proximityDistance = distance;
    if (this.state === 'autonomous' && distance < 5.5) {
      this.state = 'acknowledging';
      this.stateElapsed = 0;
    } else if (this.state === 'acknowledging' && distance >= 7.0) {
      this.state = 'autonomous';
      this.stateElapsed = 0;
    }
  }

  requestStimulus(forceRefusal = false): 'responded' | 'refused' | 'ignored' {
    if (this.cooldownRemaining > 0) {
      return 'ignored';
    }
    this.cooldownRemaining = this.config.cooldownSeconds;
    const roll = this.rng();
    if (forceRefusal || roll < this.config.baseRefusalChance) {
      this.state = 'refusing';
      this.stateElapsed = 0;
      return 'refused';
    }
    this.state = 'responding';
    this.stateElapsed = 0;
    return 'responded';
  }

  step(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    this.stateElapsed += safeDt;
    if (this.cooldownRemaining > 0) {
      this.cooldownRemaining = Math.max(0, this.cooldownRemaining - safeDt);
    }
    if (this.state === 'responding' && this.stateElapsed >= this.config.responseDuration) {
      this.state = 'recovering';
      this.stateElapsed = 0;
    } else if (this.state === 'refusing' && this.stateElapsed >= this.config.refusalDuration) {
      this.state = 'recovering';
      this.stateElapsed = 0;
    } else if (this.state === 'recovering' && this.stateElapsed >= this.config.recoveryDuration) {
      this.state = this.proximityDistance < 5.5 ? 'acknowledging' : 'autonomous';
      this.stateElapsed = 0;
    }
  }
}

const _box = new THREE.Box3();
const _min = new THREE.Vector3();
const _max = new THREE.Vector3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();

export function measureObjectBounds(root: THREE.Object3D): SpecimenBounds {
  root.updateWorldMatrix(true, true);
  _box.setFromObject(root);
  if (_box.isEmpty()) {
    return {
      min: [0, 0, 0],
      max: [0, 0, 0],
      size: [0, 0, 0],
      center: [0, 0, 0],
    };
  }
  _min.copy(_box.min);
  _max.copy(_box.max);
  _box.getSize(_size);
  _box.getCenter(_center);
  const r = (n: number) => Math.round(n * 1000) / 1000;
  return {
    min: [r(_min.x), r(_min.y), r(_min.z)],
    max: [r(_max.x), r(_max.y), r(_max.z)],
    size: [r(_size.x), r(_size.y), r(_size.z)],
    center: [r(_center.x), r(_center.y), r(_center.z)],
  };
}

export function countObjectResources(root: THREE.Object3D): {
  triangles: number;
  meshes: number;
  materials: number;
  textures: number;
} {
  let triangles = 0;
  let meshes = 0;
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    meshes++;
    const count = (mesh as THREE.InstancedMesh).isInstancedMesh
      ? (mesh as THREE.InstancedMesh).count
      : 1;
    const geom = mesh.geometry;
    if (geom) {
      if (geom.index) triangles += (geom.index.count / 3) * count;
      else if (geom.attributes.position) triangles += (geom.attributes.position.count / 3) * count;
    }
    const matList = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of matList) {
      if (!m) continue;
      materials.add(m);
      for (const v of Object.values(m as unknown as Record<string, unknown>)) {
        if (v && typeof v === 'object' && (v as THREE.Texture).isTexture) {
          textures.add(v as THREE.Texture);
        }
      }
    }
  });
  return {
    triangles: Math.round(triangles),
    meshes,
    materials: materials.size,
    textures: textures.size,
  };
}
