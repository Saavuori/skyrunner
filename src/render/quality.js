import { save } from "../progress.js";
import { ADAPT, AUTO, DRAW, FPS, FPS_DEFAULT, TIERS } from "../data/graphics.js";
import { renderer } from "./graphics.js";
import { PHONE, autoFixed, draw, tier, tierOf } from "./tier.js";
import { GPU, gpuForget } from "./gputime.js";
import { setCascades, sun } from "./sky.js";
import { clouds } from "../world/weather.js";
import { SC } from "./solidclouds.js";
import { VC } from "./vclouds.js";
import { setViewW } from "../main.js";
import { applyPost } from "./post.js";
import { setSeaDetail } from "./sea.js";
import { wearTier } from "./wear.js";
import { barkTier } from "./bark.js";
import { TIERS as SURFACE_TIERS } from "../data/surfaces.js";

// ---------- graphics quality ----------
// The renderer set up for the graphics tier (src/data/graphics.js DRAW): pixels, shadows, the sea, the clouds, the effects
export const AQ = { ema: 1 / 60, t: 0, pr: 0, hz: 60 };
const mostPixels = t => Math.min(devicePixelRatio, DRAW[t].pixels);
export function applyGfx() {
    const D = draw(), S = draw("shadows");
    AQ.pr = 0; gpuForget();
    renderer.setPixelRatio(mostPixels(tier()));
    if (sun.shadow.mapSize.x !== S.shadow) { sun.shadow.mapSize.set(S.shadow, S.shadow); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    // the sun's shadow: cascades out to the tier's shadowFar, or one box round the aircraft on Low (render/sky.js)
    setCascades(S.cascades, S.shadowFar);
    // the sea's waves move its surface, or shade a flat one on Low (render/sea.js)
    setSeaDetail(D.waves);
    clouds.forEach((c, i) => c.visible = D.puffs || i % 3 !== 0);
    SC.steps = D.walk; VC.steps = D.march; VC.div = D.cloudDiv;
    // the wear on everything built (render/wear.js), where the ground has its real shape
    wearTier(tierOf(SURFACE_TIERS, "surfaces").relief > 0);
    barkTier();
    // the post effects follow the setting (render/post.js rebuilds its chains on the next frame)
    applyPost();
}

// ---------- the resolution holds the frame rate ----------
// The frame rate aimed for: the player's (save.fps), but never more than the screen shows. AQ.hz is the screen's own rate
// as seen while frames came evenly, 60 until faster ones have come.
export const wantedFps = () => { const f = FPS.includes(save.fps) ? save.fps : FPS_DEFAULT; return Math.min(f || AQ.hz, Math.max(AQ.hz, 60)); };
const gaps = [];
function watchScreen(dt) {
    if (!(dt > 0.002)) return;
    gaps.push(dt);
    if (gaps.length < 90) return;
    gaps.sort((a, b) => a - b);
    if (gaps[72] < gaps[18] * 1.15) AQ.hz = Math.max(AQ.hz, Math.min(360, Math.round(1 / gaps[45])));
    gaps.length = 0;
}
// When the GPU can't draw a frame in the time there is, render fewer pixels; when it could draw more, more, up to
// what the tier allows. gpu: the GPU's time for a frame (ms), or null where the browser doesn't tell: then the time between
// frames has to do. With it, slow frames that are the processor's doing are left alone: fewer pixels would not help.
export function adaptQuality(dt, gpu = GPU.ms) {
    watchScreen(dt);
    const max = mostPixels(tier()), min = Math.min(max, ADAPT.least);
    if (!AQ.pr) AQ.pr = max;
    AQ.ema += (dt - AQ.ema) * 0.05; AQ.t += dt;
    if (AQ.t < ADAPT.every) return AQ.pr;
    AQ.t = 0;
    const time = 1000 / wantedFps(), up = Math.min(max, AQ.pr + ADAPT.up);
    const slow = gpu ? gpu > time * ADAPT.full : AQ.ema * 1000 > time * 1.25;
    const free = gpu ? gpu * (up / AQ.pr) ** 2 < time * ADAPT.free : AQ.ema * 1000 < time * 1.05;
    const pr = slow ? Math.max(min, AQ.pr - ADAPT.down) : free ? up : AQ.pr;
    if (pr !== AQ.pr) { AQ.pr = pr; renderer.setPixelRatio(pr); setViewW(0); gpuForget(); }
    return pr;
}

// ---------- Auto: which tier this computer can draw ----------
// Once, behind the menu of the first start (and when asked for in the settings), the GPU's and the game's own time for the
// view are taken as it is drawn anyway, and the highest tier that fits the frame rate is picked. Nothing is switched to be measured: what the
// other tiers would take comes from their cost against this one. The answer is kept (save.gfxAuto: { tier, ms }).
export const AT = { on: false, asked: false, t: 0, gaps: [], cpu: [] };
export const autoWanted = () => AT.asked || (save.gfx === "auto" && !autoFixed && !PHONE && !(save.gfxAuto && "ms" in save.gfxAuto));
export function askAuto() { AT.asked = true; AT.on = false; }
// the highest tier that would fit, from the GPU's ms on tier t at pr pixels per CSS pixel, and the game's own (cpu)
export function pickTier(ms, t, pr, fps, most = mostPixels, cpu = 0) {
    const time = 1000 / fps * AUTO.share;
    const would = u => ms * AUTO.cost[u] / AUTO.cost[t] * (1 - AUTO.pixels + AUTO.pixels * (most(u) / pr) ** 2);
    return TIERS.slice().reverse().find(u => would(u) <= time && cpu * AUTO.work[u] / AUTO.work[t] <= 1000 / fps * AUTO.cpu) || TIERS[0];
}
// once a frame in the menu (main.js), once the view is all there; cpu: the game's own time for it (ms). Returns the test's result { tier, ms } when it ends, else null
export function autoFrame(dt, cpu = 0) {
    if (!autoWanted()) return null;
    if (!AT.on) { AT.on = true; AT.t = 0; AT.gaps = []; AT.cpu = []; }
    AT.t += dt; watchScreen(dt);
    if (AT.t < AUTO.settle) return null;
    if (!GPU.log && !AT.gaps.length) GPU.log = [];
    AT.gaps.push(dt * 1000); AT.cpu.push(cpu);
    const log = GPU.log || [], done = Math.max(log.length, AT.gaps.length - 30), late = AT.t - AUTO.settle > AUTO.secs;
    if (done < AUTO.frames && !(late && done >= AUTO.few) && AT.t < AUTO.settle + AUTO.secs * 4) return null;
    const mid = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
    // without the GPU's times: whether the frames come as fast as wanted is all there is to know, so never Ultra
    const ms = log.length >= AUTO.few ? mid(log) : null, gap = mid(AT.gaps), fps = wantedFps();
    const t = ms !== null ? pickTier(ms, tier(), renderer.getPixelRatio(), fps, mostPixels, mid(AT.cpu)) : gap < 1100 / fps ? "high" : gap < 1600 / fps ? "medium" : "low";
    GPU.log = null; AT.on = AT.asked = false;
    return { tier: t, ms: ms === null ? null : +ms.toFixed(2) };
}
