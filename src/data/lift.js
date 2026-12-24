// ---------- content: the rising air a soaring aircraft feels ----------
// Plain data, no logic: flight/lift.js makes the air from it, checked by validate.js. Only an aircraft with `sail` of its own
// (data/aircraft.js) feels it; the others fly in the air they always had.
export const VERSION = 1;
export const LIFT = {
    // along slopes that face the wind: the wind's speed × the slope, over `reach` m of ground each way, met `ahead` m before
    // the slope itself; steep: the steepest slope that counts; high: the height above the ground (m) where half of it is left;
    // max: the most it gives (m/s); lee: the share that sinks behind the hill. The wind counts as at least `breeze` m/s, so a
    // still day has slopes to sail along too, towards `towards` (x east, z south; of length 1) when there is none at all
    slope: { reach: 70, ahead: 90, steep: 0.7, high: 170, max: 4, lee: 0.3, breeze: 6, towards: [0.8, 0.6] },
    // under the cumulus: up at `up` m/s in the middle, to nothing at `wide` × the cloud's half width (`least` m at the least);
    // from `low` m above the ground (nothing) to `full`; it ends from `under` m below the cloud's base to the base itself
    cloud: { up: 3.4, wide: 1.15, least: 190, low: 20, full: 120, under: 90 },
};
