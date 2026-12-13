# Sky Runner environment: periodic (seamlessly tiling) texture synthesis in numpy.
# Runs in plain Python (numpy, Pillow) and inside Blender (numpy only; the save helpers need Pillow).
# Everything that filters works through the FFT, so it wraps around the image edges: tiles are seamless by construction.
import os
import numpy as np

ROOT = r"C:\projects\skyrunner\.claude\worktrees\sky-runner-master-plan-72a9ac"
TEX_SRC = os.path.join(ROOT, 'art', 'textures', 'env')
TEX_OUT = os.path.join(ROOT, 'assets', 'env', 'textures')


# ---------------------------------------------------------------- basics
def rng(seed):
    return np.random.default_rng(seed)


def freqs(n):
    f = np.fft.fftfreq(n) * n
    fx, fy = np.meshgrid(f, f)
    return fx, fy, np.sqrt(fx * fx + fy * fy)


def norm01(a):
    lo, hi = np.percentile(a, 0.5), np.percentile(a, 99.5)
    return np.clip((a - lo) / max(hi - lo, 1e-9), 0, 1)


def spectral(n, seed, beta=2.0, fmin=1.0, fmax=None, aniso=None):
    """periodic fractal noise, power ~ f^-beta between fmin and fmax cycles per tile; normalised 0..1.
    aniso=(angle, ratio) stretches it along an angle"""
    r = rng(seed)
    W = r.standard_normal((n, n))
    fx, fy, f = freqs(n)
    if aniso is not None:
        a, k = aniso
        u = fx * np.cos(a) + fy * np.sin(a); v = -fx * np.sin(a) + fy * np.cos(a)
        f = np.sqrt(u * u * k * k + v * v)
    amp = np.where(f > 0, np.maximum(f, 1e-6) ** (-beta / 2), 0)
    amp[f < fmin] = 0
    if fmax is not None:
        amp *= np.exp(-(f / fmax) ** 2)
    out = np.real(np.fft.ifft2(np.fft.fft2(W) * amp))
    return norm01(out)


def blur(a, sigma):
    """periodic gaussian blur (sigma in pixels), works on (n,n) or (n,n,c)"""
    if sigma <= 0:
        return a
    n = a.shape[0]
    fx, fy, f = freqs(n)
    g = np.exp(-2 * (np.pi * sigma * f / n) ** 2)
    if a.ndim == 2:
        return np.real(np.fft.ifft2(np.fft.fft2(a) * g))
    return np.stack([np.real(np.fft.ifft2(np.fft.fft2(a[..., c]) * g)) for c in range(a.shape[2])], -1)


def warp(a, dx, dy):
    """sample a at (x+dx, y+dy) with wrap, bilinear; dx, dy in pixels"""
    n = a.shape[0]
    y, x = np.mgrid[0:n, 0:n].astype(np.float64)
    return sample(a, x + dx, y + dy)


def sample(a, x, y):
    n0, n1 = a.shape[:2]
    x0 = np.floor(x).astype(np.int64); y0 = np.floor(y).astype(np.int64)
    tx = x - x0; ty = y - y0
    x0 %= n1; y0 %= n0; x1 = (x0 + 1) % n1; y1 = (y0 + 1) % n0
    if a.ndim == 3:
        tx = tx[..., None]; ty = ty[..., None]
    return (a[y0, x0] * (1 - tx) * (1 - ty) + a[y0, x1] * tx * (1 - ty) + a[y1, x0] * (1 - tx) * ty + a[y1, x1] * tx * ty)


def voronoi(n, cells, seed, jitter=1.0):
    """periodic Voronoi on a cells x cells jittered grid. Returns F1, F2 (in cell units), cell id (0..1 hash),
    and the offset (dx, dy) from the pixel to its nearest feature point, in cell units"""
    r = rng(seed)
    P = r.random((cells, cells, 2)) * jitter + (1 - jitter) * 0.5
    H = r.random((cells, cells))
    y, x = np.mgrid[0:n, 0:n].astype(np.float64)
    u = x / n * cells; v = y / n * cells
    iu = np.floor(u).astype(np.int64); iv = np.floor(v).astype(np.int64)
    F1 = np.full((n, n), 9.0); F2 = np.full((n, n), 9.0); ID = np.zeros((n, n)); OX = np.zeros((n, n)); OY = np.zeros((n, n))
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            ci = (iu + di) % cells; cj = (iv + dj) % cells
            px = iu + di + P[cj, ci, 0]; py = iv + dj + P[cj, ci, 1]
            dx = px - u; dy = py - v
            d = np.sqrt(dx * dx + dy * dy)
            closer = d < F1
            F2 = np.where(closer, F1, np.minimum(F2, d))
            F1 = np.where(closer, d, F1)
            ID = np.where(closer, H[cj, ci], ID)
            OX = np.where(closer, dx, OX); OY = np.where(closer, dy, OY)
    return F1, F2, ID, OX, OY


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    t = np.asarray(t)
    if np.ndim(a) and np.ndim(a) == 3 or (np.ndim(b) == 3):
        if t.ndim == 2:
            t = t[..., None]
    return a * (1 - t) + b * t


def col(hexs):
    """'#rrggbb' -> sRGB float array"""
    return np.array([int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def palette(t, stops):
    """map t (n,n) in 0..1 through colour stops [(pos, '#hex'), ...] -> (n,n,3) sRGB"""
    pos = np.array([p for p, _ in stops]); cs = np.array([col(c) for _, c in stops])
    out = np.stack([np.interp(t, pos, cs[:, k]) for k in range(3)], -1)
    return out


# ---------------------------------------------------------------- derived maps
def normal_from_height(h, strength):
    """tangent-space normal map (OpenGL, +Y up = toward the image top) from a height map; strength scales slopes.
    h in metres and strength = pixels per metre gives a physically scaled normal"""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * 0.5 * strength   # image row 0 is the top: +Y points to lower rows
    nz = np.ones_like(h)
    L = np.sqrt(dx * dx + dy * dy + nz * nz)
    return np.stack([-dx / L, -dy / L, nz / L], -1)


def cavity_ao(h, radii=(2, 6, 18), k=1.0):
    """approximate ambient occlusion from how far a pixel sits below its blurred surroundings"""
    ao = np.ones_like(h)
    for r in radii:
        d = h - blur(h, r)
        ao *= 1 - np.clip(-d * k / (r ** 0.5), 0, 0.6)
    return np.clip(ao, 0, 1)


def downsample(a, f):
    if f == 1:
        return a
    n = a.shape[0] // f
    if a.ndim == 2:
        return a.reshape(n, f, n, f).mean((1, 3))
    return a.reshape(n, f, n, f, a.shape[2]).mean((1, 3))


# ---------------------------------------------------------------- splatting (z-buffered sprites with wrap)
class ZCanvas:
    """a wrap-around canvas that keeps, per pixel, the highest splatted sample: colour, height, and an id"""

    def __init__(self, n, ground_h=None, ground_c=None):
        self.n = n
        self.key = np.full(n * n, -1, np.int64)
        self.h = np.zeros(n * n) if ground_h is None else ground_h.ravel().copy()
        self.c = np.zeros((n * n, 3)) if ground_c is None else ground_c.reshape(-1, 3).copy()
        self.ex = np.zeros(n * n)  # an extra per-sample channel (e.g. roughness)
        self.base_h = self.h.copy()

    def splat(self, x, y, h, c, ex=None):
        """x, y pixel coords (float, any range), h heights, c colours (k,3); a sample wins where it is above everything"""
        n = self.n
        xi = np.floor(x).astype(np.int64) % n; yi = np.floor(y).astype(np.int64) % n
        idx = yi * n + xi
        # heights quantised into the key so the max wins; low bits carry the sample index
        q = np.clip(((h + 50.0) * 1e4).astype(np.int64), 0, 2 ** 40)
        k = (q << 22) | np.arange(len(x), dtype=np.int64) & 0x3FFFFF
        cur = np.full(n * n, -1, np.int64)
        np.maximum.at(cur, idx, k)
        won = cur >= 0
        hq = (cur[won] >> 22).astype(np.float64) / 1e4 - 50.0
        better = hq > self.h[won]
        sel = np.where(won)[0][better]
        sid = (cur[sel] & 0x3FFFFF)
        # the sample index space overflows past 4M samples; callers splat in chunks below that
        self.h[sel] = h[sid]
        self.c[sel] = c[sid]
        if ex is not None:
            self.ex[sel] = ex[sid]
        self.key[sel] = 1

    def splat_chunks(self, x, y, h, c, ex=None, chunk=3_000_000):
        for s in range(0, len(x), chunk):
            e = s + chunk
            self.splat(x[s:e], y[s:e], h[s:e], c[s:e], None if ex is None else ex[s:e])

    def maps(self):
        n = self.n
        return self.h.reshape(n, n), self.c.reshape(n, n, 3), self.ex.reshape(n, n), self.key.reshape(n, n) > 0


# ---------------------------------------------------------------- saving
def save_set(name, color, normal, ao, rough, metal=None, height=None, out_res=None, quality=88, src_png=True, aux_res=None):
    """write <name>_color/_normal/_orm as WebP (assets/env/textures) and PNG sources (art/textures/env).
    color sRGB 0..1 (n,n,3) or (n,n,4); normal unit vectors (n,n,3); ao, rough, metal (n,n)"""
    from PIL import Image
    os.makedirs(TEX_SRC, exist_ok=True); os.makedirs(TEX_OUT, exist_ok=True)
    n = color.shape[0]
    if metal is None:
        metal = np.zeros(color.shape[:2])
    orm = np.stack([ao, rough, metal], -1)
    nrm = normal * 0.5 + 0.5
    out = {}
    for kind, arr in (('color', color), ('normal', nrm), ('orm', orm)):
        a8 = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
        mode = 'RGBA' if a8.shape[2] == 4 else 'RGB'
        im = Image.fromarray(a8, mode)
        if out_res and out_res != n:
            im = im.resize((out_res, out_res), Image.LANCZOS)
        if aux_res and kind != 'color' and im.width > aux_res:
            im = im.resize((aux_res, aux_res), Image.LANCZOS)
        if src_png:
            im.save(os.path.join(TEX_SRC, f'{name}_{kind}.png'))
        p = os.path.join(TEX_OUT, f'{name}_{kind}.webp')
        im.save(p, 'WEBP', quality=quality if kind != 'normal' else max(quality, 90), method=6)
        out[kind] = os.path.getsize(p)
    if height is not None:
        h = norm01(height)
        Image.fromarray((h * 65535).astype(np.uint16)).save(os.path.join(TEX_SRC, f'{name}_height.png'))
    return out


def preview_tile(name, color, reps=2, size=512):
    """a 2x2 repeat of the colour map, to look for seams and repetition"""
    from PIL import Image
    a8 = (np.clip(color[..., :3], 0, 1) * 255).astype(np.uint8)
    t = np.tile(a8, (reps, reps, 1))
    im = Image.fromarray(t).resize((size, size), Image.LANCZOS)
    return im
