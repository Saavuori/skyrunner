// The authored islands' sounds as WAV files, to listen to, with a table of their levels.
//   node tests/listen.js [outDir] [--only=name,name]
// Needs Playwright (as tests/shots.js). The game's own code (src/life/voices.js, src/render/inland.js) plays into an
// OfflineAudioContext, frame by frame as it would in flight, so what is written is what is heard, at the loudness the game
// plays it, before the other sounds are mixed in. Math.random is seeded, so a second run writes the same files.
// The table: peak and loudness (LUFS, ITU-R BS.1770: K-weighted, gated), samples at full scale (clipping), the largest
// step at a loop's join against the steps round it, and how much a looped bed repeats itself (its likeness to itself one
// loop later: 0 none, 1 the same again).
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, ".."), args = process.argv.slice(2), OUT = path.resolve(args.find(a => !a.startsWith("--")) || path.join(ROOT, "tests", "sounds")), ONLY = (args.find(a => a.startsWith("--only=")) || "").slice(7).split(",").filter(Boolean);
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".webp": "image/webp", ".png": "image/png", ".glb": "model/gltf-binary" };
const RATE = 48000;

// name, seconds, what to play (calls: at metres, or a share of how far it is heard) (in the page: S the sounds, T(seconds) → the frame at that time), loop: the bed's loop, s
const CALLS = ["sauropod", "sauropod_young", "horned", "armoured", "duckbill", "hunter", "runner", "skysail", "marine"];
const LIST = [
    ...CALLS.flatMap(id => [[`call-${id}-near`, 7, { call: id, at: 60 }], [`call-${id}-far`, 9, { call: id, at: 0.45 }]]),
    ["herd-duckbills-running", 14, { herd: "duckbill", run: true, at: 45 }], ["herd-longnecks-walking", 24, { herd: "sauropod", at: 40 }], ["wings-beside-you", 12, { herd: "skysail", at: 24 }],
    ["forest-dawn", 40, { forest: 6.5 }], ["forest-noon", 40, { forest: 12 }], ["forest-dusk", 40, { forest: 19 }], ["forest-night", 40, { forest: 23 }],
    ["falls-veilcrown", 20, { water: "fall" }], ["river-the-blank", 20, { water: "river" }],
    ["choir-nave", 40, { choir: [-240, 60, -200] }], ["choir-organist", 40, { choir: [1840, 120, 820] }], ["choir-heart", 40, { choir: [668, 60, 1599] }], ["choir-south-side", 40, { choir: [600, 90, 2350] }], ["choir-flown-through", 70, { choir: [-400, 60, -390], to: [1900, 60, 1590] }],
    ["valley-morning", 60, { forest: 7.5, herd: "duckbill", at: 160, all: true }],
];

function serve() {
    const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
    return new Promise(ok => srv.listen(0, () => ok(srv)));
}
// in the page: one sound, as [left, right] in base64 of 32-bit floats
async function play([name, secs, o, rate]) {
    const s = window.__sky, S = s.sound, keep = { random: Math.random, state: s.state, clock: s.clock };
    let n = 7; for (const c of name) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    Math.random = () => { n = (n + 0x6D2B79F5) >>> 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const ac = new OfflineAudioContext(2, secs * rate, rate), was = S.useContext(ac), loops = [], make = ac.createBufferSource.bind(ac), step = 1 / 20; s.state = "fly";
    ac.createBufferSource = () => { const n = make(); loops.push(n); return n; };
    try {
        const art = await (await fetch("assets/creatures/creatures.json")).json(), B = s.epic.epicIsle("blank"), herds = await import("/src/life/herds.js"), wild = await import("/src/data/creatures.js"), { woodsAt } = await import("/src/world/epic.js");
        const frames = [];
        if (o.call) { const v = wild.SPECIES[o.call].voice, k = art.creatures.find(c => c.id === o.call).sounds.find(q => q.id === "call"), hear = k ? k.hear_m : 1000, at = o.at < 1 ? o.at * hear : o.at; S.call(v.kind, v.hz, v.secs, at * 0.5, 0, -at * 0.866, hear, S.LOUD(o.call)); }
        if (o.forest !== undefined) {
            // the thickest wood of the valley, just over the trees
            const C = B.C; let best = [0, 0, -1]; for (let x = -3000; x <= 3000; x += 150) for (let z = -3000; z <= 3000; z += 150) { if (C.ground(x, z) < 5 || C.water(x, z) !== null) continue; let w = 0; for (const [a, b] of [[0, 0], [70, 0], [-70, 0], [0, 70], [0, -70]]) w += woodsAt(C, x + a, z + b, C.ground(x + a, z + b), 0.95); if (w > best[2]) best = [x, z, w]; }
            const cam = { x: B.X + best[0], y: C.ground(best[0], best[1]) + 12, z: B.Z + best[1] }, V = { near: -100, isle: B };
            s.clock = o.forest; for (let i = 0; i < 40; i++) S.forestFrame(V, cam, 0.2);
            frames.push(() => { S.forestFrame(V, cam, step); });
        }
        if (o.herd) {
            const W = herds.makeHerds(B.D, B.C, art, { seed: 5 }), H = W.herds.find(h => h.id === o.herd), V = { isle: B };
            for (let i = 0; i < 400; i++) W.step(0.05, null);
            if (o.run) { W.scare(H, H.x + 150, H.z, "test"); for (let i = 0; i < 60; i++) W.step(0.05, null); } else if (H.state === "rest" && H.q.haunts && H.q.haunts.length > 1 && !o.all) { W.depart(H, H.q.haunts[1]); for (let i = 0; i < 200; i++) W.step(0.05, null); }
            const m = H.all[0];
            frames.push(() => { const ev = W.step(step, null).slice(); S.voicesFrame(V, W, { x: m.x + o.at * 0.7, y: m.y + 3, z: m.z + o.at * 0.7 }, ev, step); });
        }
        if (o.choir) {
            const E = s.epic.epicIsle("choir"), V = { near: -100, isle: E }, a = o.choir, b = o.to || a;
            frames.push(t => { const k = t / secs; S.choirFrame(V, { x: E.X + a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: E.Z + a[2] + (b[2] - a[2]) * k }); });
        }
        if (o.water) {
            const E = s.epic.epicIsle(o.water === "fall" ? "veilcrown" : "blank"), D = E.D; let at;
            if (o.water === "fall") { const f = D.falls.slice().sort((a, b) => b.width - a.width)[0]; at = [f.foot[0] + 90, f.foot[1] + 30, f.foot[2]]; }
            else { const r = E.C.rivers[0], b = r.P.box; at = null; for (let x = b[0]; x < b[2] && !at; x += 20) for (let z = b[1]; z < b[3]; z += 20) { const q = E.C.riverAt(r, x, z); if (q.d < q.w) { at = [x, q.level + 12, z]; break; } } }
            const real = s.epic.EL.views.get(E.key), V = { near: -100, isle: E, U: { sun: { value: { y: 0.6 } }, night: { value: 0 } }, waters: { mist: {}, meshes: [] } };
            frames.push(t => S.watersFrame(real || V, { x: E.X + at[0], y: at[1], z: E.Z + at[2] }, t, step));
        }
        // the frames, each at its own moment of the recording
        const q = 128 / rate; for (let i = 0; i * step < secs - 0.1; i++) { const at = Math.round(i * step / q) * q; if (i === 0) for (const f of frames) f(0); else if (frames.length) ac.suspend(at).then(() => { try { for (const f of frames) f(i * step); } finally { ac.resume(); } }); }
        const buf = await ac.startRendering(), b64 = a => { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(t); };
        // the looped buffers: seconds a turn, and the step at the join against the largest among the thousand round it
        const beds = loops.filter(n => n.loop && !(o.call || o.herd)).map(n => { const d = n.buffer.getChannelData(0), end = Math.round((n.loopEnd || n.buffer.duration) * n.buffer.sampleRate); let most = 1e-9; for (let i = 1; i < 500; i++) most = Math.max(most, Math.abs(d[i] - d[i - 1]), Math.abs(d[end - i] - d[end - i - 1])); return { secs: end / n.buffer.sampleRate / n.playbackRate.value, join: Math.abs(d[0] - d[end - 1]) / most }; });
        return { ch: [b64(buf.getChannelData(0)), b64(buf.getChannelData(1))], beds };
    } finally { S.useContext(was); Math.random = keep.random; s.state = keep.state; s.clock = keep.clock; }
}

// ---------- the measures ----------
function biquad(x, b, a) { const y = new Float64Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; }
// the K-weighting at 48 kHz (ITU-R BS.1770-4): a shelf for the head, then a high-pass
const K = x => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585]), [1, -2, 1], [1, -1.99004745483398, 0.99007225036621]);
function lufs(ch) {
    const k = ch.map(K), w = 0.4 * RATE, hop = 0.1 * RATE, P = []; for (let i = 0; i + w <= k[0].length; i += hop) { let p = 0; for (const c of k) { let s = 0; for (let j = i; j < i + w; j++) s += c[j] * c[j]; p += s / w; } P.push(p); }
    const L = p => -0.691 + 10 * Math.log10(p + 1e-20), mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1); let on = P.filter(p => L(p) > -70); if (!on.length) return -Infinity; const gate = L(mean(on)) - 10; on = on.filter(p => L(p) > gate); return L(mean(on));
}
// how like itself x is `lag` samples later, over the part after `from`
function likeness(x, lag, from) { let a = 0, b = 0, c = 0; for (let i = from; i + lag < x.length; i++) { a += x[i] * x[i + lag]; b += x[i] ** 2; c += x[i + lag] ** 2; } return a / Math.sqrt(b * c + 1e-30); }
const db = v => v > 0 ? (20 * Math.log10(v)).toFixed(1) : "-inf";
function wav(ch) { const n = ch[0].length, b = Buffer.alloc(44 + n * 4); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40); for (let i = 0; i < n; i++) for (const c of [0, 1]) b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(ch[c][i] * 32767))), 44 + i * 4 + c * 2); return b; }

(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const srv = await serve(), browser = require("./mode.js").playing("full", await chromium.launch({ headless: true, args: ["--mute-audio", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] })), page = await browser.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://localhost:${srv.address().port}/index.html?webgl&noenv`); await page.waitForFunction(() => window.__sky && window.__sky.ready, null, { timeout: 120000, polling: 250 }); await page.evaluate(() => window.__sky.ready);
    // (the game itself stands still: only its sounds are wanted)
    await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
    const rows = [["file", "s", "peak dBFS", "LUFS", "full-scale", "loudest step", "loop, s", "join", "repeats"]];
    for (const [name, secs, o] of LIST) {
        if (ONLY.length && !ONLY.includes(name)) continue;
        const raw = await page.evaluate(play, [name, secs, o, RATE]), ch = raw.ch.map(t => { const b = Buffer.from(t, "base64"); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); });
        let peak = 0, full = 0, step = 0; for (const c of ch) for (let i = 0; i < c.length; i++) { const v = Math.abs(c[i]); if (v > peak) peak = v; if (v >= 0.999) full++; if (i) step = Math.max(step, Math.abs(c[i] - c[i - 1])); }
        const beds = raw.beds, each = f => [...new Set(beds.map(f))].join("/"), join = beds.length ? Math.round(Math.max(...beds.map(b => b.join)) * 100) + "%" : "", rep = beds.length ? Math.max(...beds.flatMap(b => ch.map(c => likeness(c, Math.round(b.secs * RATE), 2 * RATE)))).toFixed(2) : "";
        fs.writeFileSync(path.join(OUT, name + ".wav"), wav(ch));
        rows.push([name + ".wav", String(secs), db(peak), lufs(ch).toFixed(1), String(full), step.toFixed(3), each(b => b.secs.toFixed(1)), join, rep]);
    }
    const w = rows[0].map((_, i) => Math.max(...rows.map(r => r[i].length))), text = rows.map(r => r.map((c, i) => i ? c.padStart(w[i]) : c.padEnd(w[i])).join("  ")).join("\n");
    fs.writeFileSync(path.join(OUT, "levels.txt"), text + "\n"); console.log(text); console.log(errors.length ? "page errors: " + errors.join("; ") : "no page errors");
    await browser.close(); srv.close(); process.exit(errors.length ? 1 : 0);
})();
