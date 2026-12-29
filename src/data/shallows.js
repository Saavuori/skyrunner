// ---------- content: shallow water ----------
// Plain data, no logic. SHELF: the wading shelf off the home islands' beaches (world/shelf.js), where the drawn lagoon shows
// pale sand: the physics stands the wheels on it and render/sea.js draws it from the same numbers. WATER: what water does to a
// wheeled aircraft (flight/ditch.js). Bump VERSION when a number changes in a way a test or the VR build's port should notice.
export const VERSION = 3;

//   bearings   how many directions round an island its shoreline and shelf are measured in
//   end        the depth (m) at the shelf's outer end, more than any aeroplane can stand in
//   wide       the shelf's width (m), from least to most along the coast, changing over `vary` m: the beach's slope is end / width
//   beach      a shelf only off a beach: from the shore, the ground must take from[0] to from[1] m to stand `to` m high (less:
//              a cliff, no shelf; more: the whole width)
//   drop       past the outer end the bottom falls this much a metre
//   inside     the water (m) at the shore itself
//   far        how far (m) past an island's farthest shore its shelf is still looked at (under the sea floor by then)
//   least      the narrowest a shelf gets (m), as under a cliff: a step down, not a wall
//   tile, drawn, perFrame: the picture's grid (texels a side for a ring), how far off the shore it is drawn (m), and how
//              many stretches of shore are drawn into it a frame
//   warm       as the lagoons (data/graphics.js SEALOOK.lagoon.warm): the sine of the latitude where the sand begins to go and is gone
//   pale       the depths (m) between which the drawn sand turns from pale to turquoise
export const SHELF = { bearings: 256, end: 1.8, wide: [42, 92], vary: 190, beach: { to: 2.6, from: [1.8, 5] }, drop: 0.3, inside: 0.04, far: 200, least: 6, tile: 320, drawn: 110, perFrame: 24, warm: [0.5, 0.62], pale: [0.5, 1.1] };

export const WATER = {
    rho: 1025,
    // the sand under the water: rolling friction and the brakes' share of their grip
    sand: { roll: 0.085, brake: 0.3 },
    // a tyre: radius and width (m, × the aircraft's `tyre`), its drag coefficient, and the leg's width above it
    tyre: { r: 0.22, b: 0.17, cd: 0.3, lift: 0.1 }, leg: { b: 0.07, cd: 0.8 },
    // Skiing: a tyre planes on the water (flight/ditch.js) only at speed, is pushed up by it and is not let through: touching
    // flat at flying speed never ends a flight. stall: it carries nothing below stall[0] × the aircraft's own clean stall speed
    // and wholly from stall[1] ×, fading between, so that too slow she sits deeper and sinks. level: nor banked over: how upright
    // (cos of the bank) from where it carries nothing to where wholly; tip: nor for a second after a
    // wing tip has been this deep (m). Depths are the tyre's below the surface, in m × the aircraft's
    // tyre size. lift: N for each m of depth, (m/s)² of speed and tonne of aircraft, one wheel, × the aircraft's `ski`
    // (data/aircraft.js), the speed counted up to \`most\`; it grows faster the deeper (× 1 + depth / curve), to \`deepest\`. damp:
    // N for each m/s the wheel sinks or rises, m/s of speed and tonne, in full from \`bite\` m deep: it takes a hard touch and
    // settles the ride. drag: of the lift, held back; deep: more of it × (depth / warn)², at most \`worst\` of that. warn: the
    // depth said to be too deep. nose: the nosewheel's share of a main wheel's; lead: between these (m deeper than the mains)
    // it stops carrying and digs, as in a steep dive; push: with the stick held this far
    // forward (0 to 1) the nose is pushed in: by so much the water no longer carries the tyres, and
    // drags and pitches them whole. pitch: the share of the water's pitching moment felt while carried, open:
    // the share of its nose-down moment over water too deep to stand in (she settles and stops instead of going over).
    // shake: the camera's (rad) at the warning depth
    ski: { stall: [0.93, 1.15], level: [0.72, 0.82], tip: 0.3, lift: 62, curve: 0.15, deepest: 0.3, most: 36, damp: 260, bite: 0.03, drag: 0.17, deep: 0.12, worst: 3, warn: 0.11, nose: 0.6, lead: [0.08, 0.22], push: [0.14, 0.32], pitch: 0.1, open: 0.2, shake: 0.004 },
    // a nosewheel's leg folds back when the water and the ground push on it with more than this × the aircraft's weight
    fold: 0.9,
    // the nose digs in only in water no deeper than this (m): there it has a bottom to dig into
    dig: 1.1,
    // what counts into that of the blow of the wheel coming down (0 to 1), and how much more a nosewheel, leading into
    // undisturbed water and digging, drags than a main wheel
    impact: 0.5, noseDrag: 1.3,
    // the airframe in the water, at the points that must not touch the ground (physics.js HARD): their share of the weight
    // that holds them up when `deep` m under, and their drag area (m²). belly: the cabin and fuselage; nose; tail; wing: each
    // tip; root: the wings at a third of the span; top: the cabin roof
    deep: 0.55,
    body: { belly: { float: 0.75, area: 0.22 }, nose: { float: 0.12, area: 0.2 }, tail: { float: 0.28, area: 0.12 }, wing: { float: 0.14, area: 0.08 }, root: { float: 0.3, area: 0.05 }, top: { float: 0.3, area: 0.1 } },
    // skipping: a belly or tail meeting the water fast is thrown up by lift · v² · depth (N), until the water has it
    plane: 40,
    // water's resistance to sinking and rising (per point, N s/m per kg of aircraft)
    damp: 1.2,
    // a float-less aircraft fills: after `hold` s afloat its buoyancy goes over `sink` s
    flood: { hold: 1, sink: 2 },
    // the water stops an engine when it is this far (m) over the propeller's lowest point
    drown: 0.04,
    // a wing tip that digs in deeper than `deep` m faster than v m/s cartwheels the aircraft
    tip: { deep: 0.12, v: 9 },
    // gone over: the nose this far below level (sine) while still moving faster than v m/s, on the bottom or in the water
    over: { sin: 0.62, dug: 0.45, v: 2.5 },
    // the nose-up moment (N m for each kg of the aircraft) of the stick held back with power on, while the wheels are in the water
    hold: 7,
    // water this deep over the bottom (m) at the wheels counts as standing in the water
    standing: 0.04,
};
