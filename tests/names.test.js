// Every name in the islands' data is drawn by something: an animal, a prop or a relic that no model, pack or script makes is
// a promise the island cannot keep, and nothing says so in flight but a line in the console.
//   node tests/names.test.js      by itself, in a second; tests/flight.test.js runs it too
const fs = require("fs");
const path = require("path");
const url = require("url");

const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
// the names of a .glb's scene roots
function roots(f) { const b = fs.readFileSync(path.join(ROOT, f)), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12))); return new Set(j.scenes[0].nodes.map(i => j.nodes[i].name)); }

async function namesTest(check) {
    const mod = f => import(url.pathToFileURL(path.join(ROOT, f)).href);
    const { ISLES } = await mod("src/data/epic.js"), { REEFS } = await mod("src/data/reeflife.js"), { VIEW } = await mod("src/data/isleview.js"), { NEARBY } = await mod("src/data/creatures.js"), { MEET } = await mod("src/data/mode.js"), { SHORE } = await mod("src/data/sights.js"), { MODELS } = await mod("src/data/scenery.js");
    const manifest = JSON.parse(read("assets/manifest.json")).assets, files = new Map(manifest.map(a => [a.id, a.path]));
    const has = id => files.has(id) && fs.existsSync(path.join(ROOT, "assets", files.get(id)));
    const pack = roots("assets/epic/props.glb"), sights = roots("assets/sights/sights.glb");
    // what a script makes (world/islemodels.js MAKE, world/epicfinds.js): read from the code, which needs a page to run
    const src = read("src/world/islemodels.js"), made = new Set([...src.slice(src.indexOf("const MAKE = {")).matchAll(/^ {4}([a-z_0-9]+)\(\)/gm)].map(m => m[1]));
    const relics = new Set([...read("src/world/epicfinds.js").matchAll(/(?:R|q)\.what === "([a-z]+)"/g)].map(m => m[1]));
    const env = new Set(Object.values(MODELS).flat());
    const art = JSON.parse(read("assets/creatures/creatures.json")), creatures = new Set(art.creatures.map(c => c.id)), perches = new Set(art.perches.map(c => c.id));
    const loaded = id => has(`creature.${id}.herd`) && has(`creature.${id}.bones`);
    const animal = id => creatures.has(id) && loaded(id), perch = id => perches.has(id) && loaded(id);
    const bad = []; let n = 0;
    // the reefs' animals are shaped by a script (life/reefshapes.js)
    const shapes = read("src/life/reefshapes.js"), SHAPES = new Set([...shapes.slice(shapes.indexOf("export const SHAPES")).matchAll(/^ {4}([a-z]+)\((?:rough)?\) \{/gm)].map(m => m[1]));
    const want = (ok, where, name) => { n++; if (!ok) bad.push(`${where}: ${name}`); };
    for (const D of ISLES) {
        const k = D.key, V = VIEW[k] || {}, there = new Set();
        for (const L of D.life || []) want(made.has(L.model) || pack.has(L.model), k + " life", L.model);
        for (const p of [...(D.props || []), ...(V.props || [])]) p.pack ? want(pack.has(p.pack), k + " prop (pack)", p.pack) : want(env.has(p.model) && has("env." + p.model), k + " prop", p.model);
        for (const h of D.herds || []) for (const s of h.young ? [h.species, h.species + "_young"] : [h.species]) { there.add(h.species); want(animal(s), k + " herd", s); }
        for (const p of D.perches || []) want(perch(p.id), k + " perch", p.id);
        for (const f of D.finds || []) if (f.how === "see") want(there.has(f.species) || !!(REEFS[k] && REEFS[k][f.species] && SHAPES.has(f.species)), `${k} find ${f.id}: no herd of`, f.species);
        for (const r of [...(D.relics || []), ...(V.relics || [])]) want(relics.has(r.what), k + " relic", r.what);
        for (const q of Object.keys(REEFS[k] || {})) if (Array.isArray(REEFS[k][q])) want(SHAPES.has(q === "hauled" ? "turtle" : q), k + " reef", q);
        if (MEET[k]) { for (const s of MEET[k].species) want(there.has(s), k + " led to, but no herd of", s); if (MEET[k].hosts) want(animal(MEET[k].hosts.herd.species), k + " host", MEET[k].hosts.herd.species); }
    }
    for (const I of NEARBY) { for (const h of I.herds) want(animal(h.species), `island ${I.island} herd`, h.species); for (const p of I.perches) want(perch(p.id), `island ${I.island} perch`, p.id); }
    // the shores' small life (world/sightland.js MODEL); fireflies are only light
    const SM = { crab: q => [q.model || "crab_sand"], wader: () => ["wader_standing", "wader_flying"], turtle: () => ["turtle_beach"], fish: () => ["fish_reef"], ray: () => ["ray_spotted"], butterfly: () => ["butterfly_a", "butterfly_b"], firefly: () => [] };
    for (const q of SHORE) { if (!SM[q.kind]) { want(false, "shore " + q.id, q.kind); continue; } for (const m of SM[q.kind](q)) want(sights.has(m + "-0"), "shore " + q.id, m); }
    check("every animal, prop and relic the islands' data names is drawn by something", !bad.length && n > 100, `${n} names over ${ISLES.length} islands${bad.length ? "; NOT THERE: " + bad.join(", ") : ""}`);

    // ---------- and what an ordinary flight can see of them ----------
    // every `life` entry places at least one animal; and the list of them: how many of how many asked, how big, how far
    // under the water, how far from the nearest strip, and from how far off they are drawn at all (Ultra; world/wildlife.js)
    const E = await mod("src/world/epic.js"), { placeLife } = await mod("src/world/lifeplace.js"), none = [], rows = [];
    // the models' greatest measure (m): the pack's from its file, the script's by hand (world/islemodels.js)
    const b = fs.readFileSync(path.join(ROOT, "assets/epic/props.glb")), j = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)));
    const span = name => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; const walk = (i, at) => { const o = j.nodes[i], t = (o.translation || [0, 0, 0]).map((v, k) => v + at[k]); if (o.mesh !== undefined) for (const q of j.meshes[o.mesh].primitives) { const a = j.accessors[q.attributes.POSITION]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], a.min[k] + t[k]); hi[k] = Math.max(hi[k], a.max[k] + t[k]); } } for (const c of o.children || []) walk(c, t); }; const i = j.nodes.findIndex(o => o.name === name); if (i < 0) return null; walk(i, [0, 0, 0]); return Math.max(...hi.map((v, k) => v - lo[k])); };
    const SIZE = { ray: 2.3, bat: 0.9, flamingo: 1.6, cactus: 5.2, post: 1.5, salt_ring: 236, salt_room: 24 };
    for (const D of ISLES) {
        const I = E.epicIsle(D.key);
        for (const [i, L] of (D.life || []).entries()) {
            const list = placeLife(I, L, D.seed + 900 + i), strips = I.places.filter(q => q.rw).map(q => q.rw);
            if (!list.length) none.push(`${D.key} ${L.model} at ${L.at}`);
            const size = (SIZE[L.model] || span(L.model) || 0) * (L.size || 1), under = L.move === "swim" && L.where === "sea" && list.length ? -list[0][1] : 0;
            const big = L.move === "circle" || L.move === "stream" || L.model === "salt_ring" || L.model === "cactus" ? 1 : L.move === "flutter" ? 0.12 : 0.5;
            const near = list.length && strips.length ? Math.min(...list.flatMap(q => strips.map(r => Math.hypot(q[0] - r.x, q[2] - r.z)))) : null;
            rows.push(`${D.key} ${L.model}: ${list.length}/${L.n}, ${size.toFixed(1)} m${under ? `, ${under.toFixed(2)} m under` : ""}, ${near === null ? "-" : (near / 1000).toFixed(1) + " km"} from a strip, drawn within ${((2600 * big + L.r) / 1000).toFixed(1)} km`);
        }
    }
    // known to be nowhere since before this check (their ground rule finds no room): take each off the list when it is mended
    const KNOWN = ["highshade crab at -1700,3900"];
    const fresh = none.filter(q => !KNOWN.includes(q)), mended = KNOWN.filter(q => !none.includes(q));
    // the Stone Choir's promise: its pillars are full of birds
    const choir = E.epicIsle("choir"), birds = choir.D.life.reduce((n, L, i) => n + (L.model === "seabird" ? placeLife(choir, L, choir.D.seed + 900 + i).length : 0), 0);
    check("thousands of seabirds sit on the Stone Choir's pillars", birds > 2500, `${birds} of them`);
    check("every island's animals are placed somewhere (none asks for ground it has not got)", !fresh.length && !mended.length, `${rows.length} groups; known to be empty: ${KNOWN.join("; ")}${fresh.length ? "; NEWLY empty: " + fresh.join("; ") : ""}${mended.length ? "; no longer empty, take off the list: " + mended.join("; ") : ""}`);
    if (process.argv.includes("--list")) console.log(rows.join("\n"));
}

module.exports = { namesTest };
if (require.main === module) {
    let failed = 0;
    namesTest((name, ok, info) => { console.log(`${ok ? "ok  " : "FAIL"} ${name} (${info})`); if (!ok) failed++; }).then(() => process.exit(failed ? 1 : 0));
}
