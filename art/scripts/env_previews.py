# Sky Runner environment: the preview renders in docs/art/env (Cycles, 1600x900, Nishita sky, Khronos PBR Neutral).
# Every scene is built from collection instances of the exported asset collections (baked materials, LOD0).
# Run one scene per Blender process:  blender -b environment.blend --python <job> -- <scene>
import bpy, math, os
import numpy as np
from mathutils import Vector
import env_common as C
import env_render as R

DOCS = C.DOCS


def _setup(sun=(38, 135), exposure=-1.2):
    R.clear(); R.world(*sun)
    bpy.context.scene.view_settings.exposure = exposure
    R.show_assets(False)


def _gm(name, **kw):
    return C.texset('_m_' + name, name, **kw)


def _shore(x, y):
    """a beach rising from the sea (y < 0) with a gentle berm and dunes"""
    n = 0.25 * math.sin(x * 0.11) + 0.18 * math.sin(x * 0.043 + y * 0.07)
    return 0.045 * y + 0.6 * (1 / (1 + math.exp(-(y - 14) * 0.25))) + n * min(1, max(0, (y - 4) / 10)) - 0.35


def _scatter(rng, n, box, avoid=(), mind=2.0):
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 50:
        tries += 1
        p = (rng.uniform(box[0], box[1]), rng.uniform(box[2], box[3]))
        if any(math.hypot(p[0] - q[0], p[1] - q[1]) < mind for q in pts):
            continue
        if any(math.hypot(p[0] - a[0], p[1] - a[1]) < a[2] for a in avoid):
            continue
        pts.append(p)
    return pts


def vegetation():
    _setup(sun=(40, 150))
    names = ['palm_a', 'palm_b', 'palm_c', 'palm_d', 'tree_rainforest', 'tree_broadleaf', 'tree_flowering', 'mangrove',
             'shrub_round', 'shrub_flowering', 'fern_clump', 'grass_clump']
    x = 0.0
    for i, n in enumerate(names):
        lo, hi = R.bbox_of(n)
        w = hi.x - lo.x
        R.put(n, (x - lo.x, 0, 0), rot=0.3 * i)
        x += w * 0.7 + 0.3
    rng = np.random.default_rng(2)
    for k in range(900):
        R.put(rng.choice(['grass_clump', 'grass_clump', 'fern_clump']), (rng.uniform(-6, x + 6), rng.uniform(-14, 14), 0), rot=rng.uniform(0, 6.3),
              scale=rng.uniform(0.6, 1.0))
    R.ground(_gm('tropical_grass'), size=400, uv_tile=3.0, at=(x / 2, 0, 0))
    R.camera((x / 2 - 2, -x * 1.0, 9.0), (x / 2 - 2, 0, 6.5), lens=35)
    return R.render(os.path.join(DOCS, 'vegetation_lineup.png'))


def beach():
    _setup(sun=(30, 120))
    R.ground(_gm('beach_sand'), size=220, uv_tile=4.0, heights=_shore, res=2, at=(0, 40, 0))
    R.ground(_gm('wet_sand'), size=220, uv_tile=4.0, heights=lambda x, y: _shore(x, y) - 0.02, res=2, at=(0, -70, 0), name='_wet')
    R.ground(_gm('tropical_grass'), size=220, uv_tile=3.0, heights=lambda x, y: _shore(x, y) - 0.3 + 0.35 * min(1, max(0, (y - 26) / 3)),
             res=2, at=(0, 135, 0), name='_grass')
    R.water(at=(0, 0, 0.0))
    rng = np.random.default_rng(5)
    palms = ['palm_a', 'palm_b', 'palm_c', 'palm_d']
    pts = _scatter(rng, 16, (-60, 60, 12, 34), mind=6)
    for k, (x, y) in enumerate(pts):
        z = _shore(x, y)
        e = R.put(palms[k % 4], (x, y, z - 0.05), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.85, 1.1))
        e.rotation_euler[0] = rng.normal(0, 0.04)
        e.rotation_euler[1] = -0.12 - 0.08 * rng.random()        # palms lean toward the sea
    for k, (x, y) in enumerate(_scatter(rng, 16, (-70, 70, 30, 60), mind=7)):
        R.put(['tree_rainforest', 'tree_broadleaf', 'tree_flowering'][k % 3], (x, y, _shore(x, y) + 0.3), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.9, 1.3))
    for (x, y) in _scatter(rng, 26, (-70, 70, 22, 45), mind=3):
        R.put(['shrub_round', 'shrub_flowering', 'fern_clump'][int(rng.integers(0, 3))], (x, y, _shore(x, y)), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 700, (-70, 70, 28, 48), mind=0.8):
        R.put('grass_clump', (x, y, _shore(x, y) - 0.02), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.6, 1.2))
    for name, (x, y, r, s) in (('boulder_basalt', (18, 1.5, 0.4, 1.0)), ('boulder_granite_a', (22, -1.0, 1.2, 0.8)),
                               ('outcrop_basalt', (30, 0.0, 0.0, 1.2)), ('boulder_granite_b', (-24, 8.0, 2.0, 1.0))):
        R.put(name, (x, y, _shore(x, y) - 0.1), rot=r, scale=s)
    R.put('canoe_outrigger', (-4, 7.5, _shore(-4, 7.5) + 0.05), rot=1.3)
    R.put('canoe_outrigger', (-8, 6.5, _shore(-8, 6.5) + 0.05), rot=1.0)
    R.put('net_rack', (-10, 14, _shore(-10, 14)), rot=0.2)
    R.put('drums_cluster', (-14, 16, _shore(-14, 16)), rot=0.5)
    R.put('fishing_boat', (-22, -16, 0), rot=2.2)
    R.camera((26, -10, 3.2), (-14, 12, 3.5), lens=26)
    return R.render(os.path.join(DOCS, 'beach_scene.png'))


def airfield():
    _setup(sun=(35, 210))
    R.ground(_gm('tropical_grass'), size=500, uv_tile=3.0)
    # the strip (asphalt), apron (concrete) as flat raised slabs
    mb = C.MB()
    mb.box((30, 600, 0.06), at=(0, 0, 0.0))
    for k in range(-40, 40):
        mb.box((0.5, 0.5, 0.001), at=(0, k * 7.5, 0.031))
    strip = mb.obj('_strip', C.coll(R.SC), [_gm('asphalt'), C.flat('_paint', (0.85, 0.85, 0.82), rough=0.6)], sharp=None)
    for f in strip.data.polygons:
        if f.index >= 6:
            f.material_index = 1
    # UVs for the strip: project top-down at 4 m
    _planar_uv(strip, 4.0)
    ab = C.MB()
    ab.box((70, 50, 0.08), at=(-55, 25, 0.0))
    apron = ab.obj('_apron', C.coll(R.SC), [_gm('concrete_apron')], sharp=None)
    _planar_uv(apron, 5.0)
    R.put('hangar', (-55, 38, 0.04), rot=math.pi)
    R.put('terminal', (-25, 46, 0.04), rot=math.pi)
    R.put('control_tower', (-12, 52, 0), rot=math.pi)
    R.put('fuel_tank', (-82, 10, 0.04), rot=math.pi / 2)
    R.put('windsock', (-14, 0, 0), rot=0.7)
    for k in range(4):
        R.put('papi', (-20 - 2.5 * k, -4, 0), rot=math.pi)
    for k in range(-12, 13):
        for s in (-1, 1):
            R.put('runway_edge_light', (s * 16.5, k * 25.0, 0))
    for k in range(-10, 11):
        R.put('strip_marker_cone' if k % 2 else 'strip_marker_board', (-22.0, k * 30.0 + 15, 0), rot=math.pi / 2)
    for k in range(10):
        R.put('fence_section', (-92 + k * 3.05, 52, 0.0))
    R.put('fence_gate', (-60 - 0.0, 70, 0))
    rng = np.random.default_rng(3)
    for (x, y) in _scatter(rng, 30, (-140, 80, 60, 140), mind=9):
        R.put(['palm_a', 'palm_b', 'palm_c', 'palm_d', 'tree_broadleaf', 'tree_rainforest'][int(rng.integers(0, 6))], (x, y, 0), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 1800, (-120, 60, -60, 70), mind=1.0, avoid=((-55, 25, 42), (0, 0, 0))):
        if abs(x) < 17:
            continue
        R.put('grass_clump', (x, y, 0), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.45, 0.8))
    R.camera((34, -22, 9), (-40, 34, 5), lens=30)
    return R.render(os.path.join(DOCS, 'airfield_set.png'))


def _planar_uv(o, tile):
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    uv = me.uv_layers.active.data
    for li, l in enumerate(me.loops):
        v = me.vertices[l.vertex_index].co
        w = o.matrix_world @ v
        uv[li].uv = (w.x / tile, w.y / tile)


def hangar_inside():
    _setup(sun=(45, 200), exposure=-0.2)
    R.put('hangar_interior', (0, 0, 0))
    R.ground(_gm('concrete_apron'), size=300, uv_tile=5.0, at=(0, 0, -0.02))
    # a light per Light_N empty (the game puts point lights there)
    c = C.coll(R.SC)
    for k, (x, y) in enumerate([(-4.5, -8), (4.5, -8), (-4.5, 0), (4.5, 0), (-4.5, 8), (4.5, 8)]):
        L = bpy.data.objects.new(f'_pl{k}', bpy.data.lights.new(f'_pl{k}', 'POINT'))
        L.data.energy = 900; L.data.color = (1.0, 0.9, 0.75); L.data.shadow_soft_size = 0.3
        L.location = (x, y, 3.7)
        c.objects.link(L)
    try:
        R.put('sky_runner', (0, -1, 0), rot=math.pi)
    except Exception:
        pass
    R.camera((5.5, -13.5, 2.0), (-1.5, 4, 2.6), lens=20)
    return R.render(os.path.join(DOCS, 'hangar_interior.png'), samples=256)


def village():
    _setup(sun=(32, 230))
    R.ground(_gm('tropical_grass'), size=240, uv_tile=3.0, heights=lambda x, y: _shore(x, y) + 0.15 * min(1, max(0, (y - 10) / 4)) - 0.05, res=2, at=(0, 128, 0))
    R.ground(_gm('beach_sand'), size=220, uv_tile=4.0, heights=_shore, res=2, at=(0, -60, 0), name='_sand')
    R.water()
    h = lambda x, y: _shore(x, y) + 0.15
    for name, x, y, r in (('house_stilt', -26, 14, 0.15), ('house_tin_cottage', -14, 24, -0.1), ('house_tin_cottage_b', 0, 26, 0.05),
                          ('house_concrete_a', 14, 25, -0.05), ('house_concrete_b', 28, 30, 0.1), ('chapel', -4, 46, 0.0),
                          ('shop', 22, 46, -0.2), ('lighthouse', 52, 14, 0.0)):
        R.put(name, (x, y, h(x, y) - 0.05), rot=r)
    R.put('jetty', (-6, 6.5, 0.0), rot=0.0)
    R.put('fishing_boat', (-1.5, -30, 0.0), rot=-0.15)
    R.put('canoe_outrigger', (-16, 8, _shore(-16, 8) + 0.03), rot=1.2)
    R.put('canoe_outrigger', (-20, 9, _shore(-20, 9) + 0.03), rot=1.4)
    R.put('net_rack', (-20, 17, h(-20, 17)), rot=0.1)
    R.put('drums_cluster', (18, 20, h(18, 20)), rot=0.4)
    rng = np.random.default_rng(8)
    occupied = ((-26, 14, 6), (-14, 24, 5), (0, 26, 5), (14, 25, 6), (28, 30, 7), (-4, 46, 10), (22, 46, 8), (52, 14, 6))
    for k, (x, y) in enumerate(_scatter(rng, 26, (-60, 70, 14, 80), mind=7, avoid=occupied)):
        R.put(['palm_a', 'palm_b', 'palm_c', 'palm_d', 'tree_broadleaf', 'palm_b', 'tree_flowering', 'tree_broadleaf'][k % 8], (x, y, h(x, y)), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 30, (-60, 70, 14, 70), mind=3, avoid=occupied):
        R.put(['shrub_round', 'shrub_flowering'][int(rng.integers(0, 2))], (x, y, h(x, y)), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 350, (-60, 70, 14, 70), mind=1.0, avoid=occupied):
        R.put('grass_clump', (x, y, h(x, y) - 0.02), rot=rng.uniform(0, 6.3))
    R.camera((-38, -36, 13), (6, 26, 4), lens=30)
    return R.render(os.path.join(DOCS, 'village_scene.png'))


def boats():
    _setup(sun=(28, 140))
    R.water()
    R.put('cargo_coaster', (-48, 78, 0), rot=1.35)
    R.put('ferry', (40, 52, 0), rot=-1.2)
    R.put('sailing_yacht', (-16, 10, 0), rot=1.9)
    R.put('fishing_boat', (14, -10, 0), rot=2.6)
    R.put('canoe_outrigger', (0, -24, 0.0), rot=0.6)
    R.camera((8, -48, 6.0), (-2, 20, 3.0), lens=32)
    return R.render(os.path.join(DOCS, 'boats_on_water.png'))


def _land(x, y):
    """flat ground 0.5 m above the sea for y > -4, sloping under water toward the reef"""
    return 0.5 if y > -4 else max(-3.0, 0.5 + 0.18 * (y + 4))


def landmarks():
    _setup(sun=(34, 150))
    R.ground(_gm('forest_floor'), size=260, uv_tile=4.0, heights=_land, res=2, at=(0, 100, 0))
    R.ground(_gm('coral_rubble'), size=260, uv_tile=3.0, heights=_land, res=2, at=(0, -160, 0), name='_reef')
    R.water()
    R.put('shipwreck', (-52, -34, 0), rot=0.9)
    for name, x, y, r in (('aircraft_wreck', -22, 15, 0.4), ('bunker', 4, 6, 0.2), ('stone_ruin', 28, 18, -0.3), ('waterfall', 2, 46, 0.0),
                          ('cliff_chunk_a', -16, 50, 0.4), ('cliff_chunk_b', 20, 50, 0.4), ('cliff_chunk_c', 40, 44, 0.4), ('outcrop_granite', 42, 4, 0.4)):
        R.put(name, (x, y, _land(x, y) - (0.8 if name == 'waterfall' else 0.0)), rot=r)
    rng = np.random.default_rng(4)
    occ = ((-22, 15, 12), (4, 6, 7), (28, 18, 11), (2, 40, 16), (42, 4, 6))
    for k, (x, y) in enumerate(_scatter(rng, 30, (-50, 70, 4, 90), mind=7, avoid=occ)):
        R.put(['tree_rainforest', 'tree_broadleaf', 'palm_b', 'palm_c'][k % 4], (x, y, _land(x, y)), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 40, (-50, 70, 4, 60), mind=3, avoid=occ):
        R.put(['fern_clump', 'shrub_round'][int(rng.integers(0, 2))], (x, y, _land(x, y)), rot=rng.uniform(0, 6.3))
    for (x, y) in _scatter(rng, 600, (-50, 70, 0, 60), mind=1.0, avoid=occ):
        R.put('fern_clump' if rng.random() < 0.3 else 'grass_clump', (x, y, _land(x, y)), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.6, 1.0))
    for (x, y) in _scatter(rng, 14, (-70, 10, -14, -4), mind=4):
        R.put('mangrove', (x, y, _land(x, y) + 0.3), rot=rng.uniform(0, 6.3), scale=rng.uniform(0.7, 1.0))
    R.camera((-14, -74, 22), (-12, 14, 2), lens=28)
    return R.render(os.path.join(DOCS, 'landmarks.png'))


def textures():
    _setup(sun=(40, 160), exposure=-1.2)
    names = ['beach_sand', 'wet_sand', 'tropical_grass', 'forest_floor', 'mossy_rock', 'granite_rock', 'volcanic_rock', 'gravel',
             'packed_dirt', 'coral_rubble', 'asphalt', 'concrete_apron']
    tile = dict(beach_sand=4, wet_sand=4, tropical_grass=3, forest_floor=4, mossy_rock=4, granite_rock=6, volcanic_rock=4, gravel=2,
                packed_dirt=4, coral_rubble=3, asphalt=4, concrete_apron=5)
    S = 6.0
    for i, n in enumerate(names):
        x = (i % 6 - 2.5) * (S + 0.4); y = (1 - i // 6) * (S + 0.4) - (S + 0.4) / 2
        R.ground(_gm(n), size=S, uv_tile=tile[n], at=(x, y, 0), name=f'_sw_{n}')
    R.ground(C.flat('_board', (0.05, 0.05, 0.05), rough=0.9), size=200, at=(0, 0, -0.01), name='_base')
    R.camera((0, -24, 38), (0, -1.0, 0), lens=40)
    return R.render(os.path.join(DOCS, 'textures_cycles.png'), samples=96)


def shipwreck():
    _setup(sun=(30, 200))
    R.ground(_gm('coral_rubble'), size=300, uv_tile=3.0, heights=lambda x, y: -3.2 + 0.6 * math.sin(x * 0.07) * math.sin(y * 0.05), res=3, name='_reef')
    R.water(depth_col=(0.05, 0.45, 0.42))
    R.put('shipwreck', (0, 0, 0), rot=0.4)
    R.put('seabird', (6, -6, 14), rot=1.0)
    R.put('seabird', (-4, 2, 17), rot=2.2)
    R.put('sea_turtle', (8, -14, -0.4), rot=0.8)
    R.camera((34, -34, 7), (0, 0, 2), lens=35)
    out = [R.render(os.path.join(DOCS, 'landmarks_shipwreck.png'))]
    # low over the water off the starboard bow (the stove-in plating), and from above the break
    R.camera((26, -26, 1.2), (-2, -6, 1.5), lens=40)
    out.append(R.render(os.path.join(DOCS, 'landmarks_shipwreck_low.png'), res=(1280, 720)))
    R.camera((-22, 24, 26), (0, 0, 0), lens=35)
    out.append(R.render(os.path.join(DOCS, 'landmarks_shipwreck_top.png'), res=(1280, 720)))
    return out


SCENES = dict(shipwreck=shipwreck, vegetation=vegetation, beach=beach, airfield=airfield, hangar_inside=hangar_inside, village=village, boats=boats,
              landmarks=landmarks, textures=textures)


def lod_pairs(names, path, el=10, lens=50):
    """each plant's LOD0 (left) beside its LOD1 (right, a linked copy of the hidden LOD1 mesh), on grass"""
    _setup(sun=(40, 150))
    x = 0.0
    for i, n in enumerate(names):
        lo, hi = R.bbox_of(n)
        w = hi.x - lo.x
        R.put(n, (x - lo.x, 0, 0), rot=0.0)
        x += w * 0.92
        l1 = bpy.data.objects[f'{n}.{n}_LOD1']
        o = bpy.data.objects.new(f'_l1_{n}', l1.data)
        C.coll(R.SC).objects.link(o)
        o.location = (x - lo.x, 0, 0)
        x += w * 1.25
    R.ground(_gm('tropical_grass'), size=600, uv_tile=3.0, at=(x / 2, 0, 0))
    lo_z = max(R.bbox_of(n)[1].z for n in names)
    d = (x * 0.52) / math.tan(math.atan(18 / lens))
    e = math.radians(el)
    R.camera((x / 2, -d * math.cos(e), lo_z * 0.45 + d * math.sin(e)), (x / 2, 0, lo_z * 0.45), lens=lens)
    return R.render(path, res=(1600, 700), samples=64)


def vegetation_lod1():
    a = lod_pairs(['palm_a', 'palm_b', 'palm_c', 'palm_d'], os.path.join(DOCS, 'vegetation_lod1_palms.png'))
    b = lod_pairs(['tree_rainforest', 'tree_broadleaf', 'tree_flowering', 'shrub_round', 'shrub_flowering', 'mangrove'],
                  os.path.join(DOCS, 'vegetation_lod1_trees.png'))
    return [a, b]


SCENES['vegetation_lod1'] = vegetation_lod1


AERIAL = ['beach_sand', 'wet_sand', 'tropical_grass', 'forest_floor', 'mossy_rock', 'granite_rock', 'volcanic_rock', 'gravel',
          'packed_dirt', 'coral_rubble', 'asphalt', 'concrete_apron']


def textures_aerial(folder=None):
    """each ground set tiled over 1.2 km and seen from 300 m up (single scale, no blending), to judge how visibly it
    repeats from the air; one 800 x 450 render per set in `folder` (compose the sheet with env_ground.py aerial)"""
    tile = dict(beach_sand=4, wet_sand=4, tropical_grass=3, forest_floor=4, mossy_rock=4, granite_rock=6, volcanic_rock=4, gravel=2,
                packed_dirt=4, coral_rubble=3, asphalt=4, concrete_apron=5)
    folder = folder or C.SCRATCH
    out = []
    for n in AERIAL:
        _setup(sun=(45, 160), exposure=-2.0)
        R.ground(_gm(n), size=1600, uv_tile=tile[n], name='_g')
        R.camera((0, -380, 300), (0, 0, 0), lens=35)
        p = os.path.join(folder, f'aerial_{n}.png')
        R.render(p, res=(800, 450), samples=24)
        out.append(p)
    return out
