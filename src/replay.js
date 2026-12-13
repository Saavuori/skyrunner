import { $, Q, V3, clamp } from "./util.js";
import { save } from "./progress.js";
import { island, rwElevAt } from "./world/islands.js";
import { groundAt, land } from "./world/jobs.js";
import { camera, scene } from "./render/graphics.js";
import { plane } from "./plane/model.js";
import { setProjKey } from "./ui/hangar.js";
import { st } from "./flight/physics.js";
import { hangar, panels, setState, show, state } from "./game.js";
import { fitView, setViewW } from "./main.js";

// ---------- replays ----------
// The last 30 s of every flight are recorded 20 times a second; after a landing or a crash you can watch them again
// from beside the runway, through a long lens that follows the plane in. A copy of the plane flies the replay, so
// the real one can stay where it is (in the hangar, or wrecked).
export const REC = { n: 600, buf: new Float32Array(600 * 9), len: 0, head: 0, acc: 0 };
export function recReset() { REC.len = 0; REC.head = 0; REC.acc = 0; }
export function recTick(dt) {
    REC.acc += dt; if (REC.acc < 0.05) return; REC.acc -= 0.05;
    const o = REC.head * 9, b = REC.buf;
    b[o] = st.pos.x; b[o + 1] = st.pos.y; b[o + 2] = st.pos.z; b[o + 3] = st.q.x; b[o + 4] = st.q.y; b[o + 5] = st.q.z; b[o + 6] = st.q.w; b[o + 7] = st.flapPos; b[o + 8] = st.rpm;
    REC.head = (REC.head + 1) % REC.n; REC.len = Math.min(REC.n, REC.len + 1);
}
export const rp = { on: false, t: 0, ghost: null, back: null, cam: new V3(), q0: new Q(), q1: new Q() };
function recAt(i) { return ((REC.head - REC.len + i) % REC.n + REC.n) % REC.n * 9; }
export function startReplay(back) {
    if (REC.len < 20) return;
    rp.on = true; rp.t = 0; rp.back = back; rp.prev = state;
    if (rp.ghost) scene.remove(rp.ghost);
    rp.ghost = plane.clone(true); rp.ghost.visible = true; scene.add(rp.ghost);
    rp.ghost.traverse(o => { if (o.userData.live) o.visible = false; });
    rp.planeVis = plane.visible; plane.visible = false;
    // the camera stands beside the strip nearest the end of the recording, or beside the plane's last position
    const o = recAt(REC.len - 1), end = new V3(REC.buf[o], REC.buf[o + 1], REC.buf[o + 2]);
    let best = null, bd = 1e9;
    for (const is of land) if (is.rw) { const d = Math.hypot(is.rw.x - end.x, is.rw.z - end.z); if (d < bd) { bd = d; best = is; } }
    if (best && bd < 1500) {
        // the side away from the hangar and terminal, high enough to see over the grass and bushes
        const rw = best.rw, x = rw.x - rw.dz * (rw.hw + 60), z = rw.z + rw.dx * (rw.hw + 60);
        rp.cam.set(x, Math.max(groundAt(x, z), rwElevAt(rw, rw.x, rw.z)) + 10, z);
    }
    else rp.cam.set(end.x + 60, end.y + 12, end.z + 60);
    camera.clearViewOffset(); setProjKey(""); setViewW(0); fitView();
    panels.forEach(p => $(p).classList.remove("on")); $("hud").classList.remove("on"); $("rpskip").classList.add("on");
    setState("replay");
}
export function endReplay() {
    if (!rp.on) return;
    rp.on = false; if (rp.ghost) { scene.remove(rp.ghost); rp.ghost = null; }
    plane.visible = rp.planeVis; $("rpskip").classList.remove("on");
    camera.fov = innerWidth < innerHeight ? 74 : 62; camera.updateProjectionMatrix(); setProjKey(""); setViewW(0);
    setState(rp.prev);
    if (rp.back === "hangar") { show("pHangar"); hangar(island(save.at)); } else show("pCrash");
}
export function replayFrame(dt) {
    rp.t += dt;
    const f = rp.t * 20, i = Math.floor(f);
    if (i >= REC.len - 1) return endReplay();
    const a = recAt(i), b = recAt(i + 1), k = f - i, B = REC.buf;
    rp.ghost.position.set(B[a] + (B[b] - B[a]) * k, B[a + 1] + (B[b + 1] - B[a + 1]) * k, B[a + 2] + (B[b + 2] - B[a + 2]) * k);
    rp.q0.set(B[a + 3], B[a + 4], B[a + 5], B[a + 6]); rp.q1.set(B[b + 3], B[b + 4], B[b + 5], B[b + 6]);
    rp.ghost.quaternion.copy(rp.q0).slerp(rp.q1, k);
    // a long lens: zoom so the plane fills about the same part of the picture wherever it is
    const d = camera.position.copy(rp.cam).distanceTo(rp.ghost.position);
    camera.up.set(0, 1, 0); camera.lookAt(rp.ghost.position);
    camera.fov = clamp(2 * Math.atan(16 / d) * 57.3, 6, 60); camera.updateProjectionMatrix();
}
addEventListener("pointerdown", e => { if (rp.on && e.target.closest && !e.target.closest("#pause")) endReplay(); });
addEventListener("keydown", e => { if (rp.on && e.code !== "KeyC") endReplay(); });
