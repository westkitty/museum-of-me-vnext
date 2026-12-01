# Museum of Me — five feature drafts

Drafted 2026-12-01 on a low quota. File locations were checked against `origin/main` (`36ab07f`).
Line numbers and internals were **not** read in depth, so step 0 of every feature is: read the
named files first and adjust this plan. Working copy also kept at repo root as FEATURE_DRAFTS.md (untracked).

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
