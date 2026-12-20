# Sky Runner props: the detail props of the Quest build, each a function that builds it with env_props_lib.B.
# This file: the registry, ground litter and the shore. env_props_models_b.py: the airfield and human traces;
# env_props_models_c.py: wildlife. All designs are original; no brands, no logos, no lettering.
# Frame: Z up, metres, standing on the origin; -Y is the front.
import math
import numpy as np
from env_props_lib import B, lin, grad, bez, arc, ring, unit

ASSETS = {}
ALL = ['tropical', 'temperate', 'boreal', 'arid', 'tundra']
COOL = ['temperate', 'boreal', 'tundra']
WOODED = ['temperate', 'boreal']


def asset(id, family, what, places, biomes=ALL, per100=1.0, spacing=1.0, cluster=None, shade=True, sway=None, lods=2, near=None,
          lod0_to=None, cull=None, align='yaw', note=None, anim=None, seed=None):
    """register a model. places: forest_floor, meadow, beach, shore_rocks, airfield_apron, settlement, water, air.
    per100: a suggested number per 100 m2 where it belongs; spacing: least distance between two (m); cluster:
    (lowest, highest count, radius m) when it comes in groups; shade: whether it wants a contact shade on the ground;
    sway: the wind's weight on its UV2 x (None: stiff); align: 'yaw' (any heading), 'slope' (lies on the ground's
    slope), 'upright'; near: what it belongs beside; lod0_to/cull: suggested distances (m)"""
    def deco(fn):
        ASSETS[id] = dict(fn=fn, family=family, what=what, places=places, biomes=biomes, per100=per100, spacing=spacing, cluster=cluster,
                          shade=shade, sway=sway, lods=lods, near=near or [], lod0_to=lod0_to, cull=cull, align=align, note=note, anim=anim,
                          seed=seed if seed is not None else (sum(ord(ch) * (i + 7) for i, ch in enumerate(id)) % 9973))
        return fn
    return deco


def build(id, lod=0):
    a = ASSETS[id]
    b = B(lod, a['seed'])
    a['fn'](b)
    return b


# ---------------------------------------------------------------- shared bits
def rope(b, pts, r=0.011, n=4, **kw):
    b.tube(pts, r, 'rope', n=n, S=0.22, **kw)


def tuft(b, c, w, h, k=3, cell='grass_blades', tint='#9fb060', yaw0=0.0, **kw):
    """k crossed cards of grass (or another alpha card) standing on c, swaying by height"""
    for i in range(k if b.hi() else max(2, k - 1)):
        b.card(c, w, h, cell, yaw=yaw0 + i * 180.0 / k + b.rng.uniform(-12, 12), tilt=b.rng.uniform(-14, 14), tint=tint, sw='h', **kw)


def mushroom(b, c, h, capr, cap_cell, cap_tint, stem_r, n=6, funnel=False, bell=False, lean=(0, 0), stem_tint='#efe6d0', gill_tint=None):
    with b.at(c, (lean[0], lean[1], b.rng.uniform(0, 360))):
        if funnel:
            b.lathe([(stem_r, 0), (stem_r * 1.3, h * 0.55), (capr, h)], 'gills', n=n, tint=gill_tint or cap_tint)
            b.lathe([(capr, h), (capr * 0.55, h * 0.9), (0, h * 0.78)], 'cap_plain', n=n, tint=cap_tint, vs=[0, 0.5, 1])
        elif bell:
            b.lathe([(stem_r, 0), (stem_r * 0.8, h * 0.5)], 'gills', n=max(3, n - 2), tint=stem_tint)
            b.lathe([(capr, h * 0.4), (capr * 1.05, h * 0.62), (capr * 0.7, h * 0.9), (0, h)], 'cap_plain', n=n, tint=cap_tint, vs=[0, 0.35, 0.75, 1])
        else:
            b.lathe([(stem_r * 1.25, 0), (stem_r, h * 0.45), (stem_r * 0.85, h * 0.8)], 'gills', n=max(3, n - 1), tint=stem_tint)
            b.lathe([(stem_r * 0.85, h * 0.8), (capr, h * 0.74)], 'gills', n=n, tint=gill_tint or '#efe6d0')
            b.lathe([(capr, h * 0.74), (capr * 0.86, h * 0.88), (capr * 0.45, h * 0.98), (0, h)], cap_cell, n=n, tint=cap_tint, vs=[0, 0.35, 0.75, 1])


# ---------------------------------------------------------------- ground litter
@asset('twig_a', 'litter', 'a fallen twig, 0.5 m', ['forest_floor', 'meadow'], COOL + ['tropical'], per100=14, spacing=0.3, shade=False, lods=1,
       lod0_to=12, cull=18, align='slope')
def twig_a(b):
    b.ao = None
    b.tube([(-0.24, 0.0, 0.012), (-0.06, 0.03, 0.022), (0.1, -0.01, 0.014), (0.25, 0.03, 0.01)], [0.009, 0.008, 0.006, 0.003], 'bark', n=3, S=0.3)
    b.tube([(-0.06, 0.03, 0.022), (0.02, 0.1, 0.03), (0.07, 0.16, 0.012)], [0.006, 0.004, 0.002], 'bark', n=3, S=0.3)


@asset('twig_b', 'litter', 'a forked dead stick with a few dry leaves, 0.8 m', ['forest_floor', 'meadow'], COOL + ['tropical'], per100=8, spacing=0.5,
       shade=False, lods=1, lod0_to=14, cull=22, align='slope')
def twig_b(b):
    b.ao = None
    b.tube([(-0.4, 0.02, 0.015), (-0.15, -0.03, 0.03), (0.08, 0.02, 0.04), (0.3, -0.02, 0.02), (0.42, 0.03, 0.012)], [0.014, 0.012, 0.01, 0.007, 0.004],
           'bark', n=4, S=0.35)
    b.tube([(0.08, 0.02, 0.04), (0.2, 0.14, 0.06), (0.3, 0.2, 0.02)], [0.008, 0.006, 0.003], 'bark', n=3, S=0.3)
    b.tube([(-0.15, -0.03, 0.03), (-0.08, -0.16, 0.05), (-0.02, -0.26, 0.015)], [0.008, 0.005, 0.003], 'bark', n=3, S=0.3)
    b.flatcard((0.26, 0.17, 0.02), 0.22, 0.22, 'twig_card', yaw=40, tint='#8a7a66')
    b.flatcard((-0.02, -0.22, 0.0), 0.2, 0.2, 'leaf_card', yaw=10, uvr=(0, 0, 0.5, 0.5))


@asset('branch_fallen', 'litter', 'a fallen pine branch with needle sprays, 2.4 m', ['forest_floor'], WOODED, per100=1.2, spacing=4, lod0_to=18, cull=60,
       align='slope', sway=0.15)
def branch_fallen(b):
    main = bez((-1.2, 0.0, 0.05), (-0.4, 0.1, 0.34), (0.5, -0.08, 0.22), (1.2, 0.05, 0.04), k=7)
    b.tube(main, [0.055, 0.052, 0.048, 0.042, 0.036, 0.028, 0.02, 0.012], 'bark', n=6, S=0.6, cap=(True, False), cap_cell='endgrain')
    subs = [(2, (0.1, 0.55, 0.1), 0.024), (3, (0.35, -0.6, 0.05), 0.022), (4, (0.75, 0.5, 0.18), 0.018), (5, (0.9, -0.42, 0.3), 0.015), (1, (-0.9, -0.3, 0.02), 0.02)]
    for i, (k, tip, r) in enumerate(subs):
        p0 = main[k]
        p1 = (p0 + np.array(tip)) / 2 + np.array([0, 0, 0.08])
        b.tube([p0, p1, np.array(tip)], [r, r * 0.7, r * 0.3], 'bark', n=4 if b.hi() else 3, S=0.5)
        if i < 4:
            d = np.array(tip) - p0
            yaw = math.degrees(math.atan2(d[1], d[0]))
            for s in ((-1, 1) if b.hi() else (1,)):
                with b.at(tip, (s * 35, -8, yaw)):
                    b._add([(-0.35, -0.2, 0), (0.25, -0.2, 0), (0.25, 0.2, 0), (-0.35, 0.2, 0)], [([0, 1, 2, 3], [(0, 0), (1, 0), (1, 1), (0, 1)])],
                           'pine_twig', tint='#b9c0a0', sw=0.6)


@asset('pine_cone', 'litter', 'a pine cone, 7 cm', ['forest_floor'], WOODED, per100=30, spacing=0.12, cluster=(2, 7, 1.2), shade=False, lods=1, lod0_to=8,
       cull=12, near=['tree_pine', 'tree_spruce'], align='slope')
def pine_cone(b):
    b.ao = None
    with b.at((0, 0, 0.024), (90, 0, 0)):
        b.lathe([(0, -0.036), (0.017, -0.028), (0.024, -0.006), (0.017, 0.022), (0, 0.04)], 'nest', n=6, tint='#c9a070')


@asset('spruce_cone', 'litter', 'a long spruce cone, 12 cm', ['forest_floor'], ['boreal', 'temperate'], per100=20, spacing=0.15, cluster=(2, 6, 1.5), shade=False,
       lods=1, lod0_to=8, cull=12, near=['tree_spruce'], align='slope')
def spruce_cone(b):
    b.ao = None
    with b.at((0, 0, 0.02), (90, 0, 0)):
        b.lathe([(0, -0.06), (0.014, -0.05), (0.02, -0.02), (0.019, 0.02), (0.012, 0.05), (0, 0.062)], 'nest', n=6, tint='#b98a58')


@asset('leaf_pile', 'litter', 'a heap of fallen leaves, 0.9 m', ['forest_floor', 'meadow', 'settlement'], ['temperate', 'boreal', 'tropical'], per100=1.5,
       spacing=2.5, lod0_to=14, cull=40, sway=0.2, near=['tree'], align='slope')
def leaf_pile(b):
    b.ao = (0.05, 0.75)
    b.blob((0, 0, 0), (0.46, 0.4, 0.13), 'leaf_litter', n=9, m=2, noise=0.22, bottom=0.0)
    for i in range(8 if b.hi() else 3):
        a = b.rng.uniform(0, 2 * math.pi); r = b.rng.uniform(0.1, 0.5)
        if i % 2:
            b.flatcard((math.cos(a) * r * 1.2, math.sin(a) * r * 1.2, 0), 0.32, 0.32, 'leaf_card', yaw=b.rng.uniform(0, 360), uvr=[(0, 0, 0.5, 0.5), (0.5, 0.5, 1, 1)][i % 4 // 2])
        else:
            b.card((math.cos(a) * r * 0.6, math.sin(a) * r * 0.6, 0.06), 0.3, 0.22, 'leaf_card', yaw=b.rng.uniform(0, 360), tilt=b.rng.uniform(40, 65),
                   uvr=(0, 0.5, 0.5, 1) if i % 4 else (0.5, 0, 1, 0.5), sw=0.5, nup=True)


@asset('leaves_scatter', 'litter', 'a few fallen leaves lying flat, 0.7 m', ['forest_floor', 'meadow', 'settlement', 'airfield_apron'],
       ['temperate', 'boreal', 'tropical'], per100=18, spacing=0.4, shade=False, lods=1, lod0_to=10, cull=16, near=['tree'], align='slope')
def leaves_scatter(b):
    b.ao = None
    for i, (x, y, yaw) in enumerate([(-0.18, 0.1, 20), (0.16, 0.14, 130), (0.05, -0.17, 250), (-0.2, -0.2, 75)]):
        b.flatcard((x, y, 0.002 * i), 0.3, 0.3, 'leaf_card', yaw=yaw, uvr=[(0, 0, 0.5, 0.5), (0.5, 0, 1, 0.5), (0, 0.5, 0.5, 1), (0.5, 0.5, 1, 1)][i])


def _pebbles(b, spots, cell='pebbles'):
    b.ao = (0.03, 0.7)
    for i, (x, y, r) in enumerate(spots):
        if b.lod and i % 2:
            continue
        k = b.rng.uniform(0.75, 1.0)
        with b.at((x, y, 0), (0, 0, b.rng.uniform(0, 360))):
            b.blob((0, 0, r * 0.2), (r, r * b.rng.uniform(0.6, 0.9), r * b.rng.uniform(0.45, 0.7)), cell, n=5, m=1, noise=0.2, bottom=-0.35,
                   tint=(k, k, k * b.rng.uniform(0.92, 1.0)), uvr=(0.1, 0.1, 0.5, 0.5) if cell == 'pebbles' else (0, 0, 1, 1))


@asset('pebbles_a', 'litter', 'a cluster of small pebbles over 0.5 m', ['beach', 'shore_rocks', 'meadow', 'airfield_apron', 'settlement'], ALL, per100=10,
       spacing=0.5, shade=False, lod0_to=8, cull=16, align='slope')
def pebbles_a(b):
    _pebbles(b, [(-0.18, 0.05, 0.035), (-0.05, 0.16, 0.05), (0.08, 0.02, 0.028), (0.2, 0.12, 0.04), (0.14, -0.14, 0.055), (-0.1, -0.12, 0.03), (0.0, -0.22, 0.022),
                 (-0.22, -0.18, 0.02)])


@asset('pebbles_b', 'litter', 'a few cobbles over 0.7 m', ['beach', 'shore_rocks', 'meadow', 'settlement'], ALL, per100=4, spacing=0.8, lod0_to=10, cull=24,
       align='slope')
def pebbles_b(b):
    _pebbles(b, [(-0.2, 0.08, 0.1), (0.1, 0.18, 0.075), (0.18, -0.1, 0.12), (-0.08, -0.2, 0.06), (0.02, 0.0, 0.05)], cell='rock')


@asset('rock_moss_a', 'litter', 'a mossy boulder, 0.6 m', ['forest_floor', 'meadow', 'shore_rocks'], COOL, per100=1.2, spacing=2.0, cluster=(1, 3, 1.5), lod0_to=20,
       cull=90, align='yaw')
def rock_moss_a(b):
    b.blob((0, 0, 0.1), (0.32, 0.27, 0.3), 'rock_moss', n=9, m=4, noise=0.26, bottom=-0.4)


@asset('rock_moss_b', 'litter', 'a flat mossy slab, 1.1 m', ['forest_floor', 'meadow', 'shore_rocks'], COOL, per100=0.6, spacing=3.0, lod0_to=22, cull=110)
def rock_moss_b(b):
    b.blob((0, 0, 0.05), (0.58, 0.42, 0.2), 'rock_moss', n=10, m=3, noise=0.22, bottom=-0.3)
    b.blob((0.38, 0.3, 0.02), (0.2, 0.16, 0.12), 'rock_moss', n=6, m=2, noise=0.25, bottom=-0.3)


@asset('rock_small', 'litter', 'a bare fist-sized to head-sized stone, 0.3 m', ['forest_floor', 'meadow', 'beach', 'shore_rocks', 'settlement', 'airfield_apron'],
       ALL, per100=5, spacing=0.8, lod0_to=10, cull=30)
def rock_small(b):
    b.ao = (0.06, 0.65)
    b.blob((0, 0, 0.04), (0.15, 0.12, 0.1), 'rock', n=7, m=2, noise=0.28, bottom=-0.4)


@asset('mushroom_agaric', 'litter', 'two red fly agarics with white warts, 12 cm', ['forest_floor'], ['boreal', 'temperate'], per100=3, spacing=0.6,
       cluster=(1, 4, 0.8), shade=False, lod0_to=8, cull=14, near=['tree_birch', 'tree_spruce', 'tree_pine'], align='upright')
def mushroom_agaric(b):
    b.ao = (0.03, 0.75)
    mushroom(b, (0, 0, 0), 0.125, 0.062, 'cap_agaric', None, 0.012, n=b.n(8, 5), lean=(4, -3))
    mushroom(b, (0.09, 0.05, 0), 0.07, 0.034, 'cap_agaric', None, 0.009, n=b.n(6, 4), lean=(-8, 6))


@asset('mushroom_bolete', 'litter', 'two brown boletes with fat stems, 9 cm', ['forest_floor'], WOODED, per100=3, spacing=0.6, cluster=(1, 3, 0.7), shade=False,
       lod0_to=8, cull=14, near=['tree'], align='upright')
def mushroom_bolete(b):
    b.ao = (0.03, 0.75)
    mushroom(b, (0, 0, 0), 0.09, 0.06, 'cap_plain', '#8a5226', 0.022, n=b.n(8, 5), lean=(5, 4), stem_tint='#d9c7a0', gill_tint='#d6c070')
    mushroom(b, (-0.08, 0.06, 0), 0.055, 0.035, 'cap_plain', '#9a5f2c', 0.016, n=b.n(6, 4), lean=(-6, -5), stem_tint='#d9c7a0', gill_tint='#d6c070')


@asset('mushroom_chanterelle', 'litter', 'a troop of yellow chanterelles, 6 cm', ['forest_floor'], WOODED, per100=3, spacing=0.5, cluster=(1, 4, 0.9), shade=False,
       lod0_to=7, cull=12, near=['tree_birch', 'tree_spruce'], align='upright')
def mushroom_chanterelle(b):
    b.ao = (0.03, 0.75)
    for i, (x, y, h) in enumerate([(0, 0, 0.065), (0.07, 0.03, 0.05), (-0.04, 0.07, 0.04), (0.02, -0.07, 0.045)]):
        if b.lod and i > 1:
            continue
        mushroom(b, (x, y, 0), h, h * 0.62, 'cap_plain', '#e8a51e', 0.009, n=b.n(6, 4), funnel=True, lean=(b.rng.uniform(-10, 10), b.rng.uniform(-10, 10)),
                 gill_tint='#e0a436')


@asset('mushroom_inkcap', 'litter', 'a clump of pale bell-capped mushrooms, 11 cm', ['forest_floor', 'meadow', 'settlement'], ['temperate', 'boreal', 'tropical'],
       per100=2, spacing=0.6, cluster=(1, 3, 0.6), shade=False, lod0_to=7, cull=12, align='upright')
def mushroom_inkcap(b):
    b.ao = (0.03, 0.75)
    for i, (x, y, h) in enumerate([(0, 0, 0.11), (0.045, 0.02, 0.085), (-0.03, 0.045, 0.07), (0.01, -0.05, 0.06), (-0.05, -0.02, 0.05)]):
        if b.lod and i > 1:
            continue
        mushroom(b, (x, y, 0), h, h * 0.2, 'cap_plain', grad('#6a5a4a', '#efe9da', h * 0.4, h * 0.75), 0.006, n=b.n(6, 4), bell=True,
                 lean=(b.rng.uniform(-8, 8), b.rng.uniform(-8, 8)))


@asset('anthill', 'litter', 'a wood ants\' mound of needles, 0.6 m high', ['forest_floor'], ['boreal', 'temperate'], per100=0.15, spacing=12, lod0_to=20, cull=80,
       near=['tree_spruce', 'tree_pine'], align='upright')
def anthill(b):
    b.lathe([(0.6, 0.0), (0.5, 0.14), (0.36, 0.33), (0.2, 0.5), (0.07, 0.6), (0, 0.63)], 'duff', n=10, squash=(1.0, 0.88), tint=grad('#9a8a70', '#e9dcc0', 0, 0.6))
    if b.hi():
        b.tube([(0.5, 0.1, 0.02), (0.3, 0.12, 0.2), (0.12, 0.2, 0.36)], [0.008, 0.006, 0.004], 'bark', n=3)
        b.tube([(-0.52, -0.2, 0.02), (-0.3, -0.05, 0.18)], [0.007, 0.004], 'bark', n=3)
        b.flatcard((0.55, -0.35, 0), 0.4, 0.4, 'twig_card', yaw=70, tint='#8a7a66')


@asset('burrow', 'litter', 'an animal burrow: a dark hole under a mound of dug earth, 0.8 m', ['meadow', 'forest_floor'], ['temperate', 'boreal', 'arid', 'tundra'],
       per100=0.15, spacing=10, lod0_to=14, cull=40, align='slope')
def burrow(b):
    b.ao = (0.05, 0.75)
    b.blob((0, 0.2, 0), (0.42, 0.3, 0.2), 'soil', n=9, m=2, noise=0.2, bottom=0.0)
    b.blob((-0.3, -0.15, 0), (0.2, 0.22, 0.09), 'soil', n=6, m=1, noise=0.25, bottom=0.0)
    b.blob((0.3, -0.12, 0), (0.18, 0.2, 0.08), 'soil', n=6, m=1, noise=0.25, bottom=0.0)
    hole = [(math.cos(a) * 0.13, -0.035 + 0.02 * math.sin(a), 0.085 + math.sin(a) * 0.085) for a in np.linspace(0, 2 * math.pi, b.n(8, 6), endpoint=False)]
    b.poly([(x, y - 0.03 * (1 - z / 0.17), z) for x, y, z in hole][::-1], 'plain_dark')
    b.flatcard((0, -0.42, 0), 0.5, 0.5, 'decal:grass_wear_a') if False else None
    if b.hi():
        for (x, y, r) in [(-0.12, -0.3, 0.03), (0.16, -0.36, 0.025), (0.05, -0.5, 0.02)]:
            b.blob((x, y, 0.005), (r, r * 0.8, r * 0.6), 'rock', n=4, m=1, noise=0.2, bottom=-0.3)


@asset('bird_nest', 'litter', 'a twig nest with three pale eggs, 26 cm', ['forest_floor', 'meadow', 'shore_rocks'], ALL, per100=0.1, spacing=15, lod0_to=8, cull=20,
       near=['bush', 'rock', 'tussock'], align='upright', note='also fits in a tree fork or on a shed roof')
def bird_nest(b):
    b.ao = (0.04, 0.7)
    n = b.n(10, 6)
    b.lathe([(0.06, 0.0), (0.115, 0.02), (0.135, 0.055), (0.125, 0.085)], 'nest', n=n)
    b.lathe([(0.125, 0.085), (0.095, 0.065), (0.05, 0.04), (0, 0.035)][::-1], 'nest', n=n, tint='#b9a98a') if False else \
        b.skin([ring((0, 0, 0.085), (0, 0, -1), 0.125, n=n), ring((0, 0, 0.062), (0, 0, -1), 0.09, n=n), ring((0, 0, 0.04), (0, 0, -1), 0.045, n=n), (0, 0, 0.034)],
               'nest', tint='#a89878', around='u')
    for (x, y) in [(0.022, 0.012), (-0.02, 0.014), (0.0, -0.022)]:
        b.blob((x, y, 0.052), (0.015, 0.015, 0.02), 'plain_white', n=5, m=1, noise=0.0, tint='#bfd8d2')
    if b.hi():
        for i in range(4):
            b.card((0.1 * math.cos(i * 1.6), 0.1 * math.sin(i * 1.6), 0.02), 0.22, 0.12, 'straw', yaw=i * 92 + 90, tilt=b.rng.uniform(25, 50), sw=0.3)


@asset('bones', 'litter', 'old bones: a skull, ribs and long bones, bleached, 0.9 m', ['meadow', 'forest_floor', 'beach', 'shore_rocks'], ALL, per100=0.05, spacing=40,
       lod0_to=14, cull=40, align='slope')
def bones(b):
    b.ao = (0.05, 0.7)
    bone = '#e6dcc4'
    # the skull: a long-faced grazer's
    with b.at((-0.3, 0.1, 0.0), (0, 0, 25)):
        b.loft([(0, 0.1, 0.06), (0, 0.0, 0.07), (0, -0.12, 0.055), (0, -0.24, 0.035)], [0.05, 0.062, 0.04, 0.026], [0.05, 0.058, 0.04, 0.024], 'bone', n=6, tip0=0.03,
               tip1=0.02, tint=bone)
        for s in (-1, 1):
            b.poly([(s * 0.05, -0.02, 0.085), (s * 0.058, -0.06, 0.07), (s * 0.05, -0.05, 0.1)][::s], 'plain_dark', ds=True)
    # the spine and ribs
    spine = bez((0.0, 0.3, 0.03), (0.2, 0.1, 0.06), (0.4, -0.1, 0.03), k=4)
    b.tube(spine, 0.016, 'bone', n=4, tint=bone)
    if b.hi():
        for i, p in enumerate(spine[1:-1]):
            for s in (-1, 1):
                d = np.array([0.7, 0.7, 0]) * s
                b.tube([p, p + d * 0.09 + np.array([0, 0, 0.09]), p + d * 0.16 + np.array([0, 0, 0.02 + 0.03 * i])], [0.008, 0.007, 0.004], 'bone', n=3, tint=bone)
    for (x, y, yaw, L) in [(0.25, -0.35, 40, 0.3), (-0.1, -0.3, -70, 0.24)]:
        with b.at((x, y, 0.018), (0, 0, yaw)):
            b.tube([(-L / 2, 0, 0), (-L / 2 + 0.03, 0, 0), (L / 2 - 0.03, 0, 0), (L / 2, 0, 0)], [0.022, 0.012, 0.012, 0.02], 'bone', n=5, tint=bone, cap=(True, True))


@asset('antler_shed', 'litter', 'a shed antler, 0.5 m', ['forest_floor', 'meadow'], ['temperate', 'boreal', 'tundra'], per100=0.04, spacing=50, shade=False, lod0_to=10,
       cull=24, align='slope')
def antler_shed(b):
    b.ao = None
    c = '#cdb892'
    beam = bez((-0.22, 0, 0.025), (-0.05, 0.05, 0.1), (0.12, 0.0, 0.14), (0.26, -0.1, 0.05), k=5)
    b.tube(beam, [0.02, 0.017, 0.015, 0.013, 0.01, 0.004], 'bone', n=5, tint=c, cap=(True, False))
    for k, tip in [(1, (-0.12, 0.2, 0.05)), (2, (0.02, 0.24, 0.1)), (3, (0.16, 0.18, 0.2)), (4, (0.26, 0.08, 0.16))]:
        b.tube([beam[k], (beam[k] + np.array(tip)) / 2 + np.array([0, 0, 0.03]), tip], [0.012, 0.009, 0.002], 'bone', n=4, tint=c, tip=True)


@asset('tussock_a', 'litter', 'a grass tussock, 0.5 m', ['meadow', 'forest_floor', 'shore_rocks', 'airfield_apron'], COOL, per100=10, spacing=0.7, sway=1.0,
       lod0_to=12, cull=40, align='upright')
def tussock_a(b):
    b.ao = (0.08, 0.7)
    b.blob((0, 0, 0), (0.2, 0.18, 0.1), 'moss', n=7, m=1, noise=0.25, bottom=0.0, tint='#9a9a60')
    tuft(b, (0, 0, 0.03), 0.62, 0.5, k=4, tint='#a9c070')


@asset('tussock_b', 'litter', 'a dry straw-coloured tussock, 0.45 m', ['meadow', 'beach', 'shore_rocks', 'airfield_apron'], ALL, per100=8, spacing=0.7, sway=1.0,
       lod0_to=12, cull=40, align='upright')
def tussock_b(b):
    b.ao = (0.08, 0.7)
    b.blob((0, 0, 0), (0.17, 0.16, 0.07), 'duff', n=6, m=1, noise=0.25, bottom=0.0, tint='#d9c9a0')
    tuft(b, (0, 0, 0.02), 0.55, 0.44, k=3, tint='#f2e6c0')


@asset('feather', 'litter', 'a dropped feather, 16 cm', ['beach', 'shore_rocks', 'meadow', 'forest_floor', 'airfield_apron'], ALL, per100=1.5, spacing=2, shade=False,
       lods=1, lod0_to=6, cull=10, align='slope')
def feather(b):
    b.ao = None
    b.flatcard((0, 0, 0), 0.17, 0.07, 'feather', uvr=(0, 0.28, 1, 0.72))


# ---------------------------------------------------------------- the shore
def scallop(b, c, r, yaw, tint='#f2e4d6', tilt=8):
    with b.at(c, (tilt, 0, yaw)):
        n = b.n(7, 4)
        fan = lambda rr, z: [(rr * math.sin(a), rr * math.cos(a) * 0.95 - r * 0.45, z) for a in np.linspace(-1.15, 1.15, n)]
        b.skin([[(0.25 * r * (i / (n - 1) - 0.5), -r * 0.5, 0.0) for i in range(n)], fan(r * 0.62, r * 0.2), fan(r, 0.0)][::-1], 'shell', closed=False,
               planar=(0, 1), tint=tint)


def whelk(b, c, L, yaw, tint='#e6d2b8'):
    with b.at(c, (90, 0, yaw)):
        with b.at((0, L * 0.26, 0)):
            b.lathe([(0, -0.5 * L), (0.16 * L, -0.38 * L), (0.28 * L, -0.12 * L), (0.2 * L, 0.12 * L), (0.1 * L, 0.3 * L), (0, 0.5 * L)], 'shell', n=b.n(6, 4), tint=tint)


@asset('shell_scallop', 'shore', 'a scallop shell, 7 cm', ['beach'], ALL, per100=8, spacing=0.3, shade=False, lods=1, lod0_to=6, cull=10, align='slope')
def shell_scallop(b):
    b.ao = None
    scallop(b, (0, 0, 0.0), 0.04, 0)


@asset('shell_whelk', 'shore', 'a spiral whelk shell, 7 cm', ['beach', 'shore_rocks'], ALL, per100=5, spacing=0.3, shade=False, lods=1, lod0_to=6, cull=10,
       align='slope')
def shell_whelk(b):
    b.ao = None
    whelk(b, (0, 0, 0.0), 0.075, 0)


@asset('shells_scatter', 'shore', 'a strandline scatter of shells and mussel halves over 0.6 m', ['beach'], ALL, per100=5, spacing=0.8, shade=False, lod0_to=7, cull=14,
       align='slope')
def shells_scatter(b):
    b.ao = None
    scallop(b, (-0.18, 0.08, 0), 0.04, 30)
    scallop(b, (0.12, 0.2, 0), 0.03, 200, tint='#e9c9b0')
    whelk(b, (0.2, -0.08, 0), 0.07, 120)
    if b.hi():
        scallop(b, (-0.05, -0.2, 0), 0.026, 290, tint='#f6efe6', tilt=-170)
        whelk(b, (-0.22, -0.14, 0), 0.045, 20, tint='#d9c0a8')
    for i, (x, y, yaw) in enumerate([(0.02, 0.02, 40), (0.09, -0.2, 160), (-0.1, 0.22, 260)]):
        if b.lod and i:
            continue
        with b.at((x, y, 0), (0, 0, yaw)):
            b.blob((0, 0, 0), (0.035, 0.018, 0.012), 'plain_dark', n=5, m=1, noise=0.05, bottom=0.0, tint='#6a7090')


@asset('driftwood_a', 'shore', 'a bleached driftwood log, 1.6 m', ['beach', 'shore_rocks'], ALL, per100=0.8, spacing=5, lod0_to=18, cull=90, align='slope')
def driftwood_a(b):
    main = bez((-0.8, 0.05, 0.07), (-0.2, -0.1, 0.1), (0.3, 0.12, 0.085), (0.82, 0.0, 0.06), k=6)
    b.tube(main, [0.085, 0.08, 0.074, 0.07, 0.064, 0.055, 0.045], 'driftwood', n=7, S=0.7, cap=(True, True), cap_cell='driftwood')
    b.tube([main[2], main[2] + np.array([0.06, 0.16, 0.12]), main[2] + np.array([0.1, 0.24, 0.2])], [0.035, 0.028, 0.012], 'driftwood', n=5, S=0.5, cap=(False, True))
    if b.hi():
        b.tube([main[4], main[4] + np.array([0.02, -0.12, 0.08])], [0.03, 0.02], 'driftwood', n=4, cap=(False, True))
        b.flatcard((0.45, -0.22, 0), 0.5, 0.5, 'wrack', yaw=30)


@asset('driftwood_b', 'shore', 'a forked driftwood branch, 1.1 m', ['beach', 'shore_rocks'], ALL, per100=1.5, spacing=3, lod0_to=14, cull=50, align='slope')
def driftwood_b(b):
    b.tube(bez((-0.55, 0, 0.04), (-0.2, 0.06, 0.1), (0.1, 0.0, 0.07), k=4), [0.045, 0.042, 0.038, 0.034, 0.03], 'driftwood', n=6, S=0.5, cap=(True, False),
           cap_cell='driftwood')
    b.tube(bez((0.1, 0.0, 0.07), (0.3, 0.12, 0.16), (0.52, 0.22, 0.03), k=3), [0.03, 0.024, 0.016, 0.006], 'driftwood', n=5, S=0.5)
    b.tube(bez((0.1, 0.0, 0.07), (0.3, -0.1, 0.05), (0.5, -0.24, 0.12), k=3), [0.028, 0.022, 0.014, 0.005], 'driftwood', n=5, S=0.5)


@asset('driftwood_plank', 'shore', 'a sea-worn plank with a rusty bolt, 1 m', ['beach', 'shore_rocks'], ALL, per100=0.8, spacing=5, shade=False, lod0_to=12, cull=40,
       align='slope')
def driftwood_plank(b):
    with b.at((0, 0, 0.03), (4, -3, 0)):
        b.box((0, 0, 0), (1.0, 0.15, 0.035), 'driftwood', S=1.0, taper=(0.96, 0.9))
        if b.hi():
            b.cyl((0.3, 0.0, 0.017), (0.3, 0.0, 0.035), 0.016, 'metal_rust', n=5, cap=(False, True))


@asset('seaweed_clump', 'shore', 'a clump of green seaweed, 0.45 m', ['beach', 'shore_rocks', 'water'], ALL, per100=6, spacing=0.6, sway=1.0, shade=False, lod0_to=10,
       cull=30, note='under water it sways slowly; on the sand set the sway to 0', align='upright')
def seaweed_clump(b):
    b.ao = (0.08, 0.75)
    tuft(b, (0, 0, 0), 0.5, 0.45, k=3, cell='seaweed', tint='#ffffff')
    if b.hi():
        b.flatcard((0.05, 0.03, 0), 0.6, 0.6, 'wrack', yaw=20)


@asset('wrack_line', 'shore', 'a strandline of wrack and kelp straps, 1.6 m', ['beach'], ALL, per100=3, spacing=1.2, shade=False, lod0_to=14, cull=40, align='slope',
       note='lay them end to end along the high-water line')
def wrack_line(b):
    b.ao = None
    b.flatcard((-0.5, 0.05, 0), 0.6, 0.6, 'wrack', yaw=15)
    b.flatcard((0.45, -0.05, 0.003), 0.5, 0.5, 'wrack', yaw=140)
    b.flatcard((0.0, 0.0, 0.006), 1.3, 0.16, 'kelp', yaw=8, uvr=(0, 0.36, 1, 0.68))
    if b.hi():
        b.flatcard((0.1, 0.2, 0.008), 0.9, 0.11, 'kelp', yaw=-14, uvr=(0, 0.7, 1, 0.94))
        b.flatcard((-0.2, -0.2, 0.01), 0.8, 0.1, 'kelp', yaw=24, uvr=(0, 0.06, 1, 0.3))
        b.card((0.3, 0.1, 0), 0.3, 0.2, 'seaweed', yaw=50, tilt=40, sw=0.4)


@asset('crab', 'shore', 'a shore crab, 12 cm across', ['beach', 'shore_rocks'], ALL, per100=0.6, spacing=3, shade=True, lod0_to=6, cull=14, align='slope',
       anim='idle: sidestep; UV2 x 1 on the legs and claws (phase per leg), 0 on the shell')
def crab(b):
    b.ao = (0.02, 0.7)
    col = '#c9562a'
    b.skin([(0, 0, 0.018), [(0.05 * math.cos(a), 0.034 * math.sin(a) + 0.004, 0.022) for a in np.linspace(0, 2 * math.pi, b.n(8, 6), endpoint=False)][::-1],
            [(0.058 * math.cos(a), 0.04 * math.sin(a), 0.036) for a in np.linspace(0, 2 * math.pi, b.n(8, 6), endpoint=False)][::-1],
            [(0.034 * math.cos(a), 0.022 * math.sin(a) + 0.003, 0.05) for a in np.linspace(0, 2 * math.pi, b.n(8, 6), endpoint=False)][::-1], (0, 0.004, 0.053)][::-1],
           'crab', planar=(0, 1), tint=col)
    for s in (-1, 1):
        for i in range(4):
            a = math.radians(-18 + i * 26)
            dx, dy = s * math.cos(a), math.sin(a)
            p0 = (s * 0.045 + 0 * dx, 0.012 + dy * 0.02, 0.032)
            p1 = (p0[0] + dx * 0.045, p0[1] + dy * 0.045, 0.05)
            p2 = (p1[0] + dx * 0.035, p1[1] + dy * 0.035, 0.0)
            if b.hi():
                b.tube([p0, p1, p2], [0.006, 0.005, 0.002], 'crab', n=3, tint=col, sw=1.0, ph=i / 8 + (0.5 if s > 0 else 0))
            else:
                b.poly([p0, p1, p2][::s], 'crab', tint=col, ds=True, sw=1.0, ph=i / 8 + (0.5 if s > 0 else 0))
        # the claw
        q0 = (s * 0.04, -0.03, 0.03); q1 = (s * 0.075, -0.06, 0.035); q2 = (s * 0.05, -0.085, 0.03)
        b.tube([q0, q1], [0.008, 0.008], 'crab', n=b.n(4, 3), tint=col, sw=1.0, ph=0.9)
        with b.at(q1, (0, 0, s * -50)):
            b.blob((0, -0.02, 0), (0.014, 0.024, 0.011), 'crab', n=b.n(5, 4), m=1, noise=0.0, tint='#d9703a', sw=1.0, ph=0.9)
        if b.hi():
            b.tube([(s * 0.018, -0.03, 0.045), (s * 0.02, -0.036, 0.06)], [0.003, 0.004], 'plain_dark', n=3, cap=(False, True))


@asset('starfish', 'shore', 'a starfish, 14 cm', ['beach', 'shore_rocks'], ALL, per100=1.0, spacing=2, shade=False, lods=1, lod0_to=6, cull=12, align='slope')
def starfish(b):
    b.ao = None
    star = lambda r0, r1, z: [((r0 if i % 2 == 0 else r1) * math.sin(i * math.pi / 5), (r0 if i % 2 == 0 else r1) * math.cos(i * math.pi / 5), z) for i in range(10)][::-1]
    b.skin([star(0.072, 0.024, 0.002), star(0.04, 0.02, 0.014), (0, 0, 0.02)], 'crab', planar=(0, 1), tint='#e08a3a')


@asset('buoy_washed', 'shore', 'a washed-up net buoy on a frayed rope, 0.45 m', ['beach', 'shore_rocks'], ALL, per100=0.12, spacing=20, lod0_to=16, cull=70,
       align='slope')
def buoy_washed(b):
    with b.at((0, 0, 0.19), (62, 0, 20)):
        b.lathe([(0, -0.24), (0.12, -0.21), (0.2, -0.12), (0.225, 0.0), (0.2, 0.11), (0.12, 0.19), (0.05, 0.225), (0.05, 0.26), (0, 0.26)], 'buoy', n=12,
                vs=[1, 0.9, 0.75, 0.5, 0.3, 0.15, 0.06, 0.02, 0][::-1] if False else [0, 0.1, 0.27, 0.5, 0.7, 0.86, 0.94, 0.98, 1])
        b.tube(arc((0, 0, 0.3), 0.05, -40, 220, k=b.n(7, 4), plane='xz'), 0.012, 'steel', n=4, tint='#8a6a50')
    pts = [(0.02, -0.26, 0.3), (0.05, -0.42, 0.12), (0.12, -0.55, 0.015), (0.4, -0.62, 0.012), (0.62, -0.42, 0.012), (0.55, -0.15, 0.012), (0.75, 0.05, 0.012),
           (1.05, 0.0, 0.012), (1.2, 0.14, 0.012)]
    rope(b, pts, 0.014, n=b.n(5, 3))
    if b.hi():
        b.card((1.2, 0.14, 0.0), 0.16, 0.09, 'straw', yaw=40, tilt=70)
        b.flatcard((0.25, 0.3, 0), 0.5, 0.5, 'wrack', yaw=60)


def _hull(b, k, m):
    """the dinghy's hull stations: k along the length (stern to bow, along -Y), m points across (port gunwale to starboard)"""
    out = []
    for i in range(k):
        t = i / (k - 1)
        y = 1.6 - 3.3 * t
        beam = 0.66 * (1 - max(0, (t - 0.45) / 0.55) ** 2.2) * (0.86 + 0.14 * min(1, t / 0.3)) + 0.012
        depth = 0.4 + 0.1 * max(0, (t - 0.5) / 0.5) ** 2
        keel = 0.03 + 0.2 * max(0, (t - 0.55) / 0.45) ** 2.4 + 0.03 * max(0, (0.25 - t) / 0.25)
        rowp = []
        for j in range(m):
            s = -1 + 2 * j / (m - 1)
            x = beam * math.copysign(abs(s) ** 0.75, s)
            z = keel + depth * abs(s) ** 2.6
            rowp.append((x, y, z))
        out.append(rowp)
    return out


@asset('rowboat', 'shore', 'a clinker rowing boat pulled up on the sand, oars shipped, 3.4 m', ['beach'], ALL, per100=0.03, spacing=25, lod0_to=30, cull=400,
       near=['water_edge', 'jetty'], align='slope', note='bow toward the land; heel it a few degrees')
def rowboat(b):
    k, m = (10, 11) if b.hi() else (5, 5)
    paint = grad('#6f8f96', '#b9d4d6', 0.05, 0.5)
    with b.at((0, 0, 0.0), (0, 7, 0)):
        H = _hull(b, k, m)
        b.skin([r[::-1] for r in H], 'paint_white', closed=False, tint=paint, S=1.4)
        b.skin(H, 'planks_grey', closed=False, tint='#c9b99a', S=1.4)
        tr = H[0]
        b.poly(tr[::-1] if False else tr, 'paint_white', tint=paint, ds=True)
        # gunwales and keel
        for side in (0, -1):
            b.tube([np.array(r[side]) + np.array([0, 0, 0.012]) for r in H], 0.022, 'planks_fresh', n=b.n(4, 3), S=1.2, tint='#b98a58', cap=(True, True))
        b.tube([np.array(r[m // 2]) - np.array([0, 0, 0.02]) for r in H], 0.025, 'planks_grey', n=3, S=1.2)
        # thwarts and stern sheets
        for t in ((0.3, 0.52, 0.78) if b.hi() else (0.3, 0.6)):
            i = int(round(t * (k - 1)))
            r = H[i]
            w = abs(r[m // 6 if b.hi() else 0][0]) * (1.7 if b.hi() else 1.6)
            b.box((0, r[0][1], r[m // 2][2] + 0.27), (w, 0.2, 0.028), 'planks_fresh', tint='#c9a878', S=1.2)
        if b.hi():
            # floorboards
            for x in (-0.16, 0, 0.16):
                b.box((x, 0.2, H[k // 2][m // 2][2] + 0.05), (0.13, 1.9, 0.016), 'planks_grey', S=1.9, skip='-z')
            # rowlocks
            for s in (-1, 1):
                p = np.array(H[5][0 if s < 0 else -1])
                b.tube([p + np.array([0, 0, 0.02]), p + np.array([0, 0, 0.07])], 0.008, 'steel', n=4)
                b.tube([p + np.array([0, -0.03, 0.12]), p + np.array([0, -0.025, 0.07]), p + np.array([0, 0.025, 0.07]), p + np.array([0, 0.03, 0.12])], 0.007, 'steel', n=3)
            # the bow ring and painter
            bow = np.array(H[-1][m // 2]) + np.array([0, -0.02, 0.3])
            b.tube(arc(bow, 0.035, 0, 360, k=6, plane='xz'), 0.007, 'steel', n=3)
            rope(b, [bow + np.array([0, -0.01, -0.03]), bow + np.array([0.1, -0.3, -0.32]), bow + np.array([0.3, -0.7, -0.46]), bow + np.array([0.15, -1.1, -0.47]),
                     bow + np.array([0.45, -1.4, -0.47])], 0.012)
        # the oars, lying across the thwarts
        for s in (-1, 1):
            with b.at((s * 0.22, 0.25, H[k // 2][m // 2][2] + 0.31), (0, -3 * s, 90 + s * 5)):
                b.cyl((-1.1, 0, 0), (0.75, 0, 0), 0.02, 'planks_fresh', n=b.n(6, 3), S=1.2, tint='#d9b98a', cap=(True, False))
                b.box((1.05, 0, 0), (0.62, 0.13, 0.014), 'planks_fresh', S=0.7, tint='#d9b98a', taper=(1, 1))


@asset('jetty_post', 'shore', 'a weathered mooring post with rope turns and an iron ring, 1.5 m', ['beach', 'shore_rocks', 'water', 'settlement'], ALL, per100=0.05,
       spacing=3, lod0_to=20, cull=150, near=['water_edge', 'jetty', 'rowboat'], align='upright')
def jetty_post(b):
    with b.at((0, 0, 0), (3, -4, 0)):
        n = b.n(9, 5)
        zs = [-0.1, 0.25, 0.6, 1.45]
        b.skin([ring((0, 0, z), (0, 0, 1), r, n=n) for z, r in zip(zs, [0.13, 0.12, 0.115, 0.105])], 'planks_grey',
               tint=['#4a5a3a', '#6f7a5a', '#b0aa9a', '#c9c2b2'], S=0.8, cap1=True, cap_cell='endgrain', cap_tint=lin('#b9b0a0'))
        for z in ((0.86, 0.9, 0.94) if b.hi() else (0.9,)):
            b.lathe([(0.112, z - 0.02), (0.132, z - 0.01), (0.132, z + 0.012), (0.112, z + 0.022)], 'rope', n=n, c=(0, 0, 0)) if b.hi() else \
                b.lathe([(0.115, z - 0.06), (0.135, z), (0.115, z + 0.06)], 'rope', n=n)
        rope(b, [(0.12, 0.0, 0.9), (0.2, -0.05, 0.6), (0.32, -0.12, 0.2), (0.45, -0.2, 0.02), (0.75, -0.25, 0.015), (0.9, -0.05, 0.015)], 0.013, n=b.n(5, 3))
        with b.at((0, -0.118, 1.15)):
            b.box((0, 0, 0), (0.08, 0.012, 0.08), 'metal_rust')
            b.tube(arc((0, -0.012, -0.05), 0.045, 0, 360, k=b.n(8, 5), plane='xz'), 0.008, 'metal_rust', n=b.n(4, 3))
    if b.hi():
        tuft(b, (0.14, 0.1, 0), 0.3, 0.25, k=2, cell='seaweed', tint='#ffffff')
