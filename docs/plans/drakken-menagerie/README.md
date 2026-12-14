# Rooftop Drakken Menagerie — Reconciled Contract (Phase 0 & Phase 1)

**Status:** Phase 0 RECONCILED · Phase 1 IN PROGRESS (Development-only opt-in `?menagerie=chamber`)
**Museum Baseline:** `origin/main` `06583a64e4ed9b28a5f5f378308d9421a7dd0bdf` (PR #104 WorldsVault merged)
**Field Guide Baseline (Read-Only):** `build-skymourn` `5ac839e0a034b2dc8bad97f973a8605870f44722`
**DEX//SCULPT Baseline:** `origin/main` `66513c1717a87d6dd867ae9b6a0c2a5b4fe46cde`

> Note: This document supersedes the obsolete roster on `docs/drakken-menagerie-handoff-20261213` (`970ee99b`) while preserving the four owner-supplied Skymourn visual-lock screenshots in `references/`.

## Definitive Seven-Specimen Roster

| # | Folio | Specimen ID | Display Name | Family | Classification | Enclosure Class | Field Guide Alias |
|---|---|---|---|---|---|---|---|
| 1 | `drk-001` | `magma-pleuron` | Magma Pleuron | Crust-Binders | Basalt Vanguard | Small | `magma-pleuron` (`MagmaPleuronModel`) |
| 2 | `drk-032` | `lyriboris` | Lyriboris | Orbital-Wyrms | Deepsong Carrier | Small | `deepsong-carrier` (`DeepsongCarrierModel`) |
| 3 | `drk-021` | `feralseed` | Feralseed | Seedcarriers | Mutation Vector | Small | *None — original source-grounded construction* |
| 4 | `drk-055` | `foldhowl` | Foldhowl | Glitch-Touched | Phase-Fail Lupine | Small | `foldhowl` (`FoldhowlModel`) |
| 5 | `drk-038` | `gridsaint` | Gridsaint | Civiformers | Power-Lattice Regulator | Medium | `power-lattice-regulator` (`PowerLatticeRegulatorModel`) |
| 6 | `drk-054` | `cradle-exe` | Cradle.exe | Glitch-Touched | Error-Shelter Spawner | Medium | `cradle-exe` (`CradleExeModel`) |
| 7 | `drk-014` | `skymourn` | Skymourn | Atmos-Engines | Temperature Griever | Monumental | `skymourn` (`SkymournModel`) |

### Explicit Exclusions & Protected Archives
- **Superseded for Menagerie:** `Archivore` (042), `Memorialvein` (050), `Nullthorn` (031). Their existing Field Guide/archive records remain untouched.
- **E02 Drakken Compendium Separation:** `E02` (`src/exhibits/starsilk/DrakkenCompendium.ts` & `drakkenSource.ts`) preserves the historical 37-entry taxonomy (`35 strains + Egg + Mother`) including `Gorevault` and `Ringthroat`. `Gorevault` and `Ringthroat` are excluded from the Menagerie only and must never be removed from E02.
- **No Zoo Tropes:** No feeding mechanics, currency, creature swapping, escape gameplay, or pet happiness meters. All enrichment follows *The Court of Small Requests* (bounded stimulus → autonomous decision → response or valid refusal → recovery).

## Phase Gates
- **Phase 0 (Reconciliation):** Reconcile roster, aliases, references, and ledger.
- **Phase 1 (Authorized Now):** Shared specimen runtime + `032 Lyriboris` + `014 Skymourn` + dev qualification chamber (`?menagerie=chamber`) + DEX//SCULPT companion previews. **Stop at owner visual and technical approval gate.**
- **Phases 2–6:** Gated behind explicit owner approval (`Gridsaint` & `Foldhowl` → `Magma Pleuron`, `Feralseed`, `Cradle.exe` → Rooftop Graybox → Full Habitats → Integration Qualification).
