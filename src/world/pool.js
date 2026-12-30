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
        drop() { for (const me of meshes) group.remove(me); g.dispose(); },
    };
}

// the pools of one group of things, fed by squares: each square { x, z, size, parts: [{ pool, far, n, data }] }
export function makePools(make) {
    const pools = new Map();
    let chosen = "";
    return {
        pools,
        // the parts near enough to the eye, copied where the choice is not the one there already
        show(cells, ex, ez) {
            const near = []; let key = "";
            for (const [name, c] of cells) {
                const d = Math.hypot(c.x - ex, c.z - ez);
                c.parts.forEach((p, i) => { if (d < p.far + c.size * 0.6) { near.push({ d, p }); key += name + ":" + i + ";"; } });
            }
            if (key === chosen) return;
            chosen = key; near.sort((a, b) => a.d - b.d);
            const by = new Map(); for (const { p } of near) (by.get(p.pool) || by.set(p.pool, []).get(p.pool)).push(p);
            for (const [name] of by) if (!pools.has(name)) pools.set(name, make(name));
            for (const [name, pool] of pools) pool.set(by.get(name) || []);
        },
        drop() { for (const p of pools.values()) p.drop(); pools.clear(); },
    };
}

// several shapes as one, so that they are one draw: aShape tells each corner which shape it belongs to, and the material
// draws to nothing those that are not the instance's own (keep, below)
export function combine(shapes, names) {
    const list = shapes.map(g => g.index ? g.toNonIndexed() : g), total = list.reduce((n, g) => n + g.attributes.position.count, 0), out = new THREE.BufferGeometry();
    for (const name of names) {
        const size = list[0].attributes[name].itemSize, data = new Float32Array(total * size);
        let at = 0; for (const g of list) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
        out.setAttribute(name, new THREE.BufferAttribute(data, size));
    }
    const which = new Float32Array(total);
    let at = 0; list.forEach((g, i) => { which.fill(i, at, at += g.attributes.position.count); });
    out.setAttribute("aShape", new THREE.BufferAttribute(which, 1));
    return out;
}
