# Sky Runner aircraft: texture atlases.
# 1. prep(): join the body / cockpit pieces into the Body / Cockpit nodes, split painted (clear-coated) faces from trim.
# 2. atlas(): one UV atlas ("ATLAS") per texture set: ext 2048 (Paint+Trim), parts / int / up / float 1024.
# 3. bake(): Cycles EMIT bakes of position, normal, zone + part class + curvature, and ambient occlusion.
# 4. synth_*(): numpy builds base colour (livery, decals, panel lines, rivets, dirt, exhaust soot, chipping),
#    ORM (R = AO, G = roughness, B = metallic) and a tangent-space normal map from a height field.
# 5. materials(): glTF-ready Principled materials on the saved images (art/textures/<ac>_<set>_{base,orm,nrm}.png).
import bpy, math, os, time
import numpy as np
from mathutils import Matrix
import sr_common as C
from sr_build import Z, CFG

TEX = os.path.join(C.ROOT, 'art', 'textures')
RES = {'ext': 2048, 'parts': 1024, 'int': 1024, 'up': 1024, 'float': 1024}
SET_OF = {'Paint': 'ext', 'Trim': 'ext', 'Parts': 'parts', 'Interior': 'int', 'Upgrades': 'up', 'Floats': 'float'}
PAINT_ZONES = (Z['paint'], Z['paint_white'], Z['decal'], 0)
CONTROLS = ('FlapL', 'FlapR', 'AileronL', 'AileronR', 'SpoilerL', 'SpoilerR', 'Elevator', 'Rudder')

LIVERY = {
    'runner': dict(main=(0.710, 0.149, 0.114), belly=(0.90, 0.90, 0.88), pin=(0.10, 0.10, 0.11), letters=(0.93, 0.93, 0.91),
                   under=(0.90, 0.90, 0.88), tips=(0.90, 0.90, 0.88), script=(0.95, 0.95, 0.93)),
    'bush': dict(main=(0.851, 0.576, 0.059), belly=(0.13, 0.13, 0.14), pin=(0.10, 0.10, 0.11), letters=(0.08, 0.08, 0.09),
                 under=(0.851, 0.576, 0.059), tips=(0.11, 0.11, 0.12), script=(0.08, 0.08, 0.09)),
    'twin': dict(main=(0.141, 0.337, 0.659), belly=(0.90, 0.90, 0.88), pin=(0.80, 0.64, 0.22), letters=(0.93, 0.93, 0.91),
                 under=(0.90, 0.90, 0.88), tips=(0.90, 0.90, 0.88), script=(0.95, 0.95, 0.93)),
}

# zone -> (sRGB colour, roughness, metallic); paint colours come from the livery
MAT = {
    0: ((0.5, 0.5, 0.5), 0.5, 0.0),
    Z['paint']: ((0.5, 0.5, 0.5), 0.30, 0.0),
    Z['paint_white']: ((0.88, 0.88, 0.86), 0.30, 0.0),
    Z['rubber']: ((0.055, 0.055, 0.055), 0.85, 0.0),
    Z['metal']: ((0.62, 0.62, 0.63), 0.38, 1.0),
    Z['dark']: ((0.085, 0.085, 0.09), 0.55, 0.0),
    Z['cavity']: ((0.025, 0.025, 0.025), 0.85, 0.0),
    Z['glass']: ((0.2, 0.2, 0.2), 0.05, 0.0),
    Z['lens_red']: ((0.80, 0.05, 0.03), 0.08, 0.0),
    Z['lens_green']: ((0.05, 0.62, 0.18), 0.08, 0.0),
    Z['lens_clear']: ((0.86, 0.87, 0.89), 0.06, 0.0),
    Z['chrome']: ((0.93, 0.93, 0.94), 0.07, 1.0),
    Z['tyre']: ((0.045, 0.045, 0.045), 0.88, 0.0),
    Z['hub']: ((0.78, 0.78, 0.76), 0.35, 0.0),
    Z['blade']: ((0.64, 0.65, 0.66), 0.32, 1.0),
    Z['prop_hub']: ((0.70, 0.70, 0.71), 0.30, 1.0),
    Z['steel']: ((0.55, 0.55, 0.56), 0.42, 1.0),
    Z['alu']: ((0.86, 0.87, 0.88), 0.26, 1.0),
    Z['gold']: ((1.0, 0.77, 0.34), 0.18, 1.0),
    Z['decal']: ((0.05, 0.05, 0.05), 0.4, 0.0),
    Z['step']: ((0.25, 0.25, 0.26), 0.55, 1.0),
    Z['exhaust']: ((0.30, 0.25, 0.21), 0.7, 0.6),
    Z['black_plastic']: ((0.035, 0.035, 0.035), 0.5, 0.0),
    Z['landing_lens']: ((0.88, 0.90, 0.92), 0.04, 0.0),
    Z['float']: ((0.87, 0.87, 0.85), 0.32, 0.0),
    Z['int_panel']: ((0.07, 0.07, 0.075), 0.62, 0.0),
    Z['int_leather']: ((0.30, 0.17, 0.09), 0.5, 0.0),
    Z['int_carpet']: ((0.085, 0.08, 0.075), 0.95, 0.0),
    Z['int_plastic']: ((0.44, 0.43, 0.41), 0.6, 0.0),
    Z['int_metal']: ((0.52, 0.52, 0.54), 0.4, 1.0),
    Z['int_headliner']: ((0.64, 0.62, 0.58), 0.9, 0.0),
    Z['int_knob']: ((0.04, 0.04, 0.04), 0.4, 0.0),
    Z['int_screen']: ((0.02, 0.02, 0.025), 0.1, 0.0),
    Z['int_fabric']: ((0.17, 0.19, 0.22), 0.85, 0.0),
    Z['int_belt']: ((0.22, 0.22, 0.23), 0.7, 0.0),
    Z['int_glare']: ((0.03, 0.03, 0.03), 0.9, 0.0),
}


# ---------------------------------------------------------------- small helpers
def lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055).astype(np.float32)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, np.float32)
    if a.ndim == 2 and t.ndim == 1:
        t = t[:, None]
    return a * (1 - t) + b * t


def _hash(ix, iy, iz, seed):
    h = ix * 73856093 ^ iy * 19349663 ^ iz * 83492791 ^ (seed * 2654435761 & 0xffffffff)
    h = (h ^ (h >> 13)) * 1274126177
    h = h ^ (h >> 16)
    return (h & 0xffff).astype(np.float32) / 65535.0


def vnoise(P, f, seed=0):
    q = P * np.asarray(f, np.float32)
    i = np.floor(q).astype(np.int64)
    t = (q - i).astype(np.float32)
    t = t * t * (3 - 2 * t)
    x, y, z = i[:, 0], i[:, 1], i[:, 2]
    tx, ty, tz = t[:, 0], t[:, 1], t[:, 2]
    c = [_hash(x + a, y + b, z + d, seed) for d in (0, 1) for b in (0, 1) for a in (0, 1)]
    x00 = c[0] + (c[1] - c[0]) * tx; x10 = c[2] + (c[3] - c[2]) * tx
    x01 = c[4] + (c[5] - c[4]) * tx; x11 = c[6] + (c[7] - c[6]) * tx
    y0 = x00 + (x10 - x00) * ty; y1 = x01 + (x11 - x01) * ty
    return y0 + (y1 - y0) * tz


def fbm(P, f, octaves=4, seed=0):
    s = np.zeros(len(P), np.float32); a = 1.0; tot = 0.0
    for k in range(octaves):
        s += a * vnoise(P, np.asarray(f, np.float32) * (2 ** k), seed + 17 * k)
        tot += a; a *= 0.5
    return s / tot


def line(d, w):
    """a soft line profile: 1 on the line, falling to 0 at distance ~w"""
    return np.exp(-(d / w) ** 2)


def rivets(along, across, pitch=0.05, r=0.0075):
    a = (np.mod(along, pitch) - pitch / 2)
    return np.exp(-(a * a + across * across) / (r * r))


def face_int(o, name, val=None):
    me = o.data
    n = len(me.polygons)
    a = me.attributes.get(name)
    if val is None:
        if a is None:
            return np.zeros(n, np.int32)
        v = np.zeros(n, np.int32); a.data.foreach_get('value', v); return v
    if a is None:
        a = me.attributes.new(name, 'INT', 'FACE')
    if np.isscalar(val):
        val = np.full(n, val, np.int32)
    a.data.foreach_set('value', np.asarray(val, np.int32))


def objs_of(ac):
    return [o for o in bpy.data.objects if o.name == ac or o.name.startswith(ac + '.')]


def node(ac, name):
    return bpy.data.objects.get(f'{ac}.{name}')


# ---------------------------------------------------------------- 1. prep
def body_cls(name):
    n = name.split('body.', 1)[-1]
    if n.startswith(('fuselage', 'cowl', 'dorsal', 'legfair', 'filter', 'nosecap')):
        return 1
    if n == 'wing':
        return 2
    if n in ('fin', 'stab'):
        return 3
    if n.startswith(('strut', 'jury')):
        return 5
    if n.startswith(('nacelle', 'nac', 'ncool')):
        return 6
    return 0


def _flatten_into(ac, empty_name, keep=(), cls_fn=None):
    """join the mesh children of an empty into one mesh object that takes the empty's name and place"""
    em = node(ac, empty_name)
    if em is None or em.type == 'MESH':
        return em
    bpy.context.view_layer.update()
    root = bpy.data.objects[ac]
    kids = [o for o in em.children if o.type == 'MESH' and o.name.split('.', 1)[1] not in keep]
    rest = [o for o in em.children if o not in kids]
    for o in kids:
        if o.data.users > 1:
            o.data = o.data.copy()
        if cls_fn is not None:
            face_int(o, 'cls', cls_fn(o.name))
        mw = o.matrix_world.copy()
        o.parent = None
        o.data.transform(mw)
        o.matrix_world = Matrix.Identity(4)
    em.name = f'{ac}.{empty_name}__old'
    kids.sort(key=lambda o: -len(o.data.polygons))
    j = C.join(kids, f'{ac}.{empty_name}')
    j.data.name = j.name
    j.parent = root
    j.matrix_parent_inverse = Matrix.Identity(4)
    j.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    for o in rest:
        mw = o.matrix_world.copy()
        o.parent = j
        o.matrix_parent_inverse = Matrix.Identity(4)
        o.matrix_world = mw
    bpy.data.objects.remove(em)
    return j


def _split_paint(o, ac):
    me = o.data
    zone = face_int(o, 'zone')
    me.materials.clear()
    me.materials.append(bpy.data.materials[f'{ac}.Paint'])
    me.materials.append(bpy.data.materials[f'{ac}.Trim'])
    mi = np.where(np.isin(zone, PAINT_ZONES), 0, 1).astype(np.int32)
    me.polygons.foreach_set('material_index', mi)
    me.update()


def prep(ac):
    body = _flatten_into(ac, 'Body', cls_fn=body_cls)
    _split_paint(body, ac)
    for n in CONTROLS:
        o = node(ac, n)
        if o is not None:
            face_int(o, 'cls', 4)
            _split_paint(o, ac)
    _flatten_into(ac, 'Cockpit', keep=('PanelFace',))
    # one material per remaining object (fill empty slots)
    for o in objs_of(ac):
        if o.type != 'MESH':
            continue
        ms = [m for m in o.data.materials if m is not None]
        if len(ms) < len(o.data.materials) and ms:
            o.data.materials.clear()
            for m in dict.fromkeys(ms):
                o.data.materials.append(m)
            o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
    return body


def sets_of(ac):
    out = {k: [] for k in RES}
    for o in objs_of(ac):
        if o.type != 'MESH' or o.name.endswith(('.PanelFace', '.Glass')):
            continue
        m = next((m for m in o.data.materials if m is not None), None)
        if m is None:
            continue
        s = SET_OF.get(m.name.split('.', 1)[1])
        if s:
            out[s].append(o)
    return {k: v for k, v in out.items() if v}


# ---------------------------------------------------------------- 2. atlas
def _view3d_override():
    for w in bpy.context.window_manager.windows:
        for a in w.screen.areas:
            if a.type == 'VIEW_3D':
                return dict(window=w, area=a, region=[r for r in a.regions if r.type == 'WINDOW'][0])
    return {}


def _unhide(objs):
    state = []
    for o in objs:
        state.append((o, o.hide_viewport, o.hide_get(), o.hide_render))
        o.hide_viewport = False
        o.hide_set(False)
        o.hide_render = False
    return state


def _restore(state):
    for o, hv, hg, hr in state:
        o.hide_viewport = hv
        o.hide_set(hg)
        o.hide_render = hr


def atlas(objs, margin=0.0025):
    st = _unhide(objs)
    for o in objs:
        me = o.data
        uv = me.uv_layers.get('ATLAS') or me.uv_layers.new(name='ATLAS')
        me.uv_layers.active = uv
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    ov = _view3d_override()
    with bpy.context.temp_override(**ov):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.reveal()
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=margin, area_weight=0.0, correct_aspect=True,
                                 scale_to_bounds=False)
        bpy.ops.uv.pack_islands(rotate=True, margin=margin, shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
    _restore(st)


# ---------------------------------------------------------------- 3. bake
def _bake_material():
    m = bpy.data.materials.get('_bake') or bpy.data.materials.new('_bake')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out = N('ShaderNodeOutputMaterial')
    em = N('ShaderNodeEmission'); em.name = 'em'
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    geo = N('ShaderNodeNewGeometry')
    add = N('ShaderNodeVectorMath'); add.operation = 'ADD'; add.inputs[1].default_value = (16, 16, 16); add.name = 'P'
    nt.links.new(geo.outputs['Position'], add.inputs[0])
    nrm = N('ShaderNodeVectorMath'); nrm.operation = 'MULTIPLY_ADD'; nrm.name = 'N'
    nrm.inputs[1].default_value = (0.5, 0.5, 0.5); nrm.inputs[2].default_value = (0.5, 0.5, 0.5)
    nt.links.new(geo.outputs['Normal'], nrm.inputs[0])
    az = N('ShaderNodeAttribute'); az.attribute_type = 'GEOMETRY'; az.attribute_name = 'zone'
    acl = N('ShaderNodeAttribute'); acl.attribute_type = 'GEOMETRY'; acl.attribute_name = 'cls'
    bev = N('ShaderNodeBevel'); bev.samples = 8; bev.inputs['Radius'].default_value = 0.012
    dot = N('ShaderNodeVectorMath'); dot.operation = 'DOT_PRODUCT'
    nt.links.new(bev.outputs['Normal'], dot.inputs[0]); nt.links.new(geo.outputs['Normal'], dot.inputs[1])
    cc = N('ShaderNodeCombineXYZ'); cc.name = 'C'
    nt.links.new(az.outputs['Fac'], cc.inputs[0]); nt.links.new(acl.outputs['Fac'], cc.inputs[1])
    nt.links.new(dot.outputs['Value'], cc.inputs[2])
    ao = N('ShaderNodeAmbientOcclusion'); ao.name = 'ao'; ao.samples = 16; ao.inputs['Distance'].default_value = 0.5
    cd = N('ShaderNodeCombineXYZ'); cd.name = 'D'
    nt.links.new(ao.outputs['AO'], cd.inputs[0])
    img = N('ShaderNodeTexImage'); img.name = 'target'
    nt.nodes.active = img
    return m


def bake(ac, key, objs, res, local_ao=False, hide=(), margin=10):
    """bake the four data passes for one texture set; returns dict of float arrays (H, W, 4)"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    sc.render.bake.margin = 10
    sc.render.bake.margin_type = 'EXTEND'
    sc.render.bake.use_clear = True
    sc.render.bake.target = 'IMAGE_TEXTURES'
    m = _bake_material()
    nt = m.node_tree
    nt.nodes['ao'].only_local = local_ao
    # isolate this aircraft
    vl = bpy.context.view_layer
    excl = []
    for c in bpy.data.collections:
        lc = _find_lc(vl.layer_collection, c.name)
        if lc is not None:
            excl.append((lc, lc.exclude))
            lc.exclude = (c.name != ac)
    st = _unhide(objs)
    hid = []
    for o in objs_of(ac):
        if o in objs:
            continue
        hid.append((o, o.hide_render))
        hidden = bool(o.get('default_hidden')) or any(p.get('default_hidden') for p in _parents(o))
        nm = o.name.split('.', 1)[1] if '.' in o.name else ''
        o.hide_render = hidden or any(nm.startswith(h) for h in hide)
    saved = [(o, [s.material for s in o.material_slots]) for o in objs]
    for o in objs:
        for s in o.material_slots:
            s.material = m
        if not o.material_slots:
            o.data.materials.append(m)
        o.data.uv_layers.active = o.data.uv_layers['ATLAS']
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    vl.objects.active = objs[0]
    out = {}
    for p, src, samples in (('P', 'P', 1), ('N', 'N', 1), ('C', 'C', 16), ('D', 'D', 96)):
        img = bpy.data.images.get(f'_bake_{p}')
        if img is None or img.size[0] != res:
            if img is not None:
                bpy.data.images.remove(img)
            img = bpy.data.images.new(f'_bake_{p}', res, res, alpha=True, float_buffer=True)
        img.colorspace_settings.name = 'Non-Color'
        img.generated_color = (0, 0, 0, 0)
        img.pixels.foreach_set(np.zeros(res * res * 4, np.float32))
        nt.nodes['target'].image = img
        nt.links.new(nt.nodes[src].outputs[0], nt.nodes['em'].inputs['Color'])
        sc.cycles.samples = samples
        with _quiet():
            bpy.ops.object.bake(type='EMIT', margin=margin, margin_type='EXTEND', use_clear=False)
        a = np.empty(res * res * 4, np.float32)
        img.pixels.foreach_get(a)
        out[p] = a.reshape(res, res, 4)
    for o, ms in saved:
        for s, mm in zip(o.material_slots, ms):
            s.material = mm
    for o, hr in hid:
        o.hide_render = hr
    _restore(st)
    for lc, ex in excl:
        lc.exclude = ex
    return out


class _quiet:
    """silence the per-object 'Baking map saved' reports (C-level stdout)"""
    def __enter__(self):
        import sys
        sys.stdout.flush()
        self.fd = os.dup(1)
        self.null = os.open(os.devnull, os.O_WRONLY)
        os.dup2(self.null, 1)
        import io, contextlib
        self.cm = contextlib.redirect_stdout(io.StringIO())
        self.cm.__enter__()
        return self

    def __exit__(self, *a):
        import sys
        self.cm.__exit__(*a)
        sys.stdout.flush()
        os.dup2(self.fd, 1)
        os.close(self.fd); os.close(self.null)
        return False


def _parents(o):
    p = o.parent
    while p is not None:
        yield p
        p = p.parent


def _find_lc(lc, name):
    if lc.collection.name == name:
        return lc
    for c in lc.children:
        r = _find_lc(c, name)
        if r is not None:
            return r
    return None


def unpack(B):
    """flatten the baked passes to per-texel arrays in the game frame"""
    res = B['P'].shape[0]
    mask = B['D'][..., 3] > 0.5
    idx = np.nonzero(mask.ravel())[0]
    Pb = B['P'].reshape(-1, 4)[idx, :3] - 16.0
    Nb = B['N'].reshape(-1, 4)[idx, :3] * 2 - 1
    P = np.stack([Pb[:, 0], Pb[:, 2], -Pb[:, 1]], 1).astype(np.float32)
    Nn = np.stack([Nb[:, 0], Nb[:, 2], -Nb[:, 1]], 1).astype(np.float32)
    Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-6)
    Cc = B['C'].reshape(-1, 4)[idx]
    zone = np.round(Cc[:, 0]).astype(np.int32)
    cls = np.round(Cc[:, 1]).astype(np.int32)
    edge = np.clip(1.0 - Cc[:, 2], 0, 1)
    ao = np.clip(B['D'].reshape(-1, 4)[idx, 0], 0, 1)
    return dict(res=res, mask=mask, idx=idx, P=P, N=Nn, zone=zone, cls=cls, edge=edge, ao=ao, Pfull=B['P'][..., :3] - 16.0)


# ---------------------------------------------------------------- text decals
_TEXT_CACHE = {}


def text_mask(text, font=r"C:\Windows\Fonts\bahnschrift.ttf", px=160, extrude=0.0):
    """render text with Blender (Workbench) and return (alpha array h x w, aspect w / h); row 0 = bottom"""
    key = (text, font, px)
    if key in _TEXT_CACHE:
        return _TEXT_CACHE[key]
    sc0 = bpy.context.window.scene
    sc = bpy.data.scenes.new('_text')
    cu = bpy.data.curves.new('_text', 'FONT')
    cu.body = text
    try:
        cu.font = bpy.data.fonts.load(font, check_existing=True)
    except Exception:
        pass
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    cu.offset = extrude
    ob = bpy.data.objects.new('_text', cu)
    sc.collection.objects.link(ob)
    bpy.context.view_layer.update()
    cam_d = bpy.data.cameras.new('_text'); cam_d.type = 'ORTHO'
    cam = bpy.data.objects.new('_textcam', cam_d)
    sc.collection.objects.link(cam)
    bpy.context.window.scene = sc
    bpy.context.view_layer.update()
    bb = [ob.matrix_world @ __import__('mathutils').Vector(c) for c in ob.bound_box]
    xs = [v.x for v in bb]; ys = [v.y for v in bb]
    w = max(xs) - min(xs); h = max(ys) - min(ys)
    pad = 0.06 * h
    w += 2 * pad; h += 2 * pad
    cx = (max(xs) + min(xs)) / 2; cy = (max(ys) + min(ys)) / 2
    cam.location = (cx, cy, 5)
    cam_d.ortho_scale = max(w, h)
    rx = int(round(px * w / h)); ry = px
    sc.render.resolution_x = rx; sc.render.resolution_y = ry
    sc.render.resolution_percentage = 100
    sc.camera = cam
    sc.render.engine = 'BLENDER_WORKBENCH'
    sc.display.shading.light = 'FLAT'
    sc.display.shading.color_type = 'SINGLE'
    sc.display.shading.single_color = (1, 1, 1)
    sc.render.film_transparent = True
    sc.display.render_aa = '16'
    path = os.path.join(bpy.app.tempdir, '_text.png')
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    bpy.ops.render.render(write_still=True, scene=sc.name)
    bpy.context.window.scene = sc0
    im = bpy.data.images.load(path, check_existing=False)
    a = np.empty(im.size[0] * im.size[1] * 4, np.float32)
    im.pixels.foreach_get(a)
    a = a.reshape(im.size[1], im.size[0], 4)[..., 3].copy()
    bpy.data.images.remove(im)
    bpy.data.objects.remove(ob); bpy.data.objects.remove(cam)
    bpy.data.curves.remove(cu); bpy.data.cameras.remove(cam_d)
    bpy.data.scenes.remove(sc)
    _TEXT_CACHE[key] = (a, rx / ry)
    return a, rx / ry


def sample_mask(m, u, v):
    """bilinear lookup of a text mask at u, v in 0..1 (outside -> 0)"""
    h, w = m.shape
    inside = (u >= 0) & (u <= 1) & (v >= 0) & (v <= 1)
    x = np.clip(u, 0, 1) * (w - 1); y = np.clip(v, 0, 1) * (h - 1)
    x0 = np.floor(x).astype(int); y0 = np.floor(y).astype(int)
    x1 = np.minimum(x0 + 1, w - 1); y1 = np.minimum(y0 + 1, h - 1)
    fx = x - x0; fy = y - y0
    r = (m[y0, x0] * (1 - fx) + m[y0, x1] * fx) * (1 - fy) + (m[y1, x0] * (1 - fx) + m[y1, x1] * fx) * fy
    return np.where(inside, r, 0).astype(np.float32)


def decal(D, sel, text, centre, height, axes, font=r"C:\Windows\Fonts\bahnschrift.ttf", px=160, slant=0.0):
    """project a text mask onto texels: axes = (right vector, up vector) in the game frame"""
    m, asp = text_mask(text, font, px)
    w = height * asp
    P = D['P']
    r = np.asarray(axes[0], np.float32); up = np.asarray(axes[1], np.float32)
    d = P - np.asarray(centre, np.float32)
    u = (d @ r) / w + 0.5
    v = (d @ up) / height + 0.5
    u = u - slant * (v - 0.5) * height / w
    out = np.zeros(len(P), np.float32)
    out[sel] = sample_mask(m, u[sel], v[sel])
    return out


# ---------------------------------------------------------------- 4. synthesis
def base_tables(D, ac, paint_col):
    zone = D['zone']
    n = len(zone)
    col = np.zeros((n, 3), np.float32); rough = np.zeros(n, np.float32); metal = np.zeros(n, np.float32)
    for z, (c, r, mt) in MAT.items():
        s = zone == z
        if not s.any():
            continue
        col[s] = lin(c); rough[s] = r; metal[s] = mt
    unknown = ~np.isin(zone, list(MAT.keys()))
    col[unknown] = lin((0.5, 0.5, 0.5)); rough[unknown] = 0.5
    s = zone == Z['paint']
    col[s] = lin(paint_col)
    return col, rough, metal


def finish(D, col, rough, metal, height, ao_gain=1.0, depth=0.0012):
    """assemble the three images (sRGB base, ORM, normal) as (res, res, 4) float arrays"""
    res = D['res']; idx = D['idx']
    base = np.zeros((res * res, 4), np.float32); base[:, 3] = 1
    orm = np.zeros((res * res, 4), np.float32); orm[:, 3] = 1
    orm[:, 0] = 1.0; orm[:, 1] = 0.5
    base[idx, :3] = to_srgb(col)
    ao = np.clip(1 - (1 - D['ao']) * ao_gain, 0, 1)
    orm[idx, 0] = ao
    orm[idx, 1] = np.clip(rough, 0.03, 1)
    orm[idx, 2] = np.clip(metal, 0, 1)
    # height -> tangent-space normal (OpenGL convention: +V up); slopes in metres per metre
    H = np.zeros(res * res, np.float32); H[idx] = height * depth
    H = H.reshape(res, res)
    Pf = D['Pfull']
    M = D['mask']
    def grad(axis):
        Hp = np.roll(H, -1, axis); Hm = np.roll(H, 1, axis)
        Pp = np.roll(Pf, -1, axis); Pm = np.roll(Pf, 1, axis)
        Mp = np.roll(M, -1, axis); Mm = np.roll(M, 1, axis)
        dp = np.linalg.norm(Pp - Pf, axis=-1); dm = np.linalg.norm(Pf - Pm, axis=-1)
        tex = np.median(np.concatenate([dp[M & Mp].ravel()[::97], [0.004]]))
        okp = Mp & (dp < 3 * tex) & (dp > 1e-6); okm = Mm & (dm < 3 * tex) & (dm > 1e-6)
        g = np.zeros_like(H)
        both = okp & okm
        g[both] = (Hp[both] - Hm[both]) / (dp[both] + dm[both])
        only_p = okp & ~okm
        g[only_p] = (Hp[only_p] - H[only_p]) / dp[only_p]
        only_m = okm & ~okp
        g[only_m] = (H[only_m] - Hm[only_m]) / dm[only_m]
        return g
    gu = grad(1); gv = grad(0)
    n = np.stack([-gu, -gv, np.ones_like(gu)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    nrm = np.concatenate([n * 0.5 + 0.5, np.ones((res, res, 1), np.float32)], -1)
    nrm[~M] = (0.5, 0.5, 1.0, 1.0)
    return base.reshape(res, res, 4), orm.reshape(res, res, 4), nrm.astype(np.float32)


def weather_common(D, col, rough, metal, seed=0, dirt=1.0):
    P, N = D['P'], D['N']
    big = fbm(P, (1.3, 1.3, 1.3), 3, seed)
    fine = vnoise(P, (55, 55, 55), seed + 5)
    # slight tonal variation and sun-fading on upward surfaces
    col *= (0.94 + 0.06 * big)[:, None]
    rough += (0.08 * big + 0.05 * fine - 0.06) + 0.05 * np.clip(N[:, 1], 0, 1)
    # grime in crevices
    cav = np.clip(1 - D['ao'], 0, 1)
    grime = np.clip(cav * 1.4 * dirt * (0.6 + 0.6 * big), 0, 0.7)
    col[:] = mix(col, col * np.array([0.45, 0.42, 0.38], np.float32), grime)
    rough += 0.15 * grime
    return big, fine


def soot(P, src, spread=0.10, grow=0.12, length=1.6):
    """an exhaust plume flowing aft (+z) from a source point"""
    d = P[:, 2] - src[2]
    w = spread + grow * np.maximum(d, 0)
    cx = src[0] * (1 + 0.08 * np.maximum(d, 0))
    cy = src[1] - 0.015 * np.maximum(d, 0)
    r2 = ((P[:, 0] - cx) ** 2 + (P[:, 1] - cy) ** 2 * 1.6) / (w * w)
    s = np.exp(-r2) * np.exp(-np.maximum(d, 0) / length) * sstep(-0.05, 0.03, d)
    return s.astype(np.float32)


def synth_ext(ac, D, ctx):
    L = LIVERY[ac]
    P, N, zone, cls, edge = D['P'], D['N'], D['zone'], D['cls'], D['edge']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    ax = np.abs(x)
    W = ctx.wing
    fus = ctx.fus
    col, rough, metal = base_tables(D, ac, L['main'])
    paint = zone == Z['paint']
    h = np.zeros(len(P), np.float32)
    # ---- livery on painted faces
    hw, hh, yc = fus.sec(np.clip(z, fus.z0, fus.z1))
    hw = np.asarray(hw, np.float32); hh = np.asarray(hh, np.float32); yc = np.asarray(yc, np.float32)
    v = (y - yc) / np.maximum(hh, 0.02)
    fusel = paint & np.isin(cls, (1,)) | (paint & (cls == 0) & (ax < 0.75) & (y < 0.66))
    yb = yc + hh * (-0.30 + 0.22 * sstep(-0.5, 4.3, z))
    aa = 0.004

    def band(t0, t1, t):
        return sstep(-aa, aa, t - t0) * sstep(-aa, aa, t1 - t)

    def paint_in(sel, colour, cov):
        cov = np.asarray(cov, np.float32) * sel
        col[:] = mix(col, np.broadcast_to(lin(colour), col.shape), cov)
    paint_in(fusel, L['belly'], sstep(-aa, aa, yb - y))
    paint_in(fusel, L['pin'], band(yb, yb + 0.028, y) + band(yb + 0.05, yb + 0.062, y))
    # nacelles (twin): white undersides
    nac = paint & (cls == 6)
    if nac.any():
        paint_in(nac, L['belly'], sstep(-aa, aa, 0.44 - y))
        paint_in(nac, L['pin'], band(0.44, 0.465, y))
    # wings: main on top, 'under' below, tip bands
    wing = paint & ((cls == 2) | ((cls == 4) & (ax > 0.7) & (y > 0.5) & (z < 3.0)))
    wy = W.y(x) + 0.03
    topc = sstep(-0.006, 0.006, y - (wy - 0.02))
    top = topc > 0.5
    paint_in(wing, L['under'], 1 - topc)
    paint_in(wing, L['tips'], sstep(-aa, aa, ax - (W.Xt - 0.42)))
    paint_in(wing, L['pin'], band(W.Xt - 0.50, W.Xt - 0.42, ax))
    # tail: main colour, rudder stripes
    tail = paint & ((cls == 3) | ((cls == 4) & (z > 3.0)))
    rud = paint & (cls == 4) & (z > 4.0) & (ax < 0.25) & (np.abs(N[:, 0]) > 0.5)
    for y0 in (0.62, 0.74):
        paint_in(rud, L['tips'], band(y0, y0 + 0.05, y))
    # ---- decals: registration on the aft fuselage sides, right wing top, left wing bottom; script on the fin
    reg = ctx.cfg['reg']
    zc = 1.95
    hw0, hh0, yc0 = [float(a[0]) for a in fus.sec(np.array([zc]))]
    yb0 = yc0 + hh0 * (-0.30 + 0.22 * float(sstep(-0.5, 4.3, zc)))
    for sd in (-1, 1):
        sel = fusel & (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.35)
        right = (0, 0, -1) if sd > 0 else (0, 0, 1)
        m = decal(D, sel, reg, (sd * hw0, yb0 + 0.075 + 0.13, zc), 0.24, (right, (0, 1, 0)), px=200)
        col[:] = mix(col, np.broadcast_to(lin(L['letters']), col.shape), m)
    selw = wing & top & (x > 0)
    m = decal(D, selw, reg, (3.25 * W.k, 0.9, float(W.le(3.25 * W.k) + W.chord(3.25 * W.k) * 0.48)), 0.62 * W.k,
              ((1, 0, 0), (0, 0, -1)), px=220)
    col[:] = mix(col, np.broadcast_to(lin(L['letters'] if ac != 'bush' else L['pin']), col.shape), m)
    selw = wing & ~top & (x < 0)
    m = decal(D, selw, reg, (-3.25 * W.k, 0.75, float(W.le(3.25 * W.k) + W.chord(3.25 * W.k) * 0.48)), 0.62 * W.k,
              ((-1, 0, 0), (0, 0, -1)), px=220)
    col[:] = mix(col, np.broadcast_to(lin(L['main'] if ac != 'bush' else L['pin']), col.shape), m)
    for sd in (-1, 1):
        sel = (tail | rud) & (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.5)
        right = (0, 0, -1) if sd > 0 else (0, 0, 1)
        _, asp = text_mask(ctx.cfg['script'], r"C:\Windows\Fonts\segoescb.ttf", 200)
        m = decal(D, sel, ctx.cfg['script'], (0, 1.0, 4.25), min(0.16, 0.74 / asp), (right, (0, 1, 0)), font=r"C:\Windows\Fonts\segoescb.ttf",
                  px=200)
        col[:] = mix(col, np.broadcast_to(lin(L['script']), col.shape), m)
    # stencils
    for sd in (-1, 1):
        fx = sd * 1.05 * W.k
        sel = paint & (cls == 2) & top & (np.abs(x - fx) < 0.4)
        zc_ = float(W.le(fx) + W.chord(fx) * 0.30) + 0.09
        m = decal(D, sel, 'AVGAS 100LL', (fx, 0.9, zc_), 0.032, ((1, 0, 0), (0, 0, -1)), px=96)
        col[:] = mix(col, np.broadcast_to(lin((0.08, 0.08, 0.09) if ac == 'bush' else (0.92, 0.92, 0.9)), col.shape), m * 0.9)
        flap = paint & (cls == 4) & (ax > 0.6) & (ax < 3.2) & (y > 0.5) & (z < 1.0) & (N[:, 1] > 0.3)
        sel = flap & (np.sign(x) == sd)
        f0 = ctx.wing.flap[0]
        m = decal(D, sel, 'NO STEP', (sd * (f0 + 0.35), 0.74, float(ctx.wing.flap_hz) + 0.2), 0.05,
                  ((1, 0, 0), (0, 0, -1)), px=96)
        col[:] = mix(col, np.broadcast_to(lin((0.06, 0.06, 0.07)), col.shape), m * 0.9)
    # ---- panel lines and rivets (height: grooves negative, rivet heads positive)
    pz = paint | (zone == Z['paint_white']) | (zone == 0)
    fz = pz & ((cls == 1) | ((cls == 0) & (ax < 0.75) & (y < 0.66)))
    arc = np.arctan2(v, np.where(x >= 0, 1, -1) * np.abs(x) / np.maximum(hw, 0.02)) * (hw + hh) * 0.5
    # frames with rivet rows aft of the cabin, lap joints as grooves
    for fzst in np.arange(0.62, 4.3, 0.33):
        sel = fz & (np.abs(z - fzst) < 0.02)
        h[sel] += 0.35 * rivets(arc[sel], z[sel] - fzst)
    for lap in (1.28, 2.6, 3.6):
        sel = fz & (np.abs(z - lap) < 0.02)
        h[sel] -= line(z[sel] - lap, 0.006)
        sel = fz & (np.abs(z - lap - 0.015) < 0.02)
        h[sel] += 0.35 * rivets(arc[sel], z[sel] - lap - 0.015)
    # longitudinal laps along the aft fuselage
    for vl_ in (0.42, -0.38):
        sel = fz & (z > -0.45) & (np.abs(v - vl_) * hh < 0.02)
        dd = (v[sel] - vl_) * hh[sel]
        h[sel] -= 0.8 * line(dd, 0.0055)
        h[sel] += 0.3 * rivets(z[sel], dd - 0.012)
    # cowling: firewall joint, horizontal split, side access panels with fasteners (single engine)
    if ctx.cfg['engine'] == 'single':
        cz = -2.36
        sel = fz & (np.abs(z - cz) < 0.02)
        h[sel] -= line(z[sel] - cz, 0.0065)
        sel = fz & (z < cz) & (np.abs(v + 0.05) * hh < 0.02)
        dd = (v[sel] + 0.05) * hh[sel]
        h[sel] -= line(dd, 0.006)
        h[sel] += 0.5 * rivets(z[sel], dd - 0.014, pitch=0.09, r=0.007)
        for (z0, z1, v0, v1) in ((-3.15, -2.62, 0.12, 0.62),):
            sel = fz & (z > z0 - 0.02) & (z < z1 + 0.02) & (v > v0 - 0.08) & (v < v1 + 0.08) & (np.abs(N[:, 0]) > 0.3)
            dz = np.minimum(np.abs(z[sel] - z0), np.abs(z[sel] - z1))
            dv = np.minimum(np.abs(v[sel] - v0), np.abs(v[sel] - v1)) * hh[sel]
            inz = (z[sel] > z0) & (z[sel] < z1); inv = (v[sel] > v0) & (v[sel] < v1)
            d = np.where(inz & inv, np.minimum(dz, dv), np.where(inz, dv, np.where(inv, dz, np.hypot(dz, dv))))
            h[sel] -= line(d, 0.006)
    # cabin door and baggage door outlines
    def rect_groove(sel, z0, z1, y0, y1, w=0.0065, rr=0.03):
        zz, yy = z[sel], y[sel]
        qz = np.abs(zz - (z0 + z1) / 2) - ((z1 - z0) / 2 - rr)
        qy = np.abs(yy - (y0 + y1) / 2) - ((y1 - y0) / 2 - rr)
        dist = np.hypot(np.maximum(qz, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qz, qy), 0) - rr
        return line(np.abs(dist), w)
    for sd in (-1, 1):
        sel = fz & (np.sign(x) == sd) & (np.abs(N[:, 0]) > 0.2)
        h[sel] -= 1.2 * rect_groove(sel, -1.84, -0.46, -0.37, 0.63)
        if sd < 0:
            h[sel] -= rect_groove(sel, 0.52, 1.06, -0.30, 0.16)
    # wing: ribs and spars as rivet rows, a leading-edge skin seam, inspection plates underneath
    wz = pz & (cls == 2)
    Xw = np.clip(ax, 0, W.Xt)
    u = (z - W.le(Xw)) / np.maximum(W.chord(Xw), 0.3)
    for rx in np.arange(0.75, W.Xt - 0.2, 0.36):
        sel = wz & (np.abs(ax - rx) < 0.02)
        h[sel] += 0.35 * rivets(z[sel], ax[sel] - rx)
    for us in (0.26, 0.68):
        sel = wz & (np.abs(u - us) * 1.5 < 0.02)
        h[sel] += 0.35 * rivets(ax[sel], (u[sel] - us) * W.chord(Xw[sel]))
    sel = wz & (np.abs(u - 0.15) * 1.5 < 0.02)
    h[sel] -= 0.8 * line((u[sel] - 0.15) * W.chord(Xw[sel]), 0.0055)
    for rx in (1.45, 2.35, 3.45, 4.3):
        rx *= W.k
        zc_ = W.le(rx) + W.chord(rx) * 0.45
        sel = wz & ~top & (np.hypot(ax - rx, z - zc_) < 0.1)
        rr = np.hypot(ax[sel] - rx, z[sel] - zc_)
        h[sel] -= line(rr - 0.065, 0.0055)
        ang = np.arctan2(z[sel] - zc_, ax[sel] - rx)
        h[sel] += 0.6 * rivets(ang * 0.055, rr - 0.055, pitch=0.055 * 2 * np.pi / 8, r=0.005)
    # tail: rib rivets
    tz = pz & (cls == 3)
    hor = np.abs(N[:, 1]) > 0.5
    for rx in np.arange(0.3, 1.8, 0.3):
        sel = tz & hor & (np.abs(ax - rx) < 0.02)
        h[sel] += 0.35 * rivets(z[sel], ax[sel] - rx)
    for ry in np.arange(0.62, 1.6, 0.3):
        sel = tz & ~hor & (np.abs(y - ry) < 0.02)
        h[sel] += 0.35 * rivets(z[sel], y[sel] - ry)
    # control surfaces: corrugated skins
    cs = (cls == 4) & pz
    vert = np.abs(N[:, 0]) > 0.5
    cor = np.where(vert, y, x)
    h[cs] += 0.9 * (0.5 - 0.5 * np.cos(2 * np.pi * cor[cs] / 0.07))
    # ---- weathering
    big, fine = weather_common(D, col, rough, metal, seed=3)
    # belly dirt and oil, exhaust soot (single: stubs under the cowl; twin: nacelle stubs)
    under = np.clip(-N[:, 1], 0, 1)
    bd = fusel & (z > -2.7) & (z < 2.6)
    dirt = np.zeros(len(P), np.float32)
    dirt[bd] = under[bd] ** 1.5 * sstep(0.0, -0.5, y[bd]) * (0.35 + 0.65 * fbm(P[bd] * [1, 1, 0.25], 6, 3, 9))
    spray = (fusel | (tail & ~hor)) & (z > 0.3)
    dirt[spray] += 0.35 * sstep(0.62, 0.85, vnoise(P[spray], 70, 11)) * sstep(0.2, -0.4, y[spray])
    col[:] = mix(col, np.broadcast_to(lin((0.24, 0.19, 0.13)), col.shape), np.clip(dirt, 0, 0.75))
    rough += 0.25 * np.clip(dirt, 0, 1)
    s = np.zeros(len(P), np.float32)
    if ctx.cfg['engine'] == 'single':
        for sd in (-1, 1):
            s += soot(P, (sd * 0.24, -0.50, -2.62), 0.07, 0.10, 1.4)
        s += 0.5 * soot(P, (0.0, -0.58, -2.4), 0.05, 0.05, 2.5)      # oil streak along the belly
    else:
        for sd in (-1, 1):
            s += soot(P, (sd * (2.05 + 0.3), 0.36, -1.25), 0.05, 0.09, 1.0)
    streak = 0.7 + 0.3 * fbm(P * [10, 10, 0.8], 1.0, 2, 21)
    s = np.clip(s * streak * 1.1, 0, 0.8)
    s[(zone == Z['lens_red']) | (zone == Z['lens_green']) | (zone == Z['lens_clear'])] = 0
    col[:] = mix(col, np.broadcast_to(lin((0.06, 0.05, 0.045)), col.shape), s)
    rough += 0.3 * s
    # chipping on exposed edges and leading edges, revealing primer and bare aluminium
    le = np.clip(-N[:, 2], 0, 1) ** 2
    wear = np.clip(edge * 4 + 0.5 * le * np.isin(cls, (2, 3, 5)) + 0.12 * (fusel & (z < -2.3)), 0, 1) * pz
    chip = sstep(0.84, 0.88, fine * 0.5 + vnoise(P, 24, 31) * 0.5 + wear * 0.2) * pz
    col[:] = mix(col, np.broadcast_to(lin((0.72, 0.73, 0.74)), col.shape), chip)
    metal = np.maximum(metal, chip)
    rough = np.where(chip > 0.5, 0.42, rough)
    h -= 0.4 * chip
    # paint is under a clear coat: keep the base roughness modest there
    rough[pz] = np.clip(rough[pz], 0.18, 0.55)
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0055)


def synth_parts(ac, D, ctx):
    L = LIVERY[ac]
    P, N, zone, edge = D['P'], D['N'], D['zone'], D['edge']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.88, 0.88, 0.86))
    h = np.zeros(len(P), np.float32)
    # propellers: satin black back faces, polished fronts, yellow tips
    hubs = [(np.array([0, -0.05, -3.86]), 0.98)] if ctx.cfg['engine'] == 'single' else \
        [(np.array([-2.05, 0.5, -2.32]), 0.80), (np.array([2.05, 0.5, -2.32]), 0.80)]
    bl = (zone == Z['blade']) | ((zone == Z['alu']) & (z < -1.9) & (y > -0.6))
    if bl.any():
        hx = np.array([hb[0][0] for hb in hubs])
        k = np.argmin(np.abs(x[:, None] - hx[None, :]), 1)
        hc = np.array([hb[0] for hb in hubs])[k]; R = np.array([hb[1] for hb in hubs])[k]
        r = np.hypot(x - hc[:, 0], y - hc[:, 1])
        back = bl & (zone == Z['blade'])
        col[back] = lin((0.03, 0.03, 0.032)); rough[back] = np.where(N[back, 2] > 0.15, 0.6, 0.42); metal[back] = 0.0
        tip = bl & (r > R - 0.095)
        col[tip] = lin((0.96, 0.74, 0.05)); rough[tip] = 0.4; metal[tip] = 0.0
        ero = bl & (edge > 0.12) & (N[:, 2] < 0) & (r < R - 0.1)
        col[ero] = lin((0.75, 0.76, 0.77)); rough[ero] = 0.3; metal[ero] = 1.0
    # tyres: tread grooves and sidewall dust
    ty = zone == Z['tyre']
    if ty.any():
        for tag in ('L', 'R', 'N'):
            g = ctx.gear[tag]
            ax_ = np.asarray(g['axle'], np.float32)
            sel = ty & (np.abs(x - ax_[0]) < g['W'] * 0.7) & (np.hypot(y - ax_[1], z - ax_[2]) < g['R'] * 1.08)
            if not sel.any():
                continue
            dx = x[sel] - ax_[0]
            rr = np.hypot(y[sel] - ax_[1], z[sel] - ax_[2])
            th = np.arctan2(z[sel] - ax_[2], y[sel] - ax_[1])
            tread = rr > g['R'] * 0.9
            gr = np.zeros(sel.sum(), np.float32)
            for gx in (-0.22, 0.0, 0.22):
                gr += line(dx - gx * g['W'], 0.006)
            sipe = line((np.mod(th * g['R'], 0.045) - 0.0225), 0.004) * (np.abs(dx) > 0.3 * g['W'])
            h[np.nonzero(sel)[0][tread]] -= np.clip(gr + sipe, 0, 1)[tread]
            low = sstep(ax_[1], ax_[1] - g['R'], y[sel])
            c = col[sel]
            col[sel] = mix(c, np.broadcast_to(lin((0.2, 0.17, 0.13)), c.shape), 0.45 * low * (~tread))
    # hubs: brake dust
    hb = zone == Z['hub']
    col[hb] = mix(col[hb], np.broadcast_to(lin((0.18, 0.15, 0.12)), col[hb].shape), 0.35 * (1 - D['ao'][hb]))
    # legs: road dirt toward the bottom
    big, fine = weather_common(D, col, rough, metal, seed=5, dirt=1.2)
    legs = ~bl & ~ty & (y < -0.6)
    d = sstep(-0.75, -1.3, y) * (0.3 + 0.7 * fbm(P, 9, 3, 41)) * legs
    col[:] = mix(col, np.broadcast_to(lin((0.25, 0.2, 0.14)), col.shape), np.clip(d, 0, 0.6))
    rough += 0.25 * d
    return finish(D, col, rough, metal, h, ao_gain=0.9, depth=0.0015)


def synth_int(ac, D, ctx):
    P, N, zone = D['P'], D['N'], D['zone']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, (0.3, 0.3, 0.3))
    h = np.zeros(len(P), np.float32)
    # leather seats: quilted channels with stitching either side
    le = zone == Z['int_leather']
    vert = np.abs(N[:, 2]) > np.abs(N[:, 1])
    coord = np.where(vert, y, z)
    ph = np.mod(coord, 0.085) - 0.0425
    ch = le & (np.abs(ph) < 0.012)
    h[le] -= line(ph[le], 0.006)
    st = le & (np.abs(np.abs(ph) - 0.011) < 0.003)
    dash = np.mod(x * 1.0 + np.where(vert, 0, 0) , 0.009) < 0.005
    col[st & dash] = lin((0.78, 0.72, 0.6))
    h[st & dash] += 0.25
    big = fbm(P, 9, 3, 51)
    h[le] += 0.25 * fbm(P[le], 40, 2, 52)
    col[le] *= (0.85 + 0.3 * big[le])[:, None]
    rough[le] += 0.12 * big[le]
    # carpet and fabrics: fine pile
    ca = np.isin(zone, (Z['int_carpet'], Z['int_fabric'], Z['int_headliner']))
    n1 = vnoise(P[ca], 160, 61)
    h[ca] += 0.5 * n1
    col[ca] *= (0.88 + 0.24 * n1)[:, None]
    # panel / glare shield crinkle finish
    pn = np.isin(zone, (Z['int_panel'], Z['int_glare']))
    h[pn] += 0.3 * vnoise(P[pn], 260, 71)
    weather_common(D, col, rough, metal, seed=7, dirt=0.8)
    return finish(D, col, rough, metal, h, ao_gain=0.8, depth=0.0008)


def synth_up(ac, D, ctx):
    L = LIVERY[ac]
    col, rough, metal = base_tables(D, ac, L['main'])
    h = np.zeros(len(D['P']), np.float32)
    big, fine = weather_common(D, col, rough, metal, seed=9, dirt=0.6)
    pz = np.isin(D['zone'], (Z['paint'], Z['paint_white']))
    rough[pz] = np.clip(rough[pz], 0.15, 0.4)
    return finish(D, col, rough, metal, h, ao_gain=0.8)


def synth_float(ac, D, ctx):
    import sr_floats as FL
    L = LIVERY[ac]
    P, N, zone = D['P'], D['N'], D['zone']
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    col, rough, metal = base_tables(D, ac, L['main'])
    h = np.zeros(len(P), np.float32)
    fl = zone == Z['float']
    deck, chine, keel, hb = [np.asarray(a, np.float32) for a in FL.float_lines(np.clip(z, FL.BOW, FL.STERN))]
    side = fl & (np.abs(N[:, 0]) > 0.3)
    band = side & (np.abs(y - (chine + 0.10)) < 0.035)
    col[band] = lin(L['main'] if ac != 'bush' else L['pin'])
    # frames with rivets, keel strip, waterline stain
    for fzst in np.arange(FL.BOW + 0.5, FL.STERN - 0.2, 0.32):
        sel = fl & (np.abs(z - fzst) < 0.02)
        h[sel] += 0.35 * rivets(y[sel] * 1.0 + x[sel] * 0.3, z[sel] - fzst)
    wl = fl & (y < keel + 0.22)
    t = sstep(keel[wl] + 0.22, keel[wl] + 0.02, y[wl]) * (0.5 + 0.5 * fbm(P[wl] * [1, 3, 1], 4, 3, 81))
    col[wl] = mix(col[wl], np.broadcast_to(lin((0.28, 0.30, 0.20)), col[wl].shape), np.clip(t, 0, 0.7))
    sel = fl & (np.abs(x - np.sign(x) * FL.FX) < 0.025) & (y < keel + 0.04)
    col[sel] = lin((0.7, 0.71, 0.72)); metal[sel] = 1.0; rough[sel] = 0.35
    weather_common(D, col, rough, metal, seed=11, dirt=0.7)
    return finish(D, col, rough, metal, h, ao_gain=0.85, depth=0.0011)


SYNTH = {'ext': synth_ext, 'parts': synth_parts, 'int': synth_int, 'up': synth_up, 'float': synth_float}


# ---------------------------------------------------------------- images and materials
def save_image(name, arr, colorspace):
    res = arr.shape[0]
    img = bpy.data.images.get(name)
    if img is not None and (img.size[0] != arr.shape[1] or img.size[1] != arr.shape[0]):
        bpy.data.images.remove(img); img = None
    if img is None:
        img = bpy.data.images.new(name, arr.shape[1], arr.shape[0], alpha=False)
    img.colorspace_settings.name = colorspace
    img.pixels.foreach_set(np.ascontiguousarray(arr, np.float32).ravel())
    os.makedirs(TEX, exist_ok=True)
    path = os.path.join(TEX, name + '.png')
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    img.filepath = path
    img.source = 'FILE'
    img.reload()
    img.colorspace_settings.name = colorspace
    return img


def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g is None:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
        g.interface.new_socket('Thickness', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def pbr(name, base, orm, nrm, coat=0.0, coat_rough=0.04, emission=None, nrm_strength=1.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N = nt.nodes.new
    out = N('ShaderNodeOutputMaterial'); out.location = (600, 0)
    b = N('ShaderNodeBsdfPrincipled'); b.location = (250, 0)
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    tb = N('ShaderNodeTexImage'); tb.image = base; tb.location = (-400, 300)
    nt.links.new(tb.outputs['Color'], b.inputs['Base Color'])
    if orm is not None:
        to = N('ShaderNodeTexImage'); to.image = orm; to.location = (-400, 0)
        sp = N('ShaderNodeSeparateColor'); sp.location = (-100, 0)
        nt.links.new(to.outputs['Color'], sp.inputs['Color'])
        nt.links.new(sp.outputs['Green'], b.inputs['Roughness'])
        nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
        g = N('ShaderNodeGroup'); g.node_tree = gltf_output_group(); g.location = (250, -450)
        nt.links.new(sp.outputs['Red'], g.inputs['Occlusion'])
    if nrm is not None:
        tn = N('ShaderNodeTexImage'); tn.image = nrm; tn.location = (-400, -300)
        nm = N('ShaderNodeNormalMap'); nm.location = (-100, -300); nm.inputs['Strength'].default_value = nrm_strength
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = coat
    if coat > 0:
        b.inputs['Coat Roughness'].default_value = coat_rough
    if emission is not None:
        nt.links.new(tb.outputs['Color'], b.inputs['Emission Color'])
        b.inputs['Emission Strength'].default_value = emission
    return m


def glass(name, alpha=0.26, tint=(0.06, 0.08, 0.085)):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = tint + (1,)
    b.inputs['Roughness'].default_value = 0.03
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Alpha'].default_value = alpha
    b.inputs['IOR'].default_value = 1.5
    m.surface_render_method = 'BLENDED'
    m.use_backface_culling = False
    try:
        m.use_transparency_overlap = True
    except Exception:
        pass
    return m


def panel_placeholder():
    """a stand-in instrument panel picture for PanelScreen (the game draws its own canvas here)"""
    name = 'panel_placeholder'
    W_, H_ = 1024, 304
    yy, xx = np.mgrid[0:H_, 0:W_].astype(np.float32)
    img = np.zeros((H_, W_, 3), np.float32) + 0.045
    def circle(cx, cy, r):
        d = np.hypot(xx - cx, yy - cy)
        img[d < r + 4] = 0.11
        img[d < r] = 0.015
        for k in range(12):
            a = k / 12 * 2 * np.pi
            for rr in np.linspace(r * 0.78, r * 0.92, 6):
                px_ = int(cx + rr * np.cos(a)); py_ = int(cy + rr * np.sin(a))
                img[max(py_ - 1, 0):py_ + 2, max(px_ - 1, 0):px_ + 2] = 0.85
        a = np.pi * 0.3
        for t in np.linspace(0, r * 0.75, 40):
            px_ = int(cx + t * np.cos(a)); py_ = int(cy + t * np.sin(a))
            img[py_ - 1:py_ + 2, px_ - 1:px_ + 2] = (0.95, 0.95, 0.9)
    for i, cx in enumerate((110, 250, 390)):
        for cy in (85, 220):
            circle(cx, cy, 58)
    sx0, sx1, sy0, sy1 = 470, 760, 30, 274
    img[sy0 - 5:sy1 + 5, sx0 - 5:sx1 + 5] = 0.11
    sky = (yy > (sy0 + sy1) / 2 + (xx - (sx0 + sx1) / 2) * 0.12)
    scr = (yy >= sy0) & (yy < sy1) & (xx >= sx0) & (xx < sx1)
    img[scr & sky] = (0.12, 0.32, 0.62)
    img[scr & ~sky] = (0.36, 0.22, 0.10)
    for k, y0 in enumerate(range(40, 270, 46)):
        img[y0:y0 + 34, 800:990] = 0.02
        img[y0 + 12:y0 + 22, 820:900] = (0.1, 0.75, 0.3)
    return save_image(name, np.concatenate([to_srgb(img), np.ones((H_, W_, 1), np.float32)], -1), 'sRGB')


def materials(ac, imgs=None):
    M = {}
    imgs = {}
    for key in RES:
        b = bpy.data.images.get(f'{ac}_{key}_base')
        if b is not None:
            imgs[key] = dict(base=b, orm=bpy.data.images[f'{ac}_{key}_orm'], nrm=bpy.data.images[f'{ac}_{key}_nrm'])
    e = imgs['ext']
    M['Paint'] = pbr(f'{ac}.Paint', e['base'], e['orm'], e['nrm'], coat=1.0)
    # the gloss comes from the clear coat; a quieter base-layer specular keeps the pigment saturated
    M['Paint'].node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.3
    M['Trim'] = pbr(f'{ac}.Trim', e['base'], e['orm'], e['nrm'])
    for key, mat in (('parts', 'Parts'), ('int', 'Interior'), ('up', 'Upgrades'), ('float', 'Floats')):
        if key in imgs:
            i = imgs[key]
            M[mat] = pbr(f'{ac}.{mat}', i['base'], i['orm'], i['nrm'], coat=0.6 if key in ('up', 'float') else 0.0)
    M['Glass'] = glass(f'{ac}.Glass')
    pimg = bpy.data.images.get('panel_placeholder') or panel_placeholder()
    M['PanelScreen'] = pbr(f'{ac}.PanelScreen', pimg, None, None, emission=0.8)
    return M


def drop_old_uvs(ac):
    for o in objs_of(ac):
        if o.type != 'MESH' or o.name.endswith('.PanelFace'):
            continue
        me = o.data
        if 'ATLAS' not in me.uv_layers:
            continue
        for l in [l for l in me.uv_layers if l.name != 'ATLAS']:
            me.uv_layers.remove(l)
        me.uv_layers['ATLAS'].active = True
        me.uv_layers['ATLAS'].active_render = True


CACHE = {}


def resynth(ac, key, ctx):
    D = CACHE[(ac, key)]
    base, orm, nrm = SYNTH[key](ac, D, ctx)
    save_image(f'{ac}_{key}_base', base, 'sRGB')
    save_image(f'{ac}_{key}_orm', orm, 'Non-Color')
    save_image(f'{ac}_{key}_nrm', nrm, 'Non-Color')


def texture(ac, ctx, only=None, log=None):
    """the whole texture pipeline for one aircraft (after the build)"""
    t0 = time.time()
    log = log if log is not None else []
    prep(ac)
    S = sets_of(ac)
    imgs = {}
    for key, objs in S.items():
        if only and key not in only:
            continue
        res = RES[key]
        t = time.time()
        atlas(objs)
        B = bake(ac, key, objs, res, local_ao=key in ('parts', 'up', 'float'),
                 hide=('Glass', 'Blades', 'Floats', 'WaterRudder') if key in ('ext', 'int') else ('Glass',))
        D = unpack(B)
        CACHE[(ac, key)] = D
        base, orm, nrm = SYNTH[key](ac, D, ctx)
        imgs[key] = dict(base=save_image(f'{ac}_{key}_base', base, 'sRGB'),
                         orm=save_image(f'{ac}_{key}_orm', orm, 'Non-Color'),
                         nrm=save_image(f'{ac}_{key}_nrm', nrm, 'Non-Color'))
        cover = float(D['mask'].mean())
        log.append(dict(set=key, objs=len(objs), res=res, coverage=round(cover, 3), secs=round(time.time() - t, 1)))
    drop_old_uvs(ac)
    materials(ac, imgs)
    log.append(dict(total=round(time.time() - t0, 1)))
    return log
