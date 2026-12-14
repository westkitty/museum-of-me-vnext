# Narration — staging, review, import and playback

Updated 2026-12-04. Work on `claude/narration-importer-20261204`.

## The pieces

| Step | Command | Writes |
|---|---|---|
| Stage verified takes | `npm run stage:narration -- …` | a new private folder outside the repo (never under iCloud Desktop/Documents) |
| Listen and decide | `npm run review:narration -- …` | a review-decisions file outside the repo |
| Import | `npm run import:narration -- …` | `src/assets/audio/narration-local/` (private preview, git-ignored) or `src/assets/audio/narration/` (published) |
| Encode for publishing | `npm run encode:narration -- …` | a new private folder of signed-off `.m4a` clips and `approvals.encoded.json` |
| Play | the museum, at its triggers | — |

No step renders or re-splits audio, and only the encoder changes it (loudness and format, after the owner's sign-off). None of them edits `docs/plans/NARRATOR_SCRIPT_250_20261201.md`.

### Approvals and review flags

- An approval names one **exact take**: script ID + sha256.
- Staging marks every verified take `"decision": "approved", "provisional": true`. That approval is for local preview only.
- Each take's review flag rides along separately and is never a decision:
  - `flagged-split`;
  - `replacement-needs-listening`;
  - none.
- A review decision overrides the base approval for the exact take only:
  - Acceptable → approved, no longer provisional.
  - Needs re-render → flagged, so the take is left out.
- A review about a different take of that ID is reported `STALE` and ignored. A replacement take therefore always needs fresh approval.
- Re-running the importer is cheap and idempotent:
  - identical files aren't copied again;
  - clip files it no longer accepts are removed.

  Applying a review decision means re-running the import with `--review`. Nothing is re-staged or re-approved.

### The museum side

- `src/audio/NarrationPlayer.ts` says lines through the existing `AudioManager`: its AudioContext, its `AudioAssetLoader` and its effects bus. Master mute, effects volume and tab suspension apply unchanged.
- The caption goes up first through `hud.announce`. If sound is muted, not yet unlocked, or the clip is missing or broken, the caption is all that shows.
- Nothing awaits narration before movement.
- Only lines in the imported manifest exist; unapproved script lines are never shown.
- Triggers wired:
  - `arr-01` when the visitor first enters from the arrival screen;
  - `ctl-07` on the first opening of the visitor menu;
  - `ctl-13` on the first opening of the passport.
- **Private preview:** `npm run dev`, then open `/?qa=1&narration=local`. Production builds never contain the preview. `verify:dist` fails on any narrator clip not in the published manifest, and on any preview code.

## Running it against the real packs

```sh
# 1. Stage (example: the 2026-12-04 run)
npm run stage:narration -- --stage ~/.museum-narration-private/stage-<date> \
  --pack ~/Downloads/Museum-of-Me-Projector-001-025.zip … --pack ~/Downloads/Museum-of-Me-Projector-101-125.zip \
  --remote <ssh target> --remote-root <narrator project root on that Mac>
# 2. Review the flagged takes (private page on 127.0.0.1)
npm run review:narration -- --approvals <stage>/approvals.provisional.json --clips <stage>/takes \
  --decisions ~/.museum-narration-private/review-decisions.json
# 3. Import into the private preview, with review decisions applied
npm run import:narration -- --approvals <stage>/approvals.provisional.json --clips <stage>/takes \
  --review ~/.museum-narration-private/review-decisions.json --out src/assets/audio/narration-local
# 4. Preview: npm run dev, open /?qa=1&narration=local
# 5. Browser smoke (quiet host only):
npx playwright test --config tests/narration-local/playwright.config.ts
```

## Publishing (done 2026-12-04)

The owner gave final sign-off for all 250 takes on 2026-12-04. Publishing is two steps.

```sh
# 1. Encode the signed-off takes (writes a new private folder; never overwrites one)
npm run encode:narration -- --approvals <stage>/approvals.json --clips <stage>/takes \
  --review ~/.museum-narration-private/review-decisions.json \
  --out ~/.museum-narration-private/encoded-<date> --signed-off-by "<who>" --signed-off-at <YYYY-MM-DD>
# 2. Import the encoded batch into the published folder
npm run import:narration -- --approvals ~/.museum-narration-private/encoded-<date>/approvals.encoded.json \
  --clips ~/.museum-narration-private/encoded-<date> --out src/assets/audio/narration --strict
```

**Dormant pocket worlds:** when importing into `src/assets/audio/narration`, the importer holds back the lines of any pocket world that isn't listed in `src/world/pocket/activeWorlds.json`. It prints a `HOLD` line for each one. A dormant world's material must not ship, so `verify:dist` would fail anyway. Today that's the 10 lines `w01-01`…`w09-03`. They stay encoded and signed off in the private batch; re-run the import after activating a world to publish its lines.

**What encoding does to each take:**
1. Converts it to mono once, then measures and encodes that same signal. Two identical stereo channels read about 3 LU louder than the same voice in one channel.
2. Applies plain gain to −18 LUFS, then a gentle sample-peak limiter at −2.5 dB. There's no dynamic processing.
3. Encodes mono AAC-LC `.m4a` at 24 kHz and 24 kbps, the same container as the museum's music, so every browser plays it.

**Checks on every encoded file:**
- loudness within ±1 LU of the target;
- true peak at or below −1 dBTP;
- length within 0.1 s of the source.

Nothing is written unless every take passes.

**The approvals:** `approvals.encoded.json` binds each `.m4a` to its own checksum and to the exact approved source take (`source.sha256`). It also records the sign-off and the checksums of the approval and review files it came from.

**Why −18 and not −16 LUFS:** the voice plan suggested −16. At −16, 141 of the 250 takes would need limiting; at −18, only 36 need about 1 dB.

**The 2026-12-04 batch:**
- 250 clips encoded (4.82 MB); 240 published (5.1 MB on disk), with the 10 dormant-world lines held back;
- loudness −18.4 to −18.1 LUFS;
- true peak −5.1 to −1.5 dBTP.

The original WAVs are archived in Google Drive, My Drive › `museum_clips`, with `SHA256SUMS.txt`.

## What each check catches

**Importer errors** (nothing is written):
- `unknown-id`
- `id-file-mismatch`
- `duplicate-id`
- `duplicate-audio`
- `bad-checksum`
- `bad-format`
- `bad-path`
- `bad-manifest`

`missing-file` is a warning: only that clip is left out.

**Staging** reports, and never guesses:
- a pack item whose number, ID or checksum disagrees with its index or the script;
- a remote take whose copy differs from its source hash, or from its own render record;
- conflicts, unsafe paths, missing QA or render records;
- absent script IDs.

**Review tool:**
- serves only listed takes;
- refuses a decision for a take whose file changed;
- requires a per-run token and a loopback Host;
- won't write decisions inside the repo.
