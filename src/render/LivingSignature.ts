import * as THREE from 'three';
import { isGraphicsSliceEnabled } from './graphicsFlags';

/**
 * Shared scoped clock for P5/P6 living-signature shaders. Driven by the
 * owning world's existing `variableUpdate` (never a separate RAF or timer).
 * Under reduced motion, `motionUniform` drops to 0 and time freezes.
 */
export class LivingSignatureClock {
  readonly timeUniform: THREE.IUniform<number> = { value: 0 };
  readonly motionUniform: THREE.IUniform<number> = { value: 1 };

  update(time: number, reducedMotion: boolean): void {
    this.motionUniform.value = reducedMotion ? 0 : 1;
    if (!reducedMotion && Number.isFinite(time)) {
      this.timeUniform.value = time;
    }
  }
}

export interface CausticShimmerOptions {
  readonly color?: number;
  readonly strength?: number;
  readonly scale?: number;
  readonly enabled?: boolean;
}

export interface FoliageSwayOptions {
  readonly amplitude?: number;
  readonly frequency?: number;
  readonly baseY?: number;
  readonly enabled?: boolean;
}

export interface HologramScanOptions {
  readonly color?: number;
  readonly strength?: number;
  readonly density?: number;
  readonly enabled?: boolean;
}

const WORLD_POS_PARS = /* glsl */ `
varying vec3 vSigWorldPos;
varying vec3 vSigWorldNormal;
`;

const WORLD_POS_MAIN = /* glsl */ `
{
  vec4 sigLocal = vec4(transformed, 1.0);
  vec3 sigN = objectNormal;
  #ifdef USE_INSTANCING
    sigLocal = instanceMatrix * sigLocal;
    sigN = mat3(instanceMatrix) * sigN;
  #endif
  vSigWorldPos = (modelMatrix * sigLocal).xyz;
  vSigWorldNormal = normalize(mat3(modelMatrix) * sigN);
}
`;

/**
 * World-space dual-wave caustic / prismatic shimmer for submerged, coastal,
 * or refractive surfaces. Zero extra textures or draw calls.
 */
export function applyCausticShimmer<T extends THREE.MeshStandardMaterial>(
  material: T,
  clock: LivingSignatureClock,
  opts: CausticShimmerOptions = {},
): T {
  if (!isGraphicsSliceEnabled('p5') || opts.enabled === false) return material;
  const uniforms = {
    uSigTime: clock.timeUniform,
    uSigMotion: clock.motionUniform,
    uSigColor: { value: new THREE.Color(opts.color ?? 0x76e8f2) },
    uSigStrength: { value: opts.strength ?? 0.24 },
    uSigScale: { value: opts.scale ?? 0.42 },
  };
  material.userData.livingSignature = 'caustic';
  material.customProgramCacheKey = () => 'museum-sig-caustic-1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WORLD_POS_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_POS_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${WORLD_POS_PARS}
uniform float uSigTime;
uniform float uSigMotion;
uniform vec3 uSigColor;
uniform float uSigStrength;
uniform float uSigScale;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  float t = uSigTime * 0.85 * uSigMotion;
  vec2 p = vSigWorldPos.xz * uSigScale;
  float w1 = sin(p.x * 1.7 + t + sin(p.y * 1.3 - t * 0.7));
  float w2 = cos(p.y * 2.1 - t * 0.9 + cos(p.x * 1.5 + t * 0.6));
  float caustic = pow(clamp(0.5 + 0.5 * w1 * w2, 0.0, 1.0), 3.0);
  float upward = smoothstep(-0.15, 0.65, vSigWorldNormal.y);
  totalEmissiveRadiance += uSigColor * caustic * uSigStrength * (0.35 + 0.65 * upward);
}`);
  };
  return material;
}

/**
 * Bounded vertex wind sway anchored near `baseY`. Zero CPU per-leaf work;
 * automatically freezes when `reducedMotion` sets `uSigMotion` to 0.
 */
export function applyFoliageSway<T extends THREE.MeshStandardMaterial>(
  material: T,
  clock: LivingSignatureClock,
  opts: FoliageSwayOptions = {},
): T {
  if (!isGraphicsSliceEnabled('p5') || opts.enabled === false) return material;
  const uniforms = {
    uSigTime: clock.timeUniform,
    uSigMotion: clock.motionUniform,
    uSigAmp: { value: opts.amplitude ?? 0.09 },
    uSigFreq: { value: opts.frequency ?? 1.45 },
    uSigBaseY: { value: opts.baseY ?? 0.0 },
  };
  material.userData.livingSignature = 'sway';
  material.customProgramCacheKey = () => 'museum-sig-sway-1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uSigTime;
uniform float uSigMotion;
uniform float uSigAmp;
uniform float uSigFreq;
uniform float uSigBaseY;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
{
  vec4 sigLocal = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    sigLocal = instanceMatrix * sigLocal;
  #endif
  float lift = clamp((sigLocal.y - uSigBaseY) * 0.45, 0.0, 1.0);
  float phase = uSigTime * uSigFreq * uSigMotion + sigLocal.x * 0.7 + sigLocal.z * 0.55;
  transformed.x += sin(phase) * uSigAmp * lift * uSigMotion;
  transformed.z += cos(phase * 0.83) * uSigAmp * 0.7 * lift * uSigMotion;
}`);
  };
  return material;
}

/**
 * Restrained Fresnel rim + subtle scanline shimmer for optical, portal,
 * musical, and celestial hologram surfaces.
 */
export function applyHologramScan<T extends THREE.MeshStandardMaterial>(
  material: T,
  clock: LivingSignatureClock,
  opts: HologramScanOptions = {},
): T {
  if (!isGraphicsSliceEnabled('p5') || opts.enabled === false) return material;
  const uniforms = {
    uSigTime: clock.timeUniform,
    uSigMotion: clock.motionUniform,
    uSigColor: { value: new THREE.Color(opts.color ?? 0x8ad8ff) },
    uSigStrength: { value: opts.strength ?? 0.28 },
    uSigDensity: { value: opts.density ?? 10.0 },
  };
  material.userData.livingSignature = 'hologram';
  material.customProgramCacheKey = () => 'museum-sig-holo-1';
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WORLD_POS_PARS}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_POS_MAIN}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${WORLD_POS_PARS}
uniform float uSigTime;
uniform float uSigMotion;
uniform vec3 uSigColor;
uniform float uSigStrength;
uniform float uSigDensity;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 viewDir = normalize(cameraPosition - vSigWorldPos);
  float fresnel = pow(1.0 - abs(dot(normalize(vSigWorldNormal), viewDir)), 2.4);
  float scan = 0.65 + 0.35 * sin(vSigWorldPos.y * uSigDensity - uSigTime * 2.4 * uSigMotion);
  totalEmissiveRadiance += uSigColor * fresnel * scan * uSigStrength;
}`);
  };
  return material;
}
