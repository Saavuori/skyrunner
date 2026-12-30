import * as THREE from "three";
import { abs, attribute, cameraPosition, clamp, cos, dot, float, floor, fract, length, max, mix, normalize, positionWorld, pow, sin, smoothstep, texture, uv, varying, vec2, vec3, vec4 } from "three/tsl";
import { noiseTex } from "./sea.js";
import { asLight } from "./sky.js";
import { paintedLight } from "./tone.js";
import { border } from "../world/isleskin.js";
import { tallHaze } from "../world/epicland.js";
import { VIEW } from "../data/isleview.js";
import { rng } from "../util.js";

// ---------- fire: lava, a glowing seam and the smoke over a crater ----------
// The lava has a lake's or a river's own mesh (render/inland.js), and this for its material: a black crust in rafts that drift, thin and
// open along a wandering middle and at the falls, closed and cracked at the banks, the light in its seams. (aWater.z: how far across a
// river, -1 to 1, or out from a lake's middle, 0 to 1; world/watershape.js. dim: the crack on the eastern flank.) The smoke is soft cards along a leaning axis, each growing as it goes, lit by the sun from outside and by the lava from below.
export function lavaMaterial(V, dim = false) {
    const f = attribute("aFlow", "vec2"), a = attribute("aWater", "vec4"), t = V.U.time, run = smoothstep(0.02, 0.5, a.w), broken = a.y, across = a.z;
    const dist = length(cameraPosition.sub(positionWorld)), near = smoothstep(700, 150, dist);
    // (along a river it all runs down together: one speed, or it would tear)
    const flow = vec2(f.x, f.y.sub(t.mul(run.mul(1.5)))), n = (q, k, ch = "r", o = 0) => texture(noiseTex, q.div(k).add(o))[ch];
    // the air trembles over it: near by, what you see of it swims a little
    const p = flow.add(vec2(n(f.add(vec2(t.mul(2.6), t.mul(1.9))), 9, "r"), n(f.sub(vec2(t.mul(1.7), t.mul(3.1))), 7, "g")).sub(0.5).mul(near.mul(1.1)));
    const drift = vec2(t.mul(0.05), t.mul(-0.035)).mul(run.oneMinus()), warp = vec2(n(p, 31, "r"), n(p, 43, "g")).sub(0.5);
    // rafts of crust (long in the running river, broad on the lake) and the fine cracks across them
    const big = border(p.add(drift).mul(mix(vec2(1 / 34, 1 / 34), vec2(1 / 13, 1 / 27), run)).add(warp.mul(1.5)));
    const small = border(p.add(drift.mul(1.4)).div(mix(float(9), float(4.2), run)).add(warp.mul(2.6)));
    // where it is closed: a river at its banks, a lake in its middle. It is open along a middle that wanders from side to side, and
    // where it falls; here and there, in long patches, the crust has closed over that too
    const wander = n(vec2(f.y.sub(t.mul(run.mul(0.4))), 0.5), 190, "g").sub(0.5).mul(1.5), off = abs(across.add(wander.mul(across.mul(across).oneMinus().max(0)))), patchy = n(p, 37, "g", 0.3).sub(0.5);
    const long = smoothstep(0.52, 0.68, n(vec2(f.x, flow.y.mul(0.4)), 96, "r", 0.8));
    const riverCover = smoothstep(0.16, 0.52, off.add(patchy.mul(0.45))).max(long.mul(0.75)), lakeCover = smoothstep(1.02, 0.78, across.add(patchy.mul(0.4))).mul(0.9).add(0.08);
    const cover = dim ? float(1) : clamp(mix(lakeCover, riverCover, run).sub(broken.mul(0.7)), 0, 1), lake = run.oneMinus();
    // (the gaps between the rafts: wide where it is open, hairlines where the crust has closed)
    const gap = mix(float(0.6), float(0.028), cover), melt = smoothstep(gap.add(0.07), gap.mul(0.6), big);
    // (the melt itself is streaked along its way, with skins of cooling rock on it)
    const streak = n(vec2(p.x.mul(3.4), p.y.mul(0.55)), 46, "r", 0.6).mul(0.75).add(n(p, 8.5, "g").mul(0.45)), breath = sin(t.mul(0.55).add(n(p, 200, "r").mul(19))).mul(0.1).add(0.96);
    const open = streak.sub(0.45).mul(1.3).add(cover.oneMinus().mul(0.4)).add(0.44).add(broken.mul(0.25));
    const hair = mix(float(0.06), smoothstep(0.11, 0, small), near.mul(0.75).add(0.25)), cracks = hair.mul(smoothstep(0.42, 0.66, n(p, 29, "r", 0.2))).mul(cover.mul(0.35).oneMinus()).mul(0.75);
    const seam = smoothstep(gap.add(0.13), gap, big).mul(0.36);
    // a bright broken line where it licks the bank
    const lick = smoothstep(0.1, 0.01, abs(abs(across).sub(0.9))).mul(smoothstep(0.42, 0.62, n(p, 17, "g", 0.1))).mul(run);
    let heat = mix(max(cracks, seam), open, melt).add(lick.mul(0.55));
    // a lake has plates of every size: great ones parted by wide bright rifts, the small cracks across them; a shelf of cold crust
    // round its shore, ragged, with a line of fire under its lip; and here and there it boils up, and rings run out from the place
    const rift = smoothstep(0.075, 0.015, border(p.add(drift.mul(2.2)).div(74).add(warp.mul(0.55)))).mul(n(p, 120, "r", 0.7).mul(1.6).sub(0.3).clamp(0, 1));
    const shore = across.add(n(f, 63, "g", 0.45).sub(0.5).mul(0.42)).add(n(f, 17, "r", 0.2).sub(0.5).mul(0.12)), shelf = smoothstep(0.84, 0.88, shore), lip = smoothstep(0.045, 0.008, abs(shore.sub(0.845)));
    const cell = floor(f.div(52)), pick = fract(sin(dot(cell, vec2(127.1, 311.7))).mul(43758.5453)), turn = fract(t.mul(0.11).add(pick.mul(7.3))), jolt = smoothstep(0, 0.12, turn).mul(smoothstep(0.55, 0.2, turn)).mul(smoothstep(0.55, 0.6, pick));
    const off2 = fract(f.div(52)).sub(vec2(fract(pick.mul(17.3)).mul(0.4).add(0.3), fract(pick.mul(41.9)).mul(0.4).add(0.3))), d = length(off2).mul(52).add(n(f, 9, "g").sub(0.5).mul(6));
    const boil = smoothstep(jolt.mul(9).add(0.5), 0, d).mul(jolt), ring = smoothstep(2.2, 0, abs(d.sub(turn.mul(34)))).mul(smoothstep(0.6, 0.15, turn)).mul(smoothstep(0.55, 0.6, pick));
    const lakeHeat = max(heat.mul(1.5), rift.mul(0.95)).add(boil.mul(1.5)).add(ring.mul(0.4)).mul(shelf.oneMinus()).add(lip.mul(n(f, 23, "g").mul(1.4).sub(0.2).clamp(0, 1)));
    heat = mix(heat, lakeHeat, lake.mul(dim ? 0 : 1));
    heat = clamp(heat.mul(breath).mul(smoothstep(1.04, 0.95, abs(across))), 0, 1.3);
    const ramp = mix(mix(vec3(0.3, 0.006, 0.001), vec3(0.95, 0.06, 0.002), smoothstep(0.18, 0.55, heat)), vec3(1, 0.24, 0.006), smoothstep(0.6, 0.95, heat)).add(vec3(0.3, 0.34, 0.07).mul(smoothstep(0.95, 1.3, heat)));
    const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
    // (young crust has a dull silver skin that catches the sun; old clinker at the edges has none)
    const skin = n(p, 5.3, "r"), lumps = n(p, 1.9, "g");
    m.colorNode = vec4(vec3(0.02, 0.0185, 0.019).mul(skin.mul(1.3).add(lumps.mul(0.5)).add(0.2)), 1);
    // (none on the lake: looked at from the crater's lip the whole of it shone pale)
    m.roughnessNode = mix(float(1), mix(float(0.52), float(0.85), smoothstep(0.55, 0.9, abs(across))), run);
    m.emissiveNode = ramp.mul(smoothstep(0.02, 0.42, heat)).mul(heat.mul(0.6).add(0.55)).mul(dim ? V.U.night.mul(3).add(0.08) : mix(mix(float(1.05), float(0.8), V.U.night), mix(float(1.75), float(1.15), V.U.night), lake));
    m.hazeNode = tallHaze; m.side = THREE.DoubleSide;
    return m;
}
// a crack in the ground, lit from inside after dark: a ribbon along a path
function seamMesh(V, path) {
    const C = V.isle.C, P = new THREE.CatmullRomCurve3(path.map(q => new THREE.Vector3(q[0], 0, q[1]))), n = 160, L = P.getLength(), pos = [], wat = [], flow = [], idx = [];
    for (let i = 0; i <= n; i++) {
        const p = P.getPointAt(i / n), t = P.getTangentAt(i / n), w = path[0][2] * (0.35 + 0.65 * Math.sin(i / n * Math.PI)) * (0.7 + 0.5 * Math.sin(i * 1.7) * Math.sin(i * 0.61));
        for (const s of [-1, 0, 1]) { const x = p.x - t.z * s * w, z = p.z + t.x * s * w; pos.push(x, Math.max(C.ground(x, z), C.ground(p.x, p.z)) + (s ? 0.4 : 2.2), z); wat.push(1, s ? 0 : 0.7, s * 0.8, 0.1); flow.push(s * w, i / n * L); }
        if (i) for (const k of [0, 1]) { const b = i * 3 + k; idx.push(b - 3, b, b - 2, b - 2, b, b + 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aWater", new THREE.Float32BufferAttribute(wat, 4)); g.setAttribute("aFlow", new THREE.Float32BufferAttribute(flow, 2)); g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere();
    const me = new THREE.Mesh(g, lavaMaterial(V, true)); me.position.set(V.isle.X, 0, V.isle.Z); me.name = "seam"; V.group.add(me); return me;
}
function plumeMesh(V, P, light) {
    const n = Math.round(230 * Math.max(0.45, V.T.mist)), r = rng(V.isle.D.seed + 77), A = new Float32Array(n * 4), g = new THREE.InstancedBufferGeometry();
    for (let i = 0; i < n; i++) A.set([(i + r()) / n, r() * 6.283, Math.sqrt(r()), r()], i * 4);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    const s0 = attribute("aS", "vec4"), corner = attribute("position", "vec3"), t = V.U.time, w = V.isle.D.wind.from * Math.PI / 180, down = [-Math.sin(w), Math.cos(w)];
    // (3,600 s, where the island's clock starts again, is a whole number of rounds)
    const s = fract(s0.x.add(t.mul(12 / 3600))), h = pow(s, 1.15).mul(P.rise), wide = mix(float(P.r[0]), float(P.r[1]), pow(s, 0.8)), off = s0.z.mul(wide).mul(0.62), turn = s0.y.add(t.mul(0.004));
    const mid = vec3(P.from[0] + V.isle.X, P.from[1], P.from[2] + V.isle.Z).add(vec3(float(down[0]).mul(h).mul(P.lean).add(cos(turn).mul(off)), h.add(sin(s0.y.mul(3)).mul(off).mul(0.5)), float(down[1]).mul(h).mul(P.lean).add(sin(turn).mul(off))));
    const size = wide.mul(s0.w.mul(0.5).add(1.05)), toCam = cameraPosition.sub(mid), dc = length(toCam), fwd = toCam.div(dc), right = normalize(vec3(fwd.z, 0.0001, fwd.x.negate())), up = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(up.mul(corner.y.mul(size)));
    const q = uv().sub(0.5), vS = varying(s), vP = varying(s0), vH = varying(h), vD = varying(dc), vW = varying(size), a = vP.y.add(t.mul(0.006)), u2 = vec2(q.x.mul(cos(a)).sub(q.y.mul(sin(a))), q.x.mul(sin(a)).add(q.y.mul(cos(a))));
    const b1 = texture(noiseTex, u2.mul(0.55).add(vP.y.mul(3.7))).g, b2 = texture(noiseTex, u2.mul(1.5).add(vP.w.mul(5.1)).sub(vec2(0, t.mul(0.004)))).r, round = smoothstep(0.5, 0.08, length(q)), puff = smoothstep(0.3, 0.82, round.mul(b1.mul(0.75).add(b2.mul(0.5)).add(0.28)));
    // lit from the sun's side, darker below and inside; ash dark at the crater, paler as it thins
    const sunUp = dot(vec3(varying(right.x).mul(q.x).add(varying(up.x).mul(q.y)), varying(up.y).mul(q.y), varying(right.z).mul(q.x).add(varying(up.z).mul(q.y))).mul(2), V.U.sun), lit = smoothstep(-0.7, 0.8, sunUp.add(b1.sub(0.5).mul(1.3)));
    const ash = mix(vec3(0.2, 0.18, 0.17), vec3(0.56, 0.55, 0.55), smoothstep(0, 0.6, vS)), col = ash.mul(light.sky.mul(0.62).add(light.sun.mul(lit.mul(0.85).add(0.05))));
    const red = vec3(1, 0.2, 0.035).mul(smoothstep(1500, 0, vH.add(q.y.mul(vW).mul(0.7)).add(b2.mul(260)))).mul(V.U.night.mul(0.95).add(0.035)).mul(smoothstep(0.35, -0.45, q.y).mul(0.7).add(0.3));
    asLight(m).colorNode = paintedLight(col).add(red);
    m.opacityNode = puff.mul(smoothstep(0, 0.012, vS)).mul(pow(vS.oneMinus(), 0.9)).mul(mix(float(0.92), float(0.34), smoothstep(0, 0.7, vS))).mul(smoothstep(vW.mul(0.15), vW.mul(0.8), vD))
        // (gone before it reaches the lake at its foot, or each card would be cut off there in a straight line)
        .mul(smoothstep(P.from[1] - 30, P.from[1] + 110, positionWorld.y)).clamp(0, 0.95);
    m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; me.name = "smoke"; V.group.add(me); return me;
}
// now and then the lake throws up a fountain: gouts of molten rock that go up, turn over and fall back
function fountains(V, l) {
    const n = 90, r = rng(V.isle.D.seed + 91), A = new Float32Array(n * 4), g = new THREE.InstancedBufferGeometry();
    for (let i = 0; i < n; i++) A.set([r(), r() * 6.283, r(), i % 2], i * 4);
    g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute("aS", new THREE.InstancedBufferAttribute(A, 4)); g.instanceCount = n;
    const a = attribute("aS", "vec4"), corner = attribute("position", "vec3"), t = V.U.time, which = a.w;
    // (each of the two plays for a while and rests)
    const play = smoothstep(0.15, 0.7, sin(t.mul(0.21).add(which.mul(3.4)))), up = a.z.mul(16).add(17).mul(play.mul(0.5).add(0.5)), life = fract(a.x.add(t.mul(0.31))), s = life.mul(up.div(4.9)), out = a.z.oneMinus().mul(7).add(1.5);
    const foot = mix(vec3(l.x - l.rmin * 0.42, l.level, l.z + l.rmin * 0.22), vec3(l.x + l.rmin * 0.3, l.level, l.z - l.rmin * 0.3), which).add(vec3(V.isle.X, 0, V.isle.Z));
    const mid = foot.add(vec3(cos(a.y).mul(out).mul(s), up.mul(s).sub(s.mul(s).mul(4.9)), sin(a.y).mul(out).mul(s)));
    const toCam = cameraPosition.sub(mid), fwd = normalize(toCam), right = normalize(vec3(fwd.z, 0.0001, fwd.x.negate())), top = normalize(vec3(fwd.x.mul(fwd.y).negate(), float(1).sub(fwd.y.mul(fwd.y)).max(0.05), fwd.z.mul(fwd.y).negate()));
    const size = a.z.mul(2.6).add(1.4).mul(life.mul(0.5).oneMinus()).mul(play);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.positionNode = mid.add(right.mul(corner.x.mul(size))).add(top.mul(corner.y.mul(size).mul(1.6)));
    const vLife = varying(life);
    m.colorNode = mix(vec3(3, 1.1, 0.12), vec3(1.1, 0.1, 0.004), smoothstep(0.1, 0.9, vLife));
    m.opacityNode = smoothstep(0.5, 0.2, length(uv().sub(0.5))).mul(smoothstep(1, 0.7, vLife));
    m.hazeNode = tallHaze;
    const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.renderOrder = 4; me.name = "fountain"; V.group.add(me); return me;
}
export function makeFire(V, light) {
    const K = VIEW[V.isle.key] || {}, F = { lava: lavaMaterial(V), meshes: [plumeMesh(V, V.isle.D.fire.plume, light)] };
    if (K.seam) F.meshes.push(seamMesh(V, K.seam));
    for (const l of V.isle.C.lakes) if (l.lava) F.meshes.push(fountains(V, l));
    return F;
}
export function dropFire(F) { F.lava.dispose(); for (const m of F.meshes) m.material.dispose(); }
