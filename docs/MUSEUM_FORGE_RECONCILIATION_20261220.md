# Museum Dex//Forge + Pocket Worlds reconciliation — 2026-12-20

One reconciled release bringing every Museum-intended Dex//Forge piece from
Dec 17–20 into account. "Flatten" is one reviewed squash merge onto `main`,
not a history rewrite and not a flattening of the app architecture.

## Checkpoint and rollback

- Starting `main`: `8f8f353f7988048d6224b663df012d0b426cd930`
  ("Polish Museum Forge exhibit rewards and courtyard finale", PR #111 squash).
- Starting Pages: `pages-preview` `26412b4eeeb7dd785bf3556f63952cdc044950b0`,
  live `build-info.json` receipt verified 2026-12-20.
- Both share tree `e99b3d02e069dbfbf16fd3c5d7d008433b22d9d2`. PRs #110 and
  #111 were already merged. This checkpoint is the known-good rollback
  reference.
- Branches compared, neither merged: `forge/first50-museum-review`
  (`df4a43e85aa48d2966b653cb2dfb29aae458d5ff`) has 0 of 19 files missing in
  main (11 byte-identical, 8 evolved past the branch — merging would
  regress); `feat/next50-museum-100-01-to-100-20`
  (`c345fc471f83bffd5752a1a8a2b879c2312866f2`) has 7 of 8 files
  byte-identical in main, and its one absent file
  (`tests/browser/next50-return-and-walk.e2e.ts`) is a seeded Passport-API
  fixture superseded by `tests/browser/next50-passport-reload.e2e.ts`.
  Importing it would fake the 100-17 proof, so it stays out.
- Drive source: DEX//FORGE folder `1ikqK0w2Xpi0-22f2T_mzCHPg4wtMv1Rg`
  (65 items, Dec 17–19, nothing dated Dec 20), cross-checked against the
  Ten/Fifty/100 catalogs, the Next-50 report/manifest, and the Dec 17 Forge
  Release Receipt (`1mMZ8enwz2SuXuRx5a4MFLgpKnFsCKrfi`) for intent.
- Canonical Bible: `westkitty/ChatGPT_Bible_Repo/bibles/Museum_of_Me_Bible.md`
  (Forge addendum `bibles/addenda/Museum_of_Me_2026-12-17_Forge_First50.md`).
  This ledger plus `docs/MUSEUM_BIBLE_APPEND_2026-12-20_FORGE_RECONCILIATION.md`
  are the in-repo append; the canonical Bible is not rewritten from here.

Statuses: `shipped` / `partial` / `missing` / `authoring only` / `blocked`.
Behavior was matched as well as files; overlaps produce one reward only
(10-03 = draft #02 = 100-05; 50-13 + 100-04; 50-14 + 100-07; 50-15 must not
become a parallel save — the Passport is the sole authority).

## Ledger — 28 Museum-intended focus items

| ID | Source | Intended destination | Current main equivalent | Status | Action in this release | Proof |
| --- | --- | --- | --- | --- | --- | --- |
| 10-03 Greenhouse After Bloom | Drive Ten Builds `1X1B41iQTkvca1ErN8cSF4YqJqQizEq9C` | W05 → Impossible Bloom | `LivingMuseumReveals` bloom + `GreenhouseMemoryTrail` | shipped | None; one reveal only | Quiet-mounted + living-museum tests |
| 50-13 Lagoon return fountain | Drive Fifty `1xhfou-FM3_Eef5dkLPUvw9Zzq9kbKiJo` | W01 → Ocean Procession | `LivingMuseumReveals` ocean forms | shipped | None | Quiet-mounted test; unseeded W01 return e2e |
| 50-14 Clockwork wake-up | Drive Fifty (same) | W03 → Mechanical Heartbeat | Synchronized native dials in `LivingMuseumReveals` | shipped | None; dials preserved | Quiet-mounted test |
| 50-15 Reveal registry / Payoff Hub | Drive Fifty (same) | Passport hub | `PassportPanel` reward locations; Passport sole authority | shipped | W10 now truthfully "Visible outside" | Panel code + quiet test |
| 50-17 Rain-to-dry study | Drive Fifty (same) | Workbench | `workbench3d/forge/` shelf | authoring only | Kept in workbench | Workbench README/tests |
| 50-18 Reading lectern | Drive Fifty (same) | Visitor accessibility | `lecternCards.ts` + `DeepPanel` | shipped | None | Existing panel tests |
| 50-27 Printable nameplate | Drive Fifty (same) | Workbench | `workbench3d/forge/assets/nameplate_*.stl` | authoring only | Kept in workbench; digitally verified only | Geometry proof in shelf |
| 50-30 Modular doors | Drive Fifty (same) | Workbench | `workbench3d/forge/assets/door-*.glb` | authoring only | Kept in workbench; not room geometry/colliders | Workbench README/tests |
| 100-01 Postcard from tomorrow | Drive 100 `1xlC6lh84iVok_FxGc6wwt2j_Ji_K8BgA` | QA tool | `src/next50/walkAndContinuity.ts` | authoring only | Kept as verification library | next50 work-orders test |
| 100-02 Finale conductor | Drive 100 (same) | Arrival Courtyard finale | `MuseumReturnFinale` + `CourtyardReturnFinale`, one-shot | shipped | Unchanged trigger/clock; W10 cue text honored, no invented icon | Courtyard finale tests (exactly-once, waiting, quiet) |
| 100-03 Continuity checker | Drive 100 (same) | QA tool | `walkAndContinuity.ts` | authoring only | Kept as verification library | next50 work-orders test |
| 100-04 Lagoon choreography | Drive 100 (same) | W01 Ocean Procession | Lagoon evaluator + mounted forms | shipped | None | Quiet-mounted test |
| 100-05 Bloom sightline lab | Drive 100 (same) | W05 Impossible Bloom | Mounted bloom + trail | shipped | None; same reward as 10-03 | Quiet-mounted test |
| 100-06 Fern echoes | Drive 100 (same) | W02 → Echoes of Prehistory | `LivingMuseumReveals` echoes | shipped | None | Quiet-mounted test |
| 100-07 Heartbeat propagation | Drive 100 (same) | W03 Mechanical Heartbeat | Mounted heartbeat + dials | shipped | None | Quiet-mounted test |
| 100-08 Kinetic Symphony | Drive 100 (same) | W04 → Kinetic Symphony | `InteriorForgeRewards` | shipped | None | Quiet-mounted test |
| 100-09 Sky Procession planner | Drive 100 (same) | W06 → Sky Procession | `DistantMuseumReveals` sky | shipped | None | Distant + quiet tests |
| 100-10 Delivery dispatch | Drive 100 (same) | W07 → Impossible Delivery System | `InteriorForgeRewards` parcel/display | shipped | None | Quiet-mounted test |
| 100-11 Prismatic angle lab | Drive 100 (same) | W08 → Prismatic Courtyard | `DistantMuseumReveals` prisms | shipped | None | Distant + quiet tests |
| 100-12 Celestial dial | Drive 100 (same) | W09 → Celestial Resurrection | `DistantMuseumReveals` observatory | shipped | None; no global clock mutation | Distant + quiet tests |
| 100-13 Hero's Return staging kit | Drive 100 (same) | W10 → Hero's Return, Southern Arrival Pier Memorial | Was title/spec/clue only | shipped (memorial); blocked (new rig) | Mounted approved cedar + weathered stone memorial + green-and-gold banners at pier anchor, Passport-gated, quiet-still; no likeness, existing W10 rig/cue untouched | Distant hero test; quiet test now 11/11 |
| 100-14 Guardian sightlines | Drive 100 (same) | L01 → Guardian of the Horizon | `DistantMuseumReveals` guardian + beam cap | shipped | None; L01 stays bonus, not a stamp | Distant + quiet tests |
| 100-15 Foreshadowing pass | Drive 100 (same) | All 11 clues | `ForgeForeshadowClues` | shipped | None; clues retire on completion | Existing clue tests |
| 100-16 Occlusion heatmap | Drive 100 (same) | QA tool | `courtyardSystems.ts` | authoring only | Kept as verification library | next50 work-orders test |
| 100-17 One-second return catcher | Drive 100 (same) | QA proof | Analyzer in `walkAndContinuity.ts`; seeded fixture superseded | partial | Added unseeded natural W01 journey e2e with first-frame return probe, reload, revisit-no-reaward; attempted 2026-12-20 on SwiftShader (0.4 fps, walk timed out at pier) so it skips loudly below 5 fps and still needs a Metal/GPU run | `tests/browser/w01-unseeded-return.e2e.ts` (authored, not yet green) |
| 100-18 Quiet completion layer | Drive 100 (same) | All 11 quiet states | Reduced-motion mounts | shipped | Extended from 10 to all 11 with W10 | `forge-quiet-mounted.test.ts` (11 scenes) |
| 100-19 Return-visit tour | Drive 100 (same) | Optional ground route | `MuseumReturnTour` + wayfinding | shipped | Added W10 pier memorial stop; routes proven over real collision graph | `living-museum-return-tour.test.ts` (4 stops, all pairs) |
| 100-20 Finale conflict matrix | Drive 100 (same) | QA tool | `courtyardSystems.ts` | authoring only | Kept as verification library | next50 work-orders test |

## Later Museum-related workbench pieces (Dec 18–19)

| Item | Source | Status | Disposition |
| --- | --- | --- | --- |
| Ten-Project-Drafts #02 Greenhouse That Remembers | Drive `1GXiTkFnQvjIM4rT_pIPfUGm8XNZmtGjd` | shipped | Behavior already in W05 bloom + seed/pollen trail; no second reveal |
| Ten-Project-Drafts #06 Museum of Things You Fixed | same file | authoring only | Standalone fictional exhibit, explicitly not Museum of Me |
| Ten-Project-Drafts #09 One Prop, Three Jobs | same file | authoring only | Production-kit draft; no live asset approved |
| Studio Expansion clockwork-courtyard Blender fixture | Drive folder `1-gsuUezfCJekNBcROQJAJbprAyMhAyYG` | authoring only | Synthetic sample; W03 technique reference, masters not imported |
| Courtyard Render Ladder 2026-12-19 | Drive `1wm3ecpyYfMC3X-PhfJ1VoyeNplsm_lKO` | authoring only | Synthetic stills; QA technique only |
| Reference Desk / Astra Atlas / Native Recipes | Drive folder `1TvyFBSaf_vsM5chb68QzxX5hq8AcnO7t` | authoring only | Reference system; workbench/docs only |
| Remaining 60 Native Toolkit (100-41…100-100) | Drive folder `1K53jbCrsD0lJB6KCg9meNkXYlvrLgXSl` | authoring only | Shared tools, not visitor features |
| Release Bench | Drive folder `1uuCfFauBpplUb6i00rNPvaFiuBdb6SYg` | authoring only | Intake/review/proof; sample graph not imported |
| First Light editions | Drive (multiple) | authoring only | Forge workshop editions |
| Reference-to-Rig Lantern-Moth | Drive folder `1BVQyMOyVC097av4O6LZF943A0ivjyORJ` | authoring only | Synthetic quadruped fixture; not Dexter, not a W10 substitute |
| Observatory Threshold / queue / brief | Drive (multiple) | authoring only | Forge infrastructure, not Museum content |

Excluded, not imported: S'mores (100-21…40), Drakken Zoo, West Cat /
Starsilk standalone pieces, Forge tooling (50-31…50, 100-41…100), private
narration masters and unapproved audio/art.

## Blocked / named dependencies

1. **Complete Standalone Build Index text unread** — Google Doc
   `1xFPRpURgHCGAPVVWzIinKothBFQoUy2YwUBchNfwNDI`; Google Docs connector not
   connected and Drive export is prohibited. Numbering/titles reconstructed
   from Ten/Fifty/100 catalogs + Next-50 report + Release Receipt, which
   agree on all 28 focus items. Any index-only item outside those catalogs
   remains unaccounted until Docs is connected.
2. **Approved playable Dexter rig for W10** — none in Drive or repo; the
   existing W10 rig/cue is kept as-is. The Hero's Return memorial ships
   without a new rig or likeness; an animated hero remains blocked on an
   approved rig, documented here rather than substituted.
3. **Narration V4 masters** — private listening review
   (`1djZ5ZDwXBuZ9iesXF8faggIKNjSl7hB3`) and wav/mp3 masters exist;
   publication approval is not established. Already-approved compressed
   narration in the repo is preserved unchanged.
4. **ZIP containers** — Drive source/proof ZIPs were inventoried as
   containers, not file-by-file; no private masters were downloaded into
   the repo.

## Preserved contracts

11 destinations, 35 exhibits, stable IDs, collision, controls,
accessibility, saves, approved narration, synchronized W03 dials, W05
seed/pollen wayfinding, Passport as sole authority (10 stamps + L01 bonus
outside the tally), one-shot Arrival Courtyard finale with exactly one
trigger and no competing save flag, existing W10 rig and cue. No duplicate
rewards, no blind merges, no mass cherry-picks.
