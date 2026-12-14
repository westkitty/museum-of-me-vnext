# WorldsVault — the Source of Wonder · Phase 1 walkable graybox

**Status: IMPLEMENTED as a development-only, default-OFF graybox for owner review of scale and reveal.**
Not final art, not production, not visually approved. Branch `feat/worldsvault-graybox` (local only, uncommitted)
in worktree `~/museum of me/worktrees/wt-worldsvault-20261213`, based on `origin/main`
`6d5584588afbde5a06764b092b291e9e5612479b`.

Labels used throughout: **PLANNED**, **IMPLEMENTED**, **VERIFIED** (with the command or run that shows it),
**UNKNOWN**, **BLOCKED**.

## 1. How to walk it (owner)

```bash
cd "~/museum of me/worktrees/wt-worldsvault-20261213"
npm ci                      # only if node_modules is missing (lockfile install)
npm run dev                 # Vite dev server, prints its local URL (default http://localhost:5173)
```

Open the museum with the opt-in query, for example `http://localhost:5173/?worldsvault=1`
(add `&qa=1` to start already holding a ticket and skip the cinematic arrival).

- Enter the museum as usual, go to the **Rotunda**, and face the **north-east** ground-floor wall.
  A rock-hewn doorway stands where the blind NE face used to be. The vault builds itself in the background
  while you are in the Rotunda; until it is ready the doorway is closed by a dark veil (and a collider).
- Walk through, down the entry steps, along the long clockwise descent, through the final S-bend, onto the
  causeway and to the plinth at the centre of the platform. Walking takes about **2 min 52 s**; sprint
  (Shift) about **38 s**.
- At the plinth, look at it and press **F** (or Enter / the usual interact control) to wake the facets
  (placeholder test imagery). Press again to let them rest.
- Walk back the same way. There is no teleport, no puzzle, no collectible, no progression.

**Opt-in rules.** `?worldsvault=1` takes effect only under `import.meta.env.DEV` (`npm run dev`). Without
it, and in every production build (`npm run build`, Pages, standalone), WorldsVault does not exist: the NE face
is solid, colliders/zones/dressing are byte-identical to `origin/main` (see §6), and production builds contain
no WorldsVault chunk at all (the import is inside a static `import.meta.env.DEV` block).

## 2. What was built (IMPLEMENTED)

| Part | Where |
|---|---|
| One versioned machine-readable spatial specification | `src/world/worldsvault/worldsvault.spatial.json` (`0.1.0-graybox`) |
| Pure derivation: route, seam, frames, zones, entry cut, logical projection | `src/world/worldsvault/routeSpec.ts` |
| Collision overlay (chunked oriented ramps, walls, ceiling, causeway/platform, plinth, recovery anchors, doorway gate) | `src/world/worldsvault/vaultCollision.ts` |
| Provisional geometry + one small shader (lantern, proximity illumination, facet test imagery, fog) | `src/world/worldsvault/vaultGeometry.ts` |
| Lazy reversible context (build, gate, atomic attach, seam, recovery, illumination, activation, release, telemetry) | `src/world/worldsvault/WorldsVaultContext.ts` |
| Development opt-in | `src/world/worldsvault/optIn.ts` |
| Measured plan / elevation / spatial report generator | `scripts/worldsvault-measure.ts` → `docs/evidence/worldsvault-20261213/` |

Narrow integrations (all default-off or behaviour-neutral):

- `Museum` (`worldsVaultEntry` option): NE ground-face opening; site-ground and Rotunda-slab support
  withheld over the entry cut (masked floors); the visible site ground plane opened along the same cut;
  the NE face's base moulding, bench and archive seal skipped so the threshold is clear.
- `SupplementaryCases` (`openFaces`): with NE open, its five source cases move into two flank columns
  (3 left, 2 right) clear of the doorway. All 15 cases remain, readable and interactive.
- `EnvironmentDressing` / `PersistentEnvironment` (`worldsVaultEntry`): the one Rotunda plant, which stood
  on the NE face, moves to that face's east corner.
- `CollisionWorld`: an owned **overlay** slot (`attachOverlay`/`detachOverlay`), consulted after the
  world's own primitives; ownership changes in one assignment.
- `PlayerController.shift`: now also carries the fall safety net's last safe spot by the same offset
  (it names the same physical place across a seam). Hazard verified and fixed narrowly.
- `layout.ts`: `ZoneId` gains `'worldsvault'`; the zone exists in data but is **gated**
  (`setWorldsVaultZoneActive`) and never resolves unless the context is attached.
- `AtmosphereDirector` (near-black fog), `AudioManager` (silent bed: acoustic discovery is separate),
  `palette`, `HUD` floor label "Below the museum", `Museum.updateVisibility` (cull wings while in the vault).
- `InteriorWorld`: closes the doorway with a gate wall first, then lazily imports the context; forwards
  fixed/variable updates; releases on deactivation; disposes with the interior.
- `App.worldsVaultEnabled`, `App.worldsVault` (diagnostics).

## 3. Spatial model (VERIFIED by `tests/worldsvault.test.ts` and `scripts/worldsvault-measure.ts`)

Metres, Y up, −Z north, +X east (confirmed against `layout.ts`). All values are **adjustable prototype
candidates**, not approved dimensions.

| Quantity | Candidate | Graybox (measured) |
|---|---|---|
| Rotunda across flats | 32 m | 32 m |
| NE entry | X +11.31, Z −11.31 | face centre (11.31, 0, −11.31); doorway 5 × 4.6 m |
| Physical spiral | 420–500 m | **467.2 m** (entry steps 12 m + ramp 455.2 m) |
| Descent | 35–50 m | **42.5 m** (walkway −42.46 m at the portal) |
| Ramp grade | ≈ 1:10 | ≤ **1:10** on every ramp sample; **entry steps 0.45 (≈24°) for 12 m** — see §4 |
| Clear height / walkable width | — | ≥ 4.4 m / ≥ 4.8 m |
| Geode | ≈ 240 m across and tall | shell radius 120 m, vertical radius 124 m (240 × 248) |
| Apparent roof / platform / abyss | −40 / −160 / −280 | logical map levels −40 / −160 / −280 |
| Physical roof / platform / abyss (frame B) | — | +81.5 / −42.5 / −166.5 |
| Causeway | 8 m wide, ≈102 m free span | 8 m, **102 m** |
| Central platform | 36 m diameter | 36 m |
| Facets | 12–20, 40–80 m | **16**, spans 40.8–79.0 m, 9 above / 7 below the horizon, elevations −55° … +65°, 17.4 % of the shell |
| Walk Rotunda doorway → plinth | 2.5–3 min | **172 s** (headless controller) — browser figure in §5 |

Route (clockwise from above): NE threshold → **entry steps** → straight NE excavation (1:10) → right turn
→ three widening clockwise arcs beneath the east and south wings → inward right turn at the south-west →
short inward approach → **concealed S-bend** (two opposed 90° bends, radius 22 m) → threshold straight →
portal → causeway → platform → plinth. See `docs/evidence/worldsvault-20261213/plan.svg`,
`elevation.svg`, `spatial-measurements.json`.

**Frames and the seam.** Frame A is the interior world's own coordinates beneath the museum. Everything
after the seam is drawn and collided in frame B = frame A + (2600, 0, 0). The seam lies at the inflection
of the S-bend (s = 422.6 m); both frames draw identical tunnel geometry for 40 m either side. A plan-view
sightline test (`concealment` in the unit suite) proves that no standing point before the seam can see past
frame A's drawn overlap (so never the portal or the Geode) and none after it can see back past frame B's.
The carry is a pure translation applied in the same fixed step (position, interpolation origin, last-safe,
velocity, yaw/pitch, grounded state and input all preserved). The Geode's logical centre (where the causeway
leads in frame-A space) is (63.2, −42.5, −50.0): about 80 m north-east of the Rotunda centre, beneath the
museum's north-east quarter. The map/elevation draw it there with apparent levels.

**Protected volumes.** No existing museum wall, floor or ceiling intrudes into the tunnel clearance
(probed every 0.5 m on three lanes); the route keeps ≥ 43 m from the Dexter Sanctuary and its ramp
(spec minimum 12 m); the flight pad is untouched (route starts 10.3 m outside it); Rotunda floor support
inside the wall is never removed.

## 4. Discrepancies and owner decisions (not resolved silently)

1. **Entry steps instead of a 1:10 ramp for the first 12 m.** The NE wedge outside the Rotunda face is only
   ≈19 × 20 m, boxed in by north-wing bay E02 and the east-wing bay north of the east hall (their corner sits
   ≈34 m out on the NE axis). A 1:10 ramp is only ≈1.5 m deep there: its rock crown would rise into those
   bays and their walls would cut the tunnel (a failing test found this). The graybox uses rough-hewn steps
   (12 m run, 5.4 m drop, ≈24°, collision ramp beneath, as the grand stairs). **Alternative for the owner:**
   a second concealed seam just inside the doorway that drops the whole spiral by a fixed depth, keeping a
   true 1:10 ramp from the door. Not built.
2. **NE face content moved (opt-in only).** The five supplementary source cases and the Rotunda plant on the
   NE face had to move for the doorway. Graybox arrangement: two flank columns and the face's east corner.
   Final placement is an owner decision.
3. **Logical Geode position.** With the authored route the Geode's logical centre is 80 m NE of the Rotunda
   centre rather than directly beneath it. A different projection or route is possible; owner review.
4. **Physical vs apparent depth.** Physical platform −42.5 m; apparent platform −160 m. The non-Euclidean
   seam accounts for the difference; maps and elevations show both.
5. **Visual review pending.** No owner-marked plan/elevation or reference images were available in this
   environment. Scale, darkness, thread density, facet layout and the reveal are graybox guesses.

## 5. Verification

See `docs/evidence/worldsvault-20261213/README.md` for the full evidence record, commands and results.

## 6. Default OFF is unchanged (VERIFIED)

A default museum built from `origin/main` and from this branch produce identical collider snapshots
(SHA-256 `c539703c…cc29`, 1151 colliders), identical results for 191 642 support/wall probes over the whole
interior footprint, identical zone lookups over a 600 × 600 m grid at 9 heights, and the same 461 meshes.

## 7. Rollback

Nothing is committed. To discard the whole graybox:

```bash
git -C "~/museum of me/museum-of-me-vnext" worktree remove "~/museum of me/worktrees/wt-worldsvault-20261213"  # after review; discards its uncommitted files
git -C "~/museum of me/museum-of-me-vnext" branch -D feat/worldsvault-graybox
```

To keep the branch but turn the feature off: simply do not pass `?worldsvault=1` (it is already off by
default and in production). To remove only the integration while keeping the module, revert the listed
integration files (`git diff origin/main -- <file>` shows each change) — the WorldsVault directory is
self-contained.

## 8. Deferred (not authorised now)

Finished art and bulk assets; enormous optically recessed crystalline facets with A/B comparison against a
flat emissive fallback; curated existing creative imagery/video/approved 3D with masked, aspect-safe
compositions, low repetition and occasional coordinated cavern-wide spectacles; bounded decoder pool;
adaptive resolution; provenance; accessibility and disposal for media; acoustic discovery; final narration
explaining WorldsVault as the Source of Wonder; production activation and deployment.
