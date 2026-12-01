# Museum of Me — what to do next

Written 2026-12-01 at the end of a low-quota session. Facts below were checked against
`origin/main` (`36ab07f`) that day. Working copy also kept at repo root as NEXT_SESSION.md (untracked).

**How to use this:** open a new chat in this folder and type
"Read NEXT_SESSION.md and do step 1." Then "do step 2", and so on.

Health on 2026-12-01: typecheck clean, 133 test files / 1,344 tests passing.

---

## Step 1 — Upload the README update (5 minutes, small)

- Branch `docs/readme-november-island-additions` (commit `1d7b126`) adds the November island
  additions and the "pocket worlds are dormant" note to README.md. It is local only.
- It lives in a temporary worktree under the old session's scratch folder; if that folder is
  gone, the branch itself is still in this repo.
- To do: push the branch, open a PR to `main`, merge after the owner looks at it.
- Then clean up: `git worktree prune`.

## Step 2 — Find out why the pocket-world speed test failed (the big one)

- Evidence: `docs/evidence/world-production-20261126/v7/performance/TRIALS.md`.
- What happened: baseline passed 12/12; the three final trials scored 8/12, 10/12, 9/12.
- Misses: exterior idle/walk p99 ≈ 33.3 ms (limit 20), workshop-2000 p99 33.4 ms,
  second-entry worst frame 83–233 ms (limit 50). 33.3 ms = exactly one dropped 60 Hz frame.
- Main suspect: the Mac was busy during the failed runs (load 15–35 vs 5 when it passed;
  `secd` and `replayd` screen-capture service eating CPU). Code barely changed. Not proven.
- What would settle it (written in the evidence): an interleaved A/B on a quiet machine —
  baseline tree `refs/checkpoints/world-production-v7-w09-softlock` (A) vs final candidate
  `refs/checkpoints/world-production-v7-final-candidate` (B), order A1 → B1 → B2 → A2.
- Before running: quit browsers, notes, screen recording/sharing, other Claude sessions.
- Rule from the evidence: tree must be frozen during a series; never change thresholds to pass.
- Outcome: if A and B both drop frames on a busy Mac → it's the machine, record that and rerun
  quiet. If B is slower than A on a quiet Mac → a real regression, find which change caused it.

## Step 3 — Switch on ONE pocket world (only after step 2 passes)

- Worlds are dormant in production; activation is an owner decision (you).
- The "not open yet" stubs are wired in `src/app/App.ts` (around lines 320–420:
  `dormantLabel` / `dormantActivate`), e.g. L01 Lighthouse lens, W09 Broken Orrery, W04.
- Best first candidate: **W09 Museum Between Seconds** — already "playable local"
  (`src/world/pocket/w09/`, unit 2/2 and browser 1/1 passing). Still needs touch,
  lifecycle, device and owner visual checks.
- Do it on a new branch, run `npm run gate`, run the perf check again, then PR.
- If one world behaves, repeat for the others one at a time.

## Step 4 — Decide what to do with unfinished branches (not on GitHub)

| Branch | State | Suggestion |
|---|---|---|
| `feat/w01-great-ocean-procession` (checked out) | 3 commits ahead, not pushed. W01 world + 3-stem music | Push and open a PR so it isn't lost |
| `feat/w02-prehistoric-fern-preview` | 4 commits ahead, not pushed. W02 fern island first route slice | Push and open a PR (draft) |
| `correction/pocket-reconstruction-20261128` | Same as main now | Safe to delete |
| PR #57 `arena/eight-replacements` | Old open PR, 8 experimental exhibit replacements | Decide: keep, or close |

There are 19 worktrees for this repo (`git worktree list`). Review and remove finished ones.

## Step 5 — Small known repairs

- Exhibits **E02, E07, E08, E11**: parts poke through the shared 2.6 m bay plinth.
  Measured but not fixed (`docs/COMPLETION_MATRIX.md` line ~86). E17 and E34 show how it was fixed.
- **E27 The Full Weasel**: marked UNVERIFIED — check it opens from the cabinet in a browser.
- `docs/SANCTUARY_ROUTING_PROPOSAL.md`: owner decision pending (read and say yes/no).

## Step 6 — Things only you (the owner) can check by eye

Lots of items say "human acceptance pending". Not urgent. Easiest way: run `npm run dev`,
walk around, and tell Claude what looks wrong. Main ones:
- Island: lighthouse, observatory, Rootbound Hollow, sky islands, rooftop café, Hot Dog Man.
- Exhibits marked "VERIFIED BY BROWSER; human acceptance pending" in `docs/COMPLETION_MATRIX.md`.

## Not urgent

- Rest of the GitHub READMEs: 100+ repos. Do 2–3 per session, most important first.
