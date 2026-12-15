# Sky Runner: add or refresh assets/manifest.json entries for files under assets/ (size from the file; version bumped
# when the size changed for an entry already listed).
#   python art/scripts/manifest_add.py <id> <path under assets/> <kind> [color=false] [...]
# Several at once: separate them with "--". Entries keep the manifest's order; new ones go after the last with the
# same id prefix (up to the last dot or underscore group), else at the end.
import json, os, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
MAN = os.path.join(ROOT, 'assets', 'manifest.json')


def add(A, id_, path, kind, extra):
    size = os.path.getsize(os.path.join(ROOT, 'assets', path))
    for a in A:
        if a['id'] == id_:
            if a.get('size') != size:
                a['version'] = a.get('version', 1) + 1; a['size'] = size; a['path'] = path
            return 'refreshed'
    e = {'id': id_, 'path': path, 'kind': kind, 'lazy': True}
    e.update(extra)
    e['version'] = 1; e['size'] = size
    # after the last entry whose id shares the longest prefix
    best, at = 0, len(A)
    for i, a in enumerate(A):
        k = 0
        while k < min(len(a['id']), len(id_)) and a['id'][k] == id_[k]: k += 1
        if k >= best: best, at = k, i + 1
    A.insert(at, e)
    return 'added'


def main(argv):
    m = json.load(open(MAN, encoding='utf8'))
    groups, cur = [], []
    for a in argv:
        if a == '--': groups.append(cur); cur = []
        else: cur.append(a)
    if cur: groups.append(cur)
    for g in groups:
        extra = {}
        for kv in g[3:]:
            k, v = kv.split('=')
            extra[k] = False if v == 'false' else True if v == 'true' else v
        print(g[0], add(m['assets'], g[0], g[1], g[2], extra))
    with open(MAN, 'w', encoding='utf8', newline='\n') as f:
        json.dump(m, f, indent=2, ensure_ascii=False); f.write('\n')


if __name__ == '__main__':
    main(sys.argv[1:])
