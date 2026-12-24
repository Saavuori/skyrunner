#!/usr/bin/env python3
"""Makes the cumulus (assets/env/clouds.bin): real cloud shapes as small volumes, and the light in them worked out beforehand.

  "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" art/scripts/clouds/make_clouds.py [out] [--quick]
  (any Python 3 with numpy; Blender's own has it. About three minutes, on one core.)

Each shape is grown as a cumulus is: a few big domes on a flat base, smaller domes on their shoulders, smaller ones again on
those, and noise. Kept of it:
  - the distance to its skin (one byte a cell, SX x SY x SZ cells): the shader walks along the line of sight by it, so a cloud is a
    solid thing in both eyes, from any side, and one layer thick to draw;
  - how much light reaches each cell from six sides (right, left, top, bottom, front, back), spread about inside the
    cloud as real light is: two RGBA textures of LX x LY x LZ cells. The sun's and the sky's light are weighed by them;
  - a small repeating noise for the finest billows.
Nothing is downloaded: every number comes from the hashes below, the same each time."""
import sys, struct, time
import numpy as np

SX, SY, SZ = 64, 44, 64          # the distance's cells
LX, LY, LZ = 32, 22, 32          # the light's
D0, D1 = -0.10, 0.30             # the distances kept (in half widths of the cloud)
NOISE = 32
BAND = 0.10                      # how far from a small dome its distance is worked out
MARGIN = 0.07                    # empty room round the shape in its box (of the half width)
# name, height over width, big domes, towers, seed
SHAPES = [("humilis2", 0.44, 8, 1, 23), ("mediocris", 0.54, 10, 1, 37), ("mediocris2", 0.62, 11, 2, 41), ("congestus2", 0.88, 12, 3, 67)]


def grow(h, domes, towers, seed):
    """The domes of one cloud: (x, y, z, r) in half widths, y up from the base. How many are big, and how many big and middling."""
    R = np.random.default_rng(seed)
    H = 2 * h; long = 0.62 + 0.25 * R.random(); lean = (R.random(2) - 0.3) * 0.22   # (longer than wide; the tops lean with the wind)
    big = []
    # columns of rising air, each with a dome on top: the high ones towards the middle (or the towers' places), low ones round the rim
    tops = [(0.30 * (R.random() - 0.5), 0.30 * (R.random() - 0.5) * long)] + [(np.cos(a) * d, np.sin(a) * d * long) for a, d in zip(2 * np.pi * (R.random() + np.arange(towers) / max(1, towers)), 0.28 + 0.18 * R.random(towers))]
    for k in range(domes):
        if k < len(tops): x, z = tops[k]; y = H * (1.0 if k == 0 else 0.66 + 0.28 * R.random()); r = 0.31 + 0.11 * R.random()
        else:
            a = k * 2.39996 + R.random() * 0.9; d = 0.34 + 0.32 * np.sqrt(R.random()); x, z = np.cos(a) * d, np.sin(a) * d * long
            y = H * (0.26 + 0.50 * R.random() ** 1.3) * np.sqrt(max(0.3, 1 - (d / 0.95) ** 2)); r = 0.18 + 0.16 * R.random()
        r = min(r, H * 0.46, max(y * 0.62, 0.13)); c = y - r
        big.append((x + lean[0] * c / H, c, z + lean[1] * c / H, r))
        while c - r * 0.75 > 0.02:   # the column under it, now thinner, now thicker
            c -= r * 0.75; q = r * (0.86 + 0.34 * R.random()); big.append((x + lean[0] * c / H + 0.08 * (R.random() - 0.5), max(c, q * 0.35), z + lean[1] * c / H + 0.08 * (R.random() - 0.5), q))
    big.append((0, H * 0.16, 0, min(0.42, H * 0.36)))
    def on(parents, n, r0, r1, down):
        out = []
        for (x, y, z, r) in parents:
            for k in range(n):
                # evenly over the dome (the golden angle), shaken, not under it; many small ones, few large
                v = 1 - (1 - down) * (k + R.random()) / n; a = k * 2.39996 + R.random() * 1.5; s = np.sqrt(max(0, 1 - v * v)); q = r * (r0 + (r1 - r0) * R.random() ** 2)
                e = r * (0.78 + 0.2 * R.random()); p = (x + np.cos(a) * s * e, y + v * e, z + np.sin(a) * s * e, q)
                if p[1] > 0.0: out.append(p)
        return out
    mid = on(big, 12, 0.22, 0.60, -0.3); small = on(mid, 8, 0.24, 0.60, -0.25)
    s = np.array(big + mid + small, np.float32)
    # into the box: the widest 1 - MARGIN from the middle
    s[:, 0] -= ((s[:, 0] + s[:, 3]).max() + (s[:, 0] - s[:, 3]).min()) / 2; s[:, 2] -= ((s[:, 2] + s[:, 3]).max() + (s[:, 2] - s[:, 3]).min()) / 2
    s *= (1 - MARGIN) / max((np.abs(s[:, 0]) + s[:, 3]).max(), (np.abs(s[:, 2]) + s[:, 3]).max())
    return s, len(big), len(big) + len(mid)


def lattice(n, seed):
    return np.random.default_rng(seed).random((n, n, n), np.float32)


def value(lat, x, y, z):
    n = lat.shape[0]
    def w(v): i = np.floor(v).astype(np.int32); f = v - i; return i % n, (i + 1) % n, f * f * (3 - 2 * f)
    x0, x1, fx = w(x); y0, y1, fy = w(y); z0, z1, fz = w(z)
    a = lat[z0, y0, x0] * (1 - fx) + lat[z0, y0, x1] * fx; b = lat[z0, y1, x0] * (1 - fx) + lat[z0, y1, x1] * fx
    c = lat[z1, y0, x0] * (1 - fx) + lat[z1, y0, x1] * fx; d = lat[z1, y1, x0] * (1 - fx) + lat[z1, y1, x1] * fx
    return (a * (1 - fy) + b * fy) * (1 - fz) + (c * (1 - fy) + d * fy) * fz


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b * (1 - h) + a * h - k * h * (1 - h)


def distance(sph, nbig, nmid, H, shape):
    """The signed distance to the skin at the box's cells (z, y, x), the base flat at y 0."""
    nx, ny, nz = shape
    x = (np.arange(nx, dtype=np.float32) + 0.5) / nx * 2 - 1; z = (np.arange(nz, dtype=np.float32) + 0.5) / nz * 2 - 1; y = ((np.arange(ny, dtype=np.float32) + 0.5) / ny) * (H + 2 * MARGIN) - MARGIN
    Z, Y, X = np.meshgrid(z, y, x, indexing="ij")
    # warped first, slowly and then quicker, so that no dome is a ball
    lat = lattice(16, 5); v = lambda f, a, b, c: value(lat, X * f + a, Y * f + b, Z * f + c) - 0.5
    wx = X + v(3.1, 0, 0, 0) * 0.13 + v(7.3, 1, 8, 3) * 0.065; wy = Y + v(3.1, 5, 3, 0) * 0.10 + v(7.3, 4, 2, 11) * 0.055; wz = Z + v(3.1, 0, 9, 7) * 0.13 + v(7.3, 6, 5, 9) * 0.065
    axes = (z, y, x)
    def level(ss, known=None):
        """The distance to these domes; with `known` (the distance to the bigger ones) only near each, and beyond that at least as much as is sure."""
        m = np.full(X.shape, 9, np.float32) if known is None else np.minimum(known + 1, np.maximum(BAND, known - 0.16))
        for (a, b, c, r) in ss:
            if known is None: k = (slice(None),) * 3
            else: k = tuple(slice(*np.searchsorted(ax, (v - r - BAND - 0.10, v + r + BAND + 0.10))) for ax, v in zip(axes, (c, b, a)))
            np.minimum(m[k], np.sqrt((wx[k] - a) ** 2 + (wy[k] - b) ** 2 + (wz[k] - c) ** 2) - r, out=m[k])
        return m
    big = level(sph[:nbig]); mid = smin(big, level(sph[nbig:nmid], big), 0.045); d = smin(mid, level(sph[nmid:], mid), 0.022)
    # billows, smaller and smaller: creased where they meet
    bil = lambda f, a: 1 - 2 * np.abs(v(f, a, a * 3, a * 7)) * 2
    d = d - (bil(5.3, 2) * 0.030 + bil(10.7, 4) * 0.018 + bil(19.0, 1) * 0.008)
    # the base: flat, a little ragged
    base = (value(lat, X * 4 + 2, Y * 0 + 1, Z * 4) - 0.5) * 0.05 + (value(lat, X * 9 + 2, Y * 0 + 4, Z * 9) - 0.5) * 0.025
    d = -smin(-d, Y - base, 0.05)
    return d, X, Y, Z


def reach(sig, axis, sign, step):
    """How much light comes to each cell from one side (a soft cone about it), scattered about on its way."""
    out = 0; W = 0
    for (tu, tv, w) in ((0, 0, 1.0), (0.55, 0.15, 0.7), (-0.55, -0.15, 0.7), (0.15, -0.55, 0.7), (-0.15, 0.55, 0.7)):
        s = np.moveaxis(sig, axis, 0); s = s[::-1] if sign > 0 else s   # the light enters at slice 0
        tau = np.zeros_like(s); cur = np.zeros(s.shape[1:], np.float32); ln = np.sqrt(1 + tu * tu + tv * tv)
        for k in range(s.shape[0]):
            cur = shift(cur, tu, tv); cur = cur + s[k] * step * ln * 0.5; tau[k] = cur; cur = cur + s[k] * step * ln * 0.5
        L = 0; n = 0
        for i in range(5): b = 0.62 ** i; L = L + b * np.exp(-tau * 0.36 ** i); n += b   # (each bounce goes further and carries less: Wrenninge's octaves)
        L = L / n; L = L[::-1] if sign > 0 else L; out = out + np.moveaxis(L, 0, axis) * w; W += w
    return (out / W).astype(np.float32)


def shift(a, u, v):
    for ax, t in ((0, u), (1, v)):
        if t == 0: continue
        i = 1 if t > 0 else -1; f = abs(t); b = np.roll(a, i, ax)
        if i > 0: (b.__setitem__((slice(0, 1), slice(None)) if ax == 0 else (slice(None), slice(0, 1)), 0))
        else: (b.__setitem__((slice(-1, None), slice(None)) if ax == 0 else (slice(None), slice(-1, None)), 0))
        a = a * (1 - f) + b * f
    return a


def small(a, n):
    """Averaged down to n = (x, y, z) cells, by whole blocks."""
    fz, fy, fx = a.shape[0] // n[2], a.shape[1] // n[1], a.shape[2] // n[0]
    return a.reshape(n[2], fz, n[1], fy, n[0], fx).mean((1, 3, 5))


def noise():
    """The finest billows: round bumps with sharp creases between (one less the distance to the nearest of scattered points), three sizes, repeating."""
    n = NOISE; g = (np.arange(n, dtype=np.float32) + 0.5) / n; Z, Y, X = np.meshgrid(g, g, g, indexing="ij"); out = 0
    for cells, w, seed in ((3, 0.50, 1), (6, 0.31, 2), (12, 0.19, 3)):
        R = np.random.default_rng(seed); P = R.random((cells, cells, cells, 3), np.float32); best = np.full(X.shape, 9, np.float32)
        ix, iy, iz = (np.floor(v * cells).astype(int) for v in (X, Y, Z))
        for dz in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    jx, jy, jz = ix + dx, iy + dy, iz + dz; p = P[jz % cells, jy % cells, jx % cells]
                    q = (jx + p[..., 0] - X * cells) ** 2 + (jy + p[..., 1] - Y * cells) ** 2 + (jz + p[..., 2] - Z * cells) ** 2; np.minimum(best, q, out=best)
        out = out + w * np.clip(np.sqrt(best), 0, 1)
    return (out - out.min()) / (out.max() - out.min())


def make(quick=False):
    f = 1 if quick else 2; res = (SX * f, SY * f, SZ * f); sd, l0, l1, hs = [], [], [], []
    for name, h, domes, towers, seed in SHAPES:
        t = time.time(); H = 2 * h; sph, a, b = grow(h, domes, towers, seed); H = float((sph[:, 1] + sph[:, 3]).max()); d, X, Y, Z = distance(sph, a, b, H, res)
        # light: the cloud's own thickness (1 / half widths; a cloud 1 km across lets half its light through some 20 m), thinner at the skin
        sig = np.clip(-d / 0.035, 0, 1) * 30.0; step = (2 / res[0], (H + 2 * MARGIN) / res[1], 2 / res[2])
        six = [reach(sig, ax, s, step[k]) for ax, s, k in ((2, 1, 0), (2, -1, 0), (1, 1, 1), (1, -1, 1), (0, 1, 2), (0, -1, 2))]
        inside = small(np.clip(-d / 0.25, 0, 1), (LX, LY, LZ)); six = [small(s, (LX, LY, LZ)) for s in six]
        enc = lambda v: np.clip(np.rint(v * 255), 0, 255).astype(np.uint8)
        sd.append(enc((small(d, (SX, SY, SZ)) - D0) / (D1 - D0))); l0.append(np.stack([enc(six[0]), enc(six[1]), enc(six[2]), enc(six[3])], -1)); l1.append(np.stack([enc(six[4]), enc(six[5]), enc(inside), enc(np.ones_like(inside))], -1)); hs.append(H)
        print(f"{name}: {len(sph)} domes, height {H:.2f} half widths, {(d < 0).mean() * 100:.0f} % of the box, light from above {six[2][:, 2:4].mean():.2f} at the base and {six[2][:, -4:].mean():.2f} on top, {time.time() - t:.0f} s", flush=True)
    return np.concatenate(sd), np.concatenate(l0), np.concatenate(l1), hs, np.rint(noise() * 255).astype(np.uint8)


if __name__ == "__main__":
    out = next((a for a in sys.argv[1:] if not a.startswith("--")), "assets/env/clouds.bin")
    s, a, b, hs, n = make("--quick" in sys.argv)
    with open(out, "wb") as o:
        o.write(struct.pack("<4sI", b"SKCL", 1) + struct.pack("<8I", len(SHAPES), SX, SY, SZ, LX, LY, LZ, NOISE) + struct.pack("<3f", D0, D1, MARGIN) + struct.pack(f"<{len(hs)}f", *hs))
        for v in (s, a, b, n): o.write(v.tobytes())
    print(out, sum(v.nbytes for v in (s, a, b, n)) // 1024, "KB")
