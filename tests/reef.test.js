// A reef's animals (src/life/reef.js, src/data/reeflife.js): the promise made to a player, kept in Node with no page.
//   node tests/reef.test.js      by itself, in half a minute; tests/flight.test.js runs it too
const path = require("path");
const url = require("url");

const ROOT = path.join(__dirname, "..");
const DT = 1 / 20;

async function reefTest(check) {
    const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
    const { makeReef } = await mod("src/life/reef.js"), E = await mod("src/world/epic.js"), { REEFS } = await mod("src/data/reeflife.js");
    const I = E.epicIsle("stillwater"), ground = (x, z) => I.C.ground(x, z), make = low => makeReef("stillwater", I.D.seed, ground, { low });
    const strip = I.places.find(p => p.rw).rw, sx = strip.x - I.X, sz = strip.z - I.Z;

    // the same flight finds the same reef
    {
        const A = make(false), B = make(false), craft = i => ({ x: 1900 + i * 0.3, y: 30, z: 1400 });
        for (let i = 0; i < 20 * 40; i++) { A.step(DT, craft(i)); B.step(DT, craft(i)); }
        const sum = R => R.animals.reduce((s, a) => s + a.x + a.y + a.z + a.hd, 0);
        check("the reef's animals go the same way in every game", A.animals.length === B.animals.length && sum(A) === sum(B), `${A.animals.length} animals after 40 s`);
    }
    // nobody swims through sand, coral or rock, nothing stands still, and Low has fewer of each but every kind
    {
        const R = make(false), L = make(true), bad = {}, ran = {}, start = R.animals.map(a => [a.x, a.z]);
        for (let i = 0; i < 20 * 240; i++) {
            const c = { x: 1994 + Math.sin(i / 300) * 250, y: 12 + 10 * Math.sin(i / 170), z: 1543 + Math.cos(i / 300) * 250 };
            R.step(DT, c); for (const e of R.events) ran[e.who + " " + e.kind] = (ran[e.who + " " + e.kind] || 0) + 1;
            if (i % 40) continue;
            for (const a of R.animals) if (!(Number.isFinite(a.x + a.y + a.z + a.hd) && (a.kind === "booby" || a.y > ground(a.x, a.z) - 0.35))) bad[a.kind] = (bad[a.kind] || 0) + 1;
        }
        const moved = R.animals.filter((a, i) => Math.hypot(a.x - start[i][0], a.z - start[i][1]) > 1).length;
        check("the reef's animals keep off the ground and move", !Object.keys(bad).length && moved > R.animals.length * 0.9, `${moved} of ${R.animals.length} moved; through the ground: ${JSON.stringify(bad)}`);
        check("mantas and rays leap, birds dive, turtles breathe", ran["manta slap"] > 2 && ran["ray slap"] > 2 && ran["booby plunge"] > 20 && ran["turtle ring"] > 20, JSON.stringify(ran));
        const kinds = Object.keys(R.kinds), fewer = kinds.every(k => (L.kinds[k] || []).length > 0 && L.kinds[k].length <= R.kinds[k].length);
        check("Low has fewer animals, and every kind", fewer && L.animals.length < R.animals.length * 0.65, `${L.animals.length} of ${R.animals.length}: ${kinds.map(k => `${k} ${(L.kinds[k] || []).length}/${R.kinds[k].length}`).join(", ")}`);
    }
    // the promise: something alive within a minute without knowing where to look, three kinds within five
    for (const low of [false, true]) {
        const fly = (R, secs, at) => {
            const first = new Map();
            for (let i = 0; i < 20 * secs; i++) { const t = i * DT, p = at(t); R.step(DT, p, p); if (i % 10 === 0) for (const k of R.met(p)) if (!first.has(k)) first.set(k, t); }
            return first;
        };
        const got = [], late = [];
        // off the strip either way: straight ahead for half a minute, then a sightseeing lap round the lagoon, 1.6 km out
        for (const way of [1, -1]) {
            let px = sx - strip.dx * way * 250, pz = sz - strip.dz * way * 250, hd = Math.atan2(strip.dz * way, strip.dx * way), last = 0;
            const f = fly(make(low), 300, t => {
                const dt = t - last; last = t;
                if (t > 30) {
                    // along the circle, coming round on to it
                    const a = Math.atan2(pz, px), d = Math.hypot(px, pz), want = a - Math.PI / 2 + Math.max(-1.2, Math.min(1.2, (1600 - d) / 500));
                    let turn = want - hd; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); hd += Math.max(-0.2 * dt, Math.min(0.2 * dt, turn));
                }
                px += Math.cos(hd) * 33 * dt; pz += Math.sin(hd) * 33 * dt;
                return { x: px, y: Math.min(60, 2 + t * 3), z: pz };
            });
            got.push(`take-off ${way > 0 ? "one way" : "the other"}: ${[...f].map(([k, t]) => `${k} ${t.toFixed(0)} s`).join(", ")}`);
            if (!([...f.values()].some(t => t < 60) && f.size >= 3)) late.push(got[got.length - 1]);
        }
        // past at 60 m, from a dozen sides, over a part of the island a pilot would cross
        let least = 99;
        for (let k = 0; k < 12; k++) {
            const a = k * 0.5236 + 0.1, off = (k % 3 - 1) * 900, ux = Math.cos(a), uz = Math.sin(a);
            const f = fly(make(low), 220, t => { const s = -3900 + t * 36; return { x: ux * s - uz * off, y: 60, z: uz * s + ux * off }; });
            least = Math.min(least, f.size); if (f.size < 3) late.push(`past from ${(a * 57.3).toFixed(0)}°, ${off} m off the middle: ${[...f.keys()].join(", ")}`);
        }
        check(`Stillwater keeps its promise${low ? " on Low" : ""}: from the strip something within a minute, and three kinds in five, past at 60 m too`, !late.length, late.length ? late.join("; ") : `${got.join("; ")}; past: ${least} kinds or more`);
    }
    // a low pass scatters nothing out of the lagoon
    {
        const R = make(false), near = () => R.kinds.manta.filter(a => Math.hypot(a.x - 1994, a.z - 1543) < 350).length, before = near();
        for (let i = 0; i < 20 * 20; i++) R.step(DT, { x: 1994 + (i % 200) - 100, y: 4, z: 1543 });
        check("a low pass moves the mantas over but does not send them away", before > 10 && near() > before * 0.8, `${before} by the strip before, ${near()} after`);
    }
    // the hammerheads: a great school near the strip, all going one way round, deep enough to clear the sand
    {
        const R = make(false), H = R.kinds.hammerhead; for (let i = 0; i < 20 * 90; i++) R.step(DT, null);
        const c = R.groups.find(g => g.kind === "hammerhead"), round = H.filter(a => Math.sign(Math.sin(a.hd - Math.atan2(a.x - c.ring.x, a.z - c.ring.z))) === Math.sign(Math.sin(H[0].hd - Math.atan2(H[0].x - c.ring.x, H[0].z - c.ring.z)))).length;
        const under = H.filter(a => a.y < -0.3 && a.y > ground(a.x, a.z) + 0.3).length, near = H.filter(a => Math.hypot(a.x - c.ring.x, a.z - c.ring.z) < 140).length;
        check("the hammerheads mill round one way, off the sand", H.length >= 40 && round >= H.length * 0.95 && under >= H.length * 0.9 && near === H.length, `${H.length} of them: ${round} the same way, ${under} between sand and air`);
    }
    // the two new things to find, and the bonus paid once
    {
        const S = await mod("src/save.js"), FI = await mod("src/finds.js");
        const old = ["eye", "closed", "needle", "wreck", "low", "tracks"].map(k => `epic.stillwater.find.${k}`);
        const all = S.migrate({ version: 14, coins: 0, finds: [...old] }), some = S.migrate({ version: 14, coins: 0, finds: old.slice(1) }), before = String(some.paid);
        const by = k => I.D.finds.find(f => f.id === k), take = (s, ids) => ids.reduce((n, k) => { const r = FI.record(s, I, by(k)); return n + (r ? r.coins : 0); }, 0);
        const bonus = I.D.complete.coins, a = take(all, ["schooner", "spots"]), b = take(some, ["eye", "schooner", "spots"]);
        check("a game with Stillwater's six finds (save 14) finds the two new ones without the bonus twice", all.version === S.VERSION && String(all.paid) === "stillwater" && before === "" && Array.isArray(all.met)
            && a === by("schooner").coins + by("spots").coins && b === by("eye").coins + by("schooner").coins + by("spots").coins + bonus && String(some.paid) === "stillwater" && !!REEFS.stillwater.whaleshark, `six already: ${a} coins; five: ${b} with the ${bonus}`);
        const R = make(false); let seen = false;
        for (let i = 0; i < 20 * 120 && !seen; i++) { R.step(DT, { x: 420, y: 80, z: -260 }); seen = R.met({ x: 420, y: 80, z: -260 }).has("whaleshark"); }
        check("the whale shark comes up for whoever waits over the Round Dark", seen, "within two minutes");
    }
}

module.exports = { reefTest };
if (require.main === module) {
    let failed = 0;
    reefTest((name, ok, info) => { console.log(`${ok ? "ok  " : "FAIL"} ${name} (${info})`); if (!ok) failed++; }).then(() => process.exit(failed ? 1 : 0));
}
