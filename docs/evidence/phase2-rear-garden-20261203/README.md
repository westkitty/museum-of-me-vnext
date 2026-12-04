# Rear garden landmark · 2026-12-04

Baseline: `origin/main` at `b5cafebc1707412eedb3a6042bc9c65ad72088cd`.
Candidate: `phase2/audit-fixes-20261203`, based on W03 merged main `34e1b457e638fc6edcb4c9deca044ae124e4b6ed`.

Installed Google Chrome with ANGLE Metal, 1280 × 720. The [baseline](before-main-b5cafeb.png) and [final](final-same-view.png) use the same rear path camera: position `(0, 1.5, -109.5)`, aim `(0, 2.02, -124.5)`. The [raised reveal aim](final-reveal-aim.png) shows the entire sculpture. The [reverse terrace view](final-reverse-vista.png) is an honest limitation: the nearby rear wall still dominates that direction.

At the same view, the raptor torso and feathered wings now read above the garden crowns. Draw calls stayed at 56; triangles changed from 125,975 to 126,055. No page errors were observed. A focused browser walk advanced from z=-109.5 to z=-118.95, grounded with the exterior active. TypeScript and diff checks passed in the exterior lane. These views support the local visual slice, not human or physical-device acceptance.

`tests/browser/exterior-signature-evidence.e2e.ts` now uses valid visitor camera poses for the ravine and rear-garden captures. The broad reverse vista remains a composition issue for a later observed-scope slice.
