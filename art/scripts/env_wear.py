"""The wear on everything built (src/render/wear.js): one tiling picture, assets/env/textures/wear.webp.

    python art/scripts/env_wear.py

red: fine scratches, 0 none to 1 deep. green: paint chips, spread evenly over 0 to 1, so "under k" is a share k of the
surface, in ragged flakes. blue: grime and water stains, spread evenly in the same way. Made from random numbers only.
"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

S = 1024
OUT = os.path.join(os.path.dirname(__file__), "..", "..", "assets", "env", "textures", "wear.webp")
rng = np.random.default_rng(20261228)
f = np.fft.fftfreq(S) * S
R = np.hypot(*np.meshgrid(f, f))


def field(lo, hi, slope, seed):
    """noise that tiles: random phases between lo and hi waves across, falling off by slope"""
    n = np.fft.fft2(np.random.default_rng(seed).standard_normal((S, S)))
    a = np.where((R >= lo) & (R <= hi), 1 / np.maximum(R, 1) ** slope, 0)
    out = np.real(np.fft.ifft2(n * a))
    return out / out.std()


def even(a):
    """the same shapes, their values spread evenly from 0 to 1"""
    o = np.empty(a.size)
    o[np.argsort(a, axis=None)] = np.linspace(0, 1, a.size)
    return o.reshape(a.shape)


def warp(a, u, v, k):
    y, x = np.mgrid[0:S, 0:S]
    return a[(y + (v * k).astype(int)) % S, (x + (u * k).astype(int)) % S]


def scratches():
    K = 2
    total = np.zeros((S, S))
    for n, width, length, deep in ((900, 1, (15, 130), .35), (260, 1, (80, 520), .6), (70, 2, (30, 260), 1.0)):
        im = Image.new("L", (S * K, S * K))
        d = ImageDraw.Draw(im)
        for _ in range(n):
            x, y = rng.random(2) * S
            # (most run much the same way: things are wiped, dragged and flown one way)
            a = rng.normal(0, .35) if rng.random() < .6 else rng.random() * np.pi
            bend, ln = rng.normal(0, .004), rng.uniform(*length)
            pts = [(x, y)]
            for _ in range(int(ln / 6)):
                a += bend + rng.normal(0, .015)
                x += np.cos(a) * 6
                y += np.sin(a) * 6
                pts.append((x, y))
            tone = int(255 * deep * rng.uniform(.3, 1))
            for ox in (-S, 0, S):
                for oy in (-S, 0, S):
                    d.line([((px + ox) * K, (py + oy) * K) for px, py in pts], fill=tone, width=width)
        total = np.maximum(total, np.asarray(im.resize((S, S), Image.BOX), float) / 255 * (2 if width == 1 else 1.2))
    # broken up, as a real one skips
    return np.clip(total * (.35 + .9 * even(field(20, 200, .6, 5))), 0, 1)


chips = even(warp(field(6, 420, 1.15, 1) + .55 * np.abs(field(24, 300, .9, 2)), field(3, 30, 1, 3), field(3, 30, 1, 4), 2))
grime = even(warp(field(2, 300, 1.45, 6) + .5 * -np.abs(field(3, 60, 1.2, 7)), field(2, 20, 1, 8), field(2, 20, 1, 9), 5))
img = np.stack([scratches(), chips, grime], -1)
Image.fromarray((img * 255 + .5).astype(np.uint8)).save(OUT, quality=88, method=6)
print(os.path.getsize(OUT) // 1024, "KB")
