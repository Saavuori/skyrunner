import * as THREE from "three";
import { V3 } from "../util.js";
import { glowTex, lin, scene } from "./graphics.js";
import { puffTex } from "../world/weather.js";

// ---------- spray ----------
// (a crash has its own: render/puffs.js; the dust off the wheels too: render/dust.js)
const fx = [];
export function emit(at, { n = 1, color = "#ffffff", size = 2, grow = 3, life = 2, spread = 1, up = 1, speed = 2, add = false, opacity = 0.55, vel = null } = {}) {
    const col = lin(color);
    for (let i = 0; i < n; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: add ? glowTex : puffTex, color: col, transparent: true, depthWrite: false, opacity, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }));
        s.position.copy(at).add(new V3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread * 0.5, (Math.random() - 0.5) * spread));
        s.scale.setScalar(size);
        s.userData = { v: new V3((Math.random() - 0.5) * speed, up * (0.5 + Math.random()), (Math.random() - 0.5) * speed), life, max: life, size, grow, opacity };
        if (vel) s.userData.v.add(vel);
        scene.add(s); fx.push(s);
    }
}
// a new flat frame (main.js reanchor): mp maps a point, turn turns a direction
export function shiftFx(mp, turn) { for (const s of fx) { mp(s.position); s.userData.v.applyQuaternion(turn); } }
export function tickFx(dt) {
    for (let i = fx.length - 1; i >= 0; i--) {
        const s = fx[i], u = s.userData;
        u.life -= dt;
        if (u.life <= 0) { scene.remove(s); s.material.dispose(); fx.splice(i, 1); continue; }
        const k = 1 - u.life / u.max;
        u.v.multiplyScalar(1 - dt * 0.6);
        s.position.addScaledVector(u.v, dt);
        s.scale.setScalar(u.size + u.grow * k);
        s.material.opacity = u.opacity * (1 - k) * Math.min(1, k * 8);
    }
}
