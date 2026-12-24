# Sky Runner environment: the plants for the native Quest 3 build (docs/QUEST3_PLAN.md), into art/export/quest/env/.
# Not used by the web game. Every tree and bush of the islands and the biomes, and the whole flora set, at Quest sizes:
#   LOD0  trees 1.5-4k triangles, bushes under 1.5k, ground cover under 300 (the web model where it fits; else its
#         foliage cards thinned: a share of them kept, each grown so the crown keeps its cover; bark kept)
#   LOD1  about 40% of LOD0, the same way (the flora set's own LOD1s are built to that already); the palms keep
#         the web LOD1 (every frond as one card, 11-14% of LOD0), as thinning a crown of a dozen fronds leaves it bare
# Per plant, art/export/quest/env/<name>/:
#   <name>_lod0.glb, <name>_lod1.glb   one mesh node each (<name>_LOD0 / _LOD1), materials by name, no images (the
#                                      shared atlases are in ../textures/, the sidecar says which map is which);
#                                      COLOR_0 tint, TEXCOORD_0 atlas UV, TEXCOORD_1 wind (x weight, y phase)
#   <name>_impostor.png, _impostor_normal.png, _impostor_top.png   the web game's impostor pictures (front and side
#                                      halves; top: albedo and normal halves), see the sidecar's 'impostor'
#   <name>.json                        the sidecar: triangles and materials per LOD, alpha cut-off, bounds, height,
#                                      wind channel, suggested LOD distances, biomes
# and art/export/quest/env/flora.json (every plant, and which to use for each biome model of src/data/biomes.js),
# art/export/quest/env/textures/ (the atlases, PNG).
# Run inside Blender (art/blender/environment.blend) after env_flora's build:
#   import env_flora_quest as Q; Q.export_all()
import bpy, bmesh, math, os, json, shutil, re
import numpy as np
from mathutils import Vector
import env_common as C

OUT = os.path.join(C.ROOT, 'art', 'export', 'quest', 'env')
QC = 'quest_env'
VERSION = 1

# name: (kind, what, biomes, habitat, source script, web file)
NEW = {
    'grass_meadow': ('groundcover', 'lush meadow grass tuft, 0.6 m', ['temperate', 'boreal', 'tundra'], 'open meadow, clearings, verges'),
    'grass_tall': ('groundcover', 'tall seeding grass with nodding panicles and timothy spikes, 1 m', ['temperate', 'boreal'], 'field edges, unmown meadow'),
    'grass_dry': ('groundcover', 'dry golden grass with oat-like heads, 0.75 m', ['arid', 'temperate', 'tropical'], 'dry slopes, savanna, late summer fields'),
    'reeds_cattail': ('groundcover', 'reeds and cattails, 1.8 m', ['temperate', 'boreal', 'tropical'], 'wet shores, lake and river margins'),
    'flower_lupin': ('groundcover', 'lupins: blue, violet and pink spikes, 1 m', ['boreal', 'temperate'], 'roadsides, meadows, gravel'),
    'flower_daisy': ('groundcover', 'ox-eye daisies, 0.6 m', ['temperate'], 'meadows'),
    'flower_poppy': ('groundcover', 'red field poppies, 0.55 m', ['temperate', 'arid'], 'field margins, disturbed ground'),
    'flower_buttercup': ('groundcover', 'yellow meadow buttercups, 0.5 m', ['temperate', 'boreal'], 'damp meadows'),
    'flower_fireweed': ('groundcover', 'pink fireweed, 1.05 m', ['boreal', 'tundra', 'temperate'], 'clearings, burnt ground, forest edges'),
    'flower_heather': ('groundcover', 'flowering heather mound, 0.35 m', ['boreal', 'tundra', 'temperate'], 'moors, pine heath, rocky ground'),
    'clover_patch': ('groundcover', 'white and red clover patch, 0.2 m', ['temperate'], 'lawns, pasture, verges, airstrip edges'),
    'fern_moss': ('groundcover', 'lady ferns over a moss carpet, 0.7 m', ['boreal', 'temperate', 'tropical'], 'forest floor, shade, damp hollows'),
    'bush_berry': ('shrub', 'berry bush with red berries, 1.6 m', ['temperate', 'boreal'], 'forest edges, clearings'),
    'bush_rose': ('shrub', 'wild rose in flower, 1.7 m', ['temperate'], 'hedgerows, field edges'),
    'bush_juniper': ('shrub', 'common juniper column, 2.3 m', ['boreal', 'tundra', 'temperate'], 'pine heath, rocky pasture'),
    'sapling_birch': ('tree', 'young silver birch, 3.4 m', ['boreal', 'temperate'], 'forest edges, clearings, regrowth'),
    'sapling_spruce': ('tree', 'young Norway spruce, 2.6 m', ['boreal'], 'forest edges, understorey'),
    'log_fallen': ('deadwood', 'fallen mossy log, 4.2 m', ['boreal', 'temperate', 'tropical'], 'forest floor'),
    'stump': ('deadwood', 'weathered stump with roots, 0.55 m', ['boreal', 'temperate'], 'forest floor, clearings'),
    'stones_scatter': ('rock', 'nine lichen-spotted stones over 1.6 m', ['temperate', 'boreal', 'tundra', 'arid', 'tropical'], 'anywhere: meadows, shores, strip edges'),
    'tree_pine': ('tree', 'Scots pine (rebuilt), 22 m', ['temperate', 'boreal'], 'dry sandy and rocky ground, heath'),
}
# the islands' and biomes' existing trees and bushes (env_veg.py, env_biome.py)
OLD = {
    'palm_a': ('palm', 'coconut palm, 13 m', ['tropical'], 'beaches, coast'), 'palm_b': ('palm', 'coconut palm, leaning, 16 m', ['tropical'], 'beaches, coast'),
    'palm_c': ('palm', 'coconut palm, 18 m', ['tropical'], 'beaches, coast'), 'palm_d': ('palm', 'coconut palm, strong lean, 21 m', ['tropical'], 'beaches, coast'),
    'tree_rainforest': ('tree', 'rainforest emergent, 24 m', ['tropical'], 'rainforest'), 'tree_broadleaf': ('tree', 'tropical broadleaf, 14 m', ['tropical'], 'forest'),
    'tree_flowering': ('tree', 'flame tree in flower, 13 m', ['tropical'], 'villages, forest edges'),
    'shrub_round': ('shrub', 'round tropical shrub, 2.9 m', ['tropical'], 'open ground'), 'shrub_flowering': ('shrub', 'flowering tropical shrub, 2.7 m', ['tropical'], 'open ground'),
    'mangrove': ('tree', 'mangrove on prop roots, 7 m', ['tropical'], 'tidal shores'),
    'tree_oak': ('tree', 'oak, 19 m', ['temperate'], 'forest, open parkland'), 'tree_spruce': ('tree', 'Norway spruce, 21.5 m', ['boreal'], 'forest'),
    'tree_birch': ('tree', 'silver birch, 17 m', ['boreal'], 'forest, open ground'), 'tree_acacia': ('tree', 'umbrella thorn acacia, 9.3 m', ['arid', 'tropical'], 'savanna'),
    'shrub_hedge': ('shrub', 'hedgerow shrub, 3.4 m', ['temperate', 'tundra', 'boreal'], 'open ground, field edges'),
    'shrub_dry': ('shrub', 'dry grey-green scrub, 2.6 m', ['arid'], 'open dry ground'), 'cactus_saguaro': ('cactus', 'saguaro, 8.7 m', ['arid'], 'desert'),
}
# the trees that differ in outline and size (env_trees.py, art/blender/trees.blend: env_trees_run.py quest). Their simple level is their own LOD1.
TREES = {
    'tree_giant': ('tree', 'a giant that stands above the forest: buttress roots, a bare trunk, a flat broken crown, 45 m', ['tropical'], 'forest'),
    'tree_umbrella': ('tree', 'an umbrella: a slim trunk under one wide thin dome, 27 m', ['tropical'], 'forest'),
    'tree_pole': ('tree', 'a pole: very tall and slim, a small crown of broad leaves, 25 m', ['tropical'], 'forest'),
    'tree_spreading': ('tree', 'low and very wide, on heavy level limbs, 13 m', ['tropical'], 'forest'),
    'tree_forked': ('tree', 'a fork: two leaning stems, each with a round crown of its own, 21 m', ['tropical'], 'forest'),
    'tree_leaning': ('tree', 'a leaning trunk, its crown far out to one side, 16 m', ['tropical'], 'forest'),
    'tree_fig': ('tree', 'a strangler fig: a cage of roots for a trunk, hanging roots and props under a wide dark crown, 22 m', ['tropical'], 'forest'),
    'tree_vines': ('tree', 'a tall narrow tree hung with vines from top to foot, 30 m', ['tropical'], 'forest'),
    'tree_stilt': ('tree', 'on stilt roots, long narrow leaves in brushes at the ends of the branches, 12 m', ['tropical'], 'forest'),
    'tree_fern': ('tree', 'a tree fern: a dark trunk and a wheel of lacy fronds, 7 m', ['tropical'], 'forest'),
    'tree_tiered': ('tree', 'in storeys: flat tiers of leaves one above the other round a straight trunk, 22 m', ['tropical'], 'forest'),
    'tree_young_a': ('tree', 'a young forest tree, slim, its boughs still low, 10 m', ['tropical'], 'forest'),
    'tree_young_b': ('tree', 'a sapling of three stems, broad pale leaves, 6 m', ['tropical'], 'forest'),
    'tree_dead': ('tree', 'a dead standing trunk, silver, its top broken, 19 m', ['tropical'], 'forest'),
    'tree_oak_old': ('tree', 'an old oak: squat, a huge bole, crooked limbs, one of them dead, 14 m', ['temperate'], 'forest'),
    'tree_oak_tall': ('tree', 'a forest oak: tall and straight, a narrow high crown, 26 m', ['temperate'], 'forest'),
    'tree_spruce_tall': ('tree', 'a pillar: very tall, narrow from foot to top, 32 m', ['boreal'], 'forest'),
    'tree_spruce_broken': ('tree', 'a storm-worn spruce: ragged, bare on one side, two tops, 18 m', ['boreal'], 'forest'),
    'tree_pine_flat': ('tree', 'an old pine by the sea: a bent trunk, flat plates of needles, 15 m', ['temperate'], 'forest'),
    'tree_pine_mast': ('tree', 'a mast: a long bare trunk, a small pointed crown at the top, 30 m', ['boreal'], 'forest'),
    'tree_birch_clump': ('tree', 'three birch stems from one foot, spreading, 14 m', ['boreal'], 'forest'),
    'tree_birch_weeping': ('tree', 'a tall slender birch, leaning a little, its boughs hanging, 21 m', ['boreal'], 'forest'),
    'tree_acacia_low': ('tree', 'a low thorn tree of many stems, wider than it is high, 6 m', ['arid'], 'forest'),
    'tree_acacia_tall': ('tree', 'a tall thorn tree, two flat plates of leaves one over the other, 15 m', ['arid'], 'forest'),
}
BUDGET = dict(tree=(4000, 1500), palm=(4000, 1500), cactus=(4000, 1500), shrub=(1500, 0), groundcover=(300, 0), deadwood=(1500, 0), rock=(1500, 0))
# the biome models (src/data/biomes.js KINDS) and which Quest plant stands for each; the flora set fills in below them
KINDS = ['tree_rainforest', 'tree_broadleaf', 'palm_c', 'shrub_round', 'tree_oak', 'tree_pine', 'shrub_hedge', 'tree_spruce', 'tree_birch',
         'tree_acacia', 'cactus_saguaro', 'shrub_dry']
# what grows with what: per biome family, the flora set's plants by layer (for the VR build's scatter)
UNDER = {
    'tropical': dict(groundcover=['fern_moss', 'grass_dry'], shore=['reeds_cattail'], small=['log_fallen', 'stones_scatter']),
    'temperate': dict(groundcover=['grass_meadow', 'grass_tall', 'clover_patch', 'flower_daisy', 'flower_poppy', 'flower_buttercup', 'flower_lupin'],
                      forest_floor=['fern_moss'], shore=['reeds_cattail'], small=['bush_berry', 'bush_rose', 'bush_juniper', 'sapling_birch', 'log_fallen', 'stump',
                                                                                     'stones_scatter']),
    'boreal': dict(groundcover=['grass_meadow', 'flower_fireweed', 'flower_lupin', 'flower_heather', 'flower_buttercup'], forest_floor=['fern_moss'],
                   shore=['reeds_cattail'], small=['bush_juniper', 'bush_berry', 'sapling_spruce', 'sapling_birch', 'log_fallen', 'stump', 'stones_scatter']),
    'arid': dict(groundcover=['grass_dry'], small=['stones_scatter']),
    'tundra': dict(groundcover=['grass_meadow', 'flower_heather', 'flower_fireweed'], small=['bush_juniper', 'stones_scatter']),
}


def _is_alpha(m):
    return m is not None and m.use_nodes and any(n.type == 'BSDF_PRINCIPLED' and n.inputs['Alpha'].links for n in m.node_tree.nodes)


def _maps(m):
    """the image files behind a material's base colour, normal and ORM"""
    out = {}
    if m is None or not m.use_nodes:
        return out
    for n in m.node_tree.nodes:
        if n.type == 'TEX_IMAGE' and n.image:
            f = os.path.basename(n.image.filepath)
            k = 'color' if '_color' in f else 'normal' if '_normal' in f else 'orm' if '_orm' in f else 'other'
            out[k] = f
    return out


def _islands(bm, faces):
    parent = {}

    def find(a):
        while parent.get(a, a) != a:
            parent[a] = parent.get(parent[a], parent[a]); a = parent[a]
        return a
    for f in faces:
        vs = [v.index for v in f.verts]
        for v in vs:
            parent.setdefault(v, v)
        r0 = find(vs[0])
        for v in vs[1:]:
            r = find(v)
            if r != r0:
                parent[r] = r0
    groups = {}
    for f in faces:
        groups.setdefault(find(f.verts[0].index), []).append(f)
    return list(groups.values())


def thin(o, target, seed, grow=0.92):
    """keep a share of the foliage cards (connected islands of the alpha-cut materials) so the mesh comes to about
    `target` triangles, each kept card grown about its centre so the crown keeps its cover; bark untouched. Past
    that (a bark-heavy or card-less mesh), a decimate on the whole"""
    me = o.data
    fol = {i for i, m in enumerate(me.materials) if _is_alpha(m)}
    bm = bmesh.new(); bm.from_mesh(me)
    bm.faces.ensure_lookup_table(); bm.verts.ensure_lookup_table()
    tri = lambda fs: sum(len(f.verts) - 2 for f in fs)
    ff = [f for f in bm.faces if f.material_index in fol]
    T = tri(bm.faces); Tf = tri(ff); Tb = T - Tf
    keep = (target - Tb) / Tf if Tf else 1.0
    if Tf and keep < 0.98:
        keep = max(0.08, keep)
        rng = np.random.default_rng(seed)
        k = min(2.2, (1 / keep) ** 0.5 * grow)
        drop = []
        for isl in _islands(bm, ff):
            if rng.random() > keep:
                drop += isl
            else:
                vs = {v for f in isl for v in f.verts}
                c = sum((v.co for v in vs), Vector()) / len(vs)
                for v in vs:
                    v.co = c + (v.co - c) * k
        bmesh.ops.delete(bm, geom=drop, context='FACES_ONLY')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(me); bm.free()
    me.update()
    if C.tris(o) > target * 1.08:
        C.decimate(o, target)
    return C.tris(o)


def add_wind(o, mode):
    """the Wind UV layer (x weight, y phase per island), as env_flora's, for the plants built before it"""
    me = o.data
    if 'Wind' in me.uv_layers:
        return
    P = np.array([v.co for v in me.vertices])
    if mode == 'none':
        w = np.zeros(len(P))
    else:
        H = max(1e-3, P[:, 2].max())
        r = np.hypot(P[:, 0], P[:, 1]); R = max(1e-3, np.percentile(r, 99))
        w = np.clip(0.35 * np.clip(P[:, 2] / H, 0, 1) ** 2 + 0.65 * np.clip(r / R, 0, 1) ** 1.5, 0, 1)
    bm = bmesh.new(); bm.from_mesh(me)
    ph = np.zeros(len(P))
    rng = np.random.default_rng(len(P))
    for isl in _islands(bm, list(bm.faces)):
        x = rng.random()
        for f in isl:
            for v in f.verts:
                ph[v.index] = x
    bm.free()
    lay = me.uv_layers.new(name='Wind')
    idx = np.zeros(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', idx)
    lay.data.foreach_set('uv', np.stack([w, ph], -1).astype(np.float32)[idx].ravel())
    me.uv_layers['UVMap'].active_render = True
    me.uv_layers.active = me.uv_layers['UVMap']


def quest_lods(name, kind):
    """q.<name>_LOD0 and q.<name>_LOD1 in the collection quest_env: copies of the web LODs, or thinned from LOD0"""
    qc = C.coll(QC)
    for lc in bpy.context.view_layer.layer_collection.children:
        if lc.collection.name == QC:
            lc.exclude = False
    src0 = bpy.data.objects[f'{name}.{name}_LOD0']
    src1 = bpy.data.objects[f'{name}.{name}_LOD1']
    out = []
    b0, _ = BUDGET[kind]
    for lod in (0, 1):
        qn = f'q.{name}_LOD{lod}'
        old = bpy.data.objects.get(qn)
        if old is not None:
            me = old.data; bpy.data.objects.remove(old); bpy.data.meshes.remove(me)
        src = src0
        if lod == 1 and (name in NEW or name in TREES or kind == 'palm'):
            src = src1          # the flora set's own LOD1; the palms' web LOD1 (one card per frond: thinning drops whole fronds)
        o = bpy.data.objects.new(qn, src.data.copy())
        qc.objects.link(o)
        o.matrix_world = src.matrix_world.copy()
        t0 = C.tris(src0)
        if lod == 0 and t0 > b0:
            thin(o, int(b0 * 0.95), 11)
        elif lod == 1 and name not in NEW and name not in TREES and kind != 'palm':
            thin(o, int(round(0.4 * min(t0, b0 * 0.95))), 12, grow=0.88)
        add_wind(o, 'none' if kind in ('deadwood', 'rock') else 'tree')
        out.append(o)
    return out


def export_obj(o, path, node_name):
    """one object to a GLB: no images (the materials keep their names; the atlases are shared files)"""
    old = o.name
    o.name = node_name
    vl = bpy.context.view_layer
    hid = (o.hide_viewport, o.hide_get(), o.hide_render)
    o.hide_viewport = False; o.hide_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); vl.objects.active = o
    os.makedirs(os.path.dirname(path), exist_ok=True)
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_visible=False, export_extras=False,
                                  export_yup=True, export_apply=True, export_image_format='NONE', export_texcoords=True, export_normals=True,
                                  export_tangents=False, export_materials='EXPORT', export_cameras=False, export_lights=False,
                                  export_animations=False, export_skins=False, export_morph=False, export_vertex_color='NAME',
                                  export_vertex_color_name='tint', export_attributes=False, export_draco_mesh_compression_enable=False)
    finally:
        o.name = old
        o.hide_viewport, _, o.hide_render = hid
        o.hide_set(hid[1])
    return path


def _bounds(o):
    P = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    lo, hi = P.min(0), P.max(0)
    c = (lo + hi) / 2
    rad = float(np.linalg.norm(P - c, axis=1).max())
    gl = lambda v: [round(float(v[0]), 3), round(float(v[2]), 3), round(float(-v[1]), 3)]      # Blender Z-up -> glTF Y-up
    return dict(min_gltf=gl(np.array([lo[0], hi[1], lo[2]])), max_gltf=gl(np.array([hi[0], lo[1], hi[2]])), centre_gltf=gl(c), radius_m=round(rad, 3),
                height_m=round(float(hi[2]), 3), footprint_radius_m=round(float(np.hypot(P[:, 0], P[:, 1]).max()), 3))


def lod_distances(kind, h):
    if kind == 'groundcover':
        return dict(lod0_to_m=10, lod1_to_m=25, impostor_to_m=50, note='ground cover: cull beyond the impostor distance; fade by density, not by alpha')
    if kind in ('shrub', 'deadwood', 'rock') or h < 4:
        return dict(lod0_to_m=22, lod1_to_m=60, impostor_to_m=300)
    l0 = int(round(25 + 1.2 * h))
    return dict(lod0_to_m=l0, lod1_to_m=3 * l0, impostor_to_m=2500)


def sidecar(name, kind, what, biomes, habitat, objs, imp):
    mats = {}
    lods = []
    for lod, o in enumerate(objs):
        ms = [s.material for s in o.material_slots if s.material]
        b = _bounds(o)
        lods.append(dict(file=f'{name}_lod{lod}.glb', node=f'{name}_LOD{lod}', triangles=C.tris(o), vertices=len(o.data.vertices),
                         materials=[m.name for m in ms], **({'bounds': b} if lod == 0 else {})))
        for m in ms:
            mp = _maps(m)
            mats[m.name] = dict(color=f'../textures/{os.path.splitext(mp["color"])[0]}.png' if 'color' in mp else None,
                                normal=f'../textures/{os.path.splitext(mp["normal"])[0]}.png' if 'normal' in mp else None,
                                orm=f'../textures/{os.path.splitext(mp["orm"])[0]}.png' if 'orm' in mp else None,
                                alpha='MASK' if _is_alpha(m) else 'OPAQUE', alpha_cutoff=0.5 if _is_alpha(m) else None, double_sided=_is_alpha(m),
                                base_color_factor=None if 'color' in mp else [round(v, 3) for v in _principled_col(m)])
    b0 = lods[0].pop('bounds')
    lods[1]['share_of_lod0'] = round(lods[1]['triangles'] / max(1, lods[0]['triangles']), 2)
    d = dict(name=name, version=VERSION, kind=kind, what=what, biomes=biomes, habitat=habitat,
             frame='glTF: +Y up, metres; origin at the plant\'s foot on the ground (rocks and logs sit on it, slightly sunk); Unity (glTFast) mirrors X',
             height_m=b0['height_m'], bounding_radius_m=b0['radius_m'], bounding_centre_gltf=b0['centre_gltf'],
             footprint_radius_m=b0['footprint_radius_m'], bounds_gltf=dict(min=b0['min_gltf'], max=b0['max_gltf']),
             lods=lods, lod_distances=lod_distances(kind, b0['height_m']), materials=mats,
             vertex_data=dict(COLOR_0='tint: multiplies the base colour (alpha 1)', TEXCOORD_0='atlas UV',
                              TEXCOORD_1='wind: x = sway weight, 0 where rooted (ground, trunk foot) to 1 at the tips; y = phase 0-1 per card or branch',
                              normals='authored for the front face; on the double-sided cards keep the same normal for the back face (do not flip)'),
             wind=dict(channel='TEXCOORD_1 (Unity: mesh.uv2 / UV1)', mode='none' if kind in ('deadwood', 'rock') else ('ground' if kind == 'groundcover' else 'tree')),
             impostor=imp)
    json.dump(d, open(os.path.join(OUT, name, f'{name}.json'), 'w'), indent=1)
    return d


def _principled_col(m):
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return list(n.inputs['Base Color'].default_value)[:3]
    return [1, 1, 1]


def export_all(names=None):
    imps = json.load(open(os.path.join(C.OUT, 'impostors', 'impostors.json')))
    everything = dict(NEW); everything.update(OLD); names = names or list(everything); everything.update(TREES)      # (the trees are in a file of their own: by name)
    tex = set()
    rows = {}
    for nm in names or list(everything):
        kind, what, biomes, habitat = everything[nm]
        objs = quest_lods(nm, kind)
        d = os.path.join(OUT, nm)
        os.makedirs(d, exist_ok=True)
        for lod, o in enumerate(objs):
            export_obj(o, os.path.join(d, f'{nm}_lod{lod}.glb'), f'{nm}_LOD{lod}')
            for s in o.material_slots:
                tex.update(_maps(s.material).values())
        imp = None
        if nm in imps:
            src = os.path.join(C.TEX, 'impostors')
            for sfx in ('', '_normal', '_top'):
                shutil.copy(os.path.join(src, f'{nm}_impostor{sfx}.png'), os.path.join(d, f'{nm}_impostor{sfx}.png'))
            I = imps[nm]
            imp = dict(albedo=f'{nm}_impostor.png', normal=f'{nm}_impostor_normal.png', top=f'{nm}_impostor_top.png', size_px=I['size_px'],
                       views=I['views'], quad_width_m=I['quad_width_m'], quad_height_m=I['quad_height_m'], plant_top_m=I['plant_top_m'],
                       origin=I['origin'], normal_space=I['normal_space'], top_views=I['top_views'], top_quad_m=I['top_quad_m'],
                       top_origin=I['top_origin'], mean_srgb=I['mean_srgb'], colour=I['colour'])
        sc = sidecar(nm, kind, what, biomes, habitat, objs, imp)
        rows[nm] = dict(folder=f'{nm}/', kind=kind, what=what, biomes=biomes, habitat=habitat, height_m=sc['height_m'],
                        triangles=[l['triangles'] for l in sc['lods']], materials=sorted(sc['materials']), impostor=imp is not None,
                        source='new (flora set)' if nm in NEW else 'new (env_trees.py)' if nm in TREES else 'the web game\'s model, Quest LODs')
    td = os.path.join(OUT, 'textures'); os.makedirs(td, exist_ok=True)
    for f in sorted(tex):
        stem = os.path.splitext(f)[0]
        shutil.copy(os.path.join(C.TEX, stem + '.png'), os.path.join(td, stem + '.png'))
    jp = os.path.join(OUT, 'flora.json')
    old = json.load(open(jp)) if os.path.exists(jp) else {}
    plants = old.get('plants', {}); plants.update(rows)
    by_biome = {}
    for b in ('tropical', 'temperate', 'boreal', 'arid', 'tundra'):
        by_biome[b] = dict(models=sorted(n for n, r in plants.items() if b in r['biomes'] and (n in OLD or n in TREES) or (n == 'tree_pine' and b in r['biomes'])),
                           **UNDER.get(b, {}))
    flora = dict(version=VERSION, about='Sky Runner plants for the Quest 3 build: made by art/scripts/env_flora*.py and env_veg/env_biome.py; '
                                         'see README.md here. Not used by the web game.',
                 textures=sorted({os.path.splitext(f)[0] + '.png' for f in tex} | set(old.get('textures', []))),
                 kinds={k: dict(quest=k, note='src/data/biomes.js KINDS model' + (' (rebuilt in this set)' if k == 'tree_pine' else '')) for k in KINDS},
                 by_biome=by_biome, plants=dict(sorted(plants.items())))
    json.dump(flora, open(jp, 'w'), indent=1)
    return {n: r['triangles'] for n, r in rows.items()}
