# Creatures: reads the exported files back, the way a game would, and checks them.
#   python art/scripts/creature_check.py [<id> ...]
# For every animal: the GLBs parse; weights add up; the skinned model posed from its own animation tracks and from the bone
# texture agree; the planted feet stay still; loops close; budgets hold.
import sys, os, json, struct
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_paths import ROOT
Q = os.path.join(ROOT, 'art', 'export', 'quest', 'creatures'); DT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def glb(p):
    b = open(p, 'rb').read(); n = struct.unpack_from('<I', b, 12)[0]; j = json.loads(b[20:20 + n]); d = b[28 + n:]
    def acc(i):
        a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; x = np.frombuffer(d, DT[a['componentType']], a['count'] * NC[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(a['count'], -1).astype(float)
        return x / {5122: 32767, 5121: 255}[a['componentType']] if a.get('normalized') else x
    return j, acc


def turn(q, v): return v + 2 * np.cross(q[..., :3], np.cross(q[..., :3], v) + q[..., 3:] * v)


def qmul(a, b): return np.concatenate([a[..., 3:] * b[..., :3] + b[..., 3:] * a[..., :3] + np.cross(a[..., :3], b[..., :3]), a[..., 3:] * b[..., 3:] - (a[..., :3] * b[..., :3]).sum(-1, keepdims=True)], -1)


def check(i, web=True):
    S = json.load(open(os.path.join(Q, i, i + '.json'))); j, acc = glb(os.path.join(Q, i, i + '.glb')); bad = []; say = lambda ok, m: None if ok else bad.append(m)
    joints = j['skins'][0]['joints']; nm = [j['nodes'][k]['name'] for k in joints]; say(nm == S['bone_names'], 'bone names'); par = {c: k for k, n in enumerate(j['nodes']) for c in n.get('children', [])}; ib = acc(j['skins'][0]['inverseBindMatrices']).reshape(-1, 4, 4)[:, 3, :3]; bt = S['bone_texture']; T = np.fromfile(os.path.join(Q, i, i + '_bones.bin'), '<f4').reshape(bt['height'], bt['width'], 4)
    m = {n['name']: j['meshes'][n['mesh']]['primitives'][0] for n in j['nodes'] if 'mesh' in n}; P = m[f'{i}_LOD0']['attributes']; V, JJ, W = acc(P['POSITION']), acc(P['JOINTS_0']).astype(int), acc(P['WEIGHTS_0']); say(np.abs(W.sum(1) - 1).max() < 1e-3, 'weights'); say(V[:, 1].min() > -.03 or S.get('air') or S.get('water'), f'below ground {V[:, 1].min():.3f}'); say(len(joints) <= 40, 'too many bones')
    worst = far = 0; H, hacc = glb(os.path.join(Q, i, i + '_herd.glb')); hp = {n['name']: H['meshes'][n['mesh']]['primitives'][0]['attributes'] for n in H['nodes'] if 'mesh' in n}
    for a, c in zip(j['animations'], S['clips']):
        say(a['name'] == c['name'], 'clip order'); f = c['frames'] // 3; loc = {k: [np.array(j['nodes'][k].get('translation', [0, 0, 0]), float), np.array([0, 0, 0, 1.0]), 1.0] for k in joints}
        for h in a['channels']:
            s = a['samplers'][h['sampler']]; o = acc(s['output']); t = h['target']; say(len(o) == c['frames'] + c['loop'], 'key count'); v = o[f]; loc[t['node']][{'translation': 0, 'rotation': 1, 'scale': 2}[t['path']]] = v[0] if t['path'] == 'scale' else v / (np.linalg.norm(v) if t['path'] == 'rotation' else 1)
            if c['loop'] and t['path'] == 'rotation': say(abs(abs((o[0] * o[-1]).sum()) - 1) < 2e-3, f'{c["name"]} does not close')
        G = {}
        def world(k):
            if k not in G:
                t, q, s = loc[k]
                if par.get(k) in loc: pt, pq, ps = world(par[k]); G[k] = (pt + ps * turn(pq, t), qmul(pq, q), ps * s)
                else: G[k] = (t, q, s)
            return G[k]
        A = np.zeros_like(V); B = np.zeros_like(V); row = T[c['texture_row'] + f]
        for k in range(4):
            g = [world(joints[x]) for x in range(len(joints))]; gt, gq, gs = np.array([x[0] for x in g]), np.array([x[1] for x in g]), np.array([x[2] for x in g]); b = JJ[:, k]; A += W[:, k, None] * (gt[b] + gs[b, None] * turn(gq[b], V + ib[b])); q, mv = row[2 * b], row[2 * b + 1]; B += W[:, k, None] * (mv[:, 3:] * turn(q[:, :4], V) + mv[:, :3])
        worst = max(worst, np.abs(A - B).max()); sl = c.get('foot_slide_mps')
        if sl: say(sl['worst'] < .03, f'{c["name"]} feet slide {sl["worst"]} m/s'); say(sl['lowest'] > -.05 * S['hip_height_m'] / 2, f'{c["name"]} feet sink {sl["lowest"]}')
    say(worst < .004, f'the bone texture and the clips differ by {worst:.4f} m'); w2 = hacc(hp[f'{i}_herd_LOD1']['TEXCOORD_2']); say(np.abs(w2.sum(1) - 1).max() < 1e-3, 'herd weights'); lost = 1 - np.sort(W, 1)[:, -2:].sum(1).mean()
    print(f'{i:15s}', 'ok  ' if not bad else 'BAD ', 'triangles', [l['triangles'] for l in S['lods']], 'bones', len(joints), 'clips', len(S['clips']), f'clip/texture difference {worst * 1000:.2f} mm, weight dropped by the two-bone form {lost * 100:.1f}%', '; '.join(bad)); return not bad


if __name__ == '__main__':
    ids = sys.argv[1:] or [c['id'] for c in json.load(open(os.path.join(Q, 'creatures.json')))['creatures']]; sys.exit(0 if all([check(i) for i in ids]) else 1)
