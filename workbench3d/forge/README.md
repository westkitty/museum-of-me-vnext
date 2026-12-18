# Forge authoring shelf (worktree only)

This directory is the repository handoff for 50-17, 50-27 and 50-30. It is not included in the visitor experience or the production publication target. Open `index.html` directly in a browser.

- Wet and dry are matched SVG studies, not claims of a live 3D material or engine benchmark. The preset includes design target roughness, palette, reflection and rain. It changes no weather, map, save or installed assets.
- The nameplate and blank insert are watertight STLs with a nominal 0.2 mm clearance per side by default. STL has no embedded units; import as millimetres. Digitally verified only.
- The three Y-up GLBs are detached authoring models of the same portal envelope. They are not replacement geometry, routes, or colliders for the Museum.
- Run `python3 build-kit.py --help` with Python environments that already supply NumPy, trimesh and manifold3d. Defaults reproduce the dimensions, not a guaranteed byte-for-byte result across dependency versions. Use `--out /tmp/...` to avoid changing tracked files.
