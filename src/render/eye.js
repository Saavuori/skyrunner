import * as THREE from "three";
import { Fn, clamp, exp, float, log, luminance, max, mix, passTexture, pow, screenUV, texture, vec2, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { exposure } from "./tone.js";
import { EYE } from "../data/light.js";

// ---------- the eye getting used to what it looks at ----------
// How bright the middle of the picture is (the average of its logarithm over a grid of points, those near the middle
// counting most), and from it one number the whole picture is multiplied by: a little darker towards the sun and over
// snow, a little brighter in a forest or under a cloud. It follows slowly, faster into the light than out of it. The time of day is
// not its business: that is adaptTo in render/sky.js. It stays on the GPU, in a picture of one pixel, so nothing is
// waited for. EYE in src/data/light.js has the numbers.
// tick: the seconds since the last frame, given by the render loop (main.js), so held and stepped frames repeat exactly
export const EYE_T = { dt: 1 / 60, fresh: true };
const _quad = new THREE.QuadMesh();
let _state;
class EyeNode extends THREE.Node {
    static get type() { return "EyeNode"; }
    constructor(colour) {
        super("vec4");
        this.colour = colour; this.updateBeforeType = THREE.NodeUpdateType.FRAME;
        const rt = () => { const r = new THREE.RenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType }); r.texture.minFilter = r.texture.magFilter = THREE.NearestFilter; return r; };
        this._now = rt(); this._last = rt(); this._now.texture.name = "eye.now"; this._last.texture.name = "eye.last";
        this.U = { dt: uniform(1 / 60), fresh: uniform(1) };
        this._mat = new THREE.NodeMaterial(); this._mat.name = "eye";
        this._tex = passTexture(this, this._now.texture);
        this._first = true;
    }
    getTextureNode() { return this._tex; }
    updateBefore({ renderer }) {
        this.U.dt.value = EYE_T.dt; this.U.fresh.value = this._first || EYE_T.fresh ? 1 : 0; this._first = EYE_T.fresh = false;
        _state = THREE.RendererUtils.resetRendererState(renderer, _state);
        _quad.material = this._mat; renderer.setRenderTarget(this._now); _quad.render(renderer);
        renderer.setRenderTarget(null);
        renderer.copyTextureToTexture(this._now.texture, this._last.texture);
        THREE.RendererUtils.restoreRendererState(renderer, _state);
    }
    setup() {
        const { dt, fresh } = this.U, col = this.colour, W = 9, H = 6;
        this._mat.fragmentNode = Fn(() => {
            const sum = float(0).toVar(); let all = 0;
            for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
                const u = (i + 0.5) / W, v = (j + 0.5) / H, w = Math.exp(-3 * ((u - 0.5) ** 2 + (v - 0.5) ** 2)); all += w;
                // (what is brighter than white counts as white: the sun's disc and its glitter say little)
                sum.addAssign(log(clamp(luminance(col.sample(vec2(u, v)).rgb).mul(exposure), 0.004, 1.6)).mul(w));
            }
            const seen = exp(sum.div(all)), want = clamp(pow(float(EYE.key).div(max(seen, 1e-3)), EYE.share), EYE.least, EYE.most);
            const was = texture(this._last.texture, screenUV).r, k = want.lessThan(was).select(float(EYE.down), float(EYE.up));
            return vec4(mix(mix(was, want, exp(k.mul(dt).negate()).oneMinus()), want, fresh), 0, 0, 1);
        })();
        this._mat.needsUpdate = true;
        return this._tex;
    }
    dispose() { this._now.dispose(); this._last.dispose(); this._mat.dispose(); }
}
// the node for a picture (a texture node of the scene's light); its texture's red is what to multiply by
export const eye = colour => new EyeNode(colour);
