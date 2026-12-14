// ---------- content: control profiles ----------
// Plain data, no logic: how much the game helps the pilot (master plan §7.4). ui/input.js reads the helping hands
// on the controls, flight/physics.js the handling, tick.js the engine model and the systems that run.
//   coordRudder: rudder added to a roll input in the air (0 = the pilot coordinates turns with the rudder)
//   groundSteer: rudder and nosewheel added to a roll input on the ground
//   turnCoord: rudder added per radian of sideslip in the air, to fly turns balanced by itself (a yaw damper); it
//              fades out in the last 15 m above the ground, where de-crabbing takes over
//   decrab: in the last few metres before touchdown the rudder turns the nose onto the track over the ground
//   autoTrim: a pitch input held for a while becomes the hands-off attitude, and the trim winds back to neutral on
//             the ground; without it the trim stays where the pilot leaves it
//   pFactor: how much of the propeller's swing and torque at high power and low speed reaches the airframe (0..1)
//   wingDrop: how hard a stalled wing drops (0..1)
//   stallBreak: how fast the lift falls away past the stall angle, per radian (3.5 = the real wing)
//   engine: the engine model tick.js runs ("simple": throttle and spool; "managed": the engine-management model the
//           systems step adds, simple until then)
//   systems: aircraft systems (flight/systems.js) that run in this profile
export const VERSION = 2;

export const DEFAULT_PROFILE = "arcade";
export const ENGINES = ["simple", "managed"];

export const PROFILES = {
    arcade: {
        name: "Arcade", short: "Assisted",
        desc: "The game helps: turns coordinate themselves, the trim follows your stick, the nose straightens itself in a crosswind just before touchdown, the engine's left pull is tamed, and stalls are gentle.",
        coordRudder: 0.55, groundSteer: 0.8, turnCoord: 8, decrab: true, autoTrim: true, pFactor: 0.15, wingDrop: 0.35, stallBreak: 2.2, engine: "simple", systems: [],
    },
    pilot: {
        name: "Pilot", short: "Manual",
        desc: "You fly it: rudder for balanced turns and for the engine's pull at full power, your own trim, and the crosswind is yours to fly: crab on the approach, straighten with the rudder before touchdown. Stalls bite.",
        coordRudder: 0, groundSteer: 0, turnCoord: 0, decrab: false, autoTrim: false, pFactor: 1, wingDrop: 1, stallBreak: 3.5, engine: "simple", systems: [],
    },
    simulation: {
        name: "Simulation", short: "Pilot plus systems",
        desc: "Pilot, plus the aircraft's systems to manage as they arrive: engine management first, then failures. For now it flies as Pilot.",
        coordRudder: 0, groundSteer: 0, turnCoord: 0, decrab: false, autoTrim: false, pFactor: 1, wingDrop: 1, stallBreak: 3.5, engine: "managed", systems: ["engine"],
    },
};
