// ---------- content: the flying fish ----------
// Plain data. src/life/flyfish.js says how they go, src/life/flyfishview.js draws them.
export const VERSION = 1;
export const FLYFISH = {
    // they burst out beside an aircraft that is low (m over the sea) and fast (m/s) over water at least `deep` m deep
    low: 14, fast: 22, deep: 4,
    // the first bout comes this long (s) after an aircraft has been skimming so; then one every [least, most] s
    first: 0.8, every: [2.5, 5.5],
    // how many in a bout, how far ahead (s of the aircraft's way) and to the side (m); glide: m/s, height (m), seconds in the air
    n: [18, 32], lead: [0.9, 1.9], side: [5, 22], speed: [22, 32], height: [0.9, 3.2], air: [3.5, 7],
    // length (m), larger than life; the most in the air at once, on High and on the lower tier
    size: [1.15, 1.7], most: { high: 130, balanced: 55 },
    // for src/life/near.js: how near (m) is met
    name: "Flying fish",
};
