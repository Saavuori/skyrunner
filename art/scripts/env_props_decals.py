# Sky Runner props: the ground decal atlas, props_decals_color.png (2048^2 RGBA, straight alpha, alpha-blended in the
# game): skid marks, oil, cracks, patches, puddle masks, worn grass, a footpath, tyre tracks, apron paint, boot prints,
# a scorch ring. The rects are env_props_atlas.DECALS. Plain Python (numpy, Pillow); run by env_props_tex.py.
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
sys.path.insert(0, os.path.dirname(__file__))
import env_texlib as T
import env_props_atlas as A

NB = 1024
_noise = {}


def nz(seed, w, h, beta=2.0, fmin=1.0, fmax=None, aniso=None):
    k = (seed, beta, fmin, fmax, aniso)
    if k not in _noise:
        _noise[k] = T.spectral(NB, seed, beta, fmin, fmax, aniso)
    n = _noise[k]
    if w == NB and h < NB:
        return n[:h, :w]
    s = NB // max(w, h)
    return n[::s, ::s][:h, :w]


def XY(w, h):
    y, x = np.mgrid[0:h, 0:w]
    return (x + 0.5) / w, (y + 0.5) / h


def hx(c):
    return T.col(c)


def out(rgb, a):
    rgb = np.broadcast_to(np.asarray(rgb, np.float64), a.shape + (3,))
    return np.concatenate([rgb, np.clip(a, 0, 1)[..., None]], -1)


def edge_fade(w, h, k=0.08, x=True, y=True):
    X, Y = XY(w, h)
    f = np.ones((h, w))
    if x:
        f *= np.clip(np.minimum(X, 1 - X) / k, 0, 1)
    if y:
        f *= np.clip(np.minimum(Y, 1 - Y) / k, 0, 1)
    return f


def draw(w, h, fn, ss=2, blur=0.0):
    """a greyscale Pillow drawing -> float mask (h, w); fn(d, W, H) draws white on black"""
    im = Image.new('L', (w * ss, h * ss), 0)
    fn(ImageDraw.Draw(im), w * ss, h * ss)
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur * ss))
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float64) / 255


def skid(w, h, seed, curve=0.0, twin=True):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.0, 1, None, (math.pi / 2, 1 / 30.0)); f = nz(seed + 1, w, h, 1.2, 12)
    a = np.zeros((h, w))
    for yc in ((0.3, 0.7) if twin else (0.5,)):
        yy = yc + curve * (X - 0.5) ** 2 * 4 - curve
        d = np.abs(Y - yy)
        band = np.clip(1 - d / 0.085, 0, 1) ** 0.6
        tread = 0.75 + 0.25 * np.cos((Y - yy) / 0.085 * math.pi * 3)
        a = np.maximum(a, band * tread)
    env = np.clip(X / 0.12, 0, 1) ** 2 * np.clip((1 - X) / 0.5, 0, 1) ** 1.2          # hard on, long fade out
    a = a * env * (0.45 + 0.75 * n) * (0.7 + 0.5 * f)
    return out(hx('#101011'), a * 0.9)


def oil(w, h, seed, ring=False):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.6, 1); f = nz(seed + 1, w, h, 1.6, 4)
    r = np.hypot(X - 0.5, Y - 0.5) * 2 * (1 + 0.5 * (n - 0.5) + 0.2 * (f - 0.5))
    a = np.clip((0.72 - r) / 0.25, 0, 1)
    rs = np.random.default_rng(seed)
    for _ in range(9):
        px, py = 0.5 + rs.normal(0, 0.22, 2); pr = rs.uniform(0.012, 0.04)
        a = np.maximum(a, np.clip((pr - np.hypot(X - px, Y - py)) / 0.01, 0, 1) * 0.8)
    core = np.clip((0.4 - r) / 0.3, 0, 1)
    if ring:
        a = a * (0.45 + 0.55 * np.clip(np.abs(r - 0.5) / 0.2, 0, 1) * 0 + 0.55 * np.clip(1 - np.abs(r - 0.55) / 0.16, 0, 1))
    c = hx('#1a1612')[None, None] * (1 - core[..., None]) + hx('#070707')[None, None] * core[..., None]
    sheen = np.clip(1 - np.abs(r - 0.62) / 0.06, 0, 1) * 0.25
    c = c + sheen[..., None] * np.array([0.15, 0.12, 0.2])
    return out(c, a * 0.88 * edge_fade(w, h, 0.05))


def cracks(w, h, seed, alligator=False):
    rs = np.random.default_rng(seed)

    def fn(d, W, H):
        def walk(x, y, a, L, wd, depth):
            pts = [(x, y)]
            for _ in range(int(L / 0.03)):
                a += rs.normal(0, 0.35)
                x += math.cos(a) * 0.03; y += math.sin(a) * 0.03
                pts.append((x, y))
                if depth < 3 and rs.random() < 0.13:
                    walk(x, y, a + rs.choice([-1, 1]) * rs.uniform(0.6, 1.3), L * 0.55, wd * 0.7, depth + 1)
            d.line([(px * W, py * H) for px, py in pts], fill=255, width=max(2, int(wd * W)))
        if alligator:
            F1, F2, _, _, _ = T.voronoi(256, 7, seed, 0.9)
        else:
            for k in range(3):
                walk(0.5 + rs.normal(0, 0.1), 0.5 + rs.normal(0, 0.1), rs.uniform(0, 6.28), 0.8, 0.008, 0)
                walk(0.5, 0.5, rs.uniform(0, 6.28), 0.5, 0.006, 1)
    if alligator:
        F1, F2, _, _, _ = T.voronoi(w, 7, seed, 0.9)
        m = np.clip(1 - (F2 - F1) / 0.035, 0, 1)
        X, Y = XY(w, h)
        r = np.hypot(X - 0.5, Y - 0.5) * 2 * (1 + 0.5 * (nz(seed, w, h, 2.4, 1) - 0.5))
        m = m * np.clip((0.85 - r) / 0.3, 0, 1)
    else:
        m = draw(w, h, fn) * edge_fade(w, h, 0.1)
    halo = T.blur(m, 3) * 0.5
    return out(hx('#0b0b0c'), np.maximum(m * 0.95, halo))


def patch(w, h, seed, long=False):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.0, 2); f = nz(seed + 1, w, h, 0.8, 30)
    if long:
        rs = np.random.default_rng(seed)

        def fn(d, W, H):
            pts = [(0.06 * W, 0.4 * H)]
            for i in range(1, 45):
                pts.append(((0.06 + 0.02 * i) * W, (0.45 + 0.1 * math.sin(i * 0.16) + 0.03 * math.sin(i * 0.7) + rs.normal(0, 0.006)) * H))
            d.line(pts, fill=255, width=int(0.035 * W), joint='curve')
        m = draw(w, h, fn, blur=1.2)
        a = np.clip(m * 1.6, 0, 1) * (0.85 + 0.15 * f)
        return out(hx('#0c0c0d') * (0.8 + 0.6 * n[..., None]), a * 0.95)
    box = np.maximum(np.abs(X - 0.5) / 0.36, np.abs(Y - 0.5) / 0.30) * (1 + 0.03 * (n - 0.5))
    inside = np.clip((1 - box) / 0.02, 0, 1)
    seal = np.clip(1 - np.abs(box - 1) / 0.06, 0, 1)
    c = hx('#1c1c1e')[None, None] * (0.75 + 0.5 * f[..., None]) * (0.9 + 0.2 * n[..., None])
    c = c * (1 - seal[..., None]) + hx('#060606')[None, None] * seal[..., None]
    return out(c, np.maximum(inside * 0.8, seal * 0.95))


def puddle(w, h, seed, two=False):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.8, 1); f = nz(seed + 1, w, h, 2.0, 3)
    if two:
        r = np.minimum(np.hypot((X - 0.33) / 0.27, (Y - 0.4) / 0.2), np.hypot((X - 0.68) / 0.2, (Y - 0.66) / 0.24))
    else:
        r = np.hypot((X - 0.5) / 0.42, (Y - 0.5) / 0.33)
    r = r * (1 + 0.55 * (n - 0.5) + 0.2 * (f - 0.5))
    a = np.clip((1 - r) / 0.06, 0, 1)
    wet = np.clip((1.18 - r) / 0.2, 0, 1) * 0.45          # the damp rim round the water
    depth = np.clip((1 - r) / 0.8, 0, 1)
    c = hx('#2a2f33')[None, None] * (1 - depth[..., None]) + hx('#141a20')[None, None] * depth[..., None]
    return out(c, np.maximum(a * 0.92, wet))


def grass_wear(w, h, seed, ruts=False):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.2, 1); f = nz(seed + 1, w, h, 1.0, 24); g = nz(seed + 2, w, h, 1.6, 6)
    if ruts:
        d = np.minimum(np.abs(Y - 0.32 - 0.04 * np.sin(X * 5)), np.abs(Y - 0.68 - 0.04 * np.sin(X * 5 + 0.4)))
        a = np.clip((0.11 * (0.7 + 0.8 * n) - d) / 0.06, 0, 1) * edge_fade(w, h, 0.15, True, False)
    else:
        r = np.hypot(X - 0.5, Y - 0.5) * 2 * (1 + 0.6 * (n - 0.5))
        a = np.clip((0.78 - r) / 0.35, 0, 1)
    a = a * (0.55 + 0.6 * f) * (0.7 + 0.5 * g)
    c = hx('#5a4630')[None, None] * (1 - g[..., None]) + hx('#8a7352')[None, None] * g[..., None]
    c = c * (0.8 + 0.4 * f[..., None])
    return out(c, np.clip(a, 0, 1) * 0.95)


def footpath(w, h, seed):
    X, Y = XY(w, h)
    n = T.spectral(NB, seed, 2.2, 1)[:h, :w]; f = T.spectral(NB, seed + 1, 1.0, 24)[:h, :w]; g = T.spectral(NB, seed + 2, 1.6, 6)[:h, :w]
    d = np.abs(Y - 0.5 - 0.06 * np.sin(X * 2 * math.pi))
    a = np.clip((0.3 * (0.75 + 0.5 * n) - d) / 0.14, 0, 1) * (0.6 + 0.5 * f)
    c = hx('#5c4832')[None, None] * (1 - g[..., None]) + hx('#917a58')[None, None] * g[..., None]
    st = (T.voronoi(NB, 40, seed + 3)[0][:h, :w] < 0.1) & (f > 0.55)
    c = np.where(st[..., None], hx('#9a968c')[None, None], c * (0.8 + 0.4 * f[..., None]))
    return out(c, np.clip(a, 0, 1) * 0.95)


def tyre_track(w, h, seed):
    X, Y = XY(w, h)
    n = T.spectral(NB, seed, 2.2, 1)[:h, :w]; f = T.spectral(NB, seed + 1, 1.0, 24)[:h, :w]
    a = np.zeros((h, w))
    for yc in (0.28, 0.72):
        v = (Y - yc) / 0.14
        band = np.clip(1 - np.abs(v), 0, 1) > 0
        u = (X * 16 + np.abs(v) * 0.8) % 1
        lug = (u < 0.5) & band & (np.abs(v) > 0.12)
        rim = np.clip(1 - np.abs(np.abs(v) - 1) / 0.25, 0, 1) * 0.35
        a = np.maximum(a, np.maximum(lug * 0.8, rim) * np.clip(1.15 - np.abs(v), 0, 1))
    a = a * (0.5 + 0.7 * n) * (0.75 + 0.4 * f)
    return out(hx('#3a2e22'), np.clip(a, 0, 1) * 0.85)


def paint(w, h, seed, colour, fn, wear=0.5):
    m = draw(w, h, fn)
    n = nz(seed, w, h, 1.4, 6); f = nz(seed + 1, w, h, 0.9, 40); g = nz(seed + 2, w, h, 2.4, 1)
    worn = np.clip((n * 0.5 + f * 0.3 + g * 0.4 - wear * 0.62) / 0.12, 0, 1)
    c = hx(colour)[None, None] * (0.8 + 0.25 * g[..., None])
    return out(c, m * (0.25 + 0.72 * worn))


def footprints(w, h, seed):
    def fn(d, W, H):
        for i, (x, y, s) in enumerate([(0.3, 0.84, 1), (0.62, 0.62, -1), (0.33, 0.38, 1), (0.64, 0.15, -1)]):
            x += 0.02 * s
            d.ellipse([(x - 0.085) * W, (y - 0.16) * H, (x + 0.085) * W, (y + 0.03) * H], fill=255)
            d.ellipse([(x - 0.065) * W, (y + 0.05) * H, (x + 0.065) * W, (y + 0.17) * H], fill=255)
            for k in range(4):
                yy = y - 0.13 + k * 0.045
                d.line([((x - 0.085) * W, yy * H), ((x + 0.085) * W, yy * H)], fill=90, width=max(2, int(0.012 * H)))
    m = draw(w, h, fn, blur=0.8)
    n = nz(seed, w, h, 1.4, 6)
    rim = np.clip(T.blur(m, 3) * 1.6 - m, 0, 1) * 0.3
    return out(hx('#2e2418'), np.clip(m * (0.5 + 0.4 * n) + rim, 0, 1) * 0.75)


def scorch(w, h, seed):
    X, Y = XY(w, h)
    n = nz(seed, w, h, 2.4, 1); f = nz(seed + 1, w, h, 1.0, 20)
    r = np.hypot(X - 0.5, Y - 0.5) * 2 * (1 + 0.4 * (n - 0.5))
    a = np.clip((0.82 - r) / 0.3, 0, 1) * (0.6 + 0.5 * f)
    core = np.clip((0.45 - r) / 0.3, 0, 1)
    c = hx('#151311')[None, None] * (1 - core[..., None] * f[..., None]) + hx('#8f8c86')[None, None] * (core * f)[..., None]
    return out(c, np.clip(a, 0, 1) * 0.92)


def _line(y0, y1, dash=None):
    def fn(d, W, H):
        if dash:
            for i in range(dash):
                d.rectangle([(i + 0.2) / dash * W, y0 * H, (i + 0.8) / dash * W, y1 * H], fill=255)
        else:
            d.rectangle([0, y0 * H, W, y1 * H], fill=255)
    return fn


def _hold(d, W, H):
    for (y0, y1) in ((0.08, 0.2), (0.3, 0.42)):
        d.rectangle([0, y0 * H, W, y1 * H], fill=255)
    for (y0, y1) in ((0.56, 0.68), (0.78, 0.9)):
        for i in range(4):
            d.rectangle([(i + 0.2) / 4 * W, y0 * H, (i + 0.8) / 4 * W, y1 * H], fill=255)


def _circle(d, W, H):
    d.ellipse([0.08 * W, 0.08 * H, 0.92 * W, 0.92 * H], outline=255, width=int(0.09 * W))
    d.ellipse([0.44 * W, 0.44 * H, 0.56 * W, 0.56 * H], fill=255)


def _tee(d, W, H):
    d.rectangle([0.1 * W, 0.1 * H, 0.9 * W, 0.2 * H], fill=255)
    d.rectangle([0.45 * W, 0.2 * H, 0.55 * W, 0.92 * H], fill=255)


def _arrow(d, W, H):
    d.polygon([(0.5 * W, 0.06 * H), (0.9 * W, 0.5 * H), (0.66 * W, 0.5 * H), (0.66 * W, 0.94 * H), (0.34 * W, 0.94 * H), (0.34 * W, 0.5 * H), (0.1 * W, 0.5 * H)], fill=255)


def _cross(d, W, H):
    d.line([(0.12 * W, 0.12 * H), (0.88 * W, 0.88 * H)], fill=255, width=int(0.14 * W))
    d.line([(0.88 * W, 0.12 * H), (0.12 * W, 0.88 * H)], fill=255, width=int(0.14 * W))


MAKE = {
    'skid_a': lambda w, h: skid(w, h, 701), 'skid_b': lambda w, h: skid(w, h, 703, curve=0.22, twin=False),
    'oil_a': lambda w, h: oil(w, h, 711), 'oil_b': lambda w, h: oil(w, h, 713, ring=True),
    'crack_a': lambda w, h: cracks(w, h, 721), 'crack_b': lambda w, h: cracks(w, h, 723, alligator=True),
    'patch_a': lambda w, h: patch(w, h, 731), 'patch_b': lambda w, h: patch(w, h, 733, long=True),
    'puddle_a': lambda w, h: puddle(w, h, 741), 'puddle_b': lambda w, h: puddle(w, h, 743, two=True),
    'grass_wear_a': lambda w, h: grass_wear(w, h, 751), 'grass_wear_b': lambda w, h: grass_wear(w, h, 753, ruts=True),
    'footpath': lambda w, h: footpath(w, h, 761), 'tyre_track': lambda w, h: tyre_track(w, h, 771),
    'line_yellow': lambda w, h: paint(w, h, 781, '#d9b320', _line(0.35, 0.65)),
    'line_white_dash': lambda w, h: paint(w, h, 783, '#e6e6e0', _line(0.35, 0.65, dash=2)),
    'hold_short': lambda w, h: paint(w, h, 785, '#d9b320', _hold, 0.4),
    'tiedown_spot': lambda w, h: paint(w, h, 787, '#d9b320', _circle), 'parking_t': lambda w, h: paint(w, h, 789, '#e6e6e0', _tee),
    'chevron': lambda w, h: paint(w, h, 791, '#d9b320', _arrow), 'cross_spot': lambda w, h: paint(w, h, 793, '#e6e6e0', _cross),
    'footprints': lambda w, h: footprints(w, h, 801), 'scorch': lambda w, h: scorch(w, h, 811),
}


def build():
    S = A.SIZE
    img = np.zeros((S, S, 4))
    for name, (rect, size, what, places) in A.DECALS.items():
        x, y, w, h = rect
        d = MAKE[name](w, h)
        m = 3                                              # a clear margin so neighbours never bleed
        a = d[..., 3].copy()
        a[:m] = 0; a[-m:] = 0
        if name not in ('footpath', 'tyre_track', 'line_yellow', 'line_white_dash', 'hold_short'):
            a[:, :m] = 0; a[:, -m:] = 0
        d[..., 3] = a
        img[y:y + h, x:x + w] = d
        print('decal', name, flush=True)
    os.makedirs(A.TEXDIR, exist_ok=True)
    p = os.path.join(A.TEXDIR, 'props_decals_color.png')
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').save(p, optimize=True)
    return p


if __name__ == '__main__':
    print(build())
