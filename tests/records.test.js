// The records that count by themselves in free flying (src/records.js, src/recording.js): tests/flight.test.js runs these
// with the rest; on their own, quicker:   node tests/records.test.js [--gpu | --node]      (--node: only what needs no browser)
// The pilots (tests/record-pilots.js) fly each record as worse and better players would: what they score is what the
// computer pilots on the board have (src/data/rivals.js).
const fs = require("fs");
const path = require("path");
const url = require("url");
const ROOT = path.join(__dirname, ".."), load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);
const PILOTS = fs.readFileSync(path.join(__dirname, "record-pilots.js"), "utf8");
const IDS = ["low", "takeoff", "landing", "ski", "glide", "soft", "inverted", "loop"], SKILLS = ["pip", "tansy", "bram", "ottilie"];

async function pure(check) {
    const R = await load("records.js"), dt = 1 / 240;
    // a flight made of numbers: [seconds, what holds during them], at v m/s
    const fly = parts => {
        const rec = R.makeRecorder(), out = []; let y = 0;
        for (const [secs, o] of parts) for (let i = 0; i < Math.round(secs / dt); i++) { y += (o.climb || 0) * dt; out.push(...rec.update({ dt, v: 30, wheels: 0, wet: false, height: 100, runway: false, upright: true, y, floating: false, ...o })); }
        const best = {}; for (const r of out) best[r.id] = Math.max(best[r.id] || 0, r.score); return best;
    };
    {
        const low = fly([[2, {}], [20, { height: 4 }], [2, {}]]), short = fly([[5, { height: 4 }], [1, {}]]), runway = fly([[10, { height: 4, runway: true }], [1, {}]]), across = fly([[10, { height: 4 }], [3, { height: 4, runway: true }], [10, { height: 4 }], [1, {}]]), slow = fly([[20, { height: 4, v: 10 }], [1, {}]]);
        check("low flying counts the metres under the height, not over a runway, not slower than flying speed", low.low === 600 && !short.low && !runway.low && across.low === 600 && !slow.low, JSON.stringify({ low, short, runway, across, slow }));
        // at 30 m/s: 6 m up is under the first ceiling and the second, over the third (3 km) once its grace is out
        const six = fly([[200, { height: 6 }], [1, {}]]), eight = fly([[200, { height: 8 }], [1, {}]]), four = fly([[250, { height: 4 }], [1, {}]]), dip = fly([[34, { height: 8 }], [100, { height: 4 }], [1, {}]]);
        check("the low flyer's ceiling comes down as the flight goes, with two seconds' grace at each step", six.low === 3060 && eight.low === 1060 && four.low === 6060 && dip.low > 3000, JSON.stringify({ six, eight, four, dip }));
    }
    {
        const ground = { wheels: 3, height: 0 }, stand = [1, { ...ground, v: 0 }];
        const up = fly([stand, [4, { ...ground, v: 25 }], [3, { climb: 3 }]]), cliff = fly([stand, [4, { ...ground, v: 25 }], [3, { climb: -3 }]]), bounce = fly([stand, [2, { ...ground, v: 25 }], [1, { climb: 2 }], [2, { ...ground, v: 25 }], [3, { climb: 3 }]]);
        check("a take-off is measured from where the wheels start to roll to where they leave for good, and off a cliff is none", up.takeoff === 100 && !cliff.takeoff && bounce.takeoff === 100, JSON.stringify({ up, cliff, bounce }));
        const ld = fly([[3, {}], [3, { ...ground, v: 20 }], [1, { ...ground, v: 0.5 }]]), over = fly([[3, {}], [3, { ...ground, v: 20 }], [1, { ...ground, v: 0.5, upright: false }]]), go = fly([[3, {}], [1, { ...ground, v: 20 }], [3, { climb: 3 }], [1, {}]]), wet = fly([[3, {}], [2, { ...ground, v: 20 }], [1, { ...ground, v: 0.5, wet: true }]]);
        check("a landing is measured from the first touch to standing still, upright and on land", ld.landing >= 60 && ld.landing <= 61 && !over.landing && !go.landing && !wet.landing, JSON.stringify({ ld, over, go, wet }));
    }
    {
        const away = fly([[1, {}], [3, { wet: true, height: 0 }], [3, { climb: 2 }]]), stop = fly([[1, {}], [3, { wet: true, height: 0 }], [1, { wheels: 3, v: 0.5, height: 0 }], [1, { wheels: 3, v: 0 }]]), dug = fly([[1, {}], [3, { wet: true, height: 0 }], [2, { wheels: 3, v: 0, upright: false }]]), boat = fly([[5, { floating: true, wet: true }], [3, { climb: 2 }]]);
        check("water skiing counts when she flies away or stops the right way up, not when she goes over, and not afloat", away.ski === 90 && stop.ski === 90 && !dug.ski && !boat.ski, JSON.stringify({ away, stop, dug, boat }));
    }
}

async function pureMore(check) {
    const R = await load("records.js"), dt = 1 / 240;
    const fly = parts => {
        const rec = R.makeRecorder(), best = {}; let y = 100;
        for (const [secs, o] of parts) for (let i = 0; i < Math.round(secs / dt); i++) { const vy = o.vy || 0; y += vy * dt; for (const r of rec.update({ dt, v: 30, wheels: 0, wet: false, height: 50, runway: false, upright: true, y, floating: false, thr: 0.5, up: 1, side: 0, nose: 0, sink: 0, vy, ...o })) best[r.id] = Math.max(best[r.id] || 0, r.score); }
        return best;
    };
    const ground = { wheels: 3, height: 0 };
    {
        const quiet = { thr: 0, vy: -3 }, land = [[1, { ...ground, thr: 0, v: 20 }], [1, { ...ground, thr: 0, v: 0.5 }]];
        const ok = fly([[3, {}], [30, quiet], ...land]), power = fly([[3, {}], [15, quiet], [3, { thr: 0.6 }], ...land]), climbed = fly([[3, {}], [15, quiet], [30, { thr: 0, vy: 5, height: 100 }], ...land]), high = fly([[3, { height: 800 }], [30, { thr: 0, height: 800 }], ...land]), over = fly([[3, {}], [30, quiet], [1, { ...ground, thr: 0, v: 0.5, upright: false }]]);
        check("a silent glide counts from low down with the engine idle, without climbing, to a landing that stops", ok.glide === 900 && !power.glide && !climbed.glide && !high.glide && !over.glide, JSON.stringify({ ok, power, climbed, high, over }));
    }
    {
        const back = fly([[20, { up: -1, height: 40 }], [1, {}]]), high = fly([[20, { up: -1, height: 150 }], [1, {}]]), long = fly([[200, { up: -1, height: 45 }], [1, {}]]);
        check("upside down counts on your back under a ceiling that comes down as you go", back.inverted === 600 && !high.inverted && long.inverted === 3060, JSON.stringify({ back, high, long }));
        const loop = (least, side = 0) => fly([[1, { height: least }], [2, { up: 0.7, nose: 0.7, height: least + 10, side }], [2, { up: -1, nose: 0, height: least + 80, side }], [2, { up: -0.1, nose: -0.9, height: least + 40, side }], [1, { up: 0.9, nose: -0.2, height: least, vy: -1, side }], [1, { up: 1, nose: 0.1, height: least + 3, vy: 2, side }]]);
        check("a loop counts when it is whole and wings level, by its lowest point", loop(12).loop === 12 && loop(40).loop === 40 && !loop(12, 0.8).loop && !loop(150).loop, JSON.stringify([loop(12), loop(40), loop(12, 0.8), loop(150)]));
    }
    {
        const down = (sink, after = []) => fly([[12, { vy: -sink }], [1, { ...ground, v: 20 }], ...after, [1, { ...ground, v: 0.5 }]]);
        const soft = down(0.4), hard = down(2), bounce = down(0.4, [[0.5, { vy: -0.8 }], [1, { ...ground, v: 18 }]]);
        check("the softest landing is the sink as the wheels meet the ground, the hardest of its touches", soft.soft === 40 && !hard.soft && bounce.soft === 80, JSON.stringify({ soft, hard, bounce }));
    }
}
async function inGame(browser, at, check, openGame) {
    const errs = [], ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.addInitScript(() => { window.__skyMode = "free"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    const why = await openGame(p, at), { RIVALS } = await load("data/rivals.js");
    if (!why) await p.evaluate(PILOTS).then(() => p.evaluate(async () => { const s = window.__sky; await s.ready; let now = performance.now(); window.RC = { frames(n) { for (let i = 0; i < n; i++) window.__raf(now += 1000 / 60); } }; RC.frames(2); }));
    const flown = why ? null : await p.evaluate(([ids, skills]) => Object.fromEntries(ids.map(id => [id, skills.map(k => { localStorage.removeItem("skyrunner-v2-board"); return window.RECORD_FLIGHTS[id](k); })])), [IDS, SKILLS]);
    const better = (id, a, b) => ["takeoff", "landing", "soft", "loop"].includes(id) ? a < b : a > b;
    check("four pilots set each record, each better than the one before", flown && Object.entries(flown).every(([id, L]) => L.every(v => v !== null) && L.every((v, i) => !i || better(id, v, L[i - 1]))), why || JSON.stringify(flown));
    check("the computer pilots on the records' tables flew what it says they flew", flown && IDS.every(id => flown[id].every(v => RIVALS[id].some(([, score]) => score === v))), why || JSON.stringify(flown));
    const rates = why ? null : await p.evaluate(ids => ids.map(id => [id, [60, 30, 144].map(hz => { window.RC_HZ = hz; localStorage.removeItem("skyrunner-v2-board"); const v = window.RECORD_FLIGHTS[id]("bram"); window.RC_HZ = 0; return v; })]), IDS);
    check("the same flight sets the same record at 30, 60 and 144 frames a second", rates && rates.every(([, L]) => L[0] !== null && L.every(v => v === L[0])), why || JSON.stringify(rates));
    // nothing counts in developer mode, and the switch hides the line but not the record; a new record is said
    const rules = why ? null : await p.evaluate(() => {
        const s = window.__sky, out = {};
        localStorage.removeItem("skyrunner-v2-board");
        s.save.dev = true; out.dev = window.RECORD_FLIGHTS.takeoff("bram"); s.save.dev = false;
        s.challenges.board.setQuiet(true); out.quiet = window.RECORD_FLIGHTS.takeoff("bram"); RC.frames(30); out.hidden = document.getElementById("rec").hidden; s.challenges.board.setQuiet(false);
        out.better = window.RECORD_FLIGHTS.takeoff("ottilie"); RC.frames(1); out.said = document.querySelector("#msg b") && document.querySelector("#msg b").textContent;
        out.best = s.challenges.board.best("takeoff", "runner").score;
        return out;
    });
    check("developer mode records nothing; the switch hides the counting line and the record still counts; a new best is cheered", rules && rules.dev === null && rules.quiet > 0 && rules.hidden && rules.best === rules.better && /New record/.test(rules.said), why || JSON.stringify(rules));
    // the name: asked on the pause card after a record, never in the air
    const named = why ? null : await p.evaluate(() => {
        const s = window.__sky, out = {};
        localStorage.removeItem("skyrunner-v2-board"); window.RECORD_FLIGHTS.takeoff("bram"); RC.frames(20); out.flying = !document.querySelector("#pPause .chname") && !document.querySelector("#hud .chname");
        document.getElementById("pause").click(); RC.frames(3); const f = document.querySelector("#pPause .chname"); out.asked = !!f;
        if (f) { f.querySelector("input").value = "Sam"; f.querySelector("button").click(); RC.frames(3); }
        out.name = s.challenges.board.best("takeoff", "runner").name; out.gone = !document.querySelector("#pPause .chname");
        return out;
    });
    check("the name is asked on the pause card after the first record, never in the air, and the record takes it", named && named.flying && named.asked && named.name === "Sam" && named.gone, why || JSON.stringify(named));
    check("no page errors with the records counting", !errs.length, errs.join(" | ") || "none");
    await ctx.close();
}
async function recordsTest(browser, at, check, openGame) { await pure(check); await pureMore(check); await inGame(browser, at, check, openGame); }
module.exports = { recordsTest };

if (require.main === module) (async () => {
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); }, done = () => { const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0); };
    if (process.argv.includes("--node")) { await pure(check); await pureMore(check); return done(); }
    const http = require("http"), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ktx2": "image/ktx2", ".bin": "application/octet-stream" };
    const srv = http.createServer((q, r) => { const u = new URL(q.url, "http://x").pathname, f = path.join(ROOT, decodeURIComponent(u === "/" ? "/index.html" : u)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); return p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000, polling: 250 }).then(() => "", e => e.message.split("\n")[0]); };
    try { await pure(check); await pureMore(check); await inGame(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close(); done();
})();
