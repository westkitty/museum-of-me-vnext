import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';

function makeDataTexture(
  scope: ResourceScope,
  size: number,
  paint: (x: number, y: number, u: number, v: number) => readonly [number, number, number, number],
  repeat = 1,
): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const [r, g, b, a] = paint(x, y, u, v);
      const idx = (y * size + x) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      data[idx + 3] = Math.max(0, Math.min(255, Math.round(a)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return scope.track(tex);
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/** Fractured polygonal basalt rock with subtle warm thermal fissure veins. */
export function createBasaltVolcanicTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const gx = u * 7;
    const gy = v * 7;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    let d1 = 99;
    let d2 = 99;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const cx = ix + ox;
        const cy = iy + oy;
        const px = cx + 0.18 + 0.64 * hash2d(cx, cy);
        const py = cy + 0.18 + 0.64 * hash2d(cy + 13, cx + 7);
        const dist = Math.hypot(gx - px, gy - py);
        if (dist < d1) {
          d2 = d1;
          d1 = dist;
        } else if (dist < d2) {
          d2 = dist;
        }
      }
    }
    const edge = d2 - d1;
    const grain = hash2d(x * 0.7, y * 0.7) * 14;
    if (edge < 0.085) {
      const glow = 1 - edge / 0.085;
      return [120 + glow * 125, 36 + glow * 78, 12 + glow * 16, 255];
    }
    const base = 24 + d1 * 18 + grain;
    return [base + 4, base + 2, base + 5, 255];
  }, 2);
}

/** Dark walnut-slate soundboard inlaid with concentric brass Chladni nodal rings. */
export function createAcousticResonanceTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const grain = Math.sin(u * 90 + Math.sin(v * 18) * 1.6) * 4 + hash2d(x, y) * 5;
    const nodal = Math.abs(Math.sin(r * 28 + Math.cos(angle * 4) * 0.25));
    const ring = nodal < 0.12 ? 1 - nodal / 0.12 : 0;
    const cyan = Math.abs(r - 0.32) < 0.014 || Math.abs(r - 0.18) < 0.01 ? 1 : 0;
    if (cyan > 0) {
      return [92, 204, 212, 255];
    }
    return [
      30 + grain + ring * 135,
      28 + grain + ring * 105,
      34 + grain + ring * 45,
      255,
    ];
  }, 1);
}

/** Concentric radial soil/moss bed transitioning to dark mutated inner humus. */
export function createCountergardenSoilTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const dx = u - 0.5;
    const dy = v - 0.5;
    const r = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const n = hash2d(x * 0.8, y * 0.8);
    if (r > 0.36) {
      // Outer tidy conservatory moss ring
      const moss = 48 + n * 28 + Math.sin(angle * 12) * 6;
      return [34 + n * 14, moss + 26, 36 + n * 12, 255];
    }
    // Mutated radial loam with subtle violet-azure mycelium veins
    const vein = Math.abs(Math.sin(angle * 7 + r * 24)) < 0.09 ? 1 : 0;
    if (vein) {
      return [98, 66, 138, 255];
    }
    return [34 + n * 18, 26 + n * 12, 30 + n * 14, 255];
  }, 1);
}

/** Brutalist concrete tiles with deliberate glitch-offset perspective seams & cyan/magenta fault lines. */
export function createImpossibleGridTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const shift = Math.floor(v * 6) % 2 === 0 ? 0.0 : 0.09;
    const uu = (u + shift) % 1;
    const gx = (uu * 6) % 1;
    const gy = (v * 6) % 1;
    const seam = gx < 0.045 || gy < 0.045;
    const noise = hash2d(x, y) * 10;
    if (seam) {
      if (Math.abs(u - 0.5) < 0.03 || Math.abs(v - 0.33) < 0.025) {
        return [68, 210, 232, 255];
      }
      if (Math.abs(v - 0.67) < 0.02) {
        return [196, 78, 152, 255];
      }
      return [28, 32, 38, 255];
    }
    const checker = (Math.floor(uu * 6) + Math.floor(v * 6)) % 2 === 0 ? 8 : -4;
    const b = 62 + checker + noise;
    return [b, b + 3, b + 7, 255];
  }, 2);
}

/** Dark obsidian industrial substation grate with recessed copper/azure busbar trenches. */
export function createSubstationGrateTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const gx = (u * 8) % 1;
    const gy = (v * 8) % 1;
    const rivet = Math.hypot(gx - 0.14, gy - 0.14) < 0.05;
    const busbar = Math.abs(u - 0.5) < 0.025 || Math.abs(v - 0.5) < 0.025;
    const n = hash2d(x, y) * 7;
    if (busbar) {
      return [54, 156, 198, 255];
    }
    if (rivet) {
      return [154, 118, 62, 255];
    }
    const seam = gx < 0.05 || gy < 0.05 ? -8 : 0;
    const base = 26 + seam + n;
    return [base, base + 3, base + 7, 255];
  }, 2);
}

/** Immaculate cream & pastel-sage institutional nursery tiles with central circular rug border. */
export function createNurseryFloorTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5);
    const n = hash2d(x, y) * 5;
    if (r < 0.34) {
      if (r > 0.305) {
        return [184, 196, 178, 255]; // soft sage woven border
      }
      return [226 + n, 220 + n, 206 + n, 255]; // warm cream nursery rug
    }
    const tx = Math.floor(u * 8);
    const ty = Math.floor(v * 8);
    const gx = (u * 8) % 1;
    const gy = (v * 8) % 1;
    if (gx < 0.04 || gy < 0.04) {
      return [176, 174, 166, 255];
    }
    const alt = (tx + ty) % 2 === 0;
    return alt ? [228 + n, 224 + n, 214 + n, 255] : [206 + n, 214 + n, 204 + n, 255];
  }, 1);
}

/** Dark fractured obsidian stone crusted with pale crystalline frost rime. */
export function createGlacialBasinTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const r = Math.hypot(u - 0.5, v - 0.5);
    const n = hash2d(x * 0.6, y * 0.6);
    const frost = Math.max(0, Math.sin(u * 22 + v * 19) * 0.5 + n * 0.65 - r * 0.45);
    if (frost > 0.58) {
      return [175 + n * 45, 208 + n * 35, 226 + n * 25, 255];
    }
    const b = 22 + n * 16;
    return [b, b + 5, b + 12, 255];
  }, 2);
}

/** Crisp equatorial cloud/terrain bands for miniature Drakken planet balloons. */
export function createPlanetBalloonTexture(scope: ResourceScope): THREE.DataTexture {
  return makeDataTexture(scope, 128, (x, y, u, v) => {
    const lat = Math.sin(v * Math.PI * 5 + Math.sin(u * Math.PI * 4) * 0.45);
    const n = hash2d(x * 0.5, y * 0.5) * 18;
    const shade = 165 + lat * 42 + n;
    return [shade, shade, shade, 255];
  }, 1);
}

/** Animated flowing molten lava channel ShaderMaterial for Magma Pleuron's nursery. */
export function createMagmaTroughMaterial(scope: ResourceScope): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHeat: { value: 0.55 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHeat;
      varying vec2 vUv;

      void main() {
        float flow = sin(vUv.y * 14.0 - uTime * 2.1 + sin(vUv.x * 8.0) * 1.4) * 0.5 + 0.5;
        float core = smoothstep(0.45, 0.02, abs(vUv.x - 0.5));
        float crust = smoothstep(0.25, 0.85, flow);
        vec3 darkRock = vec3(0.11, 0.07, 0.06);
        vec3 ember = vec3(0.95, 0.28, 0.05);
        vec3 hotCore = vec3(1.0, 0.72, 0.24);
        vec3 col = mix(darkRock, ember, clamp(crust * 0.75 + uHeat * 0.45, 0.0, 1.0));
        col = mix(col, hotCore, core * clamp(uHeat * 0.85 + flow * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return scope.track(mat);
}

/** Animated icy-blue waterfall catchment pool ShaderMaterial for Skymourn's basin. */
export function createGlacialPoolMaterial(scope: ResourceScope): THREE.ShaderMaterial {
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uThermalShift: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uThermalShift;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv - vec2(0.5);
        float r = length(p) * 2.0;
        float ripple = sin(r * 22.0 - uTime * 2.6) * 0.5 + 0.5;
        float shimmer = sin(vUv.x * 16.0 + uTime * 1.4) * cos(vUv.y * 16.0 - uTime * 1.1) * 0.5 + 0.5;
        vec3 deepPool = vec3(0.06, 0.18, 0.28);
        vec3 iceGlow = vec3(0.42, 0.84, 0.98);
        vec3 emberTint = vec3(0.86, 0.44, 0.18);
        float warmMix = clamp(uThermalShift * 0.45, 0.0, 0.45);
        vec3 accent = mix(iceGlow, emberTint, warmMix);
        float centerGlow = smoothstep(0.95, 0.12, r);
        vec3 col = mix(deepPool, accent, clamp(centerGlow * (0.45 + ripple * 0.35 + shimmer * 0.2), 0.0, 0.92));
        gl_FragColor = vec4(col, 0.94);
      }
    `,
  });
  return scope.track(mat);
}
