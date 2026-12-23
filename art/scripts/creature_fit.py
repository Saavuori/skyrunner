# Creatures, steps 3 and 5: between Blender's passes.
#   python art/scripts/creature_fit.py fit <id>      LODs back onto the exact surface, texture charts, horns and claws
#   python art/scripts/creature_fit.py model <id>    skin weights, texture coordinates for every LOD, both halves joined
import sys, os, importlib
import numpy as np
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_core import Field, P, normalize, smooth
from creature_paths import BUILD
from creature_fit_joints import joints


def adjacency(F, n):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.unique(np.sort(e, 1), axis=0); return e


def charts(D, V, F):
    """A chart name per face."""
    c = V[F].mean(1); n = normalize(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]))
    best = np.full(len(F), 9.0); out = np.full(len(F), '', object); side = np.zeros(len(F))
    for p in D.PARTS:
        if p.sub or p.group == 'none': continue
        m = np.all((c > p.lo) & (c < p.hi), 1); i = np.flatnonzero(m)
        if not len(i): continue
        l = p.local(c[i]); d = p.dist(c[i], l); k = d < best[i]; j = i[k]
        best[j] = d[k]; out[j] = p.charts(l)[k] if getattr(p, 'sections', None) else p.group
    ex = getattr(D, 'chart_rules', None)
    if ex: out = ex(out, c, n)
    # smooth the borders: a face takes the chart most of its neighbours have
    e = {}
    for i, f in enumerate(F):
        for a, b in ((0, 1), (1, 2), (2, 0)): e.setdefault((min(f[a], f[b]), max(f[a], f[b])), []).append(i)
    nb = [[] for _ in F]
    for v in e.values():
        if len(v) == 2: nb[v[0]].append(v[1]); nb[v[1]].append(v[0])
    for _ in range(6):
        new = out.copy()
        for i, q in enumerate(nb):
            ns = [out[j] for j in q]
            for s in set(ns):
                if s != out[i] and ns.count(s) >= 2: new[i] = s
        out = new
    # stray patches join their biggest neighbour
    for _ in range(3):
        seen = np.full(len(F), -1); comps = []
        for i in range(len(F)):
            if seen[i] >= 0: continue
            st, comp = [i], [i]; seen[i] = len(comps)
            while st:
                for j in nb[st.pop()]:
                    if seen[j] < 0 and out[j] == out[i]: seen[j] = len(comps); st.append(j); comp.append(j)
            comps.append(comp)
        big = {}
        for comp in comps: big[out[comp[0]]] = max(big.get(out[comp[0]], 0), len(comp))
        for comp in comps:
            if len(comp) < max(12, .08 * big[out[comp[0]]]):
                ns = [out[j] for i in comp for j in nb[i] if out[j] != out[i]]
                if ns: out[comp] = max(set(ns), key=ns.count)
    return out


def tri(F):
    return [t for f in F for t in ([tuple(f)] if len(f) == 3 else [(f[0], f[1], f[2]), (f[0], f[2], f[3])])]


def fit(id_, D):
    z = np.load(os.path.join(BUILD, id_ + '_lods.npz')); fld = Field(D.PARTS); high = np.load(os.path.join(BUILD, id_ + '_high.npz'))['v'].astype('f4'); tree = cKDTree(high)
    for lod in range(4):
        V, F = z[f'v{lod}'].astype('f4'), z[f'f{lod}']; mid = V[:, 0] < 1e-4
        V[mid, 0] = 0; e = D.VOXEL
        # (Blender's collapse can throw the corner at the very tip of a tail far out along it, where the field has no direction back)
        off, near = tree.query(V); far = off > (3, 6, 12, 40)[lod] * e; V[far] = high[near[far]]
        if far.any(): print(id_, 'LOD', lod, 'corners brought back from', off[far].round(3))
        V = fld.project(V, e * .3, 5, .06 * (1 + lod) * max(D.VOXEL / .02, .15), fixx=mid)
        if getattr(D, 'LEGS', None) and not D.DATA.get('air') and not D.DATA.get('water'): V[:, 2] = np.maximum(V[:, 2], 0)      # soles are flat on the ground
        N = fld.normals(V, e * (.5, .7, 1.5, 2.5)[lod]); N[mid, 0] = 0; N = normalize(N)
        fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ar = np.linalg.norm(fn, axis=1)
        flipped = (fn * N[F].mean(1)).sum(1) < 0; F = F[ar > 1e-10]; _, u = np.unique(np.sort(F, 1), axis=0, return_index=True); F = F[np.sort(u)]; fn = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); ar = np.linalg.norm(fn, axis=1); print(id_, 'LOD', lod, 'faces turned over by the fit', int(flipped.sum()))
        if lod == 3 and getattr(D, 'FAR', None):      # on a sheet (a frill) a corner can take the other side's normal: then its faces' own
            m = np.zeros_like(N)
            for k in range(3): np.add.at(m, F[:, k], fn[ar > 1e-10])
            m[mid, 0] = 0; m = normalize(m); k = (N * m).sum(1) < .3; N[k] = m[k]
        ch = charts(D, V, F); mat = np.full(len(F), 'skin', object); bone = np.full(len(V), '', object); t = np.zeros(len(V)); part = np.full(len(F), 'skin', object)
        VV, FF, NN, off = [V], [F], [N], len(V); CH, MT, BN, TT = [ch], [mat], [bone], [np.zeros((len(V), 2))]
        hw, hn = [], []
        for nm, mt, bn, v, f, tt, *ws in D.hard(lod):       # ws: {bone: weight per vertex} for a sheet that several bones move
            if ws: hn += [b for b in ws[0] if b not in hn]; hw.append((off, ws[0]))
            f = np.array(tri(f)); v = np.asarray(v, 'f4'); nn = np.zeros_like(v); fc = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
            for k in range(3): np.add.at(nn, f[:, k], fc)
            VV.append(v); FF.append(f + off); NN.append(normalize(nn)); off += len(v)
            # a spike opens along one side: two charts, front and back of it; a small thing is one
            CH.append(np.full(len(f), nm, object) if mt not in ('eye',) else np.where(np.array(v)[f].mean(1)[:, 0] > v[:, 0].mean(), nm + '+', nm + '-').astype(object))
            MT.append(np.full(len(f), mt, object)); BN.append(np.full(len(v), bn, object)); tt = np.asarray(tt, float); TT.append(tt if tt.ndim > 1 else np.stack([tt, tt * 0], 1))
        V, F, N = np.concatenate(VV), np.concatenate(FF), np.concatenate(NN); ch = np.concatenate(CH); names = sorted(set(ch)); ix = {n: i for i, n in enumerate(names)}
        HW = np.zeros((len(V), len(hn)), 'f4')
        for o, w in hw:
            for b, q in w.items(): HW[o:o + len(q), hn.index(b)] = q
        np.savez(os.path.join(BUILD, f'{id_}_half{lod}.npz'), hw=HW, hn=np.array(hn, object), v=V.astype('f4'), f=F.astype('i4'), n=N.astype('f4'), chart=np.array([ix[c] for c in ch]), names=np.array(names, object),
                 mat=np.concatenate(MT), bone=np.concatenate(BN), t=np.concatenate(TT).astype('f4'))
        print(id_, 'LOD', lod, 'triangles', len(F) * 2, 'charts', len(names))


def sheets(z, W, names):
    """Give the shells that several bones move their own weights."""
    if 'hw' in z and len(z['hn']):
        k = z['bone'] == '*'; W[k] = 0
        for i, b in enumerate(z['hn']): W[k, names.index(b)] = z['hw'][k, i]
    return W


def skinweights(D, V, N, F, bone, names, pos, par):
    """Left half's weights: how near each part is, then along the part's own bones, then relaxed over the mesh."""
    n = len(V); W = np.zeros((n, len(names)), 'f4'); ix = {b: i for i, b in enumerate(names)}
    body = bone == ''; Q = V[body]; ds, ws = [], []
    for p in D.PARTS:
        if not p.skin or p.sub: continue
        l = p.local(Q); d = np.maximum(p.dist(Q, l), -.02 * D.SIZE); w = np.zeros((len(Q), len(names)), 'f4'); b = p.boneweights(l, pos, par, getattr(p, 'blend', 1.1))
        for k, bn in enumerate(p.bones): w[:, ix[bn]] += b[:, k]
        ds.append(d / (p.soft or .1)); ws.append(w)
    ds = np.array(ds); ds -= ds.min(0); a = np.exp(-ds * 3.5); a[a < .02] = 0; a /= a.sum(0)
    for k, w in enumerate(ws): W[body] += w * a[k][:, None]
    e = adjacency(F, n); deg = np.bincount(e.ravel(), minlength=n)[:, None].clip(1)
    fix = V[:, 0] < 1e-4
    for _ in range(getattr(D, 'RELAX', 6)):
        S = np.zeros_like(W); np.add.at(S, e[:, 0], W[e[:, 1]]); np.add.at(S, e[:, 1], W[e[:, 0]])
        W = np.where(body[:, None], W * .5 + .5 * S / deg, W)
    for b in set(bone) - {'', '*'}: W[bone == b] = 0; W[bone == b, ix[b]] = 1
    if hasattr(D, 'BREATH'):      # the rib cage's own bone, which only ever swells
        c, r, amt = D.BREATH; q = np.linalg.norm((V - P(*c)) / r, axis=1); m = amt * (1 - smooth(.35, 1.0, q)) * body
        trunk = [ix[b] for b in ('spine1', 'spine2', 'chest', 'hips') if b in ix]; take = W[:, trunk] * m[:, None]
        W[:, trunk] -= take; W[:, ix['breath']] += take.sum(1)
    # on the middle line both sides pull alike
    for b in names:
        if b.endswith('.L'):
            r = ix[b[:-1] + 'R']; k = ix[b]; h = W[fix, k] / 2; W[fix, k] = h; W[fix, r] = h
    return W


def top4(W):
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .015] = 0; return i, w / w.sum(1, keepdims=True)


def model(id_, D):
    pos, par = joints(D); names = list(pos); H = [np.load(os.path.join(BUILD, f'{id_}_half{l}.npz'), allow_pickle=True) for l in range(4)]
    uv0 = np.load(os.path.join(BUILD, id_ + '_uv.npz'))['uv']; out = {'names': np.array(names, object)}
    V0, F0, ch0, nm0 = H[0]['v'], H[0]['f'], H[0]['chart'], list(H[0]['names'])
    W0 = sheets(H[0], skinweights(D, V0, H[0]['n'], F0, H[0]['bone'], names, pos, par), names)
    mirror = np.array([names.index(b[:-1] + 'R') if b.endswith('.L') else names.index(b[:-1] + 'L') if b.endswith('.R') else i for i, b in enumerate(names)])
    skin0 = H[0]['bone'] == ''; tree = cKDTree(np.hstack([V0, H[0]['n'] * .03 * D.SIZE])[skin0]); Ws0 = W0[skin0]
    for lod, z in enumerate(H):
        V, F, N = z['v'], z['f'], z['n']; ch = [z['names'][c] for c in z['chart']]
        if lod == 0: uv, W = uv0, W0
        else:
            W = np.zeros((len(V), len(names)), 'f4'); d, i = tree.query(np.hstack([V, N * .03 * D.SIZE]), k=4); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True)
            W[:] = (Ws0[i] * w[..., None]).sum(1)
            for b in set(z['bone']) - {'', '*'}: W[z['bone'] == b] = 0; W[z['bone'] == b, names.index(b)] = 1
            if lod >= 2:      # so coarse that a face can cover a whole chart: take the chart of the finest model's nearest face
                sk = np.flatnonzero(H[0]['mat'] == 'skin'); fn = lambda v, f: np.hstack([v[f].mean(1), normalize(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])) * .06 * D.SIZE]); _, q = cKDTree(fn(V0, F0[sk])).query(fn(V, F)); ch = [nm0[ch0[sk[a]]] if m == 'skin' else c for a, m, c in zip(q, z['mat'], ch)]
            W = sheets(z, W, names); uv = np.zeros((len(F), 3, 2), 'f4')
            for c in set(ch):
                k = np.array([x == c for x in ch]); src = np.flatnonzero(ch0 == nm0.index(c)) if c in nm0 else np.arange(len(F0))
                uv[k] = nearest_uv(V[F[k]], V0[F0[src]], uv0[src])
        fix = V[:, 0] < 1e-4; n = len(V); has = np.arange(n) + n; has[fix] = np.flatnonzero(fix)
        # a shell drawn across the middle (a nose horn) is not mirrored on itself: its middle vertices are shared too
        VV = np.concatenate([V, V * [-1, 1, 1]]); NN = np.concatenate([N, N * [-1, 1, 1]]); WW = np.concatenate([W, W[:, mirror]])
        FF = np.concatenate([F, has[F][:, ::-1]]); UV = np.concatenate([uv, uv[:, ::-1]]); TR = np.concatenate([z['chart'], z['chart']])
        used = np.zeros(len(VV), bool); used[FF] = True; ren = np.cumsum(used) - 1
        i4, w4 = top4(WW[used])
        out.update({f'v{lod}': VV[used].astype('f4'), f'n{lod}': NN[used].astype('f4'), f'f{lod}': ren[FF].astype('i4'), f'uv{lod}': UV.astype('f4'), f'j{lod}': i4.astype('i4'), f'w{lod}': w4.astype('f4')})
        print(id_, 'LOD', lod, 'triangles', len(FF), 'vertices', int(used.sum()), 'bones used', len(np.unique(i4[w4 > 0])))
    np.savez(os.path.join(BUILD, id_ + '_model.npz'), **out)


def nearest_uv(T, S, suv):
    """Texture coordinates of the corners of triangles T from the nearest place on source triangles S (one chart)."""
    c = S.mean(1); tree = cKDTree(c); q = T.reshape(-1, 3); k = min(24, len(S)); _, i = tree.query(q, k=k); i = i.reshape(len(q), k)
    best = np.full(len(q), 1e9); out = np.zeros((len(q), 2))
    for j in range(k):
        t = S[i[:, j]]; u = suv[i[:, j]]; a, b, d = t[:, 0], t[:, 1], t[:, 2]; e0, e1 = b - a, d - a; w = q - a
        d00, d01, d11 = (e0 * e0).sum(1), (e0 * e1).sum(1), (e1 * e1).sum(1); d20, d21 = (w * e0).sum(1), (w * e1).sum(1); den = np.maximum(d00 * d11 - d01 * d01, 1e-14)
        v = (d11 * d20 - d01 * d21) / den; x = (d00 * d21 - d01 * d20) / den
        B = np.clip(np.stack([1 - v - x, v, x], 1), 0, 1); B /= B.sum(1, keepdims=True); p = (t * B[..., None]).sum(1); r = ((p - q) ** 2).sum(1); m = r < best
        best[m] = r[m]; out[m] = (u * B[..., None]).sum(1)[m]
    return out.reshape(-1, 3, 2)


if __name__ == '__main__':
    D = importlib.import_module('creature_def_' + sys.argv[2]); {'fit': fit, 'model': model}[sys.argv[1]](sys.argv[2], D)
