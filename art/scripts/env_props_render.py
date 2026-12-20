# Sky Runner props: review renders of the Quest detail props, into docs/art/props/ (Cycles; what renders is what is
# exported: the builder's meshes on the shared atlases).
#   tiles [id ...]   one tile per model: LOD0 with its LOD1 beside it, and a scale cue: a 1.75 m figure for the large
#                    ones, a 10 cm ruler (1 cm stripes) for the small; env_props_sheet.py joins them per family
#   scenes [name]    three composed scenes at eye height: apron (an airfield apron corner), beach, forest (a forest floor)
# Run with Blender 5.3 on the environment file (for its grounds and plants; the file is not saved):
#   blender --background art/blender/environment.blend --python art/scripts/env_props_render.py -- tiles
#   blender --background art/blender/environment.blend --python art/scripts/env_props_render.py -- scenes
import bpy, os, sys, json, math
import numpy as np
from mathutils import Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import env_common as C
import env_render as R
import env_props_lib as L
import env_props_models as M
import env_props_build as PB

DOCS = os.path.join(C.ROOT, 'docs', 'art', 'props')
TILES = os.path.join(os.environ.get('PROPS_WORK') or os.path.join(os.environ.get('TEMP', '.'), 'skyrunner_props'), 'tiles')


def figure(b):
    """a plain 1.75 m figure for scale"""
    g = '#8f9499'
    for s in (-1, 1):
        b.tube([(s * 0.1, 0, 0.0), (s * 0.1, 0.0, 0.45), (s * 0.09, 0, 0.9)], [0.05, 0.055, 0.075], 'plain_white', n=8, tint=g, cap=(True, False))
        b.box((s * 0.1, -0.05, 0), (0.1, 0.26, 0.07), 'plain_white', tint='#3a3d40', bottom=True)
        b.tube([(s * 0.22, 0, 1.42), (s * 0.27, 0.0, 1.1), (s * 0.28, -0.03, 0.8)], [0.05, 0.042, 0.035], 'plain_white', n=8, tint=g, cap=(True, True))
    b.loft([(0, 0, 0.86), (0, 0, 1.05), (0, 0, 1.3), (0, 0, 1.45)], [0.17, 0.15, 0.19, 0.17], [0.11, 0.1, 0.12, 0.09], 'plain_white', n=10, tint=g, tip1=0.04, up=(0, 1, 0))
    b.cyl((0, 0, 1.46), (0, 0, 1.55), 0.05, 'plain_white', n=8, tint='#b9a898')
    b.blob((0, 0, 1.64), (0.085, 0.1, 0.11), 'plain_white', n=10, m=4, noise=0.0, tint='#b9a898')


def ruler(b):
    for i in range(10):
        b.box((0.005 + i * 0.01, 0, 0), (0.01, 0.012, 0.004), 'plain_white' if i % 2 == 0 else 'plain_dark', bottom=True, jit=False)


def obj_from(fn, name, coll, lod=0):
    b = L.B(lod, 3)
    b.ao = None
    fn(b)
    return PB.to_objects(b, name, coll)


def neutral():
    m = bpy.data.materials.get('_neutral') or bpy.data.materials.new('_neutral')
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (0.2, 0.2, 0.19, 1)
    bs.inputs['Roughness'].default_value = 0.9
    return m


def bbox(objs):
    P = np.array([o.matrix_world @ v.co for r in objs for o in [r] + list(r.children_recursive) if o.type == 'MESH' for v in o.data.vertices])
    return Vector(P.min(0).tolist()), Vector(P.max(0).tolist())


def setup(sun=(42, 140), exposure=float(os.environ.get('PROPS_EXPOSURE', '-1.7'))):
    R.clear(); R.world(*sun)
    bpy.context.scene.view_settings.exposure = exposure
    R.show_assets(False)
    return C.coll(R.SC)


def tile(id, sc, res=(640, 400), samples=40):
    a = M.ASSETS[id]
    objs = []
    o0, b0 = PB.build_one(id, 0, sc)
    objs.append(o0)
    lo, hi = bbox([o0])
    w = hi.x - lo.x
    flying = a['family'] == 'wildlife' and 'air' in a['places'] and lo.z < -0.01
    lift = -lo.z + 0.02 if flying else 0.0
    o0.location.z = lift
    x = hi.x
    if a['lods'] > 1:
        o1, b1 = PB.build_one(id, 1, sc)
        l1, h1 = bbox([o1])
        o1.location = (x + max(0.03, 0.18 * w) - l1.x, 0, lift)
        objs.append(o1)
        x = o1.location.x + h1.x
    big = max(w, hi.z - lo.z, hi.y - lo.y) > 1.0 and a['family'] != 'decal' and not flying
    cue = obj_from(figure if big else ruler, '_cue', sc)
    cue.location = (lo.x - (0.45 if big else 0.02 + 0.1), hi.y if not big else 0.0, 0)
    if not big:
        cue.location = (lo.x, lo.y - 0.03, 0)
    objs.append(cue)
    bpy.context.view_layer.update()
    lo, hi = bbox(objs)
    ctr = (lo + hi) / 2
    rad = max((hi - lo).length / 2, 0.06)
    lens = 60
    d = rad * 1.08 / math.tan(math.atan(12 / lens))
    az, el = math.radians(-28), math.radians(24 if a['family'] != 'decal' else 50)
    loc = ctr + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * d
    cam = R.camera(loc, ctr, lens=lens)
    cam.data.clip_start = max(0.005, d * 0.02)
    R.render(os.path.join(TILES, f'{id}.png'), res=res, samples=samples)
    t = [b0.tris()] + ([b1.tris()] if a['lods'] > 1 else [])
    for o in objs:
        for k in list(o.children_recursive) + [o]:
            me = k.data; bpy.data.objects.remove(k)
            if me and me.users == 0:
                bpy.data.meshes.remove(me)
    return dict(tris=t, family=a['family'], what=a['what'], big=big, size=[round(v, 3) for v in (hi - lo)])


def flag_backfaces():
    """the opaque material shows the back of a face in magenta: a face turned the wrong way is plain to see in a tile"""
    m = PB.materials()[0]
    nt = m.node_tree
    if nt.nodes.get('_bf'):
        return
    two = m.copy(); two.name = '_props.OpaqueTwoSided'
    PB.EXTRA_MATS[:] = [two]; L.B.review = True
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); bs = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    g = nt.nodes.new('ShaderNodeNewGeometry'); e = nt.nodes.new('ShaderNodeEmission'); mx = nt.nodes.new('ShaderNodeMixShader'); mx.name = '_bf'
    e.inputs['Color'].default_value = (1, 0, 1, 1); e.inputs['Strength'].default_value = 3.0
    nt.links.new(g.outputs['Backfacing'], mx.inputs['Fac']); nt.links.new(bs.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs['Surface'])


def tiles(ids=None):
    os.makedirs(TILES, exist_ok=True)
    sc = setup()
    flag_backfaces()
    R.ground(neutral(), size=400, uv_tile=4.0)
    mp = os.path.join(TILES, 'meta.json')
    meta = json.load(open(mp)) if os.path.exists(mp) else {}
    for id in ids or list(M.ASSETS):
        meta[id] = tile(id, sc)
        json.dump(meta, open(mp, 'w'), indent=1)
        print('tile', id, meta[id]['tris'], flush=True)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    if argv and argv[0] == 'tiles':
        tiles(argv[1:] or None)
    elif argv and argv[0] == 'scenes':
        import env_props_scenes as S
        S.run(argv[1:] or None)
