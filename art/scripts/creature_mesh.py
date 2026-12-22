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
    L.foreach_set('vector', (uv / [w, h]).astype('f').ravel())
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=0.006, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    L = m.uv_layers[0].uv; L.foreach_get('vector', b := np.zeros(len(m.loops) * 2, 'f')); uv = b.reshape(-1, 3, 2)
    p = uv * [w, h]; e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]) / 2
    print(id_, 'uv range', uv.min((0, 1)), uv.max((0, 1)), f'fill {a2.sum() / w / h:.2f}', 'px per metre by chart',
          {names[c]: int(np.sqrt(a2[ch == c].sum() / (a3[ch == c].sum() / 2))) for c in np.unique(ch)})
    assert (lv.reshape(-1, 3) == F).all()
    np.savez(os.path.join(BUILD, id_ + '_uv.npz'), uv=uv)


if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:]; bpy.ops.wm.read_factory_settings(use_empty=True)
    D = importlib.import_module('creature_def_' + a[1]); {'lods': lods, 'unwrap': unwrap}[a[0]](a[1], D)
