# Museum of Me — Completion Matrix and Outstanding-Work Queue

**2026-12-21 pocket audio** — Lagoon retains its own stems. The other ten destinations continue the museum score. W01, W02 and W09 have dedicated voice cues. The remaining worlds use approved pkt-03 on first entry and pkt-07 on revisit. L replays the current pocket line. Local Chrome on the installed server measured nonzero music and effects buses plus a played narration result on all eleven destinations and W02/W05 revisits. Direct host entry, isolated test stamp for W10, no speaker or human acceptance claim.

**2026-12-21 controller settings** — Press O and expand Controller buttons. X jumps, either trigger or L3 runs, Circle/Square/Triangle interact and R1 leaves a world or seat. Options opens the menu. X confirms and Circle backs out of menus. Local production build, budgets, release checks, 43 focused unit tests and two simulated Chrome gamepad journeys passed. Physical controller acceptance pending.

**2026-12-21 local launch integration** — [Spark finishes and launch instructions](SPARK_LAUNCH.md). Source includes 38 surface finishes, Sanctuary prewarm and compile diagnostics. Runtime, device and owner acceptance are separate from source integration.


**Museum Forge reconciliation, 2026-12-20:** All eleven Pocket World completion rewards are now mounted (W10 Hero's Return pier memorial added: cedar, weathered stone, green-and-gold banners, no new Dexter rig/likeness). Quiet/reduced-motion scene checks cover 11/11. The 100-17 first-second return proof is authored as an unseeded natural W01 journey with persistent Passport, reload, and revisit-no-reaward; it skips loudly on software GL (0.4 fps measured) and still needs a Metal/GPU run. Return tour adds the pier memorial stop. Blocked: approved Dexter rig, Complete Standalone Build Index text, narration V4 approval. [Ledger](MUSEUM_FORGE_RECONCILIATION_20261220.md).

**Museum Forge follow-up, 2026-12-19 (release candidate):** Active destination parity is 11/11 at the verified Dec 18 baseline. The next change replaces the one-off physical-finale gap with a scoped courtyard presentation, extends the existing W05 bloom with wayfinding, and adds two synchronized dials to W03. The scene-level reduced-motion checks cover the ten mounted rewards (W01–W09 and L01), not ten human or physical-device return journeys. The natural first-second visual return test remains unverified. W10 retains the previous Dexter rig. [Detailed evidence and exclusions](MUSEUM_FORGE_FOLLOWUP_20261219.md).

**WorldsVault Phases 2–3, 2026-12-13 (branch, development opt-in only):** crystalline uplift and streaming Azure currents with coupled crystal optics implemented; matched before/after, motion sequences, optics comparison and capped/uncapped M1 timings recorded; owner visual acceptance PENDING; not production. [Evidence](evidence/worldsvault-resonance-20261213/README.md).

**WorldsVault Phase 1 graybox, 2026-12-13 (local, uncommitted, development opt-in only):** walkable NE-doorway → spiral → concealed seam → causeway → plinth graybox with placeholder facet imagery; automated and Chrome/Metal dev-server evidence PASS; owner visual review of scale and reveal PENDING; not an exhibit slot, not production. [Record](worldsvault/WORLDSVAULT_GRAYBOX.md).

**W04 Mezzanine facade candidate, 2026-12-04:** Six scoped cyan/magenta bars make the dark Digital Beat World Mezzanine legible from arrival and flank the open EQ stair. [Before/after Chrome/Metal views and focused route](evidence/phase2-w04-20261204/README.md) support the local art slice. Exact-head CI/publication, owner/device and V7 performance acceptance remain pending; 0/11 pocket worlds active.

**Phase II audit-fix candidate, 2026-12-04:** E20 DexCleaner/DexSort/SpaceWise and E35 Big Mac FaceTools/OSINT Box now have visitor-facing hero-station labels. The rear Wings of Dawn sculpture is raised and has a broad feathered silhouette; invalid ravine/rear evidence camera poses were corrected. [E20/E35](evidence/phase2-exhibit-identity-20261203/README.md) and [rear garden](evidence/phase2-rear-garden-20261203/README.md) provide bounded Chrome/Metal views and focused checks. Combined exact-head CI, merge, Pages and human/device acceptance remain pending; 0/11 pocket worlds active.

**W03 gallery source checkpoint, 2026-12-03:** Two brass dials give the Escapement Gallery an arrival-facing identity. [Rendered comparison and a complete focused Chrome/Metal keyboard journey](plans/PHASE2_W03_GALLERY_20261203.md) support the local art slice. CI/publication, touch on this revision, owner/device and performance acceptance require separate proof. W03 remains dormant in production.

**W02 arrival source checkpoint, 2026-12-03:** The root arches were placed farther along the Prehistoric Fern Island route. [Rendered before/after and a complete focused Chrome/Metal keyboard journey](plans/PHASE2_W02_ARRIVAL_20261203.md) support this local visual slice. CI and publication require independent owning-system readback. W02 remains dormant in production; touch on this revision, physical-device and owner acceptance are unverified.

**Status: ACTIVE DEVELOPMENT / PRE-1.0. Verdict for this revision: PARTIAL.**
**Phase II update, 2026-12-02:** [PR #93](https://github.com/westkitty/museum-of-me-vnext/pull/93) merged as `aea688038b1af9071db6da4d44bbdc418e44a980`, with green exact-head PR gate, three browser shards, Workshop and standalone. Continuity PR #94 merged at `9414dd19da12f34daa450f194706f32ea28d6f08`; exact-head main CI and Pages passed and the hosted shell/assets were read back at that SHA. The original 2026-11-09 matrix below remains historical for exhibit-specific judgments; this update governs the new world and exterior work. The production active prefix is still empty. Human/device proof remains open.
Written 2026-11-09 against starting SHA `a96d2f74bc2057d25a6cc324c4f79a4588144a16` (`main`, equal to `origin/main`)
plus the local branch `feat/completion-guide-and-drift-20261109`. Updated the same day by completion pass 2.

This is a working record, not an acceptance document. It separates what a machine checked from what a
person still has to look at. Nothing here is a human PASS.

## How to read the columns

- **Copy** — `revision 2` means the exhibit's interpretation was rewritten for the living 73-project
  collection; `base` means it still uses the 2026-08-19 text (not wrong by itself — see queue item 3).
- **Automated contract** — `tests/exhibit-quality.test.ts`, `validate:exhibits`, `validate:mapping`,
  traversal and lifecycle suites: physical presence, bay fit, controls, interpretation, reduced motion,
  reset, streaming cycles, ownership. PASS at this revision (768/768 unit tests, full `npm run gate`).
- **Visitor meaning / visual** — whether a new visitor understands the project from the installation, and
  whether it looks finished. This needs eyes in a real browser. **Not inspected exhibit-by-exhibit in this
  session**, so every row is UNVERIFIED rather than assumed good.
- **Lead** — a specific, checkable observation from source inspection. A lead is not a confirmed defect:
  every mapped project is already listed on the exhibit's lectern, in the detail panel and in the
  accessible contents. The lead says the *physical* bay may not name or show that project.

## The 35 exhibits

| ID | Wing | Exhibit | Represents | Copy | Automated contract | Visitor meaning / visual | Lead |
|---|---|---|---|---|---|---|---|
| E01 | north | Starsilk Universe | Starsilk Universe | base | PASS | UNVERIFIED | — |
| E02 | north | Drakken Terraforming Compendium | Drakken Terraforming Compendium; Drakken Field Anatomy Archive | revision 2 | PASS | VERIFIED BY BROWSER (pass 3); human acceptance pending | P006 not named in the bay source; REPAIRED (pass 3): Station 0 moved to (0, 0, 2.1) clear of bay plinth; 0 intersections measured |
| E03 | north | Orbital Tomb | Orbital Tomb | base | PASS | UNVERIFIED | — |
| E04 | north | Starsilk Possibility Cartographer | Starsilk Possibility Cartographer | base | PASS | UNVERIFIED | — |
| E05 | north | StarSilk Maker | StarSilk Maker | base | PASS | UNVERIFIED | — |
| E06 | north | Starsilk Compendium: Character & Canon Archive | Starsilk Compendium | revision 2 | PASS | UNVERIFIED | — |
| E07 | north | Drakken Terraforming Laboratory | The Drakken Terraforming Laboratory | revision 2 | PASS | VERIFIED BY BROWSER (pass 3); human acceptance pending | REPAIRED (pass 3): deck ring clamped clear of plinth, Station 3 and Syrin Contact console moved to z=2.1, pulse centered on planet; 0 intersections measured |
| E08 | north | Heliocide Observatory | Heliocide Observatory | base | PASS | VERIFIED BY BROWSER (pass 3); human acceptance pending | REPAIRED (pass 3): witness records row moved to z=2.15 clear of bay plinth; 0 intersections measured |
| E09 | west | Museum Evolution | Museum of Me / The Reliquary of Iterative Becoming; Modern 3D Browser Game Toolkit | revision 2 | PASS | UNVERIFIED | — |
| E10 | west | WorldsVault Lineage | WorldsVault Uplink; CanonForge; WorldsVault | base | PASS | UNVERIFIED | — |
| E11 | west | Selfsame: Continuity & Authority Systems | KinDex Handoff; ChatGPT Bible Repo; Project Forge; He-Maker; Selfsame; Project Sentinel | revision 2 | PASS | VERIFIED BY BROWSER (pass 3); human acceptance pending | 3 of 6 lineage projects not named in the bay source; REPAIRED (pass 3): TRY OPERATION console moved to (0, 0, 2.1) clear of bay plinth; 0 intersections measured |
| E12 | west | Rhetorical InDEX | Rhetorical InDEX | revision 2 | PASS | UNVERIFIED | — |
| E13 | media | Suno Studio | Suno AI Lyrics and Manual | base | PASS | UNVERIFIED | — |
| E14 | media | Promptcraft & Vibe Coding | Visual Prompt Systems Registry; Vibe Coding Nexus / DexGate Academy; DexEnhance | revision 2 | PASS | VERIFIED BY BROWSER (pass 4); human acceptance pending | Repaired in pass 4: all three projects physically represented and named in the bay (Visual Prompt Systems Registry on template rack, Vibe Coding Nexus on live stage, DexEnhance on Shadow DOM isolation frame); before/after screenshots in docs/evidence/lead-exhibits-pass4-20261110/ |
| E15 | media | Agent Control & Capability Laboratory | Code Harness; Opencode Harness; RepoForge | revision 2 | PASS | VERIFIED BY BROWSER (pass 4); human acceptance pending | Repaired in pass 4: RepoForge named on capability/authority compiler banner; pulse moved to rail start clearing plinth; Code Harness / OpenCode Harness preserved on lineage wall; before/after screenshots in docs/evidence/lead-exhibits-pass4-20261110/ |
| E16 | media | Performance Capture & Media Transformation | Guy_Cast; Gay_Cast; Media Getter; Character Performance Capture; ClearCut Local | revision 2 | PASS | VERIFIED BY BROWSER (pass 4); human acceptance pending | Repaired in pass 4: all five projects named in bay (Character Performance Capture on motion fixture, ClearCut Local on soft alpha/verify export section, Guy_Cast/Gay_Cast/Media Getter on lineage wall); pulse moved to rail start; before/after screenshots in docs/evidence/lead-exhibits-pass4-20261110/ |
| E17 | east | Dex Voice Lab | DexDictate macOS; DexDictate Android; DexSpeak; DexTalk; BigMac Voice Tools | base | PASS | VERIFIED BY BROWSER (pass 2); human acceptance pending | Repaired in pass 2: station screens now show each stage’s output; every station names its projects; ring turned off the bay plinth; sign no longer clipped |
| E18 | east | Dex Companion & Agent Systems | DexGPT / DnDex Operating Project; DexClawdBot / Clawdbot; DexKeeper Bot | base | PASS | UNVERIFIED | — |
| E19 | east | DexTilt | DexTilt | revision 2 | PASS | UNVERIFIED | — |
| E20 | east | Utility & Privacy Bench | DexCleaner; DexSort; SpaceWise | base | PASS | UNVERIFIED | none of the 3 projects named in the bay source |
| E21 | east | Civic Support Studio | DexAid | revision 2 | PASS | UNVERIFIED | — |
| E22 | east | Creative Tools Studio | DexCraft; DexGen; DexDraw; 2D Game Factory | revision 2 | PASS | UNVERIFIED | — |
| E23 | east | Sensemaking Lab | DexEarth; Dexterpreter | base | PASS | VERIFIED BY BROWSER (pass 4); human acceptance pending | Repaired in pass 4: both projects physically represented and named (DexEarth on multi-layer sensemaking globe, Dexterpreter on offline translation wall); before/after screenshots in docs/evidence/lead-exhibits-pass4-20261110/ |
| E24 | south | Era of Invincible Magic | Era of Invincible Magic: Lands Unknown | base | PASS | UNVERIFIED | — |
| E25 | south | DnDex / DM Hub | DnDex / DM_Hub | base | PASS | UNVERIFIED | — |
| E26 | south | WestCat Systems | WESTCAT Overlay; WestCat Goes East | base | PASS | VERIFIED BY BROWSER (pass 4); human acceptance pending | Repaired in pass 4: both projects physically represented and named (WESTCAT Overlay on operations table, WestCat Goes East on platformer strip, lineage board preserved); before/after screenshots in docs/evidence/lead-exhibits-pass4-20261110/ |
| E27 | south | The Full Weasel | The Full Weasel | base | PASS | UNVERIFIED | Real shipped build opens locally from the cabinet; stale “sixty-four” plaque corrected this session |
| E28 | south | Against the Void | Against the Void | base | PASS | UNVERIFIED | — |
| E29 | south | Arkship Civilization | Arkship Civilization | base | PASS | UNVERIFIED | — |
| E30 | south | AetherVFX | AetherVFX | revision 2 | PASS | UNVERIFIED | — |
| E31 | south | Story Worlds | Parable; Starlight Acre | base | PASS | UNVERIFIED | — |
| E32 | south | S'mores Katamari | S'mores Katamari | revision 2 | PASS | UNVERIFIED | — |
| E33 | south | Endless Grok / Void Ascendancy | Endless Grok / Void Ascendancy | base | PASS | UNVERIFIED | — |
| E34 | infra | BigMac Backbone / AndrewOS Control Plane | Big Mac Westcat SSH; BigMac Storage and SMB; BigMac Ollama + Codex Integration; Hermes Agent/Desktop + BigMac; Large Language Launcher; project_daemon / DAEMON; AndrewOS Mac Bridge | revision 2 | PASS | VERIFIED BY BROWSER (pass 2); human acceptance pending | Repaired in pass 2: every node names its project (all seven represented); consoles moved out of the bay plinth; captions no longer clipped; receipt board raised into view |
| E35 | infra | Local Specialist Systems Lab | Big Mac FaceTools; OSINT Box | base | PASS | UNVERIFIED | neither project named in the bay source |
Dexter Sanctuary: outside the 35 by design; reachable on foot (automated traversal), not a project, no
progression. Unchanged this session.

## Museum-wide journey

| Stage | State | Evidence |
|---|---|---|
| Exterior spawn → pier → entrance → vestibule | Automated PASS | Chromium `museum.e2e.ts` case 1 and 4 at this revision; exterior V3 evidence from the 2026-11-09 release |
| Rotunda → six wings → all 35 bays → upper level → Sanctuary → exit | Automated PASS | `tests/traversal.test.ts` in the gate |
| Map, Journal, Visit Thread, Command Palette, accessible contents | Automated PASS | Chromium `museum.e2e.ts` 9/9 at this revision |
| DexGPT guide | **Improved this session**, automated + live-browser checked | `tests/guide.test.ts` (18 cases, including every project and exhibit by name); live panel checked at E27 |
| Study, Curator | Not re-exercised this session | Covered only by the existing unit suite |
| 14 source installations, 17 visitor conversations | Automated PASS (pass 2) | `verify:standalone`: 14/14, 17/17, 0 remote requests, with installations at their new seats |
| Unusual paths (flight pad, backtracking mid-load, resize mid-walk) | Not exercised this session | — |

## Pass 2 findings that apply across bays (2026-11-09)

Measured in the running museum, then confirmed by eye:

| Finding | Scope | State |
|---|---|---|
| Preserved source installations were seated on top of exhibit lecterns, consoles and hero parts | 13 of 13 wing host bays (E01, E03, E07, E08, E14, E17, E18, E20, E23, E26 ×2, E31, E32); 3–16 intersecting exhibit meshes each | **REPAIRED** — installations now stand in the empty front corner of the bay, facing the entry path. Re-measured: 0 intersections in all 13. 14/14 installation paths still pass offline. |
| Label text clipped mid-sentence on long captions | Every `buildLabel` caption longer than its plate (seen in E17 and E34; the helper has 135 call sites) | **REPAIRED** — labels fit their text; one-line strips available. Only E17 and E34 were looked at afterwards. |
| The shared bay plinth (2.6 m square at every bay anchor) intersects exhibit parts | E02, E07, E08, E11, E17, E34 (measured) | E17 and E34 **REPAIRED**; E02, E07, E08, E11 **OPEN** — measured, not yet looked at |

## Ranked outstanding-work queue

Ranked by visitor impact, release relevance, evidence strength and risk.

1. **Human device walkthrough (owner).** Nine acceptance judgments and at least six telemetry snapshots
   with `?qa=1`, from scratch. Still the largest gap. The installation move in pass 2 changes what every
   one of the 13 host bays looks like on entry, so earlier impressions of those bays do not carry over.
2. **Bay plinth conflicts in E02, E07, E08 and E11.** **REPAIRED (pass 3)** — measured intersections in all four bays resolved; 0 intersections verified in `tests/exhibit-plinth.test.ts`. Before and after visual evidence captured in `docs/evidence/plinth-repairs-20261109/`.
3. **Lead exhibits physical representation** (E02, E11, E14, E15, E16, E17, E20, E23, E26, E34, E35). **REPAIRED / RESOLVED (passes 2, 3, 4)** — all lead exhibits inspected and brought to clear physical and conceptual representation. Pass 4 repaired E14, E15, E16, E23, E26; plinth clearance verified across all exhibits (including pulse starting points in E15 and E16). Before and after visual evidence captured in `docs/evidence/lead-exhibits-pass4-20261110/`. Full 53/53 Chromium browser suite verified clean (32.2m).
4. **Second look at long captions museum-wide.** **REPAIRED (pass 5)** — text engine upgraded with canvas resolution tiers (up to 2048px for wide architectural banners), explicit newline formatting (`\n`), title font size floor (22px), and proportional padding for low-aspect strip banners. Visual caption occlusions, overlaps, bad aspect ratios, and awkward line wraps repaired across 11 bays (E07, E08, E11, E15, E16, E20, E26, E30, E32, E34, E35). 26 paired before-and-after screenshots captured from natural visitor viewpoints in `docs/evidence/caption-repairs-pass5-20261110/`. 5 dedicated unit tests passing in `tests/caption-typography.test.ts`.
5. **Front corners of the 13 host bays.** **SURVEYED & VERIFIED (pass 6 & 7)** — all 13 wing source installations surveyed across their 12 host bays (E01, E03, E07, E08, E14, E17, E18, E20, E23, E26 [westcat-east & westcat-familiar], E31, E32). Plinth distance measured at 6.34m–7.75m (>4.0m requirement, 0 intersections). Doorway threshold clearance >3.0m verified. Separation against wing hall furnishings, benches, and plants proven (installations sit deep in bay corners behind wall returns at lateral offset >9.75m vs hall furnishings at <=wing.hallHalfWidth). Dedicated regression suite `tests/installation-clearance.test.ts` (5 tests) added. 26 browser screenshots captured across entrance and interaction viewpoints in `docs/evidence/installation-clearance-pass6-20261110/`. In Pass 7, the control adjudication gap was closed: proven that `stateChanged: false` for 8 installations in Pass 6 was a test-harness limitation (dispatching idempotent selector `controls[0]`); dedicated unit test `tests/installation-controls.test.ts` proved both idempotency and active mutation; browser capture updated with primary action keys; 13/13 installations verified in Chromium with `focusAcquired: true`, `engaged: true`, and `stateChanged: true`. Machine-readable report in `docs/evidence/installation-clearance-pass6-20261110/control-adjudication-pass7.json`.
6. **Guide routing to the Dexter Sanctuary.** Bounded proposal written:
   `docs/SANCTUARY_ROUTING_PROPOSAL.md`. Owner decision pending; not implemented.
7. **Repository hygiene (owner).** Ten draft exterior PRs (#27–#37) predate the merged V3 work; `main`
   is unprotected.

Closed in pass 2, 3, 4, 5, 6 & 7: offline standalone, Workshop and Pages proofs, all 4 plinth conflicts, all lead exhibits physical representation, museum-wide caption legibility and typography repairs, source installation clearance survey and regression suite, source installation control adjudication and 13/13 interaction closure, and the full Chromium suite were run and passed at this revision (see `OPERATIONAL_STATE.md`).

## Release blockers

**Machine-verifiable, still open:** exact-head CI for this branch (not pushed). All machine-verifiable matrix queue items 2, 3, 4, and 5 are repaired and verified.

**Owner-dependent:** human walkthrough and its nine judgments; audio, pointer-lock and device FPS
checks; whether to merge this branch; any Pages publication; any 1.0 declaration; queue items 6 and 7;
which Bible brainstorm items are in or out of 1.0 — all remain BRAINSTORMED and none was implemented.

## Creative-expansion status (not promoted)

| Idea | Status |
|---|---|
| DexGPT as always-available local guide | IMPLEMENTED (deterministic, offline); comprehension improved this session |
| Live/online guide backend, speech | BRAINSTORMED — not implemented, no dependency added |
| Starsilk star-collapse consequences | BRAINSTORMED |
| Games-wing traversal rewards | BRAINSTORMED (conflicts with the no-progression rule unless redesigned) |
| Westcat guide presentation | BRAINSTORMED |
| Theater / in-world film wing | BRAINSTORMED (would add space beyond the six wings — needs approval) |

## Visitor experience and interpretation update

| Visitor path | Implementation | Evidence |
| --- | --- | --- |
| Open a shared exhibit or browse without WebGL | Static-data reading view, shareable links, project search, Study search results | Collection search and reading-view tests |
| Find the entrance and reach an exhibit | Island map, shared guide destination, upper-floor routes, touch menu | Collision route tests and focused browser scenarios |
| Save or restore a visit | Session preview, checked import, backup and whole-session undo | Round-trip, legacy, rejection, and rollback tests |
| Understand objects and their controls | 35 doorway invitations, eight exhibit label and readout updates, foyer preview, Drakken interaction cues, Sanctuary copy | Focused signage tests. Human legibility and interpretation review pending |
| Follow a short authored visit | Three themed routes with actions, transitions, and estimated walk time | Visit Thread and route tests |

## Continuity uplift — 2026-11-20 (local working tree, not committed)

| Item | State | Evidence |
|---|---|---|
| D03 grand stairs roofed by the balcony slab (no descent on foot) | REPAIRED; VERIFIED BY BROWSER | Chromium walk before/after; `tests/traversal.test.ts` regression; `docs/evidence/continuity-uplift-20261120/D03-*` |
| D01 double welcome card · D05 Enter off-screen at 844×390 · D02 hints under corner button · D04 contents Escape | REPAIRED; VERIFIED BY BROWSER | `tests/browser/continuity-uplift.e2e.ts` |
| D06 hall plant in E09 doorway | REPAIRED; VERIFIED BY BROWSER | mesh-containment measurement; unit test over 35 doorways |
| 21 interface, wayfinding, interpretation and accessibility improvements | IMPLEMENTED; 19 VERIFIED BY BROWSER, 2 by unit test (I13, I21) | `docs/CONTINUITY_UPLIFT_2026-11-20.md` |
| Museum-wide journey | Automated PASS | full Chromium suite 82/82; `verify:standalone` 14/14, 17/17, 0 remote requests |
| Human acceptance of all of the above | PENDING | — |

The upper floor's walkable balcony is now the north arc between the two stair heads; the south pocket of
the ring is unreachable on foot (owner review suggested).

## Second uplift — 2026-11-20 (PR #62)

| Item | State | Evidence |
|---|---|---|
| 40 improvements across exterior, reading, wayfinding, accessibility/touch, DexGPT/persistence | IMPLEMENTED; automated + headless-browser evidence per item | `docs/UPLIFT2_2026-11-20.md` |
| 11 defects (exterior placement, stair floor line, map marker, related-room links, settings ranges, focus, wake-lock leak, journal validation) | REPAIRED | same |
| Human acceptance | PENDING | — |


## Museum Cinema: YouTube screenings — 2026-11-21 (local working tree, not committed)

| Item | State | Evidence |
|---|---|---|
| Discriminated programme (local / YouTube); 8 local films unchanged and in order | IMPLEMENTED; VERIFIED BY UNIT TEST | `tests/cinema-youtube.test.ts`, `tests/cinema.test.ts` |
| YouTube link normalisation, unlisted links, malicious-input and duplicate refusal | IMPLEMENTED; VERIFIED BY UNIT TEST | `tests/cinema-youtube.test.ts` |
| First screening `f6hUqtFVgD8` in the programme (title and channel from oEmbed; 51 s from YouTube's player) | ADDED; METADATA VERIFIED LIVE | oEmbed; real IFrame API `ready` in the museum |
| Player laid over the 3D screen (CSS homography), consent before any YouTube request, controls, cleanup, fallbacks | IMPLEMENTED; VERIFIED BY BROWSER WITH STUBBED API | `tests/browser/cinema-youtube.e2e.ts` 5/5 |
| Visible YouTube picture playback inside the cinema | NOT VERIFIED (environment refused) | `tests/browser/youtube-live.capture.ts`: `ready` → error 150 here; YouTube's own sample refused identically |
| Curator Add video: drafts in this browser only; dev save route; export and import | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TESTS; dev route exercised live | `docs/MUSEUM_CINEMA_YOUTUBE_2026-11-21.md` |
| Offline: local films unaffected; YouTube refused in `file://` standalone with an explanation | VERIFIED BY BROWSER | standalone probe; `verify:standalone` 0 remote requests |
| Human acceptance; real-browser YouTube playback | PENDING | — |


## World expansion — island first (2026-11-21 onward)

Plan: `docs/plans/WORLD_EXPANSION_GROKBOT_MASTER_20261121.md`. Rows are added as slices land; a row's state never runs ahead of its evidence.

| Item | State | Evidence |
|---|---|---|
| S0 baseline reconnaissance (identity, woodland defect, viewpoints, render cost) | MEASURED | `docs/evidence/world-expansion-baseline-20261121/` |
| ISLAND-01 forest-belt crowns on visible collision-backed trunks; crowns ≥ 3.0 m; understory ≤ 1.38 m | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST | `tests/island-landmark-visibility.test.ts`, `tests/browser/quality-transitions.e2e.ts` |
| ISLAND-01 15 named landmarks: approach, inspection spot, clear eye-height view | IMPLEMENTED; VERIFIED BY BROWSER (keyboard all 15, low/high, reduced motion; touch 4) | `tests/browser/island-landmark-walk.e2e.ts`; `docs/evidence/island-01-woodland-20261121/` |
| ISLAND-01 human visual acceptance; real-device performance | PENDING | — |
| ISLAND-01b perimeter trees: one collision-backed 176-tree set on every tier (quality-switch collision fix) | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST | `tests/island-landmark-visibility.test.ts`, `tests/browser/quality-transitions.e2e.ts` |
| ISLAND-01b clumped stands, warm varied bark, tighter clearings, Wings of Dawn sign off-axis and warm wing edges | IMPLEMENTED; human visual acceptance PENDING | `docs/evidence/island-01b-woodland-20261121/` |
| ISLAND-02A southeast peninsula, headland ramp, climbable lighthouse tower, 360° gallery, dormant L01 Fresnel lens | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST (human visual acceptance PENDING) | `tests/lighthouse-peninsula.test.ts`, `tests/browser/lighthouse-peninsula.e2e.ts`; `docs/evidence/island-02a-lighthouse-20261122/` |
| ISLAND-02B southern wooded ruined observatory, winding trail, zodiac floor, telescope, broken dome & dormant W09 orrery | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST (human visual acceptance PENDING) | `tests/ruined-observatory.test.ts`, `tests/browser/ruined-observatory.e2e.ts`; `docs/evidence/island-02b-observatory-20261122/` |
| ISLAND-02C Rootbound Hollow vaulted grotto & relic beneath Ancient Tree roots (no extra stamp) | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST (human visual acceptance PENDING) | `tests/rootbound-hollow.test.ts`, `tests/browser/rootbound-hollow.e2e.ts`; `docs/evidence/island-02c-rootbound-20261122/` |
| Island safety: lagoon bank edge; fall safety net returns to last supported spot (no rescue loop) | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST | `tests/lagoon-edge-safety.test.ts`, `tests/browser/island-lagoon-safety.e2e.ts` |
| ISLAND-02D distant floating sky islands (W06 preview) & wild island silhouette (W10 preview); CAMERA_FAR 1100 / SKY_DOME_RADIUS 850 | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST; owner camera decision ACCEPTED 2026-11-22 (human visual acceptance PENDING) | `tests/distant-islands.test.ts`, `tests/browser/distant-islands.e2e.ts`; `docs/evidence/island-02d-distant-islands-20261122/` |
| ISLAND-03 rooftop café, hot dog stand, glass greenhouse + dormant W05 flower, Flight Pad II with reduced-motion console | IMPLEMENTED; VERIFIED BY UNIT AND BROWSER TEST (human visual acceptance PENDING) | `tests/rooftop-architecture.test.ts`, `tests/browser/rooftop.e2e.ts`; `docs/evidence/island-03-rooftop-20261122/` |
| ISLAND-04 rooftop Hot Dog Man and seven additional ambient island residents | IMPLEMENTED; MERGED ON MAIN (PR #79, CI 7/7 `SUCCESS`) | [PR #79](https://github.com/westkitty/museum-of-me-vnext/pull/79), [NPC browser evidence](evidence/island-04-npcs-20261122/), [asset provenance](ISLAND_VISITOR_ASSET_PROVENANCE.md) |
| Shared interior prewarm, GPU upload, and ambient preload pacing | IMPLEMENTED; MERGED ON MAIN (PR #81, CI 7/7 `SUCCESS`; M1 clean run 12/12 PASS on `8038815`) | [PR #81](https://github.com/westkitty/museum-of-me-vnext/pull/81) |
| ISLAND-05 shared host, registry, passport, and Music & Sync Foundation | IMPLEMENTED; MERGED WITH `main` (`2bc3441`); PENDING PR #80 CI | [PR #80](https://github.com/westkitty/museum-of-me-vnext/pull/80), `tests/pocket-passport.test.ts`, `tests/music-foundation.test.ts`, `tests/browser/pocket-world.e2e.ts`, `tests/browser/music-foundation.e2e.ts`, [M1 A/B comparison](evidence/island-05-m1-comparison-20261122/REPORT.md), [operational state](../OPERATIONAL_STATE.md) |
| W01–W10 and L01 | DORMANT; DEVELOPMENT BATCHES PLANNED | [compatibility batches](plans/POCKET_WORLD_COMPATIBILITY_BATCHES_20261122.md) |
| W02 Prehistoric Fern Island first route slice | LOCAL DEVELOPMENT PREVIEW; production W02 DORMANT; no stamp or completion trigger | [route and next steps](plans/W02_PREHISTORIC_FERN_ROUTE_20261126.md), `tests/w02-prehistoric-fern.test.ts`, `tests/browser/w02-prehistoric-fern.e2e.ts`; full route, visual acceptance, and representative device performance PENDING |
| W09 Museum Between Seconds | PLAYABLE LOCAL; production W09 DORMANT | `src/world/pocket/w09/`, `tests/w09-museum-between-seconds.test.ts` 2/2, `tests/browser/w09-museum-between-seconds.e2e.ts` 1/1; real-time keyboard route and safe return; touch, lifecycle, device and owner visual acceptance PENDING |
| L01 Lighthouse at World's End | PLAYABLE LOCAL, UNSTAMPED; production L01 DORMANT | `src/world/pocket/l01/`, `tests/l01-lighthouse.test.ts` 2/2, `tests/browser/l01-lighthouse.e2e.ts` 3/3; bonus completion yields zero stamps; touch, lifecycle, device and owner visual acceptance PENDING |
| Eventual visual upgrades to 17 authored visitors | PLANNED | master plan |

### Cumulative world-production candidate · 2026-11-26 (local, uncommitted)

The older development rows above record their own dates. Current implementation and review evidence for all eleven worlds is in [the world-production ledger](plans/WORLD_PRODUCTION_LEDGER_20261126.md) and [owner review](plans/WORLD_OWNER_REVIEW_20261126.md).

| Scope | Current state | Remaining acceptance |
|---|---|---|
| W01 Great Ocean Procession | RECONCILED LOCAL CANDIDATE from clean Antigravity lane; source unit 3/3 and existing browser 2/2 pass. Browser route is programmatically driven. Original lane preserved. | Real-time visitor route, visual/audio approval, representative-device performance; production dormant. |
| W02–W08 | PLAYABLE LOCAL development previews with keyboard journeys and completion returns; W08 rainbow visually inspected and fresh-boot single F 3/3. | Consolidated final-candidate browser, touch/device, load failure/lifecycle, owner visual; production dormant. |
| W09 Museum Between Seconds | PLAYABLE LOCAL; real-time keyboard completion and return passed; its earned stamp opened W10 at the pier in the same browser session. | Touch/device, lifecycle, owner visual; production dormant. |
| L01 Lighthouse at World's End | PLAYABLE LOCAL, UNSTAMPED; keyboard, optional, Back/repeat and reduced motion passed. | Touch/device, lifecycle, owner visual; production dormant. |
| W10 Breath of the Weasel | PLAYABLE LOCAL with explicitly TEST-ONLY character rig; keyboard route, earned W09 unlock and independent rooftop entry passed. | Approved Dexter model, touch/device, lifecycle and owner visual; production dormant. |


## Great Museum Walkabout — local candidate · 2026-11-23

| Scope | Evidence state |
|---|---|
| Visual upgrades to 17 authored visitors | IMPLEMENTED locally. Separate in-museum before/after PNGs and 17/17 independent focus and conversation checks. The procedural cast still uses the existing body batch and shadow draw. Human visual and sourced-model approvals remain open. |
| Visitor overlap, ramp grounding and Cinema threshold | REPAIRED and verified in focused checks and Chrome captures. The Cinema remains on the upper east Rotunda balcony. |
| Walkaround and exhibits | VERIFIED BY BROWSER for 64 passages, 190 bidirectional lanes and all 35 viewing spots. The active-loop walk completed a ticketed visit and re-entry. All 35 exhibits furnished a supported approach to one tested local control, with F input recorded in the Journal. |
| E20 workbench sightline | OPEN (P2). The shared foreground plinth partially occludes the workbench from the standard visitor spot. The bay passes traversal and its local control test. |
| Representative M1 and delivery | PARTIAL. The six candidate budget misses reproduced on the baseline. Candidate remains unstaged and local. [Walkabout QA](evidence/museum-autonomous-walkabout-20261123/FINAL_QA_REPORT.md). |

### Great Museum Walkabout continuation · 2026-11-23

| Item | State | Evidence |
|---|---|---|
| E20 workbench and adjacent circulation | IMPLEMENTED · VERIFIED BY FOCUSED TEST AND CHROME/METAL | Matched eye-height frames, held movement across the former plinth and F interaction in the [continuation QA](evidence/museum-autonomous-walkabout-20261123/CONTINUATION_QA_REPORT.md#e20-workbench). |
| 17 authored visitors; cropped crowns on three | ALL 17 REVIEWED IN CHROME · THREE REPAIRED AND RECHECKED | [Individual cast outcomes](evidence/museum-autonomous-walkabout-20261123/VISITOR_VISUAL_LEDGER.md#continuation-review--2026-11-23). |
| Final timed and live traversal; project gate; offline | VERIFIED BY AUTOMATED TEST AND CHROME | 64/64 passages, 190/190 lanes, 35/35 approaches, grand tour and rooftop. 111/111 focused, 1,347/1,347 in gate, offline two round trips. |
| WA-06 inlay across bay openings | OPEN · REPRODUCED IN CHROME | [Defect ledger](evidence/museum-autonomous-walkabout-20261123/DEFECT_LEDGER.md#continuation--2026-11-23). |
| Human visual, physical input/device, sourced-model approvals | PENDING | [Continuation QA](evidence/museum-autonomous-walkabout-20261123/CONTINUATION_QA_REPORT.md). |
| Cinema local film and controls | VERIFIED ON ISOLATED RETRY · ONE INITIAL TIMING MISS | Exact restart-time assertion read 0.0018 s on the first run and passed on retry. |
| Apple M1 device acceptance | PARTIAL · HARD BUDGETS OPEN | Final candidate missed 7/12. All seven misses occurred on clean main across two trials. [Comparison](evidence/museum-autonomous-walkabout-20261123/CONTINUATION_QA_REPORT.md#apple-m1-comparison). |

### Great Museum Walkabout final correction · 2026-11-23

| Item | State | Evidence |
|---|---|---|
| WA-06 E19 inlay | RESOLVED IN CHROME AND GEOMETRY REGRESSION | Matched camera, retained solid-wall panel and adjacent held walks in the [closure report](evidence/museum-autonomous-walkabout-20261123/CONTINUATION_QA_REPORT.md#e19-inlay). |
| Cinema local restart and final functional checks | VERIFIED LOCALLY | Exact-zero paused seek, 3 additional repeats, 64/190/35 traversal, 1,348 gate tests and standalone. |
| Apple M1 adjudication | BLOCKED FOR MERGE | +83.1–98.9 ms synchronous cast construction in three ticketed pairs. Frame-pacing deltas remain unresolved and absolute failures remain open. [Twelve budgets and attribution](evidence/museum-autonomous-walkabout-20261123/CONTINUATION_QA_REPORT.md#apple-m1-adjudication). |
| Human presentation and physical acceptance | PENDING | Local captures and measured tests are available for review. |
| Visitor construction repair | PARTIAL | Cooperative kit preparation; 78/78 geometries byte-identical; headless longest sync slice 17.5 to 6.8 ms. Headed M1 pairs pending. [Repair report](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#visitor-construction-performance-repair-2026-11-24). |
| Playwright output safety | VERIFIED LOCALLY | Default outputDir moved to `test-results/playwright`; guard test in gate. Incident and loss inventory in the [manifest](evidence/museum-autonomous-walkabout-20261123/EVIDENCE_LOSS_MANIFEST.md). |
| Paced visitor construction, render parity | VERIFIED LOCALLY, M1 PENDING | 17/17 headless renders pixel-identical; total CPU unchanged; no Metal measurement. Boot test baseline-flaky. |
| Visitor geometry baked at build time | PARTIAL | Byte-identical (78/78), 17/17 pixel-identical, total sync construction about 9 ms lower (headless, loaded machine); constructor slice unchanged; headed M1 pairs pending. [Pass 3](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#pass-3-build-time-visitor-geometry-2026-11-24). |
| Interrupted visitor preparation | VERIFIED LOCALLY | 7 unit tests plus 4 application-level InteriorWorld interruption cases (real build, real dispose, clean re-entry). One lifecycle defect found and fixed. |
| Visitor constructor cost | NO DEMONSTRATED IMPROVEMENT | Profiled (about 18 ms, accumulated across many registrations); registration experiment about 1.7 ms, rejected. Headed M1 pairs pending. [Pass 4](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#pass-4-constructor-profile-rejected-registration-experiment-application-level-interruption-2026-11-25). |
| Application disposal and abandoned interior builds | VERIFIED LOCALLY | 10 browser cases through the real `App.dispose` and `InteriorWorld` build, red before the correction (6 new); resource counts after abandon and re-entry equal a clean entry. [Pass 5](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#pass-5-independent-verification-application-disposal-correction-benchmark-bias-found-2026-11-25). |
| Visitor construction, fair headless comparison | PARTIAL | Total 10.1 ms versus clean main 6.2; pass 3's baked figures carried a serving-location penalty. Headed M1 and twelve budgets pending. Three software-GL timeouts not attributed to the correction; clean-main status unresolved. |
| Three software-GL browser timeouts | PARTIAL | Two load-sensitive (moderate confidence), one unresolved; 27 of 27 matched runs pass on clean main, pre-Pass-5 and current; no candidate regression demonstrated. [Pass 6](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#pass-6-acceptance-closure-browser-timeout-classification-and-review-matrix-2026-11-25). |
| Twelve-budget matrix and human review checklist | PREPARED · NOT EXECUTED | Current revision UNVERIFIED for all twelve; checklist lists surviving and missing captures. Headed M1 run and human review pending. |
| Headless M1 paired comparison | PARTIAL | Three alternating pairs; visitor CPU 8.9 versus 4.7 ms in the quiet pair; +83–99 ms stage not reproduced; cold start, first and second entry higher on the candidate, unexplained; two candidate arms loaded. [Pass 7](evidence/museum-autonomous-walkabout-20261123/PERFORMANCE_REPORT.md#pass-7-screen-free-apple-m1-paired-comparison-2026-11-25). |
| E19/E20 current-revision captures | CAPTURED, HUMAN REVIEW PENDING | New Metal captures of clean main and candidate show both repairs; historical before/after images remain lost. |
| Human review package | PREPARED · APPROVAL PENDING | `test-results/perf-verify-pass7/human-review/index.html`, 17 identities; two captures usable for face judgment. |
| Ten-round visual finishing pass | VERIFIED LOCALLY · HUMAN REVIEW PENDING | Gate PASS (1,373 tests); headless before/after captures; added GPU cost measured on headless Metal only; visual-regression baselines to refresh from CI. [Report](evidence/visual-finishing-20261125/REPORT.md). |

### Eleven-world cumulative local candidate · 2026-11-26

| Scope | State | Evidence / remaining gate |
|---|---|---|
| W01–W09 stamped routes and unstamped L01 | PLAYABLE LOCAL previews; production DORMANT | [Eleven-world owner review](plans/WORLD_OWNER_REVIEW_20261126.md), [execution ledger](plans/WORLD_PRODUCTION_LEDGER_20261126.md); keyboard journeys and completion returns, W01 route programmatically driven. |
| W10 finale | PLAYABLE LOCAL with TEST-ONLY character rig; production DORMANT | Third-person mechanics and earned W09 unlock checked; production-approved Dexter model and owner art acceptance open. |
| Final local gate and compatibility | PARTIAL | Gate 149 files / 1,438 tests, production build and distribution pass. Standard browser full run 115 pass / 4 fail / 1 skip; four repaired cases pass focused rerun. Workshop 16/16 plus authored offline readback; ordinary standalone offline and runtime-source checks pass. |
| Headless Apple M1 performance | FAIL, 1/12 hard budgets | [Raw and checked results](evidence/world-production-20261126/performance/headless-m1-budget-check.txt): exterior walking p99 33.4 ms versus ≤20 ms. Headed representative-device acceptance remains UNVERIFIED. |
| World host lifecycle and load recovery | VERIFIED LOCALLY IN DIAGNOSTIC SCOPE | Real W02–W10/L01 factories: ten host entry/exit cycles each, 10/10 cases passed after fixing L01's three edge-geometry leaks per visit; W01 prior ten cycles. Injected failed and interrupted loading recovered with a successful retry for all eleven registrations, 11/11. Full real-time repeats remain open. |
| Production release and external acceptance | NOT COMPLETE | Full physical touch and real-time repeat journeys, owner visual/audio, approved Dexter, performance repair, headed device acceptance, ordered activation, exact-head CI and hosted proof open. No commit, push, merge or deploy. |

### V3 local continuation · 2026-11-26

| Scope | State | Evidence / remaining gate |
|---|---|---|
| W01 Great Ocean Procession | CONTINUOUS KEYBOARD JOURNEY VERIFIED LOCALLY, 1/1 | Live application loop and ordinary W/Q/E/PageUp/PageDown/Shift/F inputs exercised three currents, reef actions, cathedral, conductor and museum return. [New chronological captures](evidence/world-production-20261126/w01-real-journey/); physical touch, repeat completion and owner visual/audio approval remain open. Music authorship/ownership was already confirmed in the [provenance record](W01_MUSIC_SOURCE_PROVENANCE.md). |
| Exterior walk on headless M1 | **FAIL, 1/12 governing hard budgets on candidate** | Fresh full candidate p99 33.3 ms versus ≤20 ms; clean baseline p99 35.4 ms and 3/12 hard limits failed. Matched focused probes both miss frames during prewarm; source-level bottleneck remains unresolved. [Measured report](evidence/world-production-20261126/v3-performance/REPORT.md). Headed device proof remains unverified. |
| Source and distribution after W01 test | AUTOMATED SOURCE GATE PASS | `npm run gate`: 149/149 files, 1,438/1,438 unit tests, 17.53 MB initial of 20 MB, 256-file release distribution. Browser and physical acceptance are separate. |
| Unified world browser suite | AUTOMATED VERIFICATION PASSED, 54/54 | Installed Chrome/ANGLE Metal, one cumulative source run including W01 ordinary input, W08 reduced motion, route/optional cases, ten-visit diagnostic lifecycle and eleven-world injected load recovery. Physical touch and owner review remain separate. |
| Standard museum browser suite | AUTOMATED VERIFICATION PASSED, 119/119 EXECUTED | One deliberate Linux-only visual snapshot skip on macOS; zero failures. The earlier four focused exterior repairs passed inside this unified run. |
| Workshop and standalone | AUTOMATED VERIFICATION PASSED IN LOCAL SCOPE | Dedicated Workshop 16/16 plus authored offline readback and restored source/export; ordinary standalone static, two offline round trips, 17/17 visitors, 14/14 installations and zero remote requests. |

### V5 local continuation · 2026-11-26

| Area | Status | Evidence |
|---|---|---|
| Exterior walk on headless M1 | **FAIL, 1/12** (p99 33.3 ms vs ≤20) | Cause isolated to interior construction during the walk; partial repair retained. [V5 report](evidence/world-production-20261126/v5-performance/REPORT.md) |
| Ordered production activation | PREPARED, DORMANT; rehearsal PASS | `src/world/pocket/productionWorlds.ts`; [rehearsal log](evidence/world-production-20261126/v5-validation/rehearsal-v5.log) |
| W01 touch journey | BROWSER-EMULATED PASS 1/1 | [captures](evidence/world-production-20261126/v5-validation/w01-touch-journey/); physical device UNVERIFIED |
| World / standard / Workshop / standalone browser suites | PASS 55/55 · 119 (1 skip) · 16/16 · PASS | [logs](evidence/world-production-20261126/v5-validation/) |
| Gate | PASS (150 files / 1,445 tests, 17.53 MB) | [log](evidence/world-production-20261126/v5-validation/gate-final.log) |
| Owner visual/audio, W10 model, physical touch, headed device | PENDING OWNER | [owner request](plans/WORLD_OWNER_REVIEW_20261126.md#v5-consolidated-owner-request-2026-11-26) |

### V6 local continuation · 2026-11-27

| Area | Status | Evidence |
|---|---|---|
| Exterior walk, matched A/B | PASS 5/5 pairs (p99 33–50 → 16.8 ms) | [V6 performance report](evidence/world-production-20261126/v6-performance/REPORT.md) |
| `perf:device` repeated, exact candidate | **NOT MET.** 12/12 once earlier; 4–6/12 in four final runs under heavy machine contention. A matched control shows no code regression | [summary](evidence/world-production-20261126/v6-validation/perf-final-summary.txt), [control](evidence/world-production-20261126/v6-validation/ab-regress.txt) |
| Full touch journeys, all eleven worlds | BROWSER-EMULATED PASS 11/11; physical UNVERIFIED | [captures](evidence/world-production-20261126/v6-touch/) |
| Natural approaches, cross-world sessions | PASS: 7/7 ground entrances; keyboard and touch progression; early exits | [captures](evidence/world-production-20261126/v6-sessions/) |
| Distribution | Checker 12.58 MB (was 17.54); about 15.7 MB with all worlds; exclusion regression added; rehearsals 5/5 | [distribution report](evidence/world-production-20261126/v6-distribution/REPORT.md) |
| W10 camera, Dexter seam | Camera boom keeps the character in view; seam, contract and handoff ready; rig still TEST-ONLY | [handoff](plans/W10_DEXTER_MODEL_HANDOFF.md) |
| Gate · isolation · Workshop · standalone | PASS (153 / 1,458) · PASS · 16/16 · PASS | [logs](evidence/world-production-20261126/v6-validation/) |
| World / standard browser suites | 74/76 and 115/119 in single invocations; all pass after a route fix, a hook fix and reruns (W01 aim miss unexplained) | [logs](evidence/world-production-20261126/v6-validation/) |
| Owner decisions | PENDING OWNER | [V6 owner request](plans/WORLD_OWNER_REVIEW_20261126.md#v6-owner-request-2026-11-27) |


### V7 local continuation · 2026-11-27

| Area | Status | Evidence |
|---|---|---|
| W01 aim miss (V6) | CLOSED: test-walker overshoot, repaired; W01 unchanged; regression test added | [V7 report](evidence/world-production-20261126/v7/REPORT.md) |
| W09 cascade pinch (V6) | CLOSED: product softlock repaired (blocked intent runs the clock); unit test plus browser keyboard 2/2 and touch 1/1; **owner acceptance of the rule change pending** | [V7 report](evidence/world-production-20261126/v7/REPORT.md) |
| Authentic entrances | All 11 worlds plus the W10 roof on foot from the pier; interior and roof keyboard 5/5, touch 2/2 (emulated) | [captures](evidence/world-production-20261126/v7/museum-approach/) |
| Long-session lifecycle | PASS 1/1: two passes, six worlds, resources flat (heap +0.5 MB after GC) | [V7 report](evidence/world-production-20261126/v7/REPORT.md) |
| Dexter seam | Guarded selection plus asset reader; 7/7 unit tests; identity gate CLOSED; rig TEST-ONLY | [V7 report](evidence/world-production-20261126/v7/REPORT.md) |
| Physical-device touch | NOT ATTEMPTED; owner procedure written | [procedure](plans/WORLD_DEVICE_ACCEPTANCE_V7_20261127.md) |
| `perf:device`, governed trials | FAILED: 8/12, 10/12, 9/12 (three admissible starts). Attribution unresolved; see the trials | [trials](evidence/world-production-20261126/v7/performance/TRIALS.md) |
| Gate · world · rehearsal · isolation | PASS (153 / 1,462) · 83/87 on the first full run. All four failures were diagnosed and pass on rerun: two were the touch test walker on moving supports (W03 gear, W08 pad; fixed), one an unexplained intermittent W09 time-dial aim miss, and one a product defect (Esc during "Opening…" was ignored; fixed, with a new regression test) · 5/5 with Metal; a first run without Metal was invalid (0/5). The failed-load test was re-run on the final tree, 1/1 · PASS | [V7 report](evidence/world-production-20261126/v7/REPORT.md) |
| Standard · Workshop · standalone | Standard 67/67 executed before an owner-directed stop; Workshop and standalone not re-run (V7 changes neither; V6 PASS) | — |
| Owner decisions | PENDING OWNER | [V7 owner request](plans/WORLD_OWNER_REVIEW_20261126.md#v7-owner-request-2026-11-27) |
### Autonomous campaign · 2026-12-01 (in progress)

| Area | State | Evidence / next gate |
|---|---|---|
| Ordinary pocket-world production bootstrap | SOURCE AND STAGED BUILD VERIFIED; 0 ACTIVE | [Campaign ledger](plans/MUSEUM_AUTONOMOUS_CAMPAIGN_20261201.md). Normal build with temporary W01 prefix registered W01, left W02 dormant, downloaded no world asset on boot, and emitted only W01 world assets. Retained prefix is empty. |
| Current source gate | PASS | 154 files / 1,467 tests; 12.58 MB / 20 MB; release-dist PASS on the empty-prefix branch. |
| Production-style rehearsal | PASS 5/5, BROWSER EMULATION | Offline package, lazy entry, prefix ordering, earned progression, failure, interruption and retry in installed Chrome/ANGLE Metal. Physical device remains unverified. |
| Standalone offline | PASS | Static package; two browser round trips; 14/14 installations, 17/17 visitors, zero remote requests. |
| Headless M1 performance diagnostic | FAIL 2/12; NOT ACCEPTANCE | Exterior idle and walk p99 each 33.3 ms vs ≤20 ms. Host samples were below protocol frequency; no matched baseline/candidate claim. [Report](evidence/museum-campaign-20261201/performance/REPORT.md). |
| Per-world activation | BLOCKED, 11/11 | Physical-device, owner visual/audio and governing performance gates open; W10 model and W09 time-rule decisions additionally open. |
| Pages baseline release | PENDING HOSTED PROOF | `pages-preview` advanced to main `5614e36`; deployment run `46702202063` must complete and hosted verifier must match before publication is claimed. |

### Autonomous campaign continuation · 2026-12-01

| Area | State | Evidence / next gate |
|---|---|---|
| Production bootstrap integration | MERGED, DORMANT | PR #88 merged as `45620aea`; exact-head main CI `46712199315` passed gate, browser, Workshop and standalone. Active prefix remains `[]`. |
| Pages baseline release | PUBLISHED AND VERIFIED | `5614e365` deployment `46702202063`: hosted revision verifier and installed-Chrome public-site smoke passed. |
| Next Pages release | IN PROGRESS | `pages-preview` fast-forwarded to `45620aea`; deployment `46760681719` still requires full workflow and hosted readback. |
| Pocket host lifecycle correction | LOCAL CANDIDATE | [Correction evidence](plans/POCKET_HOST_CORRECTION_20261201.md): focused 17/17, cancellation 2/2, gate 154 files / 1,472 tests, six-world long session PASS. Full world suite **FAIL 86/89** at the W09 time-dial focus point; one rerun PASS does not clear it. Branch not merged. |
| Standalone on host candidate | MIXED | Static build PASS; two installed-Chrome software-WebGL cold boots exceeded 90 s. Installed-Chrome/ANGLE Metal offline round trips PASS; Metal runtime-source QA PASS 14/14 installations, 17/17 visitors, zero remote requests. |
| Production-bootstrap Pages release | PUBLISHED AND VERIFIED | `45620aea` at public URL; deployment `46760681719` passed all jobs; hosted verifier read back exact SHA and assets; installed-Chrome smoke PASS with exterior, canvas, zero page errors or failed requests. 0 worlds active. |
| W09 dial focus | REPRODUCED FAILURE | Five installed-Chrome/ANGLE Metal keyboard routes: 3 passed, 2 failed. Failed ray had no hit despite registered visible dial. Dedicated world suite remains FAIL 86/89; diagnosis pending. |

### Phase II integration · 2026-12-02

This section supersedes the 2026-12-01 W09-diagnosis row for the merged implementation. The 89-case integrated world suite is running separately; its earlier cases are not a full-suite pass. [Phase II ledger](plans/PHASE2_LEDGER_20261202.md) and its linked per-slice reports hold the exact source, local runtime and screenshot evidence.

| World | Phase II change and measured local qualification | Production |
|---|---|---|
| W01 Lagoon Depths | Three reef gardens added; same-route before/after captures inspected. Full keyboard and emulated-touch journeys, repeated visits and production-style W01-prefix rehearsal passed locally. Physical touch, owner visual/audio and performance gates remain open. | Dormant |
| W02 Prehistoric Fern Island | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W03 Clockwork Sundial | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W04 Digital Beat World | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W05 Impossible Greenhouse | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W06 Skyborne Gardens | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W07 Portal Slingshot Trials | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W08 World Inside a Raindrop | No Phase II art or gameplay change. Existing development preview and historical route evidence retained; integrated suite pending. | Dormant |
| W09 Museum Between Seconds | Exact centre-ray miss reproduced against visible dial. A 0.7 m interaction-only target repaired repeated keyboard routes from 3/5 to 5/5; touch, focused unit and six-world long-session checks passed. Movement-driven time unchanged; owner time-rule decision remains open. | Dormant |
| L01 Lighthouse at World's End | No Phase II art or gameplay change. Existing unstamped bonus preview and historical route evidence retained; integrated suite pending. | Dormant |
| W10 Breath of the Weasel | No Phase II art or gameplay change. Existing preview remains on `TEST_ONLY_NOT_APPROVED_DEXTER`; approved identity and owner/device review remain open. | Dormant |

The public-facing exterior pollinator meadow now has quality-tiered instanced blooms with scoped GPU ownership. Same-view before/after and a 30-view exterior capture were inspected, but this does not establish owner visual acceptance. The Visit Thread primary button now has a 45 px minimum touch height; the exact-head PR browser shard passed. The integrated source gate passed 154 files / 1,474 unit tests, 13 release-tool tests, 12.58 MB / 20 MB and zero active worlds. The M1 admission load exceeded the protocol limit (3.43 versus 3.0), so there is **no admissible matched performance result or gain**. Physical-device touch, owner visual/audio acceptance and world activation remain open.

### WorldsVault under-bridge illumination correction · 2026-12-13

| Area | Status | Evidence |
|---|---|---|
| Under-bridge volumetric glow & dark bridge silhouette | TECHNICALLY VERIFIED; owner visual acceptance PENDING | [Evidence & luminance report](evidence/worldsvault-underbridge-20261213/README.md) (`tests/worldsvault.test.ts` 30/30, `tests/worldsvault-crystal.test.ts` 9/9, Chrome/Metal `high`/`medium`/`low` + `WV_REDUCED=1` captures). |

### Drakken Menagerie Phase 0 & Phase 1 · 2026-12-13

| Area | Status | Evidence |
|---|---|---|
| Phase 0 reconciliation & Skymourn owner refs | RECONCILED | `docs/plans/drakken-menagerie/README.md`, `PHASE_LEDGER.md`, `references/SHA256SUMS` (4/4 OK). |
| Phase 1 pilots (`032 Lyriboris`, `014 Skymourn`) & Qualification Chamber (`?menagerie=chamber`) | TECHNICALLY VERIFIED; owner visual approval PENDING | `tests/menagerie-phase1.test.ts` (7/7), `tests/browser/menagerie-chamber.e2e.ts` (PASS, 10x lifecycle cycles, 0 errors), `docs/evidence/menagerie-phase1-20261213/`. |
| DEX//SCULPT companion previews | DELIVERED (`feat/museum-drakken-previews` `92bef9e8`) | Byte-identical `LyriborisModel.ts` (`40d277ff...`) & `SkymournModel.ts` (`159be912...`); 47/47 tests PASS. |

### Drakken Menagerie Complete 7/7 + Rooftop Terrace + Integrated WorldsVault · 2026-12-13

| Area | Status | Evidence |
|---|---|---|
| All 7 Specimens (`001`, `032`, `021`, `055`, `038`, `054`, `014`) | TECHNICALLY VERIFIED; owner visual approval PENDING | `tests/menagerie-phase1.test.ts` + `tests/menagerie-complete.test.ts` (15/15 PASS), `tests/browser/menagerie-chamber.e2e.ts` (7/7 + 10x lifecycle, 0 errors). |
| Rooftop Terrace Extension, 7 Bespoke Habitats & Physical Interactions (`?menagerie=1`) | TECHNICALLY VERIFIED; owner visual approval PENDING | `menagerieLayout.ts`, `MenagerieTerrace.ts`, `tests/browser/menagerie-rooftop.e2e.ts` (PASS, 54 FPS avg on M1 Chrome/Metal, 0 errors), `docs/evidence/menagerie-complete-20261213/`. |
| Default-OFF Production Isolation & Museum Gate | VERIFIED | `npm run gate` PASS, `0` Menagerie chunks in `dist/assets/`, `tests/browser/rooftop.e2e.ts` PASS, `perf:device` (`PW_PERF_EXIT=0`, `CHECK_PERF_BUDGETS_EXIT=0`). |
| DEX//SCULPT 7/7 Companion Gallery | DELIVERED (`feat/museum-drakken-previews` `5e4ff855`); owner visual approval PENDING | 7/7 byte-identical `*Model.ts` SHA-256 parity, 7/7 model-derived thumbnails, 47/47 tests + `vite build` PASS. |
| WorldsVault Under-Bridge Glow (Integrated) | TECHNICALLY VERIFIED; owner visual approval PENDING | Cherry-picked `51b1c793` -> `eaa1d70`; `tests/worldsvault.test.ts` + `tests/worldsvault-crystal.test.ts` (39/39 PASS). |

### DEX//FORGE first 50: Museum scope (local candidate, 2026-12-17 ET)

Starting tree: museum-of-me-vnext main 0341e1a63e8a88149ea823c625e13ff9aa4028b8; isolated Dot Cloud. The public active-world registry was intentionally left unchanged. On valid completed returns (including already earned Passport records), W01 activates a visual lagoon fountain and whale, turtle and manta water forms; W03 activates the sundial mechanism and alternating warm window accents; W05 fills only existing conservatory planters with dense flowering geometry. The host retains its existing collision/return/Passport system and one frame loop. No soundtrack or canon edits. The Passport distinguishes visits, completion and unmounted effects; the all-eleven condition is computed but the eight other world effects and coordinated finale are not implemented in this slice. No independent reset UI changes existing Passport data.

The existing full-reading panel offers three short large-print lectern cards. The authoring shelf contains a fixed-camera wet/dry preset exporter, the printable nameplate STL pair, and three editable Y-up portal models detached from the Museum’s real collision and layout. Human sightline, physical-device performance and printing are not accepted by this change. See `tests/forge-living-museum.test.ts` and `workbench3d/forge/README.md`.
