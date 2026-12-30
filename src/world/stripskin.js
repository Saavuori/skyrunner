// An authored island's strip laid in the ground it lies on (data/isleview.js runway): black ash, packed snow and gravel,
// red earth, coral sand, worn grass. Drawn only. The colour is worked out in the strip's own frame (metres across and
// along), so it lies the same wherever the floating origin is: patches, stones, two ruts where the wheels run, scuffed
// where they touch down, and edges that fray into the ground round them.
import * as THREE from "three";
import { abs, attribute, float, max, min, mix, smoothstep, step, texture, vec2, vec3 } from "three/tsl";
import { lin } from "../render/graphics.js";
import { noiseTex } from "../render/sea.js";
import { inLandLight } from "../render/landlight.js";

const made = new Map();
// R: { base, patch, stone, rut: colours; stones: how thick the stones lie (0 to 1) }; ground: the colour round the strip
export function stripSkin(R, ground) {
    const key = JSON.stringify([R, ground]);
    if (made.has(key)) return made.get(key);
    const col = v => { const c = lin(v); return vec3(c.r, c.g, c.b); };
    // (this project keeps three's colour management off: lin() is what makes a colour linear)
    const g = new THREE.Color(ground[0] / 255, ground[1] / 255, ground[2] / 255).convertSRGBToLinear();
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // (at: x across, y along, from the strip's middle; of: its half width and half length, and 1 where wheels run)
    const at = attribute("aAt", "vec2"), of = attribute("aOf", "vec3");
    const n = (k, ch, o = 0) => texture(noiseTex, at.div(k).add(o))[ch];
    const broad = n(23, "r"), mid = n(6.1, "g", 0.37), fine = n(1.7, "r", 0.61);
    let c = mix(col(R.base), col(R.patch), smoothstep(0.42, 0.62, broad.mul(0.65).add(mid.mul(0.35))));
    c = mix(c, col(R.stone), smoothstep(0.7, 0.8, n(2.6, "g", 0.13)).mul(R.stones));
    c = c.mul(fine.mul(0.42).add(mid.mul(0.2)).add(0.69));
    // the ruts wander a little and break off where the ground is hard; round the touchdown zones they spread and darken
    const along = abs(at.y), touch = smoothstep(190, 60, of.y.sub(along)).mul(smoothstep(20, 60, of.y.sub(along)));
    const off = abs(abs(at.x.add(mid.sub(0.5).mul(0.7))).sub(1.25));
    const rut = smoothstep(float(0.75).add(touch.mul(0.9)), 0.15, off).mul(smoothstep(0.2, 0.55, mid.add(touch.mul(0.35)))).mul(of.z);
    c = mix(c, col(R.rut).mul(fine.mul(0.4).add(0.8)), rut.mul(0.88));
    // towards the edge the ground round the strip takes over, in tongues, and past it there is nothing to draw
    const edge = min(of.x.add(1).sub(abs(at.x)), of.y.add(4).sub(along)).add(n(9, "g", 0.8).sub(0.5).mul(3.2)).add(fine.sub(0.5).mul(1.6));
    c = mix(c, vec3(g.r, g.g, g.b).mul(mid.mul(0.5).add(0.75)), smoothstep(2.8, 0.2, edge));
    m.colorNode = c;
    m.opacityNode = step(0, max(edge, -1));
    m.alphaTest = 0.5;
    inLandLight(m, null, true);
    made.set(key, m);
    return m;
}
