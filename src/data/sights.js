// ---------- things to come upon ----------
// Places somebody left, and the small life of the shores: no missions and nothing to collect, only to find. Each place
// belongs to an island and is told in metres from that island's middle (x east, z south; headings in degrees, 0 north,
// 90 east: a model's front looks along its heading). world/sights.js works out where everything stands, what is solid and
// what can be stood on; world/sightland.js draws it; life/shore.js moves the animals. The models and their solids:
// sightshapes.js, made by art/scripts/sights/pack.py.
export const VERSION = 1;

// island: a home island's number or an authored island's key; at, r: the place's middle and how far it reaches
// pieces: model, at, hdg, and the height its foot stands at: the ground's under it (dy above it), or `y`, metres over the
//   sea, or `wy`, metres over the fresh water there
// clear: circles [x, z, r] where the island's own trees, rocks and bushes are left out, beside each piece's own
// path: a trodden line nearly grown over, `w` m wide; grow: bushes and saplings put round a point [x, z, from, to, how many],
// none on the path or in front of a door; tree: one of the island's own trees, through a roof
export const PLACES = [
    { id: "keepers", island: 0, name: "The Keeper's Bungalow", at: [73, -441], r: 25, story: "The harbour keeper's radio still stands by the window. The boat that was to fetch him found the jetty gone.",
        pieces: [{ model: "bungalow_beach_a", at: [65, -447], hdg: 90 }, { model: "jetty_broken", at: [84, -434], hdg: 180, y: 0.1 }, { model: "coconuts", at: [73, -453], hdg: 40 }, { model: "driftwood_a", at: [73, -433.5], hdg: 70 }, { model: "oil_drum_rusty", at: [63.4, -442.8], hdg: 0 }, { model: "shells_scatter", at: [77, -441], hdg: 10 }],
        path: { w: 0.9, line: [[69.8, -445.4], [73.5, -444.2], [77.5, -441.6], [81.5, -438.6], [83.8, -437.2]] }, grow: [64, -447, 5.4, 10, 12] },
    { id: "netpoint", island: 0, name: "Net Point", at: [-88, 404], r: 14, story: "Nets hung to dry and never taken down, and a boat with a hole no one came back to mend.",
        pieces: [{ model: "net_poles", at: [-91, 401], hdg: 184 }, { model: "net_poles", at: [-85.4, 400.6], hdg: 172 }, { model: "boat_holed", at: [-88, 406.5], hdg: 205, dy: -0.22 }, { model: "driftwood_b", at: [-79, 408], hdg: 100 }, { model: "crate_wood", at: [-93.8, 403.6], hdg: 20 }, { model: "starfish", at: [-83, 410.5], hdg: 0 }], grow: [-88, 398, 3, 8, 5] },
    { id: "lookout", island: 0, name: "The Lookout", at: [80, 361], r: 9, story: "From up here somebody counted the ships.", pieces: [{ model: "lookout_tower", at: [80, 361], hdg: 180 }, { model: "crate_wood", at: [77, 358.4], hdg: 30 }], grow: [80, 361, 3.5, 8, 6] },
    { id: "lagoonhouse", island: 1, name: "The Lagoon House", at: [246, -112], r: 22, story: "A table laid for one, a lamp, a hammock with the lagoon under it. The tide goes on without him.",
        pieces: [{ model: "bungalow_stilt_a", at: [246, -119], hdg: 180, y: 0.15 }, { model: "boardwalk", at: [246, -112.8], hdg: 180, y: 0.15 }, { model: "boardwalk", at: [246, -106.7], hdg: 180, y: 0.15 }, { model: "boardwalk_ramp", at: [246, -101.2], hdg: 180, y: 0.15 }, { model: "driftwood_b", at: [254, -92], hdg: 70 }, { model: "coconuts", at: [239, -93], hdg: 0 }],
        path: { w: 0.8, line: [[246, -99.5], [245, -95], [241.5, -91], [237, -87.5]] } },
    { id: "greenhouse", island: 1, name: "The Green House", at: [125, 86], r: 13, story: "He pinned butterflies and drew what he saw under the glass. The forest has begun on the walls.",
        pieces: [{ model: "bungalow_forest_a", at: [125, 86], hdg: 200 }, { model: "crate_wood", at: [129.4, 87.4], hdg: 12 }],
        path: { w: 0.8, line: [[123.4, 90.5], [122.4, 94], [119.6, 97.4], [118.6, 101.5]] }, grow: [125, 86, 4.6, 9.5, 16] },
    { id: "windpump", island: 1, name: "The Wind Pump", at: [100, 230], r: 7, story: "It watered a garden that is only grass now. The wheel has rusted where the last wind left it.", pieces: [{ model: "wind_pump", at: [100, 230], hdg: 250 }, { model: "oil_drum_rusty", at: [103, 232], hdg: 0 }], grow: [100, 230, 3.5, 7, 5] },
    { id: "shellhouse", island: 100, name: "The Shell House", at: [150, 168], r: 20, story: "Half the roof went in one night. The chair fell and nobody has set it up again.",
        pieces: [{ model: "bungalow_beach_b", at: [150, 165], hdg: 184 }, { model: "driftwood_a", at: [161, 184], hdg: 120 }, { model: "coconuts", at: [142, 173], hdg: 60 }, { model: "shells_scatter", at: [155, 188], hdg: 0 }],
        path: { w: 0.9, line: [[150.8, 170], [151, 174], [153.4, 179], [156, 184.5]] }, grow: [150, 164, 5.4, 10, 10] },
    { id: "castaway", island: 101, name: "The Castaway's Camp", at: [-162, 31], r: 11, story: "A roof of leaves, a ring of stones, a pack with nothing left in it. Somebody was fetched from here, or walked away.",
        pieces: [{ model: "lean_to", at: [-160, 31], hdg: 270 }, { model: "hammock_posts", at: [-161, 25.6], hdg: 235 }, { model: "campfire_ring", at: [-163.6, 31.4], hdg: 0 }, { model: "backpack", at: [-160.2, 33.4], hdg: 300 }, { model: "driftwood_a", at: [-164.4, 34], hdg: 20 }, { model: "coconuts", at: [-165.6, 29], hdg: 80 }], grow: [-158, 30, 4.5, 8, 5] },
    { id: "landing", island: "blank", name: "The Landing", at: [3880, -757], r: 14, story: "Whoever came first came up the river, and built where the water would warn them.",
        pieces: [{ model: "bungalow_stilt_b", at: [3880, -760], hdg: 180, wy: 0.15 }, { model: "boardwalk_ramp", at: [3880, -754.4], hdg: 180, y: 4.04 }, { model: "driftwood_b", at: [3885, -750], hdg: 60 }],
        path: { w: 0.8, line: [[3880, -751.6], [3879, -747], [3875.5, -742], [3871, -738]] } },
    { id: "crawler", island: "blank", name: "The Survey Crawler", at: [2440, -40], r: 9, story: "Its tracks end here. The hatch is open and the seat is dry.", pieces: [{ model: "survey_crawler", at: [2440, -40], hdg: 140, dy: -0.2 }, { model: "crate_wood", at: [2436.6, -37.8], hdg: 25 }, { model: "oil_drum_rusty", at: [2437.4, -39.6], hdg: 0 }] },
    { id: "secondhouse", island: "blank", name: "The Second House", at: [2800, 460], r: 13, story: "The page in the typewriter was never taken out.",
        pieces: [{ model: "bungalow_forest_b", at: [2800, 460], hdg: 200 }, { model: "crate_wood", at: [2803.6, 462.6], hdg: 40 }], tree: { model: "tree_broadleaf", piece: 0, at: [1.7, 0.75], s: 0.5 } },
];

// The shores' small life. where: the ground's height over the sea it keeps to [low, high] m, inside r of at; n: how many.
//   crabs: each has its hole, feeds within `roam` m of it and runs to it sideways when somebody comes within `shy` m
//   waders: flocks that run along the water's edge, run from somebody within `shy` m and fly up from
//     `rise` m, or once they have been followed for `tire` s (an aircraft: from `loud` m)
//   turtles: slow, up and down the beach; fish and rays: rings in the shallows, `deep` [least, most] m of water under them
//   butterflies by day; fireflies from dusk
export const SHORE = [
    { id: "keepers.crabs", kind: "crab", island: 0, model: "crab_sand", at: [78, -446], r: 15, where: [0.35, 1.9], n: 14 },
    { id: "netpoint.crabs", kind: "crab", island: 0, model: "crab_sand", at: [-95, 404], r: 20, where: [0.3, 2.2], n: 12 },
    { id: "netpoint.waders", kind: "wader", island: 0, at: [-70, 412], r: 42, where: [0.12, 0.9], n: 9 },
    { id: "keepers.fish", kind: "fish", island: 0, at: [104, -417], r: 16, deep: [0.8, 2.8], n: 18 },
    { id: "keepers.ray", kind: "ray", island: 0, at: [106, -416], r: 9, deep: [1.2, 2.8], n: 2 },
    { id: "keepers.fireflies", kind: "firefly", island: 0, at: [61, -449], r: 13, n: 22 },
    { id: "cove.crabs", kind: "crab", island: 1, model: "crab_red", at: [246, -95], r: 20, where: [0.3, 2.3], n: 12 },
    { id: "cove.waders", kind: "wader", island: 1, at: [262, -98], r: 34, where: [0.1, 0.9], n: 7 },
    { id: "cove.ray", kind: "ray", island: 1, at: [262, -126], r: 9, deep: [0.8, 2.2], n: 3 },
    { id: "cove.fish", kind: "fish", island: 1, at: [246, -121], r: 12, deep: [0.5, 1.6], n: 20 },
    { id: "greenhouse.butterflies", kind: "butterfly", island: 1, at: [125, 88], r: 12, n: 9 },
    { id: "greenhouse.fireflies", kind: "firefly", island: 1, at: [125, 87], r: 13, n: 24 },
    { id: "shell.turtles", kind: "turtle", island: 100, at: [165, 190], r: 20, where: [0.8, 1.9], n: 4 },
    // (Stillwater's eastern bank, where the tracks go up: src/data/reeflife.js)
    { id: "stillwater.turtles", kind: "turtle", island: "stillwater", at: [2990, -250], r: 40, where: [0.5, 2], n: 5 },
    { id: "shell.crabs", kind: "crab", island: 100, model: "crab_sand", at: [146, 184], r: 15, where: [0.4, 2.2], n: 9 },
    { id: "castaway.waders", kind: "wader", island: 101, at: [-183, 30], r: 40, where: [0.12, 1.0], n: 10 },
    { id: "castaway.crabs", kind: "crab", island: 101, model: "crab_red", at: [-178, 24], r: 14, where: [0.4, 2.2], n: 9 },
];
export const LIFE = {
    crab: { roam: 2.4, shy: 5, bold: 7, walk: 0.35, run: 2.4, hide: [5, 11], size: [0.85, 1.25] },
    wader: { shy: 13, rise: 6, tire: 2.5, loud: 70, walk: 0.55, run: 1.9, fly: 9, up: 5, size: [0.95, 1.15] },
    turtle: { walk: 0.06, reach: 3.5, size: [0.9, 1.15] }, fish: { speed: 0.7, ring: [1.2, 4], size: [1, 2.1] }, ray: { speed: 0.55, ring: [3, 6.5], size: [0.75, 1.1] },
    butterfly: { size: [0.9, 1.2] }, firefly: { size: 0.022 },
};

// How far things are drawn (m), and the most there may be: at a place, at each level of detail (triangles, and draws), and of
// small life. near: the finer animals, and how many at once. A headset draws the same: tests hold these figures.
export const DRAW = {
    lod: [40, 180], far: { high: 1500, balanced: 1000 }, path: 90,
    near: 8, most: { crab: 4, hole: 2, wader: 4, turtle: 2, ray: 2 }, life: { crab: 60, wader: 160, turtle: 120, fish: 60, ray: 90, butterfly: 45, firefly: 70 },
};
export const BUDGET = { place: [7600, 1700, 700], life: 14000, view: 24000, viewDraws: 20 };
