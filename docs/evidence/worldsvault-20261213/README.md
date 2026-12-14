# WorldsVault graybox — evidence record (2026-12-13)

Scope: Phase 1 walkable graybox for owner review of scale and reveal. Local worktree
`~/museum of me/worktrees/wt-worldsvault-20261213`, branch `feat/worldsvault-graybox`, base `origin/main`
`6d5584588afbde5a06764b092b291e9e5612479b`, **uncommitted**. Labels: VERIFIED (command shown), UNKNOWN, BLOCKED.

## Machine and browser (actual)

MacBookAir10,1 · Apple M1 · Google Chrome 158 (headed, Playwright `channel: chrome`) · ANGLE Metal
(`ANGLE Metal Renderer: Apple M1`) · 1440 × 900 · DPR 1 (renderer pixel ratio 1) · quality tier "medium" (auto).
**Important:** the WorldsVault opt-in exists only in development, so every in-vault frame figure below is
from the **Vite dev server**, not a production preview. It is not the governed production perf harness
(`npm run perf:device`) and is not physical phone/tablet evidence.

## Baseline before editing (VERIFIED)

`npx vitest run` on the untouched `origin/main` worktree: 154 files, **1474/1474** passed.

## Default OFF unchanged (VERIFIED)

Same Vitest probe run against an extracted copy of `origin/main` (git archive) and this branch, default options:
collider snapshot SHA-256 `c539703c7f22e21ce440e3caf4057b5f139629e988f002601c908791dab9cc29` (1151 colliders) in both;
191 642 support/wall probes identical (`0bfac18d…8b3271`); zone lookups over 600 × 600 m × 9 heights identical
(`db436219…701aea`); 461 meshes in both. Browser: default session has no context, NE face solid (walker stops at
15.05 m, y = 0), zone `rotunda` — `tests/browser/worldsvault-optin.e2e.ts` and journey `disabled` block;
screenshot `screens/00-disabled-ne-face.png`.

## Automated checks (VERIFIED)

| Command | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npm run lint` | clean (0 warnings) |
| `npx vitest run tests/worldsvault.test.ts` | **29/29** — spec/schema, concealment sightlines, zones gate, protected volumes, default-off identity, walk/sprint both ways, seam continuity (pose, velocity, grounded, last-safe, camera interpolation), rapid ×10 seam crossings, airborne crossing, parapet/double-jump containment, recovery in both frames, activation/illumination independence, gate, failed-build rollback/retry, 10 build/release cycles |
| `npx vitest run` (full) | **155 files, 1503/1503** |
| `npm run gate` | **PASS** (exit 0): build:collection, typecheck, lint, 1503/1503 tests, release tools, mapping/content/privacy/frameloop/hotpaths/assets/exhibits/source-parity validators, QA, production build, `check:budgets` PASS, `verify:dist` PASS |
| `MUSEUM_BROWSER_EXECUTABLE=<Chrome> npx playwright test tests/browser/worldsvault-optin.e2e.ts` (software GL, default config) | **2/2** (default session; opt-in lazy build, doorway, seam there and back) |
| `npx playwright test -c playwright.worldsvault.config.ts` (headed Chrome/Metal) | **1/1**, 22.8 min → `journey-results.json`, `screens/` |
| `npx vite-node scripts/worldsvault-measure.ts` | `spatial-measurements.json`, `plan.svg`, `elevation.svg` |

Two existing tests (`tests/traversal.test.ts`, `tests/ui.test.ts`) iterate every zone centre; they now assert
the WorldsVault centre with its gate active and that nothing resolves to it with the gate off. No other existing
test was changed.

## Real-browser journey (Chrome/Metal, dev server) — `journey-results.json`

| Measure | Result |
|---|---|
| Lazy build at the Rotunda | 26 slices, longest **10.7 ms**; 37 176 triangles; 1182 colliders |
| Walk in, Rotunda doorway → plinth | **172.1 s** (2 min 52 s), reached |
| Walk out, plinth → Rotunda | **171.7 s**, reached, zone `rotunda` |
| Sprint in / out | **38.0 s / 38.0 s** |
| Frames, walk in | 60 fps; p50 16.7 / p95 17.9 / p99 18.6 / max 18.8 ms; 0 frames > 33 ms |
| Frames, walk out | 60 fps; p95 18.6 / p99 18.7 / max 33.4 ms; 0 > 33.4 ms |
| Frames, sprint in / out | 60 fps; p95 18.1 / 18.0, p99 18.5 / 18.6 ms |
| Interior steady (atrium), same session | 60 fps; p95 16.8 / p99 18.3 ms |
| Rotunda facing the open doorway, vault built | 60 fps; p95 16.8 / p99 18.0 ms |
| Cavern idle / facets active | 60 fps; p95 18.2 / 18.7, p99 18.6 / 18.7 ms; 9 draw calls, 4 246 triangles |
| Plinth via real interact key (F) | focus `worldsvault:plinth`, activation 0.996 after 6 s |
| Failed load (injected) | state `failed`, gate closed, no overlay, walker stopped at the wall (15.05 m), retried → `ready` after cool-down |
| Ten entry/exit trips (build → sprint through the seam and back → leave → release) | all reached; 28.1 s each way; builds 11 / releases 11; seam 12 forward / 12 back; 0 recoveries |
| Growth trip 1 → trip 10, after forced GC | heap **+0.44 MB**, DOM **+0** nodes, listeners +0, geometries +0, textures +0, interaction controls +0, colliders +0 |
| Page errors | none (main, disabled, screenshot sessions) |

Governing budgets (`tests/perf/budgets.json`, M1 Chrome Metal 1440×900 DPR 1): interior p95 ≤ 20 ms; exterior p99 ≤ 20 ms;
walk ≥ 55 fps; ten-trip DOM ≤ 20 nodes, heap ≤ 5 MB. The in-vault dev-server figures above fall within those numbers;
**this is not the governed production measurement** (the feature cannot run in a production build by design) and
exterior figures were not re-measured because nothing exterior changed (default-off identity above). Budgets were not changed.

## Screenshots (`screens/`, scene only — HUD hidden for capture)

00 disabled NE face · 01 entrance · 02 excavation (after the steps) · 03 mid-spiral · 04 crystal transition ·
05 final bend · 06 reveal threshold · 07 reveal at the bridge · 08 bridge · 09 plinth resting · 10 plinth activated ·
11 overhead · 12 / 12b abyss (retaken from the platform rim) · 13 / 14 facets activated / resting · 15 return toward the
Rotunda · 16 back in the Rotunda · 17 map opened on the causeway (with HUD).
Viewpoints 11, 12, 12b were placed directly after the route had been walked. **Walkthrough video: NOT RECORDED** —
Playwright's ffmpeg is not installed here and was not downloaded without approval.

## Production exclusion (VERIFIED)

After `npm run build`, `dist/` contains no WorldsVault chunk and none of its runtime strings (the context import sits
inside a static `import.meta.env.DEV` block). Only the small pure spatial data used by `layout.ts`/`Museum.ts`
remains, dormant (zone gate off, option off).

## Order of evidence (honest note)

The 22.8-min Chrome/Metal journey ran on the code before two final small source changes: (1) the tunnel shell's
build slices are now counted rather than keyed to whole-metre arc lengths (finer slicing; the old code built the
shell in one slice yet still measured 10.7 ms longest slice in the browser), and (2) the DEV guard above. After both,
the full Vitest suite, `npm run gate`, `verify:dist`, lint and the browser opt-in smoke e2e were re-run and pass.
The Metal journey itself was not re-run.

## Known limitations / UNKNOWN

- Owner visual acceptance of scale, darkness, threads, facet layout and reveal: UNKNOWN (no reference images available).
- The fully illuminated shell reads closer than 120 m and the abyss reads weakly in stills — a visual-review item.
- Physical phone/tablet, touch and controller play in the vault: not run (touch uses the same intent as the stick the
  journey drove; not device evidence).
- Production-build performance of the vault: BLOCKED by design (development-only opt-in).
- CI, commit, push, merge, deployment: not performed.
