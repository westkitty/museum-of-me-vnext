# Museum of Me — five feature drafts

Drafted 2026-12-01 on a low quota. File locations were checked against `origin/main` (`36ab07f`).
Line numbers and internals were **not** read in depth, so step 0 of every feature is: read the
named files first and adjust this plan. Not committed; delete when done.

**How to use:** new chat in this folder → "Read FEATURE_DRAFTS.md and build feature 1."
Do one feature per branch and per PR. Order below is easiest → hardest.

## Rules every feature must keep (from this repo's docs)

- **One frame loop.** Everything animates from the existing `App` update loop. No new
  `requestAnimationFrame`, no timers that drive motion.
- **Reduced motion.** Anything that moves must freeze or calm down when reduced motion is on.
- **Quality tiers.** Low/Medium/High must scale the cost (fewer particles, simpler effects).
- **Dispose properly.** Every new geometry, material and texture belongs to the app `ResourceScope`.
- **Visual-only weather.** Wind, clouds, rain and similar effects never change collision, routes or the floor.
- **No new dynamic lights** without a reason, because the museum avoids light swarms.
- **Silent.** `AudioManager` is a silent façade by owner decision. Add no weather sounds unless the owner reverses that.
- **Proof.** Add unit tests plus one browser test, then `npm run gate` and the perf check.

---

## 1. Double jump — small, about half a session

**Where:** `src/player/PlayerController.ts`. Normal jump sets `velocity.y = JUMP_SPEED` (7.2) at about line 433.
Flight (`enterFlight`, `FLIGHT_LAUNCH_SPEED` 8.5) is separate and must stay separate.

**Plan**
1. Add `airJumpsUsed` (number) and `MAX_AIR_JUMPS = 1`. Add `DOUBLE_JUMP_SPEED`, starting at about 6.0 so it feels smaller than the ground jump.
2. On the jump key:
   - **Grounded:** normal jump, and reset `airJumpsUsed = 0`.
   - **In the air with `airJumpsUsed < MAX`:** set `velocity.y = DOUBLE_JUMP_SPEED`. Set it, don't add to it, so it can't stack into a super-jump. Then increase `airJumpsUsed`.
   - **Landing:** reset `airJumpsUsed`.
3. Make sure the jump fires on key *press*, not while held. Otherwise holding Space would trigger the double jump instantly.
4. Ignore it while flying, in Workshop/Build Mode, while a panel has focus, and on the flight pad.
5. Optional small feedback: a puff using the existing flight-pad dust style, frozen when reduced motion is on.
6. Settings toggle "Double jump" (default on?). This is an owner decision.

**Risks:** a double jump lets visitors reach places they couldn't before, such as roofs, the lighthouse rail and out-of-bounds spots.
Run the existing traversal/collision tests, and add a test that jumps at each known ledge.
The fall safety net (#75) should catch the rest.

**Tests:** grounded jump unchanged; one air jump only; reset on landing; no double jump while flying.

---

## 2. Wind so the trees blow — medium, about one session

**Where:** tree builders in `src/world/exterior/` (woodland, Ancient Tree in
`ExteriorSignatureFeatures.ts`, Rootbound Hollow), plus `src/world/EnvironmentDressing.ts` and
`ArrivalGarden.ts`. Trees are **merged/instanced** (`MergeStatic.ts`), so you can't rotate each
tree separately. The sway has to happen in the shader.

**Plan**
1. Create `src/world/Wind.ts`: one shared object holding `direction`, `strength` (0–1), `gustiness` and `time`. The app loop updates it, and later the weather station (feature 5) sets it.
2. Create `windMaterial(material)`: uses `onBeforeCompile` to add a vertex offset to existing leaf/bark materials. Sway is based on **height above the trunk base**, so the trunk stays still and the top moves most. Add a per-tree phase from world position so trees don't move in sync.
3. Shared uniforms (`uWindTime`, `uWindStrength`, `uWindDir`) are updated once per frame. That's cheap and one loop.
4. Leaves move more than trunks. Grass and wildflowers can reuse the same thing at small strength.
5. Reduced motion means strength 0. Low tier means leaves only and smaller movement.
6. **Colliders don't move.** Tree collision stays exactly where it is.

**Risks:** merged geometry may have lost per-tree base height. If so, bake a vertex attribute (`aSwayWeight`) at merge time. Watch the perf budget on Low.

**Tests:** shader compiles; strength 0 gives the same positions as today; colliders unchanged; reduced motion freezes.

---

## 3. Drifting clouds — medium, about one session

**Where:** `src/world/Sky.ts` (class `Sky`, `setTimeOfDay(hour)` at about line 247, `skyPreviewForHour`).
The sky already has procedural star layers and the Blood Band. `CAMERA_FAR` is 1100 and `SKY_DOME_RADIUS` is 850.

**Plan.** Pick one option, and start with A.
- **A. Shader clouds in the sky dome (recommended).** Add a cloud layer to the existing sky shader: scrolling noise, moved by `Wind.direction × time`, with a `uCloudCover` uniform (0–1). Costs no extra objects. Colours tint from the time-of-day preview, so clouds are orange at sunset and grey-blue at night.
- **B. Billboard cloud sprites.** Use 10–30 soft textured cards on a ring at about 600–800 m that drift and wrap around. They look more 3D, but there are more objects to manage.
1. Clouds must sit in front of the stars but behind the Blood Band, or be chosen deliberately. This is an owner look decision.
2. `uCloudCover` is what weather (feature 5) controls: clear 0.05 → overcast 0.95.
3. Reduced motion makes clouds still. Low tier uses one noise layer and High uses two.

**Tests:** cover 0 gives the same sky as today; movement comes only from the app loop; disposal works.

---

## 4. More interaction with NPCs — medium to large, 1–2 sessions

**Where:** `src/world/SourceVisitors.ts` (17 authored visitors with routes and `conversation()`),
`src/world/AmbientVisitors.ts` (Quaternius walkers, coarse-stepped beyond 70 m), and
`src/world/exterior/HotDogMan.ts`, plus the existing `F`/`Enter` interact prompt and Journal.

**Ideas, smallest first**
1. **Greet and turn:** when the player comes close, a visitor turns their head toward them and a short line appears. Use the existing interact prompt.
2. **Talk to ambient walkers:** today only source visitors talk. Give each walker 3–5 short lines picked from a pool by place (wing, island area) and time of day.
3. **Conversation choices:** 2–3 reply buttons in the existing accessible Panel, so the same focus-trap and Escape behaviour applies. Each choice leads to a line or points to an exhibit.
4. **Hot Dog Man:** "buy" a hot dog. Add a Journal entry and maybe a cosmetic held item. It costs nothing.
5. **Guide me:** a visitor offers to walk you to an exhibit, using the existing authored routes.
6. **Weather reactions,** after feature 5: lines change with weather, like "Bit windy today", and visitors open umbrellas when it rains.
7. **Remember the player:** the Journal records who you've met. A second meeting gives a different line.

**Rules:** don't change source-visitor routes or identities, since the repo protects them. All dialogue
must be keyboard reachable. Watch the existing bug where `conversation()` preview advanced the line cursor.
Peek, don't speak. All text lives in `src/content/` data files, not hard-coded.

**Tests:** every line reachable by keyboard; no route changes; privacy validator passes on new text.

---

## 5. Weather station that changes weather and time of day — large, 2–3 sessions

Needs features 2 (wind) and 3 (clouds) first.

### A. One weather "brain"
Create `src/world/weather/WeatherSystem.ts`. It holds the current preset and **blends** to a new one
over about 3–8 seconds, so changes are never a hard snap. Each preset is plain data:

```
{ id, label, cloudCover, cloudColor, windStrength, gustiness,
  precipitation: 'none'|'rain'|'snow'|'hail'|'ash'|'petals'|'sparks', precipRate,
  fogDensity, fogColor, skyTint, lightMultiplier, lightning: boolean, waterRoughness }
```

It feeds: `Wind` (2), the sky cloud uniforms (3), scene fog, existing light intensities,
the water surface, and a new `Precipitation` particle system.

### B. Twelve weather presets (at least 10 required)
1. **Clear**
2. **Partly cloudy**
3. **Overcast**
4. **Light rain**
5. **Thunderstorm** (heavy rain, strong gusts, lightning: a brief sky/ambient flash, not a dynamic light; flash rate limited for photosensitivity)
6. **Fog / mist**
7. **Snow**
8. **Blizzard** (heavy snow, strong wind, thick fog)
9. **Hail**
10. **Windstorm** (dry, very strong gusts, leaves blowing)
11. **Aurora night** (green/violet bands in the sky shader; it fits the Starsilk look)
12. **Blood-moon / ash fall** (red tint, slow grey ash; it ties to the Blood Band)

Optional extras: cherry-blossom petals, sandstorm, meteor shower, golden-hour haze.

### C. Precipitation
- One `InstancedMesh` (or `Points`) of streaks/flakes **in a box around the camera that follows the player**, so the whole island isn't filled. Count by tier: Low about 800, Medium about 2,500, High about 6,000.
- Turn it off indoors. Exterior/interior streaming already knows which world is active, so use that. Rain should stay outside the museum.
- Reduced motion keeps it slow and sparse. Lightning flashes are capped, and reduced motion turns them off.
- No collision. Optional: a wet look on the ground (roughness) and splash rings on the lagoon.

### D. Time of day
- `Sky.setTimeOfDay(hour)` already exists (the dev sky clock uses it). The station reuses it.
- **Owner decision:** the dev clock is "never written to visitor preferences". Should the
  station's choice persist between visits, or reset to canonical night on reload? Recommended: reset.
- Presets: Dawn, Morning, Noon, Golden hour, Dusk, Night (canonical), plus a slider.

### E. The station itself (the object in the museum)
- **Where:** a Workshop-safe placement inside the museum, maybe near the Rotunda or the rooftop café. A window onto the exterior helps visitors see the result. **Owner decision.**
- **Look:** a brass and glass instrument column with a barometer dial, wind vane, rain gauge, and a small glass globe showing the current weather in miniature.
- **Interaction:** walk up and press `F`/`Enter` to open an accessible Panel with:
  - Weather buttons (12, each with an icon and name), and one is marked current
  - Time-of-day buttons plus a slider
  - "Surprise me" (random)
  - "Restore canonical night"
- Also expose it as a Settings entry, so keyboard and touch users and people who can't reach the station can still use it.

### F. Build order
1. `WeatherSystem` with data presets and blending, plus unit tests (no visuals yet)
2. Wire it to fog, lights and wind (feature 2) and clouds (feature 3)
3. Precipitation system (rain first, then snow, hail and the others)
4. Lightning, aurora and the special presets
5. The station object and Panel, plus the Settings entry
6. Browser test: open the station, switch through all 12 presets, check there are no console errors and no perf regression
7. Perf check on a quiet Mac. Do this **after** NEXT_SESSION.md step 2, because the perf problem must be understood first.

### Risks
- **Performance.** Precipitation and fog are the most expensive. Tier caps are mandatory.
- **Photosensitivity.** Lightning flash rate must be limited.
- **The "canonical night" look is owner-approved.** Weather must always be able to return to it exactly.

---

## 6. A more finished, professional look — what's still missing

Based on the repo's own records (`docs/COMPLETION_MATRIX.md`, `OPERATIONAL_STATE.md`, README).
**Not yet checked by walking around the museum with screenshots.** Do that first next session:
"Walk the museum in the browser, screenshot each area, and add what looks unfinished to this list."

**Known gaps, most visible first**
1. **No sound at all.** The museum is silent by an earlier owner decision. Gentle ambience (wind, water, footsteps, room tone) and soft UI clicks are the biggest single jump in "feels finished". It needs the owner to reverse that decision. Off by default, with a volume slider.
2. **Exhibit parts poke through their stands:** E02, E07, E08, E11 (measured, not fixed).
3. **Distant detail pops in.** Distance-based LOD is disabled (README). Add fade-in and LOD for trees and props so far objects don't pop or shimmer.
4. **Many items have never been checked by a human:** nearly every island feature and most exhibits say "human acceptance pending". A professional finish needs one careful look-through with a fix list.
5. **Smoothness.** The pocket-world perf test failed (NEXT_SESSION.md step 2). Dropped frames read as "unfinished" more than anything visual does.
6. **Transitions.** Add fades for the entrance threshold (an atomic one-frame swap today), pocket-world entry and panel open/close, all respecting reduced motion.
7. **Loading screen.** A branded title card with progress while the GLB crowd and interior prewarm load (they are deliberately deferred today).
8. **Lighting finish.** Night readability needed a repair before (r44). Check consistency between wings, add subtle bloom on emissive signs, and keep it on the tier budget.
9. **UI consistency.** Use one style for prompts, panels, map, journal and doorway signs, with consistent fonts, spacing and icons. Check the 35 doorway signs for clipped or stale text, since the "sixty-four" plaque was found stale before.
10. **Small life details:** birds and butterflies already exist. Add drifting dust motes indoors, water ripples where visitors walk, and swaying lanterns once wind (2) exists.
11. **Mobile/touch pass:** touch controls and readable text on a phone. Real-device checks are still pending.
12. **Ship it properly:** the GitHub Pages deploy is owner-gated. A professional release needs the live site verified and a title, description and preview image when the link is shared.

## Suggested overall order
1 Double jump → 2 Wind → 3 Clouds → 5 Weather station → 4 NPC reactions to weather.
Do NEXT_SESSION.md step 2 (the perf problem) before 3 and 5.

---

## 7. Idea bank — 110 more things to add (not yet planned in detail)

Pick any number next session: "Plan idea 23 from FEATURE_DRAFTS.md and build it."
All of these must follow the rules at the top of this file (one loop, reduced motion, tiers, dispose).

### Movement and feel (1–12)
1. Sprint stamina bar (soft, never blocks the visitor)
2. Crouch / sneak to look under things
3. Ledge grab and climb-up on low walls
4. Wall-slide when jumping against a wall
5. Swimming in the lagoon (visual-only water today) — must lead into the planned W01 dive, not replace it
6. Rowboat you can take across the lagoon
7. Glider unlocked after the lighthouse climb
8. Zip line from the lighthouse to the beach
9. Ladders and rope climbs in Rootbound Hollow
10. Footstep dust/splash depending on the surface
11. Camera head-bob option (off by default)
12. Photo mode: hide UI, free camera, filters, save image

### World and nature (13–32)
13. Day/night cycle that runs on its own (optional, off by default)
14. Seasons: spring blossoms, summer, autumn leaves, winter snow cover
15. Falling leaves in autumn
16. Fireflies at dusk in the meadow
17. Fish jumping in the lagoon
18. Ducks and swans on the water
19. Deer at the woodland edge that flee when you run
20. Crabs on the tidepool rocks
21. Waves lapping on the shore with foam
22. Tide that slowly rises and falls
23. Shooting stars at night
24. Moon phases
25. Rainbow after rain (weather station tie-in)
26. Puddles that stay after rain and reflect the sky
27. Footprints in snow and sand
28. Wind-blown grass ripples across the meadow
29. Lantern bugs swirling around path lights
30. Mist rolling off the water at dawn
31. A waterfall somewhere on the island
32. Underwater view with caustics when you dip under

### Museum building (33–50)
33. Opening / closing hours with lights dimming at "closing time"
34. Gift shop with collectible postcards of each exhibit
35. Café you can sit in (visitors sit too)
36. Library / reading room for the project write-ups
37. Theatre room playing project demo videos
38. Rotating "Exhibit of the Week" spotlight
39. Temporary exhibition hall for new projects
40. Behind-the-scenes "storage vault" of old prototypes
41. Architect's model of the whole museum you can look into
42. Working elevator between floors
43. Stained-glass windows that cast coloured light at certain hours
44. Fountain coin toss with a wish message
45. Guest book visitors can "sign" (local only)
46. Museum audio-guide stations (if sound is approved)
47. Accessible ramps and seating signs throughout
48. Lost-and-found with hidden objects
49. Security guard NPC doing rounds
50. Janitor NPC mopping, leaving wet-floor signs

### NPCs and life (51–64)
51. Daily schedule for each NPC (arrive, wander, lunch, leave)
52. NPCs take photos of exhibits
53. Children NPCs who run between exhibits
54. Tour group following a guide
55. NPCs chatting to each other with speech bubbles
56. NPC reactions to your double jump ("Show-off!")
57. NPC who asks you to find something (mini quest)
58. NPC artist painting the island, painting changes over days
59. Fisherman on the pier
60. Street musician near the plaza (if sound approved)
61. Pets: a museum cat that follows you
62. Birds that land on NPCs' benches
63. NPC memory of what exhibits you visited
64. Name tags you can toggle on

### Exhibits and learning (65–78)
65. "Make your own exhibit" sandbox room
66. Timeline wall of every project by date
67. Project family tree (which project led to which)
68. Before/after sliders on exhibits that changed
69. Hidden developer notes behind each exhibit
70. Quiz at each wing, with a badge
71. Exhibit voting ("favourite exhibit")
72. "Now Building" live wall pulling from recent commits (offline-safe snapshot)
73. Holographic project previews you can spin
74. Each exhibit gets a short guided "tell me more" mode
75. Kids' version of each label (simple language)
76. Translated labels (other languages)
77. Exhibit map highlights unvisited rooms
78. Completion certificate after visiting all 35

### Games and secrets (79–92)
79. Collectible hidden relics around the island
80. Scavenger hunt with clues on plaques
81. Secret room behind a bookcase
82. Easter eggs for each Dex project
83. Achievement list in the Journal
84. Time-trial parkour course on the rooftops (uses double jump)
85. Stargazing mini-game at the observatory telescope
86. Fishing mini-game on the pier
87. Hot dog eating challenge with Hot Dog Man
88. Mini-golf course in the rear garden
89. Puzzle doors in pocket worlds
90. Night-only secrets (only at certain times)
91. Weather-only secrets (only in snow, fog, etc.)
92. Daily challenge that changes each day

### Look and polish (93–104)
93. Bloom on glowing signs and lanterns
94. Soft depth-of-field when reading plaques
95. Screen-space ambient occlusion on High tier
96. Volumetric light shafts in the Rotunda
97. Better water reflections
98. Animated title screen with the museum fly-over
99. Smooth fades for every transition
100. Consistent icon set across all UI
101. Custom cursor and interaction highlight glow
102. Loading tips and project facts on the loading screen
103. Credits room / end-credits roll
104. Colour-blind friendly palettes for the map and UI

### Sharing and tech (105–110)
105. Share-a-spot link (opens the museum at a position)
106. Save multiple visit slots
107. Controller (gamepad) support
108. VR / WebXR walk-through mode
109. Performance overlay for testers (FPS, draw calls)
110. Automatic screenshot tour for every release

---

## 8. Deep plans for the chosen ideas (written 2026-12-01)

Facts these plans rest on (checked in the code today):
- The visitor sky is **always night** (`src/world/Sky.ts`); a developer-only hour preview exists.
- Single jump apex is 1.18 m (7.2²/2·22). **Double jump apex is ~2.0 m.** Safety colliders at the lagoon edge
  (`LAGOON_EDGE_HEIGHT` 1.4) and roof rails (`ROOF_RAIL_COLLIDER_HEIGHT` 1.4) were sized for the old jump.
  **Fixed on `feat/double-jump`:** both raised to 2.3 m (invisible colliders; visible rails unchanged)
  and the rooftop test now checks `apex(JUMP)+apex(DOUBLE)` plus margin.
- **Owner intent — the lagoon is entered by DIVING in.** The whole reason to get to the lagoon is to dive
  into it: the dive is the doorway to the Lagoon Depths pocket world (W01). The lagoon edge wall is only a
  temporary guard against accidental falls until the dive exists. No plan below may treat the lagoon as
  permanently walled off. Anything that ends at the lagoon (zip line, waterfall, swimming, rowboat,
  fishing) should lead the visitor toward the dive spot, not around it.
- Exterior animation is ticked from `ExteriorWorld.variableUpdate(dt, eye, zone, reducedMotion)`.
- Lighthouse gallery: y 11.5 at (176, 152). Roof deck: y 18.6. Lagoon centre ≈ (90, 0). Ground ≈ -0.5.

### 8.1 Hidden relics (idea 79)

**The fantasy:** 12 small glowing relics hidden across the island and museum, one per "chapter" of the
owner's work. Finding them all opens the secret bookcase (8.2). They give the island a reason to explore.

- **Placement rules** (so it feels fair, not random):
  - 4 "easy" (visible from a path if you look — e.g. under the pier, on the Hot Dog Man's cart roof).
  - 5 "explorer" (need a detour — Rootbound Hollow, observatory dome ledge, lighthouse gallery, greenhouse).
  - 3 "master" (need the double jump or zip line — rooftop parkour finish, a ledge only seen from the zip
    line, behind the waterfall).
  - Never inside an exhibit bay, never blocking a path, never in a dormant pocket world.
- **Clues:** each wing plaque gets one faint carved symbol. The Journal shows a relic page with 12 empty
  silhouettes; tapping a found one shows the clue for the next.
- **Look:** small (25 cm) carved object, warm emissive core that pulses every 4 s; pulse is visible from
  ~15 m in the dark. Reduced motion: steady glow, no pulse. One shared geometry + `InstancedMesh`.
- **Interaction:** use the existing interaction system (same as the lagoon marker) — "Press E to take the
  Relic of …". Short text announce (museum stays silent), relic flies to the HUD corner (skipped in
  reduced motion).
- **Saving:** a `relics: string[]` field in the existing saved state; versioned so old saves load.
- **Code:** `src/world/exterior/HiddenRelics.ts` (data table + instanced mesh), owned by `ExteriorWorld`;
  interior relics owned by the museum the same way. Data table lives in one file so a test can check
  every relic is on real support and reachable (`isSiteLand`, height ≤ reachable height).
- **Tests:** unit — 12 unique ids, all positions valid, save/load round-trip. Browser — pick one relic,
  walk to it via script, collect, reload, still collected.
- **Done when:** all 12 placed, journal page works, owner has walked to at least the 4 easy ones.

### 8.2 Secret bookcase room (idea 81)

**The fantasy:** in the library/reading corner, one bookcase has a book that sticks out. Pull it and the
bookcase swings open onto a small hidden room — the "Founder's Study".

- **Where:** a dead-end wall in an existing wing (pick one with free space behind it; check `layout.ts`
  wing bounds and `passages.ts`). Room size ≈ 6 × 5 m, one doorway.
- **Two ways in:** (a) find all 12 relics → bookcase opens on its own with a soft announce; (b) read the
  clue on a plaque → interact with the odd book (red spine). Both are needed so casual visitors can still
  find it.
- **Animation:** bookcase rotates 85° on a hinge over 1.6 s (ease in-out); dust motes puff once.
  Reduced motion: it simply appears open after a 0.3 s fade. Collision box moves with it (open = doorway
  clear). It never closes behind the visitor.
- **Inside:** a desk with the owner's first-ever project notebook, a wall of all 12 relics on display
  (empty slots for missing ones), a window that looks onto the lagoon, a guest-book (idea 45) and the
  credits roll (idea 103) as a framed screen.
- **Code:** `src/world/SecretStudy.ts` (room + hinge), new entry in `SecretSpots.ts`, collision box in the
  room's `CollisionWorld`. Uses `ResourceScope` so leaving the wing frees it.
- **Tests:** unit — closed bookcase blocks the doorway, open one doesn't; browser — trigger open, walk in,
  walk out, reload keeps it open.
- **Done when:** owner can open it both ways and the room reads well at Low tier.

### 8.3 Rooftop parkour course (idea 84)

**The fantasy:** a time-trial over the museum roofs: start at the Rooftop Café, finish on top of the dome
lantern. Uses the double jump as the main skill.

- **Route (≈ 90 s first try, ≈ 35 s expert):**
  1. Start arch on the café deck (y 18.6).
  2. Three stepping crates across the café → greenhouse roof (single jumps, teaches timing).
  3. Gap between greenhouse and west barrel vault (needs the double jump; a safety net below).
  4. Run along the barrel vault ridge (y ≈ 18.2), lit by small ridge lamps.
  5. Floating stepping stones up toward the dome (each 0.8 m higher, double jump each).
  6. Finish ring at the dome lantern top, with a view of the whole island.
- **Safety:** every gap has an invisible catch floor 3 m below that drops you back to the last
  checkpoint (not to the ground). 4 checkpoints, shown as small banners that light up.
  The course is off the main path — a visitor who never takes the start arch never meets it.
- **Timer:** starts when you pass the start arch, shown top-centre in large numbers, best time saved.
  Medals: bronze < 90 s, silver < 60 s, gold < 40 s. Gold gives a "master" relic (8.1).
- **Readability:** the route is marked with a warm-coloured trim on every surface you can land on, so
  "where can I go" is never guesswork. Reduced motion: no camera shake on landing, timer still works.
- **Code:** `src/world/exterior/RooftopParkour.ts` using `rooftopLayout.ts` constants; route stops are a
  data table; collision added to the existing exterior `CollisionWorld`. Must not touch
  `PROTECTED_CINEMA_ENVELOPE`.
- **Tests:** unit — every jump in the table is within single or double jump reach (horizontal reach at run
  speed and height gain); browser — scripted run reaches the finish.
- **Done when:** owner finishes it, and a tester who has never seen it finishes within 5 tries.

### 8.4 Fishing mini-game (idea 86)

**The fantasy:** sit on the end of the pier at night, cast a glowing line, and catch fish that are each a
tiny "fact card" about a project.

- **Where:** end of the pier (`PIER_CENTERLINE` ends at (0, 218)). A bench and a fishing rod rack. The
  existing lagoon fish (`ExteriorWildlife`) stay as decoration.
- **How it plays (simple, three steps):**
  1. Press E at the rack → seated view looking at the water (like the cinema seat in `PlayerController`).
  2. Hold to cast (power bar), release. The float bobs.
  3. Wait 3–12 s. When the float dips, press within 1 s. A short "reel" with a tension bar: keep the
     marker in the green zone by tapping/holding. Too much tension → line snaps (gentle, no penalty).
- **Fish:** 15 kinds, rarer ones at certain spots (left/right of pier) and during certain weather (later,
  when the weather station exists). Each fish shows a card: name, small drawing, one sentence fact.
  A "Fish Book" page in the Journal. Catch all 15 → a relic.
- **Accessibility:** a "relaxed" option makes the reel automatic. Reduced motion: no float bobbing, a
  ring flash instead. Works on touch (hold/release on screen) and gamepad later.
- **Look:** glowing bioluminescent float and line (fits the night sky), a splash ring on bite.
- **Code:** `src/world/exterior/PierFishing.ts` (state machine: idle → seated → casting → waiting →
  bite → reeling → result), pure-logic part in `src/world/exterior/fishingLogic.ts` so it can be unit tested
  with no renderer. Fish table as data.
- **Tests:** unit — state machine transitions, catch odds sum to 1, relaxed mode always succeeds;
  browser — sit, cast, scripted bite, catch, card shown, saved.
- **Done when:** owner catches 5 different fish and finds it calm, not stressful.

### 8.5 Fireflies (idea 16) — BUILT this session (branch `feat/night-sky-life`)

- Glowing points that drift low over the meadow and around the lagoon banks, each pulsing on its own
  rhythm. Counts: Low 40, Medium 90, High 160 (one draw call). Reduced motion: they hold still and glow
  steadily. Placed only over land near the lagoon and lantern walk.

### 8.6 Shooting stars (idea 23) — BUILT this session (same branch)

- A bright streak with a fading tail crosses part of the sky every 6–20 s, high above the visitor, one at a
  time (one draw call). Off entirely in reduced motion (sudden flashes are what that setting avoids).

### 8.7 Waves on the shore (idea 21)

The ocean surface already moves, but the white surf ring along the coast (`night-island-broken-surf` in
`ArrivalGarden.ts`) is painted and still. Plan:
- Give the surf mesh a small shader: a foam band that slides up the beach and fades, using the existing
  distance-from-shore UV. Each stretch of coast gets a different phase so waves don't all arrive together.
  Period ~7 s. Swash reaches 1.5 m inland at most.
- Add a thin bright crest line that travels toward the shore just before each swash.
- Reduced motion: foam stays still (as today). Low tier: crest line only.
- Must not create a "ring around the island" look (earlier reviews rejected that — see comments in
  `ArrivalGarden.ts` lines ~130–150 and ~410–420). Check from the lighthouse view and top-down.
- **Done when:** screenshots from beach, pier and lighthouse look natural; no extra draw calls.

### 8.8 Waterfall (idea 31) — how we'd actually make one

The island is mostly flat (ground -0.5; lighthouse 1.5; observatory hill 2.5), so a waterfall needs a
place to fall from. Options:
- **A. "Cascade Rock" on the lagoon's north shore (recommended).** Build a mossy rock outcrop ≈ 9 m tall
  on the bank near (70, -40), with a stream on top that pours into the lagoon. The lagoon is already
  water, so the splash has somewhere to land. Visible from the lantern walk.
- B. A built cascade down the museum's flank from the rooftop garden (architectural, less natural).
- C. Falls pouring off the distant floating sky islands (very cheap, purely scenery, no close view).

How it is made (option A):
1. **Rock:** a few rough boulders from the existing `GeometryKit`, flat-shaded to match the coast cliff.
   Collision so you can climb partway and stand behind the fall (a master relic waits there).
2. **The falling water:** a curved ribbon mesh (≈ 3 m wide) following the drop. Its shader scrolls a
   streaky noise texture downward fast, with brighter streaks and transparent gaps, so it reads as
   moving water. Edges fade out.
3. **Top lip:** a short flat strip of the stream scrolling slowly toward the edge.
4. **Bottom:** a foam pool decal on the lagoon (spinning ring noise) + mist made of 20–60 soft points
   rising and fading. Mist count by tier.
5. **Night look:** faint moonlit highlights (use `NIGHT_MOON_DIRECTION`), a little glow so it reads in the
   dark. Optional later: glowing plankton in the plunge pool.
6. **Reduced motion:** water texture frozen in place, mist hidden.
7. **Sound:** none (museum is silent) unless the owner approves ambient sound later.
- Code: `src/world/exterior/CascadeRock.ts`, owned by `ExteriorWorld`, updated in `variableUpdate`.
- Check that it does not block `LAGOON_OUTLINE` safety colliders or the W01 dive marker.
- **Done when:** it reads as a waterfall from 60 m away at Low tier and up close at High.

### 8.9 Zip line from the lighthouse to the lagoon (idea 8)

- **Route:** from the lighthouse gallery (y 11.5 at (176, 152)) down to a landing deck on the lagoon's
  south-east bank (≈ (112, 46), y ≈ 0). Length ≈ 120 m, drop ≈ 11.5 m (≈ 5.5° slope) — gentle and long.
  Check line clearance over trees and the observatory (88, 96) — the straight line passes well east of it.
- **Ride:** press E on the gallery platform → hook on → ride along the cable at ~9 m/s (≈ 13 s), speeding
  up slightly then braking at the end. Camera looks forward; mouse can look around. Press E to drop off
  early only over land (never over water). Uses the existing "scripted current" mode in
  `PlayerController` that already suspends gravity for the flight pad.
- **Look:** steel cable (thin tube), wooden platforms both ends, a trolley handle that the visitor holds.
  Small lamps along the cable every 20 m.
- **Reduced motion:** slower ride (5 m/s), no camera sway; or a "fade and arrive" option.
- **Return trip:** a signposted path back up to the lighthouse (already exists).
- Code: `src/world/exterior/LighthouseZipLine.ts`; ride logic as a pure function `positionAt(t)` so it is
  unit tested.
- **Lagoon tie-in:** the landing deck sits beside the lagoon's dive spot, so the ride ends where the
  visitor can dive into Lagoon Depths (W01) once that dive is switched on. Until then the deck is a
  lookout. A later option: let go over the deep water as the dive itself.
- **Done when:** owner rides it both in normal and reduced-motion modes and lands safely every time.

### 8.10 Look and polish — each item in detail (ideas 93–104)

Order to do them in: 99 → 102 → 101 → 100 → 104 → 93 → 98 → 96 → 94 → 97 → 95 → 103 (cheap and visible
first; GPU-heavy last). Every effect below must be off on Low tier unless noted, respect reduced motion,
and be measured with the existing performance check before merging.

**93. Bloom on glowing signs and lanterns.** Add a selective bloom pass (Three.js `UnrealBloomPass` with a
high threshold) so only emissive things glow: lanterns, signs, fireflies, relics, the moon. Medium: half
resolution bloom; High: full. Tune so faces of NPCs never bloom. Risk: the night sky dome is bright near
the moon — exclude it with a layer. Done when: lanterns read as "light sources", not flat yellow shapes.

**94. Soft depth-of-field when reading plaques.** When the visitor opens a plaque/label panel, blur the
background gently (bokeh pass) over 0.4 s; remove when closed. High tier only; reduced motion = instant
on/off. It helps the text stand out and makes reading feel calm.

**95. Ambient occlusion on High tier.** Add SAO/GTAO pass so corners, plinth bases and tree roots get soft
contact shadows. High tier only, half resolution. Biggest GPU cost on this list — must pass the
frame-time budget in the Rotunda, the busiest room. Done when: plinths look "sat on the floor".

**96. Light shafts in the Rotunda.** Fake volumetric beams: a few additive cone meshes with a soft noise
texture under the dome oculus, slowly drifting dust. No post pass needed, so it's cheap enough for
Medium too. Reduced motion: dust still. Done when: the Rotunda has a "cathedral" moment on entry.

**97. Better water reflections.** Today water uses shading tricks. Add a cheap planar reflection for the
lagoon only on High (render the moon, sky and lighthouse at quarter resolution), and a fake
screen-space shimmer on Medium. Ocean stays as is. Must not break the "no detached ring" rule.

**98. Animated title screen fly-over.** Before "Enter museum", the camera glides along a scripted path:
over the ocean → past the lighthouse → over the lagoon → stops at the front plaza. 20–30 s loop, title
text fades in. Reuse `ArrivalCamera.ts`. Reduced motion: a still hero shot. Skip button always visible.

**99. Smooth fades for every transition.** One shared `ScreenFade` (black overlay, 250 ms out / 250 ms in)
used by: entering the museum, pocket-world doors, the cinema seat, the zip line, teleports from the map.
Today some cuts are instant. Reduced motion: a quicker 120 ms fade (fades are comfortable). Cheapest
item with the biggest "professional" feel.

**100. Consistent icon set.** Audit every icon in `src/ui/` (map, journal, settings, prompts). Replace with
one line-icon family (same stroke width, corner style, size grid 20/24 px), one SVG sprite file.
Done when: a screenshot of every panel shows no mismatched icons.

**101. Interaction highlight and cursor.** When you aim at something you can use, give it a soft rim
glow (outline pass or emissive bump) plus a small centred reticle that changes shape: dot → ring with
"E". Today the prompt text alone carries it. Works for touch (tap target ring) too.

**102. Loading tips and facts.** The loading screen cycles one-line facts: "There are 12 relics hidden on
the island", "Hot Dog Man has never missed a shift", project facts from `content/`. Change every 5 s
(no change in reduced motion — show one). Progress bar uses real asset progress from `AssetManager`.

**103. Credits room / end credits.** A framed screen in the Secret Study (8.2) and a "Credits" button in
the menu: scrolling list of tools, libraries (with licences), music stems, and thank-yous. Pull the list
from `package.json` and the asset provenance files so it never goes out of date.

**104. Colour-blind friendly palettes.** Add a setting with three palettes (default, deuteranopia-safe,
tritanopia-safe) for the map markers, wing colours in UI, quiz badges and parkour trim. Never rely on
colour alone — add shapes/labels too. Test with a simulator filter on screenshots.
