// ---------- the heavy workers, all together ----------
// The islands' workers (world/epicland.js) and the terrain's (world/stream.js) between them took every core of a six-core
// machine for the first half minute of a flight, and the same frame then took twice as long. So in flight only a few of
// their jobs are open at once, however many workers there are; under the loading cover and while the aircraft stands,
// all of them work. (ui/loading.js says which it is; this module takes nothing from others.)
//   flying  taking off or in the air, no cover
//   ground  a flight that has not left the ground, the cover's time included
//   off     for the tests and screenshots, which wait for everything
export const LOAD = { flying: false, ground: false, off: false, busy: [] };
const THREADS = (typeof navigator !== "undefined" && navigator.hardwareConcurrency) || 4;
// (half the threads are taken for the cores: one of those for the game, one for the browser's drawing, one spare)
export const FLIGHT_JOBS = Math.max(1, Math.floor(THREADS / 2) - 3);
// whether another may be started now
export const room = () => !LOAD.flying || LOAD.off || LOAD.busy.reduce((n, f) => n + f(), 0) < FLIGHT_JOBS;
export const grounded = () => LOAD.ground && !LOAD.off;
