"""Bake the verified Spark PNGs into tint maps using ImageMagick 7."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

source = Path(sys.argv[1])
output = Path(__file__).resolve().parents[1] / 'src/assets/spark'
output.mkdir(parents=True, exist_ok=True)


def records(node):
    if isinstance(node, dict):
        if 'sha256' in node and 'path' in node:
            yield node
        for value in node.values():
            yield from records(value)
    elif isinstance(node, list):
        for value in node:
            yield from records(value)


report = json.loads((source / 'Museum-export-verification-2026-12-20.json').read_text())
hashes = {r['path']: r['sha256'] for r in records(report)}
manifest = {}
for image in sorted(source.glob('*_basecolor.png')):
    name = image.name.removesuffix('_basecolor.png')
    inputs = [source / f'{name}_{kind}.png' for kind in
              ('basecolor', 'height', 'normal', 'metallic-smoothness')]
    for file in inputs:
        if hashlib.sha256(file.read_bytes()).hexdigest() != hashes[file.name]:
            raise ValueError(file.name)
    # Bake restrained relief and gloss variation into the albedo. The original
    # zone colour and runtime lighting still supply the dominant hue and light.
    color, height, normal, metal = inputs
    subprocess.run([
        'magick', '-limit', 'thread', '2', color, '-resize', '320x320',
        '-contrast-stretch', '1%x1%', '-modulate', '100,35,100',
        '(', height, '-resize', '320x320', '-shade', '120x45', ')',
        '-compose', 'blend', '-define', 'compose:args=18', '-composite',
        '(', normal, '-resize', '320x320', '-channel', 'G', '-separate', '+channel', ')',
        '-define', 'compose:args=16', '-composite',
        '(', metal, '-resize', '320x320', '-alpha', 'extract', ')',
        '-define', 'compose:args=10', '-composite',
        '-level', '15%,85%', '-fill', 'white', '-colorize', '70%',
        '-strip', '-quality', '87', output / f'{name}.webp'
    ], check=True)
    baked = (output / f'{name}.webp').read_bytes()
    manifest[name] = {
        'sourceHash': hashlib.sha256(b''.join(p.read_bytes() for p in inputs)).hexdigest(),
        'processedHash': hashlib.sha256(baked).hexdigest(),
        'budgetKB': (len(baked) + 1023) // 1024,
    }
(output / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
