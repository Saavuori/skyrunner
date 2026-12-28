# Sky Runner environment: leaf sprays for the trees, modelled as real twigs with curved leaves and photographed flat onto
# the cards (the web game's; the headset game keeps env_tree_tex.py's drawn ones).
#   blender -b --factory-startup --python art/scripts/env_spray.py -- [spray_trees] [spray_north] [spray_biome] [spray_clusters]
# Each picture is 2 x 2 cells with the same kinds in the same places as leaf_trees, leaf_north, leaf_biome and
# leaf_clusters, so the models' cards need no change. A cell is 2 units wide (the card: about 2.5 m); it is drawn twice,
# straight from the front: the plain colour, a little darker where leaves lie close (no sun or sky in it: the game lights
# it), and the way each leaf faces. Written: art/textures/env/<set>_color/_normal/_orm.png; the trees' materials use those PNGs when the kit is exported (env_trees_run.py).
import bpy, os, sys, math
import numpy as np
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'art', 'textures', 'env')
CELL = 1024
Z = Vector((0, 0, 1))          # towards the camera
rnd = np.random.default_rng


def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return np.array([c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v])


def ramp(cols, t):
    t = min(0.9999, max(0, t)) * (len(cols) - 1); i = int(t)
    return cols[i] * (1 - t + i) + cols[i + 1] * (t - i)


class Mesh:
    def __init__(self):
        self.V, self.F, self.C = [], [], []

    def add(self, v, f, c):
        n = len(self.V); self.V += v; self.F += [tuple(i + n for i in q) for q in f]; self.C += c

    # a stem: a thin tube through the points
    def stem(self, pts, r0, r1, col, seg=5):
        v, f, c = [], [], []; n = len(pts)
        for i, p in enumerate(pts):
            d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized(); a = d.cross(Z); a = a.normalized() if a.length > 1e-3 else Vector((1, 0, 0)); b = d.cross(a); r = r0 + (r1 - r0) * i / (n - 1)
            for k in range(seg):
                t = k / seg * 2 * math.pi; v.append(p + (a * math.cos(t) + b * math.sin(t)) * r); c.append(col)
        for i in range(n - 1):
            for k in range(seg):
                f.append((i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k))
        self.add(v, f, c)

    # a leaf from p along d, its face towards up: L long, W wide, its halves folded up along the midrib, its tip bent down.
    # shape: how the width runs along it; lobes: an oak's; teeth: a birch's
    def leaf(self, p, d, up, L, W, col, r, fold=0.35, bend=0.35, wide=0.42, lobes=0, teeth=0, rib=1.35, n=9, stalk=0.06):
        d = d.normalized(); s = d.cross(up)
        if s.length < 1e-3: return
        s.normalize(); u = s.cross(d); bend *= r.uniform(0.3, 1.6); twist = r.normal(0, 0.35); wave = r.uniform(0, 6)
        if lobes or teeth: n = 22
        v, f, c = [], [], []; q = p + d * L * stalk; a = 0.0; hue = 1 + r.normal(0, 0.05)
        col = np.array([col[0] * hue, col[1], col[2] / hue])
        for i in range(n + 1):
            t = i / n
            w = math.sin(math.pi * t ** (math.log(0.5) / math.log(wide))) ** 0.85 * (1 - 0.25 * t ** 3) if 0 < t < 1 else 0.0
            if lobes: w *= 0.66 + 0.34 * math.sin(t * lobes * 2 * math.pi - 0.6) if t < 0.96 else 1
            if teeth: w *= 0.93 + 0.1 * (i % 2)
            hw = W * 0.5 * w; tw = twist * t; ss = s * math.cos(tw) + u * math.sin(tw); uu = u * math.cos(tw) - s * math.sin(tw)
            rip = 0.05 * W * math.sin(wave + t * 9)
            v += [q - ss * hw + uu * (hw * fold + rip), q - ss * hw * 0.5 + uu * hw * fold * 0.42, q, q + ss * hw * 0.5 + uu * hw * fold * 0.42, q + ss * hw + uu * (hw * fold - rip)]
            e = 0.93 + 0.1 * t
            c += [col * e * 0.94, col * e, np.minimum(col * rib + 0.006, 1), col * e, col * e * 0.94]
            a = bend * (t * 1.2); q = q + (d * math.cos(a) - u * math.sin(a)) * (L / n)
        for i in range(n):
            for k in range(4): f.append((i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5))
        self.add(v, f, c)

    def needle(self, p, d, L, w, col, bend=0.1):
        s = d.cross(Z); s = s.normalized() if s.length > 1e-3 else Vector((1, 0, 0)); m = p + d * L * 0.55; e = p + d * L - Z * L * bend
        self.add([p - s * w / 2, p + s * w / 2, m + s * w / 2, m - s * w / 2, e], [(0, 1, 2, 3), (3, 2, 4)], [col * 0.8, col * 0.8, col, col, col * 1.1])


def path(p, d, L, n, r, wob=0.10, rise=0.0, flat=0.6):
    """a twig's points: from p along d, wandering; rise: pulled up the picture"""
    P = [p.copy()]; d = d.normalized()
    for i in range(n):
        d = (d + Vector((r.normal(0, wob), r.normal(0, wob) + rise, r.normal(0, wob * flat)))).normalized(); P.append(P[-1] + d * L / n)
    return P


def at(P, t):
    x = min(0.9999, max(0, t)) * (len(P) - 1); i = int(x)
    return P[i].lerp(P[i + 1], x - i), (P[i + 1] - P[i]).normalized()


def inside(p, m=0.965):
    return abs(p.x) < m and abs(p.y) < m


BARK = lin('#5d4a36'); GREENWOOD = lin('#66703a')


def spray(M, seed, L, W, pal, twigs=11, sub=5, gap=0.052, spread=62, old=0.03, leaf=None, reach=0.98, open_=0.55, tilt=0.45, stemc=BARK, **kw):
    """a branch's end: a stem from the bottom up the middle, twigs to both sides, smaller ones on those, and the leaves in
    turn left and right along them, their faces up towards the light with every leaf's own lean. Gaps stay between twigs"""
    r = rnd(seed); cols = [lin(c) for c in pal]
    main = path(Vector((r.normal(0, 0.03), -0.99, -0.05)), Vector((0, 1, 0)), 1.62, 9, r, 0.06); M.stem(main, 0.017, 0.006, stemc)
    ends = [(main, 0.35, 1.0, 0.0)]
    for k in range(twigs):
        t = 0.16 + 0.80 * (k + r.uniform(-0.3, 0.3)) / twigs; p, d = at(main, t); s = 1 if k % 2 else -1
        a = math.radians(spread * (1.12 - 0.5 * t) + r.normal(0, 7)); d2 = Vector((s * math.sin(a), math.cos(a), r.normal(0, 0.28)))
        # as long as the round outline allows from here
        far = 0.0
        while far < 1.6 and (p + d2 * far - Vector((0, 0.0, 0))).length < reach: far += 0.03
        l = far * r.uniform(0.74, 1.0)
        if l < 0.15: continue
        tw = path(p, d2, l, 6, r, 0.09, 0.035); M.stem(tw, 0.0095, 0.0035, stemc); ends.append((tw, 0.16, 1.0, d2.z))
        for j in range(sub):
            u = 0.24 + 0.64 * (j + r.uniform(-0.3, 0.3)) / sub; q, e = at(tw, u); s2 = 1 if j % 2 else -1; b = math.radians(r.uniform(38, 60)) * s2
            e2 = Vector((e.x * math.cos(b) - e.y * math.sin(b), e.x * math.sin(b) + e.y * math.cos(b), e.z + r.normal(0, 0.3)))
            sh = path(q, e2, l * open_ * (1 - 0.55 * u) * r.uniform(0.7, 1.1), 4, r, 0.1, 0.03); M.stem(sh, 0.005, 0.0022, stemc); ends.append((sh, 0.12, 1.0, e2.z))
    for P, t0, t1, z in ends:
        ln = sum((P[i + 1] - P[i]).length for i in range(len(P) - 1)); m = max(2, int(ln * (t1 - t0) / gap)); side = 1
        for i in range(m + 1):
            tip = i == m; t = 1.0 if tip else t0 + (t1 - t0) * (i + r.uniform(-0.2, 0.2)) / m; p, d = at(P, t); side = -side
            for s in ((0,) if tip else (side, -side) if r.random() < 0.55 else (side,)):
                b = s * math.radians(r.uniform(34, 68)); e = Vector((d.x * math.cos(b) - d.y * math.sin(b), d.x * math.sin(b) + d.y * math.cos(b), d.z * 0.5 + r.normal(0, 0.28)))
                up = (Z + Vector(r.normal(0, tilt, 3))).normalized(); l = L * r.uniform(0.68, 1.12) * (0.75 if tip else 1)
                if not inside(p + e.normalized() * l): continue
                x = 0.5 + 0.5 * p.z / 0.3 * 0.5 + r.normal(0, 0.2) + 0.22 * t - 0.1; c = ramp(cols, x)
                if r.random() < old: c = c * 0.35 + lin('#8d7a34') * 0.65
                (leaf or M.leaf)(p, e, up, l, l * W * r.uniform(0.85, 1.12), c, r, **kw)
    return ends


# ---------------------------------------------------------------- the kinds
def small(M): spray(M, 11, 0.150, 0.46, ('#263a14', '#40591f', '#5d7a30', '#7f9a47'), twigs=13, sub=6, gap=0.050, bend=0.5)
def broad(M): spray(M, 12, 0.235, 0.48, ('#20360f', '#36521c', '#4f7029', '#789443'), twigs=11, sub=4, gap=0.082, bend=0.6, fold=0.28, rib=1.5, wide=0.46)
def birch(M): spray(M, 14, 0.112, 0.74, ('#3b551c', '#577628', '#7c9a3c', '#a3b85a'), twigs=13, sub=6, gap=0.046, old=0.06, teeth=1, wide=0.33, stemc=lin('#4a3630'))
def oak(M): spray(M, 15, 0.172, 0.60, ('#2a3d14', '#435a20', '#617b31', '#86994c'), twigs=12, sub=5, gap=0.062, lobes=3.5, wide=0.60, old=0.05)


def pine(M):
    r = rnd(13); cols = [lin(c) for c in ('#23351f', '#3a5231', '#587046', '#7d9160')]
    main = path(Vector((0, -0.99, 0)), Vector((0, 1, 0)), 1.55, 8, r, 0.07); M.stem(main, 0.022, 0.01, BARK); tips = [at(main, 1)]
    for k in range(13):
        t = 0.2 + 0.78 * k / 13; p, d = at(main, t); s = 1 if k % 2 else -1; a = math.radians(62 * (1.15 - 0.55 * t) + r.normal(0, 8)); e = Vector((s * math.sin(a), math.cos(a), r.normal(0, 0.25))); far = 0
        while far < 1.5 and (p + e * far).length < 0.80: far += 0.03
        if far < 0.15: continue
        tw = path(p, e, far, 6, r, 0.1, 0.06); M.stem(tw, 0.012, 0.006, BARK); tips.append(at(tw, 1))
        for j in range(5):
            u = 0.35 + 0.55 * j / 5; q, d2 = at(tw, u); b = math.radians(r.uniform(35, 60)) * (1 if j % 2 else -1); e2 = Vector((d2.x * math.cos(b) - d2.y * math.sin(b), d2.x * math.sin(b) + d2.y * math.cos(b), r.normal(0, 0.3)))
            sh = path(q, e2, far * 0.42 * r.uniform(0.6, 1), 3, r, 0.1, 0.06); M.stem(sh, 0.007, 0.005, BARK); tips.append(at(sh, 1))
    for p, d in tips:
        z = r.random()
        for i in range(95):
            back = r.random() ** 1.3 * 0.16; a = r.normal(0, 0.62) ; e = Vector((d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), r.normal(0.1, 0.45))).normalized(); l = r.uniform(0.11, 0.17); q = p - d * back
            if inside(q + e * l): M.needle(q, e, l, 0.0062, ramp(cols, 0.3 * z + 0.7 * r.random()))


def feather_leaf(M):
    def f(p, d, up, l, w, col, r, **kw):
        d = d.normalized(); s = d.cross(up).normalized(); n = 9; M.stem([p, p + d * l], 0.0025, 0.0015, col * 0.8, 3)
        for i in range(n):
            for k in (-1, 1): M.leaf(p + d * l * (i + 0.8) / n, s * k + d * 0.35, up, w * 0.5 * (1 - 0.4 * abs(i / n - 0.45)), w * 0.14, col * r.uniform(0.85, 1.15), r, n=3, fold=0.1, bend=0.1, stalk=0)
    return f


def thorn(M): spray(M, 16, 0.185, 0.52, ('#3a4a1e', '#566a2c', '#76873f', '#98a45c'), twigs=11, sub=4, gap=0.082, leaf=feather_leaf(M), old=0.05, stemc=lin('#6b5a44'))


def fern_vines(M):
    # left half: a lacy frond, its foot at the bottom; right half: a curtain of vines from the top
    r = rnd(17); cols = [lin(c) for c in ('#2c4517', '#456322', '#688a36')]; X = -0.5
    M.stem([Vector((X, -0.99, 0)), Vector((X, 0, 0.05)), Vector((X, 0.94, 0))], 0.012, 0.003, lin('#6a5a34')); n = 40
    for i in range(n):
        t = 0.08 + 0.9 * i / n; y = -0.99 + 1.95 * t; l = 0.46 * min(1, t * 4.5) ** 0.6 * (1 - max(0, t - 0.35) / 0.66) ** 0.85
        for s in (-1, 1):
            a = math.radians(66 - 18 * t + r.normal(0, 3)); d = Vector((s * math.sin(a), math.cos(a), -0.12 + r.normal(0, 0.06))).normalized(); p = Vector((X, y, 0.03)); c = ramp(cols, r.uniform(0.1, 0.8)); M.stem([p, p + d * l], 0.003, 0.0012, c, 3); m = max(3, int(l / 0.021))
            for k in range(m):
                u = (k + 0.6) / m; e = d.cross(Z).normalized(); w = 0.040 * (1 - u) ** 0.5 + 0.008
                for q in (-1, 1): M.leaf(p + d * l * u, e * q + d * 0.45, Z + Vector(r.normal(0, 0.2, 3)), w, 0.018, c * r.uniform(0.85, 1.15), r, n=3, fold=0.15, bend=0.3, stalk=0)
    cols = [lin(c) for c in ('#22380f', '#3b571d', '#5e7e2e', '#86a04a')]
    for k in range(15):
        x = 0.07 + 0.86 * (k + 0.5) / 15 + r.normal(0, 0.012); l = 1.9 * (0.32 + 0.64 * r.random() ** 0.9); z = r.uniform(-0.2, 0.2); ph = r.uniform(0, 6); P = [Vector((x + math.sin(s * 6 + ph) * 0.018 * s, 0.985 - l * s, z)) for s in np.linspace(0, 1, 18)]; M.stem(P, 0.005, 0.002, lin('#54452c'), 3)
        for i in range(int(l / 0.034)):
            t = r.random() ** 1.15; p, d = at(P, t); s = 1 if i % 2 else -1; a = r.uniform(0.3, 1.2) * s; L = r.uniform(0.06, 0.1); e = Vector((math.sin(a), -math.cos(a), 0.3))
            if 0.03 < p.x + e.x * L < 0.97 and p.y - L > -0.98: M.leaf(p, e, (Z + Vector(r.normal(0, 0.35, 3))).normalized(), L, L * 0.62, ramp(cols, r.random()), r, n=6, bend=0.4, wide=0.35)


def rosette(M):
    r = rnd(18); cols = [lin(c) for c in ('#2a4416', '#46671f', '#6c8a34', '#94a656')]; c0 = Vector((0, 0, 0)); M.stem([Vector((0, -0.99, -0.3)), Vector((0, 0, -0.05))], 0.03, 0.025, BARK, 8)
    for i in range(70):
        z = i / 70; a = r.uniform(0, 2 * math.pi) if z < 0.6 else math.pi / 2 + r.normal(0, 1.2); d = Vector((math.cos(a), math.sin(a), -0.35 + 1.1 * z)); l = 0.92 * r.uniform(0.82, 1.0); c = ramp(cols, z * 0.7 + r.uniform(0, 0.3))
        if r.random() < 0.09: c = lin('#8a7440') * r.uniform(0.7, 1)
        M.leaf(c0 + Z * z * 0.08, d, (Z - d * d.z * 0.5 + Vector(r.normal(0, 0.15, 3))).normalized(), l, 0.085 * r.uniform(0.8, 1.25), c, r, n=16, fold=0.5, bend=0.85, wide=0.42, stalk=0)


def spruce(M):
    r = rnd(19); cols = [lin(c) for c in ('#1b3026', '#2b4838', '#44644c', '#6a8562')]; main = path(Vector((0, -0.99, 0)), Vector((0, 1, 0)), 1.96, 8, r, 0.02); M.stem(main, 0.018, 0.005, BARK); T = [(main, 0.12, 0)]
    for k in range(24):
        t = 0.10 + 0.85 * k / 24; p, d = at(main, t); s = 1 if k % 2 else -1; l = 0.86 * (1 - t) ** 0.75 * min(1, 0.35 + t * 3.2) * r.uniform(0.85, 1.05) + 0.06; a = math.radians(60 - 14 * t + r.normal(0, 5)); e = Vector((s * math.sin(a), math.cos(a), r.normal(-0.05, 0.12)))
        tw = path(p, e, l, 5, r, 0.05, 0.01); M.stem(tw, 0.008, 0.003, BARK); T.append((tw, 0.05, 1))
        for j in range(int(l / 0.075)):
            u = 0.15 + 0.8 * j / max(1, int(l / 0.075)); q, d2 = at(tw, u); b = math.radians(r.uniform(38, 52)) * (1 if j % 2 else -1); e2 = Vector((d2.x * math.cos(b) - d2.y * math.sin(b), d2.x * math.sin(b) + d2.y * math.cos(b), r.normal(-0.05, 0.2))); sh = path(q, e2, 0.40 * l * (1 - 0.6 * u) + 0.03, 3, r, 0.05); M.stem(sh, 0.004, 0.002, BARK, 3); T.append((sh, 0.0, 2))
    for P, t0, z in T:
        ln = sum((P[i + 1] - P[i]).length for i in range(len(P) - 1))
        for i in range(int(ln / 0.0062)):
            t = t0 + (1 - t0) * r.random(); p, d = at(P, t); a = r.uniform(0.45, 1.0) * (1 if i % 2 else -1); e = Vector((d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), r.uniform(-0.1, 0.7))).normalized(); l = r.uniform(0.036, 0.052)
            if inside(p + e * l): M.needle(p, e, l, 0.0068, ramp(cols, 0.55 * r.random() + 0.45 * t))


def tufts(M):
    r = rnd(20); cols = [lin(c) for c in ('#27391f', '#40562f', '#627a45', '#889a62')]; main = path(Vector((0.0, -0.99, 0)), Vector((0.05, 1, 0)), 1.35, 7, r, 0.1); M.stem(main, 0.024, 0.012, lin('#7a5238')); tips = [at(main, 1)]
    for k in range(9):
        t = 0.3 + 0.65 * k / 9; p, d = at(main, t); s = 1 if k % 2 else -1; a = math.radians(r.uniform(38, 72)); e = Vector((s * math.sin(a), math.cos(a), r.normal(0, 0.25))); l = r.uniform(0.45, 0.8) * (1.15 - 0.5 * t); tw = path(p, e, l, 5, r, 0.12, 0.09); M.stem(tw, 0.013, 0.007, lin('#7a5238')); tips.append(at(tw, 1))
        for u in (0.5, 0.75): q, d2 = at(tw, u); b = r.uniform(0.5, 1) * (1 if u > 0.6 else -1); e2 = Vector((d2.x * math.cos(b) - d2.y * math.sin(b), d2.x * math.sin(b) + d2.y * math.cos(b), 0.1)); sh = path(q, e2, l * 0.4, 3, r, 0.1, 0.08); M.stem(sh, 0.008, 0.005, lin('#7a5238')); tips.append(at(sh, 1))
    for p, d in tips:
        for i in range(170):
            q = p - d * r.random() ** 1.2 * 0.17; a = r.normal(0, 0.75); e = Vector((d.x * math.cos(a) - d.y * math.sin(a), d.x * math.sin(a) + d.y * math.cos(a), r.normal(0.1, 0.5))).normalized(); l = r.uniform(0.12, 0.2)
            if inside(q + e * l): M.needle(q, e, l, 0.0062, ramp(cols, r.random()))


def flowers(M):
    ends = spray(M, 23, 0.21, 0.42, ('#20360f', '#36521c', '#4f7029', '#6f8a3c'), twigs=11, sub=4, gap=0.085, bend=0.5); r = rnd(24); pal = [lin(c) for c in ('#b32a14', '#cf3d1a', '#dd6424')]
    for P, t0, t1, z in ends[1:]:
        if r.random() < 0.35: continue
        p, d = at(P, 1)
        for i in range(9):
            q = p + Vector(r.normal(0, 0.05, 3)) + Z * 0.08; up = (Z + Vector(r.normal(0, 0.5, 3))).normalized(); a0 = r.uniform(0, 6); c = ramp(pal, r.random()); x = up.cross(Vector((0.3, 1, 0.2))).normalized(); y = up.cross(x)
            for k in range(5):
                a = a0 + k * 2 * math.pi / 5; e = x * math.cos(a) + y * math.sin(a)
                if inside(q + e * 0.05): M.leaf(q, e + up * 0.35, up, 0.05, 0.034, c, r, n=4, fold=0.2, bend=0.9, wide=0.62, rib=1.0, stalk=0)


def big(M): spray(M, 21, 0.30, 0.40, ('#1f350f', '#335019', '#4c6c27', '#728c3e'), twigs=10, sub=3, gap=0.105, bend=0.7, fold=0.3, rib=1.5)
def round_(M): spray(M, 22, 0.19, 0.50, ('#27400f', '#416021', '#608031', '#88a04c'), twigs=12, sub=5, gap=0.066, bend=0.5)
def olive(M): spray(M, 25, 0.150, 0.30, ('#2a3f16', '#425c22', '#5f7a33', '#849650'), twigs=13, sub=6, gap=0.046, bend=0.3)


SETS = dict(spray_trees=(small, broad, fern_vines, rosette), spray_north=(pine, birch, thorn, oak), spray_biome=(spruce, tufts, birch, thorn), spray_clusters=(big, round_, flowers, olive))


# ---------------------------------------------------------------- the camera
def setup():
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False
    try:
        P = bpy.context.preferences.addons['cycles'].preferences; P.compute_device_type = 'OPTIX'; P.get_devices()
        for d in P.devices: d.use = d.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception as e: print('CPU', e)
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = CELL; sc.cycles.filter_width = 1.0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2; cam.location = (0, 0, 5); sc.collection.objects.link(cam); sc.camera = cam
    w = bpy.data.worlds.new('w'); sc.world = w; sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.image_settings.color_depth = '8'
    return sc


def material(kind):
    m = bpy.data.materials.new(kind); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; out = N('ShaderNodeOutputMaterial'); em = N('ShaderNodeEmission'); nt.links.new(em.outputs[0], out.inputs[0])
    if kind == 'color':
        at_ = N('ShaderNodeAttribute'); at_.attribute_name = 'Col'; ao = N('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = 0.30; ao.samples = 8
        mp = N('ShaderNodeMapRange'); mp.inputs['To Min'].default_value = 0.42; mp.inputs['To Max'].default_value = 1.06; nt.links.new(ao.outputs['AO'], mp.inputs['Value'])
        no = N('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 34; no.inputs['Detail'].default_value = 5; mn = N('ShaderNodeMapRange'); mn.inputs['From Min'].default_value = 0.3; mn.inputs['From Max'].default_value = 0.7; mn.inputs['To Min'].default_value = 0.84; mn.inputs['To Max'].default_value = 1.14; nt.links.new(no.outputs[0], mn.inputs['Value'])
        mu = N('ShaderNodeMath'); mu.operation = 'MULTIPLY'; nt.links.new(mp.outputs[0], mu.inputs[0]); nt.links.new(mn.outputs[0], mu.inputs[1])
        mx = N('ShaderNodeVectorMath'); mx.operation = 'SCALE'; nt.links.new(at_.outputs['Color'], mx.inputs[0]); nt.links.new(mu.outputs[0], mx.inputs['Scale']); nt.links.new(mx.outputs[0], em.inputs[0])
    else:
        g = N('ShaderNodeNewGeometry'); a = N('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (0.5, 0.5, 0.5); a.inputs[2].default_value = (0.5, 0.5, 0.5); nt.links.new(g.outputs['Normal'], a.inputs[0]); nt.links.new(a.outputs[0], em.inputs[0])
    return m


def shoot(sc, build, tmp):
    M = Mesh(); build(M); me = bpy.data.meshes.new('spray'); me.from_pydata([tuple(v) for v in M.V], [], M.F); a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(M.V), 4), np.float32); c[:, :3] = np.array(M.C, np.float32); a.data.foreach_set('color', c.ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); o = bpy.data.objects.new('spray', me); sc.collection.objects.link(o); res = []
    for kind in ('color', 'normal'):
        me.materials.clear(); me.materials.append(material(kind)); sc.view_settings.view_transform = 'Standard' if kind == 'color' else 'Raw'; sc.cycles.samples = 48 if kind == 'color' else 16; sc.render.filepath = tmp + kind + '.png'; bpy.ops.render.render(write_still=True)
        im = bpy.data.images.load(sc.render.filepath); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; px = np.empty(CELL * CELL * 4, np.float32); im.pixels.foreach_get(px); res.append(px.reshape(CELL, CELL, 4)[::-1].copy()); bpy.data.images.remove(im)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    return res


def bleed(rgb, a, iters=40):
    c = rgb * (a > 0.25)[..., None]; w = (a > 0.25).astype(np.float32)
    for _ in range(iters):
        cs = sum(np.roll(np.roll(c, y, 0), x, 1) for y in (-1, 0, 1) for x in (-1, 0, 1)); ws = sum(np.roll(np.roll(w, y, 0), x, 1) for y in (-1, 0, 1) for x in (-1, 0, 1)); f = (w == 0) & (ws > 0)
        c = np.where(f[..., None], cs / np.maximum(ws, 1e-6)[..., None], c); w = np.where(f, 1, w)
    mean = rgb[a > 0.5].mean(0)
    return np.where(w[..., None] > 0, c, mean)


def save(a, p):
    h, w = a.shape[:2]; n = a.shape[2]; im = bpy.data.images.new('o', w, h, alpha=n == 4); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; px = np.ones((h, w, 4), np.float32); px[..., :n] = np.clip(a, 0, 1); im.pixels.foreach_set(px[::-1].ravel()); im.filepath_raw = p; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)


if __name__ == '__main__':
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    sc = setup(); tmp = os.path.join(bpy.app.tempdir, 'spray_')
    for nm in names or SETS:
        S = CELL; col = np.zeros((2 * S, 2 * S, 4), np.float32); nrm = np.zeros((2 * S, 2 * S, 3), np.float32); nrm[...] = (0.5, 0.5, 1)
        for k, b in enumerate(SETS[nm]):
            c, n = shoot(sc, b, tmp); y, x = (k // 2) * S, (k % 2) * S; a = c[..., 3]; v = n[..., :3] * 2 - 1; v /= np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-5)
            col[y:y + S, x:x + S, :3] = bleed(c[..., :3], a); col[y:y + S, x:x + S, 3] = a; nrm[y:y + S, x:x + S] = bleed(v * 0.5 + 0.5, a, 12); m = a > 0.5
            print('SPRAY', nm, k, 'cover %.2f' % m.mean(), (c[..., :3][m].mean(0) * 255).round(), flush=True)
        save(col, os.path.join(OUT, nm + '_color.png')); save(nrm, os.path.join(OUT, nm + '_normal.png'))
