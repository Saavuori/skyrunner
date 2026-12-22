// ---------- content: how the great animals behave and what they cost ----------
// Plain data, no logic. What each animal is (its size, speeds, clips, senses, voice) comes with its art, in
// assets/creatures/creatures.json; an island says which live there and where (src/data/epic.js herds, haunts, trails);
// this says how they go about it (src/world/herds.js) and what each graphics tier draws (src/world/creatures.js).
export const VERSION = 1;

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
