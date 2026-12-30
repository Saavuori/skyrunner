# Creatures, step 8: the files the games load, from the models, the skeletons and the clips. Plain Python with numpy.
#   python art/scripts/creature_glb.py <id> ...
# Writes the Quest set (art/export/quest/creatures/<id>/: skinned GLB, herd GLB, bone texture, sidecar) and the web's
# Draco-compressed skinned and herd GLBs (assets/creatures/). The glTF is written directly: every joint's rest rotation
# is the identity, the clips' rotations are 16-bit, and Draco comes from the encoder Blender ships (as its exporter does).
import sys, os, json, struct, importlib, ctypes, glob
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_rig import Rig, Clip, quat, skin
from creature_paths import BUILD, ROOT

QUEST = os.path.join(ROOT, 'art', 'export', 'quest', 'creatures'); WEB = os.path.join(ROOT, 'assets', 'creatures')
C = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float)          # Blender (z up, facing -y) to glTF (y up, facing +z)
CT = {np.dtype('f4'): 5126, np.dtype('u2'): 5123, np.dtype('u4'): 5125, np.dtype('i2'): 5122, np.dtype('u1'): 5121}
TY = {1: 'SCALAR', 2: 'VEC2', 3: 'VEC3', 4: 'VEC4', 16: 'MAT4'}
_dll = None


def dll():
    global _dll
    if _dll is None:
        c = glob.glob('C:/Program Files/Blender Foundation/Blender*/blender.shared/bf_intern_draco_bridge.dll') + glob.glob('/usr/share/blender/*/scripts/addons_core/io_scene_gltf2/*draco*')
        p = os.environ.get('DRACO_DLL') or sorted(c)[-1]; os.add_dll_directory(os.path.dirname(p)) if hasattr(os, 'add_dll_directory') else None
        d = ctypes.CDLL(p); v, u, b, s, z = ctypes.c_void_p, ctypes.c_uint32, ctypes.c_bool, ctypes.c_char_p, ctypes.c_size_t
        for n, r, a in (('Create', v, [u]), ('Release', None, [v]), ('SetCompressionLevel', None, [v, u]), ('SetQuantizationBits', None, [v] + [u] * 5), ('SetIndices', None, [v, z, u, v]),
                        ('SetAttribute', u, [v, s, z, s, v, b]), ('Encode', b, [v, ctypes.c_uint8]), ('GetEncodedVertexCount', u, [v]), ('GetEncodedIndexCount', u, [v]), ('GetByteLength', ctypes.c_uint64, [v]), ('Copy', None, [v, v])):
            f = getattr(d, 'encoder' + n); f.restype, f.argtypes = r, a
        _dll = d
    return _dll


class GLB:
    def __init__(self, about):
        self.bin = bytearray(); self.j = {'asset': {'version': '2.0', 'generator': 'Sky Runner art/scripts/creature_glb.py', 'extras': {'about': about}}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': []}

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        self.bin += data; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, a, target=None, norm=False, mm=False):
        a = np.ascontiguousarray(a); d = {'componentType': CT[a.dtype], 'count': len(a), 'type': TY[1 if a.ndim == 1 else a.shape[1]], 'bufferView': self.view(a.tobytes(), target)}
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = np.atleast_1d(a.min(0)).tolist(), np.atleast_1d(a.max(0)).tolist()
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1

    def node(self, **k): self.j['nodes'].append(k); return len(self.j['nodes']) - 1

    def material(self, name, **k):
        self.j['materials'].append({'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .8, 'baseColorFactor': [1, 1, 1, 1]}, **k}); return len(self.j['materials']) - 1

    def mesh(self, name, attrs, idx, mat, draco=False):
        """attrs: {semantic: array}; joints as u1, weights f4."""
        idx = idx.astype('u4' if len(attrs['POSITION']) > 65535 else 'u2').ravel()
        if not draco:
            p = {'attributes': {k: self.acc(v, 34962, mm=k == 'POSITION') for k, v in attrs.items()}, 'indices': self.acc(idx, 34963), 'material': mat}
        else:
            d = dll(); e = d.encoderCreate(len(attrs['POSITION'])); ids = {}
            for k, v in attrs.items(): ids[k] = d.encoderSetAttribute(e, k.encode(), CT[v.dtype], TY[v.shape[1]].encode(), np.ascontiguousarray(v).ctypes.data, False)
            d.encoderSetIndices(e, CT[idx.dtype], len(idx), idx.ctypes.data); d.encoderSetCompressionLevel(e, 6); d.encoderSetQuantizationBits(e, 14, 10, 12, 10, 12); assert d.encoderEncode(e, 0)
            b = (ctypes.c_char * d.encoderGetByteLength(e))(); d.encoderCopy(e, b); n, m = d.encoderGetEncodedVertexCount(e), d.encoderGetEncodedIndexCount(e); d.encoderRelease(e)
            def bare(a, c, mm=False):
                x = {'componentType': CT[a.dtype], 'count': c, 'type': TY[1 if a.ndim == 1 else a.shape[1]]}
                if mm: x['min'], x['max'] = a.min(0).tolist(), a.max(0).tolist()
                self.j['accessors'].append(x); return len(self.j['accessors']) - 1
            p = {'attributes': {k: bare(v, n, k == 'POSITION') for k, v in attrs.items()}, 'indices': bare(idx, m), 'material': mat, 'extensions': {'KHR_draco_mesh_compression': {'bufferView': self.view(bytes(b)), 'attributes': ids}}}
            for k in ('extensionsUsed', 'extensionsRequired'): self.j[k] = ['KHR_draco_mesh_compression']
        self.j['meshes'].append({'name': name, 'primitives': [p]}); return len(self.j['meshes']) - 1

    def save(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]; j = json.dumps({k: v for k, v in self.j.items() if v != []}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4); os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(self.bin)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))
        return os.path.getsize(path)


def load(D):
    """The model with split vertices: per LOD {v, n, uv, j, w, f}, all in Blender's axes. Texture coordinates in the whole atlas."""
    z = np.load(os.path.join(BUILD, D.ID + '_model.npz'), allow_pickle=True); out = []; W, H, x0, y0, w, h = D.CELL
    for l in range(4):
        F, uv = z[f'f{l}'], z[f'uv{l}']; vi = F.ravel(); u = np.round(uv.reshape(-1, 2), 6); _, first, inv = np.unique(np.column_stack([vi, u]), axis=0, return_index=True, return_inverse=True); k = vi[first]; u = u[first]
        u = np.stack([(x0 + u[:, 0] * w) / W, 1 - (y0 + (1 - u[:, 1]) * h) / H], 1)
        f = inv.reshape(-1, 3); f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        f, order = cache_order(f, len(k)); k, u = k[order], u[order]
        out.append(dict(v=z[f'v{l}'][k], n=z[f'n{l}'][k], uv=u.astype('f4'), j=z[f'j{l}'][k], w=z[f'w{l}'][k], f=f))
    return out, list(z['names'])


def cache_order(f, n):
    """Triangles in a strip-like order (neighbours together), vertices in order of first use."""
    c = {}; 
    for i, t in enumerate(f):
        for v in t: c.setdefault(int(v), []).append(i)
    done = np.zeros(len(f), bool); out = []; 
    for s in range(len(f)):
        if done[s]: continue
        q = [s]; done[s] = True
        while q:
            i = q.pop(); out.append(i)
            for v in f[i]:
                for k in c[int(v)]:
                    if not done[k]: done[k] = True; q.append(k)
    f = f[out]; u, first = np.unique(f.ravel(), return_index=True); order = u[np.argsort(first)]; ren = np.zeros(n, int); ren[order] = np.arange(len(order)); return ren[f], order


def attrs(m, joints=True):
    a = {'POSITION': (m['v'] @ C.T).astype('f4'), 'NORMAL': (m['n'] @ C.T).astype('f4'), 'TEXCOORD_0': np.stack([m['uv'][:, 0], 1 - m['uv'][:, 1]], 1).astype('f4')}
    if joints:
        a['JOINTS_0'] = m['j'].astype('u1'); w = m['w'].astype('f4'); a['WEIGHTS_0'] = w / w.sum(1, keepdims=True)
    else:
        w = m['w'][:, :2].copy(); w /= w.sum(1, keepdims=True); a['TEXCOORD_1'] = m['j'][:, :2].astype('f4'); a['TEXCOORD_2'] = w.astype('f4')
    return a


def skinned(D, M, rig, clips, path, lods, draco, about, meta):
    g = GLB(about); mat = g.material(D.MATERIAL); names = rig.names; J = len(names); base = len(g.j['nodes'])
    for i, n in enumerate(names):
        p = rig.p[i]; t = rig.rest[i] - (rig.rest[p] if p >= 0 else 0); g.node(name=n.replace('.', '_'), translation=np.round(C @ t, 6).tolist())
    for i in range(J):
        if rig.p[i] >= 0: g.j['nodes'][base + rig.p[i]].setdefault('children', []).append(base + i)
    ib = np.tile(np.eye(4), (J, 1, 1)); ib[:, :3, 3] = -(rig.rest @ C.T); g.j['skins'] = [{'inverseBindMatrices': g.acc(ib.transpose(0, 2, 1).reshape(J, 16).astype('f4')), 'joints': list(range(base, base + J)), 'skeleton': base + names.index('root')}]
    kids = [base + names.index('root')]
    for l in lods: kids.append(g.node(name=f'{D.ID}_LOD{l}', mesh=g.mesh(f'{D.ID}_LOD{l}', attrs(M[l]), M[l]['f'], mat, draco), skin=0))
    g.j['scenes'][0]['nodes'] = [g.node(name=D.ID, children=kids, extras=meta)]; an = g.j['animations'] = []
    # a joint that any clip moves has a track in every clip, so no player is left holding the last clip's pose
    J_ = range(J); turns = {i for c in clips for i in J_ if np.abs(c.L[:, i] - np.eye(3)).max() > 1e-6 or any(rig.names[i] in b for b, _ in rig.legs.values())}; moves = {i for c in clips for i in J_ if np.abs(c.off[:, i]).max() > 1e-6}; swells = {i for c in clips for i in J_ if np.abs(c.s[:, i] - 1).max() > 1e-6}
    for c in clips:
        n = c.n + 1 if c.loop else c.n; k = np.arange(n) % c.n; tm = g.acc((np.arange(n) / c.fps).astype('f4'), mm=True); a = {'name': c.name, 'channels': [], 'samplers': []}
        def ch(i, path_, arr, norm=False): a['samplers'].append({'input': tm, 'output': g.acc(arr, norm=norm), 'interpolation': 'LINEAR'}); a['channels'].append({'sampler': len(a['samplers']) - 1, 'target': {'node': base + i, 'path': path_}})
        for i in range(J):
            p = rig.p[i]; Rl = c.R[:, i] if p < 0 else np.einsum('fba,fbc->fac', c.R[:, p], c.R[:, i]); Rl = C @ Rl @ C.T
            if i in turns:
                q = quat(Rl)[k]
                for r in range(1, n): q[r] = -q[r] if (q[r] * q[r - 1]).sum() < 0 else q[r]
                ch(i, 'rotation', np.round(np.clip(q, -1, 1) * 32767).astype('i2'), True)
            t = c.off[:, i] + rig.rest[i] - (rig.rest[p] if p >= 0 else 0)
            if i in moves: ch(i, 'translation', (t @ C.T)[k].astype('f4'))
            if i in swells: ch(i, 'scale', np.repeat(c.s[k, i][:, None], 3, 1).astype('f4'))
        an.append(a)
    return g.save(path)


def herd(D, M, path, lods, draco, about):
    g = GLB(about); mat = g.material(D.MATERIAL); k = [g.node(name=f'{D.ID}_herd_LOD{l}', mesh=g.mesh(f'{D.ID}_herd_LOD{l}', attrs(M[l], False), M[l]['f'], mat, draco)) for l in lods]
    g.j['scenes'][0]['nodes'] = [g.node(name=D.ID + '_herd', children=k)]; return g.save(path)


def bonetexture(rig, clips, path):
    """float32 RGBA, one row a frame, two texels a bone: the turn as a quaternion (x y z w), then the move (x y z) with the
    scale: p' = scale * rotate(q, p) + move, in the glTF frame and from the rest pose. Loops repeat their first row at the end."""
    rows, at, y = [], {}, 0
    for c in clips:
        q = quat(C @ c.R @ C.T); s = c.s
        # (no jump of sign from one frame to the next: the shader mixes neighbouring rows)
        for k in range(1, c.n): q[k] *= np.where((q[k] * q[k - 1]).sum(-1, keepdims=True) < 0, -1, 1)
        t = c.T_ - np.einsum('fjab,jb->fja', c.R, rig.rest) * s[..., None]; t = t @ C.T
        r = np.stack([q, np.concatenate([t, s[..., None]], -1)], 2).reshape(c.n, -1, 4)
        if c.loop:
            e = r[:1].copy(); sg = np.sign((r[-1, ::2] * e[0, ::2]).sum(-1, keepdims=True)); e[0, ::2] *= np.where(sg == 0, 1, sg); r = np.concatenate([r, e])
        at[c.name] = (y, len(r)); y += len(r); rows.append(r)
    a = np.concatenate(rows).astype('<f4'); os.makedirs(os.path.dirname(path), exist_ok=True); a.tofile(path); return a, at


def slide(D, M, rig, c):
    """How far the planted soles move over the ground in a clip: the worst and mean drift, metres a second, and how deep feet sink."""
    m = M[0]; worst, mean, low = 0, [], 0
    if not c.stance or not c.speed: return None
    for leg, st in c.stance.items():
        toe = rig.ix[rig.legs[leg][0][3]]; k = np.flatnonzero((m['v'][:, 2] < .012 * D.SIZE) & ((m['w'] * (m['j'] == toe)).sum(1) > .9))
        if not len(k): continue
        V = skin(c.R, c.T_, c.s, rig.rest, m['v'][k], m['j'][k], m['w'][k]); d = (np.roll(V, -1, 0) - V) * c.fps; ok = st & np.roll(st, -1)
        if not ok.any(): continue
        w = c.speed * getattr(c, "turn", 0); at = (V + np.roll(V, -1, 0)) / 2; d[..., 0] -= w * at[..., 1]; d[..., 1] -= c.speed - w * at[..., 0]; e = np.linalg.norm(d[ok][:, :, :2], axis=2); worst = max(worst, e.max()); mean.append(e.mean()); low = min(low, V[..., 2].min())
    if not mean: return None
    return dict(worst=round(float(worst), 4), mean=round(float(np.mean(mean)), 4), lowest=round(float(low), 3))


def export(id_):
    D = importlib.import_module('creature_def_' + id_); rig = Rig(D); M, names = load(D); assert names == rig.names, 'bones out of order'
    clips = D.clips(rig, Clip); about = f'{id_}: made by art/scripts/creature_*.py'; q = os.path.join(QUEST, D.ID)
    A, at = bonetexture(rig, clips, os.path.join(q, D.ID + '_bones.bin')); info, y = [], 0
    for c in clips:
        r = dict(name=c.name, loop=c.loop, seconds=round(c.T, 3), fps=round(c.fps, 3), frames=c.n, speed_mps=round(c.speed, 3), stride_m=round(c.speed * c.T, 3) if c.stance else None, turn_per_m=round(c.turn, 4) if getattr(c, 'turn', 0) else None, fade_s=round(c.fade, 2), texture_row=at[c.name][0], texture_rows=at[c.name][1])
        s = slide(D, M, rig, c)
        if s: r['foot_slide_mps'] = s
        if getattr(c, 'marks', None): r['marks'] = dict(c.marks)
        if hasattr(c, 'path') and not c.loop: r['path'] = c.path
        if c.note: r['note'] = c.note
        info.append({k: v for k, v in r.items() if v is not None})
    lo, hi = np.min([m['v'].min(0) for m in M], 0), np.max([m['v'].max(0) for m in M], 0); hl = [1, 2, 3]
    meta = {'material': D.MATERIAL}
    size = {'skinned': skinned(D, M, rig, clips, os.path.join(q, D.ID + '.glb'), [0, 1, 2], False, about, meta), 'herd': herd(D, M, os.path.join(q, D.ID + '_herd.glb'), hl, False, about)}
    size['web'] = skinned(D, M, rig, clips, os.path.join(WEB, D.ID + '.glb'), [0, 1, 2], True, about, meta); size['web_herd'] = herd(D, M, os.path.join(WEB, D.ID + '_herd.glb'), hl, False, about); A.tofile(os.path.join(WEB, D.ID + '_bones.bin'))
    side = dict(id=D.ID, **D.DATA, material=D.MATERIAL, atlas=D.ATLAS, bones=len(names), bone_names=[n.replace('.', '_') for n in names],
                files=dict(skinned=D.ID + '.glb', herd=D.ID + '_herd.glb', bones=D.ID + '_bones.bin'),
                lods=[dict(lod=l, node=f'{D.ID}_LOD{l}' if l < 3 else None, herd_node=f'{D.ID}_herd_LOD{l}' if l else None, triangles=len(m['f']), vertices=len(m['v']), to_m=D.LOD_M[l]) for l, m in enumerate(M)],
                clips=info, bone_texture=dict(width=2 * len(names), height=int(A.shape[0]), format='RGBA32F, little endian, row 0 first', bytes=A.nbytes),
                bounds_gltf=dict(min=[round(float(v), 3) for v in (lo[0], lo[2], -hi[1])], max=[round(float(v), 3) for v in (hi[0], hi[2], -lo[1])]),
                points_gltf={k: [round(float(v), 3) for v in C @ p] for k, p in points(D, rig).items()})
    json.dump(side, open(os.path.join(q, D.ID + '.json'), 'w', newline='\n'), indent=1); print(id_, {k: f'{v / 1024:.0f} kB' for k, v in size.items()}, f'bone texture {A.shape[1]}x{A.shape[0]} {A.nbytes / 1024:.0f} kB')
    for c in info: print('  ', c['name'], c['frames'], 'frames', c.get('speed_mps'), 'm/s', c.get('foot_slide_mps', ''))


def points(D, rig):
    from creature_core import P
    return {'eye_L': P(*D.EYE['c']), 'eye_R': P(*D.EYE['c']) * [-1, 1, 1], 'mouth': P(*D.TIP['jaw']), 'chest': rig.pos['chest'], **{'tail_tip': rig.boneTail(n) for n in rig.names if n.startswith('tail')}} if hasattr(D, 'EYE') else {}


if __name__ == '__main__':
    for i in sys.argv[1:]: export(i)
