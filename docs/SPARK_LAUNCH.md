# Local museum launch

Use Node 22 and npm. From a fresh checkout run `npm ci && npm run build && npm run launch`.
For subsequent starts of that build use `npm run launch`. The preview binds only to
127.0.0.1 on port 4190. Rebuild after source changes.

The Dec 20 Museum Spark Export contains 38 full sets including W06 chalk cliff.
Run `python3 scripts/bake-spark.py "$HOME/Downloads/Museum Spark Export"` with
ImageMagick 7 only to regenerate the committed WebP files. Each source hash
covers concatenated base colour, height, normal and metallic-smoothness PNGs
in that order. The bake uses colour, relief, normal green and smoothness alpha
to modulate the existing palette. It does not displace geometry or add live
normal or metallic samplers. Textures load per scope and retain the material's
original tint if offline before first load. No source PNG or model is required
at launch. Missing aged oak, volcanic rock and three frond originals are excluded.

Integration base da91d85 already includes the score, approved narration, arrival
behaviour, eleven active destinations and the chosen Dexter. The older narration
branch would regress these. The shader diagnosis from #97 and Sanctuary warm-up
from #114 are incorporated together. WorldsVault remains a development preview.
