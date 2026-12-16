# Sky Runner environment: review renders of the flora set, into docs/art/flora/ (Cycles; what renders is what is
# exported: the LOD meshes and their materials).
#   contact_sheet()   every plant, LOD0 and LOD1 side by side, the Quest LODs (q.<name>_LOD0/1, env_flora_quest.py)
#   meadow()          a flowering meadow at eye height in low morning light
#   forest_edge()     a boreal forest edge: spruce, pine and birch behind saplings, juniper, berry bushes, fireweed,
#                     ferns, a log, a stump and stones
#   dry_grass()       dry golden grass, stones, scrub and acacias in late, warm light
# Run inside Blender (art/blender/environment.blend) after env_flora's build and env_flora_quest's export:
#   import env_flora_render as FR; FR.contact_sheet(); FR.meadow(); FR.forest_edge(); FR.dry_grass()
# The contact sheet's tiles are joined (with labels) by env_flora_sheet.py (plain Python).
import bpy, math, os, json
import numpy as np
from mathutils import Vector
import env_common as C
import env_render as R

DOCS = os.path.join(C.ROOT, 'docs', 'art', 'flora')
TILES = os.path.join(C.SCRATCH, 'flora_tiles')


def _obj_bbox(o):
    P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    return Vector(P.min(0).tolist()), Vector(P.max(0).tolist())


def render_obj(o, path, also=None, az=-32, el=10, res=(360, 360), samples=32, sun=(40, 140)):
    """one mesh object alone on a meadow-ground disc, framed on its box; also = [(object, path)] rendered after it
    from the same camera (the LOD1 framed as the LOD0)"""
    R.clear(); R.world(*sun)
    bpy.context.scene.view_settings.exposure = -0.3
    R.show_assets(False)
    sc = C.coll(R.SC)
    R.ground(C.texset('_m_meadow_grass', 'meadow_grass'), size=200, uv_tile=3.0)
    lo, hi = _obj_bbox(o)
    ctr = (lo + hi) / 2
    ctr.z = max(ctr.z, 0.15)
    rad = max((hi - lo).length / 2, 0.3)
    lens = 50
    d = rad * 1.1 / math.tan(math.atan(18 / lens))
    a, e = math.radians(az), math.radians(el)
    loc = ctr + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * d
    loc.z = max(loc.z, 0.12)
    R.camera(loc, ctr, lens=lens)
    for ob, pth in [(o, path)] + list(also or []):
        sc.objects.link(ob)
        hr = ob.hide_render
        ob.hide_render = False
        try:
            R.render(pth, res=res, samples=samples)
        finally:
            sc.objects.unlink(ob)
            ob.hide_render = hr
    return path


def contact_sheet(names=None):
    import env_flora_quest as Q
    allp = dict(Q.NEW); allp.update(Q.OLD)
    os.makedirs(TILES, exist_ok=True)
    mp = os.path.join(TILES, 'meta.json')
    meta = json.load(open(mp)) if os.path.exists(mp) else {}
    for nm in names or list(allp):
        o0 = bpy.data.objects[f'q.{nm}_LOD0']; o1 = bpy.data.objects[f'q.{nm}_LOD1']
        render_obj(o0, os.path.join(TILES, f'{nm}_0.png'), also=[(o1, os.path.join(TILES, f'{nm}_1.png'))])
        meta[nm] = dict(t0=C.tris(o0), t1=C.tris(o1), kind=allp[nm][0], new=nm in Q.NEW)
    json.dump(meta, open(mp, 'w'), indent=1)
    return meta


# ---------------------------------------------------------------- scenes
def _scatter(rng, n, area, avoid=None, cluster=None):
    """n points in the rectangle area = (x0, y0, x1, y1); cluster = (count, radius) groups them"""
    x0, y0, x1, y1 = area
    if cluster:
        k, r = cluster
        cs = np.c_[rng.uniform(x0, x1, k), rng.uniform(y0, y1, k)]
        idx = rng.integers(0, k, n)
        P = cs[idx] + rng.normal(0, r, (n, 2))
    else:
        P = np.c_[rng.uniform(x0, x1, n), rng.uniform(y0, y1, n)]
    return P


def _place(asset, P, rng, scale=(0.85, 1.15), z=0.0):
    for x, y in P:
        R.put(asset, (float(x), float(y), z), rot=float(rng.uniform(0, 2 * math.pi)), scale=float(rng.uniform(*scale)))


def _scene_base(sun, ground_set, tile, exposure=-0.3, strength=0.22, sun_energy=2.9):
    R.clear()
    R.world(*sun, strength=strength, sun_energy=sun_energy)
    bpy.context.scene.view_settings.exposure = exposure
    R.show_assets(False)
    R.ground(C.texset('_m_' + ground_set, ground_set), size=600, uv_tile=tile)


def meadow(path=None, res=(1600, 900), samples=160):
    """a flowering meadow, eye height (1.6 m), the sun low in the east behind the viewer's left shoulder"""
    rng = np.random.default_rng(7)
    _scene_base((11, 70), 'meadow_grass', 3.0, exposure=-0.15, sun_energy=3.2)
    A = (-14, 1, 14, 40)
    _place('grass_meadow', _scatter(rng, 2600, A), rng, (0.8, 1.25))
    _place('grass_tall', _scatter(rng, 450, A, cluster=(30, 1.6)), rng)
    _place('clover_patch', _scatter(rng, 500, A, cluster=(40, 1.4)), rng, (0.9, 1.4))
    _place('flower_daisy', _scatter(rng, 900, A, cluster=(40, 1.6)), rng)
    _place('flower_buttercup', _scatter(rng, 900, A, cluster=(44, 1.8)), rng)
    _place('flower_poppy', _scatter(rng, 260, (-14, 6, 14, 40), cluster=(12, 1.4)), rng)
    _place('flower_lupin', _scatter(rng, 160, (-14, 8, 14, 40), cluster=(9, 1.6)), rng)
    _place('grass_meadow', _scatter(rng, 300, (-3, 1.2, 3, 4)), rng, (0.9, 1.3))
    _place('flower_daisy', [(-0.6, 2.6), (0.35, 2.2), (0.9, 3.0), (-1.8, 3.4), (2.2, 3.6)], rng)
    _place('flower_buttercup', [(-1.1, 2.0), (1.4, 2.4), (0.2, 3.3)], rng)
    _place('grass_meadow', _scatter(rng, 900, (-30, 40, 30, 90)), rng, (0.8, 1.2))
    for x, y in ((-9, 30), (-4, 33), (6, 31), (12, 36)):
        R.put('bush_rose', (x, y, 0), rot=float(rng.uniform(0, 6)), scale=1.0)
    for x, y in _scatter(rng, 26, (-70, 85, 70, 110)):
        r = rng.random()
        R.put('tree_oak' if r < 0.4 else 'tree_birch' if r < 0.75 else 'tree_spruce', (float(x), float(y), 0), rot=float(rng.uniform(0, 6)),
              scale=float(rng.uniform(0.8, 1.1)))
    R.put('sapling_birch', (4.5, 22, 0), rot=1.0)
    R.put('sapling_birch', (-6.0, 27, 0), rot=2.0, scale=0.85)
    R.camera((0.0, -1.0, 1.6), (0.3, 20, 1.6), lens=35)
    return R.render(path or os.path.join(DOCS, 'flora_meadow_morning.png'), res=res, samples=samples)


def forest_edge(path=None, res=(1600, 900), samples=160):
    rng = np.random.default_rng(8)
    _scene_base((30, 210), 'needle_moss', 4.0, exposure=-0.2)
    # the forest: a band of trees from y 14 back
    for x, y in _scatter(rng, 70, (-40, 15, 40, 60)):
        r = rng.random()
        R.put('tree_spruce' if r < 0.5 else 'tree_pine' if r < 0.8 else 'tree_birch', (float(x), float(y), 0), rot=float(rng.uniform(0, 6)),
              scale=float(rng.uniform(0.8, 1.15)))
    _place('sapling_spruce', _scatter(rng, 16, (-25, 9, 25, 16)), rng, (0.8, 1.3))
    _place('sapling_birch', _scatter(rng, 9, (-25, 8, 25, 15)), rng, (0.8, 1.2))
    _place('bush_juniper', _scatter(rng, 10, (-20, 4, 20, 13)), rng, (0.8, 1.2))
    _place('bush_berry', _scatter(rng, 10, (-20, 5, 20, 14)), rng, (0.8, 1.2))
    _place('flower_fireweed', _scatter(rng, 160, (-20, 4, 20, 14), cluster=(10, 1.4)), rng)
    _place('fern_moss', _scatter(rng, 140, (-20, 6, 20, 20), cluster=(14, 1.8)), rng, (0.9, 1.4))
    _place('flower_heather', _scatter(rng, 120, (-20, 1, 20, 10), cluster=(12, 1.3)), rng, (0.8, 1.3))
    _place('grass_meadow', _scatter(rng, 1400, (-20, 0.5, 20, 12)), rng, (0.7, 1.15))
    _place('grass_tall', _scatter(rng, 160, (-20, 2, 20, 12), cluster=(14, 1.2)), rng)
    _place('flower_lupin', _scatter(rng, 40, (-14, 3, 14, 10), cluster=(4, 1.0)), rng)
    _place('stones_scatter', _scatter(rng, 8, (-14, 2, 14, 12)), rng, (0.8, 1.4))
    R.put('log_fallen', (-2.5, 6.0, 0), rot=0.35)
    R.put('stump', (3.2, 5.2, 0), rot=1.2)
    R.put('stump', (-7.0, 9.5, 0), rot=2.2, scale=0.8)
    R.camera((0.5, -9.0, 1.7), (0.0, 18, 4.5), lens=28)
    return R.render(path or os.path.join(DOCS, 'flora_forest_edge.png'), res=res, samples=samples)


def dry_grass(path=None, res=(1600, 900), samples=160):
    rng = np.random.default_rng(9)
    _scene_base((16, 250), 'dry_earth', 4.0, exposure=-0.25, sun_energy=3.4)
    A = (-16, 0.5, 16, 45)
    _place('grass_dry', _scatter(rng, 2400, A), rng, (0.75, 1.25))
    _place('grass_dry', _scatter(rng, 300, (-3, 0.8, 3, 4)), rng, (0.8, 1.2))
    _place('stones_scatter', _scatter(rng, 14, A), rng, (0.7, 1.6))
    _place('flower_poppy', _scatter(rng, 40, (-10, 4, 10, 25), cluster=(4, 1.0)), rng)
    _place('grass_dry', _scatter(rng, 1500, (-40, 45, 40, 110)), rng, (0.8, 1.2))
    _place('shrub_dry', _scatter(rng, 14, (-30, 8, 30, 80)), rng, (0.7, 1.2))
    for x, y in ((-24, 42), (-6, 75), (9, 52), (30, 95), (-45, 120), (55, 140)):
        R.put('tree_acacia', (x, y, 0), rot=float(rng.uniform(0, 6)), scale=float(rng.uniform(0.85, 1.15)))
    R.camera((0.0, -1.0, 1.5), (0.5, 20, 1.0), lens=35)
    return R.render(path or os.path.join(DOCS, 'flora_dry_grass.png'), res=res, samples=samples)
