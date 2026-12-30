// Home Key's harbour and bay (src/data/homekey.js): everything that stands there stays under the approaches and off the
// strip, on land or over water as it says.
//   node tests/homekey.test.js
const path = require("path");
const { pathToFileURL } = require("url");
(async () => {
    const load = f => import(pathToFileURL(path.join(__dirname, "..", "src", f)).href);
    const D = await load("data/homekey.js"), I = await load("world/islands.js"), S = await load("world/scatter.js");
    const is = I.island(D.ISLAND), H = (x, z) => I.landH(is, x, z), TALL = { house_stilt: 7, house_tin_cottage: 6, house_tin_cottage_b: 6, house_concrete_a: 6, shop: 6, chapel: 12, jetty: 2.5, canoe_outrigger: 1, net_rack: 2.2, drums_cluster: 1.2, lighthouse: 20, fishing_boat: 7.5, sailing_yacht: 17 };
    let bad = 0;
    const check = (name, list, detail) => { console.log(`${list.length ? "FAIL" : "ok  "} ${name}${list.length ? `: ${list.join("; ")}` : detail ? ` (${detail})` : ""}`); bad += list.length ? 1 : 0; };
    const things = [...D.HOUSES, ...D.PIERS, ...D.SHORE_THINGS, ...D.MOORED];
    check("Home Key's buildings, piers and boats stay under the approaches", things.filter(([m, x, z]) => S.inApproach(is, x, z, Math.max(0, H(x, z)) + (TALL[m] || 30))).map(([m, x, z]) => `${m} at ${x},${z}`), `${things.length} of them`);
    check("none of them stands on the strip", things.filter(([, x, z]) => S.stripDist(is.rw, x, z) < 30).map(([m, x, z]) => `${m} at ${x},${z}`));
    check("its boats lie in water deep enough for them", D.MOORED.filter(([, x, z]) => H(x, z) > -1.2).map(([m, x, z]) => `${m} at ${x},${z}: ${H(x, z).toFixed(1)} m`));
    const off = x => { let z = -340; while (z > -520 && H(x, z) > -0.3) z -= 2; return z - D.ROW.out; };
    check("the row of bungalows stands over water and under the approach", D.ROW.x.filter(x => H(x, off(x)) > -0.3 || S.inApproach(is, x, off(x), 7 * D.ROW.size)).map(x => `x ${x}: z ${off(x)}`));
    const strip = (a, c) => [is.rw.x + is.rw.dx * a + is.rw.dz * c, is.rw.z + is.rw.dz * a - is.rw.dx * c], A = D.APRON;
    check("nothing by the start stands within 16 m of the strip's middle line", [A.terminal, A.flag, A.shed, ...A.drums, ...A.parked, ...A.borders].filter(p => Math.abs(p[1]) < 16).map(String));
    check("the start's edges are flat, dry ground", [A.terminal, A.shed, ...A.parked, ...A.borders.map(b => [b[0], b[1]])].filter(([a, c]) => { const [x, z] = strip(a, c); return Math.abs(H(x, z) - is.rw.elev) > 0.6; }).map(p => `${p}: ${H(...strip(p[0], p[1])).toFixed(1)}`));
    // what is planted by hand and can be flown into (a palm, a tree; shrubs are soft): a beginner who runs off the strip,
    // or lands wide of it, in the widest aircraft there is, does not meet it
    const P = await load("world/homeplan.js"), Hit = await load("flight/hit.js"), { UPGRADES } = await load("data/upgrades.js"), { CRAFT } = await load("data/solids.js");
    // (the longest wing: every aircraft with its wing upgrade bought to the top)
    const long = UPGRADES.find(u => u.id === "wing"), span = 1 + long.scale.span * long.cost.length;
    const wide = Math.max(...Object.keys(CRAFT).map(id => Math.max(...Hit.craftShape(id, span).parts.map(p => Math.max(Math.abs(p[0]), Math.abs(p[3])) + p[6]))));
    const clear = is.rw.hw + 15 + wide;
    for (const low of [false, true]) {
        const L = P.homePlants(is, low), near = [], appr = [];
        let solid = 0;
        L.x.forEach((x, i) => {
            const k = Hit.plantShape(S.PLANT_NAMES[L.kind[i]]);
            if (!k) return;
            solid++;
            const [a, c] = I.rwLocal(is.rw, x, L.z[i]), reach = k.reach * L.s[i], at = `${S.PLANT_NAMES[L.kind[i]]} at ${x.toFixed(0)},${L.z[i].toFixed(0)}`;
            if (Math.abs(a) < is.rw.len / 2 + 60 && Math.abs(c) - reach < clear) near.push(`${at}: ${(Math.abs(c) - reach).toFixed(1)} m from the middle line`);
            if (S.inApproach(is, x, L.z[i], L.y[i] + k.top * L.s[i])) appr.push(at);
        });
        check(`no tree planted by hand stands within ${clear.toFixed(0)} m of the strip's middle line${low ? " (lowest tier)" : ""}`, near.slice(0, 5), `${solid} solid ones; the widest aircraft reaches ${wide.toFixed(1)} m to each side`);
        check(`none stands up into the approach or the climb-out${low ? " (lowest tier)" : ""}`, appr.slice(0, 5));
    }
    // the buildings, the flagpole and the parked aircraft: solid, and no nearer the middle line than the trees; and they
    // do stop an aircraft that goes for them
    const Q = P.homeSolids(is, false, Hit.craftShape("runner").parts);
    const lateral = (x, z) => Math.abs(I.rwLocal(is.rw, x, z)[1]);
    check(`nothing solid by the start comes within ${clear.toFixed(0)} m of the strip's middle line`, Q.filter(q => Math.min(lateral(q.ax, q.az), lateral(q.bx, q.bz)) - q.r < clear).map(q => `${q.who.said}: ${(Math.min(lateral(q.ax, q.az), lateral(q.bx, q.bz)) - q.r).toFixed(1)} m`).slice(0, 5), `${Q.length} capsules`);
    const hit = Hit.makeHitter(Hit.craftShape("runner"), { plants: [], np: 0, parts: Q, na: Q.length }), level = { x: 0, y: 0, z: 0, w: 1 }, still = { x: 0, y: 0, z: 0 };
    const missed = ["the terminal", "the shed", "the flagpole", "a parked aircraft"].filter(said => {
        const q = Q.find(o => o.who.said === said), x = (q.ax + q.bx) / 2, z = (q.az + q.bz) / 2, y = is.rw.elev + 1.3, to = { x, y, z };
        hit.clear(); return hit.step(0.5, x - 14, y, z, to, { x: 28, y: 0, z: 0 }, level, still, 0) && !hit.touched;
    });
    check("each of them stops an aircraft that goes for it", missed);
    const round = W => Array.from({ length: 36 }, (_, i) => [W.at[0] + Math.cos(i / 36 * 6.2832) * W.r, W.at[1] + Math.sin(i / 36 * 6.2832) * W.r]);
    check("the boats under way keep to the water", [D.TRAWLER, D.SLOOP].flatMap(W => round(W).filter(([x, z]) => H(x, z) > -1.5).map(([x, z]) => `${x.toFixed(0)},${z.toFixed(0)}: ${H(x, z).toFixed(1)} m`)));
    check("the field and the gardens are on dry, level ground", [["field", D.FIELD.at], ...D.GARDENS.map((s, i) => ["garden " + i, s])]
        .filter(([, [x, z]]) => H(x, z) < 1 || Math.abs(H(x + 6, z) - H(x - 6, z)) + Math.abs(H(x, z + 6) - H(x, z - 6)) > 3).map(([n, [x, z]]) => `${n} at ${x},${z}: ${H(x, z).toFixed(1)} m`));
    process.exit(bad ? 1 : 0);
})();
