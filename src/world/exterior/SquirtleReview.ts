import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';

export const SQUIRTLE_REVIEW_ASSET_PATH = 'local-review/squirtle.glb';
/** Low wet basalt rock ~4.1 m east of the south arrival pier edge (x = 5.5), visible from the pier approach. */
export const SQUIRTLE_ROCK_POSITION: readonly [number, number, number] = [9.6, -0.68, 204.0];
export const SQUIRTLE_FACING_YAW = -Math.PI * 0.58;
export const SQUIRTLE_EXPECTED_HEIGHT_M = 0.55;

const SLEEP_DISTANCE_M = 55;
const ATTENTION_DISTANCE_M = 24;

const BONE_ROLES: Readonly<Record<string, string>> = {
  joint1: 'Head',
  joint3: 'LArm',
  joint13: 'RArm',
  joint23: 'Tail1',
  joint24: 'Tail2',
  joint25: 'Tail3',
};

interface TrackedBone {
  readonly node: THREE.Object3D;
  readonly restQ: THREE.Quaternion;
}

export interface SquirtleReviewOptions {
  readonly loadGltf?: (url: string) => Promise<THREE.Object3D>;
  readonly baseUrl?: string;
  readonly skipHostCheck?: boolean;
}

export function isLoopbackReviewHost(hostname?: string): boolean {
  const host = hostname ?? (typeof globalThis.location !== 'undefined' ? globalThis.location.hostname : '');
  return host === '127.0.0.1' || host === 'localhost' || host === '[::1]';
}

export function isSquirtleReviewEnabled(
  flag: string | undefined = import.meta.env.VITE_LOCAL_REVIEW_SQUIRTLE,
  hostname?: string,
): boolean {
  return flag === '1' && isLoopbackReviewHost(hostname);
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (!mat) continue;
      for (const value of Object.values(mat)) {
        if (value && typeof (value as THREE.Texture).dispose === 'function' && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      mat.dispose();
    }
  });
}

/**
 * Private local-review Easter egg: places the local Squirtle GLB on a low basalt rock
 * beside the south arrival pier, gated strictly to loopback review builds.
 */
export class SquirtleReview {
  readonly group = new THREE.Group();
  private readonly modelMount = new THREE.Group();
  private readonly bones = new Map<string, TrackedBone>();
  private loadedRoot: THREE.Object3D | null = null;
  private elapsed = 0;
  private headYaw = 0;
  private headPitch = 0;
  private disposed = false;

  constructor(
    private readonly scope: ResourceScope,
    options?: SquirtleReviewOptions,
  ) {
    this.group.name = 'squirtle-review-easter-egg';
    this.group.position.set(
      SQUIRTLE_ROCK_POSITION[0],
      SQUIRTLE_ROCK_POSITION[1],
      SQUIRTLE_ROCK_POSITION[2],
    );

    const rockMat = this.scope.track(new THREE.MeshStandardMaterial({
      color: 0x323f44,
      roughness: 0.78,
      metalness: 0.04,
      flatShading: true,
    }));
    const rockBody = new THREE.Mesh(this.scope.track(new THREE.DodecahedronGeometry(0.75, 1)), rockMat);
    rockBody.scale.set(1.45, 0.72, 1.35);
    rockBody.position.set(0, -0.56, 0);
    rockBody.raycast = () => {};

    const rockShelf = new THREE.Mesh(this.scope.track(new THREE.CylinderGeometry(0.68, 0.88, 0.22, 9)), rockMat);
    rockShelf.position.set(0, -0.11, 0);
    rockShelf.raycast = () => {};

    this.modelMount.name = 'squirtle-model-mount';
    this.modelMount.position.set(0, 0, 0);
    this.modelMount.rotation.y = SQUIRTLE_FACING_YAW;

    this.group.add(rockBody, rockShelf, this.modelMount);

    if (options?.skipHostCheck || isLoopbackReviewHost()) {
      void this.loadModel(options);
    }
  }

  private async loadModel(options?: SquirtleReviewOptions): Promise<void> {
    const rawBase = options?.baseUrl ?? import.meta.env.BASE_URL ?? './';
    const baseUrl = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    const url = `${baseUrl}${SQUIRTLE_REVIEW_ASSET_PATH}`;

    try {
      let scene: THREE.Object3D;
      if (options?.loadGltf) {
        scene = await options.loadGltf(url);
      } else {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
        const gltf = await new GLTFLoader().loadAsync(url);
        scene = gltf.scene;
      }

      if (this.disposed) {
        disposeObjectSubtree(scene);
        return;
      }

      this.bones.clear();
      scene.traverse((obj) => {
        const bone = obj as THREE.Bone;
        if (bone.isBone) {
          const role = BONE_ROLES[bone.name];
          if (role) {
            this.bones.set(role, { node: bone, restQ: bone.quaternion.clone() });
          }
        }
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.frustumCulled = false;
          mesh.castShadow = false;
          mesh.receiveShadow = false;
          mesh.raycast = () => {};
        }
      });

      this.loadedRoot = scene;
      this.modelMount.add(scene);
    } catch {
      // Keep the rock silhouette without failing the exterior if the private local asset is absent.
    }
  }

  update(dt: number, eye?: readonly [number, number, number]): void {
    if (this.disposed || !this.loadedRoot) return;
    if (
      eye
      && Math.hypot(eye[0] - SQUIRTLE_ROCK_POSITION[0], eye[2] - SQUIRTLE_ROCK_POSITION[2]) > SLEEP_DISTANCE_M
    ) {
      return;
    }

    const safeDt = Math.max(0, Math.min(dt, 0.1));
    this.elapsed = (this.elapsed + safeDt) % 4096;

    for (const { node, restQ } of this.bones.values()) {
      node.quaternion.copy(restQ);
    }

    this.modelMount.position.y = Math.sin(this.elapsed * 2.0) * 0.004;

    const tailSway = Math.sin(this.elapsed * 1.65) * 0.14;
    this.bones.get('Tail1')?.node.rotateY(tailSway * 0.45);
    this.bones.get('Tail2')?.node.rotateY(tailSway * 0.7);
    this.bones.get('Tail3')?.node.rotateY(tailSway * 0.95);

    const armShift = 0.04 + Math.sin(this.elapsed * 2.0) * 0.03;
    this.bones.get('LArm')?.node.rotateZ(-armShift);
    this.bones.get('RArm')?.node.rotateZ(armShift);

    let targetYaw = 0;
    let targetPitch = 0;
    const dist = eye
      ? Math.hypot(eye[0] - SQUIRTLE_ROCK_POSITION[0], eye[2] - SQUIRTLE_ROCK_POSITION[2])
      : Infinity;

    if (eye && dist < ATTENTION_DISTANCE_M) {
      const dx = eye[0] - SQUIRTLE_ROCK_POSITION[0];
      const dz = eye[2] - SQUIRTLE_ROCK_POSITION[2];
      const worldYaw = Math.atan2(dx, dz);
      const relYaw = Math.atan2(
        Math.sin(worldYaw - SQUIRTLE_FACING_YAW),
        Math.cos(worldYaw - SQUIRTLE_FACING_YAW),
      );
      targetYaw = THREE.MathUtils.clamp(relYaw, -0.55, 0.55);
      const dy = eye[1] - (SQUIRTLE_ROCK_POSITION[1] + 0.38);
      targetPitch = THREE.MathUtils.clamp(Math.atan2(dy, Math.max(0.5, dist)), -0.12, 0.16);
    } else {
      const cycle = this.elapsed % 11;
      targetYaw = cycle < 3.2 ? Math.sin((cycle / 3.2) * Math.PI) * 0.42 : 0;
    }

    const blend = 1 - Math.exp(-5.0 * safeDt);
    this.headYaw += (targetYaw - this.headYaw) * blend;
    this.headPitch += (targetPitch - this.headPitch) * blend;

    const head = this.bones.get('Head')?.node;
    if (head) {
      head.rotateY(this.headYaw);
      head.rotateX(this.headPitch);
    }
  }

  getSnapshot(): {
    readonly loaded: boolean;
    readonly boneCount: number;
    readonly headYaw: number;
    readonly worldPosition: readonly [number, number, number];
  } {
    return {
      loaded: Boolean(this.loadedRoot),
      boneCount: this.bones.size,
      headYaw: this.headYaw,
      worldPosition: SQUIRTLE_ROCK_POSITION,
    };
  }

  dispose(): void {
    this.disposed = true;
    if (this.loadedRoot) {
      disposeObjectSubtree(this.loadedRoot);
      this.loadedRoot = null;
    }
    this.bones.clear();
    this.modelMount.clear();
  }
}
