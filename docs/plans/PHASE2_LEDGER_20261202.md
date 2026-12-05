# Phase II integration checkpoint — 2026-12-02

The integrated candidate combines the three independently reviewed slices in [W01](PHASE2_W01_20261201.md), [W09](PHASE2_W09_DIAL_20261201.md), and the [pollinator meadow](PHASE2_MEADOW_20261201.md). `activeWorlds.json` remains empty: W01–W10 and L01 exist as development previews, but all eleven remain dormant in production. This is not a world-activation approval.

## Visitor-visible changes and evidence

- W01 Turtle, Ray and Whale reefs gained distinct, scoped instanced coral gardens. Same-route before/after images and complete keyboard/touch route receipts are in the W01 record.
- W09's visible time dial is unchanged; an interaction-only, dial-sized target repairs a reproducible centre-ray miss. Baseline keyboard route: 2/5; after: 5/5. Touch and six-world long session passed. Movement-driven time remains unchanged.
- The exterior pollinator meadow gained a quality-tiered, scope-owned flower carpet; same-view before/after images are in the meadow record.

Fresh exterior captures also show visual opportunities that are not yet resolved: dense crowns obscure parts of the western ravine, the long east facade reads as a uniform band, the reflecting rill is visually subdued at eye height, and the rear garden reveal is often blocked by foreground geometry. The 30-view exterior capture passed; these observations do not constitute the requested complete interior and exterior visual audit or owner acceptance.

## Qualification and open gates

- Each slice passed its local full source gate and focused browser checks. Original PRs #90–#92 did **not** pass exact-head CI: #90 and #92 missed a 44 px touch-size assertion by 0.00012 px due to fractional layout rounding; #91's pinned Builder import timed out once at the 120-second test limit. Other jobs passed. The integration candidate raises only the Visit Thread primary button minimum to 45 px. Its focused narrow-viewport test passed locally. The unchanged Builder import test passed locally in 9.6 seconds; its CI timeout remains unclassified until the integrated rerun. The integrated `npm run gate` passed 154 files / 1,474 unit tests, 13 release-tool tests, 12.58 MB/20 MB, and zero active production worlds.
- The declared M1 performance protocol requires one-minute load ≤3.0 at admission. A 2026-12-01 sample was 3.43, with 59% free memory; no matched performance series was started. Performance gain and governing acceptance remain **UNKNOWN**.
- The integrated installed-Chrome/ANGLE Metal W01 and W09 complete keyboard routes passed 2/2 on the combined checkout. The 30-view exterior signature capture passed, and its meadow view was inspected again.
- Physical-device touch, owner visual/audio review, W09 time-rule decision, W10 approved Dexter identity, and the world-by-world promotion gates remain open. W01's original three stems are unchanged.

## Owner review

From the integrated checkout, run `npm run dev -- --host 127.0.0.1 --port 4191 --strictPort`, then open `http://127.0.0.1:4191/?preview=all`. Walk from the arrival pier and use the normal museum controls. The W01 east-lagoon dive opens the three-reef route and original music; W09 is at the observatory. Review all eleven previews, with sound on and muted where relevant. This development URL is not the public Pages release. Record device, browser, world, visual/audio judgement and input results before approving an activation.

## 2026-12-04 W06 candidate

The Skyborne Gardens finale previously sent every migrating seed 30–90 m above the summit. On the `648cf66` published baseline, the completed garden view had almost no seeds in sight. The W06 change keeps the existing particle count and one draw call; one sixth of the seeds settle within 10–25 m horizontally and 4–18 m above the summit, while the others keep the high spiral. [Same-route frames](../evidence/phase2-w06-migration-20261204/README.md) show the additional overhead seeds at completion. The Chrome/ANGLE Metal keyboard and emulated-touch routes each passed through return once, and the local gate passed 154 files / 1,474 tests plus release-dist with zero active production worlds. [PR #101](https://github.com/westkitty/museum-of-me-vnext/pull/101) passed all seven exact-head checks and merged as `44f55fa0b459abb31e990a4c7f5f6a9788e4e1aa`, independently read back on remote main. Merged-main CI, Pages and hosted readback remain separate checkpoints. Physical-device performance and owner acceptance remain open; no world was activated.

Two other isolated candidates remain held: W05 ivy redistribution still formed a conspicuous overhead row and its keyboard journey twice stopped at the preexisting raft-valve focus point before the ivy; an east-facade pilaster prototype rendered as plain gold posts at eye level. Neither is part of this W06 integration. The earlier rill prototype also remains held for insufficient visible improvement.

## 2026-12-04 W05 candidate on W06 main

The held W05 ivy iteration was refined: all 90 existing leaves now form irregular side clusters that reveal the Vine Gallery from the rising raft. The visible valve wheel could miss a center ray through its open torus; a scoped, interaction-only hub proxy closes that focus gap without adding a visible draw call or collider. [Before and final raft views](../evidence/phase2-w05-20261204/README.md) were inspected. After the hub fix, full installed-Chrome/ANGLE Metal keyboard and emulated-touch journeys each passed once through the Bloom and return. The lead cherry-picked the six-file W05 commit onto exact W06 merged main in an isolated integration worktree. On that combined tree, the full local gate passed 154 files / 1,474 tests and release-dist with zero production worlds; both W05 journeys passed again. Remote CI and publication remain pending. The east facade and rill remain held. No world activation or owner/device/performance acceptance is implied.
