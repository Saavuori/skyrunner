# The sights' models (art/scripts/env_props_models_d.py) with Blender 5.3 from the command line:
#   blender --background --python art/scripts/sights/make.py -- count                    triangles only
#   blender --background --python art/scripts/sights/make.py -- all                      export into art/export/quest/props, save art/blender/sights.blend,
#                                                                                       write art/export/quest/props/sights_shapes.json
#   blender --background --python art/scripts/sights/make.py -- sheet <out dir> [ids]    review pictures beside a 1.8 m person
import bpy, json, math, os, sys
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')))
import numpy as np
from mathutils import Vector
import env_common as C, env_render as R, env_props_build as PB, env_props_models as M, env_props_models_d, env_props_render as PR   # noqa
IDS = [k for k, a in M.ASSETS.items() if a['family'] == 'sights']
argv = sys.argv[sys.argv.index('--') + 1:]; cmd = argv[0]
if cmd == 'count':
    for i in IDS:
        print('%-20s' % i, [M.build(i, l).tris() for l in range(M.ASSETS[i]['lods'])])
elif cmd == 'all':
    PB.export_all(IDS); shapes = {}
    for i in IDS:
        b = M.build(i, 0); Q = np.array([p for nd in b.nodes.values() for p in nd.P]); shapes[i] = dict(lods=M.ASSETS[i]['lods'], r=round(float(np.hypot(Q[:, 0], Q[:, 1]).max()), 2), top=round(float(Q[:, 2].max()), 2), solids=b.__dict__.get('solids', []), floors=b.__dict__.get('floors', []))
    json.dump(shapes, open(os.path.join(PB.OUT, 'sights_shapes.json'), 'w'), indent=1)
    out = os.path.join(C.ROOT, 'art', 'blender', 'sights.blend')
    for im in bpy.data.images:
        if im.filepath: im.filepath = bpy.path.relpath(im.filepath, start=os.path.dirname(out))
    bpy.ops.wm.save_as_mainfile(filepath=out, compress=True)
elif cmd == 'sheet':
    out = argv[1]; os.makedirs(out, exist_ok=True); ids = argv[2:] or IDS
    bpy.ops.wm.read_homefile(use_empty=True)
    if os.environ.get('BACKFACES'): PR.flag_backfaces()
    man = lambda sc: PR.obj_from(PR.figure, '_man', sc)
    for spec in ids:
        # id[@lod][:azimuth,elevation[,x,y,z,tx,ty,tz]]: a turntable view, or a camera of its own inside a house
        name, _, view = spec.partition(':'); i, _, lod = name.partition('@'); lod = int(lod or 0); v = [float(x) for x in view.split(',')] if view else [-32, 20]
        sc = PR.setup(sun=(42, 150), exposure=float(os.environ.get('PROPS_EXPOSURE', '-1.7')))
        o, b = PB.build_one(i, lod, sc); bpy.context.view_layer.update(); lo, hi = PR.bbox([o])
        big = max(hi - lo) > 1.4; ground = -0.0
        if big and not (len(v) > 2):
            m = man(sc); m.scale = (1.03,) * 3; m.location = (lo.x - 0.6, lo.y + 0.4, 0); lo.x -= 0.9
        lo.z = max(lo.z, -0.3 if big else lo.z)
        if not os.environ.get('BACKFACES'):
            for q in [q for q in bpy.data.objects if q.name.startswith('_ground')]: bpy.data.objects.remove(q)
            bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, 0 if 'stilt' not in i and 'boardwalk' not in i and 'jetty' not in i else -0.4)); g = bpy.context.object; g.name = '_ground'; mt = bpy.data.materials.new('sand'); mt.use_nodes = True; mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.42, 0.34, 0.22, 1); mt.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; g.data.materials.append(mt)
        c = (lo + hi) / 2; rad = (hi - lo).length / 2; az, el = math.radians(v[0]), math.radians(v[1]); d = rad * (3.1 if big else 2.55)
        loc = c + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * d
        if len(v) > 2:
            cam = R.camera(Vector(v[2:5]), Vector(v[5:8]), lens=20)
        else:
            cam = R.camera(loc, c, lens=50)
        if len(v) > 2: bpy.context.scene.view_settings.exposure += 3.2
        cam.data.clip_start = 0.02 if not big or len(v) > 2 else 0.2
        f = spec.replace(':', '_').replace(',', '_').replace('@', '-lod') + '.png'
        R.render(os.path.join(out, f), res=(960, 640), samples=int(os.environ.get('SAMPLES', '32'))); print('SHEET', f, b.tris(), flush=True)
