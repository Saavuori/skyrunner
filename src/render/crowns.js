import { dot, float, floor, fract, length, max, select, smoothstep, sqrt, texture, vec2, vec3 } from "three/tsl";
import { noiseTex } from "./sea.js";

// ---------- a forest seen from above ----------
// Beyond the trees that are drawn, or between them, a forest is its crowns: domes of many sizes pushed against each other, each
// with its own height and its own green, dark where they meet. p: metres on the ground (vec2); px: metres a pixel covers there;
// size: the crowns' spacing (m). → h: 0 in the gaps to 1 on the tallest; lean: which way the crown's side faces (vec2);
// own: three numbers of the crown's own (0 to 1); show: how much of it a pixel still tells apart (use it to fade to the mean).
const own3 = p => { const a = fract(vec3(p.x, p.y, p.x).mul(vec3(0.1031, 0.103, 0.0973))), b = a.add(dot(a, a.yzx.add(33.33))); return fract(b.xxy.add(b.yzz).mul(b.zyx)); };
export function crowns(p, px, size) {
    // (the leaves' own raggedness: the domes' edges pushed about, or they are bubbles)
    const rag = texture(noiseTex, p.div(size * 1.9)).level(1).rg.sub(0.5).mul(0.55).add(texture(noiseTex, p.div(size * 0.53).add(0.4)).level(1).gr.sub(0.5).mul(0.24)).mul(smoothstep(size * 0.5, size * 0.12, px));
    const q = p.div(size).add(rag).toVar(), c = floor(q).toVar(), f = q.sub(c).toVar(), top = float(0).toVar(), lean = vec2(0).toVar(), own = vec3(0.5).toVar();
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const r = own3(c.add(vec2(i, j)).add(4096)).toVar(), at = f.sub(vec2(i, j).add(0.5).add(r.xy.sub(0.5).mul(0.85))).toVar(), R = r.z.mul(0.42).add(0.5), d = length(at).div(R), h = sqrt(max(float(1).sub(d.mul(d)), 0)).mul(R.mul(0.75)).add(r.x.mul(0.22)).mul(smoothstep(1.02, 0.86, d)).toVar(), on = h.greaterThan(top).toVar();
        lean.assign(select(on, at.div(R), lean)); own.assign(select(on, fract(r.mul(7.31).add(r.yzx)), own)); top.assign(max(top, h));
    }
    return { h: top.mul(1.25).min(1), lean, own, show: smoothstep(size * 0.75, size * 0.2, px) };
}
