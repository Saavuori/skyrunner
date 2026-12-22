// ---------- content: discovery, leads and flight tracks ----------
// Plain data, no logic: src/discovery.js applies these rules to the save, src/tracks.js records the flights, and the
// map (src/ui/atlas.js) draws what they reveal. docs/MASTER_PLAN_ADDENDUM.md section 22. Bump VERSION when a number
// changes how a save discovers places.
export const VERSION = 1;

// The four discovery states, in order. A place only ever moves up this list. The save stores the number.
export const STATES = ["unknown", "sighted", "charted", "visited"];

// How often (s of flight time, in the fixed physics steps) the flight looks for places to sight and chart, and records
// a track point: the same steps at any frame rate, so the same flight discovers the same places at the same moment.
export const CADENCE = 0.5;

// Sighting: a place is sighted once its coast is within range of the aircraft. The range is base m at sea level plus
// perM m for every metre of height (up to maxAlt), at most visShare of the weather's visibility, times nightShare at
// night, and scaled by the place's size (its radius / sizeRef, kept between sizeMin and sizeMax): a small islet has to
// be nearer than a big island. Checked over the main islands up to `ahead` beyond the farthest reached, their easy
// islands and their islets. The authored islands (src/data/epic.js) are seen perTop m further off for each metre of
// their top; a second strip on one from within sub m, above it.
export const SIGHT = { base: 3500, perM: 8, maxAlt: 600, visShare: 0.6, nightShare: 0.6, sizeRef: 500, sizeMin: 0.55, sizeMax: 1.25, ahead: 5, perTop: 6, sub: 1800 };

// Charting: a survey pass. Flying within `near` m of a place's coast, no higher than maxAlt m above the sea, for
// `hold` s in all (it needn't be one pass, but leaving resets it) charts it: its name, coastline, runway and approach.
export const CHART = { near: 800, maxAlt: 600, hold: 5 };

// Leads: landing on a strip brings rumours of up to perVisit unknown places nearby: the next island along the chain
// first, then the small practice islands beside this one and the next. A lead is drawn as an area of radius r m whose
// centre is up to offset × r from the place (its own fixed offset, from the place's ID), so it says where to look
// without giving the place away. Sighting range is always more than offset × r, so flying to the middle of the area
// finds it.
export const LEADS = { perVisit: 2, r: 1500, offset: 0.6 };

// Flight tracks: the piloted path of each flight, kept in the save. A point is added every `step` m flown, or after a
// turn of more than `turn` degrees once `turnMin` m have been flown since the last point. A track keeps at most
// `points` points (beyond that every other one is dropped and the spacing doubles), and the save at most `max` tracks
// (the oldest go first). A flight that never leaves the ground, or covers less than `minKm`, isn't kept.
export const TRACKS = { step: 250, turn: 20, turnMin: 80, points: 160, max: 24, minKm: 0.3 };
// What made each track: only piloted flights reveal anything; fast travel (Release 6) will be drawn apart.
export const TRACK_KINDS = ["piloted", "fasttravel"];
// How each flight ended
export const OUTCOMES = { landed: "landed", crashed: "crashed", abandoned: "flight abandoned" };

// The map's fog: flying reveals the sea within `reveal` m of the track, a visited or charted place clears `place` m
// round its coast, a sighted one `sighted` m.
export const FOG = { reveal: 3200, place: 2600, sighted: 1400 };
