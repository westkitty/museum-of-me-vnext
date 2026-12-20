# W10 and Sanctuary Dexter asset provenance

**Status:** owner-chosen for W10 on 2026-12-20; on the same day the owner asked for the Stink Weasel Den (Dexter Sanctuary) to use the same model. In-world framing review by the owner is still open (see "Not yet verified").

| Item | Value |
|---|---|
| Shipped file | `src/world/pocket/w10/dexter-w10.glb` |
| Shipped SHA-256 | `4bfcfb8217854e2f16b056cbbd304c03c2f352a9bc836fca414b90ae15444537` (840,184 bytes) |
| Source file | `Dexter2_Rigged.glb`, the owner's Drive folder "glb models", uploaded 2026-12-19 |
| Source SHA-256 | `d0faaa32cb22f8e4bc653cfab60d93e6bb03b1c2490d43239a865181b90f9043` (2,245,300 bytes) |
| Who made the source | The owner (Andrew). The file's own material names point to a Tripo-generated mesh with a 33-bone quadruped rig; the owner says it came from his Unity Spark workflow. The owner holds the rights. |
| Owner decision | On 2026-12-20 the owner picked `Dexter2_Rigged` over `Dexter_Rigged` for W10 and asked for it to be swapped in. |
| Asset record | `w10-dexter` in `src/world/pocket/w10/dexterW10Asset.ts`, approval `W10_DEXTER_APPROVAL` in `dexterCharacter.ts` |

## What was changed from the source

Done in Blender 5.3.1 (Python module), no generative service:

- Scaled uniformly to 0.85 m tall (0.985 m long), within the contract's 0.6–1.1 m and 0.9–1.6 m.
- Turned to face −Z, origin on the ground under the body centre.
- Base-colour texture reduced from 4096 px to 2048 px JPEG.
- Six in-place clips added on the existing bones: `idle` 2 s, `walk` 1 s, `run` 0.5 s, `glide` 2 s, `climb` 1 s, `fall` 1 s.
- A seventh clip, `rest` (4 s), for the Sanctuary: lying down with front paws forward and hind legs folded; only the chest moves, to breathe.
- An empty `glider_mount` node above the back, on `Spine2`.
- Up to four bone weights per vertex (the source had eight). Mesh shape, 10,621 triangles, bones and bone names unchanged.

## Verified

- Khronos glTF Validator 2.0.0-dev.3.10: 0 errors.
- `tests/w10-dexter-character.test.ts`: exact hash and size, `validateDexterAsset` returns `[]` with the texture size read from the JPEG itself, head ahead of tail on −Z, every clip loops and keeps the paws within 1 cm of the ground, reduced motion holds the pose, the seam accepts it with the owner approval, and W10 falls back to the labelled test-only rig if the file fails to load.

## Where it is used

- **W10:** the playable character, through `selectDexterCharacter` (`createW10World.ts`).
- **Dexter Sanctuary / Stink Weasel Den:** `DexterSanctuary.useModel` lays it on the cushion at the built figure's height (0.54 m) and plays `rest`. The built figure stays as the fallback until the file loads, or if it cannot. Reduced motion holds it still.

## Not yet verified

- Owner review of in-world third-person framing (plateau, glide, climb, shrine, overlook).
- The browser journeys, lifecycle, offline rehearsal and `perf:device` listed in `docs/plans/W10_DEXTER_MODEL_HANDOFF.md`, on a real GPU and phone.
- The clips are a first authored pass on a generated rig; climb keeps the body level while the front paws reach. Lying down, a few paw vertices sit up to 2 cm into the floor (into the cushion in the Sanctuary).
- The Sanctuary model is seen only in unit tests and offline renders, not yet in the museum's own lighting.
