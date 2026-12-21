# Creatures, step 1: the sculpture. python art/scripts/creature_sculpt.py <id> [voxel scale]
import sys, os, time, importlib
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_core import Field, surface_nets
from creature_paths import BUILD


def spots(fld, rays):
    """Where rays (start, direction) from outside meet the skin: positions and normals."""
    o, d = np.array(rays, float).transpose(1, 0, 2); d /= np.linalg.norm(d, axis=1, keepdims=True); q = o.copy()
    for _ in range(60): q += d * np.clip(fld(q), -.05, .25)[:, None] * .8
    return q, fld.normals(q, .006)


def main(id_, scale=1.0):
    t = time.time(); D = importlib.import_module('creature_def_' + id_); fld = Field(D.PARTS); h = D.VOXEL * scale
    if hasattr(D, 'RAYS'):       # things set into the skin (armour plates) are placed on it once, here
        a, b = spots(fld, D.RAYS); np.savez(os.path.join(BUILD, id_ + '_spots.npz'), p=a, n=b)
    v, q = surface_nets(fld, h)
    v = fld.project(v, h * .4, 2, h * 1.5)
    # keep the left half: quads crossing the middle are cut at x = 0 by moving their inner corners onto it
    keep = (v[q][:, :, 0] > 1e-6).any(1); q = q[keep]
    v[v[:, 0] < 0, 0] = 0
    m = np.zeros(len(v), bool); m[q] = True; ix = np.cumsum(m) - 1; v = v[m]; q = ix[q]
    np.savez(os.path.join(BUILD, id_ + '_high.npz'), v=v, q=q)
    print(id_, len(v), 'verts', len(q), 'quads', 'bounds', v.min(0).round(2), v.max(0).round(2), f'{time.time() - t:.0f} s')


if __name__ == '__main__': main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 1.0)
