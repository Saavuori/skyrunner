// Vendors the three.js r188 add-ons the game uses into vendor/addons/, keeping examples/jsm's folders (so their
// relative imports still work), minified with esbuild like the core files (--minify --keep-names --format=esm).
// The tools come from npm, installed outside the repo:
//   npm i --prefix <tmp> three@0.188.0 esbuild@0.28.2
//   node vendor/make-addons.mjs <tmp> .
// Add a module to ENTRIES to vendor it; what it imports comes along. See vendor/addons/README.md.
import fs from "fs";
import path from "path";
import { createRequire } from "module";

const [npmDir, repo] = process.argv.slice(2);
const require = createRequire(path.join(npmDir, "package.json"));
const esbuild = require("esbuild");
const JSM = path.join(npmDir, "node_modules/three/examples/jsm");
const OUT = path.join(repo, "vendor/addons");
const pkg = JSON.parse(fs.readFileSync(path.join(npmDir, "node_modules/three/package.json"), "utf8"));
if (pkg.version !== "0.188.0") throw new Error("expected three 0.188.0, got " + pkg.version);

const ENTRIES = [
    "loaders/GLTFLoader.js", "loaders/DRACOLoader.js", "loaders/KTX2Loader.js", "loaders/LUTCubeLoader.js",
    "libs/meshopt_decoder.module.js",
    "utils/BufferGeometryUtils.js", "utils/SkeletonUtils.js",
    "tsl/display/GTAONode.js", "tsl/display/BloomNode.js", "tsl/display/TRAANode.js", "tsl/display/FXAANode.js", "tsl/display/SMAANode.js",
    "tsl/display/OutlineNode.js", "tsl/display/Lut3DNode.js", "tsl/display/DepthOfFieldNode.js", "tsl/display/SSRNode.js",
    "tsl/display/SSGINode.js", "tsl/display/SSSNode.js", "tsl/display/TAAUNode.js", "tsl/display/SharpenNode.js",
    "csm/CSMShadowNode.js",
];
// shipped already minified by their own builds (Emscripten / Closure), and loaded into workers as text: copied as they are
const COPY = ["libs/draco/README.md", "libs/draco/gltf/draco_wasm_wrapper.js", "libs/draco/gltf/draco_decoder.wasm",
    "libs/basis/README.md", "libs/basis/basis_transcoder.js", "libs/basis/basis_transcoder.wasm"];

// these run functions in Web Workers by sending their source text (fn.toString()): renaming locals or adding
// keepNames' helper calls inside them would break the worker, so they only lose whitespace and comments
const WORKERS = ["loaders/DRACOLoader.js", "loaders/KTX2Loader.js", "libs/meshopt_decoder.module.js"];
const seen = new Set(), queue = [...ENTRIES], bare = new Set();
while (queue.length) {
    const rel = queue.shift();
    if (seen.has(rel)) continue;
    seen.add(rel);
    const src = fs.readFileSync(path.join(JSM, rel), "utf8");
    for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"]([^'"]+)['"]/g)) {
        const spec = m[1];
        if (spec.startsWith(".")) queue.push(path.posix.normalize(path.posix.join(path.posix.dirname(rel), spec)));
        else bare.add(spec);
    }
}
// start clean, keeping only the notes
for (const f of fs.existsSync(OUT) ? fs.readdirSync(OUT) : []) if (f !== "README.md") fs.rmSync(path.join(OUT, f), { recursive: true, force: true });
let inBytes = 0, outBytes = 0;
for (const rel of [...seen].sort()) {
    const src = fs.readFileSync(path.join(JSM, rel), "utf8");
    // keep a third-party licence header (meshoptimizer's) that esbuild would drop as an ordinary comment
    const head = /^(\s*\/\/[^\n]*\n)+/.exec(src);
    const banner = head && /licen[cs]e|copyright/i.test(head[0]) ? head[0].trim().split("\n").map(l => l.trim()).join("\n") + "\n" : "";
    const opts = WORKERS.includes(rel) ? { minifyWhitespace: true } : { minify: true, keepNames: true };
    const { code } = esbuild.transformSync(src, Object.assign(opts, { format: "esm", legalComments: "inline", loader: "js" }));
    const out = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, banner + code);
    inBytes += src.length; outBytes += (banner + code).length;
}
for (const rel of COPY) { const out = path.join(OUT, rel); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.copyFileSync(path.join(JSM, rel), out); }
fs.copyFileSync(path.join(npmDir, "node_modules/three/LICENSE"), path.join(OUT, "LICENSE"));
console.log(`${seen.size} modules, ${(inBytes / 1024).toFixed(0)} kB -> ${(outBytes / 1024).toFixed(0)} kB; bare specifiers seen (comments included): ${[...bare].filter(b => !b.startsWith("http")).join(", ")}`);
console.log([...seen].sort().join("\n"));
