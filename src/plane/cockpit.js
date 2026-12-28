// ---------- the detailed cockpits (High and Ultra) ----------
// assets/aircraft/cockpit_<id>.glb: the cabin for a near eye, modelled for the headset game (art/scripts/cockpit_*.py,
// packed for here by cockpit_web.py): a panel with real dials under glass, yokes or sticks, levers, pedals, seats. It is
// fetched when the cockpit view is first asked for, and stands in for the model's own plain interior in that view only.
// Each moving part carries its channels (userData.ch): which reading moves it, about or along which axis, and how far.
// What its pictures don't hold is laid over them here: dust, smears, scratches, faded plastic, worn edges.
import * as THREE from "three";
import { abs, clamp, dot, float, luminance, max, mix, normalGeometry, normalView, normalWorldGeometry, normalize, positionGeometry, positionViewDirection, pow, smoothstep, texture, uv, vec3, vec4 } from "three/tsl";
import { getAsset, listedAsset, wantAsset } from "../assets.js";
import { WEAR } from "../data/wear.js";
import { TIERS } from "../data/surfaces.js";
import { tierOf } from "../render/tier.js";
import { inCraftLight } from "../render/landlight.js";
import { skyUniforms } from "../render/sky.js";
import { around, sides, wearMap } from "../render/wear.js";
import { clamp as clampN } from "../util.js";

const IDS = new Set(["runner", "bush", "twin"]), MADE = {}, ASKED = new Set();
export const hasCockpit = id => IDS.has(id);
const allowed = () => tierOf(TIERS, "surfaces").relief > 0;

// how each kind of surface has aged: fade (sun on plastic and cloth), dust on what faces up, scratches, grime where
// hands go, and polish (matt plastic rubbed smooth)
const AGE = {
    Shell: { fade: 0.3, dust: 0.16, scratch: 0.25, grime: 0.36, polish: 0.1 },
    Seats: { fade: 0.45, dust: 0.25, scratch: 0.15, grime: 0.7, polish: 0.2 },
    Panel: { fade: 0.3, dust: 0.13, scratch: 0.6, lift: 0.034, grime: 0.35, polish: 0.3 },
    Controls: { fade: 0.12, dust: 0.2, scratch: 0.9, grime: 0.55, polish: 0.5 },
    Instruments: { fade: 0.06, dust: 0.1, scratch: 0, grime: 0.12, polish: 0 },
};
function surface(src, kind, light) {
    const K = AGE[kind], m = new THREE.MeshStandardNodeMaterial({ metalness: 1, roughness: 1 }), P = positionGeometry, w = sides(normalize(normalGeometry));
    m.name = src.name;
    for (const t of [src.map, src.normalMap, src.roughnessMap]) if (t) t.anisotropy = 16;
    const a = around(P, w, 0.83), b = around(P.add(1.7), w, 0.29), c = around(P.add(4.1), w, 2.6), up = smoothstep(0.35, 0.95, normalize(normalWorldGeometry).y);
    const orm = src.roughnessMap ? texture(src.roughnessMap, uv()) : vec3(1, 0.55, 0), base0 = texture(src.map, uv()).rgb, L = luminance(base0);
    const fade = up.mul(0.6).add(0.4).mul(c.b.mul(0.8).add(0.3)).mul(K.fade), grime = smoothstep(0.42, 0.95, a.b.mul(0.55).add(c.b.mul(0.45))).mul(K.grime);
    const scr = max(a.r, b.r).mul(smoothstep(0.3, 0.75, c.g)).mul(K.scratch), dust = up.mul(smoothstep(0.25, 0.95, a.b.mul(0.6).add(b.b.mul(0.4))).mul(0.8).add(0.2)).mul(K.dust);
    // (black crackle paint is a dark grey by day)
    let col = mix(max(base0, vec3(K.lift || 0)), vec3(L.mul(1.15).add(0.035)), fade);
    col = mix(col, col.mul(0.42).mul(vec3(1.05, 0.98, 0.86)), grime);
    col = mix(col, col.mul(1.5).add(0.09), scr).mul(vec3(1.07, 1, 0.88));   // (the light in here has come off the seats and the lining: warmer than the sky's)
    m.colorNode = mix(col, vec3(...WEAR.colours.dust), dust.mul(0.55));
    m.roughnessNode = clamp(orm.y.add(dust.mul(0.4)).add(scr.mul(0.2)).sub(smoothstep(0.55, 0.9, b.b).mul(K.polish).mul(0.35)).add(a.b.sub(0.5).mul(0.18)), 0.12, 1);
    m.metalnessNode = orm.z.mul(dust.oneMinus());
    if (src.normalMap) m.normalMap = src.normalMap;
    // the share of the sky each place sees (baked), and the small corners' shade; the eye opens up a little in here
    m.aoNode = (light ? pow(texture(light, uv(1)).r, 0.8).mul(3.1).add(0.55) : float(kind === "Instruments" ? 3.2 : 1.6)).mul(src.roughnessMap ? orm.x : 1);
    // at night the dials are lit from behind the panel's lip
    if (kind === "Instruments") m.emissiveNode = base0.mul(vec3(1, 0.72, 0.42)).mul(skyUniforms.uNight).mul(2.2);
    inCraftLight(m);
    return m;
}
// the panes: clear, with what a season leaves on them, and the sky in them at a glancing angle
function pane(src, gauge) {
    const m = new THREE.MeshPhysicalNodeMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, side: gauge ? THREE.FrontSide : THREE.DoubleSide, forceSinglePass: true });
    const P = positionGeometry, w = sides(normalize(normalGeometry)), a = around(P, w, gauge ? 0.21 : 0.9), b = around(P.add(2.3), w, gauge ? 0.09 : 0.33), fr = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 4);
    const film = smoothstep(0.45, 1, a.b.mul(0.6).add(b.b.mul(0.4))).mul(gauge ? 0.05 : 0.055), scr = max(a.r, b.r).mul(gauge ? 0.05 : 0.09), dirt = film.add(scr);
    m.name = src.name; m.envMapIntensity = gauge ? 0.35 : 0.6;
    m.colorNode = vec3(0.62, 0.6, 0.55); m.roughnessNode = float(0.04).add(dirt.mul(4)).min(0.9);
    m.opacityNode = clamp(fr.mul(gauge ? 0.3 : 0.4).add(dirt).add(0.012), 0, 0.8);
    return m;
}
// (the horizon's ball was modelled facing in: turned to face the pilot)
function faceOut(g) {
    const p = g.attributes.position, n = g.attributes.normal; let d = 0;
    for (let i = 0; i < p.count; i++) d += n.getX(i) * p.getX(i) + n.getY(i) * p.getY(i) + n.getZ(i) * p.getZ(i);
    if (d >= 0) return g;
    g = g.clone();
    const N = g.attributes.normal, I = g.index;
    for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
    for (let i = 0; i < I.count; i += 3) { const a = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, a); }
    return g;
}
function build(id) {
    const g = getAsset(`cockpit.${id}`), light = getAsset(`cockpit.${id}.light`);
    if (!g) return null;
    if (light) { light.flipY = false; light.colorSpace = THREE.NoColorSpace; light.anisotropy = 8; light.needsUpdate = true; }
    wearMap();
    const root = g.scene, moving = [], mats = new Map();
    root.traverse(o => {
        const ch = o.userData.ch;
        if (ch) moving.push({ o, ch: ch.map(c => ({ ...c, axis: new THREE.Vector3(...c.axis) })), q: o.quaternion.clone(), p: o.position.clone() });
        if (!o.isMesh) return;
        if (/_AI_ball$/.test(o.name)) o.geometry = faceOut(o.geometry);
        const kind = /^CK_([A-Za-z]+)_/.exec(o.material.name)[1], still = !!o.geometry.attributes.uv1, key = kind + still;
        if (!mats.has(key)) mats.set(key, /Glass/.test(kind) ? pane(o.material, kind === "GaugeGlass") : surface(o.material, kind, still ? light : null));
        o.material = mats.get(key); o.castShadow = !/Glass|Instruments/.test(kind); o.receiveShadow = !/Glass/.test(kind);
        if (/Glass/.test(kind)) o.renderOrder = kind === "Glass" ? 3 : 2;
    });
    root.userData.live = true;
    return { id, root, moving };
}
const _q = new THREE.Quaternion(), _v = new THREE.Vector3();
function angle(c, v) {
    if (c.table) { const T = c.table; let i = 1; while (i < T.length - 1 && v > T[i][0]) i++; const [a, b] = [T[i - 1], T[i]], k = clampN((v - a[0]) / (b[0] - a[0]), 0, 1); return a[1] + (b[1] - a[1]) * k; }
    return (c.rest_deg || 0) + c.deg_per_unit * v;
}
// each frame of the cockpit view. rig: the aircraft's; on: is the view from the seat; I: the readings by name (null: as
// they were). Returns whether the detailed cockpit is the one shown
export function cockpitFrame(rig, on, I) {
    const id = rig && rig.id, C = id && MADE[id];
    let use = on && hasCockpit(id) && allowed();
    if (use && !C && !ASKED.has(id)) {
        ASKED.add(id);
        listedAsset(`cockpit.${id}`).then(ok => ok && Promise.all([wantAsset(`cockpit.${id}`), wantAsset(`cockpit.${id}.light`)])).then(() => { MADE[id] = build(id); });
    }
    use = use && !!C;
    if (C) {
        if (C.root.parent !== rig.root) rig.root.add(C.root);
        C.root.visible = use;
        if (use && I) for (const { o, ch, q, p } of C.moving) for (const c of ch) {
            let v = I[c.input]; if (!Number.isFinite(v)) v = 0;
            v = clampN(v, c.min ?? -Infinity, c.max ?? Infinity);
            if (c.kind === "translate") o.position.copy(p).add(_v.copy(c.axis).applyQuaternion(q).multiplyScalar((c.rest_m || 0) + c.m_per_unit * v));
            else o.quaternion.copy(q).multiply(_q.setFromAxisAngle(c.axis, angle(c, v) * Math.PI / 180));
        }
    }
    if (rig) for (const o of [rig.cockpit, rig.n.Glass]) if (o) o.visible = !use;
    return use;
}
// the readings, from the flight: st and ctl the physics', kt … roll as the panel is given them
const R = { t: 0, turn: 0, hot: 60, vsi: 0, amps: 6 };
export function readings(st, ctl, cap, kt, alt, fpm, pitch, roll, hdg, dt) {
    const e = 1 - Math.exp(-dt * 3), run = st.fuel > 0, now = new Date(), d = 180 / Math.PI;
    R.turn += (-st.w.y * d - R.turn) * e; R.vsi += (fpm - R.vsi) * e; R.hot += (62 + 30 * st.rpm - R.hot) * dt * 0.02;
    return {
        airspeed_kt: kt, altitude_ft: alt, vertical_speed_fpm: R.vsi, pitch_deg: pitch * d, bank_deg: roll * d, turn_rate_dps: R.turn, lateral_g: -(st.beta || 0) * 0.6, heading_deg: (hdg * d + 360) % 360,
        rpm: run ? 600 + 2100 * st.rpm : 0, oil_temp_c: R.hot, oil_press_psi: run ? 32 + 34 * Math.min(1, st.rpm * 1.6) : 0, cht_c: st.cht, fuel_fraction: st.fuel / cap, amps: run ? R.amps : -8, flap_deg: st.flapPos * 15, trim: st.trim,
        clock_hours: now.getHours() % 12 + now.getMinutes() / 60, clock_minutes: now.getMinutes() + now.getSeconds() / 60, clock_seconds: now.getSeconds(),
        pitch: ctl.e, roll: ctl.a, rudder: ctl.r, brake_left: st.brake ? 1 : 0, brake_right: st.brake ? 1 : 0, throttle: st.thr, prop: 0.92, mixture: 0.95, flap_select: st.flapPos, ignition: 3, fuel_selector: 1,
    };
}
