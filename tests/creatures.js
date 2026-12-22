// Pictures of the creatures' web files (assets/creatures/) drawn by three.js: one skinned, a herd in one draw call.
//   node tests/creatures.js <outDir> [--webgl] [--only=sauropod,runner] [--clip=run]
// Needs Playwright, as tests/shots.js does. Fails on a page error or a file that is missing.
const http = require("http"), fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), args = process.argv.slice(2), OUT = path.resolve(args.find(a => !a.startsWith("--")) || "creature-shots"), opt = k => (args.find(a => a.startsWith(`--${k}=`)) || "").slice(k.length + 3);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".webp": "image/webp", ".glb": "model/gltf-binary", ".bin": "application/octet-stream", ".wasm": "application/wasm" };
(async () => {
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok)); fs.mkdirSync(OUT, { recursive: true });
    const ids = opt("only") ? opt("only").split(",") : JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")).creatures.map(c => c.id), webgl = args.includes("--webgl"); let bad = 0;
    const b = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-webgpu", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; p.on("pageerror", e => errs.push(e.message)); p.on("console", m => { if (m.type() === "error") errs.push(m.text()); });
    for (const id of ids) {
        errs.length = 0; const air = id === "skysail", clip = opt("clip") || (air ? "flap" : id === "marine" ? "idle" : "walk");
        await p.goto(`http://localhost:${srv.address().port}/tests/creatures.html?id=${id}&clip=${clip}${webgl ? "&webgl" : ""}`); let d = null; try { await p.waitForFunction(() => window.done, null, { timeout: 60000, polling: 200 }); d = await p.evaluate(() => window.done); } catch (e) { errs.push(String(e.message).split("\n")[0]); }
        const real = errs.filter(e => !/favicon/.test(e) && !/404/.test(e) || /assets/.test(e)); await p.screenshot({ path: path.join(OUT, `${id}${webgl ? "-webgl" : ""}.png`) }); console.log(real.length || !d ? "FAIL" : "ok  ", id, d ? `${d.clip}, ${d.backend}, ${d.triangles} triangles, ${d.calls} draw calls` : "", real.join(" | ").slice(0, 600)); if (real.length || !d) bad++;
    }
    await b.close(); srv.close(); process.exit(bad ? 1 : 0);
})();
