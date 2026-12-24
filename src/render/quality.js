import { save } from "../progress.js";
import { renderer } from "./graphics.js";
import { setCascades, sun } from "./sky.js";
import { clouds } from "../world/weather.js";
import { SC } from "./solidclouds.js";
import { setViewW } from "../main.js";
import { applyPost } from "./post.js";
import { setSeaDetail } from "./sea.js";

// ---------- graphics quality ----------
// The graphics setting: pixel ratio, shadow detail and how many clouds
export const AQ = { ema: 1 / 60, t: 0, pr: 0 };
export function applyGfx() {
    const hq = save.gfx === "high";
    AQ.pr = 0;
    renderer.setPixelRatio(Math.min(devicePixelRatio, hq ? 2 : 1.3));
    const s = hq ? 2048 : 1024;
    if (sun.shadow.mapSize.x !== s) { sun.shadow.mapSize.set(s, s); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
    // the sun's shadow: four cascades out to 2.5 km on High, one box round the aircraft on Balanced (render/sky.js)
    setCascades(hq);
    // the sea's waves move its surface on High and shade a flat one on Balanced (render/sea.js)
    setSeaDetail(hq);
    clouds.forEach((c, i) => c.visible = hq || i % 3 !== 0);
    SC.steps = hq ? 30 : 22;   // (the solid clouds: how far a pixel may walk, render/solidclouds.js)
    // the post effects follow the setting (render/post.js rebuilds its chains on the next frame)
    applyPost();
}

// When frames come slower than about 40 a second, render fewer pixels; when they are quick
// again, more, up to what the graphics setting allows
export function adaptQuality(dt) {
    const max = Math.min(devicePixelRatio, save.gfx === "high" ? 2 : 1.3), min = Math.min(max, 0.7);
    if (!AQ.pr) AQ.pr = max;
    AQ.ema += (dt - AQ.ema) * 0.05; AQ.t += dt;
    if (AQ.t < 2) return AQ.pr;
    AQ.t = 0;
    let pr = AQ.pr;
    if (AQ.ema > 1 / 40 && pr > min) pr = Math.max(min, pr - 0.15);
    else if (AQ.ema < 1 / 57 && pr < max) pr = Math.min(max, pr + 0.1);
    if (pr !== AQ.pr) { AQ.pr = pr; renderer.setPixelRatio(pr); setViewW(0); }
    return pr;
}
