import { Fn, If, clamp, float, max, min, mix, select, sqrt, uniform, vec3, sRGBTransferEOTF, sRGBTransferOETF } from "three/tsl";
import { renderer } from "./graphics.js";

// ---------- tone mapping: from the light the scene makes to the colours the screen shows ----------
// Khronos PBR Neutral (the glTF group's tone mapper): below about 0.76 it leaves colours alone (bar a small offset in
// the darks), so the painted liveries, the sea and the sky keep the hues they were made with, and only highlights
// are rolled off, towards white. Chosen over AgX by looking at the shots: AgX greyed the tropical blues and the red
// paint. The post chain (render/post.js) tone maps the whole frame once; the output stage (render/sky.js) needs the
// same curve both ways, because the sky, sea, clouds and lights are written as the colours they should show
// (display colours) and the haze is mixed in display colours, as the game always did.
//
// EXPOSURE scales the light before the curve: the world's lights were tuned for three.js's ACES, which brightens the
// mid-tones (it divides by 0.6); Neutral doesn't, so the base exposure makes up for it. renderer.toneMappingExposure
// (set by the weather and the night in world/daytime.js) multiplies it.
export const EXPOSURE = { base: 1.35 };
export const exposure = uniform(1).onRenderUpdate(({ renderer: r }) => (r || renderer).toneMappingExposure * EXPOSURE.base);
const START = 0.76, D = 1 - START, DESAT = 0.15;
// the tone curve on linear light already scaled by the exposure: display-linear colour in [0, 1)
export const neutral = Fn(([c0]) => {
    const c = max(c0, 0).toVar();
    const x = min(c.r, min(c.g, c.b));
    c.subAssign(select(x.lessThan(0.08), x.sub(x.mul(x).mul(6.25)), float(0.04)));
    const peak = max(c.r, max(c.g, c.b));
    If(peak.greaterThanEqual(START), () => {
        const np = float(1).sub(float(D * D).div(peak.add(D - START)));
        c.mulAssign(np.div(peak));
        c.assign(mix(c, vec3(np), float(1).sub(float(1).div(peak.sub(np).mul(DESAT).add(1)))));
    });
    return c;
});
// its inverse (without the highlight desaturation, which only matters near white): display-linear back to light.
// A display value of 1 would be infinite light, so it stops at 0.995, about 12 times a white wall.
export const unneutral = Fn(([d0]) => {
    const c = clamp(d0, 0, 0.995).toVar();
    const peak = max(c.r, max(c.g, c.b));
    If(peak.greaterThanEqual(START), () => { c.mulAssign(float(D * D).div(float(1).sub(peak)).sub(D).add(START).div(peak)); });
    const y = min(c.r, min(c.g, c.b));
    c.addAssign(select(y.greaterThanEqual(0.04), float(0.04), sqrt(max(y, 0).div(6.25)).sub(y)));
    return c;
});
// light → the sRGB colour on screen, and back (the exposure included both ways)
export const toDisplay = c => sRGBTransferOETF(neutral(c.mul(exposure)));
export const fromDisplay = d => unneutral(sRGBTransferEOTF(max(d, 0))).div(exposure);
