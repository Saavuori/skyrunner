// ---------- content: the life of a lagoon ----------
// What one sees looking down on coral from 30 to 150 m at flying speed (world/lagoon.js places it, world/lagoonview.js
// draws it): shoals by the hundred, the large ones that can be told from the air, the bright small things on the bed and
// fish that jump. None of it is an agent: each swims a path worked out in the shader, so there may be a great many.
export const VERSION = 1;

// shoals: share, how many fish (least, most), a fish's length (m), how far the shoal spreads (m), colours (sRGB), how fast
// it circles (rad/s); flash: turns silver side up as one; ball: a tight ball that opens; along: drawn out into a band
// (a single fish does not show from the air: a shoal does, as a body. So each is many, long and dense, dark over pale
// sand; r: half the body's length (m); ball: round, breathing and now and then bursting open)
export const SHOALS = {
    dark: { share: 0.45, n: [300, 650], size: [1.4, 2.0], r: [7, 14], colours: ["#14242f", "#1b2a3a", "#10222a"], spin: 0.35, flash: 0.6 },
    great: { share: 0.15, n: [700, 900], size: [1.4, 2.0], r: [14, 20], colours: ["#182636", "#232038"], spin: 0.2, flash: 0.8 },
    olive: { share: 0.2, n: [200, 450], size: [1.3, 1.9], r: [6, 11], colours: ["#2c3318", "#3a2c14"], spin: 0.3, flash: 0.4 },
    bright: { share: 0.14, n: [200, 380], size: [1.0, 1.5], r: [6, 10], colours: ["#d9a100", "#1560c8", "#c4470c"], spin: 0.4 },
    ball: { share: 0.06, n: [500, 700], size: [0.8, 1.1], r: [6, 9], colours: ["#101c28"], spin: 0.7, ball: 1, flash: 0.7 },
};

// the meetings: what one flies out to and past, 60 to 150 m beside the island's usual ways, each unlike the others, quiet
// water between. at: in the island's own frame; size: as life/reefshapes.js takes it; form: how they keep together
export const MEETINGS = {
    stillwater: [
        { at: [1976, 1443], groups: [{ kind: "manta", n: 7, size: 3.6, form: "line", path: 45, speed: 2.2 }] },
        { at: [1467, 1088], groups: [{ kind: "ray", n: 21, size: 2.4, form: "wedge", path: 50, speed: 1.6 }] },
        { at: [1346, 666], groups: [{ kind: "turtle", n: 25, size: 3.6, form: "close", spread: 17, path: 14, speed: 0.4 }] },
        { at: [373, -137], groups: [{ kind: "hammerhead", n: 13, size: 2.3, form: "line", path: 70, speed: 1.8 }] },
        { at: [549, -231], groups: [{ kind: "whaleshark", n: 1, size: 6, form: "line", path: 34, speed: 1.1 }, { kind: "shark", n: 6, size: 0.8, form: "close", spread: 9, path: 34, speed: 1.1 }] },
        { at: [95, 467], shoals: [{ kind: "ball", n: 900, size: 1.1, r: 13 }], jumpers: 70 },
        { at: [-528, 964], shoals: [{ kind: "great", n: 850, size: 1.2, r: 13 }], groups: [{ kind: "shark", n: 7, size: 2.3, form: "ring", path: 26, speed: 2 }] },
        { at: [-834, 1816], groups: [{ kind: "dugong", n: 12, size: 2.1, form: "close", spread: 24, path: 9, speed: 0.4 }] },
        { at: [565, 2118], groups: [{ kind: "manta", n: 5, size: 3.6, form: "wedge", path: 60, speed: 2.4 }] },
    ],
};

// the large ones, set out along a jittered grid `every` m apart over the coral, the kinds turning about so that no two
// neighbours are alike; n: a group's size (never the same twice running); size (m, as life/reefshapes.js takes it); speed
// (m/s round its path of radius `path`); deep: the water it wants at least (m); row: one behind another
export const GROUPS = {
    turtle: { share: 0.24, n: [1, 2], size: [2.1, 2.8], speed: 0.5, path: [10, 26], deep: 1.4 },
    ray: { share: 0.2, n: [3, 12], size: [1.3, 1.8], speed: 1.2, path: [18, 40], deep: 1.5 },
    shark: { share: 0.18, n: [1, 4], size: [1.8, 2.4], speed: 1.7, path: [30, 60], deep: 2 },
    manta: { share: 0.12, n: [5, 8], size: [3.6, 4.4], speed: 2.0, path: [55, 90], deep: 3, row: 1 },
    dugong: { share: 0.12, n: [1, 4], size: [2.6, 3.2], speed: 0.35, path: [6, 16], deep: 1.4, sand: 1 },
    hammerhead: { share: 0.14, n: [3, 20], size: [2.8, 3.6], speed: 1.5, path: [30, 55], deep: 4 },
};
// gatherings: turtles together over the sea grass, so many at each of this many places
export const GATHERING = { n: 15 };

export const LAGOON = {
    // one shoal in each square of `spacing` m of shallow water near the eye, one large group in each of `every` m; small
    // (Home Key's bay, a circle of its own): closer set
    spacing: 100, spacingSmall: 40, every: 330, everySmall: 55, lowStep: 1.55, fishLow: 0.45,
    // coral things on the bed by each shoal, and the fish that jump there
    bed: { anemone: 7, clam: 3, star: 4 }, jumpers: 3, meetingReach: 1600,
    // what is made is the squares (m) round the eye, and dropped again beyond them: shoals, bed and jumpers in the small
    // ones, the large animals in the wide ones; how far each is drawn
    cell: 400, wide: 1200, far: { shoals: 650, large: 1600, bed: 420 }, mind: { radius: 30, under: 90 },
};
