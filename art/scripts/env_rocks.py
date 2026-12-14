# Sky Runner environment: boulders, outcrops and cliff chunks. A dense high-poly rock (about 160-380k vertices) is
# carved by fracture planes, roughened with fractal noise, cut by a Voronoi crack network and layered into ledges;
# a decimated copy is the LOD0, and the high poly's procedural material (env_mats.rockmat), normals and occlusion are
# baked onto it (selected to active). Each stands on its origin with a few cm sunk below ground. rock_mesh (the old
# low-poly carver) stays for the shipwreck reef.
import bpy, bmesh, math
import numpy as np
from mathutils import Vector, Matrix, noise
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


# ---------------------------------------------------------------- high-poly sculpt (numpy) and the high-to-low bake
def _hash(ix, iy, iz, seed):
    h = (ix * 73856093) ^ (iy * 19349663) ^ (iz * 83492791) ^ (seed * 2654435761)
    h = h & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    h = h ^ (h >> 16)
    return (h & 0xFFFFFF) / 16777216.0


def vnoise(p, seed=0):
    """smooth 3D value noise in [0, 1] for points p (n, 3)"""
    i = np.floor(p).astype(np.int64); f = p - i
    f = f * f * (3 - 2 * f)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[:, 0] if dx else 1 - f[:, 0]) * (f[:, 1] if dy else 1 - f[:, 1]) * (f[:, 2] if dz else 1 - f[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, oct=5, seed=0, lac=2.03, gain=0.5):
    a, s, tot = 1.0, 0.0, 0.0
    for k in range(oct):
        s = s + a * (vnoise(p * (lac ** k), seed + k) - 0.5)
        tot += a; a *= gain
    return s / tot


def voronoi_edge(p, seed=0, jitter=0.9):
    """F2 - F1 of a jittered-grid Voronoi (cell size 1): 0 on the cell borders"""
    out1 = np.full(len(p), 9.0); out2 = np.full(len(p), 9.0)
    c = np.floor(p).astype(np.int64)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                q = c + np.array([dx, dy, dz])
                fp = q + 0.5 + jitter * (np.stack([_hash(q[:, 0], q[:, 1], q[:, 2], seed + k) for k in range(3)], -1) - 0.5)
                d = np.sqrt(((p - fp) ** 2).sum(-1))
                lt1 = d < out1
                out2 = np.where(lt1, out1, np.minimum(out2, d))
                out1 = np.where(lt1, d, out1)
    return out2 - out1


def _sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def rock_hi(name, c, size, seed, planes=9, facet=0.75, rough=0.1, cracks=0.5, crack_scale=1.6, strata=0.0, layer=0.5,
            shape='ico', res=7, sink=0.15, flat_top=False, chip=0.6, sharp_planes=True):
    """a dense rock: fracture planes clamp a sphere or rounded cube into faceted faces, fractal noise roughens it,
    a Voronoi network cuts cracks and steps between blocks, horizontal strata make ledges. Returns the object."""
    rng = np.random.default_rng(seed)
    bm = bmesh.new()
    if shape == 'ico':
        bmesh.ops.create_icosphere(bm, subdivisions=res, radius=1.0)
    else:
        bmesh.ops.create_cube(bm, size=2.0)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=res, use_grid_fill=True)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(np.float64)
    if shape != 'ico':
        r = np.linalg.norm(V, axis=1, keepdims=True)
        V = V / r * 0.25 * np.sqrt(3) + V * 0.75
        V = V / np.abs(V).max()
    dirs = V / np.linalg.norm(V, axis=1, keepdims=True)
    S = np.array(size) / 2
    off = rng.normal(0, 30, 3)
    q = V * S / S.max() * 2.0 + off             # noise space roughly in metres / (size / 4)
    # fracture planes: everything beyond a plane is pulled onto it; a little noise keeps the faces from being glassy
    P = []
    for k in range(planes):
        n = rng.normal(0, 1, 3); n /= np.linalg.norm(n)
        if n[2] < -0.3:
            n[2] = -n[2]
        P.append((n, 0.55 + 0.35 * rng.random()))
    if flat_top:
        P.append((np.array([0, 0, 1.0]), 0.72))
    for n, d in P:
        t = V @ n - d
        m = t > 0
        V[m] -= np.outer(t[m], n) * facet
    # broad lumps
    V = V * (1 + fbm(q * 0.6, 4, seed + 1) * rough * 1.5)[:, None]
    # crack network: grooves along Voronoi borders, and the blocks between them stepped slightly in and out
    if cracks > 0:
        qq = q * crack_scale + fbm(q * 0.8, 3, seed + 2)[:, None] * 0.6
        e = voronoi_edge(qq, seed + 3)
        groove = 1 - _sstep(0.0, 0.07, e)
        gate = _sstep(0.42, 0.58, vnoise(q * 0.5, seed + 4))
        cell = vnoise(np.floor(qq) + 0.5, seed + 5) - 0.5
        V = V * (1 - (groove * gate * 0.035 + cell * 0.02 * chip) * cracks)[:, None]
        e2 = voronoi_edge(qq * 3.1, seed + 6)
        V = V * (1 - (1 - _sstep(0.0, 0.05, e2)) * 0.008 * cracks * _sstep(0.4, 0.6, vnoise(q * 1.3, seed + 7)))[:, None]
    # strata: ledges and overhangs in horizontal layers (cliffs), wavy so they are not ruler straight
    if strata > 0:
        # beds of uneven thickness (0.3-2.2 x `layer`), gently dipping and warped, each with its own hardness: hard
        # beds stand out as ledges, soft ones weather back into recesses; along the face the ledges come and go
        rs = np.random.default_rng(seed + 31)
        dip = rs.normal(0, 0.12, 2)
        z = V[:, 2] + V[:, 0] * dip[0] + V[:, 1] * dip[1] + fbm(q * 0.3, 3, seed + 8) * 0.32 + fbm(q * 1.2, 2, seed + 12) * 0.05
        th = layer * (0.45 + 2.6 * rs.random(64) ** 1.6)
        bounds = np.cumsum(th) - th.sum() / 2
        i = np.clip(np.searchsorted(bounds, z) - 1, 0, len(th) - 2)
        fr = (z - bounds[i]) / (bounds[i + 1] - bounds[i])
        hard = rs.uniform(-0.6, 1.0, len(th))[i]
        lip = rs.uniform(0.08, 0.35, len(th))[i]
        prof = _sstep(0.0, lip, fr) * (1 - _sstep(0.7, 1.0, fr))
        ledge = (prof - 0.5) * 0.6 + hard * 0.5
        along = 0.12 + 0.88 * _sstep(0.35, 0.65, vnoise(q * np.array([0.4, 0.4, 1.6]), seed + 13))
        hz = 1 - np.abs(dirs[:, 2])
        V = V * (1 + ledge * along * strata * hz)[:, None]
    # fine roughness and grit
    V = V * (1 + fbm(q * 3.0, 5, seed + 9) * rough * 0.35 + fbm(q * 12.0, 3, seed + 10) * rough * 0.08)[:, None]
    V = V * S
    zmin = V[:, 2].min()
    V[:, 2] -= zmin + sink
    lo_ = V[:, 2] < -sink * 0.6
    V[lo_, 2] = -sink * 0.6 + (V[lo_, 2] + sink * 0.6) * 0.15
    me.vertices.foreach_set('co', V.astype(np.float32).ravel())
    me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    return o


def lowpoly_from(hi, name, target, c, parent):
    lo = hi.copy(); lo.data = hi.data.copy(); lo.name = name
    c.objects.link(lo)
    lo.parent = parent
    for _ in range(4):            # the collapse undershoots on joined parts: repeat until within 3 % of the target
        if C.decimate(lo, target) <= target * 1.03:
            break
    lo.data.polygons.foreach_set('use_smooth', [True] * len(lo.data.polygons))
    lo.data.set_sharp_from_angle(angle=math.radians(60))
    return lo


def finish_hilo(name, root, c, hi, lo, res, lod1_target, scale=2.0, kind='rock'):
    hi.data.materials.clear(); hi.data.materials.append(bpy.data.materials[f'{name}.rock'])
    for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow'):
        setattr(lo, k, False)
    log = {'bake': C.bake_hilo(name, lo, hi, res=res, extrusion=0.06 * scale, ray=0.16 * scale, ao_dist=0.3 * scale)}
    for k in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow'):
        setattr(lo, k, True)
    me = hi.data
    bpy.data.objects.remove(hi); bpy.data.meshes.remove(me)
    root['kind'] = kind
    log['lod1'] = A.lod1(name, lod1_target)
    log['ship'] = C.ship(name, CAT, quality=80)
    C.save()
    return log


def build_rock(name, size, seed, kind, target, res, moss=0.0, hires=8, **kw):
    c, root = C.asset(name, CAT)
    Mt.rockmat(f'{name}.rock', kind, moss=moss)
    hi = rock_hi(f'{name}._hi', c, size, seed, res=hires, **kw)
    lo = lowpoly_from(hi, f'{name}.Rock', target, c, root)
    return finish_hilo(name, root, c, hi, lo, res, max(120, target // 8), scale=max(size) / 2.5)


def boulder_granite_a():
    return build_rock('boulder_granite_a', (2.6, 2.2, 2.1), 1, 'granite', 1500, 512, planes=10, rough=0.1, facet=0.8, cracks=0.8)


def boulder_granite_b():
    return build_rock('boulder_granite_b', (4.2, 3.2, 2.2), 2, 'granite', 1800, 1024, moss=0.6, planes=12, rough=0.09, facet=0.85, cracks=0.9,
                      crack_scale=1.3)


def boulder_basalt():
    return build_rock('boulder_basalt', (3.0, 2.4, 2.2), 3, 'basalt', 1800, 512, planes=14, rough=0.06, facet=0.95, cracks=1.0, crack_scale=2.2,
                      chip=1.0)


def outcrop_basalt():
    """a columnar-jointed basalt outcrop: hexagonal columns of varied height, their tops tilted, chipped and cracked
    (high-poly columns, baked onto a low-poly cluster)"""
    name = 'outcrop_basalt'
    c, root = C.asset(name, CAT)
    Mt.rockmat(f'{name}.rock', 'basalt', moss=0.3)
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
            vs = mb.cyl(r * 0.96, r * 0.93, h, at=(x, y, -0.2), rot=(rng.normal(0, 0.04), rng.normal(0, 0.04), rng.random()), seg=6)
            top = [v for v in vs if v.co.z > h - 0.25]
            n = Vector(rng.normal(0, 0.14, 2).tolist() + [0])
            for v in top:
                v.co.z += (v.co - Vector((x, y, 0))).dot(n)
    lo = mb.obj(f'{name}.Rock', c, [], parent=root, sharp=35)
    # high poly: the same columns, bevelled, subdivided and displaced
    hi = lo.copy(); hi.data = lo.data.copy(); hi.name = f'{name}._hi'; c.objects.link(hi); hi.parent = None
    bv = hi.modifiers.new('bv', 'BEVEL'); bv.width = 0.04; bv.segments = 2; bv.limit_method = 'ANGLE'
    sd = hi.modifiers.new('sd', 'SUBSURF'); sd.levels = sd.render_levels = 5; sd.subdivision_type = 'SIMPLE'
    C.apply_mods(hi)
    me = hi.data
    V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3).astype(np.float64)
    Nn = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('normal', Nn); Nn = Nn.reshape(-1, 3)
    q = V * 1.5
    e = voronoi_edge(q * 1.2 + fbm(q, 3, 7)[:, None] * 0.5, 8)
    disp = fbm(q * 2, 5, 9) * 0.05 + fbm(q * 9, 3, 10) * 0.012 - (1 - _sstep(0, 0.06, e)) * 0.03 * _sstep(0.4, 0.6, vnoise(q * 0.7, 11))
    V = V + Nn * disp[:, None]
    me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    return finish_hilo(name, root, c, hi, lo, 1024, 300, scale=2.0)


def outcrop_granite():
    name = 'outcrop_granite'
    c, root = C.asset(name, CAT)
    Mt.rockmat(f'{name}.rock', 'granite', moss=0.4)
    parts = []
    for k, (sz, at, seed) in enumerate([((5.5, 4.5, 3.2), (0, 0, 0), 11), ((3.4, 3.0, 2.4), (3.4, 1.2, 0), 12), ((2.6, 2.2, 1.6), (-3.0, -1.4, 0), 13),
                                         ((1.6, 1.4, 1.1), (1.6, -2.8, 0), 14)]):
        o = rock_hi(f'{name}._p{k}', c, sz, seed, planes=8, rough=0.08, facet=0.7, cracks=0.8, crack_scale=1.2, res=8 if k < 2 else 7)
        o.data.transform(Matrix.Translation(at))
        parts.append(o)
    hi = C.join(parts, f'{name}._hi')
    lo = lowpoly_from(hi, f'{name}.Rock', 3200, c, root)
    return finish_hilo(name, root, c, hi, lo, 1024, 380, scale=3.0)


def cliff_chunk(name, size, seed, kind='granite'):
    c, root = C.asset(name, CAT)
    Mt.rockmat(f'{name}.rock', kind, moss=0.5)
    hi = rock_hi(f'{name}._hi', c, size, seed, planes=18, rough=0.08, facet=0.95, strata=0.05 if kind != 'limestone' else 0.07,
                 layer=0.22, shape='cube', res=180, sink=0.4, flat_top=True, cracks=1.0, crack_scale=1.1, chip=1.2)
    lo = lowpoly_from(hi, f'{name}.Rock', 2500, c, root)
    return finish_hilo(name, root, c, hi, lo, 1024, 350, scale=max(size) / 2.5, kind='cliff')


def cliff_chunk_a():
    return cliff_chunk('cliff_chunk_a', (12, 6, 9), 21)


def cliff_chunk_b():
    return cliff_chunk('cliff_chunk_b', (8, 5, 12), 22)


def cliff_chunk_c():
    return cliff_chunk('cliff_chunk_c', (10, 7, 6), 23, kind='limestone')


ALL = [boulder_granite_a, boulder_granite_b, boulder_basalt, outcrop_basalt, outcrop_granite, cliff_chunk_a, cliff_chunk_b, cliff_chunk_c]
