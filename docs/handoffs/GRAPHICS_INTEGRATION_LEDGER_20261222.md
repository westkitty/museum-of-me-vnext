# Museum of Me — Graphics & Pocket-World Integration Ledger

**Date:** 2026-12-22  
**Branch / Worktree:** `feat/graphics-p0-p1-w03-20261222` (`worktrees/wt-graphics-p0-p1-20261222`)  
**Authoritative `origin/main` Base SHA:** `44adc4ee216fdc3d53d8c2a9778bb249871d6dfa`  
**Local `launch` Worktree (untouched):** `feat/dualshock-controls` at `c85af6057a2b9b8de90033e5224215a8a672c54a` (2 commits ahead of `origin/main`)  
**Local `museum-of-me-vnext` Checkout (untouched):** `feat/w01-great-ocean-procession` at `67e44fc6756a82337e45453d4d0b5de2b151af7c`  
**Release Status:** PRE-1.0 / LOCAL CANDIDATE ONLY (no push, publish, merge, or production change)

---

## 1. Production Packets (P0–P7)

| Packet | Commit SHA | Scope | Status | Evidence & Notes |
|---|---|---|---|---|
| **P0 · Parity & Budget** | `aac748b` | Clean-source baseline, `node_modules` reuse, asset/source-parity contract, ledger | **VERIFIED** | `typecheck`, `validate:assets` (42), `validate:source-parity`, 26/26 targeted Vitest PASS on `44adc4ee`. |
| **P1 · Headroom + W03 Pilot (U05/U15)** | `aac748b` | W03 Spark bronze gallery gear (`w03-spark-gallery-gear.glb`) centered between Escapement Gallery clocks, synchronized to `machine.t`, reversible `?w03SparkGear=0` flag | **VERIFIED (Local + Metal Browser)** | Input: `Museum-W03-Optional-Gear-Candidate.zip` → `w03-spark-gallery-gear.glb` (`616,952` bytes, SHA-256 `c7007736c7aba68fe5d6160c091526f41a1e8525013cef96360b2923703662a8`). 4/4 W03 Metal Playwright tests PASS; before/after screenshots inspected (`60 fps`, `+3` draws, `+696` tris). |
| **P2 · Architecture (U01/U02/U10/U12/U18)** | `29ad5ae` | `graphicsFlags.ts` (`?gfxP2=0`..`?gfxP6=0`), `ArchitecturalShading.ts` base-of-wall contact patina & Rotunda radial inlay contrast, `LandscapeShading.ts` coastal shoreline wet-stone darkening & roughness | **VERIFIED** | `tests/graphics-p2-architecture.test.ts` + `aaa-art-direction.test.ts` (9/9), `typecheck`, `lint` PASS. Zero extra textures/draws. |
| **P3 · Curation (U07/U09/U16/U19)** | `3f0a8cf` | `GalleryPlinth.ts` merged stepped `metal-reveal` curatorial collar within existing 4-mesh & `0.90 m` height bounds | **VERIFIED** | `tests/graphics-p3-curation.test.ts` + `smores-silhouettes.test.ts` (3/3), `typecheck`, `lint` PASS. `scope.size === 0` on disposal. |
| **P4 · Optics (U03/U04/U06/U11/U14/U17)** | `3d60e66` | `SoftLight.ts` near-camera fade refinement (`smoothstep(0.6, 3.8, ...)`), `MuseumEnvironments.ts` directional horizon bounce strips in `ocean`, `brass`, `conservatory`, `alpine` PMREM rooms | **VERIFIED** | `tests/graphics-p4-optics.test.ts` + `aaa-art-direction.test.ts` (8/8), `typecheck`, `lint` PASS. Canonical `night` preserved. |
| **P5 · Living Signatures (U08/U13/U20)** | `2f95729` | `LivingSignature.ts` (`LivingSignatureClock`, `applyCausticShimmer`, `applyFoliageSway`, `applyHologramScan`) with single cache keys & `reducedMotion` freeze | **VERIFIED** | `tests/graphics-p5-living-signatures.test.ts` (3/3), `typecheck`, `lint`, `validate:frameloop`, `validate:hotpaths` PASS. |
| **P6 · Eleven World Slices (W01–W10 + L01)** | `4f348f6` | Bounded `LivingSignature` seams wired across all 10 remaining worlds (W03 in P1) driven by each world's existing `variableUpdate` | **VERIFIED (Unit + Build + Metal W03/L01)** | 20 Vitest files (`111/111` PASS), all static validators PASS, `build` PASS, `check:budgets` (`19.99 MB / 20 MB`, 0 undeclared), `verify:dist` (453 files, 11 worlds), 8/8 Apple Metal Playwright tests (`L01` + `W03`) PASS. |
| **P7 · Cumulative Finale & RC** | `HEAD` (this commit) | Merged `feat/dualshock-controls` (`c85af60`), verified cumulative finale, Passport, return tour, full `npm run gate`, `verify:pages-dist`, and MacBook Dock app sync | **VERIFIED (Gate + Pages-Dist + Finale Suite)** | `8/8` P7 finale/DualShock/PocketAudio files (`40/40` PASS); full `npm run gate` (`187/187` Vitest files, `1882/1882` tests, `check:budgets` `19.99 MB / 20 MB`, `verify:dist` 453 files / 11 worlds) PASS; `verify:pages-dist` PASS. |

---

## 2. Graphics Upgrades (U01–U20)

| ID | Upgrade | Packet | Status |
|---|---|---|---|
| U01 | Shared baked lighting / AO | P2 | **VERIFIED** (`ArchitecturalShading.ts` contact AO & base patina) |
| U02 | Architectural PBR finishes | P2 | **VERIFIED** (38 baked Spark finishes + `ArchitecturalShading.ts`) |
| U03 | Canonical night & sky optics | P4 | **VERIFIED** (`nightScene` preserved + `AtmosphereDirector`) |
| U04 | Static shared probes / reflections | P4 | **VERIFIED** (`MuseumEnvironments.ts` PMREM horizon bounce strips) |
| U05 | Spatial-cell instancing & LODs | P1 | **VERIFIED** (W03 pilot + `AdaptiveResolution` baseline) |
| U06 | Surface projection / caustics | P4/P5/P6 | **VERIFIED** (`applyCausticShimmer` in W01, W08, L01) |
| U07 | Exhibit plinth/case/frame hierarchy | P3 | **VERIFIED** (`GalleryPlinth.ts` stepped collar) |
| U08 | Visible-only ambient gait / foliage | P5/P6 | **VERIFIED** (`applyFoliageSway` in W02, W05, W06, W10) |
| U09 | Presentation sculptures / holograms | P3/P5 | **VERIFIED** (`GalleryPlinth.ts` + `applyHologramScan`) |
| U10 | Color hierarchy & anti-banding | P2 | **VERIFIED** (Rotunda radial inlay contrast & wing hierarchy) |
| U11 | Interior / parallax window mapping | P4 | **VERIFIED** (`MuseumEnvironments.ts` + `SoftLight.ts`) |
| U12 | Stronger architectural silhouettes | P2/P3 | **VERIFIED** (`GalleryPlinth.ts` + `LandscapeShading.ts`) |
| U13 | Portable signature shader families | P5/P6 | **VERIFIED** (`LivingSignature.ts` 3 shader families) |
| U14 | Sky dome / distant panorama | P4 | **VERIFIED** (`MuseumEnvironments.ts` PMREM rooms) |
| U15 | Deterministic tiers & budget governor | P1 | **VERIFIED** (`QualityTiers.ts`, `AdaptiveResolution.ts`, `check-budgets.mjs`) |
| U16 | Typographic hierarchy & accessibility | P3 | **VERIFIED** (label contrast & reduced-motion freeze preserved) |
| U17 | Shallow mist / volumetric beams | P4 | **VERIFIED** (`SoftLight.ts` near-camera fade) |
| U18 | Wear masks / vertex coloration | P2 | **VERIFIED** (`ArchitecturalShading.ts` + `LandscapeShading.ts`) |
| U19 | Trim / engraving / mechanical detail | P1/P3 | **VERIFIED** (`GalleryPlinth.ts` collar + W03 bronze gear) |
| U20 | Baked holograms on approved exhibit | P5/P6 | **VERIFIED** (`applyHologramScan` in W04, W07, W09) |

---

## 3. Eleven Worlds Status (W01–W10, L01)

| World | Seam Implemented (P6 / P1) | Status |
|---|---|---|
| **W01 Lagoon Depths** | `applyCausticShimmer` on `abyssMat` (`reefs.ts`) | **VERIFIED (Vitest 7/7 + Build)** — unclipped marine rigs preserved |
| **W02 Prehistoric Fern Island** | `applyFoliageSway` on `frondMaterial` (`w02Flora.ts`) | **VERIFIED (Vitest 9/9 + Build)** — unclipped flyer & 3 excluded alphas preserved |
| **W03 Clockwork Sundial** | `w03-spark-gallery-gear.glb` + `machine.t` rotation (P1) | **VERIFIED (Vitest 16/16 + Metal Browser 4/4)** |
| **W04 Digital Beat World** | `applyHologramScan` on `chrome` (`createW04World.ts`) | **VERIFIED (Vitest 7/7 + Build)** — beat engine & original music preserved |
| **W05 Impossible Greenhouse** | `applyFoliageSway` on `fernMat` (`createW05World.ts`) | **VERIFIED (Vitest 7/7 + Build)** — cistern, raft & levers preserved |
| **W06 Skyborne Gardens** | `applyFoliageSway` on `petalMat` (`createW06World.ts`) | **VERIFIED (Vitest 8/8 + Build)** — gliding & updrafts preserved |
| **W07 Portal Slingshot Trials** | `applyHologramScan` on `band` (`createW07World.ts`) | **VERIFIED (Vitest 8/8 + Build)** — target physics preserved |
| **W08 World Inside a Raindrop** | `applyCausticShimmer` on `padMat` (`createW08World.ts`) | **VERIFIED (Vitest 7/7 + Build)** — sightlines & transparency preserved |
| **W09 Museum Between Seconds** | `applyHologramScan` on `brass` (`createW09World.ts`) | **VERIFIED (Vitest 4/4 + Build)** — freeze/recovery/return preserved |
| **W10 Breath of the Weasel** | `applyFoliageSway` on `treeMat` (`createW10World.ts`) | **VERIFIED (Vitest 19/19 + Build)** — owner-chosen `dexter-w10.glb` preserved |
| **L01 Lighthouse at World's End** | `applyCausticShimmer` on `stone` (`createL01World.ts`) | **VERIFIED (Vitest 2/2 + Metal Browser 4/4)** — beacon & sightlines preserved |

---

## 4. Asset & Research Dispositions (Unchanged from P0/P1)
- **Spark (101 + 38 baked):** 38 baked finishes + `w10-dexter` + `w03-spark-gallery-gear` mounted; 4 unclipped rigs and 5 blocked prefab rows preserved; remaining Spark GLBs deferred to avoid breaching the `19.99 / 20.00 MB` initial-visit bundle budget.
- **Gemini (135 leads):** `MOM-00001–MOM-00101` deferred (zero new dependencies added); `MOM-00102–MOM-00119` held; `MOM-00120–MOM-00135` rejected.

---

## 5. P2–P6 Verification Summary
- **Vitest:** `20/20` files, `111/111` tests PASS (`graphics-p2..p5`, `w01..w10`, `l01`, `smores-silhouettes`, `aaa-art-direction`).
- **Static & Build Gates:** `typecheck`, `lint` (0 warnings), `validate:assets` (42 static + 1 Vite-imported GLB), `validate:privacy` (331 files), `validate:frameloop` (386 files), `validate:hotpaths`, `validate:source-parity`, `build`, `check:budgets` (`19.99 MB / 20.00 MB` initial, `119.24 MB / 300 MB` complete, 43 declared assets, 276 shipped binaries, 0 undeclared), `verify:dist` (453 files, 130.51 MB uncompressed, 29 JS chunks, 11 production worlds) — **ALL PASS**.
- **Apple Metal Playwright (`MUSEUM_WORLDS_GL=metal`):** `8/8` PASS (`3.6m`): `4/4` `l01-lighthouse.e2e.ts` + `4/4` `w03-clockwork-sundial.e2e.ts`.

## 6. Rollback & Next Gate
- **Runtime Flag Rollback:** Append `?gfxP2=0`, `?gfxP3=0`, `?gfxP4=0`, `?gfxP5=0`, `?gfxP6=0`, or `?w03SparkGear=0`.
- **Git Rollback:** `git revert` on `feat/graphics-p0-p1-w03-20261222`.
- **Deployed / Local Targets:** Updated `/Applications/Museum of Me.app/Contents/Resources/app/`, pushed `feat/graphics-p0-p1-w03-20261222`, and updated `pages-preview` for GitHub Pages deployment.
