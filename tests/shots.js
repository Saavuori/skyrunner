// Screenshots of fixed scenes, rendered on the machine's real GPU, for checking how the game looks.
//   node tests/shots.js [outDir] [--gfx=low|medium|high|ultra] [--query=surfaces=old] [--size=1280x720] [--only=name,name]
// Needs Playwright (with its full Chromium, which uses the GPU in headless mode). Writes one PNG per scene
// and prints the renderer, adapter and any page errors. The render loop is held, as in flight.test.js, and
// stepped by hand with fixed frame times, so every run renders the same frames.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.join(__dirname, "..");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".webmanifest": "application/manifest+json", ".png": "image/png",
    ".jpg": "image/jpeg", ".webp": "image/webp", ".ktx2": "image/ktx2", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".bin": "application/octet-stream", ".wasm": "application/wasm", ".hdr": "application/octet-stream" };
const args = process.argv.slice(2);
const OUT = path.resolve(args.find(a => !a.startsWith("--")) || path.join(ROOT, "tests", "shots"));
const [W, H] = (args.find(a => a.startsWith("--size=")) || "--size=1280x720").slice(7).split("x").map(Number);
const ONLY = (args.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);

function serve() {
    const srv = http.createServer((req, res) => {
        const file = path.join(ROOT, decodeURIComponent(new URL(req.url, "http://x").pathname));
        if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
        res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
        fs.createReadStream(file).pipe(res);
    });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}

// runs inside the page: step the game's own loop with fixed 1/60 s frames
function helpers() {
    let now = performance.now();
    window.SH = {
        frames(n, dt = 1 / 60) { for (let i = 0; i < n; i++) { now += dt * 1000; window.__raf(now); } },
        // free flying's scenes: in the menu, just landed at Turtle Key, or in the air near Home Key, always by daylight
        click(sel) { document.querySelector(sel).click(); },
        free(what) {
            const s = window.__sky, sv = s.save;
            s.map.close();
            Object.assign(sv, { at: "home.strip.00", plane: "runner", dest: null }); s.spec(); s.clock = 10; sv.clock = 10;
            s.free.flyNow(); s.setWeather("fair"); s.setCam("chase", true);
            if (what === "menu") { this.click("#bMenu"); this.frames(3); return; }
            if (what === "fly") { this.air({ ahead: 900, alt: 160, kt: 78, yaw: 0.5 }); this.frames(20); return; }
            sv.at = "home.strip.easy.00"; s.respawn();
            const is = s.islandOf(sv.at), rw = is.rw, st = s.st;
            Object.assign(s.meas, { kind: "landing", strip: is, past: 60, td: st.pos.clone() }); st.pos.x += rw.dx * 60; st.pos.z += rw.dz * 60; st.lastSink = 0.8; st.lastDrift = 0;
            this.frames(5); if (s.state === "fly") s.arrive(); this.frames(3);
        },
        // flown into the ground (or the sea) at v m/s, sinking `sink` m/s, `ahead` m down the strip and `off` m beside it; the picture `secs` after
        async crash(secs, v, sink, ahead, off, hr) {
            const s = window.__sky, st = s.st; s.clock = hr; s.respawn(); s.setWeather("fair", 5); s.setWind(3, 60); s.setCam("chase", true);
            for (let i = 0; i < 80; i++) { this.frames(1); await new Promise(ok => setTimeout(ok, 15)); }
            const f = new st.pos.constructor(0, 0, -1).applyQuaternion(st.q); f.y = 0; f.normalize(); st.pos.addScaledVector(f, ahead); st.pos.x -= f.z * off; st.pos.z += f.x * off;
            st.pos.y = Math.max(0, s.groundAt(st.pos.x, st.pos.z)) + 5; st.airT = 5; st.wheels = 0; st.parked = false;
            for (let i = 0; i < 200 && s.state === "fly"; i++) { st.vel.copy(f).multiplyScalar(v); st.vel.y = -sink; this.frames(1); }
            this.frames(Math.round(secs * 60));
        },
        // fly the real simulation for secs of game time, with keys held
        // the exploration map's scenes (Release 2): a new game's discoveries, or a game some way in: three islands
        // visited along flown tracks (one ending in a crash), one charted, a few sighted, and the leads they gave
        explore(mid) {
            const s = window.__sky, sv = s.save, D = s.discovery, T = s.tracks;
            s.map.close(); T.dropTrack();
            Object.assign(sv, { places: { "home.island.00": 3 }, leads: [], visited: ["home.strip.00"], tracks: [], dest: null, job: null, at: "home.strip.00" });
            D.visit(sv, "home.strip.00");
            if (mid) {
                const fly = (a, b, out, wob) => { const A = s.island(a).rw, B = s.island(b).rw; T.startTrack(A.id, { ac: "runner", wx: "fair", hr: 9 + a, job: null });
                    for (let i = 0; i <= 16; i++) { const f = i / 16; T.trackPoint(A.x + (B.x - A.x) * f + Math.sin(f * Math.PI) * wob, 250, A.z + (B.z - A.z) * f, i * 25, true, true); }
                    T.endTrack(sv, out, out === "landed" ? B.id : null); if (out === "landed") D.visit(sv, B.id); };
                fly(0, 1, "landed", 500); fly(1, 2, "landed", -600); fly(2, 3, "crashed", 700);
                D.raise(sv, "home.island.03", D.CHARTED); D.raise(sv, "home.island.04", D.SIGHTED); D.raise(sv, "home.easy.02", D.SIGHTED); D.raise(sv, "home.islet.02.0", D.SIGHTED);
                sv.at = s.island(2).rw.id;
            }
            D.settle(sv); s.saves.persist(sv);
        },
        // the deliveries' scenes: a game at a stage, on Home Key with the chain charted (a new game: only the leads),
        // nothing aboard and no destination
        career(stage) {
            const s = window.__sky, sv = s.save;
            s.map.close();
            Object.assign(sv, { job: null, dest: null, trips: 0, at: "home.strip.00", coins: 640 });
            if (stage === "new") { this.explore(false); s.refreshLand(); return; }
            sv.visited = [0, 1, 2, 3].map(k => s.island(k).rw.id); sv.leads = [{ id: s.island(9).id, from: s.island(3).rw.id }];
            for (let m = 0; m <= 8; m++) { sv.places[s.island(m).id] = m <= 3 ? 3 : 2; sv.places[s.island(s.EASY + m).id] = 2; }
            sv.places[s.island(9).id] = 1;
            s.discovery.settle(sv); s.saves.persist(sv); s.refreshLand();
        },
        // in flight to Palmera with 150 kg aboard, some way out from Home Key (the phone scenes)
        phoneFlight() {
            const s = window.__sky;
            this.career("mid"); s.clock = 10.5;
            s.delivery.go("home.strip.02"); s.delivery.load(3);
            s.respawn(); s.setWeather("fair"); this.air({ ahead: 900, alt: 160, kt: 78, yaw: 0.5 });
        },
        // the hub's Fly to list on the strip the plane stands on
        missions() { const s = window.__sky; s.clock = 12; s.respawn(); s.arrive(); document.querySelector('#hangarCard [data-tab="missions"]').click(); },
        // landed at Palmera with 150 kg for it, gently: the receipt with its breakdown
        receipt() {
            const s = window.__sky;
            this.career("mid"); s.clock = 12; s.respawn(); s.delivery.go("home.strip.02"); s.delivery.load(3);
            s.st.vel.set(0, 0, 0); s.st.lastSink = 0.6; s.st.lastDrift = 0; s.st.lastHeavy = false; s.arrive("home.strip.02");
        },
        // Home Key's test area for the scanned surfaces (src/data/surfaces.js), from the same spot and at the same hour
        // whatever draws it: spot "beach", "forest" or "field", the eye `agl` m up. Run twice, with
        // --query=surfaces=old and --query=surfaces=new, for a pair.
        async area(spot, agl, hour, wx = "fair", wet = null) {
            const s = window.__sky, is = s.island(0), rw = is.rw, H = (x, z) => Math.max(0, s.groundAt(x, z));
            s.clock = hour; s.respawn(); s.setWeather(wx); s.setWind(2, 1); this.quiet(); this.frames(2);
            await s.sceneryReady(90000);
            // the beach: from the strip's middle outwards on the side away from the hangar, to the waterline
            const out = (dx, dz) => { let d = 60; while (d < 900 && s.groundAt(is.x + dx * d, is.z + dz * d) > 0.9) d += 1; return d; };
            let at, to;
            if (spot === "field") {
                const a = -rw.len / 2 + 60, c = agl > 200 ? -420 : agl > 20 ? -90 : -9;
                at = [rw.x + rw.dx * a + rw.dz * c, rw.z + rw.dz * a - rw.dx * c]; to = [rw.x + rw.dx * 60 + rw.dz * 25, rw.z + rw.dz * 60 - rw.dx * 25];
            } else {
                // the widest beach with land rising behind it, of 48 directions
                let best = null;
                for (let k = 0; k < 48; k++) { const dx = Math.cos(k / 48 * 6.2832), dz = Math.sin(k / 48 * 6.2832), d = out(dx, dz), w = s.groundAt(is.x + dx * (d - 40), is.z + dz * (d - 40)), hi = s.groundAt(is.x + dx * (d - 160), is.z + dz * (d - 160)); if (w < 1 || w > 6) continue; const v = hi - w * 3; if (!best || v > best.v) best = { v, dx, dz, d }; }
                const { dx, dz, d } = best, up = spot === "forest" ? 62 : 6, back = spot === "forest" && agl > 20 ? (agl > 200 ? 700 : 190) : agl > 200 ? -420 : agl > 20 ? -70 : up;
                at = [is.x + dx * (d - back), is.z + dz * (d - back)];
                // along the shore, turned inland
                const turn = spot === "forest" ? 0.25 : 0.95; to = [at[0] - dx * 60 * (1 - turn * 0.6) - dz * 60 * turn, at[1] - dz * 60 * (1 - turn * 0.6) + dx * 60 * turn];
                if (agl > 20) to = [is.x + dx * (d - (spot === "forest" ? 60 : 130)), is.z + dz * (d - (spot === "forest" ? 60 : 130))];
            }
            const y = H(...at) + agl, ty = agl > 20 ? H(...to) : H(...to) + 0.4;
            // the aircraft is parked out of the way, but near enough that the detail round the camera is made
            const V = s.st.pos.constructor; s.freeCam = { pos: new V(at[0], y, at[1]), at: new V(to[0], ty, to[1]) };
            s.SCAN.wetTo = wet;
            this.frames(90); await s.sceneryReady(90000); this.frames(30);
        },
        // the aircraft low over the forest's edge there, `up` m: 3 in the hill's evening shadow, 220 above it
        async craftShade(up, hour = 17.6) {
            await this.area("forest", 1.7, hour, "fair");
            const s = window.__sky, c = s.freeCam, V = c.pos.constructor, f = new V().subVectors(c.at, c.pos).setY(0).normalize(), p = c.pos.clone().addScaledVector(f, 16);
            const y = Math.max(0, s.groundAt(p.x, p.z)) + up;
            const put = () => { s.st.pos.set(p.x, y, p.z); s.st.vel.set(0, 0, 0); s.st.w.set(0, 0, 0); s.st.q.set(0, Math.sin(0.9), 0, Math.cos(0.9)); };
            c.pos.set(p.x - f.x * 13, y + 2.5, p.z - f.z * 13); c.at.set(p.x, y, p.z);
            for (let i = 0; i < 40; i++) { put(); this.frames(1); }
            put();
        },
        key(code) { window.dispatchEvent(new KeyboardEvent("keydown", { code })); window.dispatchEvent(new KeyboardEvent("keyup", { code })); },
        air({ ahead = 600, alt = 150, kt = 75, yaw = 0, thr = 0.7 } = {}) {
            const st = window.__sky.st, V = st.pos.constructor, f = new V(0, 0, -1).applyQuaternion(st.q);
            f.y = 0; f.normalize();
            st.pos.addScaledVector(f, ahead); st.pos.y += alt;
            const a = Math.atan2(-f.x, -f.z) + yaw;
            st.q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2));
            st.vel.set(-Math.sin(a), 0, -Math.cos(a)).multiplyScalar(kt / 1.944);
            st.w.set(0, 0, 0); st.thr = st.rpm = thr; st.parked = false; st.wheels = 0; st.ias = kt / 1.944;
        },
        // on final for the destination strip: dist metres before its threshold, alt metres up
        final(dist = 1500, alt = 80, kt = 65) {
            const s = window.__sky, st = s.st, tg = s.target(), rw = s.world.fields.live(tg).rw, sg = s.appr.s, Lx = rw.dx * sg, Lz = rw.dz * sg, a = -rw.len / 2 - dist;
            st.pos.set(rw.x + Lx * a, Math.max(0, s.groundAt(rw.x, rw.z)) + alt, rw.z + Lz * a);
            const h = Math.atan2(-Lx, -Lz);
            st.q.set(0, Math.sin(h / 2), 0, Math.cos(h / 2));
            st.vel.set(Lx, -2.5 * 1.944 / kt, Lz).setLength(kt / 1.944);
            st.w.set(0, 0, 0); st.thr = st.rpm = 0.35; st.parked = false; st.wheels = 0; st.ias = kt / 1.944;
        },
        // in level flight over world point (x, z), agl metres above the ground there (or the sea), heading yaw
        // (radians, 0 = north, -z), at kt knots
        over(x, z, agl, yaw = 0, kt = 75) {
            const s = window.__sky, st = s.st;
            st.pos.set(x, Math.max(0, s.groundAt(x, z)) + agl, z);
            st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2));
            st.vel.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(kt / 1.944);
            st.w.set(0, 0, 0); st.thr = st.rpm = 0.6; st.parked = false; st.wheels = 0; st.ias = kt / 1.944;
            this.quiet();
        },
        // the streamed terrain (step 5a-3): frames until every tile the view wants is made and drawn (the workers run
        // in real time, so this waits a little between frames), the aircraft held where it is meanwhile
        async stream(max = 1500) {
            const s = window.__sky, W = s.world, st = s.st, P = st.pos.clone(), V = st.vel.clone(), Q = st.q.clone();
            let calm = 0, last = -1, i = 0;
            for (; i < max; i++) {
                this.frames(1); st.pos.copy(P); st.vel.copy(V); st.q.copy(Q);
                const d = W.info().drawn; calm = W.idle() && d && d === last ? calm + 1 : 0; last = d;
                if (calm >= 6) break;
                await new Promise(r => setTimeout(r, 15));
            }
            return i;
        },
        // away from home: km along the great circle from Home Key on a bearing of deg degrees, agl metres above the
        // generated ground there (or the sea), heading hd degrees, at kt knots; then the tiles streamed in
        async away(km, deg, agl, hd = deg, kt = 80) {
            const s = window.__sky, W = s.world, p = W.along(km, deg), st = s.st;
            W.teleport(p, Math.max(0, W.streamedAt(p)) + agl, hd * Math.PI / 180, kt / 1.944);
            st.thr = st.rpm = 0.6; st.parked = false; st.wheels = 0; st.ias = kt / 1.944;
            this.quiet();
            return this.stream();
        },
        // the streamed ground's plant models and detail textures (step 5a-4): until they have loaded (or failed), the
        // aircraft held where it is, then the tiles streamed again
        async plants(max = 60000) {
            const s = window.__sky, W = s.world, st = s.st, P = st.pos.clone(), V = st.vel.clone(), Q = st.q.clone(), t0 = Date.now();
            while (Date.now() - t0 < max) {
                this.frames(1); st.pos.copy(P); st.vel.copy(V); st.q.copy(Q);
                const i = W.info();
                if (["ready", "failed"].includes(i.flora.state) && ["ready", "failed"].includes(i.detail) && i.scans !== "loading") break;
                await new Promise(r => setTimeout(r, 50));
            }
            await this.stream();
        },
        // a spot in a family's heartland for the flora's scenes: searched along the heartland's bearing, every 40 m for
        // 30 km, for open meadow (`open`: no forest within 120 m ahead and behind) or the forest's edge (`edge`: open
        // here, the canopy 60–90 m on along the bearing); low, gentle ground. { km, deg } or the heartland itself
        spot(family, what) {
            const W = window.__sky.world, b = W.findBiome(family), at = km => W.biome(W.along(km, b.deg), 0.05);
            const ok = o => o.h > 15 && o.h < 700 && o.tundra < 0.05 && o.rock < 0.1 && o.beach < 0.05 && o.w[["tropical", "temperate", "boreal", "arid"].indexOf(family)] > 0.85;
            for (let km = b.km - 15; km < b.km + 15; km += 0.04) {
                const a = at(km);
                if (!ok(a) || a.forest > 0.03) continue;
                if (what === "open" && [-0.12, -0.06, 0.06, 0.12].every(d => at(km + d).forest < 0.05 && Math.abs(at(km + d).h - a.h) < 6)) return { km, deg: b.deg };
                if (what === "edge" && at(km + 0.03).forest < 0.5 && at(km + 0.075).forest > 0.9 && Math.abs(at(km + 0.07).h - a.h) < 8) return { km, deg: b.deg };
            }
            return b;
        },
        // the generated world's settlements (step 5a-5): the place nearest the gateway (or a biome family's heartland)
        // that pick accepts, landed at (visited, its leads heard), the plane on its strip, the place built and its
        // models loaded
        async genPlace(pick, family = null) {
            const s = window.__sky, W = s.world, gw = await W.fields.gateway();
            let at = gw.u;
            if (family) { const b = W.findBiome(family); at = W.along(b.km, b.deg); }
            return W.fields.find(at, 60, pick) || gw;
        },
        async genAt(pl, { clock = 10.5 } = {}) {
            const s = window.__sky, W = s.world, sv = s.save;
            W.debug(false); s.clock = clock; s.map.close();
            Object.assign(sv, { at: pl.rw.id, dest: null, job: null });
            s.discovery.visit(sv, pl.rw.id);
            s.respawn(); s.setWeather("fair"); s.setWind(2, 0.5);
            await s.sceneryReady(60000);
            const t0 = Date.now();
            while (Date.now() - t0 < 40000) {
                this.frames(1);
                const n = W.fields.info().near.find(e => e.id === pl.id);
                if (n && !n.fallback) break;
                await new Promise(r => setTimeout(r, 50));
            }
            await this.plants();
            return pl;
        },
        // the orbit camera behind the parked plane, looking past it at the place's houses (turned off that line by
        // skew radians so the strip shows too)
        townCam(pl, { dist = 60, pitch = 0.3, skew = 0.45 } = {}) {
            const s = window.__sky, P = s.st.pos, q = s.st.q, L = s.world.fields.live(pl);
            // the plane's forward (0, 0, -1) turned by q, level
            const fx = -2 * (q.x * q.z + q.w * q.y), fz = -(1 - 2 * (q.x * q.x + q.y * q.y)), fl = Math.hypot(fx, fz) || 1;
            const f = [fx / fl, fz / fl], r = [-f[1], f[0]];
            let vx = L.x - P.x, vz = L.z - P.z; const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
            s.setCam("orbit", true);
            Object.assign(s.cam.orbit, { yaw: Math.atan2(-(vx * r[0] + vz * r[1]), vx * f[0] + vz * f[1]) + skew, pitch, dist });
            this.frames(40);
        },
        // the ground cover round the camera (world/groundcover.js): frames until every cell in reach is made, the
        // aircraft held where it is
        cover(max = 400) {
            const s = window.__sky, st = s.st, P = st.pos.clone(), V = st.vel.clone(), Q = st.q.clone();
            let last = -1, calm = 0;
            for (let i = 0; i < max && calm < 4; i++) { this.frames(1); st.pos.copy(P); st.vel.copy(V); st.q.copy(Q); const c = s.world.cover.info().cells; calm = c === last ? calm + 1 : 0; last = c; }
        },
        // Veilcrown (src/data/epic.js), everything wanted there made and loaded: a camera of its own at (x, y, z) from the
        // island's middle, y over the sea, looking at (tx, ty, tz), with the aircraft out of sight below it unless
        // `plane`: how far ahead of the camera it flies
        // Veilcrown's climb out of Landfall, flown (held) as a player flies it, seen by the chase camera `secs` after the brakes
        // are let go: from the north end of the strip, south, up at 4 m/s
        async climbout(secs, clock = 10) {
            await this.isle([-3560, 40, 250], [-3540, 8, 700], { clock });
            const s = window.__sky, st = s.st, E = s.epic.epicIsle("veilcrown"), rw = E.D.places[0], hd = rw.hdg * Math.PI / 180, dx = Math.sin(hd), dz = -Math.cos(hd), ground = E.C.ground(rw.x, rw.z);
            s.freeCam = null; document.body.classList.remove("noui"); s.setCam("chase", true); let t = 0;
            const put = () => {
                const v = Math.min(30, 3 * t), along = -260 + (t < 10 ? 1.5 * t * t : 150 + 30 * (t - 10)), up = Math.min(80, Math.max(0, t - 9) * 4.5);
                st.pos.set(E.X + rw.x + dx * along, ground + 1.2 + up, E.Z + rw.z + dz * along); st.q.set(0, Math.sin(-hd / 2), 0, Math.cos(-hd / 2)); st.vel.set(dx * v, up > 0 && up < 80 ? 4.5 : 0, dz * v); st.w.set(0, 0, 0);
                st.thr = st.rpm = 1; st.parked = false; st.wheels = up > 0 ? 0 : 3; st.airT = up; st.ias = v; st.fuel = 50; s.state = "fly";
            };
            s.setCam("chase", true);
            for (let i = 0; i < secs * 60; i++) { t = i / 60; put(); this.frames(1); if (i % 4 === 0) await new Promise(r => setTimeout(r, 3)); }
            put(); this.quiet();
        },
        // the nearest herd of a kind to (x, z) from the middle of Veilcrown, seen from `far` m off (the eye `up` m over it)
        async herd(kind, x, z, far, up, { clock = 10, from = 0.6, secs = 6, key = "veilcrown" } = {}) {
            await this.isle([x + Math.sin(from) * far, -up, z + Math.cos(from) * far], [x, -1.5, z], { clock, key });
            const s = window.__sky, W = s.epic.EL.views.get(key).creatures.W;
            const H = W.herds.filter(h => h.id === kind).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
            const E = s.epic.epicIsle(key), y = Math.max(E.C.ground(H.x, H.z), E.C.water(H.x, H.z) ?? 0, 0), flat = Math.sqrt(far * far - up * up);
            await this.isle([H.x + Math.sin(from) * flat, y + up, H.z + Math.cos(from) * flat], [H.x, y + 1.5, H.z], { clock, secs, hold: true, key });
            const c = s.freeCam.pos, d = H.all.map(a => Math.hypot(a.x + E.X - c.x, a.y - c.y, a.z + E.Z - c.z)).sort((p, q) => p - q);
            console.log(`${kind}: ${d.length} of the herd, nearest ${d[0] | 0} m, middle ${d[d.length >> 1] | 0} m`);
        },
        // one of an island's small animals, from `off` (m)
        async critter(model, i, off, o) {
            const V = () => __sky.epic.EL.views.get(o.key), E = __sky.epic.epicIsle(o.key), L = E.D.life.find(l => l.model === model);
            await this.isle([L.at[0] + 60, E.C.ground(...L.at) + 60, L.at[1] + 60], [L.at[0], Math.max(0, E.C.ground(...L.at)), L.at[1]], o);
            const g = V().life.groups.find(q => q.L.model === model), A = g.me.geometry.attributes.aI, x = A.getX(i) - E.X, y = A.getY(i), z = A.getZ(i) - E.Z;
            console.log(V().life.groups.map(q => q.L.model + " " + q.n + "/" + q.L.n).join(", "));
            await this.isle([x + off[0], y + off[1], z + off[2]], [x, y + 0.3, z], o);
        },
        async horizon(from, to, wx, cockpit, km = 0, clock = 10) {
            const s = window.__sky, E = s.epic.epicIsle(to), b = typeof from === "number" ? from * Math.PI / 180 : null;   // (a number: the camera on that bearing from the island)
            const F = from === "home" ? { X: 0, Z: 0, D: { R: 0 } } : b !== null ? { X: E.X + Math.sin(b) * 30000, Z: E.Z - Math.cos(b) * 30000, D: { R: 0 } } : s.epic.epicIsle(from), d = Math.hypot(E.X - F.X, E.Z - F.Z), ux = (E.X - F.X) / d, uz = (E.Z - F.Z) / d;
            // (off Home Key: 1.2 km out on the way; from a big island: from the sea beside it, so that nothing of its own is in the way)
            const x = from === "home" ? ux * 1200 : F.X - uz * (F.D.R + 600), z = from === "home" ? uz * 1200 : F.Z + ux * (F.D.R + 600);
            // (km: that far off its shore, on the way there)
            if (km) return this.isle([-ux * (km * 1000 + E.D.R), 300, -uz * (km * 1000 + E.D.R)], [0, 300, 0], { key: to, wx, clock });
            if (!cockpit) return this.isle([x - E.X, 300, z - E.Z], [0, 300, 0], { key: to, wx });
            const st = s.st; s.clock = 10; s.respawn(); s.setWeather(wx); s.setWind(2, 1); s.setCam("cockpit", true);
            const hd = Math.atan2(-ux, -uz), step = () => { st.pos.set(ux * 1500, 220, uz * 1500); st.q.set(0, Math.sin(hd / 2), 0, Math.cos(hd / 2)); st.vel.set(ux * 45, 0, uz * 45); st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 10; st.thr = st.rpm = 0.7; this.frames(1); };
            for (let i = 0; i < 200; i++) { step(); if (s.epic.EL.views.get(to)) break; await new Promise(r => setTimeout(r, 20)); }
            await s.epic.ready(step, 90000); await s.sceneryReady(60000); await s.epic.ready(step, 60000);
            for (let i = 0; i < 60; i++) step();
            this.quiet();
        },
        // the camera and the aircraft T s on from eye toward at at 49 m/s, a new flight counted from the start: for what comes
        // to an aircraft under way (the birds' meetings)
        async meet(key, eye, at, T, clock, crowns = 0) {
            await this.isle(eye, at, { key, clock, plane: 14 });
            const s = window.__sky, p = s.freeCam.pos, q = s.freeCam.at, d = q.clone().sub(p).setY(0).normalize();
            this.fly = st => { st.parked = true; this.fly = null; }; this.step();
            for (let i = 0; i < T * 60; i++) { p.addScaledVector(d, 49 / 60); q.addScaledVector(d, 49 / 60); this.step(); if (i % 30 === 0) await new Promise(r => setTimeout(r, 5));
                // (and from `crowns` s on the director's turn is given to the birds, as soon as there are woods ahead)
                if (crowns && i >= crowns * 60 && i % 20 === 0) { const I = s.epic.epicIsle(key), st = s.st, P = (await import("/src/life/encounters.js")).PLUGS.get("birds"); if (P && P.start({ x: st.pos.x - I.X, y: st.pos.y, z: st.pos.z - I.Z, vx: d.x * 49, vy: 0, vz: d.z * 49, speed: 49 }, key)) crowns = 0; }
            }
        },
        async isle(p, t, { clock = 10, wx = "fair", fov = 62, plane = 0, hold = false, key = "veilcrown", secs = 0 } = {}) {
            const s = window.__sky, st = s.st, E = key === "home" ? { X: 0, Z: 0, C: { ground: () => 0 } } : s.epic.epicIsle(key), C = st.pos.constructor;
            s.world.debug(false); s.clock = clock; if (!hold) { s.respawn(); s.setWeather(wx); s.setWind(2, 1); s.setCam("chase", true); }
            const eye = new C(E.X + p[0], p[1], E.Z + p[2]), at = new C(E.X + t[0], t[1], E.Z + t[2]), d = at.clone().sub(eye).normalize();
            // (heights under 0: that far over the ground there)
            for (const v of [eye, at]) if (v.y < 0) v.y = E.C.ground(v.x - E.X, v.z - E.Z) - v.y;
            d.copy(at).sub(eye).normalize();
            const pin = () => {
                st.pos.copy(eye).addScaledVector(d, plane || -12); if (!plane) st.pos.y -= 1000;
                st.q.setFromRotationMatrix(new s.camera.matrix.constructor().lookAt(eye, at, new C(0, 1, 0))); st.vel.copy(d).multiplyScalar(40); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.fuel = 50; if (this.fly) this.fly(st);
            };
            s.freeCam = { pos: eye, at, fov }; document.body.classList.add("noui");
            const step = () => { pin(); s.state = "pinned"; this.frames(1); };
            step(); await s.sceneryReady(60000);
            for (let i = 0; i < 400 && key !== "home"; i++) { step(); await new Promise(r => setTimeout(r, 20)); if (s.epic.EL.views.size) break; }
            await s.epic.ready(step, 90000); await s.sceneryReady(60000); await s.epic.ready(step, 60000);
            // (the great animals' files, where some live here: src/life/creatures.js)
            const V = key === "home" ? s.nearby.get("isle 0") : s.epic.EL.views.get(key), L = V && V.creatures;
            for (let i = 0; i < 600 && L && (L.state === "asked" || (L.state === "on" && [...L.kinds.values()].some(k => !k.kit))); i++) { step(); await new Promise(r => setTimeout(r, 25)); }
            const I = V && V.iceLife && V.iceLife.creatures;
            for (let i = 0; i < 600 && I && (I.state === "far" && V.near < 2500 || I.state === "asked" || (I.state === "on" && [...I.kinds.values()].some(k => !k.kit))); i++) { step(); await new Promise(r => setTimeout(r, 25)); }
            for (let i = 0; i < 40 + secs * 60; i++) { step(); if (i % 4 === 0) await new Promise(r => setTimeout(r, 5)); }
            this.quiet(); this.step = step;
        },
        // the places to come upon and the shores' life (src/data/sights.js): the camera at p, looking at t, both [x, metres over
        // the ground or the sea there, z] from the island's middle (inside: over the place's floor), with the island made and
        // everything on it in; o.animal: [entry of SHORE, side, up, ahead]: that near to its first animal that is out
        async sight(key, p, t, o = {}) {
            const s = window.__sky, S = s.world.sights, st = s.st, C = st.pos.constructor, I = S.sightIsle(key), { clock = 10, wx = "fair", fov = 62, secs = 1 } = o;
            s.world.debug(false); s.clock = clock; s.respawn(); s.setWeather(wx); s.setWind(2, 1); s.setCam("chase", true); document.body.classList.add("noui");
            const over = q => { const g = Math.max(0, I.ground(q[0], q[2])); let y = g; if (o.inside) for (const T of S.placesOf(key)) { const f = S.placeFloor(T, q[0], q[2]); if (f !== null) y = Math.max(y, f); } return new C(I.X + q[0], y + q[1], I.Z + q[2]); };
            let eye = over(p), at = over(t); const cam = () => { s.freeCam = { pos: eye, at, fov }; }; cam();
            const step = () => { st.pos.set(eye.x, eye.y - 1000, eye.z); st.vel.set(0, 0, 0); st.w.set(0, 0, 0); st.fuel = 50; st.airT = 10; st.parked = false; s.state = "pinned"; this.frames(1); };
            step(); await S.ready(); await s.sceneryReady(90000);
            if (typeof key === "string") { for (let i = 0; i < 400; i++) { step(); await new Promise(r => setTimeout(r, 20)); if (s.epic.EL.views.get(key)) break; } await s.epic.ready(step, 90000); }
            for (let i = 0; i < 40 + secs * 60; i++) { step(); if (i % 4 === 0) await new Promise(r => setTimeout(r, 5)); }
            await s.sceneryReady(60000);
            if (o.animal) {
                // (it is held where it stands: a camera that comes as near as this would have sent it home)
                const [id, side, up, ahead] = o.animal, L = S.SL.shores.get(id); if (!L) return; const A = L.sim.all.find(q => q.out > 0.9 && !q.up) || L.sim.all[0]; L.sim.still = 99; L.sim.seen = null;
                const f = [Math.sin(A.hd), Math.cos(A.hd)]; eye = new C(I.X + A.x + f[0] * ahead + f[1] * side, A.y + up, I.Z + A.z + f[1] * ahead - f[0] * side); at = new C(I.X + A.x, A.y + (o.aim || 0.06), I.Z + A.z); cam(); s.camera.near = 0.05; s.camera.updateProjectionMatrix();
                const keep = { ...A }; for (let i = 0; i < 6; i++) { L.sim.still = 99; Object.assign(A, keep); step(); } s.camera.near = 1; s.camera.updateProjectionMatrix();
            }
            this.quiet(); this.step = step; const i = S.info(); delete i.animals; console.log("sight " + JSON.stringify(i));
        },
        // the islands' trees and palms as you see them near (LOD0), in the middle distance (LOD1) and far away (the card), side by
        // side in the same light and the colours of the number `tint`, up in the sky; only: those in flower then
        async nearFar(tint, only = false, clock = 10) {
            const s = window.__sky, F = await import("/src/world/flora.js"), K = await import("/src/world/envkit.js"), N = (await import("/src/world/scatter.js")).PLANT_NAMES, T = await import("three"), P = (await import("/src/data/scenery.js")).PLANTS, scene = (await import("/src/render/graphics.js")).scene;
            s.clock = clock; s.respawn(); s.setWeather("fair"); s.setCam("chase", true); await s.sceneryReady(60000);
            const names = N.map((n, k) => [n, k]).filter(([, k]) => !only || F.bloomOf(k, tint)), across = only ? 2 : 4, c = 20, rows = Math.ceil(names.length / across), G = new T.Group(), Y = 1200, Z = 9000, D = 900;
            names.forEach(([n, k], i) => {
                const kit = K.kit(n), col = F.plantColour(k, tint, [0, 0, 0, 0]), sc = c * 0.92 / F.FL.imp.size[k], y = Y + (rows / 2 - 1 - Math.floor(i / across)) * c;
                for (let j = 0; j < 3; j++) {
                    const x = ((i % across) * 3 + j - across * 1.5 + 0.5) * c;
                    if (j === 2) { const p = F.impostorProbe(k, x, y, Z, 0, F.FL.imp, true, col); p.geometry.attributes.aP.array[3] *= sc; G.add(p); continue; }
                    for (const [mk, g] of F.modelAt(kit, P[n].lod1 !== false ? j : 0)) {
                        const mat = kit.mats.get(mk), me = new T.InstancedMesh(g, mat, 1); me.setMatrixAt(0, new T.Matrix4().makeScale(sc, sc, sc).setPosition(x, y, Z));
                        me.setColorAt(0, mat.alphaTest > 0 ? new T.Color().fromArray(col) : new T.Color().setScalar(col[3])); me.frustumCulled = false; G.add(me);
                    }
                }
            });
            scene.add(G);
            const at = new T.Vector3(0, Y, Z), fov = 2 * Math.atan(Math.max(rows * c / 2, across * 1.5 * c / 1.7778) / D) * 57.2958;
            s.freeCam = { pos: at.clone().add(new T.Vector3(0, 0, D)), at, fov: fov * 1.03 }; document.body.classList.add("noui"); this.frames(4); this.quiet();
        },
        // the trunks of the islands' and the land's trees, their leaves left out, `across` in a row and seen from a man's height; part: which row
        async trunks(part, across = 7, clock = 10) {
            const s = window.__sky, K = await import("/src/world/envkit.js"), T = await import("three"), scene = (await import("/src/render/graphics.js")).scene;
            const N = [...(await import("/src/world/scatter.js")).PLANT_NAMES, ...(await import("/src/data/biomes.js")).KINDS.map(k => k.model)].filter((n, i, a) => a.indexOf(n) === i && /^(tree_|palm_|mangrove)/.test(n));
            s.clock = clock; s.respawn(); s.setWeather("fair"); s.setCam("chase", true); await s.sceneryReady(60000); for (const n of N) K.wantKit(n);
            for (let i = 0; i < 200 && N.some(n => !K.kit(n)); i++) await new Promise(ok => setTimeout(ok, 50));
            const names = N.filter(n => K.kit(n)).slice(part * across, (part + 1) * across), G = this.trunkRow = (this.trunkRow && scene.remove(this.trunkRow), new T.Group()), Y = 1200, Z = 9000, c = 4.2;
            console.log("trunks " + names.join(" "));
            names.forEach((n, i) => { const kit = K.kit(n); for (const [mk, g] of kit.lods[0]) { const mat = kit.mats.get(mk); if (mat.alphaTest > 0) continue; const me = new T.InstancedMesh(g, mat, 1); me.setMatrixAt(0, new T.Matrix4().makeTranslation((i - (names.length - 1) / 2) * c, Y, Z)); me.setColorAt(0, new T.Color(1, 1, 1)); me.frustumCulled = false; me.castShadow = me.receiveShadow = true; G.add(me); } });
            scene.add(G);
            const at = new T.Vector3(0, Y + 2.7, Z); s.freeCam = { pos: new T.Vector3(3, Y + 1.8, Z - 13), at, fov: 56 }; document.body.classList.add("noui"); this.frames(30); this.quiet();
        },
        // beside an animal of The Blank: the camera `off` [m to its left, up, ahead] from the one `pick` picks (the nth of its
        // species), looking at it, once the island there is made; aim: how high on it (× its height)
        async beside(species, nth, off, o = {}) {
            const s = window.__sky, key = "blank"; o = { key, ...o };
            if (!s.epic.EL.views.get(key) || !s.epic.EL.views.get(key).creatures.W) await this.isle([1500, 160, -100], [1050, 60, 400], o);
            const W = s.epic.EL.views.get(key).creatures.W, L0 = W.agents.filter(x => x.id === species), a = typeof nth === "function" ? L0.find(nth) || L0[0] : L0[nth], S = Math.sin(a.hd), C = Math.cos(a.hd), at = () => [a.x, a.y + a.k.height_m * (o.aim ?? 0.5), a.z];
            const p = [a.x + C * off[0] + S * off[2], a.y + off[1], a.z - S * off[0] + C * off[2]], g = W.haunt ? s.epic.epicIsle(key).C.ground(p[0], p[2]) : 0; if (p[1] < g + 1.5) p[1] = g + 1.5;
            await this.isle(p, at(), { ...o, hold: true }); if (o.track !== false) { const E = s.epic.epicIsle(key); for (let i = 0; i < 6; i++) { const q = at(); s.freeCam.at.set(E.X + q[0], q[1], E.Z + q[2]); this.step(); } }
            for (let i = 0; i < 80; i++) { this.step(); await new Promise(r => setTimeout(r, 10)); } this.quiet();
        },
        // the jet: on Home Key's strip, or `alt` metres up beside it at kt knots, climbing vs m/s, held there while the frames run
        jet({ id = "jet", bank = 0, alt = 0, kt = 0, vs = 0, flaps = 0, thr = 0.7, clock = 10.5, cam = "orbit", orbit = {}, n = 150 } = {}) {
            const s = window.__sky, st = s.st, v = kt / 1.944; s.clock = clock; s.save.plane = id; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setCam(cam, true); if (cam === "orbit") Object.assign(s.cam.orbit, orbit);
            if (!alt) { this.frames(60); this.quiet(); return; }
            const { rw } = s.islandOf(s.save.at), yaw = Math.atan2(-rw.dx, -rw.dz), a = Math.asin(vs / v) + (kt < 90 ? 0.03 : 0.01); st.flaps = st.flapPos = flaps; st.gear = st.gearTo = kt > 128 ? 0 : 1; st.rpm = Math.max(thr, flaps > 1 ? 0.22 : 0); st.appr = flaps > 1 && thr < 0.05 ? 1 : 0;
            for (let i = 0; i < n; i++) {
                const d = (i - n) * v / 60 - 380; st.pos.set(rw.x + rw.dx * d, rw.elev + alt + vs * (i - n) / 60, rw.z + rw.dz * d); st.q.set(Math.sin(a / 2) * Math.cos(yaw / 2), Math.cos(a / 2) * Math.sin(yaw / 2), -Math.sin(a / 2) * Math.sin(yaw / 2), Math.cos(a / 2) * Math.cos(yaw / 2)); if (bank) st.q.multiply(st.q.clone().set(0, 0, Math.sin(bank / 2), Math.cos(bank / 2)));
                st.vel.set(rw.dx * v, vs, rw.dz * v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.ias = st.was = v; st.law = 1; st.thr = thr; st.fuel = s.SP.cap * 0.8; this.frames(1);
            }
            this.quiet();
        },
        // a dolphin or a whale of the school `id` (src/data/creatures.js SEA_LIFE.always): the camera `off` [m to its left, over the water,
        // ahead] from the nth, looking at `aim` in the same terms, once it is `frame` of the way through `clip` (none: swimming, `deep` m down;
        // a list: one after another at those depths). shadow: the aircraft flies level so that its shadow falls there, shadow[3] m up
        async sea(id, nth, off, { aim = [0, 0, 0], clip = null, frame = 0.5, deep = null, clock = 10, wx = "fair", fov = 50, more = 0, shadow = null } = {}) {
            const s = window.__sky, q = s.creatureData.SEA_LIFE.always.find(x => x.id === id), [x, z] = q.at;
            await this.isle([x + 60, 40, z + 60], [x, 0, z], { key: "home", clock, wx, hold: false });
            const pause = ms => new Promise(r => setTimeout(r, ms)), W = () => s.sealife.W, find = () => W() && W().groups.find(g => g.id === id);
            for (let i = 0; i < 900; i++) { this.step(); await pause(20); const g = find(), k = g && s.sealife.V.creatures.kinds.get(q.species); if (k && k.kit && k.kit.whole !== 1) { if (i > 40) break; } }
            const g = find(), a = g.all[Math.min(nth, g.all.length - 1)], I = s.sealife.V.isle, cam = s.freeCam;
            if (g.whale) W().rise(g); g.leapT = 1e9; a.trick = null;
            const put = o => { const S = Math.sin(a.hd), c = Math.cos(a.hd); return [a.x + I.X + c * o[0] + S * o[2], o[1], a.z + I.Z - S * o[0] + c * o[2]]; };
            const look = () => { cam.pos.set(...put(off)); cam.at.set(...put(aim)); cam.fov = fov; if (deep !== null) { for (const [j, b] of g.all.entries()) { b.deep = b.want = Array.isArray(deep) ? deep[j % deep.length] : deep * (1 + 0.15 * (b.lag || 0)); b.next = 99; b.shot = b.shot && null; } } };
            if (shadow) { const sun = (await import(new URL("src/render/sea.js", location.href).href)).sunDir(); this.fly = st => { const p = put(shadow), k = shadow[3] / sun.y; st.pos.set(p[0] + sun.x * k, shadow[3], p[2] + sun.z * k); st.q.set(0, Math.sin((a.hd + Math.PI) / 2), 0, Math.cos((a.hd + Math.PI) / 2)); }; }
            for (let i = 0; i < 90; i++) { look(); this.step(); await pause(8); }
            if (clip) { a.deep = 0.3; W().shot(a, clip); for (let i = 0; i < 1500 && a.shot === clip && a.frame / a.clip.frames < frame; i++) { look(); this.step(); if (i % 4 === 0) await pause(4); } }
            for (let i = 0; i < more * 60; i++) { look(); this.step(); }
            this.fly = null; this.quiet(); const L = s.sealife.cost; console.log(`${id}: ${L.drawn} drawn, ${L.draws} draws, ${L.triangles} triangles`);
        },
        // the flying boat afloat among the dolphins of Home Key: they come to it; from beside it
        async seaBoat({ secs = 45, orbit = { yaw: 0.8, pitch: 0.25, dist: 12 } } = {}) {
            const s = window.__sky, q = s.creatureData.SEA_LIFE.always[0].at; await this.sea("home.sea.dolphin", 0, [20, 12, 20]); s.freeCam = null; s.state = "fly";
            this.boat({ x: q[0] + 120, z: q[1] + 60, secs: 1, orbit }); const st = s.st;
            const near = () => s.sealife.W ? Math.min(...s.sealife.W.agents.filter(a => !a.gone).map(a => Math.hypot(a.x + s.sealife.V.isle.X - st.pos.x, a.z + s.sealife.V.isle.Z - st.pos.z))) : 1e9;
            for (let i = 0; i < secs * 60 && !(i > 900 && near() < 7 && s.sealife.W.agents.some(a => !a.gone && a.shot === "surface" && a.frame / a.clip.frames > 0.4 && Math.hypot(a.x + s.sealife.V.isle.X - st.pos.x, a.z + s.sealife.V.isle.Z - st.pos.z) < 11)); i++) { this.frames(1); if (i % 8 === 0) await new Promise(r => setTimeout(r, 2)); }
            this.quiet(); console.log(`nearest dolphin ${near().toFixed(1)} m from the boat`);
        },
        // from its seat: the dolphin that comes to look at the pilot, its head out of the water
        async seaLook() {
            await this.seaBoat({ secs: 20 }); const s = window.__sky, st = s.st, I = () => s.sealife.V.isle, one = () => s.sealife.W && s.sealife.W.agents.find(a => !a.gone && a.peek === 1);
            for (let i = 0, up = 0; i < 90 * 60 && up < 90; i++) { this.frames(1); if (one()) up++; if (i % 8 === 0) await new Promise(r => setTimeout(r, 2)); }
            const a = one(); if (!a) { console.log("no dolphin looked"); return; }
            s.freeCam = { pos: st.pos.clone(), at: st.pos.clone(), fov: 45 }; s.freeCam.pos.y += 1.6; s.freeCam.at.set(a.x + I().X, a.sea + 0.5, a.z + I().Z); const to = s.freeCam.at.clone().sub(s.freeCam.pos); to.y = 0; s.freeCam.pos.addScaledVector(to.normalize(), 1.6);
            this.frames(2); this.quiet(); console.log(`a dolphin looks from ${Math.hypot(a.x + I().X - st.pos.x, a.z + I().Z - st.pos.z).toFixed(1)} m`);
        },
        // beside one of the big lizards, as beside() but on Home Key too (key "home") and as low as a crouching visitor; foot: someone
        // stands `foot` m in front of its nose, for `wait` s before the picture; clip: what it is doing in the picture, `frame` of the
        // way through; aim as [m to its left, up, ahead] of its middle
        async lizard(species, nth, off, { key = "home", aim = [0, 0.25, 0], foot = 0, wait = 0, clip = null, frame = 0.4, clock = 10, fov = 45 } = {}) {
            const s = window.__sky, view = () => key === "home" ? s.nearby.get("isle 0") : s.epic.EL.views.get(key), q = key === "home" ? [-157, 353] : s.epic.epicIsle(key).D.haunts[{ blank: "barslope", veilcrown: "dryslope" }[key]].at;
            await this.isle([q[0] + 30, 90, q[1] + 30], [q[0], 5, q[1]], { key, clock });
            const V = view(), W = V.creatures.W, a = W.agents.filter(x => x.id === species)[nth], put = o => { const S = Math.sin(a.hd), c = Math.cos(a.hd); return [a.x + c * o[0] + S * o[2], a.y + o[1], a.z - S * o[0] + c * o[2]]; };
            if (foot) { const f = put([0, 0, a.k.length_m * 0.4 + foot]); W.foot = { x: f[0], z: f[2] }; for (let i = 0; i < wait * 20; i++) W.step(0.05, null); }
            const pose = () => { if (clip) { a.clip = a.k.clip[clip]; a.frame = a.clip.frames * frame; a.last = null; a.fade = 1; a.wait = 99; a.v = 0; } }; pose();
            const p = put(off), g = V.isle.C.ground(p[0], p[2]) + 0.35; if (p[1] < g) p[1] = g; await this.isle(p, put(aim), { key, clock, fov, hold: true });
            for (let i = 0; i < 120; i++) { pose(); this.step(); await new Promise(r => setTimeout(r, 10)); } W.foot = null; this.quiet();
            const L = V.creatures.cost; console.log(`${species}: ${L.drawn} drawn, ${L.draws} draws, ${L.triangles} triangles`);
        },
        // the flying boat (the Tide Runner): on the open sea as afloat() below, its hull in the water. o.stick: the elevator
        boat({ wind = 0, from = 0.6, wx = "fair", kt = 0, yaw = 0, thr = 0, secs = 4, clock = 10.5, x = 0, z = 2500, stick = 0, orbit = {}, more = 40 } = {}) {
            const s = window.__sky, st = s.st;
            s.clock = clock; s.save.plane = "tide"; s.save.up.floats = 0; s.spec(); s.dress(); s.respawn(); s.setWeather(wx); s.setWind(wind, from);
            st.pos.set(x, 0.62, z); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(kt / 1.944);
            st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 0; st.ias = kt / 1.944; st.flaps = 0; st.gear = st.gearTo = 0;
            for (const k in s.keys) delete s.keys[k];
            const run = n => { for (let i = 0; i < n; i++) { st.thr = thr; s.stick.y = stick; this.frames(1); } };
            run(secs * 60); s.setCam("orbit", true); Object.assign(s.cam.orbit, orbit); run(more); s.stick.y = 0; this.quiet();
        },
        // a touchdown at 55 kt, 1.2 m/s down, on a strip of surface `surf` (or on rw), seen `t` s after the wheels meet it
        touch({ surf, rw, t = 0.4, low = false }) {
            const s = window.__sky, st = s.st;
            if (!rw) { let k = 0; while (k < 60 && !(s.island(k).rw && s.island(k).rw.surf === surf)) k++; s.clock = 11; s.save.at = s.island(k).rw.id; s.respawn(); s.setWeather("fair"); s.setWind(2, 1); this.frames(1); rw = s.island(k).rw; }
            const a = -rw.len / 2 + 60, x = rw.x + rw.dx * a, z = rw.z + rw.dz * a, y = Math.atan2(-rw.dx, -rw.dz);
            this.over(x, z, 2.1, y, 55); st.vel.y = -1.2; st.thr = st.rpm = 0; st.airT = 5; s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.2, pitch: low ? 0.3 : 0.14, dist: 15 });
            const was = s.touch.TOUCH.bursts; let i = 0; for (; i < 300 && s.touch.TOUCH.bursts === was; i++) { st.thr = 0; this.frames(1); }
            if (low) { s.save.gfx = "low"; s.applyGfx(); }
            for (let k = 0; k < t * 60; k++) { st.thr = 0; this.frames(1); }
            this.quiet(); console.log(`sight touch ${s.touch.TOUCH.kind}: ${s.touch.now()} puffs, ${s.touch.TOUCH.bursts - was} bursts, ${s.state}`);
        },
        // the same on the open sea, on floats or in the flying boat
        alight({ t = 0.4, tide = false, orbit = { yaw: 2.2, pitch: 0.14, dist: 15 } }) {
            const s = window.__sky, st = s.st, n = s.touch.TOUCH.splashes; s.save.at = "home.strip.00";
            if (tide) this.boat({ wind: 3, secs: 0.1, more: 0 }); else this.afloat({ wind: 3, secs: 0.1 });
            this.over(0, 2500, tide ? 3.4 : 3.2, 0.6, 56); st.gear = st.gearTo = 0; st.vel.y = -0.7; st.airT = 5; st.afloat = 0; st.thr = st.rpm = 0; s.setCam("orbit", true); Object.assign(s.cam.orbit, orbit);
            let i = 0; for (; i < 300 && !st.afloat; i++) { st.thr = 0; this.frames(1); }
            for (let k = 0; k < t * 60; k++) { st.thr = 0; this.frames(1); }
            this.quiet(); console.log(`sight alight: ${s.touch.now()} puffs, ${s.touch.TOUCH.splashes - n} splashes, ${JSON.stringify(s.sea.fx())}, ${s.state}`);
        },
        // the longest beach of Home Key (world/shelf.js): its bearing from the island's middle, the shore's distance and the shelf's width
        async beach() {
            const s = window.__sky, S = await import("/src/world/shelf.js"), is = s.island(0), g = S.ringsOf(is)[0]; S.measureRings([is], is.x, is.z, 1e9);
            let best = 0, score = -1; for (let i = 0; i < g.W.length; i++) { let m = 1e9; for (let k = -8; k <= 8; k++) m = Math.min(m, g.W[(i + k + g.W.length) % g.W.length]); if (m > score) { score = m; best = i; } }
            return { a: best / g.W.length * Math.PI * 2, R: g.shore[best], W: g.W[best], x: is.x, z: is.z };
        },
        // put down along that beach, `off` m out from the shore (the water there 1.8 · off / width deep): flown in at kt knots,
        // the picture `t` s after the wheels meet the water (till: until this is true instead, then `t` s more)
        async wade({ off = 15, kt = 45, pitch = 7, stick = 0.2, after = 1, thr = 0.3, sink = 0.6, flaps = 2, t = 1, cam = "orbit", orbit = { yaw: 1.5, pitch: 0.1, dist: 14 }, hr = 10.5 } = {}) {
            const s = window.__sky, st = s.st, B = await this.beach(); s.auto.on = false; s.autoReset();
            s.clock = hr; s.save.at = "home.strip.00"; s.respawn(); s.setWeather("calm"); s.setWind(0, 0);
            const r = B.R + off, a = B.a - 25 / r, ux = -Math.sin(a), uz = Math.cos(a), v = kt / 1.944, Q = st.q.constructor, P = st.pos.constructor;
            st.pos.set(B.x + Math.cos(a) * r, 1.75, B.z + Math.sin(a) * r); st.q.setFromAxisAngle(new P(0, 1, 0), Math.atan2(-ux, -uz)).multiply(new Q().setFromAxisAngle(new P(1, 0, 0), pitch * Math.PI / 180));
            st.vel.set(ux * v, -sink, uz * v); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.impact = 0; st.t = 0; st.flaps = st.flapPos = flaps; st.thr = st.rpm = thr;
            s.setCam(cam, true); if (cam === "orbit") Object.assign(s.cam.orbit, orbit);
            for (let i = 0, touched = false; i < 1800 && s.state === "fly"; i++) { touched = touched || st.wade > 0; s.stick.y = touched ? after : stick; st.thr = touched && st.vel.length() < 9 ? 0 : thr; this.frames(1); if (touched && st.vel.length() < 0.4) break; if (touched && t < 8 && i && st.wade > 0) { for (let k = 0; k < t * 60; k++) { s.stick.y = after; this.frames(1); } break; } }
            if (s.state !== "fly") this.frames(Math.round(t * 60));
            this.quiet(); console.log(`sight wade ${(1.8 * off / B.W).toFixed(2)} m: ${s.state}, ${st.vel.length().toFixed(1)} m/s, wade ${(st.wade || 0).toFixed(2)}, ${s.touch.now()} puffs, ${s.state === "fly" ? "" : document.getElementById("crashWhy").textContent}`);
        },
        // close over the water by that beach, looking along it: what the shallows look like where an aeroplane stands
        async shoreView({ off = 16, up = 4, from = -18, to = 8, at = 14, fov = 55 } = {}) {
            const s = window.__sky, B = await this.beach(), P = s.st.pos.constructor, q = (along, out, y) => new P(B.x + Math.cos(B.a + along / B.R) * (B.R + out), y, B.z + Math.sin(B.a + along / B.R) * (B.R + out));
            await this.beachView({ up: 250, back: 700 }); s.freeCam = { pos: q(from, off + 6, up), at: q(to, at, 0), fov }; this.frames(90); this.quiet();
        },
        // the same water as seen from a camera put there by hand (that beach, from where an aeroplane stands in it)
        async poseView(pos, at, fov = 62) {
            const s = window.__sky, P = s.st.pos.constructor; await this.beachView({ up: 250, back: 700 }); s.freeCam = { pos: new P(...pos), at: new P(...at), fov }; this.frames(90); this.quiet();
        },
        // that beach from above and from the approach, the aircraft out of the way
        async beachView({ up = 300, back = 120, off = 40, fov = 55, hr = 11.5 } = {}) {
            const s = window.__sky, st = s.st, B = await this.beach(), P = st.pos.constructor, c = Math.cos(B.a), n = Math.sin(B.a);
            s.clock = hr; s.save.at = "home.strip.00"; s.respawn(); s.setWeather("fair");
            this.over(B.x + c * (B.R + 700), B.z + n * (B.R + 700), 250, 0, 60); this.frames(20);
            s.freeCam = { pos: new P(B.x + c * (B.R + back), up, B.z + n * (B.R + back)), at: new P(B.x + c * (B.R + off * 0.3), 0, B.z + n * (B.R + off * 0.3)), fov }; this.frames(90); this.quiet();
        },
        // the sea's scenes: on floats (the Floats upgrade) on the open sea 2.5 km south of Home Key, heading yaw, moving at
        // kt knots with the throttle at thr for secs seconds (the flight model runs: the floats ride the waves drawn)
        afloat({ wind = 0, from = 0.6, wx = "fair", kt = 0, yaw = 0, thr = 0, secs = 4, clock = 10.5, x = 0, z = 2500 } = {}) {
            const s = window.__sky, st = s.st;
            s.clock = clock; s.save.up.floats = 1; s.spec(); s.dress(); s.respawn(); s.setWeather(wx); s.setWind(wind, from);
            st.pos.set(x, 1.4, z); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(kt / 1.944);
            st.w.set(0, 0, 0); st.parked = false; st.wheels = 0; st.airT = 0; st.ias = kt / 1.944; st.flaps = 0;
            for (const k in s.keys) delete s.keys[k];
            for (let i = 0; i < secs * 60; i++) { st.thr = thr; this.frames(1); }
            this.quiet();
        },
        // no message over the view (the approach briefing a respawn shows)
        quiet() { const m = document.getElementById("msg"); if (m) m.style.opacity = 0; },
        // the heading from (x, z) towards (tx, tz)
        toward: (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z)),
        fly(secs, keys = {}) {
            const s = window.__sky;
            for (const k in s.keys) delete s.keys[k];
            Object.assign(s.keys, keys);
            this.frames(Math.round(secs * 60));
            for (const k in s.keys) delete s.keys[k];
        },
    };
}

// fly() holds keys for a while; air() puts the plane in level flight `ahead` metres along the strip from the
// start of its take-off run, `alt` metres up, at `kt` knots, turned `yaw` radians, engine at `thr`
const SCENES = [
    // the aeroplane's shadow on open water, near its height cue for touching down (render/waterline.js craftShadow): Stillwater's lagoon at noon, 5, 30 and 100 m up
    ...[5, 30, 100].map(h => ({ name: `250-water-shadow-${h}`, arg: h, run: async h => { const s = __sky, X = 2040, Z = 1540, u = [-0.65, -0.76], back = 20 + h * 0.8;
        await SH.isle([X - u[0] * back, h + 9, Z - u[1] * back], [X, h * 0.45, Z], { key: "stillwater", clock: 12, fov: 52 });
        const E = s.epic.epicIsle("stillwater"), st = s.st; st.pos.set(E.X + X, (E.C.water(X, Z) ?? 0) + h, E.Z + Z); st.q.set(0, Math.sin(Math.atan2(-u[0], -u[1]) / 2), 0, Math.cos(Math.atan2(-u[0], -u[1]) / 2)); st.vel.set(u[0] * 40, 0, u[1] * 40);
        s.state = "pinned"; SH.frames(30); SH.quiet(); } })),
    // the same over the deep sea, the sun 40 degrees up, a floatplane: the camera side on to the line from it to its shadow
    ...[5, 30, 100].map(h => ({ name: `255-water-deep-${h}`, arg: h, run: async h => { const s = __sky, V = s.st.pos.constructor;
        s.save.up.floats = 1; s.spec(); s.dress();
        // (the deepest open water within reach of home: the lowest ground under a patch of it)
        let at = null, low = 1e9; for (let x = -30000; x <= 30000; x += 2000) for (let z = -30000; z <= 30000; z += 2000) { if (Math.hypot(x, z) < 6000) continue; let top = -1e9; for (const [u, v] of [[0, 0], [600, 0], [-600, 0], [0, 600], [0, -600]]) top = Math.max(top, s.groundAt(x + u, z + v)); if (top < low - 0.5 || top < low + 0.5 && at && Math.hypot(x, z) < Math.hypot(...at)) { low = top; at = [x, z]; } }
        console.log(`sight deep sea at ${at}, ground ${low.toFixed(1)}`);
        let clock = 8; while (clock < 12 && s.sunAt(clock).y < 0.643) clock += 0.05;
        const sun = s.sunAt(clock).clone(), P = new V(at[0], h, at[1]), S = new V(P.x - sun.x / sun.y * h, 0, P.z - sun.z / sun.y * h), mid = P.clone().add(S).multiplyScalar(0.5), d = S.clone().sub(P);
        const side = new V(-d.z, 0, d.x).normalize(), L = Math.max(30, d.length() * 1.25), eye = mid.clone().addScaledVector(side, L).add(new V(0, Math.max(9, L * 0.3), 0));
        await SH.isle([eye.x, eye.y, eye.z], [mid.x, Math.max(1, mid.y), mid.z], { key: "home", clock, fov: 52 });
        s.st.pos.copy(P); const yaw = Math.atan2(-d.x, -d.z); s.st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); s.st.vel.set(0, 0, 0);
        s.state = "pinned"; SH.frames(30); SH.quiet(); } })),
    // one's own aeroplane in a still lake (render/lakemirror.js): low over Veilcrown's Mere, seen as from the chase. arg: height over
    // the water, the hour, the wind (m/s), floats, and how far the eye is swung round from dead astern (towards the hills)
    ...[["2", { h: 2 }], ["10", { h: 10, back: 40 }], ["40", { h: 40, back: 120 }], ["floats", { h: 2.6, floats: 1 }], ["hill", { h: 3, swing: 0.9 }], ["evening", { h: 3, clock: 17.6, swing: -0.5 }], ["wind", { h: 3, wind: 12 }], ["bush", { h: 2, plane: "bush" }], ["run-a", { h: 2.55, floats: 1, run: 60 }], ["run-b", { h: 2.55, floats: 1, run: 64 }], ["run-c", { h: 2.55, floats: 1, run: 68 }]].map(([n, arg]) => ({ name: `260-lake-mirror-${n}`, arg, run: async o => {
        const s = __sky, X = 520, Z = -60, level = 290, u = [-0.997, -0.074], a = Math.atan2(u[1], u[0]) + (o.swing || 0), back = o.back || 15, c = [Math.cos(a), Math.sin(a)];
        s.save.plane = o.plane || "runner"; s.save.up.floats = o.floats || 0; s.spec(); s.dress();
        const eye = [X - c[0] * back, level + o.h + 4.5, Z - c[1] * back], at = [X + c[0] * 30, level + o.h - 4, Z + c[1] * 30];
        await SH.isle(eye, at, { key: "veilcrown", clock: o.clock || 11, wx: "fair", fov: 60 });
        // (three.js asks for a frame while it makes a shader off the game's own: it must not take the held game loop's place)
        if (!window.__kept) { const game = window.__raf; window.__kept = true; window.requestAnimationFrame = cb => { if (cb === game) window.__raf = cb; else setTimeout(() => cb(performance.now()), 0); }; }
        const E = s.epic.epicIsle("veilcrown"), st = s.st, yaw = Math.atan2(-u[0], -u[1]);
        s.setWind(o.wind || 0);
        st.pos.set(E.X + X, level + o.h, E.Z + Z); st.q.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)); st.vel.set(u[0] * 40, 0, u[1] * 40); s.state = "pinned";
        // (its stand-ins' shaders are made off the frame: given the time)
        for (let i = 0; i < 80; i++) { SH.frames(2); await new Promise(r => setTimeout(r, 25)); }
        // (skimming at 45 kt on the floats: the real flight, seen from the chase view, the splashes as they come)
        if (o.run) { s.freeCam = null; s.state = "fly"; s.setCam("chase", true); st.pos.set(E.X + X, level + o.h, E.Z + Z); st.vel.set(u[0] * 23, 0, u[1] * 23); st.thr = 0.6; st.gear = st.gearTo = 0; st.parked = false; SH.frames(o.run); }
        SH.quiet();
        console.log(`sight ${n0(o)} mirror ${JSON.stringify(s.lakeMirror())}`);
        function n0(o) { return `${o.h} m`; }
        if (o.h === 2) {
            const G = await import(new URL("src/render/graphics.js", location.href).href), V = s.epic.EL.views.get("veilcrown"), mesh = V.waters.meshes.find(m => m.userData.made);
            const code = (await G.renderer.debug.getShaderAsync(G.scene, G.camera, mesh)).fragmentShader;
            console.log(`sight water shader: ${(code.match(/: texture_/g) || []).length} textures, ${(code.match(/: sampler/g) || []).length} samplers`);
        }
    } })),
    // the clouds in still water: Veilcrown's Mere, calm
    { name: "253-water-mere-clouds", run: () => SH.isle([760, 312, -40], [-500, 330, -130], { clock: 11, wx: "scattered", fov: 62 }) },
    // the hills keep the low sun's glitter off the sea under them
    { name: "254-water-hill-shade", run: () => SH.isle([5500, 400, 800], [0, 900, 0], { clock: 17.698, wx: "scattered" }) },
    // the island screen at the start
    { name: "01-menu", run: () => { SH.frames(90); } },
    // on the home strip, engine running, about to roll
    // Emberhorn's colonies and tortoises
    // (a low pass along the beach, `secs` of it, the camera staying: the colony gallops into the surf)
    { name: "313-ember-sealions-rush", run: async () => {
        await SH.isle([-2253 - 45, 24, 2985 + 75], [-2253, 0, 3010], { key: "emberhorn", secs: 1 });
        const s = __sky, st = s.st, E = s.epic.epicIsle("emberhorn");
        for (let i = 0; i < 60 * 13; i++) { const t = i / 60; st.pos.set(E.X - 2560 + 34 * t * 0.83, 28, E.Z + 2750 + 34 * t * 0.56); st.vel.set(28, 0, 19); st.wheels = 0; st.parked = false; st.airT = 10; st.rpm = st.thr = 0.8; s.state = "fly"; SH.frames(1); if (i % 6 === 0) await new Promise(r => setTimeout(r, 3)); }
        SH.quiet();
    } },
    { name: "310-ember-sealions-90m", run: () => SH.isle([-2253 - 70, 35, 2985 + 50], [-2253, 2, 2990], { key: "emberhorn", secs: 3 }) },
    { name: "311-ember-shore-from-strip", run: () => SH.isle([-2600, 60, 2560], [-2000, 0, 3100], { key: "emberhorn", secs: 6 }) },
    { name: "312-ember-tortoises-90m", run: () => SH.isle([-2401 - 60, 75, 2590 + 60], [-2401, 8, 2590], { key: "emberhorn", secs: 3 }) },
    { name: "320-high-hippo-22m", run: () => SH.herd("hippo", 360, 410, 22, 7, { key: "highshade", from: 0.7 }) },
    { name: "320-high-hippo-60m", run: () => SH.herd("hippo", 360, 410, 60, 18, { key: "highshade", from: 0.7 }) },
    { name: "320-high-hippo-150m", run: () => SH.herd("hippo", 360, 410, 150, 45, { key: "highshade", from: 0.7 }) },
    { name: "321-high-elephant-22m", run: () => SH.herd("elephant", -800, -800, 22, 7, { key: "highshade", from: 0.7 }) },
    { name: "321-high-elephant-60m", run: () => SH.herd("elephant", -800, -800, 60, 18, { key: "highshade", from: 0.7 }) },
    { name: "321-high-elephant-150m", run: () => SH.herd("elephant", -800, -800, 150, 45, { key: "highshade", from: 0.7 }) },
    { name: "322-high-giraffe-22m", run: () => SH.herd("giraffe", 55, -310, 22, 7, { key: "highshade", from: 0.7 }) },
    { name: "322-high-giraffe-60m", run: () => SH.herd("giraffe", 55, -310, 60, 18, { key: "highshade", from: 0.7 }) },
    { name: "322-high-giraffe-150m", run: () => SH.herd("giraffe", 55, -310, 150, 45, { key: "highshade", from: 0.7 }) },
    { name: "323-high-zebra-22m", run: () => SH.herd("zebra", -1800, 300, 22, 7, { key: "highshade", from: 0.7 }) },
    { name: "323-high-zebra-60m", run: () => SH.herd("zebra", -1800, 300, 60, 18, { key: "highshade", from: 0.7 }) },
    { name: "323-high-zebra-150m", run: () => SH.herd("zebra", -1800, 300, 150, 45, { key: "highshade", from: 0.7 }) },
    // Highshade's river horses: gaping (all set to call, then 1.6 s on), and rushing into the deep from a low pass
    { name: "322-high-giraffe-700m", run: () => SH.herd("giraffe", 55, -310, 700, 60, { key: "highshade", from: 0.7 }) },
    { name: "330-high-hippo-gape", run: async () => {
        await SH.herd("hippo", 360, 410, 24, 8, { key: "highshade", from: 0.7, secs: 2 });
        const W = __sky.epic.EL.views.get("highshade").creatures.W;
        for (const a of W.agents) if (a.id === "hippo") a.cry = 0.05 + a.lag * 0.4;
        for (let i = 0; i < 110; i++) { SH.step(); if (i % 6 === 0) await new Promise(r => setTimeout(r, 4)); }
    } },
    { name: "331-high-hippo-rush", run: async () => {
        await SH.herd("hippo", 360, 410, 45, 18, { key: "highshade", from: 0.7, secs: 1 });
        const s = __sky, st = s.st, E = s.epic.epicIsle("highshade"), y = E.C.water(360, 410) + 30;
        for (let i = 0; i < 60 * 6; i++) { const t = i / 60; st.pos.set(E.X + 260 + 34 * t, y, E.Z + 410); st.vel.set(34, 0, 0); st.wheels = 0; st.parked = false; st.airT = 10; st.rpm = st.thr = 0.8; s.state = "fly"; SH.frames(1); if (i % 6 === 0) await new Promise(r => setTimeout(r, 3)); }
        SH.quiet();
    } },
    // herds shared out (life/variety.js): three islands' herds from some 100 m
    { name: "363-way-veil-herd", run: () => SH.herd("stag", -3595, 1088, 320, 100, { from: 3.01 }) },
    { name: "366-way-high-zebras", run: () => SH.herd("zebra", -2337, 3176, 320, 100, { key: "highshade", from: -2.36 }) },
    { name: "300-veil-climbout-14s", run: () => SH.climbout(14) },
    { name: "301-veil-climbout-22s", run: () => SH.climbout(22) },
    { name: "302-veil-climbout-30s", run: () => SH.climbout(30) },
    { name: "303-veil-stags-60m", run: () => SH.herd("stag", -3535, 735, 60, 30, { from: -0.3 }) },
    { name: "304-veil-stags-150m", run: () => SH.herd("stag", -3535, 735, 150, 55) },
    { name: "307-veil-giant-150m", run: () => SH.herd("stag", -3712, 1022, 150, 35, { from: 3.0 }) },
    { name: "308-veil-giant-400m", run: () => SH.herd("stag", -3712, 1022, 400, 90, { from: 3.1 }) },
    { name: "306-veil-gorge-stags-90m", run: () => SH.herd("stag", -2640, 802, 90, 35, { from: 1.2 }) },
    { name: "305-veil-buffalo-150m", run: () => SH.herd("buffalo", 950, -120, 150, 55, { from: -2.2 }) },
    { name: "02-runway", run: () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair"); SH.fly(3, { ShiftLeft: true }); } },
    // climbing out over the home island
    { name: "03-climbout", run: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 700, alt: 120, kt: 75 }); SH.fly(3); } },
    // cruising at golden hour, turned towards the sun side
    { name: "04-golden-hour", run: () => { const s = __sky; s.clock = 18.1; s.respawn(); s.setWeather("fair"); SH.air({ ahead: -400, alt: 220, kt: 80, yaw: 2.4 }); SH.fly(3); } },
    // the cockpit view in flight
    { name: "05-cockpit", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 80, yaw: 0.6 }); s.setCam("cockpit", true); SH.fly(2); } },
    // low over the water off the coast
    // the lagoons round the home islands (render/lagoon.js): over one, and the group from 1,500 m
    { name: "286-lagoon-700ft", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); const is = s.island(1); SH.over(is.x + -1000, is.z + 700, 300, 0, 60); SH.fly(0.3); s.freeCam = { pos: s.st.pos.clone().set(is.x + -1000, 220, is.z + 100), at: s.st.pos.clone().set(is.x + -1500, 0, is.z + -800), fov: 60 }; SH.frames(50); SH.quiet(); } },
    { name: "287-lagoons-high", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); const is = s.island(1); SH.over(is.x + -2600, is.z + 4800, 300, 0, 60); SH.fly(0.3); s.freeCam = { pos: s.st.pos.clone().set(is.x + -2600, 1500, is.z + 4200), at: s.st.pos.clone().set(is.x + 400, 0, is.z + -600), fov: 60 }; SH.frames(50); SH.quiet(); } },
    { name: "06-low-sea", run: () => { const s = __sky; s.clock = 15; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 1800, alt: 25, kt: 85, yaw: 3.0 }); SH.fly(2); } },
    // shallow water (flight/ditch.js, world/shelf.js): splashing through a film, digging in, standing in it, gone over; the same from
    // the cockpit; and the beach the shelf lies off, from 300 m and from low down
    { name: "290-wade-splash", run: () => SH.wade({ off: 3, t: 0.5 }) },
    { name: "291-wade-digging", run: () => SH.wade({ off: 16, t: 0.35 }) },
    { name: "292-wade-standing", run: () => SH.wade({ off: 12, t: 20 }) },
    { name: "292a-standing-above", run: () => SH.wade({ off: 12, t: 20, orbit: { yaw: 1.1, pitch: 0.42, dist: 13 } }) },
    { name: "292b-standing-behind", run: () => SH.wade({ off: 12, t: 20, orbit: { yaw: 0.25, pitch: 0.2, dist: 13 } }) },
    { name: "293-wade-over", run: () => SH.wade({ off: 16, kt: 62, pitch: 1, stick: 0, after: 0, thr: 0, flaps: 0, sink: 1.8, t: 0.7 }) },
    { name: "294-wade-cockpit", run: () => SH.wade({ off: 16, t: 0.45, cam: "cockpit" }) },
    { name: "295-wade-standing-cockpit", run: () => SH.wade({ off: 12, t: 20, cam: "cockpit" }) },
    { name: "296-beach-300m", run: () => SH.beachView({ up: 300, back: 150, off: 40 }) },
    { name: "297-beach-low", run: () => SH.beachView({ up: 25, back: 190, off: 30, fov: 50 }) },
    { name: "298-shore-close", run: () => SH.shoreView() },
    { name: "300-shore-standing", run: () => SH.poseView([368.63, 2.48, -200.37], [382.29, 0.78, -210.33]) },
    { name: "301-shore-over", run: () => SH.poseView([362, 9, -196], [384, 0, -212]) },
    { name: "299-shore-down", run: () => SH.shoreView({ up: 30, from: -30, to: 10, at: 10 }) },
    // night on the strip, landing light on
    { name: "07-night", run: () => { const s = __sky; s.clock = 22; s.respawn(); s.setWeather("fair"); SH.fly(2, {}); } },
    // a shower
    { name: "08-showers", run: () => { const s = __sky; s.clock = 14; s.respawn(); s.setWeather("showers"); SH.air({ ahead: 700, alt: 200, kt: 80 }); SH.fly(4); } },
    // the hangar after landing
    { name: "09-hangar", run: () => { const s = __sky; s.clock = 12; s.respawn(); s.arrive(); SH.frames(240); } },
    // the other cameras (render/cameras.js)
    { name: "10-wing-cam", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 80, yaw: 0.6 }); s.setCam("wing", true); SH.fly(2, { ArrowLeft: true }); } },
    { name: "11-tail-cam", run: () => { const s = __sky; s.clock = 16; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 200, kt: 80, yaw: 2.2 }); s.setCam("tail", true); SH.fly(2); } },
    { name: "12-nose-cam", run: () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 80, yaw: -0.8 }); s.setCam("nose", true); SH.fly(2); } },
    { name: "13-orbit-cam", run: () => { const s = __sky; s.clock = 17.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 120, kt: 80, yaw: 1.2 }); s.setCam("orbit", true); s.cam.orbit.yaw = 2.2; s.cam.orbit.pitch = 0.15; SH.fly(2); } },
    { name: "14-landing-cam", run: () => { const s = __sky; s.clock = 13; s.respawn(); s.setWeather("fair"); SH.final(900, 55); s.setCam("landing", true); SH.fly(3); } },
    // a replay of 16 s along the coast, cut by the director: the frame shows whichever angle it has reached
    { name: "15-replay", run: () => { const s = __sky; s.clock = 16.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 90, kt: 85, yaw: 0.4 }); SH.fly(16); s.startReplay("crash"); SH.frames(60 * 4); } },
    // a crash beside the strip (plane/wreck.js): the ball of fire, and the wreck burning; a gentle one on the runway; into the sea; after dark
    { name: "15-crash-fire", run: () => SH.crash(0.7, 42, 9, 240, 60, 10.5) },
    { name: "15-crash-wreck", run: () => SH.crash(7, 42, 9, 240, 60, 10.5) },
    { name: "15-crash-gentle", run: () => SH.crash(4, 24, 5.2, 330, 0, 10.5) },
    { name: "15-crash-sea", run: () => SH.crash(0.8, 42, 12, 2600, 0, 10.5) },
    { name: "15-crash-night", run: () => SH.crash(1.2, 42, 9, 240, 60, 21.5) },
    // the settings screen (Controls tab, with the curve) and the touch-layout editor
    { name: "16-settings", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.state = "menu"; s.openSettings("pMenu"); s.settingsTab("controls"); SH.frames(30); } },
    { name: "17-touch-layout", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.startEdit(null); SH.frames(4); } },
    // the authored aircraft (step 4a): close up on the strip, each one in the hangar, the evening and night light
    { name: "18-chase-close", run: () => { const s = __sky; s.clock = 9.5; s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.5, pitch: 0.12, dist: 11 }); SH.frames(60); } },
    { name: "19-hangar-bush", run: () => { const s = __sky; s.clock = 12; s.save.plane = "bush"; s.spec(); s.dress(); s.respawn(); s.arrive(); SH.frames(240); } },
    { name: "20-hangar-twin", run: () => { const s = __sky; s.clock = 12; s.save.plane = "twin"; s.spec(); s.dress(); s.respawn(); s.arrive(); SH.frames(240); } },
    { name: "21-golden-close", run: () => { const s = __sky; s.clock = 18.2; s.save.plane = "runner"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.9, pitch: 0.1, dist: 12 }); SH.frames(60); } },
    { name: "22-night-close", run: () => { const s = __sky; s.clock = 21.6; s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 3.6, pitch: 0.1, dist: 13 }); SH.frames(60); } },
    { name: "23-upgraded", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); s.dress({ engine: 5, tank: 3, eff: 5, wing: 5, gear: 5, hold: 5 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.2, pitch: 0.25, dist: 15 }); SH.frames(60); s.dress(); s.setCam("chase", true); } },
    { name: "25-cockpit-bush", run: () => { const s = __sky; s.clock = 11; s.save.plane = "bush"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 75, yaw: 0.6 }); s.setCam("cockpit", true); SH.fly(2); } },
    { name: "26-cockpit-twin", run: () => { const s = __sky; s.clock = 11; s.save.plane = "twin"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 85, yaw: 0.6 }); s.setCam("cockpit", true); SH.fly(2); s.setCam("chase", true); s.save.plane = "runner"; s.spec(); s.dress(); } },
    // the Tide Runner, the flying boat: on the strip, at rest on the water, ploughing, on the step with its spray, low over
    // a lagoon with its wheels up, from the seat on the water and in the air, the hangar, and its wings folded there
    // the Jet Runner: on the strip, climbing out, fast and low with its wheels away, on the approach with its brakes out, the view from the seat
    { name: "250-jet-strip", run: () => { SH.jet({ clock: 9.2, orbit: { yaw: 2.5, pitch: 0.12, dist: 10.5 } }); } },
    { name: "251-jet-climb", run: () => { SH.jet({ alt: 260, kt: 190, vs: 22, clock: 17.2, orbit: { yaw: 2.3, pitch: -0.08, dist: 12 } }); } },
    { name: "252-jet-low", run: () => { SH.jet({ alt: 40, kt: 270, clock: 10.5, orbit: { yaw: 0.5, pitch: 0.2, dist: 14 } }); } },
    { name: "253-jet-approach", run: () => { SH.jet({ alt: 60, kt: 66, vs: -2.5, flaps: 2, thr: 0, clock: 16.5, orbit: { yaw: 2.6, pitch: 0.1, dist: 12 } }); } },
    { name: "254-jet-cockpit", run: () => { SH.jet({ alt: 160, kt: 210, clock: 11, cam: "cockpit" }); } },
    // the Loop Runner: parked, climbing out, on its side, on its back, and from its open seat
    { name: "260-loop-strip", run: () => { SH.jet({ id: "loop", clock: 9.2, orbit: { yaw: 2.5, pitch: 0.12, dist: 8 } }); } },
    { name: "261-loop-climb", run: () => { SH.jet({ id: "loop", alt: 160, kt: 85, vs: 10, thr: 1, clock: 17.2, orbit: { yaw: 2.3, pitch: -0.06, dist: 9 } }); } },
    { name: "262-loop-knife", run: () => { SH.jet({ id: "loop", alt: 140, kt: 110, bank: 1.25, clock: 10.5, orbit: { yaw: 0.6, pitch: 0.25, dist: 9.5 } }); } },
    { name: "263-loop-back", run: () => { SH.jet({ id: "loop", alt: 180, kt: 105, bank: 3.1416, clock: 16, orbit: { yaw: 2.6, pitch: 0.12, dist: 9 } }); } },
    { name: "264-loop-seat", run: () => { SH.jet({ id: "loop", alt: 130, kt: 95, clock: 11, cam: "cockpit" }); } },
    { name: "265-loop-seat-roll", run: () => { SH.jet({ id: "loop", alt: 150, kt: 100, bank: 0.9, clock: 16.5, cam: "cockpit" }); } },
    // the Swift Runner: parked, low over the sea with its wheels away, in a tight turn, coming in, and from its seat
    { name: "270-swift-strip", run: () => { SH.jet({ id: "swift", clock: 9.2, orbit: { yaw: 2.5, pitch: 0.12, dist: 9.5 } }); } },
    { name: "271-swift-low", run: () => { SH.jet({ id: "swift", alt: 14, kt: 210, thr: 1, clock: 17, orbit: { yaw: 2.2, pitch: 0.05, dist: 10 } }); } },
    { name: "272-swift-turn", run: () => { SH.jet({ id: "swift", alt: 140, kt: 190, bank: 1.2, thr: 1, clock: 10.5, orbit: { yaw: 0.6, pitch: 0.2, dist: 10.5 } }); } },
    { name: "273-swift-below", run: () => { SH.jet({ id: "swift", alt: 90, kt: 70, vs: -3, flaps: 2, thr: 0.3, clock: 11, orbit: { yaw: 2.6, pitch: -0.35, dist: 9 } }); } },
    { name: "274-swift-seat", run: () => { SH.jet({ id: "swift", alt: 120, kt: 200, thr: 0.9, clock: 11, cam: "cockpit" }); } },
    // the Wind Runner: on its strip; under power; sailing with its propeller folded; its air brakes out; from the seat
    { name: "280-wind-strip", run: () => { SH.jet({ id: "wind", clock: 9.2, orbit: { yaw: 2.5, pitch: 0.12, dist: 12 } }); } },
    { name: "281-wind-climb", run: () => { SH.jet({ id: "wind", alt: 160, kt: 50, vs: 7, thr: 1, clock: 17, orbit: { yaw: 2.3, pitch: -0.05, dist: 13 } }); } },
    { name: "282-wind-sail", run: () => { SH.jet({ id: "wind", alt: 190, kt: 50, vs: -0.7, thr: 0, bank: 0.35, clock: 16.5, n: 330, orbit: { yaw: 2.7, pitch: 0.16, dist: 11 } }); } },
    { name: "283-wind-below", run: () => { SH.jet({ id: "wind", alt: 90, kt: 52, vs: -2, thr: 0.2, flaps: 2, clock: 11, orbit: { yaw: 2.6, pitch: -0.35, dist: 12 } }); } },
    { name: "284-wind-seat", run: () => { SH.jet({ id: "wind", alt: 220, kt: 50, vs: -0.7, thr: 0, clock: 11, n: 330, cam: "cockpit" }); } },
    // the Haul Runner: on its strip; low over the sea; turning; its flaps down; from the seat
    { name: "290-haul-strip", run: () => { SH.jet({ id: "haul", clock: 9.2, orbit: { yaw: 2.5, pitch: 0.1, dist: 12.5 } }); } },
    { name: "291-haul-low", run: () => { SH.jet({ id: "haul", alt: 30, kt: 125, thr: 0.8, clock: 17, orbit: { yaw: 2.3, pitch: 0.06, dist: 13 } }); } },
    { name: "292-haul-turn", run: () => { SH.jet({ id: "haul", alt: 160, kt: 115, bank: 0.6, thr: 0.8, clock: 10.5, orbit: { yaw: 0.6, pitch: 0.22, dist: 13 } }); } },
    { name: "293-haul-below", run: () => { SH.jet({ id: "haul", alt: 90, kt: 65, vs: -3, flaps: 2, thr: 0.4, clock: 11, orbit: { yaw: 2.6, pitch: -0.32, dist: 13 } }); } },
    { name: "294-haul-seat", run: () => { SH.jet({ id: "haul", alt: 120, kt: 115, thr: 0.8, clock: 11, cam: "cockpit" }); } },
    { name: "255-jet-warning", run: () => { SH.jet({ alt: 14, kt: 61, vs: -5, flaps: 2, thr: 0, clock: 11, cam: "cockpit" }); } },
    { name: "256-jet-hangar", run: () => { const s = __sky; s.clock = 12; s.save.plane = "jet"; s.spec(); s.dress(); s.respawn(); s.arrive(); SH.frames(240); } },
    { name: "230-tide-strip", run: () => { const s = __sky; s.clock = 9.2; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.5, pitch: 0.12, dist: 9.5 }); SH.frames(60); SH.quiet(); } },
    { name: "231-tide-rest", run: () => { SH.boat({ wx: "calm", secs: 6, clock: 17.4, yaw: 2.4, orbit: { yaw: 2.3, pitch: 0.06, dist: 10 } }); } },
    { name: "232-tide-plough", run: () => { SH.boat({ wind: 4, kt: 6, thr: 0.45, yaw: 0.6, secs: 5, orbit: { yaw: 2.5, pitch: 0.12, dist: 12 } }); } },
    { name: "233-tide-step", run: () => { SH.boat({ wind: 4, kt: 34, thr: 0.62, yaw: 0.6, secs: 5, clock: 9.5, orbit: { yaw: 2.35, pitch: 0.09, dist: 13 } }); } },
    { name: "234-tide-step-astern", run: () => { SH.boat({ wind: 4, kt: 34, thr: 0.62, yaw: 0.6, secs: 5, clock: 16.5, orbit: { yaw: 0.5, pitch: 0.3, dist: 20 } }); } },
    { name: "235-tide-lagoon", run: () => { const s = __sky; s.clock = 11; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); const is = s.island(0); let at = null, best = 1e9; for (let a = 0; a < 6.28; a += 0.05) for (let r = is.R * 0.7; r < is.R * 1.6; r += 25) { const x = is.x + Math.cos(a) * r, z = is.z + Math.sin(a) * r; let e = 0; for (const [u, v] of [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]]) e += Math.abs(s.groundAt(x + u, z + v) + 2.2); if (e < best) { best = e; at = [x, z]; } } SH.over(at[0], at[1], 16, SH.toward(at[0], at[1], is.x, is.z) + 1.2, 74); s.st.gear = s.st.gearTo = 0; s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.6, pitch: 0.2, dist: 13 }); SH.fly(0.4); SH.quiet(); } },
    { name: "236-tide-cockpit", run: () => { const s = __sky; s.clock = 11; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 120, kt: 70, yaw: 0.6 }); s.setCam("cockpit", true); SH.fly(2); SH.quiet(); } },
    { name: "237-tide-cockpit-water", run: () => { const s = __sky; SH.boat({ wind: 3, kt: 8, thr: 0.25, yaw: 0.6, secs: 3, clock: 16.8, z: 1500, more: 0 }); s.setCam("cockpit", true); SH.frames(20); SH.quiet(); } },
    { name: "238-tide-hangar", run: () => { const s = __sky; s.clock = 12; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.arrive(); SH.frames(240); } },
    { name: "239-tide-folded", run: () => { const s = __sky; s.clock = 12; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.arrive(); document.querySelector('#hangarCard [data-tab="fleet"]').click(); document.querySelector("#hangarCard [data-fold]").click(); SH.frames(420); } },
    { name: "240-tide-upgraded", run: () => { const s = __sky; s.clock = 10.5; s.save.plane = "tide"; s.spec(); s.respawn(); s.setWeather("fair"); s.dress({ engine: 5, tank: 3, eff: 5, wing: 5, gear: 5, hold: 5 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.7, pitch: 0.22, dist: 11 }); SH.frames(60); SH.quiet(); } },
    { name: "241-tide-underside", run: () => { const s = __sky; s.clock = 10.5; s.save.plane = "tide"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 160, kt: 70, yaw: 0.6 }); s.st.gear = s.st.gearTo = 0; s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.4, pitch: -0.35, dist: 11 }); SH.fly(1); SH.quiet(); } },
    // where the hull meets the water (render/waterline.js): at rest on the sea, and on Veilcrown's lake
    { name: "242-tide-line", run: () => { SH.boat({ wx: "fair", secs: 5, x: -760, z: -740, orbit: { yaw: 1.1, pitch: 0.24, dist: 7 } }); console.log(`waterline ${JSON.stringify(__sky.sea.line?.())}`); } },
    { name: "243-tide-lake", run: async () => {
        const s = __sky, st = s.st; s.save.plane = "tide"; s.spec(); s.dress(); await SH.isle([700, 330, 200], [500, 290, -80]);
        const E = s.epic.epicIsle("veilcrown"); s.freeCam = null; s.state = "fly"; st.pos.set(E.X + 500, 290.62, E.Z - 80); st.q.set(0, 0, 0, 1); st.vel.set(0, 0, 0); st.w.set(0, 0, 0); st.airT = st.ias = st.thr = st.rpm = 0; st.gear = st.gearTo = 0;
        s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 1.1, pitch: 0.24, dist: 7 }); for (let i = 0; i < 300; i++) { st.thr = 0; SH.frames(1); } SH.quiet(); console.log(`waterline ${JSON.stringify(s.sea.line?.())} ${s.state}`); } },
    // the island scenery (step 4b): the Blender plants, rocks, buildings, villages, boats and landmarks
    { name: "27-island-altitude", run: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair"); const is = s.island(0); SH.over(is.x + 1700, is.z + 1300, 520, SH.toward(is.x + 1700, is.z + 1300, is.x, is.z)); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.25, pitch: 0.42, dist: 26 }); SH.fly(0.5); } },
    { name: "28-forest-low", run: () => { const s = __sky; s.clock = 9.5; s.respawn(); s.setWeather("fair"); const is = s.island(1); SH.over(is.x + 250, is.z + 420, 45, SH.toward(is.x + 250, is.z + 420, is.x - 100, is.z - 100), 70); SH.fly(0.5); } },
    { name: "29-airfield-close", run: () => { const s = __sky; s.clock = 9; s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: -1.25, pitch: 0.06, dist: 30 }); SH.frames(60); SH.quiet(); } },
    { name: "30-village-harbour", run: () => { const s = __sky; s.clock = 16; s.respawn(); s.setWeather("fair"); const is = s.island(0), v = is.scenery.villages[0], dx = v.x - is.x, dz = v.z - is.z, l = Math.hypot(dx, dz), x = v.x + dx / l * 230 - dz / l * 60, z = v.z + dz / l * 230 + dx / l * 60; SH.over(x, z, 45, SH.toward(x, z, v.x, v.z), 60); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.35, pitch: 0.1, dist: 16 }); SH.fly(0.3); } },
    { name: "31-shoreline", run: () => { const s = __sky; s.clock = 11.5; s.respawn(); s.setWeather("fair"); const is = s.island(0), v = is.scenery.villages[0] || { x: is.x + is.R, z: is.z }, dx = v.x - is.x, dz = v.z - is.z, l = Math.hypot(dx, dz), x = v.x + dx / l * 240, z = v.z + dz / l * 240; SH.over(x, z, 20, SH.toward(x, z, v.x, v.z) + 0.75, 60); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: -0.5, pitch: 0.08, dist: 18 }); SH.fly(0.3); } },
    { name: "32-landmark", run: async () => { const s = __sky; s.clock = 15.5; s.respawn(); s.setWeather("fair"); await s.sceneryReady(60000, true); const is = s.land.find(i => i.scenery && i.scenery.landmarks.length) || s.island(1), L = (is.scenery && is.scenery.landmarks[0]) || { x: is.x, z: is.z }, x = L.x + 110, z = L.z + 110; SH.over(x, z, 55, SH.toward(x, z, L.x, L.z), 60); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0, pitch: 0.38, dist: 14 }); SH.fly(0.3); } },
    { name: "24-settings-graphics", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.state = "menu"; s.openSettings("pMenu"); s.settingsTab("gfx"); SH.frames(30); } },
    // developer mode: the hangar's Upgrades tab with everything free, then the switch on the Flying tab (off again)
    { name: "33-hangar-dev", run: () => { const s = __sky; s.clock = 12; s.save.plane = "runner"; s.spec(); s.dress(); s.save.dev = true; s.respawn(); s.arrive(); document.querySelector('#hangarCard [data-tab="up"]').click(); SH.frames(240); } },
    // the ground operations hub: the mission board with a job picked, the destinations map, and the fleet
    { name: "35-hub-missions", run: () => { const s = __sky; s.clock = 12; s.save.dev = false; s.save.plane = "runner"; s.spec(); s.dress(); s.respawn(); s.arrive(); const q = sel => document.querySelector('#hangarCard ' + sel); s.discovery.raise(s.save, "home.island.01", s.discovery.CHARTED); q('[data-tab="missions"]').click(); SH.frames(240); } },
    { name: "36-hub-map", run: () => { const s = __sky; s.clock = 12; s.respawn(); s.arrive(); document.querySelector('#hangarCard [data-tab="map"]').click(); SH.frames(240); } },
    { name: "37-hub-fleet", run: () => { const s = __sky; s.clock = 12; s.respawn(); s.arrive(); document.querySelector('#hangarCard [data-tab="fleet"]').click(); SH.frames(240); } },
    { name: "34-settings-flying", run: () => { const s = __sky; s.clock = 11; s.save.dev = false; s.respawn(); s.state = "menu"; s.openSettings("pMenu"); s.settingsTab("flying"); SH.frames(30); } },
    // the exploration map (Release 2): a new game; a game some way in, with its flight tracks and leads; the panel of a
    // charted island and of a sighted one; a phone held upright; the map from the pause menu in flight
    { name: "46-map-new", run: () => { const s = __sky; s.clock = 12; SH.explore(false); s.respawn(); s.arrive(); s.map.hub(); SH.frames(2); } },
    { name: "47-map-progress", run: () => { const s = __sky; s.clock = 12; SH.explore(true); s.respawn(); s.arrive(); s.map.hub(); SH.frames(2); } },
    { name: "48-map-charted", run: () => { const s = __sky; s.clock = 12; SH.explore(true); s.respawn(); s.arrive(); s.map.hub({ sel: "home.island.03" }); SH.frames(2); } },
    { name: "49-map-sighted", run: () => { const s = __sky; s.clock = 12; SH.explore(true); s.respawn(); s.arrive(); s.map.hub({ sel: "home.island.04" }); SH.frames(2); } },
    { name: "50-map-phone", vp: { width: 390, height: 844 }, run: () => { const s = __sky; s.clock = 12; SH.explore(true); s.respawn(); s.arrive(); s.map.hub({ sel: "home.easy.03" }); SH.frames(2); } },
    // developer mode: the whole map, a hidden island's panel, a point picked, and the world map's teleport
    { name: "51a-map-dev", run: () => { const s = __sky; s.clock = 12; SH.explore(false); s.save.dev = true; s.respawn(); s.arrive(); s.map.hub(); SH.frames(2); } },
    { name: "51b-map-dev-blank", run: () => { const s = __sky; s.map.hub({ sel: "epic.blank" }); SH.frames(2); } },
    { name: "51c-map-dev-phone", vp: { width: 390, height: 844 }, run: () => { const s = __sky; s.map.close(); s.map.hub(); s.map.tap(200, 420); SH.frames(2); } },
    { name: "51d-map-dev-world", run: async () => { const s = __sky; s.map.close(); await s.geoMap({ view: "planet" }); s.geoPick(900, 300); } },
    { name: "51e-teleport-air", run: async () => { const s = __sky; s.closeGeoMap(); const e = s.epic.epicIsle("blank"); s.teleportAir(s.devmode.unitOf(e.X, e.Z + 2500)); SH.frames(3); await s.epic.ready(() => SH.frames(1), 60000); await s.sceneryReady(60000); SH.frames(90); } },
    { name: "51f-teleport-strip", run: () => { const s = __sky; s.teleportStrip(s.island(11)); SH.frames(60); } },
    { name: "51g-teleport-off", run: () => { const s = __sky; s.save.dev = false; SH.explore(true); s.refreshLand(); s.respawn(); s.arrive(); s.map.hub(); SH.frames(2); } },
    { name: "51-map-flight", run: () => { const s = __sky; s.clock = 17.5; SH.explore(true); s.respawn(); SH.air({ ahead: 1500, alt: 300 }); SH.fly(4); s.map.flight(); SH.frames(2); } },
    // deliveries: Fly to on a new game and some way in (nearest first, then best pay first, with a destination picked);
    // the cargo stepper with the live pay; the arrival receipt with its breakdown; the map's Fly here; the HUD line
    { name: "52-fly-new", run: () => { SH.career("new"); SH.missions(); SH.frames(120); } },
    { name: "53-fly-list", run: () => { SH.career("mid"); SH.missions(); SH.frames(60); } },
    { name: "54-fly-by-pay", run: () => { SH.career("mid"); SH.missions(); document.querySelector('#hangarCard [data-sort]').click(); document.querySelector('#hangarCard [data-go="home.strip.05"]').click(); SH.frames(60); } },
    { name: "55-cargo", run: () => { SH.career("mid"); SH.missions(); document.querySelector('#hangarCard [data-go="home.strip.04"]').click(); document.querySelector('#hangarCard [data-tab="cargo"]').click(); SH.frames(60); } },
    { name: "56-receipt", run: () => { SH.receipt(); SH.frames(120); } },
    { name: "57-map-fly-here", run: () => { const s = __sky; SH.career("mid"); s.clock = 12; s.respawn(); s.arrive(); s.map.hub({ sel: "home.island.06" }); SH.frames(2); } },
    { name: "76-delivery-hud", run: () => { const s = __sky; SH.career("mid"); s.clock = 12; s.delivery.go("home.strip.04"); s.delivery.load(4); s.respawn(); SH.air({ ahead: 900, alt: 160 }); SH.fly(2); SH.quiet(); SH.frames(2); } },
    // the streamed terrain (step 5a-3): high over generated land with the planet's curve; a low pass along a generated
    // coast; the home archipelago from high up, with nothing generated showing through its sea; the tiles' levels
    // in the debug overlay; and flying far from home after the frame has moved
    { name: "58-streamed-high", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10.5; s.respawn(); s.setWeather("fair"); await SH.away(2100, 120, 2500, 100, 95); SH.frames(30); await SH.stream(); SH.quiet(); } },
    { name: "59-streamed-coast", run: async () => { const s = __sky; s.world.debug(false); s.clock = 15.5; s.respawn(); s.setWeather("fair"); const km = s.world.coast(500, 900, 165); await SH.away(km - 1.2, 165, 90, 175, 85); SH.frames(30); await SH.stream(); SH.quiet(); } },
    { name: "60-home-seamless", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 2500, alt: 1400, kt: 90, yaw: 0.3 }); SH.quiet(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.9, pitch: 0.3, dist: 22 }); SH.frames(30); await SH.stream(); SH.quiet(); } },
    { name: "61-tiles-debug", run: async () => { const s = __sky; s.clock = 12; s.respawn(); s.setWeather("fair"); s.world.debug(true); await SH.away(2050, 40, 2000, 40, 90); SH.frames(30); await SH.stream(); SH.quiet(); } },
    { name: "62-far-shifted", run: async () => { const s = __sky, W = s.world; W.debug(false); s.clock = 9.5; s.respawn(); s.setWeather("fair"); await SH.away(2100, 120, 260, 300, 85);
        // just short of the frame's edge: a second of flying moves the frame to the aircraft
        const st = s.st, f = W.frameNo, hd = 300 * Math.PI / 180; st.pos.x += Math.sin(hd) * 3990; st.pos.z -= Math.cos(hd) * 3990; st.pos.y = Math.max(0, s.groundAt(st.pos.x, st.pos.z)) + 260;
        SH.fly(1.5); window.__shifted = W.frameNo - f; await SH.stream(); SH.fly(0.5); SH.quiet(); } },
    // the generated world's biomes (step 5a-4): low over each family, a transition seen from high up, and snow on the
    // mountains; each spot found by the biome model itself (__sky.world.findBiome), so they follow the climate
    { name: "76-biome-tropical", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("tropical"); await SH.away(b.km, b.deg, 70, b.deg + 40, 80); await SH.plants(); SH.quiet(); } },
    { name: "77-biome-temperate", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("temperate"); await SH.away(b.km, b.deg, 70, b.deg + 40, 80); await SH.plants(); SH.quiet(); } },
    { name: "78-biome-boreal", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("boreal"); await SH.away(b.km, b.deg, 70, b.deg + 40, 80); await SH.plants(); SH.quiet(); } },
    { name: "79-biome-arid", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("arid"); await SH.away(b.km, b.deg, 70, b.deg + 40, 80); await SH.plants(); SH.quiet(); } },
    { name: "80-biome-transition", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10.5; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("edge"); await SH.away(b.km, b.deg, 3500, b.deg, 95); await SH.plants(); SH.quiet(); } },
    { name: "81-biome-alpine", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10.5; s.respawn(); s.setWeather("fair"); const W = s.world, b = W.findBiome("snow"), g = k => Math.max(0, W.streamedAt(W.along(k, b.deg)));
        let top = 0; for (let k = b.km - 12; k <= b.km + 6; k += 0.5) top = Math.max(top, g(k)); await SH.away(b.km - 12, b.deg, Math.min(top + 350, 2950) - g(b.km - 12), b.deg, 90); await SH.plants(); SH.quiet(); } },
    // a home island's grass strip, for comparing with the generated ones (the same mown look, its tone from data;
    // shot before them, while the game is in the home frame)
    { name: "90-home-grass-strip", run: async () => { const s = __sky; let k = 1; while (k < 60 && !(s.island(k).rw && s.island(k).rw.surf === "grass")) k++; s.clock = 10; Object.assign(s.save, { at: s.island(k).rw.id, dest: null, job: null }); s.refreshLand(); s.respawn(); await s.sceneryReady(60000); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: -0.5, pitch: 0.16, dist: 45 }); SH.frames(60); SH.quiet(); } },
    // owning airstrips (Releases 5 and 6, simplified; a phone held upright): the card of a strip for sale at a visited
    // strip; the card of one you own with an upgrade built, the next one armed and the breakdown open; the preview of
    // a reposition; the map with your strips flagged and the home base; the receipt with the "Your strips" line
    { name: "91-phone-buy-strip", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("mid"); Object.assign(s.save, { coins: 2400, bases: { "home.strip.00": [] }, home: "home.strip.00", moves: [], at: "home.strip.02" }); s.clock = 12; s.respawn(); s.hub.open("home.strip.02", "services"); SH.frames(60); } },
    { name: "92-phone-own-strip", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("mid"); Object.assign(s.save, { coins: 1900, bases: { "home.strip.00": [], "home.strip.02": ["depot"], "home.strip.03": [] }, home: "home.strip.00", moves: [], at: "home.strip.02" }); s.clock = 12; s.respawn(); s.hub.open("home.strip.02", "services"); document.querySelector("#hbody [data-ledger]").click(); SH.frames(60); } },
    { name: "93-phone-reposition", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("mid"); Object.assign(s.save, { coins: 1900, bases: { "home.strip.00": [], "home.strip.02": [], "home.strip.03": [] }, home: "home.strip.00", moves: [], at: "home.strip.02" }); s.clock = 17.5; s.respawn(); s.setWeather("fair"); s.hub.open("home.strip.02", "services"); document.querySelector('#hbody [data-move="home.strip.03"]').click(); SH.frames(60); } },
    { name: "94-phone-map-bases", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("mid"); Object.assign(s.save, { coins: 1900, bases: { "home.strip.00": [], "home.strip.01": [], "home.strip.03": [] }, home: "home.strip.03", moves: [{ from: "home.strip.00", to: "home.strip.03", km: 9.1, cost: 55, h: 0.56, hr: 9, ac: "runner" }], at: "home.strip.01" }); s.clock = 12; s.respawn(); s.arrive(); s.map.hub({ sel: "home.island.03" }); SH.frames(2); } },
    { name: "95-phone-receipt-strips", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("mid"); Object.assign(s.save, { bases: { "home.strip.00": [], "home.strip.02": ["depot"] }, home: "home.strip.00", moves: [] }); SH.receipt(); SH.frames(120); } },
    // the generated world's settlements and airfields (step 5a-5): a village beside its grass strip; a town's paved
    // strip with its buildings; a remote strip in the tropics and a dirt one in arid land; a boreal settlement's
    // log cabins; a final approach to a generated strip; the map and the Fly to list there, with places in every state
    { name: "82-gen-village", run: async () => { const pl = await SH.genAt(await SH.genPlace(p => p.tier === "village")); SH.townCam(pl); SH.quiet(); } },
    { name: "83-gen-town-paved", run: async () => { const s = __sky; await SH.genAt(await SH.genPlace(p => ["town", "port", "hub"].includes(p.tier) && p.rw.surf === "paved")); SH.air({ ahead: -700, alt: 110, kt: 80, yaw: 0.25 }); SH.fly(1); await SH.stream(); SH.quiet(); } },
    { name: "84-gen-grass-tropical", run: async () => { const pl = await SH.genAt(await SH.genPlace(p => p.rw.surf === "grass" && p.family === "tropical" && p.tier !== "homestead")); SH.townCam(pl, { dist: 45, pitch: 0.22, skew: -0.5 }); SH.quiet(); } },
    { name: "85-gen-dirt-arid", run: async () => { const pl = await SH.genAt(await SH.genPlace(p => p.family === "arid" && p.rw.surf === "dirt", "arid"), { clock: 15 }); SH.townCam(pl, { dist: 50, pitch: 0.25 }); SH.quiet(); } },
    { name: "86-gen-boreal", run: async () => { const s = __sky; await SH.genAt(await SH.genPlace(p => p.family === "boreal" && p.tier !== "homestead", "boreal")); SH.air({ ahead: -450, alt: 70, kt: 75, yaw: 0.35 }); SH.fly(1); await SH.stream(); SH.quiet(); } },
    { name: "87-gen-final", run: async () => { const s = __sky, gw = await SH.genPlace(p => p.tier !== "homestead"), to = await SH.genPlace(p => p !== gw && p.tier !== "homestead" && p.rw.len >= 500);
        await SH.genAt(gw, { clock: 16 }); s.discovery.raise(s.save, to.id, s.discovery.CHARTED); s.delivery.go(to.rw.id); s.delivery.load(2); s.respawn(); s.setWeather("fair"); s.setWind(3, 0.8);
        SH.final(1300, 75, 66); SH.fly(4); await SH.stream(); SH.fly(0.5); SH.quiet(); } },
    { name: "88-gen-map", run: async () => { const s = __sky, D = s.discovery, gw = await s.world.fields.gateway(), list = s.world.sites.sitesNear(gw.u, 30).map(r => s.world.fields.placeFor(r)).filter(p => p !== gw);
        await SH.genAt(gw, { clock: 12 }); list.slice(0, 3).forEach(p => D.raise(s.save, p.id, D.CHARTED)); list.slice(3, 5).forEach(p => D.raise(s.save, p.id, D.SIGHTED)); if (list[0]) D.visit(s.save, list[0].rw.id); s.save.at = gw.rw.id;
        s.arrive(gw.rw.id); s.map.hub({}); SH.frames(2); } },
    { name: "89-gen-flyto", run: async () => { const s = __sky, D = s.discovery, gw = await s.world.fields.gateway(), list = s.world.sites.sitesNear(gw.u, 30).map(r => s.world.fields.placeFor(r)).filter(p => p !== gw);
        await SH.genAt(gw, { clock: 12 }); list.slice(0, 4).forEach(p => D.raise(s.save, p.id, D.CHARTED)); list.slice(4, 6).forEach(p => D.raise(s.save, p.id, D.SIGHTED)); s.save.at = gw.rw.id;
        s.arrive(gw.rw.id); document.querySelector('#hangarCard [data-tab="missions"]').click(); SH.frames(60); } },
    // a generated village strip you own, with the hangar and the runway lights you built there, at dusk
    { name: "96-gen-owned-strip", run: async () => { const s = __sky, pl = await SH.genPlace(p => p.tier === "village" || p.tier === "fishing"); Object.assign(s.save, { bases: { "home.strip.00": [], [pl.rw.id]: ["hangar", "lights"] }, home: "home.strip.00", moves: [] });
        await SH.genAt(pl, { clock: 18.1 }); s.world.fields.rebuild(pl.rw.id); SH.frames(10); SH.townCam(pl, { dist: 70, pitch: 0.32, skew: 0.7 }); SH.quiet(); } },
    // the phone UI: a phone on its side in flight with a load aboard, the approach cue on final, the same flight held
    // upright; the hub held upright (Fly to, the departure line collapsed and opened, the cargo stepper, the arrival
    // after a first landing, the receipt of a delivery); the map's panel upright; the pause menu,
    // the main menu and the touch layout editor on a phone on its side
    { name: "63-phone-flight", vp: { width: 844, height: 390 }, run: () => { SH.phoneFlight(); SH.fly(9); SH.quiet(); SH.frames(2); } },
    // (the yaw bar held to the right, with the first flights' labels)
    { name: "63b-phone-yaw", vp: { width: 844, height: 390 }, run: () => { SH.phoneFlight(); SH.fly(4); SH.quiet(); document.body.classList.add("learn"); const b = document.getElementById("rud"), r = b.getBoundingClientRect(), ev = (t, dx) => b.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: r.left + 75 + dx, clientY: r.top + 20 })); b.setPointerCapture = () => {}; ev("pointerdown", 0); ev("pointermove", 45); SH.fly(1); SH.frames(2); } },
    { name: "64-phone-receipt", vp: { width: 390, height: 844 }, run: () => { SH.receipt(); SH.frames(120); } },
    { name: "65-phone-approach", vp: { width: 844, height: 390 }, run: () => { const s = __sky; SH.career("mid"); s.clock = 13; s.respawn(); s.setWeather("fair"); s.setWind(5, 1.2); SH.final(1600, 85, 68); SH.fly(4.5); SH.frames(2); } },
    { name: "66-phone-portrait-flight", vp: { width: 390, height: 844 }, run: () => { SH.phoneFlight(); SH.fly(9); SH.quiet(); SH.frames(2); } },
    { name: "67-phone-hub", vp: { width: 390, height: 844 }, run: () => { SH.career("mid"); SH.missions(); SH.frames(60); } },
    { name: "68-phone-hub-footer", vp: { width: 390, height: 844 }, run: () => { SH.career("mid"); SH.missions(); const f = document.querySelector("#hfoot [data-foot]"); if (f) f.click(); SH.frames(60); } },
    { name: "69-phone-cargo", vp: { width: 390, height: 844 }, run: () => { SH.career("mid"); SH.missions(); document.querySelector('#hangarCard [data-go="home.strip.03"]').click(); document.querySelector('#hangarCard [data-tab="cargo"]').click(); SH.frames(120); } },
    { name: "70-phone-arrival", vp: { width: 390, height: 844 }, run: () => { const s = __sky; SH.career("new"); s.clock = 12; s.respawn(); s.st.vel.set(0, 0, 0); s.arrive(1); SH.frames(120); } },
    { name: "71-phone-map", vp: { width: 390, height: 844 }, run: () => { const s = __sky; s.clock = 12; SH.explore(true); s.respawn(); s.arrive(); s.map.hub({ sel: "home.island.03" }); SH.frames(2); } },
    { name: "72-phone-pause", vp: { width: 844, height: 390 }, run: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 700, alt: 120, kt: 75 }); SH.fly(2); document.getElementById("pause").click(); SH.frames(2); } },
    { name: "73-phone-menu", vp: { width: 844, height: 390 }, run: () => { const s = __sky; s.clock = 11; s.respawn(); document.getElementById("bMenu").click(); SH.frames(30); } },
    { name: "75-phone-hub-landscape", vp: { width: 844, height: 390 }, run: () => { SH.career("mid"); SH.missions(); SH.frames(60); } },
    { name: "74-phone-layout", vp: { width: 844, height: 390 }, run: () => { const s = __sky; s.clock = 11; s.respawn(); s.startEdit(null); SH.frames(4); } },
    // the ground cover and the land's look (grass, wildflowers, ferns; the streamed ground's variety and canopy), from
    // the cockpit on the strip to 1,500 ft, and the water: beaches, surf and the coast from the air
    { name: "97-cover-cockpit-strip", run: () => { const s = __sky; s.clock = 9.5; s.respawn(); s.setWeather("fair"); s.setWind(4, 0.8); s.setCam("cockpit", true); SH.cover(); SH.frames(2); SH.quiet(); } },
    { name: "98-cover-meadow-low", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10; s.respawn(); s.setWeather("fair"); s.setWind(3, 1); const b = s.world.findBiome("temperate"); await SH.away(b.km, b.deg, 6, b.deg + 40, 60); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.6, pitch: 0.05, dist: 12 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    { name: "99-cover-boreal-low", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("boreal"); await SH.away(b.km, b.deg, 7, b.deg + 40, 60); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.4, pitch: 0.06, dist: 12 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    { name: "100-temperate-1500ft", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10.5; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("temperate"); await SH.away(b.km, b.deg, 460, b.deg + 40, 90); await SH.plants(); SH.quiet(); } },
    { name: "101-boreal-1500ft", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("boreal"); await SH.away(b.km, b.deg, 460, b.deg + 40, 90); await SH.plants(); SH.quiet(); } },
    { name: "102-beach-low", run: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair"); s.setWind(5, 1.0); const is = s.island(0), v = is.scenery.villages[0] || { x: is.x + is.R, z: is.z }, dx = v.x - is.x, dz = v.z - is.z, l = Math.hypot(dx, dz), x = v.x + dx / l * 90 - dz / l * 160, z = v.z + dz / l * 90 + dx / l * 160; SH.over(x, z, 9, SH.toward(x, z, is.x, is.z) + 0.9, 60); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.7, pitch: 0.12, dist: 14 }); SH.fly(0.2); SH.cover(); } },
    { name: "103-coast-1500ft", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("fair"); const is = s.island(1), x = is.x + is.R * 1.8, z = is.z + is.R * 0.6; SH.over(x, z, 460, SH.toward(x, z, is.x, is.z), 85); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.1, pitch: 0.35, dist: 24 }); SH.fly(0.3); } },
    // the flora (assets/env/vegetation/): a temperate meadow at eye height in the morning, the grass and flowers in
    // drifts round the aircraft parked in it; the edge of a temperate and of a boreal forest with its undergrowth
    // (bushes, saplings, logs, stumps, stones), from low over the meadow before it
    { name: "105-meadow-eye", run: async () => { const s = __sky; s.world.debug(false); s.clock = 8.6; s.respawn(); s.setWeather("fair"); s.setWind(3, 1); const p = SH.spot("temperate", "open"); await SH.away(p.km, p.deg, 1.4, p.deg + 70, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.9, pitch: -0.02, dist: 9 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    { name: "106-forest-edge", run: async () => { const s = __sky; s.world.debug(false); s.clock = 10; s.respawn(); s.setWeather("fair"); s.setWind(3, 1); const p = SH.spot("temperate", "edge"); await SH.away(p.km - 0.05, p.deg, 2.5, p.deg, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.4, pitch: 0.07, dist: 15 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    { name: "107-boreal-edge", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); s.setWind(2, 1); const p = SH.spot("boreal", "edge"); await SH.away(p.km - 0.05, p.deg, 2.5, p.deg, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.4, pitch: 0.07, dist: 15 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    { name: "104-streamed-beach-low", run: async () => { const s = __sky; s.world.debug(false); s.clock = 14.5; s.respawn(); s.setWeather("fair"); s.setWind(5, 1); const km = s.world.coast(500, 900, 165); await SH.away(km - 0.25, 165, 12, 255, 60); await SH.plants(); SH.cover(); SH.quiet(); } },
    // the developer's world map (?geo, step 5a-2): the whole planet, the region round home, a river system close up,
    // and the climate layers
    { name: "40-geo-planet", run: () => __sky.geoMap({ view: "planet", layer: "relief", rivers: true }) },
    { name: "41-geo-region", run: () => __sky.geoMap({ view: "region", layer: "relief", rivers: true }) },
    { name: "42-geo-rivers", run: () => __sky.geoMap({ view: "rivers", layer: "relief", rivers: true }) },
    { name: "43-geo-rain", run: () => __sky.geoMap({ view: "planet", layer: "rain", rivers: false }) },
    { name: "44-geo-temperature", run: () => __sky.geoMap({ view: "planet", layer: "temperature", rivers: false }) },
    { name: "45-geo-biomes", run: () => __sky.geoMap({ view: "region", layer: "biomes", rivers: true }) },
    // the sky, clouds and light (the atmosphere, cumulus, stratus, cirrus, shadows): sunrise over the sea, midday
    // cumulus seen from below, an overcast from under the stratus, sunset from 1500 ft facing the sun, inside a cumulus,
    // above the stratus, hazy, low sun with long shadows over the strip and trees, the aircraft's shadow on short final
    { name: "110-sky-sunrise", run: () => { const s = __sky; s.clock = 6.25; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 200, kt: 80, yaw: 1.7 }); SH.fly(2); SH.quiet(); } },
    { name: "111-sky-midday-cumulus", run: () => { const s = __sky; s.clock = 12.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 300, kt: 80, yaw: 0.9 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 3.0, pitch: -0.18, dist: 14 }); SH.fly(1); SH.quiet(); } },
    { name: "112-sky-overcast", run: () => { const s = __sky; s.clock = 13; s.respawn(); s.setWeather("showers", 3); SH.air({ ahead: 900, alt: 250, kt: 80, yaw: -0.4 }); SH.fly(2); SH.quiet(); } },
    { name: "113-sky-sunset-1500ft", run: () => { const s = __sky; s.clock = 17.9; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 460, kt: 85, yaw: 2.3 }); SH.fly(2); SH.quiet(); } },
    { name: "114-sky-in-cloud", run: () => { const s = __sky, st = s.st; s.clock = 11; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 300, kt: 80 }); SH.frames(2);
        const c = s.clouds.filter(c => c.visible && !c.userData.cell).sort((a, b) => a.position.distanceTo(st.pos) - b.position.distanceTo(st.pos))[0], g = c.geometry.userData;
        st.pos.set(c.position.x - g.W * 0.25, c.position.y + g.H * 0.35, c.position.z); st.q.set(0, Math.sin(-Math.PI / 4), 0, Math.cos(-Math.PI / 4)); st.vel.set(1, 0, 0).multiplyScalar(40); SH.fly(0.6); SH.quiet(); } },
    { name: "115-sky-above-stratus", run: () => { const s = __sky; s.clock = 15.5; s.respawn(); s.setWeather("showers", 5); SH.air({ ahead: 900, alt: 1500, kt: 85, yaw: 2.0 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.6, pitch: 0.12, dist: 16 }); SH.fly(1); SH.quiet(); } },
    { name: "116-sky-hazy", run: () => { const s = __sky; s.clock = 16; s.respawn(); s.setWeather("hazy"); SH.air({ ahead: 900, alt: 250, kt: 80, yaw: 2.6 }); SH.fly(2); SH.quiet(); } },
    { name: "117-light-low-sun-strip", run: () => { const s = __sky; s.clock = 7.2; s.respawn(); s.setWeather("fair"); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.6, pitch: 0.22, dist: 34 }); SH.frames(60); SH.quiet(); } },
    // the volumetric clouds and the cascaded shadows: towering cumulus over a shower seen from 3,000 ft, flying into a
    // cumulus, midday cumulus close by from level with their bases, and a forest's long shadows at a low sun from 1,000 ft
    { name: "119-sky-towering-cumulus-3000ft", run: () => { const s = __sky, st = s.st; s.clock = 15; s.respawn(); s.setWeather("scattered", 4); SH.air({ ahead: 900, alt: 0, kt: 90 }); SH.frames(2);
        const c = s.wx.cells[0], x = c.x - 4200, z = c.z + 1500; st.pos.set(x, 915, z); const h = SH.toward(x, z, c.x, c.z); st.q.set(0, Math.sin(h / 2), 0, Math.cos(h / 2)); st.vel.set(-Math.sin(h), 0, -Math.cos(h)).multiplyScalar(46); SH.fly(1.5); SH.quiet(); } },
    { name: "120-sky-into-cloud", run: () => { const s = __sky, st = s.st; s.clock = 11.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 300, kt: 80 }); SH.frames(2);
        const c = s.clouds.filter(c => c.visible && !c.userData.cell).sort((a, b) => a.position.distanceTo(st.pos) - b.position.distanceTo(st.pos))[0], g = c.geometry.userData;
        st.pos.set(c.position.x - g.W * 0.75, c.position.y + g.H * 0.3, c.position.z + 30); st.q.set(0, Math.sin(-Math.PI / 2 / 2), 0, Math.cos(-Math.PI / 2 / 2)); st.vel.set(1, 0, 0).multiplyScalar(42); SH.fly(0.8); SH.quiet(); } },
    { name: "121-sky-cumulus-close", run: () => { const s = __sky, st = s.st; s.clock = 13.5; s.respawn(); s.setWeather("fair"); SH.air({ ahead: 900, alt: 300, kt: 80 }); SH.frames(2);
        const c = s.clouds.filter(c => c.visible && !c.userData.cell).sort((a, b) => a.position.distanceTo(st.pos) - b.position.distanceTo(st.pos))[0], x = c.position.x - 1400, z = c.position.z + 500;
        st.pos.set(x, c.position.y - 40, z); const h = SH.toward(x, z, c.position.x, c.position.z); st.q.set(0, Math.sin(h / 2), 0, Math.cos(h / 2)); st.vel.set(-Math.sin(h), 0, -Math.cos(h)).multiplyScalar(42); SH.fly(0.8); SH.quiet(); } },
    { name: "122-light-forest-low-sun-1000ft", run: () => { const s = __sky; s.clock = 17.5; s.respawn(); s.setWeather("fair"); const is = s.island(1), x = is.x + 600, z = is.z + 650; SH.over(x, z, 305, SH.toward(x, z, is.x, is.z), 80); SH.fly(0.5); SH.quiet(); } },
    // cumulus over high ground (the streamed world's mountains): their bases above the hills, not in them
    { name: "130-sky-clouds-over-mountains", run: async () => { const s = __sky; s.world.debug(false); s.clock = 11; s.respawn(); s.setWeather("fair"); const b = s.world.findBiome("snow"); await SH.away(b.km - 6, b.deg, 250, b.deg, 85); s.setWeather("fair"); SH.fly(2); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.9, pitch: 0.02, dist: 16 }); SH.fly(0.5); SH.quiet(); } },
    { name: "118-light-landing-shadow", run: () => { const s = __sky; s.clock = 12.3; s.respawn(); s.setWeather("fair"); SH.final(-60, 4); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.4, pitch: 0.3, dist: 16 }); SH.fly(0.4); SH.quiet(); } },
    // the meadow at a low morning sun, looking into it: the grass, flowers and leaves lit through (render/sky.js
    // translucency)
    { name: "109-meadow-backlit", run: async () => { const s = __sky; s.world.debug(false); s.clock = 6.7; s.respawn(); s.setWeather("fair"); s.setWind(3, 1); const p = SH.spot("temperate", "edge"); await SH.away(p.km + 0.04, p.deg, 1.4, p.deg + 70, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true);
        const f = new s.SUN.constructor(0, 0, -1).applyQuaternion(s.st.q); f.y = 0; f.normalize(); const r = new s.SUN.constructor(-f.z, 0, f.x);
        Object.assign(s.cam.orbit, { yaw: Math.atan2(-s.SUN.dot(r), s.SUN.dot(f)), pitch: 0.02, dist: 10 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    // a home island's undergrowth (world/scatter.js scatterUnder): bushes, logs, stumps and stones among its trees,
    // from low beside the thickest clump of them near the home strip, swaying in a breeze
    { name: "123-home-undergrowth", run: async () => { const s = __sky; s.clock = 10; s.respawn(); s.setWeather("fair"); s.setWind(5, 1); await s.sceneryReady(60000, true);
        const U = s.world.under(), P = s.st.pos, near = U.filter(u => Math.hypot(u.x - P.x, u.z - P.z) < 2500), trees = [];
        for (const is of s.land) if (is.flora) for (let i = 0; i < is.flora.n; i++) if (Math.hypot(is.flora.x[i] - P.x, is.flora.z[i] - P.z) < 2600) trees.push([is.flora.x[i], is.flora.z[i]]);
        const treesBy = (x, z, r) => trees.reduce((n, [a, b]) => n + (Math.abs(a - x) < r && Math.abs(b - z) < r ? 1 : 0), 0);
        // the most undergrowth (not counting stones) at the edge of the trees: a clump with few trees in it, and the
        // camera's spot beside it clear of them
        let best = near[0], bs = -1e9;
        for (let k = 0, m = Math.min(400, near.length); k < m; k++) { const c = near[Math.floor(k * near.length / m)]; let n = 0; for (const u of near) if (Math.abs(u.x - c.x) < 16 && Math.abs(u.z - c.z) < 16 && !/stones/.test(u.model)) n++; const sc = n - 2 * treesBy(c.x, c.z, 10) - 6 * treesBy(c.x + 16, c.z + 12, 9); if (sc > bs) { bs = sc; best = c; } }
        const x = best.x + 16, z = best.z + 12; SH.over(x, z, 3, SH.toward(x, z, best.x, best.z), 45);
        const st = s.st, Q = st.pos.clone(), V = st.vel.clone(), R = st.q.clone();
        for (let i = 0; i < 400 && s.world.flora.state !== "ready"; i++) { SH.frames(1); st.pos.copy(Q); st.vel.copy(V); st.q.copy(R); await new Promise(ok => setTimeout(ok, 25)); }
        await s.sceneryReady(60000); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.75, pitch: 0.12, dist: 12 });
        for (let i = 0; i < 30; i++) { SH.frames(1); st.pos.copy(Q); st.vel.copy(V); st.q.copy(R); } SH.cover(); SH.quiet(); } },
    // ---------- Veilcrown (src/data/epic.js): positions from the island's middle, metres ----------
    // the places to come upon and the shores' life
    { name: "300-sight-keepers-air", run: () => SH.sight(0, [150, 60, -385], [74, 1, -443]) },
    { name: "301-sight-keepers-beach", run: () => SH.sight(0, [82, 1.7, -455], [70, 1.6, -444]) },
    { name: "302-sight-keepers-jetty", run: () => SH.sight(0, [72.5, 1.7, -441.5], [86, 0.6, -426]) },
    { name: "303-sight-keepers-inside", run: () => SH.sight(0, [67.4, 1.65, -446.2], [62, 1.0, -449.4], { inside: true, fov: 74 }) },
    { name: "304-sight-netpoint", run: () => SH.sight(0, [-79, 1.7, 413], [-90, 0.8, 402]) },
    { name: "305-sight-lookout", run: () => SH.sight(0, [98, 6, 380], [80, 4, 361]) },
    { name: "306-sight-lagoonhouse", run: () => SH.sight(1, [228, 2.2, -92], [246, 1.8, -116]) },
    { name: "307-sight-lagoonhouse-inside", run: () => SH.sight(1, [244.2, 1.65, -117.4], [249.2, 1.0, -121], { inside: true, fov: 74 }) },
    { name: "308-sight-greenhouse", run: () => SH.sight(1, [119, 1.7, 99.5], [125, 1.8, 86]) },
    { name: "309-sight-greenhouse-inside", run: () => SH.sight(1, [123.2, 1.65, 87.2], [127.4, 1.0, 84.2], { inside: true, fov: 74 }) },
    { name: "310-sight-greenhouse-dusk", run: () => SH.sight(1, [118, 1.7, 98], [125, 1.8, 86], { clock: 18.6 }) },
    { name: "311-sight-windpump", run: () => SH.sight(1, [112, 1.7, 243], [100, 4, 230]) },
    { name: "312-sight-shellhouse", run: () => SH.sight(100, [160, 1.7, 180], [149, 1.4, 166]) },
    { name: "313-sight-castaway", run: () => SH.sight(101, [-171, 1.7, 36], [-161, 0.7, 30]) },
    { name: "314-sight-landing", run: () => SH.sight("blank", [3866, 1.7, -742], [3880, 1.6, -759]) },
    { name: "315-sight-landing-air", run: () => SH.sight("blank", [3930, 60, -690], [3880, 1, -758]) },
    { name: "316-sight-crawler", run: () => SH.sight("blank", [2430, 1.7, -31], [2440, 1.2, -40]) },
    { name: "317-sight-secondhouse", run: () => SH.sight("blank", [2790, 1.7, 474], [2800, 1.8, 460]) },
    { name: "318-sight-secondhouse-inside", run: () => SH.sight("blank", [2800.6, 1.65, 461.6], [2799.4, 1.0, 456.5], { inside: true, fov: 74 }) },
    { name: "320-shore-crab-near", run: () => SH.sight(0, [84, 1.7, -452], [78, 0.2, -446], { fov: 45, animal: ["keepers.crabs", 0.18, 0.2, 0.42] }) },
    { name: "321-shore-crab-5m", run: () => SH.sight(0, [84, 1.7, -452], [78, 0.2, -446], { fov: 45, animal: ["keepers.crabs", 2, 1.5, 4.2] }) },
    { name: "322-shore-redcrab-near", run: () => SH.sight(1, [240, 1.7, -88], [246, 0.2, -95], { fov: 45, animal: ["cove.crabs", 0.18, 0.2, 0.42] }) },
    { name: "323-shore-wader-near", run: () => SH.sight(0, [-60, 1.7, 400], [-70, 0.2, 412], { fov: 45, aim: 0.09, animal: ["netpoint.waders", 0.46, 0.16, 0.16] }) },
    { name: "324-shore-wader-5m", run: () => SH.sight(0, [-60, 1.7, 400], [-70, 0.2, 412], { fov: 45, aim: 0.09, animal: ["netpoint.waders", 4.2, 1.4, 2.2] }) },
    { name: "325-shore-turtle", run: () => SH.sight(100, [150, 1.7, 182], [165, 0.3, 192], { fov: 50, aim: 0.15, animal: ["shell.turtles", 1.2, 0.9, 1.4] }) },
    { name: "326-shore-fish", run: () => SH.sight(1, [246.6, 2.9, -111], [252, -1, -122], { fov: 60 }) },
    { name: "200-isle-from-home-20km", run: () => SH.isle([-19500, 190, 5900], [0, 420, -200], { clock: 8.2, fov: 34 }) },
    { name: "201-isle-arrival-1500ft", run: () => SH.isle([-4650, 457, 1250], [-1000, 520, 250], { clock: 16.4, plane: 22 }) },
    { name: "202-isle-canyon", run: () => SH.isle([-3000, 110, 760], [-1900, 200, 560], { clock: 15.5 }) },
    { name: "203-isle-veil", run: () => SH.isle([-2300, 130, 700], [-1780, 165, 500], { clock: 16.5 }) },
    { name: "204-isle-lake", run: () => SH.isle([-470, 306, 300], [1500, 500, -560], { clock: 15.7 }) },
    { name: "205-isle-crater-over-cleft", run: () => SH.isle([-1900, 520, 560], [600, 380, -200], { clock: 17.4 }) },
    { name: "206-isle-forest-floor", run: () => SH.isle([-150, -1.8, 1030], [-105, -8, 1075], { clock: 13 }) },
    { name: "207-isle-strip-approach", run: () => SH.isle([430, 372, -178], [1475, 318, -498], { clock: 15.6, plane: 24 }) },
    { name: "208-isle-dawn-mist", run: () => SH.isle([1500, 560, 700], [-900, 300, 200], { clock: 6.6 }) },
    { name: "209-isle-golden", run: () => SH.isle([-3700, 330, 2300], [-700, 560, -300], { clock: 17.7, plane: 22 }) },
    { name: "210-isle-eyelet", run: () => SH.isle([-4600, 45, -2060], [-4340, 52, -2310], { clock: 15 }) },
    { name: "211-isle-throat", run: () => SH.isle([4160, 40, 3060], [3900, 32, 3330], { clock: 9 }) },
    { name: "212-isle-blindwater", run: () => SH.isle([3100, 700, -3700], [2350, 460, -2780], { clock: 9 }) },
    { name: "213-isle-behind-veil", run: () => SH.isle([-1772, 150, 415], [-1822, 128, 560], { clock: 16.5, fov: 80 }) },
    { name: "214-isle-lantern-grove", run: () => SH.isle([140, 333, -1130], [60, 306, -1330], { clock: 22.5 }) },
    { name: "215-isle-camp", run: () => SH.isle([744, -3.2, 716], [764, -1.4, 694], { clock: 16.5 }) },
    { name: "216-isle-wreck", run: () => SH.isle([-1945, 262, 2550], [-1900, 222, 2505], { clock: 10 }) },
    { name: "217-isle-stones", run: () => SH.isle([93, 311, -338], [40, 312, -326], { clock: 17.6 }) },
    { name: "218-isle-rookery", run: () => SH.isle([-420, 60, -4130], [-120, 105, -3850], { clock: 11 }) },
    { name: "219-isle-kettles", run: () => SH.isle([1000, 205, 2590], [885, 174, 2505], { clock: 11.5 }) },
    { name: "220-isle-widows-ledge", run: () => SH.isle([3860, 560, 640], [3540, 474, 240], { clock: 8 }) },
    { name: "221-isle-lake-shore", run: () => SH.isle([955, 294.5, 8], [-900, 430, 330], { clock: 7.4 }) },
    // the forest's trees (src/data/scenery.js STANDS): in it, from its edge, 40 m over its tops, and from 300 m
    { name: "224-isle-trees-ground", run: () => SH.isle([-2816, -1.8, 1293], [-2781, -10, 1328], { clock: 10.5, fov: 70 }) },
    { name: "225-isle-trees-edge", run: () => SH.isle([-3420, -2.5, 1010], [-3300, -14, 960], { clock: 15.5, fov: 60 }) },
    { name: "226-isle-trees-over40", run: () => SH.isle([-3130, -70, 1330], [-2850, -14, 1130], { clock: 9.5 }) },
    { name: "227-isle-trees-over300", run: () => SH.isle([-3350, -320, 1650], [-2700, -10, 1000], { clock: 9.5 }) },
    { name: "228-isle-trees-over300-grove", run: () => SH.isle([100, -320, 1650], [380, -10, 950], { clock: 15 }) },
    { name: "251-blank-trees-ground", run: () => SH.isle([-700, -1.8, -2600], [-655, -9, -2555], { key: "blank", clock: 10.5, fov: 70 }) },
    { name: "252-blank-trees-edge", run: () => SH.isle([-330, -2.5, -2460], [-370, -13, -2640], { key: "blank", clock: 15.5, fov: 60 }) },
    { name: "253-blank-trees-over40", run: () => SH.isle([-1000, -70, -2350], [-650, -14, -2650], { key: "blank", clock: 9.5 }) },
    { name: "254-blank-trees-over300", run: () => SH.isle([-1500, -320, -2000], [-600, -10, -2800], { key: "blank", clock: 9.5 }) },
    { name: "255-blank-trees-over300-south", run: () => SH.isle([-300, -320, 1700], [-950, -10, 2450], { key: "blank", clock: 15 }) },
    { name: "256-blank-trees-plain", run: () => SH.isle([1150, -14, -330], [1500, -6, -700], { key: "blank", clock: 9.5 }) },
    // from the sea, level, at three heights: nothing crosses the mountains at the height of the horizon behind them (tallHaze)
    { name: "224-isle-level-160m", run: () => SH.isle([7000, 160, 3000], [0, 160, 0], { clock: 10, fov: 40 }) },
    { name: "225-isle-level-450m", run: () => SH.isle([7000, 450, 3000], [0, 450, 0], { clock: 10, fov: 40 }) },
    { name: "226-isle-level-900m", run: () => SH.isle([7000, 900, 3000], [0, 900, 0], { clock: 10, fov: 40 }) },
    // on floats on the Mere, the Fang behind
    { name: "223-isle-floatplane", run: async () => { const s = __sky, up = s.save.up; up.floats = 1; s.spec(); s.dress(); await SH.isle([300, 291.9, 330], [420, 293.5, 262], { clock: 16.6, fov: 48 }); const st = s.st, C = s.freeCam.pos; s.freeCam.at.set(C.x + 500, 356, C.z - 330);
        s.state = "fly"; st.pos.set(C.x + 24, 291.6, C.z - 17); st.q.set(0, Math.sin(0.9), 0, Math.cos(0.9)); st.vel.set(0, 0, 0); st.thr = st.rpm = 0; SH.fly(4); SH.quiet(); } },
    { name: "222-isle-chart", run: () => { const s = __sky, sv = s.save, D = s.discovery; SH.career("mid"); for (const id of ["epic.veilcrown", "epic.veilcrown.mere"]) D.raise(sv, id, D.CHARTED); sv.finds = ["veil", "thread", "blindwater", "eyelet", "camp"].map(k => "epic.veilcrown.find." + k); s.map.hub(); s.map.select("epic.veilcrown"); const A = s.atlas; A.view.k = 0.058; A.view.cx = 19500; A.view.cz = -5200; s.map.zoom(1.0001); } },
    // ---------- The Blank (src/data/epic.js) and the great animals (src/life/) ----------
    { name: "230-blank-in-its-cloud", run: () => SH.isle([9500, 260, -2900], [0, 500, 0], { key: "blank", clock: 11, fov: 50 }) },
    { name: "231-blank-river-mouth", run: () => SH.isle([5700, 210, -1250], [1500, 240, 0], { key: "blank", clock: 6.9, plane: 24 }) },
    { name: "232-blank-valley", run: () => SH.isle([3050, 240, -420], [300, 190, 350], { key: "blank", clock: 7.6 }) },
    { name: "233-blank-herd-air", run: () => SH.beside("sauropod", 4, [95, 46, 70], { clock: 8.6, aim: 0.2 }) },
    { name: "234-blank-longnecks", run: () => SH.beside("sauropod", 0, [16, 2.4, 24], { clock: 9.2, aim: 0.62 }) },
    { name: "235-blank-callers", run: () => SH.beside("duckbill", 3, [9, 2.2, 13], { clock: 10 }) },
    { name: "236-blank-ringfrills", run: () => SH.beside("horned", 2, [10, 2.6, 16], { clock: 16 }) },
    { name: "237-blank-hunter", run: () => SH.beside("hunter", 0, [6, 1.6, 11], { clock: 17.2, aim: 0.6 }) },
    { name: "238-blank-nests", run: () => SH.isle([-318, -4, -2402], [-338, -1, -2430], { key: "blank", clock: 9.5 }) },
    { name: "239-blank-tar", run: () => SH.isle([2235, -26, 1690], [2130, -1, 1730], { key: "blank", clock: 15 }) },
    { name: "240-blank-prints", run: () => SH.isle([1950, -38, 2215], [1790, -1, 2395], { key: "blank", clock: 16 }) },
    { name: "241-blank-amber", run: () => SH.isle([2500, 230, 2350], [2760, 280, 2700], { key: "blank", clock: 17.9 }) },
    { name: "242-blank-elder", run: () => SH.isle([-2520, 170, -1200], [-2850, 180, -1550], { key: "blank", clock: 10 }) },
    { name: "243-blank-survey", run: () => SH.isle([905, -9, -2735], [880, -2, -2762], { key: "blank", clock: 11 }) },
    { name: "244-blank-dusk", run: () => SH.isle([1560, 76, -300], [700, 160, 560], { key: "blank", clock: 17.7 }) },
    { name: "245-blank-deep", run: () => SH.beside("marine", a => a.up && !a.phase, [14, 3.4, 8], { clock: 9.5, aim: 0.4 }) },
    { name: "247-blank-off-your-wing", run: async () => { await SH.isle([3050, 330, -1300], [1500, 330, -1500], { key: "blank", clock: 9.5, plane: 17 }); const s = __sky, d = s.freeCam.at.clone().sub(s.freeCam.pos).normalize(), W = s.epic.EL.views.get("blank").creatures.W;
        // straight on at 78 kt until one has taken its place
        for (let i = 0; i < 2400 && !W.agents.some(a => a.formed > 3); i++) { s.freeCam.pos.addScaledVector(d, 40 / 60); s.freeCam.at.addScaledVector(d, 40 / 60); SH.step(); if (i % 5 === 0) await new Promise(r => setTimeout(r, 3)); }
        const a = W.agents.filter(q => q.beside).sort((p, q) => q.formed - p.formed)[0]; if (a) { const E = s.epic.epicIsle("blank"), r = new d.constructor(-d.z, 0, d.x); s.freeCam.pos.addScaledVector(r, -13 * a.wing).addScaledVector(d, -9); s.freeCam.at.set(E.X + a.x, a.y - 1, E.Z + a.z); s.freeCam.fov = 66; s.state = "pinned2"; } SH.frames(1); SH.quiet(); } },
    // (heads and necks turned to an aircraft going by behind the camera: held up as long as it takes)
    { name: "249-blank-watched", run: async () => { await SH.beside("sauropod", 0, [44, 9, 74], { clock: 9.4, aim: 0.6, fov: 34, plane: -150 }); const s = __sky, W = s.epic.EL.views.get("blank").creatures.W; for (let i = 0; i < 420; i++) { for (const a of W.herds[0].all) { a.startle = 0; a.watch = 5; } SH.step(); if (i % 5 === 0) await new Promise(r => setTimeout(r, 3)); } SH.quiet(); } },
    { name: "250-blank-watched-near", run: async () => { await SH.beside("horned", 0, [18, 3.5, 22], { clock: 10, plane: -240 }); const s = __sky, W = s.epic.EL.views.get("blank").creatures.W; for (let i = 0; i < 300; i++) { for (const a of W.herds.find(h => h.id === "horned").all) { a.startle = 0; a.watch = 5; } SH.step(); if (i % 5 === 0) await new Promise(r => setTimeout(r, 3)); }
        // from the side where most of them can bring their heads round to us (a neck goes about 57 degrees), nobody within 12 m of the camera
        const E = s.epic.epicIsle("blank"), A = W.herds.find(h => h.id === "horned").all, mx = A.reduce((n, a) => n + a.x, 0) / A.length, mz = A.reduce((n, a) => n + a.z, 0) / A.length, wrap = v => Math.atan2(Math.sin(v), Math.cos(v)); let best = null;
        for (let b = 0; b < 24; b++) {
            const dx = Math.sin(b * Math.PI / 12), dz = Math.cos(b * Math.PI / 12); let d = 6; while (d < 200 && W.agents.some(a => Math.hypot(a.x - mx - dx * d, a.z - mz - dz * d) < 12)) d += 2;
            const x = mx + dx * d, z = mz + dz * d, n = A.filter(a => { const t = Math.abs(wrap(Math.atan2(x - a.x, z - a.z) - a.hd)); return Math.hypot(a.x - x, a.z - z) < 45 && t < 1 && t > 0.25; }).length; if (!best || n > best.n) best = { n, x, z, dx, dz };
        }
        const { x, z, dx, dz } = best, near = A.filter(a => Math.abs(wrap(Math.atan2(x - a.x, z - a.z) - a.hd)) < 1).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z))[0] || A[0];
        s.freeCam.pos.set(E.X + x, E.C.ground(x, z) + 3.2, E.Z + z); s.freeCam.at.set(E.X + near.x, near.y + near.k.length_m * 0.3, E.Z + near.z); s.freeCam.fov = 38;
        // the aircraft behind the camera, as far off as it was, so what they look at is us
        for (let i = 0; i < 200; i++) { s.st.pos.set(E.X + x + dx * 230, s.freeCam.pos.y + 40, E.Z + z + dz * 230); s.state = "pinned"; for (const a of A) { a.startle = 0; a.watch = 5; } SH.frames(1); if (i % 5 === 0) await new Promise(r => setTimeout(r, 3)); } SH.quiet(); } },
    { name: "248-blank-stampede", run: async () => { await SH.beside("duckbill", 0, [70, 24, 60], { clock: 16.4, aim: 0.3 }); const s = __sky, W = s.epic.EL.views.get("blank").creatures.W, H = W.herds.find(h => h.id === "duckbill"), E = s.epic.epicIsle("blank"); W.scare(H, H.x + 200, H.z + 200, "test");
        for (let i = 0; i < 260; i++) { SH.step(); if (i % 5 === 0) await new Promise(r => setTimeout(r, 3)); } const m = H.all.reduce((o, a) => ({ x: o.x + a.x / H.all.length, z: o.z + a.z / H.all.length }), { x: 0, z: 0 }), q = H.hd + 0.7; s.freeCam.pos.set(E.X + m.x + Math.sin(q) * 40, 0, E.Z + m.z + Math.cos(q) * 40); s.freeCam.pos.y = E.C.ground(s.freeCam.pos.x - E.X, s.freeCam.pos.z - E.Z) + 5; s.freeCam.at.set(E.X + m.x, E.C.ground(m.x, m.z) + 1.5, E.Z + m.z); for (let i = 0; i < 12; i++) SH.step(); SH.quiet(); } },
    { name: "246-blank-bar", run: () => SH.isle([2905, -42, -55], [2640, -1, 230], { key: "blank", clock: 9 }) },
    // the dinosaurs' hills, from five places that stay as they are: on a slope, below a face, 30 m past a face, 300 m up, from 3 km
    { name: "260-hills-slope", run: () => SH.isle([2760, -1.7, -2380], [2690, 352, -2290], { key: "blank", clock: 14.5 }) },
    { name: "261-hills-face", run: () => SH.isle([4320, -1.7, 2180], [4122, 420, 2180], { key: "blank", clock: 9.5 }) },
    { name: "262-hills-past", run: () => SH.isle([3379, 940, 2703], [3348, 925, 2518], { key: "blank", clock: 10 }) },
    { name: "263-hills-300", run: () => SH.isle([-300, 380, -1500], [-1500, 330, -500], { key: "blank", clock: 10 }) },
    { name: "264-hills-3km", run: () => SH.isle([1500, 330, -700], [-1500, 420, -500], { key: "blank", clock: 10 }) },
    // the Stone Choir (src/data/epic.js)
    { name: "260-choir-from-the-sea", run: () => SH.isle([6300, 420, 5300], [500, 190, 500], { key: "choir", clock: 16.4, fov: 46 }) },
    { name: "261-choir-from-home", run: () => SH.isle([-8600, 520, -3300], [-900, 230, -500], { key: "choir", clock: 10, fov: 42 }) },
    { name: "262-choir-door", run: () => SH.isle([-1330, 85, -1165], [-420, 80, -420], { key: "choir", clock: 10.5, plane: 24 }) },
    { name: "263-choir-nave", run: () => SH.isle([-330, 58, -285], [1014, 62, 844], { key: "choir", clock: 9, plane: 24 }) },
    { name: "264-choir-lectern", run: () => SH.isle([2330, 300, 600], [1313, 200, 51], { key: "choir", clock: 16, plane: 26 }) },
    { name: "265-choir-heart", run: () => SH.isle([960, 330, 1990], [668, 60, 1599], { key: "choir", clock: 11.5 }) },
    { name: "266-choir-organist", run: () => SH.isle([2230, 150, 1130], [1810, 150, 782], { key: "choir", clock: 16.5 }) },
    { name: "267-choir-triplet", run: () => SH.isle([-235, 38, 1134], [80, 38, 1050], { key: "choir", clock: 9.5 }) },
    { name: "268-choir-bridge", run: () => SH.isle([340, 140, -560], [400, 146, -503], { key: "choir", clock: 9.5 }) },
    { name: "269-choir-garden", run: () => SH.isle([1130, 152, 225], [1222, 124, 150], { key: "choir", clock: 15.5 }) },
    { name: "270-choir-well", run: () => SH.isle([1560, 150, -1010], [1750, 170, -1250], { key: "choir", clock: 18 }) },
    { name: "271-choir-junk", run: () => SH.isle([1000, 52, 1618], [964, -3, 1650], { key: "choir", clock: 12 }) },
    { name: "272-choir-embers", run: () => SH.isle([560, 60, 330], [880, 5, -20], { key: "choir", clock: 22 }) },
    { name: "273-choir-village", run: () => SH.isle([800, 60, -2760], [1060, 8, -2640], { key: "choir", clock: 9 }) },
    { name: "274-choir-long-sand", run: () => SH.isle([2260, 90, 2360], [2640, 0, 1820], { key: "choir", clock: 14 }) },
    { name: "275-choir-stair", run: () => SH.isle([395, 62, 640], [575, 40, 690], { key: "choir", clock: 15 }) },
    { name: "276-choir-shrine", run: () => SH.isle([-560, 34, 1722], [-868, 14, 1866], { key: "choir", clock: 9 }) },
    { name: "278-choir-dolphins", run: () => SH.isle([345, 9, 1262], [384, 0, 1180], { key: "choir", clock: 9.5, fov: 45, secs: 4 }) },
    { name: "279-choir-beach", run: () => SH.isle([1610, 22, -2600], [1500, 6, -2700], { key: "choir", clock: 9 }) },
    { name: "280-choir-monkeys", run: () => SH.critter("monkey_sitting", 0, [2.2, 1.1, 3], { key: "choir", clock: 9 }) },
    { name: "281-choir-turtles", run: () => SH.critter("turtle_swimming", 1, [2, 9, 5], { key: "choir", clock: 10 }) },
    // the dolphins and the whales (src/life/opensea.js): from the water, from 30 m and from 300 m
    { name: "290-dolphin-leap", run: () => SH.sea("home.sea.dolphin", 1, [5, 1.3, 1.5], { aim: [0, 1, 0.3], clip: "leap", frame: 0.42 }) },
    { name: "291-dolphin-entry", run: () => SH.sea("home.sea.dolphin", 1, [4.5, 1.2, 1.5], { aim: [0, 0.4, 0.4], clip: "leap", frame: 0.56 }) },
    { name: "292-dolphin-breath", run: () => SH.sea("home.sea.dolphin", 1, [2.4, 1.1, 1.8], { aim: [0, 0.05, 0.2], clip: "surface", frame: 0.45, fov: 55 }) },
    { name: "293-dolphins-30m", run: () => SH.sea("home.sea.dolphin", 0, [18, 30, -12], { aim: [0, 0, -2], deep: 0.8, fov: 45 }) },
    { name: "294-dolphins-boat", run: () => SH.seaBoat() },
    { name: "294b-dolphin-looks", run: () => SH.seaLook() },
    { name: "295-humpback-blow", run: () => SH.sea("veilcrown.sea.humpback", 0, [22, 2.2, 12], { aim: [0, 1.5, 2], clip: "blow", frame: 0.4 }) },
    { name: "296-humpback-flukes", run: () => SH.sea("veilcrown.sea.humpback", 0, [16, 2.5, -20], { aim: [0, 1.5, -3], clip: "dive", frame: 0.55 }) },
    { name: "297-humpback-breach", run: () => SH.sea("veilcrown.sea.humpback", 0, [34, 2.5, 14], { aim: [0, 4, 0], clip: "breach", frame: 0.42 }) },
    { name: "298-humpback-splash", run: () => SH.sea("veilcrown.sea.humpback", 0, [34, 3, 14], { aim: [0, 3, 0], clip: "breach", frame: 0.62 }) },
    { name: "299-humpback-30m", run: () => SH.sea("veilcrown.sea.humpback", 0, [14, 30, -16], { aim: [0, 0, 1], deep: 2.5 }) },
    { name: "300-bluewhale-30m", run: () => SH.sea("blank.sea.bluewhale", 0, [18, 30, -18], { aim: [0, 0, 1], clip: "blow", frame: 0.5, fov: 60 }) },
    { name: "301-bluewhale-300m", run: () => SH.sea("blank.sea.bluewhale", 0, [330, 300, -200], { aim: [0, 0, 0], clip: "blow", frame: 0.42 }) },
    { name: "302-bluewhale-blow-far", run: () => SH.sea("blank.sea.bluewhale", 0, [900, 60, -700], { aim: [0, 0, 0], clip: "blow", frame: 0.45, fov: 40 }) },
    { name: "303-bluewhale-side", run: () => SH.sea("blank.sea.bluewhale", 0, [26, 3, 14], { aim: [0, 0.5, 3], clip: "blow", frame: 0.45 }) },
    { name: "304-dolphins-60m", run: () => SH.sea("home.sea.dolphin", 0, [6, 60, -34], { aim: [0, 0, 0], fov: 50 }) },
    { name: "305-bluewhale-shadow", run: () => SH.sea("blank.sea.bluewhale", 0, [20, 70, -34], { aim: [6, 0, 0], deep: 1.2, shadow: [16, 0, 2, 45], fov: 48 }) },
    { name: "306-dolphins-depths", run: () => SH.sea("home.sea.dolphin", 0, [10, 26, -14], { aim: [0, 0, 0], deep: [0.2, 2, 5, 10], fov: 50 }) },
    // the big lizards: on Home Key, The Blank and Veilcrown
    { name: "282-lizards-shore", run: () => SH.lizard("iguana_shore", 6, [3.8, 1.6, 4.6], { aim: [0, 0, 0], fov: 60 }) },
    { name: "283-lizards-shore-near", run: () => SH.lizard("iguana_shore", 1, [1.2, 0.7, 1.9], { aim: [0, 0.15, 0.35] }) },
    { name: "284-lizards-green", run: () => SH.lizard("iguana", 1, [2.6, 1.1, 1.4], { aim: [0, 0.1, 0] }) },
    { name: "285-lizards-green-head", run: () => SH.lizard("iguana", 3, [0.8, 0.45, 1.5], { aim: [0, 0.2, 0.6], fov: 38 }) },
    { name: "286-lizards-dragon", run: () => SH.lizard("dragon", 0, [4, 1.6, 2.6], { fov: 55 }) },
    { name: "287-lizards-dragon-hiss", run: () => SH.lizard("dragon", 0, [1.1, 0.95, 3.2], { foot: 5, wait: 9, clip: "call", frame: 0.45, aim: [0, 0.45, 1] }) },
    { name: "288-lizards-blank", run: () => SH.lizard("dragon", 0, [2.6, 2, 2.4], { key: "blank", clip: "walk", frame: 0.3, fov: 55 }) },
    { name: "289-lizards-veilcrown", run: () => SH.lizard("iguana_shore", 0, [2.6, 1.3, 3.2], { key: "veilcrown", aim: [0, 0, 0], fov: 58 }) },
    { name: "307-lizards-blank-shore", run: () => SH.lizard("iguana_shore", 0, [2.6, 1.3, 3.2], { key: "blank", aim: [0, 0, 0], fov: 58 }) },
    { name: "319-lizards-veilcrown-dragons", run: () => SH.lizard("dragon", 0, [5, 2.4, 4.4], { key: "veilcrown", fov: 58 }) },
    { name: "290-lizards-dragon-walk", run: () => SH.lizard("dragon", 0, [3, 1.5, 0.9], { clip: "walk", frame: 0.55, aim: [0, 0.3, 0.2], fov: 62 }) },
    { name: "277-choir-evening", run: () => SH.isle([2700, 150, 2100], [600, 130, 500], { key: "choir", clock: 17.6, fov: 55 }) },
    // the trees near, in the middle distance and far away, side by side in the same light: plain, a dark one, and those in flower
    { name: "283-trees-near-far", run: () => SH.nearFar(0.5) },
    // the trunks alone, in rows of seven
    ...[0, 1, 2, 3, 4, 5].map(k => ({ name: `286-trunks-${k}`, run: new Function(`return SH.trunks(${k})`) })),
    { name: "284-trees-near-far-dark", run: () => SH.nearFar(0.05) },
    { name: "285-trees-near-far-flower", run: () => SH.nearFar(0.999, true) },
    // ---------- the sea as a simulation (world/waves.js): one wave model drawn, ridden and heard ----------
    // a calm day: a long low swell and the lightest ripple, the aircraft at rest on its floats
    { name: "130-sea-calm", run: () => { const s = __sky; SH.afloat({ wind: 0, wx: "calm", secs: 6 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.8, pitch: 0.05, dist: 15 }); SH.frames(40); SH.quiet(); } },
    // a breeze (12 kt): a wind sea a third of a metre high over the swell, taxiing across it
    { name: "131-sea-breeze", run: () => { const s = __sky; SH.afloat({ wind: 6, wx: "fair", kt: 10, thr: 0.3, yaw: 2.2, secs: 6 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.6, pitch: 0.07, dist: 16 }); for (let i = 0; i < 40; i++) { s.st.thr = 0.3; SH.frames(1); } SH.quiet(); } },
    // a rough sea under showers (a 20 kt wind): metre-high waves with whitecaps and streaks of foam down the wind
    { name: "132-sea-rough", run: () => { const s = __sky; SH.afloat({ wind: 10, wx: "showers", yaw: 0.6, thr: 0.25, secs: 6, clock: 13 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.9, pitch: 0.1, dist: 17 }); for (let i = 0; i < 40; i++) { s.st.thr = 0.25; SH.frames(1); } SH.quiet(); } },
    // a windward beach at eye level: the waves shoal and turn in, break in lines of foam and run up the sand
    { name: "133-beach-breakers", run: () => { const s = __sky; s.clock = 10.5; s.respawn(); s.setWeather("fair"); const is = s.island(0), v = is.scenery.villages[0] || { x: is.x + is.R, z: is.z }, dx = v.x - is.x, dz = v.z - is.z, l = Math.hypot(dx, dz), ox = dx / l, oz = dz / l;
        s.setWind(7, Math.atan2(ox, -oz)); let r = l; while (r < l + 600 && s.groundAt(is.x + ox * r, is.z + oz * r) > -2.2) r += 2;
        const x = is.x + ox * r + oz * 60, z = is.z + oz * r - ox * 60; SH.over(x, z, 4.5, Math.atan2(oz, -ox), 42); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: -0.5, pitch: 0.1, dist: 16 }); SH.fly(0.5); SH.quiet(); } },
    // from 1,500 ft in a fresh wind: the swell and the wind sea as wave trains, whitecaps, and the calm in the island's lee
    { name: "134-sea-lee-1500ft", run: () => { const s = __sky; s.clock = 11; s.respawn(); s.setWeather("scattered", 2); s.setWind(10, 0.5); const is = s.island(1), x = is.x - Math.sin(0.5) * is.R * 2.2 + 600, z = is.z + Math.cos(0.5) * is.R * 2.2 + 300; SH.over(x, z, 460, SH.toward(x, z, is.x, is.z), 85); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.15, pitch: 0.42, dist: 24 }); SH.fly(0.3); SH.quiet(); } },
    // the landing run on floats: the wake widening behind, spray from the bows
    { name: "135-float-run", run: () => { const s = __sky; SH.afloat({ wind: 4, wx: "fair", kt: 38, yaw: 0.6, thr: 0.5, secs: 5 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.5, pitch: 0.3, dist: 26 }); for (let i = 0; i < 50; i++) { s.st.thr = 0.5; SH.frames(1); } SH.quiet(); } },
    // what the wheels and the floats leave (plane/touch.js): each touchdown `t` s after the main wheels meet the ground, on a
    // paved, a grass and a gravel strip, on a dirt one of the generated world, and on a meadow; on the water, and the lines behind
    ...[["143-touch-paved", "paved", 0.35], ["144-touch-grass", "grass", 0.35], ["145-touch-gravel", "gravel", 0.35], ["146-touch-gravel-roll", "gravel", 1.6], ["147-touch-gravel-low", "gravel", 0.7]].map(([name, surf, t]) => ({ name, arg: { surf, t, low: /low/.test(name) }, run: a => SH.touch(a) })),
    { name: "148-touch-dirt", run: async () => { const pl = await SH.genAt(await SH.genPlace(p => p.family === "arid" && p.rw.surf === "dirt", "arid"), { clock: 15 }); SH.touch({ rw: __sky.world.fields.live(pl).rw, t: 0.5 }); } },
    { name: "149-touch-water", run: () => SH.alight({ t: 0.35 }) },
    { name: "150-touch-water-lines", run: () => SH.alight({ t: 5, orbit: { yaw: 2.75, pitch: 0.42, dist: 34 } }) },
    { name: "151-touch-tide", run: () => SH.alight({ t: 3, tide: true, orbit: { yaw: 2.75, pitch: 0.42, dist: 34 } }) },
    // and on a lake, Veilcrown's Mere, which is drawn by the inland water's own material
    { name: "153-touch-lake", run: async () => { const s = __sky, up = s.save.up; s.save.at = "home.strip.00"; s.save.plane = "runner"; up.floats = 1; s.spec(); s.dress(); await SH.isle([300, 291.9, 330], [420, 293.5, 262], { clock: 13, fov: 48 }); const st = s.st, X = s.freeCam.pos.x, Z = s.freeCam.pos.z, y = SH.toward(X, Z, X + 120, Z - 68);
        s.freeCam = null; s.state = "fly"; document.body.classList.remove("noui"); st.pos.set(X, 292.6, Z); st.q.set(0, Math.sin(y / 2), 0, Math.cos(y / 2)); st.vel.set(-Math.sin(y), 0, -Math.cos(y)).multiplyScalar(18); st.w.set(0, 0, 0); st.wheels = 0; st.parked = false; st.airT = 5; st.ias = 18; s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.75, pitch: 0.42, dist: 30 });
        for (let i = 0; i < 200; i++) { st.thr = 0.3; SH.frames(1); } SH.quiet(); console.log(`sight lake: ${JSON.stringify(s.sea.fx())} ${s.touch.TOUCH.kind} ${s.state} ${st.afloat}`); } },
    { name: "152-touch-water-low", run: () => { __sky.save.gfx = "low"; __sky.applyGfx(); SH.alight({ t: 4, orbit: { yaw: 2.75, pitch: 0.42, dist: 34 } }); } },
    // golden hour, low over the sea towards the sun: its glitter follows the waves' own slopes
    { name: "136-sea-glitter", run: () => { const s = __sky; s.clock = 17.2; s.respawn(); s.setWeather("fair"); s.setWind(5, 2.0); SH.frames(2); const d = s.sea.sunDir(); SH.over(0, 2500, 24, Math.atan2(-d.x, -d.z), 70); SH.fly(1); SH.quiet(); } },
    // whitecaps in showers from 15 and 60 m: thin, drawn out along the wind, no cut-out edges
    ...[["140-whitecaps-15m", 15], ["141-whitecaps-60m", 60]].map(([name, up]) => ({ name, arg: { up }, run: ({ up }) => { const s = __sky; s.clock = 12; s.respawn(); s.setWeather("showers"); s.setWind(10, 0.6); SH.frames(2); SH.over(0, 2500, up, 0.9, 70); SH.fly(1); SH.quiet(); } })),
    // the breeze of 131 on Balanced (the phone setting): the flat sea, shaded by the same waves
    // a low pass: level at 3 m, then banked with the right wing tip in the wave tops
    ...[["138-low-pass", 0, 3], ["139-wing-tip", -0.7, -0.25]].map(([name, bank, over]) => ({ name, arg: { bank, over }, run: ({ bank, over }) => {
        const s = __sky, st = s.st, E = Object.getPrototypeOf(s.camera.rotation).constructor; s.clock = 11; s.save.plane = "runner"; s.spec(); s.dress(); s.respawn(); s.setWeather("fair"); s.setWind(5, 2.0); SH.over(0, 2500, 20, 0, 75); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.35, pitch: 0.3, dist: 24 });
        for (let i = 0; i < 100; i++) {
            const z = 2500 - i * 38 / 60, r = 5.1 * s.SP.span; st.q.setFromEuler(new E(0.03, 0, bank, "YXZ")); st.vel.set(0, 0, -38); st.w.set(0, 0, 0); st.tipT = 0; st.thr = 0.7;
            const t = bank ? st.pos.clone().set(r, 0.7, 0.5).applyQuaternion(st.q) : st.pos.clone().set(0, 0, 0); st.pos.set(0, s.sea.height(t.x, z + t.z) + over - t.y, z); SH.frames(1);
        }
        SH.quiet(); } })),
    { name: "137-sea-breeze-balanced", run: () => { const s = __sky; s.save.gfx = "low"; s.applyGfx(); SH.afloat({ wind: 6, wx: "fair", kt: 10, thr: 0.3, yaw: 2.2, secs: 6 }); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 0.6, pitch: 0.07, dist: 16 }); for (let i = 0; i < 40; i++) { s.st.thr = 0.3; SH.frames(1); } SH.quiet(); s.save.gfx = "high"; s.applyGfx(); } },
    // the meadow of 105 on Balanced (the phone setting): three kinds as models, the rest as blades, nearer. Last: it
    // (Low)
    { name: "108-meadow-eye-balanced", run: async () => { const s = __sky; s.save.gfx = "low"; s.applyGfx(); s.world.debug(false); s.clock = 8.6; s.respawn(); s.setWeather("fair"); s.setWind(3, 1); const p = SH.spot("temperate", "open"); await SH.away(p.km, p.deg, 1.4, p.deg + 70, 50); await SH.away(p.km, p.deg, 1.4, p.deg + 70, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.9, pitch: -0.02, dist: 9 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    // the flowers drawn as blades on Balanced, close: their heads cut to shape (rays, cups, spikes), not squares
    { name: "124-flowers-balanced-close", run: async () => { const s = __sky; s.save.gfx = "low"; s.applyGfx(); s.world.debug(false); s.clock = 10; s.respawn(); s.setWeather("fair"); s.setWind(2, 1); const p = SH.spot("temperate", "open"); await SH.away(p.km, p.deg, 1.4, p.deg + 70, 50); await SH.plants(); SH.cover(); s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.5, pitch: 0.2, dist: 4.5 }); SH.frames(30); SH.cover(); SH.quiet(); } },
    // the scanned surfaces' test area (Home Key), from fixed spots: beach, forest edge and airfield at eye height, 100 ft
    // and 1,500 ft, at noon, with a low sun and under cloud. In pairs: --query=surfaces=old, then --query=surfaces=new
    { name: "area-beach-eye-noon", area: true, run: () => SH.area("beach", 1.7, 12, "fair") },
    { name: "area-beach-eye-low", area: true, run: () => SH.area("beach", 1.7, 17.6, "fair") },
    { name: "area-beach-eye-cloud", area: true, run: () => SH.area("beach", 1.7, 12, "showers", 0) },
    { name: "area-beach-100ft-noon", area: true, run: () => SH.area("beach", 30, 12, "fair") },
    { name: "area-beach-100ft-low", area: true, run: () => SH.area("beach", 30, 17.6, "fair") },
    { name: "area-beach-100ft-cloud", area: true, run: () => SH.area("beach", 30, 12, "showers", 0) },
    { name: "area-beach-1500ft-noon", area: true, run: () => SH.area("beach", 457, 12, "fair") },
    { name: "area-beach-1500ft-low", area: true, run: () => SH.area("beach", 457, 17.6, "fair") },
    { name: "area-beach-1500ft-cloud", area: true, run: () => SH.area("beach", 457, 12, "showers", 0) },
    { name: "area-forest-eye-noon", area: true, run: () => SH.area("forest", 1.7, 12, "fair") },
    { name: "area-forest-eye-low", area: true, run: () => SH.area("forest", 1.7, 17.6, "fair") },
    { name: "area-forest-eye-cloud", area: true, run: () => SH.area("forest", 1.7, 12, "showers", 0) },
    { name: "area-forest-100ft-noon", area: true, run: () => SH.area("forest", 30, 12, "fair") },
    { name: "area-forest-100ft-low", area: true, run: () => SH.area("forest", 30, 17.6, "fair") },
    { name: "area-forest-100ft-cloud", area: true, run: () => SH.area("forest", 30, 12, "showers", 0) },
    { name: "area-forest-1500ft-noon", area: true, run: () => SH.area("forest", 457, 12, "fair") },
    { name: "area-forest-1500ft-low", area: true, run: () => SH.area("forest", 457, 17.6, "fair") },
    { name: "area-forest-1500ft-cloud", area: true, run: () => SH.area("forest", 457, 12, "showers", 0) },
    { name: "area-field-eye-noon", area: true, run: () => SH.area("field", 1.7, 12, "fair") },
    { name: "area-field-eye-low", area: true, run: () => SH.area("field", 1.7, 17.6, "fair") },
    { name: "area-field-eye-cloud", area: true, run: () => SH.area("field", 1.7, 12, "showers", 0) },
    { name: "area-field-100ft-noon", area: true, run: () => SH.area("field", 30, 12, "fair") },
    { name: "area-field-100ft-low", area: true, run: () => SH.area("field", 30, 17.6, "fair") },
    { name: "area-field-100ft-cloud", area: true, run: () => SH.area("field", 30, 12, "showers", 0) },
    { name: "area-field-1500ft-noon", area: true, run: () => SH.area("field", 457, 12, "fair") },
    { name: "area-field-1500ft-low", area: true, run: () => SH.area("field", 457, 17.6, "fair") },
    { name: "area-field-1500ft-cloud", area: true, run: () => SH.area("field", 457, 12, "showers", 0) },
    { name: "area-craft-shade", area: true, run: () => SH.craftShade(3) },
    { name: "area-craft-above", area: true, run: () => SH.craftShade(220) },
    // free flying (src/mode.js; --only=free for these alone): the menu, the card after a landing, the pause menu, the map,
    // a flight, a crash; each at the size of a desktop and of a phone, both ways up
    ...[["", null], ["-phone", { width: 390, height: 844 }], ["-phone-wide", { width: 844, height: 390 }]].flatMap(([s, vp]) => [
        { name: "free-menu" + s, free: true, vp, run: () => { SH.free("menu"); } },
        { name: "free-dino-menu" + s, free: true, vp, run: () => { SH.free("menu"); SH.click("#pMenu [data-unfold]"); SH.click('#pMenu [data-start^="epic.blank"]'); SH.frames(60); } },
        { name: "free-list" + s, free: true, vp, run: () => { SH.free("menu"); SH.click("#pMenu [data-unfold]"); SH.frames(2); } },
        { name: "free-crafts" + s, free: true, vp, run: () => { SH.free("menu"); SH.click("#pMenu [data-crafts]"); SH.frames(2); } },
        { name: "free-map-pick" + s, free: true, vp, run: () => { SH.free("menu"); SH.click("#bMapMenu"); SH.frames(2); } },
        { name: "free-menu-tide" + s, free: true, vp, run: () => { SH.free("menu"); SH.click("#pMenu [data-crafts]"); SH.click('#pMenu [data-plane="tide"]'); SH.frames(3); } },
        { name: "free-landed" + s, free: true, vp, run: () => { SH.free("landed"); } },
        { name: "free-change" + s, free: true, vp, run: () => { SH.free("fly"); SH.click("#pause"); SH.click("#bChange"); SH.frames(2); } },
        { name: "free-pause" + s, free: true, vp, run: () => { SH.free("fly"); SH.click("#pause"); SH.frames(1); } },
        { name: "free-fly" + s, free: true, vp, run: () => { SH.free("fly"); SH.frames(4); } },
        { name: "free-crash" + s, free: true, vp, run: async () => { SH.free("fly"); __sky.st.pos.y = 0.3; __sky.st.vel.set(0, -30, -40); for (let i = 0; i < 40 && __sky.state === "fly"; i++) SH.frames(1); await new Promise(ok => setTimeout(ok, 2800)); SH.frames(120); } },
        { name: "free-map" + s, free: true, vp, run: () => { SH.free("fly"); __sky.map.flight(); __sky.map.select("home.easy.01", { center: true }); } },
    ]),
    { name: "area-field-eye-rain", area: true, run: () => SH.area("field", 1.7, 12, "showers", 1) },
    // the eight islands the headset game had first
    // Emberhorn's black beach under the clear water: its bed is dark sand
    // (the birds of src/data/birds.js)
    { name: "460-birds-home", run: () => SH.isle([-120, 70, 40], [220, 35, -330], { key: "home", clock: 18.2, secs: 4 }) },
    { name: "461-birds-highshade", run: () => SH.isle([-2790, 60, 2700], [-2300, 90, 3100], { key: "highshade", clock: 11, secs: 4 }) },
    { name: "462-birds-skyglass", run: () => SH.isle([1800, 70, 1400], [2200, 45, 820], { key: "skyglass", clock: 11, secs: 4 }) },
    { name: "463-birds-winterhark", run: () => SH.isle([-130, 45, 1500], [-180, 10, 1100], { key: "winterhark", clock: 11, secs: 4 }) },
    // (birds that meet the aircraft: it is flown that long along its way, so that they come to it)
    { name: "490-birds-two-veilcrown-0", run: () => SH.meet("veilcrown", [-3570, 52, 226], [-3550, 50, 424], 8, 11, 8.5) },
    { name: "491-birds-two-veilcrown-1", run: () => SH.meet("veilcrown", [-3570, 70, 226], [-3550, 68, 424], 11.5, 11, 8.5) },
    { name: "492-birds-two-veilcrown-2", run: () => SH.meet("veilcrown", [-3570, 79, 226], [-3550, 77, 424], 13, 11, 8.5) },
    { name: "485-birds-near-home", run: () => SH.meet("home", [-165, 102, 212], [-29, 100, 64], 21.5, 12) },
    { name: "486-birds-near-veilcrown", run: () => SH.meet("veilcrown", [-3570, 46, 226], [-3550, 44, 424], 7, 11) },
    { name: "487-birds-near-winterhark", run: () => SH.meet("winterhark", [-162, 51, 1785], [-158, 49, 1585], 9, 11) },
    { name: "488-birds-near-highshade", run: () => SH.meet("highshade", [-2904, 103, 2581], [-2766, 101, 2725], 20, 11) },
    { name: "480-birds-meet-stillwater", run: () => SH.meet("stillwater", [2118, 100, 1941], [2246, 98, 1787], 23, 11) },
    { name: "481-birds-meet-highshade", run: () => SH.meet("highshade", [-2904, 103, 2581], [-2766, 101, 2725], 21, 11) },
    { name: "482-birds-meet-veilcrown", run: () => SH.meet("veilcrown", [-3570, 52, 226], [-3550, 50, 424], 8, 11) },
    { name: "483-birds-meet-home", run: () => SH.meet("home", [-165, 102, 212], [-29, 100, 64], 20.5, 12) },
    { name: "484-birds-meet-skyglass", run: () => SH.meet("skyglass", [1593, 102, 1676], [1707, 100, 1512], 25, 11) },
    // (the take-off: what is seen along the way out)
    { name: "470-birds-out-highshade-40", run: () => SH.isle([-2994, 18, 2488], [-2856, 16, 2632], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "471-birds-out-highshade-250", run: () => SH.isle([-2849, 18, 2639], [-2711, 16, 2783], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "472-birds-out-highshade-500", run: () => SH.isle([-2676, 45, 2819], [-2538, 43, 2963], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "473-birds-out-highshade-800", run: () => SH.isle([-2469, 78, 3035], [-2331, 76, 3179], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "474-birds-out-highshade-1200", run: () => SH.isle([-2193, 103, 3323], [-2055, 101, 3467], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "475-birds-out-highshade-1700", run: () => SH.isle([-1848, 103, 3683], [-1710, 101, 3827], { key: "highshade", clock: 11, secs: 6, plane: 14 }) },
    { name: "476-birds-out-skyglass", run: () => SH.isle([1821, 44, 1348], [1935, 42, 1184], { key: "skyglass", clock: 11, secs: 6, plane: 14 }) },
    { name: "477-birds-out-stillwater", run: () => SH.isle([2374, 42, 1633], [2502, 40, 1479], { key: "stillwater", clock: 11, secs: 6, plane: 14 }) },
    { name: "478-birds-out-home", run: () => SH.isle([134, 44, -114], [270, 42, -262], { key: "home", clock: 17.3, secs: 6, plane: 14 }) },
    { name: "400b-emberhorn-shore", run: () => SH.isle([3760, 45, 2940], [3350, 0, 2620], { key: "emberhorn", clock: 12, secs: 3 }) },
    { name: "400-emberhorn", run: () => SH.isle([4200, 1900, 4600], [0, 300, 0], { key: "emberhorn", clock: 10 }) },
    { name: "401-emberhorn-night", run: () => SH.isle([-2600, 900, 4200], [0, 1300, 0], { key: "emberhorn", clock: 21.5 }) },
    { name: "402-lanternwell-well", run: () => SH.isle([-1150, 620, -900], [-700, 300, -450], { key: "lanternwell", clock: 11 }) },
    { name: "403-lanternwell-hall", run: () => SH.isle([-330, 55, -190], [-60, 60, 20], { key: "lanternwell", clock: 12 }) },
    { name: "404-lanternwell-gate", run: () => SH.isle([1180, 40, 66], [1560, 42, 42], { key: "lanternwell", clock: 10 }) },
    { name: "405-winterhark-fjord", run: () => SH.isle([-60, 60, -900], [-60, 40, -2000], { key: "winterhark", clock: 11 }) },
    { name: "406-winterhark-gate", run: () => SH.isle([140, 16, 780], [190, 16, 520], { key: "winterhark", clock: 11 }) },
    { name: "407-winterhark-night", run: () => SH.isle([0, 120, -600], [0, 900, -3500], { key: "winterhark", clock: 23 }) },
    // Winterhark's penguins and orcas (--only=420-*): taking off past the colony, low by it as they pour in, calm from 60 and 150 m, and the pod
    ...[["420-winterhark-climbout", [-162, 30, 1500], [-112, 2, 1290], -16, 2.5], ["421-winterhark-scatter", [-150, 30, 1430], [-70, 0, 1310], -16, 8], ["422-winterhark-colony", [-215, 60, 1440], [-90, 4, 1335], 0, 2],
        ["423-winterhark-150m", [-240, 150, 1560], [-80, 0, 1100], 0, 2], ["424-winterhark-floe", [-150, 45, 880], [-40, 0, 750], 0, 2], ["427-winterhark-evening", [-150, 30, 1430], [-70, 0, 1310], -16, 8, 18.2]].map(([name, p, t, plane, secs, clock = 11]) => ({ name, run: a => SH.isle(a[0], a[1], { key: "winterhark", clock: a[4], plane: a[2], secs: a[3] }), arg: [p, t, plane, secs, clock] })),
    // (the camera by the orcas, wherever they have got to; "leap": one of them in the air)
    ...[["425-winterhark-orcas", 45, false], ["426-winterhark-orca-leap", 16, true]].map(([name, up, leap]) => ({ name, arg: [up, leap], run: async ([up, leap]) => {
        const s = window.__sky; await SH.isle([-160, 60, 600], [0, 0, 0], { key: "winterhark", clock: 11, secs: 3 });
        const E = s.epic.epicIsle("winterhark"), W = s.sealife.W, I = s.sealife.V.isle, g = W.groups.find(q => q.species === "orca"); if (!g) { console.log("sight no orcas: " + W.groups.map(q => q.species)); return; }
        for (let i = 0; i < 300 && !g.all.some(a => a.phase === "up" && a.deep < 0.3); i++) SH.step();
        const bull = g.all[0], lx = bull.x + I.X - E.X, lz = bull.z + I.Z - E.Z, d = up > 30 ? 80 : 42;
        await SH.isle([lx - d, up, lz + d * 0.55], [lx, 0, lz], { key: "winterhark", clock: 11, hold: true, fov: 62 });
        if (leap) { W.shot(bull, "breach"); for (let i = 0; i < Math.round(60 * 1.9); i++) SH.step(); }
        console.log("sight orcas " + g.all.map(a => [Math.round(a.x + I.X - E.X), Math.round(a.z + I.Z - E.Z), +a.y.toFixed(1), a.phase]).join(" "));
    } })),
    // the flamingos (--only=43x): standing, going up as the aircraft comes, from high, at sunset, and by a Palesand lagoon
    ...[["430-flamingos-stand", "skyglass", [-1700, 34, 1820], [-1470, 4, 2090], 0, 1, 11], ["431-flamingos-rise", "skyglass", [-1650, 40, 1870], [-1420, 14, 2120], -14, 7, 11], ["432-flamingos-150m", "skyglass", [-1900, 150, 1500], [-1300, 4, 2150], -14, 9, 11],
        ["433-flamingos-evening", "skyglass", [-1650, 35, 1870], [-1420, 12, 2120], -14, 7, 17.9], ["434-flamingos-lagoon", "palesand", [-300, 60, 330], [-20, 8, 490], -14, 6, 11]].map(([name, key, p, t, plane, secs, clock]) => ({ name, arg: [key, p, t, plane, secs, clock], run: a => SH.isle(a[1], a[2], { key: a[0], clock: a[5], plane: a[3], secs: a[4] }) })),
    // Lanternwell's bats at dusk (--only=44x): from off the island, and from near the well
    ...[["440-bats-far", [-1800, 640, 500], [-950, 330, -600]], ["441-bats-near", [-470, 338, -450], [-700, 405, -450]]].map(([name, p, t]) => ({ name, arg: [p, t], run: a => SH.isle(a[0], a[1], { key: "lanternwell", clock: 18.1, secs: 3 }) })),
    // the herds of 125 from the air (--only=45x), each by where the island's data puts them; the aircraft hidden, so they are calm
    ...[["450-boars", "lanternwell", [-1070, -2150, 45], [-1000, -2200], 10], ["451-horses", "skyglass", [2500, 130, 40], [2600, 200], 10], ["452-camels", "palesand", [1450, 3480, 40], [1546, 3550], 10], ["453-camel-file", "palesand", [-1420, 2480, 22], [-1500, 2530], 6],
        ["454-horses-flee", "skyglass", [2530, 140, 26], [2600, 200], 5, -14], ["455-goats", "hacklestone", [1545, 985, 18], [1500, 940], 8],
        ["456-boars-near", "lanternwell", [-1032, -2172, 20], [-1000, -2200], 8], ["457-walrus", "winterhark", [-35, 1960, 24], [-72, 2025], 6], ["458-seals", "winterhark", [-55, 400, 20], [-97, 362], 6]].map(([name, key, eye, at, secs, plane = 0]) => ({ name, arg: [key, eye, at, secs, plane], run: a => { const C = window.__sky.epic.epicIsle(a[0]).C, g = Math.max(0, C.ground(a[1][0], a[1][1])); return SH.isle([a[1][0], g + a[1][2], a[1][1]], [a[2][0], Math.max(0, C.ground(a[2][0], a[2][1])), a[2][1]], { key: a[0], clock: 10, secs: a[3], plane: a[4] }); } })),
    { name: "408-hacklestone-lane", run: () => SH.isle([-640, 188, 302], [-330, 182, 300], { key: "hacklestone", clock: 13 }) },
    { name: "409-hacklestone-west", run: () => SH.isle([-1500, 40, -330], [-900, 60, -240], { key: "hacklestone", clock: 17 }) },
    { name: "410-skyglass-mirror", run: () => SH.isle([600, 16, 300], [-820, 34, 540], { key: "skyglass", clock: 17.2 }) },
    { name: "411-palesand-ship", run: () => SH.isle([-590, 24, 790], [-660, 14, 738], { key: "palesand", clock: 16 }) },
    { name: "412-highshade-top", run: () => SH.isle([-900, 330, 1100], [-900, 280, 560], { key: "highshade", clock: 16 }) },
    // what one sees of the next island (--only=horizon*): from 300 m up just off Home Key, or from beside a big island, in fair and
    // hazy weather; and from the cockpit just after take-off (--gfx=ultra and low)
    ...[["home", "veilcrown"], ["home", "emberhorn"], ["home", "palesand"], ["home", "lanternwell"], ["veilcrown", "blank"], ["blank", "choir"], ["choir", "veilcrown"], ["emberhorn", "winterhark"], ["winterhark", "emberhorn"], ["palesand", "skyglass"], ["skyglass", "palesand"], ["stillwater", "palesand"], ["lanternwell", "highshade"], ["highshade", "hacklestone"], ["hacklestone", "lanternwell"]]
        .flatMap(([from, to]) => ["fair", "hazy"].flatMap(wx => [{ name: `horizon-${from}-${to}-${wx}`, area: true, arg: [from, to, wx], run: a => SH.horizon(...a) }, ...(from === "home" ? [{ name: `horizon-cockpit-${to}-${wx}`, area: true, arg: [from, to, wx, true], run: a => SH.horizon(...a) }] : [])])),
    // a far island coming nearer, from 25 km off its shore to 3 (--only=approach*): nothing may change but by degrees. By morning,
    // towards sunset, in haze and in showers
    ...[["veilcrown", "home"], ["blank", 90]].flatMap(([to, from]) => [["fair", 10, "fair"], ["sunset", 17.7, "fair"], ["hazy", 10, "hazy"], ["showers", 10, "showers"]]
        .flatMap(([tag, clock, wx]) => [25, 20, 16, 13, 10, 7, 3].map(km => ({ name: `approach-${to}-${tag}-${String(km).padStart(2, "0")}`, area: true, arg: [from, to, wx, false, km, clock], run: a => SH.horizon(...a) })))),
    // the banks of cloud over the low islands (src/data/isleview.js): from far, coming near, and from above (--only=bank*)
    ...["palesand", "skyglass", "hacklestone"].flatMap(k => [16, 9, 3].map(km => ({ name: `bank-${k}-${String(km).padStart(2, "0")}`, area: true, arg: ["home", k, "fair", false, km, 10], run: a => SH.horizon(...a) }))),
    ...["palesand", "skyglass", "hacklestone"].map(k => ({ name: `bank-${k}-above`, area: true, arg: k, run: key => SH.isle([-4200, 1800, 4200], [0, 0, 0], { key }) })),
    // Lanternwell's cave from the way through it (--only=430*)
    { name: "430-cave-gate-in-noon", run: () => SH.isle([1180,45,66], [800,52,100], { key: "lanternwell", clock: 12, fov: 66 }) },
    { name: "430-cave-gate-in-eve", run: () => SH.isle([1180,45,66], [800,52,100], { key: "lanternwell", clock: 16.8, fov: 66 }) },
    { name: "431-cave-hall-noon", run: () => SH.isle([560,62,150], [240,45,125], { key: "lanternwell", clock: 12, fov: 66 }) },
    { name: "431-cave-hall-eve", run: () => SH.isle([560,62,150], [240,45,125], { key: "lanternwell", clock: 16.8, fov: 66 }) },
    { name: "432-cave-to-well-noon", run: () => SH.isle([60,72,55], [-470,110,-285], { key: "lanternwell", clock: 12, fov: 66 }) },
    { name: "432-cave-to-well-eve", run: () => SH.isle([60,72,55], [-470,110,-285], { key: "lanternwell", clock: 16.8, fov: 66 }) },
    { name: "433-cave-up-the-well-noon", run: () => SH.isle([-540,80,-350], [-720,230,-465], { key: "lanternwell", clock: 12, fov: 72 }) },
    { name: "433-cave-up-the-well-eve", run: () => SH.isle([-540,80,-350], [-720,230,-465], { key: "lanternwell", clock: 16.8, fov: 72 }) },
    { name: "434-cave-water-noon", run: () => SH.isle([330,34,188], [60,0,110], { key: "lanternwell", clock: 12, fov: 62 }) },
    { name: "434-cave-water-eve", run: () => SH.isle([330,34,188], [60,0,110], { key: "lanternwell", clock: 16.8, fov: 62 }) },
    { name: "435-cave-lamp-noon", run: () => SH.isle([760,58,125], [450,110,155], { key: "lanternwell", clock: 12, fov: 66 }) },
    { name: "435-cave-lamp-eve", run: () => SH.isle([760,58,125], [450,110,155], { key: "lanternwell", clock: 16.8, fov: 66 }) },
    // the stills behind the cover before a flight (--size=1920x1080 --gfx=ultra; made into assets/loading/ by hand, see docs/ARCHITECTURE.md)
    // the aircraft's pictures on the title screen (made into assets/loading/ac-<id>.webp by tests/covers.js)
    ...["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"].map(id => ({ name: `cover-ac-${id}`, area: true, arg: id, run: async plane => {
        const s = __sky; s.clock = 9.5; s.save.plane = plane; s.spec(); s.respawn(); s.dress(); s.setWeather("fair"); s.setWind(2, 1); document.body.classList.add("noui"); SH.frames(5);
        const V = s.st.pos.constructor, at = s.st.pos.clone().add(new V(0, 0.6, 0)), from = new V(-7.5, 1.8, -9).multiplyScalar(plane === "haul" ? 1.9 : 1).applyQuaternion(s.st.q).add(s.st.pos);
        s.freeCam = { pos: from, at, fov: 36 }; SH.frames(20);
    } })),
    // Veilcrown's river from the gorge in the evening, the stags at the water: the title screen's first picture
    ...[[1.2, 200, 45, 17.4], [1.2, 320, 90, 17.6], [2.6, 240, 60, 17.4], [0.2, 240, 60, 17.5]].map(([from, far, up, clock], i) => ({ name: `cover-veil-river-${i + 1}`, area: true, arg: [from, far, up, clock], run: async ([from, far, up, clock]) => { document.body.classList.add("noui"); await SH.herd("stag", -2640, 802, far, up, { clock, from, secs: 3 }); } })),
    // Home Key, over its north-east bay and over the harbour: its picture on the title screen and the cover
    ...[["bay", [330, 75, -200], [190, 0, -420]], ["harbour", [-640, 70, 260], [-400, 0, 100]]].map(([n, p, at]) => ({ name: `cover-home-${n}`, area: true, arg: [p, at], run: async ([p, at]) => {
        const s = __sky, V = s.st.pos.constructor; s.clock = 9.5; s.respawn(); s.setWeather("fair"); document.body.classList.add("noui"); s.freeCam = { pos: new V(...p), at: new V(...at), fov: 55 };
        SH.frames(40); if (s.sceneryReady) await s.sceneryReady(60000); SH.frames(60);
    } })),
    // Highshade: the giraffes on the canyon's brink, the fall from the crest behind, the sun low
    { name: "cover-highshade", area: true, run: () => SH.herd("giraffe", 55, -310, 150, 40, { key: "highshade", from: 0.7, clock: 17.4 }) },
    { name: "cover-palesand", area: true, run: () => SH.isle([-1700, 260, 1700], [-500, 0, 500], { key: "palesand", clock: 17 }) },
    // Emberhorn's fire and warm water, from the player's height (--only=420*): at noon and before dusk
    { name: "420-ember-cone-noon", run: () => SH.isle([-548,1400,-198], [0,1310,-20], { key: "emberhorn", clock: 12 }) },
    { name: "420-ember-cone-dusk", run: () => SH.isle([-548,1400,-198], [0,1310,-20], { key: "emberhorn", clock: 18.1 }) },
    { name: "420-ember-cone-night", run: () => SH.isle([-548,1400,-198], [0,1310,-20], { key: "emberhorn", clock: 21.5 }) },
    { name: "421-ember-road-noon", run: () => SH.isle([-95,1233,478], [-70,520,1700], { key: "emberhorn", clock: 12 }) },
    { name: "421-ember-road-dusk", run: () => SH.isle([-95,1233,478], [-70,520,1700], { key: "emberhorn", clock: 18.1 }) },
    { name: "422-ember-road-low-noon", run: () => SH.isle([-70,500,1330], [-135,250,2050], { key: "emberhorn", clock: 12 }) },
    { name: "422-ember-road-low-dusk", run: () => SH.isle([-70,500,1330], [-135,250,2050], { key: "emberhorn", clock: 18.1 }) },
    { name: "422-ember-road-low-night", run: () => SH.isle([-70,500,1330], [-135,250,2050], { key: "emberhorn", clock: 21.5 }) },
    { name: "423-ember-road-near-noon", run: () => SH.isle([-40,200,2260], [-200,120,2560], { key: "emberhorn", clock: 12 }) },
    { name: "423-ember-road-near-dusk", run: () => SH.isle([-40,200,2260], [-200,120,2560], { key: "emberhorn", clock: 18.1 }) },
    { name: "424-ember-sea-noon", run: () => SH.isle([-190,60,4330], [-425,10,4660], { key: "emberhorn", clock: 12 }) },
    { name: "424-ember-sea-dusk", run: () => SH.isle([-190,60,4330], [-425,10,4660], { key: "emberhorn", clock: 18.1 }) },
    { name: "425-ember-pool-noon", run: () => SH.isle([-2251,244,1450], [-2150,152,1255], { key: "emberhorn", clock: 12 }) },
    { name: "425-ember-pool-dusk", run: () => SH.isle([-2251,244,1450], [-2150,152,1255], { key: "emberhorn", clock: 18.1 }) },
    { name: "426-ember-pool-near-noon", run: () => SH.isle([-2215,185,1310], [-2148,148,1248], { key: "emberhorn", clock: 12 }) },
    { name: "426-ember-pool-near-dusk", run: () => SH.isle([-2215,185,1310], [-2148,148,1248], { key: "emberhorn", clock: 18.1 }) },
    { name: "427-ember-hearth-noon", run: () => SH.isle([-230,1340,170], [0,1085,0], { key: "emberhorn", clock: 12 }) },
    { name: "427-ember-hearth-dusk", run: () => SH.isle([-230,1340,170], [0,1085,0], { key: "emberhorn", clock: 18.1 }) },
    { name: "427-ember-hearth-night", run: () => SH.isle([-230,1340,170], [0,1085,0], { key: "emberhorn", clock: 21.5 }) },
    // Winterhark's ice cliff (--only=440*)
    { name: "440-glacier-front-noon", run: () => SH.isle([30,70,-1350], [-20,35,-2000], { key: "winterhark", clock: 11, fov: 62 }) },
    { name: "440-glacier-front-low", run: () => SH.isle([30,70,-1350], [-20,35,-2000], { key: "winterhark", clock: 16, fov: 62 }) },
    { name: "441-glacier-near-noon", run: () => SH.isle([-260,42,-1820], [-130,28,-1985], { key: "winterhark", clock: 11, fov: 62 }) },
    { name: "441-glacier-near-low", run: () => SH.isle([-260,42,-1820], [-130,28,-1985], { key: "winterhark", clock: 16, fov: 62 }) },
    { name: "442-glacier-along-noon", run: () => SH.isle([330,30,-1870], [-150,35,-1975], { key: "winterhark", clock: 11, fov: 62 }) },
    { name: "442-glacier-along-low", run: () => SH.isle([330,30,-1870], [-150,35,-1975], { key: "winterhark", clock: 16, fov: 62 }) },
    { name: "443-glacier-above-noon", run: () => SH.isle([-420,190,-1650], [-60,30,-2050], { key: "winterhark", clock: 11, fov: 62 }) },
    { name: "443-glacier-above-low", run: () => SH.isle([-420,190,-1650], [-60,30,-2050], { key: "winterhark", clock: 16, fov: 62 }) },
    { name: "444-glacier-calving", run: async () => { await SH.isle([-60,55,-1600], [-40,25,-2000], { key: "winterhark", clock: 12, fov: 62 }); const s = __sky, V = s.epic.EL.views.get("winterhark"), h = k => { const v = Math.sin(k * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); }; for (let i = 0; i < 2000; i++) { const t = V.U.time.value, k = Math.floor(t / 60); if (Math.abs(t % 60 - 3.1) < 0.12 && h(k) > 0.3 && h(k) < 0.7) break; SH.frames(1, 0.1); } SH.frames(2); } },
    // Hacklestone's arches (--only=445*)
    { name: "445-arch-lane", run: () => SH.isle([-520,215,300], [-330,238,300], { key: "hacklestone", clock: 13, fov: 62 }) },
    { name: "446-arch-over", run: () => SH.isle([-200,300,240], [-335,235,300], { key: "hacklestone", clock: 13, fov: 62 }) },
    { name: "447-arch-near", run: () => SH.isle([-390,228,345], [-328,240,298], { key: "hacklestone", clock: 13, fov: 70 }) },
    // skimming the lagoon on the wheels (version 102) over the clear water: spray and its lines of foam, the floor under them
    { name: "reef-skim", area: true, run: async () => { await SH.isle([1700, 14, 1420], [1400, 0, 1200], { key: "stillwater", clock: 12, secs: 3 });
        const s = __sky, st = s.st, E = s.epic.epicIsle("stillwater"), a = -305 * Math.PI / 180; s.freeCam = null; s.state = "fly"; s.respawn(); s.setWeather("fair"); s.setWind(2, 1);
        st.pos.set(E.X + 1650, 1.45, E.Z + 1380); st.q.set(0, Math.sin(a / 2), 0, Math.cos(a / 2)); st.vel.set(-Math.sin(a) * 26, -0.2, -Math.cos(a) * 26); st.w.set(0, 0, 0); st.t = 0; st.impact = 0; st.thr = st.rpm = 0.85; st.parked = false; st.wheels = 0; st.airT = 10;
        s.setCam("orbit", true); Object.assign(s.cam.orbit, { yaw: 2.6, pitch: 0.24, dist: 17 });
        for (let i = 0; i < 90; i++) SH.frames(1); document.body.classList.add("noui"); console.log(`sight skim y ${st.pos.y.toFixed(2)} v ${st.vel.length().toFixed(1)} ${s.state}`); } },
    // Palesand's ship (--only=448*)
    { name: "448-ship-port", run: () => SH.isle([-625,42,800], [-662,8,740], { key: "palesand", clock: 16 }) },
    { name: "449-ship-bow", run: () => SH.isle([-745,30,790], [-668,10,738], { key: "palesand", clock: 10 }) },
    // Lanternwell's bare limestone and Winterhark's walls (--only=450*)
    { name: "450-karst-table", run: () => SH.isle([-900,470,-150], [-420,310,-700], { key: "lanternwell", clock: 11 }) },
    { name: "451-karst-near", run: () => SH.isle([-930,375,-520], [-760,310,-700], { key: "lanternwell", clock: 15 }) },
    { name: "452-ice-from-2km", run: () => SH.isle([60,110,250], [-20,40,-2000], { key: "winterhark", clock: 11 }) },
    { name: "453-fjord-walls", run: () => SH.isle([-150,170,-150], [800,230,-1000], { key: "winterhark", clock: 15 }) },
    { name: "413-stillwater-eye", run: () => SH.isle([420, 190, 200], [420, 0, -260], { key: "stillwater", clock: 12 }) },
    // the reef's animals (src/data/reeflife.js): the manta train off the strip, the feeding place with its birds, the eastern beach's turtles
    { name: "414-stillwater-mantas", run: () => SH.isle([2100, 45, 1760], [1960, 0, 1520], { key: "stillwater", secs: 5 }) },
    { name: "415-stillwater-feeding", run: () => SH.isle([2260, 40, -780], [2100, 0, -920], { key: "stillwater", secs: 6 }) },
    { name: "416-stillwater-tracks", run: () => SH.isle([2975, 30, -380], [2900, 1, -330], { key: "stillwater", secs: 2 }) },
    // Stillwater low over its lagoon (--only=reef-*): [eye, looking at, the aircraft that far ahead of the eye], metres from the isle's middle
    ...[["15m", [1500, 15, 1250], [1100, 0, 900], 16], ["50m", [1650, 50, 1350], [900, 0, 700], 0], ["200m", [1700, 200, 1500], [400, 0, 200], 0],
        ["rock", [-1352, 7, -172], [-1412, 7, -243], 0], ["foot", [-1368, 5, -262], [-1410, 1, -243], 0], ["down", [1100, 40, 940], [1080, 0, 920], 0], ["heads", [520, 9, 130], [480, 0, 75], 0], ["surf", [3090, 22, 420], [3330, 0, 640], 0], ["hole", [300, 90, 150], [420, 0, -260], 0], ["edge", [2100, 230, -100], [3300, 0, 800], 0]]
        .flatMap(([n, p, t, plane]) => [["noon", 12], ["late", 17.3]].map(([h, clock]) => ({ name: `reef-${n}-${h}`, area: true, arg: { p, t, plane, clock }, run: a => SH.isle(a.p, a.t, { key: "stillwater", clock: a.clock, plane: a.plane, secs: 3 }) }))),
];

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const srv = await serve();
    // the installed Chrome (or SHOTS_CHANNEL=chromium / msedge) in new headless mode, which renders on the GPU;
    // Playwright's headless shell would fall back to SwiftShader
    const opts = { headless: true, args: ["--mute-audio", "--enable-unsafe-webgpu", "--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=d3d11"] };
    let browser;
    for (const channel of [process.env.SHOTS_CHANNEL, "chrome", "msedge", "chromium"].filter(Boolean)) {
        try { browser = await chromium.launch(Object.assign({ channel }, opts)); console.log("browser:", channel); break; } catch (e) { console.log(`no ${channel}: ${e.message.split("\n")[0]}`); }
    }
    const errors = [];
    // the scenes of the full game on one page, those of free flying (free: true; src/mode.js) on another
    const wanted = sc => ONLY.length ? ONLY.includes(sc.name) || ONLY.some(o => o === "free" && sc.free) || (sc.area && ONLY.some(o => o === "area" || (o.endsWith("*") && sc.name.startsWith(o.slice(0, -1))))) : !sc.area;
    for (const mode of ["full", "free"]) {
    const scenes = SCENES.filter(sc => wanted(sc) && !!sc.free === (mode === "free"));
    if (!scenes.length) continue;
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.addInitScript(m => { window.__skyMode = m; }, mode);
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); else if (m.text().startsWith("sight ") || m.type() === "warning" && m.text().startsWith("creatures")) console.log(m.text()); });
    // --gfx=low, medium, high or ultra: that tier from the start (Low fetches its own, smaller files); High without it, never Auto
    const GFX = (args.find(a => a.startsWith("--gfx=")) || "--gfx=high").slice(6);
    await page.addInitScript(g => localStorage.setItem("skyrunner-v2", JSON.stringify({ version: 13, slot: 0, gfx: g })), GFX);
    await page.addInitScript(() => { window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    // (--query=a&b: more of the game's switches on the page's address, to compare a scene with something off)
    const QUERY = (args.find(a => a.startsWith("--query=")) || "").slice(8);
    await page.goto(`http://localhost:${srv.address().port}/index.html${QUERY ? "?" + QUERY : ""}`);
    await page.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 60000, polling: 250 });
    // let any asset loading finish: the game may expose a promise for it
    await page.evaluate(() => window.__sky && window.__sky.ready).catch(() => {});
    // and every aircraft's models, for the scenes that switch aircraft
    await page.evaluate(() => window.__sky.wantModels && Promise.all(["runner", "bush", "twin", "tide", "jet", "loop", "swift", "wind", "haul"].map(id => window.__sky.wantModels(id)))).catch(() => {});
    await page.evaluate(helpers);
        // (every shader waited for, so that nothing is missing from a picture: in the game what isn't ready yet comes a moment later)
        await page.evaluate(async () => { (await import(new URL("src/render/engine.js", location.href).href)).PIPES.on = false; });
    // the isle scenes show the view alone
    await page.addStyleTag({ content: "body.noui #hud, body.noui #msg { display: none !important; }" });
    // one frame on the menu builds the islands (main.js), so a scene picked with --only finds them as the full run does
    await page.evaluate(() => SH.frames(1));
    const info = await page.evaluate(async () => {
        const out = { webgpu: !!navigator.gpu };
        try { const a = navigator.gpu && await navigator.gpu.requestAdapter(); out.adapter = a ? (a.info ? `${a.info.vendor} ${a.info.architecture} ${a.info.description}` : "yes") : "none"; } catch (e) { out.adapter = "error " + e.message; }
        const r = document.querySelector("#stats, .stats"); out.ua = navigator.userAgent;
        return out;
    });
    console.log("renderer:", JSON.stringify(info));
    for (const sc of scenes) {
        // (--only=area runs the whole test area, --only=area-beach* part of it, --only=free free flying's scenes)
        const t0 = Date.now();
        try {
            // every scene starts from the chase camera, outside any replay, on the tier asked for, and at home: a scene
            // before it may have flown to the other side of the planet, where the islands' places mean open sea
            if (sc.vp) await page.setViewportSize(sc.vp);
            await page.evaluate(g => { const s = window.__sky; if (s.save.gfx !== g) { s.save.gfx = g; s.applyGfx(); } if (!s.world.home()) { if (s.freeCam) { s.freeCam = null; s.state = "fly"; } s.world.reset(); s.respawn(); SH.frames(2); } }, GFX);
            await page.evaluate(() => { const s = window.__sky, g = document.getElementById("geomap"); s.SCAN.wetTo = null; if (s.freeCam) { s.freeCam = null; s.state = "fly"; } document.body.classList.remove("noui"); if (g) g.style.display = "none"; if (s.atlas.open) s.map.close(); if (s.state === "replay") s.endReplay(); if (document.body.classList.contains("editing")) s.stopEdit(); s.setCam("chase", true); if (s.save.up.floats) { s.save.up.floats = 0; s.spec(); s.dress(); } });
            // (and in the Island Runner, after the flying boat's)
            if (!/tide|jet|loop|swift|wind-|haul/.test(sc.name)) await page.evaluate(() => { const s = window.__sky; if (s.save.plane === "tide" || s.save.plane === "jet" || s.save.plane === "loop" || s.save.plane === "swift" || s.save.plane === "wind" || s.save.plane === "haul") { s.save.plane = "runner"; s.spec(); s.dress(); } });
            await page.evaluate(`(${sc.run.toString()})(${JSON.stringify(sc.arg ?? null)})`);
            // the island scenery (world/scenery.js) is placed and loaded in the background: wait for it, then one
            // more frame to draw it
            await page.evaluate(async () => { const s = window.__sky; if (s.sceneryReady) { await s.sceneryReady(60000); SH.frames(1); } });
            // (--after=js: evaluated once the scene is set, its value printed: to look into one)
            const after = (args.find(a => a.startsWith("--after=")) || "").slice(8);
            if (after) console.log(JSON.stringify(await page.evaluate(after)));
            // (the picture is gathered from many frames, and a scene may have just jumped: let it settle, the clock all but stopped)
            await page.evaluate(() => SH.frames(40, 1e-5));
            await page.waitForTimeout(50);
            if (args.includes("--clean")) await page.addStyleTag({ content: "#hud, #msg { display: none !important; }" });   // (without the readouts)
            await page.screenshot({ path: path.join(OUT, sc.name + ".png"), timeout: 180000 });
            console.log(`shot  ${sc.name}  (${Date.now() - t0} ms)`);
            if (sc.vp) { await page.evaluate(() => __sky.map.close()); await page.setViewportSize({ width: W, height: H }); }
        } catch (e) { console.log(`FAIL  ${sc.name}: ${e.message.split("\n")[0]}`); errors.push(sc.name + ": " + e.message.split("\n")[0]); }
    }
    await page.close();
    }
    console.log(errors.length ? "errors:\n  " + errors.join("\n  ") : "no page errors");
    await browser.close(); srv.close();
    process.exit(errors.length ? 1 : 0);
})();
