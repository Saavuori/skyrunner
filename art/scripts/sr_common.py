# Sky Runner aircraft: shared geometry helpers.
# Everything here works in the GAME frame (Y up, metres, nose to -Z, right wing +X) and converts to
# Blender (Z up, nose to +Y) only when a mesh is created: game (x, y, z) -> Blender (x, -z, y).
# The glTF exporter's +Y-up conversion maps it back, so exported nodes come out in the game frame.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix
from mathutils.geometry import delaunay_2d_cdt

ROOT = r"C:\projects\skyrunner\.claude\worktrees\sky-runner-master-plan-72a9ac"


def g2b(p):
    p = np.asarray(p, dtype=np.float64)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], axis=-1)


def lin(c):
    """sRGB (0..1 or '#rrggbb') -> linear RGB tuple"""
    if isinstance(c, str):
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (1, 3, 5))
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def gv(x, y, z):
    """a game-frame point as a Blender Vector"""
    return Vector((x, -z, y))


# ---------------------------------------------------------------- collections and objects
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
        bpy.data.objects.remove(o, do_unlink=True)
    for ch in list(c.children_recursive):
        bpy.data.collections.remove(ch)


def empty(name, c, at=(0, 0, 0), parent=None, rot=None, size=0.15, kind='PLAIN_AXES'):
    o = bpy.data.objects.new(name, None)
    o.empty_display_type = kind
    o.empty_display_size = size
    c.objects.link(o)
    place(o, at, parent)
    if rot is not None:
        o.rotation_euler = rot
    return o


def world_of(o):
    """game-frame world position of an object's origin (parents never rotate here)"""
    p = o.matrix_world.translation
    return np.array([p.x, p.z, -p.y])


def place(o, at, parent=None):
    """put an object's origin at game point `at`, optionally parented, with a clean local transform"""
    at = np.asarray(at, dtype=np.float64)
    if parent is not None:
        o.parent = parent
        o.matrix_parent_inverse = Matrix.Identity(4)
        bpy.context.view_layer.update()
        rel = at - world_of(parent)
    else:
        rel = at
    o.location = Vector(g2b(rel).tolist())


# ---------------------------------------------------------------- meshes
def make_mesh(name, V, F, c, uv=None, uvc=None, uv2=None, zone=None, mats=None, mi=None, origin=(0, 0, 0),
              parent=None, smooth=True, sharp_angle=None, weld=0.0):
    """V: (n,3) game coords, F: faces (CCW seen from outside, in the game frame).
    uv: per-vertex (n,2); uvc: per-corner (sum of face sizes, 2); uv2 is a second per-vertex map 'PARAM'.
    zone: per-face int; mats: material list; mi: per-face material index."""
    V = np.asarray(V, dtype=np.float64)
    origin = np.asarray(origin, dtype=np.float64)
    me = bpy.data.meshes.new(name)
    me.from_pydata(g2b(V - origin).tolist(), [], [tuple(int(i) for i in f) for f in F])
    loops = np.empty(len(me.loops), dtype=np.int64)
    me.loops.foreach_get('vertex_index', loops)
    if uv is not None or uvc is not None:
        lay = me.uv_layers.new(name='UVMap')
        a = np.asarray(uvc if uvc is not None else np.asarray(uv)[loops], dtype=np.float32)
        lay.data.foreach_set('uv', a.ravel())
    if uv2 is not None:
        lay = me.uv_layers.new(name='PARAM')
        lay.data.foreach_set('uv', np.asarray(uv2, dtype=np.float32)[loops].ravel())
    if zone is not None:
        at = me.attributes.new('zone', 'INT', 'FACE')
        z = np.broadcast_to(np.asarray(zone, dtype=np.int32), (len(me.polygons),)).copy()
        at.data.foreach_set('value', z)
    if mats:
        for m in mats:
            me.materials.append(bpy.data.materials.get(m) or bpy.data.materials.new(m))
        if mi is not None:
            idx = np.broadcast_to(np.asarray(mi, dtype=np.int32), (len(me.polygons),)).copy()
            me.polygons.foreach_set('material_index', idx)
    me.polygons.foreach_set('use_smooth', [smooth] * len(me.polygons))
    me.validate(clean_customdata=False)
    me.update()
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    place(o, origin, parent)
    if weld > 0:
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld)
        bm.to_mesh(me); bm.free()
    if sharp_angle is not None:
        me.set_sharp_from_angle(angle=math.radians(sharp_angle))
    return o


def grid_faces(nu, nv, cu=False, cv=False, flip=False):
    """quads over an nu x nv point grid (index = i*nv + j); cu/cv close the grid in u/v"""
    F = []
    for i in range(nu if cu else nu - 1):
        i2 = (i + 1) % nu
        for j in range(nv if cv else nv - 1):
            j2 = (j + 1) % nv
            a, b, c_, d = i * nv + j, i2 * nv + j, i2 * nv + j2, i * nv + j2
            F.append((a, d, c_, b) if flip else (a, b, c_, d))
    return F


def grid_mesh(name, P, c, cu=False, cv=False, flip=False, uvscale=None, Q=None, **kw):
    """a structured surface from P (nu, nv, 3); UVs from cumulative arc length in metres.
    Q (nu, nv, 2) is an optional parameter grid stored as the PARAM uv map."""
    nu, nv = P.shape[:2]
    if cu or cv:
        # duplicate the seam so UVs can be cut there, then weld positions
        if cu:
            P = np.concatenate([P, P[:1]], axis=0); nu += 1
            if Q is not None:
                Q = np.concatenate([Q, Q[:1]], axis=0)
        if cv:
            P = np.concatenate([P, P[:, :1]], axis=1); nv += 1
            if Q is not None:
                Q = np.concatenate([Q, Q[:, :1]], axis=1)
    if Q is not None:
        kw['uv2'] = Q.reshape(-1, 2)
    du = np.linalg.norm(np.diff(P, axis=0), axis=2).mean(axis=1)
    dv = np.linalg.norm(np.diff(P, axis=1), axis=2).mean(axis=0)
    U = np.concatenate([[0], np.cumsum(du)]); W = np.concatenate([[0], np.cumsum(dv)])
    uv = np.stack(np.meshgrid(U, W, indexing='ij'), axis=-1).reshape(-1, 2)
    F = grid_faces(nu, nv, False, False, flip)
    kw.setdefault('weld', 1e-6 if (cu or cv) else 0.0)
    return make_mesh(name, P.reshape(-1, 3), F, c, uv=uv, **kw)


def join(objs, name):
    """join objects into the first one (keeps attributes and UV maps by name)"""
    objs = [o for o in objs if o is not None]
    if len(objs) == 1:
        objs[0].name = name
        return objs[0]
    with bpy.context.temp_override(active_object=objs[0], selected_editable_objects=objs, object=objs[0]):
        bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]


# ---------------------------------------------------------------- curves and shapes
def crs(a, b, c, d, t):
    t2 = t * t; t3 = t2 * t
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3)


def station(S, z):
    """Catmull-Rom through the stations S [(z, hw, hh, yc)], vectorised over z (same as model.js)"""
    S = np.asarray(S, dtype=np.float64)
    z = np.atleast_1d(np.asarray(z, dtype=np.float64))
    n = len(S)
    i = np.clip(np.searchsorted(S[:, 0], z, side='right') - 1, 0, n - 2)
    t = np.clip((z - S[i, 0]) / (S[i + 1, 0] - S[i, 0]), 0, 1)
    out = []
    for k in (1, 2, 3):
        a = S[np.maximum(0, i - 1), k]; b = S[i, k]; c = S[i + 1, k]; d = S[np.minimum(n - 1, i + 2), k]
        out.append(crs(a, b, c, d, t))
    return out  # hw, hh, yc arrays


def naca(u, thick, camber=0.0):
    """NACA 4-digit thickness and camber (max camber at 40% chord, as model.js) at chord fraction u"""
    u = np.asarray(u, dtype=np.float64)
    yt = 5 * thick * (0.2969 * np.sqrt(np.maximum(u, 0)) - 0.126 * u - 0.3516 * u ** 2 + 0.2843 * u ** 3 - 0.1036 * u ** 4)
    if camber:
        yc = np.where(u < 0.4, camber / 0.16 * (0.8 * u - u * u), camber / 0.36 * (0.2 + 0.8 * u - u * u))
    else:
        yc = np.zeros_like(u)
    return yt, yc


def cosine_spacing(n):
    return (1 - np.cos(np.pi * np.arange(n + 1) / n)) / 2


def aerofoil_ring(n, thick, camber=0.0, te=0.003):
    """closed section around the aerofoil: from TE upper, over the LE, to TE lower.
    returns (u, h) with h the height in chords; a blunt TE of `te` chords."""
    xs = cosine_spacing(n)
    yt, yc = naca(xs, thick, camber)
    yt = np.maximum(yt, te / 2 * xs)   # keep a blunt trailing edge
    up = np.stack([xs[::-1], (yc + yt)[::-1]], 1)
    lo = np.stack([xs[1:], (yc - yt)[1:]], 1)
    return np.concatenate([up, lo], 0)


def rounded_rect(z0, z1, y0, y1, r, n=6):
    """CCW rounded rectangle polyline in a 2-D plane (a=z, b=y)"""
    pts = []
    for cx, cy, a0 in [(z1 - r, y0 + r, -90), (z1 - r, y1 - r, 0), (z0 + r, y1 - r, 90), (z0 + r, y0 + r, 180)]:
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return np.array(pts)


def resample(poly, step, closed=True):
    """resample a polyline at roughly even spacing"""
    P = np.asarray(poly, dtype=np.float64)
    if closed:
        P = np.concatenate([P, P[:1]], 0)
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    L = np.concatenate([[0], np.cumsum(seg)])
    n = max(3, int(math.ceil(L[-1] / step)))
    t = np.linspace(0, L[-1], n + (0 if closed else 1), endpoint=not closed)
    return np.stack([np.interp(t, L, P[:, k]) for k in range(P.shape[1])], 1)


def point_in_poly(pts, poly):
    """vectorised even-odd test: pts (n,2), poly (m,2)"""
    x, y = pts[:, 0][:, None], pts[:, 1][:, None]
    x0, y0 = poly[:, 0][None], poly[:, 1][None]
    x1, y1 = np.roll(poly[:, 0], -1)[None], np.roll(poly[:, 1], -1)[None]
    cond = ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-30) + x0)
    return (np.count_nonzero(cond, axis=1) % 2) == 1


def dist_to_polys(pts, polys):
    d = np.full(len(pts), 1e9)
    for poly in polys:
        P = np.asarray(poly)
        A = P; Bp = np.roll(P, -1, axis=0)
        for k in range(0, len(A), 64):
            a = A[k:k + 64][None]; b = Bp[k:k + 64][None]; p = pts[:, None]
            ab = b - a
            t = np.clip(((p - a) * ab).sum(-1) / ((ab * ab).sum(-1) + 1e-30), 0, 1)
            q = a + ab * t[..., None]
            d = np.minimum(d, np.linalg.norm(p - q, axis=-1).min(axis=1))
    return d


def cdt_domain(outer, holes, interior_pts, step, extra_lines=()):
    """triangulate a 2-D domain: outer boundary polygon, hole polygons (removed), loose interior points.
    Returns (verts2d (n,2), faces). Boundaries are resampled at `step`."""
    outer = resample(outer, step)
    holes = [resample(h, step * 0.7) for h in holes]
    lines = [resample(l, step, closed=False) for l in extra_lines]
    pts = np.asarray(interior_pts, dtype=np.float64)
    keep = point_in_poly(pts, outer)
    for h in holes:
        keep &= ~point_in_poly(pts, h)
    pts = pts[keep]
    d = dist_to_polys(pts, [outer] + holes)
    pts = pts[d > step * 0.45]
    verts, edges, faces = [], [], []
    def add_loop(L, closed=True):
        s = len(verts)
        verts.extend([tuple(p) for p in L])
        n = len(L)
        for k in range(n if closed else n - 1):
            edges.append((s + k, s + (k + 1) % n))
        return list(range(s, s + n))
    outer_idx = add_loop(outer)
    for h in holes:
        add_loop(h)
    for l in lines:
        add_loop(l, closed=False)
    verts.extend([tuple(p) for p in pts])
    out = delaunay_2d_cdt([Vector(v) for v in verts], edges, [outer_idx], 1, 1e-7, False)
    V2 = np.array([[v.x, v.y] for v in out[0]])
    F = [tuple(f) for f in out[2]]
    if holes:
        cen = np.array([V2[list(f)].mean(0) for f in F])
        bad = np.zeros(len(F), bool)
        for h in holes:
            bad |= point_in_poly(cen, h)
        F = [f for f, b in zip(F, bad) if not b]
    return V2, F


# ---------------------------------------------------------------- lathe, sweep, tubes
def frame_from_dir(d, up_hint=(0, 1, 0)):
    d = np.asarray(d, float); d = d / np.linalg.norm(d)
    up = np.asarray(up_hint, float)
    if abs(np.dot(up, d)) > 0.95:
        up = np.array([1.0, 0, 0]) if abs(d[0]) < 0.9 else np.array([0, 0, 1.0])
    x = np.cross(up, d); x /= np.linalg.norm(x)
    y = np.cross(d, x)
    return x, y, d


def lathe(name, prof, c, seg=24, axis_o=(0, 0, 0), axis_d=(0, 0, -1), up=(0, 1, 0), cap0=False, cap1=False, phase=0.0, **kw):
    """surface of revolution. prof: [(r, t)] along the axis from axis_o in direction axis_d"""
    prof = np.asarray(prof, float)
    X, Y, D = frame_from_dir(axis_d, up)
    th = phase + 2 * np.pi * np.arange(seg) / seg
    o = np.asarray(axis_o, float)
    P = (o[None, None] + prof[:, 1][:, None, None] * D[None, None]
         + prof[:, 0][:, None, None] * (np.cos(th)[None, :, None] * X[None, None] + np.sin(th)[None, :, None] * Y[None, None]))
    # orientation: faces must face away from the axis (check below and flip if needed)
    nu, nv = P.shape[:2]
    flip = _needs_flip(P, o, D)
    obj = grid_mesh(name, P, c, cv=True, flip=flip, **kw)
    if cap0 or cap1:
        add_caps(obj, cap0, cap1)
    return obj


def _needs_flip(P, o, D):
    # compare the normal of the first quad with the radial direction
    a, b, d = P[0, 0], P[1, 0], P[0, 1]
    n = np.cross(b - a, d - a)
    # make_mesh face (a, b, c, d) = (i,j),(i+1,j),(i+1,j+1),(i,j+1); normal = (b-a) x (d-a)
    rad = a - (o + D * np.dot(a - o, D))
    if np.linalg.norm(rad) < 1e-9:
        a2 = P[len(P) // 2, 0]; b2 = P[len(P) // 2 + 1, 0]; d2 = P[len(P) // 2, 1]
        n = np.cross(b2 - a2, d2 - a2); rad = a2 - (o + D * np.dot(a2 - o, D))
    return np.dot(n, rad) < 0


def add_caps(obj, cap0, cap1):
    bm = bmesh.new(); bm.from_mesh(obj.data)
    bm.edges.ensure_lookup_table()
    edges = [e for e in bm.edges if e.is_boundary]
    if edges:
        res = bmesh.ops.holes_fill(bm, edges=edges, sides=0)
        bmesh.ops.triangulate(bm, faces=res['faces'])
    bm.normal_update()
    bm.to_mesh(obj.data); bm.free()


def sweep(name, path, c, radius=0.02, seg=10, rad_fn=None, up=(0, 1, 0), section=None, caps=True, **kw):
    """tube along a polyline (game coords). rad_fn(t)->(rx, ry) or radius scalar; section: (m,2) custom ring"""
    path = np.asarray(path, float)
    n = len(path)
    T = np.gradient(path, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    # parallel-transport frames
    X0, Y0, _ = frame_from_dir(T[0], up)
    Xs, Ys = [X0], [Y0]
    for i in range(1, n):
        x = Xs[-1] - T[i] * np.dot(Xs[-1], T[i]); x /= np.linalg.norm(x)
        Xs.append(x); Ys.append(np.cross(T[i], x))
    if section is None:
        th = 2 * np.pi * np.arange(seg) / seg
        section = np.stack([np.cos(th), np.sin(th)], 1)
    section = np.asarray(section, float)
    P = np.zeros((n, len(section), 3))
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    for i in range(n):
        t = L[i] / max(L[-1], 1e-9)
        if rad_fn is not None:
            rx, ry = rad_fn(t)
        else:
            rx = ry = radius
        P[i] = path[i] + section[:, :1] * rx * Xs[i] + section[:, 1:2] * ry * Ys[i]
    flip = np.dot(np.cross(P[1, 0] - P[0, 0], P[0, 1] - P[0, 0]), P[0, 0] - path[0]) < 0
    obj = grid_mesh(name, P, c, cv=True, flip=flip, **kw)
    if caps:
        add_caps(obj, True, True)
    return obj


def box(name, c, size, at=(0, 0, 0), bevel=0.0, seg=2, parent=None, origin=None, rot=None, **kw):
    """an axis-aligned box in the game frame (size = (sx, sy, sz)), optionally bevelled, placed at `at`"""
    sx, sy, sz = [s / 2 for s in size]
    V = np.array([[x, y, z] for x in (-sx, sx) for y in (-sy, sy) for z in (-sz, sz)])
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    if rot is not None:
        V = V @ np.asarray(rot).T
    org = np.asarray(origin if origin is not None else at, float)
    o = make_mesh(name, V + np.asarray(at, float), F, c, origin=org, parent=parent, smooth=bevel > 0, **kw)
    if bevel > 0:
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=seg, affect='EDGES', profile=0.5)
        bm.to_mesh(o.data); bm.free()
        o.data.set_sharp_from_angle(angle=math.radians(35))
    return o


def cylinder(name, c, p0, p1, r, seg=12, bevel=0.0, **kw):
    """a capped cylinder between two game points"""
    p0 = np.asarray(p0, float); p1 = np.asarray(p1, float)
    L = np.linalg.norm(p1 - p0)
    if bevel > 0:
        prof = [(0, 0), (r - bevel, 0), (r, bevel), (r, L - bevel), (r - bevel, L), (0, L)]
    else:
        prof = [(0, 0), (r, 0), (r, L), (0, L)]
    return lathe(name, prof, c, seg=seg, axis_o=p0, axis_d=p1 - p0, **kw)


def mesh_tris(o):
    me = o.data
    me.calc_loop_triangles()
    return len(me.loop_triangles)


def transform_obj_verts(o, M):
    """apply a 4x4 (Blender-space) matrix to an object's mesh data"""
    o.data.transform(M)
    o.data.update()
