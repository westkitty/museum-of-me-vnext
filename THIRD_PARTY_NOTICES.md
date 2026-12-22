# Third-Party Asset Notices

This document records verified open-licensed assets integrated into **Museum of Me (vNext)** alongside their exact upstream sources, licenses, and SHA-256 checksums.

## Poly Haven CC0 1.0 Environment HDRIs & Sky Panorama

All Poly Haven assets below are dedicated to the public domain under **CC0 1.0 Universal** (`https://polyhaven.com/license`).

| Local Path | Upstream Asset | Source URL | License | SHA-256 |
|---|---|---|---|---|
| `src/assets/cc0/env-night.hdr` | `rogland_clear_night` (1K HDR) | `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/rogland_clear_night_1k.hdr` | CC0 1.0 | `3cc2486bdf545b1b3358ba8f2fa1ebb13211d2c6b45a376f39b8d3217ec7c028` |
| `src/assets/cc0/env-gallery.hdr` | `small_cathedral` (1K HDR) | `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/small_cathedral_1k.hdr` | CC0 1.0 | `69aba290fe2ce551df6b38267e35010181e7ba6366454432f86799c2611f6bc6` |
| `src/assets/cc0/env-ocean.hdr` | `lakeside_night` (1K HDR) | `https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/lakeside_night_1k.hdr` | CC0 1.0 | `6b27f0a40b8b5cca9f41fb7ea0105319ef799a4f2cbee1f079404e865794ae69` |
| `src/assets/cc0/sky-night-stars.webp` | Derived 2K tone-mapped sky texture from `rogland_clear_night` | `https://polyhaven.com/a/rogland_clear_night` | CC0 1.0 | `1464f68f204abe839f9a8687d81cf1f91480622b20cc3479bfdb73c01633a9a8` |

## Owner-Supplied Museum Spark PBR Maps (`src/assets/spark-pbr/`)

Transcoded 512×512 linear normal and roughness WebP maps derived from owner-supplied **Museum Spark Export** PNG sources (`*_normal.png`, `*_metallic-smoothness.png`), tracked with exact source/processed SHA-256 checksums in `src/assets/spark-pbr/manifest.json`.
