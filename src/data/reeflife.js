// ---------- content: a reef's animals ----------
// Plain data, no logic. src/life/reef.js says how they go about it, src/life/reefview.js draws them. Places are [x, z] metres from
// the island's middle (x east, z south). Numbers of animals are [High and above, Balanced (Low)].
// The behaviour keeps each animal where the water is deep enough for it, so a place may be given roughly.
export const VERSION = 1;

// The kinds:
//   name       as players read it (the safari's album: src/life/near.js); long: its length, m, for each 1 of its size
//   speed      cruising speed, m/s; turn: the most it turns, rad/s
//   size       [least, most]: what the model is scaled by (reefshapes.js: a manta's and a ray's half span, a turtle's and a fish's length,
//              a shark's and a bird's half length or span)
//   need       the least water over the ground it goes in, m
//   see        how near (m) an aircraft must come to have met one; far: drawn out to this, m, shrinking to nothing over the last sixth
export const KINDS = {
    manta: { name: "Manta ray", long: 2, speed: 2.2, turn: 0.5, size: [3.5, 4.5], small: [2.2, 2.9], need: 2.0, see: 420, far: 2800 },
    ray: { name: "Spotted eagle ray", long: 2, speed: 1.1, turn: 0.9, size: [1.3, 1.7], need: 1.2, see: 240, far: 1500 },
    turtle: { name: "Green turtle", long: 1, speed: 0.45, turn: 0.8, size: [2.1, 2.85], need: 1.0, see: 200, far: 1100 },
    shark: { name: "Reef shark", long: 2, speed: 1.5, turn: 0.7, size: [1.7, 2.2], need: 1.6, see: 240, far: 1300 },
    fish: { name: "Shoal of fish", long: 1, speed: 0.8, turn: 1.6, size: [0.55, 0.8], need: 1.6, see: 320, far: 1200 },
    hammerhead: { name: "Hammerhead shark", long: 2, speed: 1.6, turn: 0.6, size: [2.7, 3.7], need: 2.4, see: 420, far: 2600 },
    booby: { name: "Booby", long: 2, speed: 11, turn: 1.6, size: [1.6, 1.9], need: 0, see: 800, far: 3800 },
    whaleshark: { name: "Whale shark", long: 2, speed: 1.2, turn: 0.2, size: [8, 8], need: 4, see: 420, far: 2600 },
};

export const REEFS = {
    // Home Key's little reef off the north bay (data/homekey.js REEF)
    home: {
        fish: [{ at: [150, -505], r: 40, n: [70, 34] }, { at: [224, -512], r: 36, n: [60, 26] }],
        turtle: [{ at: [190, -510], r: 62, n: [5, 3] }],
        ray: [{ at: [204, -508], r: 52, n: [3, 2] }],
    },
    stillwater: {
        // manta trains, each follow-my-leader round a slow ring of radius r; oval: [along x, z, half length, half width] for one
        // drawn out. The first lies along the beach off the strip, to the left of the climb-out
        manta: [
            { at: [1994, 1543], r: 110, oval: [0.643, -0.766, 240, 40], n: [18, 10] },
            { at: [2150, -900], r: 120, n: [9, 5], feed: true },
            { at: [-300, 1100], r: 230, n: [12, 6] },
        ],
        // squadrons of spotted rays over the sand
        ray: [
            { at: [2250, 1230], r: 90, n: [9, 6] },
            { at: [1500, 1850], r: 110, n: [9, 6] },
            { at: [600, -2200], r: 120, n: [9, 4] },
            { at: [-2300, 600], r: 120, n: [9, 5] },
            { at: [-200, 2450], r: 120, n: [9, 4] },
            { at: [-950, -620], r: 110, n: [9, 6] },
            { at: [900, -1300], r: 110, n: [9, 6] },
        ],
        // turtles, about their meadows
        turtle: [
            { at: [1970, 1660], r: 110, n: [11, 5] },
            { at: [1650, 350], r: 220, n: [9, 4] },
            { at: [2150, -880], r: 130, n: [6, 3] },
            { at: [500, 500], r: 260, n: [7, 3] },
            { at: [-300, -1900], r: 240, n: [6, 3] },
            { at: [-2100, -700], r: 200, n: [6, 3] },
            { at: [0, 2250], r: 220, n: [6, 3] },
            { at: [-800, -750], r: 220, n: [6, 3] },
            { at: [900, 450], r: 130, n: [6, 3] },
        ],
        // reef sharks, up and down the inside of the reef: from a bearing to a bearing (degrees from north, round by east),
        // about `in` metres inside the island's rim
        shark: [
            { from: 40, to: 100, r: 2850, n: [4, 3], feed: true },
            { from: 100, to: 165, r: 2850, n: [3, 2] },
            { from: 165, to: 245, r: 2850, n: [3, 1] },
            { from: 245, to: 325, r: 2750, n: [3, 1] },
            { from: -35, to: 40, r: 2700, n: [3, 1] },
        ],
        // shoals of small fish
        fish: [
            { at: [2150, -900], r: 60, n: [260, 130], feed: true },
            { at: [1750, 800], r: 110, n: [110, 60] },
            { at: [700, -500], r: 120, n: [110, 60] },
            { at: [-900, 200], r: 140, n: [110, 60] },
            { at: [1100, 2000], r: 110, n: [110, 60] },
            { at: [-1400, -1500], r: 120, n: [110, 60] },
        ],
        // the great school of hammerheads, milling slowly round and round over pale sand near the strip, all one way
        hammerhead: [{ at: [1400, 1500], r: 72, n: [64, 32] }],
        // diving birds, each flock over one of the shoals (by its place in the list above): what one sees from far off
        booby: [
            // (over the train by the strip: seen from the strip before take-off)
            { manta: 0, n: [34, 16], high: 22 },
            { shoal: 0, n: [26, 14] },
            { hammer: 0, n: [18, 9] },
            { shoal: 1, n: [12, 7] },
            { shoal: 3, n: [12, 6] },
        ],
        // the great one that comes up in the Round Dark: seconds down and up
        whaleshark: [{ at: [420, -260], r: 85, n: [1, 1], under: 50, up: 80 }],
        // turtles lying out on the wet sand between the runway and the lagoon
        hauled: [{ at: [2008, 1816], r: 40, n: [12, 6] }],
        // the turtles that haul out: their tracks, from the water to where each lies
        tracks: { at: [2993, -250], r: 45, n: 6 },
        // what the HUD's arrow says, and where it points until a manta is near
        lead: { name: "Mantas in the lagoon", say: "Mantas are gliding in the lagoon just off the beach.", near: 200 },
    },
};
