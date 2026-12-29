// ---------- gamepads ----------
// The Gamepad API, polled once a frame. The default mapping is for the "standard" layout every modern browser
// reports for Xbox, PlayStation and most Bluetooth pads (button and axis numbers below). No DOM here beyond
// navigator.getGamepads, so the tests can hand it a fake pad.
//   left stick      pitch and roll (pull back to climb, as on the touch stick)
//   right stick     look around (springs back)
//   LB / RB         rudder left / right
//   RT / LT         throttle up / down, faster the further they are pressed (the flaps work themselves)
//   A               wheel brakes, for as long as it is held
//   Y               next camera (View/Back: previous camera)
//   d-pad left      the wheels of a flying boat: automatic, down, up
//   d-pad up / down trim nose down / up      Start pause and resume (in the menu: fly)
export const PAD_MAP = {
    axes: { roll: 0, pitch: 1, lookX: 2, lookY: 3 },
    buttons: { brake: 0, camera: 3, rudderL: 4, rudderR: 5, thrDown: 6, thrUp: 7, cameraBack: 8, pause: 9, trimDown: 12, trimUp: 13, gear: 14 },
};
// the buttons' names, by their numbers
export const PAD_NAMES = ["A", "B", "X", "Y", "LB", "RB", "LT", "RT", "View", "Start", "Left stick", "Right stick", "D-pad up", "D-pad down", "D-pad left", "D-pad right"];
// what the pad is doing this frame; `pressed` holds the actions whose button went down since the last poll
export const pad = { connected: false, id: "", index: -1, x: 0, y: 0, lookX: 0, lookY: 0, rudder: 0, thrUp: 0, thrDown: 0, trim: 0, brake: false, pressed: [] };
const was = {};
const val = b => b ? (typeof b === "object" ? (b.value || (b.pressed ? 1 : 0)) : b) : 0;
// the first connected pad, if any
function firstPad() {
    let list = [];
    try { list = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { list = []; }
    for (const g of list || []) if (g && g.connected !== false) return g;
    return null;
}
export function pollPad() {
    const g = firstPad(), P = pad, M = PAD_MAP;
    P.pressed.length = 0;
    if (!g) { if (P.connected) Object.assign(P, { connected: false, id: "", index: -1, x: 0, y: 0, lookX: 0, lookY: 0, rudder: 0, thrUp: 0, thrDown: 0, trim: 0, brake: false }); return P; }
    P.connected = true; P.id = g.id || "Gamepad"; P.index = g.index ?? 0;
    const ax = i => +(g.axes && g.axes[i]) || 0, bt = i => val(g.buttons && g.buttons[i]);
    P.x = ax(M.axes.roll); P.y = ax(M.axes.pitch); P.lookX = ax(M.axes.lookX); P.lookY = ax(M.axes.lookY);
    P.rudder = (bt(M.buttons.rudderR) > 0.5 ? 1 : 0) - (bt(M.buttons.rudderL) > 0.5 ? 1 : 0);
    P.brake = bt(M.buttons.brake) > 0.5;
    P.thrUp = bt(M.buttons.thrUp); P.thrDown = bt(M.buttons.thrDown);
    P.trim = (bt(M.buttons.trimUp) > 0.5 ? 1 : 0) - (bt(M.buttons.trimDown) > 0.5 ? 1 : 0);
    for (const act of ["camera", "cameraBack", "pause", "gear"]) {
        const down = bt(M.buttons[act]) > 0.5;
        if (down && !was[act]) P.pressed.push(act);
        was[act] = down;
    }
    return P;
}
