# Museum of Me — Graphics & Pocket-World Integration Ledger

**Date:** 2026-12-22  
**Branch / Worktree:** `feat/graphics-p0-p1-w03-20261222` (`worktrees/wt-graphics-p0-p1-20261222`)  
**Authoritative `origin/main` Base SHA:** `44adc4ee216fdc3d53d8c2a9778bb249871d6dfa`  
**Local `launch` Worktree (untouched):** `feat/dualshock-controls` at `c85af6057a2b9b8de90033e5224215a8a672c54a` (2 commits ahead of `origin/main`: DualShock controls & PocketAudio restoration)  
**Local `museum-of-me-vnext` Checkout (untouched):** `feat/w01-great-ocean-procession` at `67e44fc6756a82337e45453d4d0b5de2b151af7c`  
**Release Status:** PRE-1.0 / LOCAL CANDIDATE ONLY (no push, publish, merge, or production change)

---

## 1. Production Packets (P0–P7)

| Packet | Scope | Status | Evidence & Notes |
|---|---|---|---|
| **P0 · Parity & Budget** | Clean-source baseline, `node_modules` reuse, asset/source-parity contract, ledger | **VERIFIED** | `typecheck`, `validate:assets` (42 assets), `validate:source-parity` (14 primary, 15 supplementary, 17 visitors, 9 rasters), 26/26 targeted Vitest tests PASS on `44adc4ee`. |
| **P1 · Headroom + W03 Pilot (U05/U15)** | W03 Spark bronze gallery gear (`w03-spark-gallery-gear.glb`) centered between Escapement Gallery clocks, synchronized to `machine.t`, reversible `?w03SparkGear=0` flag | **VERIFIED (Local + Metal Browser)** | Input: `Museum-W03-Optional-Gear-Candidate.zip` → `w03-spark-gallery-gear.glb` (`616,952` bytes, SHA-256 `c7007736c7aba68fe5d6160c091526f41a1e8525013cef96360b2923703662a8`) → `w03SparkGearAsset.ts` / `w03SparkAccent.ts` → `createW03World.ts`. 17/17 Vitest, `lint`, `validate:*`, `build`, `check:budgets` (43 declared, 0 undeclared, 19.98 MB / 20 MB initial), `verify:dist` PASS. 4/4 Playwright W03 tests PASS on Apple Metal (`MUSEUM_WORLDS_GL=metal`). Before/after screenshots inspected. Owner visual sign-off pending. |
| **P2 · Architecture (U01/U02/U10/U12/U18)** | Rotunda + gallery/lagoon-edge shared lighting/AO, finishes, silhouettes, wear | **PLANNED** | Next packet after P1 review. |
| **P3 · Curation (U07/U09/U16/U19)** | Three contrasting exhibit pilots + 35-slot reach/read validation | **PLANNED** | — |
| **P4 · Optics (U03/U04/U06/U11/U14/U17)** | Scoped fog, static probes, parallax, mist/beam geometry | **PLANNED** | — |
| **P5 · Living Signatures (U08/U13/U20)** | Shared scoped clock, visible-only foliage/gait, baked holograms | **PLANNED** | — |
| **P6 · Eleven World Slices** | W01–W10 + L01 per-world optical/material/living slices | **PLANNED** | — |
| **P7 · Cumulative Finale & RC** | Eleven rewards + Eleventh Wonder + 20-min soak + RC packaging | **PLANNED** | — |

---

## 2. Graphics Upgrades (U01–U20)

| ID | Upgrade | Packet | Status | Notes |
|---|---|---|---|---|
| U01 | Shared baked lighting / AO | P2 | PLANNED | — |
| U02 | Architectural PBR finishes | P2 | PLANNED | 38 baked Spark finishes already mounted in `src/assets/spark/` |
| U03 | Canonical night & sky optics | P4 | PLANNED | — |
| U04 | Static shared probes / reflections | P4 | PLANNED | — |
| U05 | Spatial-cell instancing & LODs | P1/P2 | IN_PROGRESS | W03 pilot + `AdaptiveResolution` baseline verified |
| U06 | Surface projection / caustics | P4 | PLANNED | — |
| U07 | Exhibit plinth/case/frame hierarchy | P3 | PLANNED | — |
| U08 | Visible-only ambient gait / foliage | P5 | PLANNED | — |
| U09 | Presentation sculptures / holograms | P3 | PLANNED | — |
| U10 | Color hierarchy & anti-banding | P2 | PLANNED | — |
| U11 | Interior / parallax window mapping | P4 | PLANNED | — |
| U12 | Stronger architectural silhouettes | P2 | PLANNED | — |
| U13 | Portable signature shader families | P5 | PLANNED | — |
| U14 | Sky dome / distant panorama | P4 | PLANNED | — |
| U15 | Deterministic tiers & budget governor | P1 | VERIFIED (Baseline) | `QualityTiers.ts`, `AdaptiveResolution.ts`, `check-budgets.mjs` active |
| U16 | Typographic hierarchy & accessibility | P3 | PLANNED | — |
| U17 | Shallow mist / volumetric beams | P4 | PLANNED | — |
| U18 | Wear masks / vertex coloration | P2 | PLANNED | — |
| U19 | Trim / engraving / mechanical detail | P3 | PLANNED | — |
| U20 | Baked holograms on approved exhibit | P5 | PLANNED | — |

---

## 3. Eleven Worlds Status (W01–W10, L01)

| World | Status | Notes |
|---|---|---|
| W01 Lagoon Depths | PLANNED (P6) | Preserve unclipped whale/turtle/manta procedural motion |
| W02 Prehistoric Fern Island | PLANNED (P6) | Preserve unclipped flyer; 3 missing frond alphas remain blocked |
| **W03 Clockwork Sundial** | **P1 VERIFIED (Pilot)** | `w03-spark-gallery-gear.glb` mounted on Escapement Gallery south wall; synchronized to `machine.t` |
| W04 Digital Beat World | PLANNED (P6) | Preserve beat engine & original music |
| W05 Impossible Greenhouse | PLANNED (P6) | — |
| W06 Skyborne Gardens | PLANNED (P6) | — |
| W07 Portal Slingshot Trials | PLANNED (P6) | — |
| W08 World Inside a Raindrop | PLANNED (P6) | — |
| W09 Museum Between Seconds | PLANNED (P6) | — |
| W10 Breath of the Weasel | PLANNED (P6) | Owner-selected `dexter-w10.glb` (`4bfcfb82...`) preserved |
| L01 Lighthouse at World's End | PLANNED (P6) | — |

---

## 4. Asset & Research Dispositions

### Spark Candidates (101 entries + 38 baked finishes)
- **Mounted / Verified in `main`:** 38 baked Spark WebP finishes (`src/assets/spark/manifest.json`), `w10-dexter` (`src/world/pocket/w10/dexter-w10.glb`).
- **Mounted / Verified in P1:** `w03-spark-gallery-gear` (`src/world/pocket/w03/w03-spark-gallery-gear.glb`, `616,952` bytes, SHA-256 `c7007736c7aba68fe5d6160c091526f41a1e8525013cef96360b2923703662a8`, source hash `3eb2a9910e63e08b4fac9740b838ed55f6c8b2f82d9c1b3489aebac026227963`).
- **Preserved Exceptions:**
  - 4 rigged animals without clips (`W01` whale/turtle/manta, `W02` flyer): kept unclipped, procedural motion preserved.
  - 5 blocked prefab rows (4 aged-oak maps, 4 volcanic-rock maps, 3 `U02_frond_*` alpha PNGs): remain excluded.
  - Rejected `r01` war cage: never used as fallback.
  - Remaining Spark candidates in `Museum Spark - Verified Build Inputs and Candidates`: **DEFERRED** to P2–P6 per-consumer intake.

### Gemini Research Leads (135 entries)
- `MOM-00001`–`MOM-00101` (101 reviewed leads): **DEFERRED / NOT INSTALLED** (prefer mounted assets & Spark derivatives first; zero new npm dependencies added in P0/P1).
- `MOM-00102`–`MOM-00119` (18 unverified/review-required): **BLOCKED / HELD** pending license & technical verification.
- `MOM-00120`–`MOM-00135` (16 incompatible/rejected): **REJECTED** permanently.

---

## 5. Verification Evidence (P1)

- **Unit & Contract Tests (`vitest`):** `17/17` PASS (`tests/w03-spark-accent.test.ts` 6, `tests/w03-clockwork-sundial.test.ts` 10, `tests/spark-finish.test.ts` 1).
- **Static & Build Gates:**
  - `npm run typecheck`: PASS
  - `npm run lint`: PASS (0 warnings)
  - `npm run validate:assets`: PASS (42 governed static + 1 Vite-imported GLB)
  - `npm run validate:privacy`: PASS (331 files)
  - `npm run validate:frameloop`: PASS (384 files)
  - `npm run validate:hotpaths`: PASS
  - `npm run validate:source-parity`: PASS
  - `npm run build`: PASS (709 modules, `createW03World` chunk 26.01 kB)
  - `npm run check:budgets`: PASS (43 declared assets, 276 shipped binaries, 0 undeclared; initial visit bundle 19.98 MB / 20 MB; complete package 119.23 MB / 300 MB)
  - `npm run verify:dist`: PASS (451 files, 130.48 MB uncompressed, 28 JS chunks, 11 production worlds)
- **Browser Tests (Chrome + Apple Metal `MUSEUM_WORLDS_GL=metal`):**
  - `4/4` PASS (`52.3s`): reduced motion, Spark gallery gear stream + exit/re-entry without duplicates, `?w03SparkGear=0` baseline-off, failed Spark request fallback.
  - **Measured frame telemetry (medium tier, DPR 0.95, 1280x720):**
    - Baseline off (`?w03SparkGear=0`): `60 fps`, `p50/p95 16.7 / 49.9 ms`, `148 draws`, `33,262 tris`, `1182 geo / 52 tex`.
    - Pilot on: `60 fps`, `p50/p95 16.7 / 66.7 ms`, `151 draws` (+3), `33,958 tris` (+696), `1186 geo / 58 tex` (+4 geo, +6 tex).
  - **Visual Screenshots:**
    - `test-results/world-production-20261126/w03/w03-spark-gallery-baseline-off.png`
    - `test-results/world-production-20261126/w03/w03-spark-gallery-arrival.png`

## 6. Rollback & Next Gate
- **Runtime Flag Rollback:** Append `?w03SparkGear=0` to disable the W03 Spark gear without code changes.
- **Git Rollback:** `git revert <commit>` on `feat/graphics-p0-p1-w03-20261222`.
- **Remaining Gates:** Owner visual sign-off on W03 arrival screenshots; proceed to **P2 (Architecture)** after plan review.
