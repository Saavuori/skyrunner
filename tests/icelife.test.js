// Winterhark's penguins and orcas (src/life/colony.js, src/life/pods.js; src/data/icelife.js), all in Node: none of it needs a page.
//   node tests/icelife.test.js      by itself, in seconds; tests/flight.test.js runs it too
const fs = require("fs"), path = require("path"), url = require("url"), ROOT = path.join(__dirname, "..");
const load = f => import(url.pathToFileURL(path.join(ROOT, "src", f)).href);

async function iceLifeTest(check) {
    const { makeColony } = await load("life/colony.js"), { makePods } = await load("life/pods.js"), H = await load("life/seahomes.js"), Pl = await load("world/planet.js"), E = await load("world/epic.js");
    const { COLONIES } = await load("data/icelife.js"), { SEA_LIFE } = await load("data/creatures.js");
    const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/manifest.json"), "utf8"));
    const isle = E.epicIsle("winterhark"), C = isle.C, spec = COLONIES.winterhark;
    const make = tier => makeColony(art, { ground: C.ground, sea: () => 0 }, spec, { tier });
    // every animal promised has its art, its files and its place
    {
        const want = ["penguin", "penguinchick", "orca", "orcacow"], ids = new Set(manifest.assets.map(a => a.id)), lost = want.filter(id => !art.creatures.some(c => c.id === id) || [".herd", ".bones", ""].some(e => !ids.has("creature." + id + e)));
        const W = make("high"), n = id => W.agents.filter(a => a.id === id).length, low = make("balanced").agents.length;
        check("Winterhark's penguins stand in their hundreds, fewer on Low", !lost.length && n("penguin") + n("penguinchick") >= 500 && n("penguin") + n("penguinchick") <= 800 && n("penguinchick") >= 40 && low >= 150 && low < 320 && W.groups.length === spec.groups.length, `${n("penguin")} and ${n("penguinchick")} chicks in ${W.groups.length} crowds, ${low} on Low${lost.length ? "; no files: " + lost.join(", ") : ""}`);
    }
    // calm, then an aircraft taking off past them, then quiet
    {
        const W = make("high"), K = spec.keep, adults = W.agents.filter(a => a.id === "penguin" && a.mode !== "line");
        const near = () => W.agents.filter(a => a.mode !== "line" && Math.abs(a.x - K.a[0]) < K.off - 3 && a.z > K.b[1] && a.z < K.a[1]).length;
        let onStrip = 0, wet = 0, chicks = 0;
        for (let i = 0; i < 20 * 20; i++) W.step(0.05, null);
        onStrip = near(); const calm = adults.filter(a => a.mode === "sea").length, lines = W.agents.filter(a => a.mode === "line").length;
        for (let i = 0; i < 20 * 25; i++) {
            const u = i / 20; W.step(0.05, u < 9 ? { x: -160, y: 6 + u * 6, z: 1850 - u * 45, vx: 0, vz: -45, speed: 45 } : null);
            if (i % 20 === 0) { onStrip += near(); wet = Math.max(wet, adults.filter(a => a.mode === "sea" || a.mode === "leap").length); chicks += W.agents.filter(a => a.id === "penguinchick" && (a.mode === "sea" || a.mode === "leap")).length; }
        }
        for (let i = 0; i < 20 * 200; i++) W.step(0.05, null);
        const back = adults.filter(a => a.mode === "stand" || a.mode === "file").length;
        check("an aircraft past the colony sends hundreds into the sea, and every one comes back", !onStrip && calm === 0 && lines >= 50 && wet > 250 && !chicks && back === adults.length && !!W.lure, `${wet} of ${adults.length} in the water at once, ${lines} porpoising, ${back} home again${onStrip ? "; on the strip " + onStrip : ""}${chicks ? "; chicks in the sea" : ""}`);
    }
    // the orcas: a pod of its own by the island, up as they are first met, in deep water, leaping while somebody watches
    {
        const F = Pl.homeFrame, ox = isle.X - 150, oz = isle.Z + 600;
        const W = makePods(art, { ground: (x, z) => C.ground(x - isle.X, z - isle.Z), wave: () => 0, lane: () => false, homes: (x, z) => H.homesNear(F, x, z, 5600).filter(h => h.species === "orca"), boats: () => [] }, { max: SEA_LIFE.tiers.high });
        const P = { x: ox, y: 80, z: oz, vx: 0, vy: 0, vz: -30, speed: 30, afloat: false, hd: Math.PI };
        W.step(0.05, P, P); const g = W.groups.find(q => q.species === "orca");
        if (!g) return check("the orcas patrol the fjord and leap for whoever flies by", false, "no pod");
        const first = g.all.filter(a => a.deep < 1).length; let leaps = 0, dry = 0, gap = 0, last = 0;
        for (let i = 0; i < 20 * 240; i++) {
            for (const e of W.step(0.05, P, P)) if (e.kind === "land") { leaps++; gap = Math.max(gap, i / 20 - last); last = i / 20; }
            if (i % 20 === 0) for (const a of g.all) if (C.ground(a.x - isle.X, a.z - isle.Z) > -4) dry++;
        }
        check("the orcas patrol the fjord and leap for whoever flies by", g.all.length >= 7 && g.all.filter(a => a.id === "orca").length === 1 && first === g.all.length && leaps >= 5 && gap < 60 && !dry, `${g.all.length} of them, ${leaps} leaps in four minutes, the longest wait ${gap.toFixed(0)} s${dry ? "; in the shallows " + dry : ""}`);
    }
}
module.exports = { iceLifeTest };

if (require.main === module) (async () => { let failed = 0; await iceLifeTest((name, ok, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${detail}`); if (!ok) failed++; }); process.exit(failed ? 1 : 0); })();
