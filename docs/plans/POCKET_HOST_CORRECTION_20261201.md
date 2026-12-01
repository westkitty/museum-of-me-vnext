# Pocket host lifecycle correction — 2026-12-01

**State:** isolated local candidate on `campaign/pocket-host-20261201`, based on `main` `5614e365d680dd3d7c758c3dfbfc7b158824c7d3` before integration with newer main. This is an independently tested reconstruction from the preserved 2026-11-28 correction worktree. The unavailable original Attempt A/B patches remain **UNKNOWN**; this candidate does not claim to recover them. Production worlds remain dormant.

## Reproduced defects on uncorrected main

The new focused regressions failed before source changes:

- `InstancedMesh.dispose()` was never called for a world-owned mesh on ordinary exit, failed load, or late completion after cancellation (three failures). The borrowed geometry was deliberately kept outside the world scope.
- `abortPendingEntry()` returned false while a request waited for interior preparation; the queued request could proceed after the abort (one failure).
- A scope could not distinguish an instanced mesh already owned by an asset lease from a newly claimed world mesh (one missing method/ownership failure).

## Bounded correction

`ResourceScope` claims only previously unowned `InstancedMesh` buffers beneath a pocket root. Geometry, material and texture ownership stays with the existing scope or asset lease. The host invokes this claim on exit and pending-load cleanup; the registry invokes it on failed-load cleanup. A late factory completion after scope disposal disposes only the late mesh buffer. A subsequent review found that mesh owner entries needed removal on `dispose()` and `releaseAll()`; the candidate now does that. A queued-entry generation invalidates an entry cancelled during interior preparation. The existing one-loop world and museum restoration paths remain unchanged.

## Verification

| Check | Result |
|---|---|
| Focused resource/W01 host unit tests | PASS 17/17 after red baseline (5 new failures); the seventeenth covers owner-entry release |
| Installed Chrome/ANGLE Metal entry cancellation | PASS 2/2, including pagehide during interior preparation |
| `npm run gate` | PASS 154 files / 1,472 tests; 12.58 MB / 20 MB; release dist PASS |
| Combined-head `npm run gate` after owner-entry regression and main merge | PASS 154 files / 1,473 tests; 12.58 MB / 20 MB; release dist PASS; 0 production worlds |
| Six-world long session | PASS 1/1, two passes with W01/W02/W03/W09/W10/L01, failed and interrupted loads, return to exterior with zero pocket roots and music |
| Dedicated full world suite | **FAIL 86/89** in 1.5 h. All three failures were the W09 time-dial focus miss at z≈20, including the long session. This is the known intermittent W09 issue, but a one-case rerun PASS 1/1 does not explain or clear the original failures. |
| Standalone build and offline browser | Build/static PASS. Two local installed-Chrome software-WebGL runs **FAIL** at the 90 s cold-boot assertion; the page initialized just after the timeout, with zero page errors. An alternative installed-Chrome/ANGLE Metal offline browser run **PASS** (two round trips, 17 visitors); Metal runtime-source QA **PASS** (14/14 installations, 17/17 visitors, zero remote requests). The software result remains FAIL. |

The long-session renderer geometry counter rose during its first pass and then held at 994 on the second pass; that counter alone does not prove instance-buffer disposal. Direct disposal spies are the ownership evidence. Browser-emulated behavior is not physical-device or owner acceptance. No new performance improvement is claimed.

A separate installed-Chrome/ANGLE Metal W09 diagnostic repeated the keyboard route five times: **3 passed, 2 failed** at the first time dial. On both failures, the dial was registered and visible at `(0, 1.65, 19)`, with camera near `(0, 1.64, 20)` and a ray aimed toward it, but a direct raycast against the dial returned no hit. A second five-route run with expanded mesh/ray diagnostics passed 5/5 and did not reproduce the state; it does not clear the first failures. The bounded investigation stopped without a W09 product change. The helper now records read-only target and ray diagnostics if aim fails again.

The standalone verifiers retain software WebGL by default. On this Apple Silicon host, `MUSEUM_BROWSER_EXECUTABLE='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' MUSEUM_STANDALONE_GL=metal npm run verify:standalone` selects the installed Metal backend for both browser checks; it does not change CI's default or the 90 s/60 s timeouts.

## Integration and remaining gates

The correction was committed as `3a674da` and newer main `45620aea` merged in the isolated branch. Push this branch for CI. Do not merge until the remaining qualification failures have been adjudicated. Preserve the original dirty correction worktree. Do not promote worlds. The W09 focus failure remains a separate investigation; the isolated rerun is insufficient to close it.
