// The loading screen and the cover before a flight (src/ui/loading.js). tests/flight.test.js runs these with the rest;
// on their own:   node tests/flight.test.js --only loading
const FONTS = /fonts\.(googleapis|gstatic)\.com/;

async function loadingTest(browser, at, check, openGame, real) {
    const errs = [];
    // --- before the game's code: the screen is there and its bar moves; a file that fails is told ---
    {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 740 }, serviceWorkers: "block" }), p = await ctx.newPage();
        const held = [];
        await p.route(FONTS, r => r.abort());
        await p.route(/style\.css|\/src\//, r => held.push(r));   // (never answered)
        await p.goto(at, { waitUntil: "commit" });
        await p.waitForSelector("#loadbar", { timeout: 60000 });
        await new Promise(ok => setTimeout(ok, 500));
        const first = await p.evaluate(() => {
            const b = document.getElementById("loadbar").getBoundingClientRect(), moving = document.getAnimations().filter(a => a.playState === "running").map(a => a.animationName || "fill");
            return { wide: Math.round(b.width), high: Math.round(b.height), role: document.getElementById("loadbar").getAttribute("role"), words: document.getElementById("loadTxt").textContent, moving };
        });
        check("the loading bar is there and moving before the style sheet and the game have come", first.wide > 200 && first.high >= 8 && first.role === "progressbar" && first.words.length > 3 && first.moving.includes("barsheen") && first.moving.includes("fill"), JSON.stringify(first));
        await ctx.close();
    }
    {
        const ctx = await browser.newContext({ viewport: { width: 800, height: 600 }, serviceWorkers: "block" }), p = await ctx.newPage();
        await p.route(FONTS, r => r.abort());
        await p.route(/\/src\/main\.js/, r => r.fulfill({ status: 404, body: "" }));
        await p.goto(at, { waitUntil: "commit" });
        const told = await p.waitForFunction(() => { const t = document.getElementById("loadTxt"), o = document.querySelector("#pLoad .slow"); return t && /couldn't start/.test(t.textContent) && !o.hidden; }, null, { polling: 200, timeout: 90000 }).then(() => true, () => false);
        const slow = await p.evaluate(async () => {
            const card = document.getElementById("pLoad"), B = window.__bar(card, 300), out = card.querySelector(".slow");
            B.reset(); B.at(0.2, 0.4, "x"); const before = out.hidden;
            await new Promise(ok => setTimeout(ok, 1800));
            return { before, after: out.hidden, said: out.querySelector("p").textContent, again: !!out.querySelector("[data-again]").offsetWidth };
        });
        check("a loading that fails or stands still says so and offers to try again", told && slow.before && !slow.after && /longer than usual/.test(slow.said) && slow.again, JSON.stringify({ told, slow }));
        await ctx.close();
    }
    // --- the cover: it stands until the island is there, and opens also when its files are missing ---
    for (const missing of [false, true]) {
        const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" }), p = await ctx.newPage();
        p.on("pageerror", e => errs.push(e.message));
        await p.addInitScript(() => { window.__skyMode = "free"; window.requestAnimationFrame = cb => { window.__raf = cb; return 1; }; });
        if (missing) await p.route(/assets\/(env|creatures)\//, r => r.fulfill({ status: 404, body: "" }));
        const why = await openGame(p, at);
        const out = why ? null : await p.evaluate(async missing => {
            const s = window.__sky, $ = id => document.getElementById(id), veil = $("veil"), shut = () => veil.classList.contains("wait");
            await s.ready;
            let now = performance.now();
            // (with files missing the frames' time runs with the clock, as a player's does, for the cover's limits are in seconds;
            // else a sixtieth a frame as everywhere in the tests, so that a busy computer doesn't run into the limit)
            const frame = async () => { window.__raf(now = missing ? Math.max(now + 1000 / 60, performance.now()) : now + 1000 / 60); await new Promise(ok => setTimeout(ok, 15)); };
            document.querySelector("#pMenu [data-unfold]").click();
            const rows = s.free.starts().flatMap(([, l]) => l), id = rows.find(is => is.epic && is.epic.key === "blank" && !is.sub).rw.id;
            document.querySelector(`#pMenu [data-start="${id}"]`).click();
            $("bPlay").click();
            for (let i = 0; i < 4 && !shut(); i++) await frame();
            const first = { state: s.state, shut: shut(), name: $("veilName").textContent, say: $("veilSay").textContent, sign: !!veil.querySelector("svg.sign"), role: veil.querySelector(".pbar").getAttribute("role") };
            const at0 = s.st.pos.clone(), t0 = performance.now(), isle = s.islandOf(s.save.at).epic;
            let stood = true;
            while (shut() && performance.now() - t0 < 100000) { await frame(); stood = stood && s.st.pos.distanceTo(at0) < 0.5; }
            const sc = s.sceneryState();
            return { first, secs: +((performance.now() - t0) / 1000).toFixed(1), open: !shut(), stood, drawn: s.epic.drawn(isle), wooded: s.epic.wooded(isle), pending: sc.pending, failed: sc.failed.length };
        }, missing);
        if (!missing) {
            check("pressing Fly for an island that is not there yet brings its name, its sign and the bar, and the aircraft stands", out && out.first.state === "fly" && out.first.shut && out.first.name === "Dinosaur island" && out.first.say.length > 8 && out.first.sign && out.first.role === "progressbar" && out.stood, why || JSON.stringify(out));
            check("the cover opens when the island's ground and trees are there", out && out.open && out.drawn && out.wooded && out.pending === 0, why || JSON.stringify(out));
        } else check("the cover opens also when the island's files are missing", out && out.first.shut && out.open && out.failed > 0, why || JSON.stringify(out));
        await ctx.close();
    }
    // --- from the press on Fly, frame by frame as the screen shows it (with a graphics card: without one a frame alone takes longer) ---
    {
        const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: "block" }), p = await ctx.newPage();
        p.on("pageerror", e => errs.push(e.message));
        await p.route(FONTS, r => r.abort());
        // (the press as the page has it: a click by the test waits for its own things first)
        await p.addInitScript(() => { window.__skyMode = "free"; addEventListener("click", () => window.__pressed = Date.now(), true); });
        await p.goto(at, { waitUntil: "commit" });
        await p.waitForFunction(() => window.__sky && document.querySelector("#pMenu.on"), null, { polling: 100, timeout: 240000 });
        // (what is measured is time: on a computer busy with other work it is measured once more before it counts)
        const measure = async () => {
            let still = 0, answered = false, why = "";
        if (real) {
            await new Promise(ok => setTimeout(ok, 3000));
            await p.locator("#pMenu [data-unfold]").click();
            const id = await p.evaluate(() => window.__sky.free.starts().flatMap(([, l]) => l).find(is => is.epic && is.epic.key === "blank" && !is.sub).rw.id);
            await p.locator(`#pMenu [data-start="${id}"]`).click();
            const cdp = await ctx.newCDPSession(p), frames = [];
            cdp.on("Page.screencastFrame", e => { frames.push([e.metadata.timestamp * 1000, e.data]); cdp.send("Page.screencastFrameAck", { sessionId: e.sessionId }).catch(() => {}); });
            await cdp.send("Page.startScreencast", { format: "jpeg", quality: 45, maxWidth: 640, maxHeight: 360 });
            await new Promise(ok => setTimeout(ok, 500));
            await p.locator("#bPlay").click({ noWaitAfter: true });
            const t0 = await p.evaluate(() => window.__pressed);
            await p.waitForFunction(() => window.__sky.state === "fly" && !document.getElementById("veil").classList.contains("wait"), null, { polling: 100, timeout: 120000 }).catch(e => why = e.message);
            const t1 = Date.now();
            await cdp.send("Page.stopScreencast");
            let prev = "", last = t0;
            for (const [t, d] of frames) { if (t < t0 || t > t1 || d === prev) { if (t < t0) prev = d; continue; } if (!answered) answered = t - t0 < 500; still = Math.max(still, t - last); last = t; prev = d; }
            still = Math.max(still, t1 - last);
        }
            return { still, answered, why };
        };
        let M = await measure();
        if (real && (M.why || !M.answered || M.still >= 1500)) { await p.reload({ waitUntil: "commit" }); await p.waitForFunction(() => window.__sky && document.querySelector("#pMenu.on"), null, { polling: 100, timeout: 240000 }); M = await measure(); }
        const { still, answered, why } = M;
        check("from the press on Fly the screen is never still for long", !real || !why && answered && still < 1500, real ? why || `answered within half a second: ${answered}; the longest stretch without a change ${(still / 1000).toFixed(2)} s` : "not measured without a graphics card");
        await ctx.close();
    }
    check("the loading screens raise no errors", errs.length === 0, errs.join(" | ") || "none");
}
module.exports = { loadingTest };
