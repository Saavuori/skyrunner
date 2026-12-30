// The numbers of the director of meetings (src/life/encounters.js). Plain data, no logic.
export const VERSION = 1;
export const ENCOUNTERS = {
    // how often (s, between meetings) under `low` m over the ground and under `high` m; none above that
    every: { low: [15, 26], mid: [35, 60] }, low: 250, high: 600,
    first: [4, 8],                    // the first after this long in the air
    ahead: [8, 19],                    // s along the pilot's way
    // a group is looked at from so many times its height above the ground, and so far off the nose (degrees): it comes into the
    // picture at half its width and leaves at the lower corner. That sets how far from the way it is set down (within `side` m)
    reach: [1.8, 2.5], angle: [18, 35], side: [20, 140], most_side: 2.2,   // (never further than so many times the height)
    lone: 90,                          // m: one by itself is set no further from the way
    crowds: 150, crowd: 40,            // over `crowds` m up only groups of `crowd` and more, or nothing
    overdue: 8, wide: 250,             // s past due with no place on the way: any open one within `wide` m, and they run into view
    looks: 2,                          // places looked at closely in one step (the rays are what costs)
    tall: ["giraffe", "elephant"],     // set where no hillside stands behind them: against the sky or water
    startle: 330,                      // m from the aircraft they break into a run, along its way
    under: 200,                        // the animals are at most this far below the aircraft
    hidden: 600,                       // nothing is set down nearer than this unless it cannot be seen there
    behind: 900,                       // a group this far behind and out of view goes back
    room: 32,                          // m round a place that must be open
    open: 0.6,                         // that share of it
    grid: 70,                          // m between the places looked at
    great: 300,                        // s between two of the great ones, at least
    most: { high: 260, balanced: 110 },  // animals set down at any one time
    // the sizes a meeting can have (how many, and how likely)
    sizes: { one: [1, 1, 0.5], few: [3, 7, 1], troop: [14, 26, 4], crowd: [32, 60, 4], great: [100, 130, 1] },
    // (places: "open" ground, the "ford" of a shallow river, "water" for those that wallow)
    // island: kind: the groups that wait out of sight (their room, two of a kind so that one can leave while one comes),
    // the sizes it comes in, what it may be doing, the kind of place
    isles: {
        // (no herds here: Stillwater's meetings are the sea's, world/lagoonshows.js; over these woods the birds go up from the
        // crowns, world/birdflocks.js)
        stillwater: {}, lanternwell: {}, blank: {},
        veilcrown: {
            stag: { pool: [60, 60, 130], sizes: ["one", "few", "troop", "crowd", "great"], doing: ["graze", "walk", "run", "clump", "line"], place: ["open", "ford", "narrow"] },
            buffalo: { pool: [30, 30], sizes: ["one", "few", "troop", "crowd"], doing: ["graze", "walk", "crescent", "dust"], place: ["open", "ford"] },
        },
        highshade: {
            zebra: { pool: [60, 60, 130], sizes: ["few", "troop", "crowd", "great"], doing: ["graze", "walk", "run", "crescent", "line"], place: ["open"] },
            giraffe: { pool: [7, 7], sizes: ["one", "few"], doing: ["graze", "walk", "front", "line"], place: ["open"] },
            elephant: { pool: [14, 14], sizes: ["one", "few", "troop"], doing: ["graze", "walk", "front"], place: ["open"] },
            hippo: { pool: [40, 6], sizes: ["few", "troop", "crowd"], doing: ["graze"], place: ["water"] },
        },
    },
};
