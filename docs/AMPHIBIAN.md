# The Tide Runner: research and design

A small flying boat for Sky Runner, in the spirit of the modern two-seat amphibious light aircraft. The reference is the
ICON A5. The Tide Runner is an original aircraft: its own shape, name and livery, and no part of the A5's name, logo,
colours or outline. This note keeps the numbers the design was matched to, where they came from, and what we chose.

## The real aircraft

| | ICON A5 | Source |
|---|---|---|
| Seats, layout | two side by side; high wing, pusher propeller behind the cabin, stub sponsons at the waterline | [1] [3] |
| Length, span, height | 7.0 m, 10.6 m, 2.5 m | [3] |
| Wing area | 12.5 m² | [3] |
| Empty, gross weight | about 490 kg, 685 kg (raised to 712 kg in 2024) | [3] [7] |
| Engine | Rotax 912 iS, 100 hp, three-blade propeller; 76 l of fuel | [2] [3] |
| Stall | 45 kt clean, 39 kt with flaps | [2] [4] |
| Speed | top 95 kt, cruise 84–85 kt, never exceed 120 kt | [1] [2] [4] |
| Climb | about 630–800 ft/min | [2] [4] |
| Glide | about 9 to 1 | [2] |
| Take-off | 195 m from land, 256 m from water (2015: 216 and 280 m) | [4] [7] |
| Landing | 162–180 m on land, 213–256 m on water | [4] [7] |
| Crosswind shown | 12 kt | [2] |
| Draft | 36 cm wheels up, 66 cm wheels down | [2] |

How it behaves, from pilots' reports and the maker's tests:

- **On the water** it climbs onto the step by itself, stick free, and taxis on the step at about 20 kt. The water rudder
  steers it below about 10 kt and is lifted for the take-off. Left alone it turns into the wind. The sponsons hold it level
  and hold the main wheels. The maker reported no porpoising over a range of attitudes in its water tests [6].
- **In the stall** the outer wing keeps flying: the nose settles, the ailerons still answer, and with the stick held
  back it sinks at about 1,000 ft/min, wings level [2] [4].
- **The panel** is a car's: one large angle-of-attack gauge at the top, a few dials, a GPS [2] [5].
- **The wheels** are electric; the wings fold back along the tail for a trailer [1] [5].
- **Porpoising**, the danger of every flying boat, is a pitching swing on the step that grows when the hull is trimmed
  too high or too low just past the hump speed [8].

The A5's accidents in 2017 were low flying and a hard landing on water. The game answers with a forgiving stall and by
saying what went wrong: *Hull broken* tells how fast the hull met the water and how to do better.

Not verified: the FAA's seaplane handbook and the maker's flight manual could not be opened, so the porpoising note is
second-hand and the performance figures are the magazines' and the maker's own web pages.

1. <https://iconaircraft.com/a5/>
2. <https://avweb.com/features/avweb-flies-the-icon-a5/>
3. <https://en.wikipedia.org/wiki/ICON_A5>
4. <https://aopa.org/news-and-media/all-news/2015/august/pilot/f_icon>
5. <https://planeandpilotmag.com/icon-a5-lsa-ambhib/>
6. <https://generalaviationnews.com/2009/06/02/icon-a5-completes-high-performance-water-testing/>
7. <https://www.iconaircraft.com/how-icon-increased-the-gross-weight-on-the-a5/>
8. <https://www.dauntless-soft.com/PRODUCTS/Freebies/Library/books/FLT/Chapter15/Porpoising.htm>

## Our aircraft

What carries over is the kind: two seats under a wraparound canopy, a hull with a step, the wing and the engine up out of
the spray, wheels that fold, wings that fold, a stall that forgives and an angle-of-attack gauge in the middle of the panel.

What is ours: a cross-shaped tail on a swept fin over a slim boom, the engine in its own pod on a pylon above the wing, a
boat's bow with a flat foredeck, a cleat and a rubbing strake, upturned wing tips, and the teal, cream and coral livery with
a wave along the side.

| | Tide Runner in the game | ICON A5 |
|---|---|---|
| Weight flown | 640 kg and the load | 685 kg |
| Stall | 41 kt clean, 36 kt flaps 30 (the slowest it will fly, stick hard back) | 45, 39 kt |
| Top speed, 70% power | 108 kt, 96 kt | 95, 84–85 kt |
| Climb | about 7.8 m/s (1,530 ft/min) at 62 kt: twice the real one, on purpose | 630–800 ft/min |
| Glide | about 8.5 to 1 | 9 to 1 |
| Take-off, strip | about 200 m clean, 155 m with a notch of flap | 195 m |
| Take-off, water | clear of a calm sea after about 300 m | 256 m |
| Landing, water | stops 256 m after touching | 213–256 m |
| Landing, strip | stops in 52 m (the game's brakes are strong) | 162–180 m |

The game's other aircraft stop as shortly, so the strip landing follows the game and not the A5.

### How the hull works

`src/flight/hull.js`, with every number in `src/data/hull.js`. The hull is 15 points on its bottom (six down the middle in
pairs, two pairs under the sponsons, and the wing tips). Each point under the surface of the sea (the same waves that are
drawn, `world/waves.js`) is pushed up two ways:

- **floating**, by how deep it is;
- **planing**, by the water its patch of the bottom turns down: density × area × speed × how fast the patch meets the
  water. This grows with speed, lifts the hull onto its step, and leans back by the trim, which is its drag.

Between the two the hull climbs its own bow wave: the *hump*, a drag worst at about 11 kt that fades as the hull rises.
Behind the step the water lets go at speed. A sinking point gets more lift and a rising one less, which with the
afterbody's hold keeps the pitching damped: no porpoising. The water rudder works from the propeller's wash when still, and
lifts itself above about 15 kt.

### The wheels see to themselves

Down for land, up for water. The aircraft looks where it will touch, along its path, once it is below 90 m; on the water it
lowers them when a beach is just ahead, so it can taxi ashore. **G** (the *Wheels* button, or d-pad left) sets them by hand:
down, up, back to automatic. A chip always shows where they are, and it warns when they are set against what lies below.
Even wrong, nothing is lost: wheels up on a strip is a slide on the keel, and lowering them lifts the aircraft up again.

The main wheels bear close behind the centre of gravity (0.16 m; the model's stand at 0.34 m, which nobody sees), as on the
other aircraft, so the nose comes up by 50 kt. A bumper under the tail takes a nose held too high, instead of a tail strike.

Pictures from the game are in `docs/art/tide/`.

## Room for the pilot

The cabin is built round a 180 cm person, as it is meant to be flown in VR too. Measured on the finished meshes by
`blender -b art/blender/amphibian.blend --python art/scripts/amphibian_main.py -- fit`, from the eye in the left seat at
(-0.28, 0.50, -0.80):

| | Wanted | Built |
|---|---|---|
| Clear above the eye | 17 cm | 32 cm |
| Eye to the side window | | 31 cm |
| Between the sides, at the elbows | 110 cm | 127 cm (115 cm between the armrests) |
| Between the windows, at the shoulders | | 131 cm |
| Eye to the seat cushion | about 78 cm | 80 cm |
| Eye to the stick, throttle and wheel lever, ahead | 50 to 60 cm | 50, 56 and 64 cm |
| Eye to the panel, ahead | | 86 cm |
| View down over the nose | 12 to 15° | 15° ahead of the pilot, 14° over the middle |

Round the head (12 cm from eye to crown, 16 cm wide, 10 cm ahead of the eye to 17 cm behind it) this is still clear:
10 cm upright (to the headrest), 6 cm leaning 15 cm to the left, 12 cm to the right, 17 cm ahead. Leaning back, the
headrest stops the head after 10 cm, as it should; the bulkhead is 14 cm behind that. `tests/flight.test.js` checks the fit on the shipped model.

## For the VR port

The native build (Saavuori/skyrunnerVR) shares `src/data/` and has its own C# flight core.

- **Data:** `aircraft.js` 6 (new fields `hull`, `without`, `drop`, `stall`, `pull`, `settle`, `sound`) and `hull.js` 1 (new).
  A reader that does not know `hull` would fly the Tide Runner as a wheeled aircraft that ditches: hide `tide` until the
  hull is ported.
- **Physics:** `flight/hull.js` is one function of plain vector arithmetic per 240 Hz step (`hullForces`), one small state
  machine (`gearStep`, which looks ahead every 24th step) and 15 remembered flags (which points were wet). It reads only the
  ground's height, the lake level and `waveAt`, which the floats already use. No random numbers, no time but the step's.
  Port `gearWanted`, `gearStep`, `hullForces`, `hullReset`, and the small changes in `physics.js`: `wheelAt` (wheels where
  the legs are, and the tail bumper), the drag of the lowered wheels, and `SP.stall`, `SP.drop`, `SP.pull`, `SP.settle`. An aircraft with `settle` also has a short pull with most of it
  in the first half of the stick (the `SP.pull * (1.75 - 0.75 * E)` line). They are neutral for the
  other three aircraft, whose golden flights are unchanged.
- **Check it against** `tests/tide.js`: take-off, landing, turning, stall, and the exact run at 30, 60 and 144 fps.
- **Seat:** put the player's eye at the point above by default, and let them slide it from there: 10 cm back to the
  headrest, and ahead and up as far as they like within the clearances listed. The other cabins' offsets don't apply.
- **Model:** node names, folds and pivots are in `assets/aircraft/README.md`. The parts a hand would hold are named nodes
  of their own (see there).
- **View:** the eye is in the left seat, `plane/frame.js` `FRAMES.tide.eye`; the panel is drawn by `drawBoat` in `ui/panel.js`.
