// ---------- flying together: where the names go ----------
// Names never lie on one another: nearest first, one that would touch another goes a line or two up, and one with no
// room is left out until there is. What a name does (its line, shown or not) stands for at least HOLD seconds, so that
// nothing flickers. Arithmetic only, no DOM.
export const HOLD = 0.5, LINES = 3;

const touches = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
const boxAt = (n, line) => ({ left: n.x - n.w / 2, right: n.x + n.w / 2, top: n.y - (line + 1) * n.h, bottom: n.y - line * n.h });

// blocked: boxes { left, right, top, bottom } no name may lie on (our own aircraft).
// names: nearest first, each { x, y (the middle of its foot, on the screen), w, h, state } where state is kept from
// frame to frame: { line (-1: left out), since }. At most `most` are shown. tt: now, seconds.
export function placeNames(names, most, tt, blocked = []) {
    const taken = blocked.slice();
    let shown = 0;
    // (those still holding keep their place first, and the rest go round them)
    // (not on a blocked box, though: that one moves at once)
    const held = n => n.state.since !== undefined && tt - n.state.since < HOLD && !(n.state.line >= 0 && blocked.some(b => touches(b, boxAt(n, n.state.line))));
    for (const n of names) if (held(n) && n.state.line >= 0) {
        if (shown < most) { taken.push(boxAt(n, n.state.line)); shown++; }
        else { n.state.line = -1; n.state.since = tt; }
    }
    for (const n of names) {
        if (held(n)) continue;
        let line = -1;
        if (shown < most) for (let i = 0; i < LINES && line < 0; i++) if (!taken.some(b => touches(b, boxAt(n, i)))) line = i;
        if (line >= 0) { taken.push(boxAt(n, line)); shown++; }
        if (line !== n.state.line) { n.state.line = line; n.state.since = tt; }
    }
}
