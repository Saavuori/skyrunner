// Simulated players, to measure the server: node sim.js [players] [seconds] [spread km] [ceiling kB/s]
// Each flies a circle and sends its state eight times a second. FLY_SERVER is the program to start (by default the
// release build: cargo build --release), and its processor time and memory are read from outside. Uses the game's own
// src/net/protocol.js, so it also shows that the two agree. Node 22 or newer, no packages.
import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as P from "../src/net/protocol.js";

const N = +process.argv[2] || 100, SECONDS = +process.argv[3] || 30, SPREAD = +(process.argv[4] ?? 0), HZ = 8;
const exe = fileURLToPath(new URL(`${process.env.CARGO_TARGET_DIR ? "file:///" + process.env.CARGO_TARGET_DIR.replace(/\\/g, "/") : "target"}/release/farwing-server${process.platform === "win32" ? ".exe" : ""}`, import.meta.url));
const [cmd, ...args] = process.env.FLY_SERVER ? process.env.FLY_SERVER.split(" ") : [exe];
const env = { ...process.env, PORT: "0", PER_ADDRESS: "1000", NEW_PER_S: "1000" };
if (process.argv[5]) env.OUT_KB_PER_S = process.argv[5];
const server = spawn(cmd, args, { env, stdio: ["ignore", "pipe", "inherit"] });
const port = await new Promise(ok => server.stdout.on("data", d => { const m = /listening on (\d+)/.exec(d); if (m) ok(+m[1]); }));

// processor seconds used so far and memory held (bytes)
function use() {
    if (process.platform === "win32") {
        const [cpu, rss] = execFileSync("powershell", ["-NoProfile", "-Command", `$p = Get-Process -Id ${server.pid}; "$($p.TotalProcessorTime.TotalSeconds.ToString([cultureinfo]::InvariantCulture)) $($p.WorkingSet64)"`], { encoding: "utf8" }).split(" ");
        return { cpu: +cpu, rss: +rss };
    }
    // (Linux: the 14th and 15th fields of stat are in ticks of a hundredth of a second)
    const f = readFileSync(`/proc/${server.pid}/stat`, "utf8").split(") ")[1].split(" ");
    return { cpu: (+f[11] + +f[12]) / 100, rss: +/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${server.pid}/status`, "utf8"))[1] * 1024 };
}

const KM = 1 / 45.51;   // degrees in a km on this planet
let got = 0, packets = 0, sent = 0, records = 0, welcomed = 0, biggest = 0, bad = 0, on = false;
const bots = [];
for (let i = 0; i < N; i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`), bot = { ws, i, phase: i / N * Math.PI * 2, lat: 14 + (i % 10) / 10 * SPREAD * KM, lon: -10 + Math.floor(i / 10) / 10 * SPREAD * KM };
    ws.binaryType = "arraybuffer";
    ws.onopen = () => ws.send(P.encodeHello({ name: [i % 64, (i * 7) % 64, i % 100], plane: P.PLANES[i % 5], up: {} }));
    ws.onmessage = e => {
        const d = new DataView(e.data);
        if (d.getUint8(0) === P.WELCOME) welcomed++;
        if (!on) return;
        got += d.byteLength; packets++; biggest = Math.max(biggest, d.byteLength);
        if (d.getUint8(0) === P.SNAP) {
            const snap = P.decodeSnap(d);
            records += snap.list.length;
            for (const s of snap.list) if (Math.abs(s.lat - 14) > 3 || snap.now - s.t > 5000 || s.t > snap.now) bad++;
        }
    };
    ws.onclose = e => { if (e.code !== 1000 && e.code !== 1005 && e.code !== 1006) console.log("closed", e.code); };
    bots.push(bot);
}
const began = Date.now();
const fly = setInterval(() => {
    const t = (Date.now() - began) / 1000;
    for (const b of bots) {
        if (b.ws.readyState !== 1) continue;
        const a = b.phase + t * 0.1;   // 600 m circles at 60 m/s
        b.ws.send(P.encodeState({ t: Date.now() - began, lat: b.lat + 0.6 * KM * Math.sin(a), lon: b.lon + 0.6 * KM * Math.cos(a), alt: 120, q: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], v: [60 * Math.cos(a), 0, 60 * Math.sin(a)], rpm: 0.8, flags: P.F.engine, agl: 0 }));
        if (on) sent += P.STATE_BYTES;
    }
}, 1000 / HZ);
await new Promise(ok => setTimeout(ok, 3000));
const from = use(), at = Date.now();
on = true;
await new Promise(ok => setTimeout(ok, SECONDS * 1000));
on = false;
const to = use(), span = (Date.now() - at) / 1000;
const per = v => (v / N / SECONDS).toFixed(0);
console.log(`${N} players (${welcomed} welcomed), ${SECONDS} s, spread ${SPREAD} km`);
console.log(`down per player: ${per(got)} B/s of messages, ${per(packets)} packets/s (with about 70 B of framing, TLS and TCP each: ${per(got + packets * 70)} B/s); biggest ${biggest} B`);
console.log(`up per player:   ${per(sent)} B/s of messages; server total down ${((got + packets * 70) / SECONDS / 1000).toFixed(0)} kB/s`);
console.log(`records per player per second: ${per(records)}; wrong records: ${bad}`);
console.log(`server: ${((to.cpu - from.cpu) / span * 100).toFixed(1)} % of one core, ${(to.rss / 2 ** 20).toFixed(1)} MiB`);
clearInterval(fly);
for (const b of bots) b.ws.close();
server.kill();
process.exit(0);
