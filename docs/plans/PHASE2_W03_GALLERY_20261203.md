# W03 gallery clock faces — 2026-12-03

## Observed issue and change

The elevated Escapement Gallery's south wall read as a large blank, dark slab from the scripted arrival plaza view. Two brass dials with independent fixed hand poses now identify it as part of the Clockwork Sundial machine. The rings, hands and hubs are scoped, instanced visual meshes placed just proud of the wall. They add no colliders or timing rules and do not alter the route or active-world manifest.

## Rendered and route evidence

- [Before arrival](../evidence/world-production-20261126/w03/02-arrival.png) and [after arrival](../evidence/phase2-w03-20261203/arrival-after.png): the same scripted spawn and 1280 × 720 camera. The before capture used software WebGL and the after used installed Chrome/ANGLE Metal; compare composition, not color or frame timing.
- Focused installed-Chrome/Metal W03 keyboard journey: 1/1 PASS (turnstile, lift, shuttle, crown gear, three latches, sunrise and safe return) in a 2.5-minute Playwright run.
- `npm run gate` PASS: typecheck, lint, 154 Vitest files / 1,474 tests, release-tool checks, validators, build, 12.58/20 MB initial bundle budget and production dist verification with zero active worlds.

W03 remains development-only; the production activation manifest is empty. This slice does not establish touch on this revision, physical-device feel, owner acceptance or a performance improvement.
