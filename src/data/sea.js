// ---------- content: the sea's waves ----------
// Plain data, no logic: world/waves.js turns it into the sea state of a flight (a sum of trochoidal waves), which the
// drawing (render/sea.js), the flight model (flight/physics.js) and the sound all read. src/data/validate.js checks it.
// Bump VERSION when a number changes in a way a test, a save or the VR build's port should notice.
export const VERSION = 2;

export const SEA = {
    g: 9.81,
    // every wave's phase at the origin at time 0 comes from this (integer hashing: the same sea everywhere)
    seed: 20261,
    // The wind sea, fetch-limited: its significant height (m) is hs[0] · U · √(fetch / g), no more than the fully
    // grown hs[1] · U²; its peak period (s) is tp · (U · fetch)^⅓ / g^⅔; U the wind (m/s), at least `breath` (a calm
    // day still ripples), times `gust` for each unit of the weather's gustiness over 0.7. fetch (m) by weather: open
    // water upwind, longer when a front has been blowing over it.
    wind: {
        hs: [0.0016, 0.0246], tp: 0.2857,
        breath: 1.4, gust: 0.35,
        fetch: { calm: 9000, fair: 16000, hazy: 14000, scattered: 26000, showers: 42000 },
        // the spectrum's waves: len × the peak wavelength, off radians from downwind, amp its share of the height
        // (the shares are normalised), chop how far it throws its crests forward (1: a trochoid)
        waves: [
            { len: 1.9, off: 0.12, amp: 0.3, chop: 1 },
            { len: 1.45, off: -0.27, amp: 0.45, chop: 1.1 },
            { len: 1.15, off: 0.31, amp: 0.55, chop: 1.2 },
            { len: 1, off: -0.06, amp: 0.6, chop: 1.3 },
            { len: 0.8, off: -0.46, amp: 0.48, chop: 1.4 },
            { len: 0.62, off: 0.52, amp: 0.38, chop: 1.5 },
            { len: 0.45, off: 0.21, amp: 0.27, chop: 1.5 },
            { len: 0.31, off: -0.63, amp: 0.2, chop: 1.5 },
        ],
    },
    // The swell: long, low waves from weather somewhere else. By weather: h its significant height (m), len its
    // wavelength (m), off the direction it comes from, radians round from the wind's, fan how widely its waves are
    // spread about that (× their own off: the wider, the more they cross, so the crests come in sets, begin and end).
    swell: {
        by: {
            calm: { h: 0.14, len: 62, off: 1.1, fan: 1 }, fair: { h: 0.95, len: 68, off: 1.1, fan: 2.2 }, hazy: { h: 0.6, len: 64, off: 0.9, fan: 2.2 },
            scattered: { h: 1.35, len: 110, off: 0.7, fan: 1.6 }, showers: { h: 1.75, len: 115, off: 0.5, fan: 2.2 },
        },
        waves: [
            { len: 1.24, off: -0.1, amp: 0.5, chop: 1 },
            { len: 1, off: 0.05, amp: 0.65, chop: 1 },
            { len: 0.81, off: 0.2, amp: 0.45, chop: 1 },
            { len: 0.64, off: -0.19, amp: 0.3, chop: 1 },
        ],
    },
    // The small waves, drawn only (render/ripples.js): pictures of size² that repeat `per` times in 4,096 m, each the sum of
    // n waves len[0] to len[1] m long, spread evenly to fan radians either side of the wind (the sea is
    // nearly as steep across the wind as along it: a narrow fan lines the crests up into streaks), with its share of the surface's steepness:
    // the mean square of its slope is steep[0] + steep[1] × the wind (m/s), as measured at sea from the sun's glitter.
    small: {
        size: 512, steep: [0.004, 0.0046],
        tiles: [
            { per: 15, n: 56, len: [6, 55], fan: 1.25, share: 0.2 },
            { per: 113, n: 56, len: [0.7, 6], fan: 1.5, share: 0.42 },
            { per: 719, n: 56, len: [0.07, 0.7], fan: 1.57, share: 0.38 },
        ],
    },
    // the most all the waves together may pinch the surface (the sum of chop · amplitude · wavenumber): past 1 the
    // crests would loop over themselves, so every chop is scaled back to keep within it
    steep: 0.82,
    // Shores. Waves feel the bottom from `feel` m of depth: they grow by `gain` as they shoal, and break and die away
    // from the breaking depth, `brk` × the sea's significant height (at least brkMin m) to nothing at the waterline.
    // lee: behind land the wind sea is calmer. Looking upwind over `taps` metres, land (ground from h[0] to h[1] m,
    // none to all) within `reach` shelters the water, most when nearest, down to `min` of the open sea's height;
    // the swell likewise, looking where it comes from, down to swellMin.
    shore: {
        feel: 6, gain: 0.35, brk: 1.3, brkMin: 0.35,
        lee: { taps: [60, 150, 300, 600, 1000], reach: 1400, h: [-1, 2], min: 0.16, swellMin: 0.12 },
    },
    // The breakers: over the last metres of depth the waves turn to run in square to the beach, whatever their heading
    // at sea. Their phase is depth · k + time · rate (+ a slow wobble along the shore, two sines of wob[0] m amplitude
    // in phase at wavenumbers wob[1..4]), so a crest follows the depth contours in to the sand; height base + k × the
    // significant height (at most max), on the shore's exposed side (in the lee, `lee` of it); from depth `out` in to
    // `peak` they rise, and run up the sand to `up` m above the still waterline before draining back.
    surf: { k: 0.45, rate: 0.13, wob: [0.35, 0.021, 0.013, -0.017, 0.031], base: 0.14, hs: 0.55, max: 0.6, lee: 0.3, out: 4.5, peak: 1.5, up: 0.5, in: 0.3 },
    // Whitecaps: none below wind[0] m/s, everywhere by wind[1]; streaks of foam lie along the wind from streak m/s.
    foam: { wind: [4.5, 13], streak: 7 },
};

// The floats (the Floats upgrade, data/upgrades.js): two amphibious floats under the aircraft, each sampled at
// `along` (z, m; − is forward) on either side at ±x, their keels at y (body axes, as the wheels'), `depth` m deep.
// rise: how far each station's keel stands above that (the bow curves up; behind the step the afterbody rises, which
// is what lets the aircraft rotate on the water).
// Together, fully under, they displace `reserve` × the weight of `mass` kg. drop: how far the wheels come down with
// them (they stand out below the keels), so the keels clear the runway.
//   damp: the water's resistance to a point moving through it, square to the surface (N s/m per point, fully under)
//   drag: along the float at speed v, per point, drag[0] · v² · (how deep, 0..1) + drag[1] · v² (skin, while wet)
//         + drag[2] · v · (how deep): the last is what stops a float that has settled off the step
//   lift: planing: lift · v² per point while wet (wholly from `skim` m under), × its station's share `step` (the
//         forebody planes, the afterbody behind the step doesn't, so the aircraft can rotate about the step), no more
//         than `plane` × the point's full buoyancy; the faster the floats run, the higher they ride. heave: how
//         strongly a point's own sinking or rising adds to or takes from that lift (it damps the skipping)
//   side: sideways, per point: side · v (the keels track straight, and weathercock)
//   slam: the sink rate (m/s, against the water's own motion) a float may meet the water at, × the gear's rating;
//         face: the share of what a wave's sloping face adds to that at speed
//   dig: a bow point this deep (m, beyond the float's own depth) while moving faster than digV m/s noses the aircraft over
//   spray: the speeds (m/s) between which the bow wave and spray rise
export const FLOATS = {
    x: 1.25, y: -1.75, depth: 0.7, along: [-3.3, -1.6, 0.2, 2.2], rise: [0.14, 0, 0, 0.3], drop: 0.55,
    mass: 1500, reserve: 1.9,
    damp: 2600, drag: [6, 0.12, 12], lift: 9, step: [0.6, 1.1, 1.5, 0], skim: 0.25, heave: 8, plane: 0.85, side: 900,
    slam: 1.6, face: 0.3, dig: 0.55, digV: 11,
    spray: [3, 16],
};

// A wing tip that brushes the water in flight (a low turn): not over `deep` m under, at `v` m/s or faster, for at most
// `hold` s in all (a second clear of the water starts the count again), it throws spray, drags (drag · v², N, at that
// depth, less when shallower; the share `tug` of it turns the plane to that wing) and skims (lift · v², up), and the flight
// goes on, some speed the poorer. Deeper, slower or longer is a crash.
export const TIP = { deep: 0.5, v: 18, hold: 0.6, drag: 12, tug: 0.1, lift: 1.2 };
