// ---------- content: what a delivery pays ----------
// Plain data, no logic: src/world/delivery.js turns these into a strip's landing difficulty and a delivery's pay; the
// hub (src/ui/hub.js) shows them before the take-off and game.js pays them on the landing. Bump VERSION when a number
// changes in a way a save or a test should notice (a load aboard keeps the pay it was quoted at the take-off).
export const VERSION = 2;

// A delivery of `kg` over `km` to a strip of difficulty level L pays
//   (base + perKm × km + perKgKm × kg × km) × LEVELS[L].mult, rounded
// and only with a load aboard: an empty flight is a ferry and pays nothing (the first landing on a new island still
// pays its own reward: src/data/missions.js REWARDS).
export const PAY = { base: 30, perKm: 14, perKgKm: 0.16 };

// A strip's difficulty: points from its own data, then level = 1 + the points rounded, at most 5.
//   long: a runway this long or longer (m) adds nothing; each 100 m shorter adds perShort
//   surface: points for the surface (src/data/islands.js SURFACES)
//   slope: points per 1% of slope   high: points per 100 m of elevation, for a strip at least highFrom m up, at most
//   highMax (the generated world's strips stand hundreds of metres up: the air there is no thinner in the game)
//   cross: the strip's usual crosswind (its prevailing wind across the runway, kt): each `per` kt over `from` adds 1
//   plateau, cone: a strip on a cliff top (no undershoot), a volcano beside the strip
export const DIFFICULTY = {
    long: 600, perShort: 1, surface: { paved: 0, gravel: 0.5, dirt: 0.75, grass: 1 }, slope: 0.5, high: 1, highFrom: 30, highMax: 1.5,
    cross: { from: 5, per: 5 }, plateau: 0.3, cone: 0.3,
};
// the levels: a name, and what the level multiplies the pay by
export const LEVELS = {
    1: { name: "Easy", mult: 1 },
    2: { name: "Fair", mult: 1.25 },
    3: { name: "Tricky", mult: 1.5 },
    4: { name: "Hard", mult: 1.8 },
    5: { name: "Extreme", mult: 2.2 },
};

// The landing adjusts the pay, as shares of it: a gentle touchdown pays `gentle` more, a firm one costs `firm` (some
// crates broke), a heavy one `heavy` (half of them); a straight touchdown in more than crosswindFrom m/s of crosswind
// pays `crosswind` more; stopping within half the runway pays `shortField` more. A crash loses the load and its pay.
export const LANDING = { gentle: 0.1, firm: 0.25, heavy: 0.5, crosswind: 0.1, crosswindFrom: 3, shortField: 0.15 };

// The load the hub suggests: the most crates the aircraft lifts whose take-off run stays within `run` of the runway
export const SUGGEST = { run: 0.75 };
