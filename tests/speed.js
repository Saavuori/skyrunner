// The world at speed: flies the same low tracks at a bush plane's pace and at a jet's, in real time on this machine's
// GPU, and reports the frames and how far ahead of the aircraft the world is in place (docs/PERFORMANCE.md).
//   node tests/speed.js [--webgl] [--gfx=high,balanced] [--v=45,150] [--agl=45] [--tracks=start,blank,...] [--secs=40]
//                       [--shots=dir] [--json=file]
// The aircraft is carried along each track (no pilot, so every run is the same), `agl` metres over the highest ground
// just ahead. The display's frame rate is kept (vsync), so a gap over 25 ms is a frame the player would miss.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".webp": "image/webp" };
const args = process.argv.slice(2), opt = (k, d) => (args.find(a => a.startsWith(`--${k}=`)) || `--${k}=${d}`).slice(k.length + 3);
const WEBGL = args.includes("--webgl"), GFX = opt("gfx", "high,balanced").split(","), VS = opt("v", "45,150").split(",").map(Number), AGL = +opt("agl", 45), SECS = +opt("secs", 40), SHOTS = opt("shots", ""), OUT = opt("json", ""), ONLY = opt("tracks", "").split(",").filter(Boolean);
function serve() {
    const srv = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

// tracks: corners in metres, in the home frame, or from the middle of an epic island (`isle`); or a great circle over the
// generated mainland (`km` along bearing `deg` from Home Key, heading `hd` degrees)
const TRACKS = {
    start: { home: 6 },                                             // Home Key and the islands after it, strip to strip
    veilcrown: { isle: "veilcrown", at: [[-6500, 900], [-3000, 300], [0, -600], [2500, -2600], [3300, 600], [500, 2600], [-2600, 2400], [-6000, 2500]] },
    blank: { isle: "blank", at: [[6200, -1500], [2700, 200], [300, -1000], [-2800, -1500], [-2400, 1500], [600, 1600], [2600, 2500], [800, -2700]] },
    coast: { deg: 165, hd: 175 },
    hills: { deg: 300, km: 4100, hd: 300 },
};
function flyFn() {
    // one track at v m/s for secs seconds: { frames, late woods, late ground, ... }
    window.flyTrack = async (T, v, agl, secs) => {
        const s = window.__sky, st = s.st, groundAt = (await import("/src/world/jobs.js")).groundAt, { unitToTile, tileKey } = await import("/src/world/planet.js"), wait = ms => new Promise(ok => setTimeout(ok, ms));
        s.world.reset(); s.clock = 10.5; s.respawn(); s.setWeather("fair", 5); s.setWind(0);
        let P, E = null;
        if (T.isle) { E = s.epic.epicIsle(T.isle); P = T.at.map(([x, z]) => [E.X + x, E.Z + z]); }
        else if (T.home) P = Array.from({ length: T.home }, (_, i) => { const is = s.island(i); return [is.x, is.z]; });
        else { const km = T.km || s.world.coast(500, 900, T.deg) - 1.5; s.world.teleport(s.world.along(km, T.deg), 400, T.hd * Math.PI / 180, 50); const x = st.pos.x, z = st.pos.z, h = T.hd * Math.PI / 180; P = [[x, z], [x + Math.sin(h) * 40000, z - Math.cos(h) * 40000]]; }
        let seg = 0, d = 0, y = null, x = P[0][0], z = P[0][1], hx = 0, hz = -1, km = 0;
        const place = dt => {
            // (the game moves its flat frame on under way: what it did to the aircraft is done to the track)
            const mx = st.pos.x - place.x, mz = st.pos.z - place.z;
            if (place.set && Math.hypot(mx, mz) > 1000) { for (const p of P) { p[0] += mx; p[1] += mz; } place.frames++; }
            d += v * dt; km += v * dt / 1000;
            let a = P[seg], b = P[seg + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
            while (d > L) { d -= L; seg = (seg + 1) % (P.length - 1); a = P[seg]; b = P[seg + 1]; L = Math.hypot(b[0] - a[0], b[1] - a[1]); }
            const k = d / L; x = a[0] + (b[0] - a[0]) * k; z = a[1] + (b[1] - a[1]) * k; hx = (b[0] - a[0]) / L; hz = (b[1] - a[1]) / L;
            let top = 0; for (let q = 0; q <= 450; q += 45) top = Math.max(top, groundAt(x + hx * q, z + hz * q));
            const want = top + agl; y = y === null ? want : y + Math.max(-60 * dt, Math.min(90 * dt, want - y));
            const low = Math.max(0, groundAt(x, z)) + 12; if (y < low) y = low;
            st.pos.set(x, y, z); const h = Math.atan2(-hx, -hz); st.q.set(0, Math.sin(h / 2), 0, Math.cos(h / 2)); st.vel.set(hx * v, 0, hz * v); st.w.set(0, 0, 0);
            st.thr = st.rpm = 0.6; st.fuel = 25; st.parked = false; st.wheels = 0; st.airT = 10; st.ias = v; place.x = x; place.z = z; place.set = true;
        };
        place.frames = 0;
        // held at the start until everything there is made
        for (let i = 0, quiet = 0; i < 600 && quiet < 15; i++) { d = 0; seg = 0; place(0); await wait(100); const I = s.world.info(), J = s.epic.info(); quiet = i > 30 && !I.queued && !I.active && !J.queue && !J.ready ? quiet + 1 : 0; }
        const gaps = [], late = { woods: [], ground: [], tiles: [], far: [], queue: [] }, km0 = km, made0 = s.world.info().made; let last = performance.now(), t0 = last, n = 0;
        s.PERF.log = []; const draws = [], tris = [], cpu = [];
        await new Promise(ok => { const f = now => {
            const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); if (n) gaps.push(now - last); last = now; place(dt);
            if (++n % 6 === 0) {
                // the nearest thing ahead (within 60 degrees of the nose) that should be there and is not
                const ahead = (px, pz) => { const ax = px - x, az = pz - z, D = Math.hypot(ax, az); return D < 1 || (ax * hx + az * hz) / D > 0.5 ? D : Infinity; };
                const V = E && s.epic.EL.views.get(T.isle), I = s.world.info(), J = s.epic.info();
                if (V) { let w = 9999; for (const c of V.chunks.values()) if (c.state === "asked") w = Math.min(w, ahead(c.x, c.z)); late.woods.push(w);
                    // the drawn ground tile under the aircraft: how many times the finest size it is
                    let g = 0; for (const t of V.drawn) if (t.size && x - E.X >= t.x0 && x - E.X < t.x0 + t.size && z - E.Z >= t.z0 && z - E.Z < t.z0 + t.size) g = t.size; late.ground.push(g); }
                if (!T.isle && !T.home) {
                    // the streamed ground: how many levels short of the finest the drawn tile is, under the aircraft and 1 km ahead
                    const keys = new Set(s.world.tiles().map(t => t.key)), short = (px, pz) => { const u = s.world.frame.toUnit(px, pz); for (let L = I.maxLevel; L >= 6; L--) if (keys.has(tileKey(unitToTile(u, L).tile))) return I.maxLevel - L; return 99; };
                    late.tiles.push(short(x, z)); late.far.push(short(x + hx * 1000, z + hz * 1000));
                }
                late.queue.push(I.queued + I.active + J.queue + J.ready);
            }
            if (now - t0 < secs * 1000) requestAnimationFrame(f); else ok();
        }; requestAnimationFrame(f); });
        const l = s.PERF.log; s.PERF.log = null; for (let i = 0; i < l.length; i += 6) { cpu.push(l[i + 1]); draws.push(l[i + 3]); tris.push(l[i + 4]); }
        const q = (a, p) => { if (!a.length) return null; const b = a.slice().sort((m, n) => m - n); return +b[Math.min(b.length - 1, Math.floor(p * b.length))].toFixed(2); };
        const W = late.woods, I = s.world.info();
        return { km: +(km - km0).toFixed(1), fps: +(gaps.length / secs).toFixed(1), p50: q(gaps, 0.5), p95: q(gaps, 0.95), p99: q(gaps, 0.99), worst: q(gaps, 1), over25: gaps.filter(g => g > 25).length, over50: gaps.filter(g => g > 50).length, cpu95: q(cpu, 0.95), cpuMax: q(cpu, 1), draws: q(draws, 0.95), tris: q(tris, 0.95),
            woodsNearestLate: W.length ? q(W, 0) : null, woodsLate600: W.length ? +(W.filter(w => w < 600).length / W.length).toFixed(3) : null, woodsLate1500: W.length ? +(W.filter(w => w < 1500).length / W.length).toFixed(3) : null,
            groundUnder: late.ground.length ? { p50: q(late.ground, 0.5), p95: q(late.ground, 0.95), none: late.ground.filter(g => !g).length } : null, levelsShort: late.tiles.length ? { under50: q(late.tiles, 0.5), under95: q(late.tiles, 0.95), underWorst: q(late.tiles, 1), km50: q(late.far, 0.5), km95: q(late.far, 0.95), kmWorst: q(late.far, 1), holes: late.tiles.filter(n => n === 99).length } : null, queue95: q(late.queue, 0.95), tilesMade: I.made - made0, reframed: place.frames, state: s.state };
    };
}
(async () => {
    const srv = await serve(), opts = { headless: true, args: ["--mute-audio", "--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] }, rows = [], errors = [];
    let browser; for (const channel of ["chrome", "msedge", "chromium"]) try { browser = require("./mode.js").playing("full", await chromium.launch(Object.assign({ channel }, opts))); break; } catch (e) {}
    for (const gfx of GFX) {
        const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
        page.on("pageerror", e => errors.push(`${gfx}: ${e.message}`)); page.on("console", m => { if (m.type() === "error") errors.push(`${gfx}: console: ${m.text().split("\n")[0]}`); });
        await page.addInitScript(g => localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 2, slot: 0, gfx: g })), gfx);
        await page.goto(`http://localhost:${srv.address().port}/index.html${WEBGL ? "?webgl" : ""}`, { waitUntil: "domcontentloaded" });
        await page.waitForFunction(() => window.__sky && window.__sky.ready, null, { timeout: 120000, polling: 250 }); await page.evaluate(() => window.__sky.ready);
        await page.evaluate(() => window.__sky.sceneryReady && window.__sky.sceneryReady(120000)); await page.evaluate(flyFn);
        const back = await page.evaluate(async () => (await import("/src/render/graphics.js")).usingWebGPU ? "WebGPU" : "WebGL2");
        for (const [name, T] of Object.entries(TRACKS).filter(([k]) => !ONLY.length || ONLY.includes(k))) for (const v of VS) {
            let shots = null; if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); }
            const run = page.evaluate(([T, v, a, s]) => flyTrack(T, v, a, s), [T, v, AGL, SECS]);
            const r = await run; if (SHOTS) await page.screenshot({ path: path.join(SHOTS, `${back}-${gfx}-${name}-${v}.png`) });
            const row = { back, gfx, track: name, v, ...r }; rows.push(row); console.log(JSON.stringify(row));
        }
        await page.context().close();
    }
    if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 1));
    console.log(errors.length ? "errors:\n  " + [...new Set(errors)].join("\n  ") : "no page errors"); await browser.close(); srv.close(); process.exit(errors.length ? 1 : 0);
})();
