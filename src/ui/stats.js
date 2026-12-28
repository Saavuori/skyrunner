import { $ } from "../util.js";
import { save } from "../progress.js";
import { renderer } from "../render/graphics.js";
import { GPU } from "../render/gputime.js";
import { tier } from "../render/tier.js";
import { NAMES } from "../data/graphics.js";
import { streamInfo } from "../world/stream.js";
import { atHome, frameNo } from "../world/origin.js";

// ---------- frame stats: a small readout for measuring the game on real phones ----------
// Each second it shows the frame rate, the average and worst time between frames, how long the game's own
// code took per frame (simulation plus handing the frame to the GPU), how long the GPU took to draw it, draw calls and triangles in the last
// frame, the render scale and size, and the graphics tier; then the streamed terrain (world/stream.js): tiles
// drawn (in view), queued and being made, made and kept, cache hits, tiles dropped unmade or thrown away made, the
// tiles' memory, how they are made, the average and worst time to make a tile at each level, and the frame in use.
// Turned on in the menus or with ?stats.
export const statsOn = () => !!save.stats || /[?&]stats\b/.test(location.search);
const W = { n: 0, sum: 0, worst: 0, cpu: 0, t: 0, last: 0 };
export function statsFrame(now, cpuMs) {
    const el = $("stats"), on = statsOn();
    el.style.display = on ? "block" : "none";
    if (!on) { W.last = 0; return; }
    if (W.last) {
        const gap = now - W.last;
        W.n++; W.sum += gap; W.worst = Math.max(W.worst, gap); W.cpu += cpuMs; W.t += gap;
    }
    W.last = now;
    if (W.t < 1000 || !W.n) return;
    const r = renderer.info.render, c = renderer.domElement;
    el.textContent = `${Math.round(W.n * 1000 / W.t)} fps · ${(W.sum / W.n).toFixed(1)} ms avg · ${W.worst.toFixed(0)} ms worst\n`
        + `game ${(W.cpu / W.n).toFixed(1)} ms · GPU ${GPU.ms === null ? "?" : GPU.ms.toFixed(1)} ms · ${r.drawCalls} draws · ${Math.round(r.triangles / 1000)}k tris\n`
        + `${c.width}×${c.height} · scale ${renderer.getPixelRatio().toFixed(2)} · ${NAMES[tier()]}${save.gfx === "auto" ? " (auto)" : ""}`
        + streamText();
    W.n = W.sum = W.worst = W.cpu = W.t = 0;
}
function streamText() {
    const s = streamInfo();
    if (!s.tier) return "";
    const gen = Object.entries(s.gen).map(([l, g]) => `L${l} ${g.avg}/${g.max}`).join(" ");
    return `\nterrain ${s.drawn} tiles (${s.visible} in view) · queue ${s.queued} · making ${s.active} · kept ${s.cached} · hits ${s.hits} · dropped ${s.cancelled}+${s.discarded} · let go ${s.evicted}`
        + `\n${s.ms.toFixed(2)} ms a frame · ${s.mb} MB · ${s.mode} · frame ${atHome() ? "home" : "#" + frameNo}${gen ? `\nms/tile ${gen}` : ""}`;
}
