// ---------- flying together: where the others are ----------
// Each one's last few places as they came (on the planet), put into the frame the game is in now and drawn a little in
// the past, between two of them. When none has come the aircraft goes on for a moment on its last speed, then fades.
// Pure (no DOM, no three.js).
import { PI, datan2, dcos, dsin } from "../world/dmath.js";
import { latLon, localFrame } from "../world/planet.js";
import { mapTurn } from "../world/origin.js";
import { F } from "./protocol.js";

const RAD = PI / 180;
export const unitOf = (lat, lon) => { const c = dcos(lat * RAD); return [c * dcos(lon * RAD), dsin(lat * RAD), -c * dsin(lon * RAD)]; };
// directions turned by t radians about up (world/origin.js mapTurn)
const turnV = (v, t) => { const c = dcos(t), s = dsin(t); return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]; };
const turnQ = (q, t) => { const s = dsin(t / 2), c = dcos(t / 2); return [c * q[0] + s * q[2], c * q[1] + s * q[3], c * q[2] - s * q[0], c * q[3] - s * q[1]]; };

// a place (x, z), velocity and attitude of frame A, told on the planet
export function toPlanet(A, x, z, v, q) {
    const u = A.toUnit(x, z), ll = latLon(u), t = mapTurn(A, localFrame(u), x, z);
    return { lat: ll.lat, lon: ll.lon, v: turnV(v, t), q: turnQ(q, t) };
}
// a sample off the wire, in frame B; null when it is too far round the planet for that frame to hold it
export function fromPlanet(B, s) {
    const u = unitOf(s.lat, s.lon), a = B.anchor;
    if (u[0] * a[0] + u[1] * a[1] + u[2] * a[2] < 0.3) return null;
    const p = B.fromUnit(u), t = mapTurn(localFrame(u), B, 0, 0);
    return { x: p.x, y: s.alt, z: p.z, v: turnV(s.v, t), q: turnQ(s.q, t) };
}

export class Peer {
    constructor(id) {
        this.id = id; this.name = null; this.plane = "runner"; this.up = {}; this.samples = [];
        this.pos = [0, 0, 0]; this.v = [0, 0, 0]; this.q = [0, 0, 0, 1]; this.flags = 0; this.agl = 0; this.rpm = 0; this.alpha = 0; this.dist = Infinity; this.has = false;
    }
    add(s) {
        const last = this.samples[this.samples.length - 1];
        if (last) {
            const dt = (s.t - last.t) / 1000;
            if (dt <= 0) return;
            // a new start somewhere else: nothing to move smoothly from
            const far = Math.hypot((s.lat - last.lat) * 45500, (s.lon - last.lon) * 45500 * dcos(s.lat * RAD), s.alt - last.alt);
            if (far > 400 * dt + 200) this.samples.length = 0;
        }
        this.samples.push(s);
        if (this.samples.length > 12) this.samples.shift();
    }
    // where it was at server time T (ms), in frame `frame` (number `no`); false when there is nothing to draw
    at(T, frame, no) {
        const S = this.samples;
        this.has = false;
        if (!S.length) return false;
        let i = S.length - 1;
        while (i > 0 && S[i - 1].t >= T) i--;
        const b = S[i], a = i > 0 && b.t > T ? S[i - 1] : b;
        for (const s of [a, b]) if (s.no !== no) { s.no = no; s.here = fromPlanet(frame, s); }
        const A = a.here, B = b.here;
        if (!A || !B) return false;
        const P = this.pos, V = this.v, Q = this.q, last = S[S.length - 1];
        // fading: a while after the last word of it (longer for the far ones, told seldom, and for one parked, which tells
        // only once a second), unless it stands put away
        const parked = (last.flags & F.hidden) && (last.flags & F.ground), quiet = (T - last.t) / 1000, hold = last.full && !(last.flags & F.parked) ? 1.5 : 5;
        this.alpha = parked ? 1 : Math.max(0, Math.min(1, 1 - (quiet - hold) / 1.5));
        if (this.alpha <= 0) return false;
        if (a !== b) {
            // between two: a cubic through both places with their speeds
            const h = (b.t - a.t) / 1000, k = Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t))), k2 = k * k, k3 = k2 * k;
            const h00 = 2 * k3 - 3 * k2 + 1, h10 = (k3 - 2 * k2 + k) * h, h01 = -2 * k3 + 3 * k2, h11 = (k3 - k2) * h;
            const pa = [A.x, A.y, A.z], pb = [B.x, B.y, B.z];
            for (let c = 0; c < 3; c++) {
                // (samples far apart carry speeds that say little of the way between)
                P[c] = h < 1 ? h00 * pa[c] + h10 * A.v[c] + h01 * pb[c] + h11 * B.v[c] : pa[c] + (pb[c] - pa[c]) * k;
                V[c] = A.v[c] + (B.v[c] - A.v[c]) * k;
            }
            const sign = A.q[0] * B.q[0] + A.q[1] * B.q[1] + A.q[2] * B.q[2] + A.q[3] * B.q[3] < 0 ? -1 : 1;
            for (let c = 0; c < 4; c++) Q[c] = A.q[c] + (B.q[c] * sign - A.q[c]) * k;
        } else {
            // past the last one: on along its speed, for a short way
            const e = parked ? 0 : Math.max(0, Math.min(last.full ? 1 : 4, (T - b.t) / 1000));
            P[0] = B.x + B.v[0] * e; P[1] = B.y + B.v[1] * e; P[2] = B.z + B.v[2] * e;
            for (let c = 0; c < 3; c++) V[c] = parked ? 0 : B.v[c];
            for (let c = 0; c < 4; c++) Q[c] = B.q[c];
        }
        const l = Math.hypot(Q[0], Q[1], Q[2], Q[3]) || 1;
        for (let c = 0; c < 4; c++) Q[c] /= l;
        const now = a !== b && T - a.t < b.t - T ? a : b;
        this.flags = now.flags; this.agl = now.agl; this.rpm = now.rpm;
        this.has = true;
        return true;
    }
    // on the ground: on this game's own ground, so that wheels neither sink nor float. ground(x, z): its height.
    // (not where the two disagree widely: ground not made yet here, a cave)
    settle(ground) {
        if (!(this.flags & F.ground)) return;
        const y = ground(this.pos[0], this.pos[2]) + this.agl;
        if (Math.abs(y - this.pos[1]) < 8) { this.pos[1] = y; this.v[1] = 0; }
    }
}

// the others on the maps (ui/map.js, ui/atlas.js), filled each frame: x, z in the game's frame, hx, hz in the home frame
export const DOTS = [];
export const heading = q => datan2(-2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
