// ---------- content: weather profiles and forecasts ----------
// Plain data, no logic: world/weather.js picks a profile for each flight and applies it.
//   vis: haze density (visKm() turns it into km); base: the cumulus' base, the condensation level (m); spread: how far
//   their bases differ (m; a fifth of it: the bases are nearly level, as real cumulus' are); cover: how widely each
//   cumulus spreads (1 as built; more is a more broken sky, less a fairer one); tops: how tall they grow (1 as built);
//   grey: how grey the sky turns; sun: the sun's strength; gust: gustiness; nCells: rain showers along the way;
//   therm: rising air under cumulus; turb: haze in the air (scales the atmosphere's Mie scattering: a whiter sky and a
//   bigger glow round the sun); cirrus: how much high cirrus streaks the sky (0 to 1); deck: cover of the stratus
//   layer (0 none, 1 overcast); deckH: its height (m); tall: the share of the small cumulus that grow tall (more over
//   land); towers: about how many great towers stand in the sky round one, 10 to 16 km off
export const VERSION = 6;
// Over high ground the cumulus rise with it: a cloud's base is at least `overGround` metres above the highest ground
// under it (the condensation level is a height above the ground the air rose from, not above the sea), eased up or
// down at `ease` (a share a second) as it drifts over hills
export const CUMULUS = { overGround: 450, ease: 0.25 };

export const WEATHER = {
    calm: { name: "calm", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 0, turb: 1, cirrus: 0.35, cover: 0.95, tops: 1, tall: 0.1, towers: 1.5, deck: 0, deckH: 1800 },   // fair without thermals: the flight tests fly in this
    fair: { name: "fair", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 1, turb: 1, cirrus: 0.5, cover: 1.05, tops: 1.1, tall: 0.18, towers: 2, deck: 0, deckH: 1800 },
    hazy: { name: "hazy", vis: 0.00016, base: 600, spread: 350, grey: 0.12, sun: 0.85, gust: 0.8, nCells: 0, therm: 0.7, turb: 2.6, cirrus: 0.8, cover: 0.9, tops: 0.9, tall: 0.12, towers: 1, deck: 0, deckH: 1800 },
    scattered: { name: "scattered showers", vis: 0.00013, base: 480, spread: 300, grey: 0.28, sun: 0.72, gust: 1, nCells: 2, therm: 1.2, turb: 1.8, cirrus: 0.6, cover: 1.15, tops: 1.35, tall: 0.45, towers: 4, deck: 0.35, deckH: 1500 },
    showers: { name: "showers", vis: 0.00019, base: 380, spread: 220, grey: 0.5, sun: 0.55, gust: 1.25, nCells: 4, therm: 1.4, turb: 2.2, cirrus: 0, cover: 1.3, tops: 1.6, tall: 0.7, towers: 5, deck: 0.75, deckH: 1200 },
};
// The forecast for a flight: a roll below a bound picks that weather (in order). Flights to the easy islands and to
// the first `gentleBelow` islands get the gentle table, the rest the open one. Flights from the islands numbered below
// `calmBelow` (Home Key) or from or to an easy island fly in still air: no wind to push the plane about while you learn.
export const FORECAST = {
    gentleBelow: 2,
    calmBelow: 1,
    gentle: [["fair", 0.75], ["hazy", 1]],
    open: [["fair", 0.42], ["hazy", 0.62], ["scattered", 0.86], ["showers", 1]],
};

// The atmosphere (render/atmosphere.js): Hillaire's (2020) Earth. Scattering and absorption in 1e-6 per metre (RGB),
// scale heights and radii in metres. ms: the multiple scattering's share; ground: the albedo beyond the horizon (sea).
// The sky's look: exposure is set for each sun height so the sky's mean shows at `key` (a display value, 0 to 1), no
// brighter than `maxExposure` allows (so twilight and night still darken); night: the moonlit sky's own colours.
export const ATMOSPHERE = {
    Rg: 6360000, Rt: 6460000,
    rayleigh: [5.802, 13.558, 33.1], rayleighH: 8000,
    mie: 3.996, mieAbs: 4.4, mieH: 1200, mieG: 0.8,
    ozone: [0.65, 1.881, 0.085], ozoneC: 25000, ozoneW: 15000,
    ms: 1.0, ground: 0.08,
    key: 0.3, maxExposure: 25, twilight: 2, saturation: 1.2,
    night: { zenith: "#03071a", horizon: "#0c1630" },
};
