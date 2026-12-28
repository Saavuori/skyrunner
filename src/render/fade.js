import * as THREE from "three";
import { Fn, batchColor, bool, clamp, float, int, interleavedGradientNoise, length, max, positionWorld, screenCoordinate, uniform, uniformArray, vec2 } from "three/tsl";

// ---------- one version of a plant dissolving into the next ----------
// docs/ARCHITECTURE.md ("From near to far"). A plant is a full model near by, a decimated one further off and a picture far
// away (world/flora.js, world/biomeflora.js). Over the last FADE of each distance both are drawn: the coming one is let in
// pixel by pixel in a fine noise, and the going one out, overlapping in the middle so that there is never a hole. Nothing
// is see-through, so it costs no sorting; the noise changes every frame where the temporal anti-aliasing smooths it out.
export const FADE = 0.25;
// where the camera is, for passes whose own camera is another (the sun's shadow)
export const uEye = uniform(new THREE.Vector3());
const uJit = uniform(0), noise = interleavedGradientNoise(screenCoordinate.xy.add(vec2(uJit.mul(5.588238), uJit.mul(3.17))));
let tick = 0;
// before a frame is drawn: temporal, whether TRAA will smooth it
export function fadeFrame(temporal) { tick = temporal ? (tick + 1) % 32 : 0; uJit.value = tick; }

// how much of what starts, or ends, at m metres shows at d metres (0 to 1), and which pixels that is
const span = m => max(float(m).mul(FADE * 0.7), 1e-3);
export const fadeIn = (d, m) => clamp(d.sub(float(m).mul(1 - FADE)).div(span(m)), 0, 1);
const fadeOut = (d, m) => clamp(float(m).sub(d).div(span(m)), 0, 1);
export const shownIn = k => noise.lessThan(k);
const shownOut = k => noise.greaterThanEqual(k.oneMinus());

// The models are drawn in batches that share their materials, so each instance says between which distances it shows by the
// alpha of its colour: 1 + its row here / 256 (three.js's own instances have 1: always whole). rows: [from, to] in metres
export const ROW = { none: 0, near: 1, mid: 2, whole: 3, isleMid: 4, isleWhole: 5, bioNear: 6, bioMid: 7, bioWhole: 8, bioRock: 9, bioUnder: 10, low: 11, isleLow: 12 };
const ROWS = Array.from({ length: 13 }, () => new THREE.Vector2(0, 1e6)), uRows = uniformArray(ROWS, "vec2");
export const setFade = (row, from, to) => { ROWS[row].set(from, to); };
const _v = new THREE.Vector4();
export const fadeColor = (c, row) => _v.set(c.r, c.g, c.b, 1 + row / 256);
// A batch draws neighbours of one shape with one command, but its own order is the order they came in, so a wood of twenty
// kinds was a command for nearly every tree, again in every pass of the shadows. Here they are put in order of shape first
// (counted, not sorted), when one comes or goes: a command for each shape, however many trees. (three.js r188's own fields,
// BatchedMesh._updateDrawParameters: look again when vendor/ is updated)
export function grouped(bm) {
    const own = bm._updateDrawParameters;
    let at = [];
    bm._updateDrawParameters = function (camera, geometry, material, mode = "multiDraw", indirect = this._indirectTexture) {
        if (mode !== "merged" || material.wireframe || !geometry.index) return own.call(this, camera, geometry, material, mode, indirect);
        if (!this._visibilityChanged) return;
        const I = this._instanceInfo, G = this._geometryInfo, out = indirect.image.data, bytes = geometry.index.array.BYTES_PER_ELEMENT;
        at = new Array(G.length).fill(0);
        for (const q of I) if (q.visible && q.active) at[q.geometryIndex]++;
        let n = 0, m = 0;
        for (let g = 0; g < at.length; g++) {
            const k = at[g]; at[g] = n;
            if (!k) continue;
            this._mergedDrawStarts[m] = G[g].start * bytes; this._mergedDrawCounts[m] = G[g].count; this._mergedDrawInstanceCounts[m++] = k; n += k;
        }
        for (let i = 0; i < I.length; i++) { const q = I[i]; if (q.visible && q.active) out[at[q.geometryIndex]++] = i; }
        indirect.needsUpdate = true;
        this._multiDrawCount = n; this._mergedDrawCount = m; this._multiDrawBytesPerElement = bytes; this._visibilityChanged = false;
    };
    return bm;
}
// a batch's material that fades (its shadow doesn't: only the near models cast one, the far ones' cards take over)
export function fades(m) {
    if (m.maskNode) return;
    m.maskNode = Fn((_, builder) => {
        if (!builder.object || !builder.object.isBatchedMesh) return bool(true);
        const r = uRows.element(int(clamp(batchColor.a.sub(1).mul(256).add(0.5), 0, ROWS.length - 1))), d = length(uEye.sub(positionWorld));
        return shownIn(fadeIn(d, r.x)).and(shownOut(fadeOut(d, r.y)));
    })();
    m.maskShadowNode = bool(true);
}
