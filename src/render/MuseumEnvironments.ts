import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { isGraphicsSliceEnabled } from './graphicsFlags';

/**
 * The two light rooms every reflective surface in the museum sees: a lit
 * gallery indoors and the moonlit island outdoors. Both are a handful of
 * unlit shapes rendered once into PMREM targets of the same size, so moving
 * between worlds swaps one texture and never recompiles a shader.
 */
export type EnvironmentKind = 'gallery' | 'night' | 'ocean' | 'brass' | 'neon' | 'conservatory' | 'alpine';

function panel(scene: THREE.Scene, color: number, intensity: number, size: readonly [number, number, number], at: readonly [number, number, number]): void {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size[0], size[1], size[2]),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }),
  );
  mesh.position.set(at[0], at[1], at[2]);
  scene.add(mesh);
}

function gradientDome(top: THREE.Color, horizon: THREE.Color, ground: THREE.Color, radius: number): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(radius, 24, 16);
  const position = geometry.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i) / radius;
    if (h >= 0) c.copy(horizon).lerp(top, Math.min(1, h * 1.8));
    else c.copy(horizon).lerp(ground, Math.min(1, -h * 3));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
}

function galleryScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.86, 0.84, 0.8), new THREE.Color(0.62, 0.61, 0.6), new THREE.Color(0.28, 0.27, 0.26), 30,
  ));
  // Long skylight softboxes give brass and polished stone a readable streak.
  for (const x of [-7, 0, 7]) panel(scene, 0xfff3df, x === 0 ? 13 : 8, [1.5, 0.3, 17], [x, 12, 0]);
  // Cool clerestory glazing on one side, warm wall wash opposite.
  for (const z of [-9, 0, 9]) {
    panel(scene, 0xa9c8f2, 3.4, [0.3, 4.5, 3.4], [-16, 5.5, z]);
    panel(scene, 0xffd9a2, 2.6, [0.3, 1.1, 5], [16, 7.5, z]);
  }
  panel(scene, 0xffc98a, 1.6, [10, 0.8, 0.3], [0, 2.4, -17]);
  // Dark bands stop metal reading as flat white.
  for (const z of [-13, 13]) panel(scene, 0x0b0b0d, 1, [9, 5, 0.4], [0, 4, z]);
  return scene;
}

function nightScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.14, 0.2, 0.36), new THREE.Color(0.5, 0.68, 0.92), new THREE.Color(0.1, 0.15, 0.15), 60,
  ));
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(3.4, 16, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0xd6e6ff).multiplyScalar(26) }),
  );
  moon.position.set(-0.43, 0.71, -0.56).normalize().multiplyScalar(48);
  scene.add(moon);
  // Facade and lantern warmth near the horizon.
  for (const [x, z] of [[-30, -22], [30, -22], [-16, 34], [16, 34]] as const) panel(scene, 0xffb469, 2.4, [4, 1.2, 4], [x, 1.6, z]);
  panel(scene, 0x6fb9ea, 2.2, [26, 1.2, 0.5], [0, 5, -38]);
  return scene;
}

function oceanScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.06, 0.16, 0.28), new THREE.Color(0.14, 0.44, 0.56), new THREE.Color(0.03, 0.08, 0.14), 45,
  ));
  panel(scene, 0x7ce8f5, 5.5, [14, 0.4, 14], [0, 22, 0]);
  for (const [x, z] of [[-18, -12], [18, 12]] as const) panel(scene, 0x4bc8c0, 2.4, [4, 2, 4], [x, 4, z]);
  panel(scene, 0xffd28a, 1.8, [6, 1.2, 1.2], [0, 3, -24]);
  if (isGraphicsSliceEnabled('p4')) {
    panel(scene, 0x9ef8ff, 2.1, [10, 0.6, 0.6], [0, -6, 18]);
  }
  return scene;
}

function brassScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.24, 0.16, 0.1), new THREE.Color(0.46, 0.34, 0.22), new THREE.Color(0.1, 0.08, 0.07), 35,
  ));
  for (const x of [-6, 0, 6]) panel(scene, 0xffd28e, x === 0 ? 11 : 6.5, [1.2, 0.3, 14], [x, 12, 0]);
  panel(scene, 0x8cb8e8, 2.8, [0.4, 4, 8], [-15, 6, 0]);
  panel(scene, 0xffa654, 3.2, [0.4, 2.4, 8], [15, 5, 0]);
  if (isGraphicsSliceEnabled('p4')) {
    panel(scene, 0xffe4ad, 2.4, [12, 0.6, 0.4], [0, 2.2, 16]);
  }
  return scene;
}

function neonScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.05, 0.05, 0.11), new THREE.Color(0.14, 0.09, 0.22), new THREE.Color(0.03, 0.03, 0.06), 36,
  ));
  panel(scene, 0x3cf0ff, 6.2, [1.2, 0.3, 18], [-7, 11, 0]);
  panel(scene, 0xff52b8, 5.8, [1.2, 0.3, 18], [7, 11, 0]);
  panel(scene, 0xffe4a0, 3.2, [6, 0.8, 0.4], [0, 3.5, -16]);
  return scene;
}

function conservatoryScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.32, 0.44, 0.4), new THREE.Color(0.42, 0.56, 0.46), new THREE.Color(0.12, 0.18, 0.12), 38,
  ));
  panel(scene, 0xe8fff0, 7.5, [12, 0.3, 12], [0, 14, 0]);
  panel(scene, 0x62d99b, 2.6, [18, 2, 0.4], [0, 4, -18]);
  panel(scene, 0xffe6a8, 2.2, [0.4, 3, 12], [16, 6, 0]);
  if (isGraphicsSliceEnabled('p4')) {
    panel(scene, 0x9ef0c8, 1.8, [14, 0.5, 0.5], [0, 2.5, 17]);
  }
  return scene;
}

function alpineScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.add(gradientDome(
    new THREE.Color(0.18, 0.32, 0.56), new THREE.Color(0.58, 0.72, 0.88), new THREE.Color(0.14, 0.18, 0.24), 48,
  ));
  panel(scene, 0xffffff, 9.5, [8, 0.4, 8], [-6, 20, -6]);
  panel(scene, 0xffcfa0, 3.8, [16, 2.2, 0.6], [12, 4, -26]);
  panel(scene, 0x7cb8e8, 2.4, [16, 2, 0.6], [-14, 5, 24]);
  if (isGraphicsSliceEnabled('p4')) {
    panel(scene, 0xd8ecff, 2.2, [12, 0.6, 0.6], [0, 3.2, 24]);
  }
  return scene;
}

function disposeScene(scene: THREE.Scene): void {
  scene.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  });
}

const HDRI_URLS: Partial<Record<EnvironmentKind, string>> = {
  night: new URL('../assets/cc0/env-night.hdr', import.meta.url).href,
  gallery: new URL('../assets/cc0/env-gallery.hdr', import.meta.url).href,
  ocean: new URL('../assets/cc0/env-ocean.hdr', import.meta.url).href,
};

export function hasHdriEnvironment(kind: EnvironmentKind): boolean {
  return Boolean(HDRI_URLS[kind]);
}

/** Loads a real unclipped CC0 HDRI and bakes it into a PMREM target. */
export async function loadHdriEnvironment(
  renderer: THREE.WebGLRenderer,
  kind: EnvironmentKind,
): Promise<THREE.WebGLRenderTarget | null> {
  const url = HDRI_URLS[kind];
  if (!url || typeof fetch === 'undefined') return null;
  const loader = new RGBELoader();
  const hdr = await loader.loadAsync(url);
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    pmrem.compileEquirectangularShader();
    return pmrem.fromEquirectangular(hdr);
  } finally {
    hdr.dispose();
    pmrem.dispose();
  }
}

/** Bakes one environment; the caller owns the returned target. */
export function bakeEnvironment(renderer: THREE.WebGLRenderer, kind: EnvironmentKind): THREE.WebGLRenderTarget {
  const scene = kind === 'gallery' ? galleryScene()
    : kind === 'night' ? nightScene()
      : kind === 'ocean' ? oceanScene()
        : kind === 'brass' ? brassScene()
          : kind === 'neon' ? neonScene()
            : kind === 'conservatory' ? conservatoryScene()
              : alpineScene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  try {
    return pmrem.fromScene(scene, kind === 'gallery' ? 0.03 : kind === 'night' ? 0.02 : 0.025, 0.1, 200);
  } finally {
    pmrem.dispose();
    disposeScene(scene);
  }
}
