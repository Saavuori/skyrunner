// Do the trees keep their size and their colour as they come nearer? Each kind's model and its far picture, side by side at 30 m to
// 3,500 m, with as many pixels as on a 1080p screen: how much sky the crown covers, in square metres, and how bright it is, both
// against its model at the first distance. 1.00 all along is right (docs/SPEED_AND_QUALITY.md). About half a minute.
//   node tests/steady.js [--gfx=ultra] [--only=palm_a,tree_dead]
const fs = require("fs"), http = require("http"), path = require("path"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), args = process.argv.slice(2), opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || `--${k}=${d}`).slice(k.length + 3);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".glb": "model/gltf-binary", ".wasm": "application/wasm" };
const DIST = [30, 60, 100, 150, 200, 300, 500, 800, 1100, 1600, 2400, 3500];
// in the page: name's model (from 200 m its decimated one) on the left, its picture on the right, before one plain colour
async function measure({ only, DIST }) {
    const m = f => import("/src/" + f), T = await import("three"), { renderer: R, scene } = await m("render/graphics.js"), F = await m("world/flora.js"), { kit } = await m("world/envkit.js"), { PLANT_NAMES } = await m("world/scatter.js"), B = await m("world/biomeflora.js");
    const W = 128, N = 16, rt = new T.RenderTarget(W * 2, W), cam = new T.PerspectiveCamera(5, 2, 1, 20000), hid = [], back = scene.background, fog = scene.fog, rows = [];
    // (each picture is the mean of N, the camera a part of a pixel further each time: Halton's numbers)
    const part = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r - 0.5; };
    cam.position.set(0, 600, 0); cam.lookAt(0, 600, -1); cam.updateMatrixWorld();
    for (const o of scene.children) if (!o.isLight) { hid.push([o, o.visible]); o.visible = false; }
    F.setImpostorNear(0); if (B.setBiomeImpostorNear) B.setBiomeImpostorNear(0);
    scene.background = new T.Color(1, 0, 1); let bg = null;
    const pixels = async () => { R.setRenderTarget(rt); R.render(scene, cam); R.setRenderTarget(null); return R.readRenderTargetPixelsAsync(rt, 0, 0, W * 2, W); };
    const shot = async () => {
        const s = [[0, 0], [0, 0]];
        for (let j = 0; j < N; j++) {
            cam.setViewOffset(W * 2, W, part(j + 1, 2), part(j + 1, 3), W * 2, W); const px = await pixels();
            for (let i = 0; i < W * 2 * W; i++) { const o = i * 4, a = s[i % (W * 2) < W ? 0 : 1]; if (Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) < 6) continue; a[0]++; a[1] += 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]; }
        }
        return s;
    };
    try {
        bg = [...(await pixels()).slice(0, 3)];
        for (const name of only.length ? only : PLANT_NAMES) {
            const k = PLANT_NAMES.indexOf(name), I = F.FL.imp, size = I.size[k], K = kit(name), row = { name, at: [] }; let ref = null;
            for (const D of DIST) {
                const perM = 809 / D, half = W / 2 / perM; if (half < size * 0.52) { row.at.push(null); continue; }
                cam.fov = 2 * Math.atan(half / D) * 180 / Math.PI; cam.updateProjectionMatrix();
                const L = K.lods[D < 200 ? 0 : 1].size ? K.lods[D < 200 ? 0 : 1] : K.lods[0], g = new T.Group(); for (const [mat, geo] of L) g.add(new T.Mesh(geo, K.mats.get(mat)));
                g.position.set(-half, 600 - size * 0.5, -D); const imp = F.impostorProbe(k, half, 600 - size * 0.5, -D, 0, I, false, [1, 1, 1, 1]);
                scene.add(g, imp); const q = (await shot()).map(([n, l]) => [n / N / perM / perM, l / Math.max(1, n)]); scene.remove(g, imp); imp.geometry.dispose();
                ref = ref || q[0]; row.at.push(q.map(v => [v[0] / ref[0], v[1] / ref[1]]));
            }
            rows.push(row);
        }
    } finally { scene.background = back; scene.fog = fog; for (const [o, v] of hid) o.visible = v; F.FL.tier = ""; rt.dispose(); }
    return rows;
}
(async () => {
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const b = await chromium.launch({ channel: "chrome", headless: true, args: ["--mute-audio", "--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
    p.on("pageerror", e => console.error("page error:", e.message));
    try {
        await p.addInitScript(g => { localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 13, slot: 0, gfx: g })); window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; }, opt("gfx", "ultra"));
        await p.goto(`http://localhost:${srv.address().port}/index.html`); await p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 60000, polling: 250 });
        await p.evaluate(async () => { await __sky.ready; const { FL } = await import("/src/world/flora.js"); for (const t0 = performance.now(); !FL.on; await new Promise(r => setTimeout(r, 50))) { window.__raf(performance.now()); if (performance.now() - t0 > 60000) throw new Error("the trees never loaded"); }
            // (a set hour and weather, and the light settled: it changed by half while the first trees were measured)
            __sky.clock = 13; __sky.setWeather("fair", 5); for (let i = 0; i < 240; i++) { window.__raf(performance.now()); await new Promise(r => setTimeout(r, i % 4 ? 0 : 16)); } });
        const rows = await p.evaluate(measure, { only: opt("only", "").split(",").filter(Boolean), DIST });
        console.log("cover/brightness of the model, then of its picture, against the model at the first distance\n" + "".padEnd(18) + DIST.map(d => `${d} m`.padEnd(21)).join(""));
        for (const r of rows) console.log(r.name.padEnd(18) + r.at.map(v => (v ? v.map(q => q.map(x => x.toFixed(2)).join("/")).join(" ") : "-").padEnd(21)).join(""));
    } finally { await b.close(); srv.close(); }
})();
