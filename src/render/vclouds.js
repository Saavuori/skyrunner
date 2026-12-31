import * as THREE from "three";
import { Break, Fn, If, Loop, clamp, dot, exp, float, getScreenPosition, getViewPosition, interleavedGradientNoise, length, max, min, mix, normalize, passTexture, pow, screenCoordinate, smoothstep, sqrt, texture, texture3D, uv, vec2, vec3, vec4 } from "three/tsl";
import { uniform } from "./uniforms.js";
import { draw } from "./tier.js";
import { hazeColor, hazeOf, skyUniforms } from "./sky.js";
import { CL, LIFT, SHEAR, TOPS, cfU, cloudMap, cloudNoise } from "./cloudfield.js";

// ---------- volumetric clouds: the cumulus raymarched through their cover map and a 3D noise ----------
// From Medium up the cumulus are not puff sprites but a volume, raymarched at half the screen's resolution each
// frame (in the manner of Schneider's Horizon Zero Dawn clouds and Hillaire's Frostbite ones): the cover map
// (render/cloudfield.js) says how much cloud stands over a place and how high its top is; between the flat base (all
// the clouds share a condensation level) and the domed top, a Perlin-Worley noise gives the heaps their shape and
// three finer Worley noises erode the edges: billowing cauliflower tops, wispier bases. Each sample is lit by a short
// march towards the sun (Beer's law, the "powder" darkening of the sunlit side's crevices, and three octaves of
// multiple scattering, which let light deep into the cloud), a two-lobe phase function (the silver lining looking
// towards the sun, a softer glow away from it), and the sky's light from above, dimmer towards the base. The colours
// are the atmosphere's (world/daytime.js setCloudLight), and every sample is hazed by the air in front of it as the
// rest of the world is (hazeColor, fogDensity). The march starts at a different jitter every frame and a temporal pass
// blends each frame into the last ones, reprojected (so the noise settles into smooth clouds); the post chain
// (render/post.js) composites the result over the scene, so the ground, the hills and the aircraft hide what is behind
// them. Its cost: VC (steps) and the half resolution; docs/PERFORMANCE.md has what it measured.
// (div: the clouds' picture is a `div`th of the screen's each way. On a screen wider than `subAbove` the march draws
// only every other pixel of it each way, another one in each of four frames, and the temporal pass puts them together:
// as sharp as the whole, for a quarter of the rays)
export const VC = { steps: 180, light: 3, div: 2, subAbove: 1500, eat: 0.5, sigma: 0.062, scale: 950, detail: 110, blend: 0.85, maxDist: 24000, air: 0.55, gain: 1.05 };
const SLOTS = [[0, 0], [1, 1], [1, 0], [0, 1]];
const _quad = new THREE.QuadMesh(), _size = new THREE.Vector2(), _cam = new THREE.PerspectiveCamera();
let _state;
// (the noise is made while the game loads when it will be wanted: a fifth of a second on a desktop)
if (draw().clouds) cloudNoise();

class CloudsNode extends THREE.Node {
    static get type() { return "CloudsNode"; }
    constructor(depthNode, camera) {
        super("vec4");
        this.depthNode = depthNode; this.camera = camera;
        this.updateBeforeType = THREE.NodeUpdateType.FRAME;
        const rt = () => { const r = new THREE.RenderTarget(1, 1, { depthBuffer: false, type: THREE.HalfFloatType }); r.texture.minFilter = r.texture.magFilter = THREE.LinearFilter; return r; };
        this._march = rt(); this._resolve = rt(); this._history = rt(); this._depth = rt(); this._front = rt();
        this._depth.texture.minFilter = this._depth.texture.magFilter = this._front.texture.minFilter = this._front.texture.magFilter = THREE.NearestFilter;
        this._march.texture.name = "clouds.march"; this._resolve.texture.name = "clouds.resolve"; this._history.texture.name = "clouds.history";
        this.U = { invProj: uniform(new THREE.Matrix4()), camWorld: uniform(new THREE.Matrix4()), camPos: uniform(new THREE.Vector3()), prevView: uniform(new THREE.Matrix4()), prevProj: uniform(new THREE.Matrix4()),
            frame: uniform(0), jit: uniform(new THREE.Vector2()), pix: uniform(0.003), res: uniform(new THREE.Vector2(1, 1)), mres: uniform(new THREE.Vector2(1, 1)), sub: uniform(1), slot: uniform(new THREE.Vector2()), full: uniform(new THREE.Vector2(1, 1)), fresh: uniform(1) };
        this._depthMat = new THREE.NodeMaterial(); this._depthMat.name = "clouds.depth";
        // how far the scene is (m) at a full-resolution position (the sky is far), and the half-resolution depth
        const U = this.U;
        this._sceneAt = p => { const z = depthNode.sample(p).r; return z.greaterThanEqual(0.99999).select(float(6e4), length3(getViewPosition(p, z, U.invProj))); };
        this._halfDepth = texture(this._depth.texture);
        this._marchMat = new THREE.NodeMaterial(); this._marchMat.name = "clouds.march";
        this._frontMat = new THREE.NodeMaterial(); this._frontMat.name = "clouds.front";
        this._resolveMat = new THREE.NodeMaterial(); this._resolveMat.name = "clouds.resolve";
        this._textureNode = passTexture(this, this._resolve.texture);
        this._frame = 0;
    }
    getTextureNode() { return this._textureNode; }
    setSize(w, h) {
        const sub = w > VC.subAbove ? 2 : 1;
        w = Math.max(1, Math.round(w / VC.div)); h = Math.max(1, Math.round(h / VC.div));
        if (this._resolve.width === w && this._resolve.height === h && this.U.sub.value === sub) return false;
        const mw = Math.ceil(w / sub), mh = Math.ceil(h / sub);
        this._march.setSize(mw, mh); this._front.setSize(mw, mh);
        this._resolve.setSize(w, h); this._history.setSize(w, h); this._depth.setSize(w, h);
        this.U.res.value.set(w, h); this.U.mres.value.set(mw, mh); this.U.sub.value = sub;
        return true;
    }
    updateBefore({ renderer }) {
        const U = this.U, cam = this.camera;
        // the camera without the anti-aliasing's jitter (TRAA moves the projection a fraction of a pixel each frame)
        _cam.copy(cam); _cam.clearViewOffset(); _cam.updateMatrixWorld();
        // last frame's view, for the temporal pass
        if (!this._lastView) { this._lastView = _cam.matrixWorldInverse.clone(); this._lastProj = _cam.projectionMatrix.clone(); }
        U.prevView.value.copy(this._lastView); U.prevProj.value.copy(this._lastProj);
        U.invProj.value.copy(_cam.projectionMatrixInverse); U.camWorld.value.copy(_cam.matrixWorld); U.camPos.value.setFromMatrixPosition(_cam.matrixWorld);
        this._lastView.copy(_cam.matrixWorldInverse); this._lastProj.copy(_cam.projectionMatrix);
        U.frame.value = this._frame++ % 64;
        // where in its pixel this frame's ray goes (a low-discrepancy sequence: over a few frames the temporal pass sees
        // the whole pixel, so the clouds' edges are smooth rather than stepped at the half resolution)
        U.jit.value.set((this._frame * 0.7548776662) % 1 - 0.5, (this._frame * 0.5698402910) % 1 - 0.5);
        _state = THREE.RendererUtils.resetRendererState(renderer, _state);
        const size = renderer.getDrawingBufferSize(_size);
        if (this.setSize(size.width, size.height)) U.fresh.value = 1;
        U.full.value.set(size.width, size.height);
        // which of each four pixels the march draws this frame (where it draws them all: the one)
        const slot = U.sub.value > 1 ? SLOTS[this._frame % 4] : SLOTS[0];
        U.slot.value.set(slot[0], slot[1]);
        // the angle one half-resolution pixel spans (rad): how much of a cloud it covers at a distance
        U.pix.value = 2 * Math.tan(THREE.MathUtils.degToRad(_cam.fov) / 2) / U.res.value.y;
        renderer.setClearColor(0x000000, 1);
        _quad.material = this._depthMat; renderer.setRenderTarget(this._depth); _quad.render(renderer);
        _quad.material = this._marchMat; renderer.setRenderTarget(this._march); _quad.render(renderer);
        _quad.material = this._frontMat; renderer.setRenderTarget(this._front); _quad.render(renderer);
        _quad.material = this._resolveMat; renderer.setRenderTarget(this._resolve); _quad.render(renderer);
        renderer.setRenderTarget(null);
        renderer.copyTextureToTexture(this._resolve.texture, this._history.texture);
        U.fresh.value = 0;
        THREE.RendererUtils.restoreRendererState(renderer, _state);
    }
    setup(builder) {
        const U = this.U, noise = cloudNoise(), depthNode = this.depthNode;
        // the ray through a screen position: from the camera, in world space; and how far the scene is along it
        const rayDir = Fn(([p]) => normalize(U.camWorld.mul(vec4(getViewPosition(p, float(0.5), U.invProj), 0)).xyz));
        const sceneAt = this._sceneAt;
        // the half-resolution depth: the nearest of the four pixels each texel covers (so the clouds stop at the aircraft
        // and the hills rather than run over their edges), which the march and the upsampling both use
        const depthDown = Fn(() => {
            const p = uv(), e = vec2(0.25).div(U.res);
            const a = min(sceneAt(p.add(e.mul(vec2(-1, -1)))), sceneAt(p.add(e.mul(vec2(1, -1))))), b = min(sceneAt(p.add(e.mul(vec2(-1, 1)))), sceneAt(p.add(e)));
            return vec4(min(a, b), 0, 0, 1);
        });
        const halfDepth = this._halfDepth;
        const shear = y => vec2(SHEAR[0], SHEAR[1]).mul(max(y.sub(cfU.uBase), 0));
        // how much it is evening (or early morning) for the clouds' light: by the sun's height
        const evening = () => smoothstep(0.17, 0.56, CL.uL.y).oneMinus().mul(smoothstep(-0.07, 0.03, CL.uL.y));
        // the cloud's density at P (per metre); cheap: without the fine erosion (the light march's far samples)
        // t: how far P is along the ray, for how fine the erosion may be (a pixel there must not hold several of its
        // cells, or the edges turn to grain: the fine noise fades into a coarser one, then into none, with distance)
        const density = (P, cheap, t = null) => {
            const q = P.sub(cfU.uWind);
            // the lobes: a Worley noise of cells about a hundred metres across, which swells the heap where a cell is
            // and pinches it between them, up its sides and over its top (else the cover map's smooth domes show)
            const qd = q.mul(vec3(1, 1.4, 1)), fb = e => e.g.mul(0.625).add(e.b.mul(0.25)).add(e.a.mul(0.125));
            const wl = texture3D(noise, qd.div(VC.detail * 4)), lobe = fb(wl);
            // (the map is one picture seen from above: read straight down, everything in it stood upright, and its walls
            // showed against the sun as thin upright scratches. So a column leans with the wind's shear, and is read a
            // little aside by a noise that changes with the height)
            const m = texture(cloudMap, P.xz.add(shear(P.y)).add(wl.gb.sub(0.35).mul(160)).sub(cfU.uAt).div(cfU.uSize).add(0.5));
            // the cloud's top here: the cover map's dome, raised into towers and lowered between them by a slow noise
            // (so the tops are heaped, never a plateau)
            const tw = texture3D(noise, vec3(q.x, 0, q.z).div(VC.scale * 0.55)).r;
            // (a tall one is one body: its top is heaped less deeply, or it came apart into columns)
            const tall = smoothstep(500, 1400, m.g.mul(TOPS)), top = m.g.mul(TOPS).mul(mix(tw.mul(1.4).add(0.35), tw.mul(0.55).add(0.75), tall)), base = cfU.uBase.add(m.b.mul(LIFT));
            // (no one level for all: each cloud's base wavers 60 to 100 m from place to place and is torn by the lobes, or,
            // level with the eye, it cut a mountain across with a ruled line. Mostly upwards, so that the march's slab need
            // not reach lower; thin clouds less, which it would eat. From noises already read)
            const waver = clamp(tw.sub(0.5).mul(450), -100, 100).add(clamp(lobe.sub(0.45).mul(320), -90, 90)).sub(90).min(40).mul(smoothstep(80, 400, m.g.mul(TOPS)));
            const h = P.y.sub(base).add(waver).div(max(top, 1)), hl = h.mul(lobe.mul(-0.6).add(1.3));
            // flat underneath (a sharp base at the condensation level), rounding off towards the top
            // (and narrower as it rises: a heap, not a column)
            const shape = m.r.mul(lobe.mul(0.8).add(0.55)).mul(smoothstep(0, mix(float(0.1), mix(float(0.14), float(0.3), smoothstep(150, 500, m.b.mul(LIFT))), tall), h)).mul(clamp(float(1).sub(pow(clamp(hl, 0, 1), mix(float(1.5), float(2.2), tall))), 0, 1)).mul(smoothstep(0.02, 0.12, m.g.mul(TOPS / 100)));
            const n = texture3D(noise, q.div(VC.scale)).r;
            // the heap: where the noise stands above what the cover leaves, cloud, quickly dense within
            // (thin at first and denser inwards; the cover's ragged rim makes no scraps of its own)
            let d = clamp(n.sub(shape.oneMinus()).div(max(shape, 0.05)), 0, 1).mul(smoothstep(mix(float(0.08), float(0.2), tall), mix(float(0.5), float(0.62), tall), shape)).mul(1.35).min(1);
            if (!cheap) {
                const fine = fb(texture3D(noise, qd.div(VC.detail)));
                // (a cell of the fine noise is detail / 64 m: it shows while a pixel spans less than two of them)
                const foot = t ? t.mul(U.pix) : float(0), cell = VC.detail / 64;
                const fbm = mix(lobe, lobe.mul(0.4).add(fine.mul(0.6)), smoothstep(cell * 3, cell * 1.5, foot)), strength = smoothstep(cell * 4 * 4, cell * 4 * 2, foot);
                // the edges eaten away: wisps low in the cloud (eaten where the cells are), billows higher up (eaten
                // between them, which leaves their round lobes standing: the cauliflower)
                // (close to, a third size: the small curls on the lobes)
                const tiny = fb(texture3D(noise, qd.div(VC.detail / 4.3).add(0.37))), near = smoothstep(cell * 0.7, cell * 0.2, foot);
                const curl = mix(fbm, fbm.mul(0.72).add(tiny.mul(0.28)), near);
                const er = mix(curl, curl.oneMinus(), clamp(h.mul(4), 0, 1)).mul(strength.mul(0.5).add(0.5)).mul(VC.eat).mul(tall.mul(-0.3).add(1));
                d = clamp(d.sub(er).div(er.oneMinus()), 0, 1);
                // the base is thinner than the heads, which are packed with the most water
                // (thin at the very rim, so that an edge is soft and not cut out)
                d = pow(d, 0.75).mul(smoothstep(0, 0.22, d)).mul(mix(float(0.55), float(1.25), clamp(h.mul(1.6), 0, 1)));
            }
            // the shower clouds are denser
            return d.mul(VC.sigma).mul(m.a.mul(0.8).add(1));
        };
        // Henyey-Greenstein
        const hg = (c, g) => float(1 - g * g).div(pow(float(1 + g * g).sub(c.mul(2 * g)), 1.5)).mul(1 / (4 * Math.PI));
        const lin = c => pow(c, vec3(2.2));
        // where the ray is between the clouds' lowest base and highest top (and short of the scene)
        const span = (p, rd, ro) => {
            const far = halfDepth.sample(p).r;
            const lo = cfU.uBase.sub(75), hi = cfU.uTop.add(5), ry = rd.y.abs().lessThan(1e-4).select(float(1e-4), rd.y);
            const ta = lo.sub(ro.y).div(ry), tb = hi.sub(ro.y).div(ry);
            const inside = ro.y.greaterThan(lo).and(ro.y.lessThan(hi));
            return [inside.select(float(0), max(min(ta, tb), 0)), min(min(max(ta, tb), VC.maxDist), far)];
        };
        // how far the clouds seen through a pixel are (the distance where the march first meets cloud of any
        // thickness; the slab's middle where there is none), for the temporal pass to find them in the last frame: a
        // coarse march of the cheap density, unjittered
        const front = Fn(() => {
            const p = uv(), rd = rayDir(p).toVar(), ro = U.camPos, [t0, t1] = span(p, rd, ro);
            const mid = cfU.uBase.add(cfU.uTop).mul(0.5), tm = mid.sub(ro.y).div(rd.y.abs().lessThan(0.02).select(float(0.02), rd.y));
            const d = tm.lessThan(0).select(float(4000), clamp(tm, 200, VC.maxDist)).toVar(), t = t0.toVar();
            If(t1.greaterThan(t0), () => {
                Loop(48, () => {
                    If(t.greaterThanEqual(t1), () => { Break(); });
                    const P = ro.add(rd.mul(t));
                    If(density(P, true).greaterThan(VC.sigma * 0.15), () => { d.assign(t); Break(); });
                    t.addAssign(max(t.mul(0.02), 30));
                });
            });
            return vec4(d, 0, 0, 1);
        });
        const march = Fn(() => {
            const p = uv().mul(U.mres).floor().mul(U.sub).add(U.slot).add(0.5).add(U.jit.mul(U.sub.sub(1).mul(-0.5).add(1))).div(U.res), rd = rayDir(p).toVar(), ro = U.camPos, [t0, t1] = span(p, rd, ro);
            const T = float(1).toVar(), S = vec3(0).toVar();
            If(t1.greaterThan(t0), () => {
                const L = normalize(CL.uL), cosT = dot(rd, L);
                const sunC = lin(CL.uSunC), ambC = lin(CL.uAmbC), topC = lin(CL.uTop), sunGrey = mix(sunC, vec3(dot(sunC, vec3(0.2126, 0.7152, 0.0722))), 0.6);
                // the phase: forward (the silver lining) and a little back-scatter
                const ph1 = mix(hg(cosT, 0.8), hg(cosT, -0.2), 0.35), ph2 = mix(hg(cosT, 0.4), hg(cosT, -0.1), 0.35), ph3 = mix(hg(cosT, 0.2), hg(cosT, -0.05), 0.35);
                const jit = interleavedGradientNoise(screenCoordinate.xy.add(U.frame.div(U.sub.mul(U.sub)).floor().mul(vec2(5.588, 7.931))));
                const t = t0.toVar(), fine = float(0).toVar(), miss = float(0).toVar();
                const haze = hazeColor(rd);
                Loop(VC.steps, ({ i }) => {
                    If(t.greaterThanEqual(t1).or(T.lessThan(0.03)), () => { Break(); });
                    // (the short steps never so short that the steps left can't reach the march's end: from inside a
                    // cloud they would run out a few hundred metres in, and the sky show through)
                    const least = t1.sub(t).div(float(VC.steps).sub(i.toFloat()).max(1)).min(40);
                    // two paces: long strides through clear air (longer still where the map has no cloud), and where
                    // they meet cloud, a step back to march it in short steps (a few metres: else where a ray first
                    // finds the cloud would vary by a whole stride from pixel to pixel, and the edges turn to grain)
                    const dt = fine.greaterThan(0.5).select(max(clamp(t.mul(0.0055), 6, 100), least), max(t.mul(0.011), 22)).toVar(), P = ro.add(rd.mul(t.add(dt.mul(jit)))).toVar();
                    const m = texture(cloudMap, P.xz.add(shear(P.y)).sub(cfU.uAt).div(cfU.uSize).add(0.5));
                    If(m.r.lessThan(0.004), () => { dt.mulAssign(fine.greaterThan(0.5).select(float(1), float(3))); fine.assign(0); });
                    If(m.r.greaterThanEqual(0.004).and(fine.lessThan(0.5)), () => {
                        If(density(P, true).greaterThan(0.00005), () => { fine.assign(1); miss.assign(0); dt.assign(0); });
                    }).ElseIf(m.r.greaterThanEqual(0.004), () => {
                        const sig = density(P, false, t);
                        If(sig.lessThan(0.0002), () => { miss.addAssign(1); If(miss.greaterThan(8), () => { fine.assign(0); }); });
                        If(sig.greaterThanEqual(0.0002), () => {
                            miss.assign(0);
                            // light towards the sun: three samples, much further apart as they go, of the density without its
                            // fine erosion (six with it in the nearer ones cost more than all the rest of the march)
                            const od = float(0).toVar(), s0 = float(0).toVar();
                            for (let k = 0; k < VC.light; k++) {
                                const s1 = 16 * Math.pow(3.6, k);
                                od.addAssign(density(P.add(L.mul((s0.add(s1)).mul(0.5))), true).mul(s1 - (k ? 16 * Math.pow(3.6, k - 1) : 0)));
                                s0.assign(s1);
                            }
                            const base = cfU.uBase.add(m.b.mul(LIFT)), h = clamp(P.y.sub(base).div(max(m.g.mul(TOPS), 1)), 0, 1);
                            // three octaves of multiple scattering (each lets light further in, less sharply forwards)
                            // (the deeper octaves' light has wandered far through the cloud: less of the low sun's colour
                            // is left in it, so a golden-hour cloud's shade is a cool grey, not brown)
                            const ms1 = exp(od.negate()).mul(ph1), ms2 = exp(od.mul(-0.4)).mul(ph2).mul(0.4).add(exp(od.mul(-0.15)).mul(ph3).mul(0.15));
                            // the powder: the sunlit side's crevices and thin edges are darker (fewer paths scatter out)
                            // (seen from the sunny side; looking towards the sun the thin edges are the silver lining instead)
                            const powder = mix(float(1), float(1).sub(exp(sig.mul(-90).sub(od.mul(1.5)))).mul(0.6).add(0.4), clamp(cosT.oneMinus().mul(0.6), 0, 1));
                            const sunL = sunC.mul(ms1).add(sunGrey.mul(ms2)).mul(powder).mul(4 * Math.PI * 0.95);
                            // the sky's light from above, dimmer towards the base; under a shower cloud darker still
                            // a tall cloud's belly is grey: much water stands over it. With the sun low the bellies and
                            // rims take its colour from the side
                            const deep = smoothstep(350, 1600, m.g.mul(TOPS)), belly = deep.mul(clamp(h.mul(1.7), 0, 1).oneMinus());
                            const amb = ambC.mul(mix(0.18, 0.7, pow(h, 0.6))).mul(m.a.mul(-0.5).add(1)).mul(belly.mul(-0.45).add(1)).add(topC.mul(0.06).mul(h));
                            // The evening, coming in from 34 degrees of sun: its light goes softly round and into a cloud, so that the
                            // side towards it is warm (cream on the crests, then gold, then peach and rose), the folds turn by
                            // degrees into a blue-violet shade, never grey, and the rim is only a little brighter (the sharp
                            // first octave on three samples drew thin pale outlines). Gone again after dusk
                            const low = evening();
                            // (with the sun behind the watcher every face seen is a lit one and a tower was one flat colour:
                            // there the shade bites sooner, and the light falls off down the cloud's side)
                            const away = smoothstep(0.1, 0.8, cosT.negate()), h01 = clamp(P.y.sub(cfU.uBase.add(m.b.mul(LIFT))).div(max(m.g.mul(TOPS), 1)), 0, 1);
                            // (nearly set, the warm light reaches further in, or every lump had its own pink and violet: a leopard's coat)
                            const reach = exp(od.mul(mix(mix(float(-0.5), float(-0.3), smoothstep(0.08, 0.19, L.y).oneMinus()), float(-1.3), away))).mul(mix(float(1), smoothstep(0, 0.8, h01).mul(0.65).add(0.35), away)), rim = exp(od.negate()).mul(pow(max(cosT, 0), 8)).mul(0.6);
                            const tint = mix(mix(mix(vec3(1), vec3(1, 0.9, 0.72), smoothstep(0.56, 0.4, L.y)), vec3(1, 0.8, 0.5), smoothstep(0.4, 0.17, L.y)), vec3(1, 0.82, 0.76), smoothstep(0.17, 0.08, L.y));
                            // (nearly set: orange-gold on the sunny crests, a quieter pink only lower down and in the half-shade)
                            const set = smoothstep(0.08, 0.19, L.y).oneMinus(), lum = dot(sunC, vec3(0.2126, 0.7152, 0.0722));
                            const dusky = mix(sunC.mul(tint), vec3(lum), 0.28), gilt = vec3(1.7, 1.02, 0.5).mul(lum);
                            const crest = mix(smoothstep(0.12, 0.55, reach).mul(smoothstep(0, 0.35, h01)), smoothstep(0.06, 0.4, reach), away);
                            const hue = mix(sunC.mul(tint), mix(dusky, gilt, crest), set);
                            // (so low, the sun's light is weak beside the sky's, and the shade's lilac drowned it: turned up as it sets)
                            const warmL = hue.mul(reach.mul(0.9).add(0.08).add(rim)).mul(set.mul(1.4).add(2.2));
                            const shade = mix(amb, vec3(dot(amb, vec3(0.2126, 0.7152, 0.0722))).mul(vec3(1, 0.95, 1.5)), 0.55).mul(vec3(0.8, 0.9, 1.18)).mul(0.38);
                            // (with the sun behind, the shaded side a shade greyer)
                            const cool = mix(shade, vec3(dot(shade, vec3(0.2126, 0.7152, 0.0722))), away.mul(set).mul(0.3));
                            const Lc = mix(sunL.add(amb), warmL.add(cool), low);
                            // this sample's light: hazed by the air in front of it, as the world is
                            // (thinner than the haze low down: most of the way is through the clearer air up there)
                            const f = hazeOf(t.mul(VC.air));
                            // (less of the pale haze over them in the evening: it washed the colours out)
                            const shown = mix(Lc.mul(VC.gain), haze, f.mul(low.mul(-0.6).add(1)));
                            // (inside a cloud the veil is laid on afterwards, evenly: what is near is thinned out here)
                            const a = exp(sig.mul(dt).mul(skyUniforms.uInCloud.mul(smoothstep(600, 200, t)).mul(-0.9).add(1)).negate());
                            S.addAssign(shown.mul(T).mul(a.oneMinus()));
                            T.mulAssign(a);
                        });
                    });
                    t.addAssign(dt);
                });
            });
            return vec4(S, T);
        });
        // the temporal pass: this frame's march blended into the last frames', found where they were on screen then
        // (assuming the cloud sits halfway through the layer along the ray), held to this frame's neighbourhood so
        // nothing smears; a first frame (or a new size) starts afresh
        const marchTex = texture(this._march.texture), histTex = texture(this._history.texture), frontTex = texture(this._front.texture);
        const resolve = Fn(() => {
            const p = uv(), r = p.mul(U.res).floor(), off = r.sub(U.slot);
            // (where the march's texel for this pixel lies; `mine`: the march drew this very pixel this frame)
            const at = off.div(U.sub).add(0.5).div(U.mres), m = off.mod(U.sub).abs(), mine = m.x.add(m.y).lessThan(0.5);
            const cur = marchTex.sample(at).toVar(), d = vec2(1).div(U.mres);
            const lo = cur.toVar(), hi = cur.toVar();
            for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
                const s = marchTex.sample(at.add(d.mul(vec2(x, y))));
                lo.assign(min(lo, s)); hi.assign(max(hi, s));
            }
            const W = U.camPos.add(rayDir(p).mul(frontTex.sample(at).r));
            const q = getScreenPosition(U.prevView.mul(vec4(W, 1)).xyz, U.prevProj);
            const ok = q.x.greaterThan(0).and(q.x.lessThan(1)).and(q.y.greaterThan(0)).and(q.y.lessThan(1)).and(U.fresh.lessThan(0.5));
            // (the history may stand a little outside this frame's neighbours, which see only one pixel in four)
            const slack = hi.sub(lo).mul(U.sub.sub(1).mul(0.5)), h = clamp(histTex.sample(q), lo.sub(slack), hi.add(slack));
            // (moving, the history is found only nearly and the four pixels drifted apart, a comb along edges: the faster
            // the picture moves here, the more of this frame's picture goes into the pixels the march didn't draw, and the
            // tighter the history is held)
            const moved = clamp(length(q.sub(p).mul(U.res)).mul(0.25), 0, 1).mul(U.sub.sub(1));
            const held = mix(h, clamp(h, lo, hi), moved);
            const keep = mine.select(U.sub.greaterThan(1.5).select(float(0.5), float(VC.blend)), mix(float(1), float(0.45), moved));
            return mix(cur, held, ok.select(keep, float(0)));
        });
        this._depthMat.fragmentNode = depthDown();
        this._marchMat.fragmentNode = march();
        this._frontMat.fragmentNode = front();
        this._resolveMat.fragmentNode = resolve();
        this._marchMat.needsUpdate = this._resolveMat.needsUpdate = this._depthMat.needsUpdate = this._frontMat.needsUpdate = true;
        return this._textureNode;
    }
    // the clouds over the scene's colour c (linear light) at full resolution: the four nearest half-resolution texels,
    // each weighted by how near its depth is to this pixel's (a joint bilateral upsampling: no fringe of cloud round
    // the aircraft or a hill), then what shows through times the scene plus the clouds' own light (their texture holds
    // it, times their cover)
    over(c) {
        const noise = cloudNoise(), U = this.U, tex = this._textureNode, hd = this._halfDepth;
        return Fn(() => {
            const p = uv(), D = this._sceneAt(p), f = p.mul(U.res).sub(0.5), i = f.floor(), w = f.fract();
            const acc = vec4(0).toVar(), sw = float(0).toVar();
            for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
                const q = i.add(vec2(a + 0.5, b + 0.5)).div(U.res), bw = (a ? w.x : w.x.oneMinus()).mul(b ? w.y : w.y.oneMinus()).add(0.001);
                const k = bw.div(hd.sample(q).r.sub(D).abs().div(max(D, 1)).add(0.03));
                acc.addAssign(tex.sample(q).mul(k)); sw.addAssign(k);
            }
            const s = acc.div(sw), through = c.rgb.mul(s.a).add(s.rgb);
            // Inside a cloud: one white over sea, sky and far cloud alike (by parts they met in a line at the horizon), with
            // wisps drifting past (a noise fixed in the air a little way ahead), bright towards the sun, and now and then
            // thin enough for a glimpse. Not over the aircraft
            const rd = normalize(U.camWorld.mul(vec4(getViewPosition(p, float(0.5), U.invProj), 0)).xyz);
            const n1 = texture3D(noise, U.camPos.add(rd.mul(90)).div(330)).r, n2 = texture3D(noise, U.camPos.add(rd.mul(35)).div(120)).r;
            const thick = clamp(float(0.84).add(n1.sub(0.5).mul(1.1)).add(n2.sub(0.5).mul(0.6)), 0.35, 0.97);
            const veil = skyUniforms.uInCloud.mul(thick).mul(smoothstep(15, 120, D));
            const bright = pow(max(dot(rd, normalize(CL.uL)), 0), 5).mul(0.45).add(n1.sub(0.5).mul(0.3)).add(rd.y.mul(0.1)).add(1);
            return vec4(mix(through, skyUniforms.uFogTint.xyz.mul(bright), veil), 1);
        })();
    }
    dispose() { this._march.dispose(); this._resolve.dispose(); this._history.dispose(); this._depth.dispose(); this._front.dispose(); this._frontMat.dispose(); this._marchMat.dispose(); this._resolveMat.dispose(); this._depthMat.dispose(); }
}
const length3 = v => sqrt(dot(v, v));
// the clouds for a post chain: a node whose texture is (the clouds' light × their cover, how much shows through)
export const vclouds = (depthNode, camera) => new CloudsNode(depthNode, camera);
