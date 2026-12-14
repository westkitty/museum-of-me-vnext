# WorldsVault Phase 2 + 3 evidence — Crystalline Ascendancy and Azure Resonance (2026-12-13)

Design records: [`WORLDSVAULT_CRYSTALLINE.md`](../../worldsvault/WORLDSVAULT_CRYSTALLINE.md) (Phase 2),
[`AZURE_RESONANCE.md`](../../worldsvault/AZURE_RESONANCE.md) (Phase 3), sources and licences
[`CRYSTALLINE_SOURCES.md`](../../worldsvault/CRYSTALLINE_SOURCES.md). Phase 2 raw evidence:
[`../worldsvault-crystal-20261213/`](../worldsvault-crystal-20261213/). Phase 1 graybox evidence is unchanged in
[`../worldsvault-20261213/`](../worldsvault-20261213/README.md).

Labels: **VERIFIED** (run named), **UNKNOWN**, **NOT RUN**.

## Conditions (actual)

MacBookAir10,1 · Apple M1 · Google Chrome 158 headed via Playwright (`channel: chrome`) · ANGLE Metal · 1440 × 900 ·
DPR 1 · renderer pixel ratio 1 · FOV 65° · Vite **dev server** (the feature is development-only by design; this is not
the governed production perf harness and not physical phone/tablet evidence). Every matched view uses identical
position, yaw, pitch, viewport, DPR and tier (`tests/browser/worldsvault.visual.ts`); adaptive resolution pinned to 1.
Screenshots are stored as JPEG q90 (converted from lossless captures to keep the repository small).

## Matched before / after (VERIFIED)

| Set | Directory | What |
|---|---|---|
| Before (Phase 1 graybox) | `../worldsvault-crystal-20261213/before/` | 14 poses × low/medium/high, capped timings |
| Phase 2 | `../worldsvault-crystal-20261213/after/` | same poses + close-ups, three tiers |
| **Phase 3 (current)** | `after/` | same poses + close-ups, three tiers |

Required views map to files `<tier>-<pose>.jpg`: 01 initial excavation · 02 intermediate descent · 03 deep crystalline
descent · 04a final bend / 04b concealed threshold · 05 first Geode reveal · 06 causeway approach · 07 central
platform · 08 plinth · 09 ceiling · 10a/10b inherited abyss poses (inside the platform rim) · **10c/10d honest abyss
views** (after-only: from the rim and over the causeway parapet; the parapet geometrically blocks views steeper than
≈ 33–42°) · 11 facets resting · 12 facets activated · close-ups 20 tunnel crystals, 21 cavern colony, 22 facet
margin, 23 plinth crystal, 24 keel, 25 portal crown. Poses 01–14 are the Phase 1 journey's own screenshot poses.

## Motion (VERIFIED — stills cannot prove streaming)

`sequences/motion-<pose>.mp4`: 36 consecutive in-browser captures per pose, timestamped from the page clock
(`sequences/visual-results.json`), encoded with the local ffmpeg at each sequence's **measured** capture rate
(3.4–5.6 fps; screenshots take ≈ 0.2–0.3 s each, so these are time-lapse-like, not real-time video).
`sequences/contact-<pose>.jpg` tiles eight of the frames. Poses: deep descent, final bend, reveal, causeway,
tunnel close-up, cavern colony, plinth crystal, keel, abyss from the rim. Observed in the frames: packets travelling
along Threads and the causeway inlay, parapet studs brightening as a pulse passes, coupled crystals brightening and
dimming, sparks at junctions.

**Reduced motion** (`reduced-motion/`, preference on): 8 frames at 0.25 s at two poses — currents steady, no sparks,
crystalline presentation retained.

## Optical candidates (Phase 2, VERIFIED)

See `CRYSTALLINE_SOURCES.md`: mean p50 A 7.16 / **B 11.61** / C 7.34 / selected 7.31 ms uncapped; B (native
transmission) rejected (≈ 2× cost near hero crystals, renderer-lifetime transmission target). Screenshots:
`../worldsvault-crystal-20261213/optics-comparison/`.

## Performance (VERIFIED, dev server)

Capped (vsync, the governed measure; budget interior p95 ≤ 20 ms, walk ≥ 55 fps), `after/visual-results.json`:
**every pose, every tier: 60 fps, p95 ≤ 17.7 ms** (one pose 59.3 fps: high, portal crown).

Uncapped (`--disable-gpu-vsync --disable-frame-rate-limit`), frame time ms p50 / p95, selected poses
(full tables: `../worldsvault-crystal-20261213/before-uncapped/`, `../worldsvault-crystal-20261213/after-uncapped/`, `after-uncapped/`):

| Pose (medium) | Graybox | Phase 2 | Phase 3 |
|---|---|---|---|
| 03 deep descent | 1.7 / 2.7 | 7.1 / 7.7 | 10.5 / 11.2 |
| 04a final bend | 3.8 / 4.2 | 7.4 / 9.5 | 11.4 / 16.1 |
| 05 reveal | 1.3 / 2.0 | 5.9 / 7.1 | 7.2 / 11.6 |
| 07 platform | 1.5 / 2.5 | 5.9 / 6.7 | 6.1 / 8.9 |
| 11 facets resting | 1.5 / 2.2 | 5.6 / 7.0 | 7.0 / 8.7 |
| 20 tunnel close-up | — | 7.7 / 8.8 | 10.9 / 11.9 |

High tier worst: 04a final bend 12.4 / 18.6 (Phase 2: 12.8 / 30.0). The final bend lies beneath the museum and
still issues ≈ 700 museum draw calls from the tunnel (pre-existing since Phase 1, not addressed: out of scope).
Cavern: 11 draw calls, ≈ 341 k triangles. Page/console errors: 0.

## Lifecycle, traversal, regression

**Phase 3 journey (VERIFIED, `journey/journey-results.json`, headed Chrome/Metal, 22 min):** walk Rotunda → plinth
172.1 s and back 171.7 s, sprint 38.1 / 38.1 s, all reached; walk 60 fps p95 17.4 / 17.6 ms (max 33.3 / 39.4 ms);
sprint p95 17.5 / 17.6 ms with **one isolated long frame each way (116.7 / 100.8 ms)** — recorded, not yet
diagnosed (candidates: first-view program compile or a build slice; Phase 2's 66.5 ms walk-in hitch is gone);
cavern idle / facets active p95 17.0 / 17.1 ms; longest build slice 16.2 ms; 340 643 triangles; ten entry/exit trips
all reached, growth after forced GC heap +0.51 MB, DOM / listeners / geometries / textures / interaction controls /
colliders +0; injected failed load leaves the gate closed and retries; default-off session has no doorway
(walker stops at 15.05 m). Screens in `journey/screens/`. Also see
`../worldsvault-crystal-20261213/journey/journey-results.json` (Phase 2 journey: walk 172.1 / 171.7 s, sprint 38.0 /
38.0 s, p95 ≤ 17.6 ms, ten trips heap +0.46 MB, DOM/listeners/geometries/textures/colliders +0, failed-load recovery
and default-off verified; one 66.5 ms frame during the Phase 2 walk-in).

## Validation on the final source (VERIFIED)

After the journey, one product fix landed: the build's slice clock measured from its last yield instead of from when
the build resumed, so every resume after a frame wait yielded again at once (one tiny slice per frame). Under
software rendering (CI) that made the opt-in smoke test time out. Fixed (`SliceBudget.start` stamped by the
context; slice widens to ≤ 50 ms only when frames already take > 40 ms; heavy buffer builds isolated by a yield).
Real GPU after the fix: build 1.3–1.4 s wall, 71–75 slices, longest 13.9–15.9 ms (three builds). The Phase 3
journey above ran before this fix (geometry and visuals identical; only build pacing changed).

| Check | Result |
|---|---|
| `npm run gate` (final source) | **PASS** exit 0 — 156 files, 1512/1512 tests, every validator, budgets, release dist |
| `tests/browser/worldsvault-optin.e2e.ts`, default config, software GL (CI-like) | **2/2** (5.4 min) |
| same, headed Chrome/Metal | **2/2** |
| `npx vitest run tests/worldsvault.test.ts tests/worldsvault-crystal.test.ts` | **38/38** |
| Production exclusion: built JS contains no WorldsVault runtime strings, no WorldsVault chunk | **PASS** (source maps carry only the type-only import text, as in Phase 1) |

## UNKNOWN / not done

Owner visual acceptance; physical phone/tablet; production-build performance (BLOCKED by design, dev-only feature);
real-time (≥ 30 fps) video capture; CI; merge; deployment.
