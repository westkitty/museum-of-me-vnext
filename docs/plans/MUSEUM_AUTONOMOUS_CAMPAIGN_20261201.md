# Museum of Me autonomous campaign — current ledger

**Objective:** improve and qualify the existing museum and eleven pocket worlds, then publish only qualified revisions. **Status: NOT COMPLETE.** This file records current campaign evidence; older V7 claims remain historical.

| Item | Current state |
|---|---|
| Starting `main` | `5614e365d680dd3d7c758c3dfbfc7b158824c7d3` |
| Campaign branch | `campaign/museum-integration-20261201` in `/Users/andrew/museum of me/worktrees/wt-campaign-20261201` |
| Current cycle | 2 — pocket-host cancellation and instance-buffer ownership |
| Latest pushed campaign SHA at this checkpoint | `859be24985ba2198c0be402ca4c5e490db189a4b` (PR #88) |
| Latest pushed host-correction SHA | `814b5a75146e840df068229bf29c1555a262b135` (draft PR #89; not merged) |
| Latest merged campaign SHA | `45620aea1457c8e14caf2e79a34a82e9b9b45c8d` (PR #88 squash); exact-head main CI `46712199315` PASS |
| Last verified published SHA | `45620aea1457c8e14caf2e79a34a82e9b9b45c8d`; deployment `46760681719`, hosted verifier and installed-Chrome smoke PASS |
| `pages-preview` | `45620aea`, equal to main; independent remote ref and public build-info readbacks agree |
| Active production worlds | none; `activeWorlds.json` is `[]` |

## Cycle 1: production bootstrap

The source had eleven real factories and a protected promotion list, but ordinary `main.ts` only started the rehearsal path. The change adds an ordinary bootstrap before the first visitor frame. `activeWorlds.json` is the reviewed ordered prefix. When empty, the build substitutes an inert bootstrap. When nonempty, the build keeps the normal registry path and removes inactive factory imports so their chunks do not enter the bundle. The existing rehearsal path continues to promote all eleven for local production-style tests.

**Evidence so far:** `npm run gate` passed 154 files / 1,467 tests, validators, 12.58 MB / 20 MB initial bundle, and release-dist verification with zero active worlds. A temporary `['W01']` normal build passed the unchanged 20 MB budget at 15.57 MB and release-dist verification with only the W01 chunk and three stems. Installed Chrome/ANGLE Metal loaded that normal build: W01 registered `verified` with a loader, W02 remained `dormant`, and no world chunk or stem was requested during ordinary boot. The temporary activation was removed; no world is being promoted by this campaign batch. Production-style rehearsal passed 5/5 in installed Chrome/ANGLE Metal, including offline package, lazy entry, ordered prefixes, earned W09→W10 progression, failed load, interruption and retry. Standalone package static, offline browser and runtime-source verification passed: two round trips, 14/14 installations, 17/17 visitors and zero remote requests. The first rehearsal invocation stopped before tests because Node required a JSON import attribute; this was corrected. The first standalone verifier stopped at missing managed Chromium; the configured installed-Chrome rerun passed. Full standard browser, physical-device and owner checks are separate.

## Eleven-world qualification matrix

`SOURCE` here means the factory exists in merged source. `REHEARSAL` refers to earlier V7 browser-emulated evidence, not a new campaign pass. None has current physical-device acceptance, owner visual/audio acceptance, or a passing current governing performance series. The W10 identity gate also remains closed. Therefore **0 fully technically qualified dormant, 11 blocked from activation** under the current mandatory release requirements.

| World | Source / prior evidence | Campaign change | Production state | Remaining release gates |
|---|---|---|---|---|
| W01 Lagoon Depths | SOURCE; V7 real keyboard journey and browser touch | Selective ordinary build fixture checked | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W02 Prehistoric Fern Island | SOURCE; V7 rehearsal route | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W03 Clockwork Sundial | SOURCE; V7 moving-support route | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W04 Digital Beat World | SOURCE; V7 E19 approach | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W05 Impossible Greenhouse | SOURCE; V7 roof approach | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W06 Skyborne Gardens | SOURCE; V7 flight route | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W07 Portal Slingshot Trials | SOURCE; V7 portal route | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W08 World Inside a Raindrop | SOURCE; V7 first-interaction and rill fixes | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W09 Museum Between Seconds | SOURCE; V7 pinch fix; intermittent focus miss unresolved | None | DORMANT | Focus diagnosis, time-rule owner decision, physical device, visual/audio acceptance, performance |
| L01 Lighthouse at World's End | SOURCE; V7 bonus route, no stamp | None | DORMANT | Physical device, visual/audio owner acceptance, performance |
| W10 Breath of the Weasel | SOURCE; V7 third-person route with test-only rig | None | DORMANT | Approved Dexter model, physical device, visual/audio owner acceptance, performance |

## Cycle 2: pocket host lifecycle correction

The preserved 2026-11-28 reconstruction supplied a bounded candidate for unowned instance buffers and entry cancellation during interior preparation. New focused regressions failed on the uncorrected baseline before the host change. After correction, focused unit tests passed 17/17; the installed-Chrome cancellation suite passed 2/2; the combined-head gate passed 154 files / 1,473 tests, 12.58 MB / 20 MB and release-dist verification; and the six-world long session passed. A full world suite **failed 3/89**, all at the intermittent W09 time-dial focus point. A single isolated W09 rerun passed, which does not close the failure. Standalone build and static checks passed. Two local software-WebGL cold boots exceeded 90 seconds, but installed-Chrome/ANGLE Metal offline round trips and runtime-source QA passed (14/14 installations, 17/17 visitors, zero remote requests). The software failure remains recorded. This batch is committed locally as `3a674da` and merged with current main in isolated branch `campaign/pocket-host-20261201`; it is **not merged to main or published** at this checkpoint. See [host correction](POCKET_HOST_CORRECTION_20261201.md).

Five repeated W09 keyboard routes on installed Chrome/ANGLE Metal failed 2/5 at the same dial, while three passed. On both failures the dial remained registered and visible at `(0, 1.65, 19)`, the camera was near `(0, 1.64, 20)`, and the interaction ray returned no hit. A second five-route run with expanded mesh/ray diagnostics passed 5/5, so it produced no new failure state and did not clear the first result. The bounded investigation stopped without a W09 product change. This is a reproduced failure, not a passing world gate.

## Performance and preservation

The V7 governing series failed 8/12, 10/12 and 9/12, including exterior p99 and second-entry misses. It has not been superseded by a matched campaign measurement. On this host at campaign start, one-minute load was 18.94 and `fileproviderd` exceeded 100% CPU. A later empty-prefix headless M1 diagnostic started within protocol limits but had incomplete host sampling; it **failed 2/12** budgets, exterior idle and walk p99 both 33.3 ms against ≤20 ms. [Raw results and limits](../evidence/museum-campaign-20261201/performance/REPORT.md). This is not a passing or admissible V7 acceptance series. No threshold or route was changed. The original W01 worktree's four untracked files, all existing world worktrees, and the unrelated experimental exhibit PR #57 were left untouched.

## Next actions

1. Finish exact-head ordinary browser checks and repair any confirmed regression.
2. Commit and push the bootstrap batch, inspect pull request exact-head CI, and merge only if qualified.
3. Complete the baseline Pages deployment readback; then profile the exterior walk when the host satisfies the V7 protocol. Continue world-specific quality and acceptance work without promoting blocked worlds.

**Reproduce:** `npm run gate`; `MUSEUM_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' MUSEUM_WORLDS_GL=metal npx playwright test -c playwright.rehearsal.config.ts`; `npm run build:standalone && npm run verify:standalone`; `node scripts/verify-pages-hosted.mjs https://westkitty.github.io/museum-of-me-vnext/ <expected-sha>`.
