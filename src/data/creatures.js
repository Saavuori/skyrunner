// ---------- content: how the great animals behave and what they cost ----------
// Plain data, no logic. What each animal is (its size, speeds, clips, senses, voice) comes with its art, in
// assets/creatures/creatures.json; an island says which live there and where (src/data/epic.js herds, haunts, trails);
// this says how they go about it (src/world/herds.js) and what each graphics tier draws (src/world/creatures.js).
export const VERSION = 3;

// The species, by their art's names, and the ways each differs from the rest:
//   nerve   how it takes an aircraft: "calm" bunches and calls, walks off only from a very low pass; "stand" turns to face
//           it, then trots off; "bolt" runs, the whole herd wheeling; "hunker" stays put; "none" only looks up; "curious"
//           bolts, but comes to look at an aircraft that has stopped
//   rest    seconds a herd stays at a haunt, [least, most]; still: seconds an animal keeps at one thing
//   tilt    how much of the ground's slope it leans with (the two-legged ones half)
//   see     how near (m) an aircraft must come to have seen one, for the finds
//   neck    how far (radians) the head and neck turn to either side to watch something, and how fast (radians a second)
//   feet    how many footfalls a stride, for the sound
export const SPECIES = {
    sauropod: { nerve: "calm", rest: [150, 330], still: [9, 26], tilt: 1, see: 420, feet: 4, neck: [1.0, 0.45], voice: { kind: "low", hz: 46, secs: 4.2 } },
    sauropod_young: { nerve: "calm", rest: [150, 330], still: [6, 16], tilt: 1, see: 200, feet: 4, neck: [1.0, 0.8], voice: { kind: "low", hz: 88, secs: 2.4 } },
    horned: { nerve: "stand", rest: [120, 280], still: [6, 18], tilt: 1, see: 280, feet: 4, neck: [0.55, 0.9], voice: { kind: "grunt", hz: 74, secs: 1.6 } },
    armoured: { nerve: "hunker", rest: [240, 500], still: [10, 30], tilt: 1, see: 220, feet: 4, neck: [0.4, 0.7], voice: { kind: "grunt", hz: 105, secs: 1.1 } },
    duckbill: { nerve: "bolt", rest: [90, 220], still: [5, 15], tilt: 0.7, see: 330, feet: 2, neck: [1.0, 1.3], voice: { kind: "horn", hz: 150, secs: 1.9 } },
    hunter: { nerve: "none", rest: [60, 150], still: [6, 14], tilt: 0.5, see: 340, feet: 2, neck: [0.8, 1.1], voice: { kind: "roar", hz: 52, secs: 2.8 } },
    runner: { nerve: "curious", rest: [50, 130], still: [2, 7], tilt: 0.5, see: 160, feet: 2, neck: [1.25, 2.6], voice: { kind: "bark", hz: 420, secs: 0.9 } },
    skysail: { nerve: "none", rest: [60, 120], still: [6, 12], tilt: 0, see: 400, feet: 0, neck: [0, 0], voice: { kind: "croak", hz: 310, secs: 1.1 } },
    marine: { nerve: "dive", rest: [60, 120], still: [6, 14], tilt: 0, see: 260, feet: 0, neck: [0, 0], voice: { kind: "moan", hz: 96, secs: 2.6 } },
};

// Herds.
//   walkOf, runOf   the share of its clip's speed an animal may go to catch up or fall back (its feet keep time)
//   spread          how far apart animals stand, × the art's spacing
//   shuffle         how far (× the spacing) one moves on to when it has cropped a spot
//   flee            seconds a herd runs, and then walks, from what scared it
//   stalk           the hunter: how near (m) before the herd looks at it, before it runs, how near it dares; how often (s)
//                   it charges, and for how long
//   loud            an aircraft at `loud` m/s counts as near as it is; slower and throttled back, up to `quiet` × further off
export const HERD = {
    walkOf: [0.85, 1.15], runOf: [0.85, 1.15], spread: 1, shuffle: [0.6, 1.8], room: 0.25,
    flee: { run: [9, 18], calm: 14 }, stalk: { look: 190, run: 95, near: 105, charge: [55, 120], secs: [12, 18] },
    loud: 50, quiet: 1.5,
};
// The pterosaurs off the walls: they circle, and one or two leave to fly beside an aircraft that comes within `wake` m and
// goes no faster than `most` m/s: `off` m from its wingtip side, a little above and behind; for `stay` s; they peel away
// if it turns towards them harder than `turn` degrees of bank. formed: within this many metres of the place counts as beside
export const ESCORT = { wake: 650, most: 43, leave: 50, off: [21, 3.5, 3], stay: [45, 110], turn: 38, formed: 26, max: 2 };
// The marine reptiles: seconds under and at the surface; how near (m) and low an aircraft sends them down
export const DEEP = { under: [45, 110], up: [50, 110], scare: 110, depth: 3.6 };

// What each tier draws: share of each herd; skinned: how many of the nearest are drawn with their skeletons, and within
// what share of the art's distance; lod: the art's distances are multiplied by this; far: nothing beyond (m); shadows:
// real ones within the near cascades (else a soft patch under each, which every tier has); wake: how near an island must be
// before anything is downloaded; pictures: the size of the animals' pictures, × the files' own
export const TIERS = {
    high: { share: 1, skinned: 3, lod: 1, far: 3200, shadows: true, wake: 2500, pictures: 1 },
    balanced: { share: 0.55, skinned: 1, lod: 0.6, far: 2000, shadows: false, wake: 1500, pictures: 0.5 },
};

// ---------- the dolphins and the whales ----------
// The animals of the open sea (src/life/pods.js; where they live: src/life/seahomes.js). The planet's tiles of `level` (10: about
// 4 km) may each be home to one school of dolphins and one group of whales, drawn from the world's own streams; `always` are
// those that are there in any world, in the home frame (x east, z south, metres from Home Key).
//   kinds
//     chance  how likely a tile with the right water has them; n: how many, at most; calf: how often a mother has hers with her
//     deep    how deep the water must be at home (m, least and most); shore: how far off the nearest land (m); roam: how far
//             from home they go; wake: how near the eye before they are there at all; floor: water shallower than this turns them
//     see     how near (m) for a find; body: half its length and its half thickness, × its length, where an aircraft meets it
//     call    its voice (src/life/seavoices.js) and seconds between; plume: how high the breath stands (m), and for how long (s)
//   dolphin breath: seconds between breaths; leap: seconds between bouts of leaping, and how many leap in one
//     visit: near: how near (m) something on the water, or low over it, before they come; boat: a boat at anchor; low, slow: an aircraft in the air counts
//             below this height (m) and speed (m/s); stay, rest: seconds they keep it company, and before they come again;
//             ride: up to this speed (m/s) they ride at its bow
//   whales  breaths: how many before a long dive, gap: seconds between them; under: seconds down, depth: how deep (m);
//           off: how far (m) from where they went down they come up; roll, breach: how often, of ten risings
//   clear   what must be coming how low (m) and how fast (m/s), to pass how near (m), for them to go down out of its way
//           boat: no part of a whale is at the surface this near (m) to an aircraft or a boat on the water; rise: nor does one come up
//           within this of it; leap: dolphins leap no nearer; hull: how far (m) from its middle line they keep; run: how far to each
//           side they leave the way of one that takes off or alights
//   boats   half the length of each kind of boat (src/data/scenery.js BOATS), and how much wider (m) to each side than `clear.hull`
//   lane    the water kept free at each strip: metres beyond its ends and to each side of its line
//   owed    over whales' water for this many seconds with none in sight, the next to rise does so ahead, this near (m);
//           dolphin: likewise a school that is further than `from` (m: nobody can see it there) from an aircraft under `low` (m)
//   sight   how deep (m) a shape is still made out from above, in clear water
export const SEA_LIFE = {
    level: 10,
    kinds: {
        dolphin: { chance: 0.6, n: [5, 12], calf: 0.5, deep: [6, 420], shore: [420, 2600], roam: 650, wake: 3000, floor: 3.4, see: 130, reach: 0.45, body: [0.4, 0.085], call: { kind: "whistle", every: [5, 14] }, plume: [1.1, 0.9],
            breath: [16, 38], leap: { every: [35, 90], n: [1, 4] }, visit: { near: 900, boat: 420, low: 45, slow: 48, stay: [70, 160], rest: [50, 100], ride: 9.5 } },
        humpback: { chance: 0.62, n: [1, 3], calf: 0.35, deep: [55, 1100], shore: [1300, 1e9], roam: 1500, wake: 5200, floor: 24, see: 420, reach: 4.6, body: [0.4, 0.1], call: { kind: "song", every: [9, 22] }, plume: [4.5, 4],
            breaths: [3, 5], gap: [5, 11], under: [110, 220], depth: 26, off: [300, 700], roll: 3, breach: 1 },
        bluewhale: { chance: 0.42, n: [1, 2], calf: 0, deep: [240, 9000], shore: [2600, 1e9], roam: 2400, wake: 5200, floor: 25, see: 520, reach: 3.8, body: [0.42, 0.07], call: { kind: "deep", every: [14, 30] }, plume: [9.5, 6],
            breaths: [3, 5], gap: [6, 12], under: [130, 260], depth: 30, off: [400, 900], roll: 0, breach: 0 },
    },
    always: [
        { id: "home.sea.dolphin", species: "dolphin", at: [-880, -800], n: 8 },
        { id: "blank.sea.bluewhale", species: "bluewhale", at: [47800, -10200], n: 2 },
        { id: "blank.sea.humpback", species: "humpback", at: [54500, -4400], n: 2 },
        { id: "veilcrown.sea.humpback", species: "humpback", at: [24900, -2600], n: 2, calf: true },
        { id: "choir.sea.humpback", species: "humpback", at: [27200, 15200], n: 3 },
        { id: "choir.sea.dolphin", species: "dolphin", at: [25700, 8300], n: 10 },
        // (whoever flies straight out from Home Key, either way off its strip or to the east, meets some within a few minutes)
        { id: "home.sea.dolphin.ne", species: "dolphin", at: [1685, -1414], n: 6 },
        { id: "home.sea.dolphin.sw", species: "dolphin", at: [-1500, 2200], n: 10 },
        { id: "home.sea.dolphin.e", species: "dolphin", at: [2900, 100], n: 9 },
    ],
    clear: { low: 16, fast: 9, dolphin: 9, whale: 34, boat: 30, rise: 170, leap: 12, hull: 2.3, run: 22 },
    boats: { fishing_boat: [5.5, 0.4], sailing_yacht: [6.3, 0], ferry: [14, 1.9], cargo_coaster: [23, 2.8] },
    lane: { beyond: 1500, side: 170 },
    owed: { secs: 150, near: [700, 1200], dolphin: { secs: 45, near: [500, 800], from: 850, low: 320 } },
    sight: 15,
    // what each tier has at most at a time: animals of each kind, points of spray in the air
    tiers: { high: { dolphin: 24, humpback: 4, bluewhale: 2, spray: 420 }, balanced: { dolphin: 12, humpback: 3, bluewhale: 2, spray: 200 } },
    // the most the sea's animals may cost in one view: draws and triangles (tests/flight.test.js, tests/perf.js)
    budget: { high: { draws: 14, triangles: 75000 }, balanced: { draws: 11, triangles: 30000 } },
};
