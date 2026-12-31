import * as THREE from "three";
import { renderer } from "./graphics.js";

// ---------- how long the GPU takes for a frame ----------
// Every pass of a frame timed (the shadows, the scene, the effects), and the time some pass was being drawn added up.
// three.js's GPUTimer alone gives the time from the first pass's start to the last one's end, and on a slow processor most
// of that is the GPU waiting for the next pass: fewer pixels would not help there. The answer comes a few frames later. GPU.ms: the middle one of the last nine (ms; a frame that waited for
// a new shader or a picture can take fifty times the usual), null until there are three, and always where the browser has no GPU
// timestamps; GPU.log: set to [], it collects every answer (tests/perf.js, Auto's test). One frame in four is timed, or
// each one while a log is kept.
export const GPU = { ms: null, last: null, span: null, n: 0, log: null, each: null };   // (each: set to [], it collects every timed frame's passes, { at, draws, ms })
const timer = new THREE.GPUTimer(renderer);
const recent = [];
// the time at least one pass was being drawn (ms), from their { begin, finish } (ns): passes may overlap
export function busy(list) {
    let sum = 0, to = null;
    for (const p of list.filter(p => p && !p.lost && p.begin !== null).sort((a, b) => a.begin < b.begin ? -1 : 1)) {
        const from = to !== null && p.begin < to ? to : p.begin;
        if (p.finish > from) { sum += Number(p.finish - from); to = p.finish; }
    }
    return sum / 1e6;
}
// a timer of its own for each pass drawn between gpuBegin and gpuEnd: the pool gives every pass its two timestamps here
let passes = null, marks = [], drawn = 0, counting = false;
function timePasses(pool) {
    if (!pool || pool.perPass) return;
    const allocate = pool.allocateQueries; pool.perPass = true;
    pool.allocateQueries = function () {
        const t = passes && this.beginTimer(), r = allocate.call(this);
        if (t) passes.push(this.endTimer(t));
        if (GPU.each && !counting) { counting = true; const B = renderer.backend, own = B.draw; B.draw = function (...a) { drawn++; return own.apply(this, a); }; }
        if (t && GPU.each) { const rt = renderer.getRenderTarget(); marks.push({ at: rt ? `${rt.width}x${rt.height} x${rt.samples || 1} ${rt.texture?.name || ""} ${rt.textures?.length || 0}out${rt.depthTexture ? " " + (rt.depthTexture.name || "depth") : ""}` : "screen", from: drawn }); }
        return r;
    };
}
let frame = 0, open = false, waiting = 0, era = 0;
export function gpuBegin() {
    // (at most a few on their way: a GPU far behind is not asked for more)
    if ((frame++ % 4 && !GPU.log) || waiting > 6) return;
    timer.begin(); open = true;
    timePasses(renderer.backend.timestampQueryPool); passes = []; marks = [];
}
export function gpuEnd() {
    if (!open) return;
    open = false; waiting++;
    const log = GPU.log, now = era, each = passes; passes = null;
    if (GPU.each && marks.length === each.length) {
        const m = marks.map((q, i) => ({ at: q.at, draws: (marks[i + 1] ? marks[i + 1].from : drawn) - q.from })), to = GPU.each;
        Promise.all(each).then(t => to.push(m.map((q, i) => ({ ...q, ms: t[i] && !t[i].lost && t[i].begin !== null ? Number(t[i].finish - t[i].begin) / 1e6 : 0 }))));
    }
    timer.end().then(async r => {
        const ms = r && r.delta > 0 ? busy(await Promise.all(each)) : 0;
        waiting--;
        // (0: nothing was drawn, the map covers the view)
        if (!(ms > 0)) return;
        GPU.n++; GPU.last = ms; GPU.span = r.delta;
        if (now !== era) return;
        recent.push(ms); if (recent.length > 9) recent.shift();
        if (recent.length > 2) GPU.ms = recent.slice().sort((a, b) => a - b)[recent.length >> 1];
        if (log && log === GPU.log) log.push(ms);
    }, () => { waiting--; });
    renderer.backend.resolveTimestamps();
}
// the pass just drawn, its { begin, finish } to come (null when this frame is not timed): for one who wants a pass's own time
export const gpuLast = () => passes && passes.length ? passes[passes.length - 1] : null;
// the drawing has changed (a tier, the resolution): the frames from before no longer count
export const gpuForget = () => { GPU.ms = null; recent.length = 0; era++; };
