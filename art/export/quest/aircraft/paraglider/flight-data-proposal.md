# Paraglider trike: proposed flight data

A proposal only: nothing in `src/` is changed. It gives the numbers a flight model needs for the paraglider trike
modelled in `art/blender/paraglider.blend` (geometry and pivots in `paraglider.json`), first as physics, then as an
entry in the game's data format (`src/data/aircraft.js`), with the parts of `src/flight/physics.js` that cannot fly a
wing on lines and what to add instead.

Units are SI. The aerodynamic reference area is the **flat** area, S = 34.0 m² (projected: 30.3 m²), at sea level
(ρ = 1.225 kg/m³). Angles of attack are measured from the root chord.

## 1. The aircraft

| | |
|---|---|
| Type | single-seat powered paraglider trike, pusher, open frame |
| Wing | 48-cell ram-air canopy, reflex-leaning profile, flat span 12.0 m, flat area 34.0 m² (aspect 4.24), projected span 10.4 m, projected area 30.3 m², root chord 3.51 m, tip chord 0.93 m |
| Lines | hang point to canopy 7.50 m (risers 0.50 m, centre B line 6.99 m); A, B, C, D rows on 12 loaded ribs a side, 3 cascade levels; brakes on 8 trailing-edge points a side |
| Engine | single-cylinder two-stroke, 313 cc, 20 kW (27 hp) at 6250 rpm, 2.6:1 belt reduction |
| Propeller | 3-blade carbon, 1.40 m, pitch 0.80 m, 2400 rpm at full power, 900 at idle |
| Mass | trike empty 92.0 kg, wing 5.8 kg, fuel 16 L (11.8 kg), pilot 85 kg (design): **194.6 kg** flying; maximum 230 kg |
| Wing loading | 5.7 kg/m² flat (the middle of a PPC wing's range) |
| Undercarriage | tricycle, main 16x6.50-8 tundra tyres on leaf springs (track 1.60 m), nose 14x4.00-6 steered by the foot bar; wheelbase 1.65 m |

Mass properties, for a rigid-body model (centres measured from the hang point, + up):

| Body | Mass | Centre | Own inertia (pitch, yaw, roll) kg·m² |
|---|---|---|---|
| Payload: trike, engine, fuel, pilot | 188.8 kg | 0.78 m below | 40, 35, 30 |
| Wing: canopy, lines, risers | 5.8 kg | 6.9 m above | 17, 151, 151 |
| Air enclosed in the canopy (inertia only, no weight) | 11.0 kg | 6.9 m above | — |
| Apparent (added) mass of the canopy | heave 80 kg, surge 5 kg, side 30 kg | at the canopy | pitch 40, roll 200 |

The gravity centre of the whole is **0.55 m below the hang point**; the canopy's aerodynamic centre (25 % of the mean
chord, on the arc's lift line) is **7.10 m above the hang point**, so **7.65 m above the centre of gravity**. That
lever, the pendulum, is what makes a paraglider fly the way it does.

## 2. The canopy: lift and drag against angle of attack

Wing plus lines, brakes off, trimmers neutral. The lift-curve slope is 0.056 per degree (the flat aspect ratio's
3.98 per radian, times 0.8 for the arc), zero lift at -3°. CD = 0.0436 + 0.1002 CL² below the stall
(0.0436: the canopy's profile drag with its cell openings and billow, 0.032, and the lines', 0.0115; 0.1002 = 1/(π e A),
e = 0.75 on the flat aspect).

| α (deg) | CL | CD | state |
|---:|---:|---:|---|
| -2 | 0.06 | 0.150 | collapsed (frontal): see §5 |
| 0 | 0.17 | 0.046 | the collapse edge at trim (0° trim, -1.5° trimmers fast) |
| 2 | 0.28 | 0.052 | |
| 4 | 0.39 | 0.059 | |
| 6 | 0.50 | 0.069 | |
| **7.4** | **0.58** | **0.077** | **trim**, hands up |
| 8 | 0.61 | 0.081 | |
| 10 | 0.72 | 0.096 | |
| 12 | 0.83 | 0.113 | |
| 14 | 0.92 | 0.131 | |
| 16 | 0.98 | 0.150 | |
| 17 | 0.99 | 0.170 | the stall, brakes off |
| 20 | 0.80 | 0.320 | stalled: the canopy falls behind |
| 25 | 0.65 | 0.480 | |
| 30 | 0.60 | 0.600 | full stall |

Add the trike's drag: CD·A = **0.62 m²** (the seated pilot in the open 0.35, the frame and cage 0.15, the wheels 0.12),
which is +0.0182 on S. With the propeller stopped or windmilling, add a drag area of 0.12 m².

Pitching moment of the canopy about its aerodynamic centre: Cm0 = +0.02 (reflex: nose-up, stable), dCm/dCL = -0.03.
The **rigging angle** (the chord against the perpendicular to the line from the centre of gravity to the aerodynamic
centre) is **-2°**: at trim, gliding power-off, the chord sits 2° nose down while the wing meets the air at 7.4°.

### Brakes

Brake input b = 0..1 per side after the slack (toggle travel 0.60 m, the first 0.08 m slack; b = (travel - 0.08) / 0.52).
On that half of the wing:

- ΔCL = +0.45 b (more camber), capped so CL ≤ 1.18
- the stall comes earlier: α_stall = 17° - 6° b (11° at full brake)
- ΔCD = 0.07 b + 0.06 b²
- the canopy pitches back (nose up) by about 4° b against the payload as it slows (Cm: -0.05 b)

### Trimmers and speed bar

Trimmers neutral: trim as above. Trimmers released (fast): the rigging angle -4.5°, α_trim 4.5°, CL 0.42; the
reflex then resists collapse (edge -1.5°). Speed bar on top of fast trimmers: CL 0.33. Brakes and fast trimmers fight:
with the trimmers fast use less than 30 % brake, or steer with tip steering.

## 3. Speeds and performance (194.6 kg)

| | CL | km/h | L/D power off | sink power off | drag | climb at full power | level power |
|---|---:|---:|---:|---:|---:|---:|---:|
| Full brake (just above the stall) | 1.18 | **32** | 3.9 (with brake drag) | 2.2 m/s | — | — | — |
| Minimum sink | 0.85 | 37 | 6.3 | 1.6 m/s | 301 N | 2.2 m/s | 3.1 kW |
| **Trim** (hands up) | 0.58 | **45** | 6.1 | 2.1 m/s | 314 N | **2.35 m/s** | 4.0 kW |
| Trimmers fast | 0.42 | 53 | 5.3 | 2.8 m/s | 361 N | 2.1 m/s | 5.3 kW |
| **Top speed**: fast trimmers and speed bar | 0.33 | **60** | 4.5 | 3.7 m/s | 421 N | 1.5 m/s | 7.0 kW |

- Stall speed: 30 km/h (full symmetric brake held, then the canopy stalls)
- Never exceed: no structural limit below the top speed; the limits are collapse and spiral (§5)
- Take-off: the wing is inflated behind and rises over 3 s with full power at 15–25 km/h, then the trike lifts off at
  **33 km/h** with 25 % brakes. Ground roll on short grass about 35–50 m; on long grass or soft ground 60–80 m.
- Landing: approach at trim (45 km/h) power off, flare with full brakes from 1–2 m: touchdown 20–25 km/h ground speed
  in calm air, ground roll 10–15 m.
- Crosswind: take-off up to 4 m/s across (the wing must be inflated into wind); landing up to 5 m/s.
- Wind: flying at 45 km/h, a 7 m/s headwind (25 km/h) is about the practical limit.

## 4. Engine, propeller, fuel

- Power: 20 kW at full throttle. The propeller's rpm follows the throttle with a time constant of 0.6 s (spool-up
  0.8 s, down 0.5 s); idle 900 rpm.
- Static thrust 900 N (92 kgf), falling linearly with airspeed: **T(V) = 900 · (1 − V / 49.5 m/s) · (rpm / 2400)²**.

  | km/h | 0 | 20 | 30 | 40 | 45 | 50 | 60 |
  |---|---:|---:|---:|---:|---:|---:|---:|
  | thrust at full power (N) | 900 | 799 | 748 | 698 | 673 | 647 | 597 |

- Idle thrust: 125 N (the (900/2400)² share); stopped, the propeller drags (0.12 m² above).
- Torque: 80 N·m on the shaft at full power. It rolls the payload left against the wing (the propeller turns clockwise
  seen from the seat) and turns the aircraft left at about 4°/s hands off at full power; 10 % right brake holds it straight.
- The thrust line is 0.45 m below the hang point: full power pitches the trike about 12° nose up against the lines,
  and swings it forward; the wing then climbs at about the trim speed.
- Fuel: 16 L in the tank. Full power burns 12 L/h (two-stroke, 450 g/kWh), level flight at trim 4.5 L/h: about
  3.5 h of cruising. Mix 50:1.

## 5. Behaviour: pendulum, stall, spin, collapse

**Pendulum.** The payload swings under the wing in pitch and roll. Periods and damping, measured from the payload's
swing (the canopy's own aerodynamic damping on a 7.65 m arm):

| mode | period | damping ratio |
|---|---:|---:|
| Pitch (power changes, brake changes, gusts) | 4.5 s | 0.30 |
| Roll | 4.0 s | 0.20 |
| Yaw–roll coupling | 3.0 s | 0.25 |
| Spiral | neutral below 45° bank, divergent above (the spiral dive): it needs active exit with the outside brake | |

A burst of full power from trim swings the payload forward about 15° and the wing back, then the system climbs; cutting
power swings it back the other way and the wing surges forward 10–15°. Brake gently against a surge (20–30 %).

**Stall.** Symmetric brake past 85 % held 2 s, or flying slower than 30 km/h: the canopy loses its lift and falls
behind the payload (wing pitch back 30–50°), the system sinks at 6–8 m/s. Releasing the brakes slowly lets the canopy
reinflate and surge forward 40–60° in front: check the surge with 30 % brake. Releasing them fast at the back of the
stall gives the big surge and can collapse the front.

**Spin.** One side over 75 % brake while the other is under 25 %, below 36 km/h: that half stalls, the wing yaws round
it at 120–180°/s and sinks at 6–8 m/s. Releasing the brakes stops it within one turn.

**Frontal collapse.** When the canopy's angle of attack falls below the collapse edge (0° at trim, -1.5° with fast
trimmers; pushing over after a surge, a strong down gust, full power from fast trim), the leading edge folds: CL falls
to 0.06 and CD rises to 0.15 for 1.5–3 s while the canopy drops behind; it reinflates as the angle comes back above the
edge plus 2°. A short pump of both brakes (over 50 % for 0.5 s) halves the time.

**Asymmetric collapse.** Each half computes its own angle of attack (adding the roll rate × 2.6 m / V and the gust); if
one half goes below the edge, 30–60 % of its span folds: that side's lift drops by the folded share and its drag rises
by 0.12 × the share. The wing turns towards the folded side at 30–60°/s and banks into it; 20–30 % opposite brake holds
it straight; it reinflates in 1–3 s.

## 6. Steering

**Brake toggles (VR: the two hands).** The hands grab the toggles where they hang (0.06 m under the pulleys, above
and beside the head); the pull is the hand's drop from there, along the line, 0 to 0.60 m (0.08 m slack). With b the
brake after the slack:

| one-side brake b (other side 0) | bank | turn rate | radius | sink |
|---:|---:|---:|---:|---:|
| 0.25 | 15° | 13°/s | 55 m | 2.3 m/s |
| 0.50 | 29° | 25°/s | 29 m | 2.8 m/s |
| 0.75 | 45° | 42°/s | 17 m | 4.0 m/s |
| 1.00 | 53°+ | 60°/s | 12 m | spiral (above) or spin (below 36 km/h) |

The turn comes from the braked half's drag (a yaw moment of ½ρV² (S/2) ΔCD × 2.0 m) and from its extra lift
(rolling the wing into the turn is delayed by the roll pendulum: the bank builds over about 1.5 s). Both brakes
together slow the wing (table in §3); a little inside brake with a little outside brake makes the flattest turn.

**Weight shift.** On this trike the risers hang from fixed points 0.92 m apart, so weight shift is small: a 0.10 m
sideways shift of the centre of gravity (leaning hard) turns the wing at about 6°/s at trim. Optional in VR: map the
head's sideways lean (clamped ±0.10 m) to it.

**On the ground.** The foot bar steers the nose wheel 1:1 (±30°); rolling resistance 0.04 on short grass, 0.08 on long
grass, 0.02 on hard ground; the main wheels have parking brakes only (no differential braking).

## 7. In the game's data format

`src/data/aircraft.js` scales the Sky Runner's numbers (`BASE`) and `physics.js` flies a rigid fixed-wing plane with
elevator, aileron and rudder. A paraglider can borrow the data format but not the moments. Proposed entry (the numbers
the existing format can hold, scaled to `BASE`):

```js
para: { name: "Paraglider", cost: 900, mass: 195, S: 2.125, flap: 0, drag: 1.93, thrust: 0.30, prop: 0.48, burn: 0.2,
    cap: 0.55, crates: -3, sink: -0.5, side: 0.35, pf: 0.6, rough: 0.55, inertia: 1, tyre: 1.0, paint: "#b8301d",
    kind: "ppg",
    desc: "An open trike under a ram-air wing: you see everything, it flies at 45 km/h, takes off from 50 m of grass and steers with the brake toggles. Wind and turbulence matter." },
```

- `mass` 195: with the pilot and fuel, as the Sky Runner's 1000 kg is (the lightest load is still most of it: the pilot).
- `S` 2.125: 34 m² over 16 m².
- `drag` 1.93: CD0 0.0618 (wing, lines, trike) over 0.032.
- `thrust` 0.30: 900 N over 3000 N.
- `prop` 0.48, `burn` 0.2 and `cap` 0.55: the game's compressed fuel scale, giving a full tank about 2.7 times the Sky
  Runner's endurance at full power (real: 3.5 h at cruise).
- `crates` -3: one crate (the passenger-seat space); `sink` -0.5: the gear is rated 2.5 m/s; `side` 0.35: the wing,
  not the gear, limits crosswind (4 m/s).
- `pf` 0.6: the torque turn (§4), smaller than the Sky Runner's swing.

New fields (the format has no place for them yet; `validate.js` would check them when `kind` is `"ppg"`):

```js
ppg: {
    flatSpan: 12.0, flatArea: 34.0, projArea: 30.3,
    hang: 7.65,              // m, centre of gravity to the canopy's aerodynamic centre
    hangBelow: 0.55,         // m, the hang point above the centre of gravity
    k: 0.1002,               // induced drag factor on S (replaces BASE.k)
    cd0Wing: 0.0436, cdaTrike: 0.62, cdaProp: 0.12,
    clAlpha: 3.21,           // per radian (0.056 / deg)
    alpha0: -0.052,          // rad, zero lift
    rig: -0.035,             // rad, rigging angle
    alphaStall: 0.297, stallBrake: 0.105,     // rad, and how much full brake brings it forward
    alphaCollapse: 0.0, alphaCollapseFast: -0.026,
    clMax: 1.18, brakeCL: 0.45, brakeCD: [0.07, 0.06],
    propV: 49.5,             // m/s: thrust reaches zero (replaces BASE.propV for this aircraft)
    torque: 80,              // N m at full power
    thrustBelowHang: 0.45,   // m
    inertia: [1040, 390, 1320],   // kg m^2 about the centre of gravity: pitch, yaw, roll (replaces INERTIA)
    pendulum: { pitch: [4.5, 0.30], roll: [4.0, 0.20] },  // the payload's swing: period s, damping ratio
    toggle: { travel: 0.60, slack: 0.08 },
    trim: [0.58, 0.42, 0.33], // CL: neutral, trimmers fast, speed bar
},
```

### How to fly it in `physics.js` (a sketch, not code to paste)

1. **One rigid body for the whole aircraft**, its centre at the centre of gravity, with the inertia above. The
   aerodynamic forces act at the canopy's aerodynamic centre, `r_ac` = 7.65 m up the body's own up axis. Compute the
   canopy's airflow at that point (`v + ω × r_ac`, minus the wind): that one change gives the pendulum stability (the
   lift's moment about the low centre of gravity), and most of the damping (a rotation sweeps the canopy through the
   air 7.65 m away).
2. **Lift and drag from the tables** in §2 per half wing (left, right), each with its own angle of attack (the roll
   rate × 2.6 m / V added or taken off), its own brake and its own collapse state; the halves' lift acts 2.6 m either
   side of the centreline (on the arc), their drag 2.0 m either side. Sum to a force and a moment about the centre of gravity.
3. **The rigging**: the canopy's chord is fixed to the body at the rigging angle, so the body's pitch sets the angle of
   attack; the brakes add their pitch-back (§2) to it.
4. **The trike's drag** acts at the payload (0.23 m below the centre of gravity); **the thrust** acts along the payload's
   forward axis at 0.45 m below the hang point; the torque rolls the payload.
5. **The payload's swing for show**: the trike hangs from the wing in the game's scene graph (the GLB's `Wing` node is
   the pendulum pivot, at the hang point): run a damped 2-axis pendulum (§5's periods and damping) driven by the body's
   angular acceleration and the thrust, and set the `Wing` node's pitch and bank from it relative to the trike. It
   changes what the pilot sees, not the flight path.
6. Ground: the wheels as in `WHEELS` (main at ±0.80 m, 0.205 m radius, nose at 1.65 m forward), placed relative to the
   payload; `HARD` points: the cage's bottom (0.25 m above the ground, 0.95 m behind the hang point) for a tail strike,
   the propeller tips, and the canopy (when it touches the ground, the flight is over: the wing collapses).
7. What does not apply: the elevator, aileron and rudder moments (`aX`, `aY`, `aZ`), flaps and spoilers, the P-factor
   term (replaced by the torque), the fixed-wing stall break and wing drop (replaced by §5).

Checks a flight test should make (at 240 Hz and at 60 Hz, the same results): trim 45 ± 2 km/h hands up and power off,
sink 2.1 ± 0.2 m/s; full power level climb 2.3 ± 0.3 m/s; 50 % one-side brake: a 25 ± 5°/s turn, 29 ± 5° bank;
full symmetric brake holds 32 ± 2 km/h, past 2 s it stalls; take-off run under 60 m on short grass.
