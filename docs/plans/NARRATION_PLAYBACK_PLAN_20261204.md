# Narration playback — next slice plan (2026-12-04)

This is a separate slice from PR #100. PR #100 publishes the clips and wires three triggers; it does not carry this work.

## Goal

A visitor with sound on hears the right line at the right moment, even if the network drops right after they start exploring. Narration never plays late or on top of another line. The soundtrack keeps running and dips only while a line is actually audible.

## What the code does today (audited at `085e7be`)

| Area | Today | File |
|---|---|---|
| Single audio graph | One `AudioContext` with master, ambience, sfx and music buses. Narration plays on the sfx bus. | `src/audio/AudioManager.ts` |
| Sound default | **Muted by default:** `masterVolume` is 0 ("Raise this only when you want sound"). | `src/state/Preferences.ts:56`, `src/ui/SettingsPanel.ts:95` |
| Audio start | `audio.start()` runs only on pointer lock, on a successful interact (F), or when a volume setting changes. | `src/app/UILayer.ts:427,601`, `src/app/App.ts:294` |
| "Enter" | **There is no Enter button.** The welcome is dismissed from the frame loop, on the first step, a look turn, pointer lock or Escape. That calls `dismissArrival()`, which says `arr-01`. | `src/ui/CinematicArrival.ts:60-82`, `src/app/App.ts:681-698` |
| Clip loading | Fetch on demand when a line triggers, then decode. Concurrent loads are deduplicated, can be cancelled, and the decoded buffer is released when the last lease ends. | `src/audio/AudioAssetLoader.ts` |
| Preloading | **None.** There's no prefetch, Cache Storage or Service Worker. Nothing is downloaded before the line triggers. | — |
| Decoded memory | Bounded today, because only the current line's buffer is held and it's released when the line ends. Decoding all 240 would need about 141 MB (1,469 s × 24 kHz × 4 bytes). | `NarrationPlayer.ts`, loader leases |
| One line at a time | **Already true:** `play()` stops the current line first, so the newest line wins. | `src/audio/NarrationPlayer.ts` `play()` / `stop()` |
| Late cues | **Not handled.** On a slow network a line plays whenever its fetch and decode finish, however late. | `NarrationPlayer.play()` |
| Heard-once | **Bug:** `playOnce` marks a line heard even when it was muted, unavailable or failed, so a line consumed while sound was off never plays. | `NarrationPlayer.playOnce()` |
| Tab switch | `suspendForLifecycle` suspends the whole context, so a line pauses mid-word and resumes on return, however long the visitor was away. | `AudioManager.ts:269-292`, `App.ts:312-315` |
| Soundtrack | In the museum: synthesized ambience beds per zone. In pocket worlds (all dormant): `MusicSession` on the music bus. | `AudioManager.setZone`, `MusicSession.ts` |
| Ducking | **None.** | — |
| Budgets | `check:budgets` counts every shipped audio file toward the 20 MB first visit. **The 300 MB full-package ceiling isn't encoded anywhere.** | `scripts/check-budgets.mjs` |

## Decisions needed from the owner first

1. **Default sound.** Sound is muted by default today. "Unlock on the Enter gesture" can mean:
   - **(a)** create and resume the `AudioContext` on the first gesture, but stay at the visitor's volume, which is 0 by default, so nothing changes for a cold visitor who never raises it; or
   - **(b)** change the default so a cold visitor hears narration.

   This plan does (a) unless the owner chooses (b).
2. **What counts as "Enter."** Proposed: the first trusted `keydown`, `pointerdown` or `touchstart` after the welcome appears. This is the same moment that dismisses it.
3. **Expiry per cue.** Proposed:
   - arrival and control-room lines expire 2.5 s after their trigger;
   - a line triggered while the tab is hidden is dropped.

## Slice plan: small steps, each with its own test

1. **`NarrationScheduler`** (pure, no Web Audio). It holds at most one current line, and each request carries `{ id, triggeredAt, expiresAt }`.
   - A line that isn't ready by `expiresAt` is dropped as `expired`. A muted, unavailable or expired line is **not** marked heard.
   - *Unit tests:* expiry, one at a time (the newest wins and the older one is reported `interrupted`), and heard-once only after `played`.
2. **Route preload after first paint.** Once the opening is on screen and idle (`requestIdleCallback` or the first stable frame), fetch the **compressed** bytes for the visitor-route lines into an in-memory byte store. That's about 30 KB per line at 24 kbps, around 0.1 MB for the arrival and control-room set. A failed fetch is just left out.
   - The loader's `registerMemoryBuffer(id, provider)` gives each line a provider that decodes from the stored bytes on demand, so playback needs no network.
   - *Tests:*
     - unit: preload stores bytes and never decodes ahead;
     - loader: a registered provider is used instead of `fetch`.
3. **Unlock on the first gesture.** One capture-phase listener for the first trusted `keydown`, `pointerdown` or `touchstart` calls `audio.start()` and `ctx.resume()`. It doesn't change volume (decision 1a).
   - *Unit test:* with fake `AudioContext`s, `start` and `resume` happen once, inside the gesture.
4. **Bounded decoded memory.** Store compressed bytes only. Decode on play and release on end; this already works. Keep at most one decoded line plus one being prepared.
   - *Unit test:* `cachedBufferCount` ≤ 2 after 20 triggers.
5. **Ducking only for audible narration.** When a narration source actually *starts* (not for caption-only outcomes), ramp the ambience and music buses down about 6 dB over 150 ms. Ramp them back over 400 ms when it ends, is stopped or is interrupted.
   - *Unit tests:* no duck when muted, failed or expired; a duck on `played`; release on end and on interruption; nested lines don't stack.
6. **Tab switch.** On `hidden`, stop the current line (its caption stays on its own timer) and drop pending lines. Don't resume a half-spoken line on return.
   - *Unit test:* hidden mid-line → `interrupted`, with no resume.
7. **Budget accounting** (needs decision 1 only for the wording). Count narration that's fetched after first paint as **deferred** in `check:budgets`, separate from the 20 MB opening. Add the 300 MB full-package ceiling as an enforced check.
   - *Script test:* fixture builds over and under each ceiling.

## Proof: a browser test on a fresh production build, quiet Mac only

A fresh context with sound already raised in preferences. Mark the **visitor-route bytes** as preloaded (wait for the preload's ready signal).

1. **Cut the network right after Enter** (`context.setOffline(true)` in the first gesture's handler) → `arr-01` plays from the preloaded bytes, with no network request after the cut.
2. **Enter an exhibit straight away** → movement isn't delayed; the arrival line keeps playing or is interrupted by the newer line, and never more than one source plays at once.
3. **Competing triggers** (visitor menu and passport within 200 ms) → exactly one `played`, the other `interrupted` or `expired`. Nothing plays after its expiry.
4. **Tab switch mid-line** → the line stops, and it doesn't resume when the tab returns. The soundtrack resumes. The duck is released.
5. **Throughout:** decoded buffer count ≤ 2; no page errors; a caption for every line that triggered.

## Where this slice starts

The existing local production smoke `tests/narration-published/` (a fresh build, a cold visit, the published bytes, muted and missing-clip fallback) is the baseline. The new browser test extends it.
