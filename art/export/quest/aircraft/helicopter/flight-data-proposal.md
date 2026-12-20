# Hopper utility helicopter: proposed flight data

A proposal only: nothing in `src/` is changed, and the web game does not fly this aircraft yet. It gives the numbers a
flight model needs for the helicopter modelled in `art/blender/helicopter.blend` (geometry, pivots and control travel
in `helicopter.json`): first as physics, then as a data block in the style of `src/data/aircraft.js`, then a sketch of
a model simple enough for a 240 Hz fixed step. The design is original (no real type); the numbers are those of a light
two-seat piston helicopter of its size and hang together by momentum and blade-element theory, checked below.

Units are SI unless a second unit is given. Sea level, ISA (ρ = 1.225 kg/m³). Axes as the sidecar's: +Z forward,
+Y up, +X the pilot's left (glTF); the pilot sits on the right.

## 1. The aircraft

| | |
|---|---|
| Type | two-seat light utility helicopter, single piston engine, skids, cargo basket on the left, belly hook |
| Main rotor | 2 blades, teetering (see-saw) hub, radius R = 4.00 m, chord 0.20 m, root cut-out 0.42 m, linear twist -8° root to tip, symmetric 12 % section; turns anticlockwise seen from above |
| Disc | area A = 50.27 m², solidity σ = 0.0318 |
| Rotor speed | 100 % = 490 rpm (Ω = 51.3 rad/s), tip speed 205 m/s (tip Mach 0.60 in the hover, 0.77 on the advancing blade at 110 kt); green arc 97 to 104 %, low-rpm warning below 95 %, power-off limits 90 to 110 % |
| Tail rotor | 2 blades, radius 0.55 m, chord 0.105 m, 2920 rpm (5.96 : 1), on the left of the boom, 5.52 m behind the mast; thrust to the right, so more left pedal = more thrust = nose left |
| Engine | flat six, air cooled, carburetted, derated to **140 kW (188 hp) for 5 minutes**, 125 kW (168 hp) continuous, at 2700 rpm = 100 %; belt drive and a sprag (freewheel) clutch |
| Fuel | 95 L usable (68 kg) of avgas; 46 L/h in the cruise, 52 L/h in a hover: about 2 h, 180 nm |
| Mass | empty 520 kg; pilot 85 kg; full fuel 68 kg: **673 kg** solo with full fuel; **maximum 860 kg** (useful load 340 kg: with full fuel and the pilot, 187 kg of passenger and cargo; basket limit 80 kg, hook limit 250 kg) |
| Disc loading | 17.1 kg/m² (168 N/m²) at 860 kg; 13.4 kg/m² at 673 kg |
| Dimensions | fuselage 8.19 m, 10.07 m with the rotors turning; hub 2.80 m above the ground; skid track 1.96 m, skid length 2.6 m |

Mass properties at 860 kg, about the centre of gravity (which is 0.05 m ahead of the mast and 1.15 m above the ground,
1.65 m below the hub; allowed range 0.10 m ahead to 0.06 m behind the mast, 0.05 m either side):

| | kg·m² |
|---|---|
| Roll (about the forward axis) | 330 |
| Pitch (about the lateral axis) | 1150 |
| Yaw (about the vertical axis) | 980 |
| Main rotor, polar (blades 15.5 kg each, with tip weights) | 166 |

The rotor's kinetic energy at 100 % is 218 kJ: 2.1 s of hover power. That is the pilot's margin when the engine stops.

## 2. Power: what the rotor needs

Induced power with a factor κ = 1.15, profile power with a mean blade drag coefficient c_d0 = 0.011, airframe drag as a
flat plate f = 0.75 m² (doors on; 0.90 m² doors off; +0.15 m² with a loaded basket), and 12 % on top in the hover
(10 % in forward flight) for the tail rotor, the drive and cooling:

    v_h   = sqrt(T / (2 ρ A))                       induced velocity in the hover
    v_i   : v_i = v_h² / sqrt(V² + v_i²)            (iterate; forward flight, small disc tilt)
    P_i   = κ T v_i
    P_o   = (σ c_d0 / 8) ρ A (ΩR)³ (1 + 4.65 μ²)    μ = V / ΩR
    P_p   = ½ ρ V³ f
    P     = (P_i + P_o + P_p) × 1.12 (hover) or 1.10 (forward)

| At 860 kg, sea level | m/s | kt | Power needed, kW |
|---|---|---|---|
| Hover out of ground effect | 0 | 0 | 116 (v_h = 8.3 m/s; figure of merit 0.67; C_T/σ = 0.102) |
| | 10 | 19 | 89 |
| | 20 | 39 | 67 |
| Minimum power (best rate of climb, best autorotation) | 25 | 49 | 64 |
| | 30 | 58 | 66 |
| Best range | 35 | 68 | 72 |
| Cruise | 45 | 87 | 94 (75 % of continuous) |
| | 50 | 97 | 111 |
| Maximum level speed, continuous power | 53 | 103 | 125 |
| Maximum level speed, take-off power | 57 | 110 | 140 |

At 673 kg the hover takes 87 kW (v_h = 7.3 m/s). In ground effect the induced power falls: multiply P_i by
`1 / (1 + 0.6 (R / 4z)²)` clamped to at least 0.72, with z the hub's height above the ground (0.72 with the skids on
the ground, 0.90 at a 1.5 m skid height, 1 above one rotor diameter). At 860 kg the in-ground-effect hover takes about
98 kW.

Engine power falls with height as a normally aspirated engine's: `P_avail = P_0 (1.132 ρ/ρ_0 − 0.132)`.

## 3. Speeds and performance

| | 860 kg | 673 kg |
|---|---|---|
| Never-exceed speed V_ne | 110 kt (57 m/s); 90 kt with a door off | the same |
| Cruise | 87 kt (45 m/s) at 94 kW | 90 kt |
| Maximum rate of climb, at 49 kt | 5.5 m/s (1080 ft/min): (125 − 64) kW × 0.76 / weight | 8.3 m/s (1630 ft/min) |
| Vertical climb from the hover | 1.6 m/s (310 ft/min) at take-off power | 5.5 m/s |
| Hover ceiling out of ground effect, take-off power | **1450 m (4750 ft)** | **3250 m (10,650 ft)** |
| Hover ceiling in ground effect | 2700 m (8850 ft) | 4300 m (14,100 ft) |
| Service ceiling | 3700 m (12,000 ft) | 4600 m (15,000 ft) |
| **Autorotation**, minimum rate of descent | **7.1 m/s (1400 ft/min) at 49 kt** | 6.3 m/s (1250 ft/min) at 45 kt |
| Autorotation, best glide | 65 kt, 7.7 m/s (1500 ft/min), glide ratio 4.4 : 1 | 4.6 : 1 |
| Autorotation, vertical (not survivable to the ground without a flare) | 15 m/s (3000 ft/min) | 13.5 m/s |
| Rotor decay after an engine failure, collective held | 100 % to 85 % in 1.3 s in the hover (the 2.1 s above, to the stall) | 1.6 s |
| Sideways and rearward flight | 17 kt (pedal and cyclic limits) | 20 kt |
| Slope landing | 8° any direction | |

The autorotation figures are the power-required curve with the engine and its 10 % drive share out but 3 % left for the
tail rotor: descent rate = P / weight.

## 4. The controls

Travel as modelled (the sidecar's `controls`), and what each does:

| Control | Input | Travel in the model | Effect |
|---|---|---|---|
| Cyclic, fore and aft | `pitch` −1 forward .. +1 back | ±11° of stick, grip ±85 mm | longitudinal cyclic pitch B1: −1 → +11° (disc tilts forward), +1 → −9° |
| Cyclic, sideways | `roll` −1 left .. +1 right | ±11°, grip ±85 mm | lateral cyclic pitch A1: ±7° |
| Collective | `collective` 0 down .. 1 up | 20° of lever, grip rises 161 mm | blade pitch at 75 % radius: 1.5° (down) to 13.5° (up); hover at 860 kg needs 8.7° (0.60), at 673 kg 7.4° (0.49); autorotation 2 to 3° (0.05 to 0.12) |
| Throttle | `throttle` 0 closed .. 1 open | 80° of twist | engine power; the governor holds the rotor at 101 % above 80 % engine rpm, so in flight the player need not turn it. A correlator opens the throttle with the collective |
| Pedals | `rudder` −1 left .. +1 right | ±13° of pedal | tail rotor blade pitch: −1 (left pedal forward) → +19°, 0 → +6°, +1 → −7°. Hover at 860 kg needs +11° (rudder −0.38): the nose swings right when power comes on, left when it is taken off |

Rotor response: the tip-path plane follows the cyclic with a first-order lag of 0.10 s (Lock number 4.3 with the
tip weights; one sixth of a turn). Flapping stiffness comes only from the thrust (a teetering rotor has no hub moment):
control power in pitch and roll is thrust × the hub's height above the centre of gravity × the disc's tilt, so it
goes to nothing as the rotor is unloaded. Below 0.5 g a push on the cyclic must not roll the aircraft the way it does
at 1 g (in the real world that is mast bumping; in the game simply fade the control power with the thrust, and warn).

Rates to tune towards, at 860 kg in the hover, for a full step of each control: pitch 30°/s, roll 55°/s, yaw 80°/s
(pedal); time constants 0.5 s in pitch, 0.25 s in roll, 0.45 s in yaw. Rate damping from the rotor:
L_p ≈ −4.0 /s, M_q ≈ −2.0 /s, N_r ≈ −2.2 /s (tail rotor and fin), plus the dihedral and speed stability a rotor
gives: flap-back of 0.6° per 10 m/s of airspeed (nose-up moment with speed, so the stick moves forward as speed builds).

## 5. Behaviour to model

- **Hover**: neutrally stable at best. A small pendulum divergence with a period of about 12 s; ground effect below one
  rotor diameter (section 2); translating tendency: the tail rotor's thrust (370 N at 860 kg) pushes the aircraft
  right, so it hovers with about 2.5° of left cyclic and the left skid low.
- **Translational lift**: the fall in induced power between 10 and 25 kt (the table in section 2): the aircraft climbs as
  it accelerates through 15 kt and sinks as it slows through it. With flap-back this is most of what a helicopter
  "feels like" to fly.
- **Torque**: main rotor torque Q = P_main / Ω (2020 N·m in the hover at 860 kg) turns the nose right; the tail rotor
  balances it with thrust Q / 5.52 m. Tail rotor thrust from its blade pitch and the sideways airflow; the fin takes
  over above 60 kt (it unloads the tail rotor by a third in the cruise).
- **Vortex ring (settling with power)**: descending faster than 300 ft/min (1.5 m/s) below 20 kt with power on, between
  0.4 and 1.4 v_h of descent: the thrust falls by up to 40 % and shakes; recover by flying forward. Worth having: it
  is the helicopter's stall.
- **Retreating blade stall and V_ne**: above 110 kt (μ = 0.28) the left side loses lift: roll to the left and pitch up
  with vibration, growing with speed and with load.
- **Engine failure**: the freewheel lets the rotor run on. If the collective stays up the rotor slows to its stall (85 %)
  in 1.3 s and cannot be recovered below about 80 %; lowered at once, the rotor is driven by the upward airflow and
  holds 100 % at 2.5° of blade pitch. A flare at 12 m (40 ft) trades speed for rotor rpm and stops the descent; the
  last of the rotor's energy cushions the touchdown as the collective comes up. Model the rotor's speed as one
  degree of freedom: `I dΩ/dt = Q_engine × gear − Q_rotor`, with Q_rotor from the blade-element sum or from
  P(T, V, descent) / Ω.
- **Low rotor rpm**: thrust goes with Ω², and below 80 % the blades stall whatever the collective.
- **On the ground**: skids, no brakes or steering: friction 0.5 on grass, 0.35 on tarmac. Dynamic roll-over: with one
  skid held and thrust on, a roll past 15° cannot be stopped with cyclic; lower the collective. A light touch of ground
  resonance is not needed for a teetering rotor (it has none).
- **Doors**: either or both can be opened on the ground or taken off (hide `DoorL`/`DoorR`): V_ne 90 kt, more drag
  (f = 0.90 m²), wind noise.
- **Load**: the basket holds 80 kg (the centre of gravity moves 0.10 m left: about 1.5° more right cyclic); the hook
  250 kg on a line, as a pendulum under the belly at `contact_points.cargo_hook_gltf`.

## 6. In the game's data format

The existing entries in `src/data/aircraft.js` scale a fixed-wing reference, which a rotor does not fit. A helicopter
needs its own block, as the paraglider's proposal gave the trike a `ppg` block. Proposed (not added):

```js
hopper: { name: "Hopper", cost: 3400, mass: 673, crates: 2, cap: 0.5, burn: 1.25, rough: 0.2, tyre: 0, paint: "#1f5d4a",
    blurb: "A two-seat helicopter with a cargo basket: lands anywhere flat, carries little, drinks fuel.",
    heli: {
        // masses, kg; inertias about the centre of gravity, kg m2
        empty: 520, pilot: 85, fuel: 68, max: 860, basketMax: 80, hookMax: 250,
        inertia: { roll: 330, pitch: 1150, yaw: 980 },
        cg: { ahead: 0.05, below: 1.65 },           // of the mast; below the hub
        // main rotor
        R: 4.0, chord: 0.20, blades: 2, rpm: 490, twist: -8, lock: 4.3, Ir: 166,
        cd0: 0.011, kappa: 1.15, clAlpha: 5.7, clMax: 1.25,
        rpmGreen: [97, 104], rpmWarn: 95, rpmLimits: [90, 110], rpmStall: 80,
        // tail rotor: radius, chord, rpm, its arm behind the mast, its height above the centre of gravity
        tail: { R: 0.55, chord: 0.105, rpm: 2920, arm: 5.52, up: 0.51, pitch: [-7, 6, 19] },   // right pedal, neutral, left pedal
        fin: { area: 0.55, arm: 5.4 }, stabiliser: { area: 0.37, arm: 4.37 },
        // engine, W; lapse with density: P = P0 (1.132 rho/rho0 - 0.132); losses as a share of rotor power
        power: 140000, powerContinuous: 125000, engineRpm: 2700, losses: { hover: 0.12, forward: 0.10 },
        governor: { rpm: 101, from: 80, droop: 2, gain: 3.0 },
        fuelFlow: { cruise: 46, hover: 52, idle: 14 },                                      // L/h
        // controls: blade pitch at the ends of each control's travel, degrees
        collective: [1.5, 13.5], cyclicLong: [-9, 11], cyclicLat: [-7, 7], rotorLag: 0.10,
        // airframe drag (flat plate, m2) and ground effect
        f: 0.75, fDoorsOff: 0.90, fSide: 2.6, fVertical: 2.1, ige: { k: 0.6, floor: 0.72 },
        // limits and speeds, m/s
        vne: 57, vneDoorsOff: 46, vCruise: 45, vAutorotation: 25, vBestGlide: 33,
        vortexRing: { maxSpeed: 10, sink: [0.4, 1.4], loss: 0.4 },                           // sink in units of v_h
        skids: { track: 1.96, length: 2.52, friction: { grass: 0.5, hard: 0.35 }, rolloverDeg: 15, slopeDeg: 8 },
        // targets a flight test should hold (860 kg, sea level unless said)
        targets: { hoverPowerW: 116000, hoverCollective: 0.60, hoverPedal: -0.38, hogeCeilingM: 1450, hogeCeilingLightM: 3250,
                   vMaxMs: 57, climbMs: 5.5, autorotationSinkMs: 7.1, autorotationSpeedMs: 25, glideRatio: 4.4,
                   rotorDecaySeconds: 1.3, yawRateDps: 80, rollRateDps: 55, pitchRateDps: 30 },
    } },
```

Until the web game flies it, the VR build should keep these in one provisional file (as it does the trike's
`Runtime/Data/provisional/paraglider.json`), outside the determinism contract, and test against `targets`.

## 7. A model small enough for 240 Hz (a sketch, not code to paste)

State: the rigid body (position, velocity, attitude, rates), the rotor's speed Ω, the tip-path plane's two tilt
angles (a1 fore and aft, b1 sideways), the fuel.

1. **Rotor speed**: `dΩ/dt = (Q_eng − Q_main − Q_tail_share) / Ir`, engine torque from the governor (hold 101 %, limited
   by the power available at this density), zero when the engine is stopped (freewheel: never negative).
2. **Thrust**: solve the collective's blade pitch θ against inflow by momentum theory with one or two fixed-point steps
   a tick: `T = ½ ρ a σ A (ΩR)² (θ_75/3 (1 + 1.5 μ²) − λ/2)`, `λ = (V sin α_disc + v_i) / ΩR`, v_i from section 2
   (use the vortex-ring loss in its window; in a descent beyond 2 v_h use the windmill branch
   `v_i = −V_c/2 − sqrt(V_c²/4 − v_h²)`). Clamp the mean lift coefficient `6 C_T / σ` at clMax: that is the low-rpm stall.
3. **Disc tilt**: `da1/dt = (a1_cmd − a1) / rotorLag − q`, `db1/dt = (b1_cmd − b1) / rotorLag − p`, with
   `a1_cmd = −B1(cyclic) + flap-back (0.6°·V/10)`. The thrust acts along the tilted disc axis at the hub: force
   `T × axis`, moment `r_hub × (T × axis)`. Add the rotor's in-plane H force `≈ T × 0.01 μ/0.1` if wanted.
4. **Torque**: `Q_main = P(T, V, V_c) / Ω` from section 2's power sum with the climb term `T V_c` added; yaw moment −Q
   (nose right); tail rotor thrust from its pitch by the same thrust formula, at its arm; fin and stabiliser as small
   flat-plate wings (lift slope 3.0, areas above).
5. **Airframe**: drag `½ ρ |V| V f` with the three flat-plate areas for forward, side and vertical flow (the rotor's
   downwash on the cabin is in fVertical: 3 % of the thrust in the hover).
6. **Ground**: four contact points under the skids (`contact_points`), spring and damper each, friction as section 5.
7. **Instruments**: manifold pressure ≈ 12 + 17 × (engine power / 140 kW) in Hg, less 1 per 300 m of height; the
   low-rpm light and horn below 95 % with the collective off its stop; the clutch light while the rotor runs up from a
   stop (about 25 s to 60 %, 45 s to 100 %); the dual tachometer's needles split in autorotation (engine at idle,
   55 %; rotor wherever the collective holds it).

Sound, for the VR build: blade-pass frequency 2 × 490 / 60 = 16.3 Hz (the "wop"), the tail rotor at 97 Hz, the engine's
firing at 135 Hz at 2700 rpm.
