// ---------- content: weather profiles and forecasts ----------
// Plain data, no logic: world/weather.js picks a profile for each flight and applies it.
//   vis: haze density (visKm() turns it into km); base, spread: cloud base and the spread of cloud heights (m);
//   grey: how grey the sky turns; sun: the sun's strength; gust: gustiness; nCells: rain showers along the way;
//   therm: rising air under cumulus
export const VERSION = 2;

export const WEATHER = {
    calm: { name: "calm", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 0 },   // fair without thermals: the flight tests fly in this
    fair: { name: "fair", vis: 0.0001, base: 650, spread: 450, grey: 0, sun: 1, gust: 0.7, nCells: 0, therm: 1 },
    hazy: { name: "hazy", vis: 0.00016, base: 600, spread: 350, grey: 0.12, sun: 0.85, gust: 0.8, nCells: 0, therm: 0.7 },
    scattered: { name: "scattered showers", vis: 0.00013, base: 480, spread: 300, grey: 0.28, sun: 0.72, gust: 1, nCells: 2, therm: 1.2 },
    showers: { name: "showers", vis: 0.00019, base: 380, spread: 220, grey: 0.5, sun: 0.55, gust: 1.25, nCells: 4, therm: 1.4 },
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
