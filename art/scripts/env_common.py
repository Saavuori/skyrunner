# Sky Runner environment: shared Blender helpers (file, collections, meshes, materials, bake, export, verify).
# Frame: models are built in Blender's own frame (Z up, metres); the glTF exporter's +Y-up conversion turns that into
# the game frame (Y up). Blender -Y (the "front" of every building and boat bow) becomes game +Z; Blender +X stays +X.
# Every asset is a hierarchy under an empty named after it, standing on its origin at ground (or water) level.
# Objects are named '<asset>.<Node>' in Blender; the export strips the prefix, so the GLB holds plain node names.
import bpy, bmesh, math, os, json, struct, importlib, sys
import numpy as np
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
BLEND = os.path.join(ROOT, 'art', 'blender', 'environment.blend')
TEX = os.path.join(ROOT, 'art', 'textures', 'env')
BAKED = os.path.join(TEX, 'baked')
OUT = os.path.join(ROOT, 'assets', 'env')
DOCS = os.path.join(ROOT, 'docs', 'art', 'env')
SCRATCH = r"C:\Users\samps\AppData\Local\Temp\claude\s\683281121116\scratchpad"


def reload_all():
    for m in [m for m in list(sys.modules) if m.startswith('env_') and m != 'env_texlib']:
        importlib.reload(sys.modules[m])


# ---------------------------------------------------------------- file and collections
def new_file():
    bpy.ops.wm.read_homefile(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    os.makedirs(os.path.dirname(BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    return BLEND


def save():
    bpy.ops.wm.save_mainfile(compress=True)
    return os.path.getsize(bpy.data.filepath)


def include_all():
    """include every collection in the view layer (a bake leaves the other assets excluded, and an excluded object's
    modifiers are not evaluated, so decimation and selection fail on it)"""
    def walk(lc):
        lc.exclude = False
        for ch in lc.children:
            walk(ch)
    for ch in bpy.context.view_layer.layer_collection.children:
        walk(ch)


def coll(name, parent=None):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        (parent or bpy.context.scene.collection).children.link(c)
    return c


def clear_coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        return
    for o in list(c.all_objects):
        me = o.data if o.type == 'MESH' else None
        bpy.data.objects.remove(o, do_unlink=True)
        if me is not None and me.users == 0:
            bpy.data.meshes.remove(me)


def asset(name, category):
    """a fresh collection 'A_<name>' under the category collection, with the root empty <name> at the origin"""
    cat = coll(category)
    for lc in bpy.context.view_layer.layer_collection.children:
        if lc.collection.name == category:
            lc.exclude = False
    cn = 'A_' + name
    c = bpy.data.collections.get(cn)
    if c is None:
        c = bpy.data.collections.new(cn)
        cat.children.link(c)
    clear_coll(cn)
    root = bpy.data.objects.new(name, None)
    root.empty_display_size = 1.0
    c.objects.link(root)
    return c, root


def hierarchy(root):
    out = [root]
    for ch in root.children:
        out += hierarchy(ch)
    return out


def node(name, c, parent=None, at=(0, 0, 0), rot=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    o.empty_display_size = 0.3
    c.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = at
    o.rotation_euler = rot
    return o


# ---------------------------------------------------------------- meshes
def mesh_obj(name, V, F, c, parent=None, uv=None, mats=None, mi=None, smooth=False, at=(0, 0, 0), tint=None,
             normals=None, sharp=None):
    """V (n,3), F list of index tuples; uv per-corner (sum(len f), 2); tint per-vertex (n,3) or (n,4) colour 'tint';
    normals per-vertex custom normals (n,3)"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(map(float, v)) for v in V], [], [tuple(int(i) for i in f) for f in F])
    if uv is not None:
        lay = me.uv_layers.new(name='UVMap')
        lay.data.foreach_set('uv', np.asarray(uv, np.float32).ravel())
    if tint is not None:
        t = np.asarray(tint, np.float32)
        if t.shape[1] == 3:
            t = np.concatenate([t, np.ones((len(t), 1), np.float32)], 1)
        a = me.color_attributes.new('tint', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', t.ravel())
    if mats:
        for m in mats:
            me.materials.append(m if isinstance(m, bpy.types.Material) else (bpy.data.materials.get(m) or bpy.data.materials.new(m)))
        if mi is not None:
            me.polygons.foreach_set('material_index', np.broadcast_to(np.asarray(mi, np.int32), (len(me.polygons),)).copy())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.validate(clean_customdata=False)
    me.update()
    if normals is not None:
        me.normals_split_custom_set_from_vertices([tuple(map(float, n)) for n in normals])
    if sharp is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = at
    return o


def bm_obj(name, bm, c, parent=None, mats=None, at=(0, 0, 0), smooth=False, sharp=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if mats:
        for m in mats:
            me.materials.append(m)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    if sharp is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    if parent is not None:
        o.parent = parent
    o.location = at
    return o


class MB:
    """a small mesh builder: boxes, cylinders, tubes, prisms, all into one bmesh with material indices"""

    def __init__(self):
        self.bm = bmesh.new()

    def _mat(self, faces, mi):
        for f in faces:
            f.material_index = mi

    def box(self, size, at=(0, 0, 0), rot=(0, 0, 0), mi=0, bevel=0.0):
        r = bmesh.ops.create_cube(self.bm, size=1.0)
        vs = r['verts']
        M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*size, 1))
        bmesh.ops.transform(self.bm, matrix=M, verts=vs)
        faces = list({f for v in vs for f in v.link_faces})
        self._mat(faces, mi)
        if bevel > 0:
            edges = list({e for v in vs for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges, offset=bevel, segments=1, affect='EDGES', profile=0.5)
        return vs

    def cyl(self, r1, r2, h, at=(0, 0, 0), rot=(0, 0, 0), seg=12, mi=0, caps=True):
        res = bmesh.ops.create_cone(self.bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r1, radius2=r2, depth=h)
        vs = res['verts']
        M = Matrix.Translation(at) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Translation((0, 0, h / 2))
        bmesh.ops.transform(self.bm, matrix=M, verts=vs)
        self._mat(list({f for v in vs for f in v.link_faces}), mi)
        return vs

    def sphere(self, r, at=(0, 0, 0), seg=10, rings=6, mi=0, scale=(1, 1, 1)):
        res = bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=rings, radius=r)
        vs = res['verts']
        M = Matrix.Translation(at) @ Matrix.Diagonal((*scale, 1))
        bmesh.ops.transform(self.bm, matrix=M, verts=vs)
        self._mat(list({f for v in vs for f in v.link_faces}), mi)
        return vs

    def tube(self, pts, radii, seg=8, mi=0, caps=False, up=None):
        """a tube along a polyline with per-point radius"""
        pts = [Vector(p) for p in pts]
        n = len(pts)
        rings = []
        prev_side = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
            side = t.cross(ref).normalized() if prev_side is None else (prev_side - t * prev_side.dot(t)).normalized()
            prev_side = side
            up_ = t.cross(side)
            r = radii[i] if hasattr(radii, '__len__') else radii
            ring = [self.bm.verts.new(p + (side * math.cos(a) + up_ * math.sin(a)) * r) for a in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
            rings.append(ring)
        faces = []
        for i in range(n - 1):
            for k in range(seg):
                a, b = rings[i][k], rings[i][(k + 1) % seg]
                c_, d = rings[i + 1][(k + 1) % seg], rings[i + 1][k]
                faces.append(self.bm.faces.new((a, b, c_, d)))
        if caps:
            faces.append(self.bm.faces.new(rings[0][::-1]))
            faces.append(self.bm.faces.new(rings[-1]))
        self._mat(faces, mi)
        return rings

    def poly(self, pts, mi=0):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        f.material_index = mi
        return f

    def prism(self, outline, z0, z1, mi=0, cap=True):
        """extrude a closed 2D outline (x, y) from z0 to z1"""
        b = [self.bm.verts.new((x, y, z0)) for x, y in outline]
        t = [self.bm.verts.new((x, y, z1)) for x, y in outline]
        n = len(outline)
        fs = [self.bm.faces.new((b[i], b[(i + 1) % n], t[(i + 1) % n], t[i])) for i in range(n)]
        if cap:
            fs.append(self.bm.faces.new(t)); fs.append(self.bm.faces.new(b[::-1]))
        self._mat(fs, mi)
        return fs

    def finish(self):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        return self.bm

    def obj(self, name, c, mats, parent=None, at=(0, 0, 0), smooth=False, sharp=40, recalc=True):
        if recalc:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        return bm_obj(name, self.bm, c, parent, mats, at, smooth=smooth or sharp is not None, sharp=sharp)


def tris(o):
    me = o.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = o.data
    o.modifiers.clear()
    o.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return o


def decimate(o, target):
    n = tris(o)
    if n <= target:
        return n
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = max(0.005, target / n)
    m.use_collapse_triangulate = True
    apply_mods(o)
    return tris(o)


def join(objs, name):
    """join meshes into the first one (keeps material slots, UVs)"""
    objs = [o for o in objs if o.type == 'MESH']
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def copy_obj(o, name, c, parent=None):
    n = o.copy()
    if o.data is not None:
        n.data = o.data.copy()
    n.name = name
    c.objects.link(n)
    n.parent = parent
    return n


# ---------------------------------------------------------------- images and texture-set materials
def image(path, colorspace='sRGB', alpha=False):
    nm = os.path.basename(path)
    im = bpy.data.images.get(nm)
    if im is None or im.filepath != path:
        im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = colorspace
    im.alpha_mode = 'STRAIGHT' if alpha else 'NONE'
    return im


def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g is None:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        g.interface.new_socket('Thickness', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def pbr(name, base, orm=None, nrm=None, alpha_clip=False, double=False, nrm_strength=1.0, tint=False, emission=None,
        metal=None, rough=None, uv_scale=None):
    """a glTF-ready material from images (base sRGB with optional alpha, ORM, normal).
    tint=True multiplies base colour by the 'tint' colour attribute (exported as COLOR_0)."""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial'); out.location = (700, 0)
    b = N('ShaderNodeBsdfPrincipled'); b.location = (350, 0)
    L(b.outputs[0], out.inputs['Surface'])
    uvn = None
    if uv_scale is not None:
        tc = N('ShaderNodeUVMap'); mp = N('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (uv_scale, uv_scale, 1)
        L(tc.outputs['UV'], mp.inputs['Vector']); uvn = mp.outputs['Vector']
    tb = N('ShaderNodeTexImage'); tb.image = base; tb.location = (-500, 300)
    if uvn: L(uvn, tb.inputs['Vector'])
    col_out = tb.outputs['Color']
    if tint:
        ca = N('ShaderNodeVertexColor'); ca.layer_name = 'tint'; ca.location = (-500, 520)
        mx = N('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
        L(tb.outputs['Color'], mx.inputs['A']); L(ca.outputs['Color'], mx.inputs['B'])
        col_out = mx.outputs['Result']
    L(col_out, b.inputs['Base Color'])
    if alpha_clip:
        rd = N('ShaderNodeMath'); rd.operation = 'ROUND'; rd.location = (0, 200)
        L(tb.outputs['Alpha'], rd.inputs[0]); L(rd.outputs[0], b.inputs['Alpha'])
        m.surface_render_method = 'DITHERED'
        try:
            m.alpha_threshold = 0.5
        except Exception:
            pass
    if orm is not None:
        to = N('ShaderNodeTexImage'); to.image = orm; to.location = (-500, 0)
        if uvn: L(uvn, to.inputs['Vector'])
        sp = N('ShaderNodeSeparateColor'); sp.location = (-200, 0)
        L(to.outputs['Color'], sp.inputs['Color'])
        L(sp.outputs['Green'], b.inputs['Roughness'])
        L(sp.outputs['Blue'], b.inputs['Metallic'])
        g = N('ShaderNodeGroup'); g.node_tree = gltf_output_group(); g.location = (350, -500)
        L(sp.outputs['Red'], g.inputs['Occlusion'])
    else:
        b.inputs['Roughness'].default_value = 0.8 if rough is None else rough
        b.inputs['Metallic'].default_value = 0.0 if metal is None else metal
    if nrm is not None:
        tn = N('ShaderNodeTexImage'); tn.image = nrm; tn.location = (-500, -300)
        if uvn: L(uvn, tn.inputs['Vector'])
        nm = N('ShaderNodeNormalMap'); nm.location = (-200, -300); nm.inputs['Strength'].default_value = nrm_strength
        L(tn.outputs['Color'], nm.inputs['Color']); L(nm.outputs['Normal'], b.inputs['Normal'])
    if emission is not None:
        b.inputs['Emission Color'].default_value = emission[:3] + (1,)
        b.inputs['Emission Strength'].default_value = emission[3] if len(emission) > 3 else 1.0
    m.use_backface_culling = not double
    return m


def texset(name, set_name, folder=TEX, **kw):
    """material from a texture set <set>_color/_normal/_orm.png in art/textures/env (or baked/)"""
    alpha = kw.get('alpha_clip', False)
    base = image(os.path.join(folder, f'{set_name}_color.png'), 'sRGB', alpha)
    orm = image(os.path.join(folder, f'{set_name}_orm.png'), 'Non-Color')
    nrm = image(os.path.join(folder, f'{set_name}_normal.png'), 'Non-Color')
    return pbr(name, base, orm, nrm, **kw)


def flat(name, rgb, rough=0.6, metal=0.0, emission=None, alpha=None):
    """a plain untextured material (lamps, glass, small details)"""
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes.get('Principled BSDF')
    if b is None:
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
        nt.links.new(b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = tuple(rgb) + (1,)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if emission is not None:
        b.inputs['Emission Color'].default_value = tuple(emission[:3]) + (1,)
        b.inputs['Emission Strength'].default_value = emission[3]
    if alpha is not None:
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    return m


# ---------------------------------------------------------------- bake: procedural materials -> one PBR texture set
def _set_lc_exclude(only_coll):
    """exclude every asset collection but the one being baked (AO should only see the asset itself)"""
    vl = bpy.context.view_layer
    state = []

    def walk(lc):
        for ch in lc.children:
            if ch.collection.name.startswith('A_'):
                state.append((ch, ch.exclude))
                ch.exclude = ch.collection.name != only_coll
            else:
                walk(ch)
    walk(vl.layer_collection)
    return state


def uv_atlas(objs, margin=0.004, angle=66):
    """one shared UV atlas over several objects: smart project, then pack them together"""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        for l in list(o.data.uv_layers):
            o.data.uv_layers.remove(l)
        o.data.uv_layers.new(name='UVMap')
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=margin, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    try:
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    except TypeError:
        bpy.ops.uv.pack_islands(rotate=True, margin=margin)
    bpy.ops.object.mode_set(mode='OBJECT')


def _img(name, res, alpha=False, colorspace='sRGB', fill=(0, 0, 0, 1)):
    old = bpy.data.images.get(name)
    if old is not None:
        bpy.data.images.remove(old)
    im = bpy.data.images.new(name, res, res, alpha=alpha, float_buffer=False)
    im.colorspace_settings.name = colorspace
    im.generated_color = fill
    return im


def bake(asset_name, objs, res=1024, ao_samples=48, margin_px=8, skip_uv=False, ao_dist=1.0, extra_ao=(), drip=0.0, drip_len=1.8):
    """bake the procedural materials of objs (Cycles) to <asset>_color/orm/normal PNGs in art/textures/env/baked and
    give every baked object the single resulting material <asset>.Baked. Materials whose name starts with 'K_' keep
    (lamp glass, emissive lenses...) and are not baked."""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    objs = [o for o in objs if o.type == 'MESH']
    coll_name = objs[0].users_collection[0].name
    state = _set_lc_exclude(coll_name)
    try:
        if not skip_uv:
            uv_atlas(objs)
        mats = set()
        for o in objs:
            for s in o.material_slots:
                if s.material is not None and not s.material.name.startswith('K_'):
                    mats.add(s.material)
        target = _img(f'_bake_{asset_name}', res, colorspace='Non-Color')
        nodes = {}
        for m in mats:
            nt = m.node_tree
            tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = target; tn.name = '_bake_target'
            for n in nt.nodes:
                n.select = False
            tn.select = True
            nt.nodes.active = tn
            nodes[m] = tn
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bk = sc.render.bake
        bk.margin = margin_px
        bk.use_clear = True
        bk.target = 'IMAGE_TEXTURES'
        out = {}

        def run(kind, samples=1, **kw):
            sc.cycles.samples = samples
            target.generated_color = (0, 0, 0, 1)
            bpy.ops.object.bake(type=kind, **kw)
            a = np.empty(res * res * 4, np.float32)
            target.pixels.foreach_get(a)
            return a.reshape(res, res, 4)[..., :3].copy()

        # metallic -> temporarily zero for the colour bake, and read back through an emission bake
        bsdfs = []
        for m in mats:
            for n in m.node_tree.nodes:
                if n.type == 'BSDF_PRINCIPLED':
                    bsdfs.append((m, n))
        metal_links = []
        for m, b in bsdfs:
            sock = b.inputs['Metallic']
            src = sock.links[0].from_socket if sock.is_linked else None
            metal_links.append((m, b, src, sock.default_value))
        # metal bake: emission = metallic
        saved_out = []
        for m, b, src, val in metal_links:
            nt = m.node_tree
            outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
            if not outn:
                continue
            outn = outn[0]
            prev = outn.inputs['Surface'].links[0].from_socket if outn.inputs['Surface'].is_linked else None
            em = nt.nodes.new('ShaderNodeEmission'); em.name = '_bake_em'
            if src is not None:
                nt.links.new(src, em.inputs['Color'])
            else:
                em.inputs['Color'].default_value = (val, val, val, 1)
            nt.links.new(em.outputs[0], outn.inputs['Surface'])
            saved_out.append((m, outn, prev, em))
        metal = run('EMIT')[..., 0]
        for m, outn, prev, em in saved_out:
            if prev is not None:
                m.node_tree.links.new(prev, outn.inputs['Surface'])
            m.node_tree.nodes.remove(em)
        for m, b, src, val in metal_links:
            for l in list(b.inputs['Metallic'].links):
                m.node_tree.links.remove(l)
            b.inputs['Metallic'].default_value = 0.0
        target.colorspace_settings.name = 'sRGB'
        colr = run('DIFFUSE', pass_filter={'COLOR'})
        target.colorspace_settings.name = 'Non-Color'
        rough = run('ROUGHNESS')[..., 0]
        nrm = run('NORMAL', normal_space='TANGENT')
        sc.cycles.samples = ao_samples
        sc.world.light_settings.distance = ao_dist if sc.world else 1.0
        ao = run('AO', samples=ao_samples)[..., 0]
        geo_pn = None
        if drip > 0:
            geo_pn = _bake_pos_normal(mats, nodes, run, res)
        # restore metallic links
        for m, b, src, val in metal_links:
            b.inputs['Metallic'].default_value = val
            if src is not None:
                m.node_tree.links.new(src, b.inputs['Metallic'])
        for m, tn in nodes.items():
            m.node_tree.nodes.remove(tn)
        bpy.data.images.remove(target)
    finally:
        for lc, ex in state:
            lc.exclude = ex
    # compose and save: a touch of AO in the base colour, full AO in ORM.R
    colr = np.clip(colr, 0, 1)
    ao = np.clip(ao, 0, 1)
    base = colr * (0.55 + 0.45 * ao[..., None])
    if geo_pn is not None:
        a = drip_mask(objs, *geo_pn, max_len=drip_len) * drip
        base = base * (1 - a[..., None] * np.array([0.42, 0.46, 0.52]))
        rough = np.clip(rough + 0.08 * a, 0, 1)
    orm = np.stack([ao, np.clip(rough, 0.03, 1), np.clip(metal, 0, 1)], -1)
    os.makedirs(BAKED, exist_ok=True)
    imgs = {}
    for kind, arr, cs in (('color', base, 'sRGB'), ('orm', orm, 'Non-Color'), ('normal', nrm, 'Non-Color')):
        nm = f'{asset_name}_{kind}.png'
        im = bpy.data.images.get(nm)
        if im is not None:
            bpy.data.images.remove(im)
        im = bpy.data.images.new(nm, res, res, alpha=False)
        im.colorspace_settings.name = cs
        a4 = np.concatenate([arr, np.ones((res, res, 1), np.float32)], -1)
        im.pixels.foreach_set(a4.astype(np.float32).ravel())
        p = os.path.join(BAKED, nm)
        im.filepath_raw = p; im.file_format = 'PNG'; im.save()
        im.filepath = p; im.source = 'FILE'; im.reload()
        im.colorspace_settings.name = cs
        imgs[kind] = im
    m = pbr(f'{asset_name}.Baked', imgs['color'], imgs['orm'], imgs['normal'])
    for o in objs:
        keep = [s.material for s in o.material_slots]
        mi = np.empty(len(o.data.polygons), np.int32)
        o.data.polygons.foreach_get('material_index', mi)
        new_slots = []
        remap = {}
        for i, mat in enumerate(keep):
            tgt = mat if (mat is not None and mat.name.startswith('K_')) else m
            if tgt not in new_slots:
                new_slots.append(tgt)
            remap[i] = new_slots.index(tgt)
        o.data.materials.clear()
        for s in new_slots:
            o.data.materials.append(s)
        if len(mi):
            o.data.polygons.foreach_set('material_index', np.vectorize(lambda k: remap.get(k, 0))(mi).astype(np.int32))
    return dict(res=res, objs=len(objs))


def _emit_swap(mats, src_fn):
    """route every material's surface through an emission whose colour src_fn(nt) returns; returns a restore()"""
    saved = []
    for m in mats:
        nt = m.node_tree
        outn = [n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL']
        if not outn:
            continue
        outn = outn[0]
        prev = outn.inputs['Surface'].links[0].from_socket if outn.inputs['Surface'].is_linked else None
        em = nt.nodes.new('ShaderNodeEmission'); em.name = '_bake_em2'
        nt.links.new(src_fn(nt), em.inputs['Color'])
        nt.links.new(em.outputs[0], outn.inputs['Surface'])
        saved.append((m, outn, prev, em))

    def restore():
        for m, outn, prev, em in saved:
            if prev is not None:
                m.node_tree.links.new(prev, outn.inputs['Surface'])
            m.node_tree.nodes.remove(em)
            for n in [n for n in m.node_tree.nodes if n.name.startswith('_bake_aux')]:
                m.node_tree.nodes.remove(n)
    return restore


def _bake_pos_normal(mats, nodes, run, res):
    """bake world position and (encoded) world normal into float images; returns (P, N) arrays (res, res, 3), with
    P = nan where no surface was baked"""
    fimg = bpy.data.images.new('_bake_float', res, res, alpha=False, float_buffer=True)
    fimg.colorspace_settings.name = 'Non-Color'
    old = {m: tn.image for m, tn in nodes.items()}
    for m, tn in nodes.items():
        tn.image = fimg

    def frun():
        fimg.generated_color = (0, 0, 0, 1)
        bpy.ops.object.bake(type='EMIT')
        a = np.empty(res * res * 4, np.float32)
        fimg.pixels.foreach_get(a)
        return a.reshape(res, res, 4)[..., :3].copy()

    def pos(nt):
        g = nt.nodes.new('ShaderNodeNewGeometry'); g.name = '_bake_aux_g'
        return g.outputs['Position']

    def nrm(nt):
        g = nt.nodes.new('ShaderNodeNewGeometry'); g.name = '_bake_aux_g'
        vm = nt.nodes.new('ShaderNodeVectorMath'); vm.name = '_bake_aux_v'; vm.operation = 'MULTIPLY_ADD'
        vm.inputs[1].default_value = (0.5, 0.5, 0.5); vm.inputs[2].default_value = (0.5, 0.5, 0.5)
        nt.links.new(g.outputs['Normal'], vm.inputs[0])
        return vm.outputs[0]

    def flag(nt):
        r = nt.nodes.new('ShaderNodeRGB'); r.name = '_bake_aux_r'; r.outputs[0].default_value = (1, 1, 1, 1)
        return r.outputs[0]
    sc = bpy.context.scene
    sc.render.bake.margin = 0
    out = []
    for fn in (pos, nrm, flag):
        rs = _emit_swap(mats, fn)
        try:
            out.append(frun())
        finally:
            rs()
    sc.render.bake.margin = 8
    for m, tn in nodes.items():
        tn.image = old[m]
    bpy.data.images.remove(fimg)
    P, Nn, F = out
    P[F[..., 0] < 0.5] = np.nan
    return P, Nn * 2 - 1


def _vnoise1(x, seed=0):
    """smooth 1D value noise in [0, 1]"""
    r = np.random.default_rng(seed).random(4096)
    i = np.floor(x).astype(np.int64); f = x - i
    f = f * f * (3 - 2 * f)
    return r[i % 4096] * (1 - f) + r[(i + 1) % 4096] * f


def drip_mask(objs, P, Nn, max_len=1.8):
    """rain-streak weathering: for every baked texel on a steep face, cast a ray straight up; where it hits a ledge
    (a sill, an eave, a gutter, a deck) within reach, the face below gets vertical streaks that fade with distance"""
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    V = []; F = []; off = 0
    for o in objs:
        me = o.evaluated_get(dg).to_mesh()
        mw = o.matrix_world
        V += [tuple(mw @ v.co) for v in me.vertices]
        F += [tuple(off + i for i in p.vertices) for p in me.polygons]
        off += len(me.vertices)
        o.evaluated_get(dg).to_mesh_clear()
    tree = BVHTree.FromPolygons(V, F, epsilon=0.0)
    res = P.shape[0]
    out = np.zeros((res, res), np.float32)
    ok = ~np.isnan(P[..., 0]) & (np.abs(Nn[..., 2]) < 0.6)
    ys, xs = np.nonzero(ok)
    up = Vector((0, 0, 1))
    D = np.full(len(ys), np.inf, np.float32)
    for k in range(len(ys)):
        p = P[ys[k], xs[k]]; n = Nn[ys[k], xs[k]]
        o = Vector((float(p[0] + n[0] * 0.03), float(p[1] + n[1] * 0.03), float(p[2] + 0.005)))
        hit = tree.ray_cast(o, up, max_len)
        if hit[0] is not None:
            D[k] = hit[3]
    p = P[ys, xs]; n = Nn[ys, xs]
    hn = np.sqrt(n[:, 0] ** 2 + n[:, 1] ** 2) + 1e-6
    u = (p[:, 0] * (-n[:, 1]) + p[:, 1] * n[:, 0]) / hn
    z = p[:, 2]
    s = 0.55 * _vnoise1(u * 11 + _vnoise1(z * 0.7, 5) * 2, 1) + 0.45 * _vnoise1(u * 31, 2)
    L = max_len * (0.25 + 0.75 * _vnoise1(u * 6 + 40, 3))
    fade = np.clip(1 - D / L, 0, 1) ** 1.3
    streak = np.clip((s - 0.45) / 0.3, 0, 1)
    band = np.clip(1 - D / 0.45, 0, 1)
    out[ys, xs] = np.clip(fade * streak * 0.9 + band * 0.35, 0, 1)
    return out


def bake_hilo(asset_name, lo, hi, res=1024, ao_samples=64, extrusion=0.12, ray=0.3, ao_dist=1.0):
    """bake hi's procedural material, normals and AO onto lo (selected-to-active); lo gets <asset>.Baked"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'
    coll_name = lo.users_collection[0].name
    state = _set_lc_exclude(coll_name)
    try:
        uv_atlas([lo], margin=0.003, angle=60)
        target = _img(f'_bake_{asset_name}', res, colorspace='Non-Color')
        tmp = bpy.data.materials.new('_bake_lo'); tmp.use_nodes = True
        tn = tmp.node_tree.nodes.new('ShaderNodeTexImage'); tn.image = target
        tmp.node_tree.nodes.active = tn
        lo.data.materials.clear(); lo.data.materials.append(tmp)
        bpy.ops.object.select_all(action='DESELECT')
        hi.select_set(True); lo.select_set(True)
        bpy.context.view_layer.objects.active = lo
        bk = sc.render.bake
        bk.margin = 8; bk.use_clear = True; bk.target = 'IMAGE_TEXTURES'

        def run(kind, samples=1, **kw):
            sc.cycles.samples = samples
            bpy.ops.object.bake(type=kind, use_selected_to_active=True, cage_extrusion=extrusion, max_ray_distance=ray, **kw)
            a = np.empty(res * res * 4, np.float32)
            target.pixels.foreach_get(a)
            return a.reshape(res, res, 4)[..., :3].copy()
        target.colorspace_settings.name = 'sRGB'
        colr = run('DIFFUSE', pass_filter={'COLOR'})
        target.colorspace_settings.name = 'Non-Color'
        rough = run('ROUGHNESS')[..., 0]
        nrm = run('NORMAL', normal_space='TANGENT')
        sc.world.light_settings.distance = ao_dist
        ao = run('AO', samples=ao_samples)[..., 0]
        bpy.data.images.remove(target)
        bpy.data.materials.remove(tmp)
    finally:
        for lc, ex in state:
            lc.exclude = ex
    colr = np.clip(colr, 0, 1); ao = np.clip(ao, 0, 1)
    base = colr * (0.5 + 0.5 * ao[..., None])
    orm = np.stack([ao, np.clip(rough, 0.03, 1), np.zeros_like(ao)], -1)
    os.makedirs(BAKED, exist_ok=True)
    imgs = {}
    for kind, arr, cs in (('color', base, 'sRGB'), ('orm', orm, 'Non-Color'), ('normal', nrm, 'Non-Color')):
        nm = f'{asset_name}_{kind}.png'
        im = bpy.data.images.get(nm)
        if im is not None:
            bpy.data.images.remove(im)
        im = bpy.data.images.new(nm, res, res, alpha=False)
        im.colorspace_settings.name = cs
        im.pixels.foreach_set(np.concatenate([arr, np.ones((res, res, 1), np.float32)], -1).astype(np.float32).ravel())
        p = os.path.join(BAKED, nm)
        im.filepath_raw = p; im.file_format = 'PNG'; im.save()
        im.filepath = p; im.source = 'FILE'; im.reload()
        im.colorspace_settings.name = cs
        imgs[kind] = im
    m = pbr(f'{asset_name}.Baked', imgs['color'], imgs['orm'], imgs['normal'])
    lo.data.materials.clear(); lo.data.materials.append(m)
    return dict(res=res, hi_tris=tris(hi), lo_tris=tris(lo))


# ---------------------------------------------------------------- export and verify
def read_glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    magic, ver, length = struct.unpack_from('<III', data, 0)
    off = 12; js = None; bin_ = b''
    while off < length:
        clen, ctype = struct.unpack_from('<II', data, off)
        chunk = data[off + 8: off + 8 + clen]
        if ctype == 0x4E4F534A:
            js = json.loads(chunk.decode('utf-8'))
        elif ctype == 0x004E4942:
            bin_ = chunk
        off += 8 + clen
    return js, bin_


def export(root_name, path, quality=85, anim=False, tint=False, images=True):
    """export the hierarchy under the empty <root_name>; '<root>.' prefixes are stripped from node names; images False:
    without its pictures (the game gives the material its own, src/world/envkit.js SETS)"""
    root = bpy.data.objects[root_name]
    objs = hierarchy(root)
    prefix = root_name + '.'
    renamed = []
    for o in objs:
        if o is not root and o.name.startswith(prefix):
            old = o.name
            o.name = old[len(prefix):]
            renamed.append((o, old))
    vl = bpy.context.view_layer
    st = []
    for c in bpy.data.collections:
        if any(o.name in c.objects for o in objs):
            from_lc = _find_lc(vl.layer_collection, c.name)
            if from_lc is not None:
                st.append((from_lc, from_lc.exclude)); from_lc.exclude = False
    hid = [(o, o.hide_viewport, o.hide_get()) for o in objs]
    for o in objs:
        o.hide_viewport = False; o.hide_set(False)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    vl.objects.active = root
    os.makedirs(os.path.dirname(path), exist_ok=True)
    try:
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, use_visible=False,
                                  export_extras=True, export_yup=True, export_apply=True,
                                  export_image_format='WEBP' if images else 'NONE', export_image_quality=quality,
                                  export_texcoords=True, export_normals=True, export_tangents=False,
                                  export_materials='EXPORT', export_cameras=False, export_lights=False,
                                  export_animations=bool(anim), export_skins=False, export_morph=False,
                                  **(dict(export_animation_mode='SCENE', export_frame_range=True, export_force_sampling=True) if anim else {}),
                                  export_vertex_color='NAME' if tint else 'NONE', export_vertex_color_name='tint',
                                  export_attributes=False, export_draco_mesh_compression_enable=False)
    finally:
        for o, hv, hg in hid:
            o.hide_viewport = hv; o.hide_set(hg)
        for o, old in reversed(renamed):
            o.name = old
        for lc, ex in st:
            lc.exclude = ex
    return path


def _find_lc(lc, name):
    if lc.collection.name == name:
        return lc
    for c in lc.children:
        r = _find_lc(c, name)
        if r is not None:
            return r
    return None


def _trs(nd):
    if 'matrix' in nd:
        return np.array(nd['matrix'], float).reshape(4, 4).T
    t = nd.get('translation', [0, 0, 0]); r = nd.get('rotation', [0, 0, 0, 1]); s = nd.get('scale', [1, 1, 1])
    x, y, z, w = r
    R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
    M = np.eye(4); M[:3, :3] = R * np.array(s)[None, :]; M[:3, 3] = t
    return M


def verify(path):
    """read a GLB back: nodes (world position, triangles), per-top-child triangle totals, bbox, images, materials"""
    js, bin_ = read_glb(path)
    nodes = js['nodes']
    parent = {}
    for i, nd in enumerate(nodes):
        for c in nd.get('children', []):
            parent[c] = i
    acc = js['accessors']

    def world(i):
        M = _trs(nodes[i]); p = parent.get(i)
        while p is not None:
            M = _trs(nodes[p]) @ M; p = parent.get(p)
        return M

    def top(i):
        chain = []
        while i is not None:
            chain.append(i); i = parent.get(i)
        return nodes[chain[-2]]['name'] if len(chain) > 1 else nodes[chain[-1]]['name']

    info = {}; per_top = {}
    lo = np.full(3, 1e9); hi = np.full(3, -1e9)
    total = 0
    for i, nd in enumerate(nodes):
        M = world(i)
        t = 0
        if 'mesh' in nd:
            for pr in js['meshes'][nd['mesh']]['primitives']:
                t += (acc[pr['indices']]['count'] if 'indices' in pr else acc[pr['attributes']['POSITION']]['count']) // 3
                pa = acc[pr['attributes']['POSITION']]
                for corner in np.array(np.meshgrid(*[[pa['min'][k], pa['max'][k]] for k in range(3)])).T.reshape(-1, 3):
                    w = M @ np.r_[corner, 1]
                    lo = np.minimum(lo, w[:3]); hi = np.maximum(hi, w[:3])
            per_top[top(i)] = per_top.get(top(i), 0) + t
            total += t
        info[nd.get('name', str(i))] = dict(pos=[round(float(v), 3) for v in M[:3, 3]], tris=t)
    imgs = [dict(name=im.get('name'), mime=im.get('mimeType'), kb=round(js['bufferViews'][im['bufferView']]['byteLength'] / 1024, 1))
            for im in js.get('images', [])]
    mats = [dict(name=m.get('name'), alpha=m.get('alphaMode', 'OPAQUE'), double=m.get('doubleSided', False),
                 tex=[k for k in ('baseColorTexture',) if k in m.get('pbrMetallicRoughness', {})] +
                     [k for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture') if k in m])
            for m in js.get('materials', [])]
    colors = any('COLOR_0' in pr['attributes'] for me in js.get('meshes', []) for pr in me['primitives'])
    return dict(file=os.path.relpath(path, ROOT).replace('\\', '/'), kb=round(os.path.getsize(path) / 1024, 1), tris=total,
                per_top=per_top, bbox=[[round(float(v), 2) for v in lo], [round(float(v), 2) for v in hi]],
                nodes=info, images=imgs, materials=mats, color0=colors, anims=len(js.get('animations', [])))


REGISTRY = os.path.join(SCRATCH, 'env_registry.json')


def record(key, v):
    """keep every verify() summary in one JSON (for the README)"""
    d = {}
    if os.path.exists(REGISTRY):
        d = json.load(open(REGISTRY))
    d[key] = {k: v[k] for k in ('file', 'kb', 'tris', 'per_top', 'bbox', 'images', 'materials', 'color0', 'anims')}
    d[key]['nodes'] = {k: n for k, n in v['nodes'].items()}
    json.dump(d, open(REGISTRY, 'w'), indent=1)


def ship(root_name, category, quality=85, anim=False, tint=False, fname=None):
    p = os.path.join(OUT, category, (fname or root_name) + '.glb')
    export(root_name, p, quality=quality, anim=anim, tint=tint)
    v = verify(p)
    record(root_name, v)
    return {k: v[k] for k in ('file', 'kb', 'tris', 'per_top', 'bbox')} | dict(imgs=len(v['images']))
