// ---------- content: cargo and what landings pay ----------
// Plain data, no logic: the size of a crate, and what a landing pays besides the load (game.js). What a delivery
// itself pays, and how the landing adjusts that, are in src/data/pay.js.
export const VERSION = 3;

export const CRATE = 50;   // kg in a crate: the hub loads cargo by the crate
// what a landing pays on top of any delivery, in coins: the first landing on a new island (base + perIsland × its
// number along the chain), a butter-smooth or smooth one there, the first landing on a practice strip; and what the
// gear's repairs cost after a heavy landing
// (epicIsland, epicStrip: the first landing on an authored island, src/data/epic.js, and at another strip on one)
export const REWARDS = { newIsland: { base: 120, perIsland: 80 }, butter: 60, smooth: 25, newStrip: 60, epicIsland: 250, epicStrip: 150, repairs: 30 };
