# Sky Runner environment: the flora set's wood and stone texture (plain Python: numpy + Pillow, env_texlib's periodic
# synthesis).
#   python art/scripts/env_flora_tex.py
# flora_wood: one 1024 x 1024 set (art/textures/env/flora_wood_color/_normal/_orm.png), three regions:
#   left half  (u 0-0.5, v 0-1): weathered bark with moss and lichen, fissured lengthwise; tiles along v and once
#              round a log (u 0-0.5); 1 m of bark across u, 2 m along v
#   right top  (u 0.5-1, v 0.5-1): a sawn or broken end: growth rings round the centre (u 0.75, v 0.75), radial checks,
#              darker heartwood, a rim of bark; a disc mapped by its radius
#   right bottom (u 0.5-1, v 0-0.5): lichen-spotted grey stone with moss in its hollows; tiles, 0.5 m across
import os, sys, math
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from env_texlib import *  # noqa

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
TEX = os.path.join(ROOT, 'art', 'textures', 'env')


def bark(n=1024):
    fiss = spectral(n, 951, 1.6, 3, 90, aniso=(np.pi / 2, 0.13))
    plates = sstep(0.35, 0.58, fiss)
    h = plates * 0.006 + spectral(n, 952, 2, 2, None) * 0.002
    c = palette(spectral(n, 953, 2, 1, 40), [(0, '#3a322a'), (0.5, '#544a3e'), (1, '#6e6352')])
    c = c * (0.55 + 0.45 * plates)[..., None]
    lich = sstep(0.64, 0.72, spectral(n, 954, 1.8, 3, 120)) * plates
    c = lerp(c, palette(spectral(n, 955, 1, 10, 200), [(0, '#8a9078'), (1, '#b8bca0')]), lich * 0.75)
    # moss: greens creeping up from the cracks and the lower side (low v = the log's underside is the lower texture rows)
    mz = spectral(n, 956, 2.2, 2, 30)
    moss = sstep(0.68, 0.86, mz * 0.8 + (1 - plates) * 0.3)
    c = lerp(c, palette(spectral(n, 957, 2, 20, 300), [(0, '#2e3c16'), (0.6, '#45561c'), (1, '#5e6c26')]), moss * 0.75)
    h = h + moss * 0.002
    ao = cavity_ao(h * 80, (2, 6), 8)
    rough = 0.9 - 0.1 * moss
    return c * (0.75 + 0.25 * ao)[..., None], h, ao, rough


def end_grain(n=512):
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * 2 - 1
    r = np.hypot(x, y)
    th = np.arctan2(y, x)
    wob = (spectral(n, 961, 2, 1, 8) - 0.5) * 0.06
    rr = r + wob
    rings = 0.5 + 0.5 * np.cos(rr * 2 * np.pi * 26)
    late = sstep(0.6, 0.95, rings)
    c = palette(np.clip(rr, 0, 1), [(0, '#5e4430'), (0.35, '#7e6248'), (0.7, '#9c805e'), (0.86, '#a88c68'), (0.9, '#3e342a'), (1, '#322a22')])
    c = c * (1 - 0.18 * late)[..., None]
    # radial checks (drying cracks)
    chk = np.zeros_like(r)
    rng = np.random.default_rng(962)
    for k in range(9):
        a0 = rng.uniform(-np.pi, np.pi); L = rng.uniform(0.3, 0.8)
        d = np.abs(np.angle(np.exp(1j * (th - a0 - 0.15 * np.sin(r * 9 + k)))))
        chk = np.maximum(chk, sstep(0.009 * (1 + (0.85 - r) * 1.5), 0.0, d) * (r < 0.86) * (r > 0.86 - L))
    c = lerp(c, col('#2a2018'), chk * 0.6)
    weather = spectral(n, 963, 2, 1, 30)
    c = lerp(c, col('#7e786c'), sstep(0.3, 0.85, weather) * 0.6)
    h = -chk * 0.004 + late * 0.0005 - (r > 0.88) * 0.0 + (r > 0.88) * 0.004
    ao = np.clip(1 - chk * 0.7, 0, 1)
    rough = np.full((n, n), 0.85)
    return c, h, ao, rough


def stone(n=512):
    F1, F2, ID, _, _ = voronoi(n, 7, 971, 0.9)
    base = palette(spectral(n, 972, 1.8, 2, 120) * 0.6 + ID * 0.4, [(0, '#6a6862'), (0.5, '#8a877e'), (1, '#a8a498')])
    grain = spectral(n, 973, 1.2, 40, None)
    c = base * (0.85 + 0.3 * grain)[..., None]
    h = spectral(n, 974, 2.2, 1, 60) * 0.01 + grain * 0.001
    lich = sstep(0.68, 0.74, spectral(n, 975, 1.6, 6, 150))
    c = lerp(c, col('#b8b48a'), lich * 0.7)
    lich2 = sstep(0.72, 0.78, spectral(n, 976, 1.6, 6, 150))
    c = lerp(c, col('#c8a050'), lich2 * 0.5)
    hollow = 1 - norm01(h)
    moss = sstep(0.62, 0.82, hollow * 0.7 + spectral(n, 977, 2, 2, 40) * 0.5)
    c = lerp(c, palette(spectral(n, 978, 2, 20, 200), [(0, '#33441a'), (1, '#55682a')]), moss * 0.7)
    ao = cavity_ao(h * 60, (2, 6, 18), 6)
    rough = 0.85 - 0.1 * lich + 0.05 * moss
    return c * (0.8 + 0.2 * ao)[..., None], h, ao, rough


def make():
    from PIL import Image as I
    bc, bh, bao, br = bark(1024)
    ec, eh, eao, er = end_grain(512)
    sc, sh, sao, sr = stone(512)
    W = 1024
    C = np.zeros((W, W, 3)); N = np.zeros((W, W, 3)); O = np.zeros((W, W, 3))

    def put(c, h, ao, rough, x, y, w, hh, strength):
        n = normal_from_height(h, strength)
        if c.shape[:2] != (hh, w):
            rs = lambda a: np.asarray(I.fromarray((np.clip(a, 0, 1) * 65535).astype(np.uint16) if a.ndim == 2 else (np.clip(a, 0, 1) * 255).astype(np.uint8)).resize((w, hh), I.LANCZOS), np.float64) / (65535 if a.ndim == 2 else 255)
            c = rs(c); ao = rs(ao); rough = rs(rough)
            n = np.stack([rs(n[..., k] * 0.5 + 0.5) for k in range(3)], -1) * 2 - 1
        C[y:y + hh, x:x + w] = c; N[y:y + hh, x:x + w] = n * 0.5 + 0.5
        O[y:y + hh, x:x + w] = np.stack([ao, rough, np.zeros_like(ao)], -1)

    put(bc, bh, bao, br, 0, 0, 512, 1024, 1024 / 1.0)
    put(ec, eh, eao, er, 512, 0, 512, 512, 512 / 0.5)
    put(sc, sh, sao, sr, 512, 512, 512, 512, 512 / 0.5)
    out = {}
    for kind, arr in (('color', C), ('normal', N), ('orm', O)):
        p = os.path.join(TEX, f'flora_wood_{kind}.png')
        Image.fromarray((np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)).save(p, optimize=True)
        out[kind] = round(os.path.getsize(p) / 1024, 1)
    return out


if __name__ == '__main__':
    print(make())
