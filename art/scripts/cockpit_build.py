# Sky Runner VR cockpits: the parts every cockpit is made of (shell, panel, instruments, radios, switches, seats,
# doors, pedals, yokes and sticks, quadrants, glass). cockpit_runner/bush/twin.py put them together per aircraft.
# The cabin fits the aircraft's own fuselage: the lining is the skin of sr_fus (src/plane/model.js's stations) inset by
# INSET, with the aircraft's window openings (sr_build.windows), so it sits inside art/blender/aircraft.blend's Body.
import bpy, bmesh, math, json
import numpy as np
from mathutils import Vector, Matrix
import cockpit_common as C
import cockpit_mats as M
import cockpit_spec as S
import sr_fus as FU
import sr_build as SB
import cabin_fit as FIT

FLOOR = -0.50          # Blender Z of the cabin floor (game y)
INSET = 0.035          # lining inside the skin
HEAD = 0.685           # the headliner stays under the wing


# zone -> default exported slot for static parts
ZONE_SLOT = dict(lining='Shell', panel='Panel', glare='Panel', bezel='Panel', radio='Panel', knob='Panel', black='Panel', white='Panel',
                 chrome='Panel', metal='Panel', steel='Panel', red='Panel', blue='Panel',
                 wall='Shell', wall2='Shell', trim='Shell', door='Shell', doorins='Shell', headliner='Shell', carpet='Shell',
                 tunnel='Shell', rubber='Shell',
                 seat='Seats', seatins='Seats', piping='Seats', belt='Seats', grip='Controls', yoke='Controls')


class Ctx:
    def __init__(self, ac):
        self.ac = ac
        self.L = S.LAYOUT[ac]
        C.clear_coll(f'cockpit_{ac}')
        # start from fresh materials: the zone materials are made once by name, so old ones would shadow edits
        for m in list(bpy.data.materials):
            if m.name.startswith(f'Z.{ac}.') or (m.name.startswith('CK_') and m.name.endswith('_' + ac)):
                bpy.data.materials.remove(m)
        self.c = C.coll(f'cockpit_{ac}')
        for lc in bpy.context.view_layer.layer_collection.children:
            if lc.collection is self.c:
                lc.exclude = False      # a render may have left it excluded; the build ray-casts against it
        self.root = C.empty(self.n('Cockpit'), self.c, size=0.25, kind='PLAIN_AXES')
        cfg = SB.CFG[ac]
        self.fus = FU.Fuselage(cfg['fus'])
        shim = type('W', (), {})()
        shim.fus = self.fus
        shim.cfg = cfg
        self.windows = SB.windows(shim)
        self.twin = ac == 'twin'
        self.zb = 1.35 if self.twin else 0.95          # game z of the baggage bulkhead
        self.moving = []

    def n(self, name):
        return f'{self.ac}.{name}'

    def mat(self, zone):
        if zone == 'INST':
            return M.instruments(self.ac)
        if zone == 'GLASS':
            return M.glass(self.ac, 'window')
        if zone == 'GGLASS':
            return M.glass(self.ac, 'gauge')
        if zone == 'lining':
            return M.lining(self.ac)
        return M.get(self.ac, zone)

    def add(self, name, V, F, zone, slot=None, parent=None, mi=None, smooth=True, sharp=30, local=None, uv=None, uvc=None,
            stitch=None):
        zones = zone if isinstance(zone, (list, tuple)) else [zone]
        mats = [self.mat(z) for z in zones]
        if stitch is not None:
            mats = [M.stitched(self.ac, zones[0], **stitch)] + mats[1:]
        if slot is None:
            slot = 'Instruments' if zones[0] == 'INST' else ('Glass' if zones[0] == 'GLASS' else
                                                            ('GaugeGlass' if zones[0] == 'GGLASS' else ZONE_SLOT.get(zones[0], 'Shell')))
        o = C.new_obj(self.n(name), V, F, self.c, parent=parent or self.root, mats=mats, mi=mi, smooth=smooth,
                      sharp=sharp, local=local, uv=uv, uvc=uvc, slot=slot)
        if stitch is not None:
            # the part's box coordinate (what the Generated texture coordinate would be), kept as an attribute
            co = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
            lo_, hi_ = co.min(0), co.max(0)
            g = (co - lo_) / np.maximum(hi_ - lo_, 1e-6)
            a = o.data.attributes.new('gen', 'FLOAT_VECTOR', 'POINT')
            a.data.foreach_set('vector', g.astype(np.float32).ravel())
        return o

    def hw(self, Y, Z):
        """inside half width of the lining at Blender (Y, Z), in the cabin as fitted to a person (cabin_fit.py)"""
        # the height that fit() puts at Z (it only ever raises or lowers with y and z here)
        lo, hi = Z - 0.3, Z + 0.1
        for _ in range(40):
            m = (lo + hi) / 2
            if FIT.fit((0.2, m, -Y), self.ac)[0, 1] < Z:
                lo = m
            else:
                hi = m
        x = float(self.fus.x_at(np.array([-Y]), np.array([lo]))[0]) - INSET
        return float(FIT.fit((x, lo, -Y), self.ac)[0, 0])


def fit_mesh(o, ac):
    """a mesh object (no parent transform but its own) through cabin_fit.fit: Blender (x, y, z) is game (x, z, -y)"""
    W = np.array(o.matrix_world); A, t = W[:3, :3], W[:3, 3]
    me = o.data
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', co)
    g = (co.reshape(-1, 3) @ A.T + t)[:, [0, 2, 1]] * (1, 1, -1)
    f = FIT.fit(g, ac)
    b = np.stack([f[:, 0], -f[:, 2], f[:, 1]], 1)
    me.vertices.foreach_set('co', ((b - t) @ np.linalg.inv(A).T).ravel())
    me.update()


def P(R, t):
    """apply rotation R (3x3) + translation t to points"""
    def f(V):
        return np.asarray(V, float) @ np.asarray(R).T + np.asarray(t)
    return f


def plate_to_local(V):
    """plate coords (x right, y up the face, d towards the pilot) -> a panel frame's Blender local (x, -d, y)"""
    V = np.asarray(V, float)
    return np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1)


def frame_world(Mf, V_plate):
    """plate coords (x right, y up, +z towards the pilot) in the plate frame Mf -> world"""
    A = np.array(Mf)
    return np.asarray(V_plate, float) @ A[:3, :3].T + A[:3, 3]


# plate frame -> instrument/control node frame: local X right, local -Y towards the pilot, local Z up the face
# (exported to glTF that is +X right, +Y up, +Z towards the pilot)
SWAP = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))


def lathe_plate(profile, seg=32, **kw):
    """a lathe about the plate normal: profile [(r, d)] -> plate coords"""
    V, F = C.lathe(profile, seg, **kw)
    return V, F       # lathe is about +Z: (x, y, z=d) already plate coords


def knurl(r, h, ribs=24, depth=0.0006, seg_mult=2, top_r=None, chamfer=0.0008):
    """a knurled knob about +Z from z=0 to z=h (plate coords)"""
    n = ribs * seg_mult * 2
    top_r = top_r or r * 0.92
    rings = [(0.0, 0.0), (r - chamfer, 0.0), (r, chamfer), (r, h - chamfer * 1.5), (top_r, h), (0.0, h)]
    V = []; F = []
    idx = []
    for k, (rr, z) in enumerate(rings):
        if rr == 0:
            idx.append([len(V)] * n); V.append((0, 0, z)); continue
        ids = []
        for i in range(n):
            a = 2 * math.pi * i / n
            rib = (0 < k < len(rings) - 2) and (i % (2 * seg_mult) < seg_mult)
            r2 = rr - (depth if rib and k in (2, 3) else 0)
            ids.append(len(V)); V.append((r2 * math.cos(a), r2 * math.sin(a), z))
        idx.append(ids)
    for k in range(len(rings) - 1):
        A, B = idx[k], idx[k + 1]
        for i in range(n):
            j = (i + 1) % n
            f = []
            for q in (A[i], A[j], B[j], B[i]):
                if q not in f:
                    f.append(q)
            if len(f) >= 3:
                F.append(tuple(f))
    return np.array(V), F


def disc(r, n=64, d=0.0):
    V = [(0, 0, d)] + [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), d) for i in range(n)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    return np.array(V), F


def annulus(r0, r1, n=64, d=0.0):
    V = [(r * math.cos(2 * math.pi * i / n), r * math.sin(2 * math.pi * i / n), d) for r in (r0, r1) for i in range(n)]
    F = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    return np.array(V), F


def poly_extrude(pts, d0, d1):
    """a flat polygon (convex or star-shaped about its centroid) extruded from d0 to d1 (plate coords)"""
    pts = np.asarray(pts, float)
    n = len(pts)
    c = pts.mean(0)
    V = [(c[0], c[1], d1)] + [(p[0], p[1], d1) for p in pts] + [(p[0], p[1], d0) for p in pts] + [(c[0], c[1], d0)]
    F = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    F += [(1 + i, 1 + n + i, 1 + n + (i + 1) % n, 1 + (i + 1) % n) for i in range(n)]
    F += [(2 * n + 1, 1 + n + (i + 1) % n, 1 + n + i) for i in range(n)]
    return np.array(V), F


# What lies on something else stands this far off it (m): nearer, the two flicker in VR, where a corner is rounded to
# 0.1 - 0.5 mm some kilometres from the middle of the world's frame.
CLEAR = 0.0015


def quad(w, h, d=0.0):
    return np.array([(-w / 2, -h / 2, d), (w / 2, -h / 2, d), (w / 2, h / 2, d), (-w / 2, h / 2, d)]), [(0, 1, 2, 3)]


def rect_uv(V, w, h, rect):
    """per-vertex UVs mapping plate x in [-w/2, w/2], y in [-h/2, h/2] to an atlas rect"""
    u0, v0, u1, v1 = rect
    V = np.asarray(V)
    return np.stack([u0 + (V[:, 0] / w + 0.5) * (u1 - u0), v0 + (V[:, 1] / h + 0.5) * (v1 - v0)], 1)


def screw(r=0.0021):
    """a pan-head slotted screw, plate coords, sitting on d=0"""
    V, F = C.lathe([(0, 0), (r, 0), (r, 0.0004), (r * 0.8, 0.0011), (r * 0.4, 0.00145), (0, 0.0015)], 16)
    # the slot: a dark bar sunk into the head (separate faces, black)
    Vs, Fs = C.rbox((r * 2.05, r * 0.32, 0.0006))
    Vs = Vs + (0, 0, 0.0012)
    return (V, F), (Vs, Fs)


# ---------------------------------------------------------------- exterior (render context only)
def load_exterior(ac):
    """append the aircraft's exterior (Body, wings, struts, prop, gear) from aircraft.blend into ext_<ac>, which is
    never exported; it is only there so the review renders and the lightmap bake see the real airframe"""
    C.clear_coll(f'ext_{ac}')
    c = C.coll(f'ext_{ac}')
    with bpy.data.libraries.load(C.AIRCRAFT_BLEND, link=False) as (src, dst):
        dst.objects = [n for n in src.objects if n.startswith(ac + '.')]
    keep = []
    for o in dst.objects:
        if o is None:
            continue
        nm = o.name
        hidden = o.hide_render or o.get('default_hidden') or '.up_' in nm or 'Floats' in nm or 'WaterRudder' in nm
        if any(k in nm for k in ('Cockpit', 'PanelFace')) or hidden:
            bpy.data.objects.remove(o)
            continue
        c.objects.link(o)
        keep.append(o)
    # the same change of shape as the Quest build's own exterior gets (tools/convert-aircraft.py)
    bpy.context.view_layer.update()
    for o in keep:
        if o.type == 'MESH':
            if o.data.users > 1:
                o.data = o.data.copy()
            fit_mesh(o, ac)
    # the prop blades other than the default set start hidden in the game
    for o in keep:
        if o.name.split('.')[-1].startswith('Blades_'):
            o.hide_render = True
    return c


def glass_from_exterior(ctx):
    """the windscreen and side windows: the exterior's own panes, split, with the cockpit glass material"""
    src = bpy.data.objects.get(f'{ctx.ac}.Glass')
    if src is None:
        return []
    bpy.context.view_layer.update()
    me = src.data.copy()
    o = bpy.data.objects.new(ctx.n('GLASS_tmp'), me)
    ctx.c.objects.link(o)
    o.matrix_world = src.matrix_world
    me.materials.clear()
    me.materials.append(ctx.mat('GLASS'))
    bm = bmesh.new(); bm.from_mesh(me)
    bm.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)
    # split by island: the windscreen is the one whose centre is far forward
    bm.faces.ensure_lookup_table()
    seen = set(); islands = []
    for f0 in bm.faces:
        if f0.index in seen:
            continue
        st = [f0]; isl = []; seen.add(f0.index)
        while st:
            f = st.pop(); isl.append(f.index)
            for e in f.edges:
                for g in e.link_faces:
                    if g.index not in seen:
                        seen.add(g.index); st.append(g)
        islands.append(isl)
    screen = set()
    for isl in islands:
        cy = np.mean([bm.faces[i].calc_center_median().y for i in isl])
        cx = np.mean([bm.faces[i].calc_center_median().x for i in isl])
        if cy > 1.45 and abs(cx) < 0.2:
            screen |= set(isl)
    out = []
    for nm, sel in (('GLASS_Windshield', lambda i: i in screen), ('GLASS_Side', lambda i: i not in screen)):
        b2 = bm.copy()
        b2.faces.ensure_lookup_table()
        bmesh.ops.delete(b2, geom=[f for f in b2.faces if not sel(f.index)], context='FACES')
        m2 = bpy.data.meshes.new(ctx.n(nm))
        b2.to_mesh(m2); b2.free()
        m2.materials.append(ctx.mat('GLASS'))
        g = bpy.data.objects.new(ctx.n(nm), m2)
        ctx.c.objects.link(g)
        C.set_parent(g, ctx.root)
        g['slot'] = 'Glass'
        C.render_thickness(g, 0.004)
        for p in m2.polygons:
            p.use_smooth = True
        # UVs for the export (a planar map; the glass material has no textures)
        out.append(g)
    bm.free()
    bpy.data.objects.remove(o)
    src.hide_render = True
    src.hide_viewport = True
    return out


# ---------------------------------------------------------------- shell
def shell(ctx):
    had = set(ctx.c.all_objects)
    _shell(ctx)
    bpy.context.view_layer.update()
    for o in set(ctx.c.all_objects) - had:
        if o.type == 'MESH':
            fit_mesh(o, ctx.ac)


def _shell(ctx):
    fus = ctx.fus
    za, zb = -2.30, ctx.zb
    holes = list(ctx.windows.values())
    V, F, sz, AB = FU.skin_domain(fus, holes, step=0.035, z0=za, z1=zb)
    Vg = fus.point(sz[:, 0], sz[:, 1], -INSET)
    Vg[:, 1] = np.minimum(Vg[:, 1], HEAD)
    Vg[:, 1] = np.maximum(Vg[:, 1], FLOOR)
    F = [tuple(reversed(f)) for f in F]
    cen = np.array([Vg[list(f)].mean(0) for f in F])
    zones = ['carpet', 'lining']
    Vb = np.array([C.g2b(p) for p in Vg])
    o = ctx.add('CK_lining', Vb, F, zones, mi=[1] * len(F), sharp=40)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    # the carpet runs up the sides as kick panels to a straight line; cut the lining there
    kick = FLOOR + 0.075
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, dist=1e-6, plane_co=(0, 0, kick), plane_no=(0, 0, 1))
    for f in bm.faces:
        f.material_index = 0 if f.calc_center_median().z < kick else 1
    bm.to_mesh(o.data); bm.free()
    # window reveals (lining to skin) and a rolled trim lip round each opening
    for k, (name, ol) in enumerate(ctx.windows.items()):
        Pp = FU.resample(FU.to_A(fus, ol), 0.02)
        szp = FU.from_A(fus, Pp)
        a = fus.point(szp[:, 0], szp[:, 1], -INSET)
        b = fus.point(szp[:, 0], szp[:, 1], -0.006)
        a[:, 1] = np.minimum(a[:, 1], HEAD); b[:, 1] = np.minimum(b[:, 1], HEAD + 0.03)
        n = len(a)
        Vr = np.array([C.g2b(p) for p in np.concatenate([a, b])])
        Fr = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        r = ctx.add(f'CK_reveal_{name}', Vr, Fr, 'trim', sharp=50)
        _face_cabin(r)
        if True:
            lip = np.array([C.g2b(p) for p in fus.point(szp[:, 0], szp[:, 1], -INSET - 0.004)])
            lip[:, 2] = np.minimum(lip[:, 2], HEAD - 0.004)
            Vt, Ft = C.tube(np.vstack([lip, lip[:1]]), 0.007, seg=8, caps=False)      # (slim: it is all pillar to the eye)
            ctx.add(f'CK_lip_{name}', Vt, Ft, 'trim')
    # firewall (behind the pedals) and the baggage bulkhead
    for zz, nm, flip in [(za, 'CK_firewall', False), (zb, 'CK_bulkhead', True)]:
        s = np.linspace(0, 1, 97)[:-1]
        ring = fus.point(s, np.full(len(s), zz), -INSET)
        ring[:, 1] = np.clip(ring[:, 1], FLOOR, HEAD if nm == 'CK_bulkhead' else 0.40)
        cen_ = ring.mean(0)
        Vf = np.array([C.g2b(p) for p in np.concatenate([ring, [cen_]])])
        n = len(ring)
        Ff = [(i, (i + 1) % n, n) for i in range(n)]
        if not flip:
            Ff = [tuple(reversed(f)) for f in Ff]
        ctx.add(nm, Vf, Ff, 'carpet' if nm == 'CK_firewall' else 'wall2', sharp=60)


def _face_cabin(o):
    """turn a reveal strip so its faces look into the cabin"""
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    bad = 0
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((-c.x, 0, -(c.z - 0.1)))) < 0:
            bad += 1
    if bad > len(bm.faces) / 2:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def clear_of_lining(ctx, G):
    """a thin panel's points (changed in place) so that it crosses the lining steeply and lies nowhere along it: what
    stands into the cabin comes 1 mm further in, what is behind the lining goes 4 mm further back"""
    lo = bpy.data.objects[ctx.n('CK_lining')]
    for k in np.ndindex(G.shape[:2]):
        q = Vector(G[k])
        ok, p, n, i = lo.closest_point_on_mesh(q)
        if not ok:
            continue
        if n.x * q.x > 0:                # towards the cabin's middle
            n = -n
        h = (q - p).dot(n)
        if abs(h) < 0.008:
            G[k] += np.array(n) * (0.001 if h > 0 else -0.004)


def door_panels(ctx, style):
    """upholstered door trim below each door window: a padded panel with an insert, an armrest, a handle and a
    map pocket. style: 'vinyl' (runner), 'metal' (bush, flat painted with a canvas pocket), 'leather' (twin)"""
    fus = ctx.fus
    Ys = np.linspace(0.54, 1.78, 40)
    Zs = np.linspace(FLOOR + 0.035, 0.11, 18)
    for side in (-1, 1):
        G = np.zeros((len(Ys), len(Zs), 3))
        for i, Y in enumerate(Ys):
            for j, Z in enumerate(Zs):
                u = (Y - Ys[0]) / (Ys[-1] - Ys[0]); w = (Z - Zs[0]) / (Zs[-1] - Zs[0])
                edge = min(u, 1 - u, w, 1 - w)
                pad = 0.006 + (0.0 if style == 'metal' else 0.012) * min(1, edge / 0.06) ** 0.5
                # the insert sits in a shallow seam groove
                ins = 0.18 < u < 0.82 and 0.30 < w < 0.82
                grooved = abs(u - 0.18) < 0.012 or abs(u - 0.82) < 0.012 or abs(w - 0.30) < 0.02 or abs(w - 0.82) < 0.02
                if style != 'metal' and grooved and 0.16 < u < 0.84 and 0.27 < w < 0.85:
                    pad -= 0.004
                x = ctx.hw(Y, Z) - pad
                G[i, j] = (side * x, Y, Z)
        if style == 'metal':
            clear_of_lining(ctx, G)
        nu, nv = G.shape[:2]
        F = C.grid_faces(nu, nv)
        if side > 0:
            F = [tuple(reversed(f)) for f in F]
        mi = []
        for f in F:
            i0 = min(q // nv for q in f); j0 = min(q % nv for q in f)
            u = (Ys[i0] - Ys[0]) / (Ys[-1] - Ys[0]); w = (Zs[j0] - Zs[0]) / (Zs[-1] - Zs[0])
            mi.append(1 if (0.18 <= u < 0.82 and 0.30 <= w < 0.82) else 0)
        nm = 'L' if side < 0 else 'R'
        o = ctx.add(f'CK_door_{nm}', G.reshape(-1, 3), F, ['door', 'doorins'], mi=mi, sharp=70)
        # armrest: a padded bar along the panel
        Yc, Zc = 1.05, 0.02
        x = ctx.hw(Yc, Zc)
        V, Fa = C.rbox((0.075, 0.46, 0.055), 0.022, 3)
        V = V + (side * (x - 0.045), Yc, Zc)
        a = ctx.add(f'CK_armrest_{nm}', V, Fa, 'door' if style != 'metal' else 'trim')
        C.subsurf(a, 1)
        # the door handle: a lever on an escutcheon, ahead of the armrest
        Yh, Zh = 1.40, 0.04
        x = ctx.hw(Yh, Zh) - 0.008
        V, Fe = C.rbox((0.012, 0.11, 0.045), 0.005, 2)
        ctx.add(f'CK_doorplate_{nm}', V + (side * x, Yh, Zh), Fe, 'black')
        path = [(side * (x - 0.004), Yh + 0.04, Zh), (side * (x - 0.03), Yh + 0.035, Zh), (side * (x - 0.034), Yh - 0.03, Zh - 0.004),
                (side * (x - 0.03), Yh - 0.075, Zh - 0.008)]
        V, Fh = C.tube(path, 0.0065, seg=10, rfun=lambda t: (0.0065, 0.0045 + 0.004 * t))
        ctx.add(f'CK_doorhandle_{nm}', V, Fh, 'chrome')
        # map pocket
        Yp, Zp = 1.20, -0.30
        x = ctx.hw(Yp, Zp) - 0.02
        V, Fp = C.rbox((0.03, 0.34, 0.12), 0.01, 2)
        ctx.add(f'CK_pocket_{nm}', V + (side * x, Yp, Zp), Fp, 'doorins' if style == 'leather' else ('door' if style == 'vinyl' else 'doorins'))
        # window-sill trim strip along the bottom of the door window
        Ws = np.linspace(0.56, 1.76, 30)
        path = [(side * (ctx.hw(Y, 0.13) - 0.006), Y, 0.125) for Y in Ws]
        V, Fs = C.tube(path, 0.012, seg=10, rfun=lambda t: (0.012, 0.007))
        ctx.add(f'CK_sill_{nm}', V, Fs, 'trim')


def roof(ctx, x, Y):
    """the height of the lining's ceiling above (x, Y)"""
    lo = bpy.data.objects[ctx.n('CK_lining')]
    ok, p, n, i = lo.ray_cast(Vector((x, Y, 0.2)), Vector((0, 0, 1)))
    return p.z if ok else HEAD


def overhead(ctx):
    """headliner furniture: centre console with fresh-air vents and the dome light
    (no sun visors: on the headset they hung in the top of the windscreen)"""
    Yc0, Yc1 = 1.36, 0.40
    zt = min(roof(ctx, 0, Y) for Y in np.linspace(Yc1, Yc0, 12))
    V, F = C.rbox((0.16, Yc0 - Yc1, 0.03), 0.012, 3)
    ctx.add('CK_overhead', V + (0, (Yc0 + Yc1) / 2, zt - 0.012), F, 'trim')
    HEAD_ = zt + 0.02
    for x in (-0.05, 0.05):
        for Y in (1.30, 0.55):
            V, F = C.lathe([(0, 0), (0.022, 0), (0.024, -0.004), (0.02, -0.008), (0.012, -0.012), (0, -0.013)], 24)
            ctx.add(f'CK_vent_{x:+.2f}_{Y:.2f}', V + (x, Y, HEAD_ - 0.035), F, 'black')
            V, F = C.lathe([(0, -0.005), (0.016, -0.005), (0.018, -0.014), (0.014, -0.022), (0, -0.024)], 20)
            ctx.add(f'CK_venteye_{x:+.2f}_{Y:.2f}', V + (x, Y, HEAD_ - 0.035), F, 'chrome' if ctx.twin else 'metal')
    V, F = C.lathe([(0, 0), (0.05, 0), (0.048, -0.008), (0.035, -0.013), (0, -0.014)], 28)
    ctx.add('CK_domelight', V + (0, 0.9, HEAD_ - 0.035), F, 'white')


# ---------------------------------------------------------------- panel
def panel_outline(ctx):
    """the panel face outline in plate coords, following the fuselage section"""
    v0, v1 = S.PANEL_V
    vs = np.linspace(v0, v1, 36)
    right = []
    for v in vs:
        p = C.panel_pt(0, v)
        right.append((ctx.hw(p[1], p[2]) - 0.014, v))
    right = np.array(right)
    left = right[::-1] * (-1, 1)
    ol = np.vstack([right, left])
    # round the top corners a little
    return [tuple(p) for p in FU.chaikin(ol, 2)]


def plate_frame(u=0.0, v=0.0, d=0.0):
    """a Matrix whose local XY is the panel face (x right, y up) and local +Z points to the pilot"""
    R = np.stack([C.PANEL_U, C.PANEL_VV, C.PANEL_N], 1)
    Mx = np.eye(4); Mx[:3, :3] = R; Mx[:3, 3] = C.panel_pt(u, v, d)
    return Matrix(Mx.tolist())


def panel(ctx, holes_extra=()):
    L = ctx.L
    holes = []
    for gid, kind, u, v in L['gauges']:
        R = S.GAUGES[kind]['size'] / 2000
        holes.append(C.circle_pts(R + 0.0006, 48, u, v)[::-1])
    # radio stack opening
    h = sum(r[1] for r in L['radios']) + 0.002 * (len(L['radios']) - 1)
    cu = L['stack_u']
    holes.append(C.rrect_pts(S.RADIO_W / 1000 + 0.004, h + 0.004, 0.002, 2, cu, L['stack_top'] - h / 2)[::-1])
    for hx in holes_extra:
        holes.append(hx[::-1])
    ol = panel_outline(ctx)
    # the curve is extruded +/- 2 mm about its frame and bevelled 1.2 mm: its front face is at d = 0
    o = C.extrude_shape(ctx.n('CK_panel'), [ol] + holes, 0.004, ctx.c, bevel=0.0012, bevel_seg=2,
                        M=plate_frame(0, 0, -0.0032), mats=[ctx.mat('panel')], slot='Panel', parent=ctx.root)
    # the sub-panel behind the openings (dark), so no gap shows into the nose
    V, F = quad(1.02, 0.45, -0.08)       # (inside the panel's outline: its corners used to stand above the hood)
    Mf = plate_frame(0, 0, 0)
    ctx.add('CK_panelback', frame_world(Mf, np.array([(p[0], p[1], p[2]) for p in V])), F, 'black')
    # a lower lip: the panel's bottom edge is rolled back to the firewall
    return o


def glareshield(ctx):
    """a padded hood over the panel, from a rolled lip above the faces forward to the windscreen"""
    v1 = S.PANEL_V[1]
    prof = []
    # rolled lip in plate coords (d out, v up) then forward over the hood in world (Y, Z)
    lip = [(-0.004, v1 - 0.010), (0.018, v1 - 0.012), (0.036, v1 - 0.004), (0.044, v1 + 0.007), (0.038, v1 + 0.018),
           (0.022, v1 + 0.024)]
    pts = [tuple(C.panel_pt(0, vv, dd)) for dd, vv in lip]
    yz = [(p[1], p[2]) for p in pts]
    ytop = pts[-1][2]
    for Y, dz in ((1.98, 0.000), (2.04, -0.008), (2.10, -0.020), (2.16, -0.036)):
        yz.append((Y, ytop + dz))
    yz = np.array(yz)
    nx = 41
    G = np.zeros((len(yz), nx, 3))
    for i, (Y, Z) in enumerate(yz):
        w = ctx.hw(Y, Z) - 0.012
        xs = np.linspace(-w, w, nx)
        G[i, :, 0] = xs; G[i, :, 1] = Y; G[i, :, 2] = Z - 0.004 * (xs / w) ** 2
    F = C.grid_faces(len(yz), nx)
    o = ctx.add('CK_glareshield', G.reshape(-1, 3), F, 'glare', sharp=80)
    _face_up(o)
    m = o.modifiers.new('sol', 'SOLIDIFY'); m.thickness = 0.006; m.offset = -1
    C.apply_mods(o)
    C.subsurf(o, 1)
    return o


def _face_up(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.normal_update()
    up = sum(f.normal.z - 0.5 * f.normal.y for f in bm.faces)
    if up < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()


def placard(ctx, name, Mf, x, y, d=0.0004, rot=0.0, scale=1.0):
    """a placard from the atlas on a frame (plate coords), centred at (x, y)"""
    pl = {p[0]: p for p in S.placards(ctx.ac)}[name]
    _, w, h, kind, lines = pl
    if kind in ('swlabels', 'cblabels'):
        w, h = S.label_strip_mm(ctx.ac, kind)
    w, h = w / 1000 * scale, h / 1000 * scale
    V, F = quad(w, h, 0)
    uv = rect_uv(V, w, h, S.uv_rect(ctx.ac, 'pl_' + name))
    R2 = np.array([[math.cos(rot), -math.sin(rot), 0], [math.sin(rot), math.cos(rot), 0], [0, 0, 1]])
    based = kind not in ('swlabels', 'cblabels', 'tape', 'devcard')
    top = max(d, CLEAR)                 # the plate's front, or the print itself where it has no plate
    V = V @ R2.T + (x, y, top + (CLEAR if based else 0))
    # a thin plate with a bevelled rim under the print, so the placard has an edge up close
    o = ctx.add(f'PL_{name}', frame_world(Mf, V), F, 'INST', uv=uv, sharp=None)
    if based:
        Vb, Fb = C.rbox((w + 0.0012, h + 0.0012, top + 0.0004), 0.0003, 1)
        Vb = Vb @ R2.T + (x, y, (top - 0.0004) / 2)
        ctx.add(f'PL_{name}_base', frame_world(Mf, Vb), Fb, 'black')
    return o


# ---------------------------------------------------------------- instruments
def gauge(ctx, gid, kind, Mf):
    """one instrument at frame Mf (plate coords: x right, y up, +d to the pilot; d = 0 is the panel front).
    Static parts go to the panel slots; the moving parts are children of the INST_<gid> empty."""
    ac = ctx.ac
    size = S.GAUGES[kind]['size']
    R = size / 2000
    fs = 0.0826 if size >= 80 else 0.0625          # mounting flange (square)
    W = lambda V: frame_world(Mf, V)
    # the instrument node: Blender frame with local -Y to the pilot (exported: +Z to the pilot, +Y up the face)
    Mi = Mf @ SWAP
    inst = C.empty(ctx.n(f'INST_{gid}'), ctx.c, M=Mi, parent=ctx.root, size=R)
    inst['instrument'] = kind
    deep = 0.045 if kind == 'AI' else 0.0105
    # flange, bezel ring, inner case wall
    ol = C.rrect_pts(fs, fs, 0.012 if size >= 80 else 0.009, 6)
    fl = C.extrude_shape(ctx.n(f'G_{gid}_flange'), [ol, C.circle_pts(R + 0.0005, 64)[::-1]], 0.0016, ctx.c, bevel=0.0004,
                         bevel_seg=1, M=Mf @ Matrix.Translation((0, 0, 0.0008)), mats=[ctx.mat('bezel')], slot='Panel',
                         parent=ctx.root)
    prof = [(R + 0.0005, 0.0016), (R + 0.0036, 0.0016), (R + 0.0043, 0.0024), (R + 0.0043, 0.0040), (R + 0.0034, 0.0053),
            (R + 0.0014, 0.0056), (R + 0.0002, 0.0050), (R - 0.0006, 0.0041)]
    V, F = C.lathe(prof, 72, cap0=False)
    ctx.add(f'G_{gid}_bezel', W(V), F, 'bezel', sharp=40)
    V, F = C.lathe([(R + 0.0005, -deep), (R + 0.0005, 0.0016)], 48)
    F = [tuple(reversed(f)) for f in F]
    ctx.add(f'G_{gid}_case', W(V), F, 'black', sharp=None)
    # screws (or a knob) in the flange corners
    knobs = {'ALT': [(-1, -1)], 'HI': [(-1, -1), (1, -1)], 'CLOCK': [(1, -1)], 'AI': []}.get(kind, [])
    sp = fs / 2 - (0.0048 if size >= 80 else 0.004)
    for sx in (-1, 1):
        for sy in (-1, 1):
            if (sx, sy) in knobs:
                Vk, Fk = knurl(0.0068 if size >= 80 else 0.0055, 0.011, 20)
                Vk = Vk + (sx * (sp - 0.001), sy * (sp - 0.001), 0.0016)
                ctx.add(f'G_{gid}_knob{sx:+d}{sy:+d}', W(Vk), Fk, 'knob', sharp=50)
                continue
            (Vs, Fs), (Vt, Ft) = screw()
            a = (hash((gid, sx, sy)) % 180) * math.pi / 180
            Rz = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
            ctx.add(f'G_{gid}_screw{sx:+d}{sy:+d}', W(Vs + (sx * sp, sy * sp, 0.0016)), Fs, 'steel', sharp=None)
            ctx.add(f'G_{gid}_slot{sx:+d}{sy:+d}', W(Vt @ Rz.T + (sx * sp, sy * sp, 0.0016)), Ft, 'black', sharp=None)
    if kind == 'AI':
        Vk, Fk = knurl(0.005, 0.007, 16)
        ctx.add(f'G_{gid}_knob', W(Vk + (0, -fs / 2 + 0.006, 0.0016)), Fk, 'knob', sharp=50)
    # the dial face (an annulus for the attitude indicator, whose ball shows through)
    rect = S.uv_rect(ac, 'dial_' + kind)
    cell = (size + 4) / 1000
    if kind == 'AI':
        V, F = annulus(0.74 * R, R + 0.0004, 72, -0.006)
    else:
        V, F = disc(R + 0.0004, 72, -0.010)
    ctx.add(f'G_{gid}_face', W(V), F, 'INST', uv=rect_uv(V, cell, cell, rect), sharp=None)
    # cover glass (its own slot), and a dark ring round its rim
    V, F = disc(R + 0.0008, 72, 0.0040)
    uvg = np.stack([V[:, 0] / (2 * R) + 0.5, V[:, 1] / (2 * R) + 0.5], 1)
    gl = ctx.add(f'G_{gid}_glass', W(V), F, 'GGLASS', uv=uvg, sharp=None)
    C.render_thickness(gl, 0.0012)
    sw = lambda col: S.swatch_uv(ac, col)
    # ---- moving parts
    def part(suffix, V, F, pivot, uvs=None, zone='INST'):
        """V in plate coords relative to the pivot (plate coords)"""
        Mp = Mi @ Matrix.Translation(Vector((pivot[0], -pivot[2], pivot[1])))
        o = ctx.add(f'INST_{gid}_{suffix}', plate_to_local(V), F, zone, parent=inst, local=Mp, sharp=None)
        if uvs is not None:
            me = o.data
            lay = me.uv_layers.new(name='UVMap') if not me.uv_layers else me.uv_layers[0]
            loops = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', loops)
            lay.data.foreach_set('uv', np.asarray(uvs, np.float32)[loops].ravel())
        ch = S.GAUGES[kind]['parts'].get(suffix)
        if ch is not None:
            if 'axis' in ch:
                chan = dict(kind='rotate', axis=[1, 0, 0], input=ch['input'], unit=ch['unit'], rest_deg=ch['rest'],
                            deg_per_unit=ch['per'], min=ch['lo'], max=ch['hi'], pilot_view='positive = horizon moves down (nose up)')
            else:
                chan = dict(kind='rotate', axis=[0, 0, 1], input=ch['input'], unit=ch['unit'], rest_deg=-ch['cw0'],
                            deg_per_unit=-ch['k'], min=ch['lo'], max=ch['hi'], clockwise_deg_per_unit=ch['k'],
                            clockwise_rest_deg=ch['cw0'])
            if ch.get('note'):
                chan['note'] = ch['note']
            C.drive(o, [chan])
        ctx.moving.append(o)
        return o

    def needle_shape(L, w0, w1, tail, tw, tip='point'):
        pts = [(-tw / 2, -tail), (tw / 2, -tail), (w0 / 2, 0), (w1 / 2, L * 0.92), (0, L) if tip == 'point' else (w1 / 2, L),
               (-w1 / 2, L * 0.92) if tip == 'point' else (-w1 / 2, L), (-w0 / 2, 0)]
        return pts

    def needle_mesh(L, w0, w1, tail, tw, dz=0.0, col='white', hub=True, tip='point'):
        pts = needle_shape(L, w0, w1, tail, tw, tip)
        V, F = poly_extrude(pts, -0.00035, 0.00035)
        uv = np.tile(sw(col), (len(V), 1))
        parts = [(V, F, uv)]
        if hub:
            Vh, Fh = C.lathe([(0, -0.0004), (R * 0.075, -0.0004), (R * 0.07, 0.0006), (R * 0.04, 0.0012), (0, 0.0013)], 20)
            parts.append((Vh, Fh, np.tile(sw('black'), (len(Vh), 1))))
        Vs, Fs, Us = [], [], []
        off = 0
        for V_, F_, U_ in parts:
            Vs.append(V_); Us.append(U_); Fs += [tuple(i + off for i in f) for f in F_]; off += len(V_)
        V = np.vstack(Vs)
        V[:, 2] += 0
        return V, Fs, np.vstack(Us)

    d_n = -0.0062
    if kind in ('ASI', 'VSI', 'TACH', 'OILT', 'OILP', 'CHT', 'FUEL', 'AMM', 'FLAP', 'TRIM'):
        big = size >= 80
        V, F, U = needle_mesh(R * 0.86, R * 0.085, R * 0.03, R * (0.22 if big else 0.18), R * 0.09)
        part('needle', V, F, (0, 0, d_n), U)
    elif kind == 'ALT':
        V, F, U = needle_mesh(R * 0.95, R * 0.02, R * 0.012, 0, R * 0.02, 0, hub=False)
        Vt, Ft = poly_extrude([(0, R * 0.95), (-R * 0.05, R * 0.82), (R * 0.05, R * 0.82)], -0.0003, 0.0003)
        V = np.vstack([V, Vt]); F = F + [tuple(i + len(U) for i in f) for f in Ft]; U = np.vstack([U, np.tile(sw('white'), (len(Vt), 1))])
        part('needle10000', V, F, (0, 0, -0.0078), U)
        V, F, U = needle_mesh(R * 0.56, R * 0.13, R * 0.07, R * 0.12, R * 0.08, 0, hub=False, tip='point')
        part('needle1000', V, F, (0, 0, -0.0068), U)
        V, F, U = needle_mesh(R * 0.88, R * 0.07, R * 0.025, R * 0.25, R * 0.09, 0, hub=True)
        part('needle100', V, F, (0, 0, -0.0057), U)
    elif kind == 'CLOCK':
        V, F, U = needle_mesh(R * 0.55, R * 0.10, R * 0.05, R * 0.1, R * 0.08, 0, hub=False)
        part('hour', V, F, (0, 0, -0.0072), U)
        V, F, U = needle_mesh(R * 0.85, R * 0.07, R * 0.025, R * 0.15, R * 0.07, 0, hub=True)
        part('minute', V, F, (0, 0, -0.0062), U)
    elif kind == 'HI':
        rc = 0.86 * R
        V, F = disc(rc, 72, 0)
        crect = S.uv_rect(ac, 'card_HI')
        part('card', V, F, (0, 0, -0.0075), rect_uv(V, cell, cell, crect))
        # the fixed aircraft symbol (orange), on the glass side of the card
        sym = [(0, R * 0.42), (R * 0.05, R * 0.30), (R * 0.05, R * 0.08), (R * 0.36, -R * 0.02), (R * 0.36, -R * 0.08),
               (R * 0.05, -R * 0.05), (R * 0.05, -R * 0.26), (R * 0.15, -R * 0.33), (R * 0.15, -R * 0.38), (0, -R * 0.36),
               (-R * 0.15, -R * 0.38), (-R * 0.15, -R * 0.33), (-R * 0.05, -R * 0.26), (-R * 0.05, -R * 0.05),
               (-R * 0.36, -R * 0.08), (-R * 0.36, -R * 0.02), (-R * 0.05, R * 0.08), (-R * 0.05, R * 0.30)]
        V, F = _poly_cdt(sym, -0.0040, -0.0032)
        ctx.add(f'G_{gid}_symbol', W(V), F, 'INST', uv=np.tile(sw('orange'), (len(V), 1)), sharp=None)
    elif kind == 'TC':
        sym = [(-R * 0.62, R * 0.02), (-R * 0.09, R * 0.03), (-R * 0.06, R * 0.10), (-R * 0.015, R * 0.12), (-R * 0.015, R * 0.22),
               (R * 0.015, R * 0.22), (R * 0.015, R * 0.12), (R * 0.06, R * 0.10), (R * 0.09, R * 0.03), (R * 0.62, R * 0.02),
               (R * 0.62, -R * 0.03), (R * 0.09, -R * 0.03), (R * 0.06, -R * 0.09), (0, -R * 0.11), (-R * 0.06, -R * 0.09),
               (-R * 0.09, -R * 0.03), (-R * 0.62, -R * 0.03)]
        V, F = _poly_cdt(sym, -0.0005, 0.0005)
        Vh, Fh = C.lathe([(0, 0.0005), (R * 0.06, 0.0005), (R * 0.05, 0.0013), (0, 0.0016)], 16)
        U = np.vstack([np.tile(sw('white'), (len(V), 1)), np.tile(sw('black'), (len(Vh), 1))])
        Fall = F + [tuple(i + len(V) for i in f) for f in Fh]
        part('plane', np.vstack([V, Vh]), Fall, (0, 0, -0.0060), U)
        cy, rr = S_TC['cy'] * R, S_TC['r'] * R
        Vb, Fb = C.lathe([(0, -R * 0.055), *[(R * 0.055 * math.sin(math.pi * k / 8), -R * 0.055 * math.cos(math.pi * k / 8)) for k in range(1, 8)], (0, R * 0.055)], 16)
        Vb = Vb + (0, -rr, 0)
        part('ball', Vb, Fb, (0, cy, -0.0088), np.tile(sw('black'), (len(Vb), 1)))
    elif kind == 'AI':
        rb = 0.033
        cz = -0.0068 - rb
        # the ball: the front of a sphere, poles up and down, u = 0.5 straight towards the pilot
        lat = np.radians(np.linspace(-90, 90, 37)); lon = np.radians(np.linspace(-105, 105, 43))
        Vs = []; Us = []
        brect = S.uv_rect(ac, 'ball_AI')
        for la in lat:
            for lo in lon:
                Vs.append((rb * math.cos(la) * math.sin(lo), rb * math.sin(la), rb * math.cos(la) * math.cos(lo)))
                Us.append((brect[0] + (0.5 + lo / (2 * math.pi)) * (brect[2] - brect[0]),
                           brect[1] + (0.5 + la / math.pi) * (brect[3] - brect[1])))
        F = [tuple(reversed(f)) for f in C.grid_faces(len(lat), len(lon))]
        F = [tuple(reversed(f)) for f in F]
        Vp_, Fp_, Up_ = _pointer(R, sw)
        roll = part('roll', Vp_, Fp_, (0, 0, cz), Up_)
        ball_V = np.array(Vs)
        Mp = Mi @ Matrix.Translation(Vector((0, -cz, 0)))
        ball = ctx.add(f'INST_{gid}_ball', plate_to_local(ball_V), F, 'INST', parent=roll, local=Mp, sharp=None)
        me = ball.data
        lay = me.uv_layers.new(name='UVMap')
        loops = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', loops)
        lay.data.foreach_set('uv', np.asarray(Us, np.float32)[loops].ravel())
        ch = S.GAUGES['AI']['parts']['ball']
        C.drive(ball, [dict(kind='rotate', axis=[1, 0, 0], input=ch['input'], unit=ch['unit'], rest_deg=0.0, deg_per_unit=1.0,
                            min=ch['lo'], max=ch['hi'], pilot_view='positive = the horizon moves down (nose up)')])
        ctx.moving.append(ball)
        # the fixed miniature aircraft (orange) and its centre dot
        wing = [(-R * 0.60, R * 0.01), (-R * 0.22, R * 0.01), (-R * 0.10, -R * 0.08), (-R * 0.10, -R * 0.12), (-R * 0.24, -R * 0.03),
                (-R * 0.60, -R * 0.03)]
        for s in (-1, 1):
            pts = [(s * x, y) for x, y in wing]
            if s > 0:
                pts = pts[::-1]
            V, F = poly_extrude(pts, -0.0040, -0.0028)
            ctx.add(f'G_{gid}_wing{s:+d}', W(V), F, 'INST', uv=np.tile(sw('orange'), (len(V), 1)), sharp=None)
        V, F = C.lathe([(0, -0.0040), (R * 0.035, -0.0040), (R * 0.03, -0.0026), (0, -0.0024)], 16)
        ctx.add(f'G_{gid}_dot', W(V), F, 'INST', uv=np.tile(sw('orange'), (len(V), 1)), sharp=None)
        # the support stem under the aircraft
        V, F = poly_extrude([(-R * 0.04, -R * 0.74), (R * 0.04, -R * 0.74), (R * 0.012, -R * 0.1), (-R * 0.012, -R * 0.1)], -0.0046, -0.0038)
        ctx.add(f'G_{gid}_stem', W(V), F, 'INST', uv=np.tile(sw('black'), (len(V), 1)), sharp=None)
    return inst


S_TC = None


def _pointer(R, sw):
    """the attitude indicator's sky pointer (rides the roll gimbal), in plate coords relative to the ball centre"""
    rb = 0.033
    d = rb + 0.0006
    pts = [(0, R * 0.72), (-R * 0.055, R * 0.62), (R * 0.055, R * 0.62)]
    V, F = poly_extrude(pts, d - 0.0004, d + 0.0002)
    return V, F, np.tile(sw('white'), (len(V), 1))


def _poly_cdt(pts, d0, d1):
    """extrude a simple (possibly concave) polygon with a constrained triangulation"""
    from mathutils.geometry import delaunay_2d_cdt
    pts = [Vector((p[0], p[1])) for p in pts]
    n = len(pts)
    vo, eo, fo, _, _, _ = delaunay_2d_cdt(pts, [(i, (i + 1) % n) for i in range(n)], [list(range(n))], 2, 1e-9)
    V = [(v.x, v.y, d1) for v in vo] + [(v.x, v.y, d0) for v in vo]
    m = len(vo)
    F = [tuple(f) for f in fo] + [tuple(reversed([i + m for i in f])) for f in fo]
    # walls along the boundary (output vertex ids of the input ring)
    ring = []
    for p in pts:
        k = min(range(m), key=lambda i: (vo[i] - p).length)
        ring.append(k)
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        F.append((a, a + m, b + m, b))
    V = np.array(V)
    # orient the top faces towards +d
    return V, F


def all_gauges(ctx):
    global S_TC
    S_TC = dict(cy=-0.12, r=0.40)
    for gid, kind, u, v in ctx.L['gauges']:
        gauge(ctx, gid, kind, plate_frame(u, v, 0))


# ---------------------------------------------------------------- radios, switches, breakers, key
def radios(ctx):
    L = ctx.L
    v = L['stack_top']
    cu = L['stack_u']
    w = S.RADIO_W / 1000
    Mf0 = plate_frame(0, 0, 0)
    # a black tray frame round the stack
    for rid, h in L['radios']:
        vc = v - h / 2
        Mf = plate_frame(cu, vc, 0)
        Wf = lambda V: frame_world(Mf, V)
        V, F = C.rbox((w, h - 0.0008, 0.16), 0.0015, 2)
        ctx.add(f'R_{rid}_body', Wf(V + (0, 0, -0.074)), F, 'radio', sharp=40)
        V, F = quad(w - 0.002, h - 0.0028, 0.006 + CLEAR)
        ctx.add(f'R_{rid}_face', Wf(V), F, 'INST', uv=rect_uv(V, w - 0.002, h - 0.0028, S.uv_rect(ctx.ac, 'radio_' + rid)), sharp=None)
        kind = 'COMNAV' if rid.startswith('COMNAV') else rid
        parts = S.RADIO_PARTS[kind]
        for i, (x, y, ro, ri) in enumerate(parts['knobs']):
            x /= 1000; y /= 1000; ro /= 1000; ri /= 1000
            Vk, Fk = knurl(ro, 0.009, 22 if ro > 0.006 else 16)
            ctx.add(f'R_{rid}_knob{i}', Wf(Vk + (x, y, 0.0062)), Fk, 'knob', sharp=50)
            if ri > 0:
                Vk, Fk = knurl(ri, 0.008, 16)
                ctx.add(f'R_{rid}_knobi{i}', Wf(Vk + (x, y, 0.0152)), Fk, 'knob', sharp=50)
        bw, bh = parts['bsize']
        for i, (x, y) in enumerate(parts['buttons']):
            bwi = bw if not (kind == 'XPDR' and i >= 4) else 7
            Vb, Fb = C.rbox((bwi / 1000, bh / 1000, 0.0024), 0.0006, 2)
            Vb = Vb + (x / 1000, y / 1000, 0.0062 + 0.0012)
            o = ctx.add(f'R_{rid}_btn{i}', Wf(Vb), Fb, 'INST', sharp=None)
            uvv = rect_uv(Vb, w - 0.002, h - 0.0028, S.uv_rect(ctx.ac, 'radio_' + rid))
            me = o.data
            lay = me.uv_layers.new(name='UVMap'); loops = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', loops)
            lay.data.foreach_set('uv', np.asarray(uvv, np.float32)[loops].ravel())
        # four mounting screws on each faceplate
        for sx in (-1, 1):
            for sy in (-1, 1):
                (Vs, Fs), (Vt, Ft) = screw(0.0016)
                p = (sx * (w / 2 - 0.004), sy * (h / 2 - 0.0042), 0.0062)
                ctx.add(f'R_{rid}_screw{sx:+d}{sy:+d}', Wf(Vs + p), Fs, 'steel', sharp=None)
                ctx.add(f'R_{rid}_slot{sx:+d}{sy:+d}', Wf(Vt + p), Ft, 'black', sharp=None)
        v -= h + 0.002


def toggle(ctx, name, Mf, x, y, up=True):
    """a toggle switch: hex nut, threaded bushing and a chrome bat with a ball end"""
    W = lambda V: frame_world(Mf, V)
    V, F = C.lathe([(0, 0), (0.0062, 0), (0.0062, 0.0022), (0.0055, 0.0028), (0, 0.0028)], 6)
    ctx.add(f'{name}_nut', W(V + (x, y, 0)), F, 'metal', sharp=30)
    V, F = C.lathe([(0, 0.0028), (0.0032, 0.0028), (0.0032, 0.0075), (0.0026, 0.008), (0, 0.008)], 16)
    ctx.add(f'{name}_bush', W(V + (x, y, 0)), F, 'steel', sharp=40)
    a = math.radians(22 if up else -22)
    prof = [(0, 0), (0.0021, 0), (0.0017, 0.012), (0.0012, 0.0165), (0.0021, 0.018), (0.0023, 0.0195), (0.0016, 0.0212), (0, 0.0215)]
    V, F = C.lathe(prof, 14)
    R_ = C.rot('X', -a)
    V = V @ R_.T + (x, y, 0.007)
    ctx.add(f'{name}_bat', W(V), F, 'chrome', sharp=None)


def switches(ctx):
    L = ctx.L
    Mf = plate_frame(0, 0, 0)
    us = S.switch_us(ctx.ac)
    for i, (nm, u) in enumerate(zip(L['switches'], us)):
        toggle(ctx, f'SW_{i}', Mf, u, L['switch_v'], up=nm in ('MASTER', 'ALT', 'ALT L', 'ALT R', 'BEACON', 'NAV'))
    w, h = S.label_strip_mm(ctx.ac, 'swlabels')
    placard(ctx, 'swlabels', Mf, (us[0] + us[-1]) / 2, L['switch_v'] + 0.0125, d=0.0003)
    # the breakers: hex nut and a black button with a white band
    for i, (nm, u, v) in enumerate(S.breaker_uvs(ctx.ac)):
        V, F = C.lathe([(0, 0), (0.0058, 0), (0.0058, 0.002), (0.005, 0.0025), (0, 0.0025)], 6)
        ctx.add(f'CB_{i}_nut', frame_world(Mf, V + (u, v, 0)), F, 'metal', sharp=30)
        prof = [(0, 0.002), (0.0042, 0.002), (0.0042, 0.0062), (0.0038, 0.0082), (0.0, 0.0085)]
        V, F = C.lathe(prof, 18)
        ctx.add(f'CB_{i}_btn', frame_world(Mf, V + (u, v, 0)), F, 'black', sharp=40)
        V, F = C.lathe([(0.00425, 0.0030), (0.00425, 0.0038)], 18, cap0=False, cap1=False)
        ctx.add(f'CB_{i}_band', frame_world(Mf, V + (u, v, 0)), F, 'white', sharp=None)
    u0, u1 = L['breaker_u']
    va, vb = L['breaker_v']
    placard(ctx, 'cblabels', Mf, (u0 + u1) / 2, (va + vb) / 2, d=0.0003)


def ignition(ctx):
    u, v = ctx.L['key']
    Mf = plate_frame(u, v, 0)
    W = lambda V: frame_world(Mf, V)
    placard(ctx, 'ignition', Mf, 0, 0, d=0.0003)
    V, F = C.lathe([(0, 0), (0.0105, 0), (0.0105, 0.002), (0.0095, 0.0045), (0.0075, 0.005), (0.0065, 0.0045), (0, 0.0045)], 32)
    ctx.add('KEY_lock', W(V), F, 'chrome', sharp=40)
    # the key: a black head on a short blade, pointing at L (12 o'clock) in its rest pose
    Mi = Mf @ SWAP
    Vb, Fb = C.rbox((0.0022, 0.014, 0.0012), 0.0004, 1)
    head = C.rrect_pts(0.020, 0.024, 0.007, 5, 0, 0.022)
    Vh, Fh = poly_extrude(head, -0.0018, 0.0018)
    Vb = Vb + (0, 0.008, 0)
    V, F = C.merge((Vb, Fb), (Vh, Fh))
    # stand the key out of the lock: rotate about x so the blade points into the panel
    V = V @ C.rot('X', math.radians(90)).T + (0, 0, 0.0045)
    Mp = Mi @ Matrix.Translation((0, -0.0045, 0))
    k = ctx.add('CTL_IGNITION', plate_to_local(V - (0, 0, 0.0045)), F, ['knob'], slot='Controls', parent=ctx.root, local=Mp)
    C.drive(k, [dict(kind='rotate', axis=[0, 0, 1], input='ignition', unit='0 OFF, 1 R, 2 L, 3 BOTH, 4 START', rest_deg=90.0,
                     deg_per_unit=-45.0, min=0, max=4, clockwise_rest_deg=-90.0, clockwise_deg_per_unit=45.0)])
    ctx.moving.append(k)


def compass(ctx):
    """the wet compass, hung from the windscreen's header (over the glare shield it stood in the view), its window
    facing the pilot"""
    Y = 1.46
    top = roof(ctx, 0, Y)
    Z = top - 0.062
    base = Vector((0, Y, Z))
    V, F = C.rbox((0.066, 0.058, 0.058), 0.014, 3)
    o = ctx.add('CMP_housing', V + (0, Y, Z), F, 'black')
    # the window: a domed lens facing aft
    V, F = C.lathe([(0, 0.0), (0.024, 0.0), (0.0235, 0.004), (0.02, 0.008), (0.012, 0.011), (0, 0.012)], 40)
    V = V @ C.rot('X', math.radians(90)).T + (0, Y - 0.029, Z)
    gl = ctx.add('CMP_lens', V, F, 'GGLASS', uv=np.stack([V[:, 0] / 0.05 + 0.5, V[:, 2] / 0.05 + 0.5], 1), sharp=None)
    C.render_thickness(gl, 0.001)
    V, F = C.lathe([(0.0245, 0.0), (0.028, 0.0), (0.028, 0.003), (0.0245, 0.003)], 40, cap0=False, cap1=False)
    V = V @ C.rot('X', math.radians(90)).T + (0, Y - 0.0285, Z)
    ctx.add('CMP_bezel', V, F, 'black')
    # lubber line (white) just inside the lens
    V, F = C.rbox((0.0012, 0.001, 0.016), 0.0002, 1)
    ctx.add('CMP_lubber', V + (0, Y - 0.0255, Z), F, 'INST', uv=np.tile(S.swatch_uv(ctx.ac, 'white'), (len(V), 1)), sharp=None)
    # its stem up to the header, and the correction card under it
    V, F = C.rbox((0.03, 0.02, 0.05), 0.004, 2)
    ctx.add('CMP_post', V + (0, Y + 0.005, Z + 0.045), F, 'black')
    V, F = C.rbox((0.036, 0.004, 0.022), 0.0015, 1)
    ctx.add('CMP_cardback', V + (0, Y - 0.0035, Z - 0.040), F, 'black')
    Mf = Matrix.Translation((0, Y - 0.0058, Z - 0.040)) @ Matrix.Rotation(math.radians(90), 4, 'X')
    placard(ctx, 'compcard', Mf, 0, 0, d=0.0004, scale=0.62)
    # the card: a band read through the window plus its top disc, turning about the vertical
    n = 96
    rc, hc = 0.021, 0.011
    Vc = []; Uc = []
    r = S.uv_rect(ctx.ac, 'compass')
    for k in range(n + 1):
        phi = 2 * math.pi * k / n
        # the label for heading H sits at card direction (-sin H, cos H) in game xz = Blender (-sin H, -cos H)
        x, yb = -math.sin(phi) * rc, -math.cos(phi) * rc
        for zz, vv in ((-hc / 2, r[1]), (hc / 2, r[3])):
            Vc.append((x, yb, zz)); Uc.append((r[0] + (k / n) * (r[2] - r[0]), vv))
    F = []
    for k in range(n):
        a = 2 * k
        F.append((a, a + 2, a + 3, a + 1))
    Vd, Fd = disc(rc, 48, hc / 2)
    Ud = np.tile(S.swatch_uv(ctx.ac, 'black'), (len(Vd), 1))
    Vall = np.vstack([np.array(Vc), Vd])
    Fall = F + [tuple(i + len(Vc) for i in f) for f in Fd]
    Uall = np.vstack([np.array(Uc), Ud])
    Mp = Matrix.Translation((0, Y, Z))
    card = ctx.add('INST_COMPASS_card', Vall, Fall, 'INST', parent=ctx.root, local=Mp, uv=Uall, sharp=None)
    # note: u = k / n runs from the aft point (k = 0, heading 0 label at u = 0.5 of the band) -- see cockpit_dials.compass_band
    C.drive(card, [dict(kind='rotate', axis=[0, 1, 0], input='heading_deg', unit='deg', rest_deg=0.0, deg_per_unit=1.0, min=None,
                        max=None, note='about the vertical; the card stays pointing north while the aircraft turns under it')])
    ctx.moving.append(card)
    _fix_compass_uv(card, n, r)


def _fix_compass_uv(card, n, r):
    """band u: the band texture puts heading H at u = 0.5 + H/360; card vertex k sits at phi = 2 pi k / n, which shows
    heading H = phi (the label at direction (-sin H, cos H) game). So u = 0.5 + k / n."""
    me = card.data
    lay = me.uv_layers[0]
    loops = np.empty(len(me.loops), np.int64); me.loops.foreach_get('vertex_index', loops)
    uv = np.empty(len(me.loops) * 2, np.float32); lay.data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    nb = 2 * (n + 1)
    for li, vi in enumerate(loops):
        if vi < nb:
            k = vi // 2
            uv[li, 0] = r[0] + (0.5 + k / n) * (r[2] - r[0])
    # the seam: the band texture wraps, so u past 1 is fine only inside its cell; fold it back by a full cell width
    for li, vi in enumerate(loops):
        if vi < nb and uv[li, 0] > r[2] + 1e-6:
            uv[li, 0] -= (r[2] - r[0])
    lay.data.foreach_set('uv', uv.ravel())


# ---------------------------------------------------------------- seats and belts
def seat(ctx, name, x, Yc, kind='front', style='vinyl', belts='3pt'):
    """a seat (_seat); a front one is exported as a node of its own (SEAT_L, SEAT_R), so the game can slide it on its
    rails with the pilot's seat setting. Its light and textures are baked with the rest of the still interior."""
    had = set(ctx.c.all_objects)
    _seat(ctx, name, x, Yc, kind, style, belts)
    if kind == 'front':
        for o in set(ctx.c.all_objects) - had:
            if '_frail' in o.name or '_hole' in o.name:       # the rails stay on the floor
                continue
            o['node'] = 'SEAT_L' if x < 0 else 'SEAT_R'


def _seat(ctx, name, x, Yc, kind, style, belts):
    """a seat facing forward (+Y): frame on rails, cushion with channel-stitched pleats and piping, reclined back
    with pleats, a headrest on front seats, and belts"""
    front = kind == 'front'
    w = 0.47
    ztop = -0.19 if front else -0.20
    z0 = ztop - 0.10
    # cushion: a bolstered tray and pleats along it
    V, F = C.rbox((w, 0.48, 0.10), 0.035, 3)
    V[:, 2] += np.where(V[:, 1] > 0, 0.012 * V[:, 1] / 0.24, 0)        # front edge raised a little
    o = ctx.add(f'{name}_cush', V + (x, Yc, z0 + 0.05), F, 'seat')
    C.subsurf(o, 1)
    npl = 4
    for k in range(npl):
        px = x - 0.15 + 0.30 * (k + 0.5) / npl
        V, F = C.rbox((0.30 / npl - 0.004, 0.36, 0.028), 0.012, 2)
        o = ctx.add(f'{name}_cpl{k}', V + (px, Yc + 0.02, ztop + 0.006), F, 'seatins',
                    stitch=dict(axis='y', across='x'))
        C.subsurf(o, 1)
    # piping round the cushion's top edge
    pts = C.rrect_pts(w - 0.02, 0.46, 0.04, 6, x, Yc)
    pp = [(p[0], p[1], ztop + 0.002) for p in pts] + [(pts[0][0], pts[0][1], ztop + 0.002)]
    V, F = C.tube(pp, 0.0035, seg=6, caps=False)
    ctx.add(f'{name}_pipe', V, F, 'piping')
    # back: reclined 14 degrees, pleated horizontally
    rb = C.rot('X', math.radians(14))
    bh = 0.60 if front else 0.56
    bc = np.array([x, Yc - 0.25, ztop + 0.04])
    V, F = C.rbox((w, 0.11, bh), 0.035, 3)
    V = (V + (0, 0, bh / 2)) @ rb.T + bc
    o = ctx.add(f'{name}_back', V, F, 'seat')
    C.subsurf(o, 1)
    for k in range(5):
        zz = 0.10 + (bh - 0.16) * (k + 0.5) / 5
        V, F = C.rbox((0.32, 0.03, (bh - 0.16) / 5 - 0.004), 0.012, 2)
        V = (V + (0, 0.05, zz)) @ rb.T + bc
        o = ctx.add(f'{name}_bpl{k}', V, F, 'seatins', stitch=dict(axis='x', across='z'))
        C.subsurf(o, 1)
    if front:
        top = bc + rb @ np.array([0, 0, bh])
        V, F = C.rbox((0.25, 0.085, 0.16), 0.035, 3)
        V = (V + (0, 0, 0.12)) @ rb.T + top
        o = ctx.add(f'{name}_head', V, F, 'seat')
        C.subsurf(o, 1)
        for s in (-1, 1):
            a = top + rb @ np.array([s * 0.07, 0, -0.01]); b = top + rb @ np.array([s * 0.07, 0, 0.06])
            V, F = C.tube([a, b], 0.0055, seg=10)
            ctx.add(f'{name}_hpost{s:+d}', V, F, 'chrome')
    # frame: legs, side rails and the floor rails with their adjuster
    for s in (-1, 1):
        xs = x + s * (w / 2 - 0.04)
        for yy in (Yc + 0.17, Yc - 0.17):
            V, F = C.tube([(xs, yy, z0 + 0.01), (xs, yy + 0.015, FLOOR + 0.035)], 0.011, seg=10)
            ctx.add(f'{name}_leg{s:+d}{yy:.2f}', V, F, 'steel', slot='Seats')
        V, F = C.tube([(xs, Yc - 0.22, z0 + 0.005), (xs, Yc + 0.22, z0 + 0.005)], 0.009, seg=8)
        ctx.add(f'{name}_srail{s:+d}', V, F, 'steel', slot='Seats')
        V, F = C.rbox((0.026, 0.80, 0.018), 0.003, 1)
        ctx.add(f'{name}_frail{s:+d}', V + (xs, Yc, FLOOR + 0.009), F, 'metal', slot='Seats')
        for k in range(14):
            V, F = disc(0.004, 10, 0.0185)
            ctx.add(f'{name}_hole{s:+d}{k}', V + (xs, Yc - 0.37 + k * 0.057, FLOOR), F, 'black', slot='Seats', sharp=None)
    V, F = C.tube([(x - 0.12, Yc + 0.25, z0), (x - 0.12, Yc + 0.27, z0 - 0.02), (x + 0.10, Yc + 0.27, z0 - 0.02)], 0.005, seg=8)
    ctx.add(f'{name}_adjust', V, F, 'chrome', slot='Seats')
    if belts:
        belt(ctx, name, x, Yc, ztop, bc, rb, bh, front, belts)


def _strap(path, width, t=0.0022, up=(0, 0, 1)):
    """a flat strap along a polyline (width across, thin)"""
    P = np.asarray(path, float)
    n = len(P)
    Tn = np.gradient(P, axis=0); Tn /= np.linalg.norm(Tn, axis=1)[:, None]
    V = []
    for i in range(n):
        side = np.cross(Tn[i], up); side /= np.linalg.norm(side) + 1e-9
        nrm = np.cross(side, Tn[i])
        for sw_, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            V.append(P[i] + side * sw_ * width / 2 + nrm * sn * t / 2)
    F = []
    for i in range(n - 1):
        for k in range(4):
            a = i * 4 + k; b = i * 4 + (k + 1) % 4
            F.append((a, b, b + 4, a + 4))
    F.append((0, 3, 2, 1)); F.append(((n - 1) * 4, (n - 1) * 4 + 1, (n - 1) * 4 + 2, (n - 1) * 4 + 3))
    return np.array(V), F


def belt(ctx, name, x, Yc, ztop, bc, rb, bh, front, kind):
    w = 0.47
    s = 1 if x > 0 else -1          # outboard side
    zc = ztop + 0.025
    # lap belt: from the frame sides, lying over the cushion to the buckle in the middle
    buck = np.array([x - s * 0.02, Yc - 0.06, zc + 0.01])
    for side, ln in ((s, 'out'), (-s, 'in')):
        a = np.array([x + side * (w / 2 + 0.01), Yc - 0.20, ztop - 0.04])
        m1 = np.array([x + side * (w / 2 - 0.03), Yc - 0.12, zc + 0.012])
        m2 = (m1 + buck) / 2 + (0, 0.02, 0.006)
        V, F = _strap([a, m1, m2, buck + (side * 0.035, 0, 0)], 0.044)
        ctx.add(f'{name}_lap{ln}', V, F, 'belt', slot='Seats', sharp=None)
    V, F = C.rbox((0.06, 0.035, 0.01), 0.003, 2)
    ctx.add(f'{name}_buckle', V + buck + (0, 0, 0.004), F, 'chrome', slot='Seats')
    V, F = C.rbox((0.034, 0.024, 0.004), 0.0015, 1)
    ctx.add(f'{name}_latch', V + buck + (0, 0, 0.0115), F, 'black', slot='Seats')
    if not front:
        return
    top = bc + rb @ np.array([0, 0.06, bh])
    if kind == '3pt':
        # shoulder belt from the door post above the outboard shoulder across the chest to the buckle
        a = np.array([s * (ctx.hw(Yc - 0.20, 0.66) - 0.012), Yc - 0.20, 0.66])
        b = top + rb @ np.array([s * 0.14, 0.02, -0.02])
        c_ = bc + rb @ np.array([-s * 0.02, 0.075, bh * 0.45])
        V, F = _strap([a, b, c_, buck + (0, 0, 0.012)], 0.046)
        ctx.add(f'{name}_shoulder', V, F, 'belt', slot='Seats', sharp=None)
        V, F = C.rbox((0.05, 0.02, 0.07), 0.006, 2)
        ctx.add(f'{name}_dring', V + a + (0, 0, 0.02), F, 'trim', slot='Seats')
    else:
        # four-point harness: two straps over the back down to a rotary buckle
        for sx in (-1, 1):
            a = top + rb @ np.array([sx * 0.06, -0.03, 0.03]) + (0, -0.12, 0.02)
            b = top + rb @ np.array([sx * 0.07, 0.03, -0.01])
            c_ = bc + rb @ np.array([sx * 0.06, 0.08, bh * 0.4])
            V, F = _strap([a, b, c_, buck + (sx * 0.03, 0, 0.015)], 0.046)
            ctx.add(f'{name}_harness{sx:+d}', V, F, 'belt', slot='Seats', sharp=None)
        V, F = C.lathe([(0, 0), (0.03, 0), (0.03, 0.008), (0.024, 0.012), (0, 0.013)], 28)
        ctx.add(f'{name}_rotary', V + buck + (0, 0, 0.012), F, 'metal', slot='Seats')


# ---------------------------------------------------------------- pedals
def pedals(ctx):
    for who, xs in (('P', -0.29), ('C', 0.29)):
        V, F = C.tube([(xs - 0.14, 2.13, FLOOR + 0.06), (xs + 0.14, 2.13, FLOOR + 0.06)], 0.016, seg=12)
        ctx.add(f'PED_{who}_tube', V, F, 'steel', slot='Controls')
        for side, dx in (('L', -0.085), ('R', 0.085)):
            x = xs + dx
            piv = np.array([x, 2.13, FLOOR + 0.06])
            hinge = np.array([x, 2.07, FLOOR + 0.155])
            Mp = Matrix.Translation(Vector(piv))
            Va, Fa = C.tube([piv - piv, hinge - piv + (0, 0.008, 0)], 0.0085, seg=10)
            Vc, Fc = C.lathe([(0, -0.02), (0.02, -0.02), (0.02, 0.02), (0, 0.02)], 14)
            Vc = Vc @ C.rot('Y', math.pi / 2).T
            V, F = C.merge((Va, Fa), (Vc, Fc))
            arm = ctx.add(f'CTL_PEDAL_{who}{side}', V, F, 'steel', slot='Controls', parent=ctx.root, local=Mp)
            sgn = 1 if side == 'L' else -1
            C.drive(arm, [dict(kind='rotate', axis=[1, 0, 0], input='rudder', unit='-1 left .. +1 right', rest_deg=0.0,
                               deg_per_unit=sgn * 11.0, min=-1, max=1,
                               note='right rudder pushes the right pedal forward (top towards the nose)')])
            ctx.moving.append(arm)
            # the pad: a ribbed plate on its hinge, leaning back towards the pilot; the toe brake tips it forward
            lean = math.radians(-24)
            R_ = C.rot('X', lean)
            Vp, Fp = C.rbox((0.078, 0.014, 0.135), 0.004, 2)
            Vp = (Vp + (0, 0, 0.0675)) @ R_.T
            parts = [(Vp, Fp)]
            for k in range(6):
                Vr, Fr = C.rbox((0.066, 0.006, 0.006), 0.0015, 1)
                Vr = (Vr + (0, -0.009, 0.015 + k * 0.021)) @ R_.T
                parts.append((Vr, Fr))
            V, F = C.merge(*parts)
            Mh = Matrix.Translation(Vector(hinge))
            pad = ctx.add(f'CTL_PEDAL_{who}{side}_toe', V, F, 'metal', slot='Controls', parent=arm, local=Mh)
            C.drive(pad, [dict(kind='rotate', axis=[1, 0, 0], input='brake_left' if side == 'L' else 'brake_right',
                               unit='0..1', rest_deg=0.0, deg_per_unit=-14.0, min=0, max=1,
                               note='toe brake: the pad top tips towards the nose about its bottom hinge')])
            ctx.moving.append(pad)
    # heel pads on the carpet
    for xs in (-0.29, 0.29):
        V, F = C.rbox((0.30, 0.26, 0.006), 0.003, 1)
        ctx.add(f'CK_heelpad_{xs:+.2f}', V + (xs, 1.86, FLOOR + 0.003), F, 'rubber')


# ---------------------------------------------------------------- yokes and sticks
def yokes(ctx, style='runner'):
    for who, x in (('L', -0.29), ('R', 0.29)):
        p0 = C.panel_pt(x, -0.055, 0)
        collar_M = plate_frame(x, -0.055, 0)
        V, F = C.lathe([(0.012, 0), (0.030, 0), (0.030, 0.004), (0.026, 0.012), (0.015, 0.016), (0.0125, 0.016)], 36, cap0=False, cap1=False)
        ctx.add(f'YK_{who}_collar', frame_world(collar_M, V), F, 'black')
        Lsh = 0.30
        Y0, Z0 = p0[1], p0[2]
        base = Vector((x, Y0, Z0))
        Mb = Matrix.Translation(base)
        V, F = C.tube([(0, 0.10, 0), (0, -Lsh, 0)], 0.0115, seg=20)
        sh = ctx.add(f'CTL_YOKE_{who}', V, F, 'chrome', slot='Controls', parent=ctx.root, local=Mb)
        C.drive(sh, [dict(kind='translate', axis=[0, 0, 1], input='pitch', unit='-1 push .. +1 pull', rest_m=0.0, m_per_unit=0.075,
                          min=-1, max=1, note='the column slides along its shaft (game +Z is towards the pilot)')])
        ctx.moving.append(sh)
        Mw = Matrix.Translation(base + Vector((0, -Lsh, 0)))
        V, F, zones, mi = yoke_wheel(style)
        wh = ctx.add(f'CTL_YOKE_{who}_wheel', V, F, zones, slot='Controls', parent=sh, local=Mw, mi=mi)
        C.drive(wh, [dict(kind='rotate', axis=[0, 0, 1], input='roll', unit='-1 left .. +1 right', rest_deg=0.0, deg_per_unit=-42.0,
                          min=-1, max=1, clockwise_deg_per_unit=42.0, note='about the shaft; right roll turns the wheel clockwise as the pilot sees it')])
        ctx.moving.append(wh)


def _catmull(P, n=8):
    P = np.asarray(P, float)
    out = []
    Q = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]])
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        for t in np.linspace(0, 1, n, endpoint=False):
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(P[-1])
    return np.array(out)


def yoke_wheel(style):
    """a ram's-horn yoke about the origin, shaft along -Y; returns V, F, zone list, material index per face"""
    zones = ['yoke', 'grip', 'red', 'chrome']
    parts = []
    Vh, Fh = C.rbox((0.105, 0.05, 0.055 if style != 'twin' else 0.065), 0.018, 3)
    parts.append((Vh + (0, -0.022, 0.0), Fh, 0))
    if style == 'twin':
        Vp, Fp = C.lathe([(0, 0), (0.022, 0), (0.022, 0.002), (0.02, 0.004), (0, 0.0045)], 32)
        Vp = Vp @ C.rot('X', math.radians(90)).T + (0, -0.047, 0.0)
        parts.append((Vp, Fp, 3))
    for s in (-1, 1):
        if style == 'twin':
            path = [(s * 0.04, -0.022, 0.0), (s * 0.105, -0.026, 0.0), (s * 0.155, -0.03, 0.012), (s * 0.180, -0.032, 0.048),
                    (s * 0.177, -0.032, 0.092), (s * 0.163, -0.028, 0.118)]
        else:
            path = [(s * 0.04, -0.022, 0.0), (s * 0.102, -0.026, -0.004), (s * 0.146, -0.03, 0.006), (s * 0.168, -0.032, 0.037),
                    (s * 0.170, -0.032, 0.076), (s * 0.163, -0.03, 0.108)]
        P = _catmull(path, 6)
        n = len(P)
        L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); t = L / L[-1]
        k0 = int(np.searchsorted(t, 0.42))
        # horn (hard) then grip (thicker, soft)
        V, F = C.tube(P[:k0 + 1], 0.012, seg=16, rfun=lambda tt: (0.012, 0.0105))
        parts.append((V, F, 0))
        V, F = C.tube(P[k0:], 0.017, seg=18, rfun=lambda tt: (0.0175 + 0.002 * math.sin(math.pi * tt), 0.0155 + 0.002 * math.sin(math.pi * tt)))
        parts.append((V, F, 1))
        if s < 0:
            # push-to-talk button on the left horn top
            top = P[-1]
            Vb, Fb = C.lathe([(0, 0), (0.0055, 0), (0.0055, 0.004), (0.004, 0.006), (0, 0.0062)], 14)
            Vb = Vb + top + (0, 0, 0.012)
            parts.append((Vb, Fb, 2))
    Vs, Fs, mi = [], [], []
    off = 0
    for V, F, m in parts:
        Vs.append(V); Fs += [tuple(i + off for i in f) for f in F]; mi += [m] * len(F); off += len(V)
    return np.vstack(Vs), Fs, zones, mi




def sticks(ctx):
    """the Bush Runner's control sticks: a gimbal at the floor (roll outer, pitch inner), a rubber boot, a bent tube and
    a moulded grip with a push-to-talk trigger and a trim hat"""
    for who, x in (('L', -0.29), ('R', 0.29)):
        piv = Vector((x, 1.56, FLOOR + 0.03))
        # boot (static): bellows round the stick base
        prof = []
        for k in range(9):
            z = k * 0.012
            r = 0.055 - k * 0.0042 + (0.004 if k % 2 else 0)
            prof.append((r, z))
        prof.append((0.0135, 0.11))
        V, F = C.lathe(prof, 28, cap0=False, cap1=False)
        ctx.add(f'STK_{who}_boot', V + tuple(piv), F, 'rubber', slot='Controls')
        V, F = C.rbox((0.15, 0.15, 0.008), 0.004, 1)
        ctx.add(f'STK_{who}_ring', V + tuple(piv) + (0, 0, -0.02), F, 'black', slot='Controls')
        Mp = Matrix.Translation(piv)
        Vg, Fg = C.lathe([(0, -0.015), (0.02, -0.015), (0.02, 0.015), (0, 0.015)], 12)
        Vg = Vg @ C.rot('X', math.pi / 2).T
        roll = ctx.add(f'CTL_STICK_{who}', Vg * (1, 1.6, 0.6), Fg, 'steel', slot='Controls', parent=ctx.root, local=Mp)
        C.drive(roll, [dict(kind='rotate', axis=[0, 0, 1], input='roll', unit='-1 left .. +1 right', rest_deg=0.0, deg_per_unit=-16.0,
                            min=-1, max=1, note='about the fore-aft axis (game Z); right roll leans the top to +X')])
        ctx.moving.append(roll)
        path = _catmull([(0, 0, 0), (0, 0, 0.14), (0, -0.01, 0.25), (0, -0.035, 0.33), (0, -0.055, 0.37)], 6)
        V1, F1 = C.tube(path, 0.0125, seg=16)
        grip = _catmull([(0, -0.053, 0.365), (0, -0.062, 0.395), (0, -0.068, 0.455), (0, -0.066, 0.48)], 6)
        rng = lambda t: (0.0205 + 0.003 * math.sin(t * 22) * (0.2 < t < 0.75), 0.0185 + 0.0025 * math.sin(t * 22) * (0.2 < t < 0.75))
        V2, F2 = C.tube(grip, 0.02, seg=20, rfun=rng)
        top = grip[-1]
        V3, F3 = C.lathe([(0, 0), (0.008, 0), (0.008, 0.005), (0.006, 0.008), (0, 0.009)], 16)
        V3 = V3 + top + (0, 0, 0.002)
        V4, F4 = C.rbox((0.008, 0.02, 0.012), 0.003, 2)
        V4 = V4 + (0, -0.046, 0.44)
        Vs, Fs, mi = [], [], []
        off = 0
        for V, F, m in ((V1, F1, 0), (V2, F2, 1), (V3, F3, 2), (V4, F4, 2)):
            Vs.append(V); Fs += [tuple(i + off for i in f) for f in F]; mi += [m] * len(F); off += len(V)
        pitch = ctx.add(f'CTL_STICK_{who}_pitch', np.vstack(Vs), Fs, ['yoke', 'grip', 'red'], mi=mi, slot='Controls', parent=roll, local=Mp)
        C.drive(pitch, [dict(kind='rotate', axis=[1, 0, 0], input='pitch', unit='-1 push .. +1 pull', rest_deg=0.0, deg_per_unit=16.0,
                             min=-1, max=1, note='pull brings the top towards the pilot')])
        ctx.moving.append(pitch)


# ---------------------------------------------------------------- engine controls
def lever_knob(kind):
    """knob shapes (plate coords, along +Z from 0): throttle (black, ridged), prop (blue, crowned), mixture (red, ribbed)"""
    if kind == 'throttle':
        V, F = knurl(0.0155, 0.028, 18, depth=0.0012, top_r=0.012)
        return V, F, 'knob'
    if kind == 'prop':
        prof = [(0, 0), (0.012, 0), (0.0145, 0.006), (0.0145, 0.016), (0.012, 0.024), (0.006, 0.027), (0, 0.027)]
        V, F = C.lathe(prof, 12)
        return V, F, 'blue'
    V, F = knurl(0.0135, 0.024, 12, depth=0.0018, top_r=0.0105)
    return V, F, 'red'


LEVER_INPUT = {'THROTTLE': ('throttle', '0 idle .. 1 full'), 'PROP': ('prop', '0 low rpm .. 1 high rpm'),
               'MIXTURE': ('mixture', '0 cut-off .. 1 full rich')}


def quadrant(ctx, Mf, levers, w=0.095, label='quadlab', name='QD'):
    """a throttle quadrant on frame Mf (plate coords; +z out of its face): a housing with a slot per lever, levers on a
    common pivot inside it. levers: [(object suffix, knob kind, x)]"""
    W = lambda V: frame_world(Mf, V)
    V, F = C.rbox((w, 0.085, 0.05), 0.012, 3)
    ctx.add(f'{name}_housing', W(V + (0, 0.0, 0.025)), F, 'panel')
    piv = (0, -0.035, -0.015)
    for suffix, kind, x in levers:
        V, F = C.rbox((0.006, 0.07, 0.004), 0.0018, 2)
        ctx.add(f'{name}_slot_{suffix}', W(V + (x, 0.0, 0.0502)), F, 'black')
        rest = math.radians(15)        # idle / low rpm / cut-off: the lever leans back towards the pilot
        Ls = 0.11
        Vs, Fs = C.tube([(0, 0, 0), (0, 0, Ls)], 0.0035, seg=10)
        Vk, Fk, zk = lever_knob(kind)
        Vk = Vk + (0, 0, Ls - 0.004)
        V, F = C.merge((Vs, Fs), (Vk, Fk))
        mi = [0] * len(Fs) + [1] * len(Fk)
        Mi = Mf @ Matrix.Translation((x, piv[1], piv[2])) @ SWAP
        o = ctx.add(f'CTL_{suffix}', plate_to_local(_lever_dir(V, rest)), F, ['chrome', zk], mi=mi, slot='Controls', parent=ctx.root,
                    local=Mi)
        base = suffix.split('_')[0]
        inp, unit = LEVER_INPUT[base]
        if suffix.endswith('_L') or suffix.endswith('_R'):
            inp += '_' + suffix[-1].lower()
        C.drive(o, [dict(kind='rotate', axis=[1, 0, 0], input=inp, unit=unit, rest_deg=0.0, deg_per_unit=-48.0, min=0, max=1,
                         note='pivot inside the quadrant; forward swings the knob up and towards the panel')])
        ctx.moving.append(o)
    if label:
        placard(ctx, label, Mf, 0, -0.050, d=0.0004, scale=min(1.0, w / 0.075))


def quadrant_panel(ctx):
    """the Sky Runner's quadrant on the lower panel: throttle, prop, mixture"""
    u, v = ctx.L['quadrant']
    quadrant(ctx, plate_frame(u, v, 0), [('THROTTLE', 'throttle', -0.025), ('PROP', 'prop', 0.0), ('MIXTURE', 'mixture', 0.025)])


def _lever_dir(V, rest):
    """a lever built along +Z (plate d) tipped up the face by (90deg - rest) from pointing at the pilot:
    rest = angle above the panel normal towards +y"""
    a = rest
    R = np.array([[1, 0, 0], [0, math.cos(a), math.sin(a)], [0, -math.sin(a), math.cos(a)]])
    return np.asarray(V) @ R.T


def flap_switch(ctx):
    # on a small housing standing out as far as the throttle quadrant's, so a 180 cm pilot reaches it (docs/CABIN.md in skyrunnerVR)
    u, v = ctx.L['flapswitch']
    OUT = 0.060
    V, F = C.rbox((0.040, 0.054, OUT + 0.004), 0.008, 3)
    ctx.add('FS_housing', frame_world(plate_frame(u, v, 0), V + (-0.001, 0.002, (OUT - 0.004) / 2)), F, 'panel')
    Mf = plate_frame(u, v, OUT)
    placard(ctx, 'flapsw', Mf, -0.004, 0.0, d=0.0003)
    W = lambda V: frame_world(Mf, V)
    V, F = C.lathe([(0, 0), (0.0065, 0), (0.0065, 0.002), (0, 0.002)], 6)
    ctx.add('FS_nut', W(V + (0.006, -0.004, 0)), F, 'metal')
    Mi = Mf @ Matrix.Translation((0.006, -0.004, 0.002)) @ SWAP
    Vs, Fs = C.tube([(0, 0, 0), (0, 0, 0.012)], 0.0022, seg=10)
    # the airfoil-shaped paddle
    Vp, Fp = C.rbox((0.014, 0.006, 0.024), 0.0028, 3)
    Vp = Vp @ C.rot('X', math.radians(90)).T + (0, 0, 0.022)
    V, F = C.merge((Vs, Fs), (Vp, Fp))
    o = ctx.add('CTL_FLAP', plate_to_local(V), F, ['chrome', 'white'], mi=[0] * len(Fs) + [1] * len(Fp), slot='Controls',
                parent=ctx.root, local=Mi)
    C.drive(o, [dict(kind='rotate', axis=[1, 0, 0], input='flap_select', unit='0 UP, 1 10°, 2 30° (web flapPos)', rest_deg=-20.0,
                     deg_per_unit=20.0, min=0, max=2, note='the paddle tips up for UP and down for 30°')])
    ctx.moving.append(o)


def trim_wheel(ctx, centre, axis_x=True, name='CTL_TRIM_wheel', radius=0.065, width=0.016, turns_per_unit=900.0):
    """a trim wheel turning about X at centre (world), with grip ridges; housing cut-out is the caller's"""
    n = 40
    prof = [(0, -width / 2), (radius - 0.004, -width / 2), (radius, -width / 2 + 0.003), (radius, width / 2 - 0.003),
            (radius - 0.004, width / 2), (0, width / 2)]
    V, F = knurl(radius, width, 40, depth=0.0025, seg_mult=1, top_r=radius - 0.004, chamfer=0.003)
    V = V - (0, 0, width / 2)
    V = V @ C.rot('Y', math.pi / 2).T
    o = ctx.add(name, V, F, 'knob', slot='Controls', parent=ctx.root, local=Matrix.Translation(Vector(centre)))
    C.drive(o, [dict(kind='rotate', axis=[1, 0, 0], input='trim', unit='physics st.trim (-0.5 DN .. +0.3 UP)', rest_deg=0.0,
                     deg_per_unit=turns_per_unit, min=-0.5, max=0.3, note='rolling the top of the wheel forward trims nose down')])
    ctx.moving.append(o)
    return o


def fuel_selector(ctx, Mf, name='CTL_FUELSEL', pl='fuelsel', inp='fuel_selector', unit='0 LEFT, 1 BOTH, 2 RIGHT, 3 OFF',
                  cw=(-90, 0, 90, 180), scale=1.0, pname=None):
    """a fuel selector: round placard and a pointer handle turning about the plate normal"""
    p = placard(ctx, pl, Mf, 0, 0, d=0.0004, scale=scale)
    if pname:
        p.name = ctx.n(pname)
    Mi = Mf @ SWAP
    pts = [(0, 0.03), (0.007, 0.022), (0.008, -0.022), (0.006, -0.028), (-0.006, -0.028), (-0.008, -0.022), (-0.007, 0.022)]
    V1, F1 = poly_extrude(pts, 0.0045, 0.0105)
    V2, F2 = C.rbox((0.012, 0.045, 0.02), 0.004, 2)
    V2 = V2 + (0, -0.002, 0.0195)
    V, F = C.merge((V1, F1), (V2, F2))
    V = V * scale
    o = ctx.add(name, plate_to_local(V), F, ['red' if ctx.ac != 'twin' else 'knob'], slot='Controls', parent=ctx.root, local=Mi)
    table = [[i, -c] for i, c in enumerate(cw)]
    C.drive(o, [dict(kind='rotate', axis=[0, 0, 1], input=inp, unit=unit, table=table, min=0, max=len(cw) - 1,
                     note='positions are detents; table gives the angle (deg, right-handed about the plate normal) per position')])
    ctx.moving.append(o)
    return o


def offpanel_gauge(ctx, gid, kind, Mf):
    return gauge(ctx, gid, kind, Mf)
