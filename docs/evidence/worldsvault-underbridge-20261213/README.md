# WorldsVault Under-Bridge Illumination Correction — Evidence

**Branch:** `fix/worldsvault-underbridge-glow` (base `06583a64e4ed9b28a5f5f378308d9421a7dd0bdf`)
**Environment:** Installed Google Chrome (ANGLE Metal), macOS, `1440x900`, `DPR 1`, `high` / `medium` / `low` tiers + `WV_REDUCED=1`.

## Summary of Change
- Added a closed-form analytic ray-Gaussian volumetric azure scatter in `vaultFog` (`src/world/worldsvault/vaultShaders.ts`) anchored to `WORLDSVAULT_ROUTE` (`uBridgeStart` = portal in frame B, `uBridgeEnd` = `geodeCenterWorld`), gated strictly to Geode space (`uSpace > 0.5`).
- Tuned `deckStone` and `DECK` ambient floor in `vaultLook.ts` / `vaultShaders.ts` so the causeway stone stays dark and crisp as a silhouette while preserving the azure centerline inlay and parapet rim markers.
- Zero extra geometry, zero extra lights, zero extra draw calls, zero collision changes, zero global exposure/bloom changes.

## Quantitative Before/After ROI Luminance (Rec. 709, `high` tier, `1440x900`)

| View | Before (Deck / Bg / Bg−Deck) | After (Deck / Bg / Bg−Deck) | After Bg/Deck Ratio |
|---|---|---|---|
| `05-first-geode-reveal` | `0.0732` / `0.0830` / `+0.0098` | `0.0179` / `0.1821` / `+0.1642` | `10.17×` |
| `06-causeway-approach` | `0.1260` / `0.1120` / `-0.0140` | `0.0432` / `0.2648` / `+0.2216` | `6.13×` |
| `06b-bridge-midpoint` | `0.1267` / `0.0903` / `-0.0364` | `0.0366` / `0.0748` / `+0.0382` | `2.04×` |
| `10d-abyss-over-causeway` | `0.1407` / `0.0838` / `-0.0569` | `0.0372` / `0.2834` / `+0.2462` | `7.62×` |
| `07b-platform-lookback` | `0.1636` / `0.1509` / `-0.0127` | `0.0510` / `0.2535` / `+0.2025` | `4.97×` |
