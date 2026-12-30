// Simulated players, to measure the server: node sim.js [players] [seconds] [spread km] [ceiling kB/s]
// Each flies a circle and sends its state eight times a second. The server runs in a process of its own here, so its
// processor use is measured alone. Uses the game's own src/net/protocol.js, so it also shows that the two agree.
import { fork } from "node:child_process";
import WebSocket from "ws";
import * as P from "../src/net/protocol.js";

if (process.env.SIM_SERVER) {
    const { start } = await import("./server.js");
    const s = start({ port: 0, perAddress: 1000, outKBs: process.env.SIM_CEILING });
    s.listening.then(port => process.send({ port }));
    let from = process.cpuUsage(), at = Date.now();
    process.on("message", m => {
        if (m === "reset") { from = process.cpuUsage(); at = Date.now(); }
        if (m === "use") { const u = process.cpuUsage(from); process.send({ cpu: (u.user + u.system) / 1000 / (Date.now() - at), rss: process.memoryUsage().rss }); }
        if (m === "stop") s.close().then(() => process.exit(0));
    });
} else {
    const N = +process.argv[2] || 100, SECONDS = +process.argv[3] || 30, SPREAD = +(process.argv[4] ?? 0), HZ = 8;
    const server = fork(new URL(import.meta.url), { env: { ...process.env, SIM_SERVER: "1", SIM_CEILING: process.argv[5] || "" } });
    const next = () => new Promise(ok => server.once("message", ok));
    const { port } = await next();
    const KM = 1 / 45.51;   // degrees in a km on this planet
    let got = 0, packets = 0, sent = 0, records = 0, welcomed = 0, biggest = 0, bad = 0, on = false;
    const bots = [];
    for (let i = 0; i < N; i++) {
        const ws = new WebSocket(`ws://127.0.0.1:${port}`), bot = { ws, i, phase: i / N * Math.PI * 2, lat: 14 + (i % 10) / 10 * SPREAD * KM, lon: -10 + Math.floor(i / 10) / 10 * SPREAD * KM };
        ws.binaryType = "arraybuffer";
        ws.on("open", () => ws.send(P.encodeHello({ name: [i % 64, (i * 7) % 64, i % 100], plane: P.PLANES[i % 5], up: {} })));
        ws.on("message", data => {
            const d = new DataView(data);
            if (d.getUint8(0) === P.WELCOME) welcomed++;
            if (!on) return;
            got += d.byteLength; packets++; biggest = Math.max(biggest, d.byteLength);
            if (d.getUint8(0) === P.SNAP) {
                const snap = P.decodeSnap(d);
                records += snap.list.length;
                for (const s of snap.list) if (Math.abs(s.lat - 14) > 3 || snap.now - s.t > 5000 || s.t > snap.now) bad++;
            }
        });
        ws.on("close", c => { if (c !== 1005 && c !== 1006) console.log("closed", c); });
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
    on = true; server.send("reset");
    await new Promise(ok => setTimeout(ok, SECONDS * 1000));
    on = false; server.send("use");
    const use = await next();
    const per = v => (v / N / SECONDS).toFixed(0);
    console.log(`${N} players (${welcomed} welcomed), ${SECONDS} s, spread ${SPREAD} km`);
    console.log(`down per player: ${per(got)} B/s of messages, ${per(packets)} packets/s (with about 70 B of framing, TLS and TCP each: ${per(got + packets * 70)} B/s); biggest ${biggest} B`);
    console.log(`up per player:   ${per(sent)} B/s of messages; server total down ${((got + packets * 70) / SECONDS / 1000).toFixed(0)} kB/s`);
    console.log(`records per player per second: ${per(records)}; wrong records: ${bad}`);
    console.log(`server: ${(use.cpu * 100).toFixed(1)} % of one core, ${(use.rss / 2 ** 20).toFixed(0)} MiB`);
    clearInterval(fly);
    for (const b of bots) b.ws.terminate();
    server.send("stop");
}
