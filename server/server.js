// ---------- Fly together: the server ----------
// One world. Players send where they are; several times a second each is sent one packet with the others that matter
// to them. The bytes are the ones of the game's src/net/protocol.js; this file stands alone. Nothing is stored, nothing
// is logged about anybody, and no address is kept beyond the open connection. Nothing a player sends is trusted.
// Settings: README.md beside this file.
import http from "node:http";
import { randomInt } from "node:crypto";
import { pathToFileURL } from "node:url";
import { WebSocketServer } from "ws";

const PROTO = 1, HELLO = 1, STATE = 2, WELCOME = 10, PLAYER = 11, LEFT = 12, SNAP = 13, SKY = 14;
const FULL = 4001, OLD = 4002, BAD = 4003, ADDRESS = 4005;
const HELLO_BYTES = 10, STATE_BYTES = 28, FULL_BYTES = 28, SHORT_BYTES = 16, SNAP_HEAD = 7;
// (any aircraft number below PLANES is relayed: a new aircraft needs no new server)
const F_GROUND = 4, F_HIDDEN = 16;
const PLANES = 32, NAME = [64, 64, 100], RADIUS = 2607594.587617613, RAD = Math.PI / 180;
// who is sent what, by the distance (m): near ones every tick (at most NEAR_MAX of them), middle ones every MID_EVERY
// ticks, the rest every FAR_EVERY ticks in the short form
const NEAR = 4000, MID = 15000, NEAR_MAX = 32, MID_EVERY = 3, FAR_EVERY = 16;
const TICK_HZ = 8, MAX_SPEED = 400, STALE = 3000;
// what a packet costs on the line besides its own bytes (WebSocket, TLS, TCP and IP)
const FRAMING = 70;

export function start(options = {}) {
    const env = process.env;
    const num = (v, d) => v === undefined || v === "" || !Number.isFinite(+v) ? d : +v;
    const port = num(options.port ?? env.PORT, 8080);
    const max = Math.min(250, Math.max(1, num(options.max ?? env.MAX_PLAYERS, 100)));
    const perAddress = Math.max(1, num(options.perAddress ?? env.PER_ADDRESS, 4));
    // the most that is ever sent, all players together (kB/s): 2,000 is at most 5.2 TB in a month of 30 days
    const ceiling = Math.max(1, num(options.outKBs ?? env.OUT_KB_PER_S, 2000)) * 1000;
    const origins = String(options.origins ?? env.ORIGINS ?? "").split(",").map(s => s.trim().replace(/\/$/, "")).filter(Boolean);
    // behind a reverse proxy the address is the last one it added to X-Forwarded-For
    const proxy = options.trustProxy ?? env.TRUST_PROXY === "1";

    const players = new Map();   // id -> player
    const addresses = new Map(); // address -> open connections
    const began = Date.now(), clock = () => (Date.now() - began) >>> 0;

    // the outgoing allowance: filled at the ceiling's rate, at most a second's worth held
    let budget = ceiling, filled = Date.now(), sent = 0, held = 0;
    // (owing: who joins and leaves must be told, so those messages may run up to a second's worth into debt, which the
    // snapshots then wait out)
    function spend(bytes, owing = 0) {
        const now = Date.now();
        budget = Math.min(ceiling, budget + (now - filled) / 1000 * ceiling); filled = now;
        if (budget - bytes < -owing) { held++; return false; }
        budget -= bytes; sent += bytes;
        return true;
    }
    const send = (p, b) => { if (spend(b.length + FRAMING, ceiling)) p.ws.send(b); else p.ws.close(1013, "busy"); };

    // (with no list set, only pages served from this computer)
    const allowed = origin => origins.length ? origins.includes(origin) : !origin || /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin);
    const addressOf = req => {
        const f = proxy && req.headers["x-forwarded-for"];
        return f ? String(f).split(",").pop().trim() : req.socket.remoteAddress || "";
    };

    // ---- the shared sky: the same for all, from the time of day alone ----
    function sky() {
        const s = Date.now() / 1000, hour = (s / 300) % 24, period = Math.floor(s / 1200);
        let h = Math.imul(period ^ 0x5bf03635, 0x85ebca6b) >>> 0;
        h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0; h = (h ^ (h >>> 16)) >>> 0;
        const r = (h % 100) / 100, kind = r < 0.45 ? 0 : r < 0.65 ? 1 : r < 0.87 ? 2 : 3;
        return { period, hour, kind, seed: h % 1000000000, from: (h >>> 7) % 360, spd: (h >>> 17) % 70 };
    }
    function writeSky(b, at, k = sky()) {
        b.writeFloatLE(k.hour, at); b.writeUInt8(k.kind, at + 4); b.writeUInt32LE(k.seed, at + 5); b.writeUInt16LE(k.from, at + 9); b.writeUInt8(k.spd, at + 11);
    }
    let period = sky().period;

    const playerMessage = p => {
        const b = Buffer.allocUnsafe(10);
        b[0] = PLAYER; b[1] = p.id; p.look.copy(b, 2);
        return b;
    };
    const toOthers = (from, b) => { for (const q of players.values()) if (q !== from && q.look) send(q, b); };

    function hello(p, m) {
        const [a, b, c] = [m[2], m[3], m[4]];
        if (a >= NAME[0] || b >= NAME[1] || c >= NAME[2] || m[5] >= PLANES) return p.ws.close(BAD, "bad hello");
        const first = !p.look, now = Date.now();
        // (a new look once in 3 s at most: each one is told to everybody)
        if (!first && now - p.lookAt < 3000) return;
        p.lookAt = now;
        p.look = Buffer.from(m.subarray(2, 10));
        if (first) {
            const w = Buffer.allocUnsafe(17);
            w[0] = WELCOME; w[1] = PROTO; w[2] = p.id; w[3] = max; w[4] = TICK_HZ; writeSky(w, 5);
            send(p, w);
            for (const q of players.values()) if (q !== p && q.look) send(p, playerMessage(q));
        }
        toOthers(p, playerMessage(p));
    }

    function state(p, m) {
        if (!p.look) return;
        const lat = m.readInt32LE(4) / 1e7, lon = m.readInt32LE(8) / 1e7, alt = m.readUInt16LE(12) / 4 - 1000;
        const spd = Math.hypot(m.readInt16LE(20), m.readInt16LE(22), m.readInt16LE(24)) / 50;
        if (Math.abs(lat) > 90 || Math.abs(lon) > 180 || alt > 13000 || spd > MAX_SPEED) return;
        const now = clock(), c = Math.cos(lat * RAD);
        const x = c * Math.cos(lon * RAD), y = Math.sin(lat * RAD), z = -c * Math.sin(lon * RAD);
        if (p.at >= 0) {
            // further than it could have flown: a new start somewhere else, which may be done now and then only
            const far = Math.hypot(x - p.x, y - p.y, z - p.z) * RADIUS;
            if (far > MAX_SPEED * Math.max(0.2, (now - p.at) / 1000) + 300) {
                if (now - p.jumped < 3000) return;
                p.jumped = now;
            }
        }
        // the sample's time on the server's clock: the sender's own clock, moved by the least delay seen (let out
        // slowly, so a clock that runs a little off is followed). This keeps the others' motion even however the
        // packets arrive
        const stamp = m.readUInt16LE(1);
        let t = now;
        if (p.at >= 0 && now - p.at < 30000) {
            t = p.sample + ((stamp - p.stamp) & 0xffff);
            const late = now - t;
            if (late < 0 || late > 1000) t = now; else t += Math.min(late, 2);
        }
        p.stamp = stamp; p.sample = t; p.at = now; p.x = x; p.y = y; p.z = z;
        const r = p.record;
        r[0] = p.id; m.copy(r, 1, 1, STATE_BYTES); r.writeUInt16LE(t & 0xffff, 1);
        // the short form: the nose's heading from the attitude, and the speed
        const s = p.short;
        r.copy(s, 0, 0, 14);
        const big = m[3] & 3, q = [0, 0, 0, 0];
        let sum = 0;
        for (let i = 0, at = 14; i < 4; i++) if (i !== big) { q[i] = m.readInt16LE(at) / 32767 * Math.SQRT1_2; sum += q[i] * q[i]; at += 2; }
        q[big] = Math.sqrt(Math.max(0, 1 - sum));
        // (the nose points along -z turned by the attitude; heading east of north)
        const fx = -2 * (q[0] * q[2] + q[3] * q[1]), fz = -(1 - 2 * (q[0] * q[0] + q[1] * q[1]));
        s[14] = Math.round(Math.atan2(fx, -fz) / (2 * Math.PI) * 256) & 255;
        s[15] = Math.min(255, Math.round(spd / 2));
    }

    let tick = 0, turn = 0;
    const out = Buffer.allocUnsafe(SNAP_HEAD + max * FULL_BYTES), shorts = Buffer.allocUnsafe(max * SHORT_BYTES);
    const near = [], list = [], all = [];
    function step() {
        tick++;
        const now = clock();
        list.length = 0; all.length = 0;
        // who is in the sky: heard of lately, or standing parked with the game put away
        for (const p of players.values()) {
            if (!p.look) continue;
            all.push(p);
            if (p.at < 0) continue;
            const flags = p.record[3];
            if (flags & F_HIDDEN ? !(flags & F_GROUND) : now - p.at > STALE) continue;
            list.push(p);
        }
        // (from a new one each tick: when the ceiling is reached, everyone goes short alike)
        turn++;
        for (let n = 0; n < all.length; n++) {
            const me = all[(n + turn) % all.length];
            if (me.ws.bufferedAmount > 200000) { if (me.ws.bufferedAmount > 2e6) me.ws.terminate(); continue; }
            let nFull = 0, nShort = 0, at = SNAP_HEAD;
            const full = p => { p.record.copy(out, at); at += FULL_BYTES; nFull++; };
            near.length = 0;
            for (const p of list) {
                if (p === me) continue;
                // (before my own first place: everyone as far off)
                const d = me.at < 0 ? Infinity : Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) * RADIUS;
                if (d < NEAR) near.push({ p, d });
                else if (d < MID) { if ((tick + p.id) % MID_EVERY === 0) full(p); }
                else if ((tick + p.id) % FAR_EVERY === 0) { p.short.copy(shorts, nShort * SHORT_BYTES); nShort++; }
            }
            if (near.length > NEAR_MAX) near.sort((a, b) => a.d - b.d);
            for (let i = 0; i < near.length; i++) if (i < NEAR_MAX || (tick + near[i].p.id) % MID_EVERY === 0) full(near[i].p);
            if (!nFull && !nShort) continue;
            const size = at + nShort * SHORT_BYTES;
            if (!spend(size + FRAMING)) continue;
            out[0] = SNAP; out.writeUInt32LE(now, 1); out[5] = nFull; out[6] = nShort;
            shorts.copy(out, at, 0, nShort * SHORT_BYTES);
            // (a copy: the socket may still hold it when the next one is written)
            me.ws.send(Buffer.from(out.subarray(0, size)));
        }
        const k = sky();
        if (k.period !== period) {
            period = k.period;
            const b = Buffer.allocUnsafe(13);
            b[0] = SKY; writeSky(b, 1, k);
            toOthers(null, b);
        }
    }

    const server = http.createServer((req, res) => {
        if (req.url === "/health") {
            res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
            return res.end(JSON.stringify({ ok: true, players: players.size, max, sent, held }));
        }
        res.writeHead(404); res.end();
    });
    server.headersTimeout = 10000; server.requestTimeout = 10000;
    const wss = new WebSocketServer({ server, maxPayload: 64, perMessageDeflate: false, verifyClient: info => allowed(info.origin || "") });
    wss.on("connection", (ws, req) => {
        ws.on("error", () => {});
        const address = addressOf(req), open = addresses.get(address) || 0;
        if (open >= perAddress) return ws.close(ADDRESS, "too many from this address");
        if (players.size >= max) return ws.close(FULL, "full");
        // (a number drawn by chance: it tells nothing about who, when or how many)
        let id = randomInt(1, 256);
        while (players.has(id)) id = randomInt(1, 256);
        const p = { id, ws, look: null, lookAt: 0, at: -1e9, sample: 0, stamp: 0, jumped: -1e9, x: 0, y: 0, z: 0, record: Buffer.alloc(FULL_BYTES), short: Buffer.alloc(SHORT_BYTES), tokens: 40, filled: Date.now(), alive: true, came: Date.now() };
        players.set(id, p);
        addresses.set(address, open + 1);
        ws.on("pong", () => { p.alive = true; });
        ws.on("message", (m, binary) => {
            // at most 20 messages a second on average, 40 at once
            const now = Date.now();
            p.tokens = Math.min(40, p.tokens + (now - p.filled) * 0.02); p.filled = now;
            if (--p.tokens < 0) return ws.terminate();
            // (a game of another version says hello with another number, whatever else it sends)
            if (binary && m.length >= 2 && m[0] === HELLO && m[1] !== PROTO) ws.close(OLD, "reload");
            else if (binary && m.length === STATE_BYTES && m[0] === STATE) state(p, m);
            else if (binary && m.length === HELLO_BYTES && m[0] === HELLO) hello(p, m);
            else ws.close(BAD, "bad message");
        });
        ws.on("close", () => {
            players.delete(id);
            const n = addresses.get(address) - 1;
            if (n > 0) addresses.set(address, n); else addresses.delete(address);
            if (p.look) toOthers(p, Buffer.from([LEFT, id]));
        });
    });

    const ticker = setInterval(step, 1000 / TICK_HZ);
    // connections that have gone quiet, and ones that never said hello
    const beat = setInterval(() => {
        for (const p of players.values()) {
            if (!p.alive || !p.look && Date.now() - p.came > 10000) { p.ws.terminate(); continue; }
            p.alive = false;
            p.ws.ping();
        }
    }, 20000);

    const listening = new Promise(ok => server.listen(port, () => ok(server.address().port)));
    const close = () => new Promise(ok => {
        clearInterval(ticker); clearInterval(beat);
        for (const ws of wss.clients) ws.terminate();
        wss.close(); server.close(() => ok()); server.closeAllConnections();
    });
    return { listening, close, players };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const s = start();
    s.listening.then(port => console.log(`fly-together listening on ${port}`));
    for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => s.close().then(() => process.exit(0)));
}
