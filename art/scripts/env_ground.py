# Sky Runner environment: tileable ground textures (plain Python: numpy + Pillow).
#   python art/scripts/env_ground.py [name ...]
# Each material is a height field in metres plus albedo and roughness, built from periodic noise, Voronoi stones and
# z-buffered splats (grass blades, leaves). Normal and AO come from the height, so every map agrees with the others.
import os, sys, time
import numpy as np
sys.path.insert(0, os.path.dirname(__file__))
from env_texlib import *  # noqa

# name: (tile size in metres, output px, working px multiplier)
SPEC = {
    'beach_sand': (4.0, 2048, 1), 'wet_sand': (4.0, 1024, 1), 'tropical_grass': (3.0, 2048, 1),
    'forest_floor': (4.0, 1024, 2), 'mossy_rock': (4.0, 1024, 1), 'granite_rock': (6.0, 1024, 1),
    'volcanic_rock': (4.0, 1024, 1), 'gravel': (2.0, 1024, 1), 'packed_dirt': (4.0, 1024, 1),
    'coral_rubble': (3.0, 1024, 1), 'asphalt': (4.0, 1024, 1), 'concrete_apron': (5.0, 1024, 1),
    # the generated world's biomes (step 5a-4): temperate meadow, boreal needles and moss, arid earth and sand, snow
    'meadow_grass': (3.0, 1024, 1), 'needle_moss': (4.0, 1024, 1), 'dry_earth': (4.0, 1024, 1),
    'desert_sand': (4.0, 1024, 1), 'snow': (4.0, 1024, 1),
}


def stones(n, cells, seed, round_=0.8, gap=0.06, jitter=0.9):
    """a pebble layer: per-pixel dome height (cell units), cell id, and an inside mask"""
    F1, F2, ID, OX, OY = voronoi(n, cells, seed, jitter)
    edge = (F2 - F1)  # 0 on the boundary between stones
    inside = sstep(gap, gap + 0.12, edge)
    dome = np.sqrt(np.clip(edge, 0, 1)) * round_ + (1 - round_) * sstep(0, 0.3, edge)
    return dome * inside, ID, inside, F1


def beach_sand(n, T):
    ppm = n / T
    r = rng(1)
    # ripples: integer wave numbers so they wrap, bent by a low-frequency warp
    y, x = np.mgrid[0:n, 0:n] / n
    w1 = spectral(n, 2, 3.0, 1, 6) - 0.5; w2 = spectral(n, 3, 3.0, 1, 6) - 0.5
    ph = 2 * np.pi * (11 * x + 5 * y) + w1 * 9 + w2 * 5
    rip = np.sin(ph + 0.6 * np.sin(ph))  # asymmetric ripple profile
    rip_amp = 0.006 * sstep(0.25, 0.75, spectral(n, 4, 2.5, 1, 4))
    footprints = spectral(n, 5, 1.6, 2, 40)
    grains = r.random((n, n))
    gh = blur(grains, 0.6) - 0.5
    h = rip * rip_amp + (footprints - 0.5) * 0.012 + gh * 0.0015
    # dry sand: pale, warm; darker grains and a few shell fragments
    base = palette(spectral(n, 6, 2.0, 1, 30) * 0.5 + grains * 0.5,
                   [(0, '#b9a684'), (0.45, '#d6c7a4'), (0.75, '#e2d6b8'), (1, '#efe6d0')])
    dark = (blur(r.random((n, n)), 0.7) > 0.62).astype(float) * 0.35
    c = base * (1 - dark[..., None] * np.array([0.45, 0.5, 0.55]))
    # ripple crests collect coarse, darker grains; troughs fine pale ones
    c *= (1 - 0.06 * np.clip(rip, 0, 1) * (rip_amp / 0.006))[..., None]
    # shell bits and coral fragments
    F1, F2, ID, _, _ = voronoi(n, 70, 7)
    shell = (F1 < 0.07 + 0.05 * (ID > 0.5)) & (ID > 0.82)
    shell_c = palette(ID, [(0, '#f3ede2'), (0.9, '#e8d9c8'), (0.95, '#d9b8a0'), (1, '#f6f0e8')])
    c = np.where(shell[..., None], shell_c, c)
    h = h + shell * 0.0015
    # dark organic specks (seaweed bits) here and there
    sp = (blur(r.random((n, n)), 1.2) > 0.68) & (spectral(n, 8, 2, 1, 6) > 0.7)
    c = np.where(sp[..., None], c * 0.55 * np.array([0.9, 0.85, 0.7]), c)
    rough = 0.9 + 0.08 * grains - 0.05 * shell
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=40)


def wet_sand(n, T):
    ppm = n / T
    r = rng(11)
    y, x = np.mgrid[0:n, 0:n] / n
    w1 = spectral(n, 12, 3.0, 1, 6) - 0.5
    ph = 2 * np.pi * (7 * x + 3 * y) + w1 * 8
    rip = np.sin(ph) * 0.003 * sstep(0.3, 0.8, spectral(n, 13, 2.5, 1, 4))
    grains = r.random((n, n))
    # backwash rills: fine anisotropic channels
    rills = spectral(n, 14, 1.4, 4, 120, aniso=(0.4, 3.5))
    h = rip + (rills - 0.5) * 0.0025 + (blur(grains, 0.6) - 0.5) * 0.0008
    # worm casts and small holes (crab burrows)
    F1, F2, ID, _, _ = voronoi(n, 40, 15)
    hole = (F1 < 0.05) & (ID > 0.85)
    h = h - hole * 0.006
    film = sstep(0.45, 0.75, spectral(n, 16, 2.2, 1, 10))  # where a water film still lies
    base = palette(spectral(n, 17, 2.0, 1, 30) * 0.6 + grains * 0.4, [(0, '#6f5f47'), (0.5, '#86745a'), (1, '#9c8a6d')])
    c = base * (1 - 0.12 * film)[..., None]
    c = np.where(hole[..., None], c * 0.5, c)
    # dark heavy-mineral streaks left by the backwash
    streak = sstep(0.66, 0.85, rills) * sstep(0.4, 0.7, spectral(n, 18, 2, 1, 5))
    c = c * (1 - 0.18 * streak)[..., None]
    rough = 0.55 - 0.4 * film + 0.08 * grains
    return dict(color=c, height=h, rough=np.clip(rough, 0.08, 1), ppm=ppm, aok=40)


def tropical_grass(n, T):
    ppm = n / T
    r = rng(21)
    soil_c = palette(spectral(n, 22, 2, 1, 50), [(0, '#3b2f1f'), (1, '#5a4a33')])
    soil_h = spectral(n, 23, 2, 1, 60) * 0.004
    Z = ZCanvas(n, soil_h, soil_c)
    patch = spectral(n, 24, 2.2, 1, 8)       # lush / dry patches
    patch2 = spectral(n, 25, 2.0, 2, 20)
    tuss = spectral(n, 26, 1.5, 12, 60)
    # blades: segments drawn as dense points, layered; dry thatch below, live grass above
    for layer, (count, Lm, hgt, dry) in enumerate([(26000, 0.07, 0.01, 1.0), (60000, 0.09, 0.03, 0.35), (60000, 0.11, 0.05, 0.0)]):
        k = count * (n // 1024) ** 2
        x0 = r.random(k) * n; y0 = r.random(k) * n
        ang = r.random(k) * 2 * np.pi
        L = Lm * ppm * (0.5 + r.random(k))
        steps = 14
        t = np.linspace(0, 1, steps)
        bend = (r.random(k) - 0.5) * 0.8
        X = x0[:, None] + np.cos(ang[:, None] + bend[:, None] * t) * L[:, None] * t
        Y = y0[:, None] + np.sin(ang[:, None] + bend[:, None] * t) * L[:, None] * t
        # blade width: two parallel lines of points
        wpx = max(1.0, 0.003 * ppm)
        nx = -np.sin(ang)[:, None]; ny = np.cos(ang)[:, None]
        Hs = hgt + 0.03 * (1 - t)[None, :] * (1 - dry) * 0.5 + r.random(k)[:, None] * 0.01 + t[None, :] * 0.002
        xi = np.floor(x0).astype(int) % n; yi = np.floor(y0).astype(int) % n
        p = patch[yi, xi]; p2 = patch2[yi, xi]; tu = tuss[yi, xi]
        Hs = Hs * (0.6 + 0.8 * tu)[:, None]
        d = np.clip(dry + (1 - dry) * (sstep(0.5, 0.9, p) * 0.3 + 0.3 * r.random(k) ** 3), 0, 1)
        green = palette(np.clip(r.random(k) * 0.7 + p2 * 0.3, 0, 1)[:, None], [(0, '#2c4214'), (0.5, '#4a6423'), (1, '#6c7f35')])[:, 0]
        straw = palette(r.random(k)[:, None], [(0, '#655a38'), (0.5, '#84774c'), (1, '#9e9168')])[:, 0]
        cb = (green * (1 - d[:, None]) + straw * d[:, None]) * (0.75 + 0.4 * tu)[:, None]
        cols = []
        xs = []; ys = []; hs = []
        for o in (-0.5, 0.5):
            xs.append(X + nx * o * wpx); ys.append(Y + ny * o * wpx); hs.append(Hs)
        xs = np.concatenate(xs, 1).ravel(); ys = np.concatenate(ys, 1).ravel(); hs = np.concatenate(hs, 1).ravel()
        # tip lighter, base darker
        tt = np.concatenate([t, t])[None, :]
        shade = (0.7 + 0.45 * tt) * np.ones((k, 1))
        cs = (cb[:, None, :] * shade[..., None]).reshape(-1, 3)
        rough = np.full(len(xs), 0.85)
        Z.splat_chunks(xs, ys, hs, cs, rough)
    h, c, ex, hit = Z.maps()
    c = blur(c, 0.35)
    h = blur(h, 0.4)
    rough = np.where(hit, 0.82, 0.95)
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=8)


def forest_floor(n, T):
    ppm = n / T
    r = rng(31)
    soil_c = palette(spectral(n, 32, 2, 1, 60), [(0, '#241a10'), (1, '#3e2e1c')])
    Z = ZCanvas(n, spectral(n, 33, 2, 1, 40) * 0.01, soil_c)
    # leaves: ellipses with a midrib, brown/ochre/dark, some green recent fall
    k = 9000 * (n // 1024) ** 2
    for batch in range(3):
        x0 = r.random(k) * n; y0 = r.random(k) * n
        ang = r.random(k) * np.pi
        Ll = (0.05 + 0.09 * r.random(k) ** 2) * ppm; Wl = Ll * (0.3 + 0.2 * r.random(k))
        hb = 0.01 + batch * 0.006 + r.random(k) * 0.005
        M = 90
        s = r.random((k, M)) * 2 - 1; q = (r.random((k, M)) * 2 - 1)
        w = np.sqrt(np.clip(1 - s * s, 0, 1)) * q
        ca, sa = np.cos(ang)[:, None], np.sin(ang)[:, None]
        X = x0[:, None] + ca * s * Ll[:, None] / 2 - sa * w * Wl[:, None] / 2
        Y = y0[:, None] + sa * s * Ll[:, None] / 2 + ca * w * Wl[:, None] / 2
        kind = r.random(k)
        cl = palette(r.random(k)[:, None], [(0, '#3f2a17'), (0.35, '#6a4524'), (0.65, '#8a6334'), (0.85, '#a7824a'), (1, '#5d5a2c')])[:, 0]
        cl = np.where((kind > 0.93)[:, None], palette(r.random(k)[:, None], [(0, '#3d5520'), (1, '#6a7a2a')])[:, 0], cl)
        curl = (r.random(k) * 0.006)[:, None]
        Hs = hb[:, None] + curl * np.abs(q) + 0.002 * (1 - np.abs(q))   # cupped leaves
        midrib = np.exp(-(q / 0.08) ** 2)
        cs = cl[:, None, :] * (0.85 + 0.15 * np.abs(q)[..., None]) * (1 + 0.25 * midrib[..., None])
        Z.splat_chunks(X.ravel(), Y.ravel(), Hs.ravel(), cs.reshape(-1, 3), np.full(X.size, 0.7))
    # twigs
    kt = 700 * (n // 1024) ** 2
    t = np.linspace(0, 1, 60)
    x0 = r.random(kt) * n; y0 = r.random(kt) * n; ang = r.random(kt) * 2 * np.pi
    L = (0.08 + 0.3 * r.random(kt)) * ppm
    X = x0[:, None] + np.cos(ang)[:, None] * L[:, None] * t; Y = y0[:, None] + np.sin(ang)[:, None] * L[:, None] * t
    tw = palette(r.random(kt)[:, None], [(0, '#2e2418'), (1, '#5b4a35')])[:, 0]
    for o in (-0.6, 0, 0.6):
        Z.splat_chunks((X - np.sin(ang)[:, None] * o).ravel(), (Y + np.cos(ang)[:, None] * o).ravel(),
                       np.full(X.size, 0.03), np.repeat(tw, len(t), 0), np.full(X.size, 0.8))
    h, c, ex, hit = Z.maps()
    # moss and seedlings in low patches
    moss = sstep(0.62, 0.8, spectral(n, 34, 2.2, 2, 30)) * (1 - hit * 0.6)
    c = lerp(c, palette(spectral(n, 35, 1.5, 8, 200), [(0, '#2d3d14'), (1, '#4d6420')]), moss * 0.8)
    rough = np.where(hit, 0.72, 0.95)
    return dict(color=blur(c, 0.4), height=blur(h, 0.5), rough=rough, ppm=ppm, aok=6)


def _rock_height(n, seed, crack_cells=4, fmin=1):
    """weathered rock: broad undulation, ridged relief, a few warped, broken cracks"""
    F1, F2, ID, _, _ = voronoi(n, crack_cells, seed + 2, 0.9)
    wx = (spectral(n, seed + 5, 2.0, 1, 12) - 0.5) * n / crack_cells * 0.5
    wy = (spectral(n, seed + 6, 2.0, 1, 12) - 0.5) * n / crack_cells * 0.5
    E = warp(F2 - F1, wx, wy)
    gate = sstep(0.35, 0.5, spectral(n, seed + 7, 2.0, fmin, 10 * fmin))
    crack = (1 - sstep(0.0, 0.03, E)) * gate
    F1b, F2b, IDb, _, _ = voronoi(n, crack_cells * 4, seed + 3, 0.9)
    Eb = warp(F2b - F1b, wx * 0.3, wy * 0.3)
    crack2 = (1 - sstep(0.0, 0.02, Eb)) * sstep(0.55, 0.7, spectral(n, seed + 8, 2.0, 2, 20))
    ridged = 1 - np.abs(2 * spectral(n, seed + 1, 2.0, max(2, fmin), None) - 1)
    h = spectral(n, seed, 2.4, fmin, None) * 0.5 + ridged * 0.18 + spectral(n, seed + 9, 1.6, 8, None) * 0.06
    h += warp(ID, wx, wy) * 0.08 - crack * 0.12 - crack2 * 0.03
    return h, crack, crack2, ID


def granite_rock(n, T):
    """weathered granite slab. Nothing in it is tile-sized: the broad variation comes from the game's macro map
    (ground_macro), so the 6 m repeat does not show from the air"""
    ppm = n / T
    r = rng(41)
    h, crack, crack2, ID = _rock_height(n, 42, 9, fmin=3)
    mottle = spectral(n, 44, 1.8, 3, 60)
    c = palette(mottle, [(0, '#7d776f'), (0.5, '#8d867e'), (1, '#9d958b')])
    # crystals: fine, low-contrast speckle (quartz pale, feldspar warm, biotite dark)
    g = blur(r.random((n, n)), 0.55)
    g = (g - g.mean()) / g.std()
    c = c * (1 + 0.07 * g)[..., None]
    dark = sstep(1.6, 2.4, -g); pale = sstep(1.7, 2.5, g)
    c = lerp(c, c * 0.45, dark * 0.6); c = lerp(c, np.array([0.86, 0.84, 0.8]), pale * 0.5)
    warm = sstep(0.62, 0.8, spectral(n, 52, 1.2, 40, 200))
    c = lerp(c, c * np.array([1.08, 0.98, 0.88]), warm * 0.5)
    # weathering: small brown stains, short dark runs, scattered lichen rosettes
    stain = sstep(0.55, 0.8, spectral(n, 45, 2.0, 4, 30))
    c = lerp(c, c * np.array([0.88, 0.82, 0.72]), stain * 0.45)
    streak = sstep(0.62, 0.9, spectral(n, 46, 1.6, 6, 80, aniso=(np.pi / 2, 6)))
    c = c * (1 - 0.14 * streak)[..., None]
    lich = sstep(0.7, 0.75, spectral(n, 47, 1.8, 8, 160)) * sstep(0.4, 0.65, spectral(n, 48, 2, 4, 16))
    c = lerp(c, palette(spectral(n, 49, 1, 20, 300), [(0, '#a9a690'), (1, '#c9c5ae')]), lich * 0.6)
    orange = sstep(0.82, 0.86, spectral(n, 50, 1.6, 14, 220)) * sstep(0.5, 0.7, spectral(n, 51, 2, 4, 16))
    c = lerp(c, np.array([0.70, 0.47, 0.24]), orange * 0.45)
    c = c * (1 - 0.45 * crack)[..., None] * (1 - 0.25 * crack2)[..., None]
    hm = h * 0.15 + g * 0.0002
    rough = 0.74 + 0.1 * mottle + 0.08 * lich
    return dict(color=c, height=hm, rough=rough, ppm=ppm, aok=12, eq=0.95)


def volcanic_rock(n, T):
    ppm = n / T
    r = rng(51)
    h, crack, crack2, ID = _rock_height(n, 52, 4)
    # vesicles: irregular pits from thresholded fine noise
    v1 = spectral(n, 53, 1.2, 40, None); v2 = spectral(n, 54, 1.0, 90, None)
    ves = sstep(0.74, 0.8, v1) * sstep(0.4, 0.6, spectral(n, 59, 2, 1, 8))
    ves2 = sstep(0.78, 0.84, v2)
    hh = h * 0.1 - ves * 0.004 - ves2 * 0.0015
    ash = sstep(0.0, -0.01, hh - blur(hh, 20)) * sstep(0.4, 0.7, spectral(n, 55, 2.2, 1, 10))
    grain = blur(r.random((n, n)), 0.6)
    c = palette(spectral(n, 56, 2, 1, 40) * 0.6 + grain * 0.4, [(0, '#1b1a19'), (0.5, '#2a2827'), (1, '#3d3936')])
    ox = sstep(0.66, 0.85, spectral(n, 57, 2.2, 1, 10))
    c = lerp(c, c * np.array([1.55, 1.1, 0.85]), ox * 0.6)
    c = lerp(c, palette(grain, [(0, '#3e3a37'), (1, '#57524d')]), ash * 0.8)
    c = c * (1 - 0.45 * ves - 0.25 * ves2)[..., None] * (1 - 0.5 * crack)[..., None]
    hh = hh + ash * 0.002
    rough = 0.84 + 0.1 * ash - 0.2 * (1 - ash) * sstep(0.6, 0.9, spectral(n, 58, 1.5, 10, 200))
    return dict(color=c, height=hh, rough=rough, ppm=ppm, aok=10)


def mossy_rock(n, T):
    ppm = n / T
    r = rng(61)
    h, crack, crack2, ID = _rock_height(n, 62, 4)
    hh = h * 0.12
    g = blur(r.random((n, n)), 0.6)
    base = palette(spectral(n, 63, 2.2, 1, 60) * 0.8 + g * 0.2, [(0, '#55524a'), (0.5, '#6f6a60'), (1, '#8a8477')])
    base = base * (1 - 0.5 * crack)[..., None]
    # moss: in the hollows and cracks and on the gentler tops, patchy; the high edges stay bare
    hollow = sstep(0.0, -0.01, hh - blur(hh, 25))
    amount = sstep(0.5, 0.7, spectral(n, 64, 2.0, 1, 12) * 0.75 + hollow * 0.3 + crack * 0.3)
    fib = spectral(n, 65, 1.2, 30, None)
    moss_h = amount * (0.003 + 0.004 * fib)
    moss_c = palette(np.clip(fib * 0.6 + spectral(n, 66, 2, 2, 20) * 0.4, 0, 1),
                     [(0, '#28330f'), (0.4, '#3d4c17'), (0.75, '#56661f'), (1, '#7a8536')])
    c = lerp(base, moss_c, sstep(0.05, 0.35, amount))
    # dark wet streaks and pale lichen on the bare rock
    lich = sstep(0.7, 0.76, spectral(n, 68, 1.6, 3, 120)) * (1 - amount)
    c = lerp(c, np.array([0.68, 0.68, 0.6]), lich * 0.6)
    rough = lerp(0.72 + 0.12 * spectral(n, 67, 2, 1, 50), 0.95, sstep(0.05, 0.3, amount))
    return dict(color=c, height=hh + moss_h, rough=rough, ppm=ppm, aok=10)


def gravel(n, T):
    ppm = n / T
    r = rng(71)
    h = np.zeros((n, n)); c = np.zeros((n, n, 3)); ids = np.zeros((n, n))
    soil = palette(spectral(n, 72, 2, 1, 40), [(0, '#5c5246'), (1, '#7a6e5f')])
    c[:] = soil; h[:] = spectral(n, 73, 2, 1, 30) * 0.004
    # three layers of stones, sizes 8..25 mm
    for k, (cells, sz) in enumerate([(70, 0.012), (110, 0.008), (160, 0.005)]):
        dome, ID, inside, F1 = stones(n, cells, 74 + k, 0.85, 0.05)
        occupy = (ID * 7.31 % 1) > 0.25 - 0.1 * k
        hs = dome * sz * 1.4 + 0.004 + k * 0.0 + (ID * 13.7 % 1) * 0.004
        hs = np.where(occupy & (inside > 0), hs, -1)
        sc = palette((ID * 3.17) % 1, [(0, '#6d6860'), (0.25, '#8f897f'), (0.45, '#a39b8e'), (0.6, '#7a6a58'), (0.75, '#b0a796'), (0.9, '#5e5a55'), (1, '#c4bcae')])
        tex = spectral(n, 80 + k, 1.6, 30, None)
        sc = sc * (0.85 + 0.25 * tex)[..., None]
        win = hs > h
        h = np.where(win, hs, h); c = np.where(win[..., None], sc, c); ids = np.where(win, ID, ids)
    dust = sstep(0.55, 0.85, spectral(n, 85, 2, 1, 8))
    c = lerp(c, soil * 1.15, dust * 0.4)
    rough = 0.85 + 0.1 * spectral(n, 86, 2, 1, 100)
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=30)


def packed_dirt(n, T):
    ppm = n / T
    r = rng(81)
    big = spectral(n, 82, 2.3, 1, 60)
    # tropical laterite: red-brown, paler where trafficked and dry
    c = palette(big * 0.7 + spectral(n, 83, 1.8, 4, 200) * 0.3, [(0, '#5c4029'), (0.4, '#74553c'), (0.75, '#88694b'), (1, '#9d7f5f')])
    h = big * 0.02 + spectral(n, 84, 1.8, 4, None) * 0.004
    # drying cracks in patches
    F1, F2, ID, _, _ = voronoi(n, 28, 85, 1.0)
    cr = (1 - sstep(0, 0.035, F2 - F1)) * sstep(0.55, 0.7, spectral(n, 86, 2, 1, 6))
    h -= cr * 0.004
    c = c * (1 - 0.45 * cr)[..., None]
    # small embedded pebbles
    dome, PID, inside, _ = stones(n, 140, 87, 0.9, 0.2)
    peb = inside * (PID > 0.82)
    pc = palette(PID, [(0, '#8a7a66'), (0.85, '#a59a88'), (1, '#6a5a48')])
    h = np.maximum(h, peb * (0.004 + dome * 0.006) + h * (1 - peb))
    c = lerp(c, pc, peb * 0.9)
    # dark damp patches and grass roots trace
    damp = sstep(0.6, 0.8, spectral(n, 88, 2.4, 1, 10))
    c = c * (1 - 0.12 * damp)[..., None]
    rough = 0.88 - 0.12 * damp + 0.06 * spectral(n, 89, 2, 1, 100)
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=16)


def coral_rubble(n, T):
    ppm = n / T
    r = rng(91)
    sand = palette(blur(r.random((n, n)), 0.7) * 0.5 + spectral(n, 92, 2, 1, 30) * 0.5, [(0, '#cbbd9c'), (1, '#ece2c8')])
    h = spectral(n, 93, 2, 1, 40) * 0.006; c = sand.copy()
    # broken coral: elongated, porous pieces (Voronoi stretched by a warp), bleached white to grey-pink
    for k, (cells, sz) in enumerate([(26, 0.03), (44, 0.02), (80, 0.01)]):
        wx = (spectral(n, 94 + k, 2.5, 1, 8) - 0.5) * n / cells * 1.5
        wy = (spectral(n, 97 + k, 2.5, 1, 8) - 0.5) * n / cells * 1.5
        dome, ID, inside, F1 = stones(n, cells, 100 + k, 0.7, 0.08)
        dome = warp(dome, wx, wy); ID = warp(ID, wx, wy) if False else warp(ID, wx, wy)
        inside = warp(inside, wx, wy)
        occupy = ((ID * 5.71) % 1 > 0.35) & (inside > 0.5)
        pores = spectral(n, 103 + k, 1.2, 50, None)
        hs = np.where(occupy, 0.005 + dome * sz - sstep(0.68, 0.75, pores) * sz * 0.25, -1)
        cc = palette((ID * 2.3) % 1, [(0, '#e9e4da'), (0.4, '#d8d0c2'), (0.6, '#c9b9a8'), (0.8, '#b5a89a'), (1, '#d9c2b6')])
        cc = cc * (1 - 0.2 * sstep(0.68, 0.75, pores))[..., None]
        # algae-darkened undersides of the older pieces
        cc = lerp(cc, cc * np.array([0.6, 0.62, 0.55]), ((ID * 9.1) % 1 > 0.8) * 0.7)
        win = hs > h
        h = np.where(win, hs, h); c = np.where(win[..., None], cc, c)
    rough = 0.85 + 0.1 * spectral(n, 108, 2, 1, 100)
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=20)


def asphalt(n, T):
    ppm = n / T
    r = rng(111)
    binder = palette(spectral(n, 112, 2, 1, 40), [(0, '#1f1f1f'), (1, '#2c2b2a')])
    h = np.zeros((n, n)); c = binder.copy()
    # aggregate: dense small chips, worn flat on top so the lighter stone shows
    for k, (cells, sz) in enumerate([(300, 0.003), (200, 0.004)]):
        dome, ID, inside, F1 = stones(n, cells, 113 + k, 0.5, 0.15)
        occupy = ((ID * 4.7) % 1 > 0.3) & (inside > 0.3)
        hs = np.where(occupy, np.minimum(dome * sz * 2, sz * 0.8), -1)
        cc = palette((ID * 3.9) % 1, [(0, '#3e3c39'), (0.4, '#55524d'), (0.7, '#6c6862'), (0.9, '#8a847b'), (1, '#4a3f36')])
        win = hs > h
        h = np.where(win, hs, h); c = np.where(win[..., None], cc, c)
    wear = sstep(0.35, 0.75, spectral(n, 115, 2.2, 1, 10))   # traffic-worn: more aggregate exposed, lighter
    c = lerp(c * 0.75 + binder * 0.25, c, wear)
    c = c * (0.92 + 0.16 * spectral(n, 116, 2.4, 1, 20))[..., None]
    # cracks sealed with shiny black tar
    F1, F2, ID, _, _ = voronoi(n, 3, 117, 1.0)
    wx = (spectral(n, 130, 2.0, 2, 40) - 0.5) * n * 0.05; wy = (spectral(n, 131, 2.0, 2, 40) - 0.5) * n * 0.05
    E = warp(F2 - F1, wx, wy)
    crw = spectral(n, 118, 2, 2, 30)
    crack = (1 - sstep(0, 0.008, E)) * (crw > 0.58)
    seal = (1 - sstep(0, 0.02, E)) * (crw > 0.5) * (warp(ID, wx, wy) > 0.55)
    c = lerp(c, np.array([0.035, 0.035, 0.037]), np.maximum(crack, seal * 0.9))
    h = h - crack * 0.003
    # oil and rubber stains, faint
    stain = sstep(0.68, 0.9, spectral(n, 119, 1.6, 2, 30))
    c = c * (1 - 0.18 * stain)[..., None]
    rough = 0.88 - 0.2 * seal - 0.12 * stain + 0.05 * spectral(n, 120, 2, 1, 120)
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=40)


def concrete_apron(n, T):
    """one 5 m apron slab with saw-cut joints on the tile edges. Its blemishes are small and many (no single stain a
    tile wide), so the slabs do not read as identical copies; slab-to-slab tone comes from the macro map"""
    ppm = n / T
    r = rng(121)
    y, x = np.mgrid[0:n, 0:n]
    base = palette(spectral(n, 122, 1.6, 3, 80), [(0, '#97938b'), (0.5, '#a39f96'), (1, '#afaba1')])
    # broom-finish lines across, aggregate specks, pores
    broom = spectral(n, 123, 1.2, 20, None, aniso=(0.0, 12))
    grain = blur(r.random((n, n)), 0.6)
    F1, F2, ID, _, _ = voronoi(n, 260, 124)
    agg = (F1 < 0.18) & (ID > 0.6)
    c = base * (0.94 + 0.08 * broom)[..., None] * (0.95 + 0.1 * grain)[..., None]
    c = np.where(agg[..., None], c * (0.8 + 0.4 * ((ID * 7.3) % 1))[..., None], c)
    pore = (F1 < 0.035) & (ID < 0.05)
    c = c * (1 - 0.5 * pore)[..., None]
    h = broom * 0.0006 + grain * 0.0003 - pore * 0.0015
    # saw-cut joints on the tile border (slabs are one tile, T metres square), sealed dark, with chipped edges
    jw = 0.012 * ppm
    dj = np.minimum(np.minimum(x, n - 1 - x), np.minimum(y, n - 1 - y)).astype(float)
    chip = spectral(n, 125, 1.5, 10, None)
    joint = sstep(jw * (1 + chip), jw * 0.5, dj)
    h = h - joint * 0.006
    c = lerp(c, np.array([0.12, 0.12, 0.12]), joint * 0.9)
    # hairline shrinkage cracks, small water stains, dirt along the joints, many small drips of oil and rust
    F1c, F2c, _, _, _ = voronoi(n, 5, 131, 0.9)
    wx = (spectral(n, 132, 2.0, 2, 12) - 0.5) * n * 0.03
    hair = (1 - sstep(0.0, 0.006, warp(F2c - F1c, wx, wx * 0.7))) * sstep(0.5, 0.65, spectral(n, 133, 2, 3, 12))
    c = c * (1 - 0.35 * hair)[..., None]; h = h - hair * 0.0006
    stain = sstep(0.6, 0.85, spectral(n, 126, 2.0, 5, 30))
    c = c * (1 - 0.12 * stain)[..., None]
    edge_dirt = sstep(0.05 * n, 0.0, dj) * spectral(n, 127, 2, 4, 30)
    c = c * (1 - 0.25 * edge_dirt)[..., None]
    oil = sstep(0.8, 0.92, spectral(n, 129, 1.4, 12, 80)) * sstep(0.55, 0.75, spectral(n, 128, 2.0, 4, 12))
    c = c * (1 - 0.3 * oil)[..., None]
    rust = sstep(0.86, 0.95, spectral(n, 134, 1.4, 16, 120))
    c = lerp(c, c * np.array([0.95, 0.8, 0.62]), rust * 0.6)
    rough = 0.82 - 0.25 * oil + 0.06 * grain
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=30, eq=0.95)


def equalize(c, k, sigma_frac=0.2):
    """flatten the tile-sized (1-2 cycles per tile) brightness variation that shows as a grid from the air"""
    n = c.shape[0]
    lum = c.mean(-1)
    low = blur(lum, n * sigma_frac)
    f = lum.mean() / np.maximum(low, 1e-3)
    return c * ((1 - k) + k * f)[..., None]


def macro(n=1024, period_m=256.0):
    """ground_macro: one 1024 px tile covering 256 m, three independent low-frequency fields (R brightness, G
    green-brown/hue shift, B moisture/dark patches), mean 0.5, for the game to modulate every ground set with"""
    from PIL import Image
    R = spectral(n, 901, 2.2, 1, 64); G = spectral(n, 902, 2.0, 1, 48); Bc = spectral(n, 903, 2.4, 1, 96)
    a = np.stack([R, G, Bc], -1)
    a = (a - a.mean((0, 1))) / a.std((0, 1)) * 0.16 + 0.5
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    im.save(os.path.join(TEX_SRC, 'ground_macro.png'))
    p = os.path.join(TEX_OUT, 'ground_macro.webp')
    im.save(p, 'WEBP', quality=85, method=6)
    return dict(name='ground_macro', bytes=os.path.getsize(p), period_m=period_m)


def _blades(Z, n, ppm, r, layers, green_stops, straw_stops, patch, patch2, tuss, wfac=0.003):
    """grass blades (as tropical_grass): segments of dense points, z-buffered, layered dry thatch below, live above"""
    for count, Lm, hgt, dry in layers:
        k = int(count * (n / 1024) ** 2)
        x0 = r.random(k) * n; y0 = r.random(k) * n
        ang = r.random(k) * 2 * np.pi
        L = Lm * ppm * (0.5 + r.random(k))
        t = np.linspace(0, 1, 14)
        bend = (r.random(k) - 0.5) * 0.8
        X = x0[:, None] + np.cos(ang[:, None] + bend[:, None] * t) * L[:, None] * t
        Y = y0[:, None] + np.sin(ang[:, None] + bend[:, None] * t) * L[:, None] * t
        wpx = max(1.0, wfac * ppm)
        nx = -np.sin(ang)[:, None]; ny = np.cos(ang)[:, None]
        Hs = hgt + 0.03 * (1 - t)[None, :] * (1 - dry) * 0.5 + r.random(k)[:, None] * 0.01 + t[None, :] * 0.002
        xi = np.floor(x0).astype(int) % n; yi = np.floor(y0).astype(int) % n
        p = patch[yi, xi]; p2 = patch2[yi, xi]; tu = tuss[yi, xi]
        Hs = Hs * (0.6 + 0.8 * tu)[:, None]
        d = np.clip(dry + (1 - dry) * (sstep(0.5, 0.9, p) * 0.3 + 0.3 * r.random(k) ** 3), 0, 1)
        green = palette(np.clip(r.random(k) * 0.7 + p2 * 0.3, 0, 1)[:, None], green_stops)[:, 0]
        straw = palette(r.random(k)[:, None], straw_stops)[:, 0]
        cb = (green * (1 - d[:, None]) + straw * d[:, None]) * (0.75 + 0.4 * tu)[:, None]
        xs = []; ys = []; hs = []
        for o in (-0.5, 0.5):
            xs.append(X + nx * o * wpx); ys.append(Y + ny * o * wpx); hs.append(Hs)
        xs = np.concatenate(xs, 1).ravel(); ys = np.concatenate(ys, 1).ravel(); hs = np.concatenate(hs, 1).ravel()
        tt = np.concatenate([t, t])[None, :]
        shade = (0.7 + 0.45 * tt) * np.ones((k, 1))
        cs = (cb[:, None, :] * shade[..., None]).reshape(-1, 3)
        Z.splat_chunks(xs, ys, hs, cs, np.full(len(xs), 0.85))


def meadow_grass(n, T):
    """temperate meadow: a dense, cooler green sward than the tropical grass, clover in patches, a few flowers"""
    ppm = n / T
    r = rng(201)
    soil_c = palette(spectral(n, 202, 2, 1, 50), [(0, '#2e2818'), (1, '#4a3f2a')])
    Z = ZCanvas(n, spectral(n, 203, 2, 1, 60) * 0.004, soil_c)
    patch = spectral(n, 204, 2.2, 1, 8); patch2 = spectral(n, 205, 2.0, 2, 20); tuss = spectral(n, 206, 1.5, 12, 60)
    _blades(Z, n, ppm, r, [(30000, 0.06, 0.01, 0.8), (70000, 0.08, 0.03, 0.15), (70000, 0.09, 0.05, 0.0)],
            [(0, '#2f4a18'), (0.5, '#4f7128'), (1, '#77913c')], [(0, '#6b6440'), (0.5, '#8a8256'), (1, '#a39c70')],
            patch, patch2, tuss)
    # clover: small round trefoils in patches
    clov = sstep(0.6, 0.75, spectral(n, 207, 2.2, 2, 16))
    k = int(9000 * (n / 1024) ** 2)
    x0 = r.random(k) * n; y0 = r.random(k) * n
    keep = clov[np.floor(y0).astype(int) % n, np.floor(x0).astype(int) % n] > 0.5
    x0 = x0[keep]; y0 = y0[keep]; k = len(x0)
    M = 40
    for lobe in range(3):
        a = lobe * 2.094 + r.random(k)[:, None] * 0.3
        rr = np.sqrt(r.random((k, M))) * 0.012 * ppm; th = r.random((k, M)) * 2 * np.pi
        X = x0[:, None] + np.cos(a) * 0.012 * ppm + np.cos(th) * rr; Y = y0[:, None] + np.sin(a) * 0.012 * ppm + np.sin(th) * rr
        cc = palette(r.random(k)[:, None], [(0, '#3d6423'), (1, '#5a8233')])[:, 0]
        Z.splat_chunks(X.ravel(), Y.ravel(), np.full(X.size, 0.055), np.repeat(cc, M, 0), np.full(X.size, 0.75))
    # flowers: white, yellow and a few purple specks above the sward
    k = int(2500 * (n / 1024) ** 2)
    x0 = r.random(k) * n; y0 = r.random(k) * n
    fc = palette(r.random(k)[:, None], [(0, '#f2f0e6'), (0.55, '#f0ecd8'), (0.6, '#e8c53a'), (0.9, '#d9b02a'), (0.92, '#8c6aa8'), (1, '#7a5a96')])[:, 0]
    th = r.random((k, 16)) * 2 * np.pi; rr = np.sqrt(r.random((k, 16))) * 0.006 * ppm
    Z.splat_chunks((x0[:, None] + np.cos(th) * rr).ravel(), (y0[:, None] + np.sin(th) * rr).ravel(), np.full(k * 16, 0.07),
                   np.repeat(fc, 16, 0), np.full(k * 16, 0.7))
    h, c, ex, hit = Z.maps()
    return dict(color=blur(c, 0.35), height=blur(h, 0.4), rough=np.where(hit, 0.8, 0.95), ppm=ppm, aok=8)


def needle_moss(n, T):
    """boreal forest floor: deep moss cushions, a litter of brown needles and a few cones, pale lichen in patches"""
    ppm = n / T
    r = rng(211)
    cush = spectral(n, 212, 2.0, 3, 40)
    fine = spectral(n, 213, 1.2, 40, None)
    h = cush * 0.03 + fine * 0.004
    moss = palette(cush * 0.6 + fine * 0.4, [(0, '#2a3a18'), (0.4, '#3f5422'), (0.75, '#56702c'), (1, '#6f843a')])
    Z = ZCanvas(n, h, moss)
    # needle litter: thin short straight lines, rust to grey-brown, denser where the moss is low
    k = int(70000 * (n / 1024) ** 2)
    x0 = r.random(k) * n; y0 = r.random(k) * n
    low = 1 - cush[np.floor(y0).astype(int) % n, np.floor(x0).astype(int) % n]
    keep = r.random(k) < 0.25 + 0.75 * sstep(0.3, 0.7, low)
    x0 = x0[keep]; y0 = y0[keep]; k = len(x0)
    ang = r.random(k) * 2 * np.pi; L = (0.02 + 0.02 * r.random(k)) * ppm
    t = np.linspace(0, 1, 10)
    X = x0[:, None] + np.cos(ang)[:, None] * L[:, None] * t; Y = y0[:, None] + np.sin(ang)[:, None] * L[:, None] * t
    hb = cush[np.floor(y0).astype(int) % n, np.floor(x0).astype(int) % n] * 0.03 + 0.003 + r.random(k) * 0.003
    nc = palette(r.random(k)[:, None], [(0, '#5a3b22'), (0.4, '#7a5030'), (0.8, '#94683e'), (1, '#6e6250')])[:, 0]
    Z.splat_chunks(X.ravel(), Y.ravel(), np.repeat(hb, len(t)), np.repeat(nc, len(t), 0), np.full(X.size, 0.75))
    # a few cones: small dark ovals
    k = int(120 * (n / 1024) ** 2)
    x0 = r.random(k) * n; y0 = r.random(k) * n; ang = r.random(k) * np.pi
    M = 300; s = r.random((k, M)) * 2 - 1; q = r.random((k, M)) * 2 - 1
    w = np.sqrt(np.clip(1 - s * s, 0, 1)) * q
    Lc = 0.05 * ppm; Wc = 0.022 * ppm
    X = x0[:, None] + np.cos(ang)[:, None] * s * Lc / 2 - np.sin(ang)[:, None] * w * Wc / 2
    Y = y0[:, None] + np.sin(ang)[:, None] * s * Lc / 2 + np.cos(ang)[:, None] * w * Wc / 2
    scale = (np.sin(s * 22) * 0.5 + 0.5)
    cc = np.array([0.33, 0.22, 0.13])[None, None, :] * (0.7 + 0.5 * scale[..., None])
    Z.splat_chunks(X.ravel(), Y.ravel(), (0.04 + 0.01 * np.sqrt(np.clip(1 - q * q, 0, 1))).ravel(), cc.reshape(-1, 3), np.full(X.size, 0.7))
    h, c, ex, hit = Z.maps()
    # reindeer lichen: pale grey-green patches on the high cushions
    lich = sstep(0.62, 0.78, spectral(n, 214, 2.2, 2, 24)) * sstep(0.45, 0.7, cush)
    c = lerp(c, palette(spectral(n, 215, 1.2, 30, None), [(0, '#9ea58a'), (1, '#c9cdb4')]), lich * 0.85)
    h = h + lich * fine * 0.004
    rough = 0.92 - 0.1 * hit
    return dict(color=blur(c, 0.35), height=blur(h, 0.4), rough=rough, ppm=ppm, aok=10)


def dry_earth(n, T):
    """arid hardpan: pale ochre clay in curled polygons, fine cracks, scattered grit and a little dry grass"""
    ppm = n / T
    r = rng(221)
    big = spectral(n, 222, 2.3, 1, 60)
    c = palette(big * 0.6 + spectral(n, 223, 1.6, 8, 300) * 0.4, [(0, '#8f6a45'), (0.4, '#a98259'), (0.75, '#bd976b'), (1, '#cdab80')])
    # the polygons: Voronoi plates, curling up at their edges, with dark cracks between
    F1, F2, ID, _, _ = voronoi(n, 14, 224, 0.95)
    wx = (spectral(n, 225, 2.0, 2, 14) - 0.5) * n / 14 * 0.25; wy = (spectral(n, 226, 2.0, 2, 14) - 0.5) * n / 14 * 0.25
    E = warp(F2 - F1, wx, wy)
    crack = 1 - sstep(0.0, 0.025, E)
    curl = sstep(0.02, 0.12, E) * (1 - sstep(0.12, 0.35, E))
    F1b, F2b, IDb, _, _ = voronoi(n, 48, 227, 0.9)
    crack2 = (1 - sstep(0.0, 0.02, warp(F2b - F1b, wx * 0.4, wy * 0.4))) * sstep(0.4, 0.6, spectral(n, 228, 2, 1, 8))
    h = big * 0.012 + curl * 0.004 + warp(ID, wx, wy) * 0.003 - crack * 0.012 - crack2 * 0.004
    plate = palette(warp(ID, wx, wy), [(0, '#ad8860'), (0.5, '#b88f66'), (1, '#c49e74')])
    c = lerp(c, plate, 0.35)
    c = c * (1 - 0.55 * crack - 0.3 * crack2)[..., None] * (1 + 0.06 * curl)[..., None]
    # grit and small stones
    dome, PID, inside, _ = stones(n, 160, 229, 0.9, 0.25)
    peb = inside * (PID > 0.86)
    h = np.maximum(h, peb * (0.003 + dome * 0.005) + h * (1 - peb))
    c = lerp(c, palette(PID, [(0, '#7c6a58'), (0.9, '#9c8c78'), (1, '#5e4e40')]), peb * 0.9)
    Z = ZCanvas(n, h, c)
    _blades(Z, n, ppm, r, [(5000, 0.08, 0.012, 0.9)], [(0, '#6a6a38'), (1, '#86804a')],
            [(0, '#8e8358'), (0.5, '#a89a6c'), (1, '#c2b486')], spectral(n, 230, 2, 1, 8), spectral(n, 231, 2, 2, 20), spectral(n, 232, 1.5, 12, 60))
    h, c, ex, hit = Z.maps()
    rough = 0.9 + 0.05 * spectral(n, 233, 2, 1, 100) - 0.05 * hit
    return dict(color=blur(c, 0.3), height=h, rough=rough, ppm=ppm, aok=18)


def desert_sand(n, T):
    """dune sand: warm orange-buff, wind ripples bent across the tile, coarse dark grains in the troughs"""
    ppm = n / T
    r = rng(241)
    y, x = np.mgrid[0:n, 0:n] / n
    w1 = spectral(n, 242, 3.0, 1, 6) - 0.5; w2 = spectral(n, 243, 3.0, 1, 6) - 0.5
    ph = 2 * np.pi * (14 * x + 4 * y) + w1 * 10 + w2 * 6
    rip = np.sin(ph + 0.75 * np.sin(ph))
    amp = 0.008 * (0.5 + 0.5 * sstep(0.2, 0.7, spectral(n, 244, 2.5, 1, 4)))
    grains = r.random((n, n))
    h = rip * amp + (spectral(n, 245, 2.2, 1, 20) - 0.5) * 0.02 + (blur(grains, 0.6) - 0.5) * 0.0012
    base = palette(spectral(n, 246, 2.0, 1, 30) * 0.5 + grains * 0.5, [(0, '#b07a4a'), (0.45, '#c89462'), (0.75, '#d6a674'), (1, '#e2b888')])
    trough = sstep(0.2, 0.9, -rip) * (amp / 0.008)
    c = base * (1 - 0.14 * trough)[..., None]
    dark = (blur(r.random((n, n)), 0.7) > 0.64).astype(float) * 0.3
    c = c * (1 - dark[..., None] * np.array([0.4, 0.5, 0.6]))
    rough = 0.92 + 0.06 * grains
    return dict(color=c, height=h, rough=rough, ppm=ppm, aok=40)


def snow(n, T):
    """wind-packed snow: soft drifts and sastrugi, faintly blue in the hollows, a crust that glints"""
    ppm = n / T
    r = rng(251)
    drift = spectral(n, 252, 2.6, 1, 12)
    sast = spectral(n, 253, 1.8, 3, 60, aniso=(0.35, 2.8))
    h = drift * 0.05 + sast * 0.012 + (spectral(n, 254, 1.2, 60, None) - 0.5) * 0.0015
    hollow = 1 - sstep(0.3, 0.7, drift)
    c = palette(spectral(n, 255, 1.8, 2, 80), [(0, '#e4e8ee'), (0.5, '#eef1f5'), (1, '#f7f8fa')])
    c = c * (1 - 0.06 * hollow[..., None] * np.array([1.0, 0.7, 0.2]))
    c = c * (1 - 0.04 * sstep(0.55, 0.8, sast))[..., None]
    glint = (r.random((n, n)) > 0.9985).astype(float)
    rough = 0.6 + 0.2 * hollow - 0.35 * glint
    return dict(color=c, height=h, rough=np.clip(rough, 0.1, 1), ppm=ppm, aok=60, eq=0.3)


FN = dict(beach_sand=beach_sand, wet_sand=wet_sand, tropical_grass=tropical_grass, forest_floor=forest_floor,
          mossy_rock=mossy_rock, granite_rock=granite_rock, volcanic_rock=volcanic_rock, gravel=gravel,
          packed_dirt=packed_dirt, coral_rubble=coral_rubble, asphalt=asphalt, concrete_apron=concrete_apron,
          meadow_grass=meadow_grass, needle_moss=needle_moss, dry_earth=dry_earth, desert_sand=desert_sand, snow=snow)


def make(name):
    T, res, mul = SPEC[name]
    n = res * mul
    t = time.time()
    d = FN[name](n, T)
    h = d['height']
    nrm = normal_from_height(h, d['ppm'])
    ao = cavity_ao(h * d['ppm'] / 100.0, radii=(2, 6, 18), k=d.get('aok', 10))
    c = equalize(np.clip(d['color'], 0, 1), d.get('eq', 0.8))
    c = np.clip(c, 0, 1) * (0.75 + 0.25 * ao)[..., None]   # a little baked occlusion in the albedo
    if mul > 1:
        c = downsample(c, mul); h = downsample(h, mul); ao = downsample(ao, mul)
        r_ = downsample(np.asarray(d['rough'], float) * np.ones((n, n)), mul)
        nrm = normal_from_height(h, d['ppm'] / mul)
    else:
        r_ = np.asarray(d['rough'], float) * np.ones((n, n))
    sizes = save_set(name, c, nrm, ao, np.clip(r_, 0, 1), height=h, quality=82, aux_res=min(res, 1024))
    return dict(name=name, secs=round(time.time() - t, 1), bytes=sizes, tile_m=T, px=res)


def swatch_board(names, out):
    """the texture swatch board: each material as a 2x2 tile repeat, with its name"""
    from PIL import Image, ImageDraw, ImageFont
    cols, size = 4, 380
    rows = (len(names) + cols - 1) // cols
    W, H = 1600, 900
    board = Image.new('RGB', (W, H), (24, 24, 26))
    dr = ImageDraw.Draw(board)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fonts\bahnschrift.ttf", 18)
    except Exception:
        font = None
    cw, ch = W // cols, H // rows
    s = min(cw - 16, ch - 36)
    for i, nm in enumerate(names):
        im = Image.open(os.path.join(TEX_SRC, f'{nm}_color.png')).convert('RGB')
        T = SPEC[nm][0]
        t = Image.new('RGB', (im.width * 2, im.height * 2))
        for a in (0, 1):
            for b in (0, 1):
                t.paste(im, (a * im.width, b * im.height))
        t = t.resize((s, s), Image.LANCZOS)
        x = (i % cols) * cw + (cw - s) // 2; y = (i // cols) * ch + 8
        board.paste(t, (x, y))
        dr.text((x, y + s + 4), f'{nm}  ({2 * T:g} m shown, {T:g} m tile)', fill=(225, 225, 225), font=font)
    board.save(out)


def aerial_board(folder, out):
    """compose the 300 m aerial renders (env_previews.textures_aerial) into a 4 x 3 sheet"""
    from PIL import Image, ImageDraw, ImageFont
    names = list(SPEC)
    board = Image.new('RGB', (1600, 900), (20, 20, 22))
    dr = ImageDraw.Draw(board)
    try:
        font = ImageFont.truetype(r"C:\Windows\Fontsahnschrift.ttf", 17)
    except Exception:
        font = None
    for i, nm in enumerate(names):
        im = Image.open(os.path.join(folder, f'aerial_{nm}.png')).convert('RGB').resize((396, 223), Image.LANCZOS)
        x = (i % 4) * 400 + 2; y = (i // 4) * 300 + 2
        board.paste(im, (x, y))
        dr.text((x + 6, y + 230), f'{nm}: {SPEC[nm][0]:g} m tile, seen from 300 m', fill=(230, 230, 230), font=font)
    board.save(out)


if __name__ == '__main__':
    names = sys.argv[1:] or list(SPEC)
    if names[0] == 'macro':
        print(macro())
    elif names[0] == 'aerial':
        aerial_board(names[1], names[2])
    elif names == ['board']:
        swatch_board(list(SPEC), os.path.join(ROOT, 'docs', 'art', 'env', 'textures_swatches.png'))
    else:
        for nm in names:
            print(make(nm), flush=True)
