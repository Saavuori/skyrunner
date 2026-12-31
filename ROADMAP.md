# Sky Runner roadmap

The direction: somewhere between a polished arcade game and a light bush-flying simulator. Make it more immersive before making it bigger: beautiful islands, convincing handling, satisfying short-field flying.

Rules for every step:

- Keep a playable game at every stage, and keep old saves working.
- Graphics scale from *Low* on phones to *Ultra* on fast desktops; measure before adding an expensive effect.
- Physics gives the same result at any frame rate (`tests/flight.test.js` checks it).
- Every change to the flight model comes with a flight test.

## Your aeroplane in the lake (31 December 2026, version 179)

- **Low over a still lake** (under 60 m, *High* and *Ultra*) your own aeroplane is now mirrored in it, floats, colours and registration: seen from below, lit by what comes back off the water, broken by the same ripples as the hills, gone where the water is rough or running. In the chase view it leaves the bottom of the picture above some 6 m, as it would.
- Not yet: the other players, the lamps, the propeller's disc, the sea and the lagoon.
- Its cost was measured with the mirror switched on and off in one page; comparing two pages had shown a millisecond of the card's time that was not there. The card pays nothing; the processor some tenths of a millisecond while low over a lake.
- For the headset game: nothing to port (only drawn).
## The phone's cards and buttons (31 December 2026, version 178)

- **Swipes:** a swipe that began on a button did not scroll the card it was in, so parts of the settings and the pause card could not be reached by touch. It does now (`style.css`); the flight's hold buttons are as before.
- **Upright:** all five settings tabs and all five buttons over the menu fit a narrow screen; the Map button was half off the edge.
- **Sideways:** the aircraft being chosen is shown, the pause card fits, and the menu's buttons are 40 px tall.
- **The smallest phones:** the distance and height no longer lie on one another in flight, and the menu's arrows clear the names.
- **Small things:** the loading cover's words no longer show through the cards, and what was under 40 px to press is 40.

## Cliffs where you see them, version 176 (31 December 2026)

- On *High* and *Ultra* the islands' steep faces were drawn up to 5 to 10 m further out than the ground that is hit, so one flew through rock that was plainly there. On faces of 60 degrees and more the drawn rock is now moved back into the hill, its shape unchanged: 95 places in 100 stand less than 1.5 m out (before: 5.4 m). Faces of 40 to 60 degrees are only partly moved (4.5 m), and gentler slopes are as they were. The hollows lie up to 6 m behind what is hit. What is hit, the physics and the places are as they were (`world/relief.js`, `HELD` in `data/surfaces.js`).
- A first try that also squeezed the outward rock to 1.5 m was truer and was not taken: the bluffs at the water turned into smooth slopes.

## No empty view as the menu comes (31 December 2026, version 175)

- At the menu's first moment the view behind it, not yet made, could show: a green or grey nothing before the picture came. The loading screen now stays until that picture is ready, 3 s at most; and when one picture gives way to the next, the old one stays at full until the new one covers it, where both used to fade at once and let the view through (`src/ui/title.js`).
- Version 156 let only a few island and terrain jobs be open at once in flight. Measured over four take-offs with the limit and four without: no difference (p95 of the roll 26.1 ms both, from 10 to 45 s 19.5 and 19.4). The claim of 156 that it smooths the start did not hold, and the code is gone. Other islands' maps still wait until the aircraft is up (`src/world/load.js`).

## Numbers without touching the save, version 174 (31 December 2026)

- `computeSpec(plane, upgrades)` (`src/progress.js`) gives any aircraft's mass and flight numbers without reading the save; the fleet's comparison uses it, where it used to swap the aircraft flown and swap it back. The same numbers.
- Small things: a doubled field in the flight state, `VERSION` in the nine island files (checked), discovery's hook for the generated world made plain. Nothing changes in play.

## The flight model on its own, version 172 (31 December 2026)

- `src/flight/` no longer imports the game or the renderer: it loads and steps in Node with no page and no graphics card. A crash or a message is handed to `heard` (`flight/physics.js`), which `src/tick.js` fills; it happens at the same instant as before. Nothing changes in play, and no number of the flight model changed.

## Float spray and wakes, version 170 (31 December 2026)

- **The body of a splash:** pieces of thrown water from a picture made here by a script from noise: an atlas of four throws through four stages, sheet tearing to threads, beads and drops, with coverage, lean and thickness in its channels (`assets/splash/spray-atlas.webp`, `art/scripts/spray_atlas.py`; thanks to the animator for it). `src/render/splash.js` draws it; a stand-in worked out in code is used if it fails to load.
- **Fan by speed:** a low churn at the bows, then a low fine fan to the outside at each float's step, then a longer flat tail, with fine drops at the edge (`src/data/touch.js` FLOAT_SPRAY). Seen from behind a piece is never longer than its way on the screen. The chines' and a wing tip's spray use the same; `src/render/effects.js` is gone.
- **Wake:** two tracks of torn, grainy foam, one behind each float, running together further back, on a narrow strip of its own that rides the sea's waves (`src/render/wakestrip.js`), in place of white lines; the sea's own shader is unchanged.
- Spray is lit by the day's own light and catches a low sun (this also changes the wheels' water spray).
- Both new shaders are made under the loading cover (`src/render/warm.js`).
- Judged from the chase camera, which the game is played in, as well as from the side.
- Cost, a float run at 30 kt: see the pull request.
- Later: the splash a little fuller from the side; two grey wisps beside the wake on Low; the spray at 45 kt from behind still has a few lumps; foam and splash a little brighter at low sun.
- For the headset game: the spray's and the wake's numbers.

## No freeze at take-off (31 December 2026, version 169)

- The picture stood still for about a second, on the ground and some 11 s after lift-off, in about half the flights from Veilcrown. A rock or a stretch of ground outside the view but inside the sun's shadow box was drawn into the shadow map and counted as drawn; at its first look in the view its shader, 300,000 characters, was made the way that holds up everything. Drawn on screen and drawn into a shadow map are now kept apart (`src/render/engine.js`), so the first look waits for the shader as every new thing does.
- `__sky.pipes.sync` and `gone` count what holds the picture up or leaves something out after the cover; the flight test holds the first to none.

## No grey patches on the sea (31 December 2026, version 166)

- On *High* and *Ultra* the open sea carried flat grey patches with hard edges: the clouds mirrored in it since 163, read along rays that jump hundreds of metres from one pixel to the next. A softer read still showed edges, so the sea has no clouds in it again; the lakes keep them.

## Living trees (31 December 2026, version 165)

- **In the wind:** trees and palms stood rigid while the grass beside them moved. Now the trunk leans a little, gusts run through the wood pushing one crown after another, and a palm's fronds nod, quicker than its trunk and out of step with each other. Next to nothing in calm, twice as much at 20 kt as at 8 kt, with a ceiling; shadows stand still.
- **From above:** a far tree was an upright card, edge-on from over it, and a wood under the aircraft thinned to a fan of strips. Each has a second card lying at its crown, with the picture from above, which comes in as the view steepens; narrow crowns are widened so that the wood stays as full as seen level.
- **The ground's noise:** the third noise the big islands' ground reads was a constant; it is noise now.
- **No more stripes on Low:** on *Low* and *Medium* the green ground seen from the air no longer carries a lattice of light and dark lines at any angle.
- For the headset game: nothing to port (only drawn).

## Ragged cloud bases (31 December 2026, version 164)

The clouds' undersides lay on one ruled line. Their base now wavers by a hundred metres and more, lobe by lobe, and the
fine steps through a cloud are coarser, which pays for it. Nearly set, the evening clouds take their pink and violet in
larger shares, not in small blotches.

## Surf on Low, and the birds in fewer draws (31 December 2026, version 164)

- On *Low* the shore seen from the air carried a dashed white line with hooks in it, like road paint: the gaps of the surf are cut by a noise that comes round every few tens of metres. From 300 to 900 m each gap's mean now stands for it. No texture read is added.
- Flocks of one kind that differ only in where they are and how many are one mesh and one draw (at Veilcrown 66 flocks in 12, at Emberhorn 57 in 6): each still stirs and rises by itself. Not on *Low*, where the merged meshes sent far more triangles for a few draws saved.

## Light on the water (31 December 2026, version 163)

- **Your shadow on the water:** open water takes none from the sun's shadow map, so there was nothing to judge height by when skimming or landing on it. The water now draws the aeroplane's shadow itself, laid along the sun's rays, sharp at the surface, softer and paler with height, gone by 150 m; the nearest three other players' too. Where the bed is seen through the water, the bed's own shadow stands alone.
- **Clouds in calm water** (*High* and *Ultra*): the sea and the lakes mirror the cumulus, fading where the water is rough or far.
- **Mountains before the sun:** no glitter or glow of it on the sea at their foot.
- For the headset game: nothing to port (only drawn).

## Water that stays true (30 December 2026)

- **Rivers:** their foam was carried at each place's own speed times the clock, so after some minutes rows had slid far past one another and the streaks and lace were squeezed to bands. It is now told by how long the water has been on its way (`src/world/watershape.js`), as the falls' is.
- **Pause:** rivers, falls, lava, mist, smoke and the floats' spray stop with the game.
- For the headset game: the travel time for rivers.

## No lattice on the green slopes (30 December 2026, version 159)

- On *Low* and *Medium* the green slopes seen from a few kilometres off carried a regular lattice of light lines, like graph paper: the noise of the forest's crowns repeats every 31 m. Far off (700 to 2000 m) its mean now stands for it. No texture read is added.

## The evening sky (version 158, 30 December 2026)

- The great cumulus stay as the sun goes down (the change-over to the small ones is gone): from 34 degrees of sun cream on the crests, gold at 10, peach and rose at 5, folds blue-violet, no thin pale outlines.
- Shafts of light are still to come.
- For the headset game: nothing to port (only drawn).

## Names that can be read (30 December 2026, version 157)

- Flying together, the others' names no longer lie on one another or on your own aircraft, are sized by the screen and have a soft dark edge; beyond 1 km they are smaller. At most four on a phone, eight on a big screen.

## Fewer jolts after take-off (30 December 2026, version 156)

- A rock or a cave's spray of an island too far to be seen was drawn for one frame before being hidden, and its shader was put together for that frame (86 to 154 ms). What arrives is now put in before the frame's look at what is shown.
- The take-off's first half minute was slow: thirteen and more workers on a six-core machine. In flight only a few heavy worker jobs are open at once (`src/world/load.js`), and another island's maps wait until the aircraft is up, the nearest first.
- No shader is made on the take-off roll. The land map is cut up as it is asked for. The rock of an island flown towards is made ready at a calm moment.
- Measured at Veilcrown's take-off, one pair: the ten longest frames 77 to 41 ms on average, the longest 177 to 73 ms, shaders built in flight 12 to 6.
- Correction (31 December): measured 4 and 4, the limit on the workers' jobs made no difference; it was taken out.

## No furrows on the open sea (30 December 2026)

- Far off, the sea showed straight dark lines running to the horizon like a ploughed field: the picture of the longest ripples repeats every few hundred metres. The ripple pictures are now bent a little over some hundred metres so that no row stays straight, far off the longest ripples partly go over into a plain sheen, and cat's paws, drifting patches of rougher, darker water some hundred metres across, break up the rest (`src/render/sea.js`). The waves, and what wheels and floats meet, are unchanged.
## Dolphins beside you (30 December 2026, version 153)

Over Stillwater's lagoon the dolphins now go with the aircraft, ahead and to the side, leaping as dolphins do with a wake behind each, cross in front once, and turn off with a high last leap; their spray stays where it was struck. A meeting at the surface is looked for in many places before it is given up, so that mantas breach and fish burst out also beside a sandbank or the strip. On Low each shoal has more fish.

## Low: shallows with a colour, not a white sheet (30 December 2026)

- On *Low* a flat beach's shallows (Palesand's) were a blank white sheet: the flat sea's froth is not torn into lace, and it lay everywhere the water was thin. Froth on *Low* now comes with a wave only; past some 30 cm of depth the island's own water colour wins over the sand; the water thins to nothing at the edge (`src/render/sea.js`). The dunes' islands have the dark wet strip along the water on every tier (`src/world/isleskin.js`).

## Far islands are no white smears (30 December 2026)

- A pale island some 10 km off was a flat white band on the horizon: the haze, mixed into light sand. In clear weather the haze on an island is now thinner in the middle distance (`thin` and `band` of `FAR` in `src/data/isleview.js`: from 4 to 15 km dark ground keeps about two thirds to five sixths of it (more at its foot, so an island sits in the air), pale sand and snow half, and sand is warmed a little; the cloud banks and mists keep all of theirs), and is what it was by 25 km, so nothing appears differently at the horizon. The sea and the sky are unchanged.
- For the headset game: the same two numbers, if it draws its far islands with this haze.
## Hacklestone's two cut mounds taken out (30 December 2026, version 151)

The two terraces levelled for goats (version 148) looked from the air like cut steps: a flat-topped mound by the strip and a sharp-edged slab in the court. Both are gone, with the goats kept on them. For the headset game: `src/data/isles/hacklestone.js` has no `bench` terraces, `keeps` or bare ground there any more (the determinism fixture is unchanged).

## Shorter jolts in flight (30 December 2026, version 150)

- Shaders of the islands, their animals and the ground cover are put together under the cover before a flight (`src/render/warm.js`; what can be met later registers in `warmList`), not at their first look in the air, and every island's lakes, rivers, mists and cloud banks share one material, so the second island needs none written (`src/render/inland.js`). Measured over three take-offs from Veilcrown: the ten worst frames about 15 % shorter. Foam, splashes, fountains and cave spray of islands past 6 km are no longer worked out. The record line no longer re-reads the stored records five times a second, and the browser's number formats are loaded at the start.
## The sky (version 149, 30 December 2026)

- **Cumulus of several kinds** by weather and place: small and flat, middling, and tall ones built of a few great round heads with grey bases; groups that go slowly round each big island, and great towers far off (`tall` and `towers` in `src/data/weather.js`). The showers' deck is softer.
- **Low sun**: between 34 and 24 degrees of sun the new cumulus thin away and the small ones of before come in (their evening light, and shafts of light, are a task of their own).
- Softer cloud shadows; inside a cloud white with passing wisps; a low island's lens-shaped bank is now the clouds' own (Low keeps the bank).
- For the headset game: nothing to port (only drawn).

## Animals come your way on more islands (30 December 2026, version 148)

The director of meetings now also brings herds on Lanternwell (boar), The Blank (long-necks and horned ones), Skyglass (wild horses, pale or black) and Palesand (camels), with The Blank's dinosaur herds and the open valleys made for them. Boar, goats, tortoises, horses and camels are drawn up to 1.6 times their size far off (true size within 60 m), so that they can be made out from the air. Hacklestone and the other wooded places are left to the birds; Winterhark, Stillwater and the Choir have no herd animal of their own. The headset game must take over the changed island data (`tests/fixtures/determinism.json`) and may want the same far size (`SEEN.small`).

For the headset game, what 148 changed in the shared data (all deterministic unless said):
- `src/data/epic.js`, The Blank: the dinosaur herds rewritten (hue, size, calves, spread), six meeting places with their haunts, `grazed` and `vistas`, new trails; `src/world/epic.js` (`inVista`: no woods on a vista) and `src/world/epicgen.js` (grazed and trodden ground, no lone tree or tall plant in a vista).
- `src/data/isles/lanternwell.js`: long valleys (woods.glades), haunts, kept groups, fallen logs, trails. `src/data/isles/hacklestone.js`: two levelled terraces (`bench`), the goats kept on them, bare ground (taken out again in 151). `src/world/epicgen.js` also places an island's `logs`.
- `src/data/creatures.js`: dinosaurs' coats, scales and steps; `GROUPS.blank` with `walks` (`src/life/variety.js`: those groups keep the rounds the island's herds walked, and `keeps`); `SEEN.small` (far size of the small kinds, drawing only).
- `src/data/encounters.js` (the director's numbers; not deterministic, every flight differs).
- `tests/fixtures/determinism.json` recorded anew.

## Stillwater's lagoon alive (30 December 2026, version 147)

The owner: "the lagoon looks still quite dead, there should be plenty of life in the corals". Shoals of every size over the lagoon (hundreds of glints and dark slivers in one changing shape, parted by an aircraft going over), meetings under the water beside the usual ways (mantas in file, rays, turtles, sharks, dugongs, a whale shark), meetings at the surface brought to the pilot's way by the director (mantas breaching, a boiling feeding ball with plunging terns, dolphins, fish bursting out), flamingos, ibises, terns, seals and crabs on the white banks that go up as one comes, and the coral gathered into larger reefs. Home Key's bay has the shoals too. All of it moves in the shaders; one draw a kind; some 55,000 triangles (`src/world/lagoon.js`, `lagoonview.js`, `lagoonshows.js`, `pool.js`, `src/data/lagoon.js`).

## Animals come your way (30 December 2026, version 141)

The owner: "where are the animals?". Herds at fixed places are missed: players turn, climb and fly valleys. A director (`life/encounters.js`) now sets a group down beside the way the aircraft is going, on open ground where it will be seen from the pilot's height, never where it could be seen appearing, and has it run along; well behind, it goes back out of the world. Veilcrown (stags, buffalo) and Highshade (zebras, giraffes, elephants, hippos) first. Highshade's flights meet a group every half minute to a minute; Veilcrown is mostly forest and meets fewer. Other islands' animals, dinosaurs, the sea and the birds come later, the last two as plug-ins.


## Birds, part 2, and up from the crowns (30 December 2026, version 146)

- Hornbills, bee-eaters, hoopoes, falcons, swifts, skuas, swans, and at dusk owls and nightjars. Swifts tear round in tight parties, skuas chase puffins and terns, the nightjar hunts low in zigzags.
- Over the woods of Veilcrown, Lanternwell and The Blank macaws and hornbills burst from the crowns ahead of the aircraft, when the director of meetings gives the birds a turn (`src/world/birdflocks.js`). Lanternwell and The Blank run a director for this alone.
- Flocks over woods flew 14 m over the ground, inside the trees. Each now flies as high as its whole way round asks.
- White birds keep their light on their shaded side.

## Fly together, step 1: see each other (30 December 2026, version 154)

- Up to 100 players in one sky through a small server of our own (`server/`, `docs/MULTIPLAYER.md`): aircraft, names, distances, dots on the maps, *Start beside*. No collisions, chat or accounts. Off until joined; without it the game plays as before, offline too.
- For the headset game: nothing now; `src/data/net.js` and the message format if it should join later.


## Coasts (30 December 2026)

- **Each island's own shallows.** The turquoise over the sand was one colour everywhere. Each island now has its own (`water` in its data), and some their own bed under it (`seabed`): grey-green over Winterhark's grit, dark over Emberhorn's black sand, milky off Lanternwell's limestone, pale off Palesand.
- **Wet sand.** On every sand beach the sea runs up and drains back, and leaves the sand dark and shining, with a thin rim of froth (`swash` in `src/render/clearwater.js`).
- **Stillwater** at noon: the sand under its clear water is a little darker, so the shallows are not washed out to white.
- For the headset game: the islands' `water` and `seabed`, the wet sand.
## Animals come your way (30 December 2026, version 144)

The owner: "where are the animals?". Herds at fixed places are missed: players turn, climb and fly valleys. A director (`life/encounters.js`) now sets a group down beside the way the aircraft is going, on open ground where it will be seen from the pilot's height, never where it could be seen appearing, and has it run along; well behind, it goes back out of the world. Veilcrown (stags, buffalo) and Highshade (zebras, giraffes, elephants, hippos) first. Highshade's flights meet a group every half minute to a minute; Veilcrown is mostly forest and meets fewer. Other islands' animals, dinosaurs, the sea and the birds come later, the last two as plug-ins. Veilcrown has new long openings beside the ways and the river (`src/data/epic.js` woods.glades), so that more places are open for them; `tests/fixtures/determinism.json` is recorded anew, and the headset game must take over Veilcrown's glades.

For the headset game, what 144 changed in the shared data: Veilcrown's new long openings (`src/data/epic.js` woods.glades) with `tests/fixtures/determinism.json` recorded anew, and the new `src/data/encounters.js`.

## Birds of colour and habit, part 1 (30 December 2026)

- Macaws, pelicans in lines, scarlet ibises, frigatebirds, diving terns, storks and vultures circling in warm air, puffins, cranes in skeins, egrets by the river horses, an albatross that glides beside the aircraft and a starling cloud over Home Key at dusk (`src/data/birds.js`). A flock goes up off the end of every strip.

## Two edges one saw (30 December 2026)

- **Round the standing rocks** (the Stone Choir's great pillar) a many-cornered line lay on the sea. The bounced light and the thin shadows were worked out on the water from the ground under it, which is drawn in cells only where the sea is not too deep. The sea now hides what it covers from them (`albedoOut` in `src/render/post.js`).
- **Winterhark's north-west wall** had a thin slit from top to bottom with the sea showing through: a coarse tile of ground beside a fine one. The tiles' skirts now reach down to the lowest of their edge near by (`src/world/epicgen.js`).
- For the headset game: the skirts, if its tiles have them. The tile digests in `tests/fixtures/determinism.json` were recorded anew: only the skirt vertices hang lower (ground vertices, normals, triangles, heights and placements are as they were).
## Far animals keep their fur (30 December 2026, version 141)

- Far off, an animal's colour now goes to a set brightness instead of being multiplied: on dark ground never more than 1.35 times its own, nowhere lighter than 0.45 (linear), and brightened coats gain no colour. The pale-gold stags no longer burn orange; their tint is tawny. Grazing clumps stand a little wider.
- For the headset game: the same rules, if it draws them (`SEEN`, `TINTS` in `src/data/creatures.js`).

## Clear meadows (30 December 2026, version 139)

- The open meadows are no longer strewn evenly with bushes the size of an animal: what grows there stands in clumps, with 150 to 300 m of clean grass between, and along the water; there are about half as many, no rust or orange ones, and lone trees come three to five together. The grass is calmer (longer waves of tone, less speckle), and there are no red flowers in the open grass, so that an animal stands out.
- For the headset game: the same rules (`buildWoods` in `src/world/epicgen.js`, the grass in `src/world/epicland.js`); `tests/fixtures/determinism.json` is recorded anew.
## The pillar of fire at sunset (version 138, 30 December 2026)

- With the sun low behind a mountain, its glow in the haze stood before the land as a broad orange column. The haze's glow is now spread over a wider bearing, and wider yet where the land stands between the eye and the sun (`uSunOpen`, looked at twice a second in `world/weather.js`). The sky itself is unchanged.
- For the headset game: nothing to port (only drawn).

## Places for the herds (30 December 2026, version 139)

- Lanternwell: three long open valleys along the way one flies, a path along each, fallen giants, boar and deer.
- Hacklestone: two broad pale terraces, beside the strip and at the court's entrance, with goats on them. Strips and gate openings are as they were.

## Herds that differ (30 December 2026, version 137)

- The herds are no longer copies of one another: very uneven groups (lone animals, families, great gatherings of a hundred and more), in shapes and
  doings that differ between neighbours, grown ones and young of different sizes, a few colours of each kind, and a fright that takes the nearest first.
- The great gatherings stand in the open near the usual ways; zebras are larger, stand close and raise dust; deer share Lanternwell with the boar,
  goats Emberhorn, horses Highshade.

## The Blank's dinosaurs (30 December 2026, version 137)

- The great animals are at the largest of their kinds, and walk the slower for it (`SPECIES` in `src/data/creatures.js`): long-necks `scale` 1.45 (33 m long, 15 m high), their young 1.6 (13 m), duckbills 1.55 (13 m), three-horns 1.37 (10 m), armoured 1.45 (9 m), hunter 1.3 (14 m); runners are drawn 3.6 times as far (`far`). Every kind has two `coats` and each herd a colour of its own (`hue`).
- Six meetings along the way from the runway, each on open ground 60 to 140 m beside it, with quiet stretches between: a long-neck family, duckbills, three-horns, a lone old giant, a pack with a hunter, a great gathering (`meet0` to `meet5` in `src/data/epic.js`); herds may give `spread`, `calves`, `hue` and `size`.
- Short pale grass with trampled pieces where they graze (`grazed`), glades where the forest hid them, and lines of sight kept free of trees from the way to the herds (`vistas`, `inVista` in `src/world/epic.js`); the dinosaurs are paler, so they stand out.
- For the headset game: all of the above; it copies these numbers.
## Animals seen from the air (30 December 2026, version 136)

- From 100 to 400 m an animal's tone moves away from its ground's (darker on light ground, brighter on black), its hue gets stronger, it has a third less haze, it is drawn up to 1.35 as large, and its soft shadow reaches 1500 m, longer and darker (`SEEN` in `src/data/creatures.js`). Near by nothing changes.
- For the headset game: the same rules, if it draws the animals.

## Home Key's little reef (30 December 2026)

Version 135.

- Off the north bay the water is clear over a shelf of sand and coral, with two shoals, turtles and rays. Drawn only: the sea's real bed, the waves and the flying are as they were.
- By the start, what one can fly into (terminal, shed, flagpole, parked aircraft) now stands 42 m or more from the strip's middle line, and is solid.

## The dolphins' leap (30 December 2026, version 134)

The owner saw dolphins "jump backwards". By numbers no swimmer ever moved tail first; what was wrong was the leap itself: a slow (3.7 to 4.5 m/s) clip of four seconds, arched and turning over above much the same water. It is a throw now: out at 42 to 55 degrees, 1.7 to 2.5 m high, about 7 m over the water at 5 to 5.5 m/s, the nose along its way, in nose first with the larger splash, and on at the same speed; a low roll that shows the back, and seldom a high one with a half roll. Two or three go one after another, only the way the school goes.

## The start screen browses the islands (30 December 2026, version 133)

The owner: the home screen should be browsing the epic islands, choosing one of them or home, and then the vehicle. Done as two steps over one full-screen picture: places first (Home Key first), aircraft second, one main button on each. The scrolling list and the cards at the side are gone from the menu; small islands and practice strips are reached through the map.

## Lanternwell's fall (30 December 2026, version 131)

- The fall drops free down the well and breaks into mist, in place of a hard white line.

## Emberhorn's empty stretches (30 December 2026)

- The long forest legs of the way round Emberhorn now pass two fields of young black lava with ferns in the cracks, two fumarole grounds with standing steam and a black sand delta by the Red Road.

## Blue stripes up Winterhark's cliffs (30 December 2026)

- Where Winterhark's cliffs stand in the sea they had upright blue-white stripes, like a bar code. The land map (`src/world/land.js`) wrote "half ice" for every point under the sea, and that half bled up the cliff, one texel of the map wide, and was drawn as glacier ice. Under the sea there is now no ice, and on Emberhorn nothing burnt. On the north shore, where the ice cap itself ends in a sheer drop to the sea, the last twenty metres of the brink are now rock (`frozen` in `src/world/epic.js`): half ice on the brink striped that wall too. The melt holes in the glacier stay ice to their floors.
- For the headset game: both rules, if it draws from the land map.

## Mouths, shade and runway lights (30 December 2026)

- **River mouths** were a straight tongue between two walls into the sea. The banks now end at the shore, a bar of sand lies across one side and the water widens and fades into the sea. One rule for every island; the ground there moved (the stored determinism values did not).
- **Cloud shadows** have softer edges and are mild and blue on white salt, sand and snow.
- **Pale boxes** round the runway lights and glows are gone.
- For the headset game: the mouths' rule (`compile` in `src/world/epic.js`).

## Where it stands

Much of the "next level" list is already in the game:

| Area | Already there |
|---|---|
| Rendering | Physically based materials, filmic tone mapping, image-based light from the sky, soft sun shadows |
| Sea | Waves simulated from the wind and weather (drawn, ridden on floats and heard from one model), Fresnel sky reflections, sun glitter, whitecaps, shoaling and lee, see-through shallows |
| Flight model | Lift from angle of attack with a stall and post-stall drop, induced drag, ground effect, controls that go soft when slow, propeller wash over the tail, P-factor and torque, adverse yaw, gusts and wind shear near the ground |
| Physics loop | Fixed 240 Hz steps, with the plane drawn between them, so the result doesn't depend on the frame rate and motion is even at any refresh rate |
| Landing | Sprung gear with a hard stop, sink-rate grading, wheel brakes, nosewheel steering, PAPI and approach guides |

## Bats, boars, horses and camels (30 December 2026)

Version 125.

- **Lanternwell:** some 3,600 bats pour out of the great well at dusk in one long smoke, and families of wild boar with striped piglets live in the meadows off the strip and toward the well.
- **Skyglass:** herds of wild horses on the salt, galloping from a low pass, splashing the film and mirrored in it. **Palesand:** camels on the flats and a file of them walking a long crest. **Hacklestone:** eagles over the blades and round the great tooth.
- **Winterhark's colony is cheaper:** far penguins live every fourth step and cast no shadows.
- **To port to the headset game:** the models (boar, piglet, horse, camel), their species and herd entries (`file` and `rest` on a herd), and the bat model.


## Home Key is a home (30 December 2026)

Version 122.

- **The start:** a terminal, a shed, drums, parked aircraft, the home flag, mown grass, palms and flowering borders.
- **A north bay** to take off towards: bungalows over the water joined by jetties, a bar at the end of its own pier, moored boats, a yacht and a fishing boat under way with gulls behind it, a school of dolphins off the climb-out.
- **Life ashore:** a games field, washing, kites, flowering gardens, paths, a chapel on the knoll, palms along the water, blossom inland and woods up the bare hills.
- **The harbour** in the south-west: two more jetties, stilt houses, boats, nets, and a lighthouse with a turning lamp; the tower has a red light.
- Heights, the strip, the places to come upon and the challenges are as they were; everything stays under the approaches (`tests/homekey.test.js`).


## Hacklestone, not a comb (30 December 2026)

Version 120. One grey stone in straight parallel rows.

- Lanes that wind, merge and are cut across; a round court 500 m over round one tooth three times the others' height; a sunken garden with a
  pool; a slot to the sea; three needles' eyes; every blade leans its own way; stone cool in the depths, warm and gold high up, moss and
  hanging green low down.
- **The gate run is new** (challenge version 2, sixteen gates, about 2.5 km): out of the garden, through an eye into the court, round the
  tooth, down into the gorge and out to sea. The old results stay on the board under version 1; the computer pilots flew it anew.
- Laid out by `art/scripts/epic/needles.mjs`; strips and the seven finds as they were. The headset game needs the new rock list and the kind "eye".
## The great sights made whole (30 December 2026)

## Each strip in its own ground (30 December 2026)

- **The unpaved strips of the big islands** are laid in what they lie on: black ash on Emberhorn, packed snow and gravel on Winterhark, red earth on Highshade, coral sand on Stillwater, pale sand, salt crust, stone or worn grass elsewhere. Two ruts where the wheels run, wider and darker where they touch down, and edges that fray into the ground round them (`world/stripskin.js`, numbers in `data/isleview.js` `runway`).
- Mended on the way: the strips that had been coloured from the ground round them came out washed out, because the colour was taken as linear with three's colour management off.

## Hammerheads and flying fish (30 December 2026)

Version 118.

- **Lanternwell's cave** (`world/caveview.js`, `world/cavelight.js`): limestone in beds with wet streaks, lit from the openings by the way each face looks; a still black lake the length of the hall that mirrors the roof holes and drips rings; shafts of sunlight with dust in them, the patch the sun lays on wall and floor, creepers hanging from the lips; puddles and stones on the dry floor. The flying width is as it was. The lake is wider water in the island's data, with fallen blocks standing in it.
- **Winterhark's glacier** (`render/icecliff.js`): a broken cliff with blue clefts, pillars, notches and leaning towers, meltwater mouths, fallen ice at its foot, and a fall every minute with a splash and spreading foam. Its line is the ground's own (`iceFace`, `iceNotch` in `world/epic.js`).
- **Hacklestone's fallen blades** are arches of rock with legs down into the walls and teeth along the crown (`world/needles.js`, drawn and hit from the same shape).
- **The Blank's tar** is black and glossy, heaves in slow domes, has a dried rim, old bones in it and a skin of splashes and plates round it.
- **Palesand's ship** has sand drifted against her.


- **A school of 64 hammerheads** (half as many on Low) mills round over pale sand 900 m from Stillwater's strip, larger than life, readable from 60 m and above.
- **Flying fish** burst out of the open sea beside an aircraft that skims it low and fast, skim over the waves trailing little splashes and dive back.
- **Stillwater's strip** looks like where it is: a runway of white coral sand edged with lumps of coral, palms and beach grass in groups, a stilt hut with its canoe. Green turtles are half as large again.
- Stillwater's strip keeps its own colour when the airfield models arrive (it turned brown).


## Waterfalls (30 December 2026)

Version 115.

- **The falls** were flat blue sheets leaning on the cliffs. Now white, broken water that follows the rock down, jumps off ledges and fans into strands falling at two speeds, narrow at the lip and wide at the foot; mist where it strikes, foam and surf on the water at its foot, the rock round it wet and dark. The Veil, the Thread, The Blank's and Winterhark's falls, and the one in Lanternwell's cave.
- **The rivers** read as sandy tracks with white stripes. Now green-blue pools and broken white riffles in turn, stones along the banks and in the shallows, and foam that goes with the current. Every island's rivers (one material).
- For the headset game: `fallShape` (`src/world/watershape.js`), the falls' material and the running water's.

## Highshade, a canyon to fly (30 December 2026)

Version 114. The island was one look everywhere: yellow ground, the same umbrella tree evenly spaced, gorges like grey quarry walls.

- **The Long Cut** is deep and winding all the way to a sheer bay at its head with a fall of 265 m: beds of rock of very different thickness
  with faults, varnish and scree; three more arches' worth of stone to fly under (two new ones); a river that swings from wall to wall, broad
  pools for hippos, and a braided mouth with reeds.
- **On top:** groves apart from one another, open plains of gold, red earth and sage, single giants and one enormous tree.
- Strips, finds, names and saves as they were; the `epic` part of `determinism.json` is recorded anew.
- For the headset game: Highshade's data, lakes with a `path`, rivers with `flat`, the woods' `clear`.

## Skyglass, the mirror (30 December 2026)

Version 113. The island promised a mirror and showed white salt: the film of water was only the salt's material made smooth, still half
as bright as dry salt, so its own white swamped a faint reflection of a blurred sky without clouds or hills.

- **A real mirror** (`src/render/saltmirror.js`): sky, cirrus and cumulus (from the cloud field), the hills (the relief map), and, drawn
  again where their images are seen, the aeroplane, the salt towers and the flamingos. No second render of the scene. Low has sky and clouds.
- **Salt towers** in four stands (solid), **brine pools** pink and green along the rim, salt flats' hexagons large enough to see on the dry parts,
  **spray** off the wheels in the film.
- Strip, finds, names and saves as they were; the `epic` part of `determinism.json` is recorded anew (the towers are solid).
- For the headset game: the towers (data), its own mirror. Wild horses have room at [2600, 200] and [-300, 2800] from the island's middle.



## Flamingos in their hundreds (30 December 2026)

## Beams, blossom and far palms (30 December 2026)

Version 110.

- **The landing beams** were two opaque poles, 20 m and 10 m thick, across the view when one was near. Now slim soft shafts a few pixels wide at any distance, fading upwards, gone within 600 m of the eye and whole beyond 1.7 km; the lead-in lights on the ground show the way close in.
- **Trees in flower** were flat pink blobs. Now blossom on about half their leaves, in clumps, softer in colour, keeping the leaves' light and shade; the far pictures the same.
- **Far palms** were crowns floating over the sand, their trunks averaged away in the far picture's smaller copies. A trunk now stays at least a texel wide in every copy.

## Palesand, a place to fly to (30 December 2026)

Version 113.

- **Skyglass and Palesand** have their flamingos: long standing bands on the salt film and out in the lagoons' shallows, some 1,700 in all, pale rose with crimson under the wing. An aircraft near sends a flock up one bird after another into a long winding ribbon, and the salt mirrors it. A new model with wings (`islemodels.js`), `ribbon`, `band` and `wade` on a `life` entry.
- **To port to the headset game:** the three new fields of a `life` entry and the model.

## Penguins and orcas at Winterhark (30 December 2026)

Version 112.

- **A colony of some 700 emperor penguins** by the gravel strip's north end and on a floe off it, with grey chicks in huddles, files walking to the water, lines porpoising, and snow trodden and stained under them. An aircraft low and fast sends a wave through them: they stream to a few worn places on the edge and pour into the sea; a quarter of a minute after it has gone they hop back and walk home. Low has about 220. `src/data/icelife.js`, `src/life/colony.js`, `src/life/iceview.js`.
- **A pod of nine orcas,** drawn some half as large again as life (the bull about 14 m), on patrol up and down the fjord on the climb-out's side: shallow enough that their white shows through the water, tall blows, one leaping every 20 to 40 s while somebody is near, and they turn towards the penguins' splashing. A kind of the open sea (`SEA_LIFE`: `orca` and `orcacow`, a home with a `patrol`).
- **Models** made by the scripts: emperor penguin, its chick, orca bull and cow. `docs/ANIMALS.md` lists every animal, live and planned.
- **To port to the headset game:** the colony's behaviour and data, the orcas' kinds, patrol and leap in `pods.js`, and the four models (`art/export/quest/creatures/`).

## Hammerheads and flying fish (30 December 2026)

Version 111.

- **A school of 64 hammerheads** (half as many on Low) mills round over pale sand 900 m from Stillwater's strip, larger than life, readable from 60 m and above.
- **Flying fish** burst out of the open sea beside an aircraft that skims it low and fast, skim over the waves trailing little splashes and dive back.
- **Stillwater's strip** looks like where it is: a runway of white coral sand edged with lumps of coral, palms and beach grass in groups, a stilt hut with its canoe. Green turtles are half as large again.
- Stillwater's strip keeps its own colour when the airfield models arrive (it turned brown).


- **Great dunes:** star dunes to 245 m, fields of crescents and the long crests of the Wind's Staircase (`erg` in `src/world/epic.js`), cream to
  windward and rose on the slip faces, soft dark in the troughs, ripples that follow the flanks, sand smoking off the crests.
- **A pass** between the two highest opens on the great lagoon. Fourteen long, winding, turquoise lagoons (lakes with a `path`) replace the
  fifty round ones, rimmed with grass, reeds and palms; an oasis; a sand spit and two bays on the coast; a colonnade half under the sand.
- Gravel flats, salt crusts, tracks and tufts of dry grass on the ground between.
- The strips, the ship, the six finds, names and saves are as they were. The `epic` part of `determinism.json` is recorded anew (the ground moved).
- For the headset game: the `erg` and `spit` building blocks, lakes with a `path`, and Palesand's data. Camels have room at [1550, 3550] and
  [-150, 3200] from the island's middle.


## Nothing stands still (29 December 2026)

Version 109.

- **The loading bar is there from the first moment**, before any file of the game, and goes on moving while the game is busy.
- **Fly answers at once**: the place's name, sign and a line of what is there, and a bar with what is being made. The same
  for *Back to last airstrip*, a change of place and the challenges. The flight begins when the ground, the trees, the
  scenery and the animals near by are there.
- **Honest when it is slow**: after 20 s it says it is still working; if nothing comes, it offers *Try again* and *Lower
  graphics*. A file that fails never leaves the bar standing.
- Fewer shaders hold the graphics driver while a flight is made ready.

## Emberhorn's fire and warm water (30 December 2026)

Version 118.

- **Lava** (`render/fire.js`): a black crust in drifting rafts, open along a wandering middle and where it falls, closed and cracked at the banks, with a trembling surface near by. Clinker levees stand along both banks, part of the ground (`world/epic.js`). The rock beside it glows from dusk, and the steam where it meets the sea is lit orange.
- **Sulphur** lies only round seven vents on the crater's lip (`ground.vents` in `data/isleview.js`), and they steam. The yellow and red dashes down the cone are gone.
- **The hot spring** has the colours of a real one, from blue over the vent to rust at the rim, a rim of sinter, and a winding stream of its own in place of the pale stripe.

## The Stone Choir's life (30 December 2026)

- **Seabirds by the thousand** roost on the tops and ledges of the Nave's pillars (about 3,600; 1,300 on Low) and go up in clouds as the aircraft comes, to wheel round their pillar. A few faces each, shaped here.
- **Golden monkeys** as tall as a house in troops on the beaches under the pillars and on the open ground; **dolphins** of six metres leaping in five schools, two of them along the run through the Nave; larger turtles.

## A mend: the other islands as they were (30 December 2026)

Version 107. Version 105 turned the water clear round every warm big island, and elsewhere than at Stillwater that left
cliffs black, a hard dark edge off the coasts and a harsh cyan. The clear water, the floor, the rocks' foam and the calm
round them are now Stillwater's alone (the islands with `reef` in their data), the painted lagoons have their old
colours, and Stillwater's own cliffs are lit as before. The wider coasts are work to come.


## The Sea skimmer, turned round (30 December 2026)

- Since the water carries a wheel, the Sea skimmer pays for skiing: metres on the water, a multiplier for an unbroken run, a little for flying low without touching, and a star for holding her deep and alive (`skim` in `src/data/challenges.js`, version 2: old scores are not compared with new ones). The computer pilots' scores were flown anew.

## Water you can see (30 December 2026)

Version 117.

- **A plume from each main wheel:** torn clumps of water on their own arcs, a wide V from behind, higher and denser the deeper the tyre; warm in a low sun. With it fine drops, a little mist, a wake of lace on the water with a faint ripple V, drops on the windscreen from the seat, a roar under the hiss, a small shake, and "She is settling" while there is still time.
- **To port to the headset game:** nothing of the flight model; the look is its own.
## Stillwater's reef comes alive (December 2026)

- **The promise kept.** The map said rays and turtles; there were 22 small rays and 12 turtles far from the strip, under water one could not see into. Now trains of manta rays (7 to 9 m) lie off the beach by the strip, with diving terns over them; squadrons of spotted rays, green turtles, reef sharks, shoals that part under the aircraft, a whale shark in the round hole, turtle tracks and nesting hollows. A leap makes spray and a sound.
- **Two new things to find**, a schooner on the north flat and the whale shark (save version 15: a game that had all six of Stillwater's finds is not paid their bonus twice).
- **The arrow** says "Mantas in the lagoon" in free flying until a game has once been near them.
- **A check** that every animal, prop and relic an island's data names is drawn by something, and that every group of animals is placed somewhere (`tests/names.test.js`); the reef's promise is flown in Node (`tests/reef.test.js`).


## Clear water at Stillwater (29 December 2026)

Version 105.

Over the warm big islands the sea is glass and the floor under it is real: the owner flew round Stillwater and found it
murky, with nothing to see and rocks the waves went through.

- The floor was painted turquoise and the sea hid it below 3 m. Now one rule by depth says what water does to what lies
  under it (white sand still white at 1 m, turquoise further down, blue in the hole), with refraction, a net of light and
  the sky mirrored only at flat angles.
- The bed: rippled sand, coral gardens and heads in six colours, sea grass, rubble; sand kept where the sea's animals are
  to be seen. A breaker line round the outer reef; no surf rings round every head in the lagoon.
- Rocks standing in the sea break the waves: foam round the foot and white water up it, a calmer wake, a dark wet band,
  a soft shadow on the floor. The waves lose their height within 16 m of one, in the model too, so floats ride what is
  drawn. The golden flights are unchanged (none go near). **The headset game** has to take over `ROCK` of
  `data/reef.js` and the damping in `world/waves.js` `localSea` (the rest is drawn only).

## Skyglass, the mirror (30 December 2026)

Version 113. The island promised a mirror and showed white salt: the film of water was only the salt's material made smooth, still half
as bright as dry salt, so its own white swamped a faint reflection of a blurred sky without clouds or hills.

- **A real mirror** (`src/render/saltmirror.js`): sky, cirrus and cumulus (from the cloud field), the hills (the relief map), and, drawn
  again where their images are seen, the aeroplane, the salt towers and the flamingos. No second render of the scene. Low has sky and clouds.
- **Salt towers** in four stands (solid), **brine pools** pink and green along the rim, salt flats' hexagons large enough to see on the dry parts,
  **spray** off the wheels in the film.
- Strip, finds, names and saves as they were; the `epic` part of `determinism.json` is recorded anew (the towers are solid).
- For the headset game: the towers (data), its own mirror. Wild horses have room at [2600, 200] and [-300, 2800] from the island's middle.

## Palesand, a place to fly to (30 December 2026)

Version 108. The island was one even sheet of cream with round pools.

- **Great dunes:** star dunes to 245 m, fields of crescents and the long crests of the Wind's Staircase (`erg` in `src/world/epic.js`), cream to
  windward and rose on the slip faces, soft dark in the troughs, ripples that follow the flanks, sand smoking off the crests.
- **A pass** between the two highest opens on the great lagoon. Fourteen long, winding, turquoise lagoons (lakes with a `path`) replace the
  fifty round ones, rimmed with grass, reeds and palms; an oasis; a sand spit and two bays on the coast; a colonnade half under the sand.
- Gravel flats, salt crusts, tracks and tufts of dry grass on the ground between.
- The strips, the ship, the six finds, names and saves are as they were. The `epic` part of `determinism.json` is recorded anew (the ground moved).
- For the headset game: the `erg` and `spit` building blocks, lakes with a `path`, and Palesand's data. Camels have room at [1550, 3550] and
  [-150, 3200] from the island's middle.


## Skiing only at speed (29 December 2026)

Version 103.

- **The water carries only a fast tyre,** by each aircraft's own clean stall speed: wholly from 1.15 x, nothing below 0.93 x (the Island Runner about 55 and 45 kt; `ski.stall`). Too slow she sinks with the nose about level and goes under in a few seconds; power back by about 1.15 x stall gets her away. Shallow water where the wheels reach the bottom is as before.
- **Not banked over:** no carrying past about 40 degrees (`ski.level`), nor just after a wing tip has been 0.3 m in (`ski.tip`), so a wing deep in the water ends the flight again.
- A wheeled aircraft in deep water fills and sinks in 3 s (it floated for 18).

## Water skiing on the wheels (29 December 2026)

Version 102.

- **The water carries a skiing tyre.** From about 25 to 40 knots it planes: lift that grows with depth and speed squared, damped, with a modest drag that power can hold (`ski` in `src/data/shallows.js`; each aircraft's `ski` in `src/data/aircraft.js`). Touching flat at flying speed with up to 3 m/s of sink no longer ends a flight (before, most touches at 2 m/s did, and many at 0.5): the old rule was the full drag of a wheel in water pulling her nose down. A dive, the nose pushed in with the stick, a wing tip or settling too slow in deep water still end it.
- **Spray and foam:** fans and a rooster tail from each main wheel (`src/render/spray.js`), two lines of foam on the water behind, and a hiss. Larger, deeper-growing spray is to come.
- **Tests:** `tests/shallows.test.js` has the table of speeds and sinks for all eight wheeled aircraft, 20 s of skimming, the second hands off, the dive, and the frame rates. Two older demands changed with the rule: flat and fast onto water no longer goes over, and a wheel pushed deeper is pushed back up instead of caught.
- **To port to the headset game:** `flight/ditch.js wheelWater` and the nosewheel rule in `flight/physics.js`, `WATER.ski` in `shallows.js`, `ski` in `aircraft.js`.

## Four neighbourhoods (29 December 2026)

Version 100.

- **The big islands stand round Home Key** in four groups by mood: green giants east, fire and ice north, sand and shallows south, stone country west. Neighbours are 5 to 6 minutes apart (they were up to 23 from home, and 8 of 11 had no other big island in clear sight). Veilcrown did not move.
- **Stepping stones:** ten of the chain's practice islands stand on the longer ways (`STEPPING` in `src/data/islands.js`); IDs, names and strips as before. The main chain did not move.
- **Which islands are built** is by what can be seen from where you are, at most ten held (`BUILD` in `src/data/epic.js`): as many as before, though they are all closer.
- **Seeing them.** With the sea's haze the next island was hardly there at 18 km. In fair and clear weather a big island far off now comes through about half of it (`FAR` in `src/data/isleview.js`): its foot stays in the mist, far white sand and rock are no brighter than the air, and it goes wholly into the haze before the camera's reach ends, so no island is seen from beyond about 25 km. Haze and rain hide the far ones as before.
- **Banks of cloud** stand over Palesand, Skyglass, Hacklestone and Lanternwell in fair weather (`bank` in `src/data/isleview.js`), gone as you come near.
- **The challenges** are unchanged; the reef's waves and breakers lie by world position, so the computer pilots' figures were flown anew.
- **Old saves** (version 14): places, strips and finds are by ID and stay. A flight's path is drawn by position: one that would now cross a moved island, or goes to a strip that moved, stays in the log with its path put by, and only its starting point on the map.
- The sea homes of The Blank's and the Choir's whales and dolphins moved with them; the words that gave a compass direction were put right.
- `tests/fixtures/determinism.json` was recorded again (where the big islands and practice islands 4 and 5 stand; heights relative to an island are unchanged). The golden flights are unchanged. **The headset game** has to take over: the new `at` of ten islands, `STEPPING` (and its override in `easyIsland`), the sea homes in `data/creatures.js`, the two texts in `data/epic.js`, save version 14 if it reads web saves, and it may take `BUILD`'s rule.

## The big islands carry the map (29 December 2026)

Version 96. The map and the start menu are about the eleven big islands; the plain ones step back. No island moved (that
comes next), and nothing here depends on where they are.

- The map opens fitted to the big islands and the player. Each has its own sign (our drawings, kept with the island's
  data), its name and a line of what is there; the plain islands are dots, named by pointing, tapping or zooming in.
  Islands that lie together are named quietly as a neighbourhood.
- *Start from* leads the start menu: a list with the big islands first, the small ones folded under one line, also beside
  the map. The aircraft fold under it, so place, aircraft and Fly are in sight together on a phone.
- The far plain chain (Driftwood to Last Light, and Little Light) is off free flying's map and list; it is still in the
  world, the full game and old saves.
- A gamepad gets round the menus and the map.

## Shallow water (29 December 2026)

- **Wheels in water are an event, not an instant end.** The wheels stand on the bottom and the water drags at the tyres, the legs and the belly, below the centre of gravity: going over comes out of the forces. A thin film can be skimmed at speed, a nosewheel leg folds under more than it can take, water stops the engine, and deep water floats the aeroplane nose down until it fills and sinks.
- **The pale sand is the truth.** Off the home beaches the heights fall to the sea floor in a few metres while the lagoon was drawn pale for hundreds. There is now a wading shelf (`world/shelf.js`), up to some 90 m wide off a beach and only a step under cliffs, that the wheels stand on; a soft strip of sand through clear water is drawn from the same rule, over the lagoon as it was. The world's heights are as they were.
- Sheets and drops from each wheel by depth and speed, foam and ripples round the tyres, the aeroplane's shadow on the water, a wake and the splash's sound; a wreck that nosed over ends on its back.

## Fewer and cheaper tests (29 December 2026)

Tests and documents only; the game is unchanged.

- Gone: the procedural plane's batching check (the authored plane's covers the code), five checks that a model wore upgrade
  art that does not exist, and six vendored add-ons nothing imports from the add-ons check.
- The grass, whole-game, free flying and Balanced pages draw a frame only when the card is free or a check looks at it.
- GitHub does not test a merge again when main's files are exactly those the pull request passed with.
- Which change needs which tests is in `CLAUDE.md`, and the regular review of the tests in `docs/DEVELOPMENT_MANAGER.md`.
- On the computer, a run of the tests that has passed on exactly the same files is not run again (`tests/guard.js`).

## A lost frame, and tests that fail on GitHub (29 December 2026)

- **No more lost frames** when the window changes size, the game lowers its drawing resolution or a graphics setting is changed. The last step of the picture still showed the one before it, already thrown away (`render/still.js`): the screen held the old frame and the console said *Destroyed texture*.
- **On a slow computer the aircraft still comes first:** it is given fifteen seconds, counted from when it can be asked for, not before the loaders are in.

## Crashes that look real (29 December 2026)

- **No more freeze.** The game stood still for seconds at a crash and again at *Try again*; both now go on without a stop (the cause is in `docs/SPEED_AND_QUALITY.md`).
- **The aircraft comes apart by how hard it hit.** A gentle crash leaves it whole on its belly with its wheels and propeller off and a little smoke. A hard one tears off the nose, tail and wings; the pieces tumble, dig in and slide.
- **Fire and smoke:** a ball of burning fuel that rolls up into black smoke, then a wreck that burns, lights the ground round it and leaves a burnt mark. Earth, sparks and bits of metal fly, by what the ground is.
- **In the water** there is a splash and no fire: the heavy pieces sink, the wings float for a while.
- The camera stays with the wreck, draws back and goes slowly round. The card comes after 2.6 s instead of 1.4, with the wreck beside it.

## WebGPU only, and new graphics settings (28 December 2026)

Step 1 of `docs/PC_REALISM_PLAN.md`, which makes the PC version look as real as it can. The look itself starts to change in step 2.

- The game draws with WebGPU only. The renderer setting and `?webgl` are gone. A browser without WebGPU gets a page that says which ones have it, with a button to export a saved game.
- Graphics: *Low* (the old Balanced), *Medium* (fewer trees, less grass, coarser clouds), *High* (as before), *Ultra* (trees and grass further, sharper shadows, finer clouds), and *Auto*, which times the graphics card and the game behind the menu and picks. A frame rate to hold (30, 60, 120, the screen's own): the resolution moves to hold it, by the graphics card's own time. Shadows, trees and grass can each have their own tier.
- Island light beams can be turned off. With a mouse the touch controls hide until the screen is touched.
- Frame stats and `tests/perf.js` show the graphics card's time: only while it is drawing, not while it waits for the processor.
- Save version 13: Balanced becomes Low, High becomes Auto. All tests run on WebGPU, on GitHub too.

## The throttle off Ctrl (28 December 2026)

Ctrl closed the throttle and W put the nose down: together they are the browser's own shortcut for closing the page, which no page can stop.

- **R opens the throttle and F closes it.** Shift still opens it, and Page Up / Page Down and + / − work as before. Ctrl does nothing in the game now.
- **Leaving in mid-flight asks first:** closing or reloading the page in the air brings up the browser's own question. Parked, or in a menu, it closes at once.

## Mountains of bare rock, and air in front of them (28 December 2026)

- The mountains of the big islands are bare, dark, grey rock where they are steep; the green keeps to ledges, gullies and gentler slopes. Before, moss and ferns covered nearly every wall and the rock was brown. *Medium* and up.
- Real air: a hill a few kilometres off is already paler and a little bluer, and each ridge behind it more so. The haze used to start so late that far mountains were as sharp and dark as near ones. *Medium* and up; *Low* keeps the plain fog, a little thicker round the tall peaks.
- The cloud and mist round the peaks are white. They were turquoise. Every tier.
- Lakes mirror the walls as they are now drawn.

## Lagoons, reefs and a darker sea (28 December 2026)

- Warm islands stand in a lagoon: pale sand by the beach, turquoise water with dark heads of coral, a reef with passes through it, and white surf where the swell breaks on the side it comes from. Beyond the reef the sea is deep at once. Some coasts have only a narrow shelf, and cold seas have none. On *Medium* and up.
- The open sea is darker and less blue, its small waves run every way (they lined up into a fan seen from the air), and the rows of the larger waves fade far off.
- Only the picture changed: floats, waves, heights and places are as before. It costs 0.2 to 0.4 ms of the graphics card's frame on *Ultra*.

## Shadows that are already there, and a faster Ultra (28 December 2026)

- Trees, houses and hills cast their shadows from far off: to 5 km on *Ultra*, 3.5 km on *High*. They used to appear when you came within 150 to 250 m.
- A far tree is no longer half light and half dark at a low sun.
- Fewer clumps of grass and fewer tree models, and the grass and the clouds' map worked out a little each frame. On a 3440 × 1440 screen *Ultra* went from 48–74 frames a second to 70–86, *High* from 74–110 to 85–119 (`docs/PERFORMANCE.md`).

## Real trunks (28 December 2026)

The trees' trunks beside photographs of real ones: ours were smooth tubes with drawn bark. On *High* and *Ultra* they now have bark from scans, roots that spread at
the foot and go into the slope, lumps and bends, moss and damp low down on the shaded side, lichen and rain stains higher up; pines turn orange towards the top, birches
have their black marks, and no two trees have the same shade.

## A real place, not a clean one (28 December 2026)

Steps 3 to 8 of `docs/PC_REALISM_PLAN.md`. On *High* and *Ultra* unless it says otherwise; the numbers behind it are plain data, and nothing the wheels, the floats or the saves meet has changed.

- **Light that bounces**: colour comes off the ground and the walls into the shade, and wheels, grass and leaves have thin shadows where they touch. The picture is put together over several frames and sharpened, so it is crisp at any size (*Medium* too).
- **Hills with a real shape**: buttresses, gullies, ledges and cracked blocks on steep ground, drawn only, with cliffs, hillsides, turf and soil from scans many metres across. Nothing repeats, near or far.
- **Wear on everything**: faded and chipped paint, seams and rivets, soot and mud on the aircraft; rain streaks, flaking plaster, rust and algae on buildings and boats. The airstrip has cracks, tar, patches, rubber and driven-off paint.
- **Grass made of single blades**, and trees with leaves modelled as twigs (every tier).
- **The mountain islands**: rock faces from scans with stains, rust, lichen and moss, stony river banks, torn white water, forests seen from above as crowns.
- **The mainland**: dry, lush and bare ground, stream courses, bushes, woods as crowns, snow in drifts with stones and heath between.
- **The sea**: hundreds of small waves, each at its own speed, spread round the wind as measured at sea, with real glitter and reflection; foam that breaks into lace; thin surf (*Medium* and up).
- **The clouds** reach the horizon, with small fair-weather cumulus and combed cirrus.
- **The headset game's detailed cockpits**: working dials, yokes and levers, worn and dusty.
- `node tests/shots.js <dir> --clean` takes the pictures without the readouts.

Still to do: make it faster (*Ultra* now asks for a strong graphics card), reflections of islands in the sea, haze in the valleys, photo mode.

## Real light (28 December 2026)

Step 2 of `docs/PC_REALISM_PLAN.md`. On every tier.

- The sky, the haze, the sea, the clouds and their shadows are worked out in light, not in screen colours; the tone curve comes once, at the end.
- The sun and the sky have their true ratio through the day, from the atmosphere model. The sun is no longer counted a second time in the sky's reflection.
- Red paint is red and shadows are neutral with a trace of blue. The aircraft have a flown coat of paint, not a showroom's.
- The eye gets used to what it looks at: darker towards the sun, brighter in a forest, slowly.
- A cloud's shadow takes the sun away and leaves the sky's light.

## Scanned ground everywhere (28 December 2026)

- **Every island of the chain and the whole generated world are drawn with the photo-scanned surfaces**, where only Home Key was: black sand and basalt on the volcanoes, granite and scree on the rocky islands, coral on the atolls (`ISLE_LAYERS` in `src/data/surfaces.js`), and a scan for each of the generated land's detail layers but snow (`LAND_LAYERS`), laid over the colours it had. `?surfaces=old` still draws the old ground.
- The hills shade the grass and trees on whichever island of the chain is nearest, not on Home Key alone.
- The generated ground's textures no longer have a seam every four kilometres.
- Measured on an RTX 5060 Ti at 1920 × 1080, High: 3.6 ms against 3.5 at the home strip, 2.5 against 2.3 over the meadows. Still to do: faint straight rows in the generated meadows seen low along the ground.

## Grass ahead of you, and trees that keep their look (28 December 2026)

- **Grass and flowers no longer appear under the aircraft.** Each patch was made again about four times as you came near, and in flight they fell behind. Each is now made once, before you reach it, and they reach further: 150 m on High (was 90), 64 m on Balanced (was 42). Measured along Home Key at 35 and 60 m/s: at the worst moment the grass ahead was filled for 0 m before, and for the whole 150 m now.
- **Trees, bushes and rocks dissolve from one version into the next** as you come near, where they swapped at a line (`src/render/fade.js`).
- On the authored islands the palms were missing between 200 and 216 m, between their model and their picture.

## Meeting the dinosaurs (28 December 2026)

The herds are a kilometre and more from the dinosaur island's strip, and the flight began facing away from them, with the arrow at the top pointing to another island: straight ahead there was only the sea. Free flying now has a few long-necks living beside the strip, in view of the start, and the arrow leads to the nearest of the other herds until it is reached. (Taking off towards the herds was tried: the ground climbs too steeply that way for the Island Runner.) (`src/meet.js`, `MEET` in `src/data/mode.js`).

## three.js r188 (26 December 2026)

- The drawing library is three.js r188 (from r187), with its add-ons; the node system is now a file of its own (`vendor/three.nodes.js`). On the PC it draws up to 11% more frames a second (`docs/PERFORMANCE.md`).
- r188 also mirrors the hemisphere light in shiny materials. The baked sky is mirrored in them already, so the red aeroplane went pink at sunset: that share is left out (`src/render/graphics.js`).
- The leaves of the spruces, birches, acacias and dry shrubs were never listed for the sun shining through them; r187 mixed up two materials and gave it to them all the same. r188 does not, so they are listed now and look as before (`src/world/envkit.js`).

## Less sent to the graphics card (26 December 2026)

The ground cover, the animals, the spray and the streamed plants sent all their numbers to the graphics card again in every frame, changed or not: 8.3 MB a frame at the airstrip on *High*. They are now sent only when they change, and only the part in use: 0.14 MB. At the airstrip on *High* the game went from 85 to 156 frames a second on the development PC, among The Blank's herds from 100 to 160, and at the airstrip on the simulated phone from 47 to 62 (`docs/PERFORMANCE.md`). Nothing looks or behaves differently. A test keeps the buffer setting that caused it out of the code.

## Slowing down in the air (25 December 2026)

With the throttle closed the aeroplanes took long to slow: held level, the Island Runner 20 s from 110 to 65 knots, the Swift Runner 42 s from 160 to 70, the Jet Runner 74 s from 200 to 70. Now their air brakes stand out by themselves (`src/ui/auto.js`) and it takes 11, 20 and 24 s. They fold near landing speed, under 25 m, in a hard pull, with power, and stay in with a dead engine; approach and landing are as they were. The Wind Runner, a glider, is as it was. The flight model itself (`src/flight/`) is unchanged, so the VR game's port has nothing to follow.

## The dinosaur island in the menu (25 December 2026)

Free flying offers The Blank from the start: first in the *Start from* list as "Dinosaur island: The Blank", and charted on the map (`OPEN_ISLES` in `src/data/mode.js`). Records already begun get it too. The full game keeps it hidden behind its clue, and the other hidden islands are still left to be found. While the ground of an authored island one starts on is being made, a cover says so and the flight waits, for 45 seconds at most (`groundWait` in `src/main.js`); that island is made before any other.

## Hacklestone: an island of standing stones to fly between (25 December 2026)

A raised table of grey limestone cut by eleven winding gorges and two right across them, with ranks of stone blades 40 to 120 m high left standing between them. Not in the browser game yet, which has no such rocks: the island is `held`, on no chart here.

- **The island** (`src/data/isles/hacklestone.js`, 1000 in the numbering, the first of four figures): narrow lanes for the small aircraft, one of 108 m under a fallen blade, a wide one with a strip in it, two that sink
  into the sea, a stream down to the shore, a pool in a ring of blades, fallen blades to fly under, a camp on a ledge with two rope bridges. Seven finds.
- **`rocks`**, a new list an island may have: standing rocks that are models (kind, place, turn, size, tilt), laid out by `art/scripts/epic/needles.mjs` into `hacklestone-rocks.js`, some 950 of them. No tree grows in one (`feet`: how much ground each kind takes).
- **`tunnel`**: the lanes are to be flown low, so along the middle of every canyon a passage 60 m wide, from 20 m over the floor up, has no crown in it; lower trees and bushes grow under it. The five lanes the finds and the landings send one down are 60 m or more from rock to rock as well; the narrow ones between, from 34 m (and one gap of 14 m by the rope bridge), are for the small aircraft and the helicopters.
- **`near`** of a relief's `cut`: how far beside its floor a canyon still shapes the ground. The other islands' stay at 420 m, bit for bit.
- The numbers may now go to 1099; a test holds that no two islands share a number, a name or an ID.

## Winterhark: an ice fjord in the far north (25 December 2026)

Another island for the headset version, `held` here like Lanternwell: on no chart in the browser game, which has no ice to draw yet.

- **The island** (`src/data/isles/winterhark.js`, 990 in the numbering): a fjord seven kilometres long between dark mountains, a glacier's front across its
  head, bergs (one with a gate through it), floes, three high falls, a strip of dark gravel, a red hut with a horn on it. Seven finds.
- **Two new building blocks of relief**: `trough` (a valley the ice has cut, its bed under the sea) and `glacier` (ice down to a straight wall, with crevasses).
- **Lanternwell**: more small lights along its river, a thinner thread of water, shallows that slope into the channel at its gate, a wider notch in the
  table's edge.

## Lanternwell: an island with a cave through it (24 December 2026)

The world's data knows a third kind of place: a cave. Not in the browser game yet, which draws none: the island is `held`, on no chart here.

- **The island** (`src/data/isles/lanternwell.js`, 940 in the numbering): a green limestone table some 300 to 450 m high with one round
  hole in it, 260 m across. Below it a hall goes on under the table for over a kilometre, 170 m wide, with one bend, a second hole
  over a wood, hanging stones, a river, a gravel bar long enough to land on, and a gate in the sea cliff. Eight finds.
- **What a cave is** (`src/world/cave.js`, section 7 of `docs/EPIC_ISLANDS.md`): a hollow made of round and oval rooms along a way,
  worked out the same in every browser; its floor is an island's ground of its own (`under`), with plants, water and life by the same rules.
- **Checked** by `validateContent()`: the cave's parts, its own ground, its places and its finds are well formed.

## Far trees on Balanced, in the right colour all day (24 December 2026)

On Balanced (phones) a far tree is a card lit by one direction, up. So it mirrored the blue sky above, which its colours had been
set darker and darker to hide (the saguaro's to a thirtieth), and they were right at ten o'clock only: at a low sun most far
trees were half as bright as the near ones. The card is now half round by its own outline, lets the sun through its far side as
the near trees' leaves do, and mirrors half as much; it reads no more pictures than before (`world/flora.js` `impostorMaterial`).
The colours (`IMPOSTOR_GAIN.impFlat`) are measured again over five hours of the day. A new check looks at Balanced morning and evening.

## The Tide Runner lies in the water (24 December 2026)

From a little way off the flying boat looked as if it stood on the sea, though its keel was 20 cm under. Now the water shows where it meets the hull, on the sea and on lakes: a thin broken line of foam, darker water close in, and a wet edge up the hull. The foam widens as the boat gets under way and gives over to the bow wave.

## Birches and spruces look the same every time (24 December 2026)

The biome trees share one leaf material, but its picture came with some of the models and as a file of its own, with another
colour hidden between the leaves. Whichever loaded first decided how the birch, the spruces and the dry shrub looked from afar.
Now it is always the file (`world/envkit.js` `dressed`); a model's own copy is used only where the file did not load.

## Dolphins that look at you, and seen from the air (24 December 2026)

- **One comes to look.** Lie still on the water in a floatplane or the flying boat, and now and then a dolphin comes to where you look, ahead and to the open side, stands with its head out of the water for some seconds and looks at you (`src/life/pods.js`).
- **Seen from above.** A school just under the surface had nearly the water's own colour. Backs are paler now and the rim a little darker, for the whales too (`deepSkin` in `src/life/wetskin.js`), and a dolphin near the surface leaves a small swirl on it now and then (`src/life/opensea.js`).
- **Pictures:** `294b-dolphin-looks` in `tests/shots.js`; the schools from above are 293 and 304, the blue whale 305.

## The Haul Runner: a freighter with four engines (24 December 2026)

A big aeroplane that is heavy and steady and still lands on grass, free to choose: 139 kt, about 1,680 ft/min, off the ground in
150 m (160 on grass), stopped in 171 m on a hard strip, 201 on gravel and 225 on grass.

- **Heavy:** four times the Island Runner's push from the side (`air.bulk`), stiffer legs and slower to turn (`body.legs`): 29 to 36
  degrees of roll a second, 2.1 g with the stick full back. Held in the stall it sinks with its wings level. The other aircraft fly
  as before.
- **Every strip of the first islands takes it,** the two grass ones (483 and 345 m) too: landed and taken off again in the
  flight model on each.
- Its own model, 24 m across: a round body with a high wing, four engines, a tall tail, twin wheels in pods, a flight deck with two
  seats and a dial for each engine, a hold with folding seats and crates, and a ramp (kept shut here; the headset game lets it down). The cameras stand further off for it (`frame.js` `far`).
- Tests: `tests/haul.js`.

## The Wind Runner: a motor glider (23 December 2026)

Long narrow wings, a small engine, and air that rises. Glides 34 to 1 at 47 kt, sinks 0.7 m/s; about 1,600 ft/min under power; off
the ground in 95 m, stopped in 145 m.

- **Sailing** (`aircraft.js` `sail`): with the throttle shut in the air the engine stops after 1.5 s and the propeller folds
  away in 1.5 more; with it open again there is full power in about 4.5 s.
- **Rising air** (`src/data/lift.js`, `src/flight/lift.js`): along slopes that face the wind (a still day counts as a light
  breeze) and under the cumulus. Pure functions in the project's own maths; only an aircraft with `sail` feels it.
- Its own model, its blades on hinges (`Blades`, `Blades2` with `fold`), and a climb dial fine enough to find rising air by.
- **Its flaps and air brakes work themselves too** (`src/ui/auto.js`): sailing it stays clean; with the engine off and in line with a runway they come out as much as it is too high or too fast for it.
- Tests: `tests/wind.js`.

## The Swift Runner: a racer with one big engine (23 December 2026)

The fastest of the propeller aircraft, free to choose: 220 kt (the Island Runner 126, the Jet Runner 272), about 3,400 ft/min, off the
ground in 138 m, stopped in about 220 m on a hard strip and 260 m on gravel.

- **Steady at speed:** its tail trims itself (`air.level`), so that it flies on with the stick let go at any speed instead of
  pulling up; full back is about 4.5 g. The other aircraft fly as before.
- **Folding wheels** on an aircraft that is not a jet (`body.wheels`): away above 50 m/s, out again below 46 or near the ground.
- Its own model: a long nose with six short pipes a side, a clear canopy in front of a high back, tapered wings, green and cream.
  The eye sees 10 degrees down over the nose. Under the dials a bare shelf waits for working buttons.
- The airspeed dial and the climb dial take their scales from the aircraft (`plane/frame.js`).
- Tests: `tests/swift.js`.

## The Loop Runner: an open aerobatic biplane (23 December 2026)

A small biplane for one, free to choose like the others: 119 kt flat out, about 2,450 ft/min, off the ground in 83 m.

- **Aerobatics:** 198 degrees of roll a second at 87 kt and 239 at 113 (milder when slow, so that a clumsy turn does not roll over),
  4.8 g at the most, a loop from level flight in 9 s, an engine that runs inverted.
- **It spins when asked** (stick back, rudder over, slow) and stops in under a second when let go; then the tail brings the nose
  up at up to 3.5 g. 8 s later it is about 130 m lower in Pilot, 60 m in Arcade. The other aircraft have no spin.
- An aircraft may now have `air` (how its wings answer) and `body` (its wheels and hard points) of its own in `data/aircraft.js`;
  without them everything flies as before.
- Its own model, a g meter on the panel, loud wind round the head in the open seat. Nothing stands in the view ahead: the windscreen
  ends below the line of sight and the upper wing begins 22 degrees above it.
- `plane/likeness.js` makes the plain shape shown until a model has loaded, from one table entry an aircraft.
- Tests: `tests/loop.js` (also on its own: `node tests/loop.js`).

## A new name: Farwing: Lost Islands (24 December 2026)

Sky Runner is now **Farwing: Lost Islands**, Farwing for short, here and on the headset.

- **Where it reads:** the loading screen, the menu, the page's title, the home-screen app, the hangar and its crates, the messages about saved games (an exported file is `farwing-slot1-….json`) and the README.
- **The first aeroplane** had the same name as the game. It is now the **Island Runner** (`src/data/aircraft.js`, version 11); its key, `runner`, is as it was. Its fin says *Farwing* in the lettering it had: `art/scripts/sr_letter.py` paints the name alone on the texture there is, for both levels of detail. The plates in the Quest cockpits of this aeroplane and the Hopper are redrawn too.
- **What stays:** the keys saves are stored under, the export's format, the offline cache's name, file names and addresses. Old saves and old exported files work as before.

## Low flying disturbs the water (23 December 2026)

- **Low and level**, the air under the wings ruffles a wide strip behind the plane and tears flecks of foam off it, from about 15 m down and more the lower it flies.
- **Banked low**, a narrow streak runs under the lower wing tip instead.
- **A wing tip that cuts a wave** (`TIP` in `src/data/sea.js`: to 0.5 m deep, at 18 m/s or faster, for 0.6 s) throws up spray, costs some speed and pulls the plane towards that wing. Deeper, slower or longer is a crash, as any touch was before.
- **Whitecaps** are thin and see-through where there is little of them, drawn out along the wind, and trail behind the crest that broke; they were white patches with hard edges.

## Two controls to fly with (23 December 2026)

On a phone and in the browser the player now steers and sets the power. The rest works itself (`src/ui/auto.js`).

- **Flaps:** one notch for the take-off, in again as the speed builds, both on the way down to land (throttle under half, below 250 m, sinking), in when fast. It goes by the share of the stall speed at the weight carried, so it suits every aircraft. The setting moves at 0.3 notches a second, so the lift never jumps. With the engine dead they wait until 60 m, to keep the glide.
- **Brakes:** on when the throttle is closed and the wheels have settled, held until power is added. A touch in a bounce doesn't start them and a short hop afterwards doesn't let them go. The air brakes help while rolling and fold away once stopped. Never on the water.
- **Gone:** the flaps and brake buttons, their keys (F, B, X, Space) and gamepad buttons (A, B, X), and their prompts. The air brake can no longer be used in the air.
- **Only in Pilot and Simulation now:** the rudder bar, as the trim buttons already were. Arcade flies the rudder by itself; Q/E and the gamepad's shoulder buttons still work it. In its place the throttle is longer.
- **The take-off run** without the old run-up against the brakes is about as long as before with it: the notch of flap makes up for the engine still spooling up.
- **The flight model is untouched,** and so are the golden flights: only what the pilot would have set is new. Flight tests in `tests/auto.js`.

## Things to come upon (23 December 2026)

Islands with somebody's traces on them, and small life on their shores. Nothing to collect, no missions: only to fly past, look at and wonder about.

- **Places:** eleven, on five islands: six abandoned bungalows (on the beach, on stilts in the water, in the forest; each in its own state of decay, with an open door and rooms with different things left in them), a broken jetty, nets and a holed boat, a lookout tower, a wind pump, a castaway's camp and a survey crawler. Data in `src/data/sights.js`, models made in Blender (`art/scripts/env_props_models_d.py`, `art/scripts/sights/`).
- **Shore life:** crabs that run sideways to their holes, small waders that run along the water and fly up, turtles, fish and rays in the shallows, butterflies by day and fireflies after dusk (`src/life/shore.js`).
- **Solid:** an aircraft that flies into a house crashes. Trees, rocks, bushes and grass make way for each place without moving any other plant.
- **Kept small:** a place is one draw (two with its path), fine only within 40 m; the most in view from anywhere is about 21,000 triangles in 13 draws. `tests/sights.test.js` holds that, and that every room can be walked into and out of.

## The Jet Runner: a turbine jet (23 December 2026)

A small jet for two, free to choose like the others: 289 kt flat out, a sustained climb of about 5,100 ft/min near 175 kt, 20
minutes and more of cruise at 200 kt (`flight/jet.js`, numbers in `data/aircraft.js` `jet`).

- **The stick asks for g.** Hands off, it goes on along its line at any speed; hard back is 4 g and no more, however fast. Slow, the
  wing's angle is held short of the stall: with the stick hard back it mushes, wings level. No swing, no propeller's drag or wash.
- **The turbine takes its time:** 3 s from idle to 90 %. In the air with the flaps at landing it idles faster and needs 1.8 s; the air
  brakes stand out meanwhile, take up the push, and fold as the throttle opens. On the wheels it drops to ground idle.
- **Low and slow, it warns** (seen and heard), from where the speed will be in 2 s and how fast it sinks for the height left. Full
  power 1.5 s after the warning, from a glide at idle sinking 5 m/s: from 45 m it is saved with 6 m or more to spare (3 m in calm weather's bumps), from 15 m with
  1 to 3 m. Above about 5 m/s of sink, or later than that, it lands hard. A normal approach is silent.
- **Strips:** it stops in 164 m of paved runway and 206 m of grass. The menu says "short" or "very short for this jet"; none is barred.
- Its own model, panel (large figures for speed, height and engine), sound, and wheels that fold by speed. The folding is only drawn:
  the flight model's wheels are always out, so nobody can land without them.
- Tests: `tests/jet.js` (also on its own: `node tests/jet.js`); `tests/speed.js` measures the world at a jet's speed.

## Dragons and iguanas (23 December 2026)

Two kinds of large lizard, made here from the bones out like the great animals and run by the same system (`docs/ARCHITECTURE.md`, "The big lizards").

- **The Komodo dragon**, 3.6 to 4.5 m long: beaded grey-brown scales with paler and rusty patches, loose folds round the neck that deepen on the side it turns its head to, bowed legs, a forked tongue. It lies in the sun, raises its head, walks
  with its whole body swinging, stands its ground, hisses with a swollen throat, and may rush a few steps and stop short. It hurts nobody.
- **The iguana**: the green one, 2.4 to 3.3 m, with its comb, dewlap, cheek plate and banded tail, on driftwood by rivers and still water; and a dark, blunt-nosed, salt-crusted
  shore kind, 2 to 2.9 m, in groups on rocks by the sea. They bob their heads, and when you come near they run for the water one after another, go under, and climb out again later.
- **Where:** Home Key (two beaches and the north shore, a short walk from the strip), The Blank and Veilcrown. Home Key's are the first animals of this system on a start island.
- **Walking like a lizard:** they turn only as they walk, in clips made for the bend, so no foot slides; and they lie along rocks and logs, not through them. On Home Key they stand on the ground as it is drawn.
- **No two alike:** sizes and coats vary from one to the next.
- **Mended after the first pictures:** the sea rocks carry a scanned rock surface, unfolded so that nothing is stretched and no seam crosses their tops; and the dragons of The Blank and
  Veilcrown lie on ground trodden bare, where they can be seen, no longer hidden in the grass.
- **Tests:** someone walks up to every group: the iguanas flee and come home, the dragons stay and stop short, nobody lies in the water or on a strip, no foot slides, and
  a group costs no more than its budget. New scenes 282 to 290 in `tests/shots.js`.

## A sea with some size (23 December 2026)

The waves looked flat: in fair weather the swell was 0.24 m high and 70 m long. The numbers are in `src/data/sea.js` (version 2).

- **Heights** (wind sea and swell together): calm nearly flat as before (0.15 m), hazy 0.6 m, fair about 1 m, scattered clouds about 1.5 m, showers about 2 m. Most of it is a long swell, so an aircraft rides over it instead of being hammered.
- **Sets.** `fan` (new, by weather) spreads the four swells wider round their common direction, so crests come in sets, begin and end, instead of running as even lines.
- **Shelter counts for more:** behind an island 12 % of the swell is left (it was 35 %), so bays stay quiet.
- The length was chosen by flying: at 50 to 55 m a beginner's take-offs begin to break hulls and floats at this height, at 68 m they do not.
- **The wind's streaks** come in bunches; one and the same streak used to stand in a row every 11 m.

## Dolphins and whales (23 December 2026)

Three animals of the open sea, made here (`art/scripts/creature_cetacean.py`, `creature_def_dolphin.py`, `creature_def_humpback.py`, `creature_def_bluewhale.py`)
and drawn by the system of the great animals (`docs/ARCHITECTURE.md`, "The dolphins and the whales").

- **The dolphin**, 2.6 m, in schools of 5 to 12: they breathe, leap, leap with a turn, ride at the bow of a flying boat on the water, circle one that lies still and
  boats at anchor, and come under a low slow aircraft. They leap no nearer than 12 m to anything afloat and never touch a hull.
- **The humpback**, 14 m, with long flippers and a knobbly head, sometimes a mother with her calf: it blows, rolls on its side, lifts its tail as it dives, and now and then breaches.
- **The blue whale**, 25 m: a plume 9 m high that is seen from a kilometre away. Whales come up for a few breaths and are gone for two to four minutes.
- **The sea answers:** they ride the real waves, water runs off their backs, rings, foam and splashes follow them, and under the water they are a dark, blurred shape,
  fainter with depth.
- **Where:** four schools round Home Key, so whoever flies out over the sea meets dolphins within a minute and a half; whales between the islands and off Veilcrown, the
  Stone Choir and The Blank; and in the generated seas wherever the water suits them, the same for everybody.
- **Manners:** no part of a whale comes up within 30 m of an aircraft on the water or a boat; they dive from a low aircraft; they keep off the water in front of strips.
- **Sound:** breaths, splashes, whistles, and the humpback's song faintly when you are on the water near one. All synthesised.
- **Tests:** `node tests/sealife.test.js` runs hours of it in half a minute, without a page; `tests/flight.test.js` runs the same. New scenes 290 to 306 in `tests/shots.js`.

## The Tide Runner lands without being thrown up (23 December 2026)

A wave met at landing speed kicked the flying boat's nose up in 0.15 s and threw it as much as 15 m high. It then stalled and fell on its bow, now and then hard enough to break the hull.

- **The cause** was the planing plates behind the bow: on a steep face each pushed with up to 7,000 N. They now push at most 2,000 N (the bow keeps its 7,000, to hold the nose up), the water gives less back to a hull on its way out of it and holds it when it rises faster than 2.2 m/s, and its pitching in the water is damped (`rise` in `src/data/hull.js`). The knock that breaks the hull is as it was.
- **512 landings in each sea**, 16 headings and 32 moments in the waves, by a pilot who flares again after a hop:

| | Hulls broken, before and now | Highest after the first touch, before and now | Take-off run, before and now |
|---|---|---|---|
| Fair | 0, 0 | 8.2 m, 1.4 m | 233 m, 242 m |
| Scattered | 6, 0 | 11.9 m, 2.2 m | 230 m, 239 m |
| Showers | 16, 0 | 13.1 m, 2.8 m | 216 m, 236 m |

- **Two flight tests** (`tests/tide.js`): a wave face doesn't throw it into the air, and its bow doesn't dig in.

## Solid clouds (23 December 2026)

Close to, the cumulus on Balanced and on WebGL 2 were piles of flat puffs that turned to face you. They are now solid: four cloud shapes made here (`art/scripts/clouds/make_clouds.py`), each drawn as one box that a pixel looks through, lit from six sides, flat underneath, the same cloud from wherever you look (`src/render/solidclouds.js`).

- High with WebGPU keeps its volumetric clouds. The puffs are still there until the shapes have loaded (1.5 MB, once), and with `?puffs` in the address.
- Not timed on a phone.

## Rocky hills (23 December 2026)

The Blank's hills looked alike: one soft surface, rock wherever it was steep. Now one map says what lies where (`src/world/land.js`), and everything goes by it.

- **Clear parts:** grey rock faces in two kinds of stone, scree under them with fallen boulders, worn earth, grass that is dry on the sunny ribs and green with fern in the hollows, and hills with and without forest.
- **The same for all:** no tree stands on bare rock, tufts and animals keep to the grass, and the wheels roll easily on rock and badly on loose stones.
- **Boulders** are baked again from the same scanned stone as the faces (`art/scripts/rocks_rescan.py`).
- **Five mountains, five shapes** (The Blank): the Elder broken into arms, gullies, ledges and several tops; its neighbour the same in small; a round hill under a crown of rock; a sharp ridge with a saddle, a green gully and a wooded ledge in its northern wall; and a tilted block with a high meadow you can land on. The smooth slab in the north-eastern wall has cracked, and its edge has broken away. Strips, herds, secrets and paths are where they were.
- **No broken ground** (The Blank): where a hill, a river or a lake met the land there could be a sheer step of up to 65 m, which one fell through on foot. The parts now run into each other (`whole` in `data/epic.js`), and a check looks over the whole island. Veilcrown and the Stone Choir still have such steps.
- Next: the other islands.

## Trees that differ (23 December 2026)

The trees looked too much alike: a few models at nearly one size, mixed evenly everywhere.

- **Twenty-four new trees**, told apart by outline: a giant on buttresses, an umbrella, a pole with a tuft, a fig on its hanging roots, a
  tree on stilts, tree ferns, young trees, dead trunks, and two more forms each of oak, spruce, pine, birch and acacia.
- **Sizes:** a canopy of 24 to 34 m, young and middling trees below it and along the edges, and now and then a giant, alone, of 40 to 48 m.
- **A closed canopy:** wide crowns touch each other, narrower trees stand between them, and what is small fills in below, where the
  floor is litter and low green. Crowns have lobes and sprays at their edge. One canopy tree in fifteen spreads
  half as wide again; what would stand wholly under a wide crown is left out.
- **Stands:** a forest is a patchwork, each stand with its own shade of green. Each stand has a few kinds of its own and runs into the next; young trees, ferns and dead
  trunks keep to clearings and edges. On the authored islands, the island chain and the generated world.
- **Pine needles** are drawn thicker, so a pine keeps its crown at a middle distance; they were a pixel wide and vanished.
- **Leaves:** smaller on the rainforest tree, the broadleaf and the oak. Crowns are darker inside, underneath and towards the rim, near
  and far alike. Each kind has its own green, and one tree in many is in flower.
- **The same colour near and far:** each tree's own colour (its leaves', its wood's, its flowers') is worked out once
  (`world/flora.js plantColour()`) and given to its models and its far picture alike. Far trees in flower no longer glow white, and a
  stand on the authored islands keeps its shade of green when its trees become models. The tests hold every far picture within 15% of
  its full model's brightness.
- **Bark:** the pale kinds were chalk white in the sun; now grey-brown, dark in the furrows, mossy down one side.
- **Cheaper far trees:** a far tree's card is drawn no bigger than its picture.
- **Places:** no plant has moved: only which tree stands there, and how large, has changed. On the generated world a tree over 26 m
  keeps clear of the approaches for 1,100 m instead of 600.
- `tests/fixtures/determinism.json` was recorded again for it (kinds and sizes of plants).

## No line across the mountains (23 December 2026)

A thin bright line ran dead level across the big islands at eye height, plain in 4K pictures. The haze over something tall (`tallHaze` in `src/world/epicland.js`) is thinned by the mean height of the way to it, but within 4 m of the eye's own height it was not thinned at all: a band 8 m tall in full haze. It now takes the thinning at that height. A test looks at a wall 5 km off from 160, 450 and 1,100 m, and three new shots (224 to 226) look at Veilcrown level from the sea.

## More power (23 December 2026)

Flown in VR, the aeroplanes felt short of power: full throttle, and still hard to gain height. Now they climb about twice as fast.

- **The engines:** `BASE.thrust` 3,000 to 5,100 N, and a propeller that pulls hard when slow and gives out sooner (`propV` 112 to 90 m/s), so the climb gains far more than the top speed. The glide, the approach and the landing are as they were.

| | Best climb, ft/min | Top speed, kt | Take-off run, m | Landing run, m |
|---|---|---|---|---|
| Sky Runner | 892 to 1,646 | 120 to 126 | 406 to 244 | 73 |
| Bush Runner | 957 to 1,806 | 107 to 116 | 283 to 172 | 54 |
| Tide Runner | 761 to 1,534 | 98 to 108 | 339 to 203 | 55 |
| Twin Runner | 1,172 to 2,083 | 128 to 131 | 386 to 240 | 84 |

- **Old saves:** the engine upgrade gives 6% a step instead of 18%, so an aircraft with all five climbs about as it did, or a little better.
- **The automatic trim** (Arcade) winds in the fixed 240 Hz steps, not once a frame, so a take-off is the same at any frame rate.
- **Tests:** the climb at best speed and slow with a notch of flap, the engine's heat in it, the upgrades on top of it, and full power with full flaps. The golden flights are recorded again, because every one of them flies with the engine. The slope check climbs 4% as well as 2% (2% now costs a stronger engine about 3%, not 5%), and the Tide Runner may leave the water after 80 m (it takes 114 m, before 150 or more).

## Free flying (23 December 2026)

For now the game is just flying: pick any aircraft, pick a place, and go. Deliveries, money, upgrades, buying aircraft and owning airstrips are out of sight, not gone: `MODE.free` in `src/data/mode.js` is the one switch, and with it off the full game is back as it was (`?mode=full` in the address shows it without changing anything).

- **One chooser** (`src/ui/freefly.js`): the four aircraft and the place to start from, in the main menu with the aircraft standing beside it, on a card after a landing, from the pause menu (in mid-air too) and after a crash.
- **Every ordinary island and practice strip is charted from the start**, and so is the way to the mainland's first strip. The hidden islands stay hidden until they are heard of or seen; what is found there says its piece and pays nothing.
- **Nothing blocks the player:** the tank fills wherever the aircraft stops, on land or water, landings cost nothing, and a crash is one tap from the next take-off.
- **The map** guides you to a place in the middle of a flight, or starts you from it.
- **Saves:** free flying keeps a record of its own beside each slot, begun from what that slot had found. The full game's saves are never written (`tests/free.test.js` compares them byte for byte), so everything earned is there when the switch goes back.
- **Aircraft fly as built,** without upgrades, with an empty hold. The flight model is unchanged.
- **Tests:** the full game's tests ask for the full game (`tests/mode.js`); free flying has its own, among them one that reads every screen, message and place panel for a word about money or freight. `tests/shots.js --only=free` draws its screens at desktop and phone size.

## Tests on GitHub, and a lost message (23 December 2026)

- **The tests run on GitHub** for every pull request, in seven parts side by side, and pass only if every check on the list
  ran exactly once (docs/ARCHITECTURE.md, "The tests on GitHub").
- **"Charted" is no longer lost:** charting the island you are heading for also starts the approach to it, and "On final" took
  the message's place at once. It now comes after it, 5 seconds later.

## The horned animals far off have their bodies back (22 December 2026)

- The furthest model of the horned animal was a head and shoulders with no body, legs or tail
  (`docs/art/creatures/horned_far.jpg`: the next model, the old furthest one, the new one). Blender's decimation cannot
  collapse the sheets of the frill and took everything else instead. `far()` in `art/scripts/creature_mesh.py` now makes
  that one model from the next finer one: 156 triangles (it was 230) and the whole animal. The small runner's furthest
  model had lost the end of its tail the same way, and has it back (72 triangles; it was 74). Nothing else in the art changed.
- A test measures every animal's models against its finest one.

## The Tide Runner: a flying boat (22 December 2026)

- A fourth aircraft, original, in the spirit of the modern two-seat amphibians (`docs/AMPHIBIAN.md`: the research, its
  sources, the numbers it was matched to, and notes for the VR port). 1900 coins, two crates fewer, a gentle stall.
- **A hull on the water** (`src/flight/hull.js`, `src/data/hull.js`): it floats, climbs its bow wave, planes on its step,
  leans on its sponsons and steers with a rudder in the water, on the same waves as the floats. Automatic wheels, with
  **G** to set them by hand.
- **Its own look:** a new Blender model (`art/blender/amphibian.blend`, `art/scripts/amphibian_*.py`), with a simpler one
  made in code until it loads (`src/plane/boat.js`); an angle-of-attack panel; spray from the chines; wings that fold in the
  hangar. `src/plane/frame.js` holds what differs by airframe (the pilot's eye, cameras, hangar views).
- **Room in the cabin** for a 180 cm pilot, measured by script on the model and checked by the tests
  (`docs/AMPHIBIAN.md`), since it will be flown in VR.
- The three other aircraft fly exactly as before (their golden flights are unchanged), and saves need no change.

## Developer mode: the whole map, and teleport (22 December 2026)

- With developer mode on, the map shows every place as charted, found or not: the named chain, the practice strips and
  islets, the authored islands with their hidden strips and things, and no fog. The save's discoveries are not touched; a
  place's panel still says *Not found yet*.
- **Teleport** (`src/game.js` `teleportStrip`, `teleportAir`; `src/devmode.js`): onto any strip, or into the air over any
  point tapped, 200 m clear of the ground and rock within 1.5 km. A globe button opens the world map (`src/ui/geomap.js`),
  where any point of the planet can be picked.
- The home islands near the aircraft are built however far the player has got, one at a time as it flies on.

## Towards a photograph: scanned surfaces, the land's own shade, a camera's colours (22 December 2026)

- **A surface library** (`src/data/surfaces.js`, `src/render/surfaces.js`, `art/scripts/surfaces/`): 25 surfaces from Poly
  Haven's CC0 scans, the first files here not made for the game (surfaces only; `assets/CREDITS.md`). De-lit, calibrated and
  packed by script; any shader takes a layer by its name. Height-blended, never repeating, projected from the sides on
  cliffs, and read only where a pixel shows them.
- **A test area:** Home Key's beach, forest edge and airfield, `?surfaces=old` against `?surfaces=new` from the same spots
  (`tests/shots.js --only=area`).
- **Light on the land** (`src/world/landshade.js`): the hills' shadows and the valleys' shade from eight horizon angles a point,
  at any hour, with no shadow map; written to be ported to the VR build as it is.
- **Trees:** scanned bark, a colour of its own for each tree, sun through the far side of a leaf.
- **Colour:** the grade is a 32³ table (`src/render/grade.js`), the same one for the web and Unity.
- **A fix round:** evening light and bounced sunlight in the shade, neutral grey cliffs in place of black and blue ones, a darker
  and grainier runway, sand that thins out into the grass, greener grass and browner soil, and the hills' shadow on props,
  buildings and the aircraft. Fewer uniform writes a frame.
- **Next:** the other islands and the streamed ground; the leaf cards themselves (still cut-outs); a finer ground mesh, as the
  hills are smooth between points 7.5 m apart.
## The Stone Choir: a bay of standing stones (22 December 2026)

The third of the Sleeping Isles to be built (`docs/EPIC_ISLANDS.md` has where everything is).

- **The island:** a crescent of limestone cliffs 32 km east of Home Key, 670 m at its back, one sea gorge through it, and a bay of
  pillars up to 330 m high with nine rock arches among them. Three strips, one of them on top of the largest pillar.
- **Twelve hidden things** in two new ways: a row of arches flown one after another, and things that are only there at an hour of the day.
- **It hums:** eight notes over the bay, a different chord on each side of it, made here from oscillators.
- **The scanned rock's first island:** cliffs, grass, sand and forest floor from the surface library, over the island's own colours.
- **Animals:** four new models (a dolphin, a turtle, a monkey, a tropicbird), swifts that gather at dusk, dolphins that leap in schools.
- **The way on:** Veilcrown's last secret points here, and this island's to The Blank. Saves that were already led to The Blank keep it.
- **Put right on the way:** the scanned rock no longer speckles on WebGL2 (on Home as well), and developer mode's teleport clears the
  authored islands' narrow pillars and ridges.

## Prehistoric animals for the epic islands (22 December 2026)

Art, for the web game and the native Quest 3 build: the residents of the Blank (`docs/EPIC_ISLANDS.md`, "Creatures").
Nothing in the game draws them yet; that comes with the island. The designs are original, from published skeletons,
skin impressions and trackways.

- **Nine animals:** the giant long-neck (22.6 m, 32 tonnes) and its young, a horned grazer with a painted frill, an
  armoured one with a tail club, a duck-billed herd animal, a large hunter, a feathered pack hunter with real wing
  feathers, a pterosaur 9.6 m across that can fly beside an aircraft, and a long-necked marine reptile that comes up to
  breathe. Each has 28 to 38 bones, four levels of detail (about 11,000 triangles down to about 150; the small one
  4,000) and six to seven clips: standing, feeding, walking, running, looking up at an aircraft, calling; gliding,
  flapping, soaring and stooping; surfacing and diving.
- **Feet that stay put:** the legs are placed foot first and the ground moves back at exactly the clip's speed, so a planted
  foot does not slide; the speed is recorded per clip and the slide is measured on the finished model.
- **Skin worked out in 3D:** polygonal scales, larger studs, folds that sit at the joints, feathers that overlap, and
  colours, baked with the sculpture's own normals into four shared 2048 atlases. No seams, no stretching.
- **Herds on the graphics chip:** every clip is also baked to a small bone texture, so a whole herd is one instanced draw call
  with every animal at its own moment. The format and a shader are in `art/export/quest/creatures/README.md`; the web
  form (TSL) is in `tests/creatures.html`.
- **Files:** `assets/creatures/` (Draco and WebP, listed in the manifest as `creature.*`, all lazy: nobody downloads
  them until an island asks) and `art/export/quest/creatures/`; `creatures.json` in both has sizes, masses, speeds, herd sizes,
  habitats, how near they let you come, the sounds they need, the clips and the levels of detail.
- **Checks:** `python art/scripts/creature_check.py` reads the files back and compares the skinned form with the bone
  texture; `node tests/creatures.js <outDir> [--webgl]` draws them in three.js on both backends. Pictures:
  `docs/art/creatures/`.

## The Sleeping Isles: Veilcrown, the first epic island (22 December 2026)

The home islands are a kilometre across and 50 to 160 m high, and no fresh water was drawn anywhere: the generated
world works out its rivers and lakes (`world/drainage.js`), but only the developer's map shows them. This adds a set of
big authored islands, designed in `docs/EPIC_ISLANDS.md` (six of them, each with a map and a skyline), and builds the first.

- **Veilcrown**, 18 km east of Home Key: a drowned crater nine kilometres across with walls up to 1,590 m, a jungle and
  a lake 290 m up inside, one gap in the rim, and a river that leaps 224 m through it into a canyon. Seen on the horizon
  from Home Key's runway; sighted from much further off than other islands, because it is so high.
- **Three strips:** by the sea, inside the crater (one way in and out: new `oneWay` strips), and one on no chart.
- **Twelve hidden things**, found by flying through them, passing near and low, coming at night or landing. They pay once,
  are marked on the map, and the atlas gives hints of the next. Save version 12 keeps them; version-11 saves migrate, and
  hear of the island as a rumour. Nothing that existed moved: every older number in `determinism.json` is unchanged.
- **Islands as data:** `src/data/epic.js` lists building blocks (rims, horns, gullies, canyons, terraces, lakes, river
  courses, pillars), and `src/world/epic.js` turns them into heights at about 3 µs a point. Arches, roofs, overhangs and
  standing stones are chains of balls: the mesh and the collision come from the same data.
- **Drawn for its size:** ground tiles finer the nearer, all made in workers; cliffs textured from their sides, with moss on
  all but the sheerest; a relief map that lights the far slopes; the mountains' shadows worked out as the sun moves, on
  phones too; about 300,000 trees, thinned with distance; haze that lies low, so peaks stand out of it.
- **Inland water:** lakes that mirror the mountains without drawing the scene twice, rivers that run and break, falls
  whose streaks stretch as they speed up, with spray, a rainbow and a roar; mist over the lake at dawn, steam over hot
  springs. With the Floats upgrade you can alight on the lake (`physics.js freshLevel`); the sea's own flights are unchanged.
- **Life:** gulls that go up as you pass, eagles, herons, ducks, deer, seals, crabs and butterflies, from the Quest build's
  wildlife packed for the web (0.7 MB). A hook for large animals waits for their models.
- **Checks:** every strip's ground and approach, every opening, the water in its bed, the finds, the landings, the rock and
  the lake, the migration, and the island drawn on WebGPU. New shots 200 to 223; new `isle-*` scenes in `tests/perf.js`.

## The sea as a simulation: one wave model drawn, ridden and heard (21 December 2026)

- **One wave model** (`src/data/sea.js`, `src/world/waves.js`, `src/world/seastate.js`). Twelve trochoidal waves, four
  of swell and eight of wind sea, from the flight's wind and weather: the wind sea's height and period grow with the
  wind and the weather's fetch (0.15 m of swell and ripple on a calm day, 0.4 m in a 10 kt breeze, 1.2 to 1.4 m under
  showers at 20 kt), a slow swell arrives from another bearing, and the crests sharpen up to a set steepness.
  Deterministic (the project's sine), on the flight clock, carried through moves of the floating origin. It gives
  the height, slope and water velocity at a point; the shader is sent the same waves, and a test reads the real
  shader's surface back from the GPU and holds the two together (0.1 mm on a rough sea).
- **Drawn from it** (shots 130 to 137, 102 to 104). On High the sea near the camera is a polar grid moved by the
  waves, each fading out where the grid's cells grow past its length, flat beyond; the normal comes from the same
  waves, weighted by each one's length against the pixel, so from 1,500 ft the swell and the wind sea read as wave
  trains with no tiling. Whitecaps where the crests pinch in a wind, streaks of foam down the wind, sun glitter along
  the waves' slopes. On Balanced the sea stays flat, shaded by six of the waves.
- **Shores.** Waves grow as the water shoals and die between the breaking depth and the waterline; the wind sea is
  cut in the lee of land (a second shore-map channel, looking upwind) and the swell less, so the lee side of an
  island is calm and its windward shore has the surf.
- **Floats** (a new upgrade, 900 coins; `FLOATS` in `src/data/sea.js`; save version 11). Eight points along the two
  floats ride the surface: buoyancy along the wave's normal, planing lift on the forebody, water drag, the water's
  own motion. A calm take-off runs about 490 m; a calm landing is as gentle as a runway's; a rough sea pitches the
  aircraft 7° at rest, doubles the take-off run or breaks a float, and a wingtip in the water capsizes it. The same
  result at 30, 60 and 144 fps to the last bit. A wheeled aircraft ditches on the wave, not at height zero;
  land-plane flights that don't touch the sea are bit-for-bit as before (a test now flies `tests/fixtures/golden-flights.json`
  again and gets every stored state exactly).
- **Put right in review.** The aircraft stood 0.55 m too low on a strip with floats fitted (their wheels were pushed
  into the ground); the hangar had no view of the Floats upgrade; the wake was drawn as overlapping arcs and vanished
  as the aircraft lifted off; whitecaps and surf were smooth white blobs and are now broken, lacy foam; fine ripples
  close to the camera on High.
- **Effects from the same place.** A wake behind the floats with two arms and wavelets, spray from the bows, a ring
  where the aircraft alights, the streak a low pass's propeller wash ruffles (written so a rotor's downwash can
  drive it), rain rings under showers; surf and the water along the hulls are heard by the sea state.
- **Not done:** the generated world's lakes and rivers are still not drawn (the drainage model knows where they are; the authored
  islands' are, above); the sand does not stay dark after the swash; no refraction by the moved surface; on Balanced the sea is
  drawn flat, so in a rough sea the floats visibly ride waves that are only shaded.

## Detail props and wildlife for the Quest build: things to find on foot (21 December 2026)

Art only, for the native Quest 3 build, where the pilot can now get out and walk. Nothing in the web game, its
saves, the world or the flight model changes; the placement rules are suggestions for the VR build's scatter.

- **112 small models** in `art/export/quest/props/`, each with a LOD1 where it is worth one, a sidecar and an entry
  in `props.json` (the plants' format, plus placement, animation notes and named pivots):
  - ground litter (24): twigs, a fallen branch, cones, leaf piles, pebbles, mossy rocks, four kinds of mushroom, an
    anthill, a burrow, a nest with eggs, bones, a shed antler, tussocks, a feather;
  - the shore (13): shells, driftwood, seaweed and wrack, a crab, a starfish, a washed-up buoy, a rowing boat pulled
    up on the sand, a mooring post with rope;
  - the airfield and human traces (36): chocks, tie-down rings and ropes, cones, drums, jerry cans, a hose reel, a
    toolbox, crates, pallets, sacks, a ladder, a wheelbarrow, a bench, a picnic table, a fingerpost, the strip's name
    board (blank, with its text area in the sidecar), fences and a gate that swings, a fire ring, a chopping block,
    firewood, a tent, a rucksack, a shed, a mailbox, a bicycle, old tyres, a rusted pickup and a tractor;
  - wildlife (16): gulls standing and gliding, a songbird, a crow, a duck, a heron, an eagle, a rabbit, deer standing
    and grazing, a sheep, a fox, a seal on a rock, two butterflies and a dragonfly. Wings, necks, heads and tails
    that turn are child nodes with their pivots at the joint, and UV2 x says how far each vertex moves;
  - 23 ground decals: skid marks, oil, cracks and patches, puddles, worn grass, a footpath, tyre tracks, apron paint,
    boot prints, a scorched ring.
- **Two atlases, three materials**, so the lot batches: one 2048 swatch-and-card atlas (opaque and alpha-cut) with
  normal and ORM maps, and one 2048 decal atlas. Parts take their colour from vertex colours.
- **Budgets**: scatter by the thousand stays at 2 to 190 triangles; things seen from a metre or two use 60 to 880
  where the silhouette gains (the boat 826, the tractor 876, the bicycle 614), with a LOD1 of 12 to 292 for distance.
  All 112 LOD0s together are about 18,500 triangles.
- Review renders in `docs/art/props/`: a contact sheet per family (LOD0 beside LOD1, with a 1.75 m figure or a 10 cm
  ruler; the back of a face shows magenta) and three scenes at eye height: an apron corner, a beach, a forest floor.
- Made by `art/scripts/env_props_*.py`; the models are also in `art/blender/props.blend`.

## The sky, third round: soft cloud edges, cooler golden hour, cheaper shadows, clouds over mountains (18 December 2026)

- **Soft, wispy edges in place of grain and stair-steps (shot 119).** The volumetric march walks in two paces: long
  strides through clear air, and where they meet cloud a step back and short steps of a few metres (the first hit had
  varied by a whole stride from pixel to pixel, which drew the edges as grain). The short steps never get so short
  that the march can't reach its end (from inside a cloud the sky had shown through, shot 114). The half-resolution
  rays move by a sub-pixel jitter each frame (an R2 sequence) that the temporal pass averages, so the coarse pixel
  grid no longer shows as steps on the silhouettes.
- **The cloud noise remade** with no features smaller than four texels (its finest Worley octave had two-texel cells,
  which read as voxels close up), and a slow lobe noise that breaks the cover map's smooth domes into heaps. The
  detail that eats into the edges fades by each pixel's footprint, so far clouds stay whole and near ones fray.
- **The light:** the multiple-scattering octaves take a greyed sunlight (the orange of the low sun stays in the first
  bounce: golden-hour clouds are lavender-grey in the shade, not brown), and the brightest parts roll off in a soft
  shoulder rather than clipping to a flat white (the close-up "plastic" look).
- **Cheaper cascades (High).** The streamed ground casts only into the two nearest cascades (its draws were most of
  what the four cost; further out its shadows are its own hills' shading, which the light gives anyway), on a layer
  of its own (`render/graphics.js` `LAYER`); the two far cascades are redrawn every other frame, by turns.
- **Cumulus rise over high ground** (weather data v5, `CUMULUS`): each cloud is lifted to stay at least 450 m above
  the highest ground under it (looked up a cloud a frame, eased), so the bases no longer cut into mountains in the
  far streamed world; the rain shafts reach down from the lifted base, and the cover map is lifted the same way.
- Shot 130 (cumulus over snowy mountains); `tests/perf.js --shots=` (a screenshot of each scene as measured),
  `--scenes=` and `--eval=`; `?nocull` draws every streamed tile (to measure).

## Flora, third round: flowers on Balanced, swaying bushes, the islands' undergrowth, far tree shadows (16 December 2026)

- **Flowers drawn as blades read as flowers.** Each head quad is cut in the fragment shader to its kind's shape
  (ground cover data v3, `HEADS`): daisies' rays round a yellow eye, poppies' and buttercups' cups, lupin, fireweed
  and heather spikes of florets, seed heads on the grasses and cattails. No more vertices: the blade material is
  alpha-tested. Balanced (which draws most flowers as blades) no longer shows coloured squares.
- **Bushes and saplings sway** by their second UV set (the wind channel), with the same wind as the grass: the kits
  keep the channel for every `flora.*` material and its position node moves each vertex (`world/envkit.js windAt`,
  shared with the ground cover now).
- **The home islands have undergrowth** (scenery data v5, `UNDERGROWTH`): berry bushes, roses, junipers, birch
  saplings, logs, stumps and stones by the splat under each spot (thickest along the woods' edges), by island type,
  off the strips, their ends and aprons, beaches, rock, water and approaches; drawn in the streamed undergrowth's
  pools. Tests: the rules, and the same placement every time.
- **The boreal rules tidied:** the forest's set (ferns over moss) only well inside the trees (`forestFrom`), fewer
  ferns and no clover under the spruce.
- **The far trees cast shadows (High).** Beyond the near models every plant casts through an alpha-tested card of
  its impostor turned to the sun, into the three far cascades only (a layer the nearest cascade and the main view
  don't see): forest shadows out to 2.5 km at a low sun instead of stopping at 70–95 m.
- Shots 123 (a home island's undergrowth) and 124 (Balanced flowers close up); `tests/shots.js --query=` to compare
  a scene with a switch such as `?nofarshadows`.

## The sky, second round: volumetric clouds, cascaded shadows, the shallows (16 December 2026)

- **Volumetric clouds (High, WebGPU).** The cumulus are raymarched at half resolution through a 3D Perlin-Worley
  noise shaped by a cover map drawn from the clouds' (unchanged, seeded) layout: flat bases at the condensation
  level, heaped cauliflower tops, Beer's law with powder and multiple scattering, a silver lining towards the sun,
  the atmosphere's light and haze, a temporal pass that finds each cloud in the last frame by its own distance, and a
  depth-aware upsampling. A new effect (*3D clouds*, Settings, Graphics). Its cost is in `docs/PERFORMANCE.md`.
- **Baked puffs elsewhere (Balanced, WebGL).** The puff clusters now draw four puffs baked from heaps of balls broken
  into cauliflower (thickness, normal, opacity), lit by their normals, thin edges glowing towards the sun, cut flat
  at the base: no more cotton balls.
- **The cover map** (`render/cloudfield.js`) also gives the clouds' shadows their real shapes (in place of 30
  ellipses) and tells when the camera is inside a cloud.
- **Weather data v4**: `cover` (how wide the clouds spread) and `tops` (how tall), and bases within a fifth of the
  spread of the condensation level.
- **Cascaded shadows (High).** three's `CSMShadowNode`, vendored: four cascades out to 2.5 km, texel-snapped, faded
  at the far end, each with its own depth range and bias. The streamed ground casts on High (terrain data v3,
  `shadows`), pushed down under the sea. Balanced keeps its single map. Still to come: the plants' middle band and
  impostors cast no shadow (`world/flora.js`, `world/biomeflora.js`), so forests throw long shadows only near.
- **The shallows.** The shore map was read flipped in z, so each island's shallows showed mirrored across the map as
  a ghost shelf with a hard curved edge in open water (shot 113); read the right way round, and faded out at the
  map's edge, so no line crosses the water.
- **No straight line through the sea (shot 104).** The sea is opaque where deeper than about 5 m (the floor's colour
  mixed in as before), so the edge of the streamed ground under the water no longer shows through.
- **A meadow's shadows (shot 109).** The light through blades and leaves now follows the sun's shadow: the aircraft's
  long shadow on a backlit meadow is a shadow, not a blue-green patch with bright grass standing in it.
- New shots: 119 (towering cumulus from 3,000 ft), 120 (into a cloud), 121 (cumulus close, level with their bases),
  122 (an island at a low sun from 1,000 ft).

## Flora in the game: meadows, drifts of flowers, reeds, undergrowth (16 December 2026)

The Blender plants of the round before, placed. Ground cover version 2 (`src/data/groundcover.js`), biomes version 2
(`src/data/biomes.js`: the undergrowth), screenshots 105–109.

- **Ground cover from the Blender clumps.** Meadow, tall and dry grass, reeds, lupins, daisies, poppies, buttercups,
  fireweed, heather, clover and ferns over moss are kinds of the ground cover, drawn as their models (the full one near
  the camera, the decimated one beyond), swaying by the wind weights in their second UV set. The old fern and grass
  clumps are gone; the code-made blades remain for the short tundra grass, sedges and small flowers, and stand in until
  the models are in. Each clump shares its material's one atlas.
- **Meadows by biome, in drifts.** Temperate meadows dense with grass and flowers (daisies, buttercups, lupins, poppies,
  a little fireweed); each kind in drifts of its own, not a salt-and-pepper sprinkle. Golden dry grass on dry ground,
  heather and fireweed in the boreal open and on the tundra, clover and ferns under the trees, reeds along the shores
  (in the first few metres above the sea; the streamed land has no lakes or rivers drawn yet).
- **Denser near, one colour far.** High spaces the spots 0.55 m apart (was 1.1), every one drawn to 24 m, then fewer and
  wider out to 90 m, the flowers thinning first; a far cell makes only the spots it draws. Each grass clump takes the
  ground's colour under it in proportion to its own mean colour, so where the cover ends the ground carries on in the
  same colour.
- **Undergrowth.** Berry bushes, wild roses, junipers, young birches and spruces, fallen logs, stumps and stones on the
  generated land: two more spots a lattice cell, most along the forests' edges, gathered in thickets by a noise, by
  family (temperate: roses, berry bushes and birches at the edges, logs and stumps under the trees; boreal: spruce and
  birch saplings, junipers, logs and stones), never on strips, aprons, approaches, water, beaches or snow; drawn as
  models to 230 m (High) or 90 m (Balanced). Kept apart from the plants, so the stored world numbers and the Quest
  port of them are unchanged.
- **Sun through the leaves.** Looking towards a low sun, the grass, flowers, ferns and the trees' and bushes' leaves
  glow with the light through them (`render/sky.js` `translucency`, added in each material's own colour; not bark,
  wood or stones). Screenshot 109.
- **Shared flora materials.** The flora set's materials are shared by name like the islands' plants (one batch each),
  later files' copies of the atlases are let go, and its bushes' cards are lit with normals leaning to the sky, so their
  shaded side isn't black.
- **Tiers.** Balanced draws three cover models (meadow and dry grass, ferns), decimated only, the rest as blades, to
  42 m with 1 m spacing; High draws them all.
- **Tests:** the undergrowth grows by the biome and densest at the forests' edges, only undergrowth kinds, the same every
  time, never under water, on beaches or snow, and apart from the plants; nothing (plants, rocks or undergrowth) on the
  generated strips, aprons, approaches or among the houses; the meadow's flowers stand in drifts of one kind and the
  reeds only by the water.

## Flora art: ground cover, bushes, a new Scots pine, Quest plant set (16 December 2026)

Art only: new plant models made in Blender, listed in the manifest but not yet placed by the game (the scatter is a
later step). The one change you can see in the game is the rebuilt Scots pine in the temperate and boreal forests.

- **Card atlases made from real 3D plants.** Every card picture is a render of a modelled plant (stems, leaves,
  petals, seed heads), from the side or from above, with ambient occlusion and normals: three 1024² atlases
  (`flora_flowers`, `flora_grass`, `flora_shrub`) and a wood set (mossy bark, end grain, lichen stone).
- **Ground cover** (16 to 94 triangles, under the 300 budget): lush meadow grass, tall seeding grass, dry golden grass,
  reeds and cattails, lupins, ox-eye daisies, red poppies, buttercups, fireweed, heather, a clover patch, and ferns
  over moss: bent cards crossed round the clump, with top-view cards near the ground.
- **Bushes and small things** (under 1.5k): a berry bush, a wild rose in flower, a juniper column, young birch and
  spruce, a fallen mossy log, a stump with roots, a scatter of lichen-spotted stones.
- **Scots pine rebuilt:** 3042 triangles (was 4312), a tall bare trunk, grey and fissured below, orange above, a few
  dead stubs, and an open crown of needle pads on near-level limbs; new impostor.
- **Wind data in every new model:** a second UV set holds a sway weight (0 at the root, 1 at the tips) and a phase per
  card or branch, ready for a wind shader.
- **Impostors** for each new plant, like the trees'.
- **Quest 3 set** in `art/export/quest/env/`: every tree, palm, bush and the whole flora set at the headset's budgets
  (trees 1.5k to 4k triangles, bushes under 1.5k, ground cover under 300, LOD1 about 40 %), with impostors, a sidecar
  per plant and `flora.json`, which maps them to the biome models and lists, per biome family, what grows where.
- Review renders in `docs/art/flora/`: a contact sheet of every plant (LOD0 beside LOD1), a flowering meadow at eye
  height in morning light, a boreal forest edge, dry grass in warm evening light.
## Ground cover, the land from the air and the water (16 December 2026)

The ground and its plants and the water, made to look much more real from the cockpit low over a strip up to
1,500 ft (`docs/ARCHITECTURE.md`, "Ground cover").

- **Grass, wildflowers and ferns round the camera** (`src/data/groundcover.js`, `world/cover.js`,
  `world/groundcover.js`): clumps of tapered blades in one instanced draw, with flower and seed heads, swaying in the
  wind with gusts rolling across the field, thinning and shrinking away towards the edge so it never shows; ferns and
  grass clumps from the Blender models (`fern_clump`, `grass_clump`, now in the manifest). Placed on the height
  lattice by hashes, so the same clump stands in the same spot every visit, by the ground's rules: the islands' splat
  slots and the generated land's biomes, nothing on or beside strips, aprons, sand, rock, snow or under water. High: out
  to 95 m, Balanced 42 m with fewer clumps and no models; none above 140 m (70 m) over the ground. Kinds and sets are
  data, so the wildflowers, grasses and reeds being made in Blender plug in by naming their models.
- **The generated land seen from the air** (`world/stream.js`): drier and lusher stretches over a few hundred metres
  to kilometres, a mottle on open ground, a little less saturation, crowns and gaps in the forest canopy, wet sand
  and the swash on its beaches.
- **The sea** (`render/sea.js`): a long swell layer, each ripple layer's strength wandering with its own slow noise so
  the repeat no longer shows as a grid from altitude; deep water all but opaque (the dark floor no longer shows through
  it, nor the edges of the streamed tiles under the generated coasts); a wider waterline far off; and the streamed
  tiles drawn into the shore map, so generated coasts get shallows and surf like the islands.
- Tests: the cover keeps to its rules (none on a strip, its apron, in the water, on sand or rock), is the same every
  time, grows on the generated land and stays within its caps; new shots 97–104 (the cockpit on the strip, meadows and
  boreal ground low, the land and the coast from 1,500 ft, beaches low at home and on the generated coast).
- Cost (`docs/PERFORMANCE.md`): High about +440k triangles at the strip and one to three draws, Balanced +73k;
  `node tests/perf.js --nocover` measures it. Frame times still to be taken on a quiet machine.
- Not done: lakes and rivers aren't drawn in the 3D world yet (their heights aren't carved: a change to the world's
  heights and the Quest port), so there are no lake shores or reeds yet.



## A real sky: the atmosphere, clouds and light (16 December 2026)

The sky was a hand-keyed gradient and the clouds flat white puffs that turned muddy brown at dusk. Now:

- **A physically based atmosphere** (`src/render/atmosphere.js`, Hillaire 2020: Rayleigh, Mie and ozone over a planet
  of the real size), worked out on the CPU into a sky view table (`src/render/sky.js`) for the sun's height, the
  camera's height and the weather, exposed for the time of day. Deep blue overhead and pale at the horizon at noon,
  gold and orange sunrises and sunsets with the earth's shadow opposite, a Mie glow round the sun that grows in hazy
  weather (`turb`), twilight into night. The sun's disc is limb-darkened and coloured by the air it shines through.
- **The light follows the sky:** the sun's colour and strength come from the atmosphere's transmittance (white at
  noon, gold low down, red at sunset), the hemisphere light from the sky's own mean colour, and the haze from the sky
  at the horizon in each direction, so distant hills and sea fade into the sky behind them.
- **Clouds:** cumulus puffs shaded as rounded volumes (sunlit tops, sky-lit shadows, flat grey bases, silver linings
  towards the sun, a cauliflower edge), towering dark cumulus over showers, a stratus sheet for scattered showers
  and showers (grey and lumpy from below, a sea of cloud from above), cirrus streaks on fair and hazy days, all
  drifting with the wind aloft; flying into a cloud whites out the view. Cloud placement is seeded per weather, so a
  flight and the screenshots repeat.
- **Night:** more stars in a few colours, a faint Milky Way, a moon with a glow.
- **Shadows** stay put on the ground as you fly (the shadow box snapped to texels). `translucency()` in
  `render/sky.js` is ready for foliage materials (sun through leaves).
- Content: `src/data/weather.js` version 3 (each weather's `turb`, `cirrus`, `deck`, `deckH`; the `ATMOSPHERE`),
  checked by `validate.js`; `tests/flight.test.js` checks a blue noon sky, sunlight reddening at sunset, the stratus
  and the seeded cloud placement; `tests/shots.js` scenes 110 to 118.
- Not done yet: cascaded shadow maps (shadows beyond 55 m from the aircraft), god rays, Hillaire's multiple-scattering
  table, raymarched volumetric clouds.

## Quest 3 cockpit art, started early (16 December 2026)

Phase 2 of `docs/QUEST3_PLAN.md` (the hero cockpit) has begun alongside Phase 0. Nothing in the web game changed.

- **Three cockpit interiors** at true scale for the native Quest build, modelled by script in
  `art/blender/cockpits.blend` (`art/scripts/cockpit_*.py`) inside each aircraft's own fuselage: the Sky Runner's clean
  tourer cabin with yokes and a lever quadrant, the Bush Runner's worn cabin with sticks, push-pull engine knobs, a
  Johnson-bar flap lever, a floor tunnel with the trim wheel and a cargo floor, and the Twin Runner's leather cabin with
  doubled engine gauges, a six-lever quadrant and two fuel selectors. Original designs: no real makes or panels.
- **Working instruments:** six-pack, engine gauges (two of each on the twin), fuel, ammeter, flap and trim indicators,
  clock and the wet compass, with every needle, card and drum its own part on its true axis, scripted 4K dial faces
  (2K exported, with a distance field for sharp markings), separate cover glass, generic radios.
- **Controls as parts** (yokes or sticks, levers or knobs, flap switch or lever, trim wheel, pedals with toe brakes,
  fuel selectors, key), and a JSON sidecar per aircraft giving each part's pivot, axis and value-to-angle mapping.
- **Textures:** the procedural materials baked into one 2K atlas per material (from 4K sources), seven materials per
  cockpit, and a 2K lightmap of the sky light on a second UV set.
- **Budgets:** Sky Runner 180k triangles and 48 draws, Bush Runner 164k and 47, Twin Runner 203k and 56 (limits 250k
  and 60). Exports in `art/export/quest/cockpits/` (FBX for Unity, GLB); Cycles review renders and a contact sheet in
  `docs/art/cockpits/`.

## Done in this round

- **Atmosphere:** distant islands, sea and clouds fade into the sky in their own direction, warmer towards the sun, instead of one flat haze colour.
- **Cloud shadows:** the real clouds cast soft, drifting shadows on the islands, the sea and the plane.
- **Surf:** a height map of the islands, drawn from above around the camera, tells the sea how shallow it is; foam lines roll in over the shallows and wash up the beaches.
- **Wing drop:** each wing half has its own angle of attack. Past the stall the dropping wing loses lift and keeps dropping, and its extra drag swings the nose after it. Assists soften it.
- **Weight and balance:** cargo sits behind the centre of gravity, so a loaded plane pitches up and is less steady in pitch.
- **Crosswind landings:** the crosswind is given on the island screen, the approach call and the map; sideways drift at touchdown is measured and graded with the sink rate (sideways, heavy, gear folded); assists straighten the nose in the last few metres; a clean crosswind landing pays a bonus.
- **Landing surfaces:** paved, grass and gravel strips, each with its own rolling drag, brake grip and bumps, and rough ground off the strips; sloped strips (1–2.5%) with land-uphill, take-off-downhill in light wind; the wheels push back square to the ground, so slopes speed you up or slow you down.
- **Trim and instruments:** manual trim (buttons, or [ and ]) that stays put when assists are off; cylinder-head temperature that rises with power and falls with airspeed, with power loss past the red line; a cockpit panel row with angle of attack, flap position, trim and temperature, plus cargo, brake and stall lamps; an angle-of-attack bar and trim marker on the HUD.
- **Weather:** a forecast for each flight (fair, hazy, scattered showers, showers) with visibility and cloud base on the island screen; the wind veers and changes strength between flights; drifting shower cells with rain shafts, dark clouds, rain streaks and sound, thicker haze, sinking air, outflow gusts and turbulence; rising, bumpy air under cumulus; greyer sky, dimmer sun and less glint in poor weather.
- **Time of day:** a clock that runs in flight and on the ground; the sun moves across the sky, with sky, haze, sea, clouds and light following it through golden hour, sunset and twilight to a moonlit night with stars; glowing runway lights and a landing light at night; *Wait for morning* on the island screen. Built-in materials now read the sky from live uniforms, so the haze matches the weather too.
- **Missions:** passengers who pay for comfort (bank, g and stall warnings tracked in flight), medicine against the clock, and check flights where the engine is cut within gliding range of the strip.
- **More aircraft:** the Bush Runner (short-field: bigger wing, stronger flaps, fat tyres, tough gear, less crosswind) and the Twin Runner (two counter-rotating engines, big tank, more crates, more crosswind, heavier and thirstier), bought and switched in the hangar; upgrades fit all of them.
- **Island types:** volcanic cones beside the strip, rocky plateaus with clifftop strips, and flat coral atolls with lagoons, from the fifth island on; approach valleys cut through hills (and islets) so every 3° approach is clear. That fixed hills that rose 60 m into the approach on some existing islands.
- **Easy islands:** a small companion island beside every main island with a long, level, paved strip along a light wind and fair weather; short cargo jobs to them, and 60 coins for the first landing on each.
- **Polish:** replays of the last 30 s after every landing and crash, watched through a long lens from beside the strip; an engine with a second, rasping voice and wind noise that rises with airspeed; adaptive resolution that renders fewer pixels when frames slow below about 40 a second and more when they recover.
- **Code layout:** the game is split into 28 ES modules under `src/` (`world/`, `render/`, `plane/`, `flight/`, `ui/`), with no build step; three.js now ships in `vendor/` instead of loading from a CDN.
- **three.js r187:** upgraded from r128. The game keeps its colours as before (it converts them itself, so three.js's own colour management is off), light intensities are scaled to the new physical units, and the fog and foliage shader patches follow the renamed shader chunks. Screenshots of seven scenes match the r128 ones.
- **WebGPU:** the renderer is three.js's `WebGPURenderer`, which uses WebGPU where the browser has it and falls back to WebGL2. Every custom shader (sky, sea, clouds, rain, light shafts, terrain, runway and lead-in lights) is rewritten in TSL, and the haze, cloud shadows, tone mapping and sRGB output are one shared output stage for all materials. The pause menu switches renderers, and `?webgl` forces WebGL2. The two backends render the same scenes alike.
- **Measuring and tuning:** three.js is minified (3.9 MB down to 1.2 MB); a Frame stats readout (menu, or `?stats`) shows frame rate, frame times, draw calls and triangles on any device; far forests are thinned, down to 40% of their trees from 4 km, which cuts a fifth of the triangles at the home strip and more between islands.
- **Flight tests:** `tests/flight.test.js` runs the real game headless and checks the take-off run, frame-rate independence, stall speeds, wing drop, stall recovery, crosswind touchdowns, runs and stops on each surface, slopes, the cargo's pitch effect, trim, engine heat, weather, time of day, the easy islands, island approaches, each aircraft, the missions, replays, adaptive resolution and both renderer backends.

## The Quest build moves to its own repository

- The Unity project and the shared C# core moved from `quest/` to **github.com/Saavuori/skyrunnerVR**, with their
  history. That repository has this one as a git submodule (`web/`, pinned), runs the determinism and golden-flight
  checks in its own CI (also against this repository's latest main every day), and its README says how to run the
  demo on a Quest 3.
- Removed here: `quest/` and `.github/workflows/quest-core.yml`. Kept here: `tests/fixtures/determinism.json`,
  `tests/fixtures/golden-flights.json` and `tests/determinism-probe.js`, which the VR build is held to.

## Quest 3, phase 0 (the half that needs no editor): the shared core in C#

The first step of `docs/QUEST3_PLAN.md`: the world and the flight model in C#, held to the web build's numbers, before
any Unity scene. Nothing changes in the web game.

- **`quest/`:** the Unity 6 project (6000.7.0f1): `Packages/manifest.json` (Burst, Mathematics, OpenXR, XR Hands, Meta
  XR Core SDK, versions checked against their registries), the editor version, and `quest/CLAUDE.md` with its own
  rules: the determinism contract, the plan's budgets, writing the core for Burst, the project settings to make.
- **The shared core** (`quest/Packages/com.skyrunner.core`, a Unity package in plain C# that also builds with the .NET
  SDK alone): `dmath`, `planet`, `ids`, `grid`, `islands`, `geo`, `climate`, `drainage`, `biome`, `sites` (the
  settlements, their strips and levelled ground; not yet the houses' layout), `height` and `tilegen` ported with
  JavaScript's number semantics; `physics.js`, `aero.js`, the simple engine and `spec()`. Its numbers are `src/data/`
  exported to JSON by `quest/tools/export-data.mjs`, each file with its module's `VERSION` and a digest.
- **The contract, tested with `dotnet test`:** every value of `tests/fixtures/determinism.json` (33 sections, 4,593
  values) is reproduced exactly; a generated cross-check (`quest/tools/make-probes.mjs`: 360 points,
  288 cells with 213 settlements including a town and a hub, 12 tiles with their plants) matches in all of its 39,066
  values; four golden flights recorded from the web build (`quest/tools/record-flights.js`, Playwright: a take-off and
  climb, a level turn, a glide to a landing and stop, a crosswind take-off; `tests/fixtures/golden-flights.json`)
  replay within 2e-10 m and 2e-11 m/s over 40–80 s, held to 1e-6 (the flight model uses `Math.sin`, `atan2` and
  `asin`, which differ between V8 and the C runtime by an ulp now and then).
- **CI:** the repository's first workflow, `.github/workflows/quest-core.yml`, checks the exported data and the
  cross-check fixture and runs the C# tests on every change to `quest/`, the world, the flight model or the data.
- **Left for the editor:** the Unity scene, the core in Burst jobs, streaming one region, a grey cockpit, the Android
  build and the measurements on a Quest 3.

## Sky Runner 2.0, step 1a: foundation

The first step of `docs/MASTER_PLAN.md`: no new gameplay, but the ground the next steps build on.

- **Engine decision:** stay on three.js r187 with `WebGPURenderer` (WebGL2 fallback) rather than move to Unity. The reasons and the measurements are in `docs/ENGINE_DECISION.md`; `docs/ARCHITECTURE.md` maps the code as it is (modules, states, the frame, the save, world seeding, what to keep, refactor and replace).
- **Fixed timestep:** the physics now runs in whole steps of exactly 1/240 s with the remainder carried to the next frame (before, each frame was cut into equal sub-steps of 2.1 to 4.2 ms, so the step size followed the frame rate). The plane, the cameras and the shadow box use a pose interpolated between the last two steps, so motion is even at 144 Hz, where frames alternate between one and two steps. At 30, 60 and 120 fps the steps are exactly what they were, and every flight test gives the same numbers as before.
- **Save slots:** three slots in the main menu, each a versioned save that migrations bring up to date; the old single save moves into slot 1 untouched. Each slot keeps a backup of how it was before its last write; a damaged save is restored from it (the damaged text is kept), and a save from a newer version is never written over. *Export* and *Import* move a game to and from a file. *Main menu* in the pause card leads back to the slots.
- **Content as data:** the aircraft, upgrades (prices, effects and looks), cargo goods, mission kinds and pay, island names and types, strip surfaces, and weather profiles and forecast chances moved into `src/data/` as plain data, each with a content version, checked by `src/data/validate.js` in the tests. The game plays exactly as before.
- **Assets:** `src/assets.js` loads what `assets/manifest.json` lists (glTF with Draco or meshopt geometry and KTX2 or WebP textures) behind a new loading screen. Required files are waited for, but never for more than the manifest says, and a missing or broken file leaves the game on its own procedural models. The service worker keeps asset files in a cache of their own, cache-first by version. Nothing uses a loaded model yet; the manifest ships empty.
- **three.js add-ons:** `GLTFLoader`, `DRACOLoader` (with the WebAssembly decoder), `KTX2Loader` (with the Basis transcoder), the meshopt decoder, `BufferGeometryUtils`, `SkeletonUtils`, `LUTCubeLoader`, and the TSL post-processing nodes (GTAO, bloom, TRAA, FXAA, SMAA, outline, 3D LUT, depth of field, SSR) are vendored from npm `three@0.187.0` into `vendor/addons/`, minified like the core, and reached through the import map as `three/addons/…`. The tests load every one and render the post effects on both backends.
- **Performance baseline:** `tests/perf.js` runs fixed scenes in real time on the real GPU at High and Balanced, and on a phone-sized screen with the CPU slowed 4×, and reports average and 95th-percentile frame times, CPU time per frame and how much of it is three.js's `render()`, draw calls and triangles. `docs/PERFORMANCE.md` sets the target device matrix and budgets and records today's numbers. The finding: almost all of a frame is CPU time in `render()`, about 65 to 90 µs per draw call with the CPU slowed 4×, so 160 to 340 draw calls cost 13 to 21 ms on a phone-class CPU: cutting draw calls comes first.
- **Tests:** content checks; smooth drawing between fixed steps; v1 migration, damaged-save recovery, slots, export and import (in code and through the menu); models loading on WebGL2 and WebGPU with failures and a time-out; the service worker's asset cache; the add-ons. The WebGPU checks fall back to the installed Chrome when Playwright's Chromium has no adapter, so they run on Windows too.

## Sky Runner 2.0, step 1b: cameras, controls, input, draw calls

- **Cameras** (`src/render/cameras.js`): chase (as before), cockpit, wing, tail and nose cameras on the airframe, an orbit camera you drag round the plane (wheel or pinch to zoom), and a landing camera that films you from beside the destination strip through a long lens once you are within 4 km. C and Shift+C, a camera button on the HUD and Y on a gamepad step through them, with a short label. Free-look: drag the view (mouse or a finger outside the controls) or push the gamepad's right stick to turn your head in the chase and cockpit views; it springs back. The views sag a little under g, shake in turbulence, the stall buffet and on rough strips, and jolt on touchdown, all scaled by *Camera motion* (full, reduced, off).
- **Replay director:** replays cut between angles every 3 to 5 s (behind, fly-pasts from a point the plane is about to pass, wing, tail, nose, a slow orbit) from a seed, so the same flight plays the same way, and end on the long lens beside the strip for a landing. C cuts to the next angle.
- **Control profiles** (`src/data/profiles.js`) replace the Assists switch. *Arcade* is the old assists plus a turn coordinator (rudder against sideslip in the air, fading out below 15 m where de-crabbing takes over) and a gentler stall break; *Pilot* is the old assists-off (manual trim and rudder, full wing drop and P-factor); *Simulation* is Pilot with the extension points for engine management (`src/flight/systems.js`: engine models and registered systems), which a later step fills in. In a no-rudder turn Arcade holds about 1.3° of sideslip against Pilot's 6.6°.
- **Saves, version 3:** the assists switch becomes the profile (on → Arcade, off → Pilot), in old slots and in the settings file; `save.assist` still reads and sets it. New settings (`input`, `camera`) are filled in from defaults.
- **Settings screen:** one screen from the menu and the pause card, in tabs (Flying, Controls, Touch, Gamepad, Graphics), that fits phones in either orientation (safe areas, scrolling body, fixed Done) and desktops. Sensitivity, curve (expo), stick and gamepad dead zones with a live graph, invert, stick side; *Edit touch layout* to drag and resize the throttle, the buttons, the rudder bar and the stick's zone, saved per orientation and stick side; tilt steering (DeviceOrientation, the iOS permission prompt, calibration, its own sensitivity); vibration on touchdown (stronger the harder), with the stall warning and on gear damage; graphics, frame stats and renderer as before.
- **Gamepads** (`src/ui/gamepad.js`, the standard mapping): left stick flies, right stick looks, RT/LT throttle (LT at idle brakes), LB/RB rudder, A flaps, B brake, X brake held, Y/View cameras, d-pad trim, Start pauses and resumes in any state.
- **Draw calls:** static batching (`src/render/batch.js`) of the plane and each airfield's detail, an instanced PAPI and threshold bulbs, one runway-number texture, far airfield detail and far palm trunks dropped, and frustum-culled clouds. Draw calls fall 30 to 45% (home strip at High 226 → 145, low over the sea 340 → 190); on the phone-sized screen with the CPU slowed 4×, CPU time per frame falls from 12–19 ms to 8–9 ms on WebGPU and 13–19 ms to 10–14 ms on WebGL2 (`docs/PERFORMANCE.md`). The screenshots don't change.
- **Fixes on the way:** re-dressing the plane (leaving the hangar after previewing an upgrade) could bring back parts the dressing had hidden once the plane was batched; `dressPlane` now unbakes before it dresses. The tests' `respawn` leaves the hangar properly.
- **Tests:** profile behaviour (turn coordination, Simulation's systems, the `assist` accessor), the version-3 migration of slots and settings, the input curves, settings and touch-layout persistence across a reload and slots, a fake gamepad (sticks, triggers, buttons, pause, disconnect), vibration with a stubbed `navigator.vibrate`, every camera view, cycling, free-look spring-back, the landing camera's range, the replay director's cuts, and batching. `tests/shots.js` gains wing, tail, nose, orbit and landing cameras, a directed replay, the settings screen and the layout editor.

## Sky Runner 2.0, step 4a: aircraft models, post-processing, lighting

- **Aircraft models:** the Sky Runner, Bush Runner and Twin Runner fly as their Blender models (`assets/aircraft/*.glb`, in the manifest at version 1, with far models `*_lod1.glb`). `src/plane/rig.js` finds every part by the names in `assets/aircraft/README.md`: control surfaces, propellers (six blade sets, one per propeller level, a blur disc sized from the blades; the twin's turn opposite ways), gear legs that move on their springs, wheels that roll with the ground speed and spin down in the air, glows on the navigation, strobe, beacon, tail, landing and taxi light anchors, the live instrument canvas on `PanelFace`, and new glass (physically based, Fresnel opacity, sky reflections). The upgrade parts follow the README's rule (the highest level fitted of each part; wing tips carry the lights out and the tip tanks with them; bigger tyres keep their bottoms on the ground); the floats stay hidden. `src/plane/aircraft.js` swaps the model in when it has loaded and keeps the procedural plane (now under `proc`) as the fallback; the loading screen waits up to 15 s more for the aircraft flown. In the cockpit view you sit in the left seat of the model's cabin (the eye had been on the centre line, level with the compass, which then hung mid-windscreen), and the propeller's blur disc is not drawn from inside. The hangar shows the model with upgrade previews; switching aircraft loads its model. Replays fly a copy that changes to the far model beyond 140 m; the parked sister ship on *High* is the far model.
- **Post-processing** (`src/render/post.js`, `src/render/tone.js`): the scene is drawn into a half-float target in linear light and a TSL `RenderPipeline` makes the picture on WebGPU and WebGL2: GTAO (up close, half resolution), TRAA, a sun glare with ghosts, bloom, Khronos PBR Neutral tone mapping (chosen over AgX because it keeps the paint's and the islands' colours true below the highlights, and because it can be inverted exactly, which the sky, sea and haze need), a light grade, a vignette, then sRGB and SMAA or FXAA. Tiers: *High* has TAA, contact shadows (WebGPU only), glow and lens; *Balanced* FXAA and the lens only. Each can be set on its own in Settings, Graphics (save version 4 adds `fx`, null = follow the tier). The materials' output stage no longer tone maps: it keeps the cloud shadows and haze in display colours as before and turns them back into light with the exact inverse of the curve, so the sky, sea and clouds look as they did. If the chain fails, the game draws straight to the screen as before. The canvas no longer multisamples.
- **Lighting:** softer sun shadows (PCF radius 2.5) for the plane's self-shadowing; the hangar's work lamp casts a 2048 shadow with a soft edge. The sky's environment map was already rebuilt with the time of day and weather; the glass and paint now reflect it.
- **Performance** (`docs/PERFORMANCE.md`): High on WebGPU goes from about 1.6 to 4.4–5.5 ms a frame on the desktop (TRAA is most of it); GTAO cost 30–50 ms on WebGL2, so it is on by itself only on WebGPU. Balanced on the desktop is 1.4–3.1 ms. The CPU-throttled phone runs were too noisy to settle (a shared machine) and look over the 8 ms budget; the plane's extra triangles are the likely cause.
- **Tests:** each aircraft's model and far model load with no missing nodes; their surfaces, gear, wheels, propellers (the twin's counter-rotating), strobes, beacon and lamps move; upgrade parts toggle by level with the floats hidden; the tyres sit on the ground at rest; the cockpit camera sits behind the panel; with the models' downloads failing the procedural plane flies; the game's post chain draws in each setting and in the hangar on WebGL2 and WebGPU; the version-4 migration. `tests/shots.js` adds a close-up on the strip, the Bush and Twin in the hangar, golden hour and night close-ups, a fully upgraded plane, the Graphics settings, and the Bush and Twin cockpits. A test checks that from the seat the nose spinner is hidden behind the panel and cowling and no blur disc is drawn.

## Sky Runner 2.0, step 4b: photoreal islands

- **Ground:** the islands are textured with the Blender ground sets (`assets/env/textures`): six slots per island type (sand, wet sand, grass, forest floor, rock, dirt; black sand and volcanic rock on volcanic islands, coral rubble on atolls, granite on rocky ones), weighted per vertex by height, slope, moisture, the waterline and the strip (`src/world/ground.js`), blended in a TSL shader by height so the grains interlock, with the macro variation map and a second scale 7.3× larger far off against the tiling, and normal maps near. *Balanced* uses smaller textures without normals or the second scale. Asphalt, concrete aprons and gravel strips use the Blender sets too, with the painted markings unchanged.
- **Plants and rocks:** the ten Blender plants (four palms, rainforest, broadleaf and flowering trees, two shrubs, mangroves) and eight rocks replace the procedural palms and bushes, placed by rules in `src/data/scenery.js` (beach and inland palms, rainforest in the wet valleys, woods, hill forest, forest edges, scrub on slopes, mangroves in the shallows; boulders, beach boulders, outcrops and cliff chunks on steep ground) on a jittered grid with noise clumping. None stands on a strip or reaches into the 2° obstacle slope of any approach, or on a building. All the plants in the world are one set of `BatchedMesh`es (full model near, decimated model further, nine draws in all; the palms keep their full model to 200 m, 110 m on *Balanced*, since their decimated fronds thin out) and one instanced impostor mesh beyond (front or side picture by the view angle, each recoloured to match its lit model). The leaves' and fronds' cut-out keeps its coverage far away, so palms no longer go bare. *Balanced* draws 55% of them, switches to impostors sooner and gives the plants no shadows. The plant heights follow `assets/env/README.md`.
- **Airfields:** the Blender hangar, terminal, control tower (paved strips), fuel tank and windsock (its sock swings round and fills with the wind) replace the procedural buildings; PAPI lights sit in their housings and the edge lights on their fittings; the strips are rebuilt once the models are in.
- **Villages, boats and landmarks:** fishing villages along gentle coast (houses facing the sea, a chapel, a shop, a jetty with canoes, a net rack and drums), a lighthouse on some headlands, fishing boats moored off the jetties and yachts, ferries and coasters at anchor offshore, all bobbing; shipwrecks, aircraft wrecks, bunkers, ruins and waterfalls by island type from the second island on. Props are one batch per material of each model (`src/world/props.js`), with levels of detail and lamps that brighten at dusk.
- **Sea:** turquoise shallows by depth that let the sand show through, and a thin white foam line along every waterline, seen from far off.
- **Loading:** the scenery (about 37 MB) is lazy in `assets/manifest.json` (100 entries, now with sizes) and loads as islands need it; placement runs one island per timer tick. Until it arrives, or if it fails, the procedural islands stay (`?noenv` turns it off). New modules: `world/ground.js`, `world/scatter.js`, `world/flora.js`, `world/props.js`, `world/envkit.js`, `world/scenery.js`, `data/scenery.js` (in the service worker's list, now `skyrunner-v10`, with the model loaders and the Draco decoder so the Draco-compressed aircraft open offline; the aircraft entries are at version 2).
- **Tests:** the scenery data's checks (and that they catch a bad plant), models and manifest agree both ways, the scenery loads and replaces the procedural plants and airfields, no plant on a strip or in an approach, palms by the shore, cliffs on steep ground, the same placement every time, the plants' and props' draw counts, each impostor against its model (colour within 20%, size 0.7–1.8×, `__sky.plantMatch()`), the plant heights against the README and the models, and the game with every `assets/env/` download failing. `tests/shots.js` adds the island from altitude, low over the forest, the airfield close up, a village and harbour, a shoreline and a landmark, and waits for the scenery before each shot. The other test pages run with `?noenv`, since SwiftShader draws the scenery slowly. `tests/perf.js` waits for the scenery too and takes `--noenv` to measure without it: the scenery costs about 0.7 ms a frame on the desktop and 2.5–3 ms (WebGPU) to 5–6 ms (WebGL2) on the throttled phone setup, which is over its 8 ms budget with or without the scenery (`docs/PERFORMANCE.md`).

## Sky Runner 2.0, step 4c: the phone budget, close-range ground, the Blender pass adopted

- **Fewer objects per frame** (the CPU cost on a phone is per object drawn): the plane is merged per material into
  skinned meshes whose bones are its moving parts (`bakeSkinned` in `src/render/batch.js`), so the controls, propeller
  and gear move on the GPU and the plane costs about 8 objects instead of 25 (and 4 instead of 18 in the shadow map).
  Each props batch is culled by a sphere round its live copies and casts shadows only with a copy within 220 m. On
  *Balanced* the props' baked maps go into one texture-array atlas (`props.atlas` in `src/data/scenery.js`), so all
  opaque props share three batches instead of one per material (about 33). At the strip on Balanced the frame draws
  about 60 objects in all passes, from about 160.
- **Downloads:** *Balanced* takes the half-size ground textures (`env.tex.<set>_<map>_512`, 36 new manifest entries)
  and no ground normal maps; an island's scenery (plants, villages, landmarks) is placed, and its models fetched, only
  once the camera comes within the tier's plant distance of it.
- **Close range:** the ground keeps grain under a low pass (a noise brightness pattern a few metres across; on High
  the sets sampled sharper close up, both scales kept far off, crisper seams and stronger normal maps further out).
  The white specks on near tree crowns are gone: the leaves and fronds are matte (no metal, roughness 0.95), where the
  cards facing away mirrored the sky.
- **The Blender pass adopted:** impostors are plain albedo now, refitted with `__sky.plantMatch()` (gains `imp` for
  High, where the impostors are lit by their new normal pictures, `impFlat` for Balanced, which doesn't fetch them);
  the palms' new decimated models were tried and left off (150–330 m away the thin fronds still break up and the
  palms look bare in `28-forest-low`: they keep the full model to 200 m, 110 m on Balanced); shrub heights 2.9 and 2.7 m;
  the changed models and impostors at version 2 in the manifest; `src/data/scenery.js` at version 2.
- **Tests:** the merged plane keeps every moving part moving, a phone's frame within 80 objects at the strip,
  Balanced fetching only the `_512` ground files, the impostor match on the new pictures. `tests/shots.js` steps one frame on the
  menu first, so a scene picked with `--only` finds its islands; `__sky.objectsIn(fn)` counts the objects drawn.

## Sky Runner 2.0, step 5a-1: the world's deterministic foundation

The ground the large world (`docs/MASTER_PLAN_WORLD.md`) will be built on. Nothing a player sees changes: the
islands, strips, winds and jobs are where they were, and old saves open in the same place with the same progress.

- **Deterministic maths** (`src/world/dmath.js`): sine, cosine, tangent, arctangent, exp, log and powers of the
  game's own, from plain arithmetic, the same to the last bit in every browser; integer hashes, named random streams
  (`stream(worldSeed, generatorVersion, tileId, name)`: adding one never shifts another), value and gradient noise,
  fbm and domain warp. The island generator, the job lists, the scenery placement and the wheels' bumps use them; the
  old sin-hash noise is kept for the home islands, computed with the new sine (within 1e-11 of before). The strips are
  within 6e-11 m of where they were, the land within 4e-9 m.
- **The world and its tiles** (`src/world/planet.js`, `src/data/world.js`): a world seed, generator and definition
  versions and a world ID (`local-0135295e`); a planet of radius 2,607.6 km as a cube sphere, each face a quadtree of
  tiles (level 9: 8 km terrain tiles, level 12: 1 km detail tiles), with packed tile IDs, neighbours across the
  cube's edges and the mapping between tiles and the flat local frame the game flies in. The archipelago is the
  authored home region, anchored at tile `0/9/200/336`, about 14° N.
- **Stable IDs** (`src/world/ids.js`): every island, islet and strip has one (`home.island.03`, `home.easy.03`,
  `home.islet.03.1`, `home.strip.03`, `home.strip.easy.03`).
- **Save version 5:** the save refers to places by ID: `at` is a strip ID, `max` and `seen` became `visited` (the
  strips landed on), the job's destination is a strip ID, and the save records its world ID and generator version.
  Older saves migrate (an old `max` counts every main island up to it as visited, as before).
- **Tests:** the maths, hashes, noise, streams, tile IDs, the islands, strips and heights at known inputs, stored in
  `tests/fixtures/determinism.json` and compared bit for bit in Node, Chromium and installed Chrome
  (`tests/determinism-probe.js`, `tests/fixtures/make-determinism.mjs`); every tile to level 4 (and a sample at the
  world's levels) agreeing with its neighbours along their shared edges; `groundAt` exactly the strip's height along
  every strip; a lint test that keeps `Math.sin`, `Math.exp`, `Math.random` and the like out of the generation
  modules (the exempt drawing and weather modules are listed in the test); the version-5 migration (easy islands,
  jobs, damaged fields, a version-5 save unchanged) and an old save resuming on the same strip.

## Developer mode

- **Free upgrades for trying things out:** a *Developer mode* switch on the settings screen's Flying tab (or `?dev` in
  the address) makes every upgrade level and aircraft cost nothing. The coins stay as they are, and what was bought
  stays bought when it is switched off. The hangar's Upgrades tab and the main menu say when it is on. It is a setting
  of the device (`dev`, beside `stats`), so it never goes into a save slot or an exported save, and needs no
  migration: a missing value means off. `price()` in `src/progress.js` is the one place the hangar asks what
  something costs. Tested in `tests/flight.test.js` through the settings screen and the hangar's buttons.

## Flight model: drag that slows the plane

The plane kept its speed with the throttle closed: it glided 15 to 1 and took about 40 s to slow from 110 to 65 kt
holding its height, because the airframe was too clean and the propeller made no drag at idle or with the engine
stopped. A weak engine made up for the missing drag, so the top speed looked right while every change of speed felt
sluggish.

- **Drag polar** (`src/data/aircraft.js`, version 2): the lift-free drag coefficient went from 0.025 to 0.032 and the
  induced drag factor from 0.045 to 0.055, as on a fixed-gear high-wing plane. Each aircraft's `drag` still scales
  the first.
- **The propeller drags** (`src/flight/aero.js`): with the throttle closed, or the engine stopped, the windmilling
  propeller drags like a 0.25 m² plate (the twin's two, 1.8 times that), fading quickly as power comes back. Full
  power fades out at 112 m/s instead of 95, so the top speed (120 kt) and the climb (about 880 ft/min) stay as they
  were; cruise at 70% power is about 4 kt slower.
- **Result:** best glide about 9.8 to 1 at idle (bush 8.7, twin 8.7); from 110 to 65 kt holding the height in about
  21 s instead of 39. Closing the throttle with hands off, the plane sinks 230 m in 40 s (it was 140 m); the trim
  still holds the speed, as on a real plane, so to slow down you hold the height.
- The take-off estimate on the island screen uses the same thrust and drag as the physics (`flight/aero.js`) instead
  of its own copy. The crates each plane can lift are unchanged (static thrust is the same).
- **Tests:** the glide ratio at idle, the time to slow down at idle, the top speed at full power, and the glide and top
  speed of each aircraft.

## Physics loop: the whole flight in the fixed steps

The rigid body already ran in fixed 240 Hz steps, but the engine spool and heat, the control surfaces' lag, the flaps
and spoilers, the gusts, the fuel and the flight clock still moved once a drawn frame. So the physics saw them jump at
frame boundaries, and a flight came out differently at different frame rates: the same 12 s of throttle, flaps, air
brake and stick ended 0.27 m apart at 30 and 60 fps and 0.43 m apart at 30 and 144 fps, and the engine reached 34.3%,
34.2% or 34.1% of its rpm 1 s after opening the throttle, depending on the frame rate.

- `flightStep` in `src/tick.js` runs all of them in each fixed step, before the physics: the control surfaces follow
  the pilot's hands (`controlStep` in `src/ui/input.js`; the controls are still read once a frame), the engine model
  and the aircraft systems (`src/flight/systems.js` now documents a 1/240 s tick), the flaps and spoilers, the wind
  and the weather's air, the fuel, and the flight clock `st.t` that the gusts and turbulence follow.
- The missions run on the time the steps covered, so the passengers' g-meter no longer jumps when a 144 Hz frame
  holds one step and the next holds two.
- The same flight now ends in exactly the same place, with the same rpm, temperature, flaps, fuel and controls, at
  30, 60 and 144 fps. The flight costs about 0.14 ms a frame at 60 fps, the same as before within the noise.
- **Test:** that scripted flight at the three frame rates, compared to a micrometre.

## Ground operations hub (addendum Release 1, with what the game has today)

The hangar after a landing becomes the ground operations hub of `docs/MASTER_PLAN_ADDENDUM.md` section 21, built from
the features that exist now. No save change: the save is still version 5.

- **One panel, seven areas:** Missions (the job board, the job aboard, unloading it), Cargo (the manifest, hold and
  lift bars, what the weight does), Fleet (the aircraft you fly with its numbers and gear, the others compared with
  it), Upgrades, Map (a north-up chart of the strips you know, the next island and the jobs' destinations, with a
  panel for each: distance, flight time, runway, wind, jobs), Services (the strip's facilities and what they offer)
  and Flight log (the landing's pay, distances, replay and bests). A rail beside the area on a desktop or in
  landscape; a bottom bar with *More* on a phone held upright.
- **Departure summary:** the next strip and its runway, the aircraft, fuel and range, the load and take-off run, the
  wind, weather and time; blocks (more crates aboard than the aircraft lifts, which switching aircraft could cause
  before; a load the runway is too short for, while empty it isn't) say what to do and hold *Take off*; warnings
  (a tight run or range) don't.
- **Back to the aircraft:** leave the hub to the plane where it stopped, brakes on and the job loaded, and taxi and
  take off yourself. Stopping counts as an arrival only after a touchdown, so taxiing to a stop no longer reopens the
  hub (or charged the gear repair again); while parked on a strip the pause menu has *Ground operations*, which
  fills the tank and pays nothing.
- **Services by facility:** `src/data/services.js` (version 1) gives each kind of strip its facilities (fuel, hangar,
  workshop, cargo shed) and each service the facility it needs. Every strip of the home archipelago has all four,
  so nothing is lost today; a strip without one shows the service, greyed, with the reason.
- **Confirming taps:** buying an upgrade or an aircraft and giving up a job take a second tap.
- **Code:** the rules are in `src/ops.js` (services, purchases, jobs, the departure check), the screen in
  `src/ui/hub.js`; `game.js` keeps the flow (`openHub`, `departHub`, `parkFromHub`, and `prepareLeg` split out of
  `spawnOn`). Both new modules and the data are in the service worker (`skyrunner-v12`).
- **Tests:** every area renders; back to the aircraft loads the job and leaves the plane where it stopped, and 4 s
  parked pays nothing; the pause menu offers the hub only while parked and reopening pays nothing; a purchase takes
  a confirming tap; an overload holds the take-off with its reason; a strip without a hangar shows Upgrades as
  unavailable; the services data in the content checks. `tests/shots.js` adds `35-hub-missions`, `36-hub-map` and
  `37-hub-fleet`.
- **Not yet (later releases):** a flight history across flights, per-aircraft hours and condition, fuel and repair
  prices, airstrip management and the exploration map need new save fields and the world's airfields.

## Exploration map (addendum Release 2)

The map and discovery of `docs/MASTER_PLAN_ADDENDUM.md` section 22. Save version 6.

- **Discovery:** each place is unknown, rumoured (a lead), sighted, charted or visited, and never goes back. A new
  game knows its home strip and two leads. Sighting depends on height, visibility, night and the island's size;
  charting takes 5 s within 800 m of the coast below 600 m; landing visits, and the locals give up to two leads.
  The numbers are data (`src/data/discovery.js`, version 1, checked by `validate.js`).
- **What is shown follows what is known:** jobs only to charted strips (the board counts the uncharted ones in
  range); the beams once sighted; the name, runway and approach briefing once charted. A leg to an uncharted place
  is flown to "Uncharted island" or "Rumoured island", aimed at its middle or its lead's.
- **The map:** full screen, from the hub's Map area and the pause menu (and M) in flight. Fog of war, coastlines and
  terrain for charted places, rough shapes for sighted ones, dashed circles for leads; pan, pinch and wheel zoom;
  layers for airstrips, missions, tracks, services, weather, hazards, home base and range; a panel for each place
  that shows only what is known; in the hub, *Fly here next* sets the next destination. A bottom sheet on a phone
  held upright, a side panel in landscape; every control at least 44 px, clear of the notch.
- **Flight tracks:** each piloted flight's path, thinned to at most 160 points, with its outcome, aircraft, weather,
  hour, job and finds; the last 24 kept, listed in the Flight log and drawn on the map. Fast travel will record its
  own kind of track.
- **Save version 6:** `places`, `leads`, `tracks`, `dest`. Older saves keep everything; their discoveries are worked
  out from where they have been (visited strips visited, islands up to the reach and the job's destination charted,
  easy islands and islets up to there sighted, the leads a landing gives).
- **Ownership:** the layer marks the home base only; owning airstrips comes in a later release.
- **Code:** `src/discovery.js` (rules, pure), `src/tracks.js`, `src/ui/atlas.js`, `src/data/discovery.js`; the hub's
  Map and Flight log areas use them; `ops.setDest`/`clearDest`. Service worker `skyrunner-v15`.
- **Tests:** a new game's discoveries; sighting, charting and visiting with scripted positions, and in the real flight
  loop; states never go back; tracks thinned, bounded and saved; a version-5 save (`tests/fixtures/save-v5.json`)
  migrates with all progress; the panel hides what isn't known; the map opens from the hub and the pause menu; a
  destination picked becomes the leg; on a phone page, discoveries survive a reload and the map pans, pinches and
  taps by touch with 44 px targets in portrait and landscape. `tests/shots.js` adds `46-map-new` to `51-map-flight`.

## Flight model: lift that depends on how the air meets the wing

The wing lifted the same whichever way the air met it. In a sideslip it kept its full lift (at 4° angle of attack
and 50 m/s, 14.7 kN straight, still 14.7 kN with the air coming 80° from the side, where only 0.4 kN is left on a
real wing), so the plane flew sideways on the rudder as if nothing had changed. Upside down it lifted nearly as well
as the right way up (CL -0.75 to +1.6) with half the stick (-0.52 to hold 109 kt level), the engine ran on, and
Arcade's auto-trim wound in the push, so the plane flew inverted hands off.

- **Sideslip:** only the air flowing across the wing lifts it: the lift and the drag of making it fall with cos² of
  the sideslip. The fuselage and fin meet a fully sideways flow like a flat plate (`fuse`, 6 m², in
  `src/data/aircraft.js`, version 3). Flying sideways on full rudder now takes 12° of angle of attack to hold the
  height at 63 kt, twice the 6° it took before.
- **Upside down:** the cambered wing stalls at CL -0.6 (about -10°), so inverted flight takes some 60% more speed
  than upright, and the elevator pushes the nose down less far than it pulls it up (as the real one travels further
  up than down): holding the height upside down at 85 kt takes the whole forward stick. The same trim nose down
  now settles at 97 kt hands off instead of 104.
- **Fuel feed:** the float carburettor is fed by gravity, so below about zero g (pushing over, or upside down) the
  fuel stops reaching the engine. It quits within about two seconds and catches again soon after the load is back
  on the seat; the HUD shows "fuel starved", and the first time a message explains it. The load along the cabin
  floor is now in `st.gz`.
- **Arcade's auto-trim** trims only within about 60° of upright, so it no longer holds the plane on its back.
- **Tests:** the lift in a 40° and an 80° sideslip against cos², a knife edge at full power and full top rudder
  that loses over 100 m in 10 s, the engine starving upside down and passing 50% rpm within seconds of rolling
  upright, and Arcade's trim left alone upside down.

## Sky Runner 2.0, step 5a-2: the planet's geography, climate and rivers

The large world's continents, climate and rivers, generated and shown on a developer map. Nothing a player sees
changes: the home islands, strips, ground, physics and saves are untouched, and the game does not read the new
geography yet (5a-3 streams terrain from it).

- **Macro-geography** (`src/world/geo.js`): plates on the sphere with wandering boundaries, continents from each
  plate's continental or oceanic lean and a warped fractal crust (about 34% land: a few large continents, smaller ones
  and islands), coastal plains, plateaus and hills, shelves, slopes and abyssal plains; mountain ranges where plates
  converge (higher where continents collide), volcanic island arcs and trenches at sea, mid-ocean ridges and rift
  valleys where they part, worn ranges along old sutures, hotspot island chains. Continuous everywhere.
- **The home sea:** the generated planet is turned so the home archipelago lies in open tropical sea; the chain sits
  on the crest of a submerged volcanic arc (a bank 30 m deep that 5a-3 blends the authored islands onto), and no
  generated land comes within 200 km of it.
- **Climate** (`src/world/climate.js`): temperature by latitude and height, wind belts, rain carried in from the sea
  by the wind with rain shadows behind ranges, wet tropics, dry subtropics, aridity and runoff; indicative biome
  families for the map.
- **Rivers and lakes** (`src/world/drainage.js`): the planet's basins on a 32 km grid (depressions filled, every cell
  draining to the sea or a lake, lakes sized by how much water reaches them against evaporation), refined per
  1,024 km macro-region on a 4 km grid with wandering channels. A river leaving one macro-region enters the next with
  exactly the same water: each is built alone, in any order, in memory or a Web Worker (`src/world/geoworker.js`).
  A macro-region takes about half a second (0.3 to 1.4 s) in Node, the planet's coarse passes 1 to 2 s once in Node.
- **The developer's world map** (`?geo`, `src/ui/geomap.js`): the planet, the region round home and a river system
  close up, in shaded relief, temperature, rain and biome families, with rivers, lakes and the home chain, drawn by
  workers. Not part of the game's interface.
- **Content:** the numbers are in `src/data/geo.js` and checked by `src/data/validate.js`; 3D gradient noise in
  `src/world/dmath.js`; the new modules are in the service worker's offline list (cache `skyrunner-v14`).
- **Tests:** heights, climate, the coarse grids and a macro-region's drainage at known inputs, added to
  `tests/fixtures/determinism.json` (the earlier values unchanged) and compared bit for bit in Node, Chromium and
  Chrome; the share of land and continuity; the home chain on its bank in open sea; temperatures and rain in bounds;
  basins and fine drainage running downhill to an outlet without loops, with water growing downstream; rivers
  agreeing across a macro-region border; a macro-region's time under 4 s. Screenshots of the map (scenes 40–45).
- **Later: tune geography and climate.** The look is a first pass, to be tuned later. Review notes, with what this
  step already did about them: too many inland lakes (now capped to 8–40 coarse cells and 60 m deep, 6 lakes on the
  planet: check they fall in plausible places); lakes drawn grey in the climate views (now drawn as blue water);
  the biome legend's names overlapping (now two columns); long thin ocean trench and ridge lines reading as streaks
  (trenches made shallower and wider: look again). Also open: the wide subtropical deserts, coarse 32 km basins
  showing as straight river runs on the planet view, and coves inside land cells routed like land.

## Flight model: a rudder with a light plane's authority

Full rudder held 19° to 32° of sideslip with the wings level (44° at its peak, slow at full power), where a light
plane's holds about 15°. The rudder was 2.5 times as strong as the fin's pull back into the airflow, and the
propeller's slipstream added a fixed boost to the rudder at any speed but none to the fin.

- **Rudder:** its strength is the aircraft's `rudder` (1.6, in `src/data/aircraft.js`, version 4): full rudder now
  holds 12° of sideslip at 60 kt with the engine idling and flaps down, 15° at full power and 105 kt.
- **Slipstream:** it adds as much to the dynamic pressure on the tail as the propeller pushes, so it is strongest
  at full power standing still and fades with speed as the thrust does. It blows along the nose, so it doesn't
  share the sideslip: the fin's pull back into the airflow grows only with the square root of it, and the rudder
  keeps a little more authority slow at full power (18° at 55 kt).
- **Arcade's assists** ask for more of the weaker rudder, so they help as much as before: the turn coordinator 8
  per radian of sideslip (was 5) up to 0.8 of the rudder (was 0.5), the rudder with the stick 0.55 (was 0.35;
  `src/data/profiles.js`, version 2), and the de-crab 16 (was 8) up to full rudder (was 0.8). A turn with no
  rudder holds 1.4° of sideslip (1.3° before; Pilot 6.2°), and the de-crabbed touchdown in a 12 kt crosswind drifts
  0.70 m/s (0.73 before).
- **Tests:** the sideslip full rudder holds at idle slow, at full power slow and at full power fast, and that the
  slipstream makes the slow full-power case the strongest. The knife edge on full top rudder now loses 265 m in
  10 s (173 m before).

## Mission Control 2.0 (addendum Release 3)

The island screen's handful of random cargo jobs became a board of contracts with a career behind it.

- **Templates as data:** `src/data/contracts.js` (version 1) holds 58 contract templates in ten categories (cargo 7,
  medical 6, passengers 6, technical 5, exploration 6, challenges 9, trade 6, search and rescue 5, environmental 4,
  special 4) over five tiers (Beginner 12, Intermediate 16, Advanced 15, Expert 10, Legendary 5), with the tiers'
  prerequisites, nine qualifications and the training contracts that give them, ten organisations, the leg kinds,
  the conditions the game can judge (gentle, soft, short, straight, night, fuel to spare, time, comfort, dead-stick)
  and per-day local needs. `validate.js` checks all of it, down to every template's slots, filters, legs and
  placeholders. `src/data/missions.js` (version 2) keeps the mission kinds' rules; the old job tables are gone.
- **Generation:** `src/world/contracts.js` builds the board from the save, the strip, the day and the aircraft, with
  dmath hashes only: the same save on the same strip gets the same board. Every offer goes somewhere real (charted,
  a lead, sighted or unsurveyed, as its template asks), no two surveys share a place, and an offer the aircraft can't
  fly lists what it lacks. One function, `eligibility`, decides what is locked, for the board and for accepting.
- **Contracts:** up to three held, each with its legs, the leg in hand, flights used and a due count. Deadlines
  count landings made while the contract is in hand, so a contract waiting its turn never expires; one that runs
  out says so in the flight log, keeps what was paid and costs standing. Load legs put their crates aboard as
  `save.job` (with the contract's ID) and pay through the arrival flow as before, the contract's conditions on top;
  exploration and search legs are flown in the air with a low pass and paid at the next landing. Completion pays the
  bonus (half if only some conditions held), XP (×1.2 for Pilot, ×1.25 for Simulation), standing and, on a full
  success, a qualification.
- **Pilot record:** XP, contracts done and failed, the last 20 landings' grades, qualifications and standing per
  organisation (`save.pilot`).
- **Hub and HUD:** the Missions area shows the pilot's tiers and qualifications, the contracts held with their legs
  and next step, filter chips by kind (and Locked), sorting, the recommended few or the full board, and cards with
  every field written out (no hover), locked cards with their prerequisites ticked. Accepting sets the map's
  destination. The HUD shows the contract in hand and its next step. Cargo no longer picks a job or crate count:
  the contract sets the load.
- **Save version 7:** `contracts` and `pilot` are new. `MIGRATE[6]` turns the job aboard into a one-leg contract in
  hand and counts the old deliveries as Beginner contracts (20 XP each); `tests/fixtures/save-v6.json` checks it.
- **Tests:** a new game is Beginner-only; a locked tier refuses until each prerequisite is met; offers fit the
  aircraft or say why not; the board is deterministic and changes with strip, day, progress and the clock; every
  template comes up; a two-leg contract loads, moves on, survives a reload and completes; a low pass flies a search
  leg; expiry and waiting; the hub's board, filters, sorting, locked cards, accepting and giving up; the v6
  migration; the content checks catch broken templates. Shots 52 to 57.

## Owning airstrips and repositioning (addendum Releases 5 and 6, simplified)

Owning airstrips, kept to one card in the hub, a tap or two each.

- **Buying:** at a strip you have landed at, Services opens with its price and one line of what it would bring a
  delivery; *Buy* (tap again to confirm). Home Key is yours from the start. Prices come from the runway's length, its
  facilities and its kind (`src/data/bases.js`, VERSION 1): an island's strip about 1,900–2,100 coins, a homestead's
  about 470, a village's about 1,000, a town's about 2,300. The practice strips, regional hubs and ports aren't for
  sale, each with a one-line reason.
- **What a strip brings:** counted per delivery you complete anywhere, never in real time. Each strip brings 18 coins
  × its demand (islands 1.4, less further along the chain; homestead 0.3, outpost 0.5, fishing 0.8, village 1, town 2)
  less its upkeep (6 + 2 a facility + its upgrades'). Remote strips cost more than they bring: Home Key +11, a village
  +8, a town +24, a homestead −3, the last islands −6. A delivery to or from a strip you own pays 10% more. The receipt
  has one line for each ("Your strip at Palmera: +10%", "Your strips (2)"); coins never go below zero. Gear repairs
  are free at your own strip.
- **Upgrades:** up to two a strip from four, one price and one effect each: a hangar (600) or cargo shed (300) where
  there isn't one, runway lights (400) on an unlit strip, a fuel depot (500, +12 a delivery). A generated strip shows
  its hangar and lights.
- **Selling** gives back 60% of the price and the upgrades' cost, shown on the button. Home Key can't be sold.
- **Repositioning:** from a strip you own, parked with nothing aboard, to another you own: a preview with the
  distance, the cost ((40 + 1.5 coins a km) × the aircraft's burn, rounded to 5: 45 to the next island, about 950 to
  a settlement 600 km off), the game time (30 min + 1 h each 160 km) and the arrival hour, light and wind; then
  *Reposition*. No landing, discovery, flight, delivery or income comes of it; it is logged under *Repositions*, apart
  from the flights, and drawn dashed on the map. From the map's card of a strip you own too. Works across the floating
  origin to generated airfields.
- **Home base:** any strip you own; *Continue* still starts where the plane is.
- **Map:** your strips flagged in gold, the home base as a house (the *Your strips* layer, on by default).
- **Fixed:** *Back to the aircraft* after a ferry left the plane at the strip it came from.
- **Saves:** version 10 (`bases`, `home`, `moves`); older saves own Home Key. Fixture `tests/fixtures/save-v9.json`.
- **Left out** (by choice): leases, operating modes, specialisations, staff, condition and maintenance, financial
  reports, traffic simulated over time, a spawn-selection screen.
- Tests: buying once and only when visited and affordable; not for sale; selling; upgrades; the trade-off and bonus;
  the receipt; free repairs and no negative coins; the hub's card under fast taps; the reposition's rules, preview,
  awards, log, map and save; across the frames to a generated airfield; the version-9 migration; the content checks.
  Shots 91–96.

## Still air on the first flights

Players found the first flight hard: the wind on the runway pushed the plane about and could tip it over before it
flew. A flight's wind came from its destination, so the first hop from Home Key could take off in 13 kt, much of it
across the runway.

- Flights from Home Key, and to or from an easy island, now fly in still air (`FORECAST.calmBelow` in
  `src/data/weather.js`, VERSION 2; `calmLeg` in `src/world/weather.js`). The weather picked for them is unchanged.
- Further out the wind is as before. Generated places are never calm by this rule.
- Test: "still air from Home Key and to or from the easy islands".

## Sky Runner 2.0, step 5a-5: settlements and airfields

The generated land is lived in: settlements placed where people would settle, each with a strip the starting aircraft
can use, real places to land, refuel, chart and deliver to. The archipelago and its strips are unchanged; Home Key's
Fly to list now offers a ferry to the mainland.

- **Where and what** (`src/world/sites.js`, numbers in the new `src/data/settlements.js`): at most one settlement in
  each level-9 cell (about 8 km), its best spot by flatness, height, fresh water (the drainage's rivers and lakes), the
  coast, the biome family and a regional density, kept only where no neighbour within 4.5 km is better. Tiers:
  homestead, outpost (high or harsh country), village (fresh water or the best ground), fishing community (coast),
  town (the best round about) and regional hub or port (the best of a wider round). Stable IDs from the cell
  (`gen.F.X.Y`, `gen.F.X.Y.strip`). Deterministic maths only; the same in Node, the browser and the workers.
- **The strips:** heading, length and width by tier, surface by tier and biome (grass, dirt, gravel, paved), fitted to
  the ground by least squares over twelve headings, kept off the sea, with clear approaches and the least crosswind
  from the local prevailing wind; at most 2% slope. Levelled into the height function before the tiles are made, so
  the wheels, the drawn ground and the strip agree to a fraction of a millimetre (in the workers and on the main
  thread). Every strip is long enough for the starting aircraft, light, with a 1.5× margin (checked by the tests).
- **Drawn:** the islands' runway builder with markings by surface (a new packed-dirt texture), a windsock, edge lights
  and PAPI at towns and bigger, the airfield's Blender models by tier (fuel tank, hangar, terminal, tower), and the
  houses by biome, merged per settlement (one or two draws), plain boxes until the models load. The unpaved strips
  take the colour of the ground round them (`STRIP_LOOK` in `src/data/scenery.js`): grass a little lighter and greener
  than the field, with soft mowing stripes on the Blender meadow-grass set; gravel and dirt mixed towards the ground.
  The home islands' grass strips use the same mown look, so they no longer stand out lime green. Two new houses made in
  Blender with LOD1s: a boreal log cabin and an arid adobe house (`art/scripts/env_village_b.py`, saved in
  `art/blender/environment.blend`, `assets/env/village/`). Built within 10 km of the aircraft, dropped beyond 13 km;
  the settlements round it come from a worker of their own.
- **Gameplay** (`src/world/fields.js`): a generated strip is a place like an island: landing and its grading, the
  arrival (a new airstrip's bonus), refuel and services by tier (every strip has fuel; a homestead nothing else, a hub
  everything), the approach beams, cue and map, the landing camera and replays, in whatever flat frame the aircraft
  is in. Discovery's four states as on the islands (the locals tell of settlements within 20 km; sighted, charted by
  a low pass, visited by landing), the map showing the side of the ocean you are on, and every charted settlement a
  cargo destination with distance (the great circle), difficulty and pay. The mainland is about 600 km from Home
  Key, beyond any aircraft's range: a free ferry carries the aircraft and its load to the gateway port and back. No
  contract boards, tiers or qualifications: pick a destination, set the cargo.
- **Saves:** version 9 records the settlements' version (`settlements: 1`); a version-8 save loads with everything
  kept (`tests/fixtures/save-v8.json`). Generated places are saved by their compact IDs like the islands'.
- **Content:** `src/data/settlements.js` (version 1) checked by `validate.js`; `islands.js` 2 and `pay.js` 2 (a dirt
  surface; a cap on the difficulty points for a strip's height), `scenery.js` 4 (the new houses, the dirt texture). New
  modules in the service worker (cache `skyrunner-v20`). The determinism fixture is unchanged.
- **Tests:** placement and IDs the same in Node, the browser and a worker; the strips flat under the wheels and in the
  tiles from both; every strip suits the starting aircraft light; surfaces and sizes by tier; the ferry there and
  back; standing on and landing on a generated strip; discovery's four states there; a delivery's pay to a generated
  airfield; the version-8 save. Screenshots 82–89.
- **Measured** (docs/PERFORMANCE.md): on the phone set-up the home scenes unchanged or a little faster; high over
  the generated land 6.4 ms of game time on WebGPU (6.2 on main) and 7.1 on WebGL2 (6.3); the new gen-field scene,
  low over the gateway port, 6.9 ms on WebGPU and 9.0 on WebGL2, over the 8 ms line there: the settlement costs about
  1.2 ms of it, the streamed plants about 2 (with a 150 ms frame of theirs that predates this step), the terrain and
  coast the rest. To get there: one runway-number material for all strips, the houses and airfield buildings merged
  per settlement (a draw or two a village on any backend), the first settlement's shaders built ahead, detail by
  distance through the air, the discovery state's ID parsing kept, far windsocks not moved. The props atlas no
  longer closes pictures the streamed plants still draw (the WebGPU "CopyExternalImageToTexture" warning).
- **Left:** coarse tiles (level 8 and up, seen from far) don't show the levelling; the settlements are judged per cell
  on its own face (a cell on a cube face's edge sees fewer neighbours); the first settlement worked out on the main
  thread costs the coarse grids (a second or more on a phone; the workers usually have it first); places more than
  about 78° round the planet from Home Key aren't on the map; roads and rivers are still not drawn.

## Sky Runner 2.0, step 5a-4: biomes

The generated land now has climates you can see: four families of country that blend into each other over long
flights, each distinct from the air and up close, with mountains rising through them to tundra, rock and snow. The
archipelago, its strips, the physics and saves are unchanged.

- **The biome model** (`src/world/biome.js`, numbers in the new `src/data/biomes.js`): tropical, temperate, boreal and
  arid weights at every point from the climate of step 5a-2 (temperature at sea level and aridity, moister near the
  coast), read through a domain warp and slow noise so the borders wander, then the point's height and slope: tundra
  above the treeline, snow higher still, rock on steep ground (sandstone in the arid lands), beaches and shingle at the
  shore, and the forest as a mosaic of patches with open ground between. Deterministic maths only. The developer map
  (`?geo`) shows the same biomes in place of 5a-2's indicative families.
- **The ground:** each family's colours seen from the air, matched to the islands' ground textures, and eight
  tileable detail sets up close (tropical grass, meadow, forest floor, needle moss, dry earth, desert sand, rock,
  snow; five of them new, made by `art/scripts/env_ground.py`), packed as two textures and blended per vertex by the
  biome in the streamed tiles' shader (TSL, both backends); on High a second, coarser sample hides the repeat.
- **Plants and rocks:** nine new models made in Blender (oak, pine, spruce, birch, hedge, acacia, saguaro, dry shrub,
  sandstone rock; `assets/env/biome/`, the `biome` collection of `art/blender/environment.blend`), with LOD1s and
  impostors, alongside the islands' own plants; scattered by the biome's weights, one spot per lattice cell so a
  finer tile keeps a coarser one's plants (`PLANTS`), and drawn like the islands' plants
  (`src/world/biomeflora.js`): full models near, decimated further, impostors beyond, per tier (`TIERS` in
  `src/data/biomes.js`). Simple coloured shapes stand in until the models load, or if they fail.
- **A weather hook:** `WEATHER` in `src/data/biomes.js` gives each family's tendency (showers, haze, gusts) for a later
  round to read.
- **Content:** `src/data/biomes.js` (version 1) is new and checked by `src/data/validate.js`; `geo.js` goes to version
  2 (its indicative biome table moved there), `terrain.js` to 2 (its ground colours and props moved there),
  `scenery.js` to 3 (the new ground sets and models). New modules in the service worker's offline list (cache
  `skyrunner-v19`); the new files in `assets/manifest.json`. No change to saves, nor to the world's geography or IDs
  (the generator version stays 1); the streamed tiles' colours and plants change, so `tests/fixtures/determinism.json`
  was regenerated, with the biomes at fixed points added to it.
- **Tests:** the biomes are the same every time and proper blends; they blend from one family to the next with no
  jump in 100 m; each family grows where its climate is (hot and wet tropical, warm and dry arid, cold and wet
  boreal, too cold for trees bare); a streamed tile's layers and plants come from its biome; the biomes' models,
  impostors and detail textures are all in the manifest. Screenshots 76–81 (each family low over its heartland, a
  transition from 3000 m, the snow line), and 45 (the map's biome layer).
- **Measured** (docs/PERFORMANCE.md, step 5a-4): on the phone set-up (CPU ÷4) the streamed land costs 5.6–7.7 ms of
  game time on both backends, within the 8 ms budget (it was 5.3–6.2 ms; the densest forest costs the most); desktop
  frames over the land are 0.8–1.0 ms (Balanced) and 1.9–2.5 ms (High). Empty instanced meshes are now hidden (three.js
  re-sent their buffers every frame), and the plants' shaders are built before the first forest is met.
- **Left for 5a-5:** airfields and settlements on the generated land, roads and rivers drawn, and the far terrain's
  shadows; the weather doesn't read the biomes' tendencies yet.

## Sky Runner 2.0, step 5a-3: streamed terrain

The planet's own ground, generated round the archipelago and streamed in as the aircraft flies, so a flight can go on
over a whole planet: no seams between tiles, no jitter far from home, memory held to a budget, the same everywhere and
offline. The archipelago, its strips, the physics and saves are unchanged.

- **Heights** (`src/world/height.js`): step 5a-2's geography with a few octaves of detail, held 26 m under the sea round
  the archipelago (200 km from the chain, and under every island's footprint), on one lattice for the planet (about
  16 m), so the ground under the wheels (`groundAt`) is the drawn surface to the centimetre. Deterministic maths only.
- **Tiles** (`src/world/tilegen.js`, made in Web Workers by `src/world/tileworker.js`): cube-sphere tiles of 32×32
  cells (down to about 500 m), coloured by height, slope, temperature and rain (beaches, grass, forest, dry ground, rock, tundra, snow), with
  skirts that hide the steps between levels, and trees and rocks on the finer tiles.
- **Streaming** (`src/world/stream.js`): a quadtree round the camera and where the aircraft will be, culled by the
  horizon and the view, made nearest and most needed first (round the aircraft, ahead, the horizon and coasts,
  airfields, behind), work no longer wanted dropped, a cache by tier with the least recently drawn going first, each
  tile a slot of one batch; without workers the main thread makes the tiles. Budgets per tier in `src/data/terrain.js`.
- **Floating origin** (`src/world/origin.js`, `reanchor` in `src/main.js`): beyond 500 km from Home Key (and away from
  the islands) the game's flat frame moves to the aircraft every 4 km, everything in it carried across in one place;
  the map, flight log and discoveries stay in the home frame. The physics is unchanged.
- **The curve and the haze** (`src/render/curve.js`): the ground and sea fall away over the planet's curve (in the
  vertex stage of every material, TSL, both backends); the haze thins with height, so from a few thousand metres the
  view reaches up to 120 km (High) or 60 km (Balanced).
- **Measuring:** the terrain's numbers in `?stats` and `__sky.world`; `?tiles` colours the tiles by level;
  `tests/perf.js` flies fast over a coast, a continent and its hills (docs/PERFORMANCE.md). All the tiles are one
  batched draw (a slot each in one `BatchedMesh`, their per-tile numbers in a small float texture), their props one
  instanced draw per kind, new tiles a slot's worth of upload each, the most urgent first (one a frame on Balanced),
  and the tiles chosen every other frame: on the phone set-up (CPU ÷4) the streamed land costs 5.1–6.4 ms of game time
  on both backends (it was 9–14 ms), within the 8 ms budget; desktop frames are 1.0–1.1 ms (Balanced) and 2.0–2.9 ms
  (High) there. The home scenes cost about 10% more on WebGPU, from rendering in high precision (the chain's far
  islands need it too).
- **Content:** the numbers in `src/data/terrain.js` (heights, tiles, colours, props, each tier's budgets, prediction,
  the frames, the curve and haze), checked by `src/data/validate.js`; the new modules are in the service worker's
  offline list (cache `skyrunner-v17`). No change to saves.
- **Tests:** neighbouring tiles meet without cracks (shared edges exact, steps to a coarser tile within its skirt);
  the wheels' ground is the drawn surface (in Node and at the drawn tiles' vertices in the game); the generated ground
  stays under the archipelago's sea; streamed heights and whole tiles in `tests/fixtures/determinism.json` (new keys
  only) and a worker's tile the same as the main thread's; moving the frame doesn't move the aircraft; 7000 km away
  the numbers stay small; obsolete work cancelled; memory bounded on a long flight; the main thread's fallback.
  Screenshots 58–62.
- **Left for 5a-4 and 5a-5:** airfields, settlements, roads and rivers on the generated land, the kits' plants on it,
  and its shadows.

## Phone UI: minimal and uncluttered

The world and the aircraft are the hero; the overlay says only what the pilot needs now, and the rest is a tap away.
No change to saves: the touch layout keeps its keys (`thr`, `btns`, `rud`, `pad`), so saved custom layouts place the
new controls.

- **In flight:** speed, the arrow and distance to the target, and height over a soft shade at the top instead of a
  boxed bar; the fuel is a gold line under them, red when low. A tap on the numbers opens attitude, climb, fuel and
  range, and rpm (open by default on a big screen). Warnings (engine out, starved, hot, fuel low) are a red chip only
  while they apply; the angle-of-attack bar shows only near the stall; the approach map shows on a phone only within
  6 km of the destination or with the numbers opened. Camera and pause are round icon buttons at the top right.
- **The contract** is a chip (its name and leg) that shows its whole objective for a few seconds when it changes and
  on a tap.
- **The approach cue:** the paragraph on final is now one line: runway, wind, crosswind when it matters, the strip,
  a shower near the field, flaps and speed. Through the first flights a short message adds how to fly it.
- **Controls:** a thin-outlined throttle (its percentage only while held), round flaps and brake buttons (the icon's
  flap droops per notch, the brake becomes the air brake in the air) with trim beside them in Pilot and Simulation,
  a slim rudder bar and a lighter stick ring; every target 44 px or more; labelled only until the second island.
- **Hub:** the departure summary is one line (where, how far, runway, a count of notes) with a tap for the rest; what
  blocks the take-off always shows. Take off is the one gold button; coins sit under the airstrip's name. The arrival
  is a receipt with a total; key and value rows replace the boxes of facts.
- **Map:** the place panel is a few rows (distance and flight time, the runway in one line, wind, approach, services).
- **Pause and crash:** a short column with the main action first (two columns on a phone on its side); Reset progress
  is a quiet link. The main menu keeps the tips behind *How to fly*.
- **Not changed:** the Missions board's content (replaced by destination and cargo in the next round); it only
  takes the shared styling.
- **Tests:** a phone check (instruments closed and opened by a tap, no warning at rest, every control 44 px and on
  screen, an old custom layout moving the new controls, the cue's short line on final and gone after a respawn).
  Screenshots 63–75 on a phone in both orientations.

## Deliveries: a destination and a load, instead of contracts

The user asked for something simpler: "Point is just to select destination and adjust cargo. The longer/harder to land
and more cargo the more money." Mission Control 2.0 (the board, tiers, qualifications, XP, standing, multi-leg
contracts, passengers' comfort, medicine on the clock, check flights) is gone; a delivery is now a destination and a
number of crates.

- **Fly to:** the hub's Missions area is a list of every charted or visited strip (not this one): name, distance,
  landing difficulty as one to five dots, and the pay for the load aboard, nearest first or, with one toggle, best
  pay first; strips beyond the aircraft's range are dimmed and sorted last by pay. A tap picks it (again clears it). Places only sighted or heard of follow under *To explore*, for no pay.
  The map's place panel has *Fly here* (or *Explore here*), with the landing difficulty and the pay; both call the
  same `ops.js` `setDest`.
- **Cargo:** one stepper, a crate (50 kg) at a time, up to what the aircraft lifts; live pay, weight, take-off run
  against the runway and range against the distance, marked when tight. Picking a destination loads a suggested
  load (the most whose take-off run stays within 75% of the runway). It warns; it blocks only where the departure
  check already did. The cargo physics are unchanged; passengers are just cargo.
- **Pay** (`src/data/pay.js`, new, version 1): (30 + 14·km + 0.16·kg·km) × the destination's difficulty multiplier,
  ×1, ×1.25, ×1.5, ×1.8 or ×2.2 for levels 1 to 5. Difficulty (`src/world/delivery.js`, new) adds points for a runway
  under 600 m, grass or gravel, slope, height, the prevailing crosswind, a cliff-top plateau or a volcano beside it.
  On Home Key the practice strips and the first few islands are level 1; Windward 3; Driftwood and Lantern Key 4;
  Tern Island, Far Reach, Whale Back and Last Light 5. Early pays stay about where they were (Home Key to Gull Rock
  with the Runner's default 200 kg: 165 coins; a two-crate job there used to pay about 130); the hard strips further
  out pay two to three times what the same trip did. The pay is quoted at the take-off and paid on landing at the
  destination, with the breakdown on the receipt (the trip, the load, the difficulty, then a gentle touchdown, a
  clean crosswind or short-field landing, or the crates broken by a firm or heavy one). A crash loses it.
- **HUD:** the destination's name with the load aboard; the contract chip is gone.
- **Removed:** `src/data/contracts.js`, `src/world/contracts.js`, the mission kinds in `src/data/missions.js` (now
  version 3: the crate and the landing rewards), the `jobs` service, the comfort and engine-cut code in the flight
  loop, the contract styles. `sw.js` cache v18.
- **Save version 8:** `MIGRATE[7]` turns a held contract into a plain delivery: the load aboard keeps its destination
  and crates, paid by the new rules; with nothing aboard, the contract in hand's next leg becomes the destination (and
  its load, if it waits on this strip). `contracts` and `pilot` go; money, aircraft, upgrades, discoveries and
  `trips` stay. `tests/fixtures/save-v7.json` (a two-leg mail round half flown, a scouting contract waiting) checks it;
  the v1, v5 and v6 fixtures still migrate end to end.
- **Docs:** `docs/MASTER_PLAN_ADDENDUM.md` sections 23 and Releases 3–4 are marked superseded (2026-12-14).
- **Tests:** pay rises with distance, load and difficulty, and an empty plane earns nothing; every strip's difficulty
  is a level from 1 to 5; Fly to's order and rows; the list and the map's Fly here pick the same destination, load
  and pay; the load is capped by what the aircraft lifts; a place not charted pays nothing; a delivery pays its
  quote with the breakdown, and landing elsewhere keeps it; the v7 migration; the content checks catch a broken pay
  table. Shots 52–57 and 76 (Fly to on a new game and some way in, sorted by pay, the cargo stepper, the receipt,
  the map's Fly here, the HUD), 64 and 69 on a phone (the receipt, the cargo stepper).

## A paraglider trike for the Quest build (art only)

A powered paraglider trike for the VR demo: an open frame with the pilot seated in front, legs forward, a pusher
engine in a round cage behind the seat, a 48-cell elliptical ram-air wing on lines and risers, and tricycle gear
with the nose wheel steered by a foot bar. All of it is built by Blender scripts (`art/scripts/paraglider_*.py`,
headless) into `art/blender/paraglider.blend`; nothing is downloaded. The game code is not changed.

- **Exports** (`art/export/quest/aircraft/paraglider/`, glTF Y-up, metres, forward +Z): LOD0 70,174 triangles,
  LOD1 28,278, LOD2 10,318, a first-person rig of 39,764, the wing alone, and an FBX with all three LODs. The
  moving parts are named and pivoted: `Prop`, `PropDisc`, `ToggleL`/`ToggleR` with their brake lines, `Throttle`,
  `FootBar`, `NoseWheel`, the wheels, and `Wing` at the hang point. The chassis's base, ORM and normal maps are
  baked at 2048 from procedural materials; 5 materials in all.
- **`paraglider.json`:** dimensions, the eye point, the pivots with their axes and signs in glTF and Unity,
  the toggle travel, the hang point, the wing's span, area and lines, masses and triangles.
- **`flight-data-proposal.md`:** the numbers for a two-body pendulum model (the polar, the brakes, trim and
  speeds, the thrust curve) and a proposed `para` entry for `src/data/aircraft.js`. Only a proposal.
- **Renders** (`renders/`, Cycles, 1920×1080): on a grass strip at golden hour, along a coast, the pilot's view ahead and up into the canopy,
  the motor and cage close up, and from above.

## A utility helicopter for the Quest build (art only)

The Hopper (SR-H12): an original two-seat light piston helicopter for the VR build, in cream, spruce green and amber.
Skids, a two-blade teetering main rotor, a tail rotor, a bubble canopy with chin windows and skylights, front-hinged
doors that open or come off, a cargo basket on the left and a belly hook. All of it is built by Blender scripts
(`art/scripts/helicopter_*.py`, headless) into `art/blender/helicopter.blend`; nothing is downloaded. The game code,
the asset manifest and the service worker are not changed, and the web game does not fly it yet.

- **Exports** (`art/export/quest/aircraft/helicopter/`, glTF Y-up, metres, forward +Z, origin on the ground under the
  mast): LOD0 57,098 triangles (airframe 32,068, cockpit 25,030), LOD1 10,456, LOD2 3,164, the cockpit alone, and an
  FBX with all three LODs. Named and pivoted: `MainRotor` (with `RotorHub`, `Blade1`, `Blade2`), `RotorDisc`,
  `TailRotor`, `TailRotorDisc`, `DoorL`/`DoorR` with their glass, `Skids`, `CTL_CYCLIC`, `CTL_COLLECTIVE` with
  `CTL_THROTTLE`, `CTL_PEDAL_L`/`R`, every needle and card (`INST_*`), six warning lights (`LIGHT_*`), and
  `EyePoint`, `GripCyclic`, `GripCollective`. The airframe and the cabin each have base, ORM and normal maps baked
  at 2048 (rivet rows and panel seams are in the normal map); the dials, placards and registration are a 2048
  graphics atlas.
- **`helicopter.json`:** the sidecar, in the aeroplane cockpits' schema (pivot, axis, value-to-angle channels) for
  the instruments, the controls and the lights, and the same channels for the rotors, blades and doors; the pilot's
  eye, both grip points, the pedals, the rotor's numbers, ground contact points, materials, triangles.
- **`flight-data-proposal.md`:** 520 kg empty, 860 kg maximum, a 4.0 m rotor at 490 rpm (17.1 kg/m2), 140 kW; the
  power curve, 110 kt, hover ceilings, autorotation at 7.1 m/s, control ranges, a proposed data block and a sketch
  of a model for the 240 Hz step. A proposal: nothing in `src/` uses it.
- **Renders** (`docs/art/helicopter/`): hovering over the strip, in flight along the coast, the pilot's view, the
  panel, the cabin through the left door, the rotor head, parked with the doors open, top and side.

## The Blank, and the animals that live there

The second authored island (`docs/EPIC_ISLANDS.md` has where everything is; the README deliberately does not).

- **A living island:** nine prehistoric species in herds that graze, drink, walk worn trails between their haunts, look up at a low aircraft and run from a very low
  one; a hunter that tracks them; pterosaurs that come out to fly off your wing; something in the lake that breathes and dives. Usable by any
  authored island as plain data. Feet keep to the ground and never slide.
- **The island:** a ring of walls in cloud that never lifts, one river mouth where it does for a few hours after dawn, a valley, a lake, a gravel bar to
  land on by your own judgement, and twelve hidden things. On no chart until Veilcrown's last secret is found.
- **Sound:** the animals' calls, footfalls and wingbeats, and the forest by day and night, on Veilcrown too. All synthesised.
- **Veilcrown:** the longnecks at the Mere before sunrise, more variety among the crowns from above, rock without a weave in it from afar, steadier
  reflections in the lake, a third fewer forest draws.

A round of tuning after it (22 December 2026):

- **The herds** start on dry ground, apart from each other, on every island: a haunt whose middle is in a lake has them along its nearest shore. Herds
  that used to stop halfway along a trail for good now reach the other end. An animal that looks up turns its head and neck towards you.
- **The light:** evenings over the islands are gold and not orange-yellow, the lake at dusk is no longer black, shade under trees is green
  and not teal, and far crowns and grass seen against the sun have lost their pale sheen.
- **The plains:** thickets and lone trees, and dry, wet and thin patches in the grass.
- **Frame times:** on High the herds' plain draws 1.3 M triangles for 2.2 M. The half-second and longer stalls in flight (all lit materials
  built again whenever the sun had moved a little, the animals' pictures decoded in the frame) are gone, everywhere in the game.
- **Sound:** `node tests/listen.js` writes the calls, herds, forest, river and falls to WAV files with a table of their levels. Heard that way, the beds
  of noise repeated every two seconds and heavy footfalls could hardly be heard; both are mended.

## Cabins for a person of 180 cm (the Quest build's art)

In the headset the cabins were too small: the head was through the aeroplanes' roof. The build scripts now shape them
round a seated person (`art/scripts/cabin_fit.py`, `cockpit_*.py`, `helicopter_cabin.py`), and the paraglider trike's seat
frame is 3 cm wider each side. The web game itself is unchanged, and so are the flight models. The Blender models and their
exports have not been built again from these scripts yet; the Quest repository has the measured rooms in `docs/CABIN.md`.

The flap levers came nearer the pilot the same way: the Twin Runner's above its indicator, the Sky Runner's on a small housing
out of the panel, the Bush Runner's bar forward between the seats.

Labels, plates, radio displays and the helicopter's warning lights now stand about 1.5 mm off what is under them, as they
flicker in the headset when nearer; the helicopter's radio, transponder and hour meter were sunk in its pedestal and now show.
The Bush Runner's side panels, three of the trike's fittings and the Twin Runner's engine inlets are clear of what they touched in
the same way, and the foot of the helicopter's mast fairing ends in the roof: it hung down into the cabin.

## The yaw bar on phones, in every profile

The touch controls had a rudder bar only in *Pilot* and *Simulation*, so a new player on a phone could not turn the nose at
all. The bar, now called *Yaw*, is under the throttle in *Arcade* too. Arcade's turn coordinator gives way as far as the
pilot uses the rudder (the bar, Q/E or a gamepad's shoulder buttons); before, it held the nose against them.

**The dinosaur island waits for its trees** (28 December 2026). The cover over an island a flight starts on went as soon as
the ground was there, so on a first visit the hills stood bare until the trees' files had come. It now waits for the
nearer trees too, for 45 s at most (or 20 s after the ground, if later), and says what it waits for. And a download cut off is tried twice more: before,
one plant missing left every tree out until the game was opened again.
The worst of it was found last: a game opened on the dinosaur island, where it had been left, never asked for the trees at all,
as only an ordinary island near did. Any island does now.

**Trees that stay the same, grass that goes on** (28 December 2026). Flying over a wood, every tree changed twice below the
aircraft: at 100 m to a model with a tenth of the leaves, and at 230 m to a flat picture standing upright, which from above is a cut-out;
its shadow changed too. On *Ultra* trees are now real models to 800 m (*High* 550 m), with one shadow all the way, and all
the trees of a kind go to the graphics card in one command, so the processor does no more than before. The grass had a limit of
26,000 tufts, which the open meadows of the dinosaur island used up 60 m from the camera: a line, and bare ground beyond. It
now reaches 260 m on *Ultra* (180 m on *High*, 120 m on *Medium*), thinner and wider with distance, and where there is too much of it all of it thins alike.
Over the dinosaur island's forest a frame takes the graphics card 12.6 ms (RTX 5060 Ti, 1080p), before 11.3.

**Faster, and nothing changing in view** (29 December 2026). Three.js's own code was read and timed, and what it did too much of is changed in
our own modules: only the trees each view sees are drawn, far shadow maps take turns, things that stand still are not sent again, and grass is
placed in a worker. Low over the dinosaur island's forest a frame takes the graphics card 14.4 ms, before 16.4 (RTX 5060 Ti, 1080p). A palm used
to lose half its leaves by 200 m and its far picture vanished by 1,600 m; trees now keep their size and colour. One tree in seven used to
vanish where models become pictures; now as many are pictures as were models. Grass near by no longer changes in whole squares. Far shadows
that fell in the wrong place, a fault from before, are put right. `docs/SPEED_AND_QUALITY.md` has the findings and the rules to keep.

**Leaves that go one at a time** (29 December 2026). At 200 m a tree used to change into another model with a third to a tenth of the leaves. It now keeps
its own leaves as far as it is a model: they go one by one with distance, and the rest widen, so the crown covers as much of the sky all the way. A frame
low over the dinosaur island's forest takes the graphics card about 6 % less time than with the old trees. The trunks and limbs still change at 200 m, dissolving.
Also put right: over the mainland some frames were not drawn, a fault of the round before (what stands still was not sent its new lists of trees).

**The ground on phones stays** (29 December 2026). On *Low* the mainland's ground was thrown away and made again for ever, falling back to its
coarsest shape each time. It now loads once and stays: a scene that took 57 seconds to be ready takes 9. On every setting, the lists of far
trees no longer pile up in the graphics card's memory as you fly (67 MB in 40 seconds on *Ultra*).

**Leaves that stay, and fuel that lasts** (29 December 2026). Flying low past a wood, clumps of leaves went and came back: the thinning began 52 m from
the eye. Every leaf is there now to 200 m on *Ultra* (160 m on *High*, 150 m on *Medium*, 80 m on *Low*), at no cost. In free flying the fuel never
runs out, and the screen and the map no longer speak of it; the full game's tank is as it was.

**Every setting sees far** (29 December 2026). The long draw distances were only on *Ultra*. On *Low* trees are now real models to 320 m (before 150), on
*Medium* to 600 (320) and on *High* to 800 (550); forests on the big islands reach 4.2 to 5.2 km, and the grass goes on half as far again. *Low*'s far
trees are lit by the sun like the near ones, where they were flat bright cards.

## Eight more big islands (29 December 2026)

Emberhorn, Lanternwell, Winterhark, Hacklestone, Skyglass, Palesand, Highshade and Stillwater were made for the headset game; the browser had their data and could not
draw them. Now it can, and all eleven big islands are on free flying's map and in its list from the start.

- **Emberhorn:** lava on the lake and the river, a crack that glows at night, smoke lit red from below, ash and black sand; lift over the lava and the vent, and smoke that takes up to 40 % of the engine's power.
- **Lanternwell:** the cave's rock and floor made as meshes, daylight worked out for every corner of it, the river, trees and shining plants inside, solid walls, a floor to land on.
- **Winterhark:** snow, a blue glacier with a broken front, 25 icebergs as solid as they look, some 2,000 floes, northern lights.
- **Hacklestone:** 950 standing rocks, drawn and hit by the same shape.
- **Skyglass, Palesand, Highshade, Stillwater:** a mirror of salt, dunes, umbrella trees, flamingos, cactuses, rays, a fence of 91 posts.
- **Highshade moved** to 42 km north of Home Key: it lay over two islets of the chain. A check keeps open sea between all islands. The headset game has the same data and must follow.
- In the full game the big islands are talked of one at a time.

**The version on screen** (29 December 2026). The loading screen, the menu and the pause card say which version is being played, its date and what is new;
in flight the number stands small at the bottom. When the site has a newer one, the menu and the pause card offer to reload.

**Faster by a third to a half, and the leaves stay** (version 87, 29 December 2026). On the dinosaur island at 1080p the graphics card's time a frame goes from 13.1 to 8.2 ms on *Ultra* low over the
forest and from 15.6 to 8.0 among the trees; *Medium* and *High* gain as much. The picture is the same: shadows of what stands still are kept instead of drawn again every frame, and leaves are
lit only where they show. And the cause of leaves that went and came back was found: in some views the trees near by were drawn with the list made for the shadows, with a third of their leaves.

**Fewer jerks in flight** (version 88, 29 December 2026). When trees came into range twenty tables went to the graphics card whole; now only the rows that changed do, and the slowest frames low over the
forest take a quarter less. A new island's relief and its waters are made beside the game, not in it: four frames of 35 to 100 ms on the way to one are gone. Its ground is put together once, not twice.

**A quicker start and smoother flying** (version 89, 29 December 2026). From opening the page to the menu on *Ultra*: about 4 to 5 seconds, before 14 to 17; the pictures are unpacked beside the game. Shaders are put together beside it too:
the first look at an island no longer stops the picture for a second and more. Islands further off are made ready while you are parked or in a menu. *Low* needs half the graphics card's time over a forest, and on every setting only
the grass in front of you is drawn. Pictures that were on the card several times are there once.

**The menu in seconds over an ordinary line** (version 90, 29 December 2026). Your aircraft is fetched before the scenery and no longer waits in line behind it: over 50 Mbit/s the menu is there after about 3 to 6 seconds, before 18.

## Trees and animals are solid (version 91, 29 December 2026)

Until now an aircraft flew straight through every tree and every land animal; only the rock, the old houses, the dolphins and the whales could be hit. The headset game had it already: its rules and its shapes, measured from the models, are now here too.

- **Trees.** A trunk or the thick heart of a crown ends the flight; the outer leaves only brush the wings, cost a little speed, shake the aircraft and rustle. At a walking pace on the ground a trunk stops you and does no harm. Bushes are still flown through. The whole aircraft meets them, wing tip to wing tip, each of the nine by its own shape.
- **The great animals,** and the dragons on the shores: solid part by part, in the pose they are drawn in, neck and tail too. The small ones and the pterosaurs are left out, as in the headset game.
- **Dolphins and whales** are now met by the whole aircraft, not by five points of it.
- What is solid is what is drawn: a tree the graphics setting leaves out is not hit. It takes under a tenth of a millisecond a frame, and where nothing is touched the flight is the same to the last bit.

## You see the wheels touch (version 92, 29 December 2026)

Each wheel throws up a soft puff as it meets the ground, more the harder it comes down, and a trail while it rolls fast, in the colour of what it rolls on: tarmac, grass, gravel,
dirt, sand, black sand, rock, salt, ash, snow, or spray in the rain. All of it is one draw (`render/dust.js`). A float or a hull that meets the water throws up white with a ring from each float, and each float draws its own line on the water, which stays
longer than the wake; the wake is as long in time at any speed. Lakes show wakes, lines and rings now, as the sea did. A wheeled aircraft that ditches leaves rings.

## The brakes are yours (version 97, 29 December 2026)

The automatic brake is gone. After the touchdown you hold the brake (Space, the Brake button on a phone, A on a gamepad): the sooner and longer, the shorter you stop. Without it most aircraft roll 500 to 1100 m, the Jet Runner
almost 3 km on a paved strip, so every strip now asks for it. It works at any throttle (stand on the brakes, open up, let go), the air brakes still come out with it, and a parking brake holds a stopped aircraft until power is added.
The flaps and the air brakes in the air work themselves as before, and the flight model's numbers are unchanged. A line at your first touchdowns says which button. The *Engine out* sign no longer stays on over an aircraft standing in the water.

## Challenges and a scoreboard (version 98)

- Three short challenges, from the start menu and the pause menu: a spot landing on Stillwater's sandbank, a gate run down Hacklestone's canyon to the sea, and a sea skimmer along Stillwater's reef, with three narrows of buoys that double the points. Points to 1000, bronze, silver and gold; a result card with one button to try again.
- A scoreboard on this device with computer pilots to beat, marked as such. No network.
- Fixed conditions for each, scored in the 240 Hz steps; a challenge plays on a copy of the save, so nothing in it touches progress.
- Next: records that count by themselves in free flying (longest low flight, shortest landing and take-off, water skiing).

## Records (version 99)

- Four records that count by themselves in free flying: low flying, the shortest landing and take-off, water skiing. One line counts along, a cheer for a new best, a switch in Settings; on the challenges' scoreboard with computer pilots flown by the tests.
- Next: the silent glider, upside down, loops, with the animals, the softest landing.

## More records (version 101)

- Silent glider, upside down, lowest loop and softest landing, each ending by skill rather than patience, with computer pilots flown by the tests.
- Left out: time beside animals (with the dolphins it was fiddly and could not be flown the same way twice; beside a herd it is either frightening them or circling for as long as you like) and loops in a row (a good pilot never has to stop).

## Veilcrown alive (version 104)

The owner flew Veilcrown and asked where the animals were: 23 small deer stood like statues, mostly far from anywhere one flies.

- About 350 animals in 15 herds and two lone giants (9 m, pale): **crown stags** (4.5 m, red-brown with a cream rump and pale antlers) and **mere buffalo** (6 m, blue-black with pale crescent horns), our own, made in Blender by the creature scripts. They graze, walk, run from a low aircraft, keep to their meadow or bank and come back; dust and spray show them from far off. Solid to the aircraft.
- They are where one flies: beside both ends of Landfall strip, on the gorge floor, in the shallows and on the meadows of the lake under Mere Strip. No bush is in flower near their meadows (a tawny animal was taken for one).
- **Flocks that rise** (`src/life/flocks.js`): hundreds of egrets in the trees and herons in the shallows go up as the aircraft comes and settle again after.
- Eagles low over the rising air; the herons that were placed nowhere are now there.
- The arrow leads to the nearest herd from either strip.

## Emberhorn's animals, and more along the way on Veilcrown (version 116)

- **Emberhorn:** six colonies of **ember sea lions** (192, about 4 m) on the black beaches that gallop into the surf from a low aircraft and haul out again; **cinder tortoises** (164, about 6 m, pale-plated shells) in 22 groups along the way round; shore iguanas in four more places; sea birds that burst off the beaches, and white birds wheeling low all along the way. The arrow leads to the nearest colony.
- **Veilcrown:** more stag herds (all round the island's ordinary way, not only at the strips), white birds between them, wider antlers, the river giant out on the sandbank.
- The herds far off are moved less often, which more than halves what the animals cost.

## Highshade's animals (version 127)

- River horses in pods in the shallow margins of the deep pools, half under, that gape and snort and rush into the deep from a low pass; a great bull that yawns at you.
- Elephants in a line with their calves over the river plain, trunks up as one passes, and an old tusker by the elder tree.
- Giraffes above the umbrella trees of the groves, and zebras by the hundred that run like water over the table.

## Next

- Cliffs on *High* and *Ultra*: slopes between 40 and 60 degrees are still drawn 4 to 5 m out from what is hit at the 95th percentile (60 and more: 1.4 m since version 176).
- The strips' approach cuts leave sheer steps in the islands' ground that the drawn mesh (a point each 8.5 m) bridges: up to 6 or 7 m of drawn rock or air there that is not what is hit, in thin lines, on every tier.
- One pause of about 0.2 s, about 15 s after the first take-off in a freshly started browser: the graphics card idles 241 ms between two passes of one frame; nothing of ours is heavy there, and a second flight in the same browser did not have it (31 December, measured with the card's own clock).

Everything on the old roadmap is done; `docs/MASTER_PLAN.md` now sets the direction. Next for performance: the draw calls are down a third (step 1b); fewer shadow casters, batched vegetation across islands and render bundles on WebGPU should bring the WebGL2 path within the 8 ms CPU ÷4 budget too, then fly it on real phones, measure the frame rate (turn on Frame stats in the menu, or add `?stats`), and tune from there.
