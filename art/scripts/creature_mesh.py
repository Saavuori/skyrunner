# Creatures, steps 2 and 4 (Blender): the LODs of a sculpture's left half, then the texture layout of the finest one.
#   blender -b --python art/scripts/creature_mesh.py -- lods <id>      <id>_high.npz -> <id>_lods.npz
#   blender -b --python art/scripts/creature_mesh.py -- unwrap <id>    <id>_half0.npz -> <id>_uv.npz
import bpy, sys, os, numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
from creature_paths import BUILD


def make(name, V, F):
    """F: (n, k) array of one polygon size."""
    m = bpy.data.meshes.new(name); m.vertices.add(len(V)); m.vertices.foreach_set('co', np.asarray(V, 'f').ravel())
    k = F.shape[1]; m.loops.add(F.size); m.loops.foreach_set('vertex_index', F.ravel().astype('i'))
    m.polygons.add(len(F)); m.polygons.foreach_set('loop_start', np.arange(len(F), dtype='i') * k); m.update(calc_edges=True); m.validate()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); return o


def tris(m):
    m.calc_loop_triangles(); t = np.zeros(len(m.loop_triangles) * 3, 'i'); m.loop_triangles.foreach_get('vertices', t); return t.reshape(-1, 3)


def cos(m):
    v = np.zeros(len(m.vertices) * 3, 'f'); m.vertices.foreach_get('co', v); return v.reshape(-1, 3)


def far(V, F, target, keep):
    """The furthest model of an animal whose head has sheets (a frill) that Blender's decimation cannot collapse: it stops at
    about 100 faces there and takes all the rest from the body. Plain quadric edge collapse of a half that is already simple,
    which may leave edges with more than two faces. keep: what a vertex's removal costs, times this."""
    V = np.array(V, 'f8'); F = [tuple(int(i) for i in f) for f in F]; mid = V[:, 0] < 1e-4; Q = np.zeros((len(V), 4, 4)); count = {}
    def plane(p, n, w):
        q = np.append(n, -n @ p); return np.outer(q, q) * w
    for f in F:
        n = np.cross(V[f[1]] - V[f[0]], V[f[2]] - V[f[0]]); a = np.linalg.norm(n)
        for i in f: Q[i] += plane(V[f[0]], n / max(a, 1e-12), a / 2)
        for i, j in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0])): count.setdefault((min(i, j), max(i, j)), []).append((n / max(a, 1e-12), a))
    for (i, j), fs in count.items():      # the open edge along the middle is the animal's outline from the side: kept in its place
        if len(fs) == 1:
            e = V[j] - V[i]; n = np.cross(e, fs[0][0]); q = plane(V[i], n / max(np.linalg.norm(n), 1e-12), (e @ e) * 2); Q[i] += q; Q[j] += q
    K = np.asarray(keep, 'f8').copy()
    while len(F) > target:
        best = None; of = {}
        for k, f in enumerate(F):
            for i in f: of.setdefault(i, []).append(k)
        for i, j in {(min(a, b), max(a, b)) for f in F for a, b in ((f[0], f[1]), (f[1], f[2]), (f[2], f[0]))}:
            q = Q[i] + Q[j]; at = [V[i]] if mid[i] and not mid[j] else [V[j]] if mid[j] and not mid[i] else [V[i], V[j], (V[i] + V[j]) / 2]
            for p in at:
                h = np.append(p, 1); c = (h @ q @ h + 1e-5 * ((V[i] - V[j]) ** 2).sum()) * max(K[i], K[j])
                if best is not None and c >= best[0]: continue
                bad = False
                for k in set(of[i]) ^ set(of[j]):      # no face may turn over
                    f = F[k]; a = V[list(f)]; b = np.array([p if x in (i, j) else V[x] for x in f]); n0, n1 = np.cross(a[1] - a[0], a[2] - a[0]), np.cross(b[1] - b[0], b[2] - b[0])
                    if n0 @ n1 < .15 * np.linalg.norm(n0) * np.linalg.norm(n1) or np.linalg.norm(n1) < 1e-7: bad = True; break
                if not bad: best = (c, i, j, p)
        if best is None: break
        _, i, j, p = best; V[i] = p; Q[i] += Q[j]; K[i] = max(K[i], K[j]); mid[i] |= mid[j]; seen = set(); G = []
        for f in F:
            f = tuple(i if x == j else x for x in f)
            if len(set(f)) == 3 and frozenset(f) not in seen: seen.add(frozenset(f)); G.append(f)
        F = G
    used = np.unique(np.array(F)); ren = np.zeros(len(V), 'i4'); ren[used] = np.arange(len(used)); return V[used].astype('f4'), ren[np.array(F)]


def lods(id_, D):
    z = np.load(os.path.join(BUILD, id_ + '_high.npz')); out = {}
    for lod, target in enumerate(D.TRIS):
        o = make('h', z['v'], z['q']); src = z['v']
        g = o.vertex_groups.new(name='keep')
        # the weight scales a collapse's cost: heads, hands and feet keep more of their triangles
        w = 1 - np.clip(D.importance(src), 0, .9); q = np.round(w * 40).astype(int)      # (Blender: a high weight is collapsed sooner)
        for k in np.unique(q): g.add([int(i) for i in np.flatnonzero(q == k)], float(k) / 40, 'REPLACE')
        ratio = target / 2 / (len(z['q']) * 2)
        md = o.modifiers.new('d', 'DECIMATE'); md.ratio = ratio; md.vertex_group = 'keep'; md.vertex_group_factor = getattr(D, 'KEEP', 1.0); md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get(); m = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        out[f'v{lod}'], out[f'f{lod}'] = cos(m), tris(m)
        if lod == 3 and getattr(D, 'FAR', None): v = out['v2']; out['v3'], out['f3'] = far(v, out['f2'], target // 2, 1 + D.FAR * D.importance(v))
        print(id_, 'LOD', lod, len(out[f'f{lod}']) * 2, 'triangles')
        bpy.data.objects.remove(o); bpy.data.meshes.remove(m)
    np.savez(os.path.join(BUILD, id_ + '_lods.npz'), **out)


def unwrap(id_, D):
    z = np.load(os.path.join(BUILD, id_ + '_half0.npz'), allow_pickle=True); V, F, ch = z['v'], z['f'], z['chart']
    names = list(z['names']); o = make('u', V, F); m = o.data
    w, h = D.REGION
    key = {}
    for i, c in enumerate(ch):
        a = F[i]
        for j in range(3): key.setdefault((min(a[j], a[j - 1]), max(a[j], a[j - 1])), set()).add(int(c))
    seam = np.zeros(len(m.edges), bool)
    for i, e in enumerate(m.edges): seam[i] = len(key.get((min(e.vertices), max(e.vertices)), ())) > 1
    m.edges.foreach_set('use_seam', seam)
    m.uv_layers.new(name='UVMap')
    img = bpy.data.images.new('aspect', w // 8, h // 8); mat = bpy.data.materials.new('m'); mat.use_nodes = True
    n = mat.node_tree.nodes.new('ShaderNodeTexImage'); n.image = img; mat.node_tree.nodes.active = n; m.materials.append(mat)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', correct_aspect=True, margin=0.001)
    try: bpy.ops.uv.minimize_stretch(iterations=60)
    except Exception as e: print('no stretch pass', e)
    bpy.ops.object.mode_set(mode='OBJECT')
    # every chart to its true size (times the density its place deserves), then packed
    uv = np.zeros(len(m.loops) * 2, 'f'); L = m.uv_layers[0].uv
    print('unwrapped', len(m.loops), 'seams', int(seam.sum()))
    L.foreach_get('vector', uv); print(uv.min(), uv.max()); uv = uv.reshape(-1, 3, 2) * [w, h]
    lv = np.zeros(len(m.loops), 'i'); m.loops.foreach_get('vertex_index', lv); T = V[lv.reshape(-1, 3)]
    a3 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
    e1, e2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0])
    for c in np.unique(ch):
        k = ch == c; s = np.sqrt(a3[k].sum() / max(a2[k].sum(), 1e-9)) * D.DENSITY.get(names[c], 1.0)
        mid = uv[k].mean((0, 1)); uv[k] = (uv[k] - mid) * s * 20 + mid
    # packed from each of the definition's starting turns (TURNS, degrees), the fullest kept: long charts pack very differently
    best = -1
    for a in getattr(D, 'TURNS', (0,)):
        c, s = np.cos(np.radians(a)), np.sin(np.radians(a)); m.uv_layers[0].uv.foreach_set('vector', (uv @ np.array([[c, s], [-s, c]]) / [w, h]).astype('f').ravel())
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
        bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=getattr(D, 'MARGIN', .006), shape_method='CONCAVE')
        bpy.ops.object.mode_set(mode='OBJECT')
        L = m.uv_layers[0].uv; L.foreach_get('vector', b := np.zeros(len(m.loops) * 2, 'f')); u2 = b.reshape(-1, 3, 2); u2 = u2 / max(1, u2.max()); e1, e2 = u2[:, 1] - u2[:, 0], u2[:, 2] - u2[:, 0]; full = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum()
        if full > best: best, keep = full, u2.copy()
    uv = keep
    p = uv * [w, h]; e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    print(id_, 'uv range', uv.min((0, 1)), uv.max((0, 1)), f'fill {a2.sum() / w / h:.2f}', 'px per metre by chart',
          {names[c]: int(np.sqrt(a2[ch == c].sum() / (a3[ch == c].sum() / 2))) for c in np.unique(ch)})
    assert (lv.reshape(-1, 3) == F).all()
    np.savez(os.path.join(BUILD, id_ + '_uv.npz'), uv=uv)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True)
    D = importlib.import_module('creature_def_' + a[1]); {'lods': lods, 'unwrap': unwrap}[a[0]](a[1], D)
