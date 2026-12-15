import * as THREE from 'three';

export interface SkymournAnimationState {
  elapsed: number;
  thermalShift: number; // -1 (cooler/frost) .. 0 (neutral) .. +1 (warmer/ember)
  attentionShift: number; // 0 .. 1 deliberate posture shift toward visitor
  refusing: boolean;
  effectsEnabled: boolean;
  reducedMotion: boolean;
  qualityTier: 'low' | 'medium' | 'high';
}

export interface SkymournModelInstance {
  readonly root: THREE.Group;
  readonly anatomyGroup: THREE.Group;
  readonly effectsGroup: THREE.Group;
  update(dt: number, state: SkymournAnimationState): void;
  dispose(): void;
}

const BODY_SEGMENTS = 200;
const BODY_RADIAL = 20;
const CROWN_BLADES = 112;
const BLADE_COUNT = 400;
const FROST_COUNT = 220;
const ICICLE_COUNT = 160;
const EYE_STREAM_COUNT = 8;
const COIL_CURTAIN_COUNT = 16;
const SNOW_COUNT = 500;

const _p = new THREE.Vector3();
const _pNext = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _ref = new THREE.Vector3(0, 0, 1);
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _tmpV = new THREE.Vector3();

function createSoftGlowTexture(): THREE.DataTexture {
  const size = 32;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) * 0.5;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.min(1, Math.hypot(dx, dy));
      const a = Math.pow(Math.max(0, 1 - r), 2.2);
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

function createPorcelainMaskTexture(): THREE.DataTexture {
  const w = 512;
  const h = 512;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const dx = (u - 0.5) * 2;
      const dy = (v - 0.45) * 2;
      const rim = Math.min(1, Math.hypot(dx * 0.95, dy * 0.85));
      const patina = Math.sin(u * 38 + Math.cos(v * 29) * 1.8) * Math.cos(v * 44) * 0.5 + 0.5;
      const crack = Math.abs(Math.sin(u * 23 + v * 17 + Math.sin(v * 9) * 1.5)) < 0.014 ? 1 : 0;
      const frostEdge = Math.pow(Math.max(0, rim - 0.55) / 0.45, 1.6);

      const i = (y * w + x) * 4;
      const r = Math.round(244 - frostEdge * 32 - crack * 26 - patina * 6);
      const g = Math.round(243 - frostEdge * 14 - crack * 22 - patina * 5);
      const b = Math.round(238 + frostEdge * 14 - crack * 14 - patina * 3);
      data[i] = Math.max(0, Math.min(255, r));
      data[i + 1] = Math.max(0, Math.min(255, g));
      data[i + 2] = Math.max(0, Math.min(255, b));
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

/**
 * 512x512 high-detail Voronoi-cracked volcanic obsidian with recessed molten-amber fissures.
 */
function createVoronoiObsidianTextures(): {
  map: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  bumpMap: THREE.DataTexture;
} {
  const w = 512;
  const h = 512;
  const albedo = new Uint8Array(w * h * 4);
  const emissive = new Uint8Array(w * h * 4);
  const bump = new Uint8Array(w * h * 4);

  // Precomputed 6x6 tiled jittered Voronoi cell centers for fast O(9) lookup
  const grid = 8;
  const ptsX = new Float32Array(grid * grid);
  const ptsY = new Float32Array(grid * grid);
  let seed = 4242;
  for (let gy = 0; gy < grid; gy++) {
    for (let gx = 0; gx < grid; gx++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const rx = ((seed >>> 16) & 0xff) / 255;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const ry = ((seed >>> 16) & 0xff) / 255;
      ptsX[gy * grid + gx] = gx + 0.15 + rx * 0.7;
      ptsY[gy * grid + gx] = gy + 0.15 + ry * 0.7;
    }
  }

  for (let y = 0; y < h; y++) {
    const py = (y / h) * grid;
    const cy = Math.floor(py);
    for (let x = 0; x < w; x++) {
      const px = (x / w) * grid;
      const cx = Math.floor(px);

      let d1 = 99;
      let d2 = 99;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = (cy + oy + grid) % grid;
        const wy = cy + oy < 0 ? -grid : cy + oy >= grid ? grid : 0;
        for (let ox = -1; ox <= 1; ox++) {
          const nx = (cx + ox + grid) % grid;
          const wx = cx + ox < 0 ? -grid : cx + ox >= grid ? grid : 0;
          const dx = ptsX[ny * grid + nx] + wx - px;
          const dy = ptsY[ny * grid + nx] + wy - py;
          const d = Math.hypot(dx, dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          } else if (d < d2) {
            d2 = d;
          }
        }
      }

      const edge = d2 - d1;
      const micro = 0.5 + 0.5 * Math.sin(px * 18 + Math.cos(py * 14));
      const i = (y * w + x) * 4;
      const fissure = edge < 0.065 ? 1 - edge / 0.065 : 0;
      const rime = d1 < 0.25 && micro > 0.72 ? 0.18 : 0;

      const base = 10 + Math.round(micro * 14 + rime * 35);
      albedo[i] = base;
      albedo[i + 1] = base + 2 + Math.round(rime * 25);
      albedo[i + 2] = base + 6 + Math.round(rime * 45);
      albedo[i + 3] = 255;

      // Subtle warm amber ember glow deep inside fractures
      emissive[i] = Math.min(255, Math.round(fissure * 235));
      emissive[i + 1] = Math.min(255, Math.round(fissure * 88));
      emissive[i + 2] = Math.min(255, Math.round(fissure * 16));
      emissive[i + 3] = 255;

      const bVal = fissure > 0.1 ? Math.round(35 * (1 - fissure)) : Math.min(255, Math.round(135 + micro * 95));
      bump[i] = bVal;
      bump[i + 1] = bVal;
      bump[i + 2] = bVal;
      bump[i + 3] = 255;
    }
  }

  const map = new THREE.DataTexture(albedo, w, h, THREE.RGBAFormat);
  const emissiveMap = new THREE.DataTexture(emissive, w, h, THREE.RGBAFormat);
  const bumpMap = new THREE.DataTexture(bump, w, h, THREE.RGBAFormat);
  for (const t of [map, emissiveMap, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 7);
    t.needsUpdate = true;
  }
  return { map, emissiveMap, bumpMap };
}

function createWaterfallShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.78 },
      uThermal: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uThermal;
      varying vec2 vUv;

      void main() {
        // Feathered oval mask -> ZERO hard rectangular plane edges
        float edgeX = smoothstep(0.0, 0.28, vUv.x) * smoothstep(1.0, 0.72, vUv.x);
        float edgeY = smoothstep(0.0, 0.20, vUv.y) * smoothstep(1.0, 0.84, vUv.y);
        float mask = edgeX * edgeY;

        float flow = vUv.y + uTime * (0.48 + max(0.0, -uThermal) * 0.28);
        float f1 = sin(vUv.x * 32.0 + sin(flow * 9.0 + vUv.x * 6.0) * 1.6) * 0.5 + 0.5;
        float f2 = cos(vUv.x * 58.0 - flow * 16.5 + cos(vUv.y * 8.0) * 1.2) * 0.5 + 0.5;
        float f3 = sin(vUv.x * 16.0 + flow * 6.2) * 0.5 + 0.5;
        float shimmer = pow(sin(vUv.y * 14.0 + uTime * 3.4 + vUv.x * 24.0) * 0.5 + 0.5, 4.0) * 0.35;
        float filament = pow(f1 * 0.5 + f2 * 0.32 + f3 * 0.18, 1.9) + shimmer;

        float alpha = mask * (0.12 + filament * 0.72) * uIntensity;
        if (alpha < 0.01) discard;

        vec3 iceBlue = mix(vec3(0.42, 0.84, 1.0), vec3(0.68, 0.9, 1.0), clamp(uThermal, 0.0, 1.0) * 0.4);
        vec3 frostWhite = vec3(0.94, 0.99, 1.0);
        vec3 col = mix(iceBlue, frostWhite, clamp(pow(filament, 1.8), 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createSpiritWispShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.75 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float edgeU = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float pulse = 0.55 + 0.45 * sin(vUv.x * 18.0 - uTime * 2.4);
        float core = pow(sin(vUv.y * 3.14159), 1.4);
        float alpha = edgeU * core * pulse * uIntensity * 0.55;
        if (alpha < 0.01) discard;
        vec3 col = mix(vec3(0.18, 0.62, 0.98), vec3(0.75, 0.95, 1.0), pulse * core);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function createBaseMistShaderMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.72 },
      uThermal: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIntensity;
      uniform float uThermal;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv - 0.5;
        float r = length(p * vec2(1.0, 1.45));
        float cloud = smoothstep(0.5, 0.08, r);
        float swirl = sin(vUv.x * 16.0 - uTime * 0.9) * cos(vUv.y * 12.0 + uTime * 0.7) * 0.5 + 0.5;
        float alpha = cloud * (0.2 + swirl * 0.42) * uIntensity * 0.65;
        if (alpha < 0.01) discard;
        vec3 frost = vec3(0.62, 0.88, 1.0);
        vec3 warmSteam = vec3(0.92, 0.82, 0.78);
        vec3 col = mix(frost, warmSteam, clamp(uThermal, 0.0, 1.0) * 0.45);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function sampleSkymournSpine(
  u: number,
  t: number,
  attention: number,
  refusing: boolean,
  reducedMotion: boolean,
  out: THREE.Vector3,
): THREE.Vector3 {
  const motion = reducedMotion ? 0.12 : 1.0;
  const phase = t * 0.56 * motion;
  // Wide glacial cathedral drift so Skymourn glides smoothly across the expanded 26m x 20m hall
  const driftX = Math.sin(t * 0.22 * motion) * 3.6;
  const driftZ = Math.cos(t * 0.17 * motion) * 1.9;
  const driftY = Math.sin(t * 0.26 * motion) * 0.72;
  const waveTravel = Math.sin(u * 4.5 - phase * 1.35) * 0.52 * motion;
  const y = 5.15 - u * 11.1 + Math.sin(u * 3.4 - phase * 0.92) * 0.44 * motion + driftY * (1.0 - u * 0.45);
  const breathe = 1.0 + Math.sin(phase * 0.7 - u * 2.5) * 0.08 * motion;
  const coilRadius = (1.05 + Math.sin(u * Math.PI * 0.9) * 3.35) * (1.0 - u * 0.3) * breathe;
  const angle = u * Math.PI * 2.65 + Math.sin(phase * 0.82) * 0.32 * motion + (refusing ? 0.62 : 0);
  const x = Math.sin(angle) * coilRadius + Math.sin(u * 2.3) * 0.45 + waveTravel * 0.6 + driftX * (1.0 - u * 0.35);
  const z = Math.cos(angle) * coilRadius * 0.82 - 0.45 + attention * (1.0 - u) * 0.68 + driftZ * (1.0 - u * 0.35);
  return out.set(x, y, z);
}

/**
 * High-resolution 64x64 sculpted porcelain Noh mask with sleek elongated oval forehead,
 * delicate cheekbone & nose-bridge planes, pointed tapered chin, deep sorrowful almond
 * eye hollows, and a seamless closed back cranium cap.
 */
function buildSculptedPorcelainMaskGeometry(): THREE.BufferGeometry {
  const rows = 60;
  const cols = 64;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalMaskPoint = (vRow: number, uCol: number, backShell: boolean): [number, number, number] => {
    const yNorm = 1 - vRow * 2;
    let widthProfile: number;
    if (vRow <= 0.36) {
      const tTop = (0.36 - vRow) / 0.36;
      widthProfile = Math.sqrt(Math.max(0.005, 1 - tTop * tTop)) * 1.0;
    } else {
      const tBot = (vRow - 0.36) / 0.64;
      widthProfile = Math.pow(Math.max(0.004, 1 - tBot), 0.72) * 1.0;
    }

    const r = Math.abs(uCol);
    const phi = uCol * Math.PI * 0.5;
    const x = Math.sin(phi) * widthProfile * 0.74;
    const y = yNorm * 1.18 - Math.pow(r, 2.0) * 0.04 * (1 - vRow * 0.45);

    const edgeTaper = Math.sqrt(Math.max(0.0, Math.sin(vRow * Math.PI)));
    // Deep full-3D curved teardrop porcelain dome (matching owner references 01-04, never a flat plate)
    let z = Math.cos(phi) * 0.82 * (0.34 + 0.66 * edgeTaper);
    // Subtle brow ridge, delicate nose bridge, high cheekbones, tapered teardrop chin point
    z += Math.exp(-Math.pow((vRow - 0.31) / 0.09, 2)) * 0.055 * (1 - r * 0.65);
    z += Math.exp(-Math.pow(x / 0.09, 2)) * Math.exp(-Math.pow((vRow - 0.54) / 0.16, 2)) * 0.065;
    z += Math.exp(-Math.pow((r - 0.44) / 0.22, 2)) * Math.exp(-Math.pow((vRow - 0.52) / 0.14, 2)) * 0.042;
    z += Math.exp(-Math.pow((vRow - 0.88) / 0.12, 2)) * 0.055;

    if (!backShell) {
      // Deep sorrowful almond-teardrop eye hollows + subtle sculpted eyelid rims & tear-duct channels
      const eyeY = 0.06;
      const eyeX = 0.245;
      for (const side of [-1, 1]) {
        const dx = x - side * eyeX;
        const dy = y - eyeY;
        const tilt = side * 0.22;
        const rx = dx * Math.cos(tilt) + dy * Math.sin(tilt);
        const ry = -dx * Math.sin(tilt) + dy * Math.cos(tilt);
        const dEye = Math.hypot(rx / 0.14, ry / 0.185);
        if (dEye < 1) {
          const well = Math.pow(1 - dEye * dEye, 1.35);
          z -= well * 0.38;
        } else if (dEye < 1.28) {
          // Subtle raised upper/lower eyelid rim contour
          const rim = Math.sin(((dEye - 1.0) / 0.28) * Math.PI);
          z += rim * 0.028;
        }
        // Subtle vertical tear-duct groove down lower cheek
        if (y < eyeY && y > -0.98) {
          const dTear = Math.abs(x - side * (eyeX * (0.28 + 0.72 * ((y + 0.98) / (eyeY + 0.98)))));
          if (dTear < 0.05) z -= (1 - dTear / 0.05) * 0.032;
        }
      }
    } else {
      // Seamless back shell curving cleanly behind the mask rim into obsidian cranium
      z = -0.10 - Math.cos(phi) * 0.26 * (0.3 + 0.7 * edgeTaper);
    }

    return [x, y, z];
  };

  const frontStride = cols + 1;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const [x, y, z] = evalMaskPoint(v, u, false);
      positions.push(x, y, z);
      uvs.push(c / cols, 1 - v);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * frontStride + c;
      const b = a + 1;
      const d = (r + 1) * frontStride + c;
      const e = d + 1;
      indices.push(a, d, b, b, d, e);
    }
  }

  const backOffset = positions.length / 3;
  for (let r = 0; r <= rows; r++) {
    const v = r / rows;
    for (let c = 0; c <= cols; c++) {
      const u = (c / cols) * 2 - 1;
      const [x, y, z] = evalMaskPoint(v, u, true);
      positions.push(x, y, z);
      uvs.push(c / cols, 1 - v);
    }
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = backOffset + r * frontStride + c;
      const b = a + 1;
      const d = backOffset + (r + 1) * frontStride + c;
      const e = d + 1;
      indices.push(a, b, d, b, e, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Custom sculpted curved volcanic-glass talon/scythe blade with jagged gothic ridge.
 */
function buildCurvedObsidianScytheGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.095, 0);
  shape.quadraticCurveTo(-0.16, 0.42, -0.09, 0.88);
  shape.lineTo(-0.13, 0.96);
  shape.quadraticCurveTo(-0.06, 1.32, 0.015, 1.65);
  shape.quadraticCurveTo(0.14, 0.88, 0.095, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.022,
    bevelThickness: 0.022,
  });
  geo.translate(0, 0, -0.035);
  geo.computeVertexNormals();
  return geo;
}

function buildBroadDorsalObsidianFinGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.16, 0);
  shape.quadraticCurveTo(-0.22, 0.45, -0.08, 1.05);
  shape.lineTo(0.03, 1.38);
  shape.lineTo(0.14, 0.85);
  shape.lineTo(0.22, 0.94);
  shape.quadraticCurveTo(0.24, 0.4, 0.16, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.09,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.026,
    bevelThickness: 0.026,
  });
  geo.translate(0, 0, -0.045);
  geo.computeVertexNormals();
  return geo;
}

function buildFrostShelfGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.42, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const f1 = 0.8 + 0.34 * Math.sin(x * 9 + y * 7) * Math.cos(z * 11);
    const f2 = 1.0 + 0.2 * Math.sin(x * 21 - z * 19);
    // Puffy wind-carved snowdrift pillow: flat-bottomed, mounded top
    pos.setXYZ(i, x * 1.55 * f1 * f2, Math.max(-0.08, y * 0.78 * f1), z * 1.35 * f1 * f2);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildIcicleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(0.065, 0.95, 6, 1);
  // Anchor tip pointing down (-Y) from origin (0,0,0)
  geo.rotateX(Math.PI);
  geo.translate(0, -0.475, 0);
  geo.computeVertexNormals();
  return geo;
}

export function createSkymournModel(): SkymournModelInstance {
  const root = new THREE.Group();
  root.name = 'skymourn-root';

  const anatomyGroup = new THREE.Group();
  anatomyGroup.name = 'skymourn-anatomy';
  root.add(anatomyGroup);

  const effectsGroup = new THREE.Group();
  effectsGroup.name = 'skymourn-effects';
  root.add(effectsGroup);

  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const softGlowTex = track(createSoftGlowTexture());
  const maskTex = track(createPorcelainMaskTexture());
  const obsidianTex = createVoronoiObsidianTextures();
  track(obsidianTex.map);
  track(obsidianTex.emissiveMap);
  track(obsidianTex.bumpMap);

  const obsidianBodyMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: obsidianTex.map,
      emissive: 0xff6e1e,
      emissiveMap: obsidianTex.emissiveMap,
      emissiveIntensity: 0.42,
      bumpMap: obsidianTex.bumpMap,
      bumpScale: 0.11,
      roughness: 0.26,
      metalness: 0.68,
    }),
  );

  const obsidianBladeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x090c12,
      emissive: 0x090e16,
      emissiveIntensity: 0.22,
      roughness: 0.18,
      metalness: 0.74,
      clearcoat: 0.9,
      clearcoatRoughness: 0.14,
      flatShading: true,
    }),
  );

  const maskMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: maskTex,
      bumpMap: maskTex,
      bumpScale: 0.025,
      emissive: 0x3b4860,
      emissiveIntensity: 0.24,
      roughness: 0.2,
      metalness: 0.03,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    }),
  );

  const eyeSocketMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x040609,
      roughness: 0.92,
      metalness: 0.04,
    }),
  );

  const eyeEmberMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xff9b3e,
      emissive: 0xff6a1a,
      emissiveIntensity: 1.15,
      roughness: 0.24,
    }),
  );

  const tearRivuletMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x9be7ff,
      emissive: 0x3ec8ff,
      emissiveIntensity: 0.65,
      roughness: 0.08,
      metalness: 0.1,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.84,
    }),
  );

  const frostMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf7fbff,
      emissive: 0xa4d0f5,
      emissiveIntensity: 0.52,
      roughness: 0.44,
      metalness: 0.04,
      flatShading: true,
    }),
  );

  const icicleMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc2ecff,
      emissive: 0x3ba6e6,
      emissiveIntensity: 0.48,
      roughness: 0.1,
      metalness: 0.08,
      clearcoat: 1.0,
      transparent: true,
      opacity: 0.78,
      flatShading: true,
    }),
  );

  // 1. High-resolution 200x20 Voronoi-cracked serpentine body with dorsal/ventral vertex masking
  const bodyVertexCount = (BODY_SEGMENTS + 1) * (BODY_RADIAL + 1);
  const bodyPositions = new Float32Array(bodyVertexCount * 3);
  const bodyNormals = new Float32Array(bodyVertexCount * 3);
  const bodyColors = new Float32Array(bodyVertexCount * 3);
  const bodyUvs = new Float32Array(bodyVertexCount * 2);
  const bodyIndices: number[] = [];

  for (let i = 0; i <= BODY_SEGMENTS; i++) {
    const v = i / BODY_SEGMENTS;
    for (let j = 0; j <= BODY_RADIAL; j++) {
      const idx = i * (BODY_RADIAL + 1) + j;
      bodyUvs[idx * 2] = j / BODY_RADIAL;
      bodyUvs[idx * 2 + 1] = v;
      const theta = (j / BODY_RADIAL) * Math.PI * 2;
      const ventral = Math.max(0, -Math.sin(theta));
      // Dorsal obsidian stays deep jet-black; ventral underside catches warm ember light
      const shade = 0.38 + ventral * 0.62;
      bodyColors[idx * 3] = shade;
      bodyColors[idx * 3 + 1] = shade * (0.94 - ventral * 0.12);
      bodyColors[idx * 3 + 2] = shade * (1.0 - ventral * 0.35);
    }
  }
  for (let i = 0; i < BODY_SEGMENTS; i++) {
    for (let j = 0; j < BODY_RADIAL; j++) {
      const a = i * (BODY_RADIAL + 1) + j;
      const b = a + BODY_RADIAL + 1;
      const c = a + 1;
      const d = b + 1;
      bodyIndices.push(a, c, b, c, d, b);
    }
  }

  const bodyGeo = track(new THREE.BufferGeometry());
  bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPositions, 3));
  bodyGeo.setAttribute('normal', new THREE.BufferAttribute(bodyNormals, 3));
  bodyGeo.setAttribute('color', new THREE.BufferAttribute(bodyColors, 3));
  bodyGeo.setAttribute('uv', new THREE.BufferAttribute(bodyUvs, 2));
  bodyGeo.setIndex(bodyIndices);

  const bodyMesh = new THREE.Mesh(bodyGeo, obsidianBodyMat);
  bodyMesh.name = 'skymourn-serpentine-body';
  bodyMesh.frustumCulled = false;
  anatomyGroup.add(bodyMesh);

  // 2. Hierarchical cervical rig: neckAnchor -> craniumRig -> maskRig + articulated brow crest wings
  const headGroup = new THREE.Group();
  headGroup.name = 'skymourn-head';
  anatomyGroup.add(headGroup);

  const craniumRig = new THREE.Group();
  craniumRig.name = 'skymourn-cranium-rig';
  headGroup.add(craniumRig);

  const maskRig = new THREE.Group();
  maskRig.name = 'skymourn-mask-rig';
  craniumRig.add(maskRig);

  const craniumGeo = track(new THREE.SphereGeometry(0.66, 18, 16));
  craniumGeo.scale(0.88, 1.18, 0.94);
  const craniumMesh = new THREE.Mesh(craniumGeo, obsidianBladeMat);
  craniumMesh.position.set(0, 0.04, -0.48);
  craniumMesh.name = 'skymourn-obsidian-cranium';
  craniumRig.add(craniumMesh);

  const maskMesh = new THREE.Mesh(track(buildSculptedPorcelainMaskGeometry()), maskMat);
  maskMesh.name = 'skymourn-white-mask';
  maskRig.add(maskMesh);

  const socketGeo = track(new THREE.SphereGeometry(0.135, 16, 14));
  socketGeo.scale(0.88, 1.22, 0.42);
  const leftSocket = new THREE.Mesh(socketGeo, eyeSocketMat);
  leftSocket.position.set(-0.245, 0.06, 0.36);
  leftSocket.rotation.set(0.05, -0.26, 0.22);
  const rightSocket = new THREE.Mesh(socketGeo, eyeSocketMat);
  rightSocket.position.set(0.245, 0.06, 0.36);
  rightSocket.rotation.set(0.05, 0.26, -0.22);
  maskRig.add(leftSocket, rightSocket);

  const glintGeo = track(new THREE.SphereGeometry(0.036, 10, 10));
  const leftGlint = new THREE.Mesh(glintGeo, eyeEmberMat);
  leftGlint.position.set(-0.245, 0.058, 0.40);
  const rightGlint = new THREE.Mesh(glintGeo, eyeEmberMat);
  rightGlint.position.set(0.245, 0.058, 0.40);
  maskRig.add(leftGlint, rightGlint);

  // Sculpted 3D cheek tear rivulets + pulsing tear beads flowing from eye hollows to pointed chin tip
  const tearBeadGeo = track(new THREE.SphereGeometry(0.026, 8, 8));
  const tearBeads: { mesh: THREE.Mesh; side: number; phase: number }[] = [];
  for (const side of [-1, 1]) {
    for (const lane of [-0.03, 0.035]) {
      const tearCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * (0.24 + lane), -0.04, 0.56),
        new THREE.Vector3(side * (0.20 + lane * 0.7), -0.38, 0.58),
        new THREE.Vector3(side * (0.12 + lane * 0.4), -0.76, 0.46),
        new THREE.Vector3(side * 0.035, -1.12, 0.28),
      ]);
      const tearGeo = track(new THREE.TubeGeometry(tearCurve, 18, 0.02, 6, false));
      maskRig.add(new THREE.Mesh(tearGeo, tearRivuletMat));
    }
    for (let b = 0; b < 6; b++) {
      const bead = new THREE.Mesh(tearBeadGeo, tearRivuletMat);
      maskRig.add(bead);
      tearBeads.push({ mesh: bead, side, phase: b / 6 });
    }
  }

  // Articulated left/right obsidian crest wings on craniumRig
  const bladeGeo = track(buildCurvedObsidianScytheGeometry());
  const leftCrestWing = new THREE.Group();
  const rightCrestWing = new THREE.Group();
  for (const [side, wing] of [
    [-1, leftCrestWing],
    [1, rightCrestWing],
  ] as const) {
    wing.position.set(side * 0.56, 0.34, -0.32);
    for (let k = 0; k < 4; k++) {
      const horn = new THREE.Mesh(bladeGeo, obsidianBladeMat);
      horn.rotation.set(-0.92 - k * 0.12, 0, side * (0.45 + k * 0.16));
      horn.scale.set(1.15, 1.35 + k * 0.24, 1.0);
      wing.add(horn);
    }
    craniumRig.add(wing);
  }

  // 4-tier sweeping symmetrical obsidian crystal crown strictly behind mask rim
  const crownMesh = new THREE.InstancedMesh(bladeGeo, obsidianBladeMat, CROWN_BLADES);
  crownMesh.name = 'skymourn-crown-ruff';
  crownMesh.frustumCulled = false;
  craniumRig.add(crownMesh);

  const crownSpecs = Array.from({ length: CROWN_BLADES }, (_, i) => {
    // 3 swept-back gothic tiers strictly behind the porcelain mask (never circular fan)
    if (i < 28) {
      // Tier 0: tight obsidian cowl hugging the mask perimeter
      const frac = i / 27;
      const angle = -Math.PI * 0.72 + frac * Math.PI * 1.44;
      return {
        angle,
        radial: 0.62 + (i % 2) * 0.06,
        zBack: -0.24 - (i % 3) * 0.06,
        scaleLen: 0.72 + Math.cos(angle * 0.6) * 0.25,
        scaleThick: 0.85,
        flare: 0.34,
        backPull: -0.95,
      };
    }
    if (i < 76) {
      // Tier 1: sweeping twin temple/brow dragon-crest horns
      const j = i - 28;
      const side = j % 2 === 0 ? -1 : 1;
      const slot = Math.floor(j / 2) / 23; // 0..1
      const angle = side * (0.14 + slot * 1.38);
      return {
        angle,
        radial: 0.66 + (j % 3) * 0.09,
        zBack: -0.34 - slot * 0.32,
        scaleLen: (1.42 + (1 - Math.abs(slot - 0.35)) * 0.82) * (0.85 + ((j * 7) % 4) * 0.08),
        scaleThick: 0.95 + (j % 2) * 0.16,
        flare: 0.42 + slot * 0.18,
        backPull: -1.12,
      };
    }
    // Tier 2: jagged trailing dorsal neck-mane cascading back along upper neck
    const k = i - 76;
    const frac = k / Math.max(1, CROWN_BLADES - 77);
    const angle = -Math.PI * 0.58 + frac * Math.PI * 1.16;
    return {
      angle,
      radial: 0.58 + (k % 4) * 0.11,
      zBack: -0.58 - (k % 5) * 0.11,
      scaleLen: 1.35 + ((k * 11) % 5) * 0.18,
      scaleThick: 1.05,
      flare: 0.32 + (k % 3) * 0.08,
      backPull: -1.28,
    };
  });

  // 3. 400 Densely shingled curved obsidian armor blades + 120 broad serrated dorsal fins + tail finial
  const bodyBlades = new THREE.InstancedMesh(bladeGeo, obsidianBladeMat, BLADE_COUNT);
  bodyBlades.name = 'skymourn-obsidian-blades';
  bodyBlades.frustumCulled = false;
  anatomyGroup.add(bodyBlades);

  const finGeo = track(buildBroadDorsalObsidianFinGeometry());
  const DORSAL_FIN_COUNT = 120;
  const dorsalFins = new THREE.InstancedMesh(finGeo, obsidianBladeMat, DORSAL_FIN_COUNT);
  dorsalFins.name = 'skymourn-dorsal-fins';
  dorsalFins.frustumCulled = false;
  anatomyGroup.add(dorsalFins);

  const tailFinial = new THREE.Mesh(finGeo, obsidianBladeMat);
  tailFinial.name = 'skymourn-tail-finial';
  tailFinial.scale.set(0.85, 1.35, 0.85);
  anatomyGroup.add(tailFinial);

  const bladeSpecs = Array.from({ length: BLADE_COUNT }, (_, i) => {
    const u = 0.11 + (i / BLADE_COUNT) * 0.86;
    const ringSlot = i % 8;
    const around = (ringSlot - 3.5) * 0.62 + ((i * 1.37) % 0.42);
    const sweepBack = 1.08 + ((i * 7) % 5) * 0.055;
    const scale = (1.14 - u * 0.64) * (0.7 + ((i * 13) % 5) * 0.12);
    return { u, around, sweepBack, scale };
  });

  // 4. 220 Fractal-displaced alpine snow-drift shelves + 160 hanging crystalline icicles
  const frostGeo = track(buildFrostShelfGeometry());
  const frostRidges = new THREE.InstancedMesh(frostGeo, frostMat, FROST_COUNT);
  frostRidges.name = 'skymourn-frost-ridges';
  frostRidges.frustumCulled = false;
  anatomyGroup.add(frostRidges);

  const frostSpecs = Array.from({ length: FROST_COUNT }, (_, i) => ({
    u: 0.04 + (i / FROST_COUNT) * 0.9,
    sideShift: ((i % 5) - 2) * 0.18,
    rotY: (i * 1.1) % (Math.PI * 2),
    scale: (1.28 - (i / FROST_COUNT) * 0.62) * (0.74 + ((i * 7) % 4) * 0.16),
  }));

  const icicleGeo = track(buildIcicleGeometry());
  const icicleMesh = new THREE.InstancedMesh(icicleGeo, icicleMat, ICICLE_COUNT);
  icicleMesh.name = 'skymourn-hanging-icicles';
  icicleMesh.frustumCulled = false;
  anatomyGroup.add(icicleMesh);

  const icicleSpecs = Array.from({ length: ICICLE_COUNT }, (_, i) => ({
    u: 0.09 + (i / ICICLE_COUNT) * 0.82,
    sideShift: ((i % 3) - 1) * 0.42 + ((i * 0.37) % 0.24),
    len: 0.55 + ((i * 17) % 9) * 0.16,
    thick: 0.6 + ((i * 11) % 5) * 0.14,
  }));

  // 5. Custom GLSL flowing glacial weeping curtains (ZERO rectangular edges)
  const waterfallMat = track(createWaterfallShaderMaterial());

  const eyeStreamGeo = track(new THREE.PlaneGeometry(0.28, 5.0, 2, 16));
  const eyePos = eyeStreamGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < eyePos.count; i++) {
    eyePos.setY(i, eyePos.getY(i) - 2.5);
  }
  eyeStreamGeo.computeVertexNormals();

  const eyeStreams: THREE.Mesh[] = [];
  for (let i = 0; i < EYE_STREAM_COUNT; i++) {
    const m = new THREE.Mesh(eyeStreamGeo, waterfallMat);
    const side = i < 3 ? -1 : i < 6 ? 1 : 0;
    const lane = i < 6 ? (i % 3) - 1 : i - 6.5;
    m.position.set(
      side === 0 ? lane * 0.14 : side * (0.25 + lane * 0.05),
      side === 0 ? -0.98 : -0.02,
      side === 0 ? 0.36 : 0.56,
    );
    m.rotation.y = side * 0.25 + lane * 0.18;
    m.scale.set(side === 0 ? 1.45 : 1.05, 0.95 + (i % 3) * 0.28, 1);
    headGroup.add(m);
    eyeStreams.push(m);
  }

  const coilCurtainGeo = track(new THREE.PlaneGeometry(1.35, 5.8, 3, 14));
  const curtainPos = coilCurtainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < curtainPos.count; i++) {
    curtainPos.setY(i, curtainPos.getY(i) - 2.9);
  }
  coilCurtainGeo.computeVertexNormals();

  const coilCurtains: { mesh: THREE.Mesh; u: number; baseLength: number; yaw: number }[] = [];
  for (let i = 0; i < COIL_CURTAIN_COUNT; i++) {
    const m = new THREE.Mesh(coilCurtainGeo, waterfallMat);
    m.frustumCulled = false;
    const u = 0.1 + (i / COIL_CURTAIN_COUNT) * 0.76;
    const yaw = (i * 0.9) % Math.PI;
    m.rotation.y = yaw;
    effectsGroup.add(m);
    coilCurtains.push({ mesh: m, u, baseLength: 0.74 + (i % 4) * 0.2, yaw });
  }

  // 6. Ethereal spiraling blue spirit-frost wisps + GLSL billowing base mist plumes
  const baseMistMat = track(createBaseMistShaderMaterial());
  const baseMistGeo = track(new THREE.PlaneGeometry(4.2, 1.9));
  for (let m = 0; m < 4; m++) {
    const mist = new THREE.Mesh(baseMistGeo, baseMistMat);
    mist.position.set((m - 1.5) * 1.15, -5.65 + (m % 2) * 0.35, -0.4 + (m % 2) * 0.65);
    mist.rotation.y = (m * Math.PI) / 4;
    mist.name = `skymourn-base-mist-${m}`;
    effectsGroup.add(mist);
  }

  const wispMat = track(createSpiritWispShaderMaterial());
  const wispMeshes: THREE.Mesh[] = [];
  for (let w = 0; w < 6; w++) {
    const pts: THREE.Vector3[] = [];
    const baseAngle = (w / 6) * Math.PI * 2;
    for (let s = 0; s <= 24; s++) {
      const f = s / 24;
      const ang = baseAngle + f * Math.PI * 2.2;
      const rad = 2.6 + Math.sin(f * Math.PI) * 1.45 + (w % 2) * 0.45;
      pts.push(new THREE.Vector3(Math.cos(ang) * rad, -4.5 + f * 10.2, Math.sin(ang) * rad - 0.5));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wispGeo = track(new THREE.TubeGeometry(curve, 32, 0.045 + (w % 2) * 0.02, 5, false));
    const wisp = new THREE.Mesh(wispGeo, wispMat);
    wisp.name = `skymourn-frost-wisp-${w}`;
    effectsGroup.add(wisp);
    wispMeshes.push(wisp);
  }

  // Soft swirling frost snow particles
  const snowPositions = new Float32Array(SNOW_COUNT * 3);
  const snowSeeds = new Float32Array(SNOW_COUNT * 3);
  for (let i = 0; i < SNOW_COUNT; i++) {
    const theta = (i * 2.39996) % (Math.PI * 2);
    const rad = 1.1 + ((i * 19) % 100) * 0.036;
    snowSeeds[i * 3] = Math.cos(theta) * rad;
    snowSeeds[i * 3 + 1] = -6.0 + ((i * 37) % 120) * 0.1;
    snowSeeds[i * 3 + 2] = Math.sin(theta) * rad;
    snowPositions[i * 3] = snowSeeds[i * 3];
    snowPositions[i * 3 + 1] = snowSeeds[i * 3 + 1];
    snowPositions[i * 3 + 2] = snowSeeds[i * 3 + 2];
  }
  const snowGeo = track(new THREE.BufferGeometry());
  const snowAttr = new THREE.BufferAttribute(snowPositions, 3);
  snowGeo.setAttribute('position', snowAttr);
  const snowMat = track(
    new THREE.PointsMaterial({
      color: 0xe6f6ff,
      map: softGlowTex,
      size: 0.24,
      transparent: true,
      opacity: 0.85,
      alphaTest: 0.02,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.name = 'skymourn-frost-snow';
  effectsGroup.add(snowPoints);

  const update = (_dt: number, state: SkymournAnimationState): void => {
    const t = state.elapsed;
    const motion = state.reducedMotion ? 0.12 : 1.0;

    effectsGroup.visible = state.effectsEnabled;
    for (const m of eyeStreams) m.visible = state.effectsEnabled;

    const warm = Math.max(0, state.thermalShift);
    const cool = Math.max(0, -state.thermalShift);

    waterfallMat.uniforms.uTime.value = t * motion;
    waterfallMat.uniforms.uIntensity.value = 0.72 + cool * 0.25 - warm * 0.15;
    waterfallMat.uniforms.uThermal.value = state.thermalShift;
    baseMistMat.uniforms.uTime.value = t * motion;
    baseMistMat.uniforms.uIntensity.value = 0.68 + cool * 0.28;
    baseMistMat.uniforms.uThermal.value = state.thermalShift;
    wispMat.uniforms.uTime.value = t * motion;
    wispMat.uniforms.uIntensity.value = 0.52 + cool * 0.35 + state.attentionShift * 0.2;
    snowMat.color.setRGB(0.86 + warm * 0.14, 0.94 - warm * 0.22, 1.0 - warm * 0.45);

    obsidianBodyMat.emissiveIntensity = 0.45 + warm * 0.95 - cool * 0.24 + Math.sin(t * 1.4) * 0.06;
    eyeEmberMat.emissiveIntensity = 0.85 + warm * 1.2 + state.attentionShift * 0.55;
    frostMat.emissiveIntensity = 0.35 + cool * 0.52;
    snowMat.opacity = state.qualityTier === 'low' ? 0.48 : 0.82 + cool * 0.15;

    for (let i = 0; i <= BODY_SEGMENTS; i++) {
      const u = i / BODY_SEGMENTS;
      sampleSkymournSpine(u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, u + 0.006),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const breathe = 1 + Math.sin(t * 1.1 * motion - u * 4.0) * 0.038;
      const radius = (1.06 * Math.pow(1.0 - u * 0.8, 0.72) + Math.sin(u * Math.PI) * 0.28) * breathe;

      for (let j = 0; j <= BODY_RADIAL; j++) {
        const theta = (j / BODY_RADIAL) * Math.PI * 2;
        const cos = Math.cos(theta);
        const sin = Math.sin(theta);
        const keel = sin > 0.65 ? 1.14 : sin < -0.55 ? 0.88 : 1.0;
        const rx = radius * 0.96;
        const ry = radius * (sin > 0 ? 1.24 : 0.8) * keel;

        _pos
          .copy(_p)
          .addScaledVector(_side, cos * rx)
          .addScaledVector(_normal, sin * ry);

        const idx = i * (BODY_RADIAL + 1) + j;
        bodyPositions[idx * 3] = _pos.x;
        bodyPositions[idx * 3 + 1] = _pos.y;
        bodyPositions[idx * 3 + 2] = _pos.z;

        _tmpV
          .set(0, 0, 0)
          .addScaledVector(_side, cos)
          .addScaledVector(_normal, sin)
          .normalize();
        bodyNormals[idx * 3] = _tmpV.x;
        bodyNormals[idx * 3 + 1] = _tmpV.y;
        bodyNormals[idx * 3 + 2] = _tmpV.z;
      }
    }
    (bodyGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (bodyGeo.attributes.normal as THREE.BufferAttribute).needsUpdate = true;

    sampleSkymournSpine(0, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
    headGroup.position.copy(_p).add(new THREE.Vector3(0, 0.32 + Math.sin(t * 0.85 * motion) * 0.08, 0.82));
    headGroup.scale.setScalar(1.3);
    const griefShudder = Math.sin(t * 7.4 * motion) * 0.008 * motion * (1 + cool * 0.8);
    const griefBow = Math.pow(Math.max(0, Math.sin(t * 0.55 * motion)), 2.0) * 0.12;
    headGroup.rotation.set(
      0.18 + Math.sin(t * 0.68 * motion) * 0.09 + state.attentionShift * 0.1 + griefShudder + griefBow,
      (state.refusing ? 0.68 : -0.18) + Math.sin(t * 0.46 * motion) * 0.16 - state.attentionShift * 0.08,
      Math.sin(t * 0.52 * motion) * 0.08 + griefShudder,
    );
    // Secondary spring-follow lag on craniumRig & brow crest wings
    craniumRig.rotation.x = Math.sin(t * 0.68 * motion - 0.35) * 0.06;
    craniumRig.rotation.z = Math.cos(t * 0.52 * motion - 0.35) * 0.05;
    const wingFlare = 0.08 + cool * 0.14 + Math.sin(t * 1.1 * motion) * 0.08;
    leftCrestWing.rotation.z = wingFlare;
    rightCrestWing.rotation.z = -wingFlare;

    // Gaze-tracking pupils & pulsing cheek tear beads
    const gazeShift = state.refusing ? -0.024 : state.attentionShift * 0.022;
    leftGlint.position.x = -0.255 + gazeShift;
    rightGlint.position.x = 0.255 + gazeShift;
    for (const tb of tearBeads) {
      const f = (t * (0.42 + cool * 0.22) * motion + tb.phase) % 1;
      const yB = -0.02 - f * 1.06;
      const xB = tb.side * (0.245 * (1 - f * 0.85));
      const zB = 0.355 - f * f * 0.18;
      tb.mesh.position.set(xB, yB, zB);
      tb.mesh.scale.setScalar(0.75 + Math.sin(f * Math.PI) * 0.45);
    }

    for (let i = 0; i < CROWN_BLADES; i++) {
      const c = crownSpecs[i];
      const ripple = Math.sin(t * 1.45 * motion - i * 0.18) * 0.09;
      _pos.set(Math.sin(c.angle) * c.radial, Math.cos(c.angle) * c.radial * 1.12 + 0.06, c.zBack);
      _tmpV.set(Math.sin(c.angle) * (c.flare + ripple), Math.cos(c.angle) * (c.flare + ripple), c.backPull).normalize();
      _quat.setFromUnitVectors(_up, _tmpV);
      _scale.set(c.scaleThick * 1.45, c.scaleLen * (1 + cool * 0.14 + ripple * 0.35), c.scaleThick * 1.15);
      _mat4.compose(_pos, _quat, _scale);
      crownMesh.setMatrixAt(i, _mat4);
    }
    crownMesh.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < BLADE_COUNT; i++) {
      const b = bladeSpecs[i];
      sampleSkymournSpine(b.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, b.u + 0.008),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const bodyRad = 1.06 * Math.pow(1.0 - b.u * 0.8, 0.72) + Math.sin(b.u * Math.PI) * 0.28;
      const cos = Math.sin(b.around);
      const sin = Math.cos(b.around);

      _pos
        .copy(_p)
        .addScaledVector(_side, cos * bodyRad * 0.86)
        .addScaledVector(_normal, sin * bodyRad * 0.94);

      // Sweep blades tangentially backward along -tangent like shingled obsidian armor
      const flare = 0.36 + Math.sin(t * 0.9 * motion + i * 0.3) * 0.05;
      _tmpV
        .set(0, 0, 0)
        .addScaledVector(_tangent, -0.88)
        .addScaledVector(_side, cos * flare)
        .addScaledVector(_normal, sin * flare)
        .normalize();
      _quat.setFromUnitVectors(_up, _tmpV);
      _scale.set(b.scale * 1.55, b.scale * (1.22 + cool * 0.15), b.scale * 1.25);
      _mat4.compose(_pos, _quat, _scale);
      bodyBlades.setMatrixAt(i, _mat4);
    }
    bodyBlades.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < DORSAL_FIN_COUNT; i++) {
      const u = 0.09 + (i / DORSAL_FIN_COUNT) * 0.88;
      sampleSkymournSpine(u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, u + 0.008),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();
      _normal.crossVectors(_tangent, _side).normalize();

      const bodyRad = 1.06 * Math.pow(1.0 - u * 0.8, 0.72) + Math.sin(u * Math.PI) * 0.28;
      _pos.copy(_p).addScaledVector(_normal, bodyRad * 0.96);
      _tmpV
        .set(0, 0, 0)
        .addScaledVector(_tangent, -0.78)
        .addScaledVector(_normal, 0.62)
        .normalize();
      _quat.setFromUnitVectors(_up, _tmpV);
      const s = (1.15 - u * 0.72) * (0.85 + (i % 3) * 0.14);
      _scale.set(s, s * 1.15, s);
      _mat4.compose(_pos, _quat, _scale);
      dorsalFins.setMatrixAt(i, _mat4);
    }
    dorsalFins.instanceMatrix.needsUpdate = true;

    sampleSkymournSpine(1.0, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
    sampleSkymournSpine(0.985, t, state.attentionShift, state.refusing, state.reducedMotion, _pNext);
    _tangent.subVectors(_p, _pNext).normalize();
    tailFinial.position.copy(_p);
    tailFinial.quaternion.setFromUnitVectors(_up, _tangent);

    for (let i = 0; i < FROST_COUNT; i++) {
      const f = frostSpecs[i];
      sampleSkymournSpine(f.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, f.u + 0.008),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();

      const bodyRad = 1.06 * Math.pow(1.0 - f.u * 0.8, 0.72) + Math.sin(f.u * Math.PI) * 0.28;
      _pos
        .copy(_p)
        .addScaledVector(_up, bodyRad * 1.16)
        .addScaledVector(_side, f.sideShift * bodyRad);
      _euler.set(0.12, f.rotY + t * 0.05 * motion, 0);
      _quat.setFromEuler(_euler);
      const frostGrow = (1 + cool * 0.42 - warm * 0.22) * f.scale * 1.32;
      _scale.set(frostGrow * 1.18, frostGrow * 0.88, frostGrow * 1.12);
      _mat4.compose(_pos, _quat, _scale);
      frostRidges.setMatrixAt(i, _mat4);
    }
    frostRidges.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < ICICLE_COUNT; i++) {
      const ic = icicleSpecs[i];
      sampleSkymournSpine(ic.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
      sampleSkymournSpine(
        Math.min(1, ic.u + 0.008),
        t,
        state.attentionShift,
        state.refusing,
        state.reducedMotion,
        _pNext,
      );
      _tangent.subVectors(_pNext, _p).normalize();
      const refAxis = Math.abs(_tangent.dot(_up)) > 0.92 ? _ref : _up;
      _side.crossVectors(refAxis, _tangent).normalize();

      const bodyRad = 1.06 * Math.pow(1.0 - ic.u * 0.8, 0.72) + Math.sin(ic.u * Math.PI) * 0.28;
      _pos
        .copy(_p)
        .addScaledVector(_up, -bodyRad * 0.72)
        .addScaledVector(_side, ic.sideShift * bodyRad);
      _euler.set(Math.sin(t * 0.9 * motion + i) * 0.03, i * 0.7, 0);
      _quat.setFromEuler(_euler);
      const icScale = 1 + cool * 0.35 - warm * 0.25;
      _scale.set(ic.thick, ic.len * icScale, ic.thick);
      _mat4.compose(_pos, _quat, _scale);
      icicleMesh.setMatrixAt(i, _mat4);
    }
    icicleMesh.instanceMatrix.needsUpdate = true;

    if (state.effectsEnabled) {
      for (let i = 0; i < wispMeshes.length; i++) {
        wispMeshes[i].rotation.y = t * (0.14 + (i % 3) * 0.04) * motion * (i % 2 === 0 ? 1 : -1);
        wispMeshes[i].position.y = Math.sin(t * 0.4 * motion + i) * 0.25;
      }

      for (let i = 0; i < COIL_CURTAIN_COUNT; i++) {
        const cur = coilCurtains[i];
        sampleSkymournSpine(cur.u, t, state.attentionShift, state.refusing, state.reducedMotion, _p);
        cur.mesh.position.set(_p.x, _p.y - 0.12, _p.z);
        cur.mesh.rotation.y = cur.yaw + Math.sin(t * 0.22 * motion + i) * 0.12;
        cur.mesh.scale.set(0.85 + (i % 3) * 0.22, cur.baseLength * (1 + cool * 0.25), 1);
      }

      const activeSnow = state.qualityTier === 'low' ? 180 : SNOW_COUNT;
      snowGeo.setDrawRange(0, activeSnow);
      for (let i = 0; i < activeSnow; i++) {
        const bx = snowSeeds[i * 3];
        const by = snowSeeds[i * 3 + 1];
        const bz = snowSeeds[i * 3 + 2];
        const fall = ((by - t * (0.68 + cool * 0.5) * motion + 18) % 12) - 6.0;
        const swirl = t * 0.28 * motion + i * 0.19;
        snowPositions[i * 3] = bx + Math.sin(swirl) * 0.38;
        snowPositions[i * 3 + 1] = fall;
        snowPositions[i * 3 + 2] = bz + Math.cos(swirl) * 0.38;
      }
      snowAttr.needsUpdate = true;
    }
  };

  update(0, {
    elapsed: 0,
    thermalShift: 0,
    attentionShift: 0,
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
