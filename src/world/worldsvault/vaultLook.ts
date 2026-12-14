/**
 * WorldsVault visual profile — the ONE place the Geode's look is tuned.
 *
 * Every optical, atmospheric and density value used by the WorldsVault
 * shaders and generators comes from here. The profile is applied only to
 * WorldsVault's own materials (all of its surfaces are custom shaders that
 * carry their own atmosphere), so nothing in the renderer, the scene fog, the
 * tone mapper or any other museum space changes, and there is nothing to
 * restore on leaving.
 *
 * Tiers follow the museum quality setting. Lower tiers keep the same
 * crystalline identity and scale (same palette, same monumental formations,
 * same atmosphere) and trim density, distant detail and the internal-optics
 * shader variant. Development: `window.__museum.worldsVault.tuneLook({...})`
 * updates the live uniforms (see WorldsVaultContext.tuneLook).
 */

export type VaultTier = 'low' | 'medium' | 'high';

/** Linear RGB triple. */
export type RGB = readonly [number, number, number];

export interface VaultLook {
  // Atmosphere -------------------------------------------------------------
  /** Colour the far tunnel and the Geode dissolve into (near-black blue). */
  readonly fogColor: RGB;
  /** Faint in-scattered haze near the illuminated platform (gives silhouettes something to read against). */
  readonly hazeColor: RGB;
  /** Extinction per metre inside the tunnels. */
  readonly tunnelFogDensity: number;
  /** Extinction per metre inside the Geode. */
  readonly cavernFogDensity: number;
  /** Extra extinction per metre of depth below the platform (the abyss falls into darkness). */
  readonly abyssDensity: number;
  /** Extra extinction per metre of height above the platform (the ceiling recedes). */
  readonly ceilingDensity: number;
  /** Shader-side brightness for WorldsVault surfaces only (the renderer's exposure is untouched). */
  readonly exposure: number;

  // Crystal optics ---------------------------------------------------------
  /** Analytic Geode environment intensity in reflections. */
  readonly envIntensity: number;
  /** Multiplier on dielectric Fresnel reflectance (quartz F0 ≈ 0.045). */
  readonly crystalReflectivity: number;
  /** Specular sharpness (Blinn exponent) of polished faces. */
  readonly crystalSharpness: number;
  /** Beer–Lambert absorption scale: higher = deeper colour, darker cores. */
  readonly absorption: number;
  /** Index of refraction used for the internal light path (quartz ≈ 1.54). */
  readonly ior: number;
  /** Chromatic spread between the RGB exit rays (subtle quartz dispersion). */
  readonly dispersion: number;
  /** Internal fracture and root light. */
  readonly internalGlow: number;

  // Light ------------------------------------------------------------------
  /** Visitor lantern radius (m) and strength. */
  readonly lanternRadius: number;
  readonly lanternStrength: number;
  /** Soft key light from the plinth; reach (m) and strength at full illumination. */
  readonly centreLightReach: number;
  readonly centreLightStrength: number;
  /** Azure Thread intensity and their localized halo (the bloom substitute). */
  readonly threadIntensity: number;
  readonly threadHalo: number;
  /** Ambient floor so nothing is pure black within the lantern's reach. */
  readonly ambient: number;
  /** Volumetric azure glow in the cavern space beneath and behind the bridge. */
  readonly underbridgeGlowStrength: number;
  readonly underbridgeGlowColor: RGB;

  // Azure currents (streaming Thread network) ------------------------------
  /** Travel speed of light along every current, m/s. */
  readonly flowSpeed: number;
  /** Mean distance between pulse slots along a current, m. */
  readonly pulseSpacing: number;
  /** Fraction of pulse slots that carry a concentrated pulse (frequency). */
  readonly pulseFrequency: number;
  /** Length of a concentrated pulse, m. */
  readonly pulseLength: number;
  /** Probability a pulse continues into a branch at a junction. */
  readonly branchPropagation: number;
  /** Residual glow decay distance after a pulse passes, m. */
  readonly residualDecay: number;
  /** Continuous ambient current strength. */
  readonly ambientCurrent: number;
  /** Microfilament strands within each Thread (0..1). */
  readonly filamentDensity: number;
  /** Optical coupling: how strongly passing energy lights crystal interiors, fractures and glints. */
  readonly coupling: number;
  readonly sparkIntensity: number;
  /** Probability a passing pulse throws a spark at a source. */
  readonly sparkFrequency: number;
  /** Spark life, s. */
  readonly sparkLife: number;
  /** Pre-allocated spark pool per frame group (build time). */
  readonly sparkPool: number;
  /** Fraction of microfacet cells that can glint. */
  readonly glintDensity: number;
  readonly glintIntensity: number;
  readonly causticIntensity: number;

  // Palette (linear) -------------------------------------------------------
  readonly glowColor: RGB;
  readonly hotColor: RGB;
  readonly violetAccent: RGB;
  /** Crystal body colours by tint class: sapphire, smoky, clear, obsidian, violet. */
  readonly tints: readonly [RGB, RGB, RGB, RGB, RGB];
  readonly stoneLight: RGB;
  readonly stoneDark: RGB;
  readonly mineralRock: RGB;
  readonly deckStone: RGB;

  // Geometry density / detail (applied at build time) -----------------------
  /** Multiplier on crystal counts everywhere. */
  readonly crystalDensity: number;
  /** Multiplier on distant formations (abyss, ceiling, shell colonies). */
  readonly distantDetail: number;
  /** Shell subdivision (icosahedron detail). */
  readonly shellDetail: number;

  // Shader variants ----------------------------------------------------------
  /** 0: economical faceted body. 1: bounded internal optics (refract, exit, one TIR bounce). */
  readonly heroOptics: 0 | 1;
  /** Optics variant for the many smaller and distant crystals. */
  readonly fieldOptics: 0 | 1;
  /** RGB-split exit rays (dispersion) in the internal-optics variant. */
  readonly dispersionTaps: boolean;
}

const BASE: VaultLook = {
  fogColor: [0.0016, 0.0024, 0.0060],
  hazeColor: [0.014, 0.040, 0.090],
  tunnelFogDensity: 0.035,
  cavernFogDensity: 0.0075,
  abyssDensity: 0.016,
  ceilingDensity: 0.006,
  exposure: 1.12,

  envIntensity: 1.0,
  crystalReflectivity: 1.35,
  crystalSharpness: 220,
  absorption: 1.0,
  ior: 1.54,
  dispersion: 0.018,
  internalGlow: 1.0,

  lanternRadius: 22,
  lanternStrength: 0.95,
  centreLightReach: 70,
  centreLightStrength: 1.1,
  threadIntensity: 0.85,
  threadHalo: 0.55,
  ambient: 0.035,
  underbridgeGlowStrength: 0.52,
  underbridgeGlowColor: [0.055, 0.40, 0.96],

  flowSpeed: 7.5,
  pulseSpacing: 46,
  pulseFrequency: 0.55,
  pulseLength: 2.6,
  branchPropagation: 0.7,
  residualDecay: 11,
  ambientCurrent: 1,
  filamentDensity: 1,
  coupling: 1,
  sparkIntensity: 1,
  sparkFrequency: 0.3,
  sparkLife: 0.75,
  sparkPool: 320,
  glintDensity: 0.35,
  glintIntensity: 1,
  causticIntensity: 0.6,

  glowColor: [0.08, 0.42, 1.0],
  hotColor: [0.55, 0.85, 1.0],
  violetAccent: [0.30, 0.14, 0.85],
  tints: [
    [0.06, 0.20, 0.62], // sapphire
    [0.34, 0.36, 0.44], // smoky quartz
    [0.80, 0.88, 0.98], // clear quartz, faint cool cast
    [0.035, 0.05, 0.12], // obsidian-blue mass
    [0.32, 0.20, 0.80], // rare violet
  ],
  stoneLight: [0.20, 0.19, 0.185],
  stoneDark: [0.055, 0.055, 0.06],
  mineralRock: [0.028, 0.040, 0.085],
  deckStone: [0.015, 0.019, 0.029],

  crystalDensity: 1,
  distantDetail: 1,
  shellDetail: 5,

  heroOptics: 1,
  fieldOptics: 0,
  dispersionTaps: true,
};

const TIERS: Record<VaultTier, Partial<VaultLook>> = {
  // Same identity, fewer crystals, economical optics everywhere, no RGB taps.
  low: { crystalDensity: 0.45, distantDetail: 0.6, shellDetail: 4, heroOptics: 0, fieldOptics: 0, dispersionTaps: false, sparkPool: 96, glintDensity: 0.22, filamentDensity: 0.5 },
  medium: { crystalDensity: 0.8, distantDetail: 0.85, shellDetail: 5, heroOptics: 1, fieldOptics: 0, dispersionTaps: false, sparkPool: 256 },
  high: { crystalDensity: 1, distantDetail: 1, shellDetail: 5, heroOptics: 1, fieldOptics: 1, dispersionTaps: true, sparkPool: 448 },
};

export function vaultLookFor(tier: VaultTier, overrides: Partial<VaultLook> = {}): VaultLook {
  return { ...BASE, ...TIERS[tier], ...overrides };
}
