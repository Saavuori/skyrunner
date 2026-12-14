# Sky Runner environment: architectural building blocks for the village and airfield buildings. Walls are built as
# real surfaces with openings: each window or door is a hole with reveals (jambs, head, sill) and the frame, glass or
# leaf set back in the recess. Roofs are corrugated sheets in geometry (crest and valley vertices, shaded smooth) with
# fascias, barge boards, ridge capping, gutters and downpipes. Every face is built with an explicit outward normal
# (glTF materials are single-sided), so nothing relies on recalculating normals.
import bmesh, math
import numpy as np
from mathutils import Vector, Matrix, Euler


def face(bm, pts, want, mi):
    """a polygon from points, oriented so its normal points along want"""
    vs = [bm.verts.new(tuple(p)) for p in pts]
    f = bm.faces.new(vs)
    f.material_index = mi
    f.normal_update()
    if f.normal.dot(Vector(want)) < 0:
        f.normal_flip()
    return f


def quad_v(bm, vs, want, mi):
    f = bm.faces.new(vs)
    f.material_index = mi
    f.normal_update()
    if f.normal.dot(Vector(want)) < 0:
        f.normal_flip()
    return f


class Wall:
    """a straight wall face from p0 to p1 (plan points); outward normal n = (d.y, -d.x) (walls listed counter-clockwise)"""

    def __init__(self, p0, p1):
        self.p0 = Vector((p0[0], p0[1], 0.0))
        d = Vector((p1[0] - p0[0], p1[1] - p0[1], 0.0))
        self.L = d.length
        self.d = d / self.L
        self.n = Vector((self.d.y, -self.d.x, 0.0))
        self.ang = math.atan2(self.d.y, self.d.x)

    def P(self, u, z, o=0.0):
        return self.p0 + self.d * u + self.n * o + Vector((0, 0, z))

    def box(self, mb, u, z, o, su, sn, sz, mi, rx=0.0, ry=0.0):
        """a box in the wall frame: centre at (u along, z up, o outward), sizes along/out/up"""
        return mb.box((su, sn, sz), at=tuple(self.P(u, z, o)), rot=(rx, ry, self.ang), mi=mi)


def wall(mb, W, z0, z1, mi, openings=(), rev=0.12, jamb=None):
    """the outer face of wall W between z0 and z1, with openings (dicts: u, z, w, h, kind, ...)"""
    bm = mb.bm
    us = {0.0, W.L}; zs = {z0, z1}
    for op in openings:
        us |= {op['u'] - op['w'] / 2, op['u'] + op['w'] / 2}
        zs |= {op['z'], op['z'] + op['h']}
    us = sorted(us); zs = sorted(zs)
    grid = {}

    def gv(i, j):
        k = (i, j)
        if k not in grid:
            grid[k] = bm.verts.new(tuple(W.P(us[i], zs[j])))
        return grid[k]
    for i in range(len(us) - 1):
        for j in range(len(zs) - 1):
            cu = (us[i] + us[i + 1]) / 2; cz = (zs[j] + zs[j + 1]) / 2
            if any(abs(cu - op['u']) < op['w'] / 2 and op['z'] < cz < op['z'] + op['h'] for op in openings):
                continue
            quad_v(bm, [gv(i, j), gv(i + 1, j), gv(i + 1, j + 1), gv(i, j + 1)], W.n, mi)
    for op in openings:
        opening(mb, W, op, op.get('rev', rev), jamb if jamb is not None else mi)


def gable_face(mb, W, z, h, mi, u0=0.0, u1=None):
    u1 = W.L if u1 is None else u1
    face(mb.bm, [W.P(u0, z), W.P(u1, z), W.P((u0 + u1) / 2, z + h)], W.n, mi)


def opening(mb, W, op, rev, jamb_mi):
    bm = mb.bm
    u, zb, w, h = op['u'], op['z'], op['w'], op['h']
    u0, u1, zt = u - w / 2, u + w / 2, zb + h
    kind = op.get('kind', 'win')
    # reveals: jambs face into the opening, the head faces down, the sill face up
    face(bm, [W.P(u0, zb), W.P(u0, zb, -rev), W.P(u0, zt, -rev), W.P(u0, zt)], W.d, jamb_mi)
    face(bm, [W.P(u1, zb), W.P(u1, zb, -rev), W.P(u1, zt, -rev), W.P(u1, zt)], -W.d, jamb_mi)
    face(bm, [W.P(u0, zt), W.P(u1, zt), W.P(u1, zt, -rev), W.P(u0, zt, -rev)], (0, 0, -1), jamb_mi)
    if kind != 'door':
        face(bm, [W.P(u0, zb), W.P(u1, zb), W.P(u1, zb, -rev), W.P(u0, zb, -rev)], (0, 0, 1), jamb_mi)
    fr = op.get('frame', jamb_mi)
    fw = op.get('fw', 0.055)
    o_in = -rev + 0.04
    if kind in ('win', 'jal', 'louvre', 'arch'):
        back = op.get('glass') if kind != 'louvre' else op.get('dark', op.get('glass'))
        face(bm, [W.P(u0, zb, -rev), W.P(u1, zb, -rev), W.P(u1, zt, -rev), W.P(u0, zt, -rev)], W.n, back)
        # frame ring
        W.box(mb, u, zb + fw / 2, o_in, w, 0.07, fw, fr)
        W.box(mb, u, zt - fw / 2, o_in, w, 0.07, fw, fr)
        W.box(mb, u0 + fw / 2, (zb + zt) / 2, o_in, fw, 0.07, h - 2 * fw, fr)
        W.box(mb, u1 - fw / 2, (zb + zt) / 2, o_in, fw, 0.07, h - 2 * fw, fr)
        if kind == 'win':
            if w > 0.75 and op.get('mullion', True):
                W.box(mb, u, (zb + zt) / 2, o_in - 0.005, 0.045, 0.06, h - 2 * fw, fr)
            if op.get('transom'):
                W.box(mb, u, zb + h * op['transom'], o_in - 0.005, w - 2 * fw, 0.06, 0.045, fr)
            for k in range(op.get('bars', 0)):          # security bars in front of the glass
                uu = u0 + (k + 1) * w / (op['bars'] + 1)
                W.box(mb, uu, (zb + zt) / 2, -0.03, 0.016, 0.016, h - 0.02, op.get('bar_mi', fr))
            if op.get('bars', 0):
                for zz in (zb + 0.08, zt - 0.08):
                    W.box(mb, u, zz, -0.03, w - 0.02, 0.012, 0.03, op.get('bar_mi', fr))
        elif kind in ('jal', 'louvre'):
            n = max(3, int((h - 2 * fw) / 0.1))
            blade = op.get('blade', op.get('glass')) if kind == 'jal' else fr
            want = W.n * 0.6 + Vector((0, 0, 1))
            dz = 0.026 if kind == 'jal' else 0.035
            for k in range(n):
                zz = zb + fw + (k + 0.5) * (h - 2 * fw) / n
                ua, ub = u0 + fw, u1 - fw
                face(bm, [W.P(ua, zz - dz, o_in + 0.05), W.P(ub, zz - dz, o_in + 0.05), W.P(ub, zz + dz, o_in - 0.035),
                          W.P(ua, zz + dz, o_in - 0.035)], want, blade)
            if kind == 'jal' and w > 0.75:
                W.box(mb, u, (zb + zt) / 2, o_in + 0.02, 0.04, 0.05, h - 2 * fw, fr)
    elif kind == 'door':
        leaf = op.get('leaf', fr)
        face(bm, [W.P(u0, zb, -rev), W.P(u1, zb, -rev), W.P(u1, zt, -rev), W.P(u0, zt, -rev)], W.n, leaf)
        W.box(mb, u, zt - fw / 2, o_in, w, 0.08, fw, fr)
        for uu in (u0 + fw / 2, u1 - fw / 2):
            W.box(mb, uu, (zb + zt) / 2, o_in, fw, 0.08, h - fw, fr)
        leaves = op.get('leaves', 1)
        lw = (w - 2 * fw) / leaves
        for li in range(leaves):
            lu = u0 + fw + lw * (li + 0.5)
            # raised panels and a handle on each leaf
            for (zz, hh) in ((zb + 0.12 + (h - 0.3) * 0.27, (h - 0.3) * 0.5), (zb + 0.12 + (h - 0.3) * 0.78, (h - 0.3) * 0.38)):
                W.box(mb, lu, zz, -rev + 0.012, lw * 0.62, 0.02, hh * 0.9, leaf)
            hu = lu + (lw * 0.36 if li == 0 else -lw * 0.36)
            W.box(mb, hu, zb + 1.0, -rev + 0.04, 0.03, 0.05, 0.14, op.get('handle', fr))
        if leaves == 2:
            W.box(mb, u, (zb + zt) / 2, -rev + 0.015, 0.02, 0.02, h - fw, fr)
        # threshold
        W.box(mb, u, zb + 0.015, -rev / 2 + 0.02, w, rev + 0.04, 0.03, op.get('sill_mi', fr))
    # sill: projects past the face and tips the rain off
    if kind != 'door' and op.get('sill', True):
        sm = op.get('sill_mi', fr)
        W.box(mb, u, zb - 0.025, (0.07 - rev) / 2, w + 0.14, rev + 0.07, 0.05, sm, rx=-0.08)
    tr = op.get('trim')
    if tr is not None:
        tw = op.get('trim_w', 0.09)
        W.box(mb, u0 - tw / 2, (zb + zt) / 2 + tw / 2 - (0.03 if kind == 'door' else 0), 0.013, tw, 0.026, h + tw - (0 if kind != 'door' else -0.06), tr)
        W.box(mb, u1 + tw / 2, (zb + zt) / 2 + tw / 2 - (0.03 if kind == 'door' else 0), 0.013, tw, 0.026, h + tw - (0 if kind != 'door' else -0.06), tr)
        W.box(mb, u, zt + tw / 2, 0.016, w + 2 * tw, 0.032, tw, tr)
        W.box(mb, u, zt + tw + 0.015, 0.03, w + 2 * tw + 0.06, 0.06, 0.03, tr)          # drip cap
    sh = op.get('shutters')
    if sh is not None:
        for s in (-1, 1):
            W.box(mb, u + s * (w / 2 + w / 4 + 0.05), (zb + zt) / 2, 0.03, w / 2 + 0.02, 0.035, h + 0.04, sh)
            for zz in (zb + 0.12, zt - 0.12):
                W.box(mb, u + s * (w / 2 + 0.06), zz, 0.012, 0.12, 0.012, 0.025, op.get('hinge', fr))
    if op.get('hood'):        # a small sheet-metal hood over the opening
        hm = op['hood']
        W.box(mb, u, zt + 0.25, 0.28, w + 0.4, 0.62, 0.03, hm, rx=0.3)
        for s in (-1, 1):
            W.box(mb, u + s * (w / 2 + 0.15), zt + 0.12, 0.25, 0.03, 0.5, 0.03, hm, rx=0.75)


def corr_sheet(bm, o, u, v, U, Vl, mi, want, pitch=0.076, amp=0.010):
    """a corrugated sheet: origin o, across u (length U), along v (length Vl); the corrugations run along v"""
    u = Vector(u).normalized(); v = Vector(v).normalized(); o = Vector(o)
    n = u.cross(v)
    if n.dot(Vector(want)) < 0:
        n = -n
    k = max(4, int(round(U / pitch * 4)))      # four vertices per corrugation, so the smooth normals tilt
    prof = (-amp, 0.0, amp, 0.0)
    rows = []
    for vv in (0.0, Vl):
        rows.append([bm.verts.new(tuple(o + u * (U * i / k) + v * vv + n * prof[i % 4])) for i in range(k + 1)])
    fs = []
    for i in range(k):
        fs.append(quad_v(bm, [rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]], n, mi))
    return fs


def mark(bm):
    bm.verts.ensure_lookup_table()
    return len(bm.verts)


def since(bm, n0):
    bm.verts.ensure_lookup_table()
    return [bm.verts[i] for i in range(n0, len(bm.verts))]


def roof_gable(mbR, mb, W, D, z_eave, pitch_deg, I, ov=0.5, ovg=0.4, along='X', sheet='roof', soffit='soffit', fascia='fascia',
               ridge='ridge', gutter='gutter', lift=0.1, pitch=0.1, amp=0.016, gutters=True, gables_open=True, rafters=None,
               ridge_kind='cap', sides=(-1, 1), at=(0, 0)):
    """a gable roof on a W (along the ridge) x D (across) plan centred on `at`: corrugated sheets in mbR (shaded
    smooth), soffit lining, fascias, barge boards, ridge capping and gutters in mb. Returns (ridge z, eave z, eave half-depth)."""
    p = math.radians(pitch_deg); t = math.tan(p)
    nR = mark(mbR.bm); nB = mark(mb.bm)
    half = D / 2 + ov
    z_e = z_eave + lift - ov * t
    z_r = z_eave + lift + D / 2 * t
    U = W + 2 * ovg
    Lr = math.hypot(half, z_r - z_e)
    for s in sides:
        want = Vector((0, s * math.sin(p), math.cos(p)))
        o = Vector((-U / 2, s * half, z_e))
        v = Vector((0, -s * half, z_r - z_e))
        corr_sheet(mbR.bm, o, (1, 0, 0), v, U, Lr + 0.02, I[sheet], want, pitch=pitch, amp=amp)
        # lining underneath (seen from below the eaves)
        dn = -want * 0.05
        face(mb.bm, [o + dn, o + dn + Vector((U, 0, 0)), o + dn + Vector((U, 0, 0)) + v.normalized() * Lr, o + dn + v.normalized() * Lr],
             -want, I[soffit])
        # fascia board and gutter
        mb.box((U + 0.04, 0.03, 0.2), at=(0, s * (half + 0.012), z_e - 0.06), mi=I[fascia])
        if gutters:
            gz = z_e - 0.12
            mb.box((U + 0.04, 0.025, 0.12), at=(0, s * (half + 0.16), gz), mi=I[gutter])       # front lip
            mb.box((U + 0.04, 0.14, 0.02), at=(0, s * (half + 0.09), gz - 0.06), mi=I[gutter])  # bottom
            for x in (-U / 2 - 0.01, U / 2 + 0.01):
                mb.box((0.02, 0.14, 0.12), at=(x, s * (half + 0.09), gz), mi=I[gutter])
        if rafters is not None:
            for x in np.arange(-W / 2, W / 2 + 0.01, 0.9):
                L2 = ov / math.cos(p) + 0.15
                mb.box((0.06, L2, 0.12), at=(x, s * (D / 2 + ov / 2 - 0.05), z_eave + lift - ov / 2 * t - 0.1), rot=(-s * p, 0, 0), mi=I[rafters])
    # barge boards on the gable ends
    for x in (-U / 2 - 0.015, U / 2 + 0.015):
        for s in sides:
            mid = Vector((x, s * half / 2, (z_e + z_r) / 2 - 0.08))
            mb.box((0.03, Lr + 0.05, 0.22), at=tuple(mid), rot=(-s * p, 0, 0), mi=I[fascia])
    if len(sides) == 2:
        if ridge_kind == 'cap':
            mb.box((U + 0.02, 0.2, 0.2), at=(0, 0, z_r - 0.05), rot=(math.pi / 4, 0, 0), mi=I[ridge])
        elif ridge_kind == 'roll':
            mb.cyl(0.16, 0.16, U + 0.1, at=(-U / 2 - 0.05, 0, z_r - 0.02), rot=(0, math.pi / 2, 0), seg=8, mi=I[ridge])
    if along == 'Y':
        R = Matrix.Rotation(math.pi / 2, 4, 'Z')
        bmesh.ops.transform(mbR.bm, matrix=R, verts=since(mbR.bm, nR))
        bmesh.ops.transform(mb.bm, matrix=R, verts=since(mb.bm, nB))
    if at != (0, 0):
        T = Matrix.Translation((at[0], at[1], 0))
        bmesh.ops.transform(mbR.bm, matrix=T, verts=since(mbR.bm, nR))
        bmesh.ops.transform(mb.bm, matrix=T, verts=since(mb.bm, nB))
    return z_r, z_e, half


def skillion(mbR, mb, x0, x1, y0, y1, z0, z1, I, sheet='roof', soffit='soffit', fascia='fascia', gutter='gutter', pitch=0.1, amp=0.016):
    """a mono-pitch roof over x0..x1, falling from y0 (height z0) to y1 (height z1): sheets in mbR, trim in mb"""
    o = Vector((x0, y1, z1)); v = Vector((0, y0 - y1, z0 - z1)); Lr = v.length
    s = 1 if y1 > y0 else -1
    ang = math.atan2(z0 - z1, abs(y0 - y1))
    want = Vector((0, s * math.sin(ang), math.cos(ang)))
    corr_sheet(mbR.bm, o, (1, 0, 0), v, x1 - x0, Lr, I[sheet], want, pitch=pitch, amp=amp)
    dn = -want * 0.05
    face(mb.bm, [o + dn, o + dn + Vector((x1 - x0, 0, 0)), o + dn + Vector((x1 - x0, 0, 0)) + v, o + dn + v], -want, I[soffit])
    xm = (x0 + x1) / 2
    mb.box((x1 - x0 + 0.04, 0.03, 0.18), at=(xm, y1 + s * 0.015, z1 - 0.06), mi=I[fascia])
    if gutter:
        mb.box((x1 - x0 + 0.04, 0.025, 0.11), at=(xm, y1 + s * 0.16, z1 - 0.12), mi=I[gutter])
        mb.box((x1 - x0 + 0.04, 0.14, 0.02), at=(xm, y1 + s * 0.09, z1 - 0.17), mi=I[gutter])
    for x in (x0 - 0.015, x1 + 0.015):
        mb.box((0.03, Lr, 0.18), at=(x, (y0 + y1) / 2, (z0 + z1) / 2 - 0.07), rot=(-s * ang, 0, 0), mi=I[fascia])


def downpipe(mb, pts, mi, r=0.045):
    """a downpipe along pts (top to bottom), with brackets and a kicked-out shoe at the bottom"""
    pts = [Vector(p) for p in pts]
    mb.tube([tuple(p) for p in pts], [r] * len(pts), seg=6, mi=mi, caps=True)


def tank(mb, at, r, h, mi, stand_mi, stand_h=0.5, ring=0.14, seg=22):
    """a corrugated rain-water tank on a stand: horizontal corrugations, a domed lid with an inlet and an overflow"""
    x, y, z0 = at
    mb.cyl(r + 0.12, r + 0.12, stand_h, at=(x, y, z0), seg=10, mi=stand_mi)
    # the corrugations are in the material (a vertical corrugate pattern), the shell is a plain cylinder
    mb.cyl(r, r, h, at=(x, y, z0 + stand_h), seg=seg, mi=mi, caps=False)
    for zz in (0.02, h - 0.02):
        mb.cyl(r + 0.012, r + 0.012, 0.04, at=(x, y, z0 + stand_h + zz - 0.02), seg=seg, mi=mi, caps=False)
    zt = z0 + stand_h + h
    mb.cyl(r, r * 0.25, 0.22, at=(x, y, zt), seg=seg, mi=mi)
    mb.cyl(0.18, 0.18, 0.1, at=(x + r * 0.35, y, zt + 0.08), seg=8, mi=stand_mi)
    mb.cyl(0.03, 0.03, 0.25, at=(x + r + 0.08, y, z0 + stand_h + 0.15), rot=(0, 0, 0), seg=6, mi=stand_mi)
    mb.box((0.1, 0.05, 0.05), at=(x + r + 0.05, y, z0 + stand_h + 0.2), mi=stand_mi)
    return zt


def ac_unit(mb, W, u, z, I, body='ac', dark='dark', bracket='bracket'):
    """a split-system outdoor unit on wall brackets: casing, round fan grille, pipes into the wall"""
    W.box(mb, u, z, 0.2, 0.82, 0.3, 0.56, I[body])
    c = W.P(u - 0.1, z, 0.351)
    rot = (math.pi / 2, 0, W.ang)
    mb.cyl(0.21, 0.21, 0.012, at=tuple(c - W.n * 0.006), rot=rot, seg=14, mi=I[dark])
    mb.cyl(0.05, 0.05, 0.02, at=tuple(c), rot=rot, seg=8, mi=I[body])
    W.box(mb, u + 0.3, z - 0.02, 0.352, 0.14, 0.006, 0.42, I[dark])
    for uu in (u - 0.3, u + 0.3):
        W.box(mb, uu, z - 0.3, 0.22, 0.04, 0.42, 0.04, I[bracket])
        W.box(mb, uu, z - 0.42, 0.02, 0.04, 0.04, 0.24, I[bracket])
    p0 = W.P(u + 0.44, z - 0.1, 0.12); p1 = W.P(u + 0.55, z - 0.1, 0.06); p2 = W.P(u + 0.55, z + 0.5, 0.03)
    mb.tube([tuple(p0), tuple(p1), tuple(p2)], [0.03] * 3, seg=6, mi=I[dark])


def steps(mb, W, u, n, rise, run, width, mi, o0=0.0, z0=0.0):
    """n steps in front of wall W at u, climbing toward the wall from the ground (top step at z0 + n * rise)"""
    for k in range(n):
        depth = run * (n - k)
        W.box(mb, u, z0 + rise * (k + 0.5), o0 + depth / 2, width, depth, rise, mi)


def railing(mb, a, b, z0, h, mi, post_mi=None, spacing=0.14, bal=0.035, top=0.09, posts=()):
    """a straight railing from a to b (plan points) at deck height z0: top rail, bottom rail, square balusters"""
    a = Vector((a[0], a[1], 0)); b = Vector((b[0], b[1], 0))
    d = b - a; L = d.length; ang = math.atan2(d.y, d.x)
    mid = (a + b) / 2
    mb.box((L, top, 0.045), at=(mid.x, mid.y, z0 + h), rot=(0, 0, ang), mi=mi)
    mb.box((L, 0.06, 0.05), at=(mid.x, mid.y, z0 + 0.1), rot=(0, 0, ang), mi=mi)
    n = max(1, int(L / spacing))
    for k in range(1, n):
        p = a + d * (k / n)
        mb.box((bal, bal, h - 0.12), at=(p.x, p.y, z0 + 0.1 + (h - 0.12) / 2), rot=(0, 0, ang), mi=mi)


def corner_boards(mb, pts, z0, z1, mi, w=0.11):
    for x, y in pts:
        mb.box((w, w, z1 - z0), at=(x, y, (z0 + z1) / 2), mi=mi)
