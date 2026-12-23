// temporary: how the WebGPU page behaves on GitHub's computers, by launch flags and by what is drawn
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".glb": "model/gltf-binary" };
const base = ["--enable-unsafe-webgpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--disable-vulkan-surface"];
const sw = ["--enable-unsafe-webgpu", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"], ch = { channel: "chromium" };
const V = {
    nogpucomp: [{ args: [...base, "--disable-gpu-compositing"] }, ""],
    swadapter: [{ ...ch, args: [...sw, "--enable-features=Vulkan", "--use-vulkan=swiftshader", "--use-webgpu-adapter=swiftshader", "--disable-vulkan-surface"] }, ""],
    glsw: [{ ...ch, args: [...sw, "--use-gl=angle", "--use-angle=swiftshader", "--use-webgpu-adapter=swiftshader", "--disable-gpu-compositing"] }, ""],
    headed: [{ ...ch, headless: false, args: base }, ""],
    headedsurface: [{ ...ch, headless: false, args: base.filter(a => a !== "--disable-vulkan-surface") }, ""],
    headedgl: [{ ...ch, headless: false, args: [...sw, "--use-gl=angle", "--use-angle=swiftshader", "--use-webgpu-adapter=swiftshader"] }, ""],
    lavapipe: [{ ...ch, args: [...sw, "--enable-features=Vulkan", "--use-vulkan=native", "--use-angle=vulkan", "--disable-vulkan-surface"] }, ""],
    headedlavapipe: [{ ...ch, headless: false, args: [...sw, "--enable-features=Vulkan", "--use-vulkan=native", "--use-angle=vulkan"] }, ""],
    lavagl: [{ ...ch, headless: false, args: [...sw, "--enable-features=Vulkan", "--use-vulkan=native", "--use-gl=egl"] }, ""],
};
(async () => {
    const srv = http.createServer((q, r) => { const p = decodeURIComponent(new URL(q.url, "http://x").pathname), f = path.join(ROOT, p === "/" ? "index.html" : p); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const [opts, q] = V[process.argv[2]], b = await chromium.launch(opts), p = await b.newPage({ viewport: { width: 480, height: 270 } }), t0 = Date.now(), seen = {};
    const say = m => console.log(`@@ ${((Date.now() - t0) / 1000).toFixed(1)} s, free ${(os.freemem() / 1e9).toFixed(1)} GB: ${m}`);
    const once = m => { const k = m.slice(0, 60); seen[k] = (seen[k] || 0) + 1; if (seen[k] < 3) say(m.slice(0, 700)); };
    p.on("pageerror", e => once("pageerror " + e.message)); p.on("console", m => { if (m.type() !== "log") once(m.type() + " " + m.text()); });
    await p.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    await p.goto(`http://localhost:${srv.address().port}/index.html${q}`, { waitUntil: "commit" });
    say("adapter " + JSON.stringify(await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter(); return a && { v: a.info.vendor, d: a.info.description, arch: a.info.architecture, buf: a.limits.maxBufferSize }; })));
    await p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000, polling: 250 });
    say("started");
    await p.evaluate(() => { const s = window.__sky; s.respawn(); s.setWeather("fair", 5); s.clock = 10; });
    for (let i = 0; i < 8; i++) { try { await p.evaluate(() => window.__raf(performance.now())); say("frame " + i); } catch (e) { say("frame " + i + " threw " + e.message.split("\n")[0]); } await new Promise(r => setTimeout(r, 1500)); }
    const png = await p.screenshot({ timeout: 120000 }).catch(e => ({ length: e.message })); say("png " + png.length);
    await b.close(); process.exit(0);
})().catch(e => { console.log("@@ stopped: " + e.message); process.exit(0); });
