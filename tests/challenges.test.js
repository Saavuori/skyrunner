// The challenges and the scoreboard (src/challenges.js, src/run.js, src/board.js): tests/flight.test.js runs these with the
// rest; on their own, quicker:   node tests/challenges.test.js [--gpu | --node]      (--node: only what needs no browser)
// The pilots (tests/pilots.js) fly each challenge as worse and better players would: what they score is what the computer
// pilots on the board have (src/data/rivals.js).
const fs = require("fs");
const path = require("path");
const url = require("url");
const ROOT = path.join(__dirname, ".."), load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);
const PILOTS = fs.readFileSync(path.join(__dirname, "pilots.js"), "utf8");
// the four of them, from the worst to the best: a clumsy player, one still learning, an ordinary one, a good one
const SKILLS = ["pip", "tansy", "bram", "ottilie"];

async function pure(check) {
    const C = await load("challenges.js"), D = await load("data/challenges.js"), B = await load("board.js"), E = await load("world/epic.js"), R = await load("data/rivals.js");
    const isle = c => E.epicIsles.find(e => e.key === c.isle);
    // a course moves with its island: every place of it keeps its place from the island's middle
    {
        const bad = [];
        const places = G => [G.start, ...(G.mark ? [G.mark] : []), ...(G.gates || []), ...(G.line || [])].map(p => [p.x, p.z]);
        for (const c of D.CHALLENGES) {
            const at = isle(c), moved = { ...at, X: at.X + 12345, Z: at.Z - 6789, places: at.places.map(p => ({ ...p, rw: { ...p.rw, x: p.rw.x + 12345, z: p.rw.z - 6789 } })) };
            const a = places(C.resolve(c, at)), b = places(C.resolve(c, moved));
            if (a.length !== b.length || a.some(([x, z], i) => Math.hypot(b[i][0] - x - 12345, b[i][1] - z + 6789) > 1e-6)) bad.push(c.id);
        }
        check("every challenge's course is given in its island's own frame and moves with it", !bad.length && D.CHALLENGES.length >= 3, bad.join(", ") || D.CHALLENGES.map(c => `${c.id} on ${c.isle}`).join(", "));
    }
    // the floats of the skimmer's line are over water all along it, and nothing stands out of the water beside it
    {
        const c = D.CHALLENGES.find(q => q.kind === "skim"), at = isle(c), G = C.resolve(c, at); let deep = -99, shallow = 99;
        for (let s = 0; s < G.len; s += 10) { const a = C.lineAt(G.line, s); for (const d of [-c.wide, 0, c.wide]) { const g = at.C.ground(a.x - at.X - a.dz * d, a.z - at.Z + a.dx * d); deep = Math.max(deep, g); shallow = Math.min(shallow, g); } }
        check("the skimmer's line runs over water all the way, along the reef", deep < -0.3 && shallow > -12 && G.len > 900, `${Math.round(G.len)} m, ${(-deep).toFixed(1)} to ${(-shallow).toFixed(1)} m of water`);
    }
    // the rules on flights made of numbers
    {
        const c = D.CHALLENGES.find(q => q.kind === "spot"), G = C.resolve(c, isle(c)), at = d => ({ x: G.mark.x + G.dir.x * d, y: G.mark.y, z: G.mark.z + G.dir.z * d });
        const land = (d, sink, drift, speed = 20) => {
            const r = C.makeRun(G), dt = 1 / 240; let t = 0, x = d, v = speed;
            r.step({ t, dt, p: at(d - 1), prev: at(d - 1), vel: { x: G.dir.x * v, y: -sink, z: G.dir.z * v }, fwd: G.dir, wheels: 0, impact: 0, drift: 0 });
            for (let i = 0; i < 4000 && !r.done; i++) { t += dt; v = Math.max(0, v - 4 * dt); x += v * dt; r.step({ t, dt, p: at(x), prev: at(x), vel: { x: G.dir.x * v, y: 0, z: G.dir.z * v }, fwd: G.dir, wheels: 3, impact: sink, drift }); }
            return r;
        };
        const perfect = land(2, 0.2, 0).done, ten = land(10, 0.5, 0.2).done, near = land(30, 1, 0.3).done, far = land(130, 0.2, 0).done, lost = land(300, 0.2, 0).done;
        check("a spot landing is judged by the line, the softness and the straightness, and no medal comes without the line", perfect.points >= 990 && perfect.medal === "gold" && ten.medal === "gold" && near.points < ten.points && near.medal === "bronze" && far.medal === "" && far.points < 200 && lost.points === 0,
            `2 m off ${perfect.points} ${perfect.medal}, 10 m long ${ten.points} ${ten.medal}, 30 m long ${near.points} ${near.medal}, 130 m long ${far.points} ${far.medal || "no medal"}, 300 m long ${lost.points}`);
        const r = C.makeRun(G), dt = 1 / 240; r.step({ t: 0, dt, p: at(-1), prev: at(-1), vel: { x: G.dir.x * 20, y: -0.5, z: G.dir.z * 20 }, fwd: G.dir, wheels: 3, impact: 0.5, drift: 0 });
        const hurt = r.crash("Flew into a tree");
        check("a crash after a good touchdown scores nothing, and says what it would have been worth", hurt.points === 0 && /would have been worth \d{3}/.test(hurt.note), hurt.note);
    }
    {
        const c = D.CHALLENGES.find(q => q.kind === "gates"), G = C.resolve(c, isle(c));
        // straight from the start through each gate's middle in turn (over the top of the first `miss` of them) and on
        const fly = (miss, speed) => {
            const r = C.makeRun(G), dt = 1 / 240, P = [{ ...G.start }, ...G.gates.map((g, i) => ({ x: g.x, y: i < miss ? g.y[1] + 30 : (g.y[0] + g.y[1]) / 2, z: g.z }))], last = P[P.length - 1]; P.push({ x: last.x + 100, y: last.y, z: last.z });
            let t = 0, p = P[0], i = 1;
            while (!r.done && i < P.length) {
                const to = P[i], L = Math.hypot(to.x - p.x, to.y - p.y, to.z - p.z), k = Math.min(1, speed * dt / L), q = { x: p.x + (to.x - p.x) * k, y: p.y + (to.y - p.y) * k, z: p.z + (to.z - p.z) * k };
                t += dt; r.step({ t, dt, p: q, prev: p, vel: {}, fwd: {} }); if (k === 1) i++; p = q;
            }
            return r.done;
        };
        const fast = fly(0, 50), slow = fly(0, 38), missed = fly(2, 46);
        check("the gate run is against the clock, and a missed gate costs seconds but does not end it", fast.points > slow.points && missed.points < fast.points && missed.points > 0 && /2 missed/.test(missed.parts[1].label), `${fast.measure} ${fast.points}, ${slow.measure} ${slow.points}, two missed ${missed.measure} ${missed.points}`);
    }
    {
        const c = D.CHALLENGES.find(q => q.kind === "skim"), G = C.resolve({ ...c, rate: { ...c.rate, base: c.rate.base / 3 } }, isle(c));   // (cheaper, so that a whole run is not at the most there is)
        const fly = (h, dip = -1, speed = 33, off = 0, deep = 0.04) => { const r = C.makeRun(G), dt = 1 / 240; let s = -c.start.back, t = 0; while (!r.done) { t += dt; s += speed * dt; const a = C.lineAt(G.line, Math.max(0, Math.min(G.len, s))), p = { x: a.x + a.dx * Math.min(0, s) - a.dz * off, y: h + 1.55, z: a.z + a.dz * Math.min(0, s) + a.dx * off }; r.step({ t, dt, p, prev: p, vel: {}, fwd: {}, h: dip > 0 && s > dip && s < dip + 60 ? 3 : h, wade: h > 0 || dip > 0 && s > dip && s < dip + 60 ? 0 : deep }); } return r.done; };
        // (h 0: the wheels on the water)
        const skied = fly(0), lifted = fly(0, 450), low = fly(2.5), high = fly(20), slow = fly(0, -1, 26), bold = fly(0, -1, 33, 0, 0.09);
        check("the skimmer pays for the wheels on the water along the line, a long unbroken touch most; low flying a little, deep a star", skied.points > lifted.points && lifted.points > low.points && low.points > 0 && high.points === 0 && Math.abs(slow.points - skied.points) <= 3 && bold.points > skied.points && bold.parts.some(p => /deep but alive/.test(p.label)) && !skied.parts.some(p => /deep but alive/.test(p.label)),
            `skied ${skied.points}, once lifted off ${lifted.points}, 2.5 m up ${low.points}, 20 m ${high.points}, slower ${slow.points}, deep ${bold.points}`);
        const threaded = fly(0), beside = fly(0, -1, 33, 12), over = fly(4);
        const n = r => +r.parts.find(p => /narrows/.test(p.label)).label.split(" ")[0];
        check("a pair of buoys passed between and low doubles the points for a while; too high or beside them, nothing", n(threaded) === c.narrows.at.length && n(over) === 0 && n(beside) === 0 && threaded.points > beside.points + 100, `${n(threaded)} threaded ${threaded.points}, beside them ${beside.points}, at 4 m ${n(over)} narrows`);
    }
    // the board
    {
        const mem = new Map(), store = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => void mem.set(k, v) }, b = B.makeBoard(store);
        const add = (score, extra = {}) => b.add({ t: "spot", score, measure: `${score}`, help: "arcade", date: "2026-12-29", game: 98, ac: "runner", ...extra });
        const first = add(300); b.setName("  <b>Sam\u0007 the very long  name</b> "); const name = b.name;
        for (let i = 0; i < 14; i++) add(100 + i * 10, { name: "Kim" });
        const list = b.read("spot"), cpu = list.filter(e => e.cpu).length, mine = b.best("spot"), next = b.next("spot", 300), tot = b.totals();
        check("the board keeps the ten best with the computer pilots among them, marked, and they count as nobody", list.length === 10 && cpu >= 3 && mine.score === 300 && mine.name === name && !mine.cpu && next.cpu && next.score === Math.min(...R.RIVALS.spot.map(r => r[1]).filter(v => v > 300)) && tot.every(t => !R.RIVALS.spot.some(r => r[0] === t.name)) && first.entry.score === 300,
            `${list.length} shown, ${cpu} of them computer pilots; next after 300: ${next.name} ${next.score}; totals ${tot.map(t => `${t.name} ${t.total}`).join(", ")}`);
        check("a name is one line of at most twelve characters, as typed, and a name not given yet is filled in", [...name].length <= 12 && !/[\u0000-\u001f]/.test(name) && name.startsWith("<b>Sam") && b.read("spot").every(e => e.name), JSON.stringify(name));
        check("the board tells the first try of a challenge from the rest", b.first("gates") === true && b.first("gates") === false, "once");
        const b2 = B.makeBoard({ getItem: () => null, setItem: () => {} }), m2 = new Map(), other = B.makeBoard({ getItem: k => m2.get(k) ?? null, setItem: (k, v) => void m2.set(k, v) });
        other.merge(b.dump()); other.merge(b.dump());
        check("an exported board comes in again with nothing lost and nothing twice, and a damaged or newer one is left alone", other.read("spot").length === 10 && other.dump().entries.length === b.dump().entries.length && B.parseBoard("{bad") === null && B.parseBoard(JSON.stringify({ version: 99, entries: [] })).newer === true && b2.read("spot").length === R.RIVALS.spot.length, `${other.dump().entries.length} results`);
    }
}

// a page of the game in free flying, its frames held
async function open(browser, at, openGame, errs) {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), p = await ctx.newPage(); p.on("pageerror", e => errs.push(e.message));
    await p.addInitScript(() => { window.__skyMode = "free"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
    const why = await openGame(p, at);
    if (!why) { await ready(p); }
    return { ctx, p, why };
}
const ready = p => p.evaluate(PILOTS).then(() => p.evaluate(async () => {
    const s = window.__sky; await s.ready; let now = performance.now();
    window.CH = {
        frames(n, hz = 60) { for (let i = 0; i < n; i++) window.__raf(now += 1000 / hz); },
        // a challenge flown by a pilot, in the game's own steps without drawing them
        fly(id, skill, hz = 60) {
            const C = s.challenges; C.run.pilot = null; C.start(id); C.run.pilot = window.PILOTS[id](skill);
            for (let i = 0; i < 200 * hz && !C.run.over; i++) s.tick(1 / hz);
            const r = C.run.result; return r && { points: r.points, medal: r.medal, measure: r.measure, note: r.note, t: +C.run.t.toFixed(3) };
        },
        // what is kept, but for the board
        kept: () => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith("skyrunner") && !k.startsWith("skyrunner-v2-board")).sort().map(k => [k, localStorage.getItem(k)])),
        where: () => { const st = s.st; return JSON.stringify([st.pos.toArray(), st.vel.toArray(), st.q.toArray(), st.t, st.thr, s.save.plane, s.save.at, s.clock, s.wx.kind, s.wx.seed, s.save.visited.length, s.save.tracks.length, s.save.trips]); },
    };
    CH.frames(2);
}));

async function inGame(browser, at, check, openGame) {
    const errs = [], { ctx, p, why } = await open(browser, at, openGame, errs), { RIVALS } = await load("data/rivals.js");
    // each pilot's flight of each challenge
    const flown = why ? null : await p.evaluate(skills => Object.fromEntries(["spot", "gates", "skim"].map(id => [id, skills.map(k => window.CH.fly(id, k))])), SKILLS);
    const said = flown && Object.entries(flown).map(([id, L]) => `${id}: ${L.map((r, i) => `${SKILLS[i]} ${r ? `${r.points} (${r.measure}) ${r.medal}` : "no result"}`).join(", ")}`).join("; ");
    check("four pilots from clumsy to good score in that order: the second below bronze to bronze, the third bronze to silver, the best gold", flown && Object.values(flown).every(L => L.every(Boolean) && L.every((r, i) => !i || r.points > L[i - 1].points) && L[1].points < 700 && L[2].points >= 400 && L[2].points < 900 && L[3].medal === "gold"), why || said);
    check("the computer pilots on the board flew what it says they flew", flown && Object.entries(flown).every(([id, L]) => L.every(r => RIVALS[id].some(([, score, measure]) => r && r.points === score && r.measure === measure))), why || said);
    const rates = why ? null : await p.evaluate(() => ["spot", "gates", "skim"].map(id => [id, [60, 30, 144].map(hz => { const r = window.CH.fly(id, "bram", hz); return r && `${r.points} ${r.measure} ${r.t}`; })]));
    check("the same flight scores the same at 30, 60 and 144 frames a second", rates && rates.every(([, L]) => L[0] && L.every(x => x === L[0])), why || JSON.stringify(rates));
    // the rest of the game is untouched: after a result, after a crash, from the pause menu in mid-air, and after a reload
    const safe = why ? null : await p.evaluate(() => {
        const s = window.__sky, C = s.challenges, out = {};
        C.leave();
        // from the menu
        s.save.clock = 9; s.state = "menu"; const before = CH.kept(); CH.fly("skim", "ottilie"); C.leave(); out.done = CH.kept() === before && s.state === "menu";
        CH.fly("gates", "tansy"); C.leave(); out.again = CH.kept() === before;
        // flown into the ground
        C.run.pilot = null; C.start("spot"); C.run.pilot = (t, st, ctl) => { ctl.e = -1; st.thr = 1; }; for (let i = 0; i < 3000 && !C.run.over; i++) s.tick(1 / 60);
        out.crashed = !!C.run.result && C.run.result.points === 0 && s.state === "crashed"; C.leave(); out.afterCrash = CH.kept() === before && s.state === "menu";
        // in the middle of a free flight: fly a while, pause, a challenge, pause it, and done with it
        document.getElementById("bPlay").click(); s.st.thr = 1; for (let i = 0; i < 1200; i++) { s.tick(1 / 60); } CH.frames(1);
        document.getElementById("pause").click(); const where = CH.where(), kept = CH.kept();
        C.run.pilot = null; C.start("spot"); for (let i = 0; i < 300; i++) s.tick(1 / 60); document.getElementById("pause").click(); out.paused = s.state === "paused" && document.getElementById("pChal").classList.contains("on");
        C.leave(); out.back = CH.where() === where && CH.kept() === kept && s.state === "paused" && document.getElementById("pPause").classList.contains("on"); out.where = [where, CH.where()];
        s.state = "menu"; C.run.pilot = null; C.start("gates"); for (let i = 0; i < 300; i++) s.tick(1 / 60);
        out.kept = CH.kept();
        return out;
    });
    let reloaded = null;
    if (safe) { await p.reload({ waitUntil: "commit", timeout: 120000 }); await p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000, polling: 250 }); await ready(p); reloaded = await p.evaluate(() => CH.kept()); }
    check("a challenge leaves the save exactly as it was, however it is left: done, again, crashed, or the page closed in the middle of it", safe && safe.done && safe.again && safe.crashed && safe.afterCrash && reloaded === safe.kept, why || JSON.stringify({ ...safe, kept: undefined, where: undefined, same: reloaded === (safe && safe.kept) }));
    check("from the pause menu in mid-flight a challenge gives the flight back as it was", safe && safe.paused && safe.back, why || JSON.stringify(safe && { paused: safe.paused, back: safe.back, where: safe.where }));
    check("no page errors in the challenges", !errs.length, errs.join(" | ") || "none");
    await ctx.close();
}
async function challengesTest(browser, at, check, openGame) { await pure(check); await inGame(browser, at, check, openGame); }
module.exports = { challengesTest };

if (require.main === module) (async () => {
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); }, done = () => { const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0); };
    if (process.argv.includes("--node")) { await pure(check); return done(); }
    const http = require("http"), TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".webp": "image/webp", ".glb": "model/gltf-binary", ".ktx2": "image/ktx2", ".bin": "application/octet-stream" };
    const srv = http.createServer((q, r) => { let p = new URL(q.url, "http://x").pathname; const f = path.join(ROOT, decodeURIComponent(p === "/" ? "/index.html" : p)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); return p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 120000, polling: 250 }).then(() => "", e => e.message.split("\n")[0]); };
    try { await pure(check); await inGame(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close(); done();
})();
