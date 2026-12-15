# Sky Runner VR cockpits: shared Blender helpers (paths, file, collections, mesh builders, frames).
# Built in Blender's frame: X right, Y forward (nose), Z up, metres. The exports convert to the game frame
# (X right, Y up, nose -Z): game = (x, z, -y). Objects are named '<ac>.<Node>' in Blender; the export strips the
# prefix. Every object carries custom properties: 'slot' (its exported material: Shell, Seats, Panel, Controls,
# Instruments, Glass, GaugeGlass) and, for parts that move, 'drive' (a JSON channel list for the sidecar).
import bpy, bmesh, math, os, sys, json, importlib
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
BLEND = os.path.join(REPO, 'art', 'blender', 'cockpits.blend')
AIRCRAFT_BLEND = os.path.join(REPO, 'art', 'blender', 'aircraft.blend')
EXPORT = os.path.join(REPO, 'art', 'export', 'quest', 'cockpits')
SRC4K = os.path.join(REPO, 'art', 'textures', 'cockpits_4k')
DOCS = os.path.join(REPO, 'docs', 'art', 'cockpits')
SLOTS = ['Shell', 'Seats', 'Panel', 'Controls', 'Instruments', 'Glass', 'GaugeGlass']
BAKED_SLOTS = ['Shell', 'Seats', 'Panel', 'Controls']

if HERE not in sys.path:
    sys.path.insert(0, HERE)
import cockpit_spec as S


def reload_all():
    for m in [m for m in list(sys.modules) if m.startswith('cockpit_') or m in ('sr_common', 'sr_fus', 'sr_build')]:
        importlib.reload(sys.modules[m])


def tex_dir(ac):
    return os.path.join(EXPORT, ac, 'textures')


# ---------------------------------------------------------------- file and collections
def open_blend():
    """open cockpits.blend, or make it"""
    if bpy.data.filepath and os.path.normcase(bpy.data.filepath) == os.path.normcase(BLEND):
        return BLEND
    if os.path.exists(BLEND):
        bpy.ops.wm.open_mainfile(filepath=BLEND)
    else:
        bpy.ops.wm.read_homefile(use_empty=True)
        sc = bpy.context.scene
        sc.unit_settings.system = 'METRIC'
        sc.render.engine = 'CYCLES'
        bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=True)
    gpu()
    return BLEND


def gpu():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    try:
        p = bpy.context.preferences.addons['cycles'].preferences
        p.compute_device_type = 'OPTIX'
        p.get_devices()
        for d in p.devices:
            d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception:
        sc.cycles.device = 'CPU'


def save():
    bpy.ops.wm.save_mainfile(filepath=BLEND, compress=True)
    return os.path.getsize(BLEND)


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
        d = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if isinstance(d, bpy.types.Mesh) and d.users == 0:
            bpy.data.meshes.remove(d)
    for ch in list(c.children_recursive):
        bpy.data.collections.remove(ch)


def purge():
    for _ in range(3):
        bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)


# ---------------------------------------------------------------- frames
def g2b(p):
    """game -> Blender"""
    return (p[0], -p[2], p[1])


def b2g(p):
    """Blender -> game"""
    return (p[0], p[2], -p[1])


T = S.PANEL_TILT
PANEL_U = np.array([1.0, 0.0, 0.0])
PANEL_VV = np.array([0.0, math.sin(T), math.cos(T)])      # up the face (leans forward)
PANEL_N = np.array([0.0, -math.cos(T), math.sin(T)])      # out of the face, towards the pilot
PANEL_O = np.array(S.PANEL_O)


def panel_pt(u, v, d=0.0):
    """a point on the panel face (u right, v up) d metres towards the pilot"""
    return PANEL_O + u * PANEL_U + v * PANEL_VV + d * PANEL_N


def panel_matrix(u, v, d=0.0):
    """the frame of a panel-mounted part: local X right, local -Y out of the face (towards the pilot), local Z up the
    face. Exported (glTF), that is local +X right, +Y up the face and +Z towards the pilot."""
    M = Matrix.Rotation(-T, 4, 'X')
    M.translation = Vector(panel_pt(u, v, d))
    return M


# ---------------------------------------------------------------- objects
def new_obj(name, V, F, c, parent=None, mats=(), mi=None, uv=None, uvc=None, smooth=True, local=None, slot=None,
            sharp=None, weld=0.0):
    """V in world coordinates unless local (a Matrix: the object's world matrix; then V is in that frame).
    F: faces (counter-clockwise seen from the outside). uv per vertex or uvc per corner."""
    V = np.asarray(V, dtype=np.float64)
    me = bpy.data.meshes.new(name)
    me.from_pydata(V.tolist(), [], [tuple(int(i) for i in f) for f in F])
    if uv is not None or uvc is not None:
        lay = me.uv_layers.new(name='UVMap')
        if uvc is None:
            loops = np.empty(len(me.loops), np.int64)
            me.loops.foreach_get('vertex_index', loops)
            uvc = np.asarray(uv, np.float64)[loops]
        lay.data.foreach_set('uv', np.asarray(uvc, np.float32).ravel())
    for m in mats:
        me.materials.append(m if isinstance(m, bpy.types.Material) else (bpy.data.materials.get(m) or bpy.data.materials.new(m)))
    if mi is not None:
        me.polygons.foreach_set('material_index', np.broadcast_to(np.asarray(mi, np.int32), (len(me.polygons),)).copy())
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.validate(clean_customdata=False)
    me.update()
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    if local is not None:
        o.matrix_world = local
    if parent is not None:
        set_parent(o, parent)
    if weld > 0:
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
        bm.to_mesh(me); bm.free()
    if sharp is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp))
    if slot:
        o['slot'] = slot
    return o


def set_parent(o, parent):
    """parent keeping the world transform, with an identity parent-inverse (clean local transforms for export)"""
    bpy.context.view_layer.update()
    mw = o.matrix_world.copy()
    o.parent = parent
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.matrix_world = mw


def empty(name, c, M=None, parent=None, size=0.03, kind='ARROWS'):
    o = bpy.data.objects.new(name, None)
    o.empty_display_type = kind
    o.empty_display_size = size
    c.objects.link(o)
    if M is not None:
        o.matrix_world = M
    if parent is not None:
        set_parent(o, parent)
    return o


def bm_obj(name, bm, c, **kw):
    V = np.array([v.co[:] for v in bm.verts])
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return new_obj(name, V, F, c, **kw)


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    oe = o.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(oe)
    old = o.data
    o.modifiers.clear()
    o.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    me.name = o.name
    return o


def subsurf(o, levels=2, crease_edges=None):
    m = o.modifiers.new('sub', 'SUBSURF')
    m.levels = levels
    m.render_levels = levels
    return apply_mods(o)


def bevel_mod(o, width, segments=2, angle=30, limit='ANGLE', profile=0.5):
    m = o.modifiers.new('bev', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = limit
    m.angle_limit = math.radians(angle)
    m.profile = profile
    m.harden_normals = False
    m.use_clamp_overlap = True
    return apply_mods(o)


def weighted_normals(o):
    m = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    m.keep_sharp = True
    return apply_mods(o)


def tris(o):
    me = o.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def join(objs, name):
    objs = [o for o in objs if o is not None]
    if not objs:
        return None
    ctx = bpy.context.copy()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    o.data.name = name
    return o


def recalc_out(o, inside=False):
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


# ---------------------------------------------------------------- geometry generators (return V, F in a local frame)
def grid_faces(nu, nv, cu=False, cv=False):
    F = []
    for i in range(nu - (0 if cu else 1)):
        for j in range(nv - (0 if cv else 1)):
            a = i * nv + j
            b = ((i + 1) % nu) * nv + j
            c_ = ((i + 1) % nu) * nv + (j + 1) % nv
            d = i * nv + (j + 1) % nv
            F.append((a, b, c_, d))
    return F


def lathe(profile, seg=32, cap0=True, cap1=True, phase=0.0, arc=None):
    """profile [(r, z)] around +Z. Returns V, F. A profile point with r == 0 becomes a pole."""
    P = np.asarray(profile, float)
    full = arc is None
    n = seg if full else seg + 1
    a = np.linspace(0, 2 * math.pi if full else arc, n, endpoint=not full) + phase
    V = []
    idx = []
    for r, z in P:
        if r < 1e-9:
            idx.append([len(V)] * n)
            V.append((0, 0, z))
        else:
            idx.append(list(range(len(V), len(V) + n)))
            V += [(r * math.cos(t), r * math.sin(t), z) for t in a]
    F = []
    for k in range(len(P) - 1):
        A, B = idx[k], idx[k + 1]
        for i in range(n if full else n - 1):
            j = (i + 1) % n
            f = [A[i], A[j], B[j], B[i]]
            fu = []
            for q in f:
                if q not in fu:
                    fu.append(q)
            if len(fu) >= 3:
                F.append(tuple(fu))
    return np.array(V), F


def tube(path, radius, seg=12, closed=False, rfun=None, up=(0, 0, 1), caps=True, ellipse=None):
    """a tube along a polyline (parallel transport frames). rfun(t) -> radius (or (rx, ry))."""
    P = np.asarray(path, float)
    n = len(P)
    T_ = np.gradient(P, axis=0)
    T_ /= np.linalg.norm(T_, axis=1)[:, None] + 1e-12
    u = np.cross(T_[0], up)
    if np.linalg.norm(u) < 1e-6:
        u = np.cross(T_[0], (1, 0, 0))
    u /= np.linalg.norm(u)
    frames = []
    for i in range(n):
        if i > 0:
            u = u - T_[i] * np.dot(u, T_[i])
            u /= np.linalg.norm(u) + 1e-12
        w = np.cross(T_[i], u)
        frames.append((u.copy(), w))
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    t = L / max(L[-1], 1e-9)
    V = []
    for i in range(n):
        r = rfun(t[i]) if rfun else radius
        rx, ry = (r, r) if np.isscalar(r) else r
        uu, ww = frames[i]
        for k in range(seg):
            a = 2 * math.pi * k / seg
            V.append(P[i] + uu * math.cos(a) * rx + ww * math.sin(a) * ry)
    F = grid_faces(n, seg, cu=closed, cv=True)
    F = [tuple(reversed(f)) for f in F]
    V = np.array(V)
    if caps and not closed:
        c0 = len(V); V = np.vstack([V, P[0], P[-1]])
        for k in range(seg):
            F.append((c0, k, (k + 1) % seg))
            F.append((c0 + 1, (n - 1) * seg + (k + 1) % seg, (n - 1) * seg + k))
    return V, F


def rbox_bm(size, bevel=0.0, seg=2):
    """a box centred at the origin with bevelled edges (bmesh)"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.49), segments=seg, profile=0.5,
                        affect='EDGES', clamp_overlap=True)
    return bm


def bm_VF(bm):
    V = np.array([v.co[:] for v in bm.verts])
    F = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return V, F


def rbox(size, bevel=0.0, seg=2):
    return bm_VF(rbox_bm(size, bevel, seg))


def xform(V, M):
    """apply a 4x4 Matrix (or 3x3 rotation + translation tuple) to V"""
    V = np.asarray(V, float)
    A = np.array(M)
    if A.shape == (4, 4):
        return V @ A[:3, :3].T + A[:3, 3]
    return V @ A.T


def merge(*parts):
    """concatenate several (V, F) into one"""
    Vs, Fs, off = [], [], 0
    for V, F in parts:
        Vs.append(np.asarray(V, float))
        Fs += [tuple(int(i) + off for i in f) for f in F]
        off += len(V)
    return np.vstack(Vs), Fs


def rot(axis, angle):
    return np.array(Matrix.Rotation(angle, 3, axis))


def mat4(R=None, t=(0, 0, 0)):
    M = np.eye(4)
    if R is not None:
        M[:3, :3] = R
    M[:3, 3] = t
    return M


def look_frame(z_axis, up=(0, 0, 1)):
    """rotation whose local +Z is z_axis"""
    z = np.asarray(z_axis, float); z /= np.linalg.norm(z)
    x = np.cross(up, z)
    if np.linalg.norm(x) < 1e-6:
        x = np.cross((0, 1, 0), z)
    x /= np.linalg.norm(x)
    y = np.cross(z, x)
    return np.stack([x, y, z], 1)


def extrude_shape(name, outlines, depth, c, bevel=0.0, bevel_seg=2, M=None, mats=(), slot=None, parent=None, res=None):
    """a flat plate from closed 2D outlines (the first is the outside, the rest holes), extruded +/- depth/2 along
    local Z with rounded edges (Blender curve fill), as a mesh object"""
    cu = bpy.data.curves.new(name + '_cu', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = depth / 2
    cu.bevel_depth = bevel
    cu.bevel_resolution = bevel_seg
    cu.resolution_u = 1
    for ol in outlines:
        sp = cu.splines.new('POLY')
        sp.points.add(len(ol) - 1)
        for p, q in zip(sp.points, ol):
            p.co = (q[0], q[1], 0, 1)
        sp.use_cyclic_u = True
    tmp = bpy.data.objects.new(name + '_tmp', cu)
    c.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    bpy.data.curves.remove(cu)
    me.name = name
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    for m in mats:
        me.materials.append(m)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.to_mesh(me); bm.free()
    if M is not None:
        o.matrix_world = Matrix(np.asarray(M).tolist()) if not isinstance(M, Matrix) else M
    if parent is not None:
        set_parent(o, parent)
    if slot:
        o['slot'] = slot
    for p in me.polygons:
        p.use_smooth = True
    me.set_sharp_from_angle(angle=math.radians(35))
    return o


def circle_pts(r, n=48, cx=0.0, cy=0.0, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * i / n), cy + r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def rrect_pts(w, h, r, n=6, cx=0.0, cy=0.0):
    r = min(r, w / 2 - 1e-5, h / 2 - 1e-5)
    pts = []
    for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ccx, ccy = cx + sx * (w / 2 - r), cy + sy * (h / 2 - r)
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ccx + r * math.cos(a), ccy + r * math.sin(a)))
    return pts


def planar_uv(o, rect, origin, ax_u, ax_v, size_u, size_v):
    """UVs by planar projection: world point p -> rect (u0, v0, u1, v1) using axes ax_u, ax_v (unit), the
    projection rectangle centred at origin with size (size_u, size_v)"""
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    lay = me.uv_layers[0]
    Mw = np.array(o.matrix_world)
    V = np.array([v.co[:] for v in me.vertices])
    W = V @ Mw[:3, :3].T + Mw[:3, 3]
    rel = W - np.asarray(origin)
    s = rel @ np.asarray(ax_u) / size_u + 0.5
    t = rel @ np.asarray(ax_v) / size_v + 0.5
    u0, v0, u1, v1 = rect
    uv = np.stack([u0 + s * (u1 - u0), v0 + t * (v1 - v0)], 1)
    loops = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get('vertex_index', loops)
    lay.data.foreach_set('uv', uv[loops].astype(np.float32).ravel())


def set_uv_const(o, uvpt):
    me = o.data
    if not me.uv_layers:
        me.uv_layers.new(name='UVMap')
    a = np.tile(np.asarray(uvpt, np.float32), len(me.loops))
    me.uv_layers[0].data.foreach_set('uv', a)


def render_thickness(o, t):
    """glass is one surface in the export (alpha-blended in the game); for Cycles it needs a back face, or rays that
    enter it never leave. A Solidify modifier named 'render_thickness' does that; cockpit_export skips it."""
    m = o.modifiers.get('render_thickness') or o.modifiers.new('render_thickness', 'SOLIDIFY')
    m.thickness = t
    m.offset = 0
    m.use_even_offset = True
    m.show_viewport = True
    m.show_render = True
    return m


def drive(o, channels):
    """attach the sidecar channels (list of dicts) to a moving part"""
    o['drive'] = json.dumps(channels)
