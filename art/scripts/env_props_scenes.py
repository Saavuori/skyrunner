# Sky Runner props: three composed review scenes at a walker's eye height (1.65 m), into docs/art/props/:
# an airfield apron corner, a beach, a forest floor. Run through env_props_render.py (-- scenes [apron|beach|forest]).
# The props are the builder's LOD0 meshes on the shared atlases; the grounds, the water and the trees come from the
# environment file (not saved).
import bpy, os, math
import numpy as np
import env_common as C
import env_render as R
import env_props_models as M
import env_props_build as PB

DOCS = os.path.join(C.ROOT, 'docs', 'art', 'props')
EYE = 1.65
_made = {}


def reset(sun, strength=0.22, sun_energy=2.9, exposure=-1.2):
    R.clear(); _made.clear()
    R.world(*sun, strength=strength, sun_energy=sun_energy)
    bpy.context.scene.view_settings.exposure = exposure
    R.show_assets(False)


def _dup(o, coll, parent=None):
    c = o.copy()
    coll.objects.link(c)
    if parent is not None:
        c.parent = parent
    for k in o.children:
        _dup(k, coll, c)
    return c


def put(id, loc, rot=0.0, scale=1.0, lod=0, tilt=(0, 0)):
    """a prop at loc (x, y[, z]), turned rot degrees about the vertical"""
    sc = C.coll(R.SC)
    key = (id, lod)
    if key not in _made:
        _made[key] = PB.build_one(id, min(lod, M.ASSETS[id]['lods'] - 1), sc)[0]
        o = _made[key]
        first = True
    else:
        o = _dup(_made[key], sc); first = False
    o.location = (loc[0], loc[1], loc[2] if len(loc) > 2 else 0.0)
    o.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(rot))
    o.scale = (scale,) * 3
    return o


def scatter(rng, id, n, box, scale=(0.85, 1.15), z=0.0, keep=None):
    x0, x1, y0, y1 = box
    for _ in range(n):
        x, y = rng.uniform(x0, x1), rng.uniform(y0, y1)
        if keep and not keep(x, y):
            continue
        put(id, (x, y, z(x, y) if callable(z) else z), rot=rng.uniform(0, 360), scale=rng.uniform(*scale))


def tree(name, loc, rot=0.0, scale=1.0):
    try:
        R.put(name, (loc[0], loc[1], loc[2] if len(loc) > 2 else 0.0), rot=rot, scale=scale)
    except KeyError:
        print('no plant', name)


def apron(path=None, res=(1600, 900), samples=128):
    """an airfield apron corner: the concrete's edge, a shed, the fence and the gate, and what people leave about"""
    reset((38, 215))
    rng = np.random.default_rng(11)
    R.ground(C.texset('_m_meadow_grass', 'meadow_grass'), size=400, uv_tile=3.0, at=(0, 0, -0.02), name='_grass')
    R.ground(C.texset('_m_concrete_apron', 'concrete_apron'), size=60, uv_tile=5.0, at=(8, -22, 0), name='_apron')        # its edge at y = 8, x = -22
    # the paint and the wear on the concrete
    for i in range(5):
        put('decal_line_yellow', (-6 + i * 4.0, 2.6, 0))
    put('decal_tiedown_spot', (1.5, 3.6, 0)); put('decal_tiedown_spot', (-2.2, 5.0, 0)); put('decal_parking_t', (5.5, 5.5, 0), rot=90)
    put('decal_oil_a', (-0.3, 4.4, 0), rot=40); put('decal_oil_b', (2.9, 2.0, 0)); put('decal_oil_b', (-3.5, 6.3, 0), rot=120, scale=1.3)
    put('decal_crack_a', (3.6, 3.4, 0), rot=30); put('decal_crack_b', (-4.6, 3.4, 0), rot=70); put('decal_patch_a', (7.0, 2.6, 0), rot=4)
    put('decal_patch_b', (-1.5, 1.2, 0), rot=15); put('decal_puddle_a', (0.9, 6.3, 0), rot=200); put('decal_skid_b', (9, 1.0, 0), rot=10)
    put('decal_hold_short', (12, 6.0, 0), rot=90); put('decal_chevron', (-5.5, 1.2, 0), rot=180); put('decal_grass_wear_a', (-3.8, 9.4, -0.015), scale=1.1)
    put('decal_grass_wear_b', (4.0, 11.5, -0.015), rot=90)
    # the stand: tie-downs, chocks, cones
    put('tiedown_ring', (1.5, 3.6)); put('tiedown_ring', (-2.2, 5.0), rot=50)
    put('tiedown_rope', (1.5, 3.6), rot=160); put('rope_coil', (-1.9, 4.5), rot=200)
    put('wheel_chocks', (0.2, 2.9), rot=20); put('wheel_chocks', (2.6, 4.6), rot=100)
    for i, (x, y) in enumerate([(3.6, 1.9), (4.9, 2.6), (6.2, 3.3), (7.4, 4.1)]):
        put('traffic_cone', (x, y), rot=i * 40, tilt=(0, 0) if i != 3 else (86, 0), )
    # the fuel corner
    put('oil_drum', (-3.3, 6.9)); put('oil_drum', (-4.0, 7.2), rot=70); put('oil_drum', (-3.7, 6.2), rot=150); put('oil_drum_rusty', (-5.6, 8.7), rot=20)
    put('jerry_can', (-2.6, 6.2), rot=30); put('jerry_can', (-2.3, 6.55), rot=75); put('fuel_hose_reel', (-5.1, 6.4), rot=-35); put('fire_extinguisher', (-2.2, 7.4), rot=10)
    put('toolbox', (-0.9, 3.3), rot=-20); put('bucket', (-1.5, 6.9))
    # cargo
    put('crates_stack', (4.6, 7.0), rot=12); put('crate_wood', (6.4, 6.4), rot=-25); put('pallet', (2.6, 7.2), rot=5); put('cargo_sacks', (2.6, 7.2, 0.144), rot=95)
    put('pallet', (7.6, 7.3, 0.0), rot=-8); put('pallet', (7.65, 7.25, 0.144), rot=3); put('wheelbarrow', (0.4, 8.6), rot=115); put('tyre_stack', (8.9, 6.2), rot=40)
    # the shed and what leans on it
    put('shed_small', (-7.2, 10.2), rot=-25)
    put('ladder', (-5.55, 10.05), rot=65); put('bicycle', (-8.6, 8.1), rot=65, tilt=(0, 0)); put('bench', (-4.6, 11.6), rot=-25); put('backpack', (-4.0, 11.0), rot=140)
    put('firewood_stack', (-9.5, 11.9), rot=-25); put('chopping_block', (-10.2, 9.4), rot=30)
    put('gull_standing', (-7.0, 10.3, 2.22), rot=120, tilt=(0, 0))
    # the fence, the gate, the board, the post
    for i in range(-5, 6):
        if i in (1,):
            continue
        put('fence_section' if i < 4 else 'fence_wire', (i * 3.0 + 0.2, 13.5), rot=0)
    put('gate', (3.2, 13.5), rot=0)
    put('crow', (9.25, 13.5, 1.12), rot=200); put('songbird', (-2.8, 13.5, 1.16), rot=160); put('songbird', (-2.2, 13.46, 1.02), rot=40)
    put('strip_name_board', (9.6, 10.6), rot=-12); put('signpost', (1.6, 10.3), rot=30); put('mailbox', (2.4, 12.9), rot=180)
    put('picnic_table', (11.5, 12.0, -0.02), rot=20)
    # beyond the fence: the wrecks, a tent, sheep
    put('wreck_tractor', (-3.5, 17.5, -0.02), rot=145); put('wreck_car', (7.0, 19.0, -0.02), rot=-60)
    put('tent', (13.5, 17.0, -0.02), rot=40); put('campfire_ring', (11.0, 15.6, -0.02))
    for (x, y, r) in [(-9, 22, 30), (-6.5, 24, 200), (-11, 26, 120), (-1, 26, 300)]:
        put('sheep', (x, y, -0.02), rot=r)
    put('rabbit', (5.3, 10.4, -0.02), rot=250); put('burrow', (6.6, 11.6, -0.02), rot=200)
    scatter(rng, 'tussock_a', 40, (-14, 14, 8.3, 13.0), z=-0.02); scatter(rng, 'tussock_b', 14, (-14, 14, 8.3, 12.5), z=-0.02)
    scatter(rng, 'pebbles_a', 10, (-8, 8, 1.0, 8.0)); scatter(rng, 'rock_small', 5, (-10, 10, 8.4, 12))
    scatter(rng, 'tussock_a', 60, (-25, 25, 14, 30), z=-0.02, scale=(1.0, 1.6))
    put('butterfly_a', (0.9, 9.0, 0.7), rot=30, tilt=(10, 15)); put('butterfly_b', (-1.3, 9.7, 0.5), rot=200, tilt=(-10, 20))
    for (x, y, n, s) in [(-16, 30, 'tree_birch', 1.0), (-8, 34, 'tree_oak', 1.0), (3, 36, 'tree_birch', 1.1), (12, 33, 'tree_spruce', 1.0), (20, 30, 'tree_oak', 0.9), (-24, 33, 'tree_spruce', 1.1),
                         (27, 36, 'tree_birch', 1.0), (-2, 42, 'tree_spruce', 1.2), (16, 44, 'tree_spruce', 1.1), (-14, 44, 'tree_oak', 1.1)]:
        tree(n, (x, y, -0.02), rot=rng.uniform(0, 6), scale=s)
    R.camera((0.6, -1.6, EYE), (-0.6, 9.0, 0.75), lens=24)
    return R.render(path or os.path.join(DOCS, 'scene_apron_corner.png'), res=res, samples=samples)


def beach(path=None, res=(1600, 900), samples=128):
    """a beach at the waterline: a boat pulled up, a jetty's posts, the strandline, and the animals of a shore"""
    reset((34, 150), exposure=-1.5)
    rng = np.random.default_rng(5)
    h = lambda x, y: -0.045 * (y - 5.0) if y > 5.0 else 0.012 * (5.0 - y) ** 1.3 * 0.2
    R.ground(C.texset('_m_beach_sand', 'beach_sand'), size=240, uv_tile=3.0, heights=h, res=1)
    R.water(size=900, at=(0, 0, -0.16))          # the waterline at y = 8.6
    zz = lambda x, y: h(x, y)
    P = lambda id, x, y, rot=0.0, scale=1.0, dz=0.0, tilt=(0, 0): put(id, (x, y, h(x, y) + dz), rot=rot, scale=scale, tilt=tilt)
    P('rowboat', 2.6, 6.2, rot=205, dz=0.02); P('rope_coil', 1.2, 4.4, rot=40); P('bucket', 1.5, 5.2); P('crate_wood', 4.6, 4.9, rot=30)
    for i, y in enumerate((7.2, 9.4, 11.6, 13.8)):
        P('jetty_post', -3.2, y, rot=i * 70, dz=-0.1 * i); P('jetty_post', -4.9, y + 0.1, rot=i * 50 + 20, dz=-0.1 * i)
    P('gull_standing', -3.2, 9.4, rot=200, dz=1.42 - 0.1); P('gull_standing', -4.9, 13.9, rot=120, dz=1.42 - 0.3)
    P('gull_standing', 0.3, 7.6, rot=250); P('gull_standing', 1.1, 8.1, rot=140); P('gull_standing', 6.6, 7.9, rot=200)
    put('gull_flying', (3.0, 13.0, 3.4), rot=70, tilt=(0, 12)); put('gull_flying', (-6.0, 20.0, 5.5), rot=200, tilt=(0, -10)); put('gull_flying', (9.0, 26.0, 7.0), rot=120, tilt=(0, 8))
    P('buoy_washed', -0.9, 5.4, rot=80); P('driftwood_a', -2.0, 3.3, rot=20); P('driftwood_b', 3.6, 3.0, rot=120); P('driftwood_plank', 0.7, 2.6, rot=65)
    P('driftwood_a', 7.5, 6.3, rot=100, scale=1.2)
    for x in np.arange(-9, 11, 1.5):
        P('wrack_line', x + rng.uniform(-0.3, 0.3), 7.5 + 0.25 * math.sin(x * 0.9) + rng.uniform(-0.1, 0.1), rot=rng.uniform(-15, 15), dz=0.0)
    scatter(rng, 'seaweed_clump', 14, (-8, 9, 6.6, 8.3), z=zz); scatter(rng, 'shells_scatter', 12, (-6, 8, 2.0, 7.5), z=zz)
    scatter(rng, 'shell_scallop', 14, (-3, 4, 1.2, 5.0), z=zz); scatter(rng, 'shell_whelk', 10, (-3, 4, 1.2, 5.0), z=zz)
    scatter(rng, 'pebbles_a', 16, (-8, 9, 1.5, 8.2), z=zz); scatter(rng, 'pebbles_b', 8, (-8, 9, 5.0, 8.5), z=zz); scatter(rng, 'starfish', 5, (-2, 6, 7.2, 8.3), z=zz)
    P('starfish', 0.2, 2.2, rot=30); P('crab', -0.5, 2.9, rot=200); P('crab', 1.9, 3.4, rot=80); P('crab', 3.2, 7.0, rot=300); P('feather', 0.9, 1.9, rot=40)
    P('rock_moss_a', 6.2, 3.8, rot=30); P('rock_small', 5.4, 3.2); P('rock_moss_b', -6.5, 5.6, rot=80); P('bones', -3.6, 2.4, rot=140)
    P('decal_footprints', -0.4, 1.4, rot=95, dz=0.0); P('decal_footprints', 0.0, 2.4, rot=80); P('decal_footprints', 0.6, 3.5, rot=70); P('decal_tyre_track', 6.0, 1.8, rot=20)
    P('campfire_ring', -5.2, 1.6); P('decal_scorch', -5.2, 1.6, dz=-0.0); P('picnic_table', -8.0, 3.2, rot=70); P('backpack', -4.3, 2.3, rot=220); P('tent', 9.5, 2.5, rot=-50)
    put('seal_on_rock', (5.5, 14.5, -0.42), rot=215); put('seal_on_rock', (-11.0, 21.0, -0.45), rot=120, scale=0.9)
    put('heron', (9.2, 10.3, h(9.2, 10.3)), rot=110); put('duck', (0.6, 12.4, -0.16), rot=60); put('duck', (1.6, 12.9, -0.16), rot=100); put('duck', (-0.6, 15.0, -0.16), rot=20)
    put('dragonfly', (1.3, 3.0, 0.9), rot=40, tilt=(0, 10))
    scatter(rng, 'tussock_b', 20, (-12, 12, -3, 1.2), z=zz, scale=(1.0, 1.5)); scatter(rng, 'tussock_a', 10, (-12, 12, -3, 0.8), z=zz, scale=(1.0, 1.5))
    R.camera((0.2, -1.4, EYE + h(0.2, -1.4)), (0.9, 8.5, 0.35), lens=24)
    return R.render(path or os.path.join(DOCS, 'scene_beach.png'), res=res, samples=samples)


def forest(path=None, res=(1600, 900), samples=160):
    """a forest floor: what lies under spruce and birch, a path through it, and who lives there"""
    reset((40, 160), strength=0.3, exposure=-0.9)
    rng = np.random.default_rng(8)
    R.ground(C.texset('_m_forest_floor', 'forest_floor'), size=300, uv_tile=3.0)
    for i in range(7):
        put('decal_footpath', (0.4 + 0.35 * math.sin(i * 0.8), 0.5 + i * 3.6, 0), rot=90 + 8 * math.cos(i * 0.8))
    clear = lambda x, y: abs(x - 0.4) > 0.5
    scatter(rng, 'twig_a', 40, (-7, 7, 0.5, 14), keep=clear); scatter(rng, 'twig_b', 22, (-7, 7, 0.5, 14), keep=clear); scatter(rng, 'pine_cone', 40, (-5, 5, 0.3, 9), keep=clear)
    scatter(rng, 'spruce_cone', 30, (-5, 5, 0.3, 9), keep=clear); scatter(rng, 'leaves_scatter', 30, (-7, 7, 0.5, 14)); scatter(rng, 'leaf_pile', 8, (-7, 7, 2, 14), keep=clear)
    scatter(rng, 'pebbles_b', 6, (-6, 6, 1, 12), keep=clear); scatter(rng, 'rock_small', 8, (-7, 7, 1, 14), keep=clear); scatter(rng, 'tussock_a', 30, (-9, 9, 2, 20), keep=clear)
    put('branch_fallen', (-2.2, 3.4), rot=25); put('branch_fallen', (3.6, 7.0), rot=140); put('rock_moss_a', (1.9, 3.3), rot=60); put('rock_moss_b', (-3.2, 6.2), rot=10)
    put('rock_moss_a', (-4.6, 3.6), rot=200, scale=1.4)
    for (id, x, y) in [('mushroom_agaric', -0.7, 1.7), ('mushroom_agaric', -1.1, 2.1), ('mushroom_bolete', 1.3, 2.0), ('mushroom_chanterelle', 0.95, 1.3), ('mushroom_chanterelle', 1.5, 1.45),
                       ('mushroom_inkcap', -0.5, 2.9), ('mushroom_bolete', -2.6, 4.4), ('mushroom_agaric', 2.6, 4.2), ('mushroom_inkcap', 2.3, 2.7)]:
        put(id, (x, y), rot=rng.uniform(0, 360), scale=1.25)
    put('anthill', (3.4, 5.4), rot=20); put('burrow', (-1.9, 5.6), rot=170); put('rabbit', (-1.5, 4.6), rot=140); put('bird_nest', (1.75, 3.25, 0.3), rot=0)
    put('antler_shed', (-0.9, 1.25), rot=30); put('bones', (2.9, 8.6), rot=70); put('feather', (0.1, 1.2), rot=60); put('feather', (1.6, 1.0), rot=200)
    put('songbird', (-2.35, 3.3, 0.14), rot=120); put('songbird', (0.9, 6.2), rot=10); put('crow', (4.4, 9.4), rot=250)
    put('butterfly_a', (0.9, 1.9, 0.8), rot=30, tilt=(10, 20)); put('butterfly_b', (-0.4, 2.6, 1.0), rot=250, tilt=(-15, 10)); put('butterfly_a', (-1.6, 3.9, 0.6), rot=120, tilt=(0, -20))
    put('fox', (4.6, 12.5), rot=110); put('deer_standing', (-3.6, 15.5), rot=215); put('deer_grazing', (-6.2, 17.5), rot=150); put('deer_grazing', (-1.2, 19.5), rot=250)
    put('firewood_stack', (5.9, 6.6), rot=70); put('chopping_block', (4.9, 4.6), rot=200); put('backpack', (2.25, 3.0), rot=250); put('signpost', (-0.9, 8.6), rot=100)
    tree('log_fallen', (-3.0, 9.0), rot=0.5); tree('stump', (2.9, 6.2), rot=1.0)
    for _ in range(46):
        x, y = rng.uniform(-28, 28), rng.uniform(4, 60)
        if abs(x - 0.4) < 2.2 + 0.02 * y or (abs(x + 3.5) < 5 and 12 < y < 22) or (y < 8 and abs(x) < 4.5):
            continue
        r = rng.random()
        tree('tree_spruce' if r < 0.5 else 'tree_pine' if r < 0.75 else 'tree_birch', (x, y), rot=rng.uniform(0, 6), scale=rng.uniform(0.85, 1.2))
    R.camera((0.3, -0.9, EYE), (0.2, 7.0, 0.55), lens=24)
    return R.render(path or os.path.join(DOCS, 'scene_forest_floor.png'), res=res, samples=samples)


SCENES = dict(apron=apron, beach=beach, forest=forest)


def run(names=None):
    os.makedirs(DOCS, exist_ok=True)
    for n in names or list(SCENES):
        print('scene', n, SCENES[n](), flush=True)
