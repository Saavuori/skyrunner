# Sky Runner environment: foliage textures (plain Python: numpy + Pillow).
#   python art/scripts/env_foliage.py
# Alpha-cut card atlases (palm fronds, leaf clusters, grass and fern), drawn at 2x with Pillow polygons and a parallel
# height image, then downsampled. Colour is bled into the transparent texels so mipmaps keep no dark fringes.
# Tileable bark (palm trunk, broadleaf) uses the periodic tools in env_texlib.
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
from env_texlib import *  # noqa

R = np.random.default_rng


class Painter:
    """RGBA colour + height canvas, drawn with polygons at supersampled resolution"""

    def __init__(self, w, h, ss=2):
        self.ss = ss
        self.W, self.H = w * ss, h * ss
        self.col = Image.new('RGBA', (self.W, self.H), (0, 0, 0, 0))
        self.hgt = Image.new('F', (self.W, self.H), 0.0)
        self.dc = ImageDraw.Draw(self.col)
        self.dh = ImageDraw.Draw(self.hgt)

    def poly(self, pts, rgb, h):
        p = [(x * self.ss, y * self.ss) for x, y in pts]
        self.dc.polygon(p, fill=tuple(int(max(0, min(1, v)) * 255) for v in rgb) + (255,))
        self.dh.polygon(p, fill=float(h))

    def line(self, pts, rgb, width, h):
        p = [(x * self.ss, y * self.ss) for x, y in pts]
        self.dc.line(p, fill=tuple(int(max(0, min(1, v)) * 255) for v in rgb) + (255,), width=max(1, int(width * self.ss)), joint='curve')
        self.dh.line(p, fill=float(h), width=max(1, int(width * self.ss)))

    def ellipse_leaf(self, cx, cy, L, W, ang, rgb, h, tip=1.6, rib=0.85, n=18, cup=0.6):
        """a pointed leaf: outline from a sin profile; drawn as two halves (shade) plus a midrib"""
        ca, sa = math.cos(ang), math.sin(ang)
        pts_l, pts_r = [], []
        for i in range(n + 1):
            t = i / n
            w = W * 0.5 * (math.sin(math.pi * t) ** 0.8) * (1 - t ** tip * 0.3)
            s = (t - 0.5) * L
            pts_l.append((cx + ca * s - sa * w, cy + sa * s + ca * w))
            pts_r.append((cx + ca * s + sa * w, cy + sa * s - ca * w))
        mid = [(cx + ca * (t / n - 0.5) * L, cy + sa * (t / n - 0.5) * L) for t in range(n + 1)]
        self.poly(pts_l + mid[::-1], rgb, h + cup)
        self.poly(pts_r + mid[::-1], tuple(v * 0.9 for v in rgb), h + cup * 0.8)
        self.line(mid, tuple(min(1, v * 1.15 + 0.02) for v in rgb), max(0.6, W * 0.04), h - 0.2 * cup + 0.0)

    def result(self, blur_h=1.0):
        c = np.asarray(self.col, np.float64) / 255
        h = np.asarray(self.hgt, np.float64)
        if self.ss > 1:
            n0, n1 = c.shape[0] // self.ss, c.shape[1] // self.ss
            c = c.reshape(n0, self.ss, n1, self.ss, 4).mean((1, 3))
            h = h.reshape(n0, self.ss, n1, self.ss).mean((1, 3))
        # premultiplied downsample: unpremultiply
        a = c[..., 3:4]
        rgb = np.where(a > 0, c[..., :3] / np.maximum(a, 1e-6) * 1.0, 0)
        # (polygons are opaque, so averaged rgb is already premultiplied by coverage)
        rgb = np.where(a > 0, c[..., :3] / np.maximum(a, 1e-6), 0)
        h = gblur(h, blur_h)
        return rgb, a[..., 0], h


def gblur(a, s):
    r = int(3 * s) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / s) ** 2); k /= k.sum()
    a = np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 0, a)
    return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 1, a)


def bleed(rgb, a, iters=24):
    """push colour outwards into transparent texels (non-periodic box blur, weighted by alpha)"""
    m = (a > 0.02).astype(np.float64)
    c = rgb * m[..., None]
    w = m.copy()
    out = rgb.copy()
    for _ in range(iters):
        cs = sum(np.roll(np.roll(c, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        ws = sum(np.roll(np.roll(w, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1))
        fill = (w == 0) & (ws > 0)
        c = np.where(fill[..., None], cs / np.maximum(ws, 1e-6)[..., None], c)
        w = np.where(fill, 1.0, w)
    out = np.where(w[..., None] > 0, c, np.array([0.2, 0.25, 0.1]))
    return np.where(m[..., None] > 0, rgb, out)


def card_normal(h, a, strength):
    n = normal_from_height(h, strength)
    # outside the leaves: flat
    return np.where(a[..., None] > 0.01, n, np.array([0, 0, 1.0]))


def save_card(name, rgb, a, h, rough, strength=1.0, ao=None, quality=90):
    from PIL import Image as I
    rgb = bleed(rgb, a)
    nrm = card_normal(h, a, strength)
    if ao is None:
        ao = np.ones_like(a)
    color = np.concatenate([np.clip(rgb, 0, 1), a[..., None]], -1)
    return save_set(name, color, nrm, ao, rough * np.ones_like(a), quality=quality)


# ---------------------------------------------------------------- palm fronds
def frond(P, x0, w, h, seed, kind='green'):
    """one coconut frond on a card: base at the bottom (y = h), tip at the top. x0: card left edge, w: card width"""
    r = R(seed)
    cx = x0 + w / 2
    pal = {'green': ('#34501a', '#4f6e24', '#6a832e'), 'young': ('#5f7f28', '#7f9a38', '#98ad4c'),
           'yellow': ('#8a8a30', '#a69a3e', '#b9a64e'), 'dead': ('#5e4a2e', '#7a6342', '#94805c')}[kind]
    cols = [col(c) for c in pal]
    rachis_top = 6
    # rachis: thick at the base, thin at the tip
    N = 60
    for i in range(N):
        t0, t1 = i / N, (i + 1) / N
        y0 = h - t0 * (h - rachis_top); y1 = h - t1 * (h - rachis_top)
        w0 = 9 * (1 - t0) + 1.5; w1 = 9 * (1 - t1) + 1.5
        rc = col('#a89a5c') if kind != 'dead' else col('#7a6650')
        P.poly([(cx - w0 / 2, y0), (cx + w0 / 2, y0), (cx + w1 / 2, y1), (cx - w1 / 2, y1)], rc * (0.85 + 0.1 * t0), 1.5)
    # leaflets: about 90 per side, starting 18% up the rachis
    n = 105
    for side in (-1, 1):
        for i in range(n):
            t = 0.17 + 0.82 * i / n + r.normal(0, 0.003)
            if r.random() < (0.05 if kind != 'dead' else 0.12):
                continue  # gap: a missing leaflet
            y = h - t * (h - rachis_top)
            # leaflet length peaks around the middle of the frond; angle to the rachis grows toward the tip
            L = (w / 2 - 3) * (math.sin(math.pi * min(1, (t - 0.1) / 0.92)) ** 0.7) * (0.85 + 0.2 * r.random())
            L = min(L / math.cos(math.radians(30)), (w / 2 - 2) / math.sin(math.radians(56)))
            ang = math.radians(52 + 18 * t + r.normal(0, 4))   # from the rachis, pointing to the tip
            wd = 9.0 * (1.0 - 0.4 * t) * (0.9 + 0.2 * r.random())
            tipx = cx + side * math.sin(ang) * L; tipy = y - math.cos(ang) * L
            # droop: the leaflet bends back toward the base near its tip
            bend = (0.10 + 0.1 * r.random()) * L
            pts_a, pts_b, mid = [], [], []
            for k in range(12):
                s = k / 11
                px = cx + side * math.sin(ang) * L * s
                py = y - math.cos(ang) * L * s + bend * s * s
                ww = wd * 0.5 * (1 - s ** 1.5) * min(1, s * 6 + 0.3)
                nx, ny = math.cos(ang) * side, math.sin(ang)
                pts_a.append((px + nx * ww * 0.0 - ny * 0, py - ww))
                pts_b.append((px, py + ww))
                mid.append((px, py))
            ci = r.random()
            c = cols[0] * (1 - ci) + cols[1] * ci if r.random() < 0.7 else cols[1] * (1 - ci) + cols[2] * ci
            c = c * (0.9 + 0.2 * r.random())
            if kind in ('green', 'young') and r.random() < 0.07:
                c = c * 0.6 + col('#8a7a3a') * 0.4
            P.poly(pts_a + pts_b[::-1], c, 1.0 + 0.3 * r.random())
            P.line(mid, np.minimum(1, c * 1.3 + 0.04), 0.7, 0.6)
            # brown dry tips
            if r.random() < (0.25 if kind != 'dead' else 0.8):
                k0 = 8 + r.integers(0, 3)
                tip = pts_a[k0:] + pts_b[k0:][::-1]
                if len(tip) >= 3:
                    P.poly(tip, col('#7a6440') * (0.8 + 0.3 * r.random()), 0.9)


def make_fronds():
    W, H = 256, 1024
    P = Painter(W * 4, H, ss=2)
    for i, kind in enumerate(['green', 'green', 'young', 'dead']):
        frond(P, i * W, W, H, 100 + i, kind)
    rgb, a, h = P.result(blur_h=1.2)
    rough = 0.8
    return save_card('palm_frond', rgb, a, h, rough, strength=2.5)


# ---------------------------------------------------------------- broadleaf clusters
def twig_cluster(P, x0, y0, S, seed, kind):
    """a leafy branchlet in an S x S cell, stem entering from the bottom centre"""
    r = R(seed)
    spec = {
        'rain': dict(leaves=110, L=(0.17, 0.27), W=0.46, pal=('#1f3612', '#2e4d18', '#45662a'), rough=0.45),
        'broad': dict(leaves=190, L=(0.11, 0.18), W=0.55, pal=('#2a4416', '#3f6020', '#5f7d30'), rough=0.6),
        'flower': dict(leaves=150, L=(0.10, 0.16), W=0.5, pal=('#26421a', '#3a5a22', '#557632'), rough=0.6),
        'small': dict(leaves=260, L=(0.07, 0.11), W=0.42, pal=('#2c4219', '#3f5a22', '#5a7334'), rough=0.6),
    }[kind]
    cols = [col(c) for c in spec['pal']]
    stem = col('#4a3a28')
    # branch skeleton: a main stem curving up, 4-7 side twigs
    base = np.array([x0 + S / 2, y0 + S - 2])
    tipp = np.array([x0 + S / 2 + r.normal(0, S * 0.08), y0 + S * 0.12])
    pts = [base + (tipp - base) * t + np.array([math.sin(t * 3) * S * 0.04, 0]) for t in np.linspace(0, 1, 12)]
    P.line([tuple(p) for p in pts], stem, max(1.5, S * 0.012), 0.5)
    twigs = [pts]
    for k in range(r.integers(7, 11)):
        t = 0.25 + 0.7 * r.random()
        p0 = pts[int(t * 11)]
        side = 1 if k % 2 else -1
        ang = math.radians(-90 + side * (35 + 30 * r.random()))
        Lt = S * (0.18 + 0.2 * r.random())
        tw = [p0 + np.array([math.cos(ang) * Lt * s, math.sin(ang) * Lt * s - S * 0.05 * s * s]) for s in np.linspace(0, 1, 8)]
        P.line([tuple(p) for p in tw], stem, max(1, S * 0.007), 0.6)
        twigs.append(tw)
    # leaves along the twigs, each pointing outward from the cluster centre, drawn back (low) to front (high)
    centre = np.array([x0 + S / 2, y0 + S * 0.45])
    leaves = []
    for i in range(spec['leaves']):
        tw = twigs[r.integers(0, len(twigs))]
        p = tw[r.integers(2, len(tw))] + r.normal(0, S * 0.02, 2)
        d = p - centre
        ang = math.atan2(d[1], d[0]) + r.normal(0, 0.5)
        L = S * (spec['L'][0] + (spec['L'][1] - spec['L'][0]) * r.random())
        Wd = L * spec['W'] * (0.8 + 0.3 * r.random())
        q = p + np.array([math.cos(ang), math.sin(ang)]) * L * 0.5
        # keep inside the cell
        q = np.clip(q, [x0 + L * 0.5, y0 + L * 0.5], [x0 + S - L * 0.5, y0 + S - L * 0.5])
        ci = r.random()
        c = cols[0] * (1 - ci) + cols[1] * ci if r.random() < 0.6 else cols[1] * (1 - ci) + cols[2] * ci
        if r.random() < 0.05:
            c = c * 0.5 + col('#8a7a30') * 0.5   # an old yellowing leaf
        leaves.append((r.random(), q, L, Wd, ang, c))
    leaves.sort(key=lambda z: z[0])
    for z, q, L, Wd, ang, c in leaves:
        # foreshortening: some leaves seen edge-on
        fs = 0.45 + 0.55 * r.random()
        P.ellipse_leaf(q[0], q[1], L, Wd * fs, ang, c * (0.85 + 0.3 * z), 1 + 2 * z, cup=0.5)
    if kind == 'flower':
        # flame-tree style clusters: scarlet-orange flowers with a yellow streak, in clumps at the twig ends
        for tw in twigs:
            for k in range(r.integers(1, 3)):
                p = tw[-1] + r.normal(0, S * 0.04, 2)
                for f in range(r.integers(6, 12)):
                    q = p + r.normal(0, S * 0.035, 2)
                    rr = S * (0.018 + 0.01 * r.random())
                    fc = col('#c8321a') * (0.8 + 0.35 * r.random()) if r.random() < 0.85 else col('#e0a020')
                    for petal in range(5):
                        a0 = petal / 5 * 2 * math.pi + r.random()
                        P.ellipse_leaf(q[0] + math.cos(a0) * rr * 0.6, q[1] + math.sin(a0) * rr * 0.6, rr * 1.3, rr * 1.0, a0, fc, 3.5, cup=0.3, n=8, tip=0.5)
    return spec['rough']


def make_clusters():
    S = 512
    P = Painter(S * 2, S * 2, ss=2)
    for i, kind in enumerate(['rain', 'broad', 'flower', 'small']):
        twig_cluster(P, (i % 2) * S, (i // 2) * S, S, 200 + i, kind)
    rgb, a, h = P.result(blur_h=1.5)
    return save_card('leaf_clusters', rgb, a, h, 0.7, strength=1.5)


# ---------------------------------------------------------------- grass and fern clumps
def make_grass_fern():
    W, H = 512, 512
    P = Painter(W * 2, H, ss=2)
    r = R(300)
    # cell 0: a grass clump (blades from a base at the bottom centre), with a few seed heads
    for i in range(170):
        bx = W / 2 + r.normal(0, W * 0.07)
        ang = math.radians(r.normal(0, 22))
        L = H * (0.45 + 0.5 * r.random())
        curl = r.normal(0, 0.35)
        pts_l, pts_r = [], []
        wd = 3 + 3 * r.random()
        for k in range(14):
            s = k / 13
            a = ang + curl * s * s
            x = bx + math.sin(a) * L * s * 0.9 + math.sin(ang) * 10 * s
            y = H - 1 - math.cos(a) * L * s
            ww = wd * (1 - s ** 1.3) * 0.5 + 0.3
            pts_l.append((x - ww, y)); pts_r.append((x + ww, y))
        ci = r.random()
        c = col('#3f5a1e') * (1 - ci) + col('#7d9440') * ci
        if r.random() < 0.25:
            c = col('#9a8a55') * (0.8 + 0.3 * r.random())
        P.poly(pts_l + pts_r[::-1], c * (0.85 + 0.3 * r.random()), 1 + r.random())
    for i in range(9):
        bx = W / 2 + r.normal(0, W * 0.06); L = H * (0.8 + 0.18 * r.random()); a = math.radians(r.normal(0, 12))
        pts = [(bx + math.sin(a) * L * s, H - 1 - math.cos(a) * L * s) for s in np.linspace(0, 1, 10)]
        P.line(pts, col('#8a8050'), 1.2, 2)
        tip = pts[-1]
        for k in range(12):
            P.ellipse_leaf(tip[0] + r.normal(0, 4), tip[1] + k * 3.5, 9, 3, math.radians(-90 + r.normal(0, 30)), col('#b0a070') * (0.8 + 0.3 * r.random()), 2.5, n=6)
    # cell 1: a fern clump: several pinnate fronds arching out from the centre
    for f in range(9):
        ang = math.radians(-75 + f * 150 / 8 + r.normal(0, 6))
        L = H * (0.6 + 0.3 * r.random())
        bx, by = W + W / 2, H - 4
        rach = []
        for k in range(30):
            s = k / 29
            a = ang + (0.6 * s * s) * (1 if ang > 0 else -1)
            rach.append((bx + math.sin(a) * L * s, by - math.cos(a) * L * s * (1 - 0.35 * s)))
        P.line(rach, col('#4a5a25'), 1.6, 1.5)
        for k in range(3, 29):
            s = k / 29
            x, y = rach[k]; x2, y2 = rach[k - 1]
            ta = math.atan2(y - y2, x - x2)
            pl = L * 0.16 * math.sin(math.pi * min(1, s * 1.05)) + 3
            for side in (-1, 1):
                pa = ta + side * math.radians(70)
                c = col('#3a5a1c') * (0.85 + 0.3 * r.random())
                P.ellipse_leaf(x + math.cos(pa) * pl * 0.5, y + math.sin(pa) * pl * 0.5, pl, pl * 0.28, pa, c, 2 + s, n=8)
    rgb, a, h = P.result(blur_h=1.0)
    return save_card('grass_fern', rgb, a, h, 0.8, strength=1.5)


# ---------------------------------------------------------------- bark (tileable)
def make_palm_bark():
    """coconut trunk: grey-brown, horizontal leaf-scar rings ~ every 6-10 cm, vertical fissures; tile 0.8 m wide x 1.6 m tall
    (a 512 x 1024 image: tile it around the trunk once per ~0.8 m of girth)"""
    n = 1024
    y, x = np.mgrid[0:n, 0:n] / n
    # build square then squash: rings along y
    ring_w = 18
    ph = y * ring_w + (spectral(n, 401, 2.5, 1, 6) - 0.5) * 0.6
    ringd = np.abs((ph % 1) - 0.5)
    ring = sstep(0.38, 0.5, ringd)              # 1 at the scar lines
    fiss = sstep(0.62, 0.8, spectral(n, 402, 1.5, 4, 120, aniso=(np.pi / 2, 0.15)))
    h = -ring * 0.004 - fiss * 0.003 + spectral(n, 403, 2, 2, None) * 0.004
    base = palette(spectral(n, 404, 2, 1, 40) * 0.6 + spectral(n, 405, 1.2, 30, None) * 0.4,
                   [(0, '#5a5248'), (0.5, '#7a7065'), (1, '#9a9184')])
    c = base * (1 - 0.35 * ring)[..., None] * (1 - 0.3 * fiss)[..., None]
    lich = sstep(0.7, 0.78, spectral(n, 406, 1.8, 3, 100))
    c = lerp(c, np.array([0.62, 0.62, 0.55]), lich * 0.5)
    dark = sstep(0.55, 0.8, spectral(n, 407, 2, 1, 6))
    c = c * (1 - 0.25 * dark)[..., None]
    # resample to 512 x 1024 (width x height)
    from PIL import Image as I
    nrm = normal_from_height(h, n / 0.8)
    ao = cavity_ao(h * 50, (2, 6), 8)
    c = c * (0.8 + 0.2 * ao)[..., None]
    rough = 0.9 * np.ones((n, n))
    out = {}
    from PIL import Image
    os.makedirs(TEX_OUT, exist_ok=True)
    for kind, arr in (('color', c), ('normal', nrm * 0.5 + 0.5), ('orm', np.stack([ao, rough, np.zeros((n, n))], -1))):
        im = Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 1024), Image.LANCZOS)
        im.save(os.path.join(TEX_SRC, f'palm_bark_{kind}.png'))
        im.save(os.path.join(TEX_OUT, f'palm_bark_{kind}.webp'), 'WEBP', quality=85, method=6)
        out[kind] = os.path.getsize(os.path.join(TEX_OUT, f'palm_bark_{kind}.webp'))
    return out


def make_tree_bark():
    """tropical hardwood bark: pale grey-brown, fine vertical fissures, lenticels, lichen; tile 1 m x 1 m"""
    n = 512
    fiss = spectral(n, 411, 1.6, 3, 80, aniso=(np.pi / 2, 0.12))
    plates = sstep(0.35, 0.55, fiss)
    h = plates * 0.004 + spectral(n, 412, 2, 2, None) * 0.002
    F1, F2, ID, _, _ = voronoi(n, 60, 413)
    lent = (F1 < 0.12) & (ID > 0.6)
    c = palette(spectral(n, 414, 2, 1, 40), [(0, '#4e463c'), (0.5, '#6b6256'), (1, '#857b6c')])
    c = c * (0.65 + 0.35 * plates)[..., None]
    c = np.where(lent[..., None], c * 1.25, c)
    lich = sstep(0.62, 0.72, spectral(n, 415, 1.8, 2, 80))
    c = lerp(c, palette(spectral(n, 416, 1, 10, 200), [(0, '#8e9282'), (1, '#b4b6a2')]), lich * 0.6)
    moss = sstep(0.7, 0.85, spectral(n, 417, 2, 1, 10))
    c = lerp(c, col('#3d5020'), moss * 0.6)
    ao = cavity_ao(h * 100, (2, 6), 8)
    return save_set('tree_bark', c * (0.8 + 0.2 * ao)[..., None], normal_from_height(h, n / 1.0), ao, 0.88 * np.ones((n, n)), quality=85)


if __name__ == '__main__':
    what = sys.argv[1:] or ['fronds', 'clusters', 'grass', 'palmbark', 'treebark']
    for w in what:
        print(w, {'fronds': make_fronds, 'clusters': make_clusters, 'grass': make_grass_fern,
                  'palmbark': make_palm_bark, 'treebark': make_tree_bark}[w](), flush=True)


def make_chainlink():
    """galvanised chain-link mesh, 60 mm diamonds; the 256 px tile covers 0.48 m x 0.48 m (8 x 8 diamonds)"""
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n * 8
    u = (x + y) % 1.0; v = (x - y) % 1.0
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    wire = 1 - sstep(0.035, 0.06, d)
    rr = np.random.default_rng(5)
    rust = sstep(0.6, 0.8, spectral(n, 501, 2, 1, 20))
    c = np.ones((n, n, 3)) * np.array([0.62, 0.64, 0.64])
    c = lerp(c, np.array([0.45, 0.3, 0.18]), rust * 0.6)
    h = wire * (0.5 + 0.5 * np.cos(np.pi * np.clip(d / 0.06, 0, 1)))
    a = wire
    nrm = normal_from_height(h * 0.002, n / 0.48)
    from PIL import Image as I
    color = np.concatenate([c, a[..., None]], -1)
    small = lambda arr: arr.reshape(256, 2, 256, 2, -1).mean((1, 3))
    return save_set('chainlink', small(color), small(nrm), np.ones((256, 256)), np.full((256, 256), 0.45),
                    metal=np.full((256, 256), 0.8) * (1 - small(rust[..., None])[..., 0]), quality=88, src_png=True)


def make_fishnet():
    """knotted green nylon fishing net, 50 mm square mesh; the 256 px tile covers 0.4 m x 0.4 m (8 x 8 meshes)"""
    n = 512
    y, x = np.mgrid[0:n, 0:n] / n * 8
    w = spectral(n, 611, 2, 1, 16) * 0.04
    u = (x + w) % 1.0; v = (y - w) % 1.0
    d = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    cord = 1 - sstep(0.025, 0.045, d)
    knot = 1 - sstep(0.06, 0.09, np.hypot(np.minimum(u, 1 - u), np.minimum(v, 1 - v)))
    a = np.maximum(cord, knot)
    fade = spectral(n, 612, 2, 1, 12)
    c = np.ones((n, n, 3)) * np.array([0.16, 0.30, 0.20])
    c = lerp(c, np.array([0.30, 0.34, 0.24]), sstep(0.4, 0.8, fade)[..., None])
    c = c * (0.8 + 0.2 * knot[..., None])
    h = a * (0.5 + 0.5 * knot)
    nrm = normal_from_height(h * 0.003, n / 0.4)
    color = np.concatenate([c, a[..., None]], -1)
    small = lambda arr: arr.reshape(256, 2, 256, 2, -1).mean((1, 3))
    return save_set('fishnet', small(color), small(nrm), np.ones((256, 256)), np.full((256, 256), 0.8), quality=88, src_png=True)


def make_waterfall():
    """falling-water sheet: vertical foam streaks with alpha, tileable in both axes; 256 x 512 px covers 4 m x 8 m.
    The game scrolls V (down the fall) to animate it."""
    w, h = 256, 512
    r = np.random.default_rng(31)
    # streaks: 1-D noise across, stretched far along the fall
    a = np.zeros((h, w))
    for k, (cyc, amp) in enumerate(((6, 0.5), (14, 0.3), (40, 0.2))):
        ph = r.random(64) * 2 * np.pi
        x = np.arange(w) / w
        row = sum(np.sin(2 * np.pi * (j + 1) * x + ph[j]) / (j + 1) for j in range(cyc))
        a += amp * (row - row.min()) / (np.ptp(row) + 1e-6)
    ys = spectral(max(w, h), 902, 2.2, 1, 24)[:h, :w]
    streak = np.clip(a * 0.8 + ys * 0.5 - 0.15, 0, 1)
    foam = sstep(0.35, 0.75, streak)
    c = lerp(np.array([0.55, 0.68, 0.70]), np.array([0.93, 0.96, 0.97]), foam[..., None]) * np.ones((h, w, 3))
    alpha = np.clip(0.45 + 0.55 * foam, 0, 1)
    color = np.concatenate([c, alpha[..., None]], -1)
    nrm = normal_from_height(streak * 0.01, w / 4.0)
    return save_set('waterfall', color, nrm, np.ones((h, w)), np.full((h, w), 0.15), quality=88, src_png=True)
