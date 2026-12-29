// ---------- content: what the wheels and the floats throw up (plane/touch.js, render/dust.js) ----------
// Plain data. Drawn only: nothing here changes how an aircraft rolls or floats.
export const VERSION = 2;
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
    // a tyre through a thin film: a low, fine fan to either side
    film: { colour: [0.74, 0.78, 0.8], thick: 0.22, burst: 14, roll: 60, up: 1.2, fall: 6, size: [0.07, 0.5], life: 0.5 },
    // a wheel digging in: high, heavy sheets
    sheet: { colour: [0.72, 0.77, 0.79], thick: 0.5, burst: 40, roll: 60, up: 4.6, fall: 9.8, size: [0.14, 0.95], life: 0.9 },
    water: { colour: [0.62, 0.66, 0.68], thick: 0.17, burst: 18, roll: 0, up: 2.6, fall: 3.2, size: [0.35, 1.9], life: 1.25 },
};
// How a wheel throws them. v: the rolling speeds (m/s) between which the dust behind it begins and is whole; nose: the nose
// wheel's share of a main wheel's; sink: how many times more puffs for each m/s of sink; most: at most this many times the
// burst; off: how long a wheel must have been clear of the ground for its next touch to count (s); carry: the share of the
// aircraft's own speed a puff leaves with; beach: ground lower than this is sand (m); rain: this much of a shower is wet;
// dry: how long the floats must have been clear of the water for a splash (s)
export const THROW = { v: [5, 24], nose: 0.5, sink: 0.55, most: 3, off: 0.25, carry: 0.16, beach: 2.6, rain: 0.2, dry: 0.6 };
// How a wheel in the water throws it (plane/touch.js). film, sheet: the depths (m) by which it is all fan, and all sheet; v: the
// speeds (m/s) between which spray begins and is whole; wide: how fast it flies out sideways, × the speed; ring: a ring on the
// water every this many seconds; drops: at most this many drops a second from a wheel; wake: how wide the foam behind (m); sound: a splash every this many seconds
export const WADE = { film: 0.05, sheet: 0.22, v: [2, 18], wide: 0.16, ring: 0.14, wake: 1.3, sound: 0.11, drops: 140 };
// The lines the floats (or the hull's keel) draw on the water. wide: a line's half-width as it is drawn, and how fast it widens
// (m/s); fade: how fast it goes (1/s); v: the speeds (m/s) between which it begins and is whole
export const LINES = { wide: [0.34, 0.07], hull: 0.55, fade: 0.085, v: [0.8, 5] };
// cap: the most puffs in the air; share: of the numbers above
export const TIERS = { high: { cap: 420, share: 1 }, balanced: { cap: 150, share: 0.45 } };
