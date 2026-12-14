# Drakken Menagerie — Phase State Ledger

**Last Updated:** 2026-12-13
**Current Phase:** Phases 0–6 Complete (`TECHNICALLY_VERIFIED`; `ownerApprovalStatus: PENDING_OWNER`)
**Authorized Scope:** Unified development candidate (`feat/drakken-menagerie-complete`) containing all 7 Drakken specimens, bespoke rooftop habitats, physical enrichment apparatus & signage, DEX//SCULPT 7/7 companion previews, and integrated WorldsVault under-bridge glow correction.

## Roster & Specimen State

| Folio | Specimen ID | Alias | Source Authority | Runtime Asset Identity (`SHA-256`) | Implementation State | Tech Verification | Owner Approval |
|---|---|---|---|---|---|---|---|
| `drk-001` | `magma-pleuron` | `magma-pleuron` | S4 Folio `drk-001` + Azure/Celshade + Field Guide | `src/world/menagerie/specimens/MagmaPleuronModel.ts` (`b1ff36c25bd68724f96be6bce3bef8b0f8db15ec72dba96f214aa558b6ee37c6`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-032` | `lyriboris` | `deepsong-carrier` | S4 Folio `drk-032` + Azure/Celshade + `DRK-032.glb` | `src/world/menagerie/specimens/LyriborisModel.ts` (`40d277ff3ad7dfc0d7facbdece6da9dd5d04fce2e454fce05d43c9fea962d8ce`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-021` | `feralseed` | *none* | S4 Folio `drk-021` + Azure/Celshade (original construction) | `src/world/menagerie/specimens/FeralseedModel.ts` (`497dbabf4781e82824b4a2e1e92a5a1a7aaaa9afda9c721f7ff8608b918a3c07`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-055` | `foldhowl` | `foldhowl` | S4 Folio `drk-055` + Azure/Celshade + Field Guide | `src/world/menagerie/specimens/FoldhowlModel.ts` (`600043dc49f0854e36e674df3eeebe9b881fb85c2b4d47ce0898ce7c6365c252`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-038` | `gridsaint` | `power-lattice-regulator` | S4 Folio `drk-038` + Azure/Celshade + Field Guide | `src/world/menagerie/specimens/GridsaintModel.ts` (`a5b0f8c2aa4d31e003226108eaccab815c7172c2d84b3517866d5e4cfd856d8a`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-054` | `cradle-exe` | `cradle-exe` | S4 Folio `drk-054` + Azure/Celshade + Field Guide | `src/world/menagerie/specimens/CradleExeModel.ts` (`9287ae6df2dcfcf498ff4419f55b575ea396bc61bd3c1eb791db0bde125de49b`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |
| `drk-014` | `skymourn` | `skymourn` | Controlling Owner Screenshots (`skymourn-owner-01..04.webp`) + S4 Folio | `src/world/menagerie/specimens/SkymournModel.ts` (`159be912f76cc67bfd80bb54164c9461fa78ecdc37b21d609fba02e0974bd6a0`) | `IMPLEMENTED` | `TECHNICALLY_VERIFIED` | `PENDING_OWNER` |

**Superseded Candidates:** `Archivore` (`SUPERSEDED`), `Memorialvein` (`SUPERSEDED`), `Nullthorn` (`SUPERSEDED`).  
**E02 Separation:** `Gorevault`, `Ringthroat`, and `E02` (`DrakkenCompendium.ts`, `drakkenSource.ts`) preserved untouched.

## Cross-Repository Parity & Remote Commits
- Museum unified development branch: `feat/drakken-menagerie-complete` (integrates `feat/drakken-menagerie-phase1` + `fix/worldsvault-underbridge-glow` `51b1c793`).
- DEX//SCULPT Menagerie branch: `feat/museum-drakken-previews` (`5e4ff85569c222266ca7c58b5a4e9aa02a6c20d6`, remote SHA verified, 7/7 SHA-256 parity).
- Independent WorldsVault correction branch: `fix/worldsvault-underbridge-glow` (`51b1c793dd905b0b47f2df1b21b18b0eec21d7e5`, preserved).
- Canonical Bible branch: `docs/drakken-menagerie-phase1-20261213`.

## Exact Next Authorized Action
Await owner visual review of the unified development candidate (`?menagerie=1`, `?menagerie=chamber`, DEX//SCULPT `gallery.html`, and integrated WorldsVault under-bridge contrast) before any merge to `main` or production activation.
