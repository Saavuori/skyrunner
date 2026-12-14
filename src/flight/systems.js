import { engineHeat, st } from "./physics.js";

// ---------- engine models and aircraft systems ----------
// The extension points for the Simulation profile (src/data/profiles.js). tick.js runs, in every fixed physics step
// in flight (dt = 1/240 s, whatever the frame rate, so a system's lags and timers come out the same everywhere):
//   ENGINES[profile.engine].tick(dt)   the engine: from the throttle to rpm (and the cylinder-head temperature)
//   systemsTick(dt, profile)           every system in SYSTEMS whose id the profile lists in `systems`
// Arcade and Pilot run the simple engine and no systems. Simulation asks for the "managed" engine and the "engine"
// system; the systems step fills them in (mixture, carburettor heat, magnetos, failures) by adding an entry to
// ENGINES and registering systems here, without touching the physics or the other profiles. Until then the managed
// engine is the simple one and no system is registered, so Simulation flies exactly as Pilot.
//
// A system: { id, reset() (at each spawn), tick(dt) (in flight), and optionally hud() returning a short status }.
// A system reads and writes the flight state `st`; anything it adds to st it also resets in reset().

// the simple engine: spools up slowly and down a bit faster; heat from flight/physics.js
function simpleTick(dt) {
    const rt = st.fuel > 0 && !st.engineOut ? st.thr : 0;
    st.rpm += (rt - st.rpm) * Math.min(1, dt / (rt > st.rpm ? 2.4 : 0.9));
    engineHeat(dt);
}
export const ENGINES = {
    simple: { name: "simple", tick: simpleTick },
    // engine management (mixture, carburettor heat) arrives with the systems step; simple until then
    managed: { name: "managed", tick: simpleTick },
};
export const SYSTEMS = [];
export function registerSystem(sys) {
    if (!sys || !sys.id || typeof sys.tick !== "function") throw new Error("a system needs an id and a tick(dt)");
    const i = SYSTEMS.findIndex(s => s.id === sys.id);
    if (i >= 0) SYSTEMS[i] = sys; else SYSTEMS.push(sys);
    return sys;
}
export function systemsTick(dt, profile) {
    if (!profile.systems || !profile.systems.length) return;
    for (const s of SYSTEMS) if (profile.systems.includes(s.id)) s.tick(dt);
}
export function systemsReset() { for (const s of SYSTEMS) if (s.reset) s.reset(); }
