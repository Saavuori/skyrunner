// Exports the web game's content (src/data/*.js) that the Quest build's shared core reads, as JSON, into
// quest/Packages/com.skyrunner.core/Runtime/Data/<module>.json. The C# core never repeats a number by hand: it reads
// these files (SkyRunner.Core.SkyData), and each file carries its module's VERSION and a digest of every number in it
// (their IEEE bits, in document order), which the C# loader recomputes after parsing, so a parser that rounds a number
// differently (a risk on some runtimes) fails loudly instead of moving the world.
//   node quest/tools/export-data.mjs           write the files
//   node quest/tools/export-data.mjs --check   exit 1 if any file is missing or stale (CI)
import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "quest/Packages/com.skyrunner.core/Runtime/Data");
// the modules the core needs: the world's identity and generator, the terrain, biomes, settlements, the home
// archipelago, and the aircraft with its upgrades and control profiles (the flight model)
const MODULES = ["world", "geo", "terrain", "biomes", "settlements", "islands", "aircraft", "upgrades", "profiles"];

// the same fold as tests/determinism-probe.js digest(), over every number of a JSON value in document order
function mix32(h) {
    h ^= h >>> 16; h = Math.imul(h, 0x7feb352d);
    h ^= h >>> 15; h = Math.imul(h, 0x846ca68b);
    h ^= h >>> 16;
    return h >>> 0;
}
export function numbersOf(v, out = []) {
    if (typeof v === "number") out.push(v);
    else if (Array.isArray(v)) v.forEach(x => numbersOf(x, out));
    else if (v && typeof v === "object") for (const k of Object.keys(v)) numbersOf(v[k], out);
    return out;
}
export function digestNumbers(nums) {
    const f = Float64Array.from(nums), u = new Uint32Array(f.buffer);
    let h = 0x811c9dc5 ^ u.length;
    for (let i = 0; i < u.length; i++) h = mix32((h ^ u[i]) >>> 0) ^ i;
    return (h >>> 0).toString(16);
}

async function build(name) {
    const M = await import(pathToFileURL(path.join(ROOT, "src/data", name + ".js")).href);
    const exports = {};
    for (const k of Object.keys(M).sort()) {
        if (k === "VERSION") continue;
        const v = M[k];
        if (typeof v === "function") throw new Error(`src/data/${name}.js exports a function (${k}): content must be plain data`);
        exports[k] = JSON.parse(JSON.stringify(v));
    }
    const doc = { module: name, VERSION: M.VERSION, source: `src/data/${name}.js`, digest: digestNumbers(numbersOf(exports)), exports };
    return JSON.stringify(doc, null, 1) + "\n";
}

const check = process.argv.includes("--check");
let stale = 0;
if (!check) fs.mkdirSync(OUT, { recursive: true });
for (const name of MODULES) {
    const text = await build(name), file = path.join(OUT, name + ".json");
    if (check) {
        const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n") : null;
        if (old !== text) { stale++; console.log(`stale: ${path.relative(ROOT, file)} (run node quest/tools/export-data.mjs)`); }
    } else {
        fs.writeFileSync(file, text);
        console.log("wrote", path.relative(ROOT, file));
    }
}
if (check) { console.log(stale ? `${stale} data file(s) out of date` : `all ${MODULES.length} data files match src/data`); process.exit(stale ? 1 : 0); }
