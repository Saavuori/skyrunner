// ---------- content: the life of a lagoon ----------
// What one sees looking down on coral from 30 to 150 m at flying speed (world/lagoon.js places it, world/lagoonview.js
// draws it): shoals by the hundred, the large ones that can be told from the air, the bright small things on the bed and
// fish that jump. None of it is an agent: each swims a path worked out in the shader, so there may be a great many.
export const VERSION = 1;

// shoals: share, how many fish (least, most), a fish's length (m), how far the shoal spreads (m), colours (sRGB), how fast
// it circles (rad/s); flash: turns silver side up as one; ball: a tight ball that opens; along: drawn out into a band
export const SHOALS = {
    silver: { share: 0.2, n: [300, 600], size: [0.9, 1.4], r: [9, 15], colours: ["#5f7788", "#7d97a8", "#4d6678"], spin: 0.35, flash: 1 },
    band: { share: 0.24, n: [60, 160], size: [0.8, 1.2], r: [9, 16], colours: ["#f2c11d", "#2f7fe0", "#f7d548", "#3fd0c0"], spin: 0.22, along: 1 },
    small: { share: 0.42, n: [20, 90], size: [0.65, 1.05], r: [4, 8], colours: ["#ff7a1f", "#38c172", "#e8455a", "#7d5fd3", "#1fb5d8", "#f4f0d8"], spin: 0.5 },
    big: { share: 0.1, n: [1, 6], size: [1.8, 3.0], r: [5, 11], colours: ["#2a9d8f", "#c5508a", "#6b4a34", "#3b6ea5"], spin: 0.16 },
    ball: { share: 0.04, n: [350, 500], size: [0.7, 1.0], r: [6, 9], colours: ["#1d2a36", "#253444"], spin: 0.7, ball: 1 },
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
    spacing: 70, spacingSmall: 36, every: 135, everySmall: 55, lowStep: 1.55, fishLow: 0.45,
    // coral things on the bed by each shoal, and the fish that jump there
    bed: { anemone: 7, clam: 3, star: 4 }, jumpers: 3,
    // what is made is the squares (m) round the eye, and dropped again beyond them: shoals, bed and jumpers in the small
    // ones, the large animals in the wide ones; how far each is drawn
    cell: 400, wide: 1200, far: { shoals: 650, large: 1600, bed: 420 }, mind: { radius: 30, under: 90 },
};
