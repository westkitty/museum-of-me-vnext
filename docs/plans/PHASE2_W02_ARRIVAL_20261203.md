# W02 arrival composition — 2026-12-03

## Observed issue and change

The authored arrival arches cross the upper frame immediately after W02 entry and obscure much of the climb and distant landmark. The [baseline arrival capture](../evidence/world-production-20261126/w02/02-arrival.png) is from the existing keyboard journey. Moving the two arch spans 4–5.5 m east preserves the root passage while opening the spawn view. The collider feet move with their respective arches; route topology, spawn, fog, materials, bridge, finale and activation manifest are unchanged.

## Evidence and limits

- [After arrival capture](../evidence/phase2-w02-20261203/arrival-after.png), 1280 × 720, same scripted spawn and camera. The baseline used software WebGL; the after capture used installed Chrome with ANGLE Metal because a fresh software run stalled before W02 entry. Compare composition, not color or frame timing across backends.
- Focused installed-Chrome/Metal W02 keyboard journey: 1/1 PASS (entrance, climb, growing bridge, ascent, Elder Fern finale and safe return), 1.4-minute Playwright run. This verifies the changed feet did not prevent that keyboard route. It does not establish touch, physical-device feel or human acceptance for this revision.
- `npm run gate` PASS at the candidate source: typecheck, lint, 154 Vitest files / 1,474 tests, release-tool tests, validators, build, 12.58/20 MB initial bundle budget and production dist verification with zero active worlds.
- The preceding software-browser attempt was interrupted at the museum entrance after 3.7 minutes, before W02 entry; it provides no W02 result. Host load was 13.08 after the stalled run, so no performance inference is made.

W02 remains development-only: `src/world/pocket/activeWorlds.json` is empty. Owner/device and performance gates remain open for production activation.
