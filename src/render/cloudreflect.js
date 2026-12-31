import { Fn, If, max, mix, smoothstep, texture, vec3 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { cloudNoiseTex } from "./sky.js";
import { CL, TOPS, cfU, cloudMap } from "./cloudfield.js";
import { paintedLight } from "./tone.js";

// ---------- the cumulus in water ----------
// Where the reflected ray R from W meets the clouds' bases and middles, read from the cloud field (render/cloudfield.js) and laid
// over the colour `sky`. slices: [height over the base, how lit, how much]. level: inside a branch a picture is read with its
// level given. The salt mirror reads them into its strip; the sea and the lakes read one slice as they are drawn.
// soft: for the sea, where neighbouring pixels on a wave look hundreds of metres apart: the coarsest noise alone and wide
// edges, or what they meet comes out as flat patches with the pixels' own outlines
export function cloudsOver(W, R, sky, slices, level = false, soft = false) {
    const up = max(R.y, 0.02), read = (t, at) => level ? texture(t, at).level(0) : texture(t, at);
    let out = sky;
    for (const [rise, light, much] of slices) {
        const q = W.xz.add(R.xz.mul(cfU.uMid.add(rise - 60).sub(W.y).div(up))), d = q.sub(cfU.uAt), m = read(cloudMap, d.div(cfU.uSize).add(0.5));
        const coarse = read(cloudNoiseTex, q.div(1400)).r.mul(0.45);
        const wob = soft ? coarse.add(0.275) : coarse.add(read(cloudNoiseTex, q.div(330)).r.mul(0.35)).add(read(cloudNoiseTex, q.div(83)).r.mul(0.2));
        const c = smoothstep(soft ? 0 : 0.1, soft ? 1.2 : 0.85, m.r.mul(wob.mul(2.2).sub(0.25).max(0))).mul(smoothstep(rise - (soft ? 80 : 0), rise + (soft ? 240 : 90), m.g.mul(TOPS).add(20))).mul(smoothstep(cfU.uSize.mul(0.49), cfU.uSize.mul(0.4), max(d.x.abs(), d.y.abs()))).mul(smoothstep(0.015, 0.09, R.y));
        out = mix(out, paintedLight(mix(CL.uAmbC, CL.uTop, light)).mul(1.25), c.mul(much));
    }
    return out;
}
// on High and Ultra only (set each frame by render/sea.js seaFrame)
const uOn = uniform(0);
export function cloudsInWater(on) { uOn.value = on ? 1 : 0; }
// the sky as open water shows it, with the clouds in it. k: how much of them (0 to 1: by how rough and how far the water is)
// sea: the soft read, and none along nearly level rays, which reach the clouds kilometres out
export const waterSky = (W, R, sky, k, sea = false) => Fn(() => {
    const out = vec3(sky).toVar(), much = sea ? k.mul(smoothstep(0.05, 0.2, R.y)) : k;
    If(uOn.greaterThan(0.5), () => { out.assign(mix(out, cloudsOver(W, R, out, [[60, 0.75, 0.9]], true, sea), much)); });
    return out;
})();
