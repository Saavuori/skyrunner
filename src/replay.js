import { $, Q, V3, clamp } from "./util.js";
import { save } from "./progress.js";
import { islandOf, rwElevAt } from "./world/islands.js";
import { groundAt, land } from "./world/jobs.js";
import { atHome } from "./world/origin.js";
import { live, nearPlaces } from "./world/fields.js";
import { camera, scene } from "./render/graphics.js";
import { plane } from "./plane/model.js";
import { setProjKey } from "./ui/hangar.js";
import { st } from "./flight/physics.js";
import { panels, setState, show, state } from "./game.js";
import { hub } from "./ui/hub.js";
import { reopenLanded } from "./ui/freefly.js";
import { fitView, setViewW } from "./main.js";
import { dropGhost, ghostLod, ghostOf } from "./plane/aircraft.js";
import { directorFrame, directorNext, directorStart, resetLens } from "./render/cameras.js";

// ---------- replays ----------
// The last 30 s of every flight are recorded 20 times a second; after a landing or a crash you can watch them again,
// cut between camera angles by the director in render/cameras.js, ending on a long lens from beside the runway. A copy of the plane flies the replay, so
// the real one can stay where it is (in the hangar, or wrecked).
export const REC = { n: 600, buf: new Float32Array(600 * 9), len: 0, head: 0, acc: 0 };
export function recReset() { REC.len = 0; REC.head = 0; REC.acc = 0; }
export function recTick(dt) {
    REC.acc += dt; if (REC.acc < 0.05) return; REC.acc -= 0.05;
    const o = REC.head * 9, b = REC.buf;
    b[o] = st.pos.x; b[o + 1] = st.pos.y; b[o + 2] = st.pos.z; b[o + 3] = st.q.x; b[o + 4] = st.q.y; b[o + 5] = st.q.z; b[o + 6] = st.q.w; b[o + 7] = st.flapPos; b[o + 8] = st.rpm;
    REC.head = (REC.head + 1) % REC.n; REC.len = Math.min(REC.n, REC.len + 1);
}
// a new flat frame (main.js reanchor): every recorded position mapped, every attitude turned
export function shiftRec(mp, turn) {
    const b = REC.buf, p = new V3(), q = new Q();
    for (let i = 0; i < REC.len; i++) {
        const o = recAt(i);
        mp(p.set(b[o], b[o + 1], b[o + 2])); b[o] = p.x; b[o + 2] = p.z;
        q.set(b[o + 3], b[o + 4], b[o + 5], b[o + 6]).premultiply(turn); b[o + 3] = q.x; b[o + 4] = q.y; b[o + 5] = q.z; b[o + 6] = q.w;
    }
}
export const rp = { on: false, t: 0, ghost: null, back: null, cam: new V3(), q0: new Q(), q1: new Q() };
function recAt(i) { return ((REC.head - REC.len + i) % REC.n + REC.n) % REC.n * 9; }
export function startReplay(back) {
    if (REC.len < 20) return;
    rp.on = true; rp.t = 0; rp.back = back; rp.prev = state;
    if (rp.ghost) scene.remove(rp.ghost);
    // a copy of the plane as dressed (its far copy takes over beyond 140 m, where the detail can't be seen)
    rp.ghost = ghostOf(); rp.ghost.visible = true; scene.add(rp.ghost);
    rp.planeVis = plane.visible; plane.visible = false;
    // the camera stands beside the strip nearest the end of the recording, or beside the plane's last position
    const o = recAt(REC.len - 1), end = new V3(REC.buf[o], REC.buf[o + 1], REC.buf[o + 2]);
    let best = null, bd = 1e9;
    for (const is of [...(atHome() ? land : []), ...nearPlaces()]) if (is.rw) { const d = Math.hypot(live(is).rw.x - end.x, live(is).rw.z - end.z); if (d < bd) { bd = d; best = is; } }
    if (best && bd < 1500) {
        // the side away from the hangar and terminal, high enough to see over the grass and bushes
        const rw = live(best).rw, x = rw.x - rw.dz * (rw.hw + 60), z = rw.z + rw.dx * (rw.hw + 60);
        rp.cam.set(x, Math.max(groundAt(x, z), rwElevAt(rw, rw.x, rw.z)) + 10, z);
    }
    else rp.cam.set(end.x + 60, end.y + 12, end.z + 60);
    directorStart((REC.len - 1) / 20, sampleAt, best && bd < 1500 ? rp.cam : null);
    camera.clearViewOffset(); setProjKey(""); setViewW(0); fitView();
    panels.forEach(p => $(p).classList.remove("on")); $("hud").classList.remove("on"); $("rpskip").classList.add("on");
    setState("replay");
}
export function endReplay() {
    if (!rp.on) return;
    rp.on = false; if (rp.ghost) { scene.remove(rp.ghost); dropGhost(rp.ghost); rp.ghost = null; }
    plane.visible = rp.planeVis; $("rpskip").classList.remove("on");
    resetLens(); setProjKey(""); setViewW(0);
    setState(rp.prev);
    if (rp.back === "hangar") { show("pHangar"); hub(islandOf(save.at)); } else if (rp.back === "landed") reopenLanded(); else show("pCrash");
}
export function replayFrame(dt) {
    rp.t += dt;
    const f = rp.t * 20, i = Math.floor(f);
    if (i >= REC.len - 1) return endReplay();
    const a = recAt(i), b = recAt(i + 1), k = f - i, B = REC.buf;
    rp.ghost.position.set(B[a] + (B[b] - B[a]) * k, B[a + 1] + (B[b + 1] - B[a + 1]) * k, B[a + 2] + (B[b + 2] - B[a + 2]) * k);
    rp.q0.set(B[a + 3], B[a + 4], B[a + 5], B[a + 6]); rp.q1.set(B[b + 3], B[b + 4], B[b + 5], B[b + 6]);
    rp.ghost.quaternion.copy(rp.q0).slerp(rp.q1, k);
    directorFrame(dt, rp.t, rp.ghost);
    ghostLod(rp.ghost, camera.position);
}
// the recording at t seconds from its start: position, and the attitude if q is given
function sampleAt(t, pos, q) {
    const f = clamp(t * 20, 0, REC.len - 1), i = Math.min(REC.len - 2, Math.floor(f)), k = f - i, a = recAt(i), b = recAt(i + 1), B = REC.buf;
    pos.set(B[a] + (B[b] - B[a]) * k, B[a + 1] + (B[b + 1] - B[a + 1]) * k, B[a + 2] + (B[b + 2] - B[a + 2]) * k);
    if (q) { rp.q0.set(B[a + 3], B[a + 4], B[a + 5], B[a + 6]); rp.q1.set(B[b + 3], B[b + 4], B[b + 5], B[b + 6]); q.copy(rp.q0).slerp(rp.q1, k); }
    return pos;
}
addEventListener("pointerdown", e => { if (rp.on && e.target.closest && !e.target.closest("#pause")) endReplay(); });
// C: the next camera angle; any other key ends the replay
addEventListener("keydown", e => { if (!rp.on) return; if (e.code === "KeyC") directorNext(); else endReplay(); });
