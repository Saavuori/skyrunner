// The parts tests/flight.test.js is run in on GitHub, side by side, and the check that together they are the whole suite.
//   node tests/flight.test.js --part 2/7 --out part-2.json   one part, its results written to a file
//   node tests/parts.js <dir>                                the files of all the parts in <dir>: every part finished
//       and passed, and their checks together are those of tests/checks.txt, each exactly once
// A new check goes in tests/checks.txt too (the names in the order of the whole run on GitHub), or the last job fails;
// a new section of the tests goes in PARTS, or the tests stop at it.
const fs = require("fs");
const path = require("path");

// the sections of each part, shared out by the time they take on GitHub's computers, which have no graphics card (drawing
// frames is what takes the time; cover, one page's 430 frames of meadow, takes over 20 minutes alone). A part runs its
// sections in the order of the whole run. The workflow's matrix has as many parts as this list
const PARTS = [
    ["flight", "islands", "replay", "scene", "hub", "map", "epic", "deliveries", "bases"],
    ["controls", "cameras", "balanced", "noscenery", "assets", "addons"],
    ["director", "aircraft", "content", "world", "planet", "free"],
    ["stream", "saves", "menu", "phone", "nomodels", "settlements"],
    ["sea", "scenery"],
    ["cover"],
    ["webgpu"],
];

// --part k/n and --out file from the command line: null for the whole suite
function partFrom(args) {
    if (process.env.DIAG) return { k: 1, n: 7, sections: process.env.DIAG.split(" "), out: "" };
    if (!args.includes("--part")) return null;
    const m = /^(\d+)\/(\d+)$/.exec(args[args.indexOf("--part") + 1] || ""), k = m && +m[1], n = PARTS.length;
    if (!m || +m[2] !== n || k < 1 || k > n) { console.error(`--part takes k/${n}, k from 1 to ${n} (the parts are in tests/parts.js)`); process.exit(2); }
    const out = args.includes("--out") ? args[args.indexOf("--out") + 1] : "";
    if (args.includes("--out") && !out) { console.error("--out takes a file name"); process.exit(2); }
    return { k, n, sections: PARTS[k - 1], out };
}

// what is wrong with the parts' results as a whole: nothing, when they are the whole suite and it passed
function wrongWith(results, want) {
    const wrong = [], seen = new Map();
    for (let k = 1; k <= PARTS.length; k++) {
        const of = results.filter(r => r.part === k);
        if (of.length !== 1) wrong.push(`part ${k}: ${of.length ? of.length + " results" : "no results (it did not finish)"}`);
    }
    for (const r of results) {
        if (r.of !== PARTS.length || !(r.part >= 1 && r.part <= PARTS.length)) wrong.push(`part ${r.part}/${r.of} is not one of the ${PARTS.length}`);
        if (!Array.isArray(r.pageErrors) || r.pageErrors.length) wrong.push(`part ${r.part}: page errors: ${(r.pageErrors || ["not reported"]).join(" | ")}`);
        for (const c of r.checks) {
            if (c.ok !== true) wrong.push(`failed in part ${r.part}: ${c.name}`);
            seen.set(c.name, (seen.get(c.name) || 0) + 1);
        }
    }
    const listed = new Set(want);
    if (!want.length || listed.size !== want.length) wrong.push("tests/checks.txt is empty or names a check twice");
    for (const n of listed) if (!seen.has(n)) wrong.push(`not run: ${n}`);
    for (const [n, times] of seen) {
        if (times > 1) wrong.push(`run ${times} times: ${n}`);
        if (!listed.has(n)) wrong.push(`not in tests/checks.txt: ${n}`);
    }
    return wrong;
}

if (require.main === module) {
    const dir = process.argv[2];
    if (!dir) { console.error("node tests/parts.js <directory of the parts' results>"); process.exit(2); }
    const results = (fs.existsSync(dir) ? fs.readdirSync(dir) : []).filter(f => f.endsWith(".json")).sort().map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
    const want = fs.readFileSync(path.join(__dirname, "checks.txt"), "utf8").split(/\r?\n/).filter(Boolean);
    for (const r of results) console.log(`part ${r.part}/${r.of}: ${r.checks.length} checks in ${Math.floor(r.seconds / 60)} min ${r.seconds % 60} s`);
    const wrong = wrongWith(results, want);
    wrong.forEach(w => console.log("FAIL  " + w));
    console.log(wrong.length ? `${wrong.length} problems` : `all ${want.length} checks ran once, and passed`);
    process.exit(wrong.length ? 1 : 0);
}

module.exports = { PARTS, partFrom, wrongWith };
