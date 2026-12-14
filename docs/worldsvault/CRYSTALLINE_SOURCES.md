# WorldsVault crystalline uplift — source references and licensing manifest

Phase 2 (2026-12-13). Every external technique below was studied from the repository source at the pinned
revision, then **re-implemented as original code** in the Museum's existing WebGL renderer (Three.js 0.185.1).
**No external source file, shader, asset, model, texture, audio or dependency was copied into or added to the
Museum repository.** The four repositories were shallow-cloned into a session scratch directory outside the
Museum worktree; no install, build or script from them was executed.

All four projects are MIT-licensed (license files read at the pinned revisions). Because no code was copied, no
licence notice is legally required in the Museum; this manifest records attribution and provenance anyway.

| Project | Repository @ revision (commit date) | Licence | Third-party restrictions noted |
|---|---|---|---|
| Geometry Painter | `achrefelouafi/GeometryPainterThreeJS` @ `79c7556ab8c5d7bcf92fa92d7fc8063db298b5e1` (2026-08-08) | MIT © 2026 mohamedachrefelouafi | WebGPU/TSL demos; nothing taken from them |
| Rock Lab | `smithmw7/rock-lab` @ `c1006cbfce28b86fd48160cc22c8710b30564e4c` (2026-09-10) | MIT © 2026 Marshall Smith | `THIRD_PARTY_NOTICES.md`: optional separately licensed audio bank excluded from its repo; runtime deps three-pinata (MIT), Rapier (Apache-2.0) — none used here |
| Diamond Shader Lab | `ehsanwwe/diamond-shader-lab` @ `edd718e34c081d3ea0f6c99017b87cf8d022f329` (2026-09-06) | MIT © 2026 Ehsan Moradi | Ships an equirect HDR environment and a `.blend` ring; neither used |
| Gemrenderer | `rubjo/gemrenderer` @ `8b03f6103b26d290ae8ca22909c94ae96b6ed8e6` (2026-10-15) | MIT © 2026 rune | `THIRD_PARTY_NOTICES.md`: its glint bloom adapts three.js UnrealBloomPass/blur kernels (MIT) — not used here (no post-processing pass was added) |
| three.js (official) | `mrdoob/three.js` `examples/webgl_materials_physical_transmission.html` @ `dev` `61de141e9c36721b1a339eb497f3b9f6a9d68bdb`; installed `node_modules/three` 0.185.1 | MIT | — |

## What was adapted, where, and why

| Technique (source files read) | Adapted as (Museum file) | Why it improves WorldsVault | Measured cost |
|---|---|---|---|
| **Convex solids by plane clipping**, Sutherland–Hodgman face clipping with a cap polygon; fracture-envelope rocks; shoulder chips; bisector-plane edge bevels — Rock Lab `src/geometry.js` (`clipSolid`, `rockFaces`, `bevelSolid`, `crystalFaces`) | `src/world/worldsvault/crystalForge.ts` (`clip`, `fracturedMass`, chips, `bevel`) | Every crystal face is an exact plane, so quartz reads as a physical, faceted volume (no smoothed normals, no random low-poly rocks); bevels give precise bright edges | Build-time only: ≈ 67 µs per bevelled+chipped quartz on M1 (1000 in 66.7 ms, vite-node); spread over cooperative ≤ 6 ms slices |
| **Quartz morphology**: hex prism with independently jittered columns, slight taper, off-axis apex — Geometry Painter `src/modes/crystals.ts` (`makeCrystalGeometry`) | `quartzSolid` (crystalForge) — implemented instead as six prism *planes* + six rhombohedral termination planes at quartz's 51.8° r-face inclination with alternating r/z faces (original; mineralogy, not from either repo) | Recognisable quartz terminations (7-gon r faces and 3-gon z faces), irregular cross-sections, asymmetric tips, fractured tops | Same as above |
| **Colony distribution**: one dominant point, a ring of subordinate shards and rubble, lean off the surface normal about a stable azimuth, base sunk into the surface; stable per-instance randoms — Geometry Painter `crystals.ts` (`cluster`, `applySettings`) | `growColony` (crystalForge); all WorldsVault placements in `vaultGeometry.ts` | Clusters look grown from their parent surface (walls, ceiling, shell, facet margins, platform keel), not scattered | Build-time only |
| **Tinted vs clear quartz mix**, attenuation colour as body colour — Geometry Painter `crystals.ts` palettes; Rock Lab `src/optical.js` quartz preset (ior 1.54, attenuation, dispersion) | Tint classes (sapphire, smoky, clear, obsidian, violet) in `vaultLook.ts`; IOR 1.54 default | Restrained geode palette with clear/smoky regions; depth-coloured bodies | None |
| **Bounded view-depth sampling of internal structure** (clouds, inclusions, crack planes along the view ray, 6 taps) — Rock Lab `src/material.js` (`rockInternalDensity`, `rockFractureVolume`) | Crystal shader veils (4 taps, `OPTICS 1`) and facet depth layers (`vaultShaders.ts`); fractures re-implemented as *analytic planes* (below) | Internal depth with parallax without textures | Part of the C/A delta below |
| **Ray vs convex hull with half-space planes; Schlick Fresnel; refract in; exit-face intersection; total-internal-reflection bounce loop; per-channel IOR dispersion** — Diamond Shader Lab `src/shaders/hullDiamond.ts`, `src/lib/three/hullPlanes.ts` | `OPTICS 1` crystal variant (`vaultShaders.ts`): Schlick with quartz F0, refract in, analytic exit through the circumscribed prism (cylinder about the c-axis) or crown plane, **one** TIR bounce, RGB-split exit rays (`DISPERSION`, high tier) | View-dependent brilliance and true internal light paths on near crystals at bounded cost (the original's 5 bounces × 3 channels × 96 planes was deliberately not transplanted) | see "Optical candidates" below |
| **Beer–Lambert absorption with σ derived from the body colour over a reference path** (`σ = −ln(c)/L_ref`); **optical quality as a compile-time `#define`** (bounce count) — Gemrenderer `src/tracer.js` (`absorptionFor`, `BOUNCES`) | Crystal shader `sigma` (reference path = the crystal's own diameter); `OPTICS` / `DISPERSION` defines selected per tier and per hero/field role | Colour communicates depth (cores deepen, thin edges stay clear); tiers change cost without changing identity | see below |
| **Native physical transmission** (transmission, IOR, thickness, attenuation, dispersion, PMREM env) — three.js `webgl_materials_physical_transmission.html`; `MeshPhysicalMaterial` and `WebGLRenderer.transmissionResolutionScale` in 0.185.1 | Candidate **B** only, in the development lab (`WorldsVaultContext.setOpticsCandidate('B')`) with a small PMREM of a dark geode light room | Compared, not selected (reasons below) | see below |
| Planar internal fractures intersected analytically (three seeded planes per crystal, thin-film hue) | Original (no source) — `planarFractures` in `vaultShaders.ts` | Straight luminous cleavage planes that parallax exactly; replaced value-noise iso-lines that read as curly "noodles" in the first prototype | Included in A and C |
| Angular crack networks from cellular (F2 − F1) borders, partially open | Original — `cellular` in `vaultShaders.ts` | Fractured rock, slab joints and luminous mineral fractures that break off instead of a tiled lattice | Included in rock/deck |

## Optical candidates (matched geometry, camera, lighting) — VERIFIED

Chrome 158 / ANGLE Metal / Apple M1, 1440 × 900, DPR 1, medium tier, dev server, **frame-rate-unlimited**
(`--disable-gpu-vsync --disable-frame-rate-limit`) so GPU cost is visible above the 60 Hz floor. Same pose,
geometry and lighting per row; candidates switched live (`setOpticsCandidate`). Frame time ms, p50 / p95.
Source: `docs/evidence/worldsvault-crystal-20261213/optics-comparison/visual-results.json` (+ screenshots).

| Pose | A economical | B native transmission | C internal optics everywhere | **Selected** (C hero, A field) |
|---|---|---|---|---|
| 10d abyss over causeway | 5.0 / 6.0 | 10.9 / 12.2 | 6.1 / 6.5 | 5.2 / 6.4 |
| 25 portal crown | 8.5 / 9.0 | **18.1 / 35.0** | 8.6 / 9.4 | 9.6 / 10.0 |
| 20 tunnel crystals | 8.4 / 8.6 | 8.5 / 9.2 | 8.5 / 9.7 | 8.4 / 9.5 |
| 21 cavern colony | 7.2 / 7.4 | 15.9 / 17.0 | 7.4 / 8.7 | 7.3 / 8.5 |
| 23 plinth crystal | 7.0 / 7.6 | 6.2 / 7.4 | 6.2 / 7.4 | 7.2 / 7.5 |
| 24 keel | 7.2 / 7.7 | 15.5 / 16.1 | 7.3 / 8.5 | 7.3 / 7.9 |
| 22 facet margin | 6.8 / 7.4 | 6.2 / 7.4 | 7.3 / 8.0 | 6.2 / 7.4 |
| **mean p50** | **7.16** | **11.61** | **7.34** | **7.31** |

**Decision.** B (native `MeshPhysicalMaterial` transmission, IOR 1.54, attenuation, dispersion, PMREM) roughly
doubles frame time whenever nearby crystals are in view (an extra full opaque-scene pass into an MSAA half-float
target that then lives for the renderer's lifetime) and only shows the scene *behind* a crystal, which in a dark
geode is mostly darkness: **rejected** (kept only as a development lab option). C's internal path (refraction, exit,
one TIR bounce, Beer–Lambert along the real path, phantoms, filament) costs ≈ +0.2 ms mean over A and is
visibly richer on near crystals, so it is used for **hero** crystals (tunnel and near-causeway) on medium/high;
the many distant **field** crystals use A on low/medium and C on high; low uses A everywhere. Phase 1's graybox
rendered the same poses at 1.3–4.2 ms p50 (`before-uncapped`).

## Phase 3 "Azure Resonance" references (studied; nothing copied)

| Source (accessed 2026-12-13) | Licence / status | Principle used | Museum implementation |
|---|---|---|---|
| Maxime Heckel, *Refraction, dispersion and other shader light effects* (blog) | No code licence stated — principles only | Per-channel IOR refraction for dispersion; Fresnel/specular forms | Already in `OPTICS 1` + `DISPERSION`; no FBO refraction pass added (cost; dark geode) |
| Maxime Heckel, *Caustics in WebGL* (blog) | No licence stated — principles only | Caustic brightness from converging refracted rays (area ratio) | Not the FBO method: an original cheap travelling caustic web (`causticAt`) only where passing energy lights the tunnel wall |
| Chermain et al., *Real-time glint* (project page) | Page states no code licence; code not fetched or used | Glints from a discretised, stable microfacet distribution with LOD | Object-space microfacet cells per crystal, jittered point glints, footprint fade below ~2 px (`vaultShaders.ts` crystal glints) |
| Zirr & Kaplanyan 2016, *Real-time rendering of procedural multiscale materials* (NVIDIA page) | ACM copyright notice; code not fetched or used | Sparkle stability via pixel-footprint filtering across scales | Same footprint filter (cells fade out before aliasing); no code |
| drei `MeshRefractionMaterial` docs | Documentation only (drei not added; no React Three Fiber) | Bounce count and RGB aberration are the expensive knobs | Bounded to one TIR bounce; RGB taps only on high |
| three.js `SubsurfaceScatteringShader` (installed 0.185.1, `examples/jsm/shaders/SubsurfaceScatteringShader.js`, MIT; source read) | MIT | Fast translucency lobe `pow(saturate(dot(V, -(L + N·distortion))), power) · scale` | Translucency toward the energised crystal root (crystal shader `sss`) |
| `pawelnosko/magic-energy-bolt` @ `1cf599c9aa13a52df869a29014c665aa0a2f9db8` (2026-10-18), `magic-bolt.html` read | **No licence file** — nothing reused | Pooled ring-buffer embers, soft gaussian sprites, velocity drag, f² fade, additive no-depth-write | Original GPU-only spark pool (`SPARK_VERTEX`): fires from pulse timing, drag + slight gravity, trail streak quad, f² fade; no CPU per-frame updates |
| Smithsonian NMNH *All Sorts of Quartz* | **HTTP 403 to automated fetch — not read** | — | Quartz features (phantoms, horizontal prism striations, smoky zoning, clear terminations, inclusions) from standard mineralogy instead |
| three.js `Curve` / `TubeGeometry` docs | MIT (three.js) | Cumulative arc length (`getLengths`) as the flow coordinate | Every current carries a true cumulative arc length computed while tracing its path (no TubeGeometry needed: ribbons lie in the rock) |
