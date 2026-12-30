// ---------- content: clear water over warm shallows, the floor under it, the rocks in it ----------
// Plain data. render/clearwater.js draws from it; world/reefmask.js works out where coral grows (the same answer as the
// shader's); world/waves.js damps the waves round rocks (ROCK: that part is physics, and the headset game's port's too).
// Nothing here changes a height or a place.
export const VERSION = 1;

// The water. absorb: what a metre of it takes of red, green, blue (an exponent); scatter: the colour it gives back from
// its own depth, and how fast that builds (a metre); caustics: how strong the net of light on the bottom, how wide (m),
// and the depth (m) at which it is gone; wobble: how far the bottom seems to move for each metre of water (m).
export const CLEAR = { absorb: [0.21, 0.068, 0.04], scatter: [0.003, 0.072, 0.165], build: 0.055, caustics: { k: 0.55, size: 2.6, to: 6.5 }, wobble: 0.1 };

// The floor. Colours are light (linear). heads: the sizes (m) of the two noises whose sum says where coral is, and the
// least of it that counts; band: the depths (m) between which it grows (in full from [1] to [2]); grass likewise.
export const FLOOR = {
    sand: [0.54, 0.49, 0.38], wet: [0.34, 0.27, 0.17], patch: [0.31, 0.29, 0.21],
    // (ochre, brown, violet, olive, rust, cream)
    coral: [[0.33, 0.175, 0.032], [0.11, 0.055, 0.022], [0.14, 0.065, 0.17], [0.09, 0.11, 0.03], [0.27, 0.075, 0.028], [0.46, 0.36, 0.17]],
    rubble: [0.23, 0.19, 0.13], grass: [0.028, 0.07, 0.024],
    heads: { sizes: [430, 170], wander: 1153, from: 0.55, to: 0.6, band: [0.6, 1.0, 3.5, 4.4] },
    grassAt: { size: 577, from: 0.58, to: 0.68, band: [1.6, 2.4, 4.5, 5.6] },
};

// The coral heads that stand up out of the floor (world/reefheads.js). far: how far they are drawn, by tier (none on Low:
// the floor's own picture stays); every: one tried each this many metres; tall: the most they rise (m); under: and never
// nearer the surface than this.
export const HEADS = { far: { low: 0, medium: 150, high: 220, ultra: 280 }, every: 3.1, tall: 1, under: 0.25, cell: 40 };

// Rocks standing in the sea. calm: within this far (m) of one's waterline the waves lose their height, all but `least` of
// it at the rock itself; reach: how far from a rock anything of it is drawn (foam, lee, shade)
export const ROCK = { calm: 16, least: 0.14, reach: 48 };
