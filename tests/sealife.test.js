// The dolphins and the whales (src/life/pods.js, src/life/seahomes.js), hours of them in Node: none of it needs a page.
//   node tests/sealife.test.js      by itself, in seconds; tests/flight.test.js runs it too
const fs = require("fs");
const path = require("path");
const url = require("url");

const ROOT = path.join(__dirname, ".."), DT = 1 / 20, EAST = Math.PI / 2;

async function seaLifeTest(check) {
    const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href), { makePods } = await mod("src/life/pods.js"), H = await mod("src/life/seahomes.js"), P = await mod("src/world/planet.js"), { surfaceAt } = await mod("src/world/height.js"), { SEA_LIFE } = await mod("src/data/creatures.js");
    const art = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/creatures/creatures.json"), "utf8")), F = P.homeFrame, O = { x: 0, z: 0 };
    const craft = (x, y, z, vx, vy, vz, afloat, hd) => ({ x, y, z, vx, vy, vz, speed: Math.hypot(vx, vy, vz), afloat, hd });
    // the open sea, 90 m deep, with one group in it and what floats there
    const open = (home, boats = []) => { const S = { t: 0 }; S.W = makePods(art, { ground: () => -90, wave: (x, z) => 0.5 * Math.sin(x * 0.05 + S.t * 0.9) + 0.2 * Math.sin(z * 0.11 - S.t * 1.3), lane: () => false, homes: () => [home], boats: () => boats }, {}); return S; };
    const real = () => { const S = { t: 0 }; S.ground = (x, z) => surfaceAt(F.toUnit(x, z)); S.W = makePods(art, { ground: S.ground, wave: (x, z) => 0.3 * Math.sin(x * 0.05 + S.t), lane: () => false, homes: (x, z) => H.homesNear(F, x, z, 5600), boats: () => [] }, {}); return S; };

    // where they live: the same whoever asks and from wherever; in water that fits them, off the land and the landing water
    {
        const row = h => `${h.id} ${Math.round(h.x)} ${Math.round(h.z)} ${h.n} ${h.calf} ${h.seed}`, bad = []; let n = 0; const kinds = {};
        for (const [x, z] of [[0, 0], [25700, 8300], [47800, -10200], [-30000, 41000]]) {
            const A = H.homesNear(F, x, z, 9000), B = H.homesNear(F, x + 1500, z - 900, 12000); for (const h of A) { n++; kinds[h.species] = (kinds[h.species] || 0) + 1; if (!B.some(q => row(q) === row(h))) bad.push(`${h.id} differs from elsewhere`); const d = -surfaceAt(h.p); if (d < SEA_LIFE.kinds[h.species].floor + 2) bad.push(`${h.id} in ${d.toFixed(0)} m`); if (H.offLand(h.x, h.z) < 250) bad.push(h.id + " by the land"); }
        }
        check("the sea's animals live in the same places for everyone, in water deep enough and off the land", !bad.length && kinds.dolphin > 5 && kinds.humpback > 5, `${n} homes: ${JSON.stringify(kinds)}${bad.length ? "; " + bad.slice(0, 5).join(", ") : ""}`);
    }
    // whoever flies out from Home Key meets dolphins; over whales' water five minutes show a whale; nobody strands
    {
        const late = [], dry = [], said = []; let worst = 0;
        for (let b = 0; b < 360; b += 45) {
            const S = real(), a = b * Math.PI / 180; let when = -1;
            for (let i = 0; i < 20 * 150 && when < 0; i++) { S.t = i * DT; const d = S.t * 42, x = Math.sin(a) * d, z = -Math.cos(a) * d; S.W.step(DT, craft(x, 60, z, Math.sin(a) * 42, 0, -Math.cos(a) * 42, false, Math.PI - a), { x, z }); if (S.W.agents.some(q => !q.gone && !q.k.whale && Math.hypot(q.x - x, q.z - z) < 400 && S.W.parts(q) & 1)) when = S.t; }
            if (when < 0) late.push(b); else worst = Math.max(worst, when);
        }
        for (const h of SEA_LIFE.always) {
            const S = real(), whale = h.species !== "dolphin"; let seen = -1, over = 1e9;
            for (let i = 0; i < 20 * 300; i++) { S.t = i * DT; const a = S.t / 300 * Math.PI * 4, x = h.at[0] + Math.sin(a) * 700, z = h.at[1] + Math.cos(a) * 700; S.W.step(DT, whale ? craft(x, 150, z, Math.cos(a) * 29, 0, -Math.sin(a) * 29, false, a + EAST) : null, { x, z }); if (i % 4) continue; for (const q of S.W.agents) { if (q.gone) continue; const g = S.ground(q.x, q.z); over = Math.min(over, q.y - g, -g - 2); if (seen < 0 && q.k.whale && S.W.up(q) && Math.hypot(q.x - x, q.z - z) < 1500) seen = S.t; } }
            if (over <= 0) dry.push(h.id); if (whale) { said.push(`${h.id} ${seen.toFixed(0)} s`); if (seen < 0) late.push(h.id); }
        }
        check("whoever flies out from Home Key meets dolphins, five minutes over whales' water show a whale, and none strands", !late.length && !dry.length, `dolphins after ${worst.toFixed(0)} s at most, eight ways out; ${said.join(", ")}${late.length ? "; not met: " + late.join(", ") : ""}${dry.length ? "; stranded: " + dry.join(", ") : ""}`);
    }
    // no part of a whale is up within 30 m of an aircraft on the water or a boat, however it comes to be there
    {
        let least = 1e9, up = 0; const bad = [];
        for (const species of ["humpback", "bluewhale"]) for (let seed = 1; seed <= 4; seed++) for (const way of ["still", "taxi", "alight", "boat"]) {
            const S = open({ id: "w", species, x: 0, z: 0, n: 2, calf: true, seed: seed * 31 }, way === "boat" ? [{ x: 90, z: 40, hd: 1, half: 14, wide: 1.9 }] : []), W = S.W; W.step(DT, null, O); const g = W.groups[0]; let aimed = false, px = 0, pz = 0, hd = 0, u = 0, near = 1e9;
            for (let i = 0; i < 20 * 420; i++) {
                S.t = i * DT; let C = null; if (way !== "boat" && !aimed && g.state === "up" && g.all[0].deep < 0.5) { aimed = true; const a = g.all[0], from = way === "still" ? 60 : way === "taxi" ? 150 : 400; hd = 0.7 * seed; px = a.x - Math.sin(hd) * from; pz = a.z - Math.cos(hd) * from; }
                if (aimed) { const v = way === "still" ? 0 : way === "taxi" ? 8 : Math.max(0, 24 - Math.max(0, u - 8) * 1.5); u += DT; px += Math.sin(hd) * v * DT; pz += Math.cos(hd) * v * DT; const y = way === "alight" ? Math.max(0.6, 14 - u * 1.8) : 0.6; C = craft(px, y, pz, Math.sin(hd) * v, y > 0.6 ? -1.8 : 0, Math.cos(hd) * v, y <= 0.6, hd); }
                W.step(DT, C, O); if (aimed && u < (way === "still" ? 12 : 0)) continue; if (way === "boat" || C && C.afloat) for (const a of g.all) if (W.up(a)) { up++; near = Math.min(near, W.clearance(a)); }
            }
            least = Math.min(least, near); if (near < SEA_LIFE.clear.boat) bad.push(`${species} ${seed} ${way} ${near.toFixed(1)} m`);
        }
        check("no part of a whale is up within 30 m of an aircraft on the water or a boat", !bad.length && up > 1000, `the nearest ${least.toFixed(1)} m, in 32 meetings${bad.length ? "; " + bad.slice(0, 5).join(", ") : ""}`);
    }
    // dolphins come to what floats, keep off the hull, leap well off, and leave the way of one that takes off; they do not swim through each other or shake
    {
        let least = 1e9, leap = 1e9, way0 = 1e9, slow = 0, most = 0, steps = 0, shakes = 0; const bad = [];
        for (const way of ["still", "taxi", "boat", "takeoff"]) for (let seed = 1; seed <= 4; seed++) {
            const S = open({ id: "d", species: "dolphin", x: 120, z: 60, n: 9, calf: true, seed: seed * 17 }, way === "boat" ? [{ x: 0, z: 0, hd: 0.5, half: 5.5, wide: 0.4 }] : []), W = S.W, was = new Map(); let px = 0, v = 0, met = -1, by = 0, through = 0;
            for (let i = 0; i < 20 * 240; i++) {
                S.t = i * DT; if (way === "taxi") v = 5; if (way === "takeoff" && S.t > 60) v = Math.min(30, v + 1.5 * DT); px += v * DT; if (px > 1200) break; W.step(DT, way === "boat" ? null : craft(px, 0.6, 0, v, 0, 0, true, EAST), O); if (!W.groups.length) continue; const A = W.groups[0].all; let close = 0;
                for (const a of A) {
                    const d = W.clearance(a), body = d + a.k.ways.reach * a.size; least = Math.min(least, body); if (d < 12) close++; if (/^leap/.test(a.shot || "") && W.up(a)) leap = Math.min(leap, body); if (v > 14 && a.x > px && a.x - px < 4 * v && W.up(a)) way0 = Math.min(way0, Math.abs(a.z)); steps++;
                    const q = was.get(a), turn = q ? Math.atan2(Math.sin(a.hd - q.hd), Math.cos(a.hd - q.hd)) : 0; if (q && turn * q.turn < 0 && Math.min(Math.abs(turn), Math.abs(q.turn)) > 0.02) shakes++; was.set(a, { hd: a.hd, turn });
                    for (const o of A) { if (o === a) break; const c = Math.cos(a.hd), s = Math.sin(a.hd), dx = a.x - o.x, dz = a.z - o.z, on = Math.max(0, Math.abs(dx * s + dz * c) - 1.9); if (Math.hypot(dx * c - dz * s, on, a.y - o.y) < 0.35) through += DT; }
                }
                if (close >= 3 && met < 0) met = S.t; if (close) by += DT;
            }
            most = Math.max(most, through); if (way !== "takeoff") { slow = Math.max(slow, met < 0 ? 999 : met); if (met < 0 || met > 150 || by < 40) bad.push(`${way} ${seed}: hardly came`); }
        }
        check("dolphins come to what floats, never touch it, leap well off and clear the way of a take-off", !bad.length && least > 0.9 && leap >= SEA_LIFE.clear.leap && way0 > 8, `three beside it after ${slow.toFixed(0)} s at most; the nearest ${least.toFixed(1)} m, leaps ${leap > 1e8 ? "none" : leap.toFixed(1) + " m"} off${way0 < 1e8 ? `, ${way0.toFixed(0)} m from a take-off's line` : ""}${bad.length ? "; " + bad.slice(0, 5).join(", ") : ""}`);
        check("dolphins keep apart from each other and swim without shaking", most < 6 && shakes < steps / 1000, `two in one place for ${most.toFixed(1)} s at most in any of 16 meetings of up to 240 s; ${shakes} shakes in ${steps} steps`);
    }
    // by a flying boat at rest they breathe where its pilot sees them: ahead or to the side, not behind the seat
    {
        let all = 0, seen = 0, by = 0, hull = 1e9, looks = 0, closest = 1e9, far = 0;
        for (let seed = 1; seed <= 6; seed++) {
            const S = open({ id: "d", species: "dolphin", x: 120, z: 60, n: 9, calf: true, seed: seed * 17 }), W = S.W, was = new Map(), hd = seed, saw = new Map();
            for (let i = 0; i < 20 * 240; i++) {
                S.t = i * DT; W.step(DT, craft(0, 0.6, 0, 0, 0, 0, true, hd), O); if (!W.groups.length) continue; let near = 0;
                for (const a of W.groups[0].all) { const d = Math.hypot(a.x, a.z), up = a.shot === "surface"; if (d < 25) near++; hull = Math.min(hull, W.clearance(a) + a.k.ways.reach * a.size); if (up && !was.get(a) && d < 25) { all++; if (a.x * Math.sin(hd) + a.z * Math.cos(hd) > 0) seen++; } was.set(a, up);
                    // (a head up to look at the pilot, its eye 0.3 m out of the water: how far off, ahead and to the left)
                    const look = a.peek === 1 && a.y - 0.86 * a.size * Math.sin(a.pitch) - a.sea > 0.3; if (look && !saw.get(a)) { const f = a.x * Math.sin(hd) + a.z * Math.cos(hd), l = a.x * Math.cos(hd) - a.z * Math.sin(hd); if (f > 0 && l > 2) { looks++; closest = Math.min(closest, d); far = Math.max(far, d); } } saw.set(a, look); }
                if (near >= 3) by += DT;
            }
        }
        check("dolphins by a flying boat at rest breathe where its pilot sees them", seen / all > 0.7 && seen / by * 60 > 8 && hull > 0.9 && looks / by * 60 > 1.5 && closest > 4 && far < 8.5, `${seen} of ${all} breaths within 25 m ahead of the seat, ${(seen / by * 60).toFixed(1)} a minute; one looks at him ${(looks / by * 60).toFixed(1)} times a minute, ${closest.toFixed(1)} to ${far.toFixed(1)} m off; the nearest ${hull.toFixed(1)} m`);
    }
}
module.exports = { seaLifeTest };

if (require.main === module) (async () => { let failed = 0; await seaLifeTest((name, ok, detail) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}: ${detail}`); if (!ok) failed++; }); process.exit(failed ? 1 : 0); })();
