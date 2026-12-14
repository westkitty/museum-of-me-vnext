# WorldsVault — Azure Resonance · streaming currents and coupled crystal optics

**Status: IMPLEMENTED (committed on `feat/worldsvault-graybox`, not merged or deployed; development opt-in only) on top of Phase 2 "Crystalline
Ascendancy".** Evidence:
[`docs/evidence/worldsvault-resonance-20261213/README.md`](../evidence/worldsvault-resonance-20261213/README.md).
Sources and licences: [`CRYSTALLINE_SOURCES.md`](CRYSTALLINE_SOURCES.md) (Phase 3 section).

An aesthetic, Starsilk-inspired representation only; no Starsilk cosmology is revised or asserted.

## 1. One current model drives everything

`currentAt(id, x, branchSeed)` (GLSL, `vaultShaders.ts`) gives, for current `id` at arc-length coordinate `x`
(metres along its path): the **concentrated packet** (comet profile: bright head, longer tail), the **residual**
glow behind a pulse that has just passed (exponential decay over `residualDecay` m), and the **ambient current**.
Every current has its own speed (±20 %), pulse spacing (±25 %) and phase; each pulse slot carries a pulse only
with probability `pulseFrequency`, so pulses are irregular and never synchronised, and nothing blinks globally.

The same function is evaluated by:

| Consumer | Coordinate | Effect |
|---|---|---|
| Thread ribbons (tunnel trunks, branches; cavern great veins, branches, meridians) | true cumulative arc length | **A** continuous streaming (travelling noise streaks), **B** concentrated pulses, **C** three microfilament strands per Thread each streaming at its own speed |
| Branches | trunk coordinate at the junction + 25 % lag (tunnel) / 20 % (cavern) | **D** a pulse divides at the junction and continues more slowly; each branch gates pulses with its own seed (`branchPropagation`) |
| Every crystal (`aFlow`: current, coordinate at the root, rise per metre of c-axis, weight) | root coordinate + rise × height | Energy travels **through** the body: rising from the root (tunnel, shell, ceiling, keel) or descending (abyss spires) |
| Tunnel rock (`aWall` = s, t; the 20 trunks as the `uTrunk` uniform) | route s | Light spills into the mineral around a Thread as a pulse passes, with a faint travelling caustic web; **F** residual glow decays behind it |
| Causeway inlays, studs, platform rings, plinth band (current 200) | distance from the portal; around each ring from the arrival point | Pulses run down the causeway, divide around both rings and reach the plinth; the same current then descends through the platform keel |
| GPU spark pool | the source's coordinate | **E** a spark fires only when that current's pulse passes its junction or crystal tip |

Tunnel currents are keyed to route arc length `s`, which both frames share, and frame B's tunnel is the same
geometry translated, so **motion is continuous across the concealed seam** (same coordinate, same time, same
result). Spark sources are kept by a per-source hash, never by list position, so both frames keep the same ones.

## 2. Crystals with internal complexity (crystal shader)

- **Growth zones / phantoms:** two analytic inner prisms (0.62 r and 0.34 r, capped below the tip). The view ray
  is intersected with each: their outlines catch a thin-film sheen, and the path inside them is **smoky**
  (extra absorption toward smoky brown), so terminations above the phantom stay **clear** (OPTICS 1). The
  economical variant approximates the same zoning with a smoky core under a clear tip.
- **Planar luminous fractures** (three seeded planes, exact parallax) brighten with passing energy.
- **Mineral inclusions:** sparse dark specks sampled along the internal path.
- **Variable absorption:** Beer–Lambert by body colour plus smoky zones.
- **Growth striations:** horizontal striations perpendicular to the c-axis on prism faces (quartz's signature),
  filtered out before they alias; **conchoidal ripples** on fresh fracture faces; terminations stay mirror-polished.
- **The luminous filament:** each coupled crystal carries a filament along its c-axis, found as the closest approach
  of the *refracted* view ray to the axis, so it bends with the view inside the body and carries the current's
  pulses (faint at rest, flaring as a packet passes).
- **Optical coupling (the key requirement):** passing energy (a) lights fractures, veils and the root inside the
  body, absorbed along the path; (b) adds a translucency lobe toward the energised root (three.js fast-SSS
  principle); (c) brightens reflections and Fresnel edges; (d) **drives glints**: the coupled current acts as a
  moving light source for the microfacet glints, so the geode glistens while the visitor stands still;
  (e) lights the surrounding tunnel mineral and its caustic web; (f) leaves residual glow.
- **Glints:** object-space microfacet cells per crystal (stable: attached to the crystal), a jittered point glint
  per active cell (`glintDensity`), lit by the lantern, the plinth key light and the coupled current, faded before
  cells fall below ~2 px so they never shimmer; large facets keep sweeping reflections of the slowly drifting
  analytic environment.

No point light is created for any pulse or spark; there is no post-processing pass.

## 3. Sparks

One pre-allocated mesh per frame group (tunnel A, tunnel B, cavern): two camera-facing streak quads per chosen
source, all animation on the GPU (no per-frame CPU or buffer updates). A spark fires when its source's pulse passes
(gated by `sparkFrequency`), flies off with drag and slight gravity, draws a short trail, fades as f², and is
depth-tested (occluded by geometry), additive, never written to depth. Pool sizes: low 96, medium 256, high 448
spark slots per group (upper bound; selection keeps ≤ `sparkPool/400` of sources). Reduced motion disables sparks.

## 4. Configuration (`vaultLook.ts`, live via `worldsVault.tuneLook({...})`)

`flowSpeed`, `pulseSpacing`, `pulseFrequency`, `pulseLength`, `branchPropagation`, `residualDecay`,
`ambientCurrent`, `filamentDensity`, `coupling`, `sparkIntensity`, `sparkFrequency`, `sparkLife`, `sparkPool`,
`glintDensity`, `glintIntensity`, `causticIntensity`, plus the existing `internalGlow`, `absorption`,
`envIntensity` (reflection), fog/extinction (distance attenuation) and the optics variants per tier. Tier presets
follow the museum's existing quality setting (Settings → Quality); low trims spark pool, glint density and
microfilaments but keeps the same currents, coupling and identity.

**Reduced motion:** the museum preference eases a motion uniform to 0 over ≈ 0.6 s: travelling packets are
replaced by their steady average glow, streaming and microfilaments stop, sparks are disabled, time is frozen.
The crystalline presentation, internal structure, static glints and coupling glow remain.

## 5. Protected

Route, seam, collisions, causeway, platform, plinth, the 16 facet anchors (`planFacets` unchanged), proximity
illumination, plinth-only facet activation (currents never write `uActivation`), recovery, map, default-off,
production exclusion, renderer settings. The containment/walk-line/facet-sightline tests still pass (sparks and
Thread ribbons are excluded as non-obstructing additive layers).
