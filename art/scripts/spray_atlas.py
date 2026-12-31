# The water a float throws, as one atlas: 1024 x 1024, 4 x 4 cells. A column is a stage of a throw's life (dense sheet,
# sheet with holes, threads and beads, drops and wisps), a row is one of four throws. Flying towards +u, gravity down.
#   R, G  surface normal x (right), y (up), 0.5 = facing the eye      B  thickness 0..1      A  cover, straight alpha
# Data, not colour: no light and no colour in it. Built by hand from noise (numpy only, so Blender's Python runs it):
#   python art/scripts/spray_atlas.py [out.png]          or   blender -b --factory-startup --python art/scripts/spray_atlas.py -- [out.png]
import sys, os, zlib, struct
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
OUT = args[0] if args else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'spray-atlas.png')
S = 512                     # worked at twice the cell
EDGE = 18                   # empty rim at work size (9 px in the cell)


def noise2(x, y, seed):
    """Smooth value noise, 0..1, at any points."""
    xi, yi = np.floor(x).astype(np.int64), np.floor(y).astype(np.int64)
    fx, fy = x - xi, y - yi
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)

    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1442695041) & 0xffffffff
        n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
        return ((n ^ (n >> 16)) & 0xffff) / 65535.0

    return ((h(xi, yi) * (1 - fx) + h(xi + 1, yi) * fx) * (1 - fy)
            + (h(xi, yi + 1) * (1 - fx) + h(xi + 1, yi + 1) * fx) * fy)


def fbm(x, y, seed, octaves=4):
    out, amp, tot = 0.0, 1.0, 0.0
    for o in range(octaves):
        out = out + amp * noise2(x * 2 ** o, y * 2 ** o, seed + 17 * o)
        tot += amp
        amp *= 0.55
    return out / tot


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def blur(img, sigma):
    r = int(3 * sigma) + 1
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(r, r) if a == axis else (0, 0) for a in (0, 1)]
        p = np.pad(img, pad)
        out = np.zeros_like(img)
        for i, w in enumerate(k):
            out += w * (p[i:i + img.shape[0], :] if axis == 0 else p[:, i:i + img.shape[1]])
        img = out
    return img


def splat(canvas, x, y, w):
    ok = (x >= 0) & (x < S - 1) & (y >= 0) & (y < S - 1)
    x, y, w = x[ok], y[ok], w[ok]
    xi, yi = x.astype(int), y.astype(int)
    fx, fy = x - xi, y - yi
    for dx, dy, k in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        canvas += np.bincount((yi + dy) * S + xi + dx, w * k, S * S).reshape(S, S)


# the four throws: fan of launch angles (degrees), reach, gravity, fingers on the front, raggedness
THROWS = (dict(lo=8, hi=52, v=1.00, g=0.55, fingers=5.0, rag=1.0, seed=3),
          dict(lo=16, hi=66, v=0.92, g=0.85, fingers=8.0, rag=1.3, seed=29),
          dict(lo=4, hi=36, v=1.18, g=0.45, fingers=6.0, rag=0.8, seed=57),
          dict(lo=22, hi=60, v=0.86, g=0.60, fingers=3.5, rag=1.6, seed=91))


def path(t_, a, b):
    """Where the water that left at fan place a has got to after b: (x, y up), and its heading."""
    th = np.radians(t_['lo'] + (t_['hi'] - t_['lo']) * a)
    sp = t_['v'] * (0.78 + 0.44 * fbm(a * 3.1, a * 0 + 0.5, t_['seed'] + 1, 3))
    x = sp * np.cos(th) * b
    y = sp * np.sin(th) * b - t_['g'] * b * b
    return x, y, np.cos(th) * sp, np.sin(th) * sp - 2 * t_['g'] * b


MARGIN = 33                 # 6 % of the cell, at work size


def cell(row, stage, frame=None):
    t_ = THROWS[row]
    seed = t_['seed']
    rng = np.random.default_rng(seed * 10 + stage)
    age = (0.72, 0.90, 1.05, 1.18)[stage]
    tail = (0.00, 0.10, 0.24, 0.42)[stage]

    def warp(x, y, b, amount):
        f = 5.0
        dx = fbm(x * f + 11, y * f, seed + 5) - 0.5
        dy = fbm(x * f, y * f + 7, seed + 9) - 0.5
        d2x = fbm(x * 17 + 3, y * 17, seed + 13, 3) - 0.5
        d2y = fbm(x * 17, y * 17 + 5, seed + 15, 3) - 0.5
        k = amount * t_['rag'] * (0.25 + b)
        return x + k * (0.22 * dx + 0.07 * d2x), y + k * (0.22 * dy + 0.07 * d2y)

    def front(a):                               # the leading edge: lobes and fingers
        f = t_['fingers']
        lob = fbm(a * f, a * 0 + 2.5, seed + 21, 3)
        fin = fbm(a * f * 3.3, a * 0 + 8.5, seed + 22, 2)
        return age * (0.50 + 0.75 * lob + 0.55 * np.maximum(fin - 0.52, 0))

    # ---- the sheet and its threads: a surface of paths
    n = 2_600_000
    a = rng.random(n)
    u = rng.random(n)
    top = front(a)
    low = tail * (0.4 + 1.3 * fbm(a * 5, a * 0 + 4, seed + 23, 3))
    b = low + (np.maximum(top - low, 0.02)) * u
    x, y, _, _ = path(t_, a, b)
    fan = np.sin(np.pi * np.clip(a, 0.015, 0.985)) ** 0.35
    rim = np.exp(-((1 - u) / 0.07) ** 2)                       # water rolls up at the front
    root = np.exp(-(b / 0.22) ** 2)
    dens = fan * (0.30 + 0.9 * rim + 1.2 * root + 1.1 * smooth(0.42, 0.72, fbm(a * 17, b * 2.5, seed + 31, 3))) * smooth(0.0, 0.14, u)
    streak = fbm(a * 34 + 1.7 * fbm(a * 4, b * 4, seed + 41, 2), b * 3.2, seed + 43, 3)     # along the flow
    holes = fbm(a * 11 + 2.2 * fbm(a * 5, b * 5, seed + 45, 2), b * 8.5, seed + 47, 3)
    holes2 = fbm(a * 27, b * 19, seed + 49, 3)
    if stage == 0:
        keep = 0.62 + 0.38 * smooth(0.34, 0.56, streak)
        keep *= 1 - 0.9 * smooth(0.66, 0.72, holes) * smooth(0.45, 0.8, u)
    elif stage == 1:
        keep = 0.30 + 0.70 * smooth(0.38, 0.58, streak)
        keep *= 1 - smooth(0.50, 0.555, holes) * (1 - 0.85 * rim)
        keep *= 1 - smooth(0.58, 0.63, holes2) * (1 - 0.7 * rim)
    elif stage == 2:
        keep = smooth(0.55, 0.64, streak) + 0.8 * rim * smooth(0.40, 0.55, holes2)
        keep *= smooth(0.30, 0.46, holes2)
    else:
        keep = 0.55 * smooth(0.62, 0.72, streak) * smooth(0.50, 0.66, holes2) + 0.25 * rim * smooth(0.62, 0.72, holes2)
    wt = dens * keep
    x, y = warp(x, y, b, (0.55, 0.8, 1.0, 1.25)[stage])

    # ---- beads and drops: thrown round the front and off the threads
    nd = (170, 300, 320, 260)[stage]
    da = rng.random(nd)
    at_front = rng.random(nd) < (0.8, 0.65, 0.45, 0.25)[stage]
    dtop = front(da)
    db = np.where(at_front, dtop * (1 + np.abs(rng.normal(0, (0.05, 0.08, 0.11, 0.16)[stage], nd))),
                  tail + (dtop - tail) * rng.random(nd))
    px, py, vx, vy = path(t_, da, db)
    px, py = warp(px, py, db, 1.0)
    spread = (0.010, 0.022, 0.035, 0.065)[stage]
    px = px + rng.normal(0, spread, nd)
    py = py + rng.normal(0, spread, nd)

    # ---- fit everything into the cell, the same scale both ways
    pick = rng.integers(0, n, 40000)
    pick = pick[wt[pick] > 0.05]
    allx = np.concatenate([x[pick], px])
    ally = np.concatenate([y[pick], py])
    x0, x1 = np.percentile(allx, (0.3, 99.7))
    y0, y1 = np.percentile(ally, (0.3, 99.7))
    room = S - 2 * EDGE - 24
    k = 0.7 * room / max(x1 - x0, y1 - y0)
    ox, oy = S / 2 - k * (x0 + x1) / 2, S / 2 + k * (y0 + y1) / 2
    if frame is not None:                       # (frame: centre and scale factor from the first pass)
        cx_, cy_, z_ = frame
        ox, oy = S / 2 + (ox - cx_) * z_, S / 2 + (oy - cy_) * z_
        k *= z_

    body = np.zeros((S, S))
    splat(body, ox + k * x, oy - k * y, wt)
    body *= S * S / n / 2.3                                     # (about 1 where the sheet is whole)
    body = blur(body, (1.3, 1.1, 1.0, 1.3)[stage])

    beads = np.zeros((S, S))
    X, Y = ox + k * px, oy - k * py
    big = rng.pareto(3.0, nd)
    r = np.clip((1.4, 1.5, 1.6, 1.5)[stage] * (0.55 + 1.3 * big + 0.6 * rng.random(nd)), 1.5, (6.5, 7.0, 6.0, 5.0)[stage])
    hx, hy = vx, -vy
    hl = np.hypot(hx, hy) + 1e-9
    hx, hy = hx / hl, hy / hl
    stretch = 1 + rng.random(nd) * (1.2, 1.6, 2.2, 2.8)[stage]
    for i in range(nd):
        rr, st = r[i], stretch[i]
        w = int(rr * st) + 2
        cx, cy = X[i], Y[i]
        if not (w < cx < S - w - 1 and w < cy < S - w - 1):
            continue
        gx, gy = np.meshgrid(np.arange(int(cx) - w, int(cx) + w + 1) - cx, np.arange(int(cy) - w, int(cy) + w + 1) - cy)
        along = (gx * hx[i] + gy * hy[i]) / st
        across = -gx * hy[i] + gy * hx[i]
        # a tail thins out behind a moving drop
        across = across * (1 + 0.5 * np.clip(-along / rr, 0, 1))
        h = np.sqrt(np.maximum(rr * rr - along * along - across * across, 0))
        cover = np.clip((rr - np.sqrt(along * along + across * across)) + 0.5, 0, 1)
        val = np.maximum(h / 7.0, cover * 0.28) * (1.0 if stage < 3 else 0.85)
        view = beads[int(cy) - w:int(cy) + w + 1, int(cx) - w:int(cx) + w + 1]
        np.maximum(view, val, out=view)

    # ---- threads: the sheet's ribs drawn out into strings, knotted, never thinner than 3 px in the cell
    ns = (26, 60, 90, 34)[stage]
    for i in range(ns):
        sa = rng.random()
        stop = float(front(np.array([sa]))[0]) * rng.uniform(0.75, 1.10)
        length = rng.uniform(0.10, 0.34) * (1.0, 1.0, 0.9, 0.55)[stage]
        m = 260
        sb = np.linspace(max(stop - length, tail * 0.6), stop, m)
        side = sa + 0.030 * np.sin(sb * rng.uniform(9, 22) + rng.uniform(0, 6))
        qx, qy, _, _ = path(t_, np.clip(side, 0, 1), sb)
        qx, qy = warp(qx, qy, sb, (0.55, 0.8, 1.0, 1.25)[stage])
        w_ = np.linspace(0, 1, m)
        rad = (3.1 + 1.5 * noise2(w_ * 9 + i, w_ * 0, seed + 81) * 2.0 - 0.8) * np.sin(np.pi * np.clip(w_, 0.03, 0.97)) ** 0.25
        for j in range(0, m, 2):
            cx, cy, rr = ox + k * qx[j], oy - k * qy[j], max(rad[j], 2.9)
            w = int(rr) + 2
            if not (w < cx < S - w - 1 and w < cy < S - w - 1):
                continue
            gx, gy = np.meshgrid(np.arange(int(cx) - w, int(cx) + w + 1) - cx, np.arange(int(cy) - w, int(cy) + w + 1) - cy)
            d2 = gx * gx + gy * gy
            val = np.maximum(np.sqrt(np.maximum(rr * rr - d2, 0)) / 8.0, np.clip(rr - np.sqrt(d2) + 0.5, 0, 1) * 0.22)
            view = beads[int(cy) - w:int(cy) + w + 1, int(cx) - w:int(cx) + w + 1]
            np.maximum(view, val * (0.75 if stage == 0 else 1.0), out=view)

    # ---- the small drops: 2 px in the cell
    nf = (500, 1400, 3200, 4200)[stage]
    fa = rng.random(nf)
    fb = tail * 0.8 + (front(fa) * 1.08 - tail * 0.8) * rng.random(nf) ** 0.6
    fx_, fy_, fvx, fvy = path(t_, fa, fb)
    fx_, fy_ = warp(fx_, fy_, fb, (0.6, 0.9, 1.2, 1.4)[stage])
    fspread = (0.008, 0.022, 0.045, 0.075)[stage]
    fx_ = ox + k * (fx_ + rng.normal(0, fspread, nf))
    fy_ = oy - k * (fy_ + rng.normal(0, fspread, nf))
    fine = np.zeros((S, S))
    fl = np.hypot(fvx, fvy) + 1e-9
    strength = 0.35 + 0.65 * rng.random(nf)
    for q in (-1.0, 0.0, 1.0):                  # (drawn out a little along its flight)
        splat(fine, fx_ + q * 1.3 * fvx / fl, fy_ - q * 1.3 * fvy / fl, strength)
    fine = np.clip(blur(fine, 1.0) * 3.4, 0, 1)

    # ---- mist: fine dust of water, in clouds
    mist = np.zeros((S, S))
    nm = (8000, 22000, 45000, 90000)[stage]
    ma = rng.random(nm)
    mb = tail + (front(ma) * 1.08 - tail) * rng.random(nm) ** 0.7
    mx, my, _, _ = path(t_, ma, mb)
    mx, my = warp(mx, my, mb, 1.6)
    mspread = (0.012, 0.025, 0.045, 0.07)[stage]
    mx = mx + rng.normal(0, mspread, nm)
    my = my + rng.normal(0, mspread, nm)
    splat(mist, ox + k * mx, oy - k * my, rng.random(nm) ** 2)
    mist = blur(mist, 0.8) * (0.55, 0.55, 0.5, 0.42)[stage] + blur(mist, 6.0) * (0.55, 0.7, 0.9, 1.0)[stage]
    gy_, gx_ = np.mgrid[0:S, 0:S]
    mist *= smooth(0.30, 0.68, fbm(gx_ / 38.0, gy_ / 38.0, seed + 61, 4))

    # ---- put together
    water = body + beads * 1.6 + fine * 0.25
    sheet = 1 - np.exp(-(0.62, 0.66, 0.9, 1.0)[stage] * body)
    sheet = 0.5 * sheet + 0.5 * blur(sheet, 2.2)
    solid = np.clip(beads * 3.4, 0, 0.92)
    haze = blur(mist, 9.0)
    haze = haze / (np.percentile(haze, 99.5) + 1e-9)
    haze = np.clip(haze, 0, 1) * (0.07, 0.11, 0.17, 0.19)[stage]
    cover = 1 - (1 - sheet) * (1 - solid) * (1 - fine * 0.8) * (1 - haze)
    cover = np.clip((cover - 0.02) / 0.98, 0, 0.93)              # holes are really holes
    lim = smooth(MARGIN - 6, MARGIN + 3, gx_) * smooth(MARGIN - 6, MARGIN + 3, S - 1 - gx_) \
        * smooth(MARGIN - 6, MARGIN + 3, gy_) * smooth(MARGIN - 6, MARGIN + 3, S - 1 - gy_)
    if frame is None:
        seen = cover > 0.06
        cols, rows_ = np.nonzero(seen.sum(0) > 1)[0], np.nonzero(seen.sum(1) > 1)[0]
        z_ = (S - 2 * MARGIN - 6) / max(cols[-1] - cols[0], rows_[-1] - rows_[0])
        return cell(row, stage, ((cols[0] + cols[-1]) / 2, (rows_[0] + rows_[-1]) / 2, z_))
    cover *= lim
    thick = np.clip(1 - np.exp(-0.8 * water), 0, 1) * (cover > 0)
    # the surface: the body's swell, ripples along the flow, and each bead's own roundness
    ripple = fbm(gx_ / 9.0 + 2 * fbm(gx_ / 30.0, gy_ / 30.0, seed + 71, 2), gy_ / 9.0, seed + 73, 3) - 0.5
    height = 26 * np.sqrt(blur(np.minimum(body, 1.6), 5.0)) + 7 * np.sqrt(np.minimum(body, 1.6)) \
        + 5.0 * ripple * np.minimum(body, 1.0) + 8.0 * blur(beads, 0.7) + 2.0 * blur(mist, 3.0)
    height = blur(height, 4.0) * 0.36
    dy, dx = np.gradient(height)
    nx, ny = -dx * 0.95, dy * 0.95
    length = np.sqrt(nx * nx + ny * ny + 1)
    nx, ny = nx / length, ny / length

    # ---- down to 256, weighted by cover so that the normals of the holes' edges do not go grey
    def half(q):
        return q.reshape(256, 2, 256, 2).mean((1, 3))

    al = half(cover)
    weigh = half(cover + 1e-5)
    out = np.zeros((256, 256, 4))
    nx_, ny_ = half(nx * (cover + 1e-5)) / weigh, half(ny * (cover + 1e-5)) / weigh
    th_ = half(thick * (cover + 1e-5)) / weigh
    on = al > 1.5 / 255
    out[..., 0] = np.where(on, 0.5 + 0.5 * nx_, 128 / 255)
    out[..., 1] = np.where(on, 0.5 + 0.5 * ny_, 128 / 255)
    out[..., 2] = np.where(on, th_, 0)
    out[..., 3] = np.where(on, al, 0)
    out[:8] = out[-8:] = out[:, :8] = out[:, -8:] = (128 / 255, 128 / 255, 0, 0)
    on_ = out[..., 3] > 0
    for c_, step in ((0, 8), (1, 8), (2, 12), (3, 10)):
        q_ = np.round(out[..., c_] * 255 / step) * step
        if c_ < 2:
            q_ = np.where(on_, np.round((out[..., c_] * 255 - 128) / step) * step + 128, 128)
        out[..., c_] = np.clip(q_, 0, 255) / 255
    return out


def write_png(path_, img):
    h, w = img.shape[:2]
    data = (np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)
    raw = bytearray()
    prev = np.zeros((w, 4), np.int16)
    for j in range(h):                          # (the "up" filter: smooth pictures pack far better)
        line = data[j].astype(np.int16)
        raw.append(2)
        raw += ((line - prev) & 255).astype(np.uint8).tobytes()
        prev = line

    def chunk(kind, body_):
        return struct.pack('>I', len(body_)) + kind + body_ + struct.pack('>I', zlib.crc32(kind + body_))

    with open(path_, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0))
                + chunk(b'IDAT', zlib.compress(bytes(raw), 9)) + chunk(b'IEND', b''))


atlas = np.zeros((1024, 1024, 4))
for row in range(4):
    for stage in range(4):
        atlas[row * 256:(row + 1) * 256, stage * 256:(stage + 1) * 256] = cell(row, stage)
        print('cell', row, stage, round(float((atlas[row * 256:(row + 1) * 256, stage * 256:(stage + 1) * 256, 3] > 0.1).mean()), 3), flush=True)
write_png(OUT, atlas)
print('written', OUT, os.path.getsize(OUT))
try:                                        # (lossless webp with the exact RGB under alpha 0, where Pillow is there)
    from PIL import Image
    web = os.path.splitext(OUT)[0] + '.webp'
    Image.open(OUT).save(web, lossless=True, quality=100, method=6, exact=True)
    print('written', web, os.path.getsize(web))
except ImportError:
    pass
