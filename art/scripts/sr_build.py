# Sky Runner aircraft: build one aircraft's source objects in its own collection.
# Source objects are named "<id>.<node>" ("runner.FlapL"); sr_export strips the prefix and joins
# "<id>.body.*" into Body and "<id>.cockpit.*" into Cockpit.
import math
import numpy as np
import bpy
from mathutils import Vector
import sr_common as C
from sr_common import make_mesh, grid_mesh, empty, place, sweep, lathe, box, cylinder
import sr_fus as FU

# fuselage stations from model.js (z, half width, half height, centre height); the nose station is widened
# from (0.30, 0.28, -0.09) so the 0.5 m spinner sits inside the cowl face with room for the inlets beside it
FUS_JS = [[-3.72, 0.3, 0.28, -0.09], [-3.5, 0.45, 0.39, -0.11], [-3.0, 0.54, 0.48, -0.12], [-2.3, 0.58, 0.53, -0.11], [-1.6, 0.61, 0.68, 0.03], [-0.4, 0.62, 0.685, 0.035], [0.6, 0.57, 0.63, 0.05], [1.6, 0.44, 0.5, 0.08], [2.8, 0.29, 0.35, 0.15], [3.9, 0.17, 0.23, 0.25], [4.7, 0.04, 0.07, 0.31]]
FUS_ENGINE = [[-3.72, 0.40, 0.32, -0.07], [-3.5, 0.48, 0.41, -0.10]] + FUS_JS[2:]
# the twin has no nose engine: a rounded nose cone ahead of the same cabin
FUS_TWIN = [[-4.06, 0.03, 0.025, -0.13], [-4.0, 0.15, 0.12, -0.13], [-3.88, 0.27, 0.22, -0.125], [-3.65, 0.40, 0.33, -0.12], [-3.3, 0.49, 0.42, -0.12], [-2.8, 0.555, 0.5, -0.12]] + FUS_JS[3:]

# zones: what each face is made of (the texture synthesis reads them)
Z = dict(paint=1, paint_white=2, rubber=3, metal=4, dark=5, cavity=6, glass=7, lens_red=8, lens_green=9, lens_clear=10,
         chrome=11, tyre=12, hub=13, blade=14, prop_hub=15, steel=16, alu=17, gold=18, decal=19, step=20, exhaust=21,
         black_plastic=22, landing_lens=23, float=24, int_panel=30, int_leather=31, int_carpet=32, int_plastic=33, int_metal=34,
         int_headliner=35, int_knob=36, int_screen=37, int_fabric=38, int_belt=39, int_glare=40)

CFG = {
    'runner': dict(fus=FUS_ENGINE, engine='single', span=5.1, chord=1.5, thick=0.12, strut='single', tyre=0.30, tyre_n=0.24,
                   tyre_w=0.19, paint=(0.710, 0.149, 0.114), reg='SR-101', script='Sky Runner', flap=(0.75, 2.75, 0.42),
                   ail=(2.825, 4.575, 0.36), vg=False, gear='spring'),
    'bush': dict(fus=FUS_ENGINE, engine='single', span=5.4, chord=1.73, thick=0.13, strut='vee', tyre=0.45, tyre_n=0.36,
                 tyre_w=0.32, paint=(0.851, 0.576, 0.059), reg='SR-214', script='Bush Runner', flap=(0.72, 2.95, 0.50),
                 ail=(3.0, 4.9, 0.40), vg=True, gear='spring_heavy'),
    'twin': dict(fus=FUS_TWIN, engine='twin', span=5.3, chord=1.8, thick=0.15, strut='none', tyre=0.33, tyre_n=0.27,
                 tyre_w=0.21, paint=(0.141, 0.337, 0.659), reg='SR-330', script='Twin Runner', flap=(0.75, 2.85, 0.42),
                 ail=(3.05, 4.8, 0.38), vg=False, gear='oleo'),
}


class Ctx:
    def __init__(self, ac):
        self.id = ac
        self.cfg = CFG[ac]
        self.c = C.coll(ac)
        self.fus = FU.Fuselage(self.cfg['fus'])
        self.root = None
        self.nodes = {}

    def n(self, name):
        return f"{self.id}.{name}"

    def body(self, name, V, F, **kw):
        kw.setdefault('parent', self.nodes['Body'])
        return make_mesh(self.n('body.' + name), V, F, self.c, **kw)


def mats(ctx):
    # placeholder materials; sr_tex replaces them with the baked atlases
    out = {}
    for name, col in [('Paint', ctx.cfg['paint'] + (1,)), ('Trim', (0.2, 0.2, 0.2, 1)), ('Glass', (0.1, 0.13, 0.15, 0.35)),
                      ('Parts', (0.3, 0.3, 0.3, 1)), ('Interior', (0.35, 0.33, 0.3, 1)), ('PanelScreen', (0.05, 0.05, 0.05, 1)),
                      ('Upgrades', (0.6, 0.6, 0.6, 1)), ('Floats', (0.6, 0.6, 0.6, 1))]:
        mn = f"{ctx.id}.{name}"
        m = bpy.data.materials.get(mn) or bpy.data.materials.new(mn)
        m.diffuse_color = col
        out[name] = mn
    ctx.M = out
    return out


# ---------------------------------------------------------------- fuselage
def windows(ctx):
    """window outlines in (s, z) param for the right side; the left is mirrored (s -> 1 - s)"""
    fus = ctx.fus
    twin = ctx.cfg['engine'] == 'twin'
    door = [(-1.70, 0.15), (-0.52, 0.15), (-0.52, 0.60), (-1.43, 0.625), (-1.79, 0.42)]
    rear = [(-0.34, 0.21), (0.40, 0.24), (0.36, 0.565), (-0.34, 0.595)]
    W = {}
    for side, tag in [(1, 'R'), (-1, 'L')]:
        W['door' + tag] = FU.side_outline(fus, door, side)
        W['rear' + tag] = FU.side_outline(fus, rear, side)
        if twin:
            W['aft' + tag] = FU.side_outline(fus, [(0.62, 0.25), (1.22, 0.28), (1.18, 0.52), (0.62, 0.55)], side)
    # windscreen: between the A-pillars, from the cowl (or nose) top up to just ahead of the wing
    zb, zt = (-2.17, -1.43)
    pil = np.linspace(0, 1, 12)
    pz = -2.12 + pil * (-1.50 + 2.12)
    py = 0.27 + pil * (0.625 - 0.27)
    sR = fus.s_side(pz, py, 1)
    pts = [np.stack([sR, pz], 1)]
    top_s = np.linspace(sR[-1], 1 - sR[-1], 24)
    pts.append(np.stack([top_s, np.full_like(top_s, zt)], 1))
    pts.append(np.stack([1 - sR[::-1], pz[::-1]], 1))
    bs = np.linspace(1 - sR[0], sR[0], 24)
    u = (bs - 0.5) / (0.5 - sR[0])
    pts.append(np.stack([bs, zb - 0.07 * (1 - u * u)], 1))
    ws = np.concatenate(pts, 0)
    A = FU.to_A(fus, ws)
    A = FU.chaikin(A, 3)
    W['screen'] = FU.from_A(fus, A)
    return W


def build_fuselage(ctx):
    fus, M = ctx.fus, ctx.M
    W = windows(ctx)
    ctx.windows = W
    n0 = 96
    twin = ctx.cfg['engine'] != 'single'
    if not twin:
        V, F, sz, AB = FU.skin_domain(fus, list(W.values()), step=0.085, nose_ring=n0)
    else:
        # the twin's pointed nose is a structured grid (a CDT there gives slivers); the skin starts at z = -3.3
        zsplit, nN = -3.3, 64
        V, F, sz, AB = FU.skin_domain(fus, list(W.values()), step=0.085, z0=zsplit, nose_ring=nN)
        F = [tuple(f) for f in F]
        zn = fus.z0 + (zsplit - fus.z0) * np.linspace(0, 1, 15) ** 1.5
        sv = np.arange(nN + 1) / nN
        base = len(V)
        Vn = np.concatenate([fus.point(sv, np.full(nN + 1, z)) for z in zn], 0)
        szn = np.concatenate([np.stack([sv, np.full(nN + 1, z)], 1) for z in zn], 0)
        ABn = np.concatenate([np.stack([sv * fus.P(np.array([z]))[0], np.full(nN + 1, z)], 1) for z in zn], 0)
        w = nN + 1
        for i in range(len(zn) - 1):
            for j in range(nN):
                a = base + i * w + j
                F.append((a, a + 1, a + w + 1)); F.append((a, a + w + 1, a + w))
        hw0, hh0, yc0 = [v[0] for v in fus.sec(np.array([fus.z0]))]
        tip = base + len(Vn)
        for j in range(nN):
            F.append((base + j + 1, base + j, tip))
        V = np.concatenate([V, Vn, [[0, yc0, fus.z0 - 0.008]]], 0)
        sz = np.concatenate([sz, szn, [[0.5, fus.z0 - 0.008]]], 0)
        AB = np.concatenate([AB, ABn, [[ABn[:w, 0].mean(), fus.z0 - 0.02]]], 0)
    # tail cap
    z1 = fus.z1
    ring_idx = np.where(np.abs(sz[:, 1] - z1) < 1e-6)[0]
    ring_idx = ring_idx[np.argsort(sz[ring_idx, 0])]
    hw, hh, yc = fus.sec(np.array([z1]))
    tip = len(V)
    V = np.concatenate([V, [[0, yc[0], z1 + 0.035]]], 0)
    sz = np.concatenate([sz, [[0.5, z1 + 0.035]]], 0)
    AB = np.concatenate([AB, [[AB[ring_idx, 0].mean(), z1 + 0.06]]], 0)
    F = list(F)
    for a, b in zip(ring_idx, np.roll(ring_idx, -1)):
        if a != b:
            F.append((b, a, tip))
    o = ctx.body('fuselage', V, F, uv=AB, uv2=sz, zone=Z['paint'], mats=[M['Paint']], weld=1e-5)
    if twin:
        import bmesh
        bm = bmesh.new(); bm.from_mesh(o.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(o.data); bm.free()
    _orient_out(o, (0, 0.1, 0))
    o.data.set_sharp_from_angle(angle=math.radians(60))
    ctx.parts = {'fuselage': o}
    if not twin:
        build_cowl_face(ctx, n0)
    build_glass(ctx, W)


def _orient_out(o, centre):
    """make face normals point away from the centre line (x=0, y=centre y)"""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table(); bm.normal_update()
    bad = 0; tot = 0
    for f in bm.faces:
        c = f.calc_center_median()
        r = Vector((c.x, 0, c.z - centre[1]))
        tot += 1
        if f.normal.dot(r) < 0:
            bad += 1
    if bad > tot / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def build_cowl_face(ctx, n0, fus=None, off=(0.0, 0.0), sp=(0.0, -0.05), r_in=0.272, tag='cowl', parent=None, back=0.0):
    """the nose bowl: a rounded lip turning in from the cowl to a recessed face with two inlets.
    fus/off let the twin's nacelles reuse it (stations in local coordinates, shifted by off = (dx, dy)). back: how far the inlets' ducts begin behind the face (m)."""
    fus = fus or ctx.fus
    M = ctx.M
    parent = parent or ctx.nodes['Body']
    dx, dy = off
    z0 = fus.z0
    hw, hh, yc = [v[0] for v in fus.sec(np.array([z0]))]
    s = np.arange(n0) / n0
    ring = fus.point(s, np.full(n0, z0))
    lip = [(1.0, 0.0), (0.985, -0.012), (0.955, -0.017), (0.93, -0.01), (0.915, 0.004), (0.91, 0.02)]
    P = np.zeros((len(lip), n0, 3))
    for k, (sc, dz) in enumerate(lip):
        P[k, :, 0] = ring[:, 0] * sc + dx
        P[k, :, 1] = yc + (ring[:, 1] - yc) * sc + dy
        P[k, :, 2] = z0 + dz
    lipo = grid_mesh(ctx.n(f'body.{tag}_lip'), P, ctx.c, cv=True, zone=Z['paint'], mats=[M['Paint']], parent=parent)
    _orient_out_at(lipo, (dx, yc + dy))
    zf = z0 + 0.02
    face_outer = P[-1, :, :2] - [dx, dy]
    scx, scy = sp

    def ring_r(phi, k):
        lo, hi = 0.0, 1.0
        for _ in range(40):
            t = 0.5 * (lo + hi)
            x = scx + t * math.cos(phi); y = scy + t * math.sin(phi)
            v = (abs(x) / (hw * k)) ** FU.N + (abs(y - yc) / (hh * k)) ** FU.N
            lo, hi = (t, hi) if v < 1 else (lo, t)
        return lo
    inlets = []
    for sd in (1, -1):
        phis = np.radians(np.linspace(-28, 52, 20))
        inner = np.stack([scx + r_in * np.cos(phis), scy + r_in * np.sin(phis)], 1)
        outer = np.stack([[scx + ring_r(p, 0.86) * math.cos(p), scy + ring_r(p, 0.86) * math.sin(p)] for p in phis[::-1]])
        poly = FU.chaikin(np.concatenate([inner, outer], 0), 3)
        if sd < 0:
            poly = poly[::-1] * [-1, 1]
        inlets.append(FU.ensure_ccw(poly))
    g = np.stack(np.meshgrid(np.arange(-0.5, 0.5, 0.045), np.arange(-0.45, 0.35, 0.045), indexing='ij'), -1).reshape(-1, 2)
    V2, F = C.cdt_domain(FU.ensure_ccw(face_outer), inlets, g, 0.03)
    V3 = np.concatenate([V2 + [dx, dy], np.full((len(V2), 1), zf)], 1)
    F = [tuple(reversed(f)) for f in F]   # face looks forward (-z)
    ctx.body(f'{tag}_face', V3, F, uv=V2, zone=Z['paint'], mats=[M['Paint']], parent=parent)
    for k, poly in enumerate(inlets):
        Pd = resample_closed(poly, 40)
        cen = Pd.mean(0)
        rings = []
        for t, sc in [(0, 1.0), (0.04, 0.97), (0.12, 0.85), (0.22, 0.6)]:
            q = cen + (Pd - cen) * sc + [dx, dy]
            rings.append(np.concatenate([q, np.full((len(q), 1), zf + back + t)], 1))
        o = grid_mesh(ctx.n(f'body.{tag}_inlet{k}'), np.stack(rings, 0), ctx.c, cv=True, zone=Z['cavity'], mats=[M['Trim']], parent=parent)
        C.add_caps(o, False, True)
        _orient_in(o, np.array([cen[0] + dx, cen[1] + dy]))


def _orient_out_at(o, centre_xy):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table(); bm.normal_update()
    bad = 0
    for f in bm.faces:
        c = f.calc_center_median()
        r = Vector((c.x - centre_xy[0], 0, c.z - centre_xy[1]))
        if f.normal.dot(r) < 0:
            bad += 1
    if bad > len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def resample_closed(poly, n):
    P = C.resample(poly, 1.0)
    P = np.asarray(poly, float)
    Q = np.concatenate([P, P[:1]], 0)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))])
    t = np.linspace(0, L[-1], n, endpoint=False)
    return np.stack([np.interp(t, L, Q[:, 0]), np.interp(t, L, Q[:, 1])], 1)


def _orient_in(o, cen):
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bad = 0
    for f in bm.faces:
        c = f.calc_center_median()
        r = Vector((c.x - cen[0], 0, c.z - cen[1]))
        if f.normal.dot(r) > 0:
            bad += 1
    if bad > len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def build_glass(ctx, W):
    fus, M = ctx.fus, ctx.M
    parts = []
    for k, (name, ol) in enumerate(W.items()):
        V, F, sz, AB = FU.patch_domain(fus, ol, step=0.06, grow=-0.004)
        g = make_mesh(ctx.n(f'glass{k}'), V, F, ctx.c, uv=AB, zone=Z['glass'], mats=[M['Glass']])
        _orient_out(g, (0, 0.1, 0))
        parts.append(g)
        # rubber seal round the pane, just proud of the skin
        A = FU.to_A(fus, ol)
        A = FU.ensure_ccw(A)
        outer = FU.from_A(fus, FU.offset_poly(A, 0.007))
        inner = FU.from_A(fus, FU.offset_poly(A, -0.011))
        V, F, sz, AB = FU.ring_domain(fus, outer, inner, step=0.02, grow=0.0025)
        r = ctx.body(f'seal{k}', V, F, uv=AB, zone=Z['rubber'], mats=[M['Trim']])
        _orient_out(r, (0, 0.1, 0))
    ctx.nodes['Glass'] = C.join(parts, ctx.n('Glass'))
    place(ctx.nodes['Glass'], (0, 0, 0), ctx.root)


def new_aircraft(ac):
    C.clear_coll(ac)
    ctx = Ctx(ac)
    mats(ctx)
    ctx.root = empty(ac, ctx.c, size=1.0)
    ctx.nodes['Body'] = empty(ctx.n('Body'), ctx.c, parent=ctx.root, size=0.5)
    return ctx


def build(ac, stages=('fuselage',)):
    ctx = new_aircraft(ac)
    if 'fuselage' in stages:
        build_fuselage(ctx)
    return ctx
