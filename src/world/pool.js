// One draw for one kind of thing, however many squares of the sea it comes from: the squares hand in their parts (plain
// arrays), and the parts near enough are copied one after another into the kind's own buffers when the choice changes.
import * as THREE from "three";

// shape: the kind's geometry (copied); attrs: [[name, size]]; cap: the most that are drawn
export function makePool(group, shape, material, attrs, cap, { order = 0, shadow = null } = {}) {
    // (the buffers are of the plain kind: three.js sends a "dynamic" one whole to the card in every frame it is drawn,
    // changed or not, which was most of what the lagoon cost the processor)
    const g = new THREE.InstancedBufferGeometry();
    for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k].clone()); if (shape.index) g.setIndex(shape.index.clone());
    for (const [name, size] of attrs) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(cap * size), size));
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const meshes = [material, shadow].filter(Boolean).map((m, i) => { const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.visible = false; me.renderOrder = i ? -1 : order; group.add(me); return me; });
    return {
        meshes,
        // parts: [{ n, data: [one array for each of attrs] }], the nearest first (what does not fit is the farthest)
        set(parts) {
            let n = 0;
            for (const p of parts) {
                const take = Math.min(p.n, cap - n); if (take <= 0) break;
                attrs.forEach(([name, size], k) => g.getAttribute(name).array.set(p.data[k].subarray(0, take * size), n * size));
                n += take;
            }
            if (n) for (const [name, size] of attrs) { const a = g.getAttribute(name); a.clearUpdateRanges(); a.addUpdateRange(0, n * size); a.needsUpdate = true; }
            g.instanceCount = n; for (const me of meshes) me.visible = n > 0;
        },
        // one of them, of no size (its numbers all nought): drawn once while nothing is seen of it, so that its shader is
        // made under the loading cover and not at its first showing
        warm() { g.instanceCount = 1; for (const me of meshes) me.visible = true; },
        drop() { for (const me of meshes) group.remove(me); g.dispose(); },
    };
}

// the pools of one group of things, fed by squares: each square { x, z, size, parts: [{ pool, far, n, data }] }
export function makePools(make) {
    const pools = new Map();
    let chosen = "";
    return {
        pools,
        // the parts near enough to the eye and before it (fx, fz: which way it looks), copied where the choice is not the one
        // there already. A part with `near: [m, pool]` goes to that pool's finer shape while its square is so near
        show(cells, ex, ez, fx, fz) {
            const near = []; let key = "";
            for (const [name, c] of cells) {
                const dx = c.x - ex, dz = c.z - ez, d = Math.hypot(dx, dz), ahead = dx * fx + dz * fz;
                // (behind the eye or well off to its side: not drawn at all)
                if ((fx || fz) && (Math.abs(dx * fz - dz * fx) > Math.max(0, ahead) * 1.7 + c.size * 0.75 || ahead < -c.size * 0.75)) continue;
                c.parts.forEach((p, i) => {
                    if (d >= p.far + c.size * 0.5) return;
                    const pool = p.near && d - c.size * 0.5 < p.near[0] ? p.near[1] : p.pool;
                    near.push({ d, p, pool }); key += name + ":" + i + ":" + pool + ";";
                });
            }
            if (key === chosen) return;
            chosen = key; near.sort((a, b) => a.d - b.d);
            const by = new Map(); for (const { p, pool } of near) (by.get(pool) || by.set(pool, []).get(pool)).push(p);
            for (const [name] of by) if (!pools.has(name)) pools.set(name, make(name));
            for (const [name, pool] of pools) pool.set(by.get(name) || []);
        },
        warm(names) { for (const name of names) if (!pools.has(name)) { pools.set(name, make(name)); pools.get(name).warm(); } },
        // (after warming: whatever is chosen next is copied anew)
        cool() { for (const p of pools.values()) p.set([]); chosen = null; },
        drop() { for (const p of pools.values()) p.drop(); pools.clear(); },
    };
}

// several shapes as one, so that they are one draw: each corner is told which shape it belongs to, and the material draws
// to nothing those that are not the instance's own. It is told in aFlex.y where the shapes have aFlex, else in aShape: the
// card takes no more than eight buffers for one draw, the shape's and the instances' together
export function combine(shapes, names) {
    const list = shapes.map(g => g.index ? g.toNonIndexed() : g), total = list.reduce((n, g) => n + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const name of names) {
        const size = list[0].attributes[name].itemSize, data = new Float32Array(total * size);
        let at = 0; for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    const which = new Float32Array(total);
    let at = 0; list.forEach((g, i) => { which.fill(i, at, at += g.attributes.position.count); });
    if (names.includes("aFlex")) { const f = out.getAttribute("aFlex"); for (let i = 0; i < total; i++) f.setY(i, which[i]); }
    else out.setAttribute("aShape", new THREE.BufferAttribute(which, 1));
    return out;
}

// a shape of bare triangles: [[a, b, c, colour, beat at a, b, c], ...], each corner [x, y, z]. aCol, aFlex (how much the
// corner beats), and normals turned up
export function flat(list) {
    const n = list.length * 3, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), flex = new Float32Array(n * 3), nor = new Float32Array(n * 3);
    list.forEach(([a, b, c, colour, beat = [0, 0, 0]], t) => {
        const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
        let x = u[1] * v[2] - u[2] * v[1], y = u[2] * v[0] - u[0] * v[2], z = u[0] * v[1] - u[1] * v[0];
        const l = (Math.hypot(x, y, z) || 1) * (y < 0 ? -1 : 1); x /= l; y /= l; z /= l;
        [a, b, c].forEach((p, k) => { const i = (t * 3 + k) * 3; pos.set(p, i); col.set(colour, i); flex[i] = beat[k]; nor.set([x, y, z], i); });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    g.setAttribute("aCol", new THREE.BufferAttribute(col, 3)); g.setAttribute("aFlex", new THREE.BufferAttribute(flex, 3));
    return g;
}
