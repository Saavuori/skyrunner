# Sky Runner environment: a tree that came out of env_trees.py taller than the height the game keeps the approaches clear
# of (PLANTS.top in src/data/scenery.js) is made that height again: its model's points and its far picture's size, all by the same
# share, so the two still match. Where the trees stand depends on that number, so the trees follow it and not it the trees.
# After env_trees_run.py and env_impostor_pack.py, from the repository's root:   python art/scripts/env_fit.py
import glob, json, re, struct
import numpy as np
SRC = open('src/data/scenery.js', encoding='utf8').read(); IMP = 'assets/env/impostors/impostors.json'; raw = open(IMP, encoding='utf8', newline='').read(); imp = json.loads(raw)
for name, top in re.findall(r'\b(tree_\w+): \{ kind: "tree", top: ([\d.]+)', SRC):
    I = imp.get(name); have = I and I['plant_top_m']
    if not have or have <= float(top): continue
    k = (float(top) - 0.004) / have; p = glob.glob(f'assets/env/**/{name}.glb', recursive=True)[0]; b = bytearray(open(p, 'rb').read())
    n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); at = 28 + n; done = set()
    if g.get('extensionsUsed') and any('meshopt' in e or 'draco' in e or 'quantization' in e for e in g['extensionsUsed']): raise SystemExit(f'{p}: compressed')
    for m in g['meshes']:
        for q in m['primitives']:
            i = q['attributes']['POSITION']
            if i in done: continue
            done.add(i); a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; o = at + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or 12
            for j in range(a['count']):
                P = np.frombuffer(bytes(b[o + j * st:o + j * st + 12]), '<f4') * np.float32(k); b[o + j * st:o + j * st + 12] = P.astype('<f4').tobytes()
            a['min'] = [x * k for x in a['min']]; a['max'] = [x * k for x in a['max']]
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); rest = bytes(b[20 + n:])
    open(p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest)
    for q in ('quad_width_m', 'quad_height_m', 'top_quad_m', 'plant_top_m'):
        if q in I: I[q] = round(I[q] * k, 3 if q != 'plant_top_m' else 2)
    print(name, round(k, 4), I['plant_top_m'], len(js) + len(rest) + 20)
nl = '\r\n' if '\r\n' in raw else '\n'; ind = len(re.search(r'\n( +)"', raw).group(1)) if re.search(r'\n( +)"', raw) else None
open(IMP, 'w', encoding='utf8', newline=nl).write(json.dumps(imp, indent=ind, ensure_ascii=False) + ('\n' if raw.endswith('\n') else ''))

# A decimated model whose sprays came out too thin beside its far picture (the tests want at least 0.7 of its cover): each spray of
# its LOD1 made this much larger about its own middle. Done once: the file says so (asset.extras.sprays).
SPRAYS = {'tree_spruce_tall': 1.09}
for name, k in SPRAYS.items():
    p = glob.glob(f'assets/env/**/{name}.glb', recursive=True)[0]; b = bytearray(open(p, 'rb').read()); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); at = 28 + n
    if g['asset'].get('extras', {}).get('sprays'): continue
    q = [q for x in g['nodes'] if x['name'].endswith('_LOD1') for q in g['meshes'][x['mesh']]['primitives'] if g['materials'][q['material']].get('alphaMode') in ('MASK', 'BLEND')]
    if len(q) != 1: raise SystemExit(f'{p}: {len(q)} leaf parts in LOD1')
    a, ix = g['accessors'][q[0]['attributes']['POSITION']], g['accessors'][q[0]['indices']]; v, w = g['bufferViews'][a['bufferView']], g['bufferViews'][ix['bufferView']]
    o = at + v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride') or 12; N = a['count']
    P = np.stack([np.frombuffer(bytes(b[o + j * st:o + j * st + 12]), '<f4') for j in range(N)]).astype(float)
    I = np.frombuffer(bytes(b), {5123: '<u2', 5125: '<u4'}[ix['componentType']], ix['count'], at + w.get('byteOffset', 0) + ix.get('byteOffset', 0)).reshape(-1, 3)
    root = list(range(N))
    def find(i):
        while root[i] != i: root[i] = root[root[i]]; i = root[i]
        return i
    for t in I:
        for j in t[1:]: root[find(int(j))] = find(int(t[0]))
    r = np.array([find(i) for i in range(N)])
    for c in np.unique(r): s = r == c; m = P[s].mean(0); P[s] = m + (P[s] - m) * k
    for j in range(N): b[o + j * st:o + j * st + 12] = P[j].astype('<f4').tobytes()
    a['min'], a['max'] = P.min(0).astype('<f4').tolist(), P.max(0).astype('<f4').tolist(); g['asset'].setdefault('extras', {})['sprays'] = k
    js = json.dumps(g, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); rest = bytes(b[20 + n:])
    open(p, 'wb').write(struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(rest)) + struct.pack('<II', len(js), 0x4E4F534A) + js + rest); print(name, len(np.unique(r)), 'sprays', a['max'])
