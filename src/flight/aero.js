import { SP } from "../progress.js";

// ---------- the airframe's drag and the propeller ----------
// Shared by the flight model (flight/physics.js) and the estimates the island screen gives (world/jobs.js), so the
// take-off run it promises is the one the physics flies. The numbers are the aircraft's (src/data/aircraft.js,
// through spec() in progress.js).

// the drag coefficient of the clean airframe at lift coefficient cl: the drag that doesn't depend on lift, plus the
// drag of making lift, which grows with its square. ge: the share of that induced drag left in ground effect
// (1 clear of the ground, less within about a wingspan of it). Flaps, spoilers and the stall add their own.
export const cdAirframe = (cl, ge = 1) => SP.cd0 + SP.k * cl * cl * ge;

// the propeller's push along the nose (N) at power pw (0..1, the engine's rpm), forward airspeed u (m/s) and dynamic
// pressure qd (Pa); hot: the share of the power a hot engine still makes. A fixed-pitch propeller pushes less the
// faster it flies, until at propV it stops pushing at all. With the power off it windmills: the engine no longer
// drives it, and the spinning disc drags like a plate of area SP.prop. That is what slows the plane when the
// throttle closes; it fades quickly as power comes back.
export function propForce(pw, u, qd, hot = 1) {
    const off = 1 - pw;
    return pw * hot * SP.thrust * Math.max(0, 1 - Math.max(u, 0) / SP.propV) - off * off * SP.prop * qd;
}
