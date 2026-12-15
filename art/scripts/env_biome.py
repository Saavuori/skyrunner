# Sky Runner environment: the generated world's plants and rocks by biome (world step 5a-4), in the collection
# 'biome' of art/blender/environment.blend, shipped to assets/env/biome/.
#   temperate: tree_oak (broad crown on a stout trunk), tree_pine (Scots pine: tall bare trunk, orange upper bark,
#              tufted crown), shrub_hedge (a dense hedgerow shrub)
#   boreal:    tree_spruce (narrow cone of drooping whorls), tree_birch (slender white trunk, loose bright crown)
#   arid:      tree_acacia (umbrella thorn: a flat crown on spreading leaders), cactus_saguaro (ribbed column with
#              arms), shrub_dry (a low twiggy scrub), rock_sandstone (layered red-buff sandstone)
# The tropical family reuses the islands' palms, rainforest and broadleaf trees and shrubs.
# Each plant is built like env_veg's: a root empty <name> with <name>_LOD0 and <name>_LOD1 (hidden), bark tubes and
# alpha-cut foliage cards with a per-vertex tint. The oak and the hedge use the islands' atlases (veg.Leaf, veg.Bark);
# the rest use leaf_biome (2 x 2: spruce spray, pine tufts, birch leaves, dry leaflets) and bark_biome (four columns:
# birch, pine, acacia, cactus skin), made by env_foliage.py (biomeleaves, biomebark). The rock is env_rocks' high-poly
# carve with a sandstone material, baked onto its LOD0.
# Run inside Blender (art/blender/environment.blend):
#   import env_biome as B; B.build_all(); B.ship_all(); C.save()
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_veg as V

CAT = 'biome'
PLANTS = ['tree_oak', 'tree_pine', 'shrub_hedge', 'tree_spruce', 'tree_birch', 'tree_acacia', 'cactus_saguaro', 'shrub_dry']
ROCKS = ['rock_sandstone']
NAMES = PLANTS + ROCKS
BARK = {'birch': 0, 'pine': 1, 'acacia': 2, 'cactus': 3}


def mats():
    M = V.mats()
    M['leafB'] = C.texset('veg.LeafB', 'leaf_biome', alpha_clip=True, double=True, tint=True)
    M['barkB'] = C.texset('veg.BarkB', 'bark_biome', tint=True)
    return M


def tube_col(G, pts, radii, seg, mi, tint, column, vscale=1.0):
    """a bark tube whose u runs once round it within one column of bark_biome"""
    n0 = len(G.UV)
    V.tube(G, pts, radii, seg, mi, tint, uscale=1.0, vscale=vscale)
    u0 = column * 0.25 + 0.004
    G.UV[n0:] = [(u0 + u * (0.25 - 0.008), v) for u, v in G.UV[n0:]]


def ribbed(G, pts, radii, seg, ribs, depth, mi, tint, column, vscale=1.0):
    """a fluted tube (the saguaro's ribs): radius × (1 + depth·cos(ribs·a)), normals tipped by the flutes"""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    Vv = []; Nn = []
    side_prev = None
    vs = [0.0]; L = 0.0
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
        for k in range(seg + 1):
            a = 2 * math.pi * k / seg
            d = side * math.cos(a) + up * math.sin(a)
            perp = -side * math.sin(a) + up * math.cos(a)
            rr = radii[i] * (1 + depth * math.cos(ribs * a))
            Vv.append(p + d * rr)
            Nn.append((d + perp * depth * ribs * math.sin(ribs * a) * 0.5).normalized())
    F = []; UV = []
    u0 = column * 0.25 + 0.004; uw = 0.25 - 0.008
    for i in range(n - 1):
        for k in range(seg):
            a = i * (seg + 1) + k
            F.append((a, a + 1, a + seg + 2, a + seg + 1))
            ua = u0 + k / seg * uw; ub = u0 + (k + 1) / seg * uw
            UV.append(((ua, vs[i]), (ub, vs[i]), (ub, vs[i + 1]), (ua, vs[i + 1])))
    G.add(Vv, F, UV, [tint] * len(Vv), Nn, mi)


def finish(G, name, c, root, mlist, lod):
    o = G.obj(f'{name}.{name}_LOD{lod}', c, root, mlist)
    if lod == 1:
        o['default_hidden'] = 1
        o.hide_set(True); o.hide_render = True
    return G.tris()


def crown_cards(G, ends, crown_c, P, lod, cell, mi, rng, flat=0.0):
    """foliage cards round branch ends, as env_veg.build_tree's (flat > 0 lays them toward horizontal)"""
    n1, k1, pull = P['l1']
    ncard = P['cards'] if lod == 0 else n1
    w0, h0 = P['card']
    if lod == 1:
        w0, h0 = w0 * k1, h0 * k1
    for k in range(ncard):
        e = ends[k % len(ends)] if lod == 1 else ends[rng.integers(0, len(ends))]
        off = Vector(rng.normal(0, 1, 3)); off.z *= P.get('zoff', 0.6)
        p = e + off * P['crown_r'] * P.get('spread', 0.22)
        if lod == 1:
            p = crown_c + (p - crown_c) * pull
        out_d = (p - crown_c); out_d.z *= P.get('zout', 1.4)
        out_d = out_d.normalized()
        up = (out_d + Vector(rng.normal(0, 0.5, 3))).normalized()
        if flat > 0:
            up = Vector((up.x, up.y, up.z * (1 - flat))).normalized()
        right = up.cross(Vector(rng.normal(0, 1, 3))).normalized()
        if flat > 0 and right.length < 1e-3:
            right = Vector((1, 0, 0))
        s = 0.8 + 0.4 * rng.random()
        g = 0.85 + 0.25 * rng.random()
        tint = tuple(np.array(P['tint']) * g * np.array([1 + 0.06 * rng.normal(), 1, 1 - 0.06 * rng.random()]))
        nrm = (out_d + Vector((0, 0, 0.6 + flat))).normalized()
        V.card(G, p - up * h0 * s * 0.35, right, up, w0 * s, h0 * s, cell, mi, tint, [nrm])


# ---------------------------------------------------------------- temperate: oak and hedge (the islands' atlases)
OAK = dict(H=15.5, r=0.55, crown_r=6.4, crown_h=9.0, branches=9, cards=1150, card=(1.9, 2.5), cell=1, buttress=False, seed=51,
           l1=(115, 2.3, 0.86), tint=(0.86, 0.98, 0.8))
HEDGE = dict(H=2.4, r=0.06, crown_r=1.7, crown_h=2.2, branches=7, cards=340, card=(0.85, 1.05), cell=3, buttress=False, seed=52,
             l1=(90, 1.6, 0.8), tint=(0.86, 0.98, 0.84))


def tree_oak(M):
    return V.build_tree('tree_oak', M, OAK, cat=CAT)


def shrub_hedge(M):
    out = V.build_tree('shrub_hedge', M, HEDGE, cat=CAT)
    bpy.data.objects['shrub_hedge']['kind'] = 'shrub'
    return out


# ---------------------------------------------------------------- Scots pine
def tree_pine(M):
    name = 'tree_pine'
    rng = np.random.default_rng(61)
    c, root = C.asset(name, CAT)
    H = 19.0
    trunk = [Vector((0, 0, 0)), Vector((0.15, 0.05, 5.0)), Vector((0.35, -0.1, 10.0)), Vector((0.3, 0.0, 14.0)), Vector((0.2, 0.1, H))]
    rad = [0.42, 0.34, 0.26, 0.18, 0.05]
    br = []; twigs = []
    for k in range(12):
        z = 10.8 + 7.6 * k / 11 + rng.normal(0, 0.3)
        az = k * 2.4 + rng.normal(0, 0.3)
        s = min(0.999, z / H)
        start = Vector((0.3 * (1 - s) + 0.2 * s, 0, z))
        el = math.radians(18 + 30 * rng.random() + 20 * k / 11)
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        L = 5.0 * (1 - 0.55 * k / 11) * (0.8 + 0.3 * rng.random())
        pts = V.branch_pts(start, d, L, 4, 0.15, rng)
        br.append(pts)
        for j in range(4):
            q = pts[1 + rng.integers(0, 3)]
            dd = (pts[-1] - pts[0]).normalized() + Vector((rng.normal(0, 0.7), rng.normal(0, 0.7), 0.4))
            twigs.append(V.branch_pts(q, dd, L * 0.45, 3, 0.05, rng))
    ends = [b[-1] for b in br] + [t[-1] for t in twigs] + [b[-2] for b in br]
    out = {}
    crown_c = Vector((0.25, 0, 15.5))
    for lod in (0, 1):
        G = V.Geo()
        seg = 10 if lod == 0 else 5
        # grey-brown below, orange plates above
        tube_col(G, trunk[:3], rad[:3], seg, 0, (0.78, 0.74, 0.7), BARK['acacia'], vscale=1.0)
        tube_col(G, trunk[2:], rad[2:], seg, 0, (1, 1, 1), BARK['pine'], vscale=1.0)
        for b in br:
            tube_col(G, b, [0.11 * (1 - i / len(b) * 0.7) for i in range(len(b))], 5 if lod == 0 else 3, 0, (1, 1, 1), BARK['pine'])
        if lod == 0:
            for t in twigs:
                tube_col(G, t, [0.045 * (1 - i / len(t) * 0.6) for i in range(len(t))], 4, 0, (1, 1, 1), BARK['pine'])
        rngc = np.random.default_rng(161)
        # tufts: clumps of cards around each end, every way round (the tufts are brushes, seen from all sides)
        P = dict(cards=1300, l1=(140, 2.0, 0.92), card=(1.7, 1.7), crown_r=3.0, spread=0.11, zoff=0.6, zout=1.2, tint=(0.74, 0.84, 0.72))
        crown_cards(G, ends, crown_c, P, lod, V.cell_uv(1), 1, rngc)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['leafB']], lod)
    root['kind'] = 'tree'; root['height_m'] = H + 1
    return out


# ---------------------------------------------------------------- Norway spruce
def tree_spruce(M):
    name = 'tree_spruce'
    rng = np.random.default_rng(71)
    c, root = C.asset(name, CAT)
    H = 21.0
    zb = 1.6
    trunk = [Vector((0, 0, z)) + Vector((rng.normal(0, 0.03), rng.normal(0, 0.03), 0)) for z in np.linspace(0, H, 8)]
    rad = [0.34 * (1 - z / H) ** 0.9 + 0.03 for z in np.linspace(0, H, 8)]
    whorls = []
    z = zb
    k = 0
    while z < H - 0.9:
        s = (z - zb) / (H - zb)
        L = 4.2 * (1 - s) ** 0.95 + 0.35
        nb = 6 if s < 0.7 else 5
        for j in range(nb):
            az = j / nb * 2 * math.pi + k * 0.7 + rng.normal(0, 0.25)
            # lower branches droop and turn up at the tips, upper ones rise
            el = math.radians(-22 + 45 * s + rng.normal(0, 6))
            d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
            pts = [Vector((0, 0, z))]
            for i in range(4):
                lift = 0.12 * i if s < 0.6 else 0.03
                dd = (d + Vector((0, 0, lift))).normalized()
                pts.append(pts[-1] + dd * L / 4)
            whorls.append((pts, s, az))
        z += 0.55 + 0.25 * s + rng.normal(0, 0.05)
        k += 1
    out = {}
    for lod in (0, 1):
        G = V.Geo()
        tube_col(G, trunk, rad, 10 if lod == 0 else 5, 0, (0.82, 0.76, 0.7), BARK['acacia'], vscale=1.0)
        rngc = np.random.default_rng(171)
        cell = V.cell_uv(0)
        for idx, (pts, s, az) in enumerate(whorls):
            n = len(pts)
            if lod == 0:
                tube_col(G, pts, [0.06 * (1 - s * 0.6) * (1 - i / n * 0.8) for i in range(n)], 4 if lod == 0 else 3, 0, (0.8, 0.75, 0.7), BARK['acacia'])
            L = (pts[-1] - pts[0]).length
            out_d = (pts[-1] - pts[0]).normalized()
            hz = Vector((out_d.x, out_d.y, 0)).normalized()
            side = Vector((-hz.y, hz.x, 0))
            # sprays laid along the branch (seen from above and below), and a few hanging from it (seen from the side)
            nspray = (3 if L > 2 else 2) if lod == 0 else 1
            for j in range(nspray):
                t = (j + 0.2) / max(1, nspray)
                p = pts[0].lerp(pts[-1], t * 0.75)
                up = (out_d + Vector((0, 0, rngc.normal(0.05, 0.12)))).normalized()
                roll = rngc.normal(0, 0.35) + (0.6 if j % 2 else -0.6) * (lod == 0) * (rngc.random() < 0.5)
                right = (side * math.cos(roll) + Vector((0, 0, 1)) * math.sin(roll)).normalized()
                w = (1.4 + 0.9 * L / 4) * (1.0 if lod == 0 else 1.9) * (0.85 + 0.3 * rngc.random())
                h = max(1.0, L * (1 - t * 0.6)) * (1.05 if lod == 0 else 1.6)
                g = 0.85 + 0.25 * rngc.random()
                nrm = (out_d * 0.7 + Vector((0, 0, 0.8))).normalized()
                V.card(G, p, right, up, w, h, cell, 1, (0.9 * g, 0.95 * g, 1.0 * g), [nrm])
        # the leader: a few upright sprays at the top
        for j in range(3 if lod == 0 else 2):
            a = j / 3 * math.pi
            V.card(G, Vector((0, 0, H - 1.4)), Vector((math.cos(a), math.sin(a), 0)), Vector((0, 0, 1)), 0.9, 1.9, cell, 1, (0.92, 0.97, 1.0),
                   [Vector((math.cos(a + 1.57), math.sin(a + 1.57), 0.6)).normalized()])
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['leafB']], lod)
    root['kind'] = 'tree'; root['height_m'] = H + 0.5
    return out


# ---------------------------------------------------------------- birch, acacia, dry scrub: env_veg's crown on a new skeleton
def broadleaf(name, M, P, bark_col, cell, flat=0.0, leaders=1, lead_spread=0.0):
    rng = np.random.default_rng(P['seed'])
    c, root = C.asset(name, CAT)
    H = P['H']; crown_base = H - P['crown_h']
    lean = Vector((rng.normal(0, 0.15), rng.normal(0, 0.15), 0))
    trunk = [Vector((0, 0, 0)), Vector((0, 0, crown_base * 0.5)) + lean * 0.5, Vector((0, 0, crown_base)) + lean]
    stems = []
    for k in range(leaders):
        az = k / leaders * 2 * math.pi + rng.normal(0, 0.3)
        d = Vector((math.cos(az) * lead_spread, math.sin(az) * lead_spread, 1)).normalized()
        top = trunk[-1] + d * P['crown_h'] * (0.75 if leaders > 1 else 0.9)
        stems.append([trunk[-1], trunk[-1].lerp(top, 0.5) + Vector((rng.normal(0, 0.1), rng.normal(0, 0.1), 0)), top])
    br = []
    for k in range(P['branches']):
        st = stems[k % leaders]
        az = k / P['branches'] * 2 * math.pi + rng.normal(0, 0.3)
        el = math.radians(P.get('el', (35, 25))[0] + P.get('el', (35, 25))[1] * rng.random())
        start = st[0].lerp(st[-1], 0.25 + 0.7 * rng.random())
        d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
        L = P['crown_r'] * (0.75 + 0.35 * rng.random())
        br.append(V.branch_pts(start, d, L, 4, P.get('droop', 0.25), rng))
    twigs = []
    for b in br:
        for k in range(3):
            s = 1 + rng.integers(0, len(b) - 1)
            d = (b[s] - b[s - 1]).normalized() + Vector((rng.normal(0, 0.6), rng.normal(0, 0.6), P.get('twig_up', 0.3) + 0.3 * rng.random()))
            twigs.append(V.branch_pts(b[s], d, P['crown_r'] * 0.45, 3, P.get('twig_droop', 0.1), rng))
    ends = [b[-1] for b in br] + [b[-2] for b in br] + [t[-1] for t in twigs] + [t[-2] for t in twigs] + [s[-1] for s in stems]
    crown_c = Vector((lean.x, lean.y, crown_base + P['crown_h'] * P.get('cz', 0.5)))
    out = {}
    for lod in (0, 1):
        G = V.Geo()
        seg = 10 if lod == 0 else 5
        tube_col(G, trunk, [P['r'] * 1.15, P['r'], P['r'] * 0.85], seg, 0, P.get('bark_tint', (1, 1, 1)), bark_col)
        for s in stems:
            tube_col(G, s, [P['r'] * (0.85 if leaders == 1 else 0.6), P['r'] * 0.5, P['r'] * 0.2], 8 if lod == 0 else 4, 0, P.get('bark_tint', (1, 1, 1)), bark_col)
        for b in br:
            n = len(b)
            tube_col(G, b, [P['r'] * P.get('br_r', 0.45) * (1 - i / n * 0.7) for i in range(n)], 6 if lod == 0 else 3, 0, P.get('bark_tint', (1, 1, 1)), bark_col)
        if lod == 0:
            for t in twigs:
                tube_col(G, t, [P['r'] * P.get('br_r', 0.45) * 0.35 * (1 - i / 4 * 0.6) for i in range(len(t))], 4, 0, P.get('bark_tint', (1, 1, 1)), bark_col)
        crown_cards(G, ends, crown_c, P, lod, V.cell_uv(cell), 1, np.random.default_rng(P['seed'] + 100), flat=flat)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB'], M['leafB']], lod)
    root['kind'] = P.get('kind', 'tree'); root['height_m'] = H
    return out


BIRCH = dict(H=15.0, r=0.18, crown_r=3.1, crown_h=10.5, branches=12, cards=820, card=(1.3, 1.7), seed=81, l1=(100, 2.1, 0.88),
             el=(40, 30), droop=0.45, twig_up=-0.4, twig_droop=0.5, cz=0.55, tint=(0.74, 0.8, 0.68), spread=0.2, br_r=0.4)
ACACIA = dict(H=7.5, r=0.26, crown_r=5.2, crown_h=4.2, branches=10, cards=760, card=(1.7, 1.5), seed=91, l1=(100, 2.2, 0.9),
              el=(8, 18), droop=0.05, twig_up=0.05, twig_droop=0.0, cz=0.85, zoff=0.18, zout=3.0, tint=(1.0, 1.0, 0.95), spread=0.18,
              br_r=0.4, bark_tint=(0.95, 0.9, 0.85))
DRY = dict(H=1.4, r=0.05, crown_r=1.15, crown_h=1.3, branches=9, cards=150, card=(0.7, 0.7), seed=95, l1=(60, 1.7, 0.85),
           el=(25, 40), droop=0.1, twig_up=0.3, cz=0.5, tint=(0.92, 0.9, 0.8), spread=0.25, br_r=0.7, kind='shrub', bark_tint=(0.85, 0.82, 0.78))


def tree_birch(M):
    return broadleaf('tree_birch', M, BIRCH, BARK['birch'], 2)


def tree_acacia(M):
    return broadleaf('tree_acacia', M, ACACIA, BARK['acacia'], 3, flat=0.75, leaders=3, lead_spread=0.9)


def shrub_dry(M):
    return broadleaf('shrub_dry', M, DRY, BARK['acacia'], 3, leaders=4, lead_spread=0.6)


# ---------------------------------------------------------------- saguaro
def cactus_saguaro(M):
    name = 'cactus_saguaro'
    rng = np.random.default_rng(101)
    c, root = C.asset(name, CAT)
    H = 8.5
    R0 = 0.34

    def column(base, height, r, lean=Vector((0, 0, 0))):
        n = 10
        pts = []; radii = []
        for i in range(n + 1):
            t = i / n
            pts.append(base + Vector((0, 0, height * t)) + lean * t * t)
            radii.append(r * (1.02 - 0.08 * t))
        # the rounded top
        for k in range(1, 5):
            a = k / 4 * math.pi / 2
            pts.append(base + Vector((0, 0, height)) + lean + Vector((0, 0, r * math.sin(a) * 0.9)))
            radii.append(max(0.01, r * math.cos(a)))
        return pts, radii

    main = column(Vector((0, 0, -0.1)), H, R0, Vector((0.08, 0.03, 0)))
    arms = []
    for k, (az, z, up) in enumerate([(0.4, 3.6, 2.6), (math.pi + 0.2, 4.4, 2.0), (2.0, 5.3, 1.4)]):
        d = Vector((math.cos(az), math.sin(az), 0))
        r = R0 * (0.68 - 0.06 * k)
        p0 = Vector((0, 0, z))
        # out, round the elbow, then up
        pts = [p0, p0 + d * 0.45 + Vector((0, 0, 0.05)), p0 + d * 0.8 + Vector((0, 0, 0.25)), p0 + d * 0.95 + Vector((0, 0, 0.65))]
        col_pts, col_r = column(pts[-1] + Vector((0, 0, 0.1)), up, r)
        arms.append((pts + col_pts[1:], [r * 1.05] * len(pts) + col_r[1:]))
    out = {}
    for lod in (0, 1):
        G = V.Geo()
        seg = 48 if lod == 0 else 10
        ribbed(G, main[0], main[1], seg, 16, 0.07 if lod == 0 else 0.0, 0, (0.86, 0.92, 0.88), BARK['cactus'], vscale=1.0)
        for pts, radii in arms:
            ribbed(G, pts, radii, 32 if lod == 0 else 8, 16, 0.07 if lod == 0 else 0.0, 0, (0.84, 0.9, 0.86), BARK['cactus'], vscale=1.0)
        out[f'LOD{lod}'] = finish(G, name, c, root, [M['barkB']], lod)
    root['kind'] = 'cactus'; root['height_m'] = H + R0
    return out


# ---------------------------------------------------------------- sandstone
def rock_sandstone():
    import env_rocks as Rk
    keep = Rk.CAT
    Rk.CAT = CAT
    try:
        return Rk.build_rock('rock_sandstone', (3.6, 2.8, 2.3), 31, 'sandstone', 1600, 512, planes=8, rough=0.07, facet=0.8, cracks=0.45,
                             crack_scale=1.2, strata=0.9, layer=0.32, flat_top=True, chip=0.4)
    finally:
        Rk.CAT = keep


BUILD = dict(tree_oak=tree_oak, tree_pine=tree_pine, shrub_hedge=shrub_hedge, tree_spruce=tree_spruce, tree_birch=tree_birch,
             tree_acacia=tree_acacia, cactus_saguaro=cactus_saguaro, shrub_dry=shrub_dry)


def build_all(names=None):
    M = mats()
    log = {}
    for nm in names or PLANTS:
        log[nm] = BUILD[nm](M)
    return log


def ship_all(names=None):
    return {nm: C.ship(nm, CAT, quality=88, tint=True) for nm in names or PLANTS}
