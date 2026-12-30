// Free flying (src/mode.js): every aircraft and place there from the start, nothing about money or freight anywhere, and
// the full game's save left exactly as it was. tests/flight.test.js runs these with the rest; on their own, quicker:
//   node tests/free.test.js [--gpu]        (--gpu: in the installed Chrome on the graphics card)
// Every page here is opened the way a player opens the game, but for the one that asks for the full game.
const fs = require("fs");
const path = require("path");
const { holdFrames, drawWhenFree } = require("./frames.js");

// what may not be read anywhere in free flying
const WORDS = /\b(coins?|upgrad\w*|cargo|crates?|loads?|loaded|overload\w*|freight|pays?|paid|payment|missions?|jobs?|contracts?|deliver\w*|prices?|costs?|buy|buying|bought|sell|sold|owned|own (it|this|strip)|your strips?|home base|repairs?|repaired|hangar bay|ground operations|reposition\w*|services?)\b/i;

// in the page: the frames by hand, and what a player can read
function helpers() {
    let now = performance.now();
    window.F = {
        frames(n = 1, dt = 1 / 60) { for (let i = 0; i < n; i++) { now += dt * 1000; window.__raf(now); } },
        on() { return [...document.querySelectorAll(".panel.on")].map(p => p.id).join(); },
        click(sel) { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) throw new Error(`${sel} is not there to press`); e.click(); },
        // an aircraft picked in a chooser, whose aircraft are folded under one button
        plane(box, id) { this.click(`${box} [data-crafts]`); this.click(`${box} [data-plane="${id}"]`); },
        // a place picked in a chooser's list as a player does it (its first big island, if none is named); returns its strip
        pick(box, id) {
            this.click(`${box} [data-unfold]`);
            const b = document.querySelector(id ? `${box} [data-start="${id}"]` : `${box} .srow`), fold = b && b.closest("details");
            if (fold && !fold.open) this.click(`${box} summary`);
            const to = b && b.dataset.start;
            this.click(`${box} [data-start="${to}"]`);
            return to;
        },
        // the visible text, with what a screen reader or a tooltip adds, and the lists' choices
        text() {
            const out = [], W = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
            for (let e = W.nextNode(); e; e = W.nextNode()) {
                if (/^(SCRIPT|STYLE)$/.test(e.tagName) || !(e.getClientRects().length || e.closest("select"))) continue;
                for (const a of ["aria-label", "title", "placeholder", "label"]) if (e.getAttribute(a)) out.push(e.getAttribute(a));
                for (const c of e.childNodes) if (c.nodeType === 3 && c.data.trim()) out.push(c.data.trim());
            }
            return out;
        },
        // rolled to a stop on the strip `at` after a real touchdown: put a metre over it at landing speed, throttle closed, Space held on the ground
        land(at) {
            const s = window.__sky, st = s.st;
            s.save.at = at; s.free.flyNow(); s.setWeather("calm"); s.setWind(0);
            const is = s.islandOf(at), f = { x: -2 * (st.q.x * st.q.z + st.q.w * st.q.y), z: -(1 - 2 * (st.q.x ** 2 + st.q.y ** 2)) }, v = s.stallV(s.AC[s.save.plane].mass, 0) * 1.1;
            st.pos.x += f.x * 60; st.pos.z += f.z * 60; st.pos.y += 1.2; st.vel.set(f.x * v, -0.5, f.z * v); st.airT = 5; st.wheels = 0; st.parked = false; st.fuel = 3;
            s.meas.kind = "air";
            for (let i = 0; i < 60 * 60 && s.state === "fly"; i++) { if (st.wheels > 0) { st.thr = 0; s.keys.Space = true; } s.tick(1 / 60); }
            delete s.keys.Space;
            return { state: s.state, panel: this.on(), at: s.save.at, fuel: st.fuel, cap: s.SP.cap, roll: s.meas.td ? Math.round(Math.hypot(st.pos.x - s.meas.td.x, st.pos.z - s.meas.td.z)) : null, len: is.rw.len };
        },
        // full power from the start of the strip until it flies: the run, or null
        takeOff() {
            const s = window.__sky, st = s.st, x = st.pos.x, z = st.pos.z;
            st.thr = 1;
            for (let i = 0; i < 60 * 45 && s.state === "fly"; i++) {
                s.keys.KeyS = st.ias > s.stallV(s.AC[s.save.plane].mass, 0) * 1.08 && 2 * (st.q.w * st.q.x - st.q.y * st.q.z) < 0.16;
                s.tick(1 / 60);
                if (st.airT > 1.5) { s.keys.KeyS = false; return Math.round(Math.hypot(st.pos.x - x, st.pos.z - z)); }
            }
            s.keys.KeyS = false;
            return null;
        },
    };
}

async function freeTest(browser, base, check, openGame) {
    const errs = [], fixture = fs.readFileSync(path.join(__dirname, "fixtures", "save-v11.json"), "utf8").trim();
    const own = browser.asIs || browser.newPage.bind(browser);
    async function open(query, store = {}) {
        const p = await own({ viewport: { width: 640, height: 360 }, serviceWorkers: "block" });
        p.on("pageerror", e => errs.push(e.message));
        // (each page has a storage of its own: newPage opens a context of its own)
        await p.addInitScript(holdFrames);
        await p.addInitScript(st => { if (!sessionStorage.put) { sessionStorage.put = 1; for (const k in st) localStorage.setItem(k, st[k]); } }, store);
        const why = await openGame(p, `${base}?noenv${query}`);
        if (why) { check("free flying opens", false, why); return null; }
        await p.evaluate(() => window.__sky.ready);
        await p.evaluate(helpers);
        await p.evaluate(() => { Object.assign(window.__sky.save.fx, { aa: "off", ao: false, bloom: false, lens: false }); F.frames(2); });
        await p.evaluate(drawWhenFree);
        return p;
    }

    // ---------- a new player ----------
    let p = await open("");
    if (!p) return;
    const first = await p.evaluate(async () => {
        const s = __sky, all = Object.keys(s.AC), out = { free: s.FREE, all, panel: F.on(), got: {}, stock: {} };
        const sight = q => { const e = document.querySelector(q), r = e.getBoundingClientRect(); return r.width > 0 && r.top >= 0 && r.bottom <= innerHeight ? e.textContent : ""; };
        out.ver = [sight("#pMenu .ver")];
        for (const id of all) {
            F.plane("#pMenu", id); F.frames(1);
            out.got[id] = s.save.plane; out.stock[id] = Object.values(s.save.up).every(v => v === 0) && s.st.cargo === 0 && s.st.fuel === s.SP.cap;
        }
        F.plane("#pMenu", "runner");
        // the island first and the aircraft under it, folded; both and Fly in sight together (the title screen: Fly stands over
        // the two on a phone and beside them on a wide screen)
        out.order = (() => {
            const [start, craft, fly] = ["#pMenu [data-unfold]", "#pMenu [data-crafts]", "#bPlay"].map(q => document.querySelector(q).getBoundingClientRect());
            return [start, craft, fly].every(r => r.height >= 44 && r.top >= 0 && r.bottom <= innerHeight) && craft.top >= start.bottom - 1 && (fly.bottom <= start.top || fly.right <= start.left);
        })();
        out.crafts = [...document.querySelectorAll("#pMenu .craft")].filter(e => e.checkVisibility()).length;
        out.starts = s.free.starts().map(([g, l]) => [g, l.length]);
        F.click("#pMenu [data-unfold]");
        out.names = [...document.querySelectorAll("#pMenu .srow")].map(b => b.textContent);
        out.signs = document.querySelectorAll("#pMenu .srow .sign").length;
        out.lines = [...document.querySelectorAll("#pMenu .srow small")].filter(e => / m,|\d m\b/.test(e.textContent)).length;
        out.folded = [...document.querySelectorAll("#pMenu details .srow")].filter(b => b.checkVisibility()).length;
        out.small = [...document.querySelectorAll("#pMenu .srow, #pMenu summary, #pMenu [data-unfold], #pMenu [data-map]")].filter(b => b.checkVisibility() && b.getBoundingClientRect().height < 44).length;
        F.click("#pMenu [data-unfold]");
        out.hidden = s.epic.epicPlaces().filter(e => e.sub).map(e => e.name).filter(n => out.names.some(o => o.includes(n)));
        F.click("#bPlay"); F.frames(1);
        out.flying = s.state; out.shown = F.on(); out.ver.push(sight("#verFly"));
        return out;
    });
    check("free flying is the game as it opens, with every aircraft to pick on a new save", first.free && first.panel === "pMenu" && first.all.length >= 4 && first.all.every(id => first.got[id] === id && first.stock[id]) && first.flying === "fly" && first.shown === "",
        `${first.all.join(", ")}: each picked from the unfolded aircraft, as built, tank full; then Fly → ${first.flying}`);
    check("the island comes first in the chooser, the aircraft folded under it", first.order && !first.crafts && !first.lines, `Fly, then the place and the aircraft under it, all in one screen: ${first.order}; aircraft cards showing: ${first.crafts}; rows naming a strip's length: ${first.lines}`);
    check("the version is in sight in a phone's menu and in flight", /^Version \d+ /.test(first.ver[0]) && /^v\d+$/.test(first.ver[1]), first.ver.join("; "));
    check("the big islands come first in the list, the small ones folded under a line, and no hidden strip is named", first.starts[0].join() === "Big islands,11" && /^Dinosaur islandThe Blank: /.test(first.names[0]) && first.signs === first.names.length && !first.folded && !first.small && first.starts[1].join() === "Islands,7" && first.starts[2][1] === 14 && first.starts.slice(3).every(([g, n]) => g === "The mainland" && n === 1) && !first.hidden.length,
        `${first.starts.map(([g, n]) => `${g}: ${n}`).join("; ")}; hidden ones named: ${first.hidden.join(", ") || "none"}; first row "${first.names[0]}", ${first.signs} signs for ${first.names.length} rows, ${first.folded} folded ones showing, ${first.small} targets under 44 px`);

    // two aircraft take off and land, on two strips; the tank is full again and the card opens
    const flights = await p.evaluate(() => {
        const s = __sky, out = {};
        for (const [id, at] of [["runner", "home.strip.easy.00"], ["tide", "home.strip.01"], ["twin", "home.strip.00"]]) {
            s.save.plane = id; s.save.at = at; s.spec(); s.dress(); s.free.flyNow(); s.setWeather("calm"); s.setWind(0);
            const run = F.takeOff(), l = F.land(at);
            if (l.panel !== "pFly") { out[id] = { run, ...l, on: `${s.state}: ${document.getElementById("cTitle") ? document.getElementById("cTitle").textContent : ""}`, fuel2: s.st.fuel }; continue; }
            F.click("#flyGo");
            out[id] = { run, ...l, on: s.state, fuel2: s.st.fuel };
        }
        return out;
    });
    const flOk = f => f.run > 60 && f.state === "paused" && f.panel === "pFly" && f.fuel === f.cap && f.on === "fly" && f.fuel2 === f.cap;
    check("aircraft take off and land in free flying", Object.values(flights).every(flOk), Object.entries(flights).map(([k, f]) => `${k}: off in ${f.run} m, stopped ${f.roll} m after touchdown (${f.state}, ${f.panel}), tank ${f.fuel.toFixed(0)} of ${f.cap.toFixed(0)} L, Fly on → ${f.on}`).join("; "));

    // the fuel never runs out: four minutes at full power (a tank lasts about two), and nothing on the screen speaks of it
    const dry = await p.evaluate(() => {
        const s = __sky, st = s.st, out = {};
        for (const id of ["runner", "jet"]) {
            s.save.plane = id; s.spec(); s.save.at = "home.strip.00"; s.free.flyNow(); s.setWeather("calm"); s.setWind(0); st.fuel = 0.2; let least = 1e9;
            for (let i = 0; i < 240 * 30; i++) { st.pos.set(3000, 900, 3000); st.vel.set(0, 0, -45); st.q.set(0, 0, 0, 1); st.w.set(0, 0, 0); st.airT = 10; st.wheels = 0; st.parked = false; st.thr = 1; s.tick(1 / 30); if (i > 1) least = Math.min(least, st.fuel); }
            out[id] = { state: s.state, least: least / s.SP.cap, rpm: st.rpm, warn: document.getElementById("warn") ? document.getElementById("warn").textContent : "" };
        }
        out.shown = ["fuelbar", "fuelL"].filter(k => { const e = document.getElementById(k); return e && getComputedStyle(e.closest(".full-only") || e).display !== "none"; });
        return out;
    });
    check("in free flying the fuel never runs out", ["runner", "jet"].every(k => dry[k].state === "fly" && dry[k].least > 0.999 && dry[k].rpm > 0.9 && !/fuel/i.test(dry[k].warn)) && !dry.shown.length,
        ["runner", "jet"].map(k => `${k}: 4 minutes at full power, the tank never under ${(dry[k].least * 100).toFixed(0)}%, engine at ${(dry[k].rpm * 100).toFixed(0)}%`).join("; ") + `; on the screen: ${dry.shown.join(", ") || "nothing about fuel"}`);

    // a crash: one tap and it stands on the strip again; and from there another aircraft and place
    const crash = await p.evaluate(async () => {
        const s = __sky, st = s.st, out = {};
        s.save.plane = "runner"; s.save.at = "home.strip.02"; s.free.flyNow();
        const hit = async () => { st.pos.y += 60; st.vel.set(0, -45, -10); st.airT = 3; for (let i = 0; i < 400 && s.state === "fly"; i++) s.tick(1 / 60); const was = s.state; await new Promise(ok => setTimeout(ok, 2800)); return [was, F.on()]; };
        out.first = await hit();
        F.click("#bRetry"); F.frames(1);
        out.again = { state: s.state, panel: F.on(), at: s.save.at, fuel: st.fuel > s.SP.cap * 0.999, alt: st.pos.y };
        out.second = await hit();
        F.click("#bChangeCrash"); F.plane("#pFly", "bush");
        F.pick("#pFly", "home.strip.easy.05");
        F.click("#flyGo"); F.frames(1);
        out.changed = { state: s.state, plane: s.save.plane, at: s.save.at, d: Math.round(Math.hypot(st.pos.x - s.islandOf(s.save.at).rw.x, st.pos.z - s.islandOf(s.save.at).rw.z)), built: s.land.includes(s.islandOf(s.save.at)) };
        // and in the air, from the pause menu
        st.pos.y += 200; F.click("#pause"); F.click("#bChange"); F.plane("#pFly", "twin"); out.waits = s.save.plane;
        F.click("#flyBack"); out.back = F.on(); F.click("#bChange"); F.plane("#pFly", "twin"); F.click("#flyGo");
        out.air = { plane: s.save.plane, state: s.state };
        return out;
    });
    check("after a crash one tap starts again, or another aircraft and place", crash.first.join() === "crashed,pCrash" && crash.again.state === "fly" && crash.again.panel === "" && crash.again.fuel && crash.again.at === "home.strip.02" && crash.changed.state === "fly" && crash.changed.plane === "bush" && crash.changed.at === "home.strip.easy.05" && crash.changed.d < 500 && crash.changed.built,
        `Try again → ${crash.again.state} at ${crash.again.at}; changed to ${crash.changed.plane} at ${crash.changed.at}, ${crash.changed.d} m from its middle; crashed: ${crash.first.join(", ")}`);
    check("the aircraft can be changed in the middle of a flight", crash.waits === "bush" && crash.back === "pPause" && crash.air.plane === "twin" && crash.air.state === "fly", `picked in the pause menu it waits for Fly (${crash.waits}); then ${crash.air.plane}`);

    // the map: guided to a place without leaving the flight, and a start from the map
    const map = await p.evaluate(() => {
        const s = __sky, out = {};
        s.save.plane = "runner"; s.save.at = "home.strip.00"; s.free.flyNow(); s.st.pos.y += 200; s.st.vel.set(0, 0, -45); s.st.airT = 5; s.setWind(4, 1);
        const at = s.st.pos.clone();
        F.click("#pause"); F.click("#bMap"); s.map.select("home.island.03"); F.click('#mapSheet [data-act="dest"]');
        const t = s.world.fields.live(s.target()); out.guide = { to: s.target().name, moved: s.st.pos.distanceTo(at), wind: t.wind.spd, appr: s.appr.n === t.n, state: s.state };
        s.map.select("home.easy.02"); F.click('#mapSheet [data-act="start"]'); F.frames(1);
        out.start = { at: s.save.at, state: s.state, open: s.atlas.open };
        return out;
    });
    check("the map guides you to a place, or starts you from it", map.guide.to === "Coral Cay" && map.guide.moved === 0 && map.guide.wind === 4 && map.guide.appr && map.start.at === "home.strip.easy.02" && map.start.state === "fly" && !map.start.open,
        `guided to ${map.guide.to} in the air, the wind still ${map.guide.wind} m/s; Start from here → ${map.start.at}`);

    // the last landing watched again from the card: it plays to its end, or a tap ends it, and the card works as before
    const again1 = await p.evaluate(() => {
        const s = __sky, out = {};
        s.save.plane = "runner"; s.save.at = "home.strip.00"; s.free.flyNow(); F.frames(40, 1 / 30); F.land("home.strip.00"); out.short = s.REC.len;
        // (land ticks the flight alone; the recording is the frame loop's)
        for (let i = 0; i < 80; i++) s.recTick(0.05);
        s.free.open("landed"); F.click("#flyReplay"); out.playing = [s.state, s.rp.on, F.on()].join();
        F.frames(4); for (let i = 0; i < 3000 && s.rp.on; i++) F.frames(1, 1 / 30);
        out.ended = [s.state, s.rp.on, F.on()].join();
        F.click("#flyReplay"); F.frames(10); s.endReplay(); out.cut = [s.state, s.rp.on, F.on()].join();
        F.plane("#pFly", "bush"); F.click("#flyGo"); F.frames(1); out.after = [s.state, s.save.plane, F.on()].join();
        return out;
    });
    check("the landing can be watched again from the card", again1.playing === "replay,true," && again1.ended === "paused,false,pFly" && again1.cut === again1.ended && again1.after === "fly,bush,", `playing: ${again1.playing}; at its end: ${again1.ended}; cut short: ${again1.cut}; then Fly: ${again1.after}`);

    // the mainland: from the list and from the map, a landing there, and back to the islands in another aircraft
    await p.waitForFunction(() => __sky.free.starts().some(([g]) => g === "The mainland"), null, { timeout: 120000, polling: 250 }).catch(() => {});
    const over = await p.evaluate(() => {
        const s = __sky, out = {}, choose = (box, v) => F.pick(box, v);
        F.click("#pause"); F.click("#bMenu");
        F.click("#pMenu [data-unfold]"); const gate = document.querySelector('#pMenu .sgroup[aria-label="The mainland"] .srow')?.dataset.start; F.click("#pMenu [data-unfold]"); if (!gate) return { none: true };
        choose("#pMenu", gate); F.click("#bPlay"); F.frames(3);
        const up = () => ({ at: s.save.at, state: s.state, wheels: s.st.wheels, gen: !!s.islandOf(s.save.at).gen });
        out.gate = gate; out.list = up(); out.land = F.land(gate).panel;
        F.plane("#pFly", "twin"); choose("#pFly", "home.strip.03"); F.click("#flyGo"); F.frames(3); out.home = { ...up(), plane: s.save.plane };
        F.click("#pause"); F.click("#bMap"); F.click("#mapOver"); F.frames(3); out.map = up();
        F.click("#pause"); F.click("#bMap"); F.click("#mapOver"); F.frames(3); out.back = up();
        return out;
    });
    const stands = (u, at) => u.at === at && u.state === "fly" && u.wheels >= 2;
    check("the mainland can be flown from, by the list and by the map, and left again", !over.none && stands(over.list, over.gate) && over.list.gen && over.land === "pFly" && stands(over.home, "home.strip.03") && over.home.plane === "twin" && stands(over.map, over.gate) && stands(over.back, "home.strip.00"),
        over.none ? "its first strip never joined the list" : `list → ${over.list.at}, landed (${over.land}); then the ${over.home.plane} at ${over.home.at}; map → ${over.map.at} → ${over.back.at}`);

    // the map's list, the far chain off it, and the gamepad's way round both
    const chart = await p.evaluate(() => {
        const s = __sky, out = {}, far = "home.strip.09", ids = () => s.atlas.model.places.map(q => q.id);
        F.click("#pause"); F.click("#bMap");
        out.far = ids().filter(id => /^home\.(island|islet)\.(0[7-9]|1[0-4])|^home\.easy\.14$/.test(id));
        F.click("#mapSheet .lhead");   // (folded on a screen this short)
        out.rows = document.querySelectorAll('#mapSheet .sgroup[aria-label="Big islands"] .srow').length;
        out.listed = !!document.querySelector(`#mapSheet [data-start="${far}"]`);
        F.click('#mapSheet [data-start^="epic.choir"]'); out.picked = s.atlas.sel; F.click('#mapSheet [data-act="unsel"]'); out.again = !!document.querySelector("#mapSheet .lhead");
        // a pad: down to a button, A presses it, B closes the map
        const pad = { connected: true, index: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }, real = navigator.getGamepads;
        navigator.getGamepads = () => [pad];
        const press = i => { pad.buttons[i] = { pressed: true, value: 1 }; F.frames(1); pad.buttons[i] = { pressed: false, value: 0 }; F.frames(1); };
        const seen = new Set();
        for (let i = 0; i < 30; i++) { press(13); seen.add(document.activeElement); }
        const all = [...document.querySelectorAll("#pMap button, #pMap summary")].filter(e => e.checkVisibility());
        out.missed = all.filter(e => !seen.has(e)).length; out.dbg = `${seen.size} of ${all.length}: ` + [...seen].map(e => e.id || e.tagName + "." + e.className).join(" ") + " / missed " + all.filter(e => !seen.has(e)).map(e => e.id || e.className).join(" ");
        press(1); out.closed = !s.atlas.open && s.state === "paused";
        press(13); out.focus = document.activeElement.closest(".panel")?.id;
        navigator.getGamepads = real;
        F.click("#bResume");
        return out;
    });
    check("the map lists the big islands, leaves out the far chain, and a gamepad gets round it", !chart.far.length && chart.rows === 11 && !chart.listed && /^epic\.choir/.test(chart.picked) && chart.again && !chart.missed && chart.closed && chart.focus === "pPause",
        `${chart.rows} big islands listed; off the chart still shown: ${chart.far.join() || "none"}; picked ${chart.picked}; ${chart.missed} buttons the d-pad missed; B closed it: ${chart.closed}; then focus in ${chart.focus}`);

    // the dinosaur island: from the list, a flight off its strip and a landing back on it
    const dino = await p.evaluate(() => {
        const s = __sky, out = {};
        F.click("#pause"); F.click("#bMenu"); F.plane("#pMenu", "runner");
        const value = F.pick("#pMenu"); F.click("#bPlay"); s.setWeather("calm"); s.setWind(0); F.frames(3);
        out.at = s.save.at; out.state = s.state; out.wheels = s.st.wheels;
        // a few live in view of the start, on dry level ground clear of the strip; the arrow leads to the other herds, and
        // once there it points to the next island again
        const I = s.epic.epicIsle("blank"), P = s.st.pos, q = s.st.q, h = s.meet.withHosts(I.D).haunts.hosts, tx = I.X + h.at[0] - P.x, tz = I.Z + h.at[1] - P.z, name = () => document.getElementById("tname").textContent;
        out.off = Math.hypot(tx, tz); out.facing = (-2 * (q.x * q.z + q.w * q.y) * tx - (1 - 2 * (q.x * q.x + q.y * q.y)) * tz) / out.off;
        out.wet = 0; for (let a = 0; a < 6.28; a += 0.4) if (I.C.water(h.at[0] + Math.cos(a) * h.r, h.at[1] + Math.sin(a) * h.r) !== null) out.wet++;
        // (clear of the strip too)
        const rw = s.islandOf(s.save.at).rw; out.side = Math.abs((I.X + h.at[0] - rw.x) * -rw.dz + (I.Z + h.at[1] - rw.z) * rw.dx);
        F.frames(12); out.led = name(); s.meet.meetAt({ x: I.X + 1420, z: I.Z - 190 }, null); F.frames(12); out.after = name();
        out.run = F.takeOff(); out.land = F.land(value).panel;
        F.click("#flyMenu"); return out;
    });
    check("the dinosaur island can be chosen in the menu and flown from", /^epic\.blank/.test(dino.at) && dino.state === "fly" && dino.wheels >= 2 && dino.run > 60 && dino.land === "pFly", `at ${dino.at} on ${dino.wheels} wheels, off in ${dino.run} m, landed again (${dino.land})`);
    check("a flight from the dinosaur island starts with dinosaurs in view", dino.facing > 0.75 && dino.off > 90 && dino.off < 300 && dino.wet === 0 && dino.side > 40 && dino.led === "Dinosaurs" && dino.after && dino.after !== "Dinosaurs", `${Math.round(dino.off)} m off, ${Math.round(Math.acos(dino.facing) * 57.3)}° from the nose, ${dino.wet} wet edges, ${Math.round(dino.side)} m beside the strip; led to ${dino.led}, then to ${dino.after}`);

    // a second strip on a big island is still found: a secret says its line, and nothing of a reward
    const secret = await p.evaluate(() => {
        const s = __sky, before = s.free.starts().map(([g]) => g).join(), isle = s.epic.epicIsle("veilcrown"), pl = isle.places.find(p => p.sub && !p.hidden), out = { before, name: pl.name };
        s.discovery.raise(s.save, pl.id, 2); out.after = s.free.starts().filter(([g]) => /Found/.test(g)).map(([, l]) => l.map(i => i.name).join()).join();
        const l = F.land(pl.rw.id); out.landed = l.state; out.note = document.getElementById("flyNote").textContent; out.visited = s.save.visited.includes(pl.rw.id);
        return out;
    });
    check("an island found becomes a place to start", !/Found/.test(secret.before) && secret.after === secret.name && secret.landed === "paused" && secret.visited, `before: ${secret.before}; found: ${secret.after}; landed there: "${secret.note}"`);

    // ---------- the words ----------
    // every screen, every message and every place's panel, read for anything the full game has and this one doesn't
    const words = await p.evaluate(async src => {
        const s = __sky, BAD = new RegExp(src, "i"), bad = [], seen = new Set();
        let read = 0;
        const look = (where, texts = F.text()) => { for (const t of texts) { read++; const m = BAD.exec(t); if (m && !seen.has(where + t)) { seen.add(where + t); bad.push(`${where}: "${t.slice(Math.max(0, m.index - 30), m.index + 40)}"`); } } };
        const strip = h => { const d = document.createElement("div"); d.innerHTML = h; return [d.textContent]; };
        const msg = document.getElementById("msg"), W = new MutationObserver(() => look("message", [msg.textContent])); W.observe(msg, { childList: true, subtree: true, characterData: true });
        const crashed = document.getElementById("pCrash");
        s.save.at = "home.strip.00"; s.free.flyNow(); F.frames(20); s.hud(0.2); look("flight");
        s.st.pos.y += 30; s.st.airT = 4; s.setWind(6, 1); F.frames(20); s.hud(0.2); look("in the air");
        F.click("#pause"); look("pause"); F.click("#bReset"); look("start afresh");
        F.click("#bChange"); look("change"); F.click("#flyBack");
        for (const d of document.querySelectorAll("details")) d.open = true;
        F.click("#bSet2"); for (const t of ["flying", "controls", "touch", "pad", "gfx"]) { s.settingsTab(t); look("settings " + t); } F.click("#sBack");
        F.click("#bMenu"); look("menu"); F.click("#bExport"); look("menu, exported");
        F.click("#bPlay"); F.land("home.strip.easy.00"); look("landed");
        s.clock = 23; F.click("#flyGo"); F.land("home.strip.03"); look("landed at night"); F.click("#flyMorning"); look("morning");
        // heavy and sideways landings, and one off the runway
        for (const [vy, vx] of [[-3.4, 0], [-0.8, 3.2]]) {
            s.save.plane = "bush"; s.save.at = "home.strip.00"; s.free.flyNow(); s.setWind(0); const st = s.st, f = s.islandOf("home.strip.00").rw;
            st.pos.y += 0.9; const v = 27, d = -Math.sign(st.pos.x * f.dx + st.pos.z * f.dz - f.x * f.dx - f.z * f.dz); st.vel.set(f.dx * d * v - f.dz * vx, vy, f.dz * d * v + f.dx * vx); st.airT = 5; st.wheels = 0;
            for (let i = 0; i < 90 && s.state === "fly"; i++) s.tick(1 / 60);
            look("hard landing"); await new Promise(ok => setTimeout(ok, 1500)); look("after it");
        }
        // the map with every layer on, every place's panel known and unknown, and the flights
        s.save.plane = "runner"; s.free.flyNow(); s.st.pos.y += 100; s.st.airT = 3; F.click("#pause"); F.click("#bMap"); F.click("#mapLayersBtn"); look("map");
        for (const t of s.save.tracks.slice(-3)) { s.map.track(t.no); look("flight log"); }
        const places = s.devmode.homePlaces(), keep = JSON.stringify([s.save.places, s.save.visited, s.save.finds, s.save.leads]);
        for (const lv of [0, 1, 2, 3]) for (const pl of places) {
            s.save.visited = lv === 3 && pl.rw ? [pl.rw.id] : []; s.save.places = lv ? { [pl.id]: lv } : {}; s.save.leads = lv || !pl.rw ? [] : [{ id: pl.id, from: "home.strip.00" }];
            s.save.finds = lv === 3 && pl.epic ? pl.epic.D.finds.map(f => s.finds.findId(pl.epic, f)) : [];
            look(`panel of ${pl.id} (${lv})`, strip(s.map.sheetHtml(pl.id)));
        }
        [s.save.places, s.save.visited, s.save.finds, s.save.leads] = JSON.parse(keep);
        // everything the hidden islands can say
        for (const e of s.epic.epicIsles) look(e.key, [...e.D.finds.flatMap(f => [f.name, f.hint || "", f.text || ""]), e.D.blurb || "", e.D.complete.text]);
        s.map.close();
        W.disconnect();
        return { bad, read };
    }, WORDS.source);
    // and the page's own text, shown or not
    const page = await p.evaluate(src => { const BAD = new RegExp(src, "i"), d = document.body.cloneNode(true); d.querySelectorAll(".full-only,script,#hangarCard,#hTop").forEach(e => e.remove()); return [...d.querySelectorAll("*")].flatMap(e => [...e.childNodes].filter(c => c.nodeType === 3).map(c => c.data)).filter(t => BAD.test(t)); }, WORDS.source);
    check("no word of money, freight or ownership anywhere in free flying", !words.bad.length && !page.length && words.read > 1000, words.bad.concat(page).slice(0, 12).join(" | ") || `${words.read} texts read: the menu, flight, pause, settings, landings, crashes, the map, every place's panel, the hidden things`);
    const stored = await p.evaluate(() => Object.keys(localStorage).filter(k => /slot/.test(k)));
    check("free flying on an empty slot leaves it empty", !stored.length, stored.join(", ") || "no full-game save written");
    await p.context().close();

    // ---------- an old save with progress ----------
    const store = { "skyrunner-v2": JSON.stringify({ version: 4, slot: 0 }), "skyrunner-v2-slot0": fixture };
    p = await open("", store);
    if (!p) return;
    const kept = await p.evaluate(() => {
        const s = __sky, out = { text: localStorage.getItem("skyrunner-v2-slot0") }, sv = s.save;
        out.start = { at: sv.at, plane: sv.plane, visited: sv.visited.length, up: Object.values(sv.up).some(v => v), job: sv.job, coins: sv.coins };
        F.plane("#pMenu", "twin"); F.click("#bPlay");
        F.takeOff(); const l = F.land("home.strip.easy.03"); out.landed = l.state;
        // a secret found and the island's bonus: only in free flying's own record
        const isle = s.epic.epicIsle("veilcrown"); s.finds.record(s.save, isle, isle.D.finds[0]); s.saves.persist(s.save);
        F.click("#flyMenu"); F.click("#bPlay"); F.click("#pause"); F.click("#bMenu");
        out.now = localStorage.getItem("skyrunner-v2-slot0"); out.bak = localStorage.getItem("skyrunner-v2-slot0.bak");
        // out as a file and in again: the full game comes along unchanged
        const file = s.saves.exportText(s.save), f = JSON.parse(file); out.file = { coins: f.save && f.save.coins, free: !!f.free && f.free.plane };
        const back = s.saves.importText(file); out.back = { plane: back.plane, finds: back.finds.length };
        return out;
    });
    check("an old save comes through free flights byte for byte", kept.text === fixture && kept.now === fixture && kept.bak === null && kept.landed === "paused",
        `${fixture.length} characters, ${JSON.parse(fixture).coins} coins, a delivery under way: ${kept.now === fixture ? "the same" : "CHANGED"} after a flight, a landing and a secret found`);
    check("free flying starts from what the old game had found, without its load or upgrades", kept.start.at === "home.strip.02" && kept.start.visited === 5 && !kept.start.up && !kept.start.job && kept.start.coins === 0, `at ${kept.start.at}, ${kept.start.visited} strips visited, stock aircraft, empty hold`);
    check("a file of free flying carries the full game too", kept.file.coins === 1375 && kept.file.free === "twin" && kept.back.plane === "twin" && kept.back.finds === 1, `the file has ${kept.file.coins} coins for the full game and free flying's ${kept.file.free}`);
    // the same browser asked for the full game: it is all there; and back again, free flying is where it was
    const url = p.url();
    await p.goto(url + "&mode=full"); await p.waitForFunction(() => window.__raf && window.__sky, null, { polling: 250, timeout: 240000 });
    await p.evaluate(drawWhenFree);
    const full = await p.evaluate(async () => { const s = __sky, v = s.save; await s.ready; return { free: s.FREE, coins: v.coins, engine: v.up.engine, job: v.job, plane: v.plane, owned: v.owned.length, visited: v.visited.length, finds: v.finds.length, trips: v.trips, hub: getComputedStyle(document.getElementById("bHub")).display !== "none", slots: ["bSlot0", "bExport", "bImport"].every(id => document.getElementById(id).getClientRects().length), free1: [...document.querySelectorAll(".free-only,.saved")].filter(e => e.getClientRects().length).length }; });
    await p.goto(url); await p.waitForFunction(() => window.__raf && window.__sky, null, { polling: 250, timeout: 240000 });
    await p.evaluate(drawWhenFree);
    const again = await p.evaluate(() => { const v = __sky.save; return { plane: v.plane, at: v.at, finds: v.finds.length, coins: v.coins }; });
    check("switched to the full game, everything is still there", !full.free && full.coins === 1375 && full.engine === 2 && full.job && full.job.crates === 3 && full.plane === "runner" && full.owned === 1 && full.visited === 5 && full.finds === 0 && full.trips === 19 && full.slots && full.free1 === 0,
        `${full.coins} coins, engine ${full.engine}, ${full.job && full.job.crates} crates for ${full.job && full.job.to}, ${full.trips} deliveries; its save slots in the menu: ${full.slots}, parts of free flying showing: ${full.free1}`);
    check("and free flying goes on where it was", again.plane === "twin" && again.at === "home.strip.easy.03" && again.finds === 1 && again.coins === 0, `the ${again.plane} at ${again.at}, ${again.finds} secret`);
    // another slot and back, then everything found here forgotten: the full game's save still as it was
    await p.evaluate(helpers);
    const slots = await p.evaluate(async () => {
        const s = __sky, out = {};
        await s.ready; for (const d of document.querySelectorAll("details")) d.open = true;
        F.click("#bSlot1"); out.two = { at: s.save.at, finds: s.save.finds.length, plane: s.save.plane };
        F.click("#bSlot0"); out.one = { at: s.save.at, finds: s.save.finds.length, plane: s.save.plane };
        F.click("#bPlay"); F.click("#pause"); F.click("#bReset"); F.click("#bReset");
        out.fresh = { at: s.save.at, finds: s.save.finds.length, visited: s.save.visited.length, state: s.state, starts: s.free.starts().find(([g]) => g === "Islands")[1].length };
        out.slot = localStorage.getItem("skyrunner-v2-slot0");
        return out;
    });
    check("slots and starting afresh leave the full game alone", slots.two.finds === 0 && slots.two.at === "home.strip.00" && slots.one.finds === 1 && slots.one.plane === "twin" && slots.fresh.finds === 0 && slots.fresh.visited === 1 && slots.fresh.state === "fly" && slots.fresh.starts === 7 && slots.slot === fixture,
        `slot 2 new, slot 1 as left; afresh: at ${slots.fresh.at}, ${slots.fresh.finds} secrets, ${slots.fresh.starts} islands to start from; the full game's save ${slots.slot === fixture ? "the same" : "CHANGED"}`);
    await p.context().close();
    check("no page errors in free flying", !errs.length, errs.join(" | ") || "none");
}
module.exports = { freeTest, WORDS };

if (require.main === module) (async () => {
    const http = require("http"), ROOT = path.join(__dirname, "..");
    const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png" };
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    await new Promise(ok => srv.listen(0, ok));
    const { browser } = await require("./browser.js").gpuBrowser();
    const res = [], check = (n, ok, d) => { res.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${n}: ${d}`); };
    const openGame = async (p, u) => { await p.route(/^https:\/\/fonts\./, r => r.abort()); await p.goto(u, { waitUntil: "commit" }); return p.waitForFunction(() => window.__raf && window.__sky, null, { timeout: 240000, polling: 250 }).then(() => "", e => e.message); };
    try { await freeTest(browser, `http://localhost:${srv.address().port}/index.html`, check, openGame); } catch (e) { check("the tests ran", false, e.stack); }
    await browser.close(); srv.close();
    const bad = res.filter(r => !r).length; console.log(bad ? `${bad} of ${res.length} failed` : `all ${res.length} passed`); process.exit(bad ? 1 : 0);
})();
