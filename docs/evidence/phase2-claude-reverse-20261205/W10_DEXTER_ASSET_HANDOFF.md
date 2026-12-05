# W10 Dexter asset handoff: what exists, what is missing (2026-12-05)

**Status: no approved Dexter model.** W10 plays with `W10 TEST-ONLY RIG — NOT APPROVED DEXTER`
(`rigStatus: 'TEST_ONLY_NOT_APPROVED_DEXTER'`). This note does not replace the rig, approve a likeness, or invent
references. It complements the technical contract in `docs/plans/W10_DEXTER_MODEL_HANDOFF.md` (main `6d55845`),
which is unchanged. Everything below was read from main `6d55845` source and assets; no model was made, downloaded,
generated or sent anywhere.

## 1. What the existing seam accepts

Source: `src/world/pocket/w10/dexterCharacter.ts`.

- **Interface.** A `DexterCharacter` has `object` (a `THREE.Object3D`), `status`, `update(position, yaw, pose, dt,
  reducedMotion)` and `dispose()`. W10 calls `update` once per rendered frame with the player's feet position, yaw
  and the pose from `chooseDexterPose`.
- **Gate.** `selectDexterCharacter(scope, candidate)` uses a candidate only if all of these hold:
  - `candidate.approval.status === 'OWNER_APPROVED_DEXTER'`, with non-empty `provenance`;
  - `character.status === 'OWNER_APPROVED_DEXTER'`;
  - `validateDexterAsset(description)` returns `[]`.

  Otherwise it disposes the candidate and returns the test rig, with the reasons. Today W10 calls it with no
  candidate.
- **Contract** (`DEXTER_ASSET_CONTRACT`):

  | Item | Requirement |
  |---|---|
  | Format | one `.glb`, glTF 2.0, embedded textures |
  | Axes and origin | Y up, faces −Z, metres; origin on the ground under the body centre (`|minY| ≤ 0.03`) |
  | Size | height 0.6–1.1 m; length 0.9–1.6 m along Z (the body must not run along X) |
  | Budget | ≤ 3 MB, ≤ 30,000 triangles, ≤ 64 bones, textures ≤ 2048 px |
  | Clips | exactly `idle`, `walk`, `run`, `glide`, `climb`, `fall` |
  | Optional node | `glider_mount` |

- **Facing.** `describeDexterAsset` cannot infer facing from bounds, so the file's metadata or the artist's sheet must
  state it.
- **The test rig is a static stand-in.** Its `update` uses only `position` and `yaw`; it ignores `pose`, `dt` and
  `reducedMotion`. In preview, every pose therefore looks identical (a gliding or climbing visitor shows a standing
  capsule body). This is expected for a stand-in, and the frames are not evidence about pose readability.

## 2. The six required poses and when W10 asks for them

From `chooseDexterPose` and `createW10World.ts`:

| Clip | Chosen when | Where on the route | Notes for the animator |
|---|---|---|---|
| `climb` | `climbing` is true (wins over everything) | the grip at (15, 0…8, −30.3), rising 3.2 m/s while forward is held | must read as holding still too: stamina pauses keep the clip playing with no vertical motion |
| `glide` | airborne **with** the glider | plateau (y 12) to the valley; the wind canyon updraft | the glider attaches at `glider_mount` or above the body centre |
| `fall` | airborne **without** the glider | before the glider is taken; short drops | — |
| `run` | grounded, horizontal speed ≥ 4.2 m/s | sprinting | — |
| `walk` | grounded, 0.25 ≤ speed < 4.2 m/s | most of the route | — |
| `idle` | grounded, speed < 0.25 m/s | arrival, shrine stones, overlook | — |

Reduced motion: clips must read when the loop holds still or is slowed.

## 3. References that exist in the repository (reference candidates only)

| Source | What it is | What it can and cannot inform |
|---|---|---|
| `src/assets/curated/embedded-08.webp`, registered `dexter-turnaround-reference`, shown in the Dexter Sanctuary | Illustrated character sheet titled "DEXTER, stinkweasel (Papillon mix)": 6 turnaround views; 7 expressions; 7 single-frame poses (standing, sitting, laying down, play bow, running, rolling over, looking back); paw, nose, eye and teeth details; palette black, white, cream, gray highlights, pink tongue, brown eyes; notes such as "ears hang down" | The most complete existing reference. It is an illustration, not a photograph or a measured sheet |
| `src/assets/curated/embedded-07.webp`, registered `project-art-dexgpt`, "Primary wall artwork for **DexGPT**", also framed in the Dexter Sanctuary | Stylised "WeaselEye" poster with a glowing green eye | Registered as DexGPT art, and DexGPT is distinct from Dexter. Not a likeness reference unless the owner says so |
| `public/embedded/full-weasel/assets/sprites/…` | 2D chibi game sprites: five expression poses, dance frames, hit reactions, outfit overlays | Style for the Full Weasel game, not proportions for a 3D model |
| `src/exhibits/sanctuary/DexterSanctuary.ts` `buildDexter()` | Procedural lying-down figure described as a "tricolour Phalène" with white ground, black saddle and mask, and tan above the eyes and on the cheeks | A resting sculpture. Its wording (Phalène, "tan") and the sheet's ("Papillon mix", "cream") differ; the owner should say which is right |
| Test rig | white capsule body, black head and ears, tan cheeks, **green vest** | Silhouette and camera stand-in only. The vest is not from any reference |

A search of the home folder, depth 6, excluding Library and `node_modules`, found **no** Dexter `.glb`, `.gltf`,
`.fbx`, `.blend`, `.obj`, `.usdz` or `.vrm`.

## 4. The reference gap

Against the six clips, the existing references cover:

- `idle`: standing and sitting views exist.
- `run`: one key frame only, no cycle.
- `walk`, `glide`, `climb`, `fall`: **nothing**.
- The glider: **no design** exists.

Also missing, and not to be invented:

- photographs of the real dog;
- real measurements (shoulder height, length, head size), so the 0.6–1.1 m in-game height is a camera choice, not a
  likeness fact;
- an orthographic, consistently scaled turnaround;
- coat length and fur treatment for a real-time model;
- a decision on the breed and palette wording conflict above;
- whether accessories such as the test rig's vest belong on Dexter at all.

## 5. What an approved model still needs

1. The owner's choice of source: their own model, an artist they engage with their references, or (only if
   authorised) a review-only local candidate. No external transfer of private references without explicit
   authorisation.
2. The owner's reference package: photographs, measurements, the palette and breed decision, and keyframe
   references or video for walk, run, glide, climb and fall. It also needs a glider design or approval to treat the
   glider as a prop separate from Dexter.
3. A `.glb` meeting the contract above, and the six clips by exact name.
4. Provenance, in the style of `docs/HOT_DOG_MAN_ASSET_PROVENANCE.md`.
5. Owner likeness approval. Only then can an implementation report `OWNER_APPROVED_DEXTER`.
6. The wiring and re-verification steps in `docs/plans/W10_DEXTER_MODEL_HANDOFF.md` §"Wiring an approved model in".

## 6. Owner direction recorded 2026-12-05

- **Role:** in W10, Dexter is playing Link. The first likeness pass must give him an **original green tunic**:
  designed for Dexter, not copied. Do not reproduce Nintendo's specific iconography (for example the Triforce,
  the Hylian crest, the Master Sword or a traced Link costume). The tunic is the owner's design call to approve.
- **Not to ship or approve:** the test rig, any stand-in, or any unapproved mesh. The test rig stays for private
  gameplay verification only. Its green vest is not the tunic design and says nothing about it.
- **"The two prior Library GLBs":** I could not locate them. A Spotlight search and a `~/Library` search to depth 9
  found no Dexter, weasel or Papillon `.glb`/`.gltf`. The only matches were generic `DEX_Sculpt` avatar packs
  (Quaternius, Polygonal Mind) and the unrelated `openlife/pet_dog.glb` builder asset. The owner should give their
  paths. They are reference candidates only, never W10 assets.
