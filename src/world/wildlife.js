import * as THREE from "three";
import { attribute, cameraPosition, cos, cross, float, fract, length, max, mix, normalize, positionLocal, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "../render/uniforms.js";
import { wantAsset } from "../assets.js";
import { lin } from "../render/graphics.js";
import { rng } from "../util.js";
import { lakeOut, onStrip, woodsAt } from "./epic.js";
import { landKind } from "./land.js";
const LA = {};
import { lightAt, tallHaze } from "./epicland.js";
import { st } from "../flight/physics.js";
import { clock } from "./daytime.js";
import { isMade, made3 } from "./islemodels.js";
import { FLUSH, makeFlock, stepFlock } from "../life/flocks.js";

// ---------- the authored islands' animals ----------
// An island's `life` list (src/data/epic.js) says which animals live where and how they move. Each entry is one instanced
// draw of a model from the pack (assets/epic/props.glb, made from art/export/quest/props by art/scripts/epic/pack.py); the
// vertex shader moves them (round their rings, across the water, wings beating, necks down to graze), so hundreds of
// birds cost the processor nothing. Those with `stir` scatter up and outwards as the aircraft comes near and settle again.
// Those that "flush" roost in the trees or stand in the shallows and go up together as the aircraft comes (src/life/flocks.js).
// The great animals are apart from these: src/life/.

// ---------- the pack: every small model by name, each one geometry with its moving parts marked ----------
// aPart: the part's hinge (x, y, z, in the model) and what it is: 0 body, 1 a left wing, 2 a right wing, 3 a neck, 4 a tail
let pack = null, wanting = null;
export const packReady = () => pack;
export function wantPack() {
    return wanting || (wanting = Promise.all([wantAsset("epic.props"), wantAsset("epic.props.color")]).then(([g, color]) => {
        if (!g || !color) return null;
        color.flipY = false; color.wrapS = color.wrapT = THREE.RepeatWrapping; color.anisotropy = 4; color.needsUpdate = true;
        const models = {}, KIND = { wing_L: 1, wing_R: 2, neck: 3, tail: 4 };
        for (const root of g.scene.children) {
            const pos = [], nrm = [], uvs = [], col = [], part = [], idx = [], m = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3();
            root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert();
            root.traverse(o => {
                if (!o.isMesh) return;
                m.multiplyMatrices(inv, o.matrixWorld);
                const A = o.geometry.attributes, base = pos.length / 3, name = (o.name || "").replace(/^.*__/, "").replace(/_\d+$/, ""), kind = KIND[name] || KIND[(o.parent.name || "").replace(/^.*__/, "")] || 0, h = new THREE.Vector3().setFromMatrixPosition(m);
                for (let i = 0; i < A.position.count; i++) {
                    v.fromBufferAttribute(A.position, i).applyMatrix4(m); n.fromBufferAttribute(A.normal, i).transformDirection(m);
                    pos.push(v.x, v.y, v.z); nrm.push(n.x, n.y, n.z); uvs.push(A.uv.getX(i), A.uv.getY(i));
                    col.push(A.color ? A.color.getX(i) : 1, A.color ? A.color.getY(i) : 1, A.color ? A.color.getZ(i) : 1); part.push(h.x, h.y, h.z, kind);
                }
                for (let i = 0; i < o.geometry.index.count; i++) idx.push(o.geometry.index.getX(i) + base);
            });
            const q = new THREE.BufferGeometry();
            q.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute("normal", new THREE.Float32BufferAttribute(nrm, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
            q.setAttribute("aCol", new THREE.Float32BufferAttribute(col, 3)); q.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 4)); q.setIndex(idx); q.computeBoundingSphere();
            models[root.name] = q;
        }
        return pack = { models, color };
    }));
}
// the pack's picture times the vertex colour (and a tint)
export const packColour = tint => texture(pack.color, uv()).mul(vec4(attribute("aCol", "vec3").mul(tint || vec3(1)), 1));

const uT = uniform(0);
// aI: where (x, y, z) and heading; aJ: ring or reach (m), phase, speed (m/s), size
function lifeMaterial(V, L, U) {
    const I = attribute("aI", "vec4"), Jn = attribute("aJ", "vec4"), P = attribute("aPart", "vec4"), p0 = attribute("position", "vec3"), n0 = attribute("normal", "vec3");
    const ph = Jn.y, size = Jn.w, ring = Jn.x, is = v => float(1).sub(P.w.sub(v).abs().min(1)), wing = is(1).sub(is(2)), t = uT;
    // the moving parts, about their hinges
    let p = p0, n = n0;
    const turnZ = (v, a) => vec3(v.x.mul(cos(a)).sub(v.y.mul(sin(a))), v.x.mul(sin(a)).add(v.y.mul(cos(a))), v.z), turnX = (v, a) => vec3(v.x, v.y.mul(cos(a)).sub(v.z.mul(sin(a))), v.y.mul(sin(a)).add(v.z.mul(cos(a))));
    const beat = L.move === "flutter" ? 21 : L.model === "songbird" ? 17 : L.model === "eagle_soaring" ? 1.1 : L.model === "turtle_swimming" ? 1.5 : 6.5, amp = L.move === "flutter" ? 1.1 : L.model === "eagle_soaring" ? 0.1 : 0.55;
    // (gulls glide between a few beats)
    const beats = L.model === "gull_flying" ? smoothstep(-0.2, 0.5, sin(t.mul(0.7).add(ph.mul(2)))) : float(1);
    // a flushed flock: how far this one is from its roost (life/flocks.js aloft, the same sums); at roost the wings are folded down
    const flush = L.move === "flush", own = fract(ph.mul(7.31)), out = flush ? smoothstep(0, 1, U.up.sub(own.mul(FLUSH.spread)).div(FLUSH.rise)).mul(smoothstep(0, 1, U.down.sub(own.mul(FLUSH.spread)).div(FLUSH.settle)).oneMinus()) : null;
    let flap = sin(t.mul(beat).add(ph.mul(9))).mul(amp).mul(beats).add(0.12);
    if (flush) flap = mix(float(-1.35), flap, smoothstep(0, 0.2, out));
    flap = flap.mul(wing);
    p = P.xyz.add(turnZ(p.sub(P.xyz), flap)); n = turnZ(n, flap);
    const crop = is(3).mul(sin(t.mul(0.9).add(ph)).mul(0.1).sub(smoothstep(0.86, 0.97, sin(t.mul(0.13).add(ph.mul(3)))).mul(1.0)));
    p = P.xyz.add(turnX(p.sub(P.xyz), crop)); n = turnX(n, crop);
    // where the animal is, which way it goes and how it leans
    let at = I.xyz, hd = I.w, bank = float(0);
    if (L.move === "circle") {
        const k = U.stir, r = ring.mul(k.mul(1.6).add(1)), a = ph.add(t.mul(Jn.z).div(ring)), wob = sin(t.mul(0.31).add(ph.mul(5)));
        at = at.add(vec3(cos(a).mul(r), wob.mul(4).add(k.mul(26).mul(sin(ph.mul(17)).mul(0.5).add(1))), sin(a).mul(r))); hd = a.negate(); bank = float(-0.3);
    } else if (flush) {
        // up from its own roost, out into a turning flock over the place, and down again: nose along its way once it is off
        const a = ph.add(t.mul(Jn.z).div(ring)), round_ = vec3(U.mid.x.add(cos(a).mul(ring)), U.mid.y.add(fract(ph.mul(3.17)).mul(L.y[1] - L.y[0]).add(L.y[0])).add(sin(t.mul(0.7).add(ph.mul(5))).mul(3)), U.mid.z.add(sin(a).mul(ring)));
        at = mix(I.xyz, round_, out).add(vec3(0, sin(out.mul(3.14159)).mul(9), 0)); hd = out.greaterThan(0.12).select(a.negate(), I.w); bank = out.mul(-0.3);
    } else if (L.move === "stream") {
        // out of a hole in the ground, round and round and up, and away to `to` in one long turning ribbon
        const k = fract(ph.div(6.2832).add(t.mul(L.speed / 5200))), up = smoothstep(0, 0.34, k), gone = smoothstep(0.26, 1, k), a = k.mul(46).add(ph.mul(0.6)), wide = ring.mul(up.mul(0.8).add(0.5)).mul(gone.mul(1.6).add(1)), T = vec3(L.to[0] - L.at[0], L.to[1] - L.y[1], L.to[2] - L.at[1]);
        at = vec3(I.x, L.y[0], I.z).add(vec3(cos(a).mul(wide), up.mul(L.y[1] - L.y[0]).add(sin(ph.mul(9)).mul(14)), sin(a).mul(wide))).add(T.mul(gone)).add(vec3(0, sin(gone.mul(9)).mul(26), 0)); hd = a.negate(); bank = float(-0.4);
    } else if (L.move === "leap") {
        // a school round its ring together, each out of the water and in again: up over a third of the way, nose along the arc
        const a = ph.mul(0.1).add(t.mul(L.speed / L.ring[1])), k = sin(t.mul(1.15).add(ph.mul(11))); at = at.add(vec3(cos(a).mul(ring), k.mul(2.1).sub(1), sin(a).mul(ring))); hd = a.negate();
        p = turnX(p, cos(t.mul(1.15).add(ph.mul(11))).mul(0.75)); n = turnX(n, cos(t.mul(1.15).add(ph.mul(11))).mul(0.75));
    } else if (L.move === "swim") { const a = ph.add(t.mul(Jn.z).div(ring)); at = at.add(vec3(cos(a).mul(ring), sin(t.mul(1.3).add(ph)).mul(0.02), sin(a).mul(ring))); hd = a.negate(); }
    else if (L.move === "flutter") { at = at.add(vec3(sin(t.mul(0.5).add(ph)).mul(ring).add(sin(t.mul(2.3).add(ph.mul(4))).mul(0.4)), sin(t.mul(1.7).add(ph.mul(3))).mul(0.5), cos(t.mul(0.43).add(ph.mul(2))).mul(ring))); hd = t.mul(0.5).add(ph.mul(3)); }
    else if (L.move === "crawl") { const a = sin(t.mul(0.4).add(ph)); at = at.add(vec3(cos(I.w).mul(a), 0, sin(I.w).negate().mul(a)).mul(ring)); }
    const lean = turnZ(p.mul(size), bank), c = cos(hd), s = sin(hd), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0, side: L.move === "flutter" ? THREE.DoubleSide : THREE.FrontSide });
    // gone beyond `far`, shrinking as they go
    const show = smoothstep(U.far, U.far.mul(0.85), length(cameraPosition.sub(at)));
    m.positionNode = at.add(turn(lean).mul(show));
    const col = isMade(L.model) ? attribute("aCol", "vec3") : packColour(L.tint ? (h => vec3(h.r, h.g, h.b).mul(1.6))(lin(L.tint)) : null);
    m.colorNode = vec4(col.rgb.mul(varying(lightAt(V.U, at.xz))), 1);
    if (L.model === "ray") m.side = THREE.DoubleSide;
    if (L.move === "flutter") { m.alphaTest = 0.5; m.opacityNode = col.a; }
    m.normalNode = varying(cameraViewDir(turn(turnZ(n, bank))));
    m.hazeNode = tallHaze;
    return m;
}
import { cameraViewMatrix } from "three/tsl";
const cameraViewDir = v => normalize(cameraViewMatrix.mul(vec4(v, 0)).xyz);

// where each of an entry's animals is: on the ground it asks for, in the air, or on the water
function placeAll(V, L, seed) {
    const C = V.isle.C, r = rng(seed), out = [], W = L.where;
    // (things that never move: one so far from the one before, or strewn about)
    if (L.move === "still" && (L.line || L.n === 1)) { for (let i = 0; i < L.n; i++) { const x = L.at[0] + (L.line ? L.line[0] * i : 0), z = L.at[1] + (L.line ? L.line[1] * i : 0); out.push([x + V.isle.X, C.ground(x, z) - 0.05, z + V.isle.Z, L.line ? r() * 0.5 : 0, 1, 0, 1, L.size || 1]); } return out; }
    // (along a winding water's edge, in clumps: rim is the lake's id)
    if (L.rim) {
        const l = C.lakes.find(q => q.id === L.rim) || C.rivers.find(q => q.id === L.rim), B = l.P.box, m = (l.rmax || 40) * 1.4 + 10;
        const outBy = (x, z) => { if (l.rmax !== undefined) return lakeOut(l, x, z, 40); const q = C.riverAt(l, x, z); return q.d - q.w; };
        for (let tries = 0; out.length < L.n && tries < L.n * 90; tries++) {
            const x = B[0] - m + r() * (B[2] - B[0] + 2 * m), z = B[1] - m + r() * (B[3] - B[1] + 2 * m), s = outBy(x, z), g = C.ground(x, z), level = l.rmax !== undefined ? l.level : C.riverAt(l, x, z).level;
            if (s < -4 || s > 5 || g < level - 1.1 || g > level + 0.9) continue;
            for (let k = 0; k < 7 && out.length < L.n; k++) { const a = x + (r() - 0.5) * 9, b = z + (r() - 0.5) * 9, h = C.ground(a, b); if (h > level - 1.1 && h < level + 0.9) out.push([a + V.isle.X, h - 0.05, b + V.isle.Z, r() * 6.28, 1, r() * 6.28, 1, (L.size || 1) * (0.7 + r() * 0.7)]); }
        }
        return out;
    }
    // (tufts in patches on flat ground: r m round at)
    if (L.move === "still" && L.patch) {
        for (let tries = 0; out.length < L.n && tries < L.n * 8; tries++) {
            const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + Math.cos(a) * d, z = L.at[1] + Math.sin(a) * d;
            for (let k = 0, n = 2 + (r() * L.patch | 0); k < n && out.length < L.n; k++) { const u = x + (r() - 0.5) * 16, v = z + (r() - 0.5) * 16, h = C.ground(u, v); if (C.water(u, v) !== null || h < 2.5 || h > 24 || onStrip(C, u, v) || Math.abs(C.ground(u + 3, v) - h) > 0.5 || Math.abs(C.ground(u, v + 3) - h) > 0.5) continue; out.push([u + V.isle.X, h - 0.03, v + V.isle.Z, r() * 6.28, 1, r() * 6.28, 1, (L.size || 1) * (0.6 + r() * 0.8)]); }
        }
        return out;
    }
    for (let tries = 0; out.length < L.n && tries < L.n * 260; tries++) {
        const a = r() * 6.2832, d = Math.sqrt(r()) * L.r, x = L.at[0] + Math.cos(a) * d, z = L.at[1] + Math.sin(a) * d, ph = r() * 6.2832, size = (L.size || 1) * (0.85 + r() * 0.3), wl = C.water(x, z);
        let y = Math.max(0, C.ground(x, z)), hd = r() * 6.2832, reach = 1;
        if (L.move === "flush") {
            reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]);
            // (in the trees, or wading: where there is a tree's height to sit at, or water shallow enough to stand in)
            if (L.roost === "water") { if (wl === null || wl - C.ground(x, z) > 0.9) continue; y = wl - 0.15; }
            else { if (wl !== null) continue; y += L.roost[0] + r() * (L.roost[1] - L.roost[0]); }
        }
        else if (L.move === "circle" || L.move === "stream") { reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); y = (L.abs ? 0 : y) + L.y[0] + r() * (L.y[1] - L.y[0]); }
        else if (L.move === "leap" || (L.move === "swim" && L.sea)) { const h = C.ground(x, z); if (h > (L.sea || -5) || (L.move === "swim" && h < (L.floor || -7))) continue; y = L.move === "leap" ? 0 : -0.35; reach = L.ring[0] + r() * (L.ring[1] - L.ring[0]); }
        // out in the shallows, in water one can see down into
        else if (L.move === "swim" && W === "sea") { const h = C.ground(x, z); if (h > -1.2 || wl !== null) continue; y = -0.45; reach = 6 + r() * 22; }
        else if (L.move === "still") { if (wl !== null || y < 0.5) continue; }
        else if (L.move === "swim") { if (wl === null || wl - C.ground(x, z) < 1) continue; y = wl; reach = 3 + r() * 9; }
        else if (L.move === "flutter") { if (wl !== null) continue; y += L.y[0] + r() * (L.y[1] - L.y[0]); reach = 1 + r() * 4; }
        else {
            const gx = (C.ground(x + 2, z) - C.ground(x - 2, z)) / 4, gz = (C.ground(x, z + 2) - C.ground(x, z - 2)) / 4, up = 1 / Math.sqrt(1 + gx * gx + gz * gz), h = C.ground(x, z);
            if (W === "shore") { if (wl === null || wl - h > 0.32 || wl - h < 0.02) continue; }
            else if (W === "beach") { if (h < 0.15 || h > 1.9) continue; }
            else if (wl !== null || h < 2 || up < 0.93 || woodsAt(C, x, z, h, up) > 0.35 || (C.D.look && landKind(C.land.at(x, z, LA)) !== "grass")) continue;
            reach = 1.5;
        }
        out.push([x + V.isle.X, y, z + V.isle.Z, hd, reach, ph, (L.speed || 1) * (0.85 + r() * 0.3), size]);
    }
    return out;
}
export function makeLife(V) {
    const life = { groups: [], on: false };
    wantPack().then(P => { if (P && !V.dead) life.ready = true; });
    return life;
}
function build(V, life) {
    V.isle.D.life.forEach((L, i) => {
        const src = made3(L.model) || pack.models[L.model]; if (!src) { console.warn("wildlife: no model", L.model); return; }
        const list = placeAll(V, L, V.isle.D.seed + 900 + i), n = list.length; if (!n) return;
        const g = new THREE.InstancedBufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(src.index);
        g.setAttribute("aI", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(q => q.slice(0, 4))), 4)); g.setAttribute("aJ", new THREE.InstancedBufferAttribute(Float32Array.from(list.flatMap(q => q.slice(4))), 4)); g.instanceCount = n;
        const big = L.move === "flush" || L.move === "circle" || L.move === "stream" || L.model === "salt_ring" || L.model === "cactus" ? 1 : L.move === "flutter" ? 0.12 : 0.5, far = (V.T.trees.imp > 3000 ? 2600 : 1500) * big, U = { stir: uniform(0), far: uniform(far) };
        const mid = L.move === "flush" ? list.reduce((m, q) => [m[0] + q[0] / n, m[1] + q[1] / n, m[2] + q[2] / n], [0, 0, 0]) : null;
        if (mid) { U.up = uniform(0); U.down = uniform(0); U.mid = uniform(new THREE.Vector3(...mid)); }
        const me = new THREE.Mesh(g, lifeMaterial(V, L, U)); me.frustumCulled = false; me.visible = false; me.name = "life " + L.model; me.receiveShadow = L.move !== "circle";
        g.userData.shared = false;
        V.group.add(me); life.groups.push({ L, me, U, far: far + L.r, x: V.isle.X + L.at[0], z: V.isle.Z + L.at[1], n, mid, F: mid && makeFlock() });
    });
}
export function dropLife(V) { for (const g of V.life.groups) g.me.material.dispose(); }
export function lifeFrame(V, cam, t, dt) {
    const life = V.life; uT.value = t % 7200;
    if (life.ready && !life.on && V.near < 3000) { life.on = true; build(V, life); }
    for (const g of life.groups) {
        // (some are only there at certain hours)
        const d = Math.hypot(cam.x - g.x, cam.z - g.z), H = g.L.hours; g.me.visible = d < g.far && (!H || (clock > H[0] && clock < H[1]));
        if (g.F) {
            stepFlock(g.F, g.L, g.me.visible ? Math.hypot(st.pos.x - g.mid[0], st.pos.y - g.mid[1], st.pos.z - g.mid[2]) : 1e9, dt);
            // (a flock turned back on its way down starts its rise where it is)
            g.U.up.value = g.F.state === "roost" ? 0 : g.F.up; g.U.down.value = g.F.state === "down" ? g.F.down : 0;
            continue;
        }
        if (!g.me.visible || !g.L.stir) continue;
        const D = Math.hypot(st.pos.x - g.x, st.pos.z - g.z) - g.L.r * 0.6, want = D < g.L.stir ? 1 - Math.max(0, D) / g.L.stir : 0, u = g.U.stir;
        u.value += (want - u.value) * Math.min(1, dt * (want > u.value ? 0.9 : 0.12));
    }
}
