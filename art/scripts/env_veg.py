# Sky Runner environment: vegetation (palms, broadleaf trees, shrubs, grass and fern clumps, mangrove).
# Every plant is a root empty <name> with two children, <name>_LOD0 and <name>_LOD1 (LOD1 starts hidden:
# extras.default_hidden = 1), sharing one set of materials. Foliage cards use the atlases from env_foliage.py
# (alpha MASK, double-sided) with a per-vertex 'tint' colour for variation; normals on the cards point away from
# the crown centre so the crown shades as one volume.
import bpy, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion
import env_common as C

CAT = 'vegetation'


def mats():
    M = {}
    M['frond'] = C.texset('veg.Frond', 'palm_frond', alpha_clip=True, double=True, tint=True)
    M['leaf'] = C.texset('veg.Leaf', 'leaf_clusters', alpha_clip=True, double=True, tint=True)
    M['grass'] = C.texset('veg.GrassFern', 'grass_fern', alpha_clip=True, double=True, tint=True)
    M['palmbark'] = C.texset('veg.PalmBark', 'palm_bark', tint=True)
    M['bark'] = C.texset('veg.Bark', 'tree_bark', tint=True)
    M['nut'] = C.flat('veg.Coconut', (0.16, 0.12, 0.05), rough=0.55)
    return M


class Geo:
    """accumulates vertices/faces/uvs/tints/normals/material index for one mesh"""

    def __init__(self):
        self.V = []; self.F = []; self.UV = []; self.T = []; self.N = []; self.MI = []

    def add(self, V, F, UVc, T, N, mi):
        o = len(self.V)
        self.V += [tuple(v) for v in V]; self.T += [tuple(t) for t in T]; self.N += [tuple(n) for n in N]
        for f, uvs in zip(F, UVc):
            self.F.append(tuple(i + o for i in f)); self.UV += [tuple(u) for u in uvs]; self.MI.append(mi)

    def obj(self, name, c, parent, mlist):
        o = C.mesh_obj(name, self.V, self.F, c, parent=parent, uv=self.UV, mats=mlist, mi=self.MI, smooth=True,
                       tint=np.array(self.T), normals=np.array(self.N))
        return o

    def tris(self):
        return sum(len(f) - 2 for f in self.F)


def tube(G, pts, radii, seg, mi, tint, uscale=1.25, vscale=1.6, cap=False):
    """bark tube along pts; UV u around (repeats `uscale` times), v = length / vscale"""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    V = []; Nn = []
    side_prev = None
    L = 0.0
    vs = [0.0]
    for i in range(1, n):
        L += (pts[i] - pts[i - 1]).length; vs.append(L / vscale)
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        if side_prev is None:
            ref = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
            side = t.cross(ref).normalized()
        else:
            side = (side_prev - t * side_prev.dot(t)).normalized()
        side_prev = side
        up = t.cross(side)
        r = radii[i]
        for k in range(seg + 1):
            a = 2 * math.pi * k / seg
            d = side * math.cos(a) + up * math.sin(a)
            V.append(p + d * r); Nn.append(d)
    F = []; UV = []
    for i in range(n - 1):
        for k in range(seg):
            a = i * (seg + 1) + k
            F.append((a, a + 1, a + seg + 2, a + seg + 1))
            u0 = k / seg * uscale; u1 = (k + 1) / seg * uscale
            UV.append(((u0, vs[i]), (u1, vs[i]), (u1, vs[i + 1]), (u0, vs[i + 1])))
    G.add(V, F, UV, [tint] * len(V), Nn, mi)


def card(G, centre, right, up, w, h, cell, mi, tint, nrm, base_at_bottom=True):
    """a quad: bottom edge centred on `centre` (or centred), spanning w along right and h along up; UV cell (u0,v0,u1,v1)"""
    c = Vector(centre); r = Vector(right).normalized() * (w / 2); u = Vector(up).normalized() * h
    if base_at_bottom:
        V = [c - r, c + r, c + r + u, c - r + u]
    else:
        V = [c - r - u / 2, c + r - u / 2, c + r + u / 2, c - r + u / 2]
    u0, v0, u1, v1 = cell
    G.add(V, [(0, 1, 2, 3)], [((u0, v0), (u1, v0), (u1, v1), (u0, v1))], [tint] * 4, list(nrm) if len(nrm) == 4 else list(nrm) * 4, mi)


# ---------------------------------------------------------------- coconut palm
def palm_trunk_curve(H, lean_deg, curve, r, steps):
    """points of a leaning, curving trunk (lean toward +X), with base swelling"""
    pts = []; radii = []
    ang0 = math.radians(lean_deg)
    x = 0.0; z = 0.0
    ds = H / steps
    for i in range(steps + 1):
        s = i / steps
        a = ang0 * (1 - curve * s) + math.radians(curve * 10) * s * s   # leaning more at the base, straightening up
        pts.append((x, 0.0, z))
        rad = r * (1 + 0.55 * max(0, 1 - s * 7) ** 2) * (1 - 0.25 * s)
        radii.append(rad)
        x += math.sin(a) * ds; z += math.cos(a) * ds
    return pts, radii


def frond_strip(G, top, azim, elev, L, kind_col, tint, seg, lod, rng, mi, hw_k=0.16, crown_c=None, fold=0.45, twist=0.6, emit=True):
    """one frond: a V-folded strip along a drooping rachis; returns its rows (rachis point, leaflet direction,
    half-width, normal), from which the LOD1 builds its flat card (frond_card)"""
    rows = []
    pts = []
    p = Vector(top)
    hdir = Vector((math.cos(azim), math.sin(azim), 0))
    side_h = Vector((-math.sin(azim), math.cos(azim), 0))
    droop = 1.1 + 0.9 * rng.random()
    for i in range(seg + 1):
        s = i / seg
        a = elev - droop * s * s * (1.0 if elev > -0.3 else 0.6)
        pts.append((p.copy(), a))
        d = hdir * math.cos(a) + Vector((0, 0, 1)) * math.sin(a)
        p = p + d * (L / seg)
    V = []; Nn = []; UV = []; F = []
    u0 = kind_col / 4; u1 = (kind_col + 1) / 4; um = (u0 + u1) / 2
    hw_max = L * hw_k
    cc = Vector(crown_c) if crown_c is not None else Vector(top)
    for i, (q, a) in enumerate(pts):
        s = i / seg
        t = hdir * math.cos(a) + Vector((0, 0, 1)) * math.sin(a)
        up = t.cross(side_h).normalized() * -1
        if up.z < 0:
            up = -up
        # twist: the leaflet plane rolls toward vertical on drooping fronds
        tw = twist * s * (0.5 + 0.5 * rng.random())
        side = (side_h * math.cos(tw) + up * math.sin(tw)).normalized()
        up2 = t.cross(side).normalized()
        if up2.z < 0:
            up2 = -up2
        hw = hw_max  # the texture holds the leaflet outline; the card keeps full width
        f = fold if not lod else fold * 0.6
        lp = q - side * hw * math.cos(f) + up2 * hw * math.sin(f)
        rp = q + side * hw * math.cos(f) + up2 * hw * math.sin(f)
        V += [lp, q, rp]
        nrm = ((q - cc).normalized() * 0.6 + Vector((0, 0, 1)) * 0.8).normalized()
        Nn += [nrm, nrm, nrm]
        rows.append((q.copy(), side.copy(), hw, nrm))
    if not emit:
        return rows
    for i in range(seg):
        a = i * 3
        v0 = i / seg; v1 = (i + 1) / seg
        F.append((a, a + 1, a + 4, a + 3)); UV.append(((u0, v0), (um, v0), (um, v1), (u0, v1)))
        F.append((a + 1, a + 2, a + 5, a + 4)); UV.append(((um, v0), (u1, v0), (u1, v1), (um, v1)))
    G.add(V, F, UV, [tint] * len(V), Nn, mi)
    return rows


def frond_card(G, rows, pick, kind_col, tint, mi, widen=1.0):
    """the LOD1 frond: one flat strip through the LOD0 frond's rachis points `pick` (indices into its rows), as wide
    as the LOD0 frond's leaflets reach (the V fold opened flat), mapped to the same texture rows, so the frond keeps
    its place, length, droop and cover with 2 triangles per segment"""
    u0 = kind_col / 4; u1 = (kind_col + 1) / 4
    n = len(rows) - 1
    V = []; Nn = []; UV = []; F = []
    for j, i in enumerate(pick):
        q, side, hw, nrm = rows[i]
        V += [q - side * hw * widen, q + side * hw * widen]
        Nn += [nrm, nrm]
    for j in range(len(pick) - 1):
        a = 2 * j
        v0 = pick[j] / n; v1 = pick[j + 1] / n
        F.append((a, a + 1, a + 3, a + 2)); UV.append(((u0, v0), (u1, v0), (u1, v1), (u0, v1)))
    G.add(V, F, UV, [tint] * len(V), Nn, mi)


PALM_LOD1_WIDEN = 1.08     # the LOD1 frond cards open the V fold flat and a little wider: 0.88-1.09 of LOD0's cover
PALMS = {
    'palm_a': dict(H=8.5, lean=9, curve=0.4, r=0.17, fronds=22, L=4.0, dead=2, nuts=9, seed=1),
    'palm_b': dict(H=11.5, lean=24, curve=0.75, r=0.18, fronds=26, L=4.6, dead=3, nuts=12, seed=2),
    'palm_c': dict(H=14.5, lean=6, curve=0.2, r=0.19, fronds=24, L=4.8, dead=4, nuts=10, seed=3),
    'palm_d': dict(H=17.5, lean=14, curve=-0.4, r=0.17, fronds=20, L=4.4, dead=2, nuts=6, seed=4),
}


def build_palm(name, M):
    P = PALMS[name]
    rng = np.random.default_rng(P['seed'])
    c, root = C.asset(name, CAT)
    out = {}
    for lod in (0, 1):
        G = Geo()
        steps = 16 if lod == 0 else 5
        pts, radii = palm_trunk_curve(P['H'], P['lean'], P['curve'], P['r'], steps)
        trunk_t = (1.0, 0.97, 0.94)
        tube(G, pts, radii, 9 if lod == 0 else 4, 0, trunk_t, uscale=round(2 * math.pi * P['r'] / 0.8 * 1.2) or 1)
        top = Vector(pts[-1])
        # crown shaft: the frond bases (boots), a short fat cone
        cs_pts = [top - Vector((0, 0, 0.25)), top + Vector((0, 0, 0.35)), top + Vector((0, 0, 0.75))]
        tube(G, cs_pts, [radii[-1] * 1.3, radii[-1] * 1.45, radii[-1] * 0.5], 9 if lod == 0 else 4, 0, (0.95, 0.85, 0.7))
        crown = top + Vector((0, 0, 0.6))
        # the fronds: LOD0 builds every frond (and keeps its rows); LOD1 lays one flat card through each of the same
        # fronds (all of them: halving the fronds halved the crown's cover), 3 segments for the live fronds, 2 for the
        # dead ones hanging against the trunk
        if lod == 0:
            frows = []
            golden = math.pi * (3 - math.sqrt(5))
            rng2 = np.random.default_rng(P['seed'] + 10)
            for k in range(P['fronds']):
                azim = k * golden + rng2.normal(0, 0.12)
                age = k / P['fronds']            # 0 young (up), 1 old (down)
                elev = math.radians(65 - 95 * age + rng2.normal(0, 8))
                Lk = P['L'] * (0.75 + 0.35 * math.sin(math.pi * min(1, 0.2 + age)) + rng2.normal(0, 0.05))
                col = 2 if age < 0.15 else (0 if rng2.random() < 0.5 else 1)
                g = 0.66 + 0.16 * rng2.random()
                tint = (g * (0.95 + 0.12 * age), g * (1.0 - 0.05 * age), g * (0.85 - 0.1 * age))
                rows = frond_strip(G, crown + Vector((0, 0, -0.15 * age)), azim, elev, Lk, col, tint, 8, lod, rng2, 1,
                                   crown_c=crown - Vector((0, 0, 1.2)))
                frows.append((rows, col, tint, (0, 3, 6, 8)))
            # dead fronds hanging against the trunk
            for k in range(P['dead']):
                azim = rng2.random() * 2 * math.pi
                rows = frond_strip(G, crown - Vector((0, 0, 0.35)), azim, math.radians(-65 - 15 * rng2.random()), P['L'] * 0.8, 3,
                                   (0.95, 0.9, 0.85), 5, lod, rng2, 1, crown_c=crown, fold=0.25, twist=1.2)
                frows.append((rows, 3, (0.95, 0.9, 0.85), (0, 3, 5)))
        else:
            for rows, col, tint, pick in frows:
                frond_card(G, rows, pick, col, tint, 1, widen=PALM_LOD1_WIDEN)
        # coconuts: a cluster under the crown
        if lod == 0:
            nb = C.MB()
            for k in range(P['nuts']):
                a = rng2.random() * 2 * math.pi; rr = radii[-1] * 1.5 + 0.08 * rng2.random()
                p = top + Vector((math.cos(a) * rr, math.sin(a) * rr, -0.15 - 0.25 * rng2.random()))
                vs = nb.sphere(0.13, at=p, seg=7, rings=5, scale=(1, 1, 1.15))
            bm = nb.finish()
            V = [v.co.copy() for v in bm.verts]; F = [[v.index for v in f.verts] for f in bm.faces]
            Nn = [v.normal.copy() for v in bm.verts]
            bm.free()
            G.add(V, F, [[(0.5, 0.5)] * len(f) for f in F], [(1, 1, 1)] * len(V), Nn, 2)
        o = G.obj(f'{name}.{name}_LOD{lod}', c, root, [M['palmbark'], M['frond'], M['nut']])
        if lod == 1:
            o['default_hidden'] = 1
            o.hide_set(True); o.hide_render = True
        out[f'LOD{lod}'] = G.tris()
    root['kind'] = 'palm'; root['height_m'] = round(P['H'] + 1.5, 1)
    return out


# ---------------------------------------------------------------- broadleaf trees
TREES = {
    # cell: atlas quarter (0 rain, 1 broad, 2 flower, 3 small)
    'tree_rainforest': dict(H=17.0, r=0.42, crown_r=7.5, crown_h=6.0, branches=7, cards=950, card=(2.2, 3.0), cell=0, buttress=True, seed=11, l1=(95, 2.35, 0.88),
                            tint=(0.95, 1.0, 0.95)),
    'tree_broadleaf': dict(H=9.5, r=0.28, crown_r=4.6, crown_h=5.5, branches=6, cards=850, card=(1.6, 2.2), cell=1, buttress=False, seed=12, l1=(85, 2.15, 0.86),
                           tint=(1.0, 1.0, 1.0)),
    'tree_flowering': dict(H=8.0, r=0.26, crown_r=5.5, crown_h=3.6, branches=7, cards=800, card=(1.5, 2.0), cell=2, buttress=False, seed=13, l1=(95, 2.25, 0.88),
                           tint=(1.0, 1.0, 1.0)),
}


def cell_uv(i):
    x, y = i % 2, i // 2
    return (x * 0.5 + 0.004, 1 - (y + 1) * 0.5 + 0.004, x * 0.5 + 0.496, 1 - y * 0.5 - 0.004)


def branch_pts(p0, d, L, n, droop, rng):
    pts = [Vector(p0)]
    d = Vector(d).normalized()
    for i in range(n):
        d = (d + Vector((rng.normal(0, 0.12), rng.normal(0, 0.12), -droop / n))).normalized()
        pts.append(pts[-1] + d * L / n)
    return pts


def build_tree(name, M, P=None, cat=CAT):
    P = P or TREES[name]
    rng = np.random.default_rng(P['seed'])
    c, root = C.asset(name, cat)
    # skeleton (shared by both LODs): trunk, then branches from the top third, then twigs
    H = P['H']; crown_base = H - P['crown_h']
    trunk = [Vector((0, 0, 0)), Vector((0.1, 0.05, crown_base * 0.5)), Vector((0.2, -0.05, crown_base)), Vector((0.15, 0, crown_base + P['crown_h'] * 0.35))]
    br = []
    for k in range(P['branches']):
        az = k / P['branches'] * 2 * math.pi + rng.normal(0, 0.3)
        el = math.radians(35 + 25 * rng.random())
        start = trunk[2].lerp(trunk[3], rng.random())
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        L = P['crown_r'] * (0.8 + 0.3 * rng.random())
        pts = branch_pts(start, d, L, 4, 0.25, rng)
        br.append(pts)
    twigs = []
    for b in br:
        for k in range(3):
            s = 1 + rng.integers(0, len(b) - 1)
            d = (b[s] - b[s - 1]).normalized() + Vector((rng.normal(0, 0.6), rng.normal(0, 0.6), 0.3 + 0.3 * rng.random()))
            twigs.append(branch_pts(b[s], d, P['crown_r'] * 0.45, 3, 0.1, rng))
    out = {}
    crown_c = Vector((0.15, 0, crown_base + P['crown_h'] * 0.45))
    for lod in (0, 1):
        G = Geo()
        seg = 10 if lod == 0 else 5
        if lod == 0 and P['buttress']:
            # buttress roots: thin flared fins at the base
            for k in range(5):
                a = k / 5 * 2 * math.pi + 0.3
                d = Vector((math.cos(a), math.sin(a), 0))
                fin = [d * 0.2 + Vector((0, 0, 2.4)), d * 0.9 + Vector((0, 0, 0.8)), d * 1.7 + Vector((0, 0, -0.05))]
                tube(G, fin, [0.12, 0.14, 0.08], 4, 0, (1, 1, 1))
        tube(G, trunk, [P['r'] * (1.35 if P['buttress'] else 1.1), P['r'], P['r'] * 0.85, P['r'] * 0.6], seg, 0, (1, 1, 1),
             uscale=max(1, round(2 * math.pi * P['r'])), vscale=1.0)
        for b in br:
            n = len(b)
            tube(G, b, [P['r'] * 0.5 * (1 - i / n * 0.7) for i in range(n)], 6 if lod == 0 else 3, 0, (1, 1, 1), uscale=1, vscale=1.0)
        if lod == 0:
            for t in twigs:
                tube(G, t, [P['r'] * 0.18 * (1 - i / 4 * 0.6) for i in range(len(t))], 4, 0, (1, 1, 1), uscale=1, vscale=1.0)
        # foliage cards: clustered around branch and twig ends, filling an ellipsoid crown
        ends = [b[-1] for b in br] + [b[-2] for b in br] + [t[-1] for t in twigs] + [t[-2] for t in twigs]
        # LOD1: fewer, larger cards, pulled in toward the crown centre so the crown keeps LOD0's outline and cover
        # (l1 = (cards, card scale, pull); measured with env_cover.compare)
        # (l1 = (cards, card scale, pull, lay): lay > 0 tips the LOD1 cards toward the crown's surface, so the larger
        # cards also cover the crown seen from above instead of standing edge-on to it)
        n1, k1, pull, lay = (tuple(P.get('l1', (85, 2.1, 1.0))) + (0.0,))[:4]
        ncard = P['cards'] if lod == 0 else n1
        w0, h0 = P['card']
        if lod == 1:
            w0, h0 = w0 * k1, h0 * k1
        rngc = np.random.default_rng(P['seed'] + 100)
        cell = cell_uv(P['cell'])
        for k in range(ncard):
            e = ends[rngc.integers(0, len(ends))]
            if lod == 1:
                e = ends[k % len(ends)]      # every branch end gets its share, so no side of the crown goes bare
            off = Vector(rngc.normal(0, 1, 3)); off.z *= 0.6
            if 'shade' in P and off.length > 1.9:      # (no clump of leaves by itself in the air)
                off *= 1.9 / off.length
            p = e + off * P['crown_r'] * 0.22
            if lod == 1:
                p = crown_c + (p - crown_c) * pull
            # outward direction from the crown centre, used as the card's 'up' (stem toward the inside)
            out_d = (p - crown_c); out_d.z *= 1.4
            out_d = out_d.normalized()
            up = (out_d + Vector(rngc.normal(0, 0.5, 3))).normalized()
            right = up.cross(Vector(rngc.normal(0, 1, 3))).normalized()
            if lod == 1 and lay > 0:
                tan = (up - out_d * up.dot(out_d))
                tan = tan.normalized() if tan.length > 1e-4 else out_d.orthogonal().normalized()
                up = (tan * lay + out_d * (1 - lay)).normalized()
                right = up.cross(out_d).normalized()
            s = 0.8 + 0.4 * rngc.random()
            g = 0.85 + 0.25 * rngc.random()
            tint = tuple(np.array(P['tint']) * g * np.array([1 + 0.06 * rngc.normal(), 1, 1 - 0.06 * rngc.random()]))
            # normals: outward from the crown, blended with up, so the crown shades as a volume
            nrm = (out_d + Vector((0, 0, 0.6))).normalized()
            card(G, p - up * h0 * s * 0.35, right, up, w0 * s, h0 * s, cell, 1, tint, [nrm])
            if 'shade' in P:      # (env_trees.py: per corner, by the clump the card is in and the crown)
                P['shade'](G, e, crown_c, P)
        o = G.obj(f'{name}.{name}_LOD{lod}', c, root, [M['bark'], M[P.get('leaf', 'leaf')]])
        if lod == 1:
            o['default_hidden'] = 1
            o.hide_set(True); o.hide_render = True
        out[f'LOD{lod}'] = G.tris()
    root['kind'] = 'tree'; root['height_m'] = H
    return out


# ---------------------------------------------------------------- shrubs, grass, fern, mangrove
SHRUBS = {
    'shrub_round': dict(H=2.2, r=0.06, crown_r=1.3, crown_h=1.9, branches=6, cards=260, card=(0.8, 1.0), cell=3, buttress=False, seed=21, l1=(85, 1.6, 0.78),
                        tint=(1.0, 1.0, 1.0)),
    'shrub_flowering': dict(H=1.8, r=0.05, crown_r=1.1, crown_h=1.6, branches=5, cards=220, card=(0.7, 0.9), cell=2, buttress=False, seed=22, l1=(85, 1.6, 0.78),
                            tint=(1.0, 1.0, 1.0)),
}


def build_clump(name, M, kind):
    """grass (cell 0 of grass_fern) or fern (cell 1): crossed / radial cards"""
    c, root = C.asset(name, CAT)
    rng = np.random.default_rng(31 if kind == 'grass' else 32)
    out = {}
    for lod in (0, 1):
        G = Geo()
        cell = (0.002, 0.0, 0.498, 0.998) if kind == 'grass' else (0.502, 0.0, 0.998, 0.998)
        n = (5 if kind == 'grass' else 6) if lod == 0 else 2
        for k in range(n):
            a = k / n * math.pi + rng.normal(0, 0.1)
            right = Vector((math.cos(a), math.sin(a), 0))
            tilt = Vector((rng.normal(0, 0.08), rng.normal(0, 0.08), 1)).normalized()
            w = (1.0 if kind == 'grass' else 1.3) * (0.85 + 0.3 * rng.random())
            h = (0.9 if kind == 'grass' else 1.1) * (0.85 + 0.3 * rng.random())
            g = 0.85 + 0.3 * rng.random()
            card(G, Vector((rng.normal(0, 0.08), rng.normal(0, 0.08), -0.02)), right, tilt, w, h, cell, 0, (g, g, g * 0.95), [Vector((0, 0, 1))])
        o = G.obj(f'{name}.{name}_LOD{lod}', c, root, [M['grass']])
        if lod == 1:
            o['default_hidden'] = 1
            o.hide_set(True); o.hide_render = True
        out[f'LOD{lod}'] = G.tris()
    root['kind'] = kind
    return out


def build_mangrove(name, M):
    c, root = C.asset(name, CAT)
    rng = np.random.default_rng(41)
    out = {}
    stems = []
    for k in range(3):
        base = Vector((rng.normal(0, 0.6), rng.normal(0, 0.6), 1.1))
        stems.append([base, base + Vector((rng.normal(0, 0.3), rng.normal(0, 0.3), 1.6)), base + Vector((rng.normal(0, 0.6), rng.normal(0, 0.6), 3.0))])
    roots = []
    for s in stems:
        for k in range(7):
            a = rng.random() * 2 * math.pi; rr = 1.2 + 1.2 * rng.random()
            p0 = s[0] + Vector((0, 0, 0.3 + rng.random() * 0.8))
            mid = s[0] * 0.5 + Vector((math.cos(a) * rr * 0.55, math.sin(a) * rr * 0.55, 1.0 + 0.6 * rng.random()))
            end = Vector((s[0].x + math.cos(a) * rr, s[0].y + math.sin(a) * rr, -0.4))
            roots.append([p0, mid, mid.lerp(end, 0.6) + Vector((0, 0, 0.2)), end])
    P = dict(crown_r=2.6, card=(1.2, 1.4))
    crown_c = Vector((0, 0, 4.0))
    for lod in (0, 1):
        G = Geo()
        for s in stems:
            tube(G, s, [0.11, 0.09, 0.06], 7 if lod == 0 else 4, 0, (0.85, 0.82, 0.8), uscale=1, vscale=1.0)
        for r_ in (roots if lod == 0 else roots[::3]):
            tube(G, r_, [0.045, 0.05, 0.045, 0.04], 5 if lod == 0 else 3, 0, (0.75, 0.72, 0.7), uscale=1, vscale=1.0)
        ncard = 380 if lod == 0 else 60
        cell = cell_uv(3)
        rngc = np.random.default_rng(42)
        for k in range(ncard):
            s = stems[rngc.integers(0, 3)]
            p = s[-1] + Vector((rngc.normal(0, 1.1), rngc.normal(0, 1.1), rngc.normal(0.2, 0.5)))
            out_d = (p - crown_c); out_d.z *= 1.5; out_d = out_d.normalized()
            up = (out_d + Vector(rngc.normal(0, 0.5, 3))).normalized()
            right = up.cross(Vector(rngc.normal(0, 1, 3))).normalized()
            sc = (0.8 + 0.4 * rngc.random()) * (1 if lod == 0 else 1.9)
            g = 0.85 + 0.2 * rngc.random()
            card(G, p - up * 0.4 * sc, right, up, P['card'][0] * sc, P['card'][1] * sc, cell, 1, (g * 0.95, g, g * 0.9),
                 [(out_d + Vector((0, 0, 0.6))).normalized()])
        o = G.obj(f'{name}.{name}_LOD{lod}', c, root, [M['bark'], M['leaf']])
        if lod == 1:
            o['default_hidden'] = 1
            o.hide_set(True); o.hide_render = True
        out[f'LOD{lod}'] = G.tris()
    root['kind'] = 'mangrove'
    return out


def build_all():
    M = mats()
    log = {}
    for nm in PALMS:
        log[nm] = build_palm(nm, M)
    for nm in TREES:
        log[nm] = build_tree(nm, M)
    for nm, P in SHRUBS.items():
        log[nm] = build_tree(nm, M, P)
    log['grass_clump'] = build_clump('grass_clump', M, 'grass')
    log['fern_clump'] = build_clump('fern_clump', M, 'fern')
    log['mangrove'] = build_mangrove('mangrove', M)
    return log


NAMES = list(PALMS) + list(TREES) + list(SHRUBS) + ['grass_clump', 'fern_clump', 'mangrove']


def ship_all():
    out = {}
    for nm in NAMES:
        out[nm] = C.ship(nm, 'vegetation', quality=88, tint=True)
    return out
