# Private pocket-world integration: Claude lane, 2026-12-05

**Status: PARTIAL, nothing walked end-to-end in this session.** The host never met the admission rule: data volume
free space was 7.7–8.8 GiB (below 11 GiB) all session. So there was no worktree, dependency install, build, Chrome
run, test run or benchmark. Nothing below is a new runtime result.

Branch: `claude/private-worlds-integration-20261205` (local only), built from `origin/main`
`6d5584588afbde5a06764b092b291e9e5612479b` without a checkout (git plumbing). Remote verified:
`git@github.com:westkitty/museum-of-me-vnext.git`.

## What this branch contains

1. **Codex's verified W01–W06 work, `src/` and `tests/` only**, one commit per Codex commit, original author kept:
   `832bddd` → `58e4f9f`, `40d1aa8` → `1d46f42`, `300e4c1` → `77a1898`, `b383491` → `2dd2cc7`, `1c53feb` → `b3b533d`,
   `52918d3` → `702e840`.
   - `git diff 52918d3 <this branch> -- src tests` is empty.
   - The only runtime change is W01's score starting after entry, through a new optional `PocketWorldInstance.onEnter`
     hook called by `PocketWorldHost` after commit. That is a shared host change, kept in its own commit (`58e4f9f`).
   - The rest is natural-route browser tests for W01–W06.
   - **Not carried:** Codex's edits to shared state docs (`OPERATIONAL_STATE.md`, `docs/COMPLETION_MATRIX.md`), its
     evidence images, and its **uncommitted W07 test patch**. Codex's branch and checkout were only read.
2. **The reverse-order review** (`docs/evidence/phase2-claude-reverse-20261205/`, from `cfc779f`), with the W10 asset
   handoff updated for the 2026-12-05 owner direction.
3. **This folder**, including two unrun drafts:
   - [`drafts/private-museum-walkthrough.e2e.ts.draft`](drafts/private-museum-walkthrough.e2e.ts.draft): the
     end-to-end proof. It starts from normal arrival with the real title card, uses only the keyboard visitor and
     earns progression in session (W09's stamp unlocks W10 at the pier guide), then runs L01 and W08. It finishes
     with repeat entries and Back, checking for duplicate stamps, white frames, camera/input carry-over and
     persistent passport writes. Its audio assertion is a TODO to be bound to the existing `AudioManager` state on
     this branch.
   - [`drafts/w10-route-integrity.test.ts.draft`](drafts/w10-route-integrity.test.ts.draft): repro for the W10 climb
     that never lets go, and for the refused-airborne-checkpoint case. The harness mirrors the host's `isSupported`.

Public activation is unchanged: `src/world/pocket/activeWorlds.json` is `[]` on this branch, and every preview
registration stays behind `import.meta.env.DEV` (`src/main.ts`, `src/world/pocket/devPreviews.ts`).

## How the private build is wired

The private build is the **development server with `?preview=all`**. `main.ts` loads `devPreviews.ts` only in DEV;
each world registers lazily with `readiness: 'verified'` and its factory. Entrances use the existing anchors, the
registry's gates (W10: one earned stamp; L01: bonus, no stamp) and the host's return anchors. Development passports
stay in memory, so progression is per session. Production uses only `activeWorlds.json`.

## The 11 worlds

| World | Real entrance (anchor) | Status | Exact reason / next action |
|---|---|---|---|
| W10 Breath of the Weasel | Pier wind guide (4, 195), `pocket-portal:w10-pier`, after any earned W01–W09 stamp; separate roof destination `pocket-portal:w10-roof` | **Wired, not verified this session**; two suspected bugs unproven | Run the W10 draft on main source. Fix only failing cases (draft fixes in the reverse ledger). Then the walkthrough |
| L01 Lighthouse at World's End | Peninsula lighthouse lens, `lighthouse-lens-l01` | **Wired, not verified this session** | Same spent-checkpoint pattern suspected; repro by crossing a zone boundary airborne. Then the walkthrough |
| W09 Museum Between Seconds | Ruined observatory orrery, `observatory-orrery-w09` | **Wired, not verified this session** | Same spent-checkpoint pattern suspected. Time rule and copy untouched pending your decision |
| W08 World Inside a Raindrop | Rill droplet, `pocket-portal:w08` | **Wired, not verified this session** | Main route only; splash candidate `0c83b0c` not merged. Lift its journey into `routes.ts` (test-only), then the walkthrough |
| W07 Portal Slingshot Trials | Infra-wing test-lab door, `pocket-portal:w07` | **Wired; verification belongs to Codex's open slice** | Codex has an uncommitted W07 natural-route patch; not copied, not run |
| W06 Skyborne Gardens | Roof Flight Pad II console, `rooftop-flight-pad-ii-teleport` | **Wired; natural round trip verified by Codex** (`52918d3`, its evidence) | Re-run on this branch in the unified walkthrough |
| W05 Impossible Greenhouse | Roof greenhouse flower, `rooftop-greenhouse-flower-w05` | **Wired; natural round trip verified by Codex** (`1c53feb`) | as W06 |
| W04 Digital Beat World | E19 DexTilt bay (interior), `pocket-portal:w04` | **Wired; natural round trip verified by Codex** (`b383491`) | as W06 |
| W03 Clockwork Sundial | Astronomical terrace gnomon (−34, 134), `pocket-portal:w03` | **Wired; natural round trip verified by Codex** (`300e4c1`) | as W06 |
| W02 Prehistoric Fern Island | Western fern ravine anchor (−134.5, −5.1), `pocket-portal:w02` | **Wired; natural round trip verified by Codex** (`40d1aa8`) | as W06 |
| W01 Lagoon Depths | East lagoon pearl (56, 4), `pocket-portal:w01` | **Wired; natural round trip verified by Codex** (`832bddd`, with the `onEnter` score fix) | as W06 |

"Verified by Codex" means Codex's own diagnostic Chrome evidence on its branch. It was not re-run here, and none of
it is physical-device, owner or formal performance acceptance.

## Directions from the arrival pier (private build)

The pier start is about (0, 203), facing the museum.

- **W10:** turn right at once: the wind guide stands on the pier at (4, 195). It appears only after you have earned a
  stamp in this session.
- **W08:** walk north up the pier and arrival axis to about (−2, 146), on the left side of the forecourt near the
  obsidian sphere. Face the floating droplet over the rill.
- **W03:** at the pier junction (0, 184) go west (left): (−10, 183), (−24, 170), (−44, 150), then turn to the
  terrace at (−44, 134) and walk east to the gnomon at (−34, 134).
- **W02:** continue the west path past the meadow, then north-west: (−100, 70), (−133, 43), (−145, 8), and on to
  (−140, −5.1). The ravine anchor is east of you at (−134.5, −5.1).
- **W01:** at the junction go east: (10, 183), (24, 170), (44, 150), (44, 128), (42, 108), (46, 86), (46, 54),
  (47, 30), (47, 4), then east to the lagoon pearl at (56, 4).
- **W09:** take the east path to (42, 108), then the observatory approach to the ruined observatory around
  (88, 96). The orrery is in its centre; climb carefully.
- **L01:** take the east path to (44, 150), then the lighthouse approach onto the peninsula around (176, 152).
  Spiral up the gallery and face the lens.
- **W04 and W07:** walk through the obsidian sphere and the front door into the museum. W04 is the E19 DexTilt bay
  in the east wing. W07 is the test-lab door at the far end of the infra (north-east) wing hall, up the south-east
  grand stair and round the balcony.
- **W05, W06 and the W10 roof:** take the west path to the foot of the West Flank Ascent and climb the ramps to the
  roof. Find the greenhouse flower (W05), the Flight Pad II console (W06; stay west of the pad, which launches you),
  and the W10 destination beside it.

## Preview (once the host is admitted)

```sh
cd "/Users/andrew/museum of me/museum-of-me-vnext"
git worktree add "/Users/andrew/museum of me/worktrees/wt-claude-private-worlds-20261205" claude/private-worlds-integration-20261205
cd "/Users/andrew/museum of me/worktrees/wt-claude-private-worlds-20261205"
ln -s "/Users/andrew/museum of me/worktrees/wt-phase2-w07-release-20261205/node_modules" node_modules   # identical lock bb9aff6
npx vite --host 127.0.0.1 --port 4292 --strictPort
```

Open <http://127.0.0.1:4292/?preview=all>. This is the normal arrival with all eleven private previews.

## Checkpoint: exact next steps (serially, once ≥ 11 GiB free, green memory, no Codex/iCloud heavy job)

1. Create the worktree above. Gate: `npx tsc --noEmit` and `npx vitest run` on the branch, unchanged.
2. W10: copy the draft to `tests/w10-route-integrity.test.ts` and run it on unchanged source.
   - For each failing case, apply its draft fix in `createW10World.ts` in its own commit, re-run, and add the case
     permanently.
   - Drop any case that passes on main.
3. L01 and W09: write the same airborne-boundary repro against each world's own unit harness, mirroring
   `isSupported`, and repeat step 2. Do not change W09's time rule or copy.
4. Lift W08's keyboard journey into `helpers/routes.ts` (test-only), move the walkthrough draft into
   `tests/browser/`, bind its audio TODO, and run it once with `playwright.worlds.config.ts` (installed Chrome,
   ANGLE Metal).
5. Production regression: `npm run build`, `npm run verify:dist`, `npm run test:release-tools`. Confirm zero active
   worlds and no preview module in `dist`.
6. Record each result as passed, failed or not run, and checkpoint after each step.
