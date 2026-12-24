# Sky Runner props: the Blender side of the Quest detail props: materials on the two shared atlases, the builder's
# models as Blender objects, art/blender/props.blend, and the export into art/export/quest/props/ (one GLB per model
# and LOD, a sidecar each, props.json). Run with Blender 5.3 from the command line:
#   blender --background --python art/scripts/env_props_build.py -- all            # build, save props.blend, export
#   blender --background --python art/scripts/env_props_build.py -- count          # triangle counts only
import bpy, os, sys, json, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import env_common as C
import env_props_atlas as A
import env_props_lib as L
import env_props_models as M
import env_props_models_b, env_props_models_c, env_props_decalmodels      # noqa: they register their models

BLEND = os.path.join(C.ROOT, 'art', 'blender', 'props.blend')
OUT = A.OUT
VERSION = 1
MATS = ['props.Opaque', 'props.Cutout', 'props.Decal']
COLL = 'props'


EXTRA_MATS = []          # review renders add a fourth material here (see env_props_lib.B.review)


def materials():
    if 'props.Opaque' in bpy.data.materials and bpy.data.materials['props.Opaque'].use_nodes and len(bpy.data.materials['props.Opaque'].node_tree.nodes) > 3:
        return [bpy.data.materials[m] for m in MATS]
    img = lambda f, cs, a=False: C.image(os.path.join(A.TEXDIR, f), cs, a)
    col = img('props_color.png', 'sRGB', True)
    nrm = img('props_normal.png', 'Non-Color'); orm = img('props_orm.png', 'Non-Color')
    mo = C.pbr('props.Opaque', col, orm, nrm, tint=True)
    mc = C.pbr('props.Cutout', col, orm, nrm, alpha_clip=True, double=True, tint=True)
    md = C.pbr('props.Decal', img('props_decals_color.png', 'sRGB', True), tint=True, rough=0.85)
    nt = md.node_tree
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE'); bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    try:
        md.surface_render_method = 'BLENDED'
    except Exception:
        pass
    return [mo, mc, md]


def to_objects(b, name, coll):
    """the builder's nodes as mesh objects: the root named `name`, the child nodes `name.<node>` parented to it"""
    mats = materials() + EXTRA_MATS
    data = b.finish()
    root = None
    objs = []
    for nn in sorted(data, key=lambda k: (k != '', k)):
        d = data[nn]
        on = name if nn == '' else f'{name}.{nn}'
        old = bpy.data.objects.get(on)
        if old is not None:
            me0 = old.data; bpy.data.objects.remove(old)
            if me0.users == 0:
                bpy.data.meshes.remove(me0)
        P = d['P'] - np.asarray(d['pivot'])[None]
        F = d['F']
        me = bpy.data.meshes.new(on)
        me.from_pydata([tuple(p) for p in P], [], [tuple(f[0]) for f in F])
        uv = np.array([c for f in F for c in f[1]], np.float32)
        lay = me.uv_layers.new(name='UVMap'); lay.data.foreach_set('uv', uv.ravel())
        lidx = np.array([i for f in F for i in f[0]], np.int64)
        wl = me.uv_layers.new(name='Wind'); wl.data.foreach_set('uv', d['W'][lidx].astype(np.float32).ravel())
        me.uv_layers['UVMap'].active_render = True; me.uv_layers.active = me.uv_layers['UVMap']
        ca = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        ca.data.foreach_set('color', np.concatenate([d['C'], np.ones((len(P), 1))], 1).astype(np.float32).ravel())
        used = sorted({f[2] for f in F})
        for mi in used:
            me.materials.append(mats[mi])
        me.polygons.foreach_set('material_index', [used.index(f[2]) for f in F])
        me.polygons.foreach_set('use_smooth', [True] * len(F))
        me.update()
        if getattr(b, 'weld', False):            # smooth across the seams and poles of rounded parts, but not over real edges
            vn = np.zeros(len(P) * 3, np.float32); me.vertex_normals.foreach_get('vector', vn); vn = vn.reshape(-1, 3)
            groups = {}
            for i, q in enumerate(np.round(P * 20000).astype(int)):
                groups.setdefault(tuple(q), []).append(i)
            out = vn.copy()
            for ix in groups.values():
                if len(ix) > 1:
                    N = vn[ix]; S = (N @ N.T > 0.25) @ N
                    out[ix] = S / np.maximum(np.linalg.norm(S, axis=1, keepdims=True), 1e-9)
            me.normals_split_custom_set_from_vertices([tuple(map(float, v)) for v in out])
        if d['NUP'].any():
            vn = np.zeros(len(P) * 3, np.float32); me.vertex_normals.foreach_get('vector', vn)
            vn = vn.reshape(-1, 3); vn[d['NUP']] = (0, 0, 1)
            me.normals_split_custom_set_from_vertices([tuple(map(float, v)) for v in vn])
        o = bpy.data.objects.new(on, me)
        coll.objects.link(o)
        if nn == '':
            root = o
        else:
            o.location = d['pivot']
        objs.append((nn, o))
    if root is None:                         # every part is in a child node: an empty mesh root keeps the hierarchy
        me = bpy.data.meshes.new(name)
        root = bpy.data.objects.new(name, me); coll.objects.link(root)
    for nn, o in objs:
        if o is not root:
            o.parent = root
    return root


def build_one(id, lod, coll):
    b = M.build(id, lod)
    return to_objects(b, f'{id}_LOD{lod}', coll), b


def count():
    rows = {}
    for id, a in M.ASSETS.items():
        rows[id] = [M.build(id, l).tris() for l in range(a['lods'])]
    return rows


def tris_of(root):
    return sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in [root] + list(root.children_recursive) if o.type == 'MESH')


def export_one(root, path):
    """a root and its child nodes to one GLB: no images (the materials keep their names; the atlases are shared)"""
    objs = [root] + list(root.children_recursive)
    names = {o: o.name for o in objs}
    for o in objs:
        if o is not root:
            o.name = names[o].split('.', 1)[1]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.hide_viewport = False; o.hide_set(False); o.select_set(True)
    bpy.context.view_layer.objects.active = root
    os.makedirs(os.path.dirname(path), exist_ok=True)
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_visible=False, export_extras=False, export_yup=True,
                                  export_apply=True, export_image_format='NONE', export_texcoords=True, export_normals=True, export_tangents=False,
                                  export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
                                  export_morph=False, export_vertex_color='NAME', export_vertex_color_name='tint', export_attributes=False,
                                  export_draco_mesh_compression_enable=False)
    finally:
        for o in objs:
            o.name = names[o]
    return path


def gl(v):
    """Blender (Z up) -> glTF (Y up)"""
    return [round(float(v[0]), 4), round(float(v[2]), 4), round(float(-v[1]), 4)]


def bounds(root):
    P = np.array([o.matrix_world @ v.co for o in [root] + list(root.children_recursive) if o.type == 'MESH' for v in o.data.vertices])
    lo, hi = P.min(0), P.max(0)
    c = (lo + hi) / 2
    return dict(min=gl((lo[0], hi[1], lo[2])), max=gl((hi[0], lo[1], hi[2])), centre=gl(c), radius=round(float(np.linalg.norm(P - c, axis=1).max()), 3),
                height=round(float(hi[2]), 3), footprint=round(float(np.hypot(P[:, 0], P[:, 1]).max()), 3),
                size=[round(float(hi[0] - lo[0]), 3), round(float(hi[2] - lo[2]), 3), round(float(hi[1] - lo[1]), 3)])


MAT_INFO = {
    'props.Opaque': dict(color='../textures/props_color.png', normal='../textures/props_normal.png', orm='../textures/props_orm.png', alpha='OPAQUE',
                         alpha_cutoff=None, double_sided=False, base_color_factor=None),
    'props.Cutout': dict(color='../textures/props_color.png', normal='../textures/props_normal.png', orm='../textures/props_orm.png', alpha='MASK',
                         alpha_cutoff=0.5, double_sided=True, base_color_factor=None),
    'props.Decal': dict(color='../textures/props_decals_color.png', normal=None, orm=None, alpha='BLEND', alpha_cutoff=None, double_sided=False,
                        base_color_factor=None),
}


def distances(a, bd):
    r = bd['radius']
    l0 = a['lod0_to'] or int(round(8 + 14 * r))
    cull = a['cull'] or int(round(max(l0 * 2.5, 30 + 90 * r)))
    d = dict(lod0_to_m=l0, cull_m=cull)
    if a['lods'] > 1:
        d['lod1_to_m'] = cull
    d['note'] = 'no impostor: the last LOD is drawn to the cull distance, then the prop is dropped (fade by density)'
    return d


def placement(a):
    p = dict(places=a['places'], biomes=a['biomes'], per_100m2=a['per100'], min_spacing_m=a['spacing'], align=a['align'], contact_shade=a['shade'])
    if a['cluster']:
        p['cluster'] = dict(count=[a['cluster'][0], a['cluster'][1]], radius_m=a['cluster'][2])
    if a['near']:
        p['near'] = a['near']
    if a['note']:
        p['note'] = a['note']
    return p


def export_all(ids=None):
    bpy.ops.wm.read_homefile(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    top = C.coll(COLL)
    fams = {}
    rows = {}
    for id, a in M.ASSETS.items():
        if ids and id not in ids:
            continue
        fc = fams.get(a['family'])
        if fc is None:
            fc = fams[a['family']] = C.coll('props_' + a['family'], top)
        ac = bpy.data.collections.new('A_' + id); fc.children.link(ac)
        d = os.path.join(OUT, id)
        lods = []; b0 = None; bd0 = None
        for lod in range(a['lods']):
            root, b = build_one(id, lod, ac)
            export_one(root, os.path.join(d, f'{id}_lod{lod}.glb'))
            kids = [o for o in root.children_recursive]
            row = dict(file=f'{id}_lod{lod}.glb', node=f'{id}_LOD{lod}', triangles=tris_of(root),
                       vertices=sum(len(o.data.vertices) for o in [root] + kids), materials=sorted({s.material.name for o in [root] + kids for s in o.material_slots}))
            if kids:
                row['child_nodes'] = [o.name.split('.', 1)[1] for o in kids]
            if lod == 0:
                b0 = b; bd0 = bounds(root)
            else:
                row['share_of_lod0'] = round(row['triangles'] / max(1, lods[0]['triangles']), 2)
                root.hide_render = True; root.hide_viewport = True
                for o in kids:
                    o.hide_render = True; o.hide_viewport = True
            lods.append(row)
        mats = sorted({m for l in lods for m in l['materials']})
        side = dict(name=id, version=VERSION, family=a['family'], what=a['what'],
                    frame='glTF: +Y up, metres; the origin on the ground under the prop (flying animals: at the body); Unity (glTFast) mirrors X',
                    height_m=bd0['height'], size_m=bd0['size'], bounding_radius_m=bd0['radius'], bounding_centre_gltf=bd0['centre'],
                    footprint_radius_m=bd0['footprint'], bounds_gltf=dict(min=bd0['min'], max=bd0['max']), lods=lods, lod_distances=distances(a, bd0),
                    materials={m: MAT_INFO[m] for m in mats},
                    vertex_data=dict(COLOR_0='tint: multiplies the base colour (alpha 1); it carries each part\'s colour and a baked contact shade near the ground',
                                     TEXCOORD_0='atlas UV', TEXCOORD_1='motion: x = weight 0 to 1 (wind sway or the animation\'s reach), y = phase 0 to 1 per part',
                                     normals='smooth where vertices are shared; the cards lying on the ground point up'),
                    wind=dict(channel='TEXCOORD_1 (Unity: mesh.uv2)', weight=a['sway'] or 0.0, mode='ground' if a['sway'] else 'none'),
                    placement=placement(a))
        if a['anim']:
            side['animation'] = a['anim']
        if b0.pivots:
            side['pivots_gltf'] = {k: gl(v) for k, v in b0.pivots.items()}
        ex = getattr(a['fn'], 'extra', None)
        if ex:
            side.update(ex)
        json.dump(side, open(os.path.join(d, f'{id}.json'), 'w'), indent=1)
        rows[id] = dict(folder=f'{id}/', family=a['family'], what=a['what'], triangles=[l['triangles'] for l in lods], height_m=bd0['height'], size_m=bd0['size'],
                        materials=mats, lod_distances=side['lod_distances'], wind_weight=a['sway'] or 0.0, placement=side['placement'],
                        **({'animation': a['anim']} if a['anim'] else {}), **({'child_nodes': lods[0]['child_nodes']} if 'child_nodes' in lods[0] else {}))
        print('exported', id, rows[id]['triangles'], flush=True)
    if ids:
        # some models only: the index keeps the others as they are
        write_index({**json.load(open(os.path.join(OUT, 'props.json')))['props'], **rows})
    if not ids:
        write_index(rows)
        os.makedirs(os.path.dirname(BLEND), exist_ok=True)
        for im in bpy.data.images:
            if im.filepath:
                im.filepath = bpy.path.relpath(im.filepath, start=os.path.dirname(BLEND))
        bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    return rows


def write_index(rows):
    fam = {}
    for id, r in rows.items():
        fam.setdefault(r['family'], []).append(id)
    places = {}
    biomes = {}
    for id, r in rows.items():
        for p in r['placement']['places']:
            places.setdefault(p, []).append(id)
        if r['family'] != 'decal':
            for bm in r['placement']['biomes']:
                biomes.setdefault(bm, []).append(id)
    cells = {n: dict(uv=[round(v, 5) for v in A.cell_rect(n)], alpha=A.is_cutout(n)) for n in A.CELLS}
    decals = {n: dict(model=f'decal_{n}', uv=[round(v, 5) for v in A.decal_rect(n)], px=list(d[0]), size_m=list(d[1]), what=d[2], places=d[3],
                      repeats_along_length=n in ('footpath', 'tyre_track', 'line_yellow', 'line_white_dash', 'hold_short')) for n, d in A.DECALS.items()}
    idx = dict(version=VERSION,
               about='Sky Runner detail props and wildlife for the Quest 3 build: made by art/scripts/env_props_*.py; see README.md here. Not used by the web game. '
                     'The placement rules are suggestions; nothing here changes world generation.',
               textures=dict(props=dict(color='textures/props_color.png', normal='textures/props_normal.png', orm='textures/props_orm.png', size_px=[A.SIZE, A.SIZE],
                                        aux_size_px=[A.SIZE // 2, A.SIZE // 2], grid=A.GRID, note='rows 0-5 opaque swatches, rows 6-7 alpha-cut cards'),
                             decals=dict(color='textures/props_decals_color.png', size_px=[A.SIZE, A.SIZE], note='straight alpha, alpha-blended on the ground')),
               materials=MAT_INFO, uv_frame='uv rects are [u0, v0, u1, v1] with v up (Blender, Unity); glTF stores v down',
               atlas_cells=cells, decals=decals, families={k: sorted(v) for k, v in sorted(fam.items())},
               by_place={k: sorted(v) for k, v in sorted(places.items())}, by_biome={k: sorted(v) for k, v in sorted(biomes.items())},
               totals=dict(models=len(rows), triangles_lod0=sum(r['triangles'][0] for r in rows.values()),
                           triangles_last_lod=sum(r['triangles'][-1] for r in rows.values())),
               props=dict(sorted(rows.items())))
    json.dump(idx, open(os.path.join(OUT, 'props.json'), 'w'), indent=1)


if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    cmd = argv[0] if argv else 'count'
    if cmd == 'count':
        tot = [0, 0]
        for id, t in count().items():
            print(f'{id:24s} {M.ASSETS[id]["family"]:10s} {t}')
            tot[0] += t[0]; tot[1] += t[-1]
        print('total', tot, len(M.ASSETS))
    elif cmd == 'all':
        export_all(argv[1:] or None)
