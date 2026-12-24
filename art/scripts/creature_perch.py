# Creatures: what the iguanas lie on. A heap of dark sea rocks and a drift log, exported in the animals' own format (one bone
# that never moves), so the games draw them with the animals' code, and with the height of their top surface as a grid
# (top: centimetres, glTF frame), so an animal's feet and belly lie on exactly what is drawn.
#   python art/scripts/creature_perch.py searock|driftlog     -> <id>_model.npz and its pictures in the build folder
#   then creature_atlas.py <id> <id>, creature_glb.py <id>, creature_index.py
import os, sys, json, importlib
import numpy as np, cv2
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_core import fbm, normalize, smooth
from creature_paths import BUILD


# ---------- pictures that repeat ----------
def tile(n, cells, seed, oct=4, gain=.5):
    """Smooth noise 0..1 on an n x n picture that repeats. cells: (across, down) of the first octave."""
    rng = np.random.default_rng(seed); out = np.zeros((n, n)); a, s = 1.0, 0
    for o in range(oct):
        cx, cy = cells[0] * 2 ** o, cells[1] * 2 ** o
        if max(cx, cy) > n // 2: break
        g = rng.random((cy, cx)); g = np.pad(g, 3, mode='wrap'); x = (np.arange(n) + .5) / n * cx + 2.5; y = (np.arange(n) + .5) / n * cy + 2.5; mx, my = np.meshgrid(x.astype('f4'), y.astype('f4')); out += a * cv2.remap(g.astype('f4'), mx, my, cv2.INTER_CUBIC); s += a; a *= gain
    return np.clip(out / s, 0, 1)


def cells(n, count, seed, bend=None):
    """Distance to the nearest and next nearest of `count` points, on a picture that repeats (in picture widths).
    bend: (across, down), how far each place is moved first, so that the lines between the points are not straight."""
    from scipy.spatial import cKDTree
    rng = np.random.default_rng(seed); p = rng.random((count, 2)); q = (np.arange(n) + .5) / n; X = np.stack(np.meshgrid(q, q), -1); X = (X if bend is None else (X + np.stack(bend, -1)) % 1).reshape(-1, 2); d, i = cKDTree(p, boxsize=1).query(X, k=2, workers=4); return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), rng.random(count)[i[:, 0]].reshape(n, n)


def write(id_, col, h, rough, ao, metres, n):
    """h in metres; the picture spans `metres` (across, down)."""
    sx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * metres[0] / n); sy = -(np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * metres[1] / n); N = normalize(np.stack([-sx, -sy, np.ones_like(h)], -1))
    for k, v in (('col', np.clip(col * (.6 + .4 * ao[..., None]), 0, 1)), ('nrm', N * .5 + .5), ('orm', np.stack([ao, rough, ao * 0], -1))): cv2.imwrite(os.path.join(BUILD, f'{id_}_{k}.png'), (np.clip(v, 0, 1) * 255 + .5).astype('u1')[..., ::-1])


def rockpicture(id_, n=1024):
    """The scanned cliff rock of the surface library (its cracks run every way), darkened to rock the sea has worn and the sun dried."""
    from creature_paths import ROOT
    g = lambda k: cv2.imread(os.path.join(ROOT, 'assets', 'env', 'surfaces', f'cliff_rock_{k}.webp')).astype('f4') / 255
    a = cv2.resize(g('a'), (n, n))[..., ::-1]; q = g('n')[..., 1]; N = np.stack([q[:len(q) // 2], q[len(q) // 2:]], -1) * 2 - 1; N = np.dstack([N, np.sqrt(np.clip(1 - (N ** 2).sum(-1), .05, 1))]); m = cv2.resize(g('m')[..., 1], (n, 2 * n)); rough, ao = m[:n], m[n:]
    g1 = a.mean(2, keepdims=True); col = g1 + .45 * (a - g1); col = np.clip(.25 * (col / g1.mean()) ** 1.35, 0, 1)
    for k, v in (('col', col), ('nrm', cv2.resize(N, (n, n)) * .5 + .5), ('orm', np.stack([ao, rough, ao * 0], -1))): cv2.imwrite(os.path.join(BUILD, f'{id_}_{k}.png'), (np.clip(v, 0, 1) * 255 + .5).astype('u1')[..., ::-1])


def logpicture(id_, n=1024, m=(1.9, 1.9)):
    # the grain runs down the picture: long fibres, checks that open along it, silver over brown
    from creature_skin import hexc, mix
    g = tile(n, (64, 3), 1, 4, .6); g2 = tile(n, (150, 5), 2, 2, .6); w = tile(n, (5, 2), 3, 4); k = np.abs(tile(n, (22, 2), 4, 4, .55) - .5) * 2; check = smooth(.42, .62, tile(n, (7, 3), 15, 3)) * (1 - smooth(.0, .06, k + .05 * (w - .3))); kn1, _, _ = cells(n, 5, 9); knot = 1 - smooth(.010, .030, kn1)
    h = .006 * g + .002 * g2 + .008 * w - .012 * check - .006 * knot; ao = np.clip(1 - .45 * check - .5 * knot, .2, 1); col = mix(hexc('756b5e') * np.ones((n, n, 3)), hexc('9a9082'), smooth(.35, .7, g)); col = mix(col, hexc('6d5f50'), .65 * smooth(.50, .72, w)); col = mix(col, hexc('4a3f33'), .6 * check); col = mix(col, hexc('4a3d30'), .6 * knot) * (.88 + .24 * g2)[..., None]; write(id_, col, h, .78 + .1 * g, ao, m, n)


# ---------- shapes ----------
def boulder(c, r, yaw, tilt, seed, flat=.62):
    """A function: unit directions -> points of a boulder worn round, cut by a few flat faces, its top broad and gently tilted."""
    rng = np.random.default_rng(seed); r = np.array(r, float); cy, sy = np.cos(np.radians(yaw)), np.sin(np.radians(yaw)); Rz = np.array([[cy, -sy, 0], [sy, cy, 0], [0, 0, 1]]); pl = normalize(rng.normal(size=(7, 3)) * [1, 1, .5]); off = .80 + .16 * rng.random(7); top = normalize(np.array([*tilt, 1.0]))
    def f(d):
        q = np.full(len(d), 1.0); hard = 9.0; inv = np.ones(len(d))       # a smooth least of the round and the faces
        for n_, o in list(zip(pl, off)) + [(top, flat)]: inv += (np.clip(d @ n_, 0, None) / o) ** hard
        q = inv ** (-1 / hard); p = d * q[:, None]; p = p * (1 + .13 * (fbm(p * 1.6 + seed * 7.1, 3) - .5) + .035 * (fbm(p * 6 + seed * 3.3, 3) - .5))[:, None]; return (p * r) @ Rz.T + c
    f.r = r; return f


ROCK_M = 2.4                                                              # how much rock the picture shows across
NET_N = 16
def net(f):
    """A boulder unfolded as a paper box: the top spreads out, each side runs on down from its edge, and only the four upright
    corners between the sides are cut. Then relaxed until lengths on the picture are those on the rock (as rigid as possible),
    so that nothing is stretched. Returns, for each cube face, its lattice's picture coordinates in metres."""
    from scipy import sparse; from scipy.sparse.linalg import splu
    n = NET_N; d, F, _ = lattice(n); P = f(d); k = (n + 1) ** 2; q = d.copy(); U = np.zeros((len(d), 2)); ij = lambda i, j: i * (n + 1) + j
    same = np.arange(len(d)); edge = {tuple(np.round(d[4 * k + i], 6)): 4 * k + i for i in range(k)}                    # (the sides' upper edges are the top's edges)
    for i in range(4 * k): c = tuple(np.round(d[i], 6)); same[i] = edge[c] if c in edge else edge.setdefault((i // k, c), i)   # (and the points a side's foot draws together)
    for j, (ax, sg) in enumerate(FACES):                                  # to begin with: the flat box
        v = d[j * k:(j + 1) * k]; h = v / np.abs(v).max(1, keepdims=True); u = h[:, :2].copy()
        if ax < 2: u[:, ax] = sg * (2 - np.clip(h[:, 2], -1, 1))
        U[j * k:(j + 1) * k] = u * f.r[:2]
    T = same[F]; use, T = np.unique(T, return_inverse=True); T = T.reshape(-1, 3); p, u = P[use], U[use]; t = p[T]; A = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1); T, t = T[A > 1e-9], t[A > 1e-9]
    e1 = t[:, 1] - t[:, 0]; e2 = t[:, 2] - t[:, 0]; nn = normalize(np.cross(e1, e2)); x = normalize(e1); y = np.cross(nn, x); X = np.stack([np.zeros((len(T), 2)), np.stack([(e1 * x).sum(1), (e1 * y).sum(1)], 1), np.stack([(e2 * x).sum(1), (e2 * y).sum(1)], 1)], 1)
    C = np.stack([1 / np.tan(np.clip(np.arccos(np.clip((normalize(t[:, (i + 1) % 3] - t[:, i]) * normalize(t[:, (i + 2) % 3] - t[:, i])).sum(1), -1, 1)), .1, 3.0)) for i in range(3)], 1); C = np.maximum(C, .05)
    I, J, W = [], [], []
    for i in range(3): a, b, c = T[:, (i + 1) % 3], T[:, (i + 2) % 3], C[:, i]; I += [a, b, a, b]; J += [b, a, a, b]; W += [-c, -c, c, c]
    L = sparse.csc_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (len(p), len(p))) + sparse.eye(len(p), format='csc') * 1e-6; solve = splu(L.tocsc()).solve
    for _ in range(200):
        S = sum(C[:, i, None, None] * np.einsum('ni,nj->nij', u[T[:, (i + 1) % 3]] - u[T[:, (i + 2) % 3]], X[:, (i + 1) % 3] - X[:, (i + 2) % 3]) for i in range(3)); a, _, c = np.linalg.svd(S); a[:, :, 1] *= np.sign(np.linalg.det(a @ c))[:, None]; R = a @ c; B = 1e-6 * u
        for i in range(3): q = C[:, i, None] * np.einsum('nij,nj->ni', R, X[:, (i + 1) % 3] - X[:, (i + 2) % 3]); np.add.at(B, T[:, (i + 1) % 3], q); np.add.at(B, T[:, (i + 2) % 3], -q)
        u = solve(B)
    full = np.zeros((len(d), 2)); full[use] = u; return full[same].reshape(5, n + 1, n + 1, 2)


FACES = ((0, 1), (0, -1), (1, 1), (1, -1), (2, 1))
def lattice(n, faces=FACES):
    """A cube's faces (no underside), n x n each, as directions; picture coordinates come later, from the place."""
    V, F, G = [], [], []; t = np.tan(np.linspace(-1, 1, n + 1) * np.pi / 4)
    for ax, sg in faces:
        a, b = np.meshgrid(t, t, indexing='ij'); d = np.zeros((n + 1, n + 1, 3)); o = [i for i in range(3) if i != ax]; d[..., ax] = sg; d[..., o[0]] = a; d[..., o[1]] = b
        if ax < 2: d[..., 2] = np.maximum(d[..., 2], -.75)
        k0 = sum(len(v) for v in V); V.append(normalize(d.reshape(-1, 3))); ij = lambda i, j: k0 + i * (n + 1) + j; flip = (sg > 0) != (ax == 1)
        for i in range(n):
            for j in range(n):
                q = (ij(i, j), ij(i + 1, j), ij(i + 1, j + 1), ij(i, j + 1)); q = q if flip else q[::-1]; F += [(q[0], q[1], q[2]), (q[0], q[2], q[3])]; G += [ax, ax]
    return np.concatenate(V), np.array(F), np.array(G)


def rocks(l, S):
    """All boulders at level l: {v, n, f, uv}."""
    V, N, F, U = [], [], [], []; k = 0
    for i, (f, big) in enumerate(S):
        n = [7, 4, 2, 1][l] + (1 if big and l < 3 else 0)
        d, fc, _ = lattice(n); v = f(d); e = .02; t1 = normalize(np.cross(d, np.where(np.abs(d[:, 2:3]) < .9, [[0, 0, 1.0]], [[1.0, 0, 0]]))); t2 = np.cross(d, t1); nn = normalize(np.cross(f(normalize(d + e * t1)) - f(normalize(d - e * t1)), f(normalize(d + e * t2)) - f(normalize(d - e * t2)))); nn *= np.sign((nn * (v - v.mean(0))).sum(1, keepdims=True) + 1e-9)
        if not hasattr(f, 'net'): f.net = net(f)
        g = np.linspace(0, NET_N, n + 1); g = np.linspace(0, NET_N, n + 1); a, b = [q.ravel() for q in np.meshgrid(g, g, indexing='ij')]
        U.append(np.concatenate([np.stack([ndimage.map_coordinates(f.net[j, ..., q], [a, b], order=1) for q in (0, 1)], 1) for j in range(5)])[fc] / ROCK_M + [i * .37, i * .61])
        V.append(v); N.append(nn); F.append(fc + k); k += len(v)
    return np.concatenate(V), np.concatenate(N), np.concatenate(F), np.concatenate(U)


def log(l, D):
    """The trunk along y (its foot at the back), with a broken end, a splayed foot and stubs of branches."""
    ns, na = [26, 14, 7, 3][l], [16, 10, 6, 4][l]; V, N, F, U = [], [], [], []
    def tube(C, R, ns, na, uv0, squash=1.0, cap=True):
        k0 = sum(len(v) for v in V); s = np.linspace(0, 1, ns + 1); e = 1e-3
        def pt(s, a):
            c = np.stack([np.interp(s, np.linspace(0, 1, len(C)), C[:, i]) for i in range(3)], -1); ds = .02; T = normalize(np.stack([np.interp(np.clip(s + ds, 0, 1), np.linspace(0, 1, len(C)), C[:, i]) - np.interp(np.clip(s - ds, 0, 1), np.linspace(0, 1, len(C)), C[:, i]) for i in range(3)], -1)); S = normalize(np.cross(T, [0, 0, 1.0])); W = np.cross(S, T); r = np.interp(s, np.linspace(0, 1, len(R)), R)
            r = r * (1 + .16 * (fbm(np.stack([np.cos(a) * 1.2, np.sin(a) * 1.2, s * 5], -1) + 3 + uv0, 3) - .5)); ca, sa = np.cos(a), np.sin(a); up = np.where(sa > 0, squash, 1.0); return c + S * (r * ca)[:, None] + W * (r * np.sign(sa) * np.abs(sa) ** (.8 if squash < 1 else 1) * up)[:, None]
        g, a = np.meshgrid(s, np.arange(na + 1) / na * 2 * np.pi, indexing='ij'); g, a = g.ravel(), a.ravel(); v = pt(g, a); dv = pt(g, a + .05) - pt(g, a - .05); du = pt(np.clip(g + .01, 0, 1), a) - pt(np.clip(g - .01, 0, 1), a); n_ = normalize(np.cross(dv, du)); mid = np.stack([np.interp(g, np.linspace(0, 1, len(C)), C[:, i]) for i in range(3)], -1); n_ *= np.sign((n_ * (v - mid)).sum(1, keepdims=True) + 1e-12); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum()
        fc, uv = [], []; I = lambda i, j: i * (na + 1) + j; tu = max(1, round(2 * np.pi * np.mean(R) / 1.9)) if np.mean(R) > .15 else .35
        for i in range(ns):
            for j in range(na):
                q = [I(i, j), I(i, j + 1), I(i + 1, j + 1), I(i + 1, j)]; w = [(j / na * tu, s[i] * L / 1.9 + uv0), ((j + 1) / na * tu, s[i] * L / 1.9 + uv0), ((j + 1) / na * tu, s[i + 1] * L / 1.9 + uv0), (j / na * tu, s[i + 1] * L / 1.9 + uv0)]
                for t in ((0, 1, 2), (0, 2, 3)): fc.append([q[x] for x in t]); uv.append([w[x] for x in t])
        v, n_ = list(v), list(n_)
        if cap:
            for i, sg in ((0, -1), (ns, 1)):
                c = np.mean([v[I(i, j)] for j in range(na)], 0); T = normalize(C[-1] - C[-2]) if sg > 0 else normalize(C[0] - C[1]); b0 = len(v); ring = [v[I(i, j)] for j in range(na + 1)]; v += ring + [c - T * .05]; n_ += [T] * (na + 2)
                for j in range(na): t = [b0 + j, b0 + j + 1, b0 + na + 1]; fc.append(t); uv.append([((v[q] - c)[0] / 1.9 + .3, (v[q] - c)[2] / 1.9 + .3) for q in t])
        fc = np.array(fc); v, n_ = np.array(v), np.array(n_); x = np.cross(v[fc[:, 1]] - v[fc[:, 0]], v[fc[:, 2]] - v[fc[:, 0]]); bad = (x * n_[fc].mean(1)).sum(1) < 0; uv = np.array(uv); fc[bad] = fc[bad][:, ::-1]; uv[bad] = uv[bad][:, ::-1]; V.append(v); N.append(n_); F.append(fc + k0); U.append(uv)
    tube(D.TRUNK, D.GIRTH, ns, na, 0, .82)
    for i, (C, R) in enumerate(D.STUBS):
        if l < [4, 4, 2][min(i // 2, 2)]: tube(np.array(C, float), np.array(R, float), [4, 2, 1, 1][l], [8, 6, 4, 3][l], .31 * (i + 1))
    return np.concatenate(V), np.concatenate(N), np.concatenate(F), np.concatenate(U)


def top(points, step=.1):
    """The height of the top surface on a grid, from a dense cloud of its points (Blender's axes): glTF frame, centimetres."""
    x, z, h = points[:, 0], -points[:, 1], points[:, 2]; x0, z0 = np.floor(x.min() / step) * step, np.floor(z.min() / step) * step; nx, nz = int(np.ceil((x.max() - x0) / step)) + 1, int(np.ceil((z.max() - z0) / step)) + 1; fine = step / 2; i, j = np.round((x - x0) / fine).astype(int), np.round((z - z0) / fine).astype(int); g = np.full((nz * 2 + 1, nx * 2 + 1), -9.0); np.maximum.at(g, (j, i), h)
    out = g[0:nz * 2:2, 0:nx * 2:2].copy()        # (the highest within a quarter of a step would lift the edges: the node itself)
    return dict(x0=round(float(x0), 3), z0=round(float(z0), 3), step=step, nx=nx, nz=nz, cm=np.where(out < -8, -999, np.round(out * 100)).astype(int).ravel().tolist())


def make(id_):
    D = importlib.import_module('creature_def_' + id_); out = {}
    for l in range(4):
        v, n, f, uv = D.level(l); out |= {f'v{l}': v.astype('f4'), f'n{l}': n.astype('f4'), f'f{l}': f.astype('i4'), f'uv{l}': uv.astype('f4'), f'j{l}': np.tile([1, 0, 0, 0], (len(v), 1)).astype('i4'), f'w{l}': np.tile([1, 0, 0, 0], (len(v), 1)).astype('f4')}; print(id_, 'LOD', l, len(f), 'triangles', v.min(0).round(2), v.max(0).round(2))
    np.savez(os.path.join(BUILD, id_ + '_model.npz'), names=np.array(['root', 'stone'], object), **out); D.picture()


if __name__ == '__main__':
    for i in sys.argv[1:]: make(i)
