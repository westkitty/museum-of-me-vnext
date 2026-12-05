# Reverse-order world review W10 → L01 → W09 → W08: Claude lane, 2026-12-05

Branch: `claude/reverse-order-w10-w08-20261205` (local ref only, never pushed), based on `origin/main`
`6d5584588afbde5a06764b092b291e9e5612479b` (fresh `ls-remote`; remote `git@github.com:westkitty/museum-of-me-vnext.git`).
This reverses only the work order; public activation order and every acceptance gate are unchanged.

**Host mode: READ-ONLY.** Data volume free space was 8.0–8.8 GiB, below the 11 GiB threshold, with iCloud (`bird`,
`cloudd`) active. Per instruction there is no worktree, dependency tree, Chrome run, build, test run or benchmark.
This branch has **no checkout**. Commits were written with git plumbing (`GIT_INDEX_FILE` temporary index,
`commit-tree`) and contain only this evidence folder. Source was read from main's object store
(`git show 6d55845:…`), so no checkout was touched.

Not used or modified: Codex's `phase2/pocket-private-integration-20261205` worktree and its commits; the protected
primary; the narration worktree; the exterior candidate `2b6d3b4`; W08 `0c83b0c` and the held drafts.

Labels: **passed**, **failed**, **not run**, **existing evidence** (an earlier dated run, cited, not re-run).
Nothing here is physical-device, owner or formal performance acceptance.

## Slice 1: W10 Breath of the Weasel (read-only review)

### Route as authored (main `6d55845`)

The **entrance** is the southern pier wind guide (`pocket-portal:w10-pier`, at (4, −0.5, 195)), shown only once W10
is playable, i.e. after an earned stamp. There is also a rooftop Flight Pad II destination (`pocket-portal:w10-roof`).
The route then runs:

1. Spawn on the plateau (0, 12, 36).
2. Take the glider at (0, 12, 30).
3. Glide to the valley.
4. Grip the cliff at (15, 0, −28) and climb with stamina; at y ≥ 8 the visitor crests to (15, 8, −33).
5. Push both shrine stones 3 notches each; the gate opens.
6. Ride the canyon updraft to the far overlook (0, 3, −99).
7. Panorama reveal, then the return marker at (0, 4.4, −103).

**Recovery:** below y −8, or z < −80 with y < 2.8, resets to the last checkpoint (`valley-camp`, `shrine-ledge`,
`far-overlook`) or to spawn. **Exit:** the return marker after the panorama, or Back to Museum.

### Coverage

| Requirement | Status |
|---|---|
| Natural museum entrance, private preview | **not run** now. Existing evidence: V6 natural approach `docs/evidence/world-production-20261126/v6-sessions/natural-approach/w10-entrance.jpg`; V7 roof entrance on foot `…/v7/museum-approach/w10_roof-keyboard-entrance.png`. The focused route test `tests/browser/w10-breath-of-the-weasel.e2e.ts` uses a **diagnostic** in-memory W09 stamp and `placeInMuseum` beside the pier, so it is not a natural approach |
| Route: glider, climb, stones, updraft, panorama | **not run** now. Existing evidence: keyboard and touch journeys `…/v6-touch/w10-touch/`, `…/v6-sessions/session-{keyboard,touch}/w10/` |
| Movement actions: walk, sprint, jump, glide, climb with stamina, interact | **not run**. Unit test covers glider, climb completion and stones by teleports |
| Recovery: fall reset to checkpoint | **not run**. **No existing test exercises the fall reset**; see suspected bug 2 |
| Exit and return to the pier entry pose | **not run** now. Existing evidence: route test asserts return within 1 m of entry and no persistent passport write |
| Repeated return | **not run** now. Existing evidence: the V6/V7 long sessions and the 10-visit lifecycle in the world ledger |
| Rig | `TEST_ONLY_NOT_APPROVED_DEXTER` by source; the rig ignores `pose`, so every pose looks the same |

### Suspected W10-local bugs (source-proven ordering, behaviour not run)

Both come from `createW10World.ts` and the frame order `App.ts:895–896` (`player.fixedUpdate`, then the pocket
world's `fixedUpdate`). Neither is fixed here: the instruction is to fix only proven bugs, and proof needs the draft
test run. Repro: [`drafts/w10-route-integrity.test.ts.draft`](drafts/w10-route-integrity.test.ts.draft).

1. **The climb never lets go.** The world sets `velocity.y = 0` after the player integrates gravity, so a climbing
   visitor sinks only ~0.37 m/s (22 m/s² × 1/60 s). Climbing ends only at y ≥ 8 or on a fall reset, and the player
   still moves horizontally. Expected on main:
   - walking back or sideways off the cliff mid-climb drifts the visitor away with `climbing` still true;
   - gliding is disabled throughout;
   - after landing, holding forward anywhere lifts the visitor straight up at 3.2 m/s, then teleports them to the
     shrine ledge.

   Draft fix, W10-local: at the top of the climbing branch,
   `if (Math.hypot(p.x - 15, p.z + 28) > 6.5) { climbing = false; ctx.announce('You let go of the cliff.', 4); }`.
   6.5 m is the existing 5 m grip radius plus a margin. The intended climb is unchanged.
2. **A refused checkpoint is never retried.** `checkpoint(id)` pushes `id` into its list whether or not
   `ctx.saveCheckpoint()` succeeds, and never tries that id again. The live host refuses any save unless ground is
   within 0.1 m (`PocketWorldHost.isSupported`). So a visitor who is airborne when they first enter a zone (a glide
   across z −85 for `far-overlook`, a jump at the shrine ledge) spends that checkpoint without saving it. A later
   fall then resets them to an earlier camp, and the snapshot lists a checkpoint that does not exist.

   This corrects my first reading: no mid-air respawn loop is possible, because the host never stores an
   unsupported position.

   Draft fix, W10-local: `if (!checkpoints.includes(id) && ctx.saveCheckpoint()) checkpoints.push(id);`, so the
   save is retried each step until it succeeds. W02 already honours the return value
   (`checkpointSaved = ctx.saveCheckpoint()`). **The same pattern is in L01 and W09** (see below).

### Dexter asset handoff

[`W10_DEXTER_ASSET_HANDOFF.md`](W10_DEXTER_ASSET_HANDOFF.md) covers what the seam accepts, the six poses, existing
references (candidates only), the reference gap and what an approved model still needs. No rig was replaced and no
likeness was judged or approved.

### Next action for W10 (when the host has ≥ 11 GiB free and no heavy job)

1. Create an isolated worktree on this branch.
2. Move the draft to `tests/w10-route-integrity.test.ts` and run it on unmodified main source. Expect both cases to
   fail. If a case passes, drop that suspected bug.
3. Apply only the fixes whose case failed. Re-run the draft, `tests/w10-breath-of-the-weasel.test.ts` and
   `tests/w10-dexter-character.test.ts`.
4. Run the W10 keyboard journey once in installed Chrome/ANGLE Metal, with a natural pier approach and two re-entries.

## Shared finding: refused checkpoints are spent (L01, W09, W10)

`PocketWorldHost.saveCheckpoint` returns `false` unless ground is within 0.1 m of the visitor (`isSupported`).
Three worlds in this lane record the checkpoint id before saving, and never retry it:

- L01 `createL01World.ts:123`
- W09 `createW09World.ts:152–155` (`markCheckpoint`)
- W10 `createW10World.ts:167`

W01–W08 do not share this helper. W02 honours the return value and W08 saves only when grounded on the terrace.
The fix is world-local in each file: push the id only after `ctx.saveCheckpoint()` returns `true`. It needs no host
change. **Not applied**: it must first fail a run on main (see the W10 draft case 2 for the harness pattern; for L01
and W09, cross a zone boundary while airborne, then stand inside it and check the saved anchor).

## Slice 2: L01 Lighthouse at World's End (read-only review)

**Route (main `6d55845`):**

1. Spawn (0, 0, 26) on the lantern island.
2. The sweeping beam reveals light path 0 when it aligns, or at once under reduced motion.
3. Watch island (stage 1), then path 1, then keeper island (stage 2), then path 2, then beacon island (stage 3).
4. Optional tide pool at (21, 0.06, −3).
5. Restore the beacon (22, 2.2, −35); the 7 s panorama runs (0.2 s under reduced motion).
6. Return light (22, 1.45, −40). Completion is a bonus with no stamp (`stampSlot: null`).

Recovery: below y −10, back to the last checkpoint or spawn. Teleport and restore both zero velocity.
Cleanup: dynamic floors cleared in `dispose`; rails and colliders live in the session's own `CollisionWorld` (host
line 353); interactions are released through the host's `interactionUnbinds`. L01 has no audio of its own.

| Requirement | Status |
|---|---|
| Natural approach | **not run**. The route test enters with `placeInMuseum` at the lighthouse gallery (174.5, 11.5, 152), so it is diagnostic. Existing evidence: V6 natural-approach captures (`36ab07f`, 2026-11-27) |
| Real interaction, finale, return | **not run** now. Existing evidence: `tests/browser/l01-lighthouse.e2e.ts` real-time route, touch route, reduced motion |
| Repeated re-entry | **not run** now. Existing evidence: "Back exits without completion and a repeat visit starts with the beacon dark", and the 10-visit lifecycle. These predate host fix `52ed30d` (2026-12-01) |
| Fall recovery | **not run**. No existing test exercises the y < −10 reset |
| Control/audio cleanup | by source as above; **not run** |
| World-local defects | only the shared spent-checkpoint pattern. L01's zones are entered on walkable paths, so it bites only when the visitor jumps across a zone boundary |

L01's world source is byte-identical between `36ab07f` (its captures) and main.

**Next:** in a safe window, walk to the lighthouse lens from the pier once (natural approach), complete, Back on a
second visit, re-enter a third time, and add a fall-reset case to the unit test.

## Slice 3: W09 Museum Between Seconds (read-only review; time rule untouched)

**Current mechanic, as on main `6d55845`, preserved:**

- Local time advances only while a movement key or the touch stick (> 0.12) is held and the player is not frozen.
  The rate is distance moved, or 3.4 m/s × dt when pushing against something, capped at 12 m/s × dt, times 0.8.
- Standing still freezes it. Camera-only and involuntary travel do not count (unit-tested).
- The time dial adds 1.5. An unaligned constellation dial also adds 1.5 instead of latching.
- The orrery bridge opens at local time 5. Constellation targets are 3 and 8 (mod 12, ±1.2). Both aligned opens the
  meteor bridge.
- The three meteor stones' x positions follow local time on fully railed platforms and ramps; `addRamp` adds side
  walls by default.
- Finale: 8 s past z −65 (0.2 s under reduced motion). The exit star then completes, and the stamp unlocks W10.

**What your time-rule decision would affect (no change made):**

1. `fixedUpdate`'s intent rule and `BLOCKED_PACE` (3.4), the V7 behaviour change that answered the V6 stone stall.
   Reverting to "only actual movement" re-opens that stall, unless the stones or gaps change.
2. The copy, which currently says two things:
   - arrival: "Step and the sky moves. Stop and it waits."
   - dial: "The sky advances while you stand still. Movement also carries time forward."
   - unaligned dial: "…advances the sky while you stand still."

   Any rule change should reconcile these.
3. The dials' +1.5 steps, the bridge threshold (5) and the targets (3, 8 ± 1.2). These define how far a visitor must
   walk or press.
4. Meteor positions, the orrery and constellation rotation, all driven by local time.
5. Tests: `tests/w09-museum-between-seconds.test.ts` (4 cases encode the current rule),
   `tests/browser/w09-cascade-pinch.e2e.ts` and the W09 keyboard and touch journeys.

| Requirement | Status |
|---|---|
| Natural approach (southern ruined observatory) | **not run**. The route test enters with `placeInMuseum` at (88, 2.5, 100.5) |
| Real interaction, finale, return | **not run** now. Existing evidence: keyboard and touch journeys and cascade-pinch test. W09 source changed after the 11-27 captures (`aea6880`, dial interaction proxy, 2026-12-02); the handoff records 5/5 repeated routes after it |
| Repeated re-entry, control cleanup | **not run** now. Dynamic floors and meteor walls cleared in `dispose`; no W09 audio |
| World-local defects | only the shared spent-checkpoint pattern (`markCheckpoint`) |

**Next:** in a safe window, run the W09 unit test and keyboard journey unchanged, then one natural approach from the
pier with a Back and re-entry. Do not touch the rule or copy.

## Slice 4: W08 World Inside a Raindrop (read-only review of main; candidate untouched)

**Revision labels.**

- **main `6d55845`:** W08 source is byte-identical to `36ab07f` (2026-11-27). The existing captures
  `docs/evidence/world-production-20261126/w08/` (11 files), `…/v6-touch/w08-touch/` (9) and
  `…/v6-sessions/natural-approach/` therefore show **main's** W08 world code, on the pre-`52ed30d` host.
- **`0c83b0c`** (held splash-visibility candidate, 2026-12-05): changes `w08Drop.ts` and adds its own frames. It
  was not read beyond its stat, not merged, not remade.
- **`wt-phase2-w08-view-20261205`** (held diagnostic camera test): not touched.

**Private route (main):**

1. Enter at the rill droplet: the browser test places the visitor at (−2, 0, 146).
2. Three acts: lens 1 to the glass stair; drift pad; lens 2 to the span; lens 3 to the rising bubble; Crown.
3. Finale fall and splash; the exit ring opens on the Crown.

Optional rainbow seed at the far prism.

**Fallback and recovery on main:**

- below y −6, reset to the checkpoint or spawn, with velocity zeroed;
- a fall taller than a storey, once a terrace is reached, lifts the visitor back to the last terrace;
- checkpoints save only when grounded within 0.3 m of a terrace, so the host never refuses them;
- `dispose` clears the pad and bubble floors.

Publicly, with W08 not playable, the droplet says "A quiet reflection lingers on the rill. World Inside a Raindrop
(W08) is not open yet."

| Requirement | Status |
|---|---|
| Private visitor route from main | **not run** now. Existing evidence: real-time keyboard journey, touch journey, reduced motion, optional seed with Back and fresh repeats (all `36ab07f`, main-equivalent W08 source) |
| Fallback: fall recovery, soft-fall, dormant message | by source as above; **not run** |
| Known open item | the finale splash is hard to see from the Crown route. That is the held candidate's subject, left for its own review |

No W08-local defect found in source. Stop before W07: it belongs to Codex's continuation lane.

## Checkpoint: exact next action

The host is still below 11 GiB (8.0–8.8 GiB observed). When it has ≥ 11 GiB free, no iCloud copy, no Codex build or
browser run, and green memory:

1. `git worktree add "/Users/andrew/museum of me/worktrees/wt-claude-reverse-20261205" claude/reverse-order-w10-w08-20261205`,
   symlinking `node_modules` to an idle worktree with the identical `package-lock.json` blob `bb9aff6`.
2. W10: run the draft repro on main source; fix only failing cases; re-run W10 unit tests and one Chrome keyboard
   journey with a natural pier approach and two re-entries.
3. L01 and W09: the same spent-checkpoint repro and fix, then the natural approach, Back and re-entry runs above.
4. W08: one main-source keyboard journey with a Back and fresh repeat, labelled `6d55845`.
