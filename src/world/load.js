// ---------- what the islands' workers hold back ----------
// Another island's maps are not worked out while a flight stands on the ground (world/epicland.js): they wait until the
// aircraft is up. (ui/loading.js says where the flight is; this module takes nothing from others.)
//   ground  a flight that has not left the ground, the cover's time included
//   off     for the tests and screenshots, which wait for everything
export const LOAD = { ground: false, off: false };
export const grounded = () => LOAD.ground && !LOAD.off;
