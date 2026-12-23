# Sky Runner environment: the new trees' shared textures (plain Python: numpy + Pillow; env_trees.py builds the trees).
#   python art/scripts/env_tree_tex.py [leaves] [north] [bark]
# leaf_trees: leaf cards, 2 x 2 like leaf_clusters. A card is about 2.5 m across, so its leaves are 10 to 20 cm long:
#   0 small leaves   a dense rounded bough of small pointed leaves (the giant, the umbrella, the oaks ...)
#   1 broad leaves   a bough of larger glossy leaves (the fig, the pole tree, the young trees)
#   2 left half: a lacy fern frond, its foot at the bottom; right half: a curtain of vines, its top at the top
#   3 long leaves    a rosette of long narrow leaves at a branch's end (the tree on stilts)
# leaf_north: the same for the colder and the dry country: 0 pine (a pad of needle tufts), 1 birch, 2 thorn acacia (feathery), 3 oak
# bark_trees: four columns side by side, each tiling on its own like bark_biome:
#   0 smooth pale bark with rings and lichen, 1 brown furrowed bark, 2 dark fibrous bark with moss, 3 dead silver wood
import os, sys, math
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from env_texlib import *  # noqa
from env_foliage import Painter, save_card, R


def three(cols, t):
    t = min(1, max(0, t))
    return cols[0] * (1 - t * 2) + cols[1] * t * 2 if t < 0.5 else cols[1] * (2 - t * 2) + cols[2] * (t * 2 - 1)


def bough(P, x0, y0, S, seed, n, L, W, pal, old=0.03, lobes=8, fill=0.37, draw=None, shoots=26):
    """a bough: small clumps of leaves on twigs, the back ones dark, the front ones light, and shoots that stand out past them,
    so its edge is leaves and gaps, not a rim"""
    r = R(seed); cols = [col(c) for c in pal]; stem = col('#4a3a28')
    foot = np.array([x0 + S / 2, y0 + S - 3]); mid = np.array([x0 + S / 2, y0 + S * 0.48])
    # the clumps: one in the middle, the rest round it at uneven reach, so the outline is lobed and ragged
    cl = [(mid + r.normal(0, S * 0.02, 2), S * 0.2)]
    for k in range(lobes):
        a = k / lobes * 2 * math.pi + r.normal(0, 0.18); d = S * (fill - 0.13) * (0.82 + 0.3 * r.random())
        cl.append((mid + np.array([math.cos(a), math.sin(a)]) * d, S * (0.085 + 0.06 * r.random())))
    for c, rad in cl:
        b = foot * 0.45 + mid * 0.55
        P.line([tuple(foot), tuple(b), tuple(c)], stem, S * 0.008, 0.2)
    leaves = []
    # the shoots: a twig each, its leaves two by two towards the tip
    for k in range(shoots):
        a = r.random() * 2 * math.pi; d = np.array([math.cos(a), math.sin(a)]); far = S * (0.27 + 0.215 * r.random() ** 1.6); far = min(far, S * 0.485 / max(abs(d[0]), abs(d[1])) * 0.98)
        side = np.array([-d[1], d[0]]) * S * r.normal(0, 0.07); at = lambda t: mid + d * far * t + side * math.sin(t * math.pi); P.line([tuple(at(t)) for t in (0.3, 0.5, 0.7, 0.85, 0.97)], stem, S * 0.005, 0.6)
        for t in np.arange(0.52, 1.0, 0.085 if L[1] < 0.1 else 0.12):
            for s in (-1, 1):
                l = S * (L[0] + (L[1] - L[0]) * r.random()) * (1.08 - 0.35 * t); ang = a + s * r.uniform(0.45, 0.95) * (1.15 - 0.75 * t); q = at(t) + np.array([math.cos(ang), math.sin(ang)]) * l * 0.5; z = 0.35 + 0.65 * r.random()
                leaves.append((z, np.clip(q, [x0 + l * 0.55, y0 + l * 0.55], [x0 + S - l * 0.55, y0 + S - l * 0.55]), l, l * W * (0.6 + 0.4 * r.random()), ang, three(cols, 0.35 + 0.5 * z + r.normal(0, 0.1))))
    area = np.array([c[1] ** 2 for c in cl]); area /= area.sum()
    for i in range(n):
        c, rad = cl[r.choice(len(cl), p=area)]
        a = r.random() * 2 * math.pi; q = c + np.array([math.cos(a), math.sin(a)]) * rad * math.sqrt(r.random()) * 1.08
        d = q - (c * 0.65 + mid * 0.35); ang = math.atan2(d[1], d[0]) + r.normal(0, 0.55)
        l = S * (L[0] + (L[1] - L[0]) * r.random()); z = r.random()
        # higher in its clump and nearer the front: lighter
        hi = np.clip((c[1] + rad - q[1]) / (2 * rad), 0, 1)
        co = three(cols, 0.55 * z + 0.45 * hi + r.normal(0, 0.1))
        if r.random() < old: co = co * 0.5 + col('#8a7a30') * 0.5
        leaves.append((z, np.clip(q, [x0 + l * 0.6, y0 + l * 0.6], [x0 + S - l * 0.6, y0 + S - l * 0.6]), l, l * W * (0.5 + 0.5 * r.random()), ang, co))
    leaves.sort(key=lambda z: z[0])
    for z, q, l, w, ang, co in leaves:
        if draw: draw(P, r, q, l, ang, co, 1 + 2 * z)
        else: P.ellipse_leaf(q[0], q[1], l, w, ang, co, 1 + 2 * z, cup=0.4, n=8)


def tuft(P, r, q, l, ang, co, h):
    """a brush of needles"""
    for k in range(13):
        a = ang + r.normal(0, 0.75); e = (q[0] + math.cos(a) * l, q[1] + math.sin(a) * l)
        P.line([tuple(q), e], co * (0.8 + 0.4 * r.random()), 1.25, h)


def feather(P, r, q, l, ang, co, h):
    """a leaf of small leaflets in two rows"""
    d = np.array([math.cos(ang), math.sin(ang)]); n = 9; q = q - d * l * 0.5
    P.line([tuple(q), tuple(q + d * l)], co * 0.8, 1, h)
    for k in range(n):
        p = q + d * l * (k + 0.7) / n
        for s in (-1, 1): b = ang + s * 1.15; w = l * 0.24; P.ellipse_leaf(p[0] + math.cos(b) * w * 0.5, p[1] + math.sin(b) * w * 0.5, w, 3.4, b, co * (1 if s > 0 else 0.86), h, n=4)


def fern(P, x0, y0, W, H, seed):
    """a lacy frond: two rows of leaflets, each with its own small leaflets"""
    r = R(seed); cx = x0 + W / 2; cols = [col(c) for c in ('#2f4a18', '#476a22', '#6a8c34')]
    P.line([(cx, y0 + H - 2), (cx, y0 + 6)], col('#6a5a34'), 4, 1.5)
    n = 44
    for side in (-1, 1):
        for i in range(n):
            t = 0.1 + 0.89 * i / n; y = y0 + H - t * (H - 8)
            l = (W / 2 - 6) * min(1, (t - 0.02) * 5) ** 0.6 * (1 - max(0, t - 0.35) / 0.65) ** 0.85 * (0.9 + 0.1 * r.random()) + 2
            a = math.radians(66 - 16 * t + r.normal(0, 3)); dx, dy = side * math.sin(a), -math.cos(a)
            c0 = (cols[0] * (1 - t) + cols[1] * t if r.random() < 0.6 else cols[2] * 0.9) * (0.85 + 0.25 * r.random())
            m = max(3, int(l / 5.5))
            P.line([(cx, y), (cx + dx * l, y + dy * l)], c0 * 0.8, 1.2, 1.1)
            for k in range(m):
                s = (k + 0.5) / m; px, py = cx + dx * l * s, y + dy * l * s; ll = 9.5 * (1 - s) ** 0.6 * (0.5 + 0.5 * min(1, l / 60)) + 2.5
                for q in (-1, 1):
                    b = math.atan2(dy, dx) + q * 1.0
                    P.ellipse_leaf(px + math.cos(b) * ll * 0.5, py + math.sin(b) * ll * 0.5, ll, 4.2, b, c0 * (1 if q > 0 else 0.86), 1.2, n=5)


def vines(P, x0, y0, W, H, seed):
    """a curtain of hanging stems with leaves, thick at the top, thinning out to a few ends"""
    r = R(seed); cols = [col(c) for c in ('#22380f', '#36541a', '#587a2a')]; leaves = []
    for k in range(17):
        x = x0 + W * (0.09 + 0.82 * (k + 0.5) / 17) + r.normal(0, 4); l = H * (0.35 + 0.6 * r.random() ** 0.8); ph = r.random() * 6; am = 3 + 5 * r.random()
        path = [(x + math.sin(s * 5 + ph) * am * s, y0 + 3 + l * s) for s in np.linspace(0, 1, 20)]
        P.line(path, col('#54452c'), 1.6, 0.5)
        for i in range(int(l / 5.0)):
            s = r.random() ** 1.25; q = path[int(s * 19)]; a = math.pi / 2 + r.normal(0, 0.8); ll = 11 + 9 * r.random(); z = r.random()
            c0 = cols[0] * (1 - z) + cols[1] * z if r.random() < 0.6 else cols[1] * (1 - z) + cols[2] * z
            leaves.append((z, (q[0] + r.normal(0, 6), q[1] + r.normal(0, 4)), ll, a, c0 * (0.85 + 0.25 * r.random())))
    leaves.sort(key=lambda v: v[0])
    for z, q, ll, a, c0 in leaves:
        P.ellipse_leaf(min(max(q[0], x0 + 12), x0 + W - 12), min(max(q[1], y0 + 11), y0 + H - 12), ll, ll * 0.6, a, c0, 1 + z, n=7)


def rosette(P, x0, y0, S, seed):
    """long narrow leaves from one point, those behind darker, their ends bent down"""
    r = R(seed); c = np.array([x0 + S / 2, y0 + S * 0.5]); cols = [col(v) for v in ('#2a4416', '#46671f', '#7a9640')]
    P.line([(c[0], y0 + S - 2), tuple(c)], col('#5a4a34'), 9, 0.5)
    n = 64
    for i in range(n):
        z = i / n; a = r.random() * 2 * math.pi if z < 0.55 else -math.pi / 2 + r.normal(0, 1.1)
        l = S * (0.37 + 0.08 * r.random()) * (1 if z < 0.55 else 0.9); w = S * 0.021 * (0.8 + 0.5 * r.random()); d = np.array([math.cos(a), math.sin(a)])
        co = three(cols, z + r.normal(0, 0.12))
        if r.random() < 0.08: co = col('#8a7440') * (0.7 + 0.3 * r.random())
        A, B = [], []; bend = S * 0.10 * (0.5 + 0.5 * r.random()) * (1 - max(0, d[1]))
        for k in range(14):
            s = k / 13; p = c + d * l * s + np.array([0, bend * s * s]); ww = w * (min(1, 0.35 + 3 * s)) * (1 - s ** 3)
            A.append((p[0] - d[1] * ww, p[1] + d[0] * ww)); B.append((p[0] + d[1] * ww, p[1] - d[0] * ww))
        mid = [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(A, B)]
        P.poly(A + mid[::-1], co, 1 + 2 * z); P.poly(B + mid[::-1], co * 0.84, 1 + 2 * z)


def make_leaves():
    S = 512; P = Painter(S * 2, S * 2, ss=2)
    bough(P, 0, 0, S, 901, 2300, (0.050, 0.078), 0.46, ('#1f3410', '#38561b', '#66863a'))
    bough(P, S, 0, S, 902, 900, (0.085, 0.135), 0.5, ('#1b3210', '#2f5219', '#5d8636'))
    fern(P, 0, S, S // 2, S, 903); vines(P, S // 2, S, S // 2, S, 904)
    rosette(P, S, S, S, 905)
    rgb, a, h = P.result(blur_h=1.0)
    return save_card('leaf_trees', rgb, a, h, 0.65, strength=1.2)


def make_north():
    S = 512; P = Painter(S * 2, S * 2, ss=2)
    bough(P, 0, 0, S, 951, 620, (0.075, 0.11), 1, ('#22361f', '#3b5733', '#6d8a55'), old=0.02, draw=tuft)
    bough(P, S, 0, S, 952, 1500, (0.040, 0.062), 0.72, ('#35521a', '#567a28', '#8fae48'), old=0.05)
    bough(P, 0, S, S, 953, 620, (0.085, 0.125), 1, ('#36451a', '#566a2c', '#8a9a50'), old=0.04, draw=feather)
    bough(P, S, S, S, 954, 1500, (0.050, 0.085), 0.62, ('#26390f', '#42601c', '#74903c'), old=0.05)
    rgb, a, h = P.result(blur_h=1.0)
    return save_card('leaf_north', rgb, a, h, 0.7, strength=1.2)


def make_bark():
    n = 512; out = []
    # smooth and the palest: grey-brown, faint rings and shallow furrows, green with moss down one side (u is once round the
    # trunk). In the sun the game shows a colour far lighter than it is here: nothing in it is lighter than a mid grey
    ring = spectral(n, 911, 1.6, 2, 60, aniso=(0, 6)); f = spectral(n, 916, 1.5, 3, 80, aniso=(np.pi / 2, 0.1)).T; cr = 1 - sstep(0.24, 0.44, f)
    h = ring * 0.0014 + spectral(n, 912, 2, 2, None) * 0.0015 - cr * 0.0028
    c = palette(spectral(n, 913, 2, 1, 30), [(0, '#4b4437'), (0.5, '#625a4b'), (1, '#787060')]) * (0.92 + 0.08 * ring)[..., None]
    c = lerp(c, col('#747c63'), sstep(0.62, 0.78, spectral(n, 914, 1.8, 4, 60)) * 0.35)
    side = 0.5 + 0.5 * np.cos((np.arange(n) + 0.5) / n * 2 * np.pi)[None, :]; c = lerp(c, col('#46552a'), sstep(0.62, 1.05, side + 0.45 * (spectral(n, 917, 2, 1, 24) - 0.5)) * 0.62)
    c = lerp(c, col('#2c261c'), cr * 0.6)
    out.append((c, h, 0.8))
    # brown and furrowed
    f = spectral(n, 921, 1.5, 3, 90, aniso=(np.pi / 2, 0.12)).T; pl = sstep(0.36, 0.56, f); h = pl * 0.006 + spectral(n, 922, 2, 2, None) * 0.0015
    c = palette(spectral(n, 923, 2, 1, 40), [(0, '#473a2c'), (0.5, '#62513e'), (1, '#806c55')]) * (0.5 + 0.5 * pl)[..., None]
    c = lerp(c, col('#5a6a38'), sstep(0.68, 0.84, spectral(n, 924, 2, 1, 14)) * 0.5)
    out.append((c, h, 0.9))
    # dark, fibrous, mossy
    f = spectral(n, 931, 1.2, 5, 160, aniso=(np.pi / 2, 0.08)).T; h = f * 0.007
    c = palette(f, [(0, '#1e1812'), (0.5, '#3c3024'), (1, '#5e4c38')]); c = lerp(c, col('#40561f'), sstep(0.5, 0.75, spectral(n, 933, 2, 1, 24)) * 0.65)
    out.append((c, h, 0.95))
    # dead wood: silver, long cracks, brown rot
    f = spectral(n, 941, 1.4, 4, 120, aniso=(np.pi / 2, 0.06)).T; cr = 1 - sstep(0.2, 0.3, f); h = f * 0.003 - cr * 0.004
    c = palette(f, [(0, '#48423a'), (0.5, '#69635b'), (1, '#827c73')]); c = lerp(c, col('#241e17'), cr * 0.75); c = lerp(c, col('#6a4c30'), sstep(0.7, 0.86, spectral(n, 943, 2, 1, 12)) * 0.5)
    out.append((c, h, 0.85))
    cc = np.concatenate([q[0] for q in out], 1); nn = np.concatenate([normal_from_height(q[1], n / 1.0) for q in out], 1); ao = np.concatenate([cavity_ao(q[1] * 100, (2, 6), 8) for q in out], 1)
    return save_set('bark_trees', cc * (0.8 + 0.2 * ao)[..., None], nn, ao, np.concatenate([np.full((n, n), q[2]) for q in out], 1), quality=85)


if __name__ == '__main__':
    for w in sys.argv[1:] or ['leaves', 'north', 'bark']: print(w, dict(leaves=make_leaves, north=make_north, bark=make_bark)[w](), flush=True)
