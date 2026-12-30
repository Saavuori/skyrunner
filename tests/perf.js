// Frame-time baseline: runs the real game in real time on this machine's GPU, through fixed scenes, and reports
// frame times, the game's own time per frame, draw calls and triangles. docs/PERFORMANCE.md records the results.
//   node tests/perf.js            WebGPU (the installed Chrome, as tests/shots.js)
//   node tests/perf.js --secs=8   longer samples (default 5 s per scene, after 1.5 s to settle, 4 s for the first)
//   node tests/perf.js --json=f   also write the numbers to f (runs vary: compare the medians of three)
//   node tests/perf.js --plane=bush   flown in another aircraft (default: the Sky Runner)
//   node tests/perf.js --shots=d  also a screenshot of each scene, live, into d
// The frame rate is uncapped (no vsync), so a frame time is what a frame costs, not the display's 16.7 ms; the
// adaptive resolution is held still so runs compare; the GPU's own time for a frame (render/gputime.js) is beside it.
// The set-ups: the four Graphics tiers at 1920×1080, and Low on a phone-sized screen (844×390 at 3× pixels) with the CPU slowed 4× (Chrome's CPU throttling): a rough
// stand-in for a mid-range phone's CPU, though not its GPU.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webp": "image/webp", ".jpg": "image/jpeg", ".ktx2": "image/ktx2" };
const args = process.argv.slice(2);
// --noenv: without the island scenery (assets/env/), to see what it costs
const NOENV = args.includes("--noenv");
// --nocover: without the grass and flowers round the camera (world/groundcover.js), to see what they cost
const NOCOVER = args.includes("--nocover");
// --query=a&b: more page switches, e.g. --query=nofarshadows (the far trees' shadows off, world/flora.js)
const QUERY = (args.find(a => a.startsWith("--query=")) || "").slice(8);
const SECS = +((args.find(a => a.startsWith("--secs=")) || "--secs=5").slice(7));
// --fx={"ao":false,...}: the post effects set by hand (render/post.js), as in Settings, Graphics; --setups=Ultra,High,Medium,Low,Phone
const FXSET = JSON.parse((args.find(a => a.startsWith("--fx=")) || "--fx={}").slice(5));
const ONLY = (args.find(a => a.startsWith("--setups=")) || "").slice(9).split(",").filter(Boolean);
// --shots=dir: a screenshot at the end of each scene, as it runs live (the temporal effects at their real frame rate)
const SHOTS = (args.find(a => a.startsWith("--shots=")) || "").slice(8);
// --eval=js: run in the page once it has loaded, before the scenes (to try a setting, e.g. --eval="__sky.SHADOWS.terrainIn=1")
const EVAL = (args.find(a => a.startsWith("--eval=")) || "").slice(7);
// --scenes=a,b: only those scenes
// --plane=id: another aircraft than the Sky Runner in every scene
const PLANE = (args.find(a => a.startsWith("--plane=")) || "").slice(8);
const SCN = (args.find(a => a.startsWith("--scenes=")) || "").slice(9).split(",").filter(Boolean);

function serve() {
    const srv = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

const SETUPS = [
    ...["Ultra", "High", "Medium", "Low"].map(n => ({ name: n, gfx: n.toLowerCase(), viewport: { width: 1920, height: 1080 }, dpr: 1 })),
    { name: "Low, phone screen, CPU ÷4", gfx: "low", viewport: { width: 844, height: 390 }, dpr: 3, throttle: 4 },
];
// each scene puts the plane somewhere fixed, at a fixed time of day and weather; the game then runs on by itself
const SCENES = {
    strip: () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair", 5); s.setWind(0); },
    climbout: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); place(700, 120, 75, 0, 0.8); },
    "low-sea": () => { const s = __sky; s.clock = 15; s.respawn(); s.setWeather("fair", 5); s.setWind(0); place(1800, 40, 85, 3.0, 0.75); },
    // on floats, running on the sea: the wake, its lines and the spray
    "float-run": () => { const s = __sky; s.clock = 11; s.save.up.floats = 1; s.spec(); s.dress(); s.respawn(); s.setWeather("fair", 5); s.setWind(3); const st = s.st; st.pos.set(0, 1.3, 2500); st.q.set(0, 0, 0, 1); st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 0; s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.75, pitch: 0.3, dist: 22 }); st.pos.y = 1.3;
        window.__fast = setInterval(() => { st.pos.x = 0; st.pos.y = 1.25; st.q.set(0, 0, 0, 1); st.w.set(0, 0, 0); st.vel.set(0, 0, 18); st.vel.z = -18; }, 16); },
    // the streamed terrain (step 5a-3), flown fast so that tiles keep coming in: low along a generated coast, high over
    // a continent, and low over its higher ground (the aircraft is carried on at `fast` m/s on top of its own speed)
    "coast-low": () => { const s = __sky; s.clock = 15.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); away(s.world.coast(500, 900, 165) - 1.5, 165, 150, 175, 150); },
    "land-high": () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); away(2100, 120, 2500, 100, 250); },
    "hills-low": () => { const s = __sky; s.clock = 9.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); away(4100, 300, 250, 300, 150); },
    // Veilcrown (src/data/epic.js): towards it from the sea at 1,500 ft; low up the canyon; over the crater's lake and
    // forest. The first builds the island
    "isle-sea": async () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-6900, 457, 1500, 77); },
    "isle-canyon": async () => { const s = __sky; s.clock = 15; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-3600, 130, 900, 80); },
    "isle-crater": async () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-900, 430, 200, 100); },
    // The Blank and its great animals (src/life/): in through the river's mouth; low over the herds at the lake
    "blank-mouth": async () => { const s = __sky; s.clock = 7; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(5600, 210, -1200, 283, "blank"); },
    "blank-herds": async () => { const s = __sky; s.clock = 9.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(2100, 150, -1000, 312, "blank"); },
    // Veilcrown's herds and flocks, from the climb-out of Landfall; -without: the same view with the animals left out
    "veil-herds": async () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-3550, 90, 480, 174); },
    "veil-herds-without": async () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-3550, 90, 480, 174); const V = s.epic.EL.views.get("veilcrown"); V.creatures.state = "none"; for (const m of V.group.children) if (/^creature/.test(m.name)) m.visible = false; for (const g of V.life.groups) g.me.geometry.instanceCount = 0; },
    // Winterhark's penguins and orcas (src/life/iceview.js), low past the colony; -without: the same view with them left out
    "winter-colony": async () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-150, 45, 1600, 5, "winterhark"); for (let i = 0; i < 100; i++) { const P = s.epic.EL.views.get("winterhark").iceLife, C = P.creatures; if (C.state === "on" && [...C.kinds.values()].every(k => k.kit) && s.sealife.cost.drawn > 3) break; await new Promise(r => setTimeout(r, 100)); } isle(-150, 45, 1600, 5, "winterhark"); },
    "winter-colony-without": async () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair", 5); s.setWind(0); s.sealife.on = false; await isleIn(-150, 45, 1600, 5, "winterhark"); const V = s.epic.EL.views.get("winterhark"); V.iceLife.creatures.state = "none"; for (const m of V.group.children) if (/^creature (penguin|orca)|^colony|^creature shade/.test(m.name)) m.visible = false; },
    // the dolphins off Home Key, low over them with the islands behind; and the whales off Veilcrown with its shore behind
    "sea-dolphins": async () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair", 5); s.setWind(0); isle(-880 - 17500 + 260, 45, -800 + 5500 + 260, 315); for (let i = 0; i < 400 && !(s.sealife.cost.drawn > 3); i++) await new Promise(r => setTimeout(r, 50)); },
    "sea-whales": async () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(8000, 120, 3100, 288); for (let i = 0; i < 400 && !s.sealife.W; i++) await new Promise(r => setTimeout(r, 50)); for (const g of s.sealife.W.groups) if (g.whale) s.sealife.W.rise(g); },
    // the Stone Choir: into the Nave from the Door, and the whole bay from off its open side
    "choir-nave": async () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(-420, 70, -390, 130, "choir"); },
    "choir-bay": async () => { const s = __sky; s.clock = 16; s.respawn(); s.setWeather("fair", 5); s.setWind(0); await isleIn(2900, 260, 2700, 310, "choir"); },
    // Stillwater: low over its lagoon from the strip's side, among the coral and past the rocks; and by one of them
    "reef-low": async () => { const s = __sky; s.clock = 12; s.respawn(); s.setWeather("fair", 5); s.setWind(2, 1); await isleIn(1500, 30, 1250, 310, "stillwater"); },
    "reef-rock": async () => { const s = __sky; s.clock = 12; s.respawn(); s.setWeather("fair", 5); s.setWind(2, 1); await isleIn(-1300, 25, -120, 40, "stillwater"); },
    // a generated settlement (step 5a-5): the mainland's gateway port, its strip, buildings and houses, flown over low
    // from 1.2 km out along its runway
    "gen-field": async () => { const s = __sky, gw = await s.world.fields.gateway(); s.clock = 10.5; Object.assign(s.save, { at: gw.rw.id, dest: null, job: null }); s.respawn(); s.setWeather("fair", 5); s.setWind(0); place(-1200, 90, 75, 0, 0.55); },
};
// in the page: level flight `ahead` metres down the strip, `alt` up, at `kt`, turned `yaw`, engine at `thr`
function placeFn() {
    window.place = (ahead, alt, kt, yaw, thr) => {
        const st = window.__sky.st, V = st.pos.constructor, f = new V(0, 0, -1).applyQuaternion(st.q);
        f.y = 0; f.normalize();
        st.pos.addScaledVector(f, ahead); st.pos.y += alt;
        const a = Math.atan2(-f.x, -f.z) + yaw;
        st.q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
        st.vel.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(kt / 1.944);
        st.w.set(0, 0, 0); st.thr = st.rpm = thr; st.parked = false; st.wheels = 0; st.airT = 10; st.ias = kt / 1.944;
    };
    // over Veilcrown: metres from its middle (y over the sea), heading hd degrees at 85 kt
    window.isle = (x, y, z, hd, key = "veilcrown") => {
        const s = window.__sky, E = s.epic.epicIsle(key), st = s.st, a = -hd * Math.PI / 180;
        st.pos.set(E.X + x, y, E.Z + z); st.q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); st.vel.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(85 / 1.944);
        st.w.set(0, 0, 0); st.thr = st.rpm = 0.62; st.parked = false; st.wheels = 0; st.airT = 10; st.ias = 85 / 1.944;
    };
    // the same once everything the island wants there is made
    window.isleIn = async (x, y, z, hd, key) => {
        const s = window.__sky, t = setInterval(() => isle(x, y, z, hd, key), 16);
        for (let i = 0; i < 240; i++) { await new Promise(ok => setTimeout(ok, 100)); const I = s.epic.info(); const V = s.epic.EL.views.get(key || "veilcrown"), L = V && V.creatures; if (i > 15 && !I.queue && !I.ready && V && (!L || L.state === "none" || L.state === "far" || (L.state === "on" && [...L.kinds.values()].every(k => k.kit)))) break; }
        clearInterval(t); isle(x, y, z, hd, key);
    };
    // km along the great circle from Home Key on a bearing of deg degrees, agl metres over the generated ground, heading
    // hd degrees at 85 kt, carried on at `fast` m/s more (a timer moves it every 16 ms; it stops at the next scene)
    window.away = (km, deg, agl, hd, fast) => {
        const s = window.__sky, W = s.world, p = W.along(km, deg), st = s.st, h = hd * Math.PI / 180;
        W.teleport(p, Math.max(0, W.streamedAt(p)) + agl, h, 85 / 1.944);
        st.thr = st.rpm = 0.7; st.parked = false; st.wheels = 0; st.airT = 10; st.ias = 85 / 1.944;
        const y = st.pos.y;
        window.__fast = setInterval(() => { st.pos.x += Math.sin(h) * fast * 0.016; st.pos.z -= Math.cos(h) * fast * 0.016; st.pos.y = y; st.vel.y = 0; }, 16);
    };
}
const pct = (a, p) => { const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const avg = a => a.reduce((x, y) => x + y, 0) / a.length;

(async () => {
    const srv = await serve();
    // uncapped: without these the frame rate is held at the display's
    const opts = { headless: true, args: ["--mute-audio", "--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11", "--disable-gpu-vsync", "--disable-frame-rate-limit"] };
    let browser;
    for (const channel of [process.env.SHOTS_CHANNEL, "chrome", "msedge", "chromium"].filter(Boolean)) {
        try { browser = require("./mode.js").playing("full", await chromium.launch(Object.assign({ channel }, opts))); console.log("browser:", channel); break; } catch (e) { console.log(`no ${channel}: ${e.message.split("\n")[0]}`); }
    }
    const rows = [], errors = [];
    for (const S of SETUPS.filter(S => !ONLY.length || ONLY.includes(S.throttle ? "Phone" : S.name))) {
        const ctx = await browser.newContext({ viewport: S.viewport, deviceScaleFactor: S.dpr });
        const page = await ctx.newPage();
        page.on("pageerror", e => errors.push(`${S.name}: ${e.message}`));
        // (a pipeline that failed is only said on the console, and what is not drawn costs nothing: such a run measures nothing)
        page.on("console", m => { if (m.type() === "error") errors.push(`${S.name}: console: ${m.text().split("\n")[0]}`); });
        // the graphics setting as the player would have picked it, before the game starts
        await page.addInitScript(([gfx, fx]) => localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 13, slot: 0, gfx, fx: { aa: null, ao: null, bloom: null, lens: null, clouds: null, shadows: null, trees: null, grass: null, ...fx } })), [S.gfx, FXSET]);
        await page.goto(`http://localhost:${srv.address().port}/index.html?${[NOENV && "noenv", NOCOVER && "nocover", QUERY].filter(Boolean).join("&")}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.__sky && window.__sky.ready, null, { timeout: 120000, polling: 250 });
        await page.evaluate(() => window.__sky.ready);
        await page.evaluate(placeFn);
        if (PLANE) await page.evaluate(async id => { const s = window.__sky; await s.wantModels(id); s.save.plane = id; s.spec(); s.dress(); s.respawn(); }, PLANE);
        if (EVAL) await page.evaluate(EVAL);
        // the island scenery (assets/env/) loads in the background: wait for it, so it is measured
        await page.waitForTimeout(500);
        await page.evaluate(() => window.__sky.sceneryReady && window.__sky.sceneryReady(120000));
        const info = await page.evaluate(async () => {
            const a = navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null);
            return { adapter: a && a.info ? `${a.info.vendor} ${a.info.architecture}`.trim() : "", gfx: window.__sky.save.gfx };
        });
        if (S.throttle) { const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: S.throttle }); }
        for (const [scene, run] of Object.entries(SCENES).filter(([k]) => !SCN.length || SCN.includes(k))) {
            await page.evaluate(() => { clearInterval(window.__fast); window.__sky.world.reset(); });
            await page.evaluate(`(${run.toString()})()`);
            // let it settle (shaders compile, the scenery and shadows build; longer the first time), with the resolution
            // held where it is
            await page.evaluate(async () => { (await import("/src/render/quality.js")).applyGfx(); window.__sky.AQ.t = -1e9; });
            await page.waitForTimeout(scene === "strip" || scene === "coast-low" || scene === "gen-field" ? 4000 : 1500);
            await page.evaluate(() => { window.__sky.PERF.log = []; window.__sky.GPU.log = []; });
            await page.waitForTimeout(SECS * 1000);
            const r = await page.evaluate(() => { const l = window.__sky.PERF.log, I = window.__sky.world.info(), gpu = window.__sky.GPU.log; window.__sky.PERF.log = window.__sky.GPU.log = null; return { l, gpu, state: window.__sky.state, tiles: I.drawn, mb: I.mb, queued: I.queued + I.active, made: I.made, sms: I.ms }; });
            // six numbers a frame: when, the frame's own time, the part of that in renderer.render(), draws, triangles, pixel ratio
            const N = 6, gaps = [], cpu = [], draw = [], draws = [], tris = [];
            for (let i = N; i < r.l.length; i += N) { gaps.push(r.l[i] - r.l[i - N]); cpu.push(r.l[i + 1]); draw.push(r.l[i + 2]); draws.push(r.l[i + 3]); tris.push(r.l[i + 4]); }
            const row = { setup: S.name, scene, gpu: r.gpu.length ? pct(r.gpu, 0.5) : null, gpu95: r.gpu.length ? pct(r.gpu, 0.95) : null, frames: gaps.length, fps: gaps.length / (SECS), avg: avg(gaps), p95: pct(gaps, 0.95), cpu: avg(cpu), cpu95: pct(cpu, 0.95), render: avg(draw), draws: Math.round(avg(draws)), tris: Math.round(avg(tris)), max: Math.max(...gaps), stream: r.sms, tiles: r.tiles, mb: r.mb, queued: r.queued, px: `${Math.round(S.viewport.width * r.l[5])}×${Math.round(S.viewport.height * r.l[5])}`, state: r.state };
            rows.push(row);
            if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${S.name.split(",")[0]}-${scene}.png`) }); }
            console.log(`${S.name.padEnd(31)} ${scene.padEnd(9)} ${row.avg.toFixed(2).padStart(6)} ms avg  ${row.p95.toFixed(2).padStart(6)} ms p95  GPU ${row.gpu === null ? "?" : row.gpu.toFixed(2).padStart(5)} ms (p95 ${row.gpu95 === null ? "?" : row.gpu95.toFixed(2)})  ${row.fps.toFixed(0).padStart(4)} fps  game ${row.cpu.toFixed(2).padStart(5)} ms (p95 ${row.cpu95.toFixed(2).padStart(5)}, render() ${row.render.toFixed(2).padStart(5)})  ${String(row.draws).padStart(4)} draws  ${(row.tris / 1000).toFixed(0).padStart(5)}k tris  ${row.px}  worst ${row.max.toFixed(1)} ms  tiles ${row.tiles} (${row.mb} MB, ${row.queued} to come, ${row.stream.toFixed(2)} ms a frame)${row.state !== "fly" ? "  (" + row.state + ")" : ""}`);
        }
        if (!rows.length || info.adapter) console.log(`        adapter: ${info.adapter}`);
        await ctx.close();
    }
    const out = args.find(a => a.startsWith("--json="));
    if (out) fs.writeFileSync(out.slice(7), JSON.stringify(rows, null, 1));
    console.log(errors.length ? "errors:\n  " + errors.join("\n  ") : "no page errors");
    await browser.close(); srv.close();
    process.exit(errors.length ? 1 : 0);
})();
