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
    const round = W => Array.from({ length: 36 }, (_, i) => [W.at[0] + Math.cos(i / 36 * 6.2832) * W.r, W.at[1] + Math.sin(i / 36 * 6.2832) * W.r]);
    check("the boats under way keep to the water", [D.TRAWLER, D.CATAMARAN].flatMap(W => round(W).filter(([x, z]) => H(x, z) > -1.5).map(([x, z]) => `${x.toFixed(0)},${z.toFixed(0)}: ${H(x, z).toFixed(1)} m`)));
    check("the field, the paddock, the stalls and the gardens are on dry, level ground", [["field", D.FIELD.at], ["paddock", D.PADDOCK.at], ...D.STALLS.map((s, i) => ["stall " + i, s]), ...D.GARDENS.map((s, i) => ["garden " + i, s])]
        .filter(([, [x, z]]) => H(x, z) < 1 || Math.abs(H(x + 6, z) - H(x - 6, z)) + Math.abs(H(x, z + 6) - H(x, z - 6)) > 3).map(([n, [x, z]]) => `${n} at ${x},${z}: ${H(x, z).toFixed(1)} m`));
    process.exit(bad ? 1 : 0);
})();
