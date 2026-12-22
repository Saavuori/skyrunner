"""Lists assets/env/surfaces/ in assets/manifest.json (a file whose size changed gets a new version) and writes the
credits table of assets/CREDITS.md.   python art/scripts/surfaces/manifest.py"""
import glob, hashlib, json, os
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
man = os.path.join(ROOT, "assets", "manifest.json"); raw = open(man, encoding="utf8", newline="").read(); m = json.loads(raw)
old = {a["id"]: a for a in m["assets"]}
for f in sorted(glob.glob(os.path.join(ROOT, "assets", "env", "surfaces", "*.webp"))):
    b = os.path.basename(f)[:-5]; i = "env.surf." + b; size = os.path.getsize(f)
    if i in old:
        if old[i]["size"] != size: old[i].update(version=old[i]["version"] + 1, size=size)
        continue
    e = {"id": i, "path": f"env/surfaces/{b}.webp", "kind": "texture", "lazy": True}
    if not b.endswith(("_a", "_a_512")): e["color"] = False
    m["assets"].append(dict(e, version=1, size=size))
open(man, "w", encoding="utf8", newline="\r\n" if "\r\n" in raw else "\n").write(json.dumps(m, indent=2, ensure_ascii=False) + "\n")
spec = json.load(open(os.path.join(HERE, "surfaces.json"), encoding="utf8"))["surfaces"]
rows = "\n".join(f"| `{k}` | [{s['source']}](https://polyhaven.com/a/{s['source']}) | {s['m']} m |" for k, s in spec.items())
c = os.path.join(ROOT, "assets", "CREDITS.md"); t = open(c, encoding="utf8").read()
a, b = t.index("<!-- table -->") + len("<!-- table -->\n"), t.index("<!-- /table -->")
open(c, "w", encoding="utf8", newline="\n").write(t[:a] + "| Surface | Scan | One picture covers |\n| --- | --- | --- |\n" + rows + "\n" + t[b:])
