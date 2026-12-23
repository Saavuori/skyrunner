# Creatures, step 6: the skin. Bakes one animal's part of an atlas from its sculpture and its definition's paint().
#   python art/scripts/creature_skin.py <id>       -> <id>_col.png, <id>_nrm.png, <id>_orm.png in the build folder
# Every texel knows its place on the animal, so scales, folds and colours are worked out in 3D: no seams, and the fold at a
# knee sits at the knee. The normal map is the sculpture's own normal plus the slopes of the painted height.
import sys, os, importlib, time
import numpy as np, cv2
from scipy.spatial import cKDTree
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_core import Field, P, noise, fbm, ridged, smooth, normalize, lerp
from creature_paths import BUILD


def hexc(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float) / 255


def mix(a, b, t): return a + (b - a) * np.clip(t, 0, 1)[..., None]


class Tex:
    """The texels in use: p position, n normal, f / z / x, chart and material names, and tools to draw on them."""
    def __init__(self, D, h, w, idx, p, n, tri, z, t):
        self.D, self.h, self.w, self.idx, self.p, self.n, self.tri, self.t = D, h, w, idx, p, n, tri, t
        self.x, self.f, self.z = p[:, 0], -p[:, 1], p[:, 2]; self.chart = z['names'][z['chart']][tri].astype(str); self.mat = z['mat'][tri].astype(str)
        self.skin = self.mat == 'skin'; self.rng = np.random.default_rng(5)
        ax = next(q for q in D.PARTS if q.name == 'axis'); l = ax.local(p); self.s = l[:, 0]; self.v = l[:, 2] / np.where(l[:, 2] > 0, l[:, 5], l[:, 6]); self.u = np.abs(l[:, 1]) / l[:, 4]
        self.dorsal = np.clip(self.v / np.sqrt(self.v ** 2 + self.u ** 2 + 1e-6), -1, 1)     # 1 along the back, 0 at the side, -1 along the belly
        self.axis = ax; self.cap = np.sqrt(self.v ** 2 + self.u ** 2)                        # 1 on the trunk's own surface, more on the limbs

    def at(self, x, f, z): return self.axis.at(P(x, f, z))

    def soft(self, mask, r=.09):
        """A mask made from the charts, blurred over the surface (r x the animal's size), so that no chart's edge shows."""
        rng = np.random.default_rng(9); i = rng.choice(len(self.p), min(14000, len(self.p)), False); S = self.p[i]; v = np.asarray(mask, float)[i]; tr = cKDTree(S); R = r * self.D.SIZE
        nb = tr.query_ball_point(S, R, workers=4); v = np.array([v[q].mean() for q in nb]); d, j = tr.query(self.p, k=5, workers=4); w = 1 / (d + .01 * R); return (v[j] * w).sum(1) / w.sum(1)

    def mouth(self):
        """1 inside the mouth (the palate under the skull, the top of the jaw), worked out from the shape, not the charts."""
        out = np.zeros(len(self.p)); hd = np.isin(self.chart, ['head', 'palate', 'jaw', 'tongue'])
        for nm, sg, ch in (('skull', -1, ('head', 'palate')), ('jaw', 1, ('jaw', 'tongue'))):
            q = next((q for q in self.D.PARTS if q.name == nm), None); k = np.flatnonzero(hd & np.isin(self.chart, ch) & (self.n[:, 2] * sg > .05))
            if q is None or not len(k): continue
            l = q.local(self.p[k]); v = np.where(l[:, 2] > 0, l[:, 2] / l[:, 5], l[:, 2] / l[:, 6]) * sg; u = np.abs(l[:, 1]) / l[:, 4]; j0 = q.at(P(*self.D.MOUTH_BACK)) if hasattr(self.D, 'MOUTH_BACK') else 0
            out[k] = smooth(.50, .66, v) * (1 - smooth(.80, .94, u)) * smooth(-.01, .03, (l[:, 0] - j0) / q.L) * (1 - smooth(-.03, .03, (l[:, 0] - q.at(P(*self.D.MOUTH_FRONT))) / q.L) if hasattr(self.D, 'MOUTH_FRONT') else 1)
        return out

    def near(self, x, f, z, r):
        """1 at a point, 0 at distance r."""
        return 1 - smooth(0, 1, np.linalg.norm(self.p - P(x, f, z), axis=1) / r)

    def noise(self, scale, oct=3, ch=0, stretch=(1, 1, 1), o=0): return fbm(self.p * np.array(stretch) / scale + 31 + o, oct, .5, ch)

    def scales(self, size, seedn=0):
        """Polygonal scales, `size` metres across (an array: it may vary). Returns (dome 0..1, random per scale, edge distance / size)."""
        size = np.broadcast_to(np.asarray(size, float), (len(self.p),)); lo = size.min(); rng = np.random.default_rng(100 + seedn)
        lev = np.log(size / lo) / np.log(1.35) + (rng.random(len(size)) - .5) * .0; lev = np.round(lev + (self.noise(size.mean() * 6, 2, 1) - .5) * 1.2).clip(0).astype(int)
        seeds = []; pick = rng.permutation(len(self.p))
        for L in np.unique(lev):
            i = pick[lev[pick] == L]; g = lo * 1.35 ** L; k = np.floor(self.p[i] / g + rng.random(3)).astype(np.int64); key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791)
            _, j = np.unique(key, return_index=True); seeds.append(self.p[i[j]])
        S = np.concatenate(seeds); tr = cKDTree(S)
        # seeds that ended up too close to a neighbour are dropped, so no scale is a sliver
        d, j = tr.query(S, k=2, workers=4); drop = (d[:, 1] < .5 * lo) & (np.arange(len(S)) > j[:, 1]); S = S[~drop]; tr = cKDTree(S)
        d, i = tr.query(self.p, k=2, workers=4); e = (d[:, 1] - d[:, 0]) / size; r = rng.random(len(S))[i[:, 0]]
        return smooth(0, .42, e), r, e

    def beads(self, size, seedn=0, turns=4):
        """Small round scales, evenly spread (a lizard's): as scales(), but the seeds settle into even places first, and each
        scale is a dome round its own middle, with a little left between them."""
        size = np.broadcast_to(np.asarray(size, float), (len(self.p),)); rng = np.random.default_rng(500 + seedn); lev = np.round(np.log(size / size.min()) / np.log(1.12)).astype(int); seeds = []; pick = rng.permutation(len(self.p))
        for L in np.unique(lev):
            i = pick[lev[pick] == L]; g = size.min() * 1.12 ** L * 1.02; k = np.floor(self.p[i] / g + rng.random(3)).astype(np.int64); key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791); _, j = np.unique(key, return_index=True); seeds.append(i[j])
        S = np.concatenate(seeds); own = size[S]; S = self.p[S]; d, j = cKDTree(S).query(S, k=2, workers=4); keep = ~((d[:, 1] < .62 * own) & (np.arange(len(S)) > j[:, 1])); S, own = S[keep], own[keep]
        q = self.p[pick[:min(len(pick), 40 * len(S))]]
        for _ in range(turns):
            _, i = cKDTree(S).query(q, workers=4); n = np.bincount(i, minlength=len(S)); c = np.stack([np.bincount(i, q[:, a], len(S)) for a in range(3)], 1); S = np.where(n[:, None] > 3, c / np.maximum(n, 1)[:, None], S)
        tr = cKDTree(S); nb, _ = tr.query(S, k=6, workers=4); R = .54 * nb[:, 1:].mean(1); d, i = tr.query(self.p, k=2, workers=4); r = rng.random(len(S))[i[:, 0]]; round_ = np.clip(1 - d[:, 0] / R[i[:, 0]], 0, 1); flat = np.clip((d[:, 1] - d[:, 0]) / (2 * R[i[:, 0]]), 0, 1)
        e = .62 * round_ + .38 * flat; return smooth(-.12, .34, e), r, e

    def studs(self, spacing, radius, mask, seedn=0):
        """Scattered larger scales: (dome 0..1, random)."""
        rng = np.random.default_rng(300 + seedn); i = rng.permutation(len(self.p)); i = i[mask[i] > rng.random(len(i))]
        k = np.floor(self.p[i] / spacing).astype(np.int64); key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791); _, j = np.unique(key, return_index=True)
        S = self.p[i[j]]
        if not len(S): return np.zeros(len(self.p)), np.zeros(len(self.p))
        rr = rng.random(len(S)); d, q = cKDTree(S).query(self.p, workers=4); R = radius * (.6 + .7 * rr[q]); t = np.clip(1 - (d / R) ** 2, 0, 1); return np.sqrt(t), rr[q]

    def plumes(self, length, width, flow, seedn=0):
        """Overlapping body feathers lying along `flow` (a direction per texel). length and width in metres (one number each).
        Returns (how far along the feather 0..1, across -1..1, random per feather, height 0..1)."""
        n = self.n; fl = normalize(flow - n * (flow * n).sum(1, keepdims=True)); rng = np.random.default_rng(700 + seedn); i = rng.permutation(len(self.p)); g = width * .62
        k = np.floor(self.p[i] / g + rng.random(3)).astype(np.int64); key = (k[:, 0] * 73856093) ^ (k[:, 1] * 19349663) ^ (k[:, 2] * 83492791); _, j = np.unique(key, return_index=True); q = i[j]; S, SF, SN = self.p[q], fl[q], n[q]; tr = cKDTree(S)
        best = np.full(len(self.p), -1.0); A = np.zeros(len(self.p)); B = np.zeros(len(self.p)); I = np.zeros(len(self.p), int); c = self.p - fl * length * .45; _, nb = tr.query(c, k=14, workers=4)
        for m in range(14):
            s = nb[:, m]; d = self.p - S[s]; a = (d * SF[s]).sum(1) / length; b = (d * np.cross(SN[s], SF[s])).sum(1) / (width * .5); prof = np.sqrt(np.clip(1 - np.clip((a - .55) / .45, 0, 1) ** 2, 0, 1)) * np.clip(.55 + a, 0, 1); ok = (a > 0) & (a < 1) & (np.abs(b) < prof) & ((SN[s] * n).sum(1) > .3) & (a > best)
            best[ok] = a[ok]; A[ok] = a[ok]; B[ok] = (b / np.maximum(prof, .05))[ok]; I[ok] = s[ok]
        r = rng.random(len(S))[I]; return A, B, r, np.where(best > 0, .45 + .55 * A - .35 * B ** 2, 0)

    def folds(self, along, spacing, length=5.0, sharp=2.5, ch=0, o=0.0):
        """Creases across `along` (metres), `spacing` apart, `length` spacings long: 0 between them, 1 in the crease."""
        q = np.stack([along / spacing, self.p[:, 0] / spacing / length + 3, (self.p[:, 2] + self.p[:, 1]) / spacing / length], 1)
        q[:, 0] += .9 * noise(self.p / (spacing * length) + 9, ch); r = 1 - np.abs(2 * noise(q + 17 + o, ch) - 1); return np.clip(r, 0, 1) ** sharp


def raster(uv, w, h):
    """(tri id, bary) images for uv triangles (v up)."""
    tid = np.full((h, w), -1, np.int32); bar = np.zeros((h, w, 3), np.float32); X = uv * [w, h]; X[..., 1] = h - X[..., 1]
    for grow in (1.2, 0.0):         # first a little beyond each edge, then the true coverage on top
        for i, t in enumerate(X):
            lo = np.floor(t.min(0) - grow).astype(int); hi = np.ceil(t.max(0) + grow).astype(int) + 1; x0, y0 = max(lo[0], 0), max(lo[1], 0); x1, y1 = min(hi[0], w), min(hi[1], h)
            if x1 <= x0 or y1 <= y0: continue
            gx, gy = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); a, b, c = t; den = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
            if abs(den) < 1e-9: continue
            v = ((gx - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (gy - a[1])) / den; q = ((b[0] - a[0]) * (gy - a[1]) - (gx - a[0]) * (b[1] - a[1])) / den; u = 1 - v - q
            tol = -1e-6 if not grow else -grow * max(np.linalg.norm(b - a), np.linalg.norm(c - a), np.linalg.norm(c - b)) / abs(den)
            m = (u >= tol) & (v >= tol) & (q >= tol)
            if grow: m &= tid[y0:y1, x0:x1] < 0
            tid[y0:y1, x0:x1][m] = i; bar[y0:y1, x0:x1][m] = np.stack([u, v, q], -1)[m]
    return tid, bar


def tangents(V, N, F, uv):
    """Per corner tangent frames in the way of MikkTSpace: averaged where position, normal and uv meet."""
    e1, e2 = V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]; d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    sg = np.where(det < 0, -1.0, 1.0); T = normalize((e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * sg[:, None])
    key = np.concatenate([F.reshape(-1, 1), np.round(uv.reshape(-1, 2) * 1e5).astype(np.int64), np.repeat(sg, 3)[:, None].astype(np.int64)], 1); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    ang = np.zeros((len(F), 3))
    for k in range(3):
        a, b = normalize(V[F[:, (k + 1) % 3]] - V[F[:, k]]), normalize(V[F[:, (k + 2) % 3]] - V[F[:, k]]); ang[:, k] = np.arccos(np.clip((a * b).sum(1), -1, 1))
    n = N[F].reshape(-1, 3); t = np.repeat(T, 3, 0); t = normalize(t - n * (t * n).sum(1, keepdims=True)); acc = np.zeros((inv.max() + 1, 3)); np.add.at(acc, inv, t * ang.reshape(-1, 1))
    t = acc[inv]; t = normalize(t - n * (t * n).sum(1, keepdims=True)); return t.reshape(-1, 3, 3), np.repeat(sg, 3).reshape(-1, 3)


def bleed(img, mask, px=16):
    """Spread the edge texels outwards so filtering and the mip levels never see the empty part."""
    i = ndimage.distance_transform_edt(~mask, return_distances=False, return_indices=True); return img[tuple(i)]


def bake(id_):
    t0 = time.time(); D = importlib.import_module('creature_def_' + id_); z = dict(np.load(os.path.join(BUILD, f'{id_}_half0.npz'), allow_pickle=True)); uv = np.load(os.path.join(BUILD, id_ + '_uv.npz'))['uv']; w, h = D.REGION
    V, F, N = z['v'].astype(float), z['f'], z['n'].astype(float); tid, bar = raster(uv, w, h); idx = np.flatnonzero(tid.ravel() >= 0); tr = tid.ravel()[idx]; b = bar.reshape(-1, 3)[idx][..., None]
    p = (V[F[tr]] * b).sum(1); n = normalize((N[F[tr]] * b).sum(1)); Tc, sg = tangents(V, N, F, uv); t = (Tc[tr] * b).sum(1); t = normalize(t - n * (t * n).sum(1, keepdims=True)); s = sg[tr, 0]; bt = np.cross(n, t) * s[:, None]
    print(id_, f'{len(idx) / w / h:.2f} of the texels used', f'{time.time() - t0:.0f} s')
    # the sculpture's normal and its shade, at half size (it is smooth), hard parts keep their own
    fld = Field(D.PARTS); skin = z['mat'][tr] == 'skin'; yy, xx = np.divmod(idx, w); half = skin & (yy % 2 == 0) & (xx % 2 == 0); e = D.VOXEL * .35
    q = p[half].astype('f4'); d = fld(q); g = fld.grad(q, e); q = q - g * (np.clip(d, -.05 * D.SIZE, .05 * D.SIZE) / np.maximum((g * g).sum(1), .1))[:, None]; g = normalize(fld.grad(q, e)); g[(g * n[half]).sum(1) < .2] = n[half][(g * n[half]).sum(1) < .2]
    ao = fld.ao(q, g, np.array([.02, .05, .11, .22]) * D.SIZE / 5 * 1.6)
    # as a difference in tangent space, so it can be blown up to full size
    loc = np.stack([(g * t[half]).sum(1), (g * bt[half]).sum(1), (g * n[half]).sum(1), ao], 1); H = np.zeros((h // 2, w // 2, 4), 'f4'); H[..., 2] = 1; H[..., 3] = 1; M = np.zeros((h // 2, w // 2), bool)
    H[yy[half] // 2, xx[half] // 2] = loc; M[yy[half] // 2, xx[half] // 2] = True; H = bleed(H, M); H = cv2.GaussianBlur(H, (0, 0), .8); H = cv2.warpAffine(H, np.array([[2, 0, .0], [0, 2, .0]]), (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    base = H.reshape(-1, 4)[idx]; base[~skin] = [0, 0, 1, 1]
    print(id_, f'sculpture sampled, {time.time() - t0:.0f} s')
    zt = z['t'] if z['t'].ndim > 1 else np.stack([z['t'], z['t'] * 0], 1); tt = (zt[F[tr]] * b).sum(1); X = Tex(D, h, w, idx, p, normalize(n), tr, z, tt[:, 0]); X.t2 = tt[:, 1]; X.ao = base[:, 3]; col, hgt, rough = D.paint(X)
    print(id_, f'painted, {time.time() - t0:.0f} s')
    # slopes of the painted height, per texel, turned into metres by each texel's own size on the animal
    im = np.zeros((h, w), 'f4'); im.ravel()[idx] = hgt; use = tid >= 0; im = bleed(im, use); same = lambda a, sh: np.roll(tid, sh, a) >= 0
    P3 = np.zeros((h, w, 3), 'f8'); P3.reshape(-1, 3)[idx] = p; ch = np.full((h, w), -1); ch.ravel()[idx] = z['chart'][tr]
    def slope(ax):
        a, b_ = np.roll(im, -1, ax), np.roll(im, 1, ax); l = np.linalg.norm(np.roll(P3, -1, ax) - np.roll(P3, 1, ax), axis=-1); ok = (np.roll(ch, -1, ax) == ch) & (np.roll(ch, 1, ax) == ch) & (ch >= 0)
        med = np.median(l[ok]); l = np.where(ok, np.clip(l, med * .3, med * 4), med); return np.where(ok, (a - b_) / l, 0).ravel()[idx]
    sx, sy = slope(1), -slope(0)          # v runs up, rows run down
    nt = base[:, :3] / np.maximum(base[:, 2:3], .25); nt = normalize(np.stack([nt[:, 0] - sx, nt[:, 1] - sy, np.ones(len(idx))], 1))
    def put(v, c):
        o = np.zeros((h, w, c), 'f4'); o.reshape(-1, c)[idx] = v; return bleed(o, use)
    cav = np.clip(base[:, 3], 0, 1); out = {'col': put(np.clip(col * (.55 + .45 * cav[:, None]), 0, 1), 3), 'nrm': put(nt * .5 + .5, 3), 'orm': put(np.stack([cav, np.clip(rough, .05, 1), np.zeros(len(idx))], 1), 3)}
    if (nt[:, 2] < .2).mean() > .02: print('steep normals', (nt[:, 2] < .2).mean())
    for k, v in out.items(): cv2.imwrite(os.path.join(BUILD, f'{id_}_{k}.png'), (np.clip(v, 0, 1) * 255 + .5).astype(np.uint8)[..., ::-1])
    print(id_, f'baked, {time.time() - t0:.0f} s')


def eye(X, k, iris, pupil='slit'):
    """An eye looking out sideways: returns colour for texels k. The pupil faces +x."""
    m = X.mat == 'eye'; c = np.zeros((m.sum(), 3)); p = X.p[m]; ce = (p.min(0) + p.max(0)) / 2; ce[0] = P(*X.D.EYE['c'])[0]; d = normalize(p - ce); look = normalize(np.array(getattr(X.D, 'LOOK', (1, -.25, 0.05)), float)); up = np.array([0, 0, 1.0]); sd = normalize(np.cross(up, look)); vv = np.cross(look, sd)
    a, b_, r = d @ sd, d @ vv, np.degrees(np.arccos(np.clip(d @ look, -1, 1))); iris = hexc(iris); q = np.arctan2(b_, a); st = .75 + .25 * noise(np.stack([q * 9, r / 9, q * 0], 1) + 5)
    c[:] = hexc('1a1512'); k_ = r < 46; c[k_] = (iris * st[:, None] * (.6 + .4 * smooth(46, 30, r))[:, None])[k_] if False else (iris[None] * st[:, None] * (.55 + .45 * (1 - smooth(28, 46, r)))[:, None])[k_]
    pu = (np.abs(a) < .10) & (np.abs(b_) < .52) if pupil == 'slit' else r < 19 if pupil == 'round' else (np.abs(b_) < .11) & (np.abs(a) < .42); c[pu & (d @ look > 0)] = .015
    return m, c


if __name__ == '__main__':
    for i in sys.argv[1:]: bake(i)
