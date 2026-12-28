"""Makes the surface library from the fetched scans (fetch.py): assets/env/surfaces/ for the web game, src/data/
surfaces.js (the numbers the shaders need), and PNGs for the Quest build.

  python art/scripts/surfaces/process.py <cacheDir> [--only=a,b] [--quest=a,b|all|none]

Each scan:
  de-lit      the slow brightness changes across the picture (the light it was scanned in, and what would show as a
              repeating patch) are divided out, and half of the crevices' shade, which the occlusion map carries instead
  calibrated  its colour brought to the brightness such ground has in nature (surfaces.json lum, linear albedo) and
              part of the way to the game's colour for it, so the surfaces sit together under one sun
  height      flattened, spread over 0 to 1, and its real range in metres worked out from the normal map's slopes
Every filter wraps round the edges, so what tiled still tiles (the seam is measured and printed).

Web files (WebP), S = 1024 (High) or 512 (Balanced, "_512"):
  <name>_a    colour, sRGB
  <name>_n    two grey panels, one above the other: the normal's x, then its y (+Y towards the picture's top)
  <name>_h    the height, grey, at 512 (both settings)
  <name>_m    two grey panels at 512: roughness, occlusion (High)
A surface marked "big" (a scan many metres across) has them at twice the size, and none for Balanced.
Data is stored as grey panels because WebP halves the resolution of colour differences: packed in R, G and B the maps
would bleed into each other. Quest files (PNG, 1024): <name>_a.png colour + height in alpha, <name>_n.png normal x,
normal y, roughness, occlusion."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
WEB = os.path.join(ROOT, "assets", "env", "surfaces"); QUEST = os.path.join(ROOT, "art", "export", "quest", "surfaces")
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)
lin = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
srgb = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055)
def blur(a, s):     # a wide blur, wrapping: worked out on a 256² copy, scaled back up smoothly
    N, k = a.shape[0], a.shape[0] // 256
    b = gaussian_filter(shrink(a, 256), s / k, mode="wrap")
    x = (np.arange(N) + 0.5) / k - 0.5; i = np.floor(x).astype(int); t = (x - i).astype(np.float32)
    b = b[i % 256] * (1 - t)[:, None] + b[(i + 1) % 256] * t[:, None]
    return b[:, i % 256] * (1 - t) + b[:, (i + 1) % 256] * t
hexlin = lambda h: lin(np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255)

def load(cache, src, m):
    im = Image.open(os.path.join(cache, "src", src, m + ".jpg")); im.load()
    if im.size != (2048, 2048): raise SystemExit(f"{src}: {im.size}")
    return np.asarray(im.convert("L" if m == "height" else "RGB"), np.float32) / 255

def shrink(a, S):   # box average: exact, and it wraps by construction
    k = a.shape[0] // S
    return a.reshape(S, k, S, k, *a.shape[2:]).mean((1, 3))

def seam(a):        # the step across the wrap against the ordinary step between neighbours (1: no seam)
    g = a if a.ndim == 2 else a @ LUM
    inner = (np.abs(np.diff(g, axis=0)).mean() + np.abs(np.diff(g, axis=1)).mean()) / 2
    return float((np.abs(g[0] - g[-1]).mean() + np.abs(g[:, 0] - g[:, -1]).mean()) / 2 / inner)

def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def save(im, path, q):
    im.save(path, "WEBP", quality=q, method=6); return os.path.getsize(path)

def make(cache, name, s, quest):
    col = lin(load(cache, s["source"], "color")); nrm = load(cache, s["source"], "normal") * 2 - 1
    arm = load(cache, s["source"], "arm"); h = load(cache, s["source"], "height")
    N = col.shape[0]; ao, rough = arm[..., 0], arm[..., 1]
    # de-lit
    l = np.maximum(col @ LUM, 1e-4)
    col = col * ((l.mean() / blur(l, N / 10)) ** s.get("even", 0.8))[..., None]
    # (the slow changes of hue as well, by half: a blotch of colour repeats as visibly as one of light)
    for c in range(3): col[..., c] *= (col[..., c].mean() / np.maximum(blur(col[..., c], N / 8), 1e-4)) ** 0.5
    col = col / np.maximum(ao, 0.25)[..., None] ** 0.5
    # calibrated: saturation about the luminance, the average's colour part way to the game's, the brightness as given
    l = (col @ LUM)[..., None]; col = np.maximum(l + (col - l) * s["sat"], 0)
    mean = col.mean((0, 1)); tgt = hexlin(s["hue"]); want = mean / (mean @ LUM) * (1 - s["k"]) + tgt / (tgt @ LUM) * s["k"]
    col = col * (want / mean) * s["lum"]
    # nothing whiter than snow: the brightest stones are rolled off
    top = 0.75; col = np.where(col > top * 0.6, top * 0.6 + (top * 0.4) * (1 - np.exp(-(col - top * 0.6) / (top * 0.4))), col)
    col = col * (s["lum"] / (col.mean((0, 1)) @ LUM))
    # height: flattened, 0 to 1; its range in metres from the slopes the normal map says
    h = h - blur(h, N / 6); lo, hi = np.percentile(h, [0.5, 99.5]); h = np.clip((h - lo) / max(hi - lo, 1e-6), 0, 1)
    n = shrink(nrm, 512); hs = shrink(h, 512); px = s["m"] / 512
    slope = np.sqrt((n[..., 0] ** 2 + n[..., 1] ** 2).mean() / max((n[..., 2] ** 2).mean(), 1e-3))
    grad = np.sqrt(((np.roll(hs, -1, 0) - np.roll(hs, 1, 0)) ** 2 + (np.roll(hs, -1, 1) - np.roll(hs, 1, 1)) ** 2).mean()) / (2 * px)
    rng = float(slope / max(grad, 1e-6))
    size, info = {}, {}
    big = s.get("big"); top, low = (2048, 1024) if big else (1024, 512)
    for S, suf, q in ((top, "", 78 if big else 80),) + (() if big else ((512, "_512", 78),)):
        c = srgb(shrink(col, S)); size["a" + suf] = save(u8(c), os.path.join(WEB, f"{name}_a{suf}.webp"), q)
        if S == top:
            xy = shrink(nrm, S); ln = np.maximum(np.linalg.norm(xy, axis=-1, keepdims=True), 1e-4); xy = xy / ln
            size["n"] = save(u8(np.concatenate([xy[..., 0], xy[..., 1]]) * 0.5 + 0.5), os.path.join(WEB, f"{name}_n.webp"), 72)
            if quest:
                os.makedirs(QUEST, exist_ok=True)
                u8(np.dstack([c, shrink(h, S)])).save(os.path.join(QUEST, f"{name}_a.png"), optimize=True)
                u8(np.dstack([xy[..., 0] * 0.5 + 0.5, xy[..., 1] * 0.5 + 0.5, shrink(rough, S), shrink(ao, S)])).save(os.path.join(QUEST, f"{name}_n.png"), optimize=True)
    size["h"] = save(u8(shrink(h, low)), os.path.join(WEB, f"{name}_h.webp"), 74)
    size["m"] = save(u8(np.concatenate([shrink(rough, low), shrink(ao, low)])), os.path.join(WEB, f"{name}_m.webp"), 74)
    avg = shrink(col, 512).mean((0, 1))
    info = { "m": s["m"], "avg": [round(float(v), 4) for v in avg], "rough": round(float(rough.mean()), 3), "ao": round(float(ao.mean()), 3), "height": round(rng, 4), "heightMean": round(float(h.mean()), 3) }
    if big: info["big"] = True
    print(f"{name:13s} avg {info['avg']} rough {info['rough']} height {rng * 100:.1f} cm seam {seam(shrink(col, 1024)):.2f} KB", {k: v // 1024 for k, v in size.items()}, flush=True)
    return info

if __name__ == "__main__":
    cache = sys.argv[1]; opt = dict(a[2:].split("=", 1) for a in sys.argv[2:])
    spec = json.load(open(os.path.join(HERE, "surfaces.json"), encoding="utf8"))["surfaces"]
    only = opt.get("only", "").split(",") if opt.get("only") else list(spec)
    q = opt.get("quest", "none"); quest = set(spec) if q == "all" else set() if q == "none" else set(q.split(","))
    os.makedirs(WEB, exist_ok=True)
    path = os.path.join(HERE, "numbers.json"); out = json.load(open(path)) if os.path.exists(path) else {}
    with ThreadPoolExecutor(4) as pool: out.update(zip(only, pool.map(lambda name: make(cache, name, spec[name], name in quest), only)))
    out = {k: out[k] for k in spec if k in out}
    json.dump(out, open(path, "w", newline="\n"), indent=1)
    rows = ",\n".join(f"    {k}: {{ m: {v['m']}, avg: [{', '.join(map(str, v['avg']))}], rough: {v['rough']}, ao: {v['ao']}, height: {v['height']}, heightMean: {v['heightMean']}{', big: true' if v.get('big') else ''} }}" for k, v in out.items())
    # the numbers into the game's own data
    js = os.path.join(ROOT, "src", "data", "surfaces.js"); t = open(js, encoding="utf8").read()
    a, b = t.index("    // <surfaces>\n") + len("    // <surfaces>\n"), t.index("    // </surfaces>")
    open(js, "w", encoding="utf8", newline="\n").write(t[:a] + rows + ",\n" + t[b:])
    if quest: json.dump({k: dict(out[k], files=[f"{k}_a.png", f"{k}_n.png"]) for k in out if os.path.exists(os.path.join(QUEST, k + "_a.png"))}, open(os.path.join(QUEST, "surfaces.json"), "w", newline="\n"), indent=1)
