# Sky Runner environment: boulders, outcrops and cliff chunks. A dense displaced mesh is carved by random planes
# (fracture faces), roughened with fractal and Voronoi noise, decimated to the LOD0 budget, and baked from the
# procedural rock material (env_mats.rockmat). Each stands on its origin with a few cm sunk below ground.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, noise
import env_common as C
import env_mats as Mt
import env_asset as A

CAT = 'rocks'


def rock_mesh(name, c, parent, size, seed, planes=9, rough=0.12, facet=0.6, strata=0.0, sub=5, sink=0.15, flat_top=False,
              shape='ico'):
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    if shape == 'ico':
        bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1.0)
    else:
        bmesh.ops.create_cube(bm, size=2.0)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=24, use_grid_fill=True)
        for v in bm.verts:     # round the cube a little
            v.co = v.co.normalized() * 0.25 + v.co * 0.75
    sx, sy, sz = size
    off = Vector(rng.normal(0, 10, 3))
    # random fracture planes: clamp everything beyond each plane onto it
    P = []
    for k in range(planes):
        n = Vector(rng.normal(0, 1, 3)).normalized()
        if n.z < -0.3:
            n.z = -n.z
        d = 0.55 + 0.35 * rng.random()
        P.append((n, d))
    if flat_top:
        P.append((Vector((0, 0, 1)), 0.7))
    for v in bm.verts:
        p = v.co.copy()
        for n, d in P:
            t = p.dot(n) - d
            if t > 0:
                p -= n * t * facet
        q = p + off
        disp = noise.fractal(q * 1.3, 0.6, 2.1, 6) * rough
        vo = noise.voronoi(q * 2.2, distance_metric='DISTANCE')[0]
        disp += (vo[0] if isinstance(vo, (list, tuple)) else vo) * rough * 0.6 if False else 0.0
        if strata > 0:
            disp += math.sin(p.z * 14 + noise.noise(q) * 3) * strata
        p = p * (1 + disp)
        v.co = Vector((p.x * sx / 2, p.y * sy / 2, p.z * sz / 2))
    zmin = min(v.co.z for v in bm.verts)
    for v in bm.verts:
        v.co.z -= zmin + sink
        if v.co.z < -sink * 0.6:   # flatten the buried base
            v.co.z = -sink * 0.6 + (v.co.z + sink * 0.6) * 0.15
    o = C.bm_obj(name, bm, c, parent=parent, smooth=True)
    return o


def build_rock(name, size, seed, kind, target, res, moss=0.0, **kw):
    c, root = C.asset(name, CAT)
    m = Mt.rockmat(f'{name}.rock', kind, moss=moss)
    o = rock_mesh(f'{name}.Rock', c, root, size, seed, **kw)
    o.data.materials.append(m)
    C.decimate(o, target)
    o.data.set_sharp_from_angle(angle=math.radians(50))
    root['kind'] = 'rock'
    return A.finish(name, CAT, [(name, [o], res)], lod1_target=max(120, target // 8))


def boulder_granite_a():
    return build_rock('boulder_granite_a', (2.6, 2.2, 2.1), 1, 'granite', 1500, 512, planes=9, rough=0.12, facet=0.75)


def boulder_granite_b():
    return build_rock('boulder_granite_b', (4.2, 3.2, 2.2), 2, 'granite', 1800, 1024, moss=0.6, planes=11, rough=0.1, facet=0.8)


def boulder_basalt():
    return build_rock('boulder_basalt', (3.0, 2.4, 2.2), 3, 'basalt', 1800, 512, planes=12, rough=0.07, facet=0.9)


def outcrop_basalt():
    """a columnar-jointed basalt outcrop: hexagonal columns of varied height"""
    name = 'outcrop_basalt'
    c, root = C.asset(name, CAT)
    m = Mt.rockmat(f'{name}.rock', 'basalt')
    rng = np.random.default_rng(4)
    mb = C.MB()
    r = 0.42
    for i in range(-3, 4):
        for j in range(-3, 4):
            x = (i + 0.5 * (j % 2)) * r * 1.75; y = j * r * 1.5
            d = math.hypot(x, y)
            if d > 3.0:
                continue
            h = max(0.4, 3.2 - d * 0.8 + rng.normal(0, 0.35))
            vs = mb.cyl(r * 0.98, r * 0.95, h, at=(x, y, -0.2), rot=(rng.normal(0, 0.04), rng.normal(0, 0.04), rng.random()), seg=6)
            # tilt the top face a little
            top = [v for v in vs if v.co.z > h - 0.25]
            n = Vector(rng.normal(0, 0.12, 2).tolist() + [0])
            for v in top:
                v.co.z += (v.co - Vector((x, y, 0))).dot(n)
    o = mb.obj(f'{name}.Rock', c, [m], parent=root, sharp=35)
    root['kind'] = 'rock'
    return A.finish(name, CAT, [(name, [o], 1024)], lod1_target=300)


def outcrop_granite():
    name = 'outcrop_granite'
    c, root = C.asset(name, CAT)
    m = Mt.rockmat(f'{name}.rock', 'granite', moss=0.4)
    parts = []
    for k, (sz, at, seed) in enumerate([((5.5, 4.5, 3.2), (0, 0, 0), 11), ((3.4, 3.0, 2.4), (3.4, 1.2, 0), 12), ((2.6, 2.2, 1.6), (-3.0, -1.4, 0), 13),
                                         ((1.6, 1.4, 1.1), (1.6, -2.8, 0), 14)]):
        o = rock_mesh(f'{name}.p{k}', c, root, sz, seed, planes=7, rough=0.09, facet=0.6, sub=4)
        o.location = at
        o.data.materials.append(m)
        parts.append(o)
    for o in parts:
        o.data.transform(o.matrix_basis); o.matrix_basis.identity()
    j = C.join(parts, f'{name}.Rock')
    C.decimate(j, 3200)
    j.data.set_sharp_from_angle(angle=math.radians(50))
    root['kind'] = 'rock'
    return A.finish(name, CAT, [(name, [j], 1024)], lod1_target=380)


def cliff_chunk(name, size, seed, kind='granite'):
    c, root = C.asset(name, CAT)
    m = Mt.rockmat(f'{name}.rock', kind, moss=0.5)
    o = rock_mesh(f'{name}.Rock', c, root, size, seed, planes=18, rough=0.09, facet=0.95, strata=0.025, shape='cube',
                  sink=0.4, flat_top=True)
    o.data.materials.append(m)
    C.decimate(o, 2500)
    o.data.set_sharp_from_angle(angle=math.radians(45))
    root['kind'] = 'cliff'
    return A.finish(name, CAT, [(name, [o], 1024)], lod1_target=350)


def cliff_chunk_a():
    return cliff_chunk('cliff_chunk_a', (12, 6, 9), 21)


def cliff_chunk_b():
    return cliff_chunk('cliff_chunk_b', (8, 5, 12), 22)


def cliff_chunk_c():
    return cliff_chunk('cliff_chunk_c', (10, 7, 6), 23, kind='limestone')


ALL = [boulder_granite_a, boulder_granite_b, boulder_basalt, outcrop_basalt, outcrop_granite, cliff_chunk_a, cliff_chunk_b, cliff_chunk_c]
