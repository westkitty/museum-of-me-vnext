# Narrator voice clips — plan

Written 2026-12-01. Status: **plan only, nothing built yet.**

**Goal:** a narrator welcomes you to the museum and says a few words when you walk into each area, inside and on the island.

---

## 1. Facts this plan is built on (checked in the code today)

- One shared audio system: `src/audio/AudioManager.ts`.
  - It has a single `AudioContext`.
  - Its buses are `ambience`, `sfx` and `music`, all feeding into `master`.
- Sound starts **muted** (`masterVolume: 0` in `src/state/Preferences.ts`), and only after the visitor clicks or presses a key. The narrator must follow the same rule.
- The visitor's current area is already tracked as `App.currentZone`.
  - The ZoneIds are: `rotunda`, `plaza`, `sanctuary`, `balcony`, `cinema`, `north`, `east`, `south`, `west`, `media` and `infra`.
  - The island landmarks live in `src/world/exterior/IslandLandmarks.ts` and `ExteriorWaymarkers.ts`.
- Subtitles are already a setting (`subtitles`, **on** by default), and there is a caption line in the HUD (`hud__subtitle`, which screen readers announce). Every narrator line will show there.
- Every sound file must be registered in `src/assets/manifest.ts` (`kind: 'audio'`) and imported locally. That way the museum also works offline and from a single file.
- There is one frame loop. The narrator gets ticked from `audio.update(dt)`; it never runs its own timer.

## 2. How it should feel

- **Welcome:** a short welcome plays once, the first time you go past the arrival screen with sound turned on.
- **Area lines:** one short line (5–15 seconds) the first time you enter each area.
  - It never repeats during the same visit unless you ask.
- **Never chatty:**
  - The narrator waits until you have been in an area for about **1.5 seconds**, so running straight through doesn't trigger it.
  - There is at least an **8-second gap** between lines.
  - Only **one** line can wait its turn. Older waiting lines are dropped.
- **Music and ambience dip** quietly (about -8 dB) while the narrator speaks, then fade back in.
- **The words always appear on screen** when subtitles are on, even if sound is muted. Deaf visitors and visitors with sound off still get the narration.
- **Visitor controls,** added to Settings:
  - a **Narrator** on/off switch, on by default;
  - a narrator volume slider;
  - **Replay last line** (a key: `N`);
  - **Hear all lines again**, which resets the "already heard" list.

## 3. The script — first set of lines (about 22 clips)

Write each line in the owner's own words. The notes below say only what each line is for.

| ID | Where it plays | What it's for |
|---|---|---|
| `welcome` | After the arrival screen, first visit | Welcome to the Museum of Me: what it is, and how to look around |
| `welcome-back` | Arrival on a later visit | Short "welcome back" |
| `plaza` | Front plaza | The island and the museum doors |
| `rotunda` | Rotunda (main hall) | The centre; the wings branch off from here |
| `balcony` | Upper gallery | View over the atrium |
| `north` | North wing | What this wing holds |
| `east` | East wing | What this wing holds |
| `south` | South wing | What this wing holds |
| `west` | West wing | What this wing holds |
| `media` | Media wing | What this wing holds |
| `infra` | Infrastructure wing | What this wing holds |
| `sanctuary` | Sanctuary | Quiet room; a soft line |
| `cinema` | Cinema | Plays only before a film, never during one |
| `isl-lighthouse` | Lighthouse | The climb and the view |
| `isl-observatory` | Observatory | Stars, and the night sky |
| `isl-lagoon` | Lagoon bank | **Invites you to dive in.** The lagoon is the doorway to Lagoon Depths (W01). Until the dive is switched on, the line says "something waits beneath the water" |
| `isl-ancient-tree` | Ancient Tree | The tree and the fireflies |
| `isl-cafe` | Rooftop café | Rest stop; the parkour course starts here later |
| `isl-rootbound` | Rootbound Hollow | What it is |
| `isl-sky-islands` | Sky islands | What they are |
| `isl-hotdog` | Hot Dog Man | Plays only if the visitor talks to him |
| `goodbye` | Pause menu, then "Leave museum" (optional) | Thank you for visiting |

Later sets:
- one line per pocket world, played on entry;
- a few lines for relics and the secret bookcase, from plan section 8.

**250 more lines,** in a 1950s educational-film style, are drafted in `NARRATOR_SCRIPT_250_20261201.md`. Its style rules and casting note replace the "whose voice" question in section 8.

## 4. Recording the clips — easy steps for the owner

1. **The room:**
   - Use a quiet room with soft things around you, like a closet, a bed or curtains.
   - Turn off fans.
2. **The recorder:**
   - Your phone's voice recorder or a USB microphone is fine.
   - Hold it about a hand's width from your mouth, a little to the side.
3. **Recording:**
   - Say the line **ID** first, for example "lagoon", then pause, then read the line.
   - Do 2–3 takes of each line.
   - One long recording with all the lines in it is fine.
4. **Hand-off:** put the files in the project folder and tell Claude.
5. **What Claude does after that:**
   - splits the takes;
   - trims silence;
   - evens out loudness (−16 LUFS, peaks under −1 dB);
   - saves each clip as mono OGG at about 64 kbps, which is about 60–120 KB per clip;
   - registers the clips in the asset manifest;
   - writes the matching caption text.

**Placeholder voices until you record:** Claude can make temporary clips with the Mac's built-in voice (`say`) so timing and triggers can be tested now. They are labelled `placeholder` in the manifest and switched off in the visitor build until your real recordings replace them.

## 5. How it will be built

New files:
- **`src/content/narrationScript.ts`:** the list of lines. Each entry has:
  - `id`;
  - `text`, which is the caption;
  - `trigger`, either `{ zone }` or `{ landmark, radius }` or `{ event: 'arrival' | 'cinema-preshow' | 'npc:hotdog' }`;
  - `assetId`;
  - `once: true`.
- **`src/audio/NarrationDirector.ts`:** the pure rules for when a line plays:
  - the 1.5 s wait;
  - the 8 s gap;
  - the one-line queue;
  - the "already heard" list;
  - mute and subtitle handling.

  It has no audio code inside it, so it is easy to test.
- **`AudioManager`:**
  - adds a `voice` bus next to `music`, `ambience` and `sfx`;
  - adds `playVoice(assetId)`, which returns the clip length;
  - adds "ducking", which lowers music and ambience while the narrator speaks.
- **`Preferences`:**
  - adds `narratorEnabled` (default true);
  - adds `narratorVolume` (default 0.9);
  - still respects master volume at 0, so the museum stays **muted by default**;
  - adds `heardNarration`, a list saved with the visit.
- **`App`:**
  - each frame, passes `currentZone`, the visitor's island position and events to the director;
  - the director answers "play X now", and the HUD caption shows the text for the clip's length.
- **Island triggers:** circles around each landmark, using the positions already stored in `IslandLandmarks.ts`.
- **Clips load lazily:** only once sound is unlocked and narrator volume is above 0. If a file is missing or broken, the caption still shows and nothing crashes.

## 6. Tests

- **Director rules:**
  - a line fires once;
  - running straight through an area doesn't fire it;
  - lines keep the 8 s gap;
  - the queue keeps only the newest line;
  - "Hear again" resets the list.
- **Muted:** with sound muted, captions still appear and no audio is fetched.
- **Subtitles off and sound off:** nothing shows and nothing plays.
- **Script check:** every line has an ID, a caption, a valid trigger and a registered asset. Every audio asset has a script line.
- **Cinema:** no narration ever plays while a film is running.
- **Browser test:** walk from the plaza into the rotunda. The caption appears once, and the music dips and returns.

## 7. Order of work

1. **Script and director with captions only, no sound files.** Captions are useful right away and need no recordings. About 1 session.
2. **Voice bus, ducking, settings and placeholder voices.** About 1 session.
3. **Owner records the real lines.** Claude processes and swaps them in. About ½ session.
4. **Later sets:** pocket worlds, relics and the bookcase.

## 8. Decisions for the owner

- **Whose voice?** Your own voice suits a museum about you. A friend or a hired voice actor also works. A computer voice can be used for testing only.
- **Should the narrator be on by default** once a visitor turns sound on? The plan says yes, and it can be switched off in Settings.
- **The words** of each line in section 3.

**Done when:**
- the owner walks the whole museum and island;
- they hear each line once, at the right place;
- they can read every line as a caption;
- they can turn the narrator off.
