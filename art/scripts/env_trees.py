# Sky Runner environment: the trees that differ in outline and size, in a file of their own, art/blender/trees.blend.
#   tropical: tree_giant, tree_umbrella, tree_pole, tree_spreading, tree_forked, tree_leaning, tree_fig, tree_vines, tree_stilt,
#             tree_fern, tree_tiered, tree_young_a, tree_young_b, tree_dead
#   the rest: tree_oak_old, tree_oak_tall, tree_spruce_tall, tree_spruce_broken, tree_pine_flat, tree_pine_mast,
#             tree_birch_clump, tree_birch_weeping, tree_acacia_low, tree_acacia_tall
# A crown is made of boughs: each a rounded clump whose leaf cards lie on its skin, so few cards cover it and the gaps
# between boughs show from the air. Its skin is lobed, and one card in four stands out of it as a spray, so a crown's edge
# is foliage and not a cushion's. The shade is in the vertices' tint: light on top of each bough and of the crown, dark
# underneath, inside and towards the crown's rim; it is in the far pictures too, as they are drawn from the same model.
# Leaves and barks: env_tree_tex.py (leaf_trees, leaf_north, bark_trees); the spruces use leaf_biome's sprays.
# Run in the background:  blender -b --python art/scripts/env_trees_run.py -- build
import bpy, math
import numpy as np
from mathutils import Vector
import env_common as C
import env_veg as V

CAT = 'trees'
Z = Vector((0, 0, 1))
PALE, BROWN, FIBRE, DEAD = 0, 1, 2, 3            # bark_trees' columns
SMALL, BROAD, LONG = 0, 1, 3                      # leaf_trees' cells
PINE, BIRCH, THORN, OAKL = 0, 1, 2, 3             # leaf_north's cells
FERN = (0.004, 0.002, 0.236, 0.498); VINE = (0.256, 0.004, 0.494, 0.498)


# the web game's trees: env_spray.py's leaf sprays, airier than the drawn ones, so more of them and a little smaller
SPRAY = False


def mats():
    if SPRAY:
        for old, new in (('trees.Leaf', 'spray_trees'), ('trees.North', 'spray_north'), ('veg.LeafB', 'spray_biome')):
            if bpy.data.materials.get(old): bpy.data.materials[old].name = old + '.drawn'
        return dict(tree=C.texset('trees.Leaf', 'spray_trees', alpha_clip=True, double=True, tint=True), north=C.texset('trees.North', 'spray_north', alpha_clip=True, double=True, tint=True),
                    biome=C.texset('veg.LeafB', 'spray_biome', alpha_clip=True, double=True, tint=True), bark=C.texset('trees.Bark', 'bark_trees', tint=True),
                    barkB=C.texset('veg.BarkB', 'bark_biome', tint=True), oldbark=C.texset('veg.Bark', 'tree_bark', tint=True))
    return dict(tree=C.texset('trees.Leaf', 'leaf_trees', alpha_clip=True, double=True, tint=True),
                north=C.texset('trees.North', 'leaf_north', alpha_clip=True, double=True, tint=True),
                biome=C.texset('veg.LeafB', 'leaf_biome', alpha_clip=True, double=True, tint=True),
                bark=C.texset('trees.Bark', 'bark_trees', tint=True), barkB=C.texset('veg.BarkB', 'bark_biome', tint=True),
                oldbark=C.texset('veg.Bark', 'tree_bark', tint=True))


def sm(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def az(a, el=0.0):
    a, el = math.radians(a), math.radians(el)
    return Vector((math.cos(a) * math.cos(el), math.sin(a) * math.cos(el), math.sin(el)))


class Tree:
    def __init__(self, name, seed, leaf='tree', bark='bark', kind='tree', what='', green=(1, 1, 1), young=None):
        # green: the kind's own colour; young: the colour of its young leaves, on some boughs' tops
        self.name, self.seed, self.leaf, self.bark, self.kind, self.what, self.green, self.young = name, seed, leaf, bark, kind, what, green, young
        self.r = np.random.default_rng(seed); self.wood = []; self.fins = []; self.cl = []; self.cards = []; self.strips = []

    # ---- wood
    def tube(self, pts, radii, column, seg=6, lod=1, tint=(1, 1, 1)):
        """lod 1: in both levels; 0: in the full one only"""
        self.wood.append(([Vector(p) for p in pts], list(radii), column, seg, lod, tint))
        return [Vector(p) for p in pts]

    def limb(self, p0, d, L, r0, column, n=4, droop=0.0, wob=0.12, seg=6, lod=1, r1=0.3, tint=(1, 1, 1)):
        """a limb that wanders; droop bends it down (less than nothing: up)"""
        pts = [Vector(p0)]; d = Vector(d).normalized()
        for i in range(n):
            d = (d + Vector((self.r.normal(0, wob), self.r.normal(0, wob), self.r.normal(0, wob * 0.6) - droop / n))).normalized()
            pts.append(pts[-1] + d * L / n)
        return self.tube(pts, self.taper(r0, r1, n), column, seg, lod, tint)

    @staticmethod
    def taper(r0, r1, n):
        """a limb's radii: down to r1 of the first, and its very end a point, not a cut"""
        return [r0 * (1 - (1 - r1) * i / n) * (0.25 if i == n else 1) for i in range(n + 1)]

    def reach(self, p0, p1, r0, column, lift=0.5, n=4, seg=5, lod=1, r1=0.35):
        """a limb from p0 to p1 that rises first (lift: the share of the height gained in its first half)"""
        p0, p1 = Vector(p0), Vector(p1); m = p0.lerp(p1, 0.42); m.z = p0.z + (p1.z - p0.z) * (0.42 + lift); L = (p1 - p0).length * 0.03
        pts = [p0 * (1 - t) ** 2 + m * 2 * t * (1 - t) + p1 * t * t + (Vector(self.r.normal(0, L, 3)) if 0 < i < n else Vector()) for i, t in ((i, i / n) for i in range(n + 1))]
        return self.tube(pts, self.taper(r0, r1, n), column, seg, lod)

    def fin(self, a, r, h, out, thick, column):
        """a buttress: a thin wing from the trunk (r wide) at height h down to `out` from its middle"""
        self.fins.append((a, r, h, out, thick, column))

    # ---- leaves
    def bough(self, c, r, rz=None, n=24, cell=SMALL, size=None, tint=(1, 1, 1), bottom=-0.35, lay=0.55):
        """a clump of n cards on the skin of an ellipsoid (r wide, rz high)"""
        c = Vector(c); rz = rz or r * 0.72; size = size or r * 1.05; q = self.r
        self.cl.append((c, r * 0.94, rz, int(round(n * 0.74)), cell, size * 0.88, tint, bottom, lay))
        if r > 1.1:      # with three smaller ones on its flanks, so no two boughs are alike and the outline is ragged
            a0 = q.random() * 360
            for k in range(3):
                k_ = 0.42 + 0.16 * q.random(); o = az(a0 + k * 120 + q.normal(0, 22)); at = c + Vector((o.x, o.y, 0)) * r * (0.80 + 0.22 * q.random()) + Z * rz * q.uniform(-0.45, 0.55)
                self.cl.append((at, r * k_, max(rz * k_, 0.3), max(3, int(round(n * 0.17))), cell, size * 0.62, tint, bottom, lay))

    def card(self, c, right, up, w, h, uv, tint=(1, 1, 1), nrm=None, lod=1, k=None):
        """one card, its middle at c; k: the shade at its four corners"""
        self.cards.append((Vector(c), Vector(right).normalized(), Vector(up).normalized(), w, h, uv, tint, nrm, lod, k))

    def curtain(self, top, a, w, h, tint=(1, 1, 1), lod=1):
        d = az(a); s = 1 if self.r.random() < 0.5 else -1
        self.card(Vector(top) - Z * h / 2, d, Z, w, h, VINE, tint, (d.cross(Z) * s + Z * 0.5).normalized(), lod)

    def frond(self, p0, a, el, L, W, droop, uv=FERN, seg=5, tint=(1, 1, 1)):
        self.strips.append((Vector(p0), a, el, L, W, droop, uv, seg, tint))

    # ---- the mesh
    def build(self, M):
        c, root = C.asset(self.name, CAT)
        P = [q[0] for q in self.cl] or [Vector((0, 0, 1))]; ctr = sum(P, Vector()) / len(P)
        top = max((q[0].z + q[2] for q in self.cl), default=1); low = min((q[0].z - q[2] for q in self.cl), default=0)
        rim = max(((q[0] - ctr).to_2d().length + q[1] for q in self.cl), default=1); cr = max(rim, (top - low) / 2, 0.5)
        info = {}; full = None
        for lod in (0, 1):
            G = V.Geo(); rng = np.random.default_rng(self.seed + 1000)
            for pts, radii, column, seg, keep, tint in self.wood:
                if lod > keep:
                    continue
                if lod and len(pts) > 4:      # every other point, and the last
                    k = list(range(0, len(pts), 2)); k = k if k[-1] == len(pts) - 1 else k + [len(pts) - 1]
                    pts, radii = [pts[i] for i in k], [radii[i] for i in k]
                n0, v0 = len(G.UV), len(G.T)
                whole = self.bark == 'oldbark'      # (a picture of its own, not one of four columns)
                V.tube(G, pts, radii, max(3, seg if lod == 0 else (seg + 1) // 2), 0, tint, uscale=max(1, round(6.28 * max(radii))) if whole else 1.0, vscale=1.0 if whole else max(2.6, 3.4 * max(radii)))
                u0 = column * 0.25 + 0.006; off = (pts[0].x * 0.37 + pts[-1].y * 0.61 + pts[-1].z * 0.29) % 1.0      # each starts elsewhere in the picture
                if not whole:
                    G.UV[n0:] = [(u0 + u * 0.238, v + off) for u, v in G.UV[n0:]]
                for i in range(v0, len(G.T)):      # the wood in the crown's shade
                    s = 1 - 0.42 * sm(low - 1, low + 0.35 * (top - low), G.V[i][2]) if self.cl else 1
                    G.T[i] = tuple(t * s for t in G.T[i])
            for f in self.fins:
                self._fin(G, f, 4 if lod == 0 else 2)
            for q in self.cl:
                self._bough(G, q, lod, rng, ctr, low, top, rim, cr)
            for p, right, up, w, h, uv, tint, nrm, keep, k in self.cards:
                if lod > keep:
                    continue
                tint = tuple(x * y for x, y in zip(tint, self.green))
                n = nrm or ((p - ctr).normalized() * 0.6 + Z * 0.6).normalized(); v0 = len(G.T)
                V.card(G, p - up * h / 2, right, up, w, h, uv, 1, tint, [n])
                for j, i in enumerate(range(v0, len(G.T))):
                    s = k[j] if k else 0.62 + 0.38 * sm(low, top, G.V[i][2])
                    G.T[i] = tuple(t * s for t in G.T[i])
            for s in self.strips:
                self._frond(G, s, lod)
            o = G.obj(f'{self.name}.{self.name}_LOD{lod}', c, root, [M[self.bark], M[self.leaf]])
            if lod:
                o['default_hidden'] = 1
                o.hide_set(True); o.hide_render = True
            info['LOD%d' % lod] = G.tris()
            full = full or G
        H = max(v[2] for v in full.V); R = max(math.hypot(v[0], v[1]) for v in full.V)
        root['kind'] = self.kind; root['height_m'] = round(H, 1)
        info.update(height=round(H, 1), radius=round(R, 1), what=self.what)
        return info

    def _bough(self, G, q, lod, rng, ctr, low, top, rim, cr):
        c, r, rz, n, cell, size, tint, bottom, lay = q
        if SPRAY: n, size = int(round(n * 2.1)), size * 0.9
        m, k = (n, 1.0) if lod == 0 else (max(2, int(round(n * (0.34 if SPRAY else 0.4)))), 1.42)
        turn = rng.random() * 6.28; ga = math.pi * (3 - math.sqrt(5)); hue = 1 + 0.05 * rng.normal(); lum = 1 + 0.07 * rng.normal(); l1, l2 = rng.random(2) * 6.28
        u0, v0, u1, v1 = V.cell_uv(cell)
        for i in range(m):
            z = 1 - (1 - bottom) * (i + 0.5) / m; h = math.sqrt(max(0, 1 - z * z)); a = turn + i * ga
            d = Vector((math.cos(a) * h, math.sin(a) * h, z))
            lobe = 1 + (0.17 * math.sin(3 * a + l1 + 2 * z) + 0.10 * math.sin(5 * a + l2 - 3 * z)) * (1 if r > 1.1 else 0.6); spray = i % 4 == 3 and z < 0.9
            p = c + Vector((d.x * r, d.y * r, d.z * rz)) * ((0.74 if r > 1.1 else 0.6) - 0.1 * lod) * lobe
            f = (Vector((d.x / r, d.y / r, d.z / rz)).normalized() * lay * 1.6 + Vector(rng.normal(0, 0.4, 3))).normalized()
            q_ = math.radians(52) * h * h * (1 if i % 2 else -1); f = Vector((f.x * math.cos(q_) - f.y * math.sin(q_), f.x * math.sin(q_) + f.y * math.cos(q_), f.z + 0.25)).normalized()
            up = f.cross(Vector(rng.normal(0, 1, 3))).normalized()
            if up.z < 0:
                up = -up
            right = up.cross(f).normalized(); s = size * k * (0.82 + 0.36 * rng.random()); g = lum * (0.86 + 0.28 * rng.random())
            if spray:      # its foot in the bough, its tip out and a little up; seen from the side and from above
                up = (Vector((d.x, d.y, d.z * 0.7)) + Z * rng.uniform(-0.1, 0.45)).normalized(); f = (Z * rng.uniform(0.3, 1.0) + Vector(rng.normal(0, 0.45, 3))).normalized(); right = up.cross(f).normalized()
                s *= rng.uniform(0.55, 1.0); p = c + Vector((d.x * r, d.y * r, d.z * rz)) * lobe * rng.uniform(0.86, 1.04)
            tn = self.young if self.young and z > 0.25 and lum > 1.02 and rng.random() < 0.6 else self.green; tn = [x * y for x, y in zip(tint, tn)]
            pts = [p - right * s / 2 - up * s / 2, p + right * s / 2 - up * s / 2, p + right * s / 2 + up * s / 2, p - right * s / 2 + up * s / 2]
            T = []; N = []
            for w in pts:
                e = w - c; e = Vector((e.x / r, e.y / r, e.z / rz))
                sh = 0.50 + 0.62 * sm(-0.75, 0.85, e.z)                                     # the bough: its top light, its underside dark
                sh *= 0.74 + 0.30 * sm(low, top, w.z)                                       # the crown: the same,
                sh *= 1 - 0.20 * sm(0.62, 1.05, (w - ctr).to_2d().length / rim)             # and darker to its rim,
                sh *= 0.78 + 0.22 * sm(0.2, 0.75, (w - ctr).length / cr)                    # and inside
                T.append((tn[0] * sh * g * hue, tn[1] * sh * g, tn[2] * sh * g / hue))
                N.append((e.normalized() * 0.75 + (w - ctr) / cr * 0.4 + Z * 0.35).normalized())
            G.add(pts, [(0, 1, 2, 3)], [((u0, v0), (u1, v0), (u1, v1), (u0, v1))], T, N, 1)

    def _fin(self, G, f, n):
        a, r, h, out, th, column = f
        d = az(a); s = d.cross(Z); u0 = column * 0.25 + 0.006; A = []
        for i in range(n + 1):
            t = i / n
            A.append((r * 0.62 + (out - r * 0.62) * t ** 1.7, h * (1 - t) ** 1.5 - 0.5 * t ** 4, (1 - 0.45 * t) * th))
        wave = lambda x: 0.10 * math.sin(x * 2.1 + a)
        # each side is a sheet from inside the trunk to the edge; the ground closes it
        for sd in (-1, 1):
            Vv, N, F, U = [], [], [], []
            for x, z, w in A:
                Vv += [d * (r * 0.45) + s * sd * th * 1.1 + Z * z, d * x + s * (sd * w * 0.35 + wave(x)) + Z * z]
                N += [(s * sd + d * 0.2).normalized()] * 2
            uv = lambda k: (u0 + min(0.238, (Vv[k] - d * r * 0.45).to_2d().length / 7 * 0.238), Vv[k].z / 3.4)
            for i in range(n):
                q = (2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2); q = q if sd < 0 else q[::-1]
                F.append(q); U.append(tuple(uv(k) for k in q))
            G.add(Vv, F, U, [(0.92, 0.92, 0.92)] * len(Vv), N, 0)
        Vv, N, F, U = [], [], [], []
        for x, z, w in A:
            Vv += [d * x + s * (-w * 0.35 + wave(x)) + Z * z, d * x + s * (w * 0.35 + wave(x)) + Z * z]
            N += [(d * 0.6 + Z * 0.7).normalized()] * 2
        for i in range(n):
            q = (2 * i + 1, 2 * i, 2 * i + 2, 2 * i + 3)
            F.append(q); U.append(tuple((u0 + 0.03 * (k % 2), Vv[k].z / 3.4) for k in q))
        G.add(Vv, F, U, [(1, 1, 1)] * len(Vv), N, 0)

    def _frond(self, G, s, lod):
        p, a, el, L, W, droop, uv, seg, tint = s
        seg = seg if lod == 0 else 2; side = az(a + 90); e = math.radians(el); p = p.copy(); sub = 30 // seg
        Vv, N, T = [], [], []
        for i in range(seg + 1):
            t = i / seg; k = 0.72 + 0.42 * sm(0, 0.8, t)
            Vv += [p - side * W / 2, p + side * W / 2]; N += [(az(a) * 0.5 * (1 - t) + Z).normalized()] * 2; T += [tuple(c * k for c in tint)] * 2
            if i < seg:
                for j in range(sub):      # (the bend is the same however many pieces it is drawn with)
                    b = e - math.radians(droop) * (i + (j + 0.5) / sub) / seg
                    p = p + (az(a) * math.cos(b) + Z * math.sin(b)) * L / seg / sub
        u0, v0, u1, v1 = uv; v = lambda i: v0 + (v1 - v0) * i / seg
        F = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(seg)]
        G.add(Vv, F, [((u0, v(i)), (u1, v(i)), (u1, v(i + 1)), (u0, v(i + 1))) for i in range(seg)], T, N, 1)


# ================================================================ the tropical ones
def giant():
    t = Tree('tree_giant', 1101, what='a giant that stands above the forest: buttress roots, a bare trunk, a flat broken crown', green=(1.05, 1.0, 0.95)); r = t.r
    t.tube([(0, 0, -0.6), (0.1, 0, 5), (0.3, 0.1, 14), (0.2, 0.4, 23), (0.6, 0.5, 30), (0.9, 0.4, 35)], [1.25, 1.05, 0.92, 0.82, 0.66, 0.4], PALE, 10)
    for k in range(6):
        t.fin(k * 60 + r.normal(0, 9), 1.1, 5.2 + 2.4 * r.random(), 3.6 + 1.6 * r.random(), 0.34, PALE)
    # tall limbs and low ones, one broken off, a gap beside it
    for a, z, el, L, live in ((5, 28.5, 38, 13, 1), (62, 31, 48, 12, 1), (118, 27.5, 24, 13.5, 1), (170, 32, 58, 11.5, 1), (222, 29.5, 34, 12.5, 1), (315, 31.5, 42, 12.5, 1), (268, 26, 30, 6, 0)):
        b = t.limb((0.4, 0.3, z), az(a, el), L, 0.42, PALE if live else DEAD, 4, 0.25, 0.10, 6)
        if not live:
            t.limb(b[2], az(a + 40, 50), 2.5, 0.14, DEAD, 2, seg=4, lod=0)
            continue
        for j, s in ((2, -1), (3, 1), (3, -1)):
            q = t.limb(b[j], az(a + s * (38 + 14 * r.random()), 28 + 16 * r.random()), 4.6 + 1.6 * r.random(), 0.17, PALE, 3, 0.1, seg=4)
            t.bough(q[-1] + Z * 0.5, 2.7 + 0.7 * r.random(), 1.65, 20)
        t.bough(b[-1] + Z * 0.7, 3.6 + 0.6 * r.random(), 2.0, 26)
    for a, d, z in ((20, 1.0, 39.4), (95, 4.6, 38.2), (200, 4.8, 39.6), (330, 5.0, 38.4)):
        e = Vector((0.8, 0.5, 0)) + az(a) * d + Z * z; t.reach((0.8, 0.4, 34), e, 0.24, PALE, 0.2, 3, 4, 0); t.bough(e, 3.0, 1.7, 20)
    return t


def umbrella():
    t = Tree('tree_umbrella', 1201, what='an umbrella: a slim trunk under one wide thin dome', green=(1.42, 1.18, 0.75)); r = t.r
    top = t.tube([(0, 0, -0.5), (0.1, 0.1, 6), (0.5, 0.0, 12), (0.5, 0.2, 17)], [0.55, 0.42, 0.36, 0.3], PALE, 8)[-1]
    for k in range(5):       # (no two of a height or a reach)
        t.fin(k * 72 + 20 + 9 * (k % 2), 0.45, 2.0 + 1.3 * (k * 0.618 % 1), 1.25 + 0.7 * (k * 0.382 % 1), 0.17, PALE)
    # a thin dome: a middle, a ring of six and a ring of eleven, each bough on a limb of its own
    for n, R, z, rad, a0 in ((1, 0, 25.2, 2.9, 0), (6, 5.0, 24.5, 2.8, 10), (11, 9.7, 22.4, 2.7, 0)):
        for k in range(n):
            e = az(a0 + k * 360 / n + r.normal(0, 5)) * (R + r.normal(0, 0.5)) + Vector((0.5, 0.2, z + r.normal(0, 0.25)))
            t.reach(top - Z * (0.5 * (k % 4)), e, 0.17 if n > 6 else 0.13, PALE, -0.12, 4, 5 if n > 6 else 4, 1 if n > 6 and k % 2 == 0 else 0); t.bough(e, rad, 0.95, 17, lay=0.8)
    return t


def pole():
    t = Tree('tree_pole', 1301, what='a pole: very tall and slim, a small crown of broad leaves', green=(0.95, 1.08, 1.45)); r = t.r
    t.tube([(0, 0, -0.4), (0.15, 0, 6), (-0.1, 0.2, 12), (0.1, 0.1, 18), (0.2, 0, 23)], [0.26, 0.2, 0.17, 0.14, 0.05], PALE, 7)
    for k in range(6):
        b = t.limb((0.1, 0.1, 17.5 + k * 0.9), az(k * 137, 35 + 5 * k), 2.3 - 0.18 * k, 0.05, PALE, 2, seg=4, lod=0)
        t.bough(b[-1], 1.35, 0.95, 18, BROAD, 1.7)
    t.bough((0.2, 0, 23.6), 1.3, 1.2, 16, BROAD, 1.7)
    return t


def spreading():
    t = Tree('tree_spreading', 1401, what='low and very wide, on heavy level limbs', green=(0.92, 0.94, 0.85), young=(2.1, 1.0, 0.75)); r = t.r
    t.tube([(0, 0, -0.5), (0, 0.1, 1.2), (0.1, 0, 3.0)], [1.15, 0.85, 0.8], BROWN, 10)
    for k in range(7):
        a = k * 51.4 + r.normal(0, 8); L = 9.5 + 3 * r.random(); s = 1 if k % 2 else -1
        b = t.limb((0.1, 0, 2.6 + 0.4 * r.random()), az(a, 34), L, 0.42, BROWN, 5, 0.55, 0.12, 7, r1=0.22)
        t.bough(b[-1] + Z * 0.7, 2.9, 1.35, 24)
        q = t.limb(b[3], az(a + 35 * s, 30), 4.4, 0.16, BROWN, 3, 0.2, seg=4); t.bough(q[-1] + Z * 0.7, 2.7, 1.3, 22)
        q = t.limb(b[2], az(a - 25 * s, 58), 4.2, 0.18, BROWN, 3, 0.2, seg=4); t.bough(q[-1] + Z * 0.6, 2.9, 1.4, 22)
    t.bough((0.2, 0.3, 10.3), 3.2, 1.4, 22)
    return t


def forked():
    t = Tree('tree_forked', 1501, what='a fork: two leaning stems, each with a round crown of its own', green=(1.12, 1.1, 1.65)); r = t.r
    p = t.tube([(0, 0, -0.5), (0.1, 0, 2), (0.1, 0.1, 4.2)], [0.6, 0.48, 0.46], BROWN, 9)[-1]
    for a, L, el, n in ((15, 13.0, 62, 7), (190, 8.8, 48, 5)):
        b = t.limb(p, az(a, el), L, 0.36, BROWN, 5, -0.35, 0.05, 7, r1=0.4)
        for k in range(n):       # each bough leaves the stem at a height of its own and ends inside its leaves
            h = k % 3; e = b[-2] + az(a + k * 360 / n, 25 + 20 * (k % 2)) * 3.4 + Z * (0.6 + 0.9 * (k % 2))
            t.reach(b[-3].lerp(b[-2], 0.45 + 0.5 * h) if h < 2 else b[-2].lerp(b[-1], 0.4), e, 0.13, BROWN, 0.12, 2, 4)
            t.bough(e, 2.0 + 0.4 * r.random(), 1.65, 22)
        t.reach(b[-1], b[-1] + Z * 2.4 + az(a) * 0.4, 0.12, BROWN, 0.1, 2, 5); t.bough(b[-1] + Z * 2.6, 2.3, 1.8, 24)
    return t


def leaning():
    t = Tree('tree_leaning', 1601, what='a leaning trunk, its crown far out to one side', green=(1.35, 1.22, 0.7)); r = t.r
    b = t.tube([(0, 0, -0.5), (0.7, 0, 1.6), (2.6, 0.2, 4.4), (5.0, 0.1, 6.9), (6.9, 0.3, 9.6), (7.5, 0.2, 12.2)], [0.5, 0.4, 0.34, 0.28, 0.2, 0.08], PALE, 8)
    for j, a, el, L in ((3, -35, 10, 4.2), (3, 50, 15, 3.8), (4, 0, 15, 4.6), (4, 110, 30, 3.4), (4, -100, 30, 3.4), (5, 40, 40, 2.6), (5, 200, 45, 2.6), (5, 300, 35, 2.8), (4, 55, 35, 3.6)):
        q = t.limb(b[j], az(a, el), L, 0.12, PALE, 3, seg=4); t.bough(q[-1] + Z * 0.4, 2.1 + 0.3 * r.random(), 1.2, 22, BROAD, 2.2)
    q = t.limb(b[2], az(170, 60), 2.6, 0.09, PALE, 2, seg=4); t.bough(q[-1], 1.2, 0.8, 12, BROAD, 1.6)
    return t


def fig():
    t = Tree('tree_fig', 1701, what='a strangler fig: a cage of roots for a trunk, hanging roots and props under a wide dark crown', green=(0.72, 0.78, 0.85)); r = t.r
    for k in range(8):      # the cage
        a = k * 45
        t.tube([az(a + 70 * s) * (1.9 - 1.0 * sm(0, 0.35, s) + 0.12 * math.sin(k * 2 + 7 * s)) + Z * (-0.5 + 11.5 * s) for s in np.linspace(0, 1, 6)],
               [0.38, 0.30, 0.26, 0.25, 0.24, 0.2], PALE, 6)
    for k in range(5):
        a = k * 72 + 15; t.tube([az(a) * 0.95 + Z * 2.0, az(a + 60) * 1.05 + Z * 4.6, az(a + 100) * 0.95 + Z * 7.4], [0.14, 0.13, 0.12], PALE, 4, lod=0)
    dark = (0.9, 0.97, 0.9)
    for k in range(9):
        a = k * 40 + r.normal(0, 7); L = 8.0 + 3.0 * r.random()
        b = t.limb((0, 0, 9.6 + 1.2 * r.random()), az(a, 40), L, 0.34, PALE, 4, 0.5, 0.1, 6); t.bough(b[-1] + Z * 0.4, 2.9, 1.7, 22, BROAD, 2.7, dark)
        q = t.limb(b[2], az(a + 20, 62), 5.0, 0.16, PALE, 3, seg=4); t.bough(q[-1] + Z * 0.4, 3.0, 1.9, 20, BROAD, 2.7, dark)
        if k % 3 == 0:      # a prop
            g = b[3]; t.tube([g, g + Vector((0.15, 0.1, -g.z * 0.55)), Vector((g.x + 0.25, g.y, -0.4))], [0.09, 0.13, 0.24], PALE, 5)
        for j in range(3):      # hanging roots
            g = b[2 + j % 2].lerp(b[3 + j % 2], r.random()); h = 2.5 + (g.z - 4.5) * r.random()
            t.tube([g, g + Vector((r.normal(0, 0.15), r.normal(0, 0.15), -h))], [0.045, 0.02], PALE, 3, lod=0)
    for k in range(3):
        t.bough(az(k * 120) * 2.2 + Z * 19.3, 3.0, 1.9, 22, BROAD, 2.7, dark)
    return t


def vines():
    t = Tree('tree_vines', 1801, what='a tall narrow tree hung with vines from top to foot', green=(0.86, 1.0, 0.9)); r = t.r
    t.tube([(0, 0, -0.5), (0.1, 0, 7), (0.4, 0.2, 14), (0.3, 0.3, 21), (0.5, 0.2, 27)], [0.75, 0.55, 0.46, 0.34, 0.12], FIBRE, 9)
    for k in range(4):
        t.fin(k * 90 + 40, 0.6, 2.4, 1.9, 0.2, FIBRE)
    for k in range(11):
        z = 11.5 + 1.45 * k; a = k * 137.5; L = 3.9 - 0.16 * k + 0.8 * r.random()
        b = t.limb((0.3, 0.2, z), az(a, 25), L, 0.15, FIBRE, 3, 0.1, seg=4); t.bough(b[-1] + Z * 0.5, 1.9 + 0.3 * r.random(), 1.3, 20)
        for j in range(2):
            t.curtain(b[-1 - j] + Z * 0.2 + az(a + 90) * r.normal(0, 0.5), a + 90 * j + r.normal(0, 25), 2.6, min(4.5 + 5.0 * r.random(), z - 1), (0.95, 1, 0.9))
    for k in range(5):
        t.curtain(az(k * 72) * 0.75 + Z * (6.5 + 3 * r.random()), k * 72 + 90, 1.7, 6.0, (0.85, 0.92, 0.8))
    t.bough((0.5, 0.2, 28.0), 2.0, 1.7, 20)
    return t


def stilt():
    t = Tree('tree_stilt', 1901, what='on stilt roots, long narrow leaves in brushes at the ends of the branches'); r = t.r
    for k in range(10):
        a = k * 36 + r.normal(0, 8); z = 1.7 + 1.9 * r.random(); o = 1.4 + 1.3 * z / 3.6 + 0.4 * r.random()
        t.tube([Z * z, az(a) * o * 0.62 + Z * z * 0.72, az(a) * o - Z * 0.4], [0.075, 0.085, 0.075], FIBRE, 5, lod=1 if k % 2 == 0 else 0)
    p = t.tube([(0, 0, 1.6), (0.1, 0.1, 4.2), (0.0, 0.0, 6.6)], [0.17, 0.2, 0.17], FIBRE, 7)[-1]; ends = []
    for k in range(4):
        b = t.limb(p - Z * 0.5 * k, az(k * 95, 42), 2.8, 0.12, FIBRE, 3, -0.5, 0.06, 5)
        for s in (-1, 1):
            ends.append(t.limb(b[-1], az(k * 95 + 42 * s, 52), 1.9 + 0.7 * r.random(), 0.08, FIBRE, 2, -0.3, seg=4)[-1])
    ends.append(t.limb(p, az(20, 85), 4.2, 0.12, FIBRE, 3, seg=5)[-1])
    for e in ends:
        t.bough(e + Z * 0.1, 1.0, 0.85, 11, LONG, 2.3, (1, 1, 0.95), -0.5, 0.35)
    return t


def fern_tree():
    t = Tree('tree_fern', 2001, kind='palm', what='a tree fern: a dark trunk and a wheel of lacy fronds'); r = t.r
    p = t.tube([(0, 0, -0.4), (0.1, 0, 1.5), (0.3, 0.1, 3.4), (0.4, 0.1, 5.2)], [0.3, 0.17, 0.15, 0.2], FIBRE, 8)[-1]
    for k in range(17):
        t.frond(p, k * 137.5, 58 - 3.0 * k, 3.5 + 0.5 * r.random(), 1.35, 74, tint=(0.95 - 0.012 * k, 1.0 - 0.01 * k, 0.9))
    for k in range(6):
        t.frond(p - Z * 0.15, k * 60 + 20, -48, 2.4, 0.9, 35, tint=(1.05, 0.72, 0.5))
    return t


def tiered():
    t = Tree('tree_tiered', 2101, what='in storeys: flat tiers of leaves one above the other round a straight trunk', green=(0.80, 0.98, 1.3), young=(1.9, 1.05, 0.8)); r = t.r
    t.tube([(0, 0, -0.5), (0, 0.05, 7), (0.1, 0, 14), (0.05, 0, 20.5)], [0.42, 0.3, 0.2, 0.05], PALE, 8)
    # storeys of uneven reach and distance, each tilted its own way, one with a gap, one a stump of itself
    for z, R, n, tilt, to, gap in ((5.6, 4.9, 6, 8, 70, 2), (8.3, 6.2, 8, 5, 200, None), (12.4, 4.6, 6, 11, 320, 4), (14.3, 2.4, 3, 6, 120, None), (17.2, 3.6, 6, 9, 20, 1)):
        for k in range(n):
            a = k * 360 / n + z * 23 + r.normal(0, 13); L = (R - 1.2) * (0.72 + 0.42 * r.random()); el = 10 + tilt * math.cos(math.radians(a - to)) * 1.6
            b = t.limb((0, 0, z - 0.5 + r.normal(0, 0.25)), az(a, el), L * (0.45 if k == gap else 1), 0.10, PALE if k != gap else DEAD, 3, -0.05, 0.07, 4)
            if k == gap:
                continue
            t.bough(b[-1] + Z * 0.15, 1.5 + 0.5 * r.random(), 0.6, 14, BROAD, 1.9, lay=0.9)
            if R > 4:
                t.bough(b[1] + Z * 0.3, 1.4, 0.5, 6, BROAD, 1.8, lay=0.9)
    t.bough((0.05, 0, 20.0), 1.5, 0.8, 14, BROAD, 1.6)
    return t


def young_a():
    t = Tree('tree_young_a', 2201, what='a young forest tree, slim, its boughs still low'); r = t.r
    t.tube([(0, 0, -0.3), (0.1, 0, 4), (0.05, 0.1, 9.4)], [0.13, 0.09, 0.03], PALE, 6)
    for k in range(9):
        b = t.limb((0.07, 0.03, 2.7 + 0.78 * k), az(k * 137.5, 30), 1.75 - 0.13 * k, 0.035, PALE, 2, seg=3, lod=0)
        t.bough(b[-1], 0.95, 0.7, 13, SMALL, 1.35, (1.12, 1.12, 0.95))
    t.bough((0.05, 0.1, 9.5), 0.7, 0.9, 10, SMALL, 1.2, (1.15, 1.15, 0.95))
    return t


def young_b():
    t = Tree('tree_young_b', 2301, what='a sapling of three stems, broad pale leaves')
    for a, L in ((20, 5.2), (150, 4.2), (270, 3.4)):
        b = t.limb((0, 0, -0.2), az(a, 74), L, 0.055, PALE, 4, -0.05, 0.06, 5)
        for j in (2, 3, 4):
            t.bough(b[j] + az(a + j * 100) * 0.35, 0.8, 0.6, 9, BROAD, 1.35, (1.15, 1.15, 0.9))
    return t


def dead():
    t = Tree('tree_dead', 2401, what='a dead standing trunk, silver, its top broken')
    t.tube([(0, 0, -0.5), (0.1, 0, 4), (0.5, 0.2, 9), (0.7, 0.1, 14), (1.1, 0.2, 17.6), (1.3, 0.1, 19.4)], [0.72, 0.5, 0.4, 0.3, 0.2, 0.03], DEAD, 8)
    for k in range(5):
        t.fin(k * 72 + 9, 0.55, 1.7, 1.6, 0.18, DEAD)
    for z, a, el, L in ((8.2, 30, 32, 4.6), (10.4, 200, 40, 5.4), (12.6, 100, 36, 3.6), (14.4, 310, 50, 4.4), (15.6, 165, 45, 2.4), (6.0, 275, 15, 1.4)):
        b = t.limb((0.55, 0.15, z), az(a, el), L, 0.23, DEAD, 4, -0.2, 0.2, 5, r1=0.25)
        if L > 3:
            for j, s in ((2, 1), (3, -1)):
                c = t.limb(b[j], az(a + 55 * s, el + 15), L * 0.5, 0.10, DEAD, 3, -0.1, 0.25, 3, r1=0.2)
                t.limb(c[1], az(a - 20 * s, el + 30), L * 0.24, 0.05, DEAD, 2, 0, 0.2, 3, lod=0, r1=0.2)
    return t


# ================================================================ oak, spruce, pine, birch, acacia
def oak_old():
    t = Tree('tree_oak_old', 3101, 'north', what='an old oak: squat, a huge bole, crooked limbs, one of them dead'); r = t.r
    t.tube([(0, 0, -0.5), (0.1, 0, 1), (0.0, 0.2, 2.6), (0.2, 0.1, 4.0)], [1.45, 1.05, 0.98, 0.85], BROWN, 11)
    for a, z, el, L in ((10, 3.2, 25, 8.5), (80, 3.6, 45, 7.5), (150, 3.0, 18, 8.8), (225, 3.8, 50, 7.0), (300, 3.4, 30, 8.0)):
        b = t.limb((0.1, 0.1, z), az(a, el), L, 0.46, BROWN, 5, -0.15, 0.24, 7, r1=0.25); t.bough(b[-1] + Z * 0.5, 2.5, 1.7, 26, OAKL)
        for j, s in ((3, 1), (3, -1), (2, 1)):
            q = t.limb(b[j], az(a + 48 * s, 48), 3.2, 0.16, BROWN, 3, 0, 0.2, 4); t.bough(q[-1] + Z * 0.3, 2.0 + 0.4 * r.random(), 1.45, 19, OAKL)
    b = t.limb((0.1, 0.1, 3.9), az(265, 58), 9.0, 0.3, DEAD, 5, 0, 0.22, 5, r1=0.15)
    t.limb(b[3], az(230, 50), 2.6, 0.09, DEAD, 3, 0, 0.2, 3); t.limb(b[2], az(320, 40), 2.2, 0.08, DEAD, 3, 0, 0.2, 3)
    for a, d, z in ((40, 1.2, 11.4), (110, 4.0, 10.4), (190, 3.6, 10.6), (350, 4.2, 9.8), (60, 5.2, 8.8)):
        e = az(a) * d + Z * z; t.reach((0.2, 0.1, 3.8), e, 0.22, BROWN, 0.15, 3, 4, 0); t.bough(e, 2.4, 1.6, 20, OAKL)
    return t


def oak_tall():
    t = Tree('tree_oak_tall', 3201, 'north', what='a forest oak: tall and straight, a narrow high crown'); r = t.r
    t.tube([(0, 0, -0.5), (0.1, 0, 7), (0.3, 0.1, 14), (0.2, 0.2, 22)], [0.7, 0.5, 0.38, 0.1], BROWN, 9)
    for k in range(12):
        L = 3.9 * (1 - 0.03 * k) * (0.8 + 0.35 * r.random()); b = t.limb((0.25, 0.1, 11.0 + 0.95 * k), az(k * 137.5, 38), L, 0.17, BROWN, 3, -0.1, 0.15, 5)
        t.bough(b[-1] + Z * 0.5, 1.95 + 0.3 * r.random(), 1.6, 21, OAKL)
    t.bough((0.2, 0.2, 23.6), 2.0, 1.7, 22, OAKL)
    return t


def _spruce(t, H, zb, R, step, gap=lambda z, a: False, x0=0.0, droop=-24):
    """whorls of boughs from zb to H, R long at the foot; gap(z, azimuth): where one is missing"""
    r = t.r; z = zb; k = 0
    while z < H - 0.7:
        s = (z - zb) / (H - zb); L0 = R * (1 - s) ** 0.8 * (0.85 + 0.3 * r.random()) + 0.3; nb = 6 if s < 0.6 else 5
        for j in range(nb):
            a = j * 360 / nb + k * 40 + r.normal(0, 12); L = L0 * (0.85 + 0.3 * r.random())
            if gap(z, a % 360):
                continue
            d = az(a, droop + 44 * s + r.normal(0, 5)); p0 = Vector((x0, 0, z)); e = p0 + d * L + Z * 0.12 * L; side = az(a + 90)
            if L > 1.0:
                t.tube([p0, p0.lerp(e, 0.55) - Z * 0.05 * L, e], [0.05, 0.035, 0.015], 2, 3, lod=0, tint=(0.6, 0.55, 0.5))
            for m in range(2 if L > 1.5 else 1):
                roll = r.normal(0, 0.3) + (0.75 if m else 0) * (1 if j % 2 else -1); right = side * math.cos(roll) + Z * math.sin(roll)
                h = max(1.0, L * (1.0 if m == 0 else 0.75)); g = 0.95 + 0.14 * r.random()      # dark at the stem, light at the tips
                t.card(p0.lerp(e, 0.58 if m == 0 else 0.42), right, d + Z * r.normal(0.05, 0.1), (1.15 + 0.32 * L) * (1 - 0.15 * m), h * 1.12, V.cell_uv(0), (0.95 * g, g, g),
                       (az(a) * 0.7 + Z * 0.75).normalized(), 1 if m == 0 else 0, (0.62, 0.62, 1.4, 1.4))
        z += step * (1 - 0.25 * s) + r.normal(0, 0.04); k += 1
    for j in range(3):
        t.card(Vector((x0, 0, H - 0.6)), az(j * 60), Z, 0.8, 1.9, V.cell_uv(0), (1, 1.05, 1.05), (az(j * 60 + 90) + Z * 0.6).normalized(), 1, (0.8, 0.8, 1.1, 1.1))


SPRUCE = (0.8, 0.74, 0.68)


def spruce_tall():
    t = Tree('tree_spruce_tall', 3301, 'biome', 'barkB', what='a pillar: very tall, narrow from foot to top')
    t.tube([(0, 0, -0.5), (0, 0, 10), (0.1, 0, 20), (0, 0, 31.4)], [0.5, 0.36, 0.22, 0.03], 2, 8, tint=SPRUCE)
    _spruce(t, 31.8, 3.0, 2.7, 0.98)
    return t


def spruce_broken():
    t = Tree('tree_spruce_broken', 3401, 'biome', 'barkB', what='a storm-worn spruce: ragged, bare on one side, two tops')
    t.tube([(0, 0, -0.5), (0, 0, 6), (0.1, 0, 12), (0.1, 0, 17.6)], [0.42, 0.3, 0.2, 0.03], 2, 8, tint=SPRUCE)
    t.tube([(0.1, 0, 10.5), (1.1, 0.1, 11.6), (1.3, 0, 15.6)], [0.13, 0.11, 0.02], 2, 5, tint=SPRUCE)
    _spruce(t, 18.0, 1.4, 4.6, 0.74, gap=lambda z, a: (4 < z < 12.5 and 150 < a < 265) or t.r.random() < 0.10, droop=-30)
    _spruce(t, 16.0, 12.6, 1.2, 0.7, x0=1.25)
    for z, a in ((5.2, 190), (6.6, 230), (8.3, 175), (9.8, 210), (11.2, 245)):
        t.limb((0, 0, z), az(a, -8), 1.7, 0.05, 2, 2, seg=3, tint=(0.95, 0.9, 0.86))
    return t


def pine_flat():
    t = Tree('tree_pine_flat', 3501, 'north', 'barkB', what='an old pine by the sea: a bent trunk, flat plates of needles')
    b = t.tube([(0, 0, -0.5), (0.5, 0, 2.6), (0.2, 0.3, 5.4), (1.4, 0.3, 8.4), (2.6, 0.2, 10.6), (3.2, 0.3, 12.4)], [0.55, 0.42, 0.36, 0.28, 0.18, 0.06], 1, 9)
    for j, a, el, L, n in ((2, 195, 12, 5.2, 2), (3, 80, 8, 4.4, 2), (3, 300, 14, 4.6, 2), (4, 10, 10, 5.0, 2), (4, 180, 22, 3.6, 1), (5, 120, 10, 2.8, 1), (5, 270, 12, 2.6, 1)):
        q = t.limb(b[j], az(a, el), L, 0.15, 1, 4, -0.2, 0.18, 5); t.bough(q[-1] + Z * 0.35, 1.95, 0.6, 20, PINE, 2.1, lay=0.75)
        if n > 1:
            t.bough(q[2] + az(a + 80) * 1.1 + Z * 0.5, 1.6, 0.55, 14, PINE, 2.0, lay=0.75)
    t.bough(b[-1] + Z * 0.3, 2.1, 0.7, 20, PINE, 2.1, lay=0.75)
    return t


def pine_mast():
    t = Tree('tree_pine_mast', 3601, 'north', 'barkB', what='a mast: a long bare trunk, a small pointed crown at the top'); r = t.r
    t.tube([(0, 0, -0.5), (0.1, 0, 9)], [0.5, 0.36], 2, 9, tint=(0.85, 0.78, 0.72)); t.tube([(0.1, 0, 9), (0.2, 0.1, 18), (0.1, 0, 28.4)], [0.36, 0.25, 0.04], 1, 8)
    for k in range(11):
        b = t.limb((0.15, 0.05, 19.0 + 0.83 * k), az(k * 137.5, 12 + 3 * k), 2.9 - 0.2 * k + 0.5 * r.random(), 0.09, 1, 3, -0.2, 0.12, 4)
        t.bough(b[-1] + Z * 0.25, 1.35 - 0.03 * k, 0.75, 15, PINE, 1.75)
    for k in range(6):
        t.limb((0.12, 0, 11 + 1.3 * k), az(k * 97, -5), 0.9 + 0.6 * r.random(), 0.04, 2, 2, seg=3, lod=0, tint=(0.8, 0.76, 0.72))
    t.bough((0.1, 0, 28.6), 0.95, 0.95, 13, PINE, 1.5)
    return t


def birch_clump():
    t = Tree('tree_birch_clump', 3701, 'north', 'barkB', what='three birch stems from one foot, spreading'); r = t.r
    for a, L, el in ((20, 13.0, 78), (140, 11.0, 69), (265, 11.8, 72)):
        b = t.limb(az(a) * 0.18 - Z * 0.4, az(a, el), L, 0.15, 0, 6, -0.12, 0.05, 6, r1=0.18)
        for j in (3, 4, 5, 6):
            for s in (0, 1):
                q = t.limb(b[j], az(a + j * 95 + 180 * s, 32), 1.5, 0.03, 0, 2, 0.4, seg=3, lod=0); t.bough(q[-1], 1.15 + 0.2 * r.random(), 1.0, 11, BIRCH, 1.6)
        t.bough(b[-1] + Z * 0.5, 1.0, 1.0, 11, BIRCH, 1.5)
    return t


def birch_weeping():
    t = Tree('tree_birch_weeping', 3801, 'north', 'barkB', what='a tall slender birch, leaning a little, its boughs hanging'); r = t.r
    t.tube([(0, 0, -0.5), (0.3, 0, 5), (0.9, 0.1, 10), (1.6, 0.1, 15), (2.0, 0.1, 20)], [0.25, 0.19, 0.14, 0.09, 0.02], 0, 7)
    for k in range(17):
        z = 6.2 + 0.82 * k; q = t.limb((0.42 + 0.105 * (z - 6.2), 0.1, z), az(k * 137.5, 42), 3.0 - 0.11 * k + 0.5 * r.random(), 0.05, 0, 4, 2.1, 0.06, 3)
        t.bough(q[2] + Z * 0.05, 0.95, 0.9, 9, BIRCH, 1.5, lay=0.5)
        for m, dz in ((3, -0.6), (4, -1.5)):      # longer than wide: the hanging twigs
            t.bough(q[m] + Z * dz, 0.8, 1.6, 10, BIRCH, 1.35, lay=0.5)
    t.bough((2.0, 0.1, 19.8), 0.9, 1.3, 12, BIRCH, 1.4)
    return t


def acacia_low():
    t = Tree('tree_acacia_low', 3901, 'north', 'barkB', what='a low thorn tree of many stems, wider than it is high'); r = t.r
    for k in range(6):
        a = k * 60 + r.normal(0, 9); b = t.limb(az(a) * 0.15 - Z * 0.3, az(a, 50), 5.4 + 0.8 * r.random(), 0.13, 2, 4, 0.35, 0.14, 5)
        t.bough(b[-1] + Z * 0.1, 1.75, 0.55, 17, THORN, 1.9, lay=0.8)
        q = t.limb(b[2], az(a + 30, 60), 2.0, 0.05, 2, 2, seg=3); t.bough(q[-1], 1.4, 0.5, 12, THORN, 1.8, lay=0.8)
    return t


def acacia_tall():
    t = Tree('tree_acacia_tall', 4001, 'north', 'barkB', what='a tall thorn tree, two flat plates of leaves one over the other'); r = t.r
    t.tube([(0, 0, -0.5), (0.2, 0, 4), (0.1, 0.1, 8), (0.4, 0.1, 11.6)], [0.4, 0.29, 0.24, 0.14], 2, 8)
    # one main crown and, on a long limb to one side, a smaller one lower down
    for k in range(9):
        a = 40 * k + r.normal(0, 9); q = t.limb((0.2, 0.1, 10.6), az(a, 34), 6.2 * (0.8 + 0.35 * r.random()), 0.13, 2, 4, 0.5, 0.08, 4)
        t.bough(q[-1] + Z * 0.1, 1.9, 0.55, 15, THORN, 2.0, lay=0.85); t.bough(q[2] + az(a + 40) * 0.7 + Z * 0.5, 1.7, 0.45, 10, THORN, 2.0, lay=0.85)
    t.bough((0.4, 0.1, 13.6), 2.0, 0.5, 14, THORN, 2.0, lay=0.85)
    b = t.limb((0.15, 0.05, 5.4), az(205, 38), 5.4, 0.17, 2, 4, 0.25, 0.08, 5)
    for k in range(3):
        q = t.limb(b[-1], az(205 + 95 * (k - 1), 24), 1.9, 0.07, 2, 2, seg=3); t.bough(q[-1] + Z * 0.2, 1.5, 0.45, 11, THORN, 1.8, lay=0.85)
    return t


# ================================================================ the three the woods had before: the rainforest tree in boughs, the others with leaves of a believable size
def _shade(G, e, ctr, P):
    """the last card's four corners: the clump at e lighter on top and dark beneath, the crown the same, and darker to its rim"""
    n = len(G.T); r = P['crown_r'] * 0.36; R = P['crown_r'] * 1.25; h = P['crown_h'] * 0.62; T = G.T[n - 4]
    for i in range(n - 4, n):
        w = Vector(G.V[i]); d = w - ctr
        sh = (0.52 + 0.60 * sm(-1.0, 0.9, (w.z - e.z) / r)) * (0.70 + 0.34 * sm(-0.9, 1.0, d.z / h)) * (1 - 0.20 * sm(0.62, 1.05, d.to_2d().length / R))
        G.T[i] = tuple(t * sh for t in T)


class Releaf:
    """env_veg.build_tree's tree: the same trunk, limbs, cards and so the same outline; other pictures on the cards, and a shade"""
    folder = {'tree_oak': 'biome'}
    def __init__(self, name, P, leaf, cell, tint, what):
        self.name, self.what = name, what; self.P = {**P, 'leaf': leaf, 'cell': cell, 'tint': tint, 'shade': _shade}
    def build(self, M):
        info = V.build_tree(self.name, {**M, 'bark': M['oldbark']}, self.P, cat=CAT); o = bpy.data.objects[f'{self.name}.{self.name}_LOD0']
        H = max(v.co.z for v in o.data.vertices); return dict(info, height=round(H, 1), radius=round(max(math.hypot(v.co.x, v.co.y) for v in o.data.vertices), 1), what=self.what)


def rainforest():
    """as tall and wide as it was, on the same trunk, but its crown in five boughs with dark gaps between"""
    t = Tree('tree_rainforest', 2501, bark='oldbark', what='a rainforest tree: a straight trunk on thin roots, five boughs under one top', green=(0.80, 0.92, 0.80)); r = t.r
    p = t.tube([(0, 0, -0.5), (0.1, 0.05, 5.5), (0.2, -0.05, 11.0), (0.15, 0, 15.0)], [0.62, 0.45, 0.4, 0.3], 0, 10)
    for k in range(5):
        a = k * 72 + 17; t.tube([az(a) * 0.2 + Z * 2.6, az(a) * 1.0 + Z * 0.9, az(a) * 1.9 - Z * 0.15], [0.13, 0.15, 0.09], 0, 4, lod=0)
    # each its own way, length and height; the widest gap between the last and the first
    for a, z, el, L, k in ((12, 11.6, 40, 11.0, 1.05), (78, 12.6, 54, 9.6, 0.9), (150, 11.2, 34, 10.6, 1.0), (212, 13.0, 50, 10.2, 1.1), (286, 12.0, 43, 8.6, 0.85)):
        b = t.limb((0.17, 0, z), az(a, el), L, 0.24, 0, 4, 0.3, 0.07, 6); e = b[-1]
        t.bough(e + Z * 0.6, 3.5 * k, 2.3 * k, 36, BROAD, 3.1)
        for s in (-1, 1):
            q = t.limb(b[2 + (s > 0)], az(a + s * r.uniform(28, 46), 40 + 18 * r.random()), 3.6, 0.09, 0, 2, seg=4); t.bough(q[-1] + Z * 0.4, 2.7 * k, 1.7, 26, BROAD, 2.9)
    t.limb(p[-1], az(60, 82), 5.6, 0.2, 0, 3, seg=5); t.bough((0.9, 0.6, 21.6), 3.0, 2.0, 30, BROAD, 2.9); t.bough((-1.6, -1.2, 20.0), 2.2, 1.5, 18, BROAD, 2.7)
    return t
def broadleaf(): return Releaf('tree_broadleaf', V.TREES['tree_broadleaf'], 'tree', SMALL, (1.0, 1.0, 0.9), 'a small broadleaf tree')
def oak():
    import env_biome as B
    return Releaf('tree_oak', B.OAK, 'north', OAKL, (0.95, 1.0, 0.9), 'an oak')


TROPICAL = dict(tree_giant=giant, tree_umbrella=umbrella, tree_pole=pole, tree_spreading=spreading, tree_forked=forked, tree_leaning=leaning, tree_fig=fig, tree_vines=vines,
                tree_stilt=stilt, tree_fern=fern_tree, tree_tiered=tiered, tree_young_a=young_a, tree_young_b=young_b, tree_dead=dead)
OTHERS = dict(tree_oak_old=oak_old, tree_oak_tall=oak_tall, tree_spruce_tall=spruce_tall, tree_spruce_broken=spruce_broken, tree_pine_flat=pine_flat, tree_pine_mast=pine_mast,
              tree_birch_clump=birch_clump, tree_birch_weeping=birch_weeping, tree_acacia_low=acacia_low, tree_acacia_tall=acacia_tall)
RELEAF = dict(tree_rainforest=rainforest, tree_broadleaf=broadleaf, tree_oak=oak)
BUILD = {**TROPICAL, **OTHERS, **RELEAF}


def build_all(names=None):
    M = mats()
    return {n: BUILD[n]().build(M) for n in names or BUILD}
