# Sky Runner environment: print the asset tables for assets/env/README.md from the GLBs on disk.
# Plain Python (no Blender):  python art/scripts/env_tables.py > tables.md
import json, os, struct, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'env')


def glb(path):
    with open(path, 'rb') as f:
        data = f.read()
    n = struct.unpack_from('<I', data, 12)[0]
    j = json.loads(data[20:20 + n])
    return j


def tris_of_mesh(j, mi):
    t = 0
    for p in j['meshes'][mi]['primitives']:
        if 'indices' in p:
            t += j['accessors'][p['indices']]['count'] // 3
        else:
            t += j['accessors'][p['attributes']['POSITION']]['count'] // 3
    return t


def subtree_tris(j, ni):
    nd = j['nodes'][ni]
    t = tris_of_mesh(j, nd['mesh']) if 'mesh' in nd else 0
    for c in nd.get('children', []):
        t += subtree_tris(j, c)
    return t


def info(path):
    j = glb(path)
    root = j['scenes'][0]['nodes'][0]
    rn = j['nodes'][root]
    kids = rn.get('children', [])
    lod0 = lod1 = None
    parts = []
    for c in kids:
        nm = j['nodes'][c].get('name', '')
        if nm.endswith('_LOD0'):
            lod0 = subtree_tris(j, c)
            parts += [j['nodes'][g].get('name') for g in j['nodes'][c].get('children', [])]
        elif nm.endswith('_LOD1'):
            lod1 = subtree_tris(j, c)
        else:
            parts.append(nm)
    if lod0 is None:
        lod0 = subtree_tris(j, root)
    extras = rn.get('extras', {})
    return dict(kb=os.path.getsize(path) / 1024, lod0=lod0, lod1=lod1, parts=parts, extras=extras,
                imgs=len(j.get('images', [])), mats=[m.get('name') for m in j.get('materials', [])])


def main():
    total = 0
    for cat in sorted(os.listdir(OUT)):
        d = os.path.join(OUT, cat)
        if not os.path.isdir(d):
            continue
        files = sorted(f for f in os.listdir(d) if f.endswith('.glb'))
        sizes = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))
        total += sizes
        if not files:
            print(f'\n{cat}: {len(os.listdir(d))} files, {sizes / 1048576:.2f} MB')
            continue
        print(f'\n### {cat} ({sizes / 1048576:.2f} MB)\n')
        print('| file | KB | LOD0 tris | LOD1 tris | nodes |')
        print('|---|---:|---:|---:|---|')
        for f in files:
            i = info(os.path.join(d, f))
            nodes = ', '.join(p for p in i['parts'] if p) if len(i['parts']) <= 16 else f"{len(i['parts'])} parts"
            print(f"| {cat}/{f} | {i['kb']:.0f} | {i['lod0']} | {i['lod1'] or '-'} | {nodes} |")
    print(f'\nTotal assets/env: {total / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
