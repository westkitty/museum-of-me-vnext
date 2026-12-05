# Narration checkpoint — 2026-12-04

Branch `claude/narration-importer-20261204` in the isolated Claude worktree, based on main `b5cafeb`. All commits are local; nothing is pushed.

## Done and verified

| Commit | Slice | Proof |
|---|---|---|
| `d6e5e76` | standalone importer | 8 node tests |
| `78334d2` | staging, exact-take review tool, idempotent import | node tests: staging 5, review 2 (server: loopback, token, Host, outside-repo writes) |
| `93f7c1c` | NarrationPlayer through the existing AudioManager; arrival and control-room triggers | vitest: 10 adapter tests on the real AudioManager/AudioAssetLoader, 4 synthetic round-trip tests |
| `2977e98` | private preview kept out of production builds; release verifier guard | rebuilt `dist/`: 0 WAVs, `verify:dist` PASS, initial visit 12.59 MB / 20 MB; regression test |

`npm run test:release-tools`: 29/29. Typecheck and full lint pass.

## Real audio, local only

- **Staged:** 250 verified WAVs, one per script ID, 250 unique checksums, none absent, no problems. Folder: `~/.museum-narration-private/stage-20261204/`, outside the repo and iCloud.
  - 125 from the five Projector packs, each verified against its own index; every caption matches the script.
  - 99 Big Mac split takes, each copy hash-checked against its source on Big Mac.
  - 26 Big Mac replacement renders, each checked against its render record as well.
- **Review queues:** 218 takes outside any queue; 32 flagged (25 `flagged-split`, 7 `replacement-needs-listening`).
- **Imported into the git-ignored local preview:** 250 mapped, all provisional, 32 still flagged. A re-import copied nothing and removed nothing.
- **Not copied:** no master WAV, no alternate takes, no reference rows. No audio is in Git.

## Browser smoke of real triggers (quiet host, installed Chrome, real local preview)

`npx playwright test --config tests/narration-local/playwright.config.ts`: 1/1 passed in 2.0 minutes. Admission readings beforehand: load 2.27, busiest outside process 41%, 53% memory free, pressure green.

| Trigger | Result |
|---|---|
| `arr-01`, arrival entry | played 6.16 s; caption equals the script; entry did not wait |
| `ctl-07`, first visitor-menu opening | played 5.52 s; once per visit |
| `ctl-13`, first passport opening | played 6.80 s |

Other checks:
- `arr-02` with its file returning 404 → failed, caption shown.
- `arr-03` → interrupted by `arr-04`, which played; replay played `arr-04` again.
- `arr-05` while muted → caption only; no request for its audio.
- Flagged take `obs-04` (`flagged-split`) played.
- No page errors.

## Full gate (quiet host)

`npm run gate` on `f7960e1`: PASS, exit 0, 11:33–11:35. Admission reading: load 2.89, busiest outside process under 30%, 74% memory free, pressure green.
- vitest 156 files / 1,488 tests; release tools 29/29; typecheck and lint;
- every validator, QA report, build, budgets (initial visit 12.59 MB / 20 MB);
- `verify:dist`: 0 published narration clips, no private preview audio or code.

## Owner listening review (complete)

All 32 flagged takes reviewed. Decisions are in `~/.museum-narration-private/review-decisions.json`, each bound to its exact checksum. 31 were made on the review page; `zip-02` was approved by the owner in chat and recorded through the same server check.

| Verdict | Count | Takes |
|---|---|---|
| Acceptable | 23 | `fsh-05`, `lag-04`, `lag-08`, `lag-12`, `obs-04`, `pk-03`, `pk-04`, `pk-05`, `pkt-02`, `pkt-07`, `pkt-09`, `rel-01`, `rel-06`, `rel-10`, `roo-01`, `roo-04`, `ski-03`, `sky-06`, `w01-01`, `wfl-01`, `zip-02`, `zip-03`, `zip-04` |
| Needs re-render | 9 | `hot-04`, `lag-06`, `pk-02`, `rel-03`, `rel-04`, `rel-05`, `saf-03`, `ski-02`, `wfl-03` |

Re-imported with `--review` into the local preview:

| | Takes |
|---|---|
| In the preview | 241 of 250 |
| Approved after listening | 23 |
| Still provisional (never flagged) | 218 |
| Left out, need re-render (caption only) | 9 |
| Flagged and unreviewed | 0 |

0 errors, 0 warnings; the 9 left-out files were removed from the preview folder and manifest. Staged originals are unchanged.

## Owner-requested re-renders (2026-12-04)

The 9 "Needs re-render" takes were rendered again on Big Mac with the same guarded runner logic as the earlier replacements (exact cloned voice verified, receipt before each submission, no resubmission, downloaded checksum checked). New folder only: `master-split/owner-rerenders-20261204/`; nothing in `clips/`, `receipts/` or `recovered-renders/` was touched.

| Take | Seconds | Whisper check |
|---|---|---|
| `hot-04` | 5.52 | flagged (edges differ) |
| `lag-06` | 4.72 | flagged (edges differ) |
| `pk-02` | 5.36 | pass |
| `rel-03` | 6.40 | flagged (edges differ) |
| `rel-04` | 7.04 | flagged (edges differ) |
| `rel-05` | 4.24 | pass |
| `saf-03` | 4.24 | flagged (edges differ) |
| `ski-02` | 6.32 | flagged (edges differ) |
| `wfl-03` | 6.96 | pass |

- Copied to `~/.museum-narration-private/stage-20261204-rerenders/`. All 9 copies match their Big Mac hashes and receipts, and all 250 takes match the new `approvals.json`.
- The 9 are new takes recorded as `uncertain`, so they don't play. The old "Needs re-render" verdicts are stale for them. A dry-run import gives the same 241 clips.

## Owner review of the re-renders

8 of the 9 new takes were marked Acceptable: `hot-04`, `lag-06`, `rel-03`, `rel-04`, `rel-05`, `saf-03`, `ski-02`, `wfl-03`. `pk-02` (`11eec82a…`) was marked Needs re-render again. The import with `stage-20261204-rerenders` gave 249 of 250 clips: 31 approved after listening, 218 provisional, none flagged and unreviewed. 8 files were copied, with 0 errors and 0 warnings. `pk-02` is caption-only.

## Second re-render of `pk-02`

`pk-02` was rendered again into the new Big Mac folder `master-split/owner-rerenders-20261204-pk02-r2/`. The rejected take `11eec82a…` stays on record. The new take `687e5dab…` is 6.48 s, and its Whisper check passed (coverage 0.95, precision 0.95, first and last words match). It was staged in `~/.museum-narration-private/stage-20261204-pk02-r2/`, where all 250 takes match their checksums. The owner approved it in chat, recorded through the review server's exact-take check.

## Current state: 250 of 250 in the local preview

Import from `stage-20261204-pk02-r2` with `--review`: 250 accepted, 0 skipped, 0 warnings, 0 errors.

| | Takes |
|---|---|
| Approved by the owner after listening | 32 |
| Provisionally approved, never flagged | 218 |
| Flagged and unreviewed, or left out | 0 |

## Final sign-off, archive and publication (2026-12-04)

- **Sign-off:** the owner approved all 250 takes for publication in chat.
- **Archive:** the 250 original WAVs are in Google Drive, My Drive › `museum_clips`, with `SHA256SUMS.txt`, the staging approvals and the review decisions. All 250 copies were checksum-verified.
- **Encoding:** `npm run encode:narration` → `~/.museum-narration-private/encoded-20261204/`.
  - 250 mono AAC `.m4a` at 24 kbps, 4.82 MB in total;
  - loudness −18.4 to −18.1 LUFS; true peak −5.1 to −1.5 dBTP;
  - every file is bound to its exact approved source take.
- **Published:** imported with `--strict` into `src/assets/audio/narration/`: 240 published, 0 provisional, 0 errors. The 10 lines for dormant pocket worlds W01, W02 and W09 (`w01-01`…`w09-03`) are held back, because no pocket world is active and dormant-world material must not ship. They stay encoded and signed off for when those worlds are activated.
- **Release check:** a narrator clip in the build must now match the published manifest by ID, format and checksum.

## Verification so far

- `npm run test:release-tools`: 31/31, including the encoder test on synthetic mono and stereo takes.
- Narration vitest: 14/14.
- **Not yet run locally:** the full `npm run gate`, `check:budgets` against a fresh build, and the browser smoke against the published clips. The Mac was busy at both readings (load 6–9, during the Google Drive upload). The PR's CI runs the full gate and the browser suite.

## CI on PR #100

- **Run 1:** the budget check reported all 250 clips as undeclared, because they're registered at runtime from the manifest. Fixed in `ce1c07a`: the manifest declares them, by exact ID and format.
- **Run 2:** the budget check passed (17.50 MB of 20 MB). `verify:dist` then stopped the 10 dormant-world lines as pocket-world leaks. Fixed by holding them back (above).

## Still pending

- The local gate and a published-clip browser smoke on a quiet Mac.
- Merging is the owner's decision.

## Full cue wiring (local commits after PR head `085e7be`; not pushed)

The approved script is now bound through `src/content/narrationScript.ts`, which has one entry per script ID, and a pure `NarrationDirector`. The full table — moment, trigger code, reachability and tests for all 250 — is generated in [NARRATION_COVERAGE.md](NARRATION_COVERAGE.md).

| Status | Lines |
|---|---|
| Wired and reachable | 148 |
| Gated: bound or held behind a closed gate (dormant worlds, passport unlock) | 25 |
| Waiting for a feature (relics, bookcase, parkour, fishing, zip line, waterfall, weather, safety net, reachable sky islands) | 43 |
| Alternate takes, not separate cues (`idl-01`…`idl-04`) | 4 |
| Blocked: needs an owner decision or a missing signal | 30 |

**Audio behaviour, shared museum-wide:**
- one narrator at a time, at least 8 s between lines, and a 1.5 s dwell before place lines;
- nothing stale is queued: events expire after 2.5 s, and follow-ups and place lines expire;
- once per visit, counted only when delivered;
- the soundtrack dips about 6 dB only while a line is audible;
- wired lines are preloaded once sound is on;
- hiding the tab stops the current line, and the narrator is silent while a film plays.

**Unit evidence (run on a busy Mac):** narration tests 185/185, including `narration-sweep`, which plays each wired line under its own condition and checks it doesn't repeat. HUD, input and accessibility tests 67/67. Typecheck and lint are clean.

**Still pending, needing a quiet Mac:**
- the full `npm run gate`;
- the full unit suite;
- the cold production walkthrough, `tests/narration-published/`.

`tests/narration-local/` (the dev preview smoke) predates the director, and its timing expectations are superseded by the production walkthrough.

## Owner decisions applied (local, after `a25cca7`)

- **Coverage:** 168 wired, 25 gated, 48 unbuilt features, 0 alternates, 9 blocked (before this: 150 / 25 / 48 / 4 / 23).
- **Preload:** every visitor downloads the wired clips as the museum opens, so they're ready before entry.
- **Replies to the visitor's own actions:**
  - they wait for the current line (at most 6 s) instead of being dropped by the 8 s gap;
  - they're dropped if their panel closes first.
- **Tab return:** nothing from before the switch is said late.
- **`ctl-20` stays blocked:** R is taken in cinema controls, engaged installations and the Workshop. L is unused everywhere.
- **Still blocked:**
  - the six exhibit-theme lines, awaiting the owner's exhibit choices;
  - `bal-02` and `plz-09`, awaiting real geometry signals.

**Runtime, still pending a quiet Mac:**
- the full gate;
- the cold production walkthrough: network cut, south wing, beam looking away and toward, delayed reply, soundtrack, tab switch.

## Frozen candidate (after `f978d42`)

- **Coverage:** 172 wired, 25 gated, 48 unbuilt features, 0 alternates, 5 blocked.
- **Blocked:**
  - `eas-04`: no confident screen exhibit;
  - `sou-04`: E25 is a solo encounter, which doesn't match "people worked together";
  - `wes-04`: no bookcase geometry;
  - `bal-02`: no railing geometry;
  - `plz-09`: no outer-wall geometry.
- **L repeats the narrator** (`ctl-20` on the first press):
  - never from text entry, menus or an engaged exhibit, and never over another line;
  - shown in the desktop hints and the welcome text;
  - R keeps its cinema, installation and Workshop uses.
- **Exhibit lines bound:** `nor-04` → E01, `inf-04` → E34, `med-04` → E16 (a prerecorded performance replayed).
- **Entry with sound on** waits for the route narration to settle, at most 30 s, with "Preparing the narration…" on the welcome. Silent entry never waits.
- **Walkthrough:** an ordinary cold visitor path with no hooks. Entry is refused while a route clip is held, then the network is cut and the visitor walks to the waymarkers and the lighthouse.
