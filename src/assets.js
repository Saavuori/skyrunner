// ---------- assets: models, textures and sounds made for the game ----------
// assets/manifest.json lists them: { version, wait, assets: [{ id, path, kind, required, version }] }
//   path      from the manifest's own folder
//   kind      gltf (.glb or .gltf: Draco, meshopt and KTX2 textures welcome), texture (.png, .jpg, .webp or .ktx2),
//             json, or binary (an ArrayBuffer, e.g. a sound to decode once there is an AudioContext)
//   required  the loading screen waits for it (for at most `wait` seconds); the rest load after the menu is up
//   lazy      only when something asks for it (wantAsset): the island scenery (assets/env/), which loads as the
//             islands that use it are built, so a phone never fetches what it doesn't show
//   version   the file's own version: it goes into the URL, so the service worker and the browser see a changed
//             file as a new one (bump it whenever the file changes)
//   color     textures only: false for data (normal or roughness maps), which mustn't be read as sRGB
//   size      the file's size in bytes, for reference (what a phone fetches); not read by the game
// Nothing here may stop the game. A file that is missing, broken or late is null: whoever wanted it keeps drawing
// the procedural model the game always had. ready never fails, and resolves by `wait` seconds at the latest.
// For tests, ?assets=<path> reads another manifest from this site (tests/fixtures/manifest.json).
import { renderer } from "./render/graphics.js";

const DEFAULT = "assets/manifest.json";
const asked = new URLSearchParams(location.search).get("assets");
// only a manifest from this site: a link can't make the game load someone else's files
const MANIFEST = asked && new URL(asked, location.href).origin === location.origin ? asked : DEFAULT;
// what the loading screen shows: required files done (loaded or given up) out of required files
// (asked: the files somebody has asked for that are still on their way: the cover before a flight waits for those near by)
export const loading = { done: 0, total: 0, failed: [], late: [], manifest: null, asked: new Set() };
// got: what has arrived (null for a failure); want: a promise for every file in the manifest, kept when it settles
const got = new Map(), want = new Map(), begin = new Map(), urls = new Map();
let listed = null, starter = null, parsedOk;
// settles once the manifest has been read (or couldn't be)
const parsed = new Promise(ok => parsedOk = ok);
// the asset, or null if it isn't (or can't be) loaded
export const getAsset = id => got.has(id) ? got.get(id) : null;
// the asset when it arrives, or null if it never will: for things that can wait for a background file
export const whenAsset = async id => { await parsed; return want.get(id) || null; };
// the same, but a background file is fetched now rather than in its turn: for what the player needs next (the
// aircraft just picked in the hangar)
export const wantAsset = async id => {
    await parsed; if (starter) starter(id);
    const p = want.get(id);
    if (p && !got.has(id)) { loading.asked.add(id); p.then(() => loading.asked.delete(id)); }
    return p || null;
};
// What the menu waits for comes first and alone: among five hundred files of scenery the aircraft's model took its 15 s and more to come over an ordinary
// line, and the menu waited out its time. The others start when these are in, or FIRST_MS after they could first be asked for
// (the loaders have to come first: on a slow computer they took all of that time, and the scenery went ahead). Say which before loadAssets
// (also how long the menu waits for the aircraft, main.js. A test on a computer without a graphics card lengthens it: it checks the order, not the clock)
export const FIRST_MS = window.__skyFirstMs || 15000;
let first = new Set(), openGate; const gate = new Promise(ok => openGate = ok);
export const loadFirst = ids => { first = new Set(ids); };
// a file's address, for what reads it by itself (render/pixels.js), or null if it isn't listed
export const assetUrl = async id => { await parsed; await gate; return urls.get(id) || null; };
// is id in the manifest at all (once it has been read)
export const listedAsset = async id => { await parsed; return want.has(id); };

// the loaders are only fetched when a file needs them: a manifest without models costs nothing. One of each, shared
// by every file (the promise is kept, so files that start together don't make one each)
let gltfLoader = null, ktx2Loader = null;
const ktx2 = () => ktx2Loader || (ktx2Loader = import("three/addons/loaders/KTX2Loader.js").then(({ KTX2Loader }) =>
    // which compressed formats this GPU takes decides what the Basis files are transcoded into
    new KTX2Loader().setTranscoderPath(new URL("../vendor/addons/libs/basis/", import.meta.url).href).detectSupport(renderer)));
const gltf = () => gltfLoader || (gltfLoader = Promise.all([
    import("three/addons/loaders/GLTFLoader.js"), import("three/addons/loaders/DRACOLoader.js"), import("three/addons/libs/meshopt_decoder.module.js"), ktx2(),
]).then(([{ GLTFLoader }, { DRACOLoader, DRACO_GLTF_CONFIG }, { MeshoptDecoder }, k]) =>
    // the WebAssembly decoder only (vendor/addons/libs/draco/gltf/): every browser with WebGPU has WebAssembly
    new GLTFLoader().setDRACOLoader(new DRACOLoader().setDecoderPath(DRACO_GLTF_CONFIG)).setKTX2Loader(k).setMeshoptDecoder(MeshoptDecoder).register(parser => { oneOfEach(parser); return { name: "one of each picture" }; })));
// ---------- one of each picture ----------
// The models carry their pictures inside them, and 213 of the 525 are the very same bytes as another's: a plane and its far copy, eight trees with one
// bark. Each is unpacked once here and the same texture given to all that carry it. It counts them: it is let go when the last has disposed of it
export const PICTURES = { of: new Map(), shared: 0 };
function print(b) { let h = 0x811c9dc5, g = b.length; const w = new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); for (let i = 0; i < w.length; i++) { h = Math.imul(h ^ w[i], 0x01000193); g = Math.imul(g + w[i], 0x9e3779b1) ^ g >>> 15; } return `${h >>> 0}.${g >>> 0}.${b.length}`; }
function oneOfEach(parser) {
    const own = parser.loadTextureImage, J = parser.json;
    parser.loadTextureImage = async function (index, source, loader) {
        const im = J.images[source], tx = J.textures[index];
        if (im.bufferView === undefined || loader.isKTX2Loader) return own.call(this, index, source, loader);
        const key = print(new Uint8Array(await this.getDependency("bufferView", im.bufferView))) + JSON.stringify((J.samplers || [])[tx.sampler] || 0), was = PICTURES.of.get(key);
        if (was) { was.uses++; PICTURES.shared++; const t = await was.t; if (t) this.associations.set(t, { textures: index }); return t; }
        const e = { uses: 1, t: null }; PICTURES.of.set(key, e);
        e.t = own.call(this, index, source, loader).then(t => {
            if (!t) { PICTURES.of.delete(key); return t; }
            const drop = t.dispose, img = t.image, close = img && img.close;
            t.dispose = function () { if (--e.uses > 0) return; if (PICTURES.of.get(key) === e) PICTURES.of.delete(key); drop.call(this); };
            if (close) img.close = () => { if (e.uses <= 0) close.call(img); };
            return t;
        });
        return e.t;
    };
}
async function fetchOk(url) { const r = await fetch(url); if (!r.ok) throw Object.assign(new Error(`${r.status} ${r.statusText}`), { response: r }); return r; }
async function load(a, url) {
    switch (a.kind) {
        case "gltf": return (await gltf()).loadAsync(url);
        case "texture": {
            if (/\.ktx2$/i.test(a.path)) return (await ktx2()).loadAsync(url);
            // (unpacked beside the game: an <img> is on the main thread, in the frame that first draws it, 20 ms and more for a big one)
            const { Texture, SRGBColorSpace } = await import("three"), blob = await (await fetchOk(url)).blob();
            const t = new Texture(await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" })); t.needsUpdate = true;
            if (a.color !== false) t.colorSpace = SRGBColorSpace;
            t.userData.url = url;
            return t;
        }
        case "json": return (await fetchOk(url)).json();
        case "binary": return (await fetchOk(url)).arrayBuffer();
        default: throw new Error(`unknown kind ${a.kind}`);
    }
}
const later = ms => new Promise(ok => setTimeout(ok, ms));
// a line that drops for a moment costs a second and a third try, not the file (one plant missing and no tree is drawn:
// world/flora.js); a file that isn't there, or can't be read, is not asked for again
const AGAIN = [1000, 4000];
async function loadPatiently(a, url) {
    for (let k = 0; ; k++) {
        try { return await load(a, url); }
        catch (e) {
            // (fetch says a dropped line with a TypeError, an <img> with an event)
            const line = e && (e.response ? e.response.status >= 500 : e instanceof TypeError || e instanceof Event);
            if (k >= AGAIN.length || !line) throw e;
            await later(AGAIN[k]);
        }
    }
}

// read the manifest and load everything in it; onProgress(loading) after each required file. Resolves when the
// required files are all in or given up on (or `wait` runs out), then starts on the rest.
export function loadAssets(onProgress) { return listed || (listed = loadAll(onProgress || (() => {}))); }
async function loadAll(onProgress) {
    let man;
    try {
        const r = await fetchOk(MANIFEST);
        man = await r.json();
        if (!man || !Array.isArray(man.assets)) throw new Error("no assets list");
    } catch (e) { console.warn(`assets: no manifest at ${MANIFEST} (${e.message}): the game uses its own models`); openGate(); parsedOk(); return loading; }
    loading.manifest = { url: MANIFEST, version: man.version, n: man.assets.length };
    const base = new URL(MANIFEST, location.href);
    const list = man.assets.filter(a => a && a.id && a.path);
    for (const a of list) { const u = new URL(a.path, base); u.searchParams.set("v", a.version ?? man.version ?? 1); urls.set(a.id, u.href); }
    // every file gets its promise now (whenAsset can wait on a background one); start() sets it loading
    for (const a of list) if (!want.has(a.id)) want.set(a.id, new Promise(ok => begin.set(a.id, () => {
        const url = new URL(a.path, base);
        url.searchParams.set("v", a.version ?? man.version ?? 1);
        loadPatiently(a, url.href).then(v => { got.set(a.id, v); ok(v); }, e => {
            console.warn(`assets: ${a.id} (${a.path}) failed: ${e && e.message || e}`);
            loading.failed.push(a.id); got.set(a.id, null); ok(null);
        });
    })));
    const start = a => { const go = begin.get(a.id); if (go) { begin.delete(a.id); if (first.has(a.id) || must.has(a.id)) go(); else gate.then(go); } return want.get(a.id); };
    const must = new Set(list.filter(a => a.required).map(a => a.id)), head = list.filter(a => first.has(a.id));
    Promise.all(head.map(start)).then(openGate); (head.some(a => a.kind === "gltf") ? gltf().catch(() => {}) : Promise.resolve()).then(() => later(FIRST_MS)).then(openGate);
    starter = id => start({ id });
    parsedOk();
    const required = list.filter(a => a.required);
    loading.total = required.length; onProgress(loading);
    const all = Promise.all(required.map(a => start(a).then(() => { loading.done++; onProgress(loading); })));
    const wait = (man.wait ?? 20) * 1000;
    await Promise.race([all, later(wait)]);
    for (const a of required) if (!got.has(a.id)) { loading.late.push(a.id); console.warn(`assets: ${a.id} is late: the game starts without it`); }
    // the others after the menu is up, one at a time, so they don't hold up the first frames
    (async () => { for (const a of list) if (!a.required && !a.lazy) await start(a); })();
    return loading;
}
