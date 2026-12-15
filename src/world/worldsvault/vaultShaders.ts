import * as THREE from 'three';
import type { ResourceScope } from '../../assets/ResourceScope';
import { WORLDSVAULT_ROUTE, WORLDSVAULT_SPEC } from './routeSpec';
import type { VaultLook } from './vaultLook';

/**
 * WorldsVault optical material system. Every WorldsVault surface is one of a
 * few ShaderMaterial variants over one shared GLSL core:
 *
 *   rock     tunnel walls, floor and the Geode shell: strata, fractures,
 *            luminous mineral fractures, druse glitter, lantern lighting.
 *   crystal  every procedural crystal. OPTICS 0 (economical): faceted body,
 *            Fresnel, analytic environment reflection, depth-dependent
 *            absorption, two-tap fracture parallax. OPTICS 1 (internal
 *            optics): refraction into the body, analytic exit through the
 *            circumscribed prism, one total-internal-reflection bounce,
 *            Beer–Lambert absorption along the actual path, four fracture
 *            samples along it and (optionally) RGB-split exit rays.
 *   thread   Azure Threads: additive soft core and halo (localized glow
 *            instead of a full-screen bloom pass).
 *   facet    the 16 cinematic facets: polished optical surface over recessed
 *            parallax layers; activated imagery sits inside the crystal.
 *   deck     causeway, platform, parapets and plinth: polished dark stone.
 *
 * Optical principles adapted (original GLSL), see
 * docs/worldsvault/CRYSTALLINE_SOURCES.md: Schlick Fresnel, refraction in,
 * exit-face intersection, TIR bounce and per-channel IOR dispersion (Diamond
 * Shader Lab, ehsanwwe/diamond-shader-lab, MIT); Beer–Lambert absorption with
 * σ derived from the body colour, quality as a compile-time define
 * (Gemrenderer, rubjo/gemrenderer, MIT); bounded view-depth sampling of
 * contour-plane fractures (Rock Lab, smithmw7/rock-lab, MIT).
 *
 * No textures, render targets, lights or post-processing passes are created.
 * Every material shares one uniform set (written once per frame by the
 * context); atmosphere is applied in-shader, so the renderer's fog and
 * exposure are never touched.
 */

export interface VaultUniforms {
  readonly uPlayer: { value: THREE.Vector3 };
  /** x: radius, y: strength. */
  readonly uLantern: { value: THREE.Vector2 };
  /** xyz: centre of the illumination sphere, w: its radius. */
  readonly uIllum: { value: THREE.Vector4 };
  readonly uIllumStrength: { value: number };
  readonly uBase: { value: number };
  readonly uActivation: { value: number };
  readonly uTime: { value: number };
  readonly uGlowColor: { value: THREE.Color };
  // Profile-driven (vaultLook.ts) --------------------------------------------
  /** xyz: plinth key light position, w: strength. */
  readonly uCentre: { value: THREE.Vector4 };
  readonly uCentreReach: { value: number };
  readonly uFogColor: { value: THREE.Color };
  readonly uHaze: { value: THREE.Color };
  /** tunnel density, cavern density, abyss density, ceiling density. */
  readonly uFog: { value: THREE.Vector4 };
  readonly uPlatformY: { value: number };
  /** envIntensity, reflectivity, sharpness, absorption. */
  readonly uLook: { value: THREE.Vector4 };
  /** ior, dispersion, internal glow, exposure. */
  readonly uOptic: { value: THREE.Vector4 };
  /** thread intensity, thread halo, ambient, -. */
  readonly uThread: { value: THREE.Vector4 };
  readonly uHot: { value: THREE.Color };
  readonly uViolet: { value: THREE.Color };
  readonly uTints: { value: THREE.Color[] };
  readonly uStoneLight: { value: THREE.Color };
  readonly uStoneDark: { value: THREE.Color };
  readonly uMineral: { value: THREE.Color };
  readonly uDeck: { value: THREE.Color };
  // Azure currents -----------------------------------------------------------
  /** speed (m/s), pulse spacing (m), pulse length (m), pulse frequency (0..1). */
  readonly uFlow: { value: THREE.Vector4 };
  /** branch propagation, residual decay (m), ambient current, motion (0 reduced .. 1). */
  readonly uFlow2: { value: THREE.Vector4 };
  /** spark intensity, frequency, life (s), filament density. */
  readonly uSpark: { value: THREE.Vector4 };
  /** glint density, glint intensity, optical coupling, caustic intensity. */
  readonly uGlint: { value: THREE.Vector4 };
  /** Tunnel trunk currents: centre t on the wall, phase, start s, end s (shared with the geometry). */
  readonly uTrunk: { value: THREE.Vector4[] };
  /** Bridge start (portal) and end (geode centre) in frame B world space. */
  readonly uBridgeStart: { value: THREE.Vector3 };
  readonly uBridgeEnd: { value: THREE.Vector3 };
  /** Under-bridge volumetric glow: rgb = colour, w = strength. */
  readonly uUnderGlow: { value: THREE.Vector4 };
}

const rgb = (c: readonly [number, number, number]) => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.LinearSRGBColorSpace);

export function createVaultUniforms(): VaultUniforms {
  return {
    uPlayer: { value: new THREE.Vector3() },
    uLantern: { value: new THREE.Vector2(20, 0.85) },
    uIllum: { value: new THREE.Vector4(0, 0, 0, 0) },
    uIllumStrength: { value: 0 },
    uBase: { value: WORLDSVAULT_SPEC.vault.illumination.floor },
    uActivation: { value: 0 },
    uTime: { value: 0 },
    uGlowColor: { value: new THREE.Color(0x3fb4ff) },
    uCentre: { value: new THREE.Vector4() },
    uCentreReach: { value: 70 },
    uFogColor: { value: new THREE.Color() },
    uHaze: { value: new THREE.Color() },
    uFog: { value: new THREE.Vector4() },
    uPlatformY: { value: WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1] },
    uLook: { value: new THREE.Vector4() },
    uOptic: { value: new THREE.Vector4() },
    uThread: { value: new THREE.Vector4() },
    uHot: { value: new THREE.Color() },
    uViolet: { value: new THREE.Color() },
    uTints: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] },
    uStoneLight: { value: new THREE.Color() },
    uStoneDark: { value: new THREE.Color() },
    uMineral: { value: new THREE.Color() },
    uDeck: { value: new THREE.Color() },
    uFlow: { value: new THREE.Vector4() },
    uFlow2: { value: new THREE.Vector4(0, 10, 1, 1) },
    uSpark: { value: new THREE.Vector4() },
    uGlint: { value: new THREE.Vector4() },
    uTrunk: { value: Array.from({ length: TRUNKS }, () => new THREE.Vector4(0.5, 0, 1e9, -1e9)) },
    uBridgeStart: { value: new THREE.Vector3(
      WORLDSVAULT_ROUTE.portal.x + WORLDSVAULT_ROUTE.frameBOffset[0],
      WORLDSVAULT_ROUTE.portal.y + WORLDSVAULT_ROUTE.frameBOffset[1],
      WORLDSVAULT_ROUTE.portal.z + WORLDSVAULT_ROUTE.frameBOffset[2],
    ) },
    uBridgeEnd: { value: new THREE.Vector3(
      WORLDSVAULT_ROUTE.geodeCenterWorld[0],
      WORLDSVAULT_ROUTE.geodeCenterWorld[1],
      WORLDSVAULT_ROUTE.geodeCenterWorld[2],
    ) },
    uUnderGlow: { value: new THREE.Vector4(0.055, 0.42, 0.98, 0.78) },
  };
}

/** Number of tunnel trunk currents (also the size of the uTrunk uniform array). */
export const TRUNKS = 20;

/** Write a visual profile into the shared uniforms (cheap; no recompilation). */
export function applyLookUniforms(u: VaultUniforms, look: VaultLook): void {
  u.uGlowColor.value.copy(rgb(look.glowColor));
  u.uHot.value.copy(rgb(look.hotColor));
  u.uViolet.value.copy(rgb(look.violetAccent));
  u.uFogColor.value.copy(rgb(look.fogColor));
  u.uHaze.value.copy(rgb(look.hazeColor));
  u.uFog.value.set(look.tunnelFogDensity, look.cavernFogDensity, look.abyssDensity, look.ceilingDensity);
  u.uLook.value.set(look.envIntensity, look.crystalReflectivity, look.crystalSharpness, look.absorption);
  u.uOptic.value.set(look.ior, look.dispersion, look.internalGlow, look.exposure);
  u.uThread.value.set(look.threadIntensity, look.threadHalo, look.ambient, 0);
  u.uCentreReach.value = look.centreLightReach;
  look.tints.forEach((t, i) => u.uTints.value[i].copy(rgb(t)));
  u.uStoneLight.value.copy(rgb(look.stoneLight));
  u.uStoneDark.value.copy(rgb(look.stoneDark));
  u.uMineral.value.copy(rgb(look.mineralRock));
  u.uDeck.value.copy(rgb(look.deckStone));
  u.uFlow.value.set(look.flowSpeed, look.pulseSpacing, look.pulseLength, look.pulseFrequency);
  u.uFlow2.value.set(look.branchPropagation, look.residualDecay, look.ambientCurrent, u.uFlow2.value.w);
  u.uSpark.value.set(look.sparkIntensity, look.sparkFrequency, look.sparkLife, look.filamentDensity);
  u.uGlint.value.set(look.glintDensity, look.glintIntensity, look.coupling, look.causticIntensity);
  u.uUnderGlow.value.set(
    look.underbridgeGlowColor[0],
    look.underbridgeGlowColor[1],
    look.underbridgeGlowColor[2],
    look.underbridgeGlowStrength,
  );
}

// ── GLSL ─────────────────────────────────────────────────────────────────────

const COMMON = /* glsl */ `
varying vec3 vWorld;
varying vec3 vObj;
varying vec3 vNormal;
uniform vec3 uPlayer;
uniform vec2 uLantern;
uniform vec4 uIllum;
uniform float uIllumStrength;
uniform float uBase;
uniform float uActivation;
uniform float uTime;
uniform vec3 uGlowColor;
uniform vec4 uCentre;
uniform float uCentreReach;
uniform vec3 uFogColor;
uniform vec3 uHaze;
uniform vec4 uFog;
uniform float uPlatformY;
uniform vec4 uLook;
uniform vec4 uOptic;
uniform vec4 uThread;
uniform vec3 uHot;
uniform vec3 uViolet;
uniform vec3 uTints[5];
uniform vec3 uStoneLight;
uniform vec3 uStoneDark;
uniform vec3 uMineral;
uniform vec3 uDeck;
uniform vec3 uBridgeStart;
uniform vec3 uBridgeEnd;
uniform vec4 uUnderGlow;
/** 0: tunnels, 1: the Geode. */
uniform float uSpace;

float h31(vec3 p) {
  p = fract(p * 0.3183099 + vec3(0.71, 0.113, 0.419));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vnoise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}
/**
 * Cellular crack network: x = distance to the nearest feature point, y = distance
 * to the nearest cell border (F2 - F1, the crack), z = the cell's hash. Domain
 * warped by the caller so borders wander like real fractures but stay angular.
 */
vec3 cellular(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  float d1 = 8.0;
  float d2 = 8.0;
  float id = 0.0;
  for (int z = -1; z <= 1; z++) {
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec3 g = vec3(float(x), float(y), float(z));
        vec3 o = vec3(h31(i + g), h31(i + g + 17.1), h31(i + g + 31.7));
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < d1) { d2 = d1; d1 = d; id = h31(i + g + 5.3); }
        else if (d < d2) { d2 = d; }
      }
    }
  }
  return vec3(sqrt(d1), sqrt(d2) - sqrt(d1), id);
}

/**
 * Planar internal fractures (quartz cleavage and healed cracks): three seeded
 * planes per crystal, intersected analytically with the internal ray, so they
 * stay straight and parallax exactly. q0/dir/len are in units of the crystal
 * radius. Returns (sheet light, thin-film hue 0..1).
 */
vec2 planarFractures(vec3 q0, vec3 dir, float len, float seed) {
  float acc = 0.0;
  float hue = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec3 n = normalize(vec3(h31(vec3(seed, fi, 1.3)), h31(vec3(seed, fi, 2.7)), h31(vec3(seed, fi, 3.1))) - 0.5 + 1e-3);
    float d = (h31(vec3(seed, fi, 4.9)) - 0.5) * 1.3;
    float dn = dot(dir, n);
    float t = (d - dot(q0, n)) / (abs(dn) > 1e-3 ? dn : 1e-3);
    if (t > 0.0 && t < len) {
      vec3 hit = q0 + dir * t;
      float extent = smoothstep(0.42, 0.62, vnoise(hit * 1.6 + seed * 3.0));
      float sheen = min(1.0 / max(abs(dn), 0.08), 7.0) * 0.16;
      float w = extent * sheen * exp(-t * 0.45);
      acc += w;
      hue += w * fract(abs(dn) * 2.3 + seed * 0.37);
    }
  }
  return vec2(acc, acc > 1e-4 ? hue / acc : 0.0);
}

uniform vec4 uFlow;
uniform vec4 uFlow2;
uniform vec4 uSpark;
uniform vec4 uGlint;

float h11(float x) {
  return fract(sin(x * 91.3458 + 47.123) * 47453.5453);
}

/**
 * The Azure current model, shared by threads, crystals, rock, deck inlays and
 * sparks. A current is a path with a cumulative arc-length coordinate x (m).
 * Light travels toward +x at the current's speed; pulse slots are spaced
 * along it and only some carry a concentrated pulse (irregular, never
 * synchronised: every current has its own speed, spacing and phase). Branches
 * continue the trunk's coordinate from the junction (so a pulse divides there)
 * and gate each pulse with their own seed (branch propagation).
 * Returns x: concentrated packet, y: residual glow behind a passed pulse,
 * z: continuous ambient current. Reduced motion replaces the travelling
 * packets with their steady average.
 */
vec3 currentAt(float id, float x, float branchSeed) {
  float spacing = uFlow.y * (0.75 + 0.5 * h11(id * 1.37 + 0.5));
  float speed = uFlow.x * (0.8 + 0.4 * h11(id * 2.11 + 1.7));
  float u = (x - speed * uTime - h11(id * 3.7) * spacing) / spacing;
  float n = floor(u + 0.5);
  float d = (u - n) * spacing;
  float gate = 1.0 - uFlow.w;
  float kp = d < 0.0 ? n : n + 1.0;
  float aliveN = step(gate, h11(n * 13.17 + id * 7.31));
  float aliveP = step(gate, h11(kp * 13.17 + id * 7.31));
  if (branchSeed > 0.0) {
    aliveN *= step(1.0 - uFlow2.x, h11(n * 5.71 + branchSeed));
    aliveP *= step(1.0 - uFlow2.x, h11(kp * 5.71 + branchSeed));
  }
  float L = uFlow.z;
  // Comet profile: a bright head, a longer tail behind it.
  float packet = aliveN * (d > 0.0 ? exp(-d * d / (L * L * 0.35)) : exp(d / (L * 1.8)));
  float dp = d < 0.0 ? -d : spacing - d;
  float residual = aliveP * exp(-dp / uFlow2.y);
  float m = uFlow2.w;
  float steady = uFlow.w * L * 1.6 / spacing;
  return vec3(mix(steady, packet, m), mix(steady * 0.6, residual, m), uFlow2.z);
}
float energyOf(vec3 c) {
  return c.x + 0.4 * c.y;
}
/** Cheap travelling caustic web (two warped value-noise layers, ridge of their difference). */
float causticAt(vec3 p) {
  float t = uTime * 0.5 * uFlow2.w;
  float a = vnoise(p * 1.4 + vec3(0.0, t, t * 0.6));
  float b = vnoise(p * 1.4 * 1.73 + vec3(5.2, -t * 0.8, 1.3));
  return pow(1.0 - abs(a - b), 7.0);
}

/** Progressive illumination wave from the Geode centre (spec: reveal along the causeway). */
float waveAt(vec3 w) {
  float dC = distance(w, uIllum.xyz);
  return uIllumStrength * (1.0 - smoothstep(uIllum.w - 36.0, uIllum.w + 6.0, dC));
}
float lanternAt(vec3 w) {
  float d = distance(w, uPlayer);
  return uLantern.y * (1.0 - smoothstep(uLantern.x * 0.15, uLantern.x, d)) / (1.0 + d * d * 0.010);
}
float centreAt(vec3 w) {
  float d = distance(w, uCentre.xyz) / uCentreReach;
  return uCentre.w / (1.0 + d * d * 3.0);
}

const vec3 LANTERN_COLOR = vec3(1.0, 0.93, 0.84);
const vec3 CENTRE_COLOR = vec3(0.55, 0.78, 1.0);

vec3 lightDiffuse(vec3 N, vec3 w, float wrap) {
  vec3 L1 = normalize(uPlayer - w);
  vec3 L2 = normalize(uCentre.xyz - w);
  float l1 = max(dot(N, L1) + wrap, 0.0) / (1.0 + wrap);
  float l2 = max(dot(N, L2) + wrap * 0.5, 0.0) / (1.0 + wrap * 0.5);
  return LANTERN_COLOR * lanternAt(w) * l1 + CENTRE_COLOR * centreAt(w) * l2;
}
/** Blinn speculars from the lantern and the plinth light, Schlick-weighted. */
vec3 lightSpec(vec3 N, vec3 V, vec3 w, float sharp, float f0) {
  vec3 L1 = normalize(uPlayer - w);
  vec3 L2 = normalize(uCentre.xyz - w);
  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  float n = 0.12 + sharp * 0.012;
  float s1 = pow(max(dot(N, H1), 0.0), sharp) * n * (f0 + (1.0 - f0) * pow(1.0 - max(dot(V, H1), 0.0), 5.0)) * step(0.0, dot(N, L1));
  float s2 = pow(max(dot(N, H2), 0.0), sharp) * n * (f0 + (1.0 - f0) * pow(1.0 - max(dot(V, H2), 0.0), 5.0)) * step(0.0, dot(N, L2));
  return LANTERN_COLOR * lanternAt(w) * s1 * 4.0 + CENTRE_COLOR * centreAt(w) * s2 * 6.0;
}

/**
 * Analytic environment seen in reflections and through crystals: a dark
 * mineral sphere with faint luminous veins, brighter around the horizon of the
 * illuminated Geode, darkest below (the abyss). No texture or PMREM.
 */
vec3 vaultEnv(vec3 d) {
  float up = d.y;
  float lit = mix(0.16, 0.25 + 0.75 * uIllumStrength, uSpace);
  vec3 c = mix(uMineral * 0.25, uMineral * 0.9 + uHaze * 0.6 * lit, smoothstep(-0.7, 0.25, up));
  c *= mix(1.0, 0.25, smoothstep(0.1, -0.8, up));
  float az = atan(d.z, d.x);
  float drift = uTime * 0.035 * uFlow2.w;
  float band = pow(0.5 + 0.5 * sin(az * 7.0 + up * 5.0 + sin(az * 3.0 + up * 2.0) * 2.0 - drift * 7.0), 28.0);
  float band2 = pow(0.5 + 0.5 * sin(az * 13.0 - up * 9.0 + 1.7 + drift * 11.0), 44.0);
  float horizon = exp(-abs(up + 0.05) * 6.0);
  c += uGlowColor * (band * 0.30 + band2 * 0.18) * lit * (0.3 + horizon);
  c += uHaze * horizon * lit * 1.4;
  return c * uLook.x;
}

/** Analytic ray integral through an axis-aligned Gaussian ellipsoid volume. */
float rayGaussianVolume(vec3 ro, vec3 rd, float maxT, vec3 center, vec3 invRadius) {
  vec3 q = (ro - center) * invRadius;
  vec3 v = rd * invRadius;
  float vv = dot(v, v);
  if (vv < 1e-8) return 0.0;
  float qv = dot(q, v);
  float qq = dot(q, q);
  float b2 = max(0.0, qq - (qv * qv) / vv);
  float perp = exp(-b2);
  float s = sqrt(vv);
  float u0 = (qv / vv) * s;
  float u1 = (maxT + qv / vv) * s;
  float e0 = sign(u0) * sqrt(1.0 - exp(-1.26 * u0 * u0));
  float e1 = sign(u1) * sqrt(1.0 - exp(-1.26 * u1 * u1));
  return perp * max(0.0, e1 - e0) * (0.8862 / max(s, 1e-4));
}

/** In-shader atmospheric perspective: extinction plus faint lit haze; height terms deepen the abyss. */
vec3 vaultFog(vec3 col, vec3 w) {
  vec3 delta = w - cameraPosition;
  float dist = length(delta);
  float tau = dist * mix(uFog.x, uFog.y, uSpace);
  float below = max(0.0, uPlatformY - w.y);
  float above = max(0.0, w.y - uPlatformY - 12.0);
  tau += uSpace * (uFog.z * below * (dist / (dist + 30.0)) + uFog.w * above * (dist / (dist + 60.0)));
  float T = exp(-tau);
  float level = exp(-abs(w.y - uPlatformY) / 55.0) * exp(-below / 40.0);
  vec3 haze = uFogColor + uHaze * uSpace * level * (0.45 + 0.55 * uIllumStrength) * (1.0 + 0.4 * uActivation);
  vec3 outCol = col * T + haze * (1.0 - T);
  if (uSpace > 0.5 && dist > 1.0 && uUnderGlow.w > 0.001) {
    vec3 rd = delta / dist;
    vec3 underCenter = mix(uBridgeStart, uBridgeEnd, 0.54) + vec3(0.0, -19.0, 0.0);
    vec3 behindCenter = mix(uBridgeStart, uBridgeEnd, 0.75) + vec3(0.0, -14.0, 0.0);
    float vUnder = rayGaussianVolume(cameraPosition, rd, min(dist, 220.0), underCenter, vec3(1.0 / 48.0, 1.0 / 20.0, 1.0 / 48.0));
    float vBehind = rayGaussianVolume(cameraPosition, rd, min(dist, 240.0), behindCenter, vec3(1.0 / 52.0, 1.0 / 22.0, 1.0 / 52.0));
    float pathGate = smoothstep(8.0, 42.0, dist);
    float abyssPreserve = exp(-max(0.0, below - 55.0) / 34.0);
    float illumGate = (0.58 + 0.42 * uIllumStrength) * (1.0 + 0.22 * uActivation);
    float vol = (vUnder * 0.020 + vBehind * 0.008) * pathGate * abyssPreserve * illumGate * uUnderGlow.w;
    outCol += uUnderGlow.rgb * vol * (0.35 + 0.65 * T);
  }
  return outCol;
}
/** Extinction only (additive emitters). */
float vaultTransmit(vec3 w) {
  float dist = distance(w, cameraPosition);
  float tau = dist * mix(uFog.x, uFog.y, uSpace);
  float below = max(0.0, uPlatformY - w.y);
  float above = max(0.0, w.y - uPlatformY - 12.0);
  tau += uSpace * (uFog.z * below * (dist / (dist + 30.0)) + uFog.w * above * (dist / (dist + 60.0)));
  return exp(-tau);
}

vec4 vaultOut(vec3 col) {
  return vec4(col * uOptic.w, 1.0);
}
`;

// Vertex -----------------------------------------------------------------------

const VERTEX = /* glsl */ `
varying vec3 vWorld;
varying vec3 vObj;
varying vec3 vNormal;
#ifdef VAULT_ROCK
attribute vec3 aRock;
attribute vec2 aWall;
varying vec3 vRock;
varying vec2 vWall;
#endif
#ifdef VAULT_CRYSTAL
attribute vec4 aAxis;
attribute vec4 aOrigin;
attribute vec4 aMeta;
varying vec3 vAxis;
varying vec4 vOrig;
varying vec4 vMeta;
varying float vRad;
attribute vec4 aFlow;
varying vec4 vFlow;
#endif
#ifdef VAULT_THREAD
attribute vec4 aVein;
attribute vec4 aFlow;
varying vec4 vVein;
varying vec4 vFlow;
#endif
#ifdef VAULT_FACET
attribute vec4 aFacet;
attribute vec4 aTangent;
varying vec4 vFacet;
varying vec4 vTangent;
#endif
#ifdef VAULT_DECK
attribute vec3 aDeck;
varying vec3 vDeck;
#endif
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vObj = position;
  vNormal = normalize(mat3(modelMatrix) * normal);
#ifdef VAULT_ROCK
  vRock = aRock;
  vWall = aWall;
#endif
#ifdef VAULT_CRYSTAL
  vAxis = normalize(mat3(modelMatrix) * aAxis.xyz);
  vOrig = vec4((modelMatrix * vec4(aOrigin.xyz, 1.0)).xyz, aOrigin.w);
  vMeta = aMeta;
  vRad = aAxis.w;
  vFlow = aFlow;
#endif
#ifdef VAULT_THREAD
  vVein = aVein;
  vFlow = aFlow;
#endif
#ifdef VAULT_FACET
  vFacet = aFacet;
  vTangent = vec4(normalize(mat3(modelMatrix) * aTangent.xyz), aTangent.w);
#endif
#ifdef VAULT_DECK
  vDeck = aDeck;
#endif
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

// Fragment ---------------------------------------------------------------------

const ROCK = /* glsl */ `
varying vec3 vRock;
varying vec2 vWall;
uniform vec4 uTrunk[${TRUNKS}];
/**
 * Optical coupling in the tunnel walls: the twenty trunk currents are
 * evaluated at this wall point (s, t); light spills into the mineral around a
 * Thread as a pulse passes and decays behind it, with a faint caustic web.
 */
float wallEnergy(float s, float t) {
  float e = 0.0;
  for (int i = 0; i < ${TRUNKS}; i++) {
    vec4 k = uTrunk[i];
    if (s < k.z || s > k.w) continue;
    float ti = clamp(k.x + 0.1 * sin(s * 0.05 + k.y) + 0.04 * sin(s * 0.17 + k.y * 2.0), 0.1, 0.9);
    float dt = (t - ti) * 13.0;
    float w = exp(-dt * dt * 1.6);
    if (w < 0.02) continue;
    float grow = clamp((s - k.z) / 40.0, 0.0, 1.0) * clamp((k.w - s) / 30.0 + step(466.0, k.w), 0.0, 1.0);
    vec3 c = currentAt(float(i), s, 0.0);
    e += w * grow * (c.x + 0.45 * c.y);
  }
  return e;
}
void main() {
  vec3 p = vObj;
  float m = vRock.x;
  float floorKind = vRock.z;
  vec3 V = normalize(cameraPosition - vWorld);
  float scale = mix(1.0, 0.45, uSpace);
  // Geology: warped strata with dark seams, low-frequency grain.
  float warp = vnoise(p * 0.07) * 3.2 + vnoise(p * 0.21) * 0.9;
  float layer = (p.y + warp) / mix(1.55, 4.2, uSpace);
  float band = fract(layer);
  float seam = smoothstep(0.0, 0.06, band) * smoothstep(1.0, 0.92, band);
  float layerTone = h31(vec3(floor(layer), 3.7, 1.1));
  float grain = vnoise(p * 1.7) * 0.65 + vnoise(p * 4.1) * 0.35;
  // Angular fracture network (cellular borders, gently warped).
  vec3 cp = p * 0.62 * scale + (vec3(vnoise(p * 0.5), vnoise(p * 0.5 + 9.1), vnoise(p * 0.5 + 4.2)) - 0.5) * 0.9;
  vec3 cell = cellular(cp);
  float aa = fwidth(cell.y) + 1e-4;
  // Only some cell borders are open fractures: a network that breaks off, never a tiled lattice.
  float open = smoothstep(0.42, 0.62, vnoise(cp * 0.9 + 13.0));
  float crack = (1.0 - smoothstep(0.006, 0.022 + aa, cell.y)) * open;
  float cellTone = cell.z;
  vec3 stone = mix(uStoneDark, uStoneLight, clamp(layerTone * 0.45 + grain * 0.35 + cellTone * 0.2 + vRock.y * 0.15, 0.0, 1.0));
  stone *= mix(0.65, 1.0, seam) * (1.0 - crack * 0.38);
  vec3 mineral = uMineral * (0.75 + grain * 0.35 + cellTone * 0.3) * (1.0 - crack * 0.4);
  vec3 geodeCrystal = vec3(0.05, 0.13, 0.32) * (0.65 + cellTone * 0.55 + grain * 0.2);
  mineral = mix(mineral, geodeCrystal, uSpace * 0.72);
  vec3 albedo = mix(stone, mineral, smoothstep(0.0, 1.0, m));
  if (floorKind > 0.5) albedo = mix(albedo * 1.2, uDeck * 1.3, m * 0.6) * (0.9 + grain * 0.2);

  // Normal: smooth rock early, planar crystalline facets as the mineral grows; low-frequency relief.
  vec3 flatN = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  vec3 N = normalize(vNormal);
  if (dot(N, V) < 0.0) N = -N;
  if (dot(flatN, V) < 0.0) flatN = -flatN;
  N = normalize(mix(N, flatN, 0.2 + 0.7 * m));
  // Each fracture-bounded cell is its own slightly tilted plate in mineral rock.
  vec3 plate = (vec3(h31(vec3(cellTone * 91.0)), h31(vec3(cellTone * 57.0 + 3.0)), h31(vec3(cellTone * 33.0 + 7.0))) - 0.5);
  N = normalize(N + plate * mix(0.35, 0.68, uSpace) * m);
  float hgt = grain * 0.5 + (1.0 - seam) * 0.6 + crack * 0.3;
  vec3 dpx = dFdx(vWorld);
  vec3 dpy = dFdy(vWorld);
  vec3 r1 = cross(dpy, N);
  vec3 r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
  N = normalize(abs(det) * N - grad * mix(0.35, 0.15, m) * (1.0 - floorKind * 0.6));

  vec3 lit = lightDiffuse(N, vWorld, 0.25) + vec3(uThread.z + uBase * 0.5);
  vec3 col = albedo * lit;
  float NdV = max(dot(N, V), 0.0);
  float F = 0.03 + 0.97 * pow(1.0 - NdV, 5.0);
  col += lightSpec(N, V, vWorld, mix(14.0, 110.0, m), 0.03) * mix(0.15, 1.0, m);
  col += vaultEnv(reflect(-V, N)) * F * m * mix(0.6, 1.35, uSpace);
  // Druse glitter: sparse tiny crystal points on mineral surfaces (faded before they alias).
  vec3 gp = p * mix(5.0, 1.8, uSpace);
  vec3 gc = floor(gp);
  float gh = h31(gc + 11.0);
  vec3 gn = normalize(N + (vec3(h31(gc), h31(gc + 3.1), h31(gc + 7.3)) - 0.5) * 1.3);
  float gpx = 1.0 / max(length(fwidth(gp)), 1e-4);
  vec3 toL = normalize(mix(uPlayer, uCentre.xyz, uSpace) - vWorld);
  // Each glint is a small point within its cell (never the cell's square).
  vec3 jit = vec3(h31(gc + 1.7), h31(gc + 2.9), h31(gc + 4.1)) * 0.6 + 0.2;
  float spot = 1.0 - smoothstep(0.06, 0.12, length(fract(gp) - jit));
  float glit = pow(max(dot(reflect(-V, gn), toL), 0.0), 180.0) * step(mix(0.8, 0.42, uSpace), gh) * spot * smoothstep(1.5, 5.0, gpx) * m;
  col += mix(LANTERN_COLOR, CENTRE_COLOR, uSpace) * glit * (lanternAt(vWorld) * 2.0 + centreAt(vWorld) * 4.0 + uSpace * waveAt(vWorld) * 0.4);
  // Luminous mineral fractures: regional, faint in rock, stronger as it turns crystalline.
  float region = smoothstep(0.62, 0.82, vnoise(p * 0.11 * scale + 5.0));
  float emit = (0.2 + lanternAt(vWorld) * 0.7 + waveAt(vWorld) * 0.8) * uThread.x;
  float glowLine = (1.0 - smoothstep(0.0, 0.018 + aa, cell.y)) * open;
  col += uGlowColor * glowLine * region * smoothstep(0.15, 0.9, m) * emit * mix(0.4, 0.22, uSpace);
  if (uSpace < 0.5 && vWall.y >= 0.0) {
    float e = wallEnergy(vWall.x, vWall.y) * uGlint.z;
    float cst = causticAt(p) * uGlint.w;
    col += mix(uGlowColor, uHot, 0.15) * e * (0.03 + 0.14 * m) * (0.5 + cst * 1.4);
    col += mix(LANTERN_COLOR, CENTRE_COLOR, 0.5) * glit * e * 2.0;
  }
  // The deep light pool: a faint azure glow far below the platform. The abyss's
  // extinction leaves only a dim glow, against which spires and the keel read
  // as receding silhouettes (vertical depth without lighting the abyss).
  float deep = uSpace * smoothstep(-55.0, -124.0, vWorld.y - uPlatformY);
  col += uGlowColor * deep * deep * (0.7 + 0.6 * vnoise(p * 0.05)) * (0.9 + 0.9 * uIllumStrength);
  gl_FragColor = vaultOut(vaultFog(col, vWorld));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const CRYSTAL = /* glsl */ `
varying vec3 vAxis;
varying vec4 vOrig;
varying vec4 vMeta;
varying float vRad;
varying vec4 vFlow;

/** Energy of this crystal's coupled current at a point along its c-axis (0 when uncoupled). */
float crystalEnergy(float alongAxis) {
  if (vFlow.w < 0.01) return 0.0;
  return energyOf(currentAt(vFlow.x, vFlow.y + alongAxis * vFlow.z, 0.0)) * vFlow.w;
}

/**
 * Ray against a phantom: an inner prism (cylinder about the c-axis of radius
 * k·r) capped below the tip. Returns (entry t, length inside, sheen at entry).
 */
vec3 phantom(vec3 rel, vec3 T, float k, float top) {
  float along = dot(rel, vAxis);
  vec3 p0 = rel - vAxis * along;
  vec3 d = T - vAxis * dot(T, vAxis);
  float a = max(dot(d, d), 1e-5);
  float b = dot(p0, d);
  float rr = vRad * k;
  float c = dot(p0, p0) - rr * rr;
  float disc = b * b - a * c;
  if (disc <= 0.0) return vec3(-1.0, 0.0, 0.0);
  float sq = sqrt(disc);
  float t0 = (-b - sq) / a;
  float t1 = (-b + sq) / a;
  float ta = dot(T, vAxis);
  // Cap: the phantom's own termination sits at "top" along the axis.
  float tCap = ta > 1e-3 ? (top - along) / ta : 1e9;
  if (ta < -1e-3) t0 = max(t0, (top - along) / ta);
  t1 = min(t1, tCap);
  if (t1 <= max(t0, 0.0)) return vec3(-1.0, 0.0, 0.0);
  vec3 hit = rel + T * max(t0, 0.0);
  vec3 n = normalize(hit - vAxis * dot(hit, vAxis) + 1e-5);
  float sheen = min(1.0 / max(abs(dot(T, n)), 0.12), 6.0);
  return vec3(max(t0, 0.0), t1 - max(t0, 0.0), sheen);
}

void main() {
  float kind = mod(vMeta.x, 8.0);
  int tint = int(floor(vMeta.x / 8.0 + 0.01));
  vec3 body = uTints[0];
  if (tint == 1) body = uTints[1]; else if (tint == 2) body = uTints[2]; else if (tint == 3) body = uTints[3]; else if (tint == 4) body = uTints[4];
  float seed = vMeta.y * 37.0;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 rel = vWorld - vOrig.xyz;
  float along = dot(rel, vAxis);
  float h01 = clamp(along / max(vOrig.w, 1e-3), 0.0, 1.0);
  bool prismFace = kind < 0.5;
  bool fractureFace = kind > 1.5 && kind < 2.5;
  vec3 N = normalize(vNormal);
  // Surface character: horizontal growth striations on prism faces (quartz's
  // signature), conchoidal ripples on fresh fractures, mirror terminations.
  float strFreq = 6.2831 / max(vRad * 0.085, 0.004);
  float strPx = 1.0 / max(fwidth(along * strFreq / 6.2831), 1e-4);
  if (prismFace) {
    float st = sin(along * strFreq + vnoise(rel / vRad * 2.0 + seed) * 2.5);
    N = normalize(N + vAxis * st * 0.028 * smoothstep(1.5, 4.0, strPx));
  } else if (fractureFace) {
    float ring = sin(length(rel - vAxis * vOrig.w) / vRad * 22.0 + seed);
    N = normalize(N + (rel / max(length(rel), 1e-3)) * ring * 0.08);
  }
  float NdV = max(dot(N, V), 1e-3);
  float ior = uOptic.x;
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0) * uLook.y;
  float F = min(f0 + (1.0 - f0) * pow(1.0 - NdV, 5.0), 0.96);
  vec3 sigma = -log(max(body, vec3(0.004))) / max(vRad * 2.2, 0.05) * uLook.w;
  vec3 T = refract(-V, N, 1.0 / ior);
  float emitGate = 0.3 + 0.25 * uSpace + lanternAt(vWorld) * 1.2 + waveAt(vWorld) * 1.1;
  float glowAmt = vMeta.z * uOptic.z * emitGate;
  // Energy from the coupled Azure current: it rises through the crystal from its root.
  float eHere = crystalEnergy(along);
  float eRoot = crystalEnergy(0.0);
  float path;
  float fr;
  float frHue;
  float veil;
  float smoky = 0.0;
  vec3 phantomGlow = vec3(0.0);
  vec3 filament = vec3(0.0);
  vec3 exitRad;
#if OPTICS == 1
  vec3 p0 = rel - vAxis * along;
  vec3 d = T - vAxis * dot(T, vAxis);
  float a = max(dot(d, d), 1e-5);
  float b = dot(p0, d);
  float c = dot(p0, p0) - vRad * vRad * 1.1;
  float t = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
  float ta = dot(T, vAxis);
  float tTop = ta > 1e-3 ? (vOrig.w - along) / ta : 1e9;
  bool viaTop = tTop < t;
  t = clamp(min(t, tTop), 0.02 * vRad, 4.0 * vRad);
  vec3 ex = rel + T * t;
  vec3 exitN = viaTop ? vAxis : normalize(ex - vAxis * dot(ex, vAxis) + 1e-5);
  vec3 Tout = refract(T, -exitN, ior);
  path = t;
  vec3 T2 = T;
  if (dot(Tout, Tout) < 1e-4) {
    T2 = reflect(T, exitN);
    path += vRad * 1.2;
    Tout = T2;
  }
  vec2 fx = planarFractures(rel / vRad, T, path / vRad, seed);
  fr = fx.x;
  frHue = fx.y;
  veil = 0.0;
  float incl = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = (float(i) + 0.5) / 4.0;
    vec3 q = (rel + T * t * k) / vRad;
    veil += smoothstep(0.55, 0.85, vnoise(q * 1.8 + seed));
    // Mineral inclusions: sparse dark specks suspended in the body.
    incl += 1.0 - smoothstep(0.05, 0.11, length(fract(q * 3.1 + seed) - vec3(h31(floor(q * 3.1 + seed)), h31(floor(q * 3.1 + seed) + 2.0), h31(floor(q * 3.1 + seed) + 4.0))));
  }
  veil *= 0.25;
  incl *= 0.25 * step(0.4, h11(seed));
  // Growth zones: two phantom crystals inside the body. Their outlines catch
  // the light (thin-film sheen) and the region inside them is smoky, so the
  // termination above the phantom stays clear.
  vec3 ph1 = phantom(rel, T, 0.62, vOrig.w * 0.68);
  vec3 ph2 = phantom(rel, T, 0.34, vOrig.w * 0.45);
  if (ph1.x >= 0.0 && ph1.x < path) {
    phantomGlow += mix(uHot, uViolet, 0.25) * ph1.z * 0.05 * exp(-ph1.x / vRad);
    smoky += min(ph1.y, path - ph1.x) * 0.55;
  }
  if (ph2.x >= 0.0 && ph2.x < path) {
    phantomGlow += uGlowColor * ph2.z * 0.045 * exp(-ph2.x / vRad);
    smoky += min(ph2.y, path - ph2.x) * 0.9;
  }
  // The luminous filament threaded through the crystal along its c-axis: the
  // closest approach of the refracted view ray to the axis (seen through the
  // crystal, so it bends with the view), carrying the coupled current.
  if (vFlow.w > 0.01) {
    vec3 w0 = rel;
    float bb = dot(T, vAxis);
    float dd = dot(T, w0);
    float ee = dot(vAxis, w0);
    float den = max(1.0 - bb * bb, 1e-4);
    float tc = clamp((bb * ee - dd) / den, 0.0, path);
    float ac = clamp(dot(w0 + T * tc, vAxis), 0.0, vOrig.w * 0.9);
    float dist = length(w0 + T * tc - vAxis * ac);
    float wcore = vRad * 0.05;
    float core = exp(-dist * dist / (wcore * wcore));
    float halo = exp(-dist * dist / (wcore * wcore * 16.0));
    float eF = crystalEnergy(ac);
    filament = mix(uGlowColor, uHot, clamp(eF * 0.7, 0.0, 1.0)) * (core * (0.04 + 2.4 * eF) + halo * 0.6 * eF) * vFlow.w * exp(-sigma * tc * 0.6);
  }
  #ifdef DISPERSION
    vec3 TR = refract(T, -exitN, ior - uOptic.y);
    vec3 TB = refract(T, -exitN, ior + uOptic.y);
    if (dot(TR, TR) < 1e-4) TR = T2;
    if (dot(TB, TB) < 1e-4) TB = T2;
    exitRad = vec3(vaultEnv(TR).r, vaultEnv(Tout).g, vaultEnv(TB).b);
  #else
    exitRad = vaultEnv(Tout);
  #endif
  veil += incl * -0.5;
#else
  path = vRad * (0.7 + 1.6 * NdV);
  vec2 fx = planarFractures(rel / vRad, T, path / vRad, seed);
  fr = fx.x;
  frHue = fx.y;
  veil = smoothstep(0.55, 0.85, vnoise((rel + T * vRad * 0.8) / vRad * 1.8 + seed)) * 0.5;
  // Economical growth zoning: a smoky core below a clear termination.
  float radial = length(rel - vAxis * along) / vRad;
  smoky = (1.0 - smoothstep(0.35, 0.7, radial)) * (1.0 - smoothstep(0.55, 0.8, h01)) * vRad * 0.6;
  exitRad = vaultEnv(T) * 0.6;
#endif
  // Variable absorption: smoky growth zones deepen toward smoky-brown.
  vec3 absorb = exp(-sigma * path - vec3(1.2, 1.35, 1.6) * smoky / max(vRad, 1e-3) * 0.8);
  float root = exp(-max(along, 0.0) / max(vOrig.w * 0.35, 0.05));
  vec3 film = mix(uGlowColor, mix(uHot, uViolet, step(0.62, frHue)), smoothstep(0.25, 0.9, frHue) * 0.7);
  // Coupled energy brightens fractures, veils and the root (light travelling THROUGH the crystal),
  // with a translucency lobe toward the energised root (fast SSS approximation).
  vec3 Lr = normalize(vOrig.xyz - vWorld + 1e-4);
  float sss = pow(clamp(dot(V, -normalize(Lr + N * 0.25)), 0.0, 1.0), 2.0) * 1.5 + 0.3;
  float eAmp = uGlint.z * (eHere * 1.4 + eRoot * root * 1.2);
  vec3 innerGlow = glowAmt * (film * fr * 1.6 + uGlowColor * (root * 0.9 + veil * 0.35))
    + film * fr * eAmp * 1.8 + mix(uGlowColor, uHot, 0.3) * (veil * 0.6 + root * 0.8) * eAmp * sss * 0.6;
  if (tint == 4) innerGlow = mix(innerGlow, uViolet * (glowAmt + eAmp) * (fr + root * 0.6), 0.7);
  vec3 transmitted = (exitRad * 0.45 + innerGlow + phantomGlow * (emitGate + eAmp * 2.0)) * absorb + filament;
  float cloud = tint == 2 ? 0.06 : (tint == 3 ? 0.22 : (tint == 1 ? 0.16 : 0.09));
  if (fractureFace) cloud += 0.25;
  vec3 diffuse = mix(body, vec3(0.7), 0.25) * cloud * (lightDiffuse(N, vWorld, 0.3) + vec3(uThread.z * 1.5));
  vec3 refl = vaultEnv(reflect(-V, N)) * (1.0 + eAmp * 0.6);
  float sharp = fractureFace ? uLook.z * 0.12 : uLook.z;
  vec3 spec = lightSpec(N, V, vWorld, sharp, f0) * 1.6;
  // Object-space microfacet glints (stable: cells are attached to the crystal,
  // filtered out before they shrink below ~2 px so they never shimmer).
  vec3 gq = rel / max(vRad * 0.2, 1e-3) + seed;
  vec3 gc = floor(gq);
  float gpx = 1.0 / max(length(fwidth(gq)), 1e-4);
  float glint = 0.0;
  if (h31(gc + 9.1) < uGlint.x && gpx > 1.2 && !fractureFace) {
    vec3 jit = vec3(h31(gc + 1.7), h31(gc + 2.9), h31(gc + 4.1)) * 0.6 + 0.2;
    float spot = 1.0 - smoothstep(0.05, 0.11, length(fract(gq) - jit));
    vec3 mN = normalize(N + (vec3(h31(gc), h31(gc + 3.1), h31(gc + 7.3)) - 0.5) * 0.35);
    vec3 R = reflect(-V, mN);
    float gL = pow(max(dot(R, normalize(uPlayer - vWorld)), 0.0), 900.0) * lanternAt(vWorld) * 3.0;
    float gC = pow(max(dot(R, normalize(uCentre.xyz - vWorld)), 0.0), 900.0) * centreAt(vWorld) * 5.0;
    // The coupled current is a moving light source: glints fire as energy passes.
    float gE = pow(max(dot(R, Lr), 0.0), 220.0) * (eRoot + eHere) * 6.0 * uGlint.z;
    glint = (gL + gC + gE) * spot * smoothstep(1.2, 3.0, gpx) * uGlint.y;
  }
  float edge = pow(1.0 - NdV, 3.0);
  vec3 col = transmitted * (1.0 - F) + diffuse + refl * F + spec + mix(CENTRE_COLOR, uHot, 0.5) * glint
    + uGlowColor * edge * (emitGate * 0.06 * (0.5 + vMeta.z) + eAmp * 0.25);
  if (fractureFace) col += innerGlow * 0.3 * (1.0 - F);
  if (kind > 2.5 && kind < 3.5) col += (refl * 0.6 + spec * 0.8 + innerGlow * 0.25 + uHot * eAmp * 0.15);
  gl_FragColor = vaultOut(vaultFog(col, vWorld));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const THREAD = /* glsl */ `
varying vec4 vVein;
varying vec4 vFlow;
void main() {
  // vVein  x: across (-1..1 over the halo), y: arc length (m), z: intensity, w: core half-width fraction.
  // vFlow  x: current id, y: branch seed (0 trunk), z: junction coordinate, w: branch lag.
  float x = vVein.x;
  float w = max(vVein.w, 0.02);
  // Branches continue the trunk's coordinate from the junction and run a little slower.
  float xf = vVein.y - (vVein.y - vFlow.z) * vFlow.w;
  vec3 cur = currentAt(vFlow.x, xf, vFlow.y);
  float motion = uFlow2.w;
  float core = exp(-x * x / (w * w) * 2.2);
  float halo = exp(-x * x * 4.0);
  // A: continuous streaming — fine currents travel along the path.
  float stream = vnoise(vec3((xf - uTime * uFlow.x * 0.55 * motion) * 0.45, vFlow.x * 3.1, 0.0));
  float streak = smoothstep(0.45, 0.85, stream);
  // C: microfilaments — fine strands inside the halo, each streaming at its own speed.
  float fil = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float off = (h11(vFlow.x * 3.3 + fi) - 0.5) * 1.1;
    float line = exp(-pow((x - off) / max(w * 0.55, 0.03), 2.0));
    float flow = smoothstep(0.5, 0.9, vnoise(vec3((xf - uTime * uFlow.x * (0.35 + 0.2 * fi) * motion) * 0.9, fi * 5.0 + vFlow.x, 1.0)));
    fil += line * flow;
  }
  fil *= uSpark.w * 0.35;
  float patchy = 0.25 + 0.75 * smoothstep(0.3, 0.7, vnoise(vObj * 0.07 + vec3(vVein.y * 0.02)));
  float base = (0.18 + 0.45 * uSpace + lanternAt(vWorld) * 0.35 + waveAt(vWorld) * 0.7) * patchy;
  float e = cur.x * 2.6 + cur.y * 0.7;
  float amb = cur.z * (0.35 + 0.65 * streak);
  float coreI = core * (amb * base + e * (0.9 + 1.1 * uSpace)) + halo * uThread.y * (0.08 * base + e * (0.22 + 0.25 * uSpace));
  vec3 col = mix(uGlowColor, uHot, clamp(e * core * 0.8, 0.0, 1.0)) * (coreI + fil * (base + e)) * uThread.x * vVein.z;
  gl_FragColor = vec4(col * vaultTransmit(vWorld) * uOptic.w, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const FACET = /* glsl */ `
varying vec4 vFacet;
varying vec4 vTangent;

// Locally generated, neutral, low-stimulation test imagery. Slow (periods of
// tens of seconds), low contrast, no flashes. Placeholder only.
vec3 testImage(float id, vec2 uv, float t) {
  float k = mod(id, 4.0);
  float slow = t * 0.03;
  if (k < 0.5) {
    float r = length(uv);
    float v = 0.5 + 0.5 * cos(r * 9.0 - slow * 6.2831);
    return mix(vec3(0.20, 0.27, 0.36), vec3(0.50, 0.50, 0.46), v * 0.7);
  } else if (k < 1.5) {
    float v = 0.5 + 0.5 * sin(uv.x * 2.3 + slow * 4.0) * cos(uv.y * 1.7 - slow * 3.0);
    return mix(vec3(0.16, 0.24, 0.34), vec3(0.46, 0.52, 0.56), v);
  } else if (k < 2.5) {
    vec2 g = abs(fract(uv * 4.0 + vec2(slow * 0.5, 0.0)) - 0.5);
    float line = 1.0 - smoothstep(0.0, 0.04, min(g.x, g.y));
    vec3 base = mix(vec3(0.20, 0.22, 0.28), vec3(0.40, 0.42, 0.47), uv.y * 0.5 + 0.5);
    return base + line * 0.07;
  }
  float v = uv.y * 0.5 + 0.5 + 0.05 * sin(uv.x * 3.0 + slow * 5.0);
  return mix(vec3(0.36, 0.30, 0.25), vec3(0.24, 0.34, 0.46), smoothstep(0.35, 0.65, v));
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 Tg = normalize(vTangent.xyz);
  vec3 Bg = normalize(cross(N, Tg));
  float halfSpan = vTangent.w * 0.5;
  vec3 vt = vec3(dot(-V, Tg), dot(-V, Bg), max(dot(V, N), 0.08));
  vec2 uv = vFacet.zw;
  float edge = vFacet.y;
  float NdV = max(dot(N, V), 1e-3);
  float ior = uOptic.x;
  float f0 = pow((ior - 1.0) / (ior + 1.0), 2.0) * uLook.y * 1.4;
  float F = min(f0 + (1.0 - f0) * pow(1.0 - NdV, 5.0), 0.96);
  // Refracted view ray inside the facet: layers deeper in the crystal shift with parallax.
  vec3 Tr = refract(-V, N, 1.0 / ior);
  vec2 drift = vec2(dot(Tr, Tg), dot(Tr, Bg)) / max(-dot(Tr, N), 0.15);
  vec3 body = uTints[3];
  // Deep internal structure: planar fractures in the facet's own volume (exact
  // parallax along the refracted ray) over two depths of cloudy veil.
  vec3 dirT = normalize(vec3(dot(Tr, Tg), dot(Tr, Bg), -dot(Tr, N)));
  vec2 fx = planarFractures(vec3(uv * halfSpan / 7.0, 0.0), dirT, 2.2, vFacet.x * 1.7 + 0.3);
  vec2 fx2 = planarFractures(vec3(uv * halfSpan / 18.0, 0.0), dirT, 1.4, vFacet.x * 2.3 + 5.1);
  vec3 inner = (mix(uGlowColor, uHot, fx.y * 0.5) * min(fx.x, 0.8) + uGlowColor * min(fx2.x, 0.6) * 0.6) * 0.35;
  for (int i = 0; i < 2; i++) {
    float depth = 2.0 + float(i) * 3.5;
    vec2 q = uv + drift * depth / halfSpan;
    inner += uMineral * smoothstep(0.55, 0.9, vnoise(vec3(q * 2.6, float(i) * 1.7 + vFacet.x))) * exp(-depth * 0.2) * 0.35;
  }
  float emit = 0.25 + waveAt(vWorld) * 0.9 + lanternAt(vWorld);
  inner *= emit * uOptic.z;
  // Activated: the image lies recessed inside the crystal (parallax depth), absorbed toward blue at its edges.
  vec2 qImg = uv + drift * 3.4 / halfSpan;
  vec3 img = testImage(vFacet.x, qImg, uTime);
  float vignette = smoothstep(0.02, 0.34, edge);
  float act = clamp(uActivation, 0.0, 1.0) * vignette;
  vec3 absorb = exp(-(1.0 - edge) * vec3(1.6, 0.9, 0.45));
  vec3 imageLight = img * (0.42 + 0.25 * waveAt(vWorld)) * absorb * mix(vec3(1.0), vec3(0.75, 0.9, 1.1), 0.5);
  vec3 bodyCol = body * (0.2 + lightDiffuse(N, vWorld, 0.2) * 0.25) + inner;
  vec3 col = mix(bodyCol, imageLight + inner * 0.6, act);
  // Polished optical surface: environment and key-light reflections on top, in both states.
  col += vaultEnv(reflect(-V, N)) * F * 0.8;
  col += lightSpec(N, V, vWorld, uLook.z * 0.6, f0) * 1.4;
  // Crystalline margin: a thin bright rim where the polish meets the frame.
  float rim = 1.0 - smoothstep(0.0, 0.05, edge);
  col += uGlowColor * rim * (0.03 + waveAt(vWorld) * 0.06) * uThread.x;
  gl_FragColor = vaultOut(vaultFog(col, vWorld));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const DECK = /* glsl */ `
varying vec3 vDeck;
void main() {
  // x: 0 stone, 1 azure inlay; y: slab tone.
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  if (dot(N, V) < 0.0) N = -N;
  vec3 p = vObj;
  float grain = vnoise(p * 2.1) * 0.6 + vnoise(p * 6.0) * 0.4;
  vec3 cell = cellular(p * 0.22 + (vec3(vnoise(p * 0.4), vnoise(p * 0.4 + 3.3), vnoise(p * 0.4 + 7.7)) - 0.5) * 0.8);
  float vein = (1.0 - smoothstep(0.0, 0.03 + fwidth(cell.y), cell.y)) * smoothstep(0.4, 0.7, vnoise(p * 0.2 + 1.0));
  float joint = 1.0 - smoothstep(0.0, 0.02 + fwidth(cell.y), cell.y);
  vec3 albedo = uDeck * (0.75 + vDeck.y * 0.5) * (0.85 + grain * 0.3) * (0.9 + cell.z * 0.2) * (1.0 - joint * 0.45);
  albedo += uMineral * vein * 0.15;
  float NdV = max(dot(N, V), 0.0);
  float F = (0.04 + 0.96 * pow(1.0 - NdV, 5.0)) * 0.25;
  vec3 col = albedo * (lightDiffuse(N, vWorld, 0.15) * 0.68 + vec3(uThread.z * 0.8 + uBase * 0.55));
  col += vaultEnv(reflect(-V, N)) * F * 0.55;
  col += lightSpec(N, V, vWorld, 40.0, 0.04) * 0.18;
  col += uGlowColor * vein * 0.012 * (0.3 + waveAt(vWorld));
  if (vDeck.x > 0.5) {
    // Inlays: azure light set into the stone, never white-hot.
    float emit = (0.35 + waveAt(vWorld) * 0.5) * uThread.x;
    // The causeway current: pulses run along the inlays to the plinth and divide around the rings.
    float e = vDeck.z > 0.0 ? energyOf(currentAt(200.0, vDeck.z, 0.0)) : 0.0;
    col = mix(col, mix(uGlowColor, uHot, 0.2 + 0.5 * clamp(e, 0.0, 1.0)) * (emit * 0.6 + e * 1.4) * vDeck.x, 0.85);
  }
  gl_FragColor = vaultOut(vaultFog(col, vWorld));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * Sparks: a pre-allocated pool of camera-facing streak quads, animated
 * entirely on the GPU. Each spark belongs to a source (a Thread junction or a
 * crystal tip) on a current; it fires when that current's concentrated pulse
 * passes the source (gated by spark frequency), flies off with drag, leaves a
 * short trail and fades. Depth-tested, additive, never written to depth.
 */
const SPARK_VERTEX = /* glsl */ `
attribute vec3 aDir;
attribute vec4 aSpark;
varying float vFade;
varying vec2 vQuad;
varying vec3 vWorld;
uniform float uTime;
uniform vec4 uFlow;
uniform vec4 uFlow2;
uniform vec4 uSpark;
float h11(float x) { return fract(sin(x * 91.3458 + 47.123) * 47453.5453); }
void main() {
  float id = aSpark.x;
  float x = aSpark.y;
  float seed = aSpark.z;
  float corner = aSpark.w;
  // Same pulse timing as currentAt(): find the most recent passed pulse at x.
  float spacing = uFlow.y * (0.75 + 0.5 * h11(id * 1.37 + 0.5));
  float speed = uFlow.x * (0.8 + 0.4 * h11(id * 2.11 + 1.7));
  float u = (x - speed * uTime - h11(id * 3.7) * spacing) / spacing;
  float n = floor(u + 0.5);
  float d = (u - n) * spacing;
  float kp = d < 0.0 ? n : n + 1.0;
  float dp = d < 0.0 ? -d : spacing - d;
  float age = dp / speed;
  float alive = step(1.0 - uFlow.w, h11(kp * 13.17 + id * 7.31)) * step(1.0 - uSpark.y, h11(kp * 3.31 + seed * 91.7));
  float life = uSpark.z * (0.55 + 0.9 * h11(seed * 5.1 + kp));
  vFade = 0.0;
  vQuad = vec2(0.0);
  vWorld = vec3(0.0);
  if (alive < 0.5 || age > life || uFlow2.w < 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 rnd = vec3(h11(seed + kp * 1.1), h11(seed * 1.7 + kp * 2.3), h11(seed * 2.9 + kp * 3.7)) - 0.5;
  vec3 v0 = normalize(aDir + rnd * 1.1) * (2.0 + 3.0 * h11(seed * 7.7 + kp));
  float k = 3.2;
  vec3 g = vec3(0.0, -2.2, 0.0);
  float ta = age;
  float tb = max(age - 0.06, 0.0);
  vec3 head = position + v0 * (1.0 - exp(-k * ta)) / k + g * ta * ta * 0.5;
  vec3 tail = position + v0 * (1.0 - exp(-k * tb)) / k + g * tb * tb * 0.5;
  vec3 hw = (modelMatrix * vec4(head, 1.0)).xyz;
  vec3 tw = (modelMatrix * vec4(tail, 1.0)).xyz;
  vec3 axis = hw - tw;
  if (dot(axis, axis) < 1e-6) axis = vec3(0.0, 1e-3, 0.0);
  vec3 side = normalize(cross(axis, cameraPosition - hw));
  float f = 1.0 - age / life;
  vFade = f * f;
  float width = 0.012 * (1.0 + distance(hw, cameraPosition) * 0.012) * (0.6 + 0.4 * f);
  float isHead = step(1.5, corner);
  float sgn = mod(corner, 2.0) < 0.5 ? -1.0 : 1.0;
  vec3 pw = mix(tw, hw, isHead) + side * width * sgn + normalize(axis) * width * 1.5 * (isHead * 2.0 - 1.0);
  vQuad = vec2(sgn, isHead);
  vWorld = pw;
  gl_Position = projectionMatrix * viewMatrix * vec4(pw, 1.0);
}
`;

const SPARK_FRAGMENT = /* glsl */ `
varying float vFade;
varying vec2 vQuad;
varying vec3 vWorld;
uniform vec3 uGlowColor;
uniform vec3 uHot;
uniform vec4 uSpark;
uniform vec4 uOptic;
uniform vec4 uFog;
uniform float uSpace;
void main() {
  float across = exp(-vQuad.x * vQuad.x * 2.5);
  float headBias = 0.35 + 0.65 * vQuad.y;
  vec3 c = mix(uGlowColor, uHot, 0.4 + 0.6 * vQuad.y * vFade) * across * headBias * vFade * uSpark.x * 2.2;
  float dist = distance(vWorld, cameraPosition);
  c *= exp(-dist * mix(uFog.x, uFog.y, uSpace));
  gl_FragColor = vec4(c * uOptic.w, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** One pooled spark mesh per frame group. */
export function vaultSparkMaterial(scope: ResourceScope, uniforms: VaultUniforms, space: 0 | 1): THREE.ShaderMaterial {
  const material = scope.track(new THREE.ShaderMaterial({
    name: 'worldsvault-sparks',
    uniforms: { uSpace: { value: space } },
    vertexShader: SPARK_VERTEX,
    fragmentShader: SPARK_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));
  Object.assign(material.uniforms, uniforms);
  return material;
}

export type VaultSurface = 'rock' | 'crystal' | 'thread' | 'facet' | 'deck';

const FRAG: Record<VaultSurface, string> = { rock: ROCK, crystal: CRYSTAL, thread: THREAD, facet: FACET, deck: DECK };
const DEFINE: Record<VaultSurface, string> = {
  rock: 'VAULT_ROCK', crystal: 'VAULT_CRYSTAL', thread: 'VAULT_THREAD', facet: 'VAULT_FACET', deck: 'VAULT_DECK',
};

export interface VaultMaterialOptions {
  /** 0: tunnels, 1: the Geode. */
  readonly space: 0 | 1;
  readonly optics?: 0 | 1;
  readonly dispersion?: boolean;
  readonly side?: THREE.Side;
}

/** Create one WorldsVault material bound to the shared uniforms. */
export function vaultMaterial(scope: ResourceScope, uniforms: VaultUniforms, surface: VaultSurface, o: VaultMaterialOptions): THREE.ShaderMaterial {
  const defines: Record<string, number> = { [DEFINE[surface]]: 1 };
  if (surface === 'crystal') {
    defines.OPTICS = o.optics ?? 0;
    if (o.dispersion && (o.optics ?? 0) === 1) defines.DISPERSION = 1;
  }
  const material = scope.track(new THREE.ShaderMaterial({
    name: `worldsvault-${surface}${surface === 'crystal' ? `-o${o.optics ?? 0}` : ''}`,
    uniforms: { uSpace: { value: o.space } },
    vertexShader: VERTEX,
    fragmentShader: COMMON + FRAG[surface],
    defines,
    side: o.side ?? THREE.FrontSide,
  }));
  // Shared uniform objects (not copies): one write per frame updates every material.
  Object.assign(material.uniforms, uniforms);
  if (surface === 'thread') {
    material.transparent = true;
    material.depthWrite = false;
    material.blending = THREE.AdditiveBlending;
  }
  return material;
}

/** Switch a crystal material's optics variant (recompiles that program once). */
export function setCrystalOptics(material: THREE.ShaderMaterial, optics: 0 | 1, dispersion: boolean): void {
  const want = optics === 1 && dispersion ? 1 : 0;
  if (material.defines.OPTICS === optics && (material.defines.DISPERSION ?? 0) === want) return;
  material.defines.OPTICS = optics;
  if (want) material.defines.DISPERSION = 1; else delete material.defines.DISPERSION;
  material.name = `worldsvault-crystal-o${optics}`;
  material.needsUpdate = true;
}
