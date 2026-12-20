# Sky Runner props: the two shared atlases of the Quest detail props, made procedurally (numpy, Pillow; no downloads).
#   props_color.png (2048^2 RGBA), props_normal.png, props_orm.png (1024^2)   64 swatches and alpha-cut cards
#   props_decals_color.png (2048^2 RGBA)                                      ground decals (env_props_decals.py)
# The layout is env_props_atlas.py. Plain Python (3.13 with numpy and Pillow):
#   python art/scripts/env_props_tex.py [cell ...] [--decals]
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import env_texlib as T
import env_props_atlas as A

SS = 2
N = A.CELL * SS
WORK = os.environ.get('PROPS_WORK') or os.path.join(os.environ.get('TEMP', '.'), 'skyrunner_props')


def grid(n=N):
    y, x = np.mgrid[0:n, 0:n]
    return (x + 0.5) / n, (y + 0.5) / n


X, Y = grid()


def hx(h):
    return T.col(h)


def nz(seed, beta=2.0, fmin=1.0, fmax=None, aniso=None):
    return T.spectral(N, seed, beta, fmin, fmax, aniso)


def mix(a, b, t):
    t = np.asarray(t, np.float64)
    if t.ndim == 2:
        t = t[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def flat(c):
    return np.ones((N, N, 3)) * (hx(c) if isinstance(c, str) else np.asarray(c))


def grain(seed, ratio=14, beta=2.2):
    """wood-like streaks running along x"""
    return T.spectral(N, seed, beta, 1.0, None, aniso=(math.pi / 2, 1.0 / ratio))


def streaks(seed, ratio=14, beta=2.0):
    """streaks running down y"""
    return T.spectral(N, seed, beta, 1.0, None, aniso=(0.0, 1.0 / ratio))


def boards(k, seed, gap=0.012):
    """k boards stacked in y, running along x: (tone per board, gap mask, v within the board, index)"""
    r = np.random.default_rng(seed)
    idx = np.clip(np.floor(Y * k).astype(int), 0, k - 1)
    tone = r.random(k)[idx]
    v = Y * k - idx
    gapm = np.clip(1 - np.minimum(v, 1 - v) / (gap * k), 0, 1)
    return tone, gapm, v, idx


def wood(seed, dark, light, k=5, gap=0.012, knots=3):
    tone, gapm, v, idx = boards(k, seed, gap)
    gr = grain(seed + 1, 18) * 0.65 + grain(seed + 2, 40, 1.6) * 0.35
    t = np.clip(0.2 + 0.5 * gr + 0.3 * tone, 0, 1)
    c = mix(hx(dark), hx(light), t)
    h = 0.5 + 0.35 * (gr - 0.5)
    r = np.random.default_rng(seed + 3)
    for _ in range(knots):
        kx, ky = r.random(2)
        d = np.hypot((X - kx) / 0.05, (Y - ky) / 0.02)
        c = mix(c, hx(dark) * 0.55, np.exp(-d * d) * 0.8)
    c = mix(c, hx(dark) * 0.25, gapm * 0.9)
    h = h * (1 - 0.8 * gapm)
    return dict(c=c, h=h, r=0.82 + 0.1 * gr, m=0.0)


def painted(seed, paint, wood_d, wood_l, wear=0.42, k=5):
    w = wood(seed, wood_d, wood_l, k)
    n = nz(seed + 7, 1.6, 2) * 0.6 + grain(seed + 8, 10) * 0.4
    chip = T.sstep(wear - 0.05, wear + 0.03, 1 - n)          # 1 where the paint is gone
    tone, gapm, v, idx = boards(k, seed)
    chip = np.clip(chip * 0.9 + gapm * 0.3, 0, 1)
    pc = flat(paint) * (0.9 + 0.2 * nz(seed + 9, 2.4, 1)[..., None])
    c = mix(pc, w['c'], chip)
    c = mix(c, c * 0.3, gapm * 0.8)
    h = np.where(chip > 0.5, w['h'] * 0.8, 0.62 + 0.1 * (w['h'] - 0.5)) * (1 - 0.7 * gapm)
    return dict(c=c, h=h, r=0.55 + 0.3 * chip, m=0.0)


def rock(seed, a='#5d5f5e', b='#9a988f'):
    n1 = nz(seed, 2.6, 1); n2 = nz(seed + 1, 1.8, 6)
    F1, F2, ID, _, _ = T.voronoi(N, 5, seed + 2)
    crack = np.clip(1 - (F2 - F1) / 0.025, 0, 1) * T.sstep(0.5, 0.62, nz(seed + 3, 2, 1))
    t = np.clip(0.55 * n1 + 0.35 * n2 + 0.15 * ID, 0, 1)
    c = mix(hx(a), hx(b), t)
    lich = T.sstep(0.68, 0.74, nz(seed + 4, 2.2, 3)) * T.sstep(0.4, 0.6, nz(seed + 5, 1.5, 12))
    c = mix(c, hx('#b9b48a'), lich * 0.6)
    c = mix(c, c * 0.4, crack * 0.6)
    h = 0.5 * n1 + 0.4 * n2 - 0.3 * crack
    return dict(c=c, h=T.norm01(h), r=0.9, m=0.0)


def moss_layer(seed):
    n = nz(seed, 1.4, 6); n2 = nz(seed + 1, 2.4, 1.5)
    c = mix(hx('#2f4a1d'), hx('#7f9a3a'), np.clip(0.65 * n + 0.35 * n2, 0, 1))
    c = mix(c, hx('#a8a04a'), T.sstep(0.75, 0.9, nz(seed + 2, 1.2, 14)) * 0.5)
    return dict(c=c, h=0.4 + 0.6 * n, r=0.95, m=0.0)


def strokes(seed, count, length, width, cols, bg, n=N, alpha=False):
    """many short straight strokes (needles, twigs, straw), drawn with Pillow"""
    r = np.random.default_rng(seed)
    im = Image.new('RGBA', (n, n), tuple(int(v * 255) for v in hx(bg)) + ((0,) if alpha else (255,)))
    d = ImageDraw.Draw(im)
    for _ in range(count):
        x, y = r.random(2) * n
        a = r.random() * math.pi
        L = length * n * r.uniform(0.5, 1.3)
        c = hx(cols[r.integers(len(cols))]) * r.uniform(0.7, 1.15)
        w = max(1, int(width * n * r.uniform(0.7, 1.3)))
        fill = tuple(int(np.clip(v, 0, 1) * 255) for v in c) + (255,)
        for ox in ((0,) if alpha else (-n, 0, n)):
            for oy in ((0,) if alpha else (-n, 0, n)):
                d.line([(x + ox, y + oy), (x + ox + math.cos(a) * L, y + oy + math.sin(a) * L)], fill=fill, width=w)
    return np.asarray(im).astype(np.float64) / 255


def lum(c):
    return c[..., 0] * 0.3 + c[..., 1] * 0.55 + c[..., 2] * 0.15


def weave(k, seed, a, b, coarse=1.0):
    u = np.sin(X * k * 2 * math.pi) * 0.5 + 0.5; v = np.sin(Y * k * 2 * math.pi) * 0.5 + 0.5
    chk = (np.floor(X * k * 2) + np.floor(Y * k * 2)) % 2
    hgt = np.where(chk > 0.5, u, v)
    n = nz(seed, 2.2, 1)
    c = mix(hx(a), hx(b), np.clip(0.3 + 0.45 * hgt * coarse + 0.4 * (n - 0.5), 0, 1))
    return dict(c=c, h=0.4 + 0.5 * hgt * coarse, r=0.95, m=0.0)


# ---------------------------------------------------------------- the opaque swatches
def s_planks_grey():
    return wood(11, '#4e4a44', '#8f8a80', 5)


def s_planks_fresh():
    return wood(12, '#8a6a3f', '#c8a873', 4, knots=4)


def s_paint_white():
    return painted(13, '#e8e6df', '#5a554d', '#8c877d', 0.36)


def s_paint_red():
    return painted(14, '#8f2f24', '#4b4640', '#807a70', 0.3)


def s_bark():
    g1 = grain(21, 7, 2.0); g2 = grain(22, 3, 1.4)
    F1, F2, ID, _, _ = T.voronoi(N, 9, 23)
    fur = T.sstep(0.35, 0.6, g1 * 0.7 + g2 * 0.3)
    c = mix(hx('#2c241c'), hx('#7a6a57'), fur)
    c = mix(c, hx('#8f9a78'), T.sstep(0.72, 0.85, nz(24, 2, 3)) * 0.45)          # lichen
    return dict(c=c * (0.9 + 0.2 * ID[..., None]), h=fur, r=0.93, m=0.0)


def s_endgrain():
    n = nz(31, 2.4, 1)
    dx, dy = X - 0.5 - 0.03, Y - 0.5 + 0.02
    rr = np.hypot(dx, dy) * (1 + 0.12 * (n - 0.5))
    rings = 0.5 + 0.5 * np.sin(rr * 2 * math.pi * 22)
    ang = np.arctan2(dy, dx)
    cracks = (np.abs(((ang * 3 / math.pi + 0.3 * n) % 1) - 0.5) < 0.012 + 0.03 * rr) * (rr > 0.06) * (rr < 0.44) * (nz(32, 2, 2) > 0.5)
    c = mix(hx('#9a7648'), hx('#d6b57e'), np.clip(0.25 + 0.6 * rings + 0.3 * (n - 0.5), 0, 1))
    c = mix(c, hx('#6b4a2a'), T.sstep(0.0, 0.12, 0.12 - rr) * 0.5)
    c = mix(c, hx('#2a1d12'), cracks * 0.85)
    bark = T.sstep(0.44, 0.47, rr)
    c = mix(c, s_bark()['c'], bark)
    return dict(c=c, h=0.5 + 0.2 * rings - 0.5 * cracks + 0.3 * bark, r=0.85, m=0.0)


def s_driftwood():
    g = grain(41, 22) * 0.7 + grain(42, 60, 1.6) * 0.3
    c = mix(hx('#7d7a72'), hx('#d9d5c8'), g)
    crack = T.sstep(0.82, 0.9, grain(43, 30, 1.8))
    c = mix(c, hx('#4b463e'), crack * 0.8)
    return dict(c=c, h=g - 0.5 * crack, r=0.9, m=0.0)


def s_crate_side():
    w = wood(51, '#8a6a3f', '#c8a873', 6)
    wv = wood(52, '#7f6038', '#bb9a66', 6)
    cv = np.transpose(wv['c'], (1, 0, 2)); hv = wv['h'].T
    fr = 0.13
    frame_h = (Y < fr) | (Y > 1 - fr)
    frame_v = ((X < fr) | (X > 1 - fr)) & ~frame_h
    diag = (np.abs((X - Y)) < 0.065) & ~frame_h & ~frame_v
    c = cv.copy(); h = hv * 0.5
    dd = np.transpose(wood(53, '#8a6a3f', '#c8a873', 9)['c'], (1, 0, 2))
    c[diag] = dd[diag] * 0.96; h[diag] = 0.75
    c[frame_v] = cv[frame_v] * 1.04; h[frame_v] = 0.9
    c[frame_h] = w['c'][frame_h] * 1.04; h[frame_h] = 0.9
    edge = np.minimum.reduce([np.abs(X - fr), np.abs(X - 1 + fr), np.abs(Y - fr), np.abs(Y - 1 + fr), np.abs(np.abs(X - Y) - 0.065) + 9 * (frame_h | frame_v)])
    sh = np.clip(1 - edge / 0.012, 0, 1)
    c = c * (1 - 0.45 * sh[..., None])
    for (nx, ny) in [(0.065, 0.065), (0.935, 0.065), (0.065, 0.935), (0.935, 0.935), (0.5, 0.065), (0.5, 0.935)]:
        c = mix(c, hx('#2b2a28'), np.hypot(X - nx, Y - ny) < 0.012)
    return dict(c=np.clip(c, 0, 1), h=h, r=0.85, m=0.0)


def s_rock():
    return rock(61)


def s_rock_moss():
    r = rock(62); m = moss_layer(63)
    edge = 0.52 + 0.3 * (nz(64, 2.2, 2) - 0.5) + 0.1 * (nz(65, 1.4, 10) - 0.5)
    k = T.sstep(-0.05, 0.05, edge - Y)                # moss over the upper half
    return dict(c=mix(r['c'], m['c'], k), h=r['h'] * (1 - k) + (0.6 + 0.4 * m['h']) * k, r=0.92, m=0.0)


def s_moss():
    return moss_layer(71)


def s_soil():
    n = nz(81, 2.0, 2); f = nz(82, 1.2, 20)
    c = mix(hx('#3a2a1c'), hx('#7a5d40'), np.clip(0.6 * n + 0.4 * f, 0, 1))
    F1, F2, ID, _, _ = T.voronoi(N, 14, 83)
    st = (F1 < 0.16) & (ID > 0.72)
    c = mix(c, hx('#8d877a'), st * 0.8)
    return dict(c=c, h=0.5 * n + 0.3 * f + 0.3 * st, r=0.95, m=0.0)


def s_duff():
    s = strokes(91, 2600, 0.07, 0.006, ['#8a5a2c', '#a8743a', '#6b4526', '#c09050', '#54402c'], '#3b2c1e')
    return dict(c=s[..., :3], h=lum(s[..., :3]), r=0.93, m=0.0)


def s_sand():
    n = nz(101, 2.4, 1); f = nz(102, 0.6, 40)
    rip = 0.5 + 0.5 * np.sin((Y * 9 + 0.6 * nz(103, 3, 1)) * 2 * math.pi)
    c = mix(hx('#b9a37a'), hx('#e6d6ae'), np.clip(0.45 * n + 0.3 * f + 0.25 * rip, 0, 1))
    return dict(c=c, h=0.4 * rip + 0.3 * f, r=0.92, m=0.0)


def s_pebbles():
    F1, F2, ID, OX, OY = T.voronoi(N, 9, 111)
    dome = np.clip(1 - (F1 / np.maximum(F2, 1e-6)) ** 2.2, 0, 1)
    stops = [(0, '#5a5650'), (0.3, '#8f8a80'), (0.55, '#b3a58c'), (0.75, '#77695a'), (1, '#c9c5ba')]
    c = T.palette(ID, stops) * (0.55 + 0.5 * dome[..., None]) * (0.9 + 0.2 * nz(112, 1.4, 12)[..., None])
    return dict(c=np.clip(c, 0, 1), h=dome, r=0.8, m=0.0)


def s_leaf_litter():
    F1, F2, ID, OX, OY = T.voronoi(N, 8, 121)
    edge = np.clip(1 - (F2 - F1) / 0.09, 0, 1)
    stops = [(0, '#5a3a1c'), (0.25, '#8a5a24'), (0.45, '#b9862e'), (0.65, '#6b4a22'), (0.82, '#a36a2a'), (1, '#c9a23a')]
    vein = np.abs(np.sin((OX * 1.3 + OY * 0.9) * 26)) < 0.12
    c = T.palette(ID, stops) * (0.8 + 0.3 * nz(122, 1.6, 6)[..., None])
    c = mix(c, c * 0.7, vein * 0.5)
    c = mix(c, hx('#2a1c10'), edge * 0.8)
    return dict(c=np.clip(c, 0, 1), h=(1 - edge) * (0.5 + 0.5 * ID), r=0.9, m=0.0)


def s_metal_paint():
    n = nz(131, 2.4, 1); f = nz(132, 1.2, 10)
    c = flat('#e2e2e2') * (0.9 + 0.12 * n[..., None])
    chip = T.sstep(0.80, 0.84, f * 0.6 + nz(133, 1.6, 3) * 0.4)
    c = mix(c, hx('#6b4028'), chip * 0.85)
    edge = np.clip(1 - np.minimum.reduce([X, 1 - X, Y, 1 - Y]) / 0.04, 0, 1) * (f > 0.45)
    c = mix(c, hx('#7a5438'), edge * 0.5)
    return dict(c=c, h=0.6 - 0.3 * chip, r=0.45 + 0.4 * chip, m=0.0)


def s_metal_rust():
    n = nz(141, 2.0, 1); f = nz(142, 1.0, 16)
    c = T.palette(np.clip(0.6 * n + 0.4 * f, 0, 1), [(0, '#2e1c14'), (0.35, '#6a3418'), (0.6, '#96501f'), (0.85, '#b97834'), (1, '#8b8478')])
    pit = T.sstep(0.7, 0.8, nz(143, 1.2, 24))
    return dict(c=mix(c, hx('#24150f'), pit * 0.7), h=0.5 * n + 0.3 * f - 0.4 * pit, r=0.92, m=0.15)


def s_corrugated():
    wv = 0.5 + 0.5 * np.sin(X * 2 * math.pi * 10)
    n = nz(151, 2.2, 1)
    streak = streaks(152, 16)
    c = flat('#9aa0a2') * (0.7 + 0.35 * wv[..., None]) * (0.9 + 0.15 * n[..., None])
    rust = T.sstep(0.55, 0.75, streak * 0.6 + n * 0.25 + Y * 0.3)
    c = mix(c, hx('#7c4722') * (0.7 + 0.4 * wv[..., None]), rust * 0.75)
    return dict(c=np.clip(c, 0, 1), h=wv, r=0.5 + 0.4 * rust, m=0.75 * (1 - rust))


def s_steel():
    g = grain(161, 30, 1.6)
    c = flat('#55585c') * (0.8 + 0.4 * g[..., None])
    return dict(c=c, h=0.5 + 0.1 * g, r=0.45, m=0.85)


def s_tyre_tread():
    k = 8
    u = (X * k) % 1; row = np.floor(Y * 5)
    zig = np.abs(((u + 0.5 * (row % 2) + np.abs((Y * 5) % 1 - 0.5) * 0.9) % 1) - 0.5)
    groove = (zig < 0.12) | (np.abs((Y * 5) % 1 - 0.5) > 0.44)
    n = nz(171, 1.6, 8)
    c = flat('#232323') * (0.8 + 0.4 * n[..., None])
    c = mix(c, hx('#0b0b0b'), groove * 0.9)
    c = mix(c, hx('#6b5f4d'), T.sstep(0.6, 0.8, nz(172, 2, 2)) * 0.3)
    return dict(c=c, h=1.0 - groove * 0.8, r=0.9, m=0.0)


def s_wheel_disc():
    rr = np.hypot(X - 0.5, Y - 0.5) * 2
    ang = np.arctan2(Y - 0.5, X - 0.5)
    n = nz(181, 2.0, 2)
    c = flat('#1c1c1c') * (0.8 + 0.4 * n[..., None])
    side = 0.5 + 0.5 * np.sin(rr * 60)
    c = mix(c, c * 0.7, ((rr > 0.66) & (rr < 0.95)) * side * 0.4)
    rim = rr < 0.62
    rc = flat('#c9c7c0') * (0.75 + 0.3 * n[..., None])
    rc = mix(rc, hx('#7a4a26'), T.sstep(0.55, 0.75, nz(182, 1.6, 5)) * 0.6)
    c = np.where(rim[..., None], rc, c)
    holes = (np.abs(rr - 0.42) < 0.07) & (np.abs(((ang * 5 / (2 * math.pi)) % 1) - 0.5) < 0.24)
    c = mix(c, hx('#101010'), holes)
    c = mix(c, hx('#3c3d40'), (rr < 0.2))
    lug = (np.abs(rr - 0.13) < 0.028) & (np.abs(((ang * 5 / (2 * math.pi) + 0.5) % 1) - 0.5) < 0.2)
    c = mix(c, hx('#a8a8a8'), lug)
    c = mix(c, hx('#0c0c0c'), np.abs(rr - 0.63) < 0.015)
    return dict(c=c, h=np.where(rim, 0.3, 0.7) + 0.2 * lug - 0.3 * holes, r=np.where(rim, 0.5, 0.9), m=np.where(rim, 0.6, 0.0))


def s_drum_side():
    n = nz(191, 2.2, 1); f = nz(192, 1.2, 12)
    c = flat('#dedede') * (0.85 + 0.2 * n[..., None])
    rib = np.minimum(np.abs(Y - 0.34), np.abs(Y - 0.67))
    ribm = np.clip(1 - rib / 0.022, 0, 1)
    c = c * (1 - 0.3 * ribm[..., None]) + 0.12 * np.clip(1 - np.abs(rib - 0.012) / 0.008, 0, 1)[..., None]
    rust = T.sstep(0.5, 0.72, streaks(193) * 0.45 + f * 0.25 + (Y - 0.55) * 0.7)
    rust = np.maximum(rust, T.sstep(0.9, 0.97, Y + 0.08 * f) * 0.9)
    rust = np.maximum(rust, (1 - T.sstep(0.0, 0.05, Y - 0.03 * f)) * 0.6)
    c = mix(c, hx('#6b3a1c') * (0.8 + 0.4 * f[..., None]), rust * 0.85)
    return dict(c=np.clip(c, 0, 1), h=0.5 + 0.5 * ribm - 0.2 * rust, r=0.5 + 0.4 * rust, m=0.0)


def s_jerry_side():
    n = nz(201, 2.2, 1); f = nz(202, 1.2, 10)
    c = flat('#dcdcdc') * (0.88 + 0.16 * n[..., None])
    d1 = np.abs((X - 0.5) - (Y - 0.5) * 0.8); d2 = np.abs((X - 0.5) + (Y - 0.5) * 0.8)
    inside = (np.abs(X - 0.5) < 0.38) & (np.abs(Y - 0.5) < 0.4)
    xm = np.clip(1 - np.minimum(d1, d2) / 0.035, 0, 1) * inside
    border = np.clip(1 - np.abs(np.maximum(np.abs(X - 0.5) / 0.4, np.abs(Y - 0.5) / 0.42) - 1) / 0.06, 0, 1)
    emb = np.maximum(xm, border)
    c = c * (1 - 0.22 * emb[..., None]) + 0.08 * np.roll(emb, 3, 0)[..., None]
    chip = T.sstep(0.78, 0.83, f * 0.6 + nz(203, 1.6, 3) * 0.4)
    c = mix(c, hx('#5b3a26'), chip * 0.8)
    return dict(c=np.clip(c, 0, 1), h=0.5 + 0.4 * emb - 0.2 * chip, r=0.5 + 0.3 * chip, m=0.0)


def s_canvas():
    w = weave(48, 211, '#b9b3a2', '#e6e1d0', 0.6)
    st = T.sstep(0.6, 0.85, nz(212, 2.4, 1))
    w['c'] = mix(w['c'], hx('#8d8570'), st * 0.35)
    fold = 0.5 + 0.5 * np.sin((X * 3 + nz(213, 3, 1) * 0.8) * 2 * math.pi)
    w['c'] = w['c'] * (0.9 + 0.12 * fold[..., None])
    w['h'] = 0.3 * w['h'] + 0.5 * fold
    return w


def s_burlap():
    w = weave(22, 221, '#7a6238', '#c4a66a', 1.0)
    st = np.abs(Y - 0.12) < 0.012
    dash = (np.floor(X * 26) % 2 == 0)
    w['c'] = mix(w['c'], hx('#3b2c18'), st * dash * 0.9)
    stamp = (np.abs(X - 0.5) < 0.22) & (np.abs(Y - 0.55) < 0.14)
    ring = stamp & ~((np.abs(X - 0.5) < 0.2) & (np.abs(Y - 0.55) < 0.12))
    w['c'] = mix(w['c'], hx('#3a3f52'), ring * 0.55)
    return w


def s_rope():
    k = 9
    t = (X * k + Y * 3.0) % 1
    strand = np.sin(t * math.pi)
    n = nz(231, 1.4, 10)
    c = mix(hx('#6e5a36'), hx('#cdb786'), np.clip(strand * 0.8 + 0.3 * (n - 0.5), 0, 1))
    return dict(c=c, h=strand, r=0.95, m=0.0)


def s_cone():
    n = nz(241, 2.2, 1); f = nz(242, 1.2, 10)
    white = flat('#efefea') * (0.9 + 0.12 * n[..., None])
    c = flat('#e8581a') * (0.88 + 0.2 * n[..., None])
    band = (Y > 0.22) & (Y < 0.42)
    c = np.where(band[..., None], white, c)
    band2 = (Y > 0.52) & (Y < 0.60)
    c = np.where(band2[..., None], white, c)
    base = Y > 0.86
    grime = T.sstep(0.45, 0.9, Y + 0.3 * (f - 0.5)) * 0.4
    c = mix(c, hx('#4a4034'), grime)
    c = np.where(base[..., None], flat('#1e1e1e') * (0.8 + 0.5 * f[..., None]), c)
    scuff = T.sstep(0.78, 0.85, nz(243, 1.2, 14))
    c = mix(c, hx('#3a3530'), scuff * 0.5)
    return dict(c=np.clip(c, 0, 1), h=0.5 + 0.1 * band, r=0.6, m=0.0)


def s_buoy():
    n = nz(251, 2.2, 1); f = nz(252, 1.2, 10)
    c = flat('#c9321f') * (0.85 + 0.25 * n[..., None])
    band = (Y > 0.4) & (Y < 0.6)
    c = np.where(band[..., None], flat('#ecebe4') * (0.88 + 0.14 * n[..., None]), c)
    scuff = T.sstep(0.7, 0.8, f * 0.5 + nz(253, 1.6, 4) * 0.5)
    c = mix(c, hx('#d9c9b8'), scuff * 0.55)
    alg = T.sstep(0.7, 0.95, Y + 0.2 * (f - 0.5))
    c = mix(c, hx('#4a5a2a'), alg * 0.7)
    barn = (T.voronoi(N, 20, 254)[0] < 0.12) & (Y > 0.75) & (f > 0.4)
    c = mix(c, hx('#cfcabb'), barn * 0.8)
    return dict(c=np.clip(c, 0, 1), h=0.5 - 0.2 * scuff + 0.3 * barn, r=0.55 + 0.3 * alg, m=0.0)


def s_hazard():
    st = ((X + Y) * 4) % 1 < 0.5
    n = nz(261, 2.2, 1); f = nz(262, 1.2, 10)
    c = np.where(st[..., None], flat('#e9bb17'), flat('#1c1c1c')) * (0.85 + 0.22 * n[..., None])
    chip = T.sstep(0.74, 0.8, f * 0.6 + nz(263, 1.6, 3) * 0.4)
    c = mix(c, hx('#6f6a62'), chip * 0.75)
    return dict(c=np.clip(c, 0, 1), h=0.6 - 0.3 * chip, r=0.6, m=0.0)


def s_glass():
    n = nz(271, 2.4, 1)
    c = mix(hx('#14202a'), hx('#3d5566'), np.clip(0.2 + 0.5 * (1 - Y) + 0.3 * (n - 0.5), 0, 1))
    streak = np.clip(1 - np.abs((X - Y * 0.6) - 0.25) / 0.07, 0, 1) + 0.6 * np.clip(1 - np.abs((X - Y * 0.6) - 0.42) / 0.025, 0, 1)
    c = mix(c, hx('#a9c3cf'), np.clip(streak, 0, 1) * 0.35)
    dust = np.clip(1 - np.minimum.reduce([X, 1 - X, Y, 1 - Y]) / 0.22, 0, 1) ** 2
    c = mix(c, hx('#8b8676'), dust * 0.5)
    fr = (np.minimum.reduce([X, 1 - X, Y, 1 - Y]) < 0.07) | (np.abs(X - 0.5) < 0.022) | (np.abs(Y - 0.5) < 0.022)
    c = np.where(fr[..., None], s_paint_white()['c'], c)
    return dict(c=c, h=np.where(fr, 0.9, 0.3), r=np.where(fr, 0.7, 0.12 + 0.5 * dust), m=0.0)


def s_door():
    w = painted(281, '#4f6b5a', '#5a554d', '#8c877d', 0.3, k=6)
    c = np.transpose(w['c'], (1, 0, 2)).copy(); h = w['h'].T.copy()
    brace = (np.abs(Y - 0.2) < 0.045) | (np.abs(Y - 0.8) < 0.045) | ((np.abs((Y - 0.5) + (X - 0.5) * 0.62) < 0.04) & (Y > 0.2) & (Y < 0.8))
    c = np.where(brace[..., None], c * 1.12, c); h = np.where(brace, 0.95, h * 0.6)
    edge = np.clip(1 - np.abs(np.abs(Y - 0.2) - 0.045) / 0.008, 0, 1) + np.clip(1 - np.abs(np.abs(Y - 0.8) - 0.045) / 0.008, 0, 1)
    c = c * (1 - 0.4 * np.clip(edge, 0, 1)[..., None])
    for hy in (0.2, 0.8):
        c = mix(c, hx('#26221f'), (np.abs(Y - hy) < 0.028) & (X < 0.24))
    c = mix(c, hx('#201d1b'), np.hypot(X - 0.88, (Y - 0.5) * 0.6) < 0.035)
    c = mix(c, hx('#1b1815'), (np.minimum.reduce([X, 1 - X, Y, 1 - Y]) < 0.012))
    return dict(c=np.clip(c, 0, 1), h=h, r=0.7, m=0.0)


def s_fur():
    g = grain(291, 9, 1.5) * 0.6 + grain(292, 28, 1.2) * 0.4
    c = flat('#d8d8d8') * (0.78 + 0.34 * g[..., None])
    return dict(c=np.clip(c, 0, 1), h=g, r=0.9, m=0.0)


def s_wool():
    F1, F2, ID, _, _ = T.voronoi(N, 12, 301)
    dome = np.clip(1 - F1 * 1.6, 0, 1)
    n = nz(302, 1.6, 4)
    c = mix(hx('#9c958a'), hx('#efeadb'), np.clip(0.25 + 0.7 * dome + 0.2 * (n - 0.5), 0, 1))
    return dict(c=c, h=dome, r=0.97, m=0.0)


def s_feathers():
    k = 9
    row = np.floor(Y * k); u = (X * k + 0.5 * (row % 2)) % 1; v = (Y * k) % 1
    d = np.hypot((u - 0.5) * 1.0, (v - 0.1))
    scal = np.clip((d - 0.42) / 0.18, 0, 1)
    shaft = np.abs(u - 0.5) < 0.03
    n = nz(311, 2.0, 2)
    c = flat('#e3e3e3') * (1 - 0.28 * scal[..., None]) * (0.92 + 0.12 * n[..., None])
    c = mix(c, c * 0.82, shaft * 0.5)
    return dict(c=np.clip(c, 0, 1), h=1 - scal, r=0.85, m=0.0)


def s_wing():
    # the span along x (root at the left, tip at the right), the leading edge at the top
    k = 16
    u = (X * k) % 1
    line = np.clip(1 - np.abs(u - 0.5) / 0.08, 0, 1) * T.sstep(0.3, 0.55, Y)
    cov = 0.5 + 0.5 * np.sin((Y * 6 + 0.15 * np.sin(X * 40)) * 2 * math.pi)
    n = nz(321, 2.0, 2)
    c = flat('#e0e0e0') * (0.92 + 0.12 * n[..., None]) * (1 - 0.1 * cov[..., None] * (Y[..., None] < 0.4))
    c = mix(c, c * 0.6, line * 0.6)
    tip = T.sstep(0.74, 0.86, X + 0.06 * np.sin(Y * 30))
    c = mix(c, hx('#1e1e20'), tip * 0.92)
    c = mix(c, c * 0.8, T.sstep(0.85, 1.0, Y) * 0.4)
    return dict(c=np.clip(c, 0, 1), h=0.5 - 0.3 * line, r=0.8, m=0.0)


def s_seal():
    n = nz(331, 2.2, 1)
    F1, F2, ID, _, _ = T.voronoi(N, 11, 332)
    spot = (1 - T.sstep(0.18, 0.26, F1)) * (ID > 0.35)
    c = mix(hx('#6f6c66'), hx('#a9a69c'), n)
    c = mix(c, hx('#34322f'), spot * 0.75)
    return dict(c=c, h=0.5 + 0.1 * n, r=0.35, m=0.0)


def s_shell():
    dx, dy = X - 0.5, 1.0 - Y
    ang = np.arctan2(dx, dy); rr = np.hypot(dx, dy)
    rib = 0.5 + 0.5 * np.cos(ang * 22)
    band = 0.5 + 0.5 * np.sin(rr * 26 + 0.6 * nz(341, 3, 1))
    c = mix(hx('#d9b9a0'), hx('#f4ece0'), np.clip(0.55 * rib + 0.3 * band, 0, 1))
    c = mix(c, hx('#c07a6a'), T.sstep(0.6, 0.9, band) * 0.35)
    return dict(c=c, h=rib, r=0.5, m=0.0)


def s_crab():
    F1, F2, ID, _, _ = T.voronoi(N, 16, 351)
    bump = np.clip(1 - F1 * 2.2, 0, 1)
    n = nz(352, 2.2, 1)
    c = mix(hx('#8f2f16'), hx('#e0672a'), np.clip(0.3 + 0.5 * n + 0.3 * bump, 0, 1))
    c = mix(c, hx('#f1c58c'), (bump > 0.7) * 0.6)
    return dict(c=c, h=bump, r=0.5, m=0.0)


def s_bone():
    g = grain(361, 16, 1.8); n = nz(362, 2.4, 1)
    c = mix(hx('#b9ad92'), hx('#efe8d6'), np.clip(0.5 * g + 0.5 * n, 0, 1))
    crack = T.sstep(0.86, 0.92, grain(363, 26, 1.6))
    c = mix(c, hx('#5c5140'), crack * 0.7)
    return dict(c=c, h=0.5 + 0.2 * g - 0.4 * crack, r=0.7, m=0.0)


def s_cap_agaric():
    n = nz(371, 2.2, 1)
    c = mix(hx('#a81710'), hx('#e03a1c'), n)
    c = mix(c, hx('#f0802a'), T.sstep(0.8, 1.0, Y) * 0.5)
    F1, F2, ID, _, _ = T.voronoi(N, 7, 372)
    wart = (1 - T.sstep(0.13, 0.2, F1 * (0.7 + 0.8 * ID))) * (Y < 0.9)
    c = mix(c, hx('#f3eee0'), wart)
    return dict(c=c, h=0.4 + 0.6 * wart, r=0.45, m=0.0)


def s_cap_plain():
    n = nz(381, 2.2, 1)
    streak = streaks(382, 10, 1.8)
    c = flat('#e0e0e0') * (0.78 + 0.2 * n[..., None] + 0.12 * streak[..., None])
    c = c * (0.82 + 0.18 * T.sstep(0.0, 0.5, Y)[..., None])
    c = mix(c, c * 0.75, T.sstep(0.9, 1.0, Y))
    return dict(c=np.clip(c, 0, 1), h=0.5 + 0.2 * streak, r=0.55, m=0.0)


def s_gills():
    g = 0.5 + 0.5 * np.sin(X * 2 * math.pi * 30)
    n = nz(391, 2.2, 1)
    c = mix(hx('#b9a98a'), hx('#f1e9d6'), np.clip(0.3 + 0.6 * g + 0.2 * (n - 0.5), 0, 1))
    return dict(c=c, h=g, r=0.8, m=0.0)


def s_nest():
    s = strokes(401, 1700, 0.22, 0.012, ['#6b5233', '#8f7447', '#4a3a26', '#a8915f', '#3a2c1c'], '#241a10')
    return dict(c=s[..., :3], h=lum(s[..., :3]), r=0.95, m=0.0)


def s_ash():
    F1, F2, ID, _, _ = T.voronoi(N, 10, 411)
    crack = np.clip(1 - (F2 - F1) / 0.1, 0, 1)
    n = nz(412, 2.0, 2)
    c = mix(hx('#0f0e0d'), hx('#3a3836'), np.clip(0.5 * ID + 0.5 * n, 0, 1))
    c = mix(c, hx('#a9a59c'), crack * (0.4 + 0.6 * n) * 0.9)
    return dict(c=c, h=1 - crack, r=0.95, m=0.0)


def s_signboard():
    n = nz(421, 2.4, 1); g = grain(422, 18)
    c = flat('#ecebe5') * (0.9 + 0.1 * n[..., None]) * (0.95 + 0.06 * g[..., None])
    m = np.minimum.reduce([X, 1 - X, Y, 1 - Y])
    c = mix(c, hx('#8f8a7c'), T.sstep(0.62, 0.8, nz(423, 2.2, 2) * 0.6 + (1 - T.sstep(0.05, 0.3, m)) * 0.5) * 0.45)
    c = mix(c, hx('#7a705c'), T.sstep(0.72, 0.9, streaks(424, 20)) * 0.25)
    c = mix(c, hx('#2c3b33'), (m < 0.05))
    for (sx, sy) in [(0.1, 0.1), (0.9, 0.1), (0.1, 0.9), (0.9, 0.9)]:
        c = mix(c, hx('#3a3a3a'), np.hypot(X - sx, Y - sy) < 0.014)
    return dict(c=np.clip(c, 0, 1), h=np.where(m < 0.05, 0.9, 0.5), r=0.6, m=0.0)


def s_plain_white():
    return dict(c=flat('#f2f2f2') * (0.97 + 0.05 * nz(431, 2.2, 1)[..., None]), h=0.5 + 0 * X, r=0.7, m=0.0)


def s_plain_dark():
    return dict(c=flat('#0d0d0e') * (0.9 + 0.3 * nz(441, 2.2, 1)[..., None]), h=0.5 + 0 * X, r=0.3, m=0.0)


# ---------------------------------------------------------------- the alpha-cut cards (drawn with Pillow, 4x)
DS = 4
DN = A.CELL * DS


def canvas():
    im = Image.new('RGBA', (DN, DN), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def rgb(h, k=1.0, a=255):
    c = np.clip(hx(h) * k, 0, 1)
    return (int(c[0] * 255), int(c[1] * 255), int(c[2] * 255), a)


def P(pts):
    return [(x * DN, y * DN) for x, y in pts]


def bleed(c, al):
    """fill the transparent part with the nearby opaque colour, so filtering shows no dark fringe"""
    w = (al > 0.5).astype(np.float64)[..., None]
    mean = (c * w).sum((0, 1)) / max(w.sum(), 1e-6)
    out = np.ones_like(c) * mean
    for s in (24, 12, 6, 3):          # coarse first; the finer fill overrides it near the shape
        bw = T.blur(w, s); bc = T.blur(c * w, s)
        out = np.where(bw > 0.02, bc / np.maximum(bw, 1e-4), out)
    t = np.clip((al - 0.2) / 0.4, 0, 1)[..., None]
    return c * t + out * (1 - t)


def finish_card(im, seed, bump=0.5, rough=0.8, grainy=0.12):
    """a Pillow RGBA picture at DN -> cell maps at N (colour bled into the transparent part, alpha kept)"""
    a = np.asarray(im.convert('RGBa').resize((N, N), Image.LANCZOS).convert('RGBA')).astype(np.float64) / 255
    al = a[..., 3]
    c = bleed(a[..., :3], al)
    c = np.clip(c * (1 - grainy / 2 + grainy * nz(seed, 1.6, 6)[..., None]), 0, 1)
    return dict(c=c, h=bump * T.blur(al, 2) * (0.6 + 0.4 * lum(c)), r=rough, m=0.0, a=al)


def leaf_shape(cx, cy, L, W, ang, k=10):
    pts = []
    prof = lambda t: W * math.sin(t * math.pi) ** 0.7 * (1 - 0.35 * t)
    for i in range(k + 1):
        pts.append((i / k * L, prof(i / k)))
    for i in range(k, -1, -1):
        pts.append((i / k * L, -prof(i / k)))
    ca, sa = math.cos(ang), math.sin(ang)
    return [(cx + x * ca - y * sa, cy + x * sa + y * ca) for x, y in pts]


def c_butterfly(body, edge, spots, seed):
    # the right-hand wing pair: the body line is the left edge, the head toward the top
    im, d = canvas()
    fore = [(0.02, 0.50), (0.10, 0.22), (0.38, 0.05), (0.80, 0.03), (0.97, 0.14), (0.90, 0.36), (0.66, 0.50), (0.30, 0.55)]
    hind = [(0.02, 0.50), (0.30, 0.52), (0.62, 0.54), (0.80, 0.70), (0.74, 0.90), (0.50, 0.97), (0.26, 0.90), (0.08, 0.72)]
    for poly in (hind, fore):
        d.polygon(P(poly), fill=rgb(edge))
        cx = sum(p[0] for p in poly) / len(poly); cy = sum(p[1] for p in poly) / len(poly)
        d.polygon(P([(cx + (x - cx) * 0.80 - 0.02, cy + (y - cy) * 0.80) for x, y in poly]), fill=rgb(body))
        d.polygon(P([(cx + (x - cx) * 0.45 - 0.08, cy + (y - cy) * 0.45) for x, y in poly]), fill=rgb(body, 1.18))
    for (sx, sy, sr) in [(0.80, 0.12, 0.035), (0.88, 0.24, 0.028), (0.66, 0.10, 0.025), (0.66, 0.80, 0.03), (0.42, 0.90, 0.025), (0.72, 0.66, 0.022)]:
        d.ellipse([(sx - sr) * DN, (sy - sr) * DN, (sx + sr) * DN, (sy + sr) * DN], fill=rgb(spots))
    for i in range(7):
        a = -1.25 + i * 0.36
        d.line(P([(0.03, 0.50), (0.03 + math.cos(a) * 0.8, 0.50 + math.sin(a) * 0.45)]), fill=rgb(edge, 1.0, 110), width=DS)
    return finish_card(im, seed, 0.2, 0.7, 0.06)


def c_dragonfly_wing():
    im, d = canvas()
    for (y0, y1, x1) in [(0.14, 0.42, 0.97), (0.56, 0.88, 0.92)]:
        ym = (y0 + y1) / 2
        poly = [(0.02, ym - 0.03), (0.3, y0 + 0.03), (0.7, y0), (x1, ym - 0.04), (x1, ym + 0.05), (0.7, y1), (0.3, y1 - 0.02), (0.02, ym + 0.03)]
        d.polygon(P(poly), fill=rgb('#c9d6d6'))
        for i in range(1, 14):
            x = 0.02 + (x1 - 0.02) * i / 14
            d.line(P([(x, y0), (x + 0.02, y1)]), fill=rgb('#5d6b6e'), width=DS)
        for yy in (ym - 0.06, ym, ym + 0.06):
            d.line(P([(0.02, ym), (x1, yy)]), fill=rgb('#3f4b4e'), width=DS)
        d.polygon(P(poly), outline=rgb('#2c3436'), width=2 * DS)
        d.rectangle([(x1 - 0.14) * DN, (y0 + 0.01) * DN, (x1 - 0.05) * DN, (y0 + 0.06) * DN], fill=rgb('#3a2c22'))
    # keep only the wing shapes (the vein lines overshoot)
    mask, md = canvas()
    for (y0, y1, x1) in [(0.14, 0.42, 0.97), (0.56, 0.88, 0.92)]:
        ym = (y0 + y1) / 2
        md.polygon(P([(0.02, ym - 0.03), (0.3, y0 + 0.03), (0.7, y0), (x1, ym - 0.04), (x1, ym + 0.05), (0.7, y1), (0.3, y1 - 0.02), (0.02, ym + 0.03)]), fill=(255, 255, 255, 255))
    a = np.asarray(im).copy(); a[..., 3] = np.asarray(mask)[..., 3]
    return finish_card(Image.fromarray(a, 'RGBA'), 502, 0.1, 0.3, 0.04)


def c_leaf_card():
    im, d = canvas()
    r = np.random.default_rng(511)
    cols = ['#8a5a24', '#b9862e', '#6b4a22', '#a36a2a', '#c9a23a', '#7a3d1c', '#93752c']
    pts = [(0.2, 0.2), (0.55, 0.16), (0.82, 0.3), (0.3, 0.5), (0.62, 0.52), (0.85, 0.7), (0.18, 0.8), (0.5, 0.82), (0.07, 0.47), (0.75, 0.9)]
    for (cx, cy) in pts:
        ang = r.uniform(0, 2 * math.pi); L = r.uniform(0.2, 0.3); W = L * r.uniform(0.28, 0.4)
        cx -= math.cos(ang) * L / 2; cy -= math.sin(ang) * L / 2
        col = cols[r.integers(len(cols))]; k = r.uniform(0.85, 1.15)
        d.polygon(P(leaf_shape(cx, cy, L, W, ang)), fill=rgb(col, k))
        d.line(P([(cx, cy), (cx + math.cos(ang) * L, cy + math.sin(ang) * L)]), fill=rgb(col, k * 0.6), width=DS)
        for t in (0.3, 0.5, 0.7):
            bx = cx + math.cos(ang) * L * t; by = cy + math.sin(ang) * L * t
            for s in (1, -1):
                d.line(P([(bx, by), (bx + math.cos(ang + s * 0.9) * W * 0.8, by + math.sin(ang + s * 0.9) * W * 0.8)]), fill=rgb(col, k * 0.7), width=DS // 2)
    return finish_card(im, 512, 0.5, 0.85, 0.2)


def frond(d, x0, y0, ang, L, W, col, k, wav, seed, lobes=0):
    r = np.random.default_rng(seed)
    n = 18; left = []; right = []
    ph = r.uniform(0, 6)
    x, y = x0, y0
    for i in range(n + 1):
        t = i / n
        a = ang + wav * math.sin(t * 5 + ph)
        x += math.cos(a) * L / n; y += math.sin(a) * L / n
        w = W * (0.35 + 0.65 * math.sin(min(1, t * 1.15) * math.pi) ** 0.6) * (1 + lobes * math.sin(t * 40 + ph))
        left.append((x - math.sin(a) * w, y + math.cos(a) * w)); right.append((x + math.sin(a) * w, y - math.cos(a) * w))
    d.polygon(P(left + right[::-1]), fill=rgb(col, k))
    mid = [((l[0] + q[0]) / 2, (l[1] + q[1]) / 2) for l, q in zip(left, right)]
    d.line(P(mid), fill=rgb(col, k * 0.62), width=DS)
    return mid


def c_seaweed():
    im, d = canvas()
    r = np.random.default_rng(521)
    for i in range(9):
        a = -math.pi / 2 + r.uniform(-0.75, 0.75)
        frond(d, 0.5 + r.uniform(-0.12, 0.12), 0.99, a, r.uniform(0.6, 0.95), r.uniform(0.03, 0.055), ['#4a5a1e', '#6a7a2a', '#3a4a22', '#7d7a2e'][i % 4],
              r.uniform(0.8, 1.2), 0.35, 522 + i, 0.25)
    return finish_card(im, 523, 0.5, 0.35, 0.15)


def c_grass_blades():
    im, d = canvas()
    r = np.random.default_rng(531)
    for i in range(34):
        a = -math.pi / 2 + r.normal(0, 0.42)
        frond(d, 0.5 + r.uniform(-0.2, 0.2), 0.995, a, r.uniform(0.5, 0.97), r.uniform(0.012, 0.022), ['#b9b678', '#d6cf90', '#9aa05e', '#c9bd7a'][i % 4],
              r.uniform(0.8, 1.15), 0.18, 532 + i)
    return finish_card(im, 533, 0.4, 0.8, 0.1)


def c_pine_twig():
    im, d = canvas()
    r = np.random.default_rng(541)
    pts = [(0.02 + 0.95 * t, 0.5 + 0.06 * math.sin(t * 4)) for t in np.linspace(0, 1, 30)]
    for i, (x, y) in enumerate(pts[1:]):
        for s in (1, -1):
            for _ in range(3):
                a = s * r.uniform(0.6, 1.25) + 0.15
                L = r.uniform(0.14, 0.26) * (1 - 0.3 * i / 30)
                d.line(P([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)]), fill=rgb(['#2f5a22', '#3f7030', '#255020', '#56803a'][r.integers(4)], r.uniform(0.8, 1.2)),
                       width=int(DS * 1.5))
    d.line(P(pts), fill=rgb('#4a3626'), width=4 * DS)
    return finish_card(im, 542, 0.4, 0.7, 0.1)


def c_spoke_wheel():
    im, d = canvas()
    c = DN / 2
    for (r0, col, w) in [(0.485, '#161616', 0.045), (0.435, '#b9b9b4', 0.02)]:
        d.ellipse([c - r0 * DN, c - r0 * DN, c + r0 * DN, c + r0 * DN], outline=rgb(col), width=int(w * DN))
    for i in range(18):
        a = i * 2 * math.pi / 18
        o = 0.35 if i % 2 else -0.35
        d.line([(c + math.cos(a + o) * 0.03 * DN, c + math.sin(a + o) * 0.03 * DN), (c + math.cos(a) * 0.42 * DN, c + math.sin(a) * 0.42 * DN)],
               fill=rgb('#a9a9a4'), width=int(1.6 * DS))
    d.ellipse([c - 0.045 * DN, c - 0.045 * DN, c + 0.045 * DN, c + 0.045 * DN], fill=rgb('#55585c'))
    return finish_card(im, 551, 0.3, 0.5, 0.05)


def c_net():
    im, d = canvas()
    k = 7
    for i in range(-k, 2 * k + 1):
        d.line(P([(i / k, 0), (i / k + 1, 1)]), fill=rgb('#6f7d5a'), width=int(2.2 * DS))
        d.line(P([(i / k, 0), (i / k - 1, 1)]), fill=rgb('#5f6d4e'), width=int(2.2 * DS))
    return finish_card(im, 561, 0.4, 0.9, 0.2)


def c_wire_fence():
    im, d = canvas()
    for y in (0.1, 0.3, 0.5, 0.7, 0.9):
        d.line(P([(0, y), (1, y)]), fill=rgb('#8f9294'), width=int(2.6 * DS))
        for x in np.arange(0.0625, 1, 0.125):
            d.line(P([(x - 0.012, y - 0.02), (x + 0.012, y + 0.02)]), fill=rgb('#5a5d60'), width=int(2 * DS))
            d.line(P([(x - 0.012, y + 0.02), (x + 0.012, y - 0.02)]), fill=rgb('#5a5d60'), width=int(2 * DS))
    for x in (0.25, 0.75):
        d.line(P([(x, 0.08), (x, 0.92)]), fill=rgb('#6f7275'), width=int(2 * DS))
    return finish_card(im, 571, 0.3, 0.5, 0.25)


def c_feather():
    im, d = canvas()
    ts = np.linspace(0, 1, 24)
    quill = [(0.04 + 0.92 * t, 0.5 + 0.05 * math.sin(t * 3)) for t in ts]
    vane = lambda t: math.sin(min(1, max(0, (t - 0.12)) * 1.25) * math.pi) ** 0.6
    up = [(x, y - 0.17 * vane(t)) for (x, y), t in zip(quill, ts)]
    dn = [(x, y + 0.12 * vane(t)) for (x, y), t in zip(quill, ts)]
    d.polygon(P(up + dn[::-1]), fill=rgb('#e9e9e6'))
    d.polygon(P(up[14:] + dn[14:][::-1]), fill=rgb('#55585c'))
    for i in range(3, 23):
        d.line(P([quill[i], (up[i][0] + 0.03, up[i][1])]), fill=rgb('#9a9a98', 1, 160), width=DS // 2)
        d.line(P([quill[i], (dn[i][0] + 0.03, dn[i][1])]), fill=rgb('#9a9a98', 1, 160), width=DS // 2)
    d.line(P(quill), fill=rgb('#f6f3e8'), width=int(1.5 * DS))
    return finish_card(im, 581, 0.3, 0.6, 0.05)


def c_wrack():
    im, d = canvas()
    r = np.random.default_rng(591)

    def branch(x, y, a, L, w, depth):
        mid = frond(d, x, y, a, L, w, ['#3f3a1c', '#5a4f22', '#4a4a20'][depth % 3], r.uniform(0.85, 1.2), 0.25, int(r.integers(1e6)))
        ex, ey = mid[-1]
        if depth < 3:
            for s in (-1, 1):
                branch(ex, ey, a + s * r.uniform(0.35, 0.7), L * 0.72, w * 0.85, depth + 1)
        else:
            d.ellipse([(ex - 0.022) * DN, (ey - 0.022) * DN, (ex + 0.022) * DN, (ey + 0.022) * DN], fill=rgb('#7a6a2c'))
    for i in range(5):
        branch(0.5, 0.5, i * 2 * math.pi / 5 + r.uniform(-0.3, 0.3), 0.17, 0.022, 0)
    return finish_card(im, 592, 0.5, 0.3, 0.15)


def c_twig_card():
    im, d = canvas()
    r = np.random.default_rng(601)

    def br(x, y, a, L, w, depth):
        x1 = x + math.cos(a) * L; y1 = y + math.sin(a) * L
        d.line(P([(x, y), (x1, y1)]), fill=rgb('#4a3a2a', r.uniform(0.8, 1.25)), width=max(DS, int(w * DN)))
        if depth < 4:
            for s in (-1, 1):
                if r.random() < 0.85:
                    t = r.uniform(0.4, 1.0)
                    br(x + math.cos(a) * L * t, y + math.sin(a) * L * t, a + s * r.uniform(0.35, 0.8), L * 0.62, w * 0.6, depth + 1)
    br(0.03, 0.5, 0.0, 0.5, 0.03, 0)
    br(0.5, 0.5, 0.1, 0.3, 0.02, 1)
    return finish_card(im, 602, 0.4, 0.9, 0.1)


def c_straw():
    s = strokes(611, 150, 0.5, 0.008, ['#c9b06a', '#a8915f', '#e0cf90', '#8f7447'], '#b9a05f', n=DN, alpha=True)
    return finish_card(Image.fromarray((s * 255).astype(np.uint8), 'RGBA'), 612, 0.4, 0.9, 0.1)


def c_kelp():
    im, d = canvas()
    for i, (y, w) in enumerate([(0.2, 0.085), (0.52, 0.11), (0.82, 0.075)]):
        frond(d, 0.0, y, 0.0, 1.0, w, ['#5a4a1e', '#6a5a22', '#4a4420'][i], 1.0 + 0.1 * i, 0.12, 620 + i, 0.18)
    return finish_card(im, 623, 0.5, 0.3, 0.2)


def c_spare():
    return dict(c=flat('#808080'), h=0 * X, r=0.8, m=0.0, a=0 * X)


CARDS = dict(butterfly_a=lambda: c_butterfly('#e07a1c', '#1c1410', '#f3ead6', 491), butterfly_b=lambda: c_butterfly('#5b8fd6', '#18202e', '#e9f0f6', 492),
             dragonfly_wing=c_dragonfly_wing, leaf_card=c_leaf_card, seaweed=c_seaweed, grass_blades=c_grass_blades, pine_twig=c_pine_twig,
             spoke_wheel=c_spoke_wheel, net=c_net, wire_fence=c_wire_fence, feather=c_feather, wrack=c_wrack, twig_card=c_twig_card, straw=c_straw,
             kelp=c_kelp, spare=c_spare)


def make_cell(name):
    d = (CARDS.get(name) or globals()['s_' + name])()
    full = lambda v: (np.ones((N, N)) * v) if np.ndim(v) == 0 else np.asarray(v, np.float64)
    return dict(c=T.downsample(np.clip(d['c'], 0, 1), SS), h=T.downsample(full(d['h']), SS), r=T.downsample(full(d['r']), SS),
                m=T.downsample(full(d['m']), SS), a=T.downsample(full(d.get('a', 1.0)), SS))


def build_props(only=None):
    S = A.SIZE; Cn = A.CELL
    os.makedirs(A.TEXDIR, exist_ok=True); os.makedirs(WORK, exist_ok=True)
    cp = os.path.join(A.TEXDIR, 'props_color.png')
    wn = os.path.join(WORK, 'props_normal_full.png'); wo = os.path.join(WORK, 'props_orm_full.png')
    if only and os.path.exists(cp) and os.path.exists(wn):
        col = np.asarray(Image.open(cp)).astype(np.float64) / 255
        nrm = np.asarray(Image.open(wn)).astype(np.float64) / 255
        orm = np.asarray(Image.open(wo)).astype(np.float64) / 255
    else:
        col = np.zeros((S, S, 4)); nrm = np.zeros((S, S, 3)); orm = np.zeros((S, S, 3)); only = None
    for i, name in enumerate(A.CELLS):
        if only and name not in only:
            continue
        d = make_cell(name)
        x0 = (i % A.GRID) * Cn; y0 = (i // A.GRID) * Cn
        col[y0:y0 + Cn, x0:x0 + Cn, :3] = d['c']; col[y0:y0 + Cn, x0:x0 + Cn, 3] = d['a']
        hpad = np.pad(d['h'], 2, mode='edge')
        nrm[y0:y0 + Cn, x0:x0 + Cn] = T.normal_from_height(hpad, 5.0)[2:-2, 2:-2] * 0.5 + 0.5
        ao = np.clip(0.55 + 0.45 * T.cavity_ao(hpad, (2, 6), 3.0)[2:-2, 2:-2], 0, 1)
        orm[y0:y0 + Cn, x0:x0 + Cn] = np.stack([ao, np.clip(d['r'], 0.05, 1), np.clip(d['m'], 0, 1)], -1)
        print('cell', name, flush=True)
    u8 = lambda a: (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(u8(col), 'RGBA').save(cp, optimize=True)
    fn = Image.fromarray(u8(nrm), 'RGB'); fo = Image.fromarray(u8(orm), 'RGB')
    fn.save(wn); fo.save(wo)          # full-size working copies, for rebuilding single cells (not in the repository)
    fn.resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(A.TEXDIR, 'props_normal.png'), optimize=True)
    fo.resize((S // 2, S // 2), Image.LANCZOS).save(os.path.join(A.TEXDIR, 'props_orm.png'), optimize=True)
    return cp


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('-')]
    if '--decals' not in sys.argv:
        print(build_props(args or None))
    if not args or '--decals' in sys.argv:
        import env_props_decals as D
        print(D.build())
