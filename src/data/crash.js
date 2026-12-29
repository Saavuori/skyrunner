// How a crash looks (plane/wreck.js breaks the aircraft up and throws its pieces, render/puffs.js draws the fire, the smoke
// and the water). Nothing here changes a flight: it is over by then.
export const VERSION = 1;

// How hard it was, 0 to 1: from the speed (m/s, from..to) or how fast it met the ground (m/s, from..to), whichever says more. Up
// to `breaks` the aircraft stays in one piece but for its propeller and wheels, and nothing burns
export const HARD = { speed: [16, 58], sink: [5, 20], breaks: 0.22 };

// Where the airframe comes apart: shares of its length from the nose and from the tail, and of its half span from the middle;
// ragged: how uneven the break is (m)
export const CUTS = { nose: 0.22, tail: 0.36, wing: 0.27, ragged: 0.22 };

// The pieces on the ground: keep: the share of its speed a piece has left after the first blow (skids: an aircraft that stays whole); scatter: how differently they go;
// grip: friction; plough: how fast the ground they dig up slows them (1/s); bounce: 0 to 1; still: slower than this (m/s) they rest
export const PIECES = { keep: 0.62, skids: 0.88, scatter: 0.22, grip: 0.75, plough: 1.0, bounce: 0.16, still: 0.35 };

// Gone over in the water (flight/ditch.js): the aircraft, in one piece, goes on over its nose onto its back in `time` s, slow
// at first and faster as it falls (ease), and lies with its middle `lies` m over the bottom. nose: where it pivots (its own frame)
export const OVER = { time: 1.3, ease: 1.7, lies: 1.05, nose: [0, -0.9, -3] };
// In the water: hold: how much it slows a piece (1/s); sinks: m/s, the heavy pieces; the wings float for `floats` s
export const WET = { hold: 2.6, sinks: 0.55, floats: 25 };

// Seconds: the ball of burning fuel, how long the wreck burns, and when the card with "Try again" comes
export const TIMES = { ball: 0.4, burns: 75, card: 2.6 };

// most: puffs at once; share: of the numbers thrown
export const PUFFS = { high: { most: 460, share: 1 }, balanced: { most: 200, share: 0.5 } };

// The camera: how far off and how high (m; the second after the hardest crash), how fast it goes round (rad/s) and at most how far
export const VIEW = { far: [19, 31], high: [5.5, 10], round: 0.07, most: 0.9, shake: 0.035 };
