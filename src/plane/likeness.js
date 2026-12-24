import * as THREE from "three";
import { phys, std } from "../render/graphics.js";
import { PM, hinge, mesh, panelTex, plane } from "./model.js";
import { AC } from "../progress.js";
import { bake } from "../render/batch.js";
import { foldTurn } from "./boat.js";
import { furled, furlTo } from "./rig.js";
import { J, arc, sheet, skin, slab } from "./jet.js";

// ---------- plain likenesses made here, for aircraft shaped like none of the others ----------
// What an aircraft shows until its authored model has loaded, or if it can't: a body from a few rings, wings, tail, wheels
// where its data says they are (src/data/aircraft.js body.at), a propeller. plane/aircraft.js shows it, plane/upgrades.js
// bakes it. One entry in SHAPES makes one more.
export const likeness = new THREE.Group();
likeness.visible = false; plane.add(likeness);
const M = { red: phys("#b8261f"), cream: phys("#f2e8d2"), green: phys("#1f6f4a"), orange: phys("#e0701e"), white: phys("#f2efe6"), petrol: phys("#1f7389"), sage: phys("#4c6250"), wood: std("#7b4a24", { roughness: 0.4 }), steel: std("#9aa3a8", { metalness: 0.8, roughness: 0.4 }), dark: J.dark, seat: J.seat, glass: J.glass };
// a wing between two half spans: a flat panel, following its dihedral; x0 0 joins the sides
const wing = (g, m, y, up, th, pts) => { for (const sd of [1, -1]) sheet(pts.map(([x, z]) => [sd * x, z]), x => y + up * Math.abs(x), th, m, g); };
const rod = (g, m, a, b, r, k = 1) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), m, g); o.scale.z = k; o.position.copy(A).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o; };
function wheels(g, id, from, r, leg, shoe) {
    return AC[id].body.at.slice(0, 3).map((p, i) => {
        const h = hinge(g, ...from[i]), d = [p[0] - from[i][0], p[1] + r[i] - from[i][1], p[2] - from[i][2]];
        rod(h, leg, [0, 0, 0], d, 0.028);
        for (const [geo, m] of [[new THREE.TorusGeometry(r[i] - 0.055, 0.055, 10, 20).rotateY(Math.PI / 2), PM.tyre], ...shoe ? [[new THREE.SphereGeometry(1, 14, 8).scale(0.095, r[i] * 0.9, r[i] * 2), shoe]] : []]) { const o = mesh(geo, m, h); o.position.set(...d); if (m === shoe) o.position.y += 0.07; }
        h.userData.y0 = from[i][1]; return h;
    });
}
const SHAPES = {
    loop(g) {
        const S = [[-1.93, 0.16, -0.13, 0.02, 0.15], [-1.72, 0.34, -0.42, 0.02, 0.26], [-1.1, 0.41, -0.58, 0, 0.34], [-0.3, 0.42, -0.64, 0, 0.41], [0.3, 0.42, -0.64, 0.02, 0.45]], B = [[1.38, 0.375, -0.47, 0.06, 0.75], [1.9, 0.3, -0.32, 0.08, 0.64], [2.5, 0.185, -0.145, 0.1, 0.43], [3.13, 0.045, 0.035, 0.12, 0.25]];
        skin([...S, [0.85, 0.415, -0.59, 0.03], ...B].map(([z, w, b, s]) => arc(z, w, s, b, Math.PI, 0, 17)), M.red, g);
        for (const part of [S, B]) skin(part.map(([z, w, , s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.red, g);
        for (const sd of [1, -1]) slab(g, 0.05, 0.37, 1.08, M.red, sd * 0.375, 0.21, 0.84);
        skin([[0.27, 0.27, 0.42, 0.455], [0.42, 0.24, 0.43, 0.61]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.glass, g);
        slab(g, 0.76, 0.02, 1.7, M.dark, 0, -0.4, 0.5); slab(g, 0.72, 0.36, 0.04, M.dark, 0, 0.21, 0.3); slab(g, 0.42, 0.08, 0.5, M.seat, 0, -0.13, 0.85); slab(g, 0.4, 0.66, 0.08, M.seat, 0, 0.215, 1.2).rotation.x = 0.24;
        { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.182), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); f.position.set(0, 0.257, 0.347); f.rotation.x = -0.42; g.add(f); }
        wing(g, M.cream, 1.42, 0, 0.065, [[0, -0.75], [2.8, -0.75], [3.3, -0.4], [3.3, 0.1], [3, 0.3], [0.5, 0.3], [0.3, 0.08], [0, 0.08]]);
        wing(g, M.cream, -0.5, 0.046, 0.06, [[0.2, -0.2], [2.7, -0.2], [3.05, 0.15], [3.05, 0.6], [0.2, 0.6]]);
        const P = {}, wy = x => -0.5 + 0.046 * x;
        for (const sd of [1, -1]) {
            for (const [a, b, r] of [[[2.25, -0.38, 0], [2.35, 1.4, -0.46], 0.022], [[2.25, -0.38, 0.48], [2.35, 1.4, 0.06], 0.022], [[0.27, 0.38, -0.46], [0.45, 1.4, -0.52], 0.016], [[0.27, 0.42, 0.1], [0.45, 1.4, 0.02], 0.016]]) rod(g, M.cream, [sd * a[0], a[1], a[2]], [sd * b[0], b[1], b[2]], r, 2.4);
            for (const [a, b] of [[[0.4, -0.4, 0.2], [2.3, 1.38, -0.2]], [[0.5, 1.38, -0.25], [2.2, -0.38, 0.23]]]) rod(g, M.steel, [sd * a[0], a[1], a[2]], [sd * b[0], b[1], b[2]], 0.005);
            const e = sd < 0 ? "L" : "R", flap = P["flap" + e] = hinge(g, sd * 1.06, wy(1.06), 0.6), ail = P["ail" + e] = hinge(g, sd * 2.11, wy(2.11), 0.6), sp = P["sp" + e] = hinge(g, sd * 1.3, wy(1.3) + 0.065, 0.3);
            slab(flap, 1, 0.035, 0.24, M.cream, 0, 0, 0.12); slab(ail, 1.02, 0.035, 0.24, M.cream, 0, 0, 0.12); slab(sp, 0.9, 0.01, 0.2, M.cream, 0, 0, 0.1);
        }
        { const sh = new THREE.Shape(); sh.moveTo(2.3, 0.3); sh.lineTo(3.14, 0.18); sh.lineTo(3.14, 1.2); sh.quadraticCurveTo(2.85, 1.18, 2.3, 0.3); const f = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }); f.rotateY(-Math.PI / 2); f.translate(0.03, 0, 0); mesh(f, M.red, g); }
        P.rud = hinge(g, 0, 0.6, 3.15); slab(P.rud, 0.045, 1.02, 0.38, M.red, 0, 0.04, 0.19);
        wing(g, M.cream, 0.2, 0, 0.03, [[0, 2.6], [1, 2.72], [1.35, 3.05], [1.35, 3.17], [0, 3.17]]); P.elev = hinge(g, 0, 0.2, 3.18); for (const sd of [1, -1]) slab(P.elev, 1.16, 0.03, 0.4, M.cream, sd * 0.76, 0, 0.2);
        P.gear = wheels(g, "loop", [[0.3, -0.56, 0.04], [-0.3, -0.56, 0.04], [0, -0.46, -1.5]], [0.19, 0.19, 0.16], M.cream, M.red);
        P.prop = hinge(g, 0, 0.02, -2); slab(P.prop, 0.14, 1.84, 0.03, M.wood); const s = mesh(new THREE.ConeGeometry(0.15, 0.25, 18).rotateX(-Math.PI / 2), M.cream, g); s.position.set(0, 0.02, -2.07);
        return P;
    },
    swift(g) {
        const S = [[-2.93, 0.27, -0.4, -0.05, 0.11], [-2.6, 0.37, -0.55, 0.0, 0.2], [-1.2, 0.42, -0.63, 0.1, 0.35], [-0.05, 0.44, -0.63, 0.2, 0.51]], B = [[1.2, 0.41, -0.55, 0.3, 0.99], [1.8, 0.36, -0.43, 0.25, 0.83], [2.6, 0.24, -0.22, 0.2, 0.58], [3.75, 0.04, 0.13, 0.22, 0.33]];
        skin([...S, [0.6, 0.44, -0.61, 0.3], ...B].map(([z, w, b, s]) => arc(z, w, s, b, Math.PI, 0, 17)), M.green, g);
        for (const part of [S, B]) skin(part.map(([z, w, , s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.green, g);
        for (const sd of [1, -1]) slab(g, 0.05, 0.22, 1.27, M.green, sd * 0.39, 0.38, 0.58);
        skin([[-0.02, 0.36, 0.45, 0.52], [0.2, 0.36, 0.45, 0.69], [0.45, 0.36, 0.46, 0.91], [0.8, 0.36, 0.48, 1.02], [1.2, 0.34, 0.49, 0.99]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.glass, g);
        slab(g, 0.78, 0.02, 1.5, M.dark, 0, -0.32, 0.45); slab(g, 0.72, 0.36, 0.04, M.dark, 0, 0.29, 0.1); slab(g, 0.42, 0.08, 0.5, M.seat, 0, -0.05, 0.65); slab(g, 0.4, 0.66, 0.08, M.seat, 0, 0.295, 1.0).rotation.x = 0.24;
        { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.182), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); f.position.set(0, 0.337, 0.147); f.rotation.x = -0.42; g.add(f); }
        const P = {}, wy = x => -0.48 + 0.08 * x;
        wing(g, M.green, -0.48, 0.08, 0.13, [[0.2, -0.6], [3.6, -0.26], [4.1, 0.1], [4.1, 0.45], [3.5, 0.58], [2.05, 0.58], [2.05, 0.68], [0.2, 0.68]]);
        for (const sd of [1, -1]) {
            const e = sd < 0 ? "L" : "R", flap = P["flap" + e] = hinge(g, sd * 1.33, wy(1.33), 0.68), ail = P["ail" + e] = hinge(g, sd * 2.78, wy(2.78), 0.58), sp = P["sp" + e] = hinge(g, sd * 1.52, wy(1.52) + 0.09, 0.36);
            slab(flap, 1.36, 0.05, 0.34, M.green, 0, 0, 0.17).rotation.z = sd * 0.08; slab(ail, 1.4, 0.04, 0.26, M.cream, 0, 0, 0.13).rotation.z = sd * 0.08; slab(sp, 0.84, 0.01, 0.2, M.green, 0, 0, 0.1);
        }
        { const sh = new THREE.Shape(); sh.moveTo(2.6, 0.45); sh.lineTo(3.42, 0.3); sh.lineTo(3.42, 1.42); sh.quadraticCurveTo(3.15, 1.35, 2.6, 0.45); const f = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false }); f.rotateY(-Math.PI / 2); f.translate(0.035, 0, 0); mesh(f, M.green, g); }
        P.rud = hinge(g, 0, 0.7, 3.42); slab(P.rud, 0.05, 1.12, 0.44, M.green, 0, 0.1, 0.22);
        wing(g, M.green, 0.3, 0, 0.05, [[0, 2.95], [1.2, 3.14], [1.5, 3.35], [1.5, 3.45], [0, 3.45]]); P.elev = hinge(g, 0, 0.3, 3.46); for (const sd of [1, -1]) slab(P.elev, 1.3, 0.04, 0.34, M.green, sd * 0.8, 0, 0.17);
        P.gear = wheels(g, "swift", [[1.385, -0.35, 0.25], [-1.385, -0.35, 0.25], [0, -0.4, -2.1]], [0.2, 0.2, 0.16], M.steel, null);
        [[0, 0, -1.545], [0, 0, 1.545], [-1.66, 0, 0]].forEach((f, i) => { P.gear[i].userData.fold = f; });
        P.prop = hinge(g, 0, -0.13, -3.05); slab(P.prop, 0.15, 1.9, 0.03, M.dark); slab(P.prop, 1.9, 0.15, 0.03, M.dark); const s = mesh(new THREE.ConeGeometry(0.2, 0.5, 18).rotateX(-Math.PI / 2), M.orange, g); s.position.set(0, -0.13, -3.19);
        return P;
    },
    wind(g) {
        const S = [[-2.3, 0.15, -0.27, -0.05, 0.06], [-1.9, 0.27, -0.42, 0.0, 0.18], [-1.2, 0.38, -0.53, 0.1, 0.36], [-0.7, 0.43, -0.55, 0.2, 0.46]], B = [[0.55, 0.43, -0.49, 0.3, 0.94], [1.1, 0.31, -0.35, 0.22, 0.68], [1.7, 0.19, -0.16, 0.17, 0.45], [2.6, 0.12, 0, 0.17, 0.33], [4.15, 0.05, 0.13, 0.2, 0.27]];
        skin([...S, [0, 0.46, -0.55, 0.3], ...B].map(([z, w, b, s]) => arc(z, w, s, b, Math.PI, 0, 17)), M.white, g);
        for (const part of [S, B]) skin(part.map(([z, w, , s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.white, g);
        for (const sd of [1, -1]) slab(g, 0.05, 0.2, 1.27, M.white, sd * 0.42, 0.34, -0.07);
        skin([[-0.67, 0.39, 0.4, 0.47], [-0.45, 0.4, 0.41, 0.66], [-0.2, 0.4, 0.42, 0.89], [0.15, 0.4, 0.43, 1.0], [0.55, 0.36, 0.44, 0.95]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 13)), M.glass, g);
        slab(g, 0.78, 0.02, 1.5, M.dark, 0, -0.34, -0.2); slab(g, 0.72, 0.36, 0.04, M.dark, 0, 0.27, -0.55); slab(g, 0.42, 0.08, 0.5, M.seat, 0, -0.07, 0); slab(g, 0.4, 0.66, 0.08, M.seat, 0, 0.275, 0.35).rotation.x = 0.24;
        { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.182), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); f.position.set(0, 0.317, -0.503); f.rotation.x = -0.42; g.add(f); }
        const P = {}, wy = x => -0.42 + 0.075 * x;
        wing(g, M.white, -0.42, 0.075, 0.09, [[0.2, -0.29], [7.5, 0.07], [8.35, 0.4], [8.35, 0.6], [7.45, 0.59], [7.45, 0.485], [4.24, 0.485], [4.24, 0.585], [0.2, 0.585]]);
        for (const sd of [1, -1]) {
            const e = sd < 0 ? "L" : "R", a = sd * 0.075, flap = P["flap" + e] = hinge(g, sd * 2.45, wy(2.45), 0.585), ail = P["ail" + e] = hinge(g, sd * 5.83, wy(5.83), 0.485), sp = P["sp" + e] = hinge(g, sd * 3, wy(3) + 0.05, 0.24);
            slab(flap, 3.5, 0.03, 0.15, M.white, 0, 0, 0.075).rotation.z = a; slab(ail, 3.15, 0.025, 0.15, M.petrol, 0, 0, 0.075).rotation.z = a; slab(sp, 1.4, 0.01, 0.12, M.white, 0, 0, 0.06).rotation.z = a;
        }
        { const sh = new THREE.Shape(); sh.moveTo(3.2, 0.2); sh.lineTo(3.93, 0.15); sh.lineTo(3.93, 1.54); sh.lineTo(3.56, 1.54); sh.lineTo(3.32, 0.45); const f = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }); f.rotateY(-Math.PI / 2); f.translate(0.03, 0, 0); mesh(f, M.petrol, g); }
        P.rud = hinge(g, 0, 0.8, 3.93); slab(P.rud, 0.045, 1.4, 0.28, M.petrol, 0, -0.03, 0.14);
        wing(g, M.white, 1.545, 0, 0.04, [[0, 3.5], [1.2, 3.62], [1.6, 3.8], [1.6, 3.86], [0, 3.86]]); P.elev = hinge(g, 0, 1.545, 3.87); for (const sd of [1, -1]) slab(P.elev, 1.55, 0.03, 0.2, M.white, sd * 0.79, 0, 0.1);
        P.gear = wheels(g, "wind", [[1.1, -0.37, 0.21], [-1.1, -0.37, 0.21], [0, -0.42, -1.7]], [0.17, 0.17, 0.14], M.white, M.white);
        P.prop = hinge(g, 0, -0.09, -2.44); P.blades = [1, -1].map(sd => { const h = hinge(P.prop, sd * 0.12, 0, 0); slab(h, 0.78, 0.11, 0.025, M.white, sd * 0.39, 0, 0); h.userData.turn = [0, -sd * 1.1, 0]; return h; });
        const s = mesh(new THREE.ConeGeometry(0.14, 0.34, 18).rotateX(-Math.PI / 2), M.orange, g); s.position.set(0, -0.09, -2.47);
        return P;
    },
    haul(g) {
        const S = [[-8.25, 0.2, -1.0, -0.8, -0.62], [-7.7, 0.85, -1.33, -0.56, -0.34], [-6.72, 1.2, -1.55, -0.06, 0.0]], C = [[-4.6, 1.44, -1.6, 0, 1.16], [-3, 1.46, -1.6, 0.5, 1.2], [4.2, 1.46, -1.37, 0.5, 1.22], [5.5, 1.38, -0.88, 0.54, 1.18], [7.1, 1.16, -0.22, 0.64, 1.16], [8.6, 0.72, 0.28, 0.8, 1.13], [10.3, 0.1, 0.72, 0.92, 1.02]];
        skin([...S, ...C].map(([z, w, b, s]) => arc(z, w, s, b, Math.PI, 0, 19)), M.sage, g);
        for (const part of [S, C]) skin(part.map(([z, w, , s, t]) => arc(z, w, s, t, 0, Math.PI, 15)), part === S ? M.sage : M.cream, g);
        skin([[-6.72, 1.2, -0.05, 0.0], [-6.3, 1.28, -0.03, 0.52], [-5.6, 1.36, -0.03, 1.05], [-4.6, 1.44, 0, 1.16]].map(([z, w, s, t]) => arc(z, w, s, t, 0, Math.PI, 15)), M.glass, g);
        slab(g, 2.5, 0.03, 2.2, M.dark, 0, -0.85, -5.7); slab(g, 2.2, 0.36, 0.05, M.dark, 0, -0.22, -5.98); slab(g, 0.46, 0.1, 0.5, M.seat, 0, -0.5, -5.25); slab(g, 0.46, 0.7, 0.1, M.seat, 0, -0.12, -4.92).rotation.x = 0.2;
        { const f = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.182), new THREE.MeshBasicMaterial({ map: panelTex, toneMapped: false })); f.position.set(0, -0.2, -5.92); f.rotation.x = -0.3; g.add(f); }
        const P = { more: [] }, wy = x => 1.36 + 0.022 * x;
        wing(g, M.cream, 1.36, 0.022, 0.36, [[0, -1.35], [11.2, -0.9], [11.9, -0.5], [11.9, 0.9], [11.1, 1.18], [11.1, 0.76], [7.5, 0.76], [7.5, 0.98], [0, 0.98]]);
        for (const sd of [1, -1]) {
            const e = sd < 0 ? "L" : "R", flap = P["flap" + e] = hinge(g, sd * 4.5, wy(4.5), 0.98), ail = P["ail" + e] = hinge(g, sd * 9.3, wy(9.3), 0.76), sp = P["sp" + e] = hinge(g, sd * 5, wy(5) + 0.2, 0.44);
            slab(flap, 5.8, 0.14, 0.7, M.cream, 0, 0, 0.35).rotation.z = sd * 0.022; slab(ail, 3.5, 0.1, 0.52, M.sage, 0, 0, 0.26).rotation.z = sd * 0.022; slab(sp, 2, 0.015, 0.36, M.cream, 0, 0, 0.18);
            slab(g, 0.85, 0.75, 3.2, M.sage, sd * 1.75, -1.35, 0.9);
            for (const x of [3.35, 6.6]) {
                skin([[-2.85, 0.24], [-2.2, 0.37], [-1.2, 0.38], [0.8, 0.05]].map(([z, r]) => Array.from({ length: 19 }, (_, i) => [sd * x + r * Math.cos(i * Math.PI / 9), 1.24 + r * Math.sin(i * Math.PI / 9), z])), M.sage, g);
                const p = hinge(g, sd * x, 1.24, -2.95); slab(p, 0.2, 2.7, 0.04, M.dark); slab(p, 2.7, 0.2, 0.04, M.dark); if (P.prop) P.more.push(p); else P.prop = p;
                const s = mesh(new THREE.ConeGeometry(0.235, 0.5, 16).rotateX(-Math.PI / 2), M.orange, g); s.position.set(sd * x, 1.24, -3.08);
            }
        }
        { const sh = new THREE.Shape(); sh.moveTo(6.8, 0.95); sh.lineTo(10.1, 0.95); sh.lineTo(10.1, 5); sh.lineTo(9.45, 5); sh.lineTo(8.2, 1.9); const f = new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: false }); f.rotateY(-Math.PI / 2); f.translate(0.1, 0, 0); mesh(f, M.sage, g); }
        P.rud = hinge(g, 0, 3, 10.1); slab(P.rud, 0.14, 3.9, 0.8, M.sage, 0, 0.03, 0.4);
        wing(g, M.cream, 0.98, 0.04, 0.2, [[0, 8.25], [4.3, 9.1], [4.3, 9.62], [0, 9.62]]); P.elev = hinge(g, 0, 1.05, 9.63); for (const sd of [1, -1]) slab(P.elev, 4.1, 0.1, 0.55, M.cream, sd * 2.15, 0, 0.27);
        P.gear = wheels(g, "haul", [[1.95, -1.25, 0.75], [-1.95, -1.25, 0.75], [0, -1.5, -6.1]], [0.55, 0.55, 0.36], M.steel, null);
        return P;
    },
};
export const hasLikeness = id => id in SHAPES;
const made = {}, _q = new THREE.Quaternion(); let now = null;
// the likeness of aircraft id on the plane, or none of them (null)
export function showLikeness(id) {
    likeness.visible = !!id; if (!id) return;
    if (!made[id]) {
        const g = new THREE.Group(), P = SHAPES[id](g); likeness.add(g); made[id] = { g, P };
        const moving = Object.values(P).flat(); for (const o of moving) o.userData.moves = true;
        // one kind of geometry throughout, so that the fixed parts merge
        g.traverse(o => { if (!o.isMesh) return; if (o.geometry.index) o.geometry = o.geometry.toNonIndexed(); if (!o.geometry.attributes.uv) o.geometry.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2)); });
        bake(g); for (const o of moving) bake(o);
    }
    for (const [k, o] of Object.entries(made)) o.g.visible = k === id;
    now = made[id].P;
}
// this frame's pose (plane/aircraft.js poseAircraft: the same numbers as the authored model's)
export function poseLikeness(p, dt) {
    const P = now; if (!P) return;
    P.flapL.rotation.x = P.flapR.rotation.x = p.flap; P.ailL.rotation.x = p.ailL; P.ailR.rotation.x = p.ailR; P.spL.rotation.x = P.spR.rotation.x = p.spoil; P.elev.rotation.x = p.elev; P.rud.rotation.y = p.rud;
    const up = 1 - (p.gear ?? 1), e = up * up * (3 - 2 * up);
    P.gear.forEach((g, i) => { const f = g.userData.fold; if (f) g.quaternion.copy(foldTurn(_q, f, e)); g.position.y = g.userData.y0 + (f && up > 0 ? 0 : p.comp[i] || 0); }); if (!P.prop) return;
    P.prop.rotation.z = p.furl > 0 ? furlTo(P.prop.rotation.z, p.furl) : P.prop.rotation.z + p.spin * dt;
    if (P.more) for (const o of P.more) o.rotation.z = P.prop.rotation.z;
    if (P.blades) for (const o of P.blades) o.quaternion.copy(foldTurn(_q, o.userData.turn, furled(p.furl || 0)));
}
