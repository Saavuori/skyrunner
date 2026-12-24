# Sky Runner environment: the flora card atlases' sources. Every cell of the three atlases (flora_flowers, flora_grass,
# flora_shrub) is a small plant built here in full 3D (blades, leaves, petals, stems, berries: thousands of elements,
# no budget), in the scene 'flora_src' of art/blender/environment.blend, and rendered orthographically into its cell
# (front view: looking along +Y, image right = +X, image up = +Z; top view: looking down, image up = +Y):
#   albedo  the elements' colour (per-element vertex colour 'col' x fine vein streaks), unlit, no sky or occlusion
#   ao      ambient occlusion within the clump (Cycles' AO node, a per-cell distance)
#   normal  the shading normal in the view frame (X right, Y up, Z toward the viewer; n * 0.5 + 0.5), back faces
#           turned toward the viewer, with the veins' bump
# all with the coverage as alpha. env_flora_pack.py (plain Python) packs them into the atlases (colour + alpha,
# normal, ORM) and writes art/textures/env/flora_atlases.json (each cell's UV rectangle and size in metres), which
# env_flora.py reads to size the cards. Colours are written as sRGB hex and stored linear.
# Run inside Blender (art/blender/environment.blend):
#   import env_flora_src as S; S.render_all()          # or S.render_all(['lupin', 'daisy'])
import bpy, math, os, json
import numpy as np
from mathutils import Vector, Matrix, Quaternion
import env_common as C

SCN = 'flora_src'
CELLS = os.path.join(C.SCRATCH, 'flora_cells')
TAU = 2 * math.pi


def lin(hexs, k=1.0):
    """'#rrggbb' (sRGB) -> linear RGB, times k"""
    c = [int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return Vector([(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) * k for v in c])


def mixc(a, b, t):
    return a * (1 - t) + b * t


def jit(rng, c, k=0.12, hue=0.05):
    """a colour with random brightness (k) and a little hue drift"""
    g = 1 + rng.normal(0, k)
    c = Vector(tuple(c))
    return Vector((c.x * g * (1 + rng.normal(0, hue)), c.y * g, c.z * g * (1 + rng.normal(0, hue))))


class Acc:
    """vertices, quads, per-vertex UV (u across, v along) and per-vertex linear colour"""

    def __init__(self):
        self.V = []; self.F = []; self.UV = []; self.COL = []

    def strip(self, rows, cols, v0=0.0, v1=1.0):
        """rows: [(l, m, r)] points; cols: one colour, or per row a colour or a (cl, cm, cr) triple"""
        o = len(self.V); n = len(rows)
        for i, row in enumerate(rows):
            v = v0 + (v1 - v0) * i / max(1, n - 1)
            c = cols if isinstance(cols, Vector) else cols[i]
            cs = c if isinstance(c, tuple) else (c, c, c)
            for k, (p, u) in enumerate(zip(row, (0.0, 0.5, 1.0))):
                self.V.append(tuple(p)); self.UV.append((u, v)); self.COL.append(tuple(cs[k]))
        for i in range(n - 1):
            a = o + 3 * i
            self.F += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]

    def mesh(self, coll, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.V, [], self.F)
        uv = np.array(self.UV, np.float32)
        lay = me.uv_layers.new(name='UVMap')
        idx = np.zeros(sum(len(f) for f in self.F), np.int64)
        me.loops.foreach_get('vertex_index', idx)
        lay.data.foreach_set('uv', uv[idx].ravel())
        a = me.color_attributes.new('col', 'FLOAT_COLOR', 'POINT')
        a.data.foreach_set('color', np.concatenate([np.array(self.COL, np.float32), np.ones((len(self.COL), 1), np.float32)], 1).ravel())
        me.update()
        o = bpy.data.objects.new(name, me)
        coll.objects.link(o)
        return o


# ---------------------------------------------------------------- element primitives
def frame(d, hint):
    d = Vector(d).normalized()
    s = d.cross(Vector(hint))
    if s.length < 1e-6:
        s = d.orthogonal()
    s.normalize()
    return d, s, s.cross(d).normalized()


def path(p0, d0, L, n, droop=0.0, wander=0.0, rng=None, lift=0.0):
    """n points from p0, starting along d0, length L; droop bends it down, lift up, wander at random"""
    pts = [Vector(p0)]
    d = Vector(d0).normalized()
    for i in range(1, n):
        pts.append(pts[-1] + d * (L / (n - 1)))
        d = d + Vector((0, 0, (lift - droop) / (n - 1) * 2))
        if wander and rng is not None:
            d = d + Vector(rng.normal(0, wander / (n - 1), 3))
        d.normalize()
    return pts


def ribbon(A, pts, widths, hint, cols, fold=0.0, twist=0.0, curl=0.0):
    """a strip along pts; its face turned toward `hint` (a vector or per-point list); fold > 0 makes a V (radians),
    twist rolls it about its length (radians, total), curl cups it across (the edges lifted toward the face)"""
    n = len(pts)
    rows = []
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)])
        if t.length < 1e-9:
            t = Vector((0, 0, 1))
        h = hint[i] if isinstance(hint, list) else hint
        _, s, f = frame(t, h)
        if twist:
            q = Quaternion(t.normalized(), twist * i / max(1, n - 1))
            s = q @ s; f = q @ f
        hw = widths[i] * 0.5
        fo = fold + curl
        rows.append((p - s * hw * math.cos(fo) + f * hw * math.sin(fo), p, p + s * hw * math.cos(fo) + f * hw * math.sin(fo)))
    A.strip(rows, cols)


def tube(A, pts, radii, seg, col):
    """a thin stem: `seg` ribbons' worth of ring (3 vertices per ring row are not enough: built from triangle fans of
    quads as a closed ring)"""
    n = len(pts)
    o = len(A.V)
    side_prev = None
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if side_prev is None:
            side = t.orthogonal().normalized()
        else:
            side = (side_prev - t * side_prev.dot(t)).normalized()
        side_prev = side
        up = t.cross(side)
        c = col if isinstance(col, Vector) else col[i]
        for k in range(seg):
            a = TAU * k / seg
            A.V.append(tuple(p + (side * math.cos(a) + up * math.sin(a)) * radii[i]))
            A.UV.append((k / seg, i / max(1, n - 1))); A.COL.append(tuple(c))
    for i in range(n - 1):
        for k in range(seg):
            a = o + i * seg + k; b = o + i * seg + (k + 1) % seg
            A.F.append((a, b, b + seg, a + seg))


def blob(A, c, axis, r, col, nu=8, nv=5, rz=None, cols=None):
    """an ellipsoid (berry, bud, flower disc): radius r across, rz along axis; cols(t) colours by height -1..1"""
    rz = r if rz is None else rz
    d, s, f = frame(axis, Vector((0.3, 0.2, 1)) if abs(Vector(axis).normalized().z) < 0.9 else Vector((1, 0, 0)))
    o = len(A.V)
    ring = []
    for j in range(nv + 1):
        th = math.pi * j / nv
        z = -math.cos(th); rr = math.sin(th)
        cc = cols(z) if cols else col
        for k in range(nu):
            a = TAU * k / nu
            A.V.append(tuple(Vector(c) + d * z * rz + (s * math.cos(a) + f * math.sin(a)) * rr * r))
            A.UV.append((k / nu, j / nv)); A.COL.append(tuple(cc))
    for j in range(nv):
        for k in range(nu):
            a = o + j * nu + k; b = o + j * nu + (k + 1) % nu
            A.F.append((a, b, b + nu, a + nu))


def leaf(A, rng, p, d, hint, L, W, col, shape='ovate', n=7, fold=0.25, droop=0.0, tip_col=None, serr=0.0, mid_col=None, curl=0.0, twist=0.0):
    """a single leaf from p along d (with a droop toward -Z); width profile by shape"""
    pts = path(p, d, L, n, droop=droop)
    ws = []
    for i in range(n):
        s = i / (n - 1)
        if shape == 'ovate':
            w = math.sin(math.pi * min(1, s * 0.95 + 0.03)) ** 0.8 * (1 - 0.35 * s)
        elif shape == 'obovate':
            w = math.sin(math.pi * (0.15 + 0.85 * s) * 0.92) ** 0.7 * min(1, s * 3 + 0.2)
        elif shape == 'lance':
            w = math.sin(math.pi * s) ** 0.9 * (1 - 0.3 * s)
        elif shape == 'round':
            w = math.sin(math.pi * min(1, s * 0.98 + 0.02)) ** 0.5
        elif shape == 'tri':      # birch: broad near the base, long taper
            w = min(1, s * 4) * (1 - s) ** 0.9 * 1.25
        elif shape == 'needle':
            w = 1 - 0.6 * s ** 2
        elif shape == 'petal':    # broad round tip, narrow claw
            w = min(1, (s * 1.6) ** 0.9) * math.sqrt(max(0.0, 1 - max(0, s - 0.55) ** 2 / 0.2025)) if s < 1 else 0.05
        else:
            w = 1.0
        if serr and 0.05 < s < 0.95:
            w *= 1 - serr * (i % 2)
        ws.append(max(0.0, w) * W)
    if tip_col is None and mid_col is None:
        cols = col
    else:
        cols = []
        for i in range(n):
            s = i / (n - 1)
            c = mixc(col, tip_col, s ** 1.5) if tip_col is not None else col
            cols.append((c, mid_col if mid_col is not None else c, c))
    ribbon(A, pts, ws, hint, cols, fold=fold, curl=curl, twist=twist)
    return pts


def stem(A, rng, p0, d0, L, r0, r1, col, n=6, droop=0.0, wander=0.04, lift=0.0, seg=5):
    pts = path(p0, d0, L, n, droop=droop, wander=wander, rng=rng, lift=lift)
    tube(A, pts, [r0 + (r1 - r0) * i / (n - 1) for i in range(n)], seg, col)
    return pts


def along(pts, t):
    """the point and direction at fraction t of a polyline"""
    L = [0.0]
    for i in range(1, len(pts)):
        L.append(L[-1] + (pts[i] - pts[i - 1]).length)
    x = t * L[-1]
    for i in range(1, len(pts)):
        if L[i] >= x or i == len(pts) - 1:
            u = (x - L[i - 1]) / max(1e-9, L[i] - L[i - 1])
            return pts[i - 1].lerp(pts[i], min(1, u)), (pts[i] - pts[i - 1]).normalized()
    return pts[-1], (pts[-1] - pts[-2]).normalized()


def toward_cam(rng, k=0.6):
    """a face hint mostly toward the front camera (-Y), at random angles"""
    return Vector((rng.normal(0, k), -1, rng.normal(0, k))).normalized()


# ---------------------------------------------------------------- grasses
def grass_blades(A, rng, n, H, w, spread, c_base, c_mid, c_tip, lean=(4, 38), droop=(0.1, 0.9), dead=0.08, c_dead=None,
                 fold=0.45, minL=0.4, tipdry=0.25, rows=8, reach=None):
    c_dead = c_dead or lin('#a89870')
    for i in range(n):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, spread))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.7, 0))
        az2 = az + rng.normal(0, 0.6)
        le = math.radians(rng.uniform(*lean)) * (0.6 + 0.8 * min(1, r / max(1e-6, spread)))
        d0 = Vector((math.sin(le) * math.cos(az2), math.sin(le) * math.sin(az2), math.cos(le)))
        L = H * rng.uniform(minL, 1.0)
        pts = path(base, d0, L, rows, droop=rng.uniform(*droop) * (0.5 + L / H), wander=0.25, rng=rng)
        # keep the tuft inside `reach` of the centre (a blade bent further is drawn in), and no blade below ground
        if reach is not None:
            far = max(math.hypot(q.x, q.y) for q in pts)
            if far > reach:
                k = (reach - base.length) / max(1e-6, far - base.length)
                pts = [Vector((base.x + (q.x - base.x) * k, base.y + (q.y - base.y) * k, q.z)) for q in pts]
        pts = [Vector((q.x, q.y, max(q.z, 0.004 * (i > 0)))) for i, q in enumerate(pts)]
        ww = w * rng.uniform(0.7, 1.25)
        widths = [ww * (1 - s ** 2.2) * (0.6 + 0.4 * min(1, s * 5)) + 0.0004 for s in np.linspace(0, 1, rows)]
        hint = Vector((math.cos(az2), math.sin(az2), 0.2))
        is_dead = rng.random() < dead
        g = 1 + rng.normal(0, 0.12)
        cols = []
        dry_from = 1 - rng.random() * tipdry if rng.random() < 0.5 else 1.1
        for k in range(rows):
            s = k / (rows - 1)
            c = mixc(c_base, c_mid, min(1, s * 6)) if s < 0.17 else mixc(c_mid, c_tip, (s - 0.17) / 0.83)
            if is_dead:
                c = jit(rng, c_dead, 0.1) if k == 0 else cols[0][0] * (1 + 0.1 * s)
            elif s > dry_from:
                c = mixc(c, c_dead, min(1, (s - dry_from) * 6))
            c = c * g
            cols.append((c * 0.93, c * 1.08, c * 0.93))
        ribbon(A, pts, widths, hint, cols, fold=fold * rng.uniform(0.5, 1.2), twist=rng.normal(0, 0.8))


def cell_meadow(A, rng):
    """a lush meadow tuft, 0.6 m: fine leafy blades, mid green, with paler sheaths and a few yellowed ones"""
    grass_blades(A, rng, 340, 0.55, 0.0055, 0.045, lin('#7a8a4a'), lin('#4a7428'), lin('#77983a'), lean=(2, 26), droop=(0.2, 0.9),
                 dead=0.05, fold=0.5, reach=0.3)
    grass_blades(A, rng, 90, 0.35, 0.007, 0.04, lin('#7a8a4a'), lin('#3f6a22'), lin('#5d8a2e'), lean=(8, 45), droop=(0.5, 1.3), dead=0.03, reach=0.3)


def seedhead_panicle(A, rng, top, d, L, c_stalk, c_spike, k=1.0):
    """an open panicle: a nodding axis with whorls of fine branches carrying tiny spikelets"""
    axis = path(top, d, L, 7, droop=0.35, wander=0.1, rng=rng)
    tube(A, axis, [0.0008] * 7, 3, c_stalk)
    for j in range(9):
        t = 0.08 + 0.85 * j / 8
        p, dd = along(axis, t)
        for b in range(rng.integers(2, 4)):
            a = rng.uniform(0, TAU)
            out = (dd * 0.5 + Vector((math.cos(a), math.sin(a), -0.2)) * 0.8).normalized()
            Lb = L * 0.35 * (1 - t * 0.7) * rng.uniform(0.6, 1.1)
            br = path(p, out, Lb, 4, droop=0.25, rng=rng, wander=0.1)
            tube(A, br, [0.0005] * 4, 3, c_stalk)
            for q in br[1:]:
                for _ in range(2):
                    sd = (out + Vector(rng.normal(0, 0.5, 3))).normalized()
                    leaf(A, rng, q, sd, toward_cam(rng, 1.0), 0.006 * k, 0.0018 * k, jit(rng, c_spike, 0.15), shape='lance', n=3, fold=0.3)


def seedhead_spike(A, rng, top, d, L, c_spike):
    """a dense cylindrical spike (timothy): a tube with short bristly florets all round"""
    axis = path(top, d, L, 6, droop=0.05)
    tube(A, axis, [0.0032, 0.0038, 0.0038, 0.0035, 0.003, 0.0015], 6, jit(rng, c_spike, 0.08))
    for j in range(70):
        p, dd = along(axis, rng.random())
        a = rng.uniform(0, TAU)
        _, s, f = frame(dd, Vector((0.3, 0.1, 1)))
        out = (s * math.cos(a) + f * math.sin(a) + dd * 0.4).normalized()
        leaf(A, rng, p + out * 0.002, out, toward_cam(rng, 1.0), 0.004, 0.0016, jit(rng, c_spike, 0.12), shape='lance', n=3, fold=0.2)


def cell_tall(A, rng):
    """tall seeding grass, 1.0 m: a leafy tuft below, nodding panicles and timothy spikes above, straw and purple-tan"""
    grass_blades(A, rng, 160, 0.55, 0.0055, 0.04, lin('#7a8a4a'), lin('#557a2e'), lin('#86984a'), lean=(3, 24), droop=(0.3, 0.9), dead=0.12, tipdry=0.4, reach=0.2)
    for i in range(20):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, 0.025))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.6, 0))
        H = rng.uniform(0.72, 0.98)
        d0 = Vector((rng.normal(0, 0.08), rng.normal(0, 0.05), 1)).normalized()
        c_st = jit(rng, lin('#8a9050'), 0.1)
        pts = stem(A, rng, base, d0, H * 0.85, 0.0018, 0.0011, [mixc(lin('#6f8a3a'), c_st, i / 6) for i in range(7)], n=7, wander=0.05, seg=4)
        # a stem leaf or two
        for k in range(2):
            p, dd = along(pts, 0.2 + 0.25 * k)
            a = rng.uniform(0, TAU)
            leaf(A, rng, p, (dd + Vector((math.cos(a), math.sin(a), 0)) * 0.8).normalized(), Vector((math.cos(a), math.sin(a), 0.3)),
                 rng.uniform(0.12, 0.2), 0.006, lin('#5d7e32'), shape='lance', n=6, fold=0.4, droop=0.6, tip_col=lin('#9a9a5a'))
        top = pts[-1]; dd = (pts[-1] - pts[-2]).normalized()
        if rng.random() < 0.6:
            seedhead_panicle(A, rng, top, dd, H * 0.17, lin('#9a8a5a'), rng.choice([lin('#b0a070'), lin('#9a7a7a'), lin('#c0b080')]))
        else:
            seedhead_spike(A, rng, top, dd, rng.uniform(0.06, 0.1), lin('#a8a070') if rng.random() < 0.5 else lin('#8a9a5a'))


def cell_dry(A, rng):
    """dry golden grass, 0.7 m: curling straw blades with grey dead ones, oat-like drooping seed heads"""
    grass_blades(A, rng, 230, 0.5, 0.0045, 0.06, lin('#b8a878'), lin('#c8a860'), lin('#e0c888'), lean=(5, 50), droop=(0.3, 1.4), dead=0.25,
                 c_dead=lin('#8e8670'), fold=0.7, tipdry=0.0, reach=0.33)
    for i in range(14):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, 0.035))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.6, 0))
        d0 = Vector((rng.normal(0, 0.18), rng.normal(0, 0.08), 1)).normalized()
        H = rng.uniform(0.45, 0.66)
        pts = stem(A, rng, base, d0, H, 0.0016, 0.001, lin('#c8b078'), n=6, wander=0.06, seg=4, droop=0.15)
        top = pts[-1]; dd = (pts[-1] - pts[-2]).normalized()
        # oat-like: spikelets hanging on thin branches
        axis = path(top, dd, 0.12, 6, droop=0.5)
        tube(A, axis, [0.0007] * 6, 3, lin('#c0a868'))
        for j in range(10):
            p, ad = along(axis, rng.uniform(0.1, 1))
            a = rng.uniform(0, TAU)
            hang = Vector((math.cos(a) * 0.6, math.sin(a) * 0.4, -1)).normalized()
            q = p + hang * 0.01
            tube(A, [p, q], [0.0005, 0.0005], 3, lin('#c0a868'))
            leaf(A, rng, q, hang, toward_cam(rng, 0.8), rng.uniform(0.014, 0.022), 0.0045, jit(rng, lin('#e2cc90'), 0.08), shape='lance',
                 n=4, fold=0.6, tip_col=lin('#f0e0b0'))


def cell_reeds(A, rng):
    """reeds and cattails for wet shores, 1.8 m: tall strap leaves (grey-green, the outer ones dying back) and brown
    velvet cattail spikes with their thin pale tips"""
    for i in range(48):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, 0.06))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.5, 0))
        le = math.radians(rng.uniform(1, 8)) * (0.5 + r / 0.06)
        az2 = az + rng.normal(0, 0.4)
        d0 = Vector((math.sin(le) * math.cos(az2), math.sin(le) * math.sin(az2), math.cos(le)))
        L = rng.uniform(0.9, 1.75)
        pts = path(base, d0, L, 10, droop=rng.uniform(0.0, 0.22) * L, wander=0.05, rng=rng)
        W = rng.uniform(0.012, 0.018)
        dead = rng.random() < 0.2
        cb, cm, ct = (lin('#a8a078'), lin('#62764a'), lin('#8a9258')) if not dead else (lin('#9a8a68'), lin('#a89a70'), lin('#8a7a5a'))
        cols = []
        for k in range(10):
            s = k / 9
            c = mixc(cb, cm, min(1, s * 4)) if s < 0.25 else mixc(cm, ct, (s - 0.25) / 0.75)
            if s > 0.85 and not dead and rng.random() < 0.6:
                c = mixc(c, lin('#9a8058'), (s - 0.85) * 6)
            c = jit(rng, c, 0.05) if k == 0 else c
            cols.append((c * 0.92, c * 1.06, c * 0.92))
        ws = [W * (1 - s ** 3) * (0.7 + 0.3 * min(1, s * 6)) for s in np.linspace(0, 1, 10)]
        ribbon(A, pts, ws, Vector((math.cos(az2), math.sin(az2), 0)), cols, fold=0.35, twist=rng.normal(0, 1.2))
    for i in range(6):
        base = Vector(((i - 2.5) * 0.03 + rng.normal(0, 0.01), rng.normal(0, 0.03), 0))
        d0 = Vector(((i - 2.5) * 0.02 + rng.normal(0, 0.02), rng.normal(0, 0.03), 1)).normalized()
        H = rng.uniform(1.35, 1.7)
        pts = stem(A, rng, base, d0, H, 0.004, 0.0025, lin('#7a8a52'), n=8, wander=0.02, seg=6)
        p0, dd = along(pts, 0.78)
        spike = path(p0, dd, 0.16, 6)
        brown = jit(rng, lin('#5a3a22'), 0.08)
        tube(A, spike, [0.006, 0.011, 0.012, 0.012, 0.011, 0.006], 10, [brown * (0.85 + 0.25 * (k % 2)) for k in range(6)])
        top = path(spike[-1] + dd * 0.01, dd, 0.12, 4)
        tube(A, top, [0.0028, 0.0026, 0.0022, 0.0008], 5, lin('#b8a878'))


def fern_frond(A, rng, base, d, normal, L, k_w=1.0, col=None, stipe=0.15, pairs=17, curl=0.35):
    """a bipinnate frond (lady fern): a bare stipe, then alternate pinnae, each a row of pinnule pairs; laid in the
    plane facing `normal`, tip nodding"""
    col = col or lin('#3a6424')
    rach = path(base, d, L, 18, droop=curl)
    tube(A, rach, [0.0025 - 0.002 * i / 17 for i in range(18)], 4, lin('#6a7a3a'))
    for j in range(pairs):
        t = stipe + (1 - stipe) * (j + 0.5) / pairs
        p, dd = along(rach, t)
        _, side, face = frame(dd, normal)
        s = (j - 0) / pairs
        Lp = L * 0.2 * k_w * math.sin(math.pi * min(1, (s * 0.92 + 0.08))) ** 0.85 * (1.15 - 0.4 * s) + 0.008
        for sg in (-1, 1):
            q0 = p + dd * (0.004 * sg)
            pd = (side * sg * 0.9 + dd * 0.42).normalized()
            pin = path(q0, pd, Lp, 6, droop=0.08)
            tube(A, pin, [0.0009] * 6, 3, lin('#5a7a32'))
            npin = max(3, int(Lp / 0.008))
            for m in range(npin):
                u = (m + 0.5) / npin
                q, qd = along(pin, u)
                _, ps, pf = frame(qd, normal)
                Ll = Lp * 0.28 * (1.1 - u * 0.7) + 0.003
                for sg2 in (-1, 1):
                    c = jit(rng, mixc(col, lin('#6a9a34'), (s * 0.5 + u * 0.5) ** 1.5), 0.08, 0.03)
                    leaf(A, rng, q, (ps * sg2 + qd * 0.6).normalized(), normal + Vector(rng.normal(0, 0.15, 3)), Ll, Ll * 0.36, c,
                         shape='lance', n=4, fold=0.25, serr=0.3, mid_col=c * 1.15)


def cell_fern(A, rng):
    """one lady-fern frond, 0.7 m, flat to the camera (the cards bend it into an arch)"""
    fern_frond(A, rng, Vector((0, 0, 0)), Vector((0.0, 0, 1)), Vector((0, -1, 0)), 0.68, curl=0.08)


def moss_shoots(A, rng, n, W, H, c0, c1):
    for i in range(n):
        x, y = rng.uniform(-W / 2, W / 2, 2)
        # cushions: height from a few bumps
        z = 0.0
        p = Vector((x, y, z))
        d = Vector((rng.normal(0, 0.3), rng.normal(0, 0.3), 1)).normalized()
        c = jit(rng, mixc(c0, c1, rng.random()), 0.12, 0.05)
        for k in range(5):
            a = TAU * k / 5 + rng.random()
            out = (d * 0.5 + Vector((math.cos(a), math.sin(a), 0))).normalized()
            leaf(A, rng, p + d * 0.004, out, d, 0.005, 0.0016, c, shape='lance', n=3, fold=0.3, tip_col=c * 1.35)


def cell_moss_top(A, rng):
    """a moss carpet seen from above, 0.5 m: cushions of tiny star-shaped shoots, yellow-green to deep green, with
    rust-coloured spore stalks; irregular patches (the gaps are alpha)"""
    for blob_ in range(9):
        cx, cy = rng.uniform(-0.17, 0.17, 2); R = rng.uniform(0.06, 0.12)
        for i in range(int(900 * R / 0.1)):
            a = rng.uniform(0, TAU); r = R * math.sqrt(rng.random())
            p = Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, 0.02 * (1 - (r / R) ** 2)))
            d = Vector((rng.normal(0, 0.25), rng.normal(0, 0.25), 1)).normalized()
            c = jit(rng, mixc(lin('#5a7a22'), lin('#9aaa38'), rng.random() ** 1.5), 0.12, 0.05)
            if rng.random() < 0.08:
                c = jit(rng, lin('#3a4a1a'), 0.1)
            for k in range(5):
                aa = TAU * k / 5 + rng.random()
                out = (d * 0.3 + Vector((math.cos(aa), math.sin(aa), 0))).normalized()
                leaf(A, rng, p, out, d, 0.0055, 0.0018, c, shape='lance', n=3, fold=0.2, tip_col=c * 1.3)
        for i in range(int(25 * R / 0.1)):
            a = rng.uniform(0, TAU); r = R * 0.8 * math.sqrt(rng.random())
            p = Vector((cx + math.cos(a) * r, cy + math.sin(a) * r, 0.02))
            q = p + Vector((rng.normal(0, 0.006), rng.normal(0, 0.006), 0.02))
            tube(A, [p, q], [0.0005, 0.0004], 3, lin('#8a3a1a'))
            blob(A, q, q - p, 0.0012, lin('#6a4020'), nu=5, nv=3, rz=0.002)


# ---------------------------------------------------------------- flowers
def basal_leaves(A, rng, n, L, W, col, shape='lance', spread=0.04, rise=(20, 60), droop=0.5, n_rows=6, fold=0.35, serr=0.0, tip=None):
    for i in range(n):
        az = rng.uniform(0, TAU)
        el = math.radians(rng.uniform(*rise))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el) * 0.6, math.sin(el)))
        p = Vector((math.cos(az) * rng.uniform(0, spread), math.sin(az) * rng.uniform(0, spread) * 0.5, 0.0))
        leaf(A, rng, p, d, Vector((0, 0, 1)) * 0.6 + toward_cam(rng, 0.8), L * rng.uniform(0.6, 1.1), W * rng.uniform(0.8, 1.15),
             jit(rng, col, 0.1), shape=shape, n=n_rows, fold=fold, droop=droop, tip_col=tip, serr=serr,
             mid_col=jit(rng, col, 0.05) * 1.25)


def palmate(A, rng, p, axis, n, L, W, col, droop=0.25):
    """a palmate leaf (lupin): leaflets radiating from the petiole's top"""
    _, s, f = frame(axis, Vector((0.2, -0.3, 1)))
    for k in range(n):
        a = TAU * k / n + rng.normal(0, 0.1)
        d = (s * math.cos(a) + f * math.sin(a) + axis * 0.15).normalized()
        leaf(A, rng, p, d, axis, L * rng.uniform(0.85, 1.1), W, jit(rng, col, 0.06), shape='lance', n=6, fold=0.45, droop=droop,
             mid_col=col * 1.2)


def flower_stalks(A, rng, n, H, spread, col, r0=0.0025, r1=0.0012, lean=0.15, wander=0.06, seg=5, n_pts=8):
    out = []
    for i in range(n):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, spread))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.5, 0))
        d0 = Vector((rng.normal(0, lean), rng.normal(0, lean * 0.5), 1)).normalized()
        h = H * rng.uniform(0.65, 1.0)
        out.append(stem(A, rng, base, d0, h, r0, r1, col, n=n_pts, wander=wander, seg=seg))
    return out


def cell_lupin(A, rng):
    """lupins, 1.0 m: a mound of palmate leaves and 4 dense conical spikes of pea flowers, blue-violet opening from
    the bottom, pale buds at the tips (one pink, one paler)"""
    for i in range(26):
        az = rng.uniform(0, TAU); el = math.radians(rng.uniform(30, 80))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el) * 0.6, math.sin(el)))
        pts = stem(A, rng, Vector((rng.normal(0, 0.03), rng.normal(0, 0.01), 0)), d, rng.uniform(0.08, 0.32), 0.002, 0.0015, lin('#5a7a3a'), n=5, droop=0.2)
        palmate(A, rng, pts[-1], Vector((rng.normal(0, 0.3), rng.normal(-0.3, 0.3), 1)).normalized(), rng.integers(8, 11), 0.07, 0.015,
                jit(rng, lin('#46682c'), 0.08))
    spikes = [lin('#5a4cb0'), lin('#4c44a4'), lin('#c46aa6'), lin('#8a78c8'), lin('#5048a8')]
    for i, sc in enumerate(spikes):
        base = Vector(((i - 2) * 0.035 + rng.normal(0, 0.01), rng.normal(0, 0.02), 0))
        d0 = Vector(((i - 2) * 0.05 + rng.normal(0, 0.04), rng.normal(0, 0.05), 1)).normalized()
        H = rng.uniform(0.7, 0.95)
        pts = stem(A, rng, base, d0, H, 0.004, 0.0025, lin('#4e6e30'), n=9, wander=0.04, seg=6)
        # a stem leaf
        p, dd = along(pts, 0.25)
        palmate(A, rng, p + Vector((0.08, 0, 0.02)), Vector((0.2, -0.3, 1)).normalized(), 8, 0.05, 0.01, lin('#4a6e30'))
        tube(A, [p, p + Vector((0.08, 0, 0.02))], [0.0015, 0.0012], 4, lin('#5a7a3a'))
        rac0 = 0.5
        nwh = 26
        for j in range(nwh):
            t = rac0 + (1 - rac0) * j / nwh
            q, dd = along(pts, t)
            u = j / nwh                              # 0 bottom (open) .. 1 top (buds)
            k = 1.0 - 0.6 * u
            _, s, f = frame(dd, Vector((0.3, 0.1, 1)))
            nfl = 5 if u < 0.8 else 4
            for m in range(nfl):
                a = TAU * m / nfl + j * 0.6
                out = s * math.cos(a) + f * math.sin(a)
                ped = (out * 0.9 + dd * 0.15).normalized()
                fp = q + ped * 0.009 * k
                tube(A, [q, fp], [0.0008, 0.0007], 3, lin('#6a7a4a'))
                if u < 0.75:
                    c = jit(rng, sc, 0.06, 0.03)
                    # the banner: an upright, back-curved petal, pale at its centre on the lower flowers
                    leaf(A, rng, fp, (dd * 0.9 + out * 0.3).normalized(), out, 0.014 * k, 0.013 * k, c * 0.92, shape='round', n=5, fold=0.2,
                         curl=-0.3, mid_col=mixc(c, lin('#f0ecf4'), 0.6 if u < 0.4 else 0.25))
                    # the wings and keel: a small boat shape forward and down
                    blob(A, fp + out * 0.006 * k - dd * 0.002, (out - dd * 0.4), 0.004 * k, c * 0.8, nu=6, nv=4, rz=0.007 * k)
                else:
                    c = mixc(sc * 0.7, lin('#7a8a5a'), (u - 0.75) * 3)
                    blob(A, fp, (dd + out * 0.6), 0.0035 * k, jit(rng, c, 0.08), nu=6, nv=4, rz=0.006 * k)
        tip, dd = along(pts, 1.0)
        blob(A, tip, dd, 0.003, lin('#7a8a5a'), nu=6, nv=4, rz=0.008)


def cell_fireweed(A, rng):
    """fireweed (rosebay willowherb), 1.1 m: reddish stems, spiralling willow leaves, magenta four-petalled flowers
    on the upper third, nodding buds at the tip and slender red seed pods below the flowers"""
    for i in range(5):
        base = Vector((rng.normal(0, 0.07), rng.normal(0, 0.02), 0))
        d0 = Vector((rng.normal(0, 0.08), rng.normal(0, 0.04), 1)).normalized()
        H = rng.uniform(0.8, 1.05)
        pts = stem(A, rng, base, d0, H, 0.0035, 0.0018, [mixc(lin('#6a5a38'), lin('#8a3a40'), i / 8) for i in range(9)], n=9, wander=0.04, seg=5)
        for j in range(26):
            t = 0.05 + 0.6 * j / 26
            p, dd = along(pts, t)
            a = j * 2.4
            out = Vector((math.cos(a), math.sin(a) * 0.8, 0))
            leaf(A, rng, p, (out + dd * 0.6).normalized(), (Vector((0, 0, 1)) * 0.7 + toward_cam(rng, 0.5)).normalized(),
                 0.1 * (1.1 - t * 0.8) * rng.uniform(0.85, 1.1), 0.012, jit(rng, lin('#3e5e2a'), 0.08), shape='lance', n=6, fold=0.35, droop=0.5,
                 mid_col=lin('#7a8a5a'), tip_col=lin('#4a6a2a') if rng.random() < 0.7 else lin('#8a4a30'))
        for j in range(22):
            t = 0.66 + 0.34 * j / 22
            p, dd = along(pts, t)
            u = j / 22
            a = j * 2.4
            out = Vector((math.cos(a), math.sin(a) * 0.8, 0))
            if u < 0.25:      # seed pods
                pod = path(p, (out * 0.5 + dd).normalized(), rng.uniform(0.04, 0.06), 4)
                tube(A, pod, [0.0013, 0.0015, 0.0012, 0.0006], 4, lin('#8a3048'))
            elif u < 0.75:    # open flowers on pedicels
                fp = p + (out * 0.8 + dd * 0.3).normalized() * 0.015
                tube(A, [p, fp], [0.0008, 0.0008], 3, lin('#9a3a58'))
                face = (out * 0.6 + toward_cam(rng, 0.5) * 0.6 + Vector((0, 0, 0.3))).normalized()
                _, s, f = frame(face, Vector((0, 0, 1)))
                c = jit(rng, lin('#c83c8c'), 0.08, 0.03)
                for m in range(4):
                    aa = TAU * m / 4 + rng.normal(0, 0.15) + 0.4
                    pd = (s * math.cos(aa) + f * math.sin(aa) + face * 0.25).normalized()
                    leaf(A, rng, fp, pd, face, 0.016, 0.013, c, shape='petal', n=5, fold=0.0, curl=0.2, mid_col=c * 1.1, tip_col=c * 1.12)
                    aa2 = aa + math.pi / 4
                    sd = (s * math.cos(aa2) + f * math.sin(aa2) - face * 0.2).normalized()
                    leaf(A, rng, fp, sd, face, 0.011, 0.003, lin('#6a2440'), shape='lance', n=3, fold=0.2)
                blob(A, fp + face * 0.004, face, 0.0015, lin('#f0e0f0'), nu=5, nv=3, rz=0.004)
            else:             # buds
                fp = p + (out * 0.5 + dd * 0.4 - Vector((0, 0, 0.3))).normalized() * 0.01
                blob(A, fp, (out - Vector((0, 0, 0.5))), 0.0028 * (1.3 - u), jit(rng, lin('#8a2a5a'), 0.1), nu=6, nv=4, rz=0.008 * (1.3 - u))


def daisy_head(A, rng, c, face, r=0.022, n=22, ray=lin('#f4f2ea'), disc=lin('#e2a818')):
    _, s, f = frame(face, Vector((0, 0, 1)) if abs(face.z) < 0.9 else Vector((0, 1, 0)))
    for m in range(n):
        a = TAU * m / n + rng.normal(0, 0.05)
        d = (s * math.cos(a) + f * math.sin(a) + face * rng.normal(-0.05, 0.1)).normalized()
        rc = jit(rng, ray, 0.04, 0.0)
        leaf(A, rng, c + d * r * 0.25, d, face, r * rng.uniform(0.8, 1.0), r * 0.22, rc, shape='obovate', n=4, fold=0.0, curl=0.15,
             mid_col=rc * 0.93, droop=0.05)
    blob(A, c + face * 0.001, face, r * 0.27, disc, nu=10, nv=4, rz=r * 0.14,
         cols=lambda z: mixc(disc * 0.75, disc * 1.05, (z + 1) / 2))


def cell_daisy(A, rng):
    """ox-eye daisies, 0.7 m: a rosette of dark toothed leaves, wiry stems and white-rayed heads at every angle"""
    basal_leaves(A, rng, 28, 0.08, 0.018, lin('#3a5a26'), shape='obovate', rise=(10, 50), droop=0.3, serr=0.2)
    stalks = flower_stalks(A, rng, 15, 0.6, 0.03, lin('#5a7a36'), r0=0.0018, r1=0.0012, lean=0.11, wander=0.22, n_pts=8)
    for pts in stalks:
        for k in range(2):
            p, dd = along(pts, 0.15 + 0.25 * k)
            a = rng.uniform(0, TAU)
            leaf(A, rng, p, (dd + Vector((math.cos(a), math.sin(a), 0))).normalized(), toward_cam(rng, 0.8), 0.04, 0.006,
                 lin('#3e6028'), shape='lance', n=5, fold=0.3, serr=0.3, droop=0.2)
        top, dd = pts[-1], (pts[-1] - pts[-2]).normalized()
        if rng.random() < 0.12:
            blob(A, top, dd, 0.006, lin('#4a6a30'), nu=8, nv=4, rz=0.005)
            continue
        face = (dd * 0.4 + toward_cam(rng, 0.6) * 0.8 + Vector((0, 0, 0.4))).normalized()
        daisy_head(A, rng, top, face, r=rng.uniform(0.019, 0.026))


def cell_poppy(A, rng):
    """field poppies, 0.6 m: grey-green lobed leaves, wavy hairy stems, crumpled scarlet cups with black blotches,
    nodding buds and a ripening capsule"""
    for i in range(18):
        az = rng.uniform(0, TAU); el = math.radians(rng.uniform(15, 60))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el) * 0.6, math.sin(el)))
        mid = leaf(A, rng, Vector((rng.normal(0, 0.02), 0, 0)), d, Vector((0, 0, 1)), rng.uniform(0.09, 0.15), 0.01, lin('#5a7240'), shape='lance', n=6, fold=0.2, droop=0.4)
        for k in range(1, 5):
            p, dd = along(mid, k / 5)
            for sg in (-1, 1):
                _, s, f = frame(dd, Vector((0, 0, 1)))
                leaf(A, rng, p, (s * sg + dd * 0.5).normalized(), Vector((0, 0, 1)), 0.04 * (1 - k / 6), 0.014, jit(rng, lin('#5a7240'), 0.06),
                     shape='lance', n=4, fold=0.2, serr=0.3)
    stalks = flower_stalks(A, rng, 11, 0.5, 0.03, lin('#6a8040'), r0=0.0018, r1=0.0014, lean=0.14, wander=0.3, n_pts=9)
    for i, pts in enumerate(stalks):
        top, dd = pts[-1], (pts[-1] - pts[-2]).normalized()
        if i in (5, 6, 9):  # nodding bud on a hooked stem
            hook = path(top, dd, 0.04, 5, droop=1.8)
            tube(A, hook, [0.0014] * 5, 4, lin('#6a8040'))
            blob(A, hook[-1] + Vector((0, 0, -0.008)), Vector((0.2, 0, -1)), 0.0065, lin('#5e7a3a'), nu=8, nv=5, rz=0.011)
            continue
        if i == 7:          # a capsule, petals fallen
            blob(A, top + dd * 0.008, dd, 0.006, lin('#7a8a58'), nu=8, nv=5, rz=0.009)
            blob(A, top + dd * 0.017, dd, 0.0065, lin('#4a4a38'), nu=8, nv=2, rz=0.0015)
            continue
        face = (dd * 0.5 + toward_cam(rng, 0.5) * 0.7 + Vector((0, 0, 0.4))).normalized()
        _, s, f = frame(face, Vector((0, 0, 1)) if abs(face.z) < 0.9 else Vector((0, 1, 0)))
        red = jit(rng, lin('#d42418'), 0.06, 0.03)
        for m in range(4):
            a = TAU * m / 4 + rng.normal(0, 0.2)
            pd = (s * math.cos(a) + f * math.sin(a) + face * 0.9).normalized()
            n = 7
            pts_p = path(top, pd, 0.034 * rng.uniform(0.9, 1.1), n, droop=-0.0)
            # crumple: small random offsets along the petal
            pts_p = [q + Vector(rng.normal(0, 0.0012, 3)) * (k / (n - 1)) for k, q in enumerate(pts_p)]
            ws = [0.042 * (min(1, (k / (n - 1)) * 2.2) ** 0.8) * (1 - 0.35 * max(0, k / (n - 1) - 0.7)) + 0.004 for k in range(n)]
            cols = []
            for k in range(n):
                sv = k / (n - 1)
                c = lin('#1a1210') if sv < 0.18 else mixc(red * 0.75, red, min(1, (sv - 0.18) * 3))
                cols.append((c * 0.95, c, c * 0.95))
            ribbon(A, pts_p, ws, face, cols, curl=0.5, twist=rng.normal(0, 0.3))
        blob(A, top + face * 0.007, face, 0.0055, lin('#6a7a50'), nu=8, nv=4, rz=0.006)
        blob(A, top + face * 0.0125, face, 0.0058, lin('#3a3a48'), nu=8, nv=2, rz=0.0014)
        for m in range(26):
            a = TAU * m / 26
            d = (s * math.cos(a) + f * math.sin(a) + face * 0.6).normalized()
            leaf(A, rng, top + face * 0.004, d, face, 0.009, 0.0012, lin('#18141a'), shape='needle', n=3, fold=0.0)


def cell_buttercup(A, rng):
    """meadow buttercups, 0.5 m: deeply cut basal leaves, branched wiry stems, glossy yellow cups and green buds"""
    for i in range(9):
        az = rng.uniform(0, TAU); el = math.radians(rng.uniform(40, 75))
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el) * 0.5, math.sin(el)))
        pts = stem(A, rng, Vector((rng.normal(0, 0.02), 0, 0)), d, rng.uniform(0.06, 0.14), 0.0015, 0.0012, lin('#5a7a36'), n=4, droop=0.3)
        ax = Vector((rng.normal(0, 0.3), rng.normal(-0.4, 0.3), 1)).normalized()
        _, s, f = frame(ax, Vector((0.2, -0.3, 1)))
        for k in range(3):
            a = TAU * k / 3 + rng.normal(0, 0.15)
            dd = (s * math.cos(a) + f * math.sin(a)).normalized()
            lb = leaf(A, rng, pts[-1], dd, ax, 0.035, 0.022, jit(rng, lin('#3c6226'), 0.07), shape='obovate', n=5, fold=0.3, serr=0.35)
    stalks = flower_stalks(A, rng, 6, 0.48, 0.03, lin('#5e7e34'), r0=0.0016, r1=0.001, lean=0.15, n_pts=7)
    tips = []
    for pts in stalks:
        tips.append((pts[-1], (pts[-1] - pts[-2]).normalized()))
        for k in range(2):
            p, dd = along(pts, rng.uniform(0.5, 0.85))
            a = rng.uniform(0, TAU)
            br = stem(A, rng, p, (dd + Vector((math.cos(a), math.sin(a) * 0.5, 0.2)) * 0.9).normalized(), rng.uniform(0.06, 0.12), 0.001, 0.0008,
                      lin('#5e7e34'), n=4, seg=4, lift=0.4)
            tips.append((br[-1], (br[-1] - br[-2]).normalized()))
            leaf(A, rng, p, (dd + Vector((math.cos(a + 2), math.sin(a + 2), 0))).normalized(), toward_cam(rng), 0.025, 0.004, lin('#3e6428'), shape='lance', n=4)
    for top, dd in tips:
        if rng.random() < 0.2:
            blob(A, top, dd, 0.0035, lin('#5a7a2a'), nu=6, nv=4)
            continue
        face = (dd * 0.5 + toward_cam(rng, 0.6) * 0.7 + Vector((0, 0, 0.3))).normalized()
        _, s, f = frame(face, Vector((0, 0, 1)) if abs(face.z) < 0.9 else Vector((0, 1, 0)))
        y = jit(rng, lin('#f4c414'), 0.05, 0.02)
        for m in range(5):
            a = TAU * m / 5 + rng.normal(0, 0.1)
            pd = (s * math.cos(a) + f * math.sin(a) + face * 0.7).normalized()
            leaf(A, rng, top, pd, face, 0.011, 0.011, y * 0.9, shape='round', n=5, curl=0.35, mid_col=y * 1.05, tip_col=y * 1.08)
        blob(A, top + face * 0.003, face, 0.0028, lin('#c8b030'), nu=8, nv=3, rz=0.0018)


def cell_heather(A, rng):
    """heather (ling), 0.35 m mound, 0.7 m across: wiry brown stems, dark scale-leaved shoots and spikes of tiny
    pink-purple bells on the upper shoots"""
    for i in range(70):
        az = rng.uniform(0, TAU); r = abs(rng.normal(0, 0.06))
        base = Vector((math.cos(az) * r, math.sin(az) * r * 0.4, 0))
        le = math.radians(rng.uniform(10, 60)) * (0.6 + r / 0.06)
        d0 = Vector((math.sin(le) * math.cos(az), math.sin(le) * math.sin(az) * 0.5, math.cos(le)))
        L = rng.uniform(0.15, 0.3)
        main = stem(A, rng, base, d0, L, 0.0025, 0.0012, lin('#5a4030'), n=5, wander=0.3, lift=0.4)
        shoots = [main]
        for k in range(3):
            p, dd = along(main, rng.uniform(0.3, 0.8))
            a = rng.uniform(0, TAU)
            shoots.append(stem(A, rng, p, (dd + Vector((math.cos(a), math.sin(a), 0.3)) * 0.7).normalized(), L * rng.uniform(0.3, 0.6), 0.0012,
                               0.0008, lin('#5a4030'), n=4, wander=0.3, lift=0.5, seg=4))
        for sh in shoots:
            flowering = rng.random() < 0.75
            pink = jit(rng, rng.choice([lin('#b46aa6'), lin('#c47cb4'), lin('#9a5a9a'), lin('#d090c0')]), 0.08)
            Ls = sum((sh[i] - sh[i - 1]).length for i in range(1, len(sh)))
            nn = int(Ls / 0.0025)
            for j in range(nn):
                t = 0.15 + 0.85 * j / nn
                p, dd = along(sh, t)
                a = rng.uniform(0, TAU)
                _, s, f = frame(dd, Vector((0.3, 0.1, 1)))
                out = (s * math.cos(a) + f * math.sin(a))
                if flowering and t > 0.45 and rng.random() < 0.8:
                    blob(A, p + out * 0.003, out - dd * 0.3, 0.0021, jit(rng, pink, 0.08), nu=5, nv=3, rz=0.0026)
                else:
                    leaf(A, rng, p, (dd * 0.8 + out).normalized(), out, 0.0055, 0.0018, jit(rng, lin('#34502a'), 0.12), shape='needle', n=3)


def clover_leaf(A, rng, p, axis, L=0.016):
    _, s, f = frame(axis, Vector((0.2, -0.3, 1)))
    for k in range(3):
        a = TAU * k / 3 + rng.normal(0, 0.1)
        d = (s * math.cos(a) + f * math.sin(a)).normalized()
        n = 5
        pts = path(p, d, L * rng.uniform(0.85, 1.1), n)
        ws = [L * 0.8 * math.sin(math.pi * min(1, s_ * 0.92 + 0.08)) ** 0.5 for s_ in np.linspace(0, 1, n)]
        g = jit(rng, lin('#3e6a2a'), 0.08)
        pale = lin('#a8b890')
        cols = []
        for i in range(n):
            sv = i / (n - 1)
            edge = mixc(g, pale, 0.55) if 0.35 < sv < 0.6 else g
            cen = mixc(g, pale, 0.5) if 0.5 < sv < 0.8 else g * 1.1
            cols.append((edge, cen, edge))
        ribbon(A, pts, ws, axis, cols, fold=0.15)


def clover_head(A, rng, c, axis, pink=False):
    col = lin('#c8667e') if pink else lin('#f0eee0')
    blob(A, c, axis, 0.008, col * 0.8, nu=8, nv=5)
    for m in range(36):
        d = Vector(rng.normal(0, 1, 3)).normalized()
        if d.dot(axis) < -0.6:
            continue
        old = d.dot(axis) < -0.1
        leaf(A, rng, c + d * 0.005, d, d.orthogonal(), 0.007, 0.0025, (lin('#a08a70') if old and not pink else jit(rng, col, 0.06)), shape='lance', n=3)


def clover(A, rng, W=0.4, top=False):
    for i in range(170 if top else 80):
        x = rng.normal(0, W * 0.16); y = rng.normal(0, W * (0.16 if top else 0.06))
        p0 = Vector((x, y, 0))
        h = rng.uniform(0.02, 0.09)
        d = Vector((rng.normal(0, 0.25), rng.normal(0, 0.25), 1)).normalized()
        pts = stem(A, rng, p0, d, h, 0.0009, 0.0008, lin('#7a8a50'), n=4, seg=3, wander=0.1)
        ax = Vector((rng.normal(0, 0.25), rng.normal(0, 0.25) - (0 if top else 0.25), 1)).normalized()
        clover_leaf(A, rng, pts[-1], ax, L=rng.uniform(0.014, 0.02))
    for i in range(14 if top else 10):
        x = rng.normal(0, W * 0.15); y = rng.normal(0, W * (0.15 if top else 0.05))
        pts = stem(A, rng, Vector((x, y, 0)), Vector((rng.normal(0, 0.15), 0, 1)).normalized(), rng.uniform(0.1, 0.17), 0.001, 0.0009, lin('#7a8a50'), n=5, seg=3)
        clover_head(A, rng, pts[-1] + Vector((0, 0, 0.006)), Vector((0, -0.2 if not top else 0, 1)).normalized(), pink=rng.random() < 0.3)


def cell_clover(A, rng):
    """a white and red clover patch, side view, 0.4 m x 0.2 m"""
    clover(A, rng, 0.4, top=False)


def cell_clover_top(A, rng):
    """the clover patch seen from above, 0.4 m"""
    clover(A, rng, 0.4, top=True)


def cell_meadow_top(A, rng):
    """a flowering meadow seen from above, 0.5 m: grass, clover, plantain leaves, daisies and buttercups facing up"""
    grass_blades(A, rng, 200, 0.22, 0.005, 0.09, lin('#7a8a4a'), lin('#4f7a2a'), lin('#7a9a3a'), lean=(15, 60), droop=(0.3, 1.0), dead=0.06, reach=0.24)
    for i in range(60):
        p = Vector((rng.normal(0, 0.09), rng.normal(0, 0.09), 0.03))
        clover_leaf(A, rng, p, Vector((rng.normal(0, 0.2), rng.normal(0, 0.2), 1)).normalized())
    for i in range(11):
        c = Vector((rng.normal(0, 0.08), rng.normal(0, 0.08), 0.15))
        daisy_head(A, rng, c, Vector((rng.normal(0, 0.25), rng.normal(0, 0.25), 1)).normalized(), r=rng.uniform(0.018, 0.024))
    for i in range(12):
        c = Vector((rng.normal(0, 0.08), rng.normal(0, 0.08), 0.12))
        face = Vector((rng.normal(0, 0.3), rng.normal(0, 0.3), 1)).normalized()
        _, s, f = frame(face, Vector((0, 1, 0)))
        y = jit(rng, lin('#f4c414'), 0.05)
        for m in range(5):
            a = TAU * m / 5
            leaf(A, rng, c, (s * math.cos(a) + f * math.sin(a) + face * 0.5).normalized(), face, 0.011, 0.011, y * 0.9, shape='round', n=5, curl=0.3)
        blob(A, c + face * 0.003, face, 0.0028, lin('#c8b030'), nu=8, nv=3, rz=0.0018)
    for i in range(3):
        c = Vector((rng.normal(0, 0.1), rng.normal(0, 0.1), 0.1))
        clover_head(A, rng, c, Vector((0, 0, 1)), pink=rng.random() < 0.5)


def cell_grass_top(A, rng):
    """the meadow tuft from above (for the near-flat cards that cover a clump seen from the air), 0.5 m"""
    grass_blades(A, rng, 220, 0.45, 0.0055, 0.05, lin('#7a8a4a'), lin('#4f7a2a'), lin('#7a9a3a'), lean=(10, 60), droop=(0.4, 1.3), dead=0.06, reach=0.28)


# ---------------------------------------------------------------- shrub and tree sprays
def twig(A, rng, p0, d0, L, r0, r1, col, n=6, wander=0.25, droop=0.0, lift=0.0):
    return stem(A, rng, p0, d0, L, r0, r1, col, n=n, wander=wander, droop=droop, lift=lift, seg=4)


def spray_skeleton(A, rng, H, col, side=7, spread=0.7, r0=0.004, L_side=0.5, droop=0.0):
    """a main shoot up the cell with alternate side shoots; returns every shoot's points"""
    main = twig(A, rng, Vector((0, 0, 0)), Vector((rng.normal(0, 0.08), 0, 1)), H * 0.92, r0, r0 * 0.3, col, n=8, wander=0.15)
    shoots = [main]
    for k in range(side):
        t = 0.15 + 0.75 * k / max(1, side - 1)
        p, dd = along(main, t)
        sg = 1 if k % 2 else -1
        d = (dd * 0.6 + Vector((sg * spread, 0, 0))).normalized()
        shoots.append(twig(A, rng, p, d, H * L_side * (1.05 - t * 0.6) * rng.uniform(0.8, 1.1), r0 * 0.55, r0 * 0.2, col, n=5, droop=droop))
    return shoots


def cell_berry(A, rng):
    """a berry bush's twig, 0.5 m: alternate glossy oval leaves (a few turning) and bunches of red berries"""
    shoots = spray_skeleton(A, rng, 0.48, lin('#5a4a3a'), side=8, spread=0.9, L_side=0.45, droop=0.2)
    for sh in shoots:
        n = int(10 * (sh[-1] - sh[0]).length / 0.15) + 3
        for j in range(n):
            t = 0.12 + 0.88 * j / n
            p, dd = along(sh, t)
            sg = 1 if j % 2 else -1
            _, s, f = frame(dd, Vector((0, -1, 0)))
            d = (dd * 0.7 + s * sg * 0.8 + Vector(rng.normal(0, 0.15, 3))).normalized()
            c = jit(rng, rng.choice([lin('#2f4a1e'), lin('#3c5a24'), lin('#4a6a2c')]), 0.08, 0.04)
            if rng.random() < 0.06:
                c = jit(rng, lin('#a8402a'), 0.1)
            elif rng.random() < 0.06:
                c = jit(rng, lin('#9a8a2a'), 0.1)
            pe = p + d * 0.008
            tube(A, [p, pe], [0.0008, 0.0006], 3, lin('#6a5a3a'))
            leaf(A, rng, pe, d, toward_cam(rng, 0.45), rng.uniform(0.04, 0.06), rng.uniform(0.025, 0.032), c, shape='ovate', n=7, fold=0.35,
                 droop=0.15, mid_col=c * 1.25, serr=0.12)
        for b in range(rng.integers(0, 3)):
            p, dd = along(sh, rng.uniform(0.4, 0.95))
            hang = Vector((rng.normal(0, 0.3), -0.3, -1)).normalized()
            q = p + hang * 0.015
            tube(A, [p, q], [0.0007, 0.0006], 3, lin('#7a4a2a'))
            for m in range(rng.integers(5, 12)):
                bp = q + Vector((rng.normal(0, 0.008), rng.normal(0, 0.005) - 0.004, rng.normal(-0.006, 0.006)))
                tube(A, [q, bp], [0.0004, 0.0004], 3, lin('#7a4a2a'))
                red = jit(rng, lin('#c01c1c'), 0.12, 0.05)
                blob(A, bp, Vector((0, -1, 0.3)), 0.0045, red, nu=8, nv=5, cols=lambda z, r=red: mixc(r * 0.6, r * 1.15, (z + 1) / 2))


def cell_rose(A, rng):
    """a wild (dog) rose spray, 0.5 m: pinnate leaves of toothed leaflets, five-petalled pink flowers paling to white,
    yellow stamens, buds"""
    shoots = spray_skeleton(A, rng, 0.48, lin('#5a6a30'), side=7, spread=0.9, L_side=0.45, droop=0.15)
    flowers = []
    for sh in shoots:
        n = int(4 * (sh[-1] - sh[0]).length / 0.15) + 2
        for j in range(n):
            t = 0.12 + 0.85 * j / n
            p, dd = along(sh, t)
            sg = 1 if j % 2 else -1
            _, s, f = frame(dd, Vector((0, -1, 0)))
            d = (dd * 0.5 + s * sg + Vector(rng.normal(0, 0.15, 3))).normalized()
            rach = path(p, d, 0.06, 4, droop=0.2)
            tube(A, rach, [0.0007] * 4, 3, lin('#5a6a30'))
            hint = toward_cam(rng, 0.45)
            for k, q in enumerate(rach[1:]):
                _, rs, rf = frame((rach[min(k + 2, 3)] - rach[k]).normalized(), hint)
                for sg2 in ((-1, 1) if k < 2 else (0,)):
                    ld = ((rs * sg2 * 0.9) + d * (0.5 if sg2 else 1)).normalized()
                    c = jit(rng, lin('#35562a'), 0.08)
                    leaf(A, rng, q, ld, hint, 0.028, 0.019, c, shape='ovate', n=6, fold=0.25, serr=0.25, mid_col=c * 1.2)
        flowers.append(sh[-1])
        if rng.random() < 0.6:
            flowers.append(along(sh, 0.6)[0])
    for c in flowers:
        face = (toward_cam(rng, 0.5) + Vector((0, 0, 0.3))).normalized()
        if rng.random() < 0.25:
            blob(A, c, face, 0.006, lin('#c86a80'), nu=8, nv=5, rz=0.01, cols=lambda z: mixc(lin('#4a6a2a'), lin('#d07a90'), (z + 1) / 2))
            continue
        _, s, f = frame(face, Vector((0, 0, 1)))
        pink = jit(rng, lin('#e894b0'), 0.06, 0.03)
        for m in range(5):
            a = TAU * m / 5 + rng.normal(0, 0.08)
            pd = (s * math.cos(a) + f * math.sin(a) + face * 0.15).normalized()
            n = 6
            pts = path(c, pd, 0.024, n)
            ws = [0.028 * math.sin(math.pi * min(1, (k / (n - 1)) * 0.75 + 0.1)) ** 0.6 for k in range(n)]
            cols = [(mixc(lin('#f8f4e8'), pink, min(1, (k / (n - 1)) * 1.6)),) * 3 for k in range(n)]
            ribbon(A, pts, ws, face, [tuple(cc) for cc in cols], curl=0.2)
        blob(A, c + face * 0.003, face, 0.006, lin('#e0b020'), nu=10, nv=3, rz=0.002)
        for m in range(30):
            a = rng.uniform(0, TAU)
            d = (s * math.cos(a) + f * math.sin(a) + face * 1.2).normalized()
            q = c + face * 0.002 + d * 0.006
            tube(A, [c + face * 0.002, q], [0.0002, 0.0002], 3, lin('#f0d060'))
            blob(A, q, d, 0.0006, lin('#c89010'), nu=4, nv=2)


def needles_on(A, rng, sh, n, L, W, col, ang=0.8, whorl=1, start=0.05, fresh=None, hint=None, tip_scale=0.6):
    for j in range(n):
        t = start + (1 - start) * j / n
        p, dd = along(sh, t)
        _, s, f = frame(dd, Vector((0.2, 0.3, 1)))
        for w_ in range(whorl):
            a = rng.uniform(0, TAU) if whorl == 1 else TAU * w_ / whorl + j * 1.1
            out = s * math.cos(a) + f * math.sin(a)
            d = (dd * math.cos(ang) + out * math.sin(ang)).normalized()
            c = jit(rng, col, 0.1, 0.03)
            if fresh is not None and t > 0.82:
                c = mixc(c, fresh, (t - 0.82) * 5)
            ll = L * (1 - (1 - tip_scale) * t ** 3) * rng.uniform(0.85, 1.1)
            leaf(A, rng, p, d, hint if hint is not None else out.cross(d), ll, W, c, shape='needle', n=3, fold=0.3,
                 mid_col=c * 1.3)


def cell_juniper(A, rng):
    """common juniper, 0.6 m: a branching upright spray of prickly needles in threes (blue-green with a silver band)
    and a few dusty blue berries"""
    shoots = spray_skeleton(A, rng, 0.58, lin('#5a4030'), side=9, spread=0.55, L_side=0.4, r0=0.003)
    more = []
    for sh in shoots:
        for k in range(5):
            p, dd = along(sh, 0.2 + 0.15 * k)
            sg = 1 if k % 2 else -1
            more.append(twig(A, rng, p, (dd + Vector((sg * 0.8, rng.normal(0, 0.2), 0.3))).normalized(), rng.uniform(0.05, 0.09), 0.0008, 0.0004,
                             lin('#5a4030'), n=4))
    for sh in shoots + more:
        Ls = sum((sh[i] - sh[i - 1]).length for i in range(1, len(sh)))
        needles_on(A, rng, sh, int(Ls / 0.0032), 0.014, 0.0017, lin('#46665a'), ang=0.7, whorl=3, fresh=lin('#7a9a6a'))
        for b in range(rng.integers(0, 3)):
            p, dd = along(sh, rng.uniform(0.3, 0.9))
            blob(A, p + Vector((0, -0.006, 0)), Vector((0, -1, 0)), 0.0038, jit(rng, lin('#3a4a6c'), 0.1), nu=8, nv=5,
                 cols=lambda z: mixc(lin('#2a3050'), lin('#7a88a8'), (z + 1) / 2))


def cell_spruce(A, rng):
    """a young spruce's spray, 0.7 m: a leading shoot and alternate side shoots dense with short four-sided needles,
    dark green, with the season's fresh light-green tips"""
    shoots = spray_skeleton(A, rng, 0.68, lin('#6a4a30'), side=12, spread=0.75, L_side=0.42, r0=0.0035, droop=0.1)
    more = []
    for sh in shoots[1:]:
        for k in range(6):
            p, dd = along(sh, 0.15 + 0.13 * k)
            sg = 1 if k % 2 else -1
            _, s, f = frame(dd, Vector((0, -1, 0)))
            more.append(twig(A, rng, p, (dd * 0.8 + s * sg).normalized(), rng.uniform(0.04, 0.07), 0.0009, 0.0005, lin('#6a4a30'), n=4))
    for sh in shoots + more:
        Ls = sum((sh[i] - sh[i - 1]).length for i in range(1, len(sh)))
        needles_on(A, rng, sh, int(Ls / 0.0022), 0.016, 0.0016, lin('#22402a'), ang=1.0, whorl=3, fresh=lin('#6a9a48'))


def cell_birch(A, rng):
    """a silver birch twig, 0.6 m: a thin dark zig-zag twig, hanging shoots, toothed triangular leaves on long
    stalks, bright green, and a catkin or two"""
    shoots = spray_skeleton(A, rng, 0.58, lin('#4a2e24'), side=11, spread=0.8, L_side=0.5, r0=0.0025, droop=0.6)
    for sh in list(shoots[1:]):
        p, dd = along(sh, 0.5)
        shoots.append(twig(A, rng, p, Vector((rng.normal(0, 0.4), 0, -1)).normalized(), rng.uniform(0.08, 0.14), 0.0008, 0.0004, lin('#4a2e24'), n=4))
    for sh in shoots:
        Ls = sum((sh[i] - sh[i - 1]).length for i in range(1, len(sh)))
        n = int(Ls / 0.024) + 2
        for j in range(n):
            p, dd = along(sh, 0.12 + 0.85 * j / n)
            sg = 1 if j % 2 else -1
            _, s, f = frame(dd, Vector((0, -1, 0)))
            d = (s * sg * 0.7 + Vector((0, 0, -0.6)) + Vector(rng.normal(0, 0.25, 3))).normalized()
            pe = p + d * 0.015
            tube(A, [p, pe], [0.0005, 0.0005], 3, lin('#5a4a2a'))
            c = jit(rng, rng.choice([lin('#4c7a2a'), lin('#5e8a32'), lin('#6e9a3a')]), 0.08, 0.04)
            if rng.random() < 0.04:
                c = lin('#b8a838')
            leaf(A, rng, pe, d, toward_cam(rng, 0.55), rng.uniform(0.04, 0.05), rng.uniform(0.03, 0.036), c, shape='tri', n=6, fold=0.2,
                 serr=0.18, mid_col=c * 1.2, droop=0.1)
        if rng.random() < 0.3:
            p, dd = along(sh, 1.0)
            cat = path(p, Vector((0, 0, -1)), 0.035, 5)
            tube(A, cat, [0.0025, 0.003, 0.003, 0.0025, 0.0012], 6, lin('#6a5a3a'))


def cell_pine(A, rng):
    """a Scots pine shoot, 0.7 m: orange-brown twigs ending in brushes of long paired grey-green needles, and a cone
    (the needles three times as thick as a real one's: a pixel wide in the atlas, they fell under the cut-out in the
    smaller mips, and a pine lost its needles 15 m off)"""
    shoots = spray_skeleton(A, rng, 0.62, lin('#8a5a34'), side=6, spread=0.8, L_side=0.45, r0=0.005)
    for sh in list(shoots[1:]):
        for k in range(2):
            p, dd = along(sh, 0.45 + 0.25 * k)
            sg = 1 if k else -1
            shoots.append(twig(A, rng, p, (dd + Vector((sg * 0.8, 0, 0.5))).normalized(), rng.uniform(0.08, 0.12), 0.002, 0.0015, lin('#8a5a34'), n=4))
    tips = []
    for sh in shoots:
        Ls = sum((sh[i] - sh[i - 1]).length for i in range(1, len(sh)))
        # needles over the last 55% of each shoot, longest just behind the tip
        n = int(Ls * 0.6 / 0.0022)
        for j in range(n):
            t = 0.4 + 0.6 * j / n
            p, dd = along(sh, t)
            a = rng.uniform(0, TAU)
            _, s, f = frame(dd, Vector((0.2, 0.3, 1)))
            out = s * math.cos(a) + f * math.sin(a)
            ang = 0.45 + 0.5 * rng.random()
            c = jit(rng, rng.choice([lin('#3e5634'), lin('#4c6440'), lin('#5a7048')]), 0.08, 0.03)
            for pair in (-0.06, 0.06):
                d = (dd * math.cos(ang) + out * math.sin(ang) + s * pair).normalized()
                leaf(A, rng, p, d, out.cross(d), 0.066 * rng.uniform(0.75, 1.05), 0.0042, c, shape='needle', n=4, fold=0.2, droop=0.08, mid_col=c * 1.25)
        tip, dd = along(sh, 1.0)
        blob(A, tip, dd, 0.003, lin('#8a5a3a'), nu=6, nv=4, rz=0.007)
    p, dd = along(shoots[2], 0.4)
    cone = p + Vector((0.012, -0.01, -0.025))
    blob(A, cone, Vector((0.2, 0, -1)), 0.014, lin('#6a5a44'), nu=12, nv=8, rz=0.024,
         cols=lambda z: mixc(lin('#5a4a38'), lin('#8a7a5a'), 0.5 + 0.5 * math.sin(z * 18)))


# ---------------------------------------------------------------- the atlases: cells (pixel rectangles in the 2048 source,
# size in metres, view, AO distance, roughness)
ATLASES = {
    'flora_flowers': dict(px=2048, cells={
        'lupin': dict(rect=(0, 0, 512, 1024), size=(0.5, 1.0), fn=cell_lupin, ao=0.05, rough=0.55, seed=11),
        'fireweed': dict(rect=(512, 0, 512, 1024), size=(0.55, 1.1), fn=cell_fireweed, ao=0.05, rough=0.55, seed=12),
        'daisy': dict(rect=(1024, 0, 512, 1024), size=(0.35, 0.7), fn=cell_daisy, ao=0.03, rough=0.6, seed=13),
        'poppy': dict(rect=(1536, 0, 512, 1024), size=(0.3, 0.6), fn=cell_poppy, ao=0.03, rough=0.55, seed=14),
        'buttercup': dict(rect=(0, 1024, 512, 1024), size=(0.25, 0.5), fn=cell_buttercup, ao=0.025, rough=0.4, seed=15),
        'heather': dict(rect=(512, 1024, 1024, 512), size=(0.7, 0.35), fn=cell_heather, ao=0.03, rough=0.7, seed=16),
        'clover': dict(rect=(512, 1536, 1024, 512), size=(0.4, 0.2), fn=cell_clover, ao=0.02, rough=0.6, seed=17),
        'clover_top': dict(rect=(1536, 1024, 512, 512), size=(0.4, 0.4), fn=cell_clover_top, ao=0.02, rough=0.6, seed=18, view='top'),
        'meadow_top': dict(rect=(1536, 1536, 512, 512), size=(0.5, 0.5), fn=cell_meadow_top, ao=0.03, rough=0.6, seed=19, view='top'),
    }),
    'flora_grass': dict(px=2048, cells={
        'meadow': dict(rect=(0, 0, 1024, 1024), size=(0.6, 0.6), fn=cell_meadow, ao=0.06, rough=0.65, seed=21),
        'tall': dict(rect=(1024, 0, 512, 1024), size=(0.5, 1.0), fn=cell_tall, ao=0.06, rough=0.65, seed=22),
        'reeds': dict(rect=(1536, 0, 512, 1024), size=(0.9, 1.8), fn=cell_reeds, ao=0.1, rough=0.55, seed=23),
        'dry': dict(rect=(0, 1024, 1024, 1024), size=(0.7, 0.7), fn=cell_dry, ao=0.06, rough=0.8, seed=24),
        'fern': dict(rect=(1024, 1024, 512, 1024), size=(0.35, 0.7), fn=cell_fern, ao=0.02, rough=0.6, seed=25),
        'moss_top': dict(rect=(1536, 1024, 512, 512), size=(0.5, 0.5), fn=cell_moss_top, ao=0.015, rough=0.8, seed=26, view='top'),
        'grass_top': dict(rect=(1536, 1536, 512, 512), size=(0.5, 0.5), fn=cell_grass_top, ao=0.05, rough=0.65, seed=27, view='top'),
    }),
    'flora_shrub': dict(px=2048, cells={
        'berry': dict(rect=(0, 0, 1024, 1024), size=(0.5, 0.5), fn=cell_berry, ao=0.05, rough=0.5, seed=31),
        'rose': dict(rect=(1024, 0, 1024, 1024), size=(0.5, 0.5), fn=cell_rose, ao=0.05, rough=0.55, seed=32),
        'juniper': dict(rect=(0, 1024, 512, 1024), size=(0.3, 0.6), fn=cell_juniper, ao=0.03, rough=0.6, seed=33),
        'spruce': dict(rect=(512, 1024, 512, 1024), size=(0.35, 0.7), fn=cell_spruce, ao=0.03, rough=0.65, seed=34),
        'birch': dict(rect=(1024, 1024, 512, 1024), size=(0.3, 0.6), fn=cell_birch, ao=0.04, rough=0.55, seed=35),
        'pine': dict(rect=(1536, 1024, 512, 1024), size=(0.35, 0.7), fn=cell_pine, ao=0.04, rough=0.6, seed=36),
    }),
}


# ---------------------------------------------------------------- render
def _scene():
    sc = bpy.data.scenes.get(SCN) or bpy.data.scenes.new(SCN)
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'GPU'
    sc.render.film_transparent = True
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.render.image_settings.color_depth = '8'
    sc.render.resolution_percentage = 100
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 0
    sc.cycles.transparent_max_bounces = 16
    sc.view_settings.look = 'None'; sc.view_settings.exposure = 0.0; sc.view_settings.gamma = 1.0
    w = bpy.data.worlds.get('_flora_black') or bpy.data.worlds.new('_flora_black')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs['Color'].default_value = (0, 0, 0, 1)
    sc.world = w
    return sc


def _mat_albedo():
    m = bpy.data.materials.get('fsrc.Albedo') or bpy.data.materials.new('fsrc.Albedo')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    at = N('ShaderNodeAttribute'); at.attribute_name = 'col'
    uv = N('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    sp = N('ShaderNodeSeparateXYZ'); L(uv.outputs['UV'], sp.inputs[0])
    # veins: noise stretched along the element (v), fine across it (u)
    cb = N('ShaderNodeCombineXYZ')
    mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 22.0
    mv = N('ShaderNodeMath'); mv.operation = 'MULTIPLY'; mv.inputs[1].default_value = 2.5
    L(sp.outputs['X'], mu.inputs[0]); L(sp.outputs['Y'], mv.inputs[0])
    L(mu.outputs[0], cb.inputs['X']); L(mv.outputs[0], cb.inputs['Y'])
    ob = N('ShaderNodeObjectInfo')
    L(ob.outputs['Random'], cb.inputs['Z'])
    nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 3.0
    L(cb.outputs[0], nz.inputs['Vector'])
    k = N('ShaderNodeMapRange'); k.inputs['To Min'].default_value = 0.82; k.inputs['To Max'].default_value = 1.14
    k.inputs['From Min'].default_value = 0.3; k.inputs['From Max'].default_value = 0.7
    L(nz.outputs['Fac'], k.inputs['Value'])
    mul = N('ShaderNodeVectorMath'); mul.operation = 'SCALE'
    L(at.outputs['Color'], mul.inputs[0]); L(k.outputs['Result'], mul.inputs['Scale'])
    em = N('ShaderNodeEmission'); L(mul.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def _mat_ao(dist):
    m = bpy.data.materials.get('fsrc.AO') or bpy.data.materials.new('fsrc.AO')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    ao = N('ShaderNodeAmbientOcclusion'); ao.samples = 16; ao.inputs['Distance'].default_value = dist
    em = N('ShaderNodeEmission')
    L(ao.outputs['AO'], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def _mat_normal():
    m = bpy.data.materials.get('fsrc.Normal') or bpy.data.materials.new('fsrc.Normal')
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial')
    geo = N('ShaderNodeNewGeometry')
    uv = N('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
    sp = N('ShaderNodeSeparateXYZ'); L(uv.outputs['UV'], sp.inputs[0])
    cb = N('ShaderNodeCombineXYZ')
    mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 22.0
    mv = N('ShaderNodeMath'); mv.operation = 'MULTIPLY'; mv.inputs[1].default_value = 2.5
    L(sp.outputs['X'], mu.inputs[0]); L(sp.outputs['Y'], mv.inputs[0]); L(mu.outputs[0], cb.inputs['X']); L(mv.outputs[0], cb.inputs['Y'])
    nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 3.0
    L(cb.outputs[0], nz.inputs['Vector'])
    bump = N('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.3; bump.inputs['Distance'].default_value = 0.0005
    L(nz.outputs['Fac'], bump.inputs['Height'])
    # turn back faces toward the viewer: n * (1 - 2 * backfacing)
    bf = N('ShaderNodeMath'); bf.operation = 'MULTIPLY_ADD'; bf.inputs[1].default_value = -2.0; bf.inputs[2].default_value = 1.0
    L(geo.outputs['Backfacing'], bf.inputs[0])
    sc = N('ShaderNodeVectorMath'); sc.operation = 'SCALE'
    L(bump.outputs['Normal'], sc.inputs[0]); L(bf.outputs[0], sc.inputs['Scale'])
    vt = N('ShaderNodeVectorTransform'); vt.vector_type = 'NORMAL'; vt.convert_from = 'WORLD'; vt.convert_to = 'CAMERA'
    L(sc.outputs[0], vt.inputs[0])
    nn = N('ShaderNodeVectorMath'); nn.operation = 'NORMALIZE'; L(vt.outputs[0], nn.inputs[0])
    ma = N('ShaderNodeVectorMath'); ma.operation = 'MULTIPLY_ADD'
    L(nn.outputs[0], ma.inputs[0]); ma.inputs[1].default_value = (0.5, 0.5, -0.5); ma.inputs[2].default_value = (0.5, 0.5, 0.5)
    em = N('ShaderNodeEmission'); L(ma.outputs[0], em.inputs['Color'])
    L(em.outputs[0], out.inputs['Surface'])
    return m


def build_cell(atlas, name):
    spec = ATLASES[atlas]['cells'][name]
    sc = _scene()
    cn = f'fsrc_{name}'
    c = bpy.data.collections.get(cn)
    if c is None:
        c = bpy.data.collections.new(cn)
        sc.collection.children.link(c)
    for o in list(c.objects):
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        if me is not None and getattr(me, 'users', 1) == 0 and isinstance(me, bpy.types.Mesh):
            bpy.data.meshes.remove(me)
    A = Acc()
    spec['fn'](A, np.random.default_rng(spec['seed']))
    o = A.mesh(c, f'fsrc_{name}_mesh')
    o.data.materials.append(_mat_albedo())
    o['flora_cell'] = name
    return c, o, len(A.F)


def render_cell(atlas, name, samples=(24, 96, 16)):
    spec = ATLASES[atlas]['cells'][name]
    c, o, nf = build_cell(atlas, name)
    sc = bpy.data.scenes[SCN]
    vl = sc.view_layers[0]
    for ch in sc.collection.children:
        ch.hide_render = ch is not c
    x0, y0, pw, ph = spec['rect']
    # fit the plant: front views keep x = 0 at the cell's centre and z = 0 at its bottom; top views centre the origin
    P = np.array([v.co for v in o.data.vertices])
    if spec.get('view') == 'top':
        e = max(np.abs(P[:, 0]).max(), np.abs(P[:, 1]).max()) * 1.03
        W = H = 2 * e
    else:
        H = max(P[:, 2].max(), 2 * np.abs(P[:, 0]).max() * ph / pw) * 1.02
        W = H * pw / ph
    spec['fit'] = (round(float(W), 4), round(float(H), 4))
    sc.render.resolution_x, sc.render.resolution_y = pw, ph
    cam = bpy.data.objects.get('_fsrc_cam')
    if cam is None:
        cam = bpy.data.objects.new('_fsrc_cam', bpy.data.cameras.new('_fsrc_cam'))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam.data.type = 'ORTHO'
    cam.data.ortho_scale = float(max(W, H))
    cam.data.clip_start = 0.01; cam.data.clip_end = 50
    sc.camera = cam
    if spec.get('view') == 'top':
        cam.location = (0, 0, 10); cam.rotation_euler = (0, 0, 0)
    else:
        cam.location = (0, -10, float(H) / 2); cam.rotation_euler = (math.radians(90), 0, 0)
    os.makedirs(CELLS, exist_ok=True)
    out = {}
    for pas, mat, vt, smp in (('albedo', _mat_albedo(), 'Standard', samples[0]), ('ao', _mat_ao(spec['ao']), 'Raw', samples[1]),
                              ('normal', _mat_normal(), 'Raw', samples[2])):
        vl.material_override = None if pas == 'albedo' else mat
        sc.view_settings.view_transform = vt
        sc.cycles.samples = smp
        p = os.path.join(CELLS, f'{atlas}__{name}__{pas}.png')
        sc.render.filepath = p
        bpy.ops.render.render(write_still=True, scene=sc.name)
        out[pas] = p
    vl.material_override = None
    return dict(faces=nf, files=out, size_m=spec['fit'])


def render_all(only=None):
    log = {}
    meta = {}
    for atlas, A in ATLASES.items():
        meta[atlas] = dict(px=A['px'], cells={})
        for nm, spec in A['cells'].items():
            if only and nm not in only:
                continue
            log[nm] = render_cell(atlas, nm)
            meta[atlas]['cells'][nm] = dict(rect=spec['rect'], size_m=log[nm]['size_m'], view=spec.get('view', 'front'), rough=spec['rough'],
                                            source_faces=log[nm]['faces'])
            print('flora cell', atlas, nm, log[nm]['faces'], log[nm]['size_m'], flush=True)
    # merge with the cells rendered before (a partial run keeps the others' entries)
    jp = os.path.join(CELLS, 'cells.json')
    old = json.load(open(jp)) if os.path.exists(jp) else {}
    for atlas, m in meta.items():
        old.setdefault(atlas, dict(px=m['px'], cells={}))['cells'].update(m['cells'])
    json.dump(old, open(jp, 'w'), indent=1)
    return log
