// ---------- content: the penguins of the ice ----------
// Plain data, no logic (src/life/colony.js says how they go about, src/life/iceview.js draws them and the ice they stand on).
// Places are an island's own: metres from its middle, x east, z south. The orcas of the same water are in creatures.js
// (SEA_LIFE: they are of the open sea).
export const VERSION = 1;

export const COLONIES = {
    winterhark: {
        seed: 9911,
        // scale: × the art's own size (they are larger than life, to be seen from the air)
        scale: { penguin: 1.8, penguinchick: 1.45 },
        // strip: nobody stands within `off` m of the line from a to b (the gravel strip beside the colony)
        keep: { a: [-160, 1930], b: [-160, 1420], off: 24 },
        // the heart of each crowd: an ellipse (rx, rz) thick in the middle and ragged at the edge; n: how many of them on Ultra
        // (and on Low: low); chicks: how many of them are grey young, in `creches` tight huddles; floe: an ice floe of this
        // height (m) in the fjord, with the sea all round
        groups: [
            { id: "shore", x: -96, z: 1352, rx: 34, rz: 74, n: 430, low: 130, chicks: 70, creches: 5 },
            { id: "point", x: -216, z: 1312, rx: 40, rz: 30, n: 130, low: 40, chicks: 22, creches: 2 },
            { id: "floe", x: -42, z: 760, rx: 27, rz: 36, n: 110, low: 34, chicks: 0, creches: 0, floe: 0.9 },
        ],
        // files: how many of each group's adults walk to the water and back in single file; slide: and toboggan
        files: 0.2, slide: 0.05,
        // lines of them porpoising off the colony all the time: from, to (m), how many on Ultra and on Low
        porpoise: [
            { a: [20, 1330], b: [30, 980], n: 26, low: 8 },
            { a: [-30, 1190], b: [-250, 1090], n: 22, low: 7 },
            { a: [40, 830], b: [-10, 640], n: 16, low: 5 },
        ],
        // the fright: an aircraft within `near` m (over the ground) of one, under `high` m over it and faster than `speed`
        // m/s; the wave of it runs through the crowd at `wave` m/s; they stay in the water `calm` s after the last of it
        scare: { near: 190, high: 90, speed: 12, wave: 55, calm: 22 },
        see: 420,
    },
};
