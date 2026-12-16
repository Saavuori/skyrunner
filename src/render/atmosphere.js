// ---------- the atmosphere: sunlight through air, worked out on the CPU ----------
// A physically based sky in the manner of Hillaire's ("A Scalable and Production Ready Sky and Atmosphere Rendering
// Technique", 2020): Rayleigh scattering by the air (blue), Mie scattering by haze (white, bright round the sun) and
// ozone absorption (which keeps the twilight sky blue), over a planet of the real size. Two look-up tables are worked
// out here in plain JavaScript, so they are the same on WebGPU and WebGL 2 and cost the GPU one texture read:
//   - the transmittance: how much sunlight is left after crossing the air from a height at an angle (it colours the
//     sun, its light and the clouds: white at noon, gold, then red at sunset);
//   - the sky view: the sky's colour in every direction seen from the camera's height, by the angle from the sun's
//     azimuth and the height above the horizon (finer near the horizon, where the colour changes fastest), already
//     turned into the colours shown (exposed for the time of day, rolled off, sRGB), as the rest of the game mixes
//     its haze in shown colours (render/sky.js).
// Multiple scattering is a cheap isotropic term (a fraction of the single scattering's light), not Hillaire's table.
// Visual only (not the world's shape), so ordinary Math is fine here. Numbers: ATMOSPHERE in src/data/weather.js.
import { ATMOSPHERE as A } from "../data/weather.js";

const TW = 64, TH = 32;   // transmittance table: cos(zenith) × height
const tr = new Float32Array(TW * TH * 3);
let mieK = 1;              // how hazy (the weather's turbidity scales the Mie density)

// distance along a ray from height r (from the planet's centre) at cos(zenith) mu to a sphere of radius R; -1 if none
function toSphere(r, mu, R) {
    const b = r * mu, c = r * r - R * R, disc = b * b - c;
    if (disc < 0) return -1;
    const s = Math.sqrt(disc), t1 = -b - s, t2 = -b + s;
    return t1 > 0 ? t1 : t2 > 0 ? t2 : -1;
}
// extinction (per metre, RGB) at height h, into out
function extinction(h, out) {
    const r = Math.exp(-h / A.rayleighH), m = Math.exp(-h / A.mieH) * mieK, o = Math.max(0, 1 - Math.abs(h - A.ozoneC) / A.ozoneW);
    for (let i = 0; i < 3; i++) out[i] = (A.rayleigh[i] * r + (A.mie + A.mieAbs) * m + A.ozone[i] * o) * 1e-6;
    return out;
}
const _e = [0, 0, 0];
function bakeTransmittance() {
    const Rg = A.Rg, Rt = A.Rt;
    for (let j = 0; j < TH; j++) {
        const h = (j / (TH - 1)) ** 2 * (Rt - Rg), r = Rg + h;
        for (let i = 0; i < TW; i++) {
            const mu = i / (TW - 1) * 2 - 1, k = (j * TW + i) * 3;
            // rays into the ground see no sun
            if (toSphere(r, mu, Rg) > 0) { tr[k] = tr[k + 1] = tr[k + 2] = 0; continue; }
            const L = toSphere(r, mu, Rt), N = 40, od = [0, 0, 0];
            for (let s = 0; s < N; s++) {
                const t = (s + 0.5) / N * L, hh = Math.sqrt(r * r + t * t + 2 * r * t * mu) - Rg;
                extinction(Math.max(0, hh), _e);
                for (let c = 0; c < 3; c++) od[c] += _e[c] * L / N;
            }
            for (let c = 0; c < 3; c++) tr[k + c] = Math.exp(-od[c]);
        }
    }
}
// sunlight left at height h (m) with the sun at cos(zenith) mu: RGB into out (bilinear in the table)
export function transmittance(h, mu, out = [0, 0, 0]) {
    const x = Math.min(Math.max((mu + 1) / 2, 0), 1) * (TW - 1), y = Math.sqrt(Math.min(Math.max(h / (A.Rt - A.Rg), 0), 1)) * (TH - 1);
    const i = Math.min(Math.floor(x), TW - 2), j = Math.min(Math.floor(y), TH - 2), fx = x - i, fy = y - j;
    for (let c = 0; c < 3; c++) {
        const a = tr[(j * TW + i) * 3 + c], b = tr[(j * TW + i + 1) * 3 + c], d = tr[((j + 1) * TW + i) * 3 + c], e = tr[((j + 1) * TW + i + 1) * 3 + c];
        out[c] = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
    }
    return out;
}
// the haze: 1 is clear air; the weather raises it (data/weather.js, turb)
export function setTurbidity(k) { if (Math.abs(k - mieK) < 1e-4 && tr[TW * TH * 3 - 1]) return; mieK = k; bakeTransmittance(); }
bakeTransmittance();

// the colour of the multiply scattered light: the sky's blue, not the sun's white
const MS = A.rayleigh.map(b => 0.35 + 0.65 * b / A.rayleigh[1]);
const phaseR = c => 3 / (16 * Math.PI) * (1 + c * c);
const phaseM = (c, g) => { const g2 = g * g; return 3 / (8 * Math.PI) * (1 - g2) * (1 + c * c) / ((2 + g2) * Math.pow(1 + g2 - 2 * g * c, 1.5)); };

// the sky view table's size and its rows: v in [0, 1] → elevation above the horizon, finer near it (Hillaire's
// mapping, upper half: below the horizon the game draws the sea, and render/sky.js fades to the ground's colour)
export const SV = { W: 64, H: 48 };
export const rowElev = v => v * v * Math.PI / 2;
// the sky's light (RGB radiance, for a sun of 1) seen from height camH (m) in the direction at elevation el and at
// angle az from the sun's azimuth, with the sun at elevation sunEl (radians), into out
const _t = [0, 0, 0], _s = [0, 0, 0];
export function skyRadiance(camH, el, az, sunEl, out = [0, 0, 0], steps = 24) {
    const Rg = A.Rg, Rt = A.Rt, r = Rg + Math.max(1, camH);
    const dy = Math.sin(el), dh = Math.cos(el), dx = dh * Math.cos(az), dz = dh * Math.sin(az);
    const sy = Math.sin(sunEl), sx = Math.cos(sunEl);
    const cosT = dx * sx + dy * sy, pr = phaseR(cosT), pm = phaseM(cosT, A.mieG);
    const tG = toSphere(r, dy, Rg), tT = toSphere(r, dy, Rt), ground = tG > 0, L = ground ? tG : tT;
    out[0] = out[1] = out[2] = 0;
    if (L <= 0) return out;
    const view = [1, 1, 1];
    let t0 = 0;
    for (let s = 0; s < steps; s++) {
        // samples bunched near the camera, where the air is dense
        const t1 = ((s + 1) / steps) ** 2 * L, dt = t1 - t0, t = (t0 + t1) / 2; t0 = t1;
        const px = t * dx, py = r + t * dy, pz = t * dz, pr2 = Math.sqrt(px * px + py * py + pz * pz), h = Math.max(0, pr2 - Rg);
        // the sun's height seen from the sample (the planet curves under it)
        const mu = (px * sx + py * sy) / pr2;
        transmittance(h, mu, _t);
        // the second and later bounces come from the whole sky, which is lit while the sun is up there: blue light
        // (the air's own colour), fading as the sun goes down, so the shadow of the earth stays blue at dusk
        const ms = A.ms * Math.min(1, Math.max(0, (mu + 0.12) / 0.4)) / (4 * Math.PI);
        const dR = Math.exp(-h / A.rayleighH), dM = Math.exp(-h / A.mieH) * mieK;
        extinction(h, _e);
        for (let c = 0; c < 3; c++) {
            const sR = A.rayleigh[c] * 1e-6 * dR, sM = A.mie * 1e-6 * dM;
            // single scattering towards the camera, plus multiple scattering as a fraction of the light that came in
            const S = _t[c] * (sR * pr + sM * pm) + (sR + sM) * ms * MS[c] * Math.sqrt(_t[c]);
            const ex = Math.exp(-_e[c] * dt);
            out[c] += view[c] * S * (1 - ex) / _e[c];
            view[c] *= ex;
        }
    }
    if (ground) {
        // the ground (mostly sea) beyond the horizon, lit by the sun through the air
        const gx = L * dx, gy = r + L * dy, gz = L * dz, gr = Math.hypot(gx, gy, gz), mu = (gx * sx + gy * sy) / gr;
        transmittance(0, mu, _s);
        for (let c = 0; c < 3; c++) out[c] += view[c] * _s[c] * Math.max(0, mu) * A.ground / Math.PI;
    }
    return out;
}
