# Narration clip importer — how to connect it

Written 2026-12-04. Status: **importer and tests only. No narration clip is wired into the museum yet**, because no clip has an explicit owner approval.

## What exists

- `scripts/import-narration.mjs` (`npm run import:narration -- …`) with its checks in `scripts/narration-import-lib.mjs`.
- `scripts/narration-import.test.mjs`: 8 tests that use synthetic sine-tone WAVs only. They run inside `npm run test:release-tools` and the gate.

The importer imports a clip **only** when an approval file marks it `"decision": "approved"`. A rendered clip, a zip, an index file or a passing machine check is never approval. `flagged`, `uncertain`, `rejected` and entries with no decision are skipped and listed. IDs and captions come from `docs/plans/NARRATOR_SCRIPT_250_20261201.md`. The importer never edits the script, guesses an ID or renders audio.

What it catches:

| Code | Meaning | Effect |
|---|---|---|
| `unknown-id` | ID is not in the narrator script | error |
| `id-file-mismatch` | file is not named for its ID (e.g. `arr-02.wav` for `arr-01`) | error |
| `duplicate-id` | the same ID appears twice | error |
| `duplicate-audio` | two approved IDs have identical audio | error |
| `bad-checksum` | file's sha256 differs from the approved sha256, or the sum is missing | error |
| `bad-format` | bytes are not WAV, OGG or M4A matching the extension | error |
| `bad-path` | file path leaves the clip folder | error |
| `bad-manifest` | approval file is not `museum-narration-approvals/1` | error |
| `missing-file` | an approved clip's file is not there | warning: that clip is left out (`--strict` makes it an error) |

Any error means **nothing is written** (exit 1).

## Step 1: the owner's approval file

Only the owner writes this. Copy each `sha256` from the clip you listened to and approved, for example from `Museum-of-Me-Projector-001-025-Index.json`.

```json
{
  "schema": "museum-narration-approvals/1",
  "approvedBy": "<owner>",
  "approvedAt": "2026-12-04",
  "clips": [
    { "id": "arr-01", "file": "arr-01.wav", "sha256": "<64 hex>", "decision": "approved" },
    { "id": "arr-02", "file": "arr-02.wav", "sha256": "<64 hex>", "decision": "flagged", "note": "pace too fast" }
  ]
}
```

## Step 2: run it

```sh
npm run import:narration -- --approvals <approvals.json> --clips <clip folder> --dry-run
npm run import:narration -- --approvals <approvals.json> --clips <clip folder> --out src/assets/audio/narration
```

The output folder gets the verified clips, named `<id>.<ext>`, plus `narration-clips.json` with id, file, sha256, bytes and caption for each.

## Step 3: wire one playback path (not done yet)

Follow `src/world/pocket/w01/w01Music.ts`, which already registers local audio:

1. For each entry in `narration-clips.json`:
   - register one `kind: 'audio'` asset in `src/assets/manifest.ts` style, with `url` from a local `import … ?url` and `processedHash` set to the sha256;
   - check `budgetKB` against `npm run check:budgets`.
2. Play through the existing `AudioManager` / `AudioAssetLoader`; there's no new player. `NARRATOR_VOICE_PLAN_20261201.md` §5 describes the `voice` bus and `playVoice`.
3. **A missing clip must never block the visitor.**
   - `narration-clips.json` only lists verified files.
   - At runtime, catch `AudioAssetLoadError` and the cancelled-load error, and show the caption alone.
   - Never await narration before movement, arrival or a world transition.
4. Add a browser smoke test, run only when the Mac passes quiet-host admission:
   - the approved clip's caption appears once;
   - removing its file still lets the visitor walk on with the caption alone.

Before wiring, check open Codex PRs and worktrees for the files you'd touch (`AudioManager.ts`, `App.ts`, `Preferences.ts`, the HUD) and stay out of any they own.
