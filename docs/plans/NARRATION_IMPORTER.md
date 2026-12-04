# Narration — staging, review, import and playback

Updated 2026-12-04. Local work on `claude/narration-importer-20261204`; not pushed.

## The pieces

| Step | Command | Writes |
|---|---|---|
| Stage verified takes | `npm run stage:narration -- …` | a new private folder outside the repo (never under iCloud Desktop/Documents) |
| Listen and decide | `npm run review:narration -- …` | a review-decisions file outside the repo |
| Import | `npm run import:narration -- …` | `src/assets/audio/narration-local/` (private preview, git-ignored) or `src/assets/audio/narration/` (published) |
| Play | the museum, at its triggers | — |

No step renders, re-splits or edits audio, and none edits `docs/plans/NARRATOR_SCRIPT_250_20261201.md`.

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

**Publishing:**
- This requires the owner's final audio sign-off. It isn't done.
- It means importing signed-off takes with `--out src/assets/audio/narration`.
- Check `npm run check:budgets` before then: 250 WAVs are about 260 MB. Encoding them, for example to mono OGG as in `NARRATOR_VOICE_PLAN_20261201.md` §4, would be a separate, owner-approved step.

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
