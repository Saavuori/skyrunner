# The giant's young: the adult's own meshes, texture coordinates and textures, regrown on a smaller skeleton: four tenths of the size,
# a head and eyes big for the body, a shorter, thicker neck, a shorter tail. Its strides are its own (made for its legs).
#   python art/scripts/creature_def_sauropod_young.py     (after the adult's model step) -> sauropod_young_model.npz
import numpy as np
import creature_def_sauropod as A
from creature_core import P, normalize

ID = 'sauropod_young'; G = .42; SIZE = A.SIZE * G; ATLAS, MATERIAL, CELL, LEGS = A.ATLAS, A.MATERIAL, A.CELL, A.LEGS
LONG = lambda b: .72 if b.startswith('neck') else .85 if b.startswith('tail') else 1.0          # along each bone, against the plain scale
THICK = lambda b: 1.22 if b.startswith('neck') else 1.0
HEAD = 1.62; HEADS = ('head', 'jaw')


def grow(J):
    out = {}
    for n, (p, *c) in J.items():
        if p is None: out[n] = (p, *c); continue
        d = np.array(c, float) - np.array(J[p][1:], float); s = HEAD if p in HEADS else LONG(p); out[n] = (p, *(np.array(out[p][1:]) + d * s * G))
    return out


J = grow(A.J); TIP = {}


def at(bone, c):
    """A point fixed to a bone, moved from the adult to the young."""
    base = bone if bone in A.J else bone[:-1] + 'L'; return tuple(np.array(J[base][1:]) + (np.array(c, float) - np.array(A.J[base][1:], float)) * G * (HEAD if base in HEADS else LONG(base)))


TIP = {b: at(b, c) for b, c in A.TIP.items()}; EYE = dict(c=at('head', A.EYE['c']), r=A.EYE['r'] * G * HEAD); PARTS = A.PARTS


def clips(rig, Clip): return A.clips(rig, Clip, G)


LOD_M = [22, 60, 180, 1100]
DATA = dict(A.DATA, name='Longneck, young', what='the giants\' young, always on the inside of the herd', length_m=8.1, height_m=4.0, hip_height_m=2.2, mass_kg=2300, speeds=dict(walk=round(1.25 * G ** .5, 3), run=round(3.15 * G ** .5, 3)), herd=dict(min=0, max=4, young=0, spacing_m=6, adults='sauropod'), turn_radius_m=4,
            behaviour='Keeps within 15 m of an adult and trots to catch up: give it the run clip when it falls behind.')


def model():
    import os
    from creature_paths import BUILD
    from creature_fit_joints import joints
    import sys
    z = dict(np.load(os.path.join(BUILD, 'sauropod_model.npz'), allow_pickle=True)); me = sys.modules[__name__]; p0, par = joints(A); p1, _ = joints(me); names = list(z['names']); M = []
    for b in names:
        kid = [c for c in names if par[c] == b and c.rstrip('0123456789.LR') == b.rstrip('0123456789.LR')] or [c for c in names if par[c] == b]
        d = normalize(p0[kid[0]] - p0[b]) if kid else np.array([0, 1.0, 0]); r = HEAD if b in HEADS else THICK(b); l = HEAD if b in HEADS else LONG(b); M.append(G * (r * np.eye(3) + (l - r) * np.outer(d, d)))
    M = np.array(M); R0, R1 = np.array([p0[b] for b in names]), np.array([p1[b] for b in names])
    for l in range(4):
        v, n, j, w = z[f'v{l}'], z[f'n{l}'], z[f'j{l}'], z[f'w{l}']; V = 0; N = 0
        for k in range(4): q = j[:, k]; V = V + w[:, k, None] * (R1[q] + np.einsum('vab,vb->va', M[q], v - R0[q])); N = N + w[:, k, None] * np.einsum('vab,vb->va', np.linalg.inv(M).transpose(0, 2, 1)[q], n)
        z[f'v{l}'] = V.astype('f4'); z[f'n{l}'] = normalize(N).astype('f4'); print('young LOD', l, V.min(0).round(2), V.max(0).round(2))
    np.savez(os.path.join(BUILD, ID + '_model.npz'), **z)


if __name__ == '__main__': model()
