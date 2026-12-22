"""Fetches the Poly Haven scans (CC0) that surfaces.json lists into a cache folder outside the repository.

  python art/scripts/surfaces/fetch.py <cacheDir>

Only through the public API (api.polyhaven.com) and its own download host, one file at a time with a pause. Everything
fetched is untrusted: it must come from that host, be a JPEG by its content, be no larger than the API said (and under
40 MB), match the API's md5, and decode as an image of the expected size. Nothing fetched is ever run or committed."""
import hashlib, io, json, os, sys, time, urllib.request
from urllib.parse import urlparse
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {"User-Agent": "surface-texture-builder/1.0 (offline texture processing script)"}
MAPS = {"Diffuse": "color", "nor_gl": "normal", "arm": "arm", "Displacement": "height"}
RES, LIMIT = "2k", 40_000_000

def get(url, limit):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
        data = r.read(limit + 1)
    if len(data) > limit: raise SystemExit(f"{url}: larger than expected")
    return data

def main(cache):
    spec = json.load(open(os.path.join(HERE, "surfaces.json"), encoding="utf8"))["surfaces"]
    for name in dict.fromkeys(s["source"] for s in spec.values()):
        out = os.path.join(cache, "src", name)
        if all(os.path.exists(os.path.join(out, m + ".jpg")) for m in MAPS.values()): continue
        files = json.loads(get(f"https://api.polyhaven.com/files/{name}", 5_000_000))
        os.makedirs(out, exist_ok=True)
        for key, short in MAPS.items():
            f = files[key][RES]["jpg"]; u = urlparse(f["url"])
            if u.scheme != "https" or u.hostname != "dl.polyhaven.org" or f["size"] > LIMIT: raise SystemExit(f"{name}: unexpected file {f}")
            data = get(f["url"], f["size"])
            if data[:3] != b"\xff\xd8\xff" or hashlib.md5(data).hexdigest() != f["md5"]: raise SystemExit(f"{name} {key}: not the JPEG the API describes")
            im = Image.open(io.BytesIO(data)); im.load()
            if im.format != "JPEG" or max(im.size) != 2048: raise SystemExit(f"{name} {key}: {im.format} {im.size}")
            open(os.path.join(out, short + ".jpg"), "wb").write(data)
            time.sleep(0.4)
        print("fetched", name, flush=True)

if __name__ == "__main__": main(sys.argv[1])
