# E20 and E35 project identity · 2026-12-03

Baseline: `origin/main` `b5cafebc1707412eedb3a6042bc9c65ad72088cd`.
Candidate: uncommitted changes on `phase2/exhibit-identity-20261203` in the
E20 and E35 exhibit modules only.

Installed Google Chrome, headless, ANGLE Metal, 1280 × 720, device pixel ratio 1.
The `?qa=1` diagnostic loaded the real interior exhibit hosts. The camera was
placed 4.6 m in front of each host anchor at 1.7 m eye height and aimed 1.8 m
behind the anchor at 1.35 m height. The same camera and render method were used
before and after. This is a fixed eye-level render, not a ticketed walking run
or human visual acceptance.

| Bay | Before | After | Camera world coordinates |
| --- | --- | --- | --- |
| E20 · east wing | [before](E20-before.png) | [after](E20-after.png) | `(51, 1.7, 10.4)` |
| E35 · upper infrastructure wing | [before](E35-before.png) | [after](E35-after.png) | `(32.4562, 11.7, -17.0413)` |

At these viewpoints, DexCleaner, DexSort and SpaceWise read across the front
of their shared bench. Big Mac FaceTools and OSINT Box read above their
respective stations. Existing interpretive labels, controls, plaque, lectern
and hero objects remain visible in the after frames.

Focused checks on the candidate: `npm run typecheck` passed; ESLint on both
changed modules passed; `tests/exhibit-plinth.test.ts` passed 2/2;
`tests/lifecycle.test.ts` and `tests/exhibit-quality.test.ts` passed 328/328;
`npm run validate:exhibits` passed 35/35. No full suite, physical device
acceptance, human review or hosted check was run in this lane.
