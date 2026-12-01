# Empty-prefix performance diagnostic — 2026-12-01

**Candidate:** `13a9691df114c01bf2d2593fc9c4c6323d52bc43`, with no active pocket worlds. **Result:** budget FAIL 2/12; **not an admissible V7 acceptance trial** because host sampling was approximately every 30 seconds, rather than the protocol's 15 seconds. No matched before/after trial was run, and no performance improvement is claimed.

Command: `MUSEUM_PERF_HEADLESS=1 npm run perf:device`. All three Playwright workloads passed; the budget checker exited 1. Hardware and renderer: MacBookAir10,1, Apple M1, 8 GB, headless Chrome 158, ANGLE Metal, 1440×900, DPR 1. Start: one-minute load 2.07, free memory 68%, no outside process at 50% CPU. Sampled in-run load peaked at 5.90, below the protocol's 6.0 cutoff. `deleted`, `duetexpertd`, `secd` and the Codex renderer each appeared above 50% CPU in isolated samples; consecutive 15-second records are unavailable.

| Budget | Measured | Limit | Result |
|---|---:|---:|---|
| Exterior idle p99 | 33.3 ms | ≤20 ms | FAIL |
| Exterior walk p99 | 33.3 ms | ≤20 ms | FAIL |
| Exterior walk FPS | 59 | ≥55 | PASS |
| Interior steady p95 | 16.7 ms | ≤20 ms | PASS |
| After-return p99 | 16.8 ms | ≤20 ms | PASS |
| First-entry worst | 150 ms | ≤900 ms hard, 100 ms target | PASS hard / WARN target |
| Second-entry worst | 50 ms | ≤50 ms | PASS at limit |
| Remaining five hard budgets | Within limits | Existing limits | PASS |

Raw measurements: [device](device-results.json), [transitions](transition-results.json). The existing V7 8/12, 10/12 and 9/12 failures are not superseded. Headed representative-device acceptance remains unverified. The next performance work should sample the host at the governed interval and perform a matched baseline/candidate comparison before attributing a code effect.
