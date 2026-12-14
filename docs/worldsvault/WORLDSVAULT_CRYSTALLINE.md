# WorldsVault — Crystalline Ascendancy · Phase 2 graphical uplift

**Status: IMPLEMENTED on top of the Phase 1 graybox, committed on `feat/worldsvault-graybox` (not merged or deployed), development opt-in only.** Phase 3 extension: [`AZURE_RESONANCE.md`](AZURE_RESONANCE.md).
Same worktree (`~/museum of me/worktrees/wt-worldsvault-20261213`), branch `feat/worldsvault-graybox`,
origin `westkitty/museum-of-me-vnext`, base `origin/main` `6d55845`. Not merged or deployed. Labels: **IMPLEMENTED**, **VERIFIED** (command/run named), **UNKNOWN**, **BLOCKED**.

Evidence: [`docs/evidence/worldsvault-crystal-20261213/README.md`](../evidence/worldsvault-crystal-20261213/README.md).
Sources and licences: [`CRYSTALLINE_SOURCES.md`](CRYSTALLINE_SOURCES.md).

## 1. What changed (IMPLEMENTED)

| Part | File |
|---|---|
| Procedural crystal morphology engine: convex solids by plane clipping; quartz (irregular hex prism + six rhombohedral 51.8° terminations, r/z alternation, off-axis apex, broken tops, chips, edge bevels); fractured masses; grown colonies (dominant point, shards, rubble, lean off the parent surface) | `src/world/worldsvault/crystalForge.ts` (new) |
| Crystalline optical material system (one shared GLSL core; rock, crystal `OPTICS 0/1` (+`DISPERSION`), thread, facet, deck), analytic Geode environment, in-shader atmosphere, planar internal fractures, cellular crack networks | `src/world/worldsvault/vaultShaders.ts` (new) |
| The single WorldsVault visual profile and its low/medium/high treatments | `src/world/worldsvault/vaultLook.ts` (new) |
| Integrated geometry: geological tunnel (strata ledges, smooth→faceted normals, outcrops, druse patches, threshold palisade), branching Azure Threads, Geode shell, 34 monumental quartz, abyss spires and blocks, hanging ceiling crystals, ~240 druse colonies, facet margins, portal crown, crystalline causeway underside and platform keel, polished causeway/platform/parapets with azure inlays and 4 m studs, plinth with its quartz point | `src/world/worldsvault/vaultGeometry.ts` (rewritten; `planFacets` unchanged) |
| Profile, tier tracking, plinth key light, dev tuning (`tuneLook`), material-comparison lab (`setOpticsCandidate`) | `src/world/worldsvault/WorldsVaultContext.ts` |
| Host passes the quality tier and renderer (dev-only block) | `src/world/InteriorWorld.ts` (+2 lines) |
| Containment / morphology / seam-identity / walk-line tests | `tests/worldsvault-crystal.test.ts` (new) |
| Matched visual capture + optics comparison harness | `tests/browser/worldsvault.visual.ts` (new); `playwright.worldsvault.config.ts` (`WV_UNCAPPED`); `tests/browser/worldsvault.journey.ts` (`WV_OUT`) |

Nothing outside WorldsVault's own files changed in this phase except the two-line host addition above. No
dependency was added (Three.js stays 0.185.1). No texture, render target, light, post-processing pass, second
loop or renderer setting is created in the integrated build (the development lab's candidate B alone creates
one small PMREM, scope-owned, and triggers three.js's transmission pass while selected).

## 2. Protected (unchanged by this phase)

Spatial specification `0.1.0-graybox` (467.2 m spiral, entry steps, concealed seam, 240 × 248 m Geode,
causeway, platform, single plinth), `routeSpec.ts`, `vaultCollision.ts` (all colliders), the 16 facet anchors
(`planFacets` byte-identical; test), progressive illumination and activation logic, recovery, map/zones, the
development-only gate, production exclusion, every other museum space. Default OFF still means WorldsVault does not
exist. The visual containment tests prove that no new visual geometry enters the walkable lane, the causeway
corridor or the platform, that a floor is drawn under every step, and that every facet stays visible from the
platform.

## 3. The visual profile (`vaultLook.ts`)

One configuration drives every WorldsVault shader and generator: fog colour, haze, tunnel/cavern extinction,
abyss and ceiling extinction, WorldsVault-only exposure, environment intensity, crystal reflectivity and
sharpness, absorption, IOR, dispersion, internal glow, lantern and plinth key light, thread intensity and halo
(the localized-glow substitute for bloom), ambient, the full palette (glow, hot, violet accent, five body tints,
stone, mineral rock, deck), crystal density, distant detail, shell subdivision and the optics variants.

| Tier | Density | Distant detail | Shell | Hero optics | Field optics | RGB dispersion taps |
|---|---|---|---|---|---|---|
| low | 0.45 | 0.6 | ico 4 | 0 economical | 0 | no |
| medium | 0.8 | 0.85 | ico 5 | 1 internal | 0 | no |
| high | 1.0 | 1.0 | ico 5 | 1 internal | 1 | yes |

The same palette, monumental formations, atmosphere, threads and facets exist on every tier. The tier follows the
museum quality setting live for optics/uniforms; densities apply on the next build. **Atmosphere is applied
in-shader** to WorldsVault surfaces only: the renderer's exposure, tone mapping, fog and environment are never
modified, so nothing has to be restored when the visitor leaves (the Phase 1 `worldsvault` zone look in
`AtmosphereDirector` is unchanged).

Development tuning, in the browser console of `npm run dev` with `?worldsvault=1`:

```js
const wv = window.__museum.worldsVault;
wv.visualProfile;                                   // current values
wv.tuneLook({ threadIntensity: 0.6, cavernFogDensity: 0.009 });   // live
wv.tuneLook();                                      // clear overrides
wv.setOpticsCandidate('A' | 'B' | 'C' | 'profile'); // comparison lab
```

## 4. Launch (owner)

```bash
cd "$HOME/museum of me/worktrees/wt-worldsvault-20261213"
npm run dev            # prints the local URL (default http://localhost:5173)
# open http://localhost:5173/?worldsvault=1        (add &qa=1 to skip the arrival)
```

Walk into the Rotunda, face north-east, go through the doorway and down the descent to the plinth (F wakes the
facets). Settings → Quality changes the WorldsVault tier as well.

Re-run the evidence (local GPU, headed Chrome, dev server on port 5190):

```bash
npx vitest run tests/worldsvault.test.ts tests/worldsvault-crystal.test.ts
WV_MATCH=worldsvault.visual.ts WV_OUT=/tmp/wv WV_TIERS=medium WV_EXTRA=1 npx playwright test -c playwright.worldsvault.config.ts
WV_MATCH=worldsvault.visual.ts WV_OUT=/tmp/wv-optics WV_EXTRA=1 WV_CANDIDATES=A,B,C,profile WV_UNCAPPED=1 npx playwright test -c playwright.worldsvault.config.ts
```

## 5. Rollback (reversible)

WorldsVault Phases 1–3 were squash-merged into `main` as one commit. To remove them, revert that commit
(`git revert <squash commit>`); the feature branch `feat/worldsvault-graybox` keeps the pre-merge state. To keep
everything but switch WorldsVault off, omit `?worldsvault=1` (off by default and absent from production builds). Removing the whole feature is unchanged
from Phase 1 (`WORLDSVAULT_GRAYBOX.md` §7).
