# Museum of Me — Graphics and Pocket-World Modernization Program

**Version:** 2.0 | **Date:** 2026-12-21 | **State:** PLANNED — implementation not authorized by this document alone

## 1. Objective and authority

Implement the twenty graphics proposals discussed in four rounds as one coherent, reversible modernization of the existing Three.js museum. Improve perceived fidelity without degrading traversal, loading, stability or accessibility. Do not replace the museum or introduce a new engine. All twenty are planning targets; individual techniques must pass their gates before production activation.

Repository: `westkitty/museum-of-me-vnext`. Continuity: `westkitty/ChatGPT_Bible_Repo/bibles/Museum_of_Me_Bible.md`. Prior inspected implementation commit: `44adc4ee216fdc3d53d8c2a9778bb249871d6dfa` (Spark finishes, Sanctuary prewarm, shader diagnostics). Reconfirm HEAD, branch, worktree and actual runtime before implementation. This is not a fresh runtime audit. The Bible's December 17 completion directions are authoritative creative constraints; subsequent source evidence indicates reward mounts but does not establish runtime acceptance. Existing 38 Spark finishes are reuse candidates, not an instruction to regenerate them.

## 2. Protected capabilities

Preserve the island's canonical night and Blood Ring, exterior/interior streaming boundary, all 35 exhibit slots, six wings, Rotunda, Sanctuary, Worldsvault, rooftop and grounds, all eleven pocket-world routes and persistent cosmetic rewards, completion finale, save compatibility, first-encounter silence and repeat-visit narration rules, reduced motion, controls, collision, text readability and existing quality settings. Do not activate dormant worlds or change progression. Do not alter canon or approved character likenesses. Do not modify unrelated systems. Preserve existing asset licenses and source provenance.

## 3. Phase 0 — baseline and admission gate

Read README, OPERATIONAL_STATE, Bible, renderer setup, material factories, asset registry, streaming scopes, quality settings and actual test scripts. Inventory each target by stable scene ID and owning scope; proposed locations below are candidates, not verified coordinates. Capture screenshots from fixed camera poses and a reproducible traversal: exterior arrival, lagoon, woodland, vestibule, Rotunda, each wing, Sanctuary, rooftop, representative pocket transitions and return. Test earned rewards individually and together in an authorized test profile. Use identical browser/device, viewport, DPR, quality, camera route and warm/cold state for comparisons. Prefer MacBook-class constrained hardware plus Big Mac-class reference when available; record actual hardware. Run at least three matched repetitions, report median and p95 frame time, long frames, draw calls, triangles, texture/geometry counts, JS heap where supported, shader compilation stalls, load/transition duration and visual screenshots. GPU memory is a proxy unless measured directly. Run repeated entry/exit cycles and a 20-minute soak. Establish baseline before changes; do not claim a pass from static inspection.

Proposed admission thresholds (adjust only with explicit approval): no more than 5% p95 or median frame-time regression per representative route, no new persistent long-frame spikes, no more than 5% cold-load/transition regression, no unbounded resource growth after repeated transitions, no broken protected journeys. Final target: at least 15% p95 improvement on the constrained reference route where feasible; not a guaranteed result. If baseline is already unstable, fix or isolate bottlenecks before adding effects. Track budgets by scope, not just whole-scene averages. Record measurement variance and repeat inconclusive results. Do not sacrifice readability to meet metrics.

## 4. Implementation sequence and work packets

Each packet must include a feature flag or equivalent reversible configuration, before/after screenshots, matched metrics, asset manifest changes, tests and a rollback note. Prefer existing lifecycle and material abstractions; names below describe proposed responsibilities, not existing APIs.

| Phase | IDs | Deliverable | Exit gate |
|---|---|---|---|
| A | 05, 15 | Performance foundation | Matched traversal, stable quality governor and streaming |
| B | 01, 02, 10, 12, 18 | Architectural fidelity | Representative interior/exterior visual pilot and no regression |
| C | 07, 09, 16, 19 | Curatorial craftsmanship | All target exhibit slots remain readable and reachable |
| D | 03, 04, 06, 11, 14, 17 | Optical spectacle | Bounded transparency, texture and shader costs |
| E | 08, 13, 20 | Living signature experiences | Lifecycle, reduced motion and all-rewards stress pass |
| F | All 20 | Integrated release candidate | Full regression, owner visual acceptance, rollback proof |

### Phase A — recover headroom

**05 — Intelligent visual density.** Inventory repeated vegetation, trim, bollards and decorative meshes. Batch/instance compatible geometry by material and spatial cell, add distance LOD and conservative frustum culling; use hysteresis and avoid global batches that defeat culling. Preserve collision and interactive IDs independently of render LOD. Pilot woodland and exterior paths. Accept only if draw calls or measured frame cost improves and silhouettes/pop-in remain acceptable.

**15 — Perceptual adaptive rendering.** Extend existing quality controls rather than inventing competing governors. Use rolling frame-time windows, hysteresis, cooldown and user override. Degrade decorative animation cadence, particles and optional optical effects before DPR; preserve text and nearby objects. Clamp DPR and never change collision or gameplay. Test sustained load, recovery, tab resume, reduced motion and oscillation. Keep a fixed-quality mode for reproducible tests.

### Phase B — architectural fidelity

**01 — Baked architectural lighting.** Pilot Rotunda and one gallery with baked AO/lightmaps or vertex lighting, depending on UV and pipeline support. Use secondary UVs only where needed; maintain color-space correctness. Replace redundant dynamic lighting only after visual equivalence; keep necessary interactive lights. Verify seams, exposure, night exterior and completion illumination. No global real-time GI or shadow expansion.

**02 — Material fidelity.** Audit and reuse the 38 Spark finishes. Standardize shared PBR material families, correct sRGB/linear inputs, roughness and metalness, and selective normal maps. Compress textures where supported with fallback, mipmaps and bounded anisotropy. Pilot marble, bronze, glass and timber; avoid unique material per object. Check texture memory, shader variants and disposal.

**10 — Cinematic color direction.** Establish palette and exposure references for Rotunda ivory/gold, Starsilk obsidian/crimson, Sanctuary amber/timber and canonical midnight exterior. Tune existing tone mapping and material/light values first. Avoid global postprocessing unless measured necessary. Validate readable labels, highlight detail and transitions; do not change global time.

**12 — Sculptural silhouette refinement.** Audit Wings of Dawn, Ancient Tree, fountains, observatory and ornamental models; replace only demonstrably weak assets. Optimize geometry around silhouettes, preserve pivots, scale, bounds, collision proxies and animation contracts. Compare fixed-distance screenshots and triangle counts. Require approved references for recurring characters; no redesign by implication.

**18 — Architectural surface blending.** Add baked masks or vertex colors for patina, moss, damp stone and path wear. Prefer packed masks and shared trim textures to layered per-pixel blending. Pilot lagoon edge and greenhouse foundations. Check UV seams, tiling, contrast and material count.

### Phase C — curatorial craftsmanship

**07 — Signature exhibit presentation.** Define reusable plinth, case, frame and backdrop kits with restrained emissive accents. Audit all 35 slots and choose variants per exhibit; preserve exhibit identity, interactions, clearance and narration triggers. Pilot three contrasting exhibits before rollout. No new mandatory collection slots.

**09 — Miniature-detail illusion.** Add trim sheets, engraved plaques, floor inlays and shallow baked relief to existing surfaces. Avoid coplanar z-fighting and excessive decals. Share atlases; use geometry only for visible silhouettes. Validate at normal visitor distances, not just close-up renders.

**16 — Typography and wayfinding.** Create a coherent type hierarchy and shared SDF/MSDF atlas with required glyph coverage, readable sizes and contrast. Use existing labels and authoritative names; verify directions against actual navigation. Keep accessible text equivalents and avoid unnecessary per-label draw calls. Test mobile and constrained DPR.

**19 — Cinematic architectural framing.** Map actual visitor sightlines and compose reveals through existing openings, stairs and corridors. First adjust lighting, exhibit orientation and decorative framing; structural changes require separate spatial review. If using occluders, verify actual culling benefit rather than assuming it. Test clearance, portals, sightlines and every affected route.

### Phase D — optical spectacle

**03 — Atmospheric depth.** Tune existing fog, distant silhouettes and sky gradients by zone; keep near text and landmarks readable. Preserve night and Blood Ring. Avoid volumetric ray marching. Verify exterior-to-interior transitions and visibility.

**04 — Simulated reflections.** Use prefiltered static environment maps for selected bronze, glass, water and polished stone; reuse probes by zone. Avoid SSR, planar real-time mirrors and continuous cube-camera capture. Check reflection orientation, material roughness, memory and seams. Do not imply accurate reflections of moving objects.

**06 — Architectural light projection.** Use baked/projected light textures on bounded receivers for stained-glass patterns, aquatic caustics, observatory motifs and lighthouse illumination. Reuse existing reward controllers; do not duplicate light systems. Avoid z-fighting, flashing and unnecessary dynamic shadow maps. Test W08 and L01 unlocked/locked states.

**11 — Impossible depth through parallax.** Pilot one non-traversable display case or window using layered planes or perspective-correct interior mapping. Clamp viewing-angle artifacts and avoid visible edges. Keep actual pocket portals distinct and preserve collision. Extend to Starsilk vistas or Worldsvault only after visual and canon review.

**14 — Illustrated environmental panoramas.** Commission layered horizon artwork for unreachable distant scenery; use a sky dome or bounded distant cards with mipmaps. Preserve canonical night and Blood Ring geometry/appearance, avoid double horizon or incorrect parallax. Validate seams, aspect, color and memory. Do not replace reachable islands with flat art.

**17 — Pre-rendered volumetric illusions.** Use soft-gradient beam/mist meshes, bounded screen coverage, depth testing and limited overlap. Pilot Rotunda or conservatory; keep Sanctuary subtle and quiet. Test worst-case close camera, sorting, overdraw and reduced-motion static equivalent. Disable on constrained tier if necessary.

### Phase E — living signature experiences

**08 — Selective environmental animation.** Shared time uniforms and vertex deformation for foliage, banners and ribbons; update only visible/active scopes, no per-object physics. Reuse completion reward motion. Test tab resume, pause, reduced motion and stable bounds; no new collision changes.

**13 — Localized signature shaders.** Build a small reusable shader family for iridescence, celestial patterns and spectral/energy surfaces. Use bounded texture samples, no expensive ray marching, few variants, explicit fallback material and controlled prewarm. Pilot one object per family. Measure compile stalls and worst-case screen coverage; preserve canonical effects.

**20 — Baked holographic exhibits.** Use approved pre-rendered animation atlases or simplified emissive geometry for astronomical, prehistoric and pocket-world displays. Activate only near the relevant exhibit, freeze or substitute static frames at distance and reduced motion. Bound atlas memory, transparency and update cadence. Preserve narration and existing exhibit interactions; no new progression gate.

## 5. Asset production and integration policy

Inventory existing assets before commissioning. Each asset receives stable ID, target scope, reference/approval status, source/license, dimensions or triangle budget, texture channels/color space, pivot/scale where applicable, compressed runtime format, fallback and hash. Keep editable masters separate from runtime derivatives. Start with 512–1024px shared textures; 2048px only for justified hero assets. Use GLB for geometry, KTX2/Basis where supported for GPU textures, PNG for alpha masters, and existing supported formats for runtime fallbacks. These are starting budgets, not claims about existing loader support. No remote hotlinks or unapproved likenesses. Reject duplicate or unused assets; test real decode/upload and release on scope exit.

## 6. Integration and release gate

Integrate one phase at a time on a dedicated branch after authorization; keep commits bounded and flags independently reversible. Use actual repository scripts discovered in package.json and existing test suites rather than guessed commands. Run typecheck/build, relevant unit tests, browser traversal, screenshots and lifecycle tests after each phase. Test locked/unlocked rewards, all-rewards finale, reload/persistence, repeated transitions, low/high quality, reduced motion, keyboard/touch where supported, and failure/fallback paths. Verify no missing assets, console errors, duplicate controllers, shader compile regressions or leaking resources. Compare final metrics to Phase 0, not only previous phase. Owner approves visual direction before production enablement. If any feature fails, optimize or substitute a cheaper equivalent preserving intent; otherwise keep it disabled and report it as blocked, not completed. Do not deploy or activate worlds without separate authorization.

## 7. Completion register

Track IDs 01–20 independently with owner, scope, asset IDs, baseline/candidate screenshots, metric deltas, tests, commit, flag and evidence state. All twenty currently PLANNED; none newly implemented or verified by this document. Completion requires all twenty accepted implementations or explicitly owner-approved substitutions, matched runtime proof and protected-capability regression pass. Report partial completion honestly.

## 8. Next action

Authorize Phase 0 read-only baseline and asset inventory. Freeze actual scope IDs, device budgets and pilot camera poses before commissioning full asset batches. Append evidence-labeled milestones to the canonical Bible; do not rewrite history.


## Expanded implementation program — version 2

The original twenty packets above remain intact. The grand research inventory below is a planning input, not a mandate to install every resource or activate new mechanics. Every category receives a disposition: reuse existing, acquire after approval, bespoke production, reference only, defer, or reject. A category is closed only when its disposition and evidence are recorded.

### Phase G — acquisition and quarantine
Import the Gemini report into a deduplicated candidate ledger. Verify exact source, rights, browser redistribution, provenance, version, cost and technical compatibility. Compare with current asset registry and existing controllers. Quarantine originals outside runtime; record hashes, license and conversion recipes. Pilot at most three independent resource gaps per wave. Require approval for purchases, restricted terms, new dependencies and new mechanics. No unreviewed downloads or runtime imports.

### Phase H — shared world foundations
After Phase A baseline, implement or reuse scoped animation, spatial audio, environmental choreography, optical projection, interaction feedback, persistence and accessibility primitives. Prefer one shared controller with data-driven world parameters over eleven copies. Validate unload/disposal, fixed-quality mode, reduced motion, silent alternatives, save migration and rollback. Pilot one existing world before wider rollout.

### Phase I — eleven world packets
Each packet starts with current source and runtime inspection, then a visual pilot, scoped integration, matched traversal and return-to-museum test. Do not change established gameplay, progression or character identity. Proposed resource families are candidates, not confirmed gaps.

| World | Resource focus | Persistent reward | Acceptance |
|---|---|---|---|
| W01 Lagoon Depths | Marine rigs, coral, caustics, water materials | Ocean Procession | Swim/return route unchanged; bounded creature animation and transparency |
| W02 Prehistoric Fern Island | Ferns, fossils, prehistoric rigs, spectral effects | Echoes of Prehistory | Existing route and ravine access preserved; apparition lifecycle bounded |
| W03 Clockwork Sundial | Gears, mechanical animation, synchronized light | Mechanical Heartbeat | Existing timing and puzzle state unchanged; deterministic synchronization |
| W04 Digital Beat World | Reactive geometry, beat cues, shared animation | Kinetic Symphony | Timing unchanged; silent visual equivalent and reduced motion |
| W05 Impossible Greenhouse | Botanical kits, growth and bloom effects | Impossible Bloom | Walkways clear; instanced plants and bounded overdraw |
| W06 Skyborne Gardens | Floating terrain, wind, ribbons, parasols | Sky Procession | Existing traversal preserved; shared wind and bounded distant motion |
| W07 Portal Slingshot Trials | Portal frames, trajectory cues, optical illusions | Impossible Delivery System | Existing physics unchanged; museum reward cosmetic; no recursive render by default |
| W08 World Inside a Raindrop | Droplet materials, prismatic projections | Prismatic Courtyard | Readable navigation; bounded refraction and transparent coverage |
| W09 Museum Between Seconds | Observatory, orbital geometry, temporal effects | Celestial Resurrection | Existing temporal rules preserved; reversible visual state |
| W10 Breath of the Weasel | Cedar, banners, memorial, approved Dexter rig | Hero's Return | Approved Dexter identity and Sanctuary silence preserved |
| L01 Lighthouse at World's End | Maritime silhouettes, beam optics, coastal ambience | Guardian of the Horizon | Lighthouse access unchanged; beam and distant encounters budgeted |

### Phase J — coordinated finale and cumulative stress
Validate The Eleventh Wonder only after all eleven rewards pass individually. Test no rewards, each individual reward, all rewards, reload, repeat completion, interrupted transitions and reduced motion. Confirm idempotent persistence and no duplicate reward objects, audio or timers. Preserve the canonical night and Blood Ring. Stage spectacle in bounded waves; no permanent full-scene cost escalation.

### Phase K — prospective experiences and production tooling
Research categories 121–240 for reusable capabilities. New traversal, inhabitants, puzzles, exhibits, camera sequences and scientific demonstrations require separate owner approval and bounded prototypes. Prioritize optimization, accessibility and production tooling that improves existing features. Do not add new worlds or exhibit slots by implication. For every approved prototype define initial state, inputs, expected output, resource budget, failure cases and removal test.

### Phase L — final release gate
Repeat Phase 0 on the same device, browser, route, quality and warm/cold conditions. Compare median/p95 frame time, draw calls, triangles, shader stalls, loading, memory proxies and transition lifecycle. Require all protected routes and saves, accessible controls, visual acceptance, license ledger and rollback proof. Reject or disable any packet that fails. Record actual test commands from the repository, results and evidence; do not invent commands or claim runtime verification from source tests. Append Bible entries per completed packet, separating PLANNED, IMPLEMENTED and VERIFIED.

### Category routing matrix
The following is the complete 240-category inventory from the companion research prompt. Routing is proposed, and the acquisition gate applies to every row. G is mandatory before external acquisition; phase assignments identify the first likely implementation or review owner, not automatic approval.

| ID | Category | Resource families | Units | Proposed phase |
|---|---|---|---:|---|
| 001 | Architectural materials | PBR sets 12; trim sheets 6; weathering masks 8; engraving 8; floor inlays 6; stained glass 6 | 46 | B–E |
| 002 | Presentation models | plinths 6; cases 4; frames 6; fixtures 4; ornaments 8; sculptures 6 | 34 | B–E |
| 003 | Panoramas | ocean 3; celestial 3; floating islands 3; architecture 3; silhouettes 6 | 18 | B–E |
| 004 | Optical effects | parallax 8; projections 8; caustics 4; shafts 4; mist 4; reflection environments 6 | 34 | B–E |
| 005 | Living assets | foliage 12; flowers 8; banners 6; wind ornaments 4; particles 4 | 34 | B–E |
| 006 | Holograms | astronomy 4; prehistoric 4; Starsilk 4; pocket world miniatures 11; fixtures 3 | 26 | B–E |
| 007 | Identity | font atlas 1; icon atlas 1; wing identities 6; signage 6; plaques 4 | 18 | B–E |
| 008 | Environmental storytelling | instruments 6; documents 6; curatorial equipment 4; furniture 6; books 4 | 26 | B–E |
| 009 | Wildlife | birds 6; insects 4; fish 8; woodland animals 4; marine silhouettes 4 | 26 | B–E |
| 010 | Kinetic mechanisms | gears 4; pendulums 3; sculpture components 5; astronomy 4; optics 4 | 20 | B–E |
| 011 | Coastal geology | coastal rocks 6; geological formations 6; foam 4; underwater terrain 4; tidepools 4 | 24 | B–E |
| 012 | Environmental audio | ocean 4; woodland 4; interiors 4; water 4; mechanical 6; interaction 6; footsteps 4 | 32 | B–E |
| 013 | Exhibit interfaces | diagrams 4; UI kits 4; illustrations 4; icons 3; maps 3 | 18 | B–E |
| 014 | Institutional collections | sculpture 4; natural history 4; astronomy 4; art 4; scientific artifacts 4 | 20 | B–E |
| 015 | Exterior infrastructure | railway 6; boats 4; docks 4; furniture 4; lighting 6 | 24 | B–E |
| 016 | Architectural ornament | capitals, cornices, reliefs, grilles, moldings | 30 | B–E |
| 017 | Interior furnishings | benches, cabinets, reading furniture, tables, decoration | 30 | B–E |
| 018 | Architectural lighting | chandeliers, sconces, pendants, spotlights, recessed lights | 24 | B–E |
| 019 | Botanical diversity | tropical, temperate, prehistoric, aquatic, flowering plants | 36 | B–E |
| 020 | Terrain | cliffs, terrain modules, mountains, paths, ground cover | 30 | B–E |
| 021 | Water effects | waterfalls, ripples, fountains, foam, splashes, normals | 24 | B–E |
| 022 | Atmosphere | clouds, fog, particles, gradients, weather | 24 | B–E |
| 023 | Celestial environments | planets, nebulae, stars, galaxies, sky layers | 24 | B–E |
| 024 | Scientific visualization | molecules, mathematical surfaces, anatomy, physics, diagrams | 30 | B–E |
| 025 | Antiquities | pottery, tools, inscriptions, fragments, ceremonial objects | 30 | B–E |
| 026 | Geological specimens | crystals, minerals, meteorites, unusual specimens, cross sections | 24 | B–E |
| 027 | Paleontology | fossils, skeletons, marine life, flora, footprints | 30 | B–E |
| 028 | Character animation | locomotion, idle, gestures, seated, interaction | 24 | B–E |
| 029 | Environmental animation | mechanical, vegetation, fabric, water, decorative loops | 20 | B–E |
| 030 | Interaction feedback | activation, discovery, completion, selection, transition | 20 | B–E |
| 031 | Fine art | paintings, prints, sculpture, drawings, decorative art | 32 | B–E |
| 032 | Historical photography | architecture, landscape, science, archives | 24 | B–E |
| 033 | Cartography | historical, topographic, celestial, navigation maps | 24 | B–E |
| 034 | Rare manuscripts | illuminated, scientific, historical, typography | 24 | B–E |
| 035 | Mathematical art | fractals, sculptures, tessellations, surfaces | 24 | B–E |
| 036 | Optical exhibits | prisms, lenses, mirrors, illusions | 24 | B–E |
| 037 | Underwater worlds | coral, vegetation, structures, terrain | 32 | B–E |
| 038 | Prehistoric worlds | animals, terrain, vegetation, props | 32 | B–E |
| 039 | Clockwork worlds | gears, structures, clock parts, mechanisms | 32 | B–E |
| 040 | Musical worlds | instruments, reactive visuals, sculptures, props | 24 | B–E |
| 041 | Impossible gardens | plants, flowers, structures, fantasy vegetation | 32 | B–E |
| 042 | Skyborne worlds | floating terrain, structures, clouds, wind props | 32 | B–E |
| 043 | Spatial illusion worlds | portals, architecture, perspective, puzzles | 24 | B–E |
| 044 | Microscopic worlds | droplets, organisms, cells, molecules | 24 | B–E |
| 045 | Temporal worlds | timepieces, effects, celestial mechanisms, transitions | 24 | B–E |
| 046 | Wilderness worlds | forest, mountains, landmarks, props | 32 | B–E |
| 047 | Cinematic audio | transitions, revelations, textures, accents | 24 | B–E |
| 048 | Wildlife recordings | birds, marine, insects, woodland | 24 | B–E |
| 049 | Acoustic environments | stone, outdoors, galleries, caverns | 24 | B–E |
| 050 | Musical construction | samples, percussion, orchestral textures, stems | 32 | B–E |
| 051 | Interface design | buttons, panels, navigation, displays | 24 | B–E |
| 052 | Accessibility | icons, patterns, captions, low stimulation | 24 | B–E |
| 053 | Educational interaction | diagrams, demonstrations, models, animations | 24 | B–E |
| 054 | Collectibles | medallions, presentation, fixtures, effects | 32 | B–E |
| 055 | Advanced shaders | materials, optics, environment, stylization | 32 | B–E |
| 056 | Procedural generation | architecture, plants, terrain, ornament | 24 | B–E |
| 057 | Asset optimization | geometry, textures, animation, compression | 24 | B–E |
| 058 | World streaming | loading, visibility, lifecycle, indexing | 24 | B–E |
| 059 | Diagnostics | performance, visual regression, accessibility, validators | 24 | B–E |
| 060 | Production archival | catalogs, provenance, conversion, archives | 24 | B–E |
| 061 | W01 Lagoon Depths — Marine megafauna | whales, manta rays, turtles, swimming | 30 | I |
| 062 | W01 Lagoon Depths — Underwater architecture | arches, ruins, monuments, grottoes | 30 | I |
| 063 | W01 Lagoon Depths — Bioluminescence | coral, plankton, plants, emissive textures | 30 | I |
| 064 | W01 Lagoon Depths — Aquatic traversal | swimming, currents, buoyancy, navigation | 30 | I |
| 065 | W01 Lagoon Depths — Ocean spectacle | water creatures, choreography, caustics, bubbles | 30 | I |
| 066 | W02 Prehistoric Fern Island — Terrestrial fauna | herbivores, theropods, small animals, locomotion | 30 | I |
| 067 | W02 Prehistoric Fern Island — Ancient ecology | ferns, cycads, horsetails, conifers | 30 | I |
| 068 | W02 Prehistoric Fern Island — Primeval landscapes | volcanic rocks, rivers, cliffs, mud | 30 | I |
| 069 | W02 Prehistoric Fern Island — Fossil discovery | beds, excavation, footprints, displays | 30 | I |
| 070 | W02 Prehistoric Fern Island — Apparitions | spectral creatures, silhouettes, mist, echoes | 30 | I |
| 071 | W03 Clockwork Sundial — Precision clockwork | gears, escapements, springs, ratchets | 30 | I |
| 072 | W03 Clockwork Sundial — Mechanical architecture | platforms, towers, housings, bridges | 30 | I |
| 073 | W03 Clockwork Sundial — Timekeeping | sundials, astrolabes, clocks, orreries | 30 | I |
| 074 | W03 Clockwork Sundial — Mechanical puzzles | interlocks, switches, alignment, rotation | 30 | I |
| 075 | W03 Clockwork Sundial — Synchronization | ticking, lights, kinetics, rhythm | 30 | I |
| 076 | W04 Digital Beat World — Musical geometry | sculptures, instruments, luminous structures | 30 | I |
| 077 | W04 Digital Beat World — Rhythm interaction | beat detection, timing, triggers, sequencers | 30 | I |
| 078 | W04 Digital Beat World — Audio visualization | spectrum, waveforms, reactive materials | 30 | I |
| 079 | W04 Digital Beat World — Digital environments | platforms, neon architecture, terrain | 30 | I |
| 080 | W04 Digital Beat World — Musical feedback | pulses, transitions, silent equivalents | 30 | I |
| 081 | W05 Impossible Greenhouse — Extraordinary botany | flowers, carnivorous plants, leaves, orchids | 30 | I |
| 082 | W05 Impossible Greenhouse — Growth | animations, flowering, vines | 30 | I |
| 083 | W05 Impossible Greenhouse — Greenhouse architecture | glass, planters, trellises, walkways | 30 | I |
| 084 | W05 Impossible Greenhouse — Botanical interaction | pollination, responses, seeds, triggers | 30 | I |
| 085 | W05 Impossible Greenhouse — Bloom effects | mass flowering, petals, walls, transformations | 30 | I |
| 086 | W06 Skyborne Gardens — Floating islands | terrain, undersides, platforms | 30 | I |
| 087 | W06 Skyborne Gardens — Aerial ecology | hanging gardens, vines, wind plants | 30 | I |
| 088 | W06 Skyborne Gardens — Wind simulation | fields, gusts, cloth | 30 | I |
| 089 | W06 Skyborne Gardens — Sky traversal | gliding, navigation, indicators | 30 | I |
| 090 | W06 Skyborne Gardens — Sky procession | parasols, ornaments, ribbons, synchronization | 30 | I |
| 091 | W07 Portal Slingshot Trials — Portal architecture | rings, gateways, frames, apertures | 30 | I |
| 092 | W07 Portal Slingshot Trials — Trajectory visualization | arcs, targets, paths | 30 | I |
| 093 | W07 Portal Slingshot Trials — Physics puzzles | launchers, objects, switches, receivers | 30 | I |
| 094 | W07 Portal Slingshot Trials — Spatial illusions | recursive vistas, perspective, optical portals | 30 | I |
| 095 | W07 Portal Slingshot Trials — Delivery | payloads, transfers, linked demonstrations | 30 | I |
| 096 | W08 World Inside a Raindrop — Microscopic environments | cells, miniature surfaces, terrain | 30 | I |
| 097 | W08 World Inside a Raindrop — Droplet construction | drops, spheres, liquid materials | 30 | I |
| 098 | W08 World Inside a Raindrop — Refraction | prismatic shaders, dispersion, approximations | 30 | I |
| 099 | W08 World Inside a Raindrop — Surface tension | movement, deformation, merging | 30 | I |
| 100 | W08 World Inside a Raindrop — Courtyard | rainbows, dew, spectral caustics | 30 | I |
| 101 | W09 Museum Between Seconds — Suspended time | frozen motion, debris, silhouettes | 30 | I |
| 102 | W09 Museum Between Seconds — Temporal interaction | states, reversibility, transitions | 30 | I |
| 103 | W09 Museum Between Seconds — Astronomical ruins | observatories, broken instruments, devices | 30 | I |
| 104 | W09 Museum Between Seconds — Celestial reconstruction | orreries, constellations, orbits | 30 | I |
| 105 | W09 Museum Between Seconds — Resurrection | rings, meteors, illumination | 30 | I |
| 106 | W10 Breath of the Weasel — Wilderness architecture | shelters, landmarks, structures | 30 | I |
| 107 | W10 Breath of the Weasel — Heroic landscapes | paths, summits, forests | 30 | I |
| 108 | W10 Breath of the Weasel — Companion animation | quadruped rigs, idle, breathing, locomotion | 30 | I |
| 109 | W10 Breath of the Weasel — Ceremonial wind | cedars, green gold banners, vegetation | 30 | I |
| 110 | W10 Breath of the Weasel — Return | memorial stones, ceremonial architecture, effects | 30 | I |
| 111 | L01 Lighthouse at World's End — Lighthouse architecture | towers, lantern rooms, coastal structures, furniture | 10 | I |
| 112 | L01 Lighthouse at World's End — Maritime navigation | buoys, signals, instruments, charts | 10 | I |
| 113 | L01 Lighthouse at World's End — Offshore encounters | ships, marine silhouettes, diving | 10 | I |
| 114 | L01 Lighthouse at World's End — Ocean atmosphere | mist, waves, weather, sound | 10 | I |
| 115 | L01 Lighthouse at World's End — Guardian | beams, optics, facade lighting | 10 | I |
| 116 | World entrances | thresholds, transitions, entry animation, reveals | 10 | H |
| 117 | World completion | effects, collectibles, return transitions | 10 | H |
| 118 | Environmental persistence | state, reversible transformations, restoration | 10 | H |
| 119 | World accessibility | reduced motion, alternative controls, feedback | 10 | H |
| 120 | Cross-world optimization | atlases, animation reuse, disposal, streaming | 10 | H |
| 121 | Modular caves | entrances, chambers, tunnels, formations | 30 | K |
| 122 | Crystal environments | geodes, clusters, caves, refraction | 30 | K |
| 123 | Underground waterways | rivers, pools, waterfalls, wet stone | 30 | K |
| 124 | Volcanic environments | basalt, lava textures, vents, ash | 30 | K |
| 125 | Desert environments | dunes, arches, erosion, vegetation | 30 | K |
| 126 | Frozen environments | ice, snow, frozen falls, frost | 30 | K |
| 127 | Cavern ecosystems | fungi, moss, plants, bioluminescence | 30 | K |
| 128 | Monumental architecture | halls, columns, stairs, entrances | 30 | K |
| 129 | Ruined environments | walls, arches, overgrowth, rubble | 30 | K |
| 130 | Impossible architecture | non-Euclidean references, optical stairs, rooms, tricks | 30 | K |
| 131 | Moving platforms | lifts, rotating, rail, floating platforms | 30 | K |
| 132 | Vertical traversal | climbing, ladders, elevators, ascent | 30 | K |
| 133 | Aerial movement | gliding, soaring, wind, feedback | 30 | K |
| 134 | Aquatic movement | swimming, diving, surfacing, currents | 30 | K |
| 135 | Momentum mechanics | launching, acceleration, trajectories, landing | 30 | K |
| 136 | Rideable vehicles | boats, rail carts, aerial vehicles, carriers | 30 | K |
| 137 | Moving pathways | conveyors, escalators, bridges, paths | 30 | K |
| 138 | Spatial navigation | compasses, guidance, landmarks, routes | 30 | K |
| 139 | Checkpoint presentation | beacons, safe zones, recovery, markers | 30 | K |
| 140 | Movement feedback | footfalls, trails, impacts, audio | 30 | K |
| 141 | Creature flocking | birds, fish, insects, groups | 30 | K |
| 142 | Ambient inhabitants | idle, wandering, resting, reactions | 30 | K |
| 143 | Wildlife interactions | approach, retreat, curiosity, feeding | 30 | K |
| 144 | Environmental schedules | cycles, timed events, behaviors, clocks | 30 | K |
| 145 | Crowd simulation | crowds, paths, gathering, dispersal | 30 | K |
| 146 | Procedural ecology | growth, animals, variation, events | 30 | K |
| 147 | Environmental choreography | synchronization, processions, formations, reveals | 30 | K |
| 148 | Reactive vegetation | touch, wind, growth, proximity | 30 | K |
| 149 | Reactive architecture | mechanisms, ornaments, lights, surfaces | 30 | K |
| 150 | Ambient events | rare sightings, surprises, discoveries, spectacles | 30 | K |
| 151 | Physics demonstrations | pendulums, momentum, gravity, conservation | 30 | K |
| 152 | Fluid demonstrations | vortices, currents, waves, visualization | 30 | K |
| 153 | Optical science | refraction, diffraction, polarization, reflection | 30 | K |
| 154 | Acoustic science | resonance, propagation, vibration, visualization | 30 | K |
| 155 | Electromagnetic visualization | fields, magnets, electricity, waves | 30 | K |
| 156 | Biological visualization | cells, organisms, anatomy, processes | 30 | K |
| 157 | Planetary science | surfaces, atmospheres, orbits, cross sections | 30 | K |
| 158 | Geological science | tectonics, erosion, minerals, timelines | 30 | K |
| 159 | Mathematical exploration | fractals, topology, symmetry, projections | 30 | K |
| 160 | Scientific instruments | microscopes, telescopes, measurement, apparatus | 30 | K |
| 161 | Object inspection | rotation, zoom, exploded views, detail | 30 | K |
| 162 | Interactive diagrams | layers, labels, animation, controls | 30 | K |
| 163 | Mechanical interaction | levers, switches, buttons, rotary controls | 30 | K |
| 164 | Environmental puzzles | alignment, sequencing, observation, reasoning | 30 | K |
| 165 | Discovery systems | hidden details, discoveries, clues, feedback | 30 | K |
| 166 | Interactive dioramas | miniatures, figures, layers, controls | 30 | K |
| 167 | Archival interaction | viewers, pages, magnification, comparison | 30 | K |
| 168 | Temporal exhibits | before-after, timelines, reconstruction, scrubbing | 30 | K |
| 169 | Responsive sculpture | motion, light, sound, visitor triggers | 30 | K |
| 170 | Exhibition presentation | framing, spotlights, labels, transitions | 30 | K |
| 171 | Environmental reveals | vistas, unfolding architecture, lights, silhouettes | 30 | K |
| 172 | Grand processions | creatures, ornaments, ceremony, synchronization | 30 | K |
| 173 | Monumental transformations | reassembly, growth, illumination, metamorphosis | 30 | K |
| 174 | Cinematic transitions | dissolves, thresholds, fades, spatial transitions | 30 | K |
| 175 | Environmental storytelling | clues, traces, progression, arrangements | 30 | K |
| 176 | Dynamic sky spectacles | meteors, clouds, distant phenomena, illumination | 30 | K |
| 177 | Silhouette storytelling | figures, shadows, apparitions, implied activity | 30 | K |
| 178 | Cinematic cameras | viewpoints, paths, framing, spectator controls | 30 | K |
| 179 | Architectural spectacle | moving structures, ceilings, facades, openings | 30 | K |
| 180 | Coordinated finale | synchronization, musical cues, staging, sequencing | 30 | K |
| 181 | Interior mapping | windows, cubemaps, parallax, depth | 30 | D/E |
| 182 | Impostor rendering | objects, vegetation, animation, structures | 30 | D/E |
| 183 | Stylized water | normals, foam, shoreline, reflections | 30 | D/E |
| 184 | Spectral materials | iridescence, holograms, emissive patterns, gradients | 30 | D/E |
| 185 | Material aging | patina, weathering, erosion, dirt | 30 | D/E |
| 186 | Surface projection | gobos, patterns, decals, caustics | 30 | D/E |
| 187 | Atmospheric approximations | fog, gradients, light cards, horizons | 30 | D/E |
| 188 | Shadow approximations | contact, baked, blob, projected | 30 | D/E |
| 189 | Procedural surface detail | noise, variation, masks, patterns | 30 | D/E |
| 190 | Advanced animation rendering | vertex textures, GPU animation, shared rigs, atlases | 30 | D/E |
| 191 | Underwater acoustics | ambience, bubbles, calls, transitions | 30 | H/I |
| 192 | Prehistoric soundscapes | forests, textures, calls, geology | 30 | H/I |
| 193 | Clockwork soundscapes | escapements, gears, ticking, resonance | 30 | H/I |
| 194 | Musical interaction | percussion, harmony, loops, rhythm | 30 | H/I |
| 195 | Botanical soundscapes | leaves, rain, greenhouse, motion | 30 | H/I |
| 196 | Aerial soundscapes | wind, cloth, altitude, activity | 30 | H/I |
| 197 | Spatial anomaly audio | portals, direction, spatial effects, anomalies | 30 | H/I |
| 198 | Microscopic sound | liquid, impacts, crystals, ambience | 30 | H/I |
| 199 | Temporal sound | reverse, suspended textures, clocks, transitions | 30 | H/I |
| 200 | Wilderness maritime audio | forests, mountains, coast, maritime activity | 30 | H/I |
| 201 | Reference photography | architecture, materials, landscapes, objects | 20 | G/K |
| 202 | Concept art | environments, architecture, optics, exhibitions | 20 | G/K |
| 203 | Historical design | ornament, typography, furniture, plans | 20 | G/K |
| 204 | Botanical references | morphology, flowers, trees, illustrations | 20 | G/K |
| 205 | Zoological references | anatomy, locomotion, species, behavior | 20 | G/K |
| 206 | Scientific references | astronomy, geology, physics, biology | 20 | G/K |
| 207 | Texture production | brushes, masks, patterns, generators | 20 | G/K |
| 208 | Animation production | motion, curves, retargeting, rigging | 20 | G/K |
| 209 | Cinematic production | storyboards, framing, lighting, transitions | 20 | G/K |
| 210 | Museum design | planning, wayfinding, displays, visitor experience | 20 | G/K |
| 211 | Resource lifecycle | disposal, pooling, ownership, memory | 20 | A/H |
| 212 | Geometry optimization | simplification, merging, compression, LOD | 20 | A/H |
| 213 | Texture optimization | compression, atlases, mipmaps, validation | 20 | A/H |
| 214 | Animation optimization | compression, throttling, shared rigs, GPU | 20 | A/H |
| 215 | Visibility optimization | frustum, occlusion, partitioning, distance | 20 | A/H |
| 216 | Loading optimization | prefetch, progressive loading, priority, cache | 20 | A/H |
| 217 | Shader optimization | reuse, precompile, variants, profiling | 20 | A/H |
| 218 | Audio optimization | pooling, streaming, compression, voice budgets | 20 | A/H |
| 219 | Adaptive quality | resolution, tiers, frame budgets, device detection | 20 | A/H |
| 220 | Runtime resilience | context recovery, degradation, loading recovery, fallbacks | 20 | A/H |
| 221 | Reduced motion | static alternatives, controls, simplified effects, transitions | 20 | H/K |
| 222 | Low stimulation | palettes, lighting, transparency, quiet feedback | 20 | H/K |
| 223 | Accessible navigation | keyboard, controller, guidance, orientation | 20 | H/K |
| 224 | Accessible exhibits | captions, typography, descriptions, diagrams | 20 | H/K |
| 225 | Audio accessibility | visual cues, captions, volume, silent alternatives | 20 | H/K |
| 226 | Visual accessibility | contrast, scaling, color-independent cues, labels | 20 | H/K |
| 227 | Interaction accessibility | remapping, inputs, timing, controls | 20 | H/K |
| 228 | Visitor assistance | guidance, help, routes, explanations | 20 | H/K |
| 229 | Visitor preferences | persistence, customization, controls, presets | 20 | H/K |
| 230 | Accessibility validation | keyboard, contrast, motion, interaction | 20 | H/K |
| 231 | Asset discovery | search, indexes, catalogs, APIs | 20 | G/K |
| 232 | Licensing intelligence | databases, attribution, metadata, provenance | 20 | G/K |
| 233 | Asset inspection | GLB, geometry, textures, animation | 20 | G/K |
| 234 | Asset conversion | formats, textures, animation, batch | 20 | G/K |
| 235 | Visual QA | renders, comparison, analysis, regression | 20 | G/K |
| 236 | Spatial QA | collision, bounds, clearance, navigation | 20 | G/K |
| 237 | Performance QA | frame time, memory, GPU, benchmarks | 20 | G/K |
| 238 | World authoring | editors, placement, schemas, procedural tools | 20 | G/K |
| 239 | Resource preservation | archives, checksums, manifests, versions | 20 | G/K |
| 240 | Production orchestration | batch, dependencies, workflows, reproducibility | 20 | G/K |

**Inventory check:** 240 unique sequential categories; 6,400 provisional units. No acquisition or implementation is represented by this count.

## Companion research contract

# Museum of Me — Grand Resource Research Prompt

## Mission for Gemini Deep Research
Research premade resources for https://github.com/westkitty/museum-of-me-vnext, a performance-constrained Three.js browser museum. Research only: no purchases, authenticated downloads, installation, integration, publication, or repository modification. Preserve existing architecture, 35 exhibit slots (verify current count), canonical night, Blood Ring, Worldsvault, Dexter Sanctuary, original music, narration, protected silence, character identity, progression, accessibility and saves. Inspect current repository if accessible; distinguish planned, implemented and runtime verified. Do not invent missing evidence.

Find 1,500 distinct relevant candidates, 300 high-confidence candidates, 200 collections, 100 cross-world opportunities and 100 technical resources as aspirational targets, never quotas. Prefer collection-first acquisition and shared systems. A resource unit is a provisional coverage target, not a download or approved feature. Deduplicate candidates and coverage. Use stable category IDs 001–240 and candidate IDs MOM-00001 onward. Preserve A–O aliases for 001–015.

## Worlds and accepted persistent transformations
- W01 Lagoon Depths: Ocean Procession
- W02 Prehistoric Fern Island: Echoes of Prehistory
- W03 Clockwork Sundial: Mechanical Heartbeat
- W04 Digital Beat World: Kinetic Symphony
- W05 Impossible Greenhouse: Impossible Bloom
- W06 Skyborne Gardens: Sky Procession
- W07 Portal Slingshot Trials: Impossible Delivery System
- W08 World Inside a Raindrop: Prismatic Courtyard
- W09 Museum Between Seconds: Celestial Resurrection
- W10 Breath of the Weasel: Hero's Return
- L01 Lighthouse at World's End: Guardian of the Horizon

Include The Eleventh Wonder coordinated finale. W07 museum reward is cosmetic. Preserve Dexter identity; generic dogs are not substitutes. Do not authorize new mechanics.

## Twenty graphics upgrades
Baked lighting; material fidelity; atmospheric depth; simulated reflections; intelligent density; projected light; exhibit presentation; environmental animation; miniature detail; tonal direction; parallax depth; sculptural silhouettes; localized shaders; panoramas; adaptive rendering; typography and wayfinding; baked volumetric illusions; surface blending; architectural framing; baked holograms.

## Sources and evidence
Search Poly Haven, ambientCG, OpenGameArt, Kenney, Quaternius, KayKit, Poly Pizza, Sketchfab, BlenderKit, CGTrader, TurboSquid, Fab, Unity Asset Store, itch.io, GitHub, Google Fonts, Fontsource, Three.js examples, Freesound, Sonniss, Smithsonian Open Access and 3D, Met, Rijksmuseum, Europeana, Library of Congress, BHL, NASA, ESA, NOAA, USGS, GBIF, Morphosource, Wikimedia and university archives. Visit exact asset pages, verify creator, availability, preview, download URL, date, exact license and terms. Distinguish image-only and viewer-only resources from downloadable models. Free is not licensed. Record commercial use, modification, attribution, redistribution, browser-extractable delivery, engine restrictions, price, and recording versus composition rights. Classify CLEAR, CONDITIONAL, REVIEW REQUIRED, INCOMPATIBLE, UNKNOWN. Never fabricate links or infer permissions. Use UNKNOWN for missing facts.

For each candidate record formats, texture dimensions, triangles, vertices, meshes, materials, rig, animations, file size, memory, transparency, instancing, LOD, conversion, compression, browser compatibility, integration cost and overlap. Audio: loop suitability, duration, format, sample rate, channels, size. Code: exact repository/docs, version, maintenance, license, dependencies, bundle size, runtime overhead, security, network, telemetry, native binaries, existing equivalents and reversibility. Prefer local and existing systems. Evaluate cumulative GPU/CPU memory, draw calls, shader variants, overdraw, animation, audio, loading and lifecycle. Do not claim measured performance without measurements. Prefer GLB, KTX2/Basis, Meshopt, MSDF, baked lighting and shared atlases; avoid indiscriminate real-time shadows, SSR, volumetrics and expensive recursion. Compare matched device/resolution/quality median and p95 frame time before any future integration.

Score visual assets out of 100: visual 25, performance 25, license 20, technical 15, reuse 10, acquisition 5. 90+ prime, 80–89 strong, 65–79 conditional, 50–64 low, below 50 reject. License gate overrides score. Adapt technical scoring to functional suitability rather than geometry. Priorities P0 performance/production multiplier, P1 immediate museum value, P2 established world/reward support, P3 future opportunity, P4 reference only. Separate discovered, source verified, license reviewed, technically reviewed, downloadable, acquired, optimized, integrated, runtime verified. No later state without evidence.

## Complete wishlist
Each row is a category with concrete resource families and a total allocation. Where family counts are absent distribute the category target among its families as appropriate without changing its total. Overlapping themes are separate research purposes, not permission to double-count a candidate.

| ID | Category | Families | Units |
|---|---|---|---:|
| 001 | Architectural materials | PBR sets 12; trim sheets 6; weathering masks 8; engraving 8; floor inlays 6; stained glass 6 | 46 |
| 002 | Presentation models | plinths 6; cases 4; frames 6; fixtures 4; ornaments 8; sculptures 6 | 34 |
| 003 | Panoramas | ocean 3; celestial 3; floating islands 3; architecture 3; silhouettes 6 | 18 |
| 004 | Optical effects | parallax 8; projections 8; caustics 4; shafts 4; mist 4; reflection environments 6 | 34 |
| 005 | Living assets | foliage 12; flowers 8; banners 6; wind ornaments 4; particles 4 | 34 |
| 006 | Holograms | astronomy 4; prehistoric 4; Starsilk 4; pocket world miniatures 11; fixtures 3 | 26 |
| 007 | Identity | font atlas 1; icon atlas 1; wing identities 6; signage 6; plaques 4 | 18 |
| 008 | Environmental storytelling | instruments 6; documents 6; curatorial equipment 4; furniture 6; books 4 | 26 |
| 009 | Wildlife | birds 6; insects 4; fish 8; woodland animals 4; marine silhouettes 4 | 26 |
| 010 | Kinetic mechanisms | gears 4; pendulums 3; sculpture components 5; astronomy 4; optics 4 | 20 |
| 011 | Coastal geology | coastal rocks 6; geological formations 6; foam 4; underwater terrain 4; tidepools 4 | 24 |
| 012 | Environmental audio | ocean 4; woodland 4; interiors 4; water 4; mechanical 6; interaction 6; footsteps 4 | 32 |
| 013 | Exhibit interfaces | diagrams 4; UI kits 4; illustrations 4; icons 3; maps 3 | 18 |
| 014 | Institutional collections | sculpture 4; natural history 4; astronomy 4; art 4; scientific artifacts 4 | 20 |
| 015 | Exterior infrastructure | railway 6; boats 4; docks 4; furniture 4; lighting 6 | 24 |
| 016 | Architectural ornament | capitals, cornices, reliefs, grilles, moldings | 30 |
| 017 | Interior furnishings | benches, cabinets, reading furniture, tables, decoration | 30 |
| 018 | Architectural lighting | chandeliers, sconces, pendants, spotlights, recessed lights | 24 |
| 019 | Botanical diversity | tropical, temperate, prehistoric, aquatic, flowering plants | 36 |
| 020 | Terrain | cliffs, terrain modules, mountains, paths, ground cover | 30 |
| 021 | Water effects | waterfalls, ripples, fountains, foam, splashes, normals | 24 |
| 022 | Atmosphere | clouds, fog, particles, gradients, weather | 24 |
| 023 | Celestial environments | planets, nebulae, stars, galaxies, sky layers | 24 |
| 024 | Scientific visualization | molecules, mathematical surfaces, anatomy, physics, diagrams | 30 |
| 025 | Antiquities | pottery, tools, inscriptions, fragments, ceremonial objects | 30 |
| 026 | Geological specimens | crystals, minerals, meteorites, unusual specimens, cross sections | 24 |
| 027 | Paleontology | fossils, skeletons, marine life, flora, footprints | 30 |
| 028 | Character animation | locomotion, idle, gestures, seated, interaction | 24 |
| 029 | Environmental animation | mechanical, vegetation, fabric, water, decorative loops | 20 |
| 030 | Interaction feedback | activation, discovery, completion, selection, transition | 20 |
| 031 | Fine art | paintings, prints, sculpture, drawings, decorative art | 32 |
| 032 | Historical photography | architecture, landscape, science, archives | 24 |
| 033 | Cartography | historical, topographic, celestial, navigation maps | 24 |
| 034 | Rare manuscripts | illuminated, scientific, historical, typography | 24 |
| 035 | Mathematical art | fractals, sculptures, tessellations, surfaces | 24 |
| 036 | Optical exhibits | prisms, lenses, mirrors, illusions | 24 |
| 037 | Underwater worlds | coral, vegetation, structures, terrain | 32 |
| 038 | Prehistoric worlds | animals, terrain, vegetation, props | 32 |
| 039 | Clockwork worlds | gears, structures, clock parts, mechanisms | 32 |
| 040 | Musical worlds | instruments, reactive visuals, sculptures, props | 24 |
| 041 | Impossible gardens | plants, flowers, structures, fantasy vegetation | 32 |
| 042 | Skyborne worlds | floating terrain, structures, clouds, wind props | 32 |
| 043 | Spatial illusion worlds | portals, architecture, perspective, puzzles | 24 |
| 044 | Microscopic worlds | droplets, organisms, cells, molecules | 24 |
| 045 | Temporal worlds | timepieces, effects, celestial mechanisms, transitions | 24 |
| 046 | Wilderness worlds | forest, mountains, landmarks, props | 32 |
| 047 | Cinematic audio | transitions, revelations, textures, accents | 24 |
| 048 | Wildlife recordings | birds, marine, insects, woodland | 24 |
| 049 | Acoustic environments | stone, outdoors, galleries, caverns | 24 |
| 050 | Musical construction | samples, percussion, orchestral textures, stems | 32 |
| 051 | Interface design | buttons, panels, navigation, displays | 24 |
| 052 | Accessibility | icons, patterns, captions, low stimulation | 24 |
| 053 | Educational interaction | diagrams, demonstrations, models, animations | 24 |
| 054 | Collectibles | medallions, presentation, fixtures, effects | 32 |
| 055 | Advanced shaders | materials, optics, environment, stylization | 32 |
| 056 | Procedural generation | architecture, plants, terrain, ornament | 24 |
| 057 | Asset optimization | geometry, textures, animation, compression | 24 |
| 058 | World streaming | loading, visibility, lifecycle, indexing | 24 |
| 059 | Diagnostics | performance, visual regression, accessibility, validators | 24 |
| 060 | Production archival | catalogs, provenance, conversion, archives | 24 |
| 061 | W01 Lagoon Depths — Marine megafauna | whales, manta rays, turtles, swimming | 30 |
| 062 | W01 Lagoon Depths — Underwater architecture | arches, ruins, monuments, grottoes | 30 |
| 063 | W01 Lagoon Depths — Bioluminescence | coral, plankton, plants, emissive textures | 30 |
| 064 | W01 Lagoon Depths — Aquatic traversal | swimming, currents, buoyancy, navigation | 30 |
| 065 | W01 Lagoon Depths — Ocean spectacle | water creatures, choreography, caustics, bubbles | 30 |
| 066 | W02 Prehistoric Fern Island — Terrestrial fauna | herbivores, theropods, small animals, locomotion | 30 |
| 067 | W02 Prehistoric Fern Island — Ancient ecology | ferns, cycads, horsetails, conifers | 30 |
| 068 | W02 Prehistoric Fern Island — Primeval landscapes | volcanic rocks, rivers, cliffs, mud | 30 |
| 069 | W02 Prehistoric Fern Island — Fossil discovery | beds, excavation, footprints, displays | 30 |
| 070 | W02 Prehistoric Fern Island — Apparitions | spectral creatures, silhouettes, mist, echoes | 30 |
| 071 | W03 Clockwork Sundial — Precision clockwork | gears, escapements, springs, ratchets | 30 |
| 072 | W03 Clockwork Sundial — Mechanical architecture | platforms, towers, housings, bridges | 30 |
| 073 | W03 Clockwork Sundial — Timekeeping | sundials, astrolabes, clocks, orreries | 30 |
| 074 | W03 Clockwork Sundial — Mechanical puzzles | interlocks, switches, alignment, rotation | 30 |
| 075 | W03 Clockwork Sundial — Synchronization | ticking, lights, kinetics, rhythm | 30 |
| 076 | W04 Digital Beat World — Musical geometry | sculptures, instruments, luminous structures | 30 |
| 077 | W04 Digital Beat World — Rhythm interaction | beat detection, timing, triggers, sequencers | 30 |
| 078 | W04 Digital Beat World — Audio visualization | spectrum, waveforms, reactive materials | 30 |
| 079 | W04 Digital Beat World — Digital environments | platforms, neon architecture, terrain | 30 |
| 080 | W04 Digital Beat World — Musical feedback | pulses, transitions, silent equivalents | 30 |
| 081 | W05 Impossible Greenhouse — Extraordinary botany | flowers, carnivorous plants, leaves, orchids | 30 |
| 082 | W05 Impossible Greenhouse — Growth | animations, flowering, vines | 30 |
| 083 | W05 Impossible Greenhouse — Greenhouse architecture | glass, planters, trellises, walkways | 30 |
| 084 | W05 Impossible Greenhouse — Botanical interaction | pollination, responses, seeds, triggers | 30 |
| 085 | W05 Impossible Greenhouse — Bloom effects | mass flowering, petals, walls, transformations | 30 |
| 086 | W06 Skyborne Gardens — Floating islands | terrain, undersides, platforms | 30 |
| 087 | W06 Skyborne Gardens — Aerial ecology | hanging gardens, vines, wind plants | 30 |
| 088 | W06 Skyborne Gardens — Wind simulation | fields, gusts, cloth | 30 |
| 089 | W06 Skyborne Gardens — Sky traversal | gliding, navigation, indicators | 30 |
| 090 | W06 Skyborne Gardens — Sky procession | parasols, ornaments, ribbons, synchronization | 30 |
| 091 | W07 Portal Slingshot Trials — Portal architecture | rings, gateways, frames, apertures | 30 |
| 092 | W07 Portal Slingshot Trials — Trajectory visualization | arcs, targets, paths | 30 |
| 093 | W07 Portal Slingshot Trials — Physics puzzles | launchers, objects, switches, receivers | 30 |
| 094 | W07 Portal Slingshot Trials — Spatial illusions | recursive vistas, perspective, optical portals | 30 |
| 095 | W07 Portal Slingshot Trials — Delivery | payloads, transfers, linked demonstrations | 30 |
| 096 | W08 World Inside a Raindrop — Microscopic environments | cells, miniature surfaces, terrain | 30 |
| 097 | W08 World Inside a Raindrop — Droplet construction | drops, spheres, liquid materials | 30 |
| 098 | W08 World Inside a Raindrop — Refraction | prismatic shaders, dispersion, approximations | 30 |
| 099 | W08 World Inside a Raindrop — Surface tension | movement, deformation, merging | 30 |
| 100 | W08 World Inside a Raindrop — Courtyard | rainbows, dew, spectral caustics | 30 |
| 101 | W09 Museum Between Seconds — Suspended time | frozen motion, debris, silhouettes | 30 |
| 102 | W09 Museum Between Seconds — Temporal interaction | states, reversibility, transitions | 30 |
| 103 | W09 Museum Between Seconds — Astronomical ruins | observatories, broken instruments, devices | 30 |
| 104 | W09 Museum Between Seconds — Celestial reconstruction | orreries, constellations, orbits | 30 |
| 105 | W09 Museum Between Seconds — Resurrection | rings, meteors, illumination | 30 |
| 106 | W10 Breath of the Weasel — Wilderness architecture | shelters, landmarks, structures | 30 |
| 107 | W10 Breath of the Weasel — Heroic landscapes | paths, summits, forests | 30 |
| 108 | W10 Breath of the Weasel — Companion animation | quadruped rigs, idle, breathing, locomotion | 30 |
| 109 | W10 Breath of the Weasel — Ceremonial wind | cedars, green gold banners, vegetation | 30 |
| 110 | W10 Breath of the Weasel — Return | memorial stones, ceremonial architecture, effects | 30 |
| 111 | L01 Lighthouse at World's End — Lighthouse architecture | towers, lantern rooms, coastal structures, furniture | 10 |
| 112 | L01 Lighthouse at World's End — Maritime navigation | buoys, signals, instruments, charts | 10 |
| 113 | L01 Lighthouse at World's End — Offshore encounters | ships, marine silhouettes, diving | 10 |
| 114 | L01 Lighthouse at World's End — Ocean atmosphere | mist, waves, weather, sound | 10 |
| 115 | L01 Lighthouse at World's End — Guardian | beams, optics, facade lighting | 10 |
| 116 | World entrances | thresholds, transitions, entry animation, reveals | 10 |
| 117 | World completion | effects, collectibles, return transitions | 10 |
| 118 | Environmental persistence | state, reversible transformations, restoration | 10 |
| 119 | World accessibility | reduced motion, alternative controls, feedback | 10 |
| 120 | Cross-world optimization | atlases, animation reuse, disposal, streaming | 10 |
| 121 | Modular caves | entrances, chambers, tunnels, formations | 30 |
| 122 | Crystal environments | geodes, clusters, caves, refraction | 30 |
| 123 | Underground waterways | rivers, pools, waterfalls, wet stone | 30 |
| 124 | Volcanic environments | basalt, lava textures, vents, ash | 30 |
| 125 | Desert environments | dunes, arches, erosion, vegetation | 30 |
| 126 | Frozen environments | ice, snow, frozen falls, frost | 30 |
| 127 | Cavern ecosystems | fungi, moss, plants, bioluminescence | 30 |
| 128 | Monumental architecture | halls, columns, stairs, entrances | 30 |
| 129 | Ruined environments | walls, arches, overgrowth, rubble | 30 |
| 130 | Impossible architecture | non-Euclidean references, optical stairs, rooms, tricks | 30 |
| 131 | Moving platforms | lifts, rotating, rail, floating platforms | 30 |
| 132 | Vertical traversal | climbing, ladders, elevators, ascent | 30 |
| 133 | Aerial movement | gliding, soaring, wind, feedback | 30 |
| 134 | Aquatic movement | swimming, diving, surfacing, currents | 30 |
| 135 | Momentum mechanics | launching, acceleration, trajectories, landing | 30 |
| 136 | Rideable vehicles | boats, rail carts, aerial vehicles, carriers | 30 |
| 137 | Moving pathways | conveyors, escalators, bridges, paths | 30 |
| 138 | Spatial navigation | compasses, guidance, landmarks, routes | 30 |
| 139 | Checkpoint presentation | beacons, safe zones, recovery, markers | 30 |
| 140 | Movement feedback | footfalls, trails, impacts, audio | 30 |
| 141 | Creature flocking | birds, fish, insects, groups | 30 |
| 142 | Ambient inhabitants | idle, wandering, resting, reactions | 30 |
| 143 | Wildlife interactions | approach, retreat, curiosity, feeding | 30 |
| 144 | Environmental schedules | cycles, timed events, behaviors, clocks | 30 |
| 145 | Crowd simulation | crowds, paths, gathering, dispersal | 30 |
| 146 | Procedural ecology | growth, animals, variation, events | 30 |
| 147 | Environmental choreography | synchronization, processions, formations, reveals | 30 |
| 148 | Reactive vegetation | touch, wind, growth, proximity | 30 |
| 149 | Reactive architecture | mechanisms, ornaments, lights, surfaces | 30 |
| 150 | Ambient events | rare sightings, surprises, discoveries, spectacles | 30 |
| 151 | Physics demonstrations | pendulums, momentum, gravity, conservation | 30 |
| 152 | Fluid demonstrations | vortices, currents, waves, visualization | 30 |
| 153 | Optical science | refraction, diffraction, polarization, reflection | 30 |
| 154 | Acoustic science | resonance, propagation, vibration, visualization | 30 |
| 155 | Electromagnetic visualization | fields, magnets, electricity, waves | 30 |
| 156 | Biological visualization | cells, organisms, anatomy, processes | 30 |
| 157 | Planetary science | surfaces, atmospheres, orbits, cross sections | 30 |
| 158 | Geological science | tectonics, erosion, minerals, timelines | 30 |
| 159 | Mathematical exploration | fractals, topology, symmetry, projections | 30 |
| 160 | Scientific instruments | microscopes, telescopes, measurement, apparatus | 30 |
| 161 | Object inspection | rotation, zoom, exploded views, detail | 30 |
| 162 | Interactive diagrams | layers, labels, animation, controls | 30 |
| 163 | Mechanical interaction | levers, switches, buttons, rotary controls | 30 |
| 164 | Environmental puzzles | alignment, sequencing, observation, reasoning | 30 |
| 165 | Discovery systems | hidden details, discoveries, clues, feedback | 30 |
| 166 | Interactive dioramas | miniatures, figures, layers, controls | 30 |
| 167 | Archival interaction | viewers, pages, magnification, comparison | 30 |
| 168 | Temporal exhibits | before-after, timelines, reconstruction, scrubbing | 30 |
| 169 | Responsive sculpture | motion, light, sound, visitor triggers | 30 |
| 170 | Exhibition presentation | framing, spotlights, labels, transitions | 30 |
| 171 | Environmental reveals | vistas, unfolding architecture, lights, silhouettes | 30 |
| 172 | Grand processions | creatures, ornaments, ceremony, synchronization | 30 |
| 173 | Monumental transformations | reassembly, growth, illumination, metamorphosis | 30 |
| 174 | Cinematic transitions | dissolves, thresholds, fades, spatial transitions | 30 |
| 175 | Environmental storytelling | clues, traces, progression, arrangements | 30 |
| 176 | Dynamic sky spectacles | meteors, clouds, distant phenomena, illumination | 30 |
| 177 | Silhouette storytelling | figures, shadows, apparitions, implied activity | 30 |
| 178 | Cinematic cameras | viewpoints, paths, framing, spectator controls | 30 |
| 179 | Architectural spectacle | moving structures, ceilings, facades, openings | 30 |
| 180 | Coordinated finale | synchronization, musical cues, staging, sequencing | 30 |
| 181 | Interior mapping | windows, cubemaps, parallax, depth | 30 |
| 182 | Impostor rendering | objects, vegetation, animation, structures | 30 |
| 183 | Stylized water | normals, foam, shoreline, reflections | 30 |
| 184 | Spectral materials | iridescence, holograms, emissive patterns, gradients | 30 |
| 185 | Material aging | patina, weathering, erosion, dirt | 30 |
| 186 | Surface projection | gobos, patterns, decals, caustics | 30 |
| 187 | Atmospheric approximations | fog, gradients, light cards, horizons | 30 |
| 188 | Shadow approximations | contact, baked, blob, projected | 30 |
| 189 | Procedural surface detail | noise, variation, masks, patterns | 30 |
| 190 | Advanced animation rendering | vertex textures, GPU animation, shared rigs, atlases | 30 |
| 191 | Underwater acoustics | ambience, bubbles, calls, transitions | 30 |
| 192 | Prehistoric soundscapes | forests, textures, calls, geology | 30 |
| 193 | Clockwork soundscapes | escapements, gears, ticking, resonance | 30 |
| 194 | Musical interaction | percussion, harmony, loops, rhythm | 30 |
| 195 | Botanical soundscapes | leaves, rain, greenhouse, motion | 30 |
| 196 | Aerial soundscapes | wind, cloth, altitude, activity | 30 |
| 197 | Spatial anomaly audio | portals, direction, spatial effects, anomalies | 30 |
| 198 | Microscopic sound | liquid, impacts, crystals, ambience | 30 |
| 199 | Temporal sound | reverse, suspended textures, clocks, transitions | 30 |
| 200 | Wilderness maritime audio | forests, mountains, coast, maritime activity | 30 |
| 201 | Reference photography | architecture, materials, landscapes, objects | 20 |
| 202 | Concept art | environments, architecture, optics, exhibitions | 20 |
| 203 | Historical design | ornament, typography, furniture, plans | 20 |
| 204 | Botanical references | morphology, flowers, trees, illustrations | 20 |
| 205 | Zoological references | anatomy, locomotion, species, behavior | 20 |
| 206 | Scientific references | astronomy, geology, physics, biology | 20 |
| 207 | Texture production | brushes, masks, patterns, generators | 20 |
| 208 | Animation production | motion, curves, retargeting, rigging | 20 |
| 209 | Cinematic production | storyboards, framing, lighting, transitions | 20 |
| 210 | Museum design | planning, wayfinding, displays, visitor experience | 20 |
| 211 | Resource lifecycle | disposal, pooling, ownership, memory | 20 |
| 212 | Geometry optimization | simplification, merging, compression, LOD | 20 |
| 213 | Texture optimization | compression, atlases, mipmaps, validation | 20 |
| 214 | Animation optimization | compression, throttling, shared rigs, GPU | 20 |
| 215 | Visibility optimization | frustum, occlusion, partitioning, distance | 20 |
| 216 | Loading optimization | prefetch, progressive loading, priority, cache | 20 |
| 217 | Shader optimization | reuse, precompile, variants, profiling | 20 |
| 218 | Audio optimization | pooling, streaming, compression, voice budgets | 20 |
| 219 | Adaptive quality | resolution, tiers, frame budgets, device detection | 20 |
| 220 | Runtime resilience | context recovery, degradation, loading recovery, fallbacks | 20 |
| 221 | Reduced motion | static alternatives, controls, simplified effects, transitions | 20 |
| 222 | Low stimulation | palettes, lighting, transparency, quiet feedback | 20 |
| 223 | Accessible navigation | keyboard, controller, guidance, orientation | 20 |
| 224 | Accessible exhibits | captions, typography, descriptions, diagrams | 20 |
| 225 | Audio accessibility | visual cues, captions, volume, silent alternatives | 20 |
| 226 | Visual accessibility | contrast, scaling, color-independent cues, labels | 20 |
| 227 | Interaction accessibility | remapping, inputs, timing, controls | 20 |
| 228 | Visitor assistance | guidance, help, routes, explanations | 20 |
| 229 | Visitor preferences | persistence, customization, controls, presets | 20 |
| 230 | Accessibility validation | keyboard, contrast, motion, interaction | 20 |
| 231 | Asset discovery | search, indexes, catalogs, APIs | 20 |
| 232 | Licensing intelligence | databases, attribution, metadata, provenance | 20 |
| 233 | Asset inspection | GLB, geometry, textures, animation | 20 |
| 234 | Asset conversion | formats, textures, animation, batch | 20 |
| 235 | Visual QA | renders, comparison, analysis, regression | 20 |
| 236 | Spatial QA | collision, bounds, clearance, navigation | 20 |
| 237 | Performance QA | frame time, memory, GPU, benchmarks | 20 |
| 238 | World authoring | editors, placement, schemas, procedural tools | 20 |
| 239 | Resource preservation | archives, checksums, manifests, versions | 20 |
| 240 | Production orchestration | batch, dependencies, workflows, reproducibility | 20 |

**Total: 240 categories; 6,400 units.** Arithmetic reconciliation: prior category allocations summed to 6408; category 060 adjusted by -8 units to reach the requested exact total. No category removed.

## Deliverable
Return one downloadable Markdown document `Museum_of_Me_Premade_Asset_Acquisition_Report.md` (fallback: complete Markdown text). Include executive summary, methodology, top 25 and prime shortlist, complete catalog, eleven world analyses, cross-world multipliers, persistent transformations, Eleventh Wonder, twenty-upgrade matrix, 6,400-unit coverage matrix, reusable collections, institutional collections, visual/audio/technical/accessibility catalogs, existing overlap, acquisition and runtime budgets, licensing and attribution ledger, original production avoided, bespoke requirements, rejected candidates, staged acquisition roadmap, deduplicated source index, fenced JSON catalog, continuation checkpoint, final verification. JSON fields: id, name, category, source_url, download_url, license, license_status, price, formats, score, recommendation_tier, requirements_satisfied, graphics_upgrade_ids, optimization_required, verification_status; null for unknown. Include verified and unverified candidates separately, completed and incomplete categories, remaining verification tasks, sources and research shortfalls. Do not pad or pretend completion. No acquisition or implementation.


## Revision evidence
This revision preserves the earlier plan and embeds the complete research contract. Current repository and Bible were not freshly inspected for this revision; reconfirm before execution. All new phase assignments are proposed planning decisions.
