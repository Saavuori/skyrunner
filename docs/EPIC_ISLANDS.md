# The Sleeping Isles: seven islands worth flying to

Status: design for all six; **Veilcrown** and **The Blank** are built. The other four have draft ground
(`art/scripts/epic/drafts.mjs`), which is what their maps below are rendered from.

The home archipelago teaches you to fly: islands a kilometre across, hills of 50 to 160 m. The Sleeping Isles are what
that is for. They stand round Home Key, 18 to 39 km out, in four neighbourhoods, nine to thirteen kilometres across and up to about 1,600 m high:
lush, towering, very old, and never properly charted. On a clear morning you can see the nearest one from Home Key's
runway, a broken crown on the horizon with something white hanging in the gap. Nobody tells you to go. You just look at it.

Everything here is original: names, landforms, buildings and story. No place, park, vehicle, character or logo of any film
or game is referred to.

## What makes an island epic here

1. **One silhouette.** Drawn in five strokes, it can't be mistaken for another, from 20 km, against the light.
2. **A way in.** The best part is inside something: a crater, a canyon, a bay. Getting there is the flying challenge.
3. **It keeps paying for looking.** 8 to 12 hidden things, most of them found by flying somewhere you'd fly for fun anyway.
4. **A reason to land.** At least one strip somewhere you would not believe, and something on foot from it.
5. **It leads on.** Every island holds a clue to the next. The last is on no chart at all.

## The isles

| | Island | From Home Key | Across | Top | Silhouette | The flying |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Veilcrown** | 18 km ENE | 9 km | 1,590 m | a broken crown, a white thread in the gap, one fang behind | in through the Cleft over a 225 m waterfall, land by the crater lake |
| 2 | **The Stone Choir** (built) | 30 km ESE | 8 km | 670 m | an organ: sixty pillars standing in the sea | weave the pillars, land on the biggest one |
| 3 | **Emberhorn** | 25 km NNE | 9 km | 1,490 m | a dark cone with a bite out of it, leaning smoke, a glow at night | up the lava valley, a strip of black sand |
| 4 | **Rainshelf** | not placed | 9 km | 1,240 m | a table with a cloth of cloud pouring off it | below the cloud, inside the canyon, behind the water |
| 5 | **Longsorrow** | not placed | 11 km | 1,180 m | two whales swimming side by side | 9 km up a fjord with the walls over your wingtips, a one-way strip at the head |
| 6 | **The Blank** (built) | 37 km E | 12 km | 1,290 m | a wall with no beach and no top, always in cloud | find the river mouth; what lives inside has never seen an aircraft |
| 7 | **Lanternwell** | 20 km WSW | 8 km | 430 m | a green table with a round dark hole in it, breathing mist in the morning | down the hole, along a hall under the island, out of a gate over the sea |
| 8 | **Winterhark** | 39 km NE | 10 km | 1,420 m | dark peaks, and a white wall across the end of the water between them | a low flight up a fjord, through a gate of ice, to a glacier that answers |

Distances are from Home Key's runway. All are inside the empty home sea (the generated world starts 200 km out).

### The four neighbourhoods

The islands stand in four groups round Home Key, so that a pilot who takes off sees a big shape and picks a direction by mood. Between
neighbours it is 5 to 6 minutes (17 to 19 km), and every big island has at least one other in clear sight.

| Neighbourhood | Islands (km east, km south of Home Key) |
| --- | --- |
| Green giants, east | Veilcrown (17.5, -5.5), The Blank (35.5, -9), The Stone Choir (29, 9) |
| Fire and ice, north | Emberhorn (9, -23.5), Winterhark (25.5, -30) |
| Sand and shallows, south | Palesand (8, 17), Skyglass (20, 29), Stillwater (-4, 29) |
| Stone country, west | Lanternwell (-18, 8.5), Highshade (-34, 0.5), Hacklestone (-33, 17.5) |

Ten of the home chain's practice islands stand on the longer ways between them as stepping stones (`STEPPING` in `src/data/islands.js`).
**Being seen** (browser game only; the headset game does not copy this). The sea's haze leaves a mountain at 18 km barely there, so in
fair and clear weather an island far off comes through about half of it (`FAR` in `src/data/isleview.js`), with its foot left in the mist,
white sand and rock dimmed to the air's own light, and the whole of it gone into the haze before the camera's far plane (about 25 km).
From Home Key, Veilcrown and Emberhorn's smoke and cone show clearly; Lanternwell is a low pale band and Palesand a thin line, both under
a bank of cloud. Over Palesand, Skyglass, Hacklestone and Lanternwell stands such a bank (`bank`, drawn by `render/inland.js`), in fair and
clear weather only, gone within a few km. In haze and rain the far islands are hidden. Which islands are built is in `BUILD`
(`src/data/epic.js`): every one near, every one that could be made out, and up to ten held in all.

---

### 1. Veilcrown: the drowned crown (built)

![Map](art/epic/veilcrown-map.webp) ![From the west-south-west](art/epic/veilcrown-view.webp)

A volcano that emptied itself and filled with rain. Its rim is a ring of fluted green walls 700 to 1,590 m high; inside
is a jungle floor 300 m up, a lake (the Mere), and mist most mornings. The rim has one gap, the Cleft, facing Home. The
lake runs out through it and falls 225 m (the Veil) into a hollow the shape of a theatre, then down a canyon to the sea.
At the back of the crown, framed exactly in the gap as you come in, stands the Fang.

In the game: ![The crater lake](art/epic/floatplane.webp) ![Blindwater and the Thread](art/epic/blindwater.webp) ![The Veil](art/epic/veil.webp) ![Dawn over the Mere](art/epic/dawn.webp)

- **Mood:** wet green, vertical, the sound of water before you see it. Dawn mist in the crater, gold light through the
  Cleft at the end of the day (it faces the setting sun).
- **The flying:** the canyon (150 m wide at the water, 400 m at the rims), the climb over the Veil, the Cleft. For the brave:
  behind the water, between the fall and the cliff.
- **Strips:** *Landfall* (grass, 560 m, on the delta by the sea: anyone's first visit). *Mere Strip* (grass, 430 m, 2% uphill,
  309 m up inside the crater): one way in over the lake with the Fang filling the windscreen, one way out over the falls.
  With floats, the lake itself.
  *Widow's Ledge* (gravel, 285 m, 5%, 470 m up on the outside of the rim): on no chart.
- **Animals:** gulls and terns on the north cliffs, an eagle over the Cleft, herons and ducks on both lakes, deer at the lake
  at dawn, butterflies in the clearings, crabs and a seal at the delta. Larger ones later (see "Creatures").
- **Hidden things:** twelve; see "Veilcrown's twelve" below.
- **On foot:** from Mere Strip, the abandoned camp is a five-minute walk along the shore; from there the Lantern Grove.

### 2. The Stone Choir: the pillar bay (built)

![Map](art/epic/choir-map.webp) ![From the south-east](art/epic/choir-view.webp)

Its life: flocks of seabirds (`move: "flush"`, the code-made `seabird` model) on the Nave's pillars, `nLow` of them on the lower tier; troops
of golden monkeys, leaping dolphins and turtles.

A crescent of old reef limestone holding a bay full of pillars, 80 to 330 m high, hung with trees. Wind across the hollows in
them makes a chord you can hear from the water, a different one each side of the bay.

![The bay late in the day](art/epic/choir-evening.webp) ![The Nave](art/epic/choir-nave.webp) ![The hollow pillar](art/epic/choir-heart.webp) ![The junk](art/epic/choir-junk.webp)

- **Mood:** jade water, long shadows, a hum. Late afternoon.
- **The ground:** the ridge stands up to 670 m at the back of the crescent, its outer side sheer. The bay opens south-east, away from Home;
  from there it is an organ. From Home's side there is one notch in the wall.
- **The way in:** *the Door*, that notch: a gorge the sea runs through, 100 m wide at the water, that opens on the bay with the Nave dead
  ahead, two rows of seven pillars. Or round the end of either arm, or over the top.
- **The flying:** slalom. Pillars stand about 400 m apart. Nine rock arches: four over the Nave, the Triplet, and two over the slots of the
  hollow pillar.
- **Strips:** *the Lectern* (grass, 380 m, on the flat top of the largest pillar, 690 ft up: a deck landing); *the Stone Choir* (paved, 640 m,
  by the village on the north shore); *the Long Sand* (600 m of sand, on no chart). The tide of the first design is not in the game: the sand is always dry.
- **Animals:** swifts over the bay by day and 900 of them at one place at dusk; tropicbirds; monkeys on the pillar tops; two schools of
  dolphins; turtles in the shallows; crabs and gulls.
- **Hidden things:** twelve; see "The Stone Choir's twelve" below.
- **On foot:** the Lectern's top, the cliff stair down to the hermit's garden.

### 3. Emberhorn: the one that is awake

![Map](art/epic/emberhorn-map.webp) ![From the south-west](art/epic/emberhorn-view.webp)

*Built (December 2026), in the headset version and the browser game.*

A steep dark cone, its crater wall broken on the south side, two side cones, black beaches and old lava running into the sea in capes.

- **Mood:** ash and orange. At night the underside of the smoke glows, a landmark from 20 km and more.
- **The ground by height:** jungle at the foot, scrub and dead burnt trees, then ash, black rock and rust-red cinder; sulphur by the vents.
- **The fire:** a lake of lava in the crater at 1,085 m and the Red Road, a river of it, from the breach down to the sea.
- **The flying:** lift over the lava (4.5 m/s over the lake, 2.4 over the river) and hard lift over the vent on the western side cone,
  which carries an aeroplane up about 200 m. The smoke costs an engine up to 40 % of its power, coming on over seven seconds and gone
  five seconds after leaving it; it never stops one.
- **Strips:** Cinder Beach (black sand, 520 m, soft: long roll); The Watch (gravel, 340 m at 640 m, 7 % slope: up the hill to land).
- **Animals:** seabirds round the cliffs, the black shore lizards on the rocks.
- **Nine hidden things:** the Hearth (the lava lake); the Ember Door (a lava tunnel open at both ends, flown through); the Drowned Chapel;
  Olive Cove (green sand under walls of basalt columns); the Warm Water (a hot river out of a round spring with rings of colour); the Seam
  (a crack that glows at night); the Ostrevanne (a freighter ashore); the Observatory's Notes; the Lift (the steam vent). The notes
  hold a clue to Longsorrow.
- **On foot:** from The Watch a path goes to a safe view over the lava. Nobody can walk into it: the heat stops them.

### 4. Rainshelf: the table in the clouds

![Map](art/epic/rainshelf-map.webp) ![From the south](art/epic/rainshelf-view.webp)

A plateau with sheer 600 m sides, nearly always under its own cloud, which spills over the edge and dissolves.
A canyon with two arms splits it from the south. Five rivers meet in there.

- **Mood:** dripping, close, silent; then the cloud opens and the whole sea is under you.
- **The flying:** instruments and nerve. The cloud base sits just above the canyon rims, so the way up is inside.
  Waterfalls on both sides; one is far enough out from the wall to fly behind for 200 m.
- **Strips:** Moss Shelf (grass, 480 m, at 860 m: in cloud half the time); the canyon mouth's gravel bar.
- **Animals:** macaws in pairs, giant tortoises on the top, glass frogs heard and not seen, tree sloths.
- **Eleven hidden things:** the Long Curtain (behind the water); a sinkhole forest 200 m deep; a balloon's basket in the
  canopy; the Weather Station that still transmits; orchids that only open in cloud; a stone road from nowhere to the edge;
  the hanging lake; the canyon's meeting pool; an arch at the canyon's top; a cable car stopped half way; the road's other
  end drawn on a wall: **clue to the Blank** (half of it).
- **On foot:** the edge. The whole reason is to stand on the edge when the cloud goes.

### 5. Longsorrow: the drowned valley

![Map](art/epic/longsorrow-map.webp) ![From the south](art/epic/longsorrow-view.webp)

The sea came up an ice-cut valley and stayed. Nine kilometres of dead-calm water between 900 m walls, with a side arm
that doesn't look like one until you are past it.

- **Mood:** grey-green, echoing, cold light. Rain on one wall and sun on the other.
- **The flying:** the wall turn. The fjord is 400 m wide and bends twice; at the head it is 240 m, and the strip is there.
  Wind funnels up it by day and down it by night, which decides whether you should be in there at all.
- **Strips:** Headwater (gravel, 390 m, one way, 3%); the Slip (paved, 450 m, below the lighthouse at the mouth).
- **Animals:** seals on every rock, orcas, eagles, a colony of puffin-like birds on the outer cliffs, goats at silly heights.
- **Ten hidden things:** the side arm; a village half under water; a lighthouse that signals a word; a ship moored in the
  inner arm, lights on, nobody; a natural bridge 300 m up; the ice cave at the top; the echo point (cut the engine, hear it
  back); a hanging valley with a strip-sized meadow; a waterfall that blows upwards in a gale; the ship's log: **the
  other half of the clue**.
- **On foot:** the drowned village at low water.

### 6. The Blank: the island that isn't there (built)

![Map](art/epic/blank-map.webp) ![In through the river's mouth at first light](art/epic/blank-mouth.webp) ![The valley](art/epic/blank-valley.webp)

Every chart has the same white space and the same note: *no soundings*. A ring of cliffs with its head always in cloud, one
river mouth on the far side, and inside it a valley that never got the news that the world had changed.

![At the lake](art/epic/blank-lake.webp) ![Off your wing](art/epic/blank-wing.webp) ![The hunter](art/epic/blank-hunter.webp) ![The callers run](art/epic/blank-run.webp)

- **Mood:** awe, then quiet, then the ground shaking a little.
- **The ground:** walls 560 to 1,290 m high in a ring eight kilometres across, open only at the river (bearing 078 from the
  middle, on the side away from every other island). Inside: the Long Water, a plain north of it and a meadow south of it, trails the
  herds have worn between them, the Elder (a mountain of five horns), a forest on a terrace behind its own cliff, and three
  long falls.
- **The flying:** nothing marks it. The clue gives a direction and a time: the cloud before the river's mouth lifts between about
  5:30 and 9. At any other hour it is there, and you may fly through it if you trust your heading. Inside there is room to
  circle; the residents can reach higher than you think.
- **Landing:** no strip. *The bar* is 420 m of gravel along the river's bend, 150 ft up: no lights, no windsock, no markings, and rising ground
  beyond its far end, so there is one sensible way in (up the river from its mouth, heading 225) and it is yours to find. Someone
  left fuel drums there; nothing else.
- **The animals:** nine species, about 150 in thirteen herds; see "Creatures".
- **How it is found.** It is on no chart: no rumour, no sighting, no mark on the map, until the last of the Stone Choir's twelve is found.
  **For the time being** the chart in the shrine's case leads straight here. When Rainshelf and the others are built that chart points to
  Rainshelf, and The Blank's clue goes in two halves on the last two islands: change `complete.text` on the Stone Choir and `clue` on The
  Blank in `src/data/epic.js` (`word` on an island that anybody may sight, `clue` on one that is on no chart). A save that was led here by
  Veilcrown, as the game first had it, keeps its way. Anyone who comes on it
  unled and lands has found it all the same.
- **On foot:** walk quietly. It should be the best ten minutes in VR.

---

### 7. Lanternwell: the island with the fallen roof

*Built (December 2026), in the headset version and the browser game.*

A table of limestone, sheer to the sea in the east, wooded slopes on the other sides, and a cave right through it.

- **Mood:** green and blue dusk with daylight at both ends of it. Never so dark that the walls are lost.
- **The way through:** a valley, the Stair, leads down into *the well* (some 370 by 260 m, hanging gardens, a thread of water falling
  300 m). At its foot the hall begins: 170 m wide, 200 m high, 1,900 m to the sea with one bend; at the bend neither opening lights it and
  the plants do. In the middle a second, smaller opening with a wood under it in a beam of light; then a long bank of gravel by the river,
  and the sea gate, 90 m wide. At the speeds of the three light aeroplanes a steady hand stays 28 m or more from the rock
  (`CaveTests` in the headset's repository). There is room to turn round under the well (a level ring 140 m in radius), nowhere else.
- **Strips:** the table (grass, 520 m at 352 m); *the Gravel Bar* (460 m, in the hall, straight in from the sea gate; no marks, no lights).
- **Life:** bats, which leave the well at dusk in a turning column; swifts in the well by day; butterflies in the light; crabs by the gate.
- **On foot:** from the bar small lights lead upstream to a camp under the trees.
- **Eight hidden things:** the Breathing Hole, the Lantern's Thread, the Low Stars, the Second Lantern (only round noon), the Sea Gate,
  the Gravel Bar, the Lamplighters' Camp, the Evening Smoke (only at dusk).
- **How it is made:** two grounds one over the other. The island's own is a height field like the others'; under it `cave` holds a second
  one, the floor, and the rock between them is a field in space (`src/world/cave.js`: the hall along a path, the shafts, the hanging
  stones). The cells of drawn ground that the hollow goes through are left out, and the rock is a mesh worked out beforehand.

### 8. Winterhark: the fjord that is listened to

*Built (December 2026), in the headset version and the browser game.*

A fjord some seven kilometres long and one and a quarter wide, in a slow S between dark mountains with snow on them. At its head stands a
glacier's front, a wall of blue ice from shore to shore, 80 m high in its middle, that now and then lets a piece of itself fall. Bergs stand aground in the fjord, one
of them worn right through; floes lie between them. Three streams fall from hanging valleys, 300 m at a time. On the only flat
ground, a shelf of dark gravel, there is a strip and a red hut with a horn on its wall: somebody has sat here for years writing down
what the ice says. Seven finds.

- **trough**: a valley cut by ice, round at the foot, its bed under the sea; the walls ease into the old ground.
- **gully**: lines a wall of the trough is worn into, straight down it, and at the foot of each a fan of what has come down.
- **glacier**: ice along a path, higher in its middle, with crevasses, down to a straight wall at `front`. The land map's fourth channel is how much
  of the ground is its ice.
- **ice**: the front's pieces, the bergs and the floes, all standing still, and the lanes no floe may lie in. The front calves every few minutes, never
  within 550 m of the aircraft.

## Veilcrown's twelve

Each is a record in `src/data/epic.js` (`finds`) with a place, a way of finding it, a hint for the atlas, a line of story
and a reward.

| # | Find | Where | How | Coins |
| --- | --- | --- | --- | --- |
| 1 | **Behind the Veil** | between the great fall and the cliff | fly through | 150 |
| 2 | **The Eyelet** | a sea arch off the north-west head | fly through | 80 |
| 3 | **The Whale's Throat** | a sea tunnel through the south-east head | fly through | 120 |
| 4 | **Blindwater** | a lake on a shelf behind the north-east ridge, seen only from above or from the open sea | fly over, low | 60 |
| 5 | **The Thread** | Blindwater's outfall, 457 m straight into the sea | fly past, low | 50 |
| 6 | **The aircraft in the trees** | the south-west ridge, wings still in the canopy | fly over, low | 70 |
| 7 | **Camp Nine** | an abandoned research camp on the crater floor | fly over, low, or walk | 70 |
| 8 | **The Lantern Grove** | the crater's north floor: plants that glow | at night, low | 90 |
| 9 | **The Kettles** | hot pools stepping down a shelf in the southern forest | fly over, low | 50 |
| 10 | **The Keeper's Stones** | a ruin on the islet in the Mere | fly over, low | 60 |
| 11 | **The Rookery** | nesting cliffs on the north coast: the birds go up | fly past, low | 50 |
| 12 | **Widow's Ledge** | a strip on the outside of the eastern rim | land on it | 200 |

All twelve: 600 coins more, and the last page of the camp's notebook, which leads on (for now, to The Blank).

## The Stone Choir's twelve

| # | Find | Where (m from the island's middle, east and south) | How | Coins |
| --- | --- | --- | --- | --- |
| 1 | **The Nave** | from the Door's mouth, heading 130, for 2.5 km | through its four arches one after another, either way, within 150 s | 150 |
| 2 | **The Organist** | (1810, 782), five pipes, the tallest 330 m | close by, below its top | 60 |
| 3 | **The Hollow Heart** | (668, 1599), the widest pillar: a hole from its top, a slot to the sea on two sides | inside, below 460 ft | 130 |
| 4 | **The Rope Bridge** | (396, -503), between two tops at the head of the bay | fly under it | 80 |
| 5 | **The Hermit's Garden** | (1222, 156), a ledge half way down the Lectern's south-west side | close by | 80 |
| 6 | **The Long Sand** | (2600, 1860), beyond the last pillars | land on it | 150 |
| 7 | **The Triplet** | (80, 1050), three arches in line, heading 075 | all three, either way, within 25 s | 120 |
| 8 | **The Fishers' Shrine** | (-868, 1866), a roofed cove on the south arm's inner shore | close by, low | 90 |
| 9 | **The Well** | (1750, -1250), a round hole in the northern arm with the sea in it | over it from 17:18 to 19:24, when the swifts go down | 90 |
| 10 | **The Ship Under the Glass** | (963, 1650), a junk's ribs in 2.5 m of water | right over it between 11:00 and 13:12 | 110 |
| 11 | **The Water That Burns** | (820, 60), between the Lectern and the Nave | low over it at night; the water lights up round you | 100 |
| 12 | **The Drowned Stair** | (540, 690), steps cut in the Nave's tallest pillar, that go on down under the water | close by, low | 90 |

All twelve: 800 coins, and the chart in the shrine's case.

## The Blank's twelve

Positions are metres east and south of the island's middle. *See* means coming near enough to an animal of the kind.

| # | Find | Where | How | Coins |
| --- | --- | --- | --- | --- |
| 1 | **The Longnecks** | the lake's shores and the plain | see (within 420 m) | 80 |
| 2 | **The Callers** | the northern plain (1520, -780) and the south shore | see (330 m) | 60 |
| 3 | **The Ringfrills** | the meadow (820, 2020) and the west of the plain | see (280 m) | 60 |
| 4 | **Off Your Wing** | along the walls by the river mouth | one flies beside you for 2.5 s: under 85 kt, straight | 120 |
| 5 | **The Nesting Shelf** | the northern terrace (-330, -2420) | fly over, low | 80 |
| 6 | **What Lives in the Lake** | the Long Water | see it at the surface (260 m): it dives from a low pass | 100 |
| 7 | **The Black Pools** | behind the south-east ridge (2150, 1750) | fly over, low | 60 |
| 8 | **The Great Prints** | open ground west of the pools (1700, 2420) | fly over, low | 90 |
| 9 | **The Cinderjaw** | its lair (-1760, 1960), or wherever the herds are looking | see (340 m) | 120 |
| 10 | **The Amber Wall** | the south-east wall (2750, 2690); it burns at sunset | fly past | 80 |
| 11 | **The Last Survey** | a glade in the terrace's forest (880, -2760) | fly over, low | 110 |
| 12 | **The Elder Tree** | west of the mountain (-2850, -1550), 170 m high; lights under it by night | fly over, low | 110 |

All twelve: 1,000 coins more. The prints are three metres longer than anything in the valley could make. Nobody explains them.

## How discovery works

It uses the exploration map's four states (docs/MASTER_PLAN_ADDENDUM.md, section 22) unchanged, and adds one thing to it: **finds**.

1. **Rumour.** Landing on Home Key or Gull Rock, the locals talk about Veilcrown: a lead on the map. Older saves get it on
   loading. But you may simply have seen it.
2. **Sighting and charting** as any island; being so high, it is sighted from much further off (its size counts).
   Charting it draws its relief on the atlas, the lakes and the strips you know of.
3. **Finds.** Each is unknown until found. The atlas shows how many an island has, and for the ones not found only a hint, one
   more each time you find something, so the list is a trail and never a checklist with coordinates. A find made is
   marked on the map with its story line.
4. **Clues** lead from one find to another (Camp Nine's notebook gives hints of the Lantern Grove and Widow's Ledge) and, when an
   island is complete, to the next island (a lead on the map once that island is built).

**Rewards** stay inside today's economy: 50 to 200 coins a find, about 1,650 for all of Veilcrown, against 120 + 80 a
new chain island and aircraft at several thousand. The strips themselves are ordinary destinations afterwards: Mere
Strip's difficulty makes it among the best-paying deliveries near home.

## Data and tools

- `src/data/epic.js`: each island as plain data: relief building blocks, rivers, falls, lakes, strips, solids, woods, finds,
  life. `src/world/epic.js`: the small deterministic functions that turn it into heights and water.
  `src/data/validate.js` checks it.
- Height fields can't hold arches, roofs or overhangs. Those are **solids**: chains of balls. The same data gives the
  collision (distance to a chain) and the mesh (a surface drawn round it, with rock noise).
- `node art/scripts/epic/map.mjs <key> out.png [--view=<bearing> --km=<n>]` draws a map or a skyline in a few seconds, so an
  island's shape is settled before the game is opened. `sh art/scripts/epic/sheets.sh` redraws the pictures here.

## Budgets

| | Balanced (phone) | High (desktop) | Quest 3 (both eyes) |
| --- | --- | --- | --- |
| An island's ground | 120k triangles, 60 draws | 260k, 110 draws | 150k, 60 draws (one tile shader) |
| Its plants | 250k, 60 draws | 900k, 100 draws | 600k, 60 draws |
| Water, falls, mist | 25k, 15 draws | 40k, 18 draws | 25k, 12 draws; mist at half the cards |
| Life and finds | 30k, 12 draws | 60k, 20 draws | 40k, 15 draws |
| Making it | in workers; a piece or a few put in a frame | same | jobs |

The far silhouette is one draw: about 30k triangles on Balanced, 120k on High. What Veilcrown really costs is in
`docs/PERFORMANCE.md`: whole frames of 300 to 520k triangles and 105 to 150 draws on Balanced; about 220 to 235 on High, a
little over its budget of 200.

## VR notes

- **Scale is the point.** Nothing sells 450 m of falling water like stereo. Hold the horizon still in the canyon, keep the
  vignette for hard turns only, and let the player stop: the Mere Strip has a bench of flat ground at the lake for it.
- **On foot** (VR has it, the web game hasn't): `walk` spots in the data mark where standing is worth it: the lake shore at Mere
  Strip, Camp Nine, the Lantern Grove, the ledge at the Kettles, the end of Widow's Ledge.
- Overdraw: the falls and mist are layered cards. In VR keep three mist cards deep at most, and fade them out within 40 m.
- Water is one surface with a cheap reflection of the baked height map, no second view: it costs the same in stereo.
- To port: `src/world/epic.js` (heights, water, solids), `src/finds.js` (the rules), `src/life/herds.js` (the animals' behaviour: no drawing in it), the data, then the drawing. The heights and the
  finds have fixtures.

## Creatures

The animals' models, clips and numbers are made by `art/scripts/creature_*.py` (`art/export/quest/creatures/README.md`). Any
authored island can have them, as plain data in `src/data/epic.js`:

- `haunts`: places they go, `{ at: [x, z], r, do: "graze" | "drink" | "rest" | "swim" }`; `trails`: the ways between two of them, which
  are also drawn on the ground as worn earth.
- `herds`: `{ species, n, young, haunts: [...] }`, with `stay: true` for one that never leaves and `hours: [from, to]` for one that is
  only there then. Those that fly have `rings` to circle, those that swim a place and a radius.

How each kind takes things (its nerve, how long it rests, how near is seen) is in `src/data/creatures.js`. On The Blank: two families of
longnecks with young, two big herds of callers and one at the nests, two of ringfrills, stonebows at the tar, two flocks of
dawnrunners, one cinderjaw, nine skysails, three merenecks. A Balanced phone draws 55% of each. Veilcrown has one family of
longnecks at the Mere from 4:30 to 7:30: something tall in the mist, and no word of what it is.

Highshade's Long Cut has a river (`flat`: it lies in its own flats, no banks built up), winding pools for the animals (`woods.clear` keeps
trees off their places) and beds of rock drawn by `world/isleskin.js` (`beds` in `data/isleview.js`).

## The light islands

Three islands with few plants (`src/data/isles/`). 
Each has six finds.

- **Stillwater** (`stillwater.js`): a ring of reef and sandbanks round calm water, with a round hole 320 m across. Thirty islets
  undercut by the sea are six shapes, turned and sized. The closed lake's bed must lie above the sea (level minus depth over 0), or the sea shows in it.
  Its animals are not in its `life` list but in `src/data/reeflife.js` (see docs/ARCHITECTURE.md, "A reef's animals"); eight finds, the last
  two being the schooner (a `shipwreck` prop) and the whale shark (`how: "see"`, seen through the reef's `met`).
- **Palesand** (`palesand.js`): a sand sea. The relief `dunes` (the low ones), over it `erg`: great star dunes, crescents and long crests,
  each a crest line with a hollow side to windward and a slip face to leeward, held clear of the strips, the lagoons and the finds; and `spit`.
  The lagoons are winding waters (a lake with a `path` of [x, z, half width] instead of a `ring`). `woods.green` is the line beyond which
  plants grow of themselves (a belt on the west shore); `woods.rims` and `woods.oases` put palms and bushes round the water. The browser
  draws the sand in two tones with ripples, gravel, salt and tracks (`world/isleskin.js`) and the sand blowing off the crests
  (`render/inland.js`). A find's place is never moved.
- **Skyglass** (`skyglass.js`): the relief `flat`, a dead level plain in a ring of low hills. Its film of water is only drawn (`mirror` in `data/isleview.js`, `render/saltmirror.js`):
  the ground under it is dry land, so one lands on it anywhere. Its salt towers are `solids`.
  Its animals are not in its `life` list but in `src/data/reeflife.js` (see docs/ARCHITECTURE.md, "A reef's animals"); eight finds, the last
  two being the schooner (a `shipwreck` prop) and the whale shark (`how: "see"`, seen through the reef's `met`).
- **Palesand** (`palesand.js`): the relief `dunes`, with a lagoon in each deep hollow at a level of its own. `woods.green` is the line
  beyond which plants grow, here a narrow belt on the west shore.
- **Skyglass** (`skyglass.js`): the relief `flat`, a dead level plain in a ring of low hills. Its film of water is only drawn: the ground is dry land.
- **Hacklestone** (`hacklestone.js`): a `table` with canyons (`cut`, `near: 190`) and some 950 standing rocks (`rocks`, models in the headset game, `world/needles.js` in the browser). Lay it out again with `node art/scripts/epic/needles.mjs`, which writes `hacklestone-rocks.js`; `needlemap.mjs` draws a map of it.

`life` entries that move `still` are fixed things (cactuses, fence posts, heaps of salt); `line` puts each one so far from the last.

## Order of building

1. Veilcrown (built): the data model, tools, inland water, finds, atlas.
2. The Stone Choir (built, after The Blank): rows of gates, things that are there at an hour, stones that hum, scanned rock.
3. The Blank (built, before the Stone Choir): the herds, the sound of the forest, an island on no chart.
4. Emberhorn (built).
5. Winterhark (built).
6. Lanternwell (built).
7. Rainshelf (needs the cloud sea), Longsorrow (needs funnelled wind).
