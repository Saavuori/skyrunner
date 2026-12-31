// ---------- content: what the wheels and the floats throw up (plane/touch.js, render/dust.js) ----------
// Plain data. Drawn only: nothing here changes how an aircraft rolls or floats.
export const VERSION = 5;
// What lies under a wheel. colour: the dust's own (linear, 0 to 1); thick: how much one puff hides, close by; burst: puffs from
// one wheel as it meets the ground gently (more, the harder it comes down); roll: puffs a second behind a wheel rolling fast;
// up: how fast they rise (m/s); fall: how soon they sink back (m/s²); size: how wide a puff begins and how much it grows (m);
// life: how long it hangs there (s)
export const KINDS = {
    paved: { colour: [0.27, 0.27, 0.275], thick: 0.17, burst: 11, roll: 0, up: 0.7, fall: 0.05, size: [0.3, 2.2], life: 1.9 },
    grass: { colour: [0.25, 0.215, 0.13], thick: 0.32, burst: 11, roll: 11, up: 0.9, fall: 0.35, size: [0.28, 1.7], life: 1.5 },
    gravel: { colour: [0.46, 0.43, 0.38], thick: 0.28, burst: 13, roll: 20, up: 1, fall: 0.2, size: [0.3, 2.4], life: 2.3 },
    dirt: { colour: [0.42, 0.29, 0.18], thick: 0.3, burst: 14, roll: 24, up: 1.1, fall: 0.12, size: [0.32, 2.8], life: 2.8 },
    earth: { colour: [0.34, 0.27, 0.18], thick: 0.27, burst: 12, roll: 16, up: 1, fall: 0.25, size: [0.3, 2], life: 1.9 },
    sand: { colour: [0.6, 0.51, 0.37], thick: 0.3, burst: 14, roll: 22, up: 1.2, fall: 0.6, size: [0.3, 2.1], life: 1.8 },
    blacksand: { colour: [0.1, 0.095, 0.09], thick: 0.28, burst: 13, roll: 18, up: 1.1, fall: 0.6, size: [0.3, 1.9], life: 1.7 },
    rock: { colour: [0.44, 0.42, 0.38], thick: 0.22, burst: 10, roll: 6, up: 0.8, fall: 0.15, size: [0.28, 1.8], life: 1.7 },
    scree: { colour: [0.44, 0.41, 0.36], thick: 0.28, burst: 13, roll: 20, up: 1, fall: 0.2, size: [0.3, 2.2], life: 2.1 },
    dry: { colour: [0.42, 0.29, 0.165], thick: 0.32, burst: 14, roll: 24, up: 1, fall: 0.15, size: [0.3, 2.5], life: 2.5 },
    salt: { colour: [0.8, 0.77, 0.72], thick: 0.28, burst: 13, roll: 20, up: 1, fall: 0.25, size: [0.3, 2.2], life: 2 },
    ash: { colour: [0.13, 0.125, 0.12], thick: 0.3, burst: 14, roll: 22, up: 1.1, fall: 0.1, size: [0.32, 2.7], life: 2.8 },
    snow: { colour: [0.88, 0.9, 0.93], thick: 0.3, burst: 14, roll: 24, up: 1.3, fall: 0.5, size: [0.3, 2.4], life: 2 },
    // rain on the ground: a wheel throws up a fine spray instead
    wet: { colour: [0.78, 0.81, 0.84], thick: 0.26, burst: 8, roll: 12, up: 1.2, fall: 1.4, size: [0.25, 1.5], life: 1 },
    // a float or a hull meeting the water
    // a wheel in the film of water over the salt
    film: { colour: [0.72, 0.76, 0.8], thick: 0.3, burst: 22, roll: 46, up: 1.9, fall: 4.5, size: [0.22, 1.2], life: 0.9 },
    water: { colour: [0.62, 0.66, 0.68], thick: 0.17, burst: 18, roll: 0, up: 2.6, fall: 3.2, size: [0.35, 1.9], life: 1.25 },
};
// How a wheel throws them. v: the rolling speeds (m/s) between which the dust behind it begins and is whole; nose: the nose
// wheel's share of a main wheel's; sink: how many times more puffs for each m/s of sink; most: at most this many times the
// burst; off: how long a wheel must have been clear of the ground for its next touch to count (s); carry: the share of the
// aircraft's own speed a puff leaves with; beach: ground lower than this is sand (m); rain: this much of a shower is wet;
// dry: how long the floats must have been clear of the water for a splash (s)
export const THROW = { v: [5, 24], nose: 0.5, sink: 0.55, most: 3, off: 0.25, carry: 0.16, beach: 2.6, rain: 0.2, dry: 0.6 };
// How a wheel in the water throws it (plane/touch.js, render/spray.js). v: the speeds (m/s) between which spray begins and is
// whole; ring: a ring on the water every this many seconds; wake: how wide the foam behind a wading wheel (m); sound: a splash
// every this many seconds
export const WADE = { v: [2, 18], ring: 0.14, wake: 1.3, sound: 0.11 };
// The spray of one wheel. drops, sheets: the most a second. How deep the tyre is counts as a share of the depth the water takes
// hold at (data/shallows.js WATER.ski.warn): kiss, the share of it all thrown by a tyre only touching. fan: the drops to either
// side: out, their speed sideways (m/s, and as much again × the wheel's speed and the depth), up (m/s, and × the depth), keep,
// the share of the aircraft's way they leave with. tail: the rooster tail behind: up, and keep. drop, sheet: half widths (m,
// small and large); life (s); hold: the air's (1/s). wall: from this share of the depth on, a wall of water. foam: the two lines
// left on the water behind (as LINES below), and the churn between them
export const SPRAY = {
    drops: 1500, sheets: 0, kiss: 0.16,
    fan: { out: [3.6, 0.14], up: [4.5, 9], keep: [0.74, 0.88] }, tail: { up: [5, 13], keep: [0.66, 0.84] },
    drop: [0.009, 0.026], sheet: [0.14, 0.7], life: [0.5, 1.15], hold: 0.5, wall: 0.8,
    foam: { wide: 0.2, grow: 0.1, fade: 0.07, strength: 0.55, churn: [0.55, 0.3] },
    hiss: { gain: [0.03, 0.26], freq: [3200, 750], roar: 0.22 },
    // the plume: the body of what a wheel throws, a wide V seen from behind: clumps a second (torn, soft), how steep
    // (degrees, least and most), the speed water leaves at (m/s: at the surface, more for each m of the tyre's depth, at
    // most), how wide of the way (×), half width at first and how much it gains (m), and how much one hides
    plume: { rate: 1500, angle: [40, 72], speed: [0.5, 190, 18], wide: 1, size: [0.13, 0.5], thick: 0.44, life: [0.45, 0.68] },
    // the wake on the water (render/slalom.js): how often a point is left (m), how long it lasts (s), the band's width and
    // widening (m, m/s), the ripples' width and how fast they run out (m, m/s)
    wake: { step: 1.2, life: 6, wide: 0.45, grow: 0.55, ripple: 0.3, spread: 1.6 },
    // the mist that hangs behind: a second, half widths (m), life (s), how much the air bears it up (m/s²)
    mist: { rate: 0, size: [0.4, 1.7], life: [0.6, 1], thick: 0.045, bear: 9.3 },
    // drops on the windscreen, from the seat: a second at full spray, the most at once
    glass: { rate: 90, most: 150 },
};
// The lines the floats (or the hull's keel) draw on the water. wide: a line's half-width as it is drawn, and how fast it widens
// (m/s); fade: how fast it goes (1/s); v: the speeds (m/s) between which it begins and is whole
export const LINES = { wide: [0.34, 0.07], hull: 0.55, fade: 0.085, v: [0.8, 5] };
// The foam behind a pair of floats (render/wakestrip.js): a track behind each, `track` m out from the middle, running
// together between merge[0] and merge[1] m back. half: its half-width as it is laid (m), and how fast it widens (m/s);
// fade: how many times faster than a wake in the sea it goes, slow and at speed; strong: how much foam there is, slow, and
// how much more at speed
export const WAKE = { track: 1.25, merge: [10, 15], half: 2.8, spread: 0.45, fade: [3.4, 2.1], strong: [0.85, 0.15] };
// The water a float, a chine or a wing tip throws (main.js). Its body is pieces of thrown water (render/splash.js), round
// them fine drops and a thin mist (render/spray.js). The floats throw by their speed, three ways, one going over into the
// next (speeds in m/s: low is all by low[1], sheet by sheet[1], flat by flat[1]): a low churn at the bows, sheets out to
// both sides, and a long flat tail behind the step. at: from how far back along the float (m, forward is less than none) to
// how far; out, up: the speeds it leaves with (m/s); keep: the share of the aeroplane's speed it keeps; half: a piece's half
// height (m), long: how many times as long as high; life (s); throws: a second, each float. pieces, drops: of each throw, at
// the full share of TIERS; thick: how much a piece hides; cap: the most pieces in the air
export const FLOAT_SPRAY = {
    low: { v: [2, 6], at: [-3.3, -2.2], out: 1.2, up: 1.4, keep: 0.8, half: 0.3, long: 1.3, life: 0.45, throws: 10 },
    sheet: { v: [7.5, 14], at: [-0.6, 0.6], out: 3.8, up: 4, keep: 0.62, half: 0.43, long: 1.5, life: 0.48, throws: 20 },
    flat: { v: [17, 23], at: [0.2, 1.2], out: 2.8, up: 3.4, keep: 0.3, half: 0.32, long: 1.5, life: 0.6, throws: 18 },
    pieces: 2, drops: 34, drop: [0.007, 0.014], mist: 0, thick: 0.95, cap: { high: 300, balanced: 120 },
};
// cap: the most puffs in the air; share: of the numbers above; spray: the most drops and sheets of water in the air
export const TIERS = { high: { cap: 420, share: 1, spray: 4500 }, balanced: { cap: 150, share: 0.45, spray: 800 } };
