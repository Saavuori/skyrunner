// ---------- content: the flying boat's hull ----------
// Plain data, no logic: flight/hull.js floats, planes, steers and wheels an aircraft from these numbers, plane/ and
// main.js place the spray by them, and src/data/validate.js checks them. An aircraft names its hull in aircraft.js
// (hull: "tide"). Bump VERSION when a number changes in a way a test or the VR build's port should notice.
// Lengths are metres in the aircraft's own frame: x right, y up from the centre of gravity, z aft.
export const VERSION = 2;

// How a hull lying in the water is drawn there (render/waterline.js), lengths in metres. Looks only: nothing floats by it.
export const WATERLINE = {
    // the baked distance from the hull and its sponsons to the water round them (art/scripts/tide_waterline.py): size: what it
    // covers across and along, its middle the hull's origin; far: how far out full white means, and in black; y: the depths it was cut at
    map: { id: "aircraft.tide.waterline", size: [4.8, 8], far: 0.64, y: [-0.88, -0.72, -0.55] },
    foam: { w: 0.07, min: 0.03, max: 0.12, k: 0.8, gaps: [0.36, 0.52], even: 0.6, speed: 0.05, most: 0.23, close: 0.14 }, // wider by `speed` a m/s, at most by `most`; gaps: the noise between them is where it breaks, closing by `close` at 5 m/s; even: its strength from afar
    patch: { r: 0.6, k: 0.45, contact: 0.3 },   // the darker water: how far out, how dark, and where the picture has contact shading too
    under: [-0.9, -0.99],   // with the water this far down the hull both fade, and are gone by the keel (a lifted bow)
    wet: { min: 0.05, max: 0.08, soft: 0.015, color: 0.55, rough: 0.7 },
};

export const HULLS = {
    // The Tide Runner (docs/AMPHIBIAN.md): a boat hull with a step under the centre of gravity, a stub wing (sponson)
    // on each side at the waterline, wheels that fold into the sponsons and the bow, and a rudder in the water.
    tide: {
        // how high the origin stands over the ground at rest on the wheels, and over still water at rest
        ride: 1.24, float: 0.6,
        // the wheels in the physics' order (right main, left main, nose), where each tyre meets the ground with its leg
        // at full reach (the main ones close behind the centre of gravity, so the nose comes up for the take-off), then
        // the bumper under the tail that takes a nose held too high; fold: how far up they are when folded away; time: seconds to fold or lower them;
        // cd: the drag of the lowered wheels (added to the lift-free drag coefficient)
        gear: { at: [[0.98, -1.3, 0.16], [-0.98, -1.3, 0.16], [0, -1.3, -1.95], [0, -0.78, 3.9]], fold: 0.62, time: 1.6, cd: 0.012 },
        // The wheels look after themselves: down for land, up for water. They look where the aircraft will touch, up to
        // `look` seconds ahead along its path, once lower than `below` m; and on the water, `reach` m ahead of the bow
        // for ground shallower than `shoal` m (a beach to climb), when slower than `slow` m/s.
        auto: { below: 90, look: 14, reach: 9, shoal: 1.1, slow: 9 },
        // The bottom: stations from the bow aft, each a point on the left and right at ±x. y the bottom there, depth how
        // deep it is, buoy the most it lifts (N) by floating, plate its planing area (m²), tilt how much its bottom
        // slopes up towards the bow (radians): the bow is a ramp, the forebody nearly flat, the afterbody rises aft.
        // aft: behind the step, where the water breaks away at speed and stops holding the hull down.
        points: [
            { x: 0.2, y: -0.6, z: -2.55, depth: 0.55, buoy: 1500, plate: 0.16, tilt: 0.34, bow: true },
            { x: 0.32, y: -0.86, z: -1.7, depth: 0.75, buoy: 2100, plate: 0.2, tilt: 0.13 },
            { x: 0.36, y: -0.94, z: -0.8, depth: 0.8, buoy: 2300, plate: 0.22, tilt: 0.06 },
            { x: 0.36, y: -0.95, z: 0.12, depth: 0.8, buoy: 2300, plate: 0.26, tilt: 0.05 },
            { x: 0.28, y: -0.8, z: 1.15, depth: 0.65, buoy: 1900, plate: 0.1, tilt: 0, aft: true },
            { x: 0.14, y: -0.6, z: 2.25, depth: 0.45, buoy: 900, plate: 0.06, tilt: 0, aft: true },
            // the sponsons: they ride at the waterline and hold the hull level
            { x: 1.02, y: -0.72, z: -0.45, depth: 0.28, buoy: 1100, plate: 0.07, tilt: 0.12, sponson: true },
            { x: 1.02, y: -0.72, z: 0.55, depth: 0.28, buoy: 1300, plate: 0.09, tilt: 0.05, sponson: true },
            // the wing tips: turned up, so one that brushes the water skims off it
            { x: 5.2, y: 0.8, z: 0.3, depth: 0.3, buoy: 1500, plate: 0.12, tilt: 0.3, tip: true },
        ],
        skim: 0.12,       // m under the surface at which a plate is wetted all over
        rho: 1025,        // the water's density (kg/m³)
        most: 2000,       // the most lift one planing plate gives (N): what a hard wave can throw at it
        bowMost: 7000,    // the same for the plates at the bow: they hold the nose up when it goes under
        // a wave face met at speed must not throw the boat into the air. The water a plate rises out of pushes back less (by
        // the share, all of it past v m/s); a wet hull is held as it rises faster than `from` m/s (N s/m a point); and the
        // water it drags along resists its pitching (N m per (rad/s)², with six points wet)
        rise: { share: 0.9, v: 0.4, from: 2.2, hold: 8000, pitch: 60000 },
        damp: 1500,       // the water's resistance to a point moving through it, square to the surface (N s/m)
        vent: [4.5, 9, 0.85], // the afterbody lets go of the water between these speeds (m/s), by this share
        // Drag. Below planing the hull climbs its own bow wave: `hump` × the weight it floats, worst at humpV m/s; past it
        // the hull is carried by its speed and the hump falls away. skin: per point, × speed² while wet; slow: × speed.
        hump: 0.13, humpV: 5.8, skin: 0.3, slow: 9,
        side: 560,        // sideways, per point: the keel and chines track straight (N s/m)
        // the rudder in the water: down below the first speed, up above the second (m/s); force = area × speed²,
        // never less than at `least` m/s (the propeller's wash over it), at z
        rudder: { at: [0, -0.6, 2.35], slow: [6, 9], push: 46, least: 1.9 },
        slam: 1.75,       // how hard the water may be met, × the touchdown sink rate the gear is rated for
        face: 0.25,       // the share of a wave face's rise that adds to that at speed
        dig: 0.7, digV: 13, // the bow this deep (m, past its own depth) faster than this noses over
        tipDeep: 0.6,     // a wing tip this far under is a capsize
        slide: 0.3,       // friction of the keel on the ground, wheels up
        lean: 5,          // m/s: slower than this a wing tip or the tail may lean on the ground
        // the parts that must not hit anything (as flight/physics.js HARD): [what, x, y, z]
        hard: [["Tail strike", 0, -0.62, 3.9], ["Wingtip strike", 5.2, 0.8, 0.3], ["Wingtip strike", -5.2, 0.8, 0.3], ["Flipped over", 0, 1.4, 3.8], ["Flipped over", 0, 0.62, -0.7], ["Nosed in", 0, -0.2, -3.05]],
        // where the spray leaves the chines: [x, y] at the bow while it ploughs and by the step once it planes, between
        // these speeds (m/s)
        spray: { plough: [0.45, -0.55, -2.1], plane: [0.6, -0.8, -0.3], v: [1.2, 14] },
    },
};
