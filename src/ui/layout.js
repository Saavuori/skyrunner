import { $, clamp } from "../util.js";
import { persist, save } from "../progress.js";

// ---------- the touch layout ----------
// The player can move and resize the throttle, the yaw bar, the trim buttons (only on the screen in the profiles that
// leave the trim to the pilot, and while editing) and the stick's zone. Each layout is kept for one way of holding the device (landscape or portrait) and one stick side,
// in the device's own settings (save.input.layout), so a phone and a tablet each keep their own.
//   thr, btns, rud, bBrake: { dx, dy, s }: moved by dx, dy (fractions of the screen's width and height), scaled by s
//   pad: { x, y, w, h }: the stick zone's box, in fractions of the screen
export const EDITABLE = ["thr", "btns", "rud", "bBrake", "pad"];
export const LABELS = { thr: "Throttle", btns: "Trim", rud: "Yaw", bBrake: "Brake", pad: "Stick zone" };
export const layoutKey = () => `${innerWidth >= innerHeight ? "landscape" : "portrait"}-${save.hand === "left" ? "left" : "right"}`;
const store = () => { if (!save.input.layout || typeof save.input.layout !== "object") save.input.layout = {}; return save.input.layout; };
export const currentLayout = () => store()[layoutKey()] || {};
// put every control where this layout says (or where the stylesheet puts it)
export function applyLayout() {
    const L = currentLayout(), W = innerWidth, H = innerHeight;
    for (const id of ["thr", "btns", "rud", "bBrake"]) {
        const el = $(id), v = L[id];
        el.style.transform = v ? `translate(${(v.dx || 0) * W}px,${(v.dy || 0) * H}px) scale(${v.s || 1})` : "";
        el.style.transformOrigin = save.hand === "left" ? "bottom right" : "bottom left";
    }
    const pad = $("pad"), p = L.pad;
    if (p) Object.assign(pad.style, { left: p.x * 100 + "%", top: p.y * 100 + "%", width: p.w * 100 + "%", height: p.h * 100 + "%", right: "auto", bottom: "auto" });
    else for (const k of ["left", "top", "width", "height", "right", "bottom"]) pad.style[k] = "";
}
export function resetLayout() { delete store()[layoutKey()]; applyLayout(); }

// ---------- editing ----------
// Drag a control to move it, drag its corner handle to resize it. While editing, the controls don't fly the plane.
export const edit = { on: false, done: null };
let op = null;
function begin(e, id, resize) {
    e.preventDefault(); e.stopImmediatePropagation();
    const L = Object.assign({}, currentLayout()), el = $(id), b = el.getBoundingClientRect();
    if (id === "pad") { const v = L.pad || { x: b.left / innerWidth, y: b.top / innerHeight, w: b.width / innerWidth, h: b.height / innerHeight }; op = { id, resize, x: e.clientX, y: e.clientY, v: Object.assign({}, v), el }; }
    else { const v = L[id] || { dx: 0, dy: 0, s: 1 }; op = { id, resize, x: e.clientX, y: e.clientY, v: Object.assign({ dx: 0, dy: 0, s: 1 }, v), w: b.width, h: b.height, el }; }
    try { el.setPointerCapture(e.pointerId); } catch (err) {}
}
function move(e) {
    if (!op) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const dx = (e.clientX - op.x) / innerWidth, dy = (e.clientY - op.y) / innerHeight, L = store(), k = layoutKey();
    const cur = Object.assign({}, L[k] || {});
    if (op.id === "pad") {
        const v = Object.assign({}, op.v);
        if (op.resize) { v.w = clamp(v.w + dx, 0.2, 1 - v.x); v.h = clamp(v.h + dy, 0.2, 1 - v.y); }
        else { v.x = clamp(v.x + dx, 0, 1 - v.w); v.y = clamp(v.y + dy, 0, 1 - v.h); }
        cur.pad = v;
    } else {
        const v = Object.assign({}, op.v);
        if (op.resize) { const right = save.hand === "left" ? -1 : 1, grow = (right * (e.clientX - op.x) / op.w - (e.clientY - op.y) / op.h) / 2; v.s = clamp(op.v.s * (1 + grow), 0.7, 1.6); }
        else { v.dx = op.v.dx + dx; v.dy = op.v.dy + dy; }
        cur[op.id] = v;
    }
    L[k] = cur;
    applyLayout();
    keepOnScreen(op.id);
}
// a control dragged off the screen comes back far enough to grab again
function keepOnScreen(id) {
    if (id === "pad") return;
    const el = $(id), b = el.getBoundingClientRect(), v = store()[layoutKey()][id], m = 24;
    let fx = 0, fy = 0;
    if (b.right < m) fx = m - b.right; if (b.left > innerWidth - m) fx = innerWidth - m - b.left;
    if (b.bottom < m) fy = m - b.bottom; if (b.top > innerHeight - m) fy = innerHeight - m - b.top;
    if (fx || fy) { v.dx += fx / innerWidth; v.dy += fy / innerHeight; applyLayout(); }
}
function end(e) { if (!op) return; e.preventDefault(); e.stopImmediatePropagation(); op = null; }
for (const id of EDITABLE) {
    const el = $(id), h = document.createElement("i");
    h.className = "lh"; h.setAttribute("aria-hidden", "true"); el.appendChild(h);
    const tag = document.createElement("b"); tag.className = "ltag"; tag.textContent = LABELS[id]; el.appendChild(tag);
    // capture: in edit mode these run before (and instead of) the control's own handlers
    el.addEventListener("pointerdown", e => { if (edit.on) begin(e, id, e.target === h); }, true);
    el.addEventListener("pointermove", e => { if (edit.on) move(e); }, true);
    el.addEventListener("pointerup", e => { if (edit.on) end(e); }, true);
    el.addEventListener("pointercancel", e => { if (edit.on) end(e); }, true);
    el.addEventListener("click", e => { if (edit.on) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
}
export function startEdit(done) {
    edit.on = true; edit.done = done;
    document.body.classList.add("editing");
    $("hud").classList.add("on");
    $("leditKey").textContent = `${innerWidth >= innerHeight ? "Landscape" : "Portrait"}, stick on the ${save.hand === "left" ? "left" : "right"}`;
    applyLayout();
}
export function stopEdit() {
    edit.on = false; op = null;
    document.body.classList.remove("editing");
    persist();
    const d = edit.done; edit.done = null;
    if (d) d();
}
$("leditDone").addEventListener("click", stopEdit);
$("leditReset").addEventListener("click", () => resetLayout());
addEventListener("resize", () => applyLayout());
