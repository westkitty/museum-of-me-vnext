"""DEX//FORGE Museum authoring assets. No placement or production bundle hooks.

Requires NumPy, trimesh and manifold3d. Defaults are the original 27/30 kit
dimensions. Width/height/depth are metres for GLBs; STLs are millimetres.
"""
from argparse import ArgumentParser
from pathlib import Path
from hashlib import sha256
import json
import numpy as np
import trimesh as tri

cli = ArgumentParser()
cli.add_argument('--out', default=str(Path(__file__).parent / 'assets'))
cli.add_argument('--door-width', type=float, default=3.4)
cli.add_argument('--door-height', type=float, default=3.3)
cli.add_argument('--door-depth', type=float, default=.62)
cli.add_argument('--plate-clearance-mm', type=float, default=.4)
args = cli.parse_args()
w, h, d = args.door_width, args.door_height, args.door_depth
c = args.plate_clearance_mm
if not (2.4 <= w <= 5.1 and 2.5 <= h <= 4.8 and .52 <= d <= 1.2 and .2 <= c <= .8):
    cli.error('Dimensions are outside the validated project authoring range.')
out = Path(args.out)
out.mkdir(parents=True, exist_ok=True)
results = {}
def cube(size, xyz):
    mesh = tri.creation.box(extents=size)
    mesh.apply_translation(xyz)
    return mesh

base = tri.boolean.difference(
    [cube((70, 28, 6), (0, 0, 3)), cube((62+c, 16+c, 5), (4, 0, 5.5))],
    engine='manifold',
)
insert = cube((62, 16, 2.8), (4, 0, 1.4))
for name, mesh in [('nameplate_base.stl', base), ('nameplate_insert.stl', insert)]:
    assert mesh.is_watertight and mesh.is_winding_consistent and mesh.volume > 0
    mesh.export(out / name)
    results[name] = {'dimensions_mm': mesh.extents.round(5).tolist(), 'volume_mm3': round(mesh.volume, 5), 'watertight': True}

presets = {
    'industrial': ((44,55,103,255),(93,255,222,255)),
    'botanical': ((116,131,145,255),(255,186,101,255)),
    'archive': ((70,140,248,255),(250,121,170,255)),
}
for theme, palette in presets.items():
    scene = tri.Scene()
    def add(name, size, pos, color):
        model = cube(size, pos)
        model.visual.face_colors = color
        scene.add_geometry(model, node_name=name, geom_name=name)
    for side in (-1,1):
        add(f'jamb-{side}', (.52,h-.52,d), (side*(w-.52)/2,(h-.52)/2,0), palette[0])
    add('lintel', (w,.52,d), (0,h-.26,0), palette[0])
    if theme == 'archive':
        for i in range(3):
            add(f'lens-{i}', (.43,.16,.13), ((i-1)*.61,h-.29,d/2-.075), palette[1])
    else:
        for j in range(5 if theme == 'botanical' else 2):
            for side in (-1,1):
                size = (.45,.10,.14) if theme == 'botanical' else (.12,.30,.12)
                y = .35 + j*(h-1.0)/5 if theme == 'botanical' else (h-.6)*(0.39+j*.29)
                add(f'face-{j}-{side}',size,(side*(w/2-.27),y,d/2-.08),palette[1])
    geometry = out / f'door-{theme}.glb'
    geometry.write_bytes(scene.export(file_type='glb'))
    reread = tri.load(geometry, force='scene')
    assert np.allclose(reread.extents, [w,h,d], atol=1e-5)
    results[geometry.name] = {'dimensions_xyz_m': reread.extents.round(5).tolist(),'basis': 'Y up', 'parts': len(reread.geometry)}
for name, record in results.items():
    record['sha256'] = sha256((out / name).read_bytes()).hexdigest()
(out / 'geometry-proof.json').write_text(json.dumps({'not_physically_printed': True, 'placed_in_museum': False, 'plate_total_clearance_mm': c, 'assets':results}, indent=2)+'\n')
