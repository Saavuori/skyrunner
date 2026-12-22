# Sky Runner

An island-hopping flight game in the browser, built with [three.js](https://threejs.org/).

Take off, fly to the next island, land and stop on its airstrip to refuel, and fly cargo between islands. Spend the coins you earn on engine, fuel tank, propeller, wing, landing gear and cargo hold upgrades. Every hop is longer than the last.

**Play:** https://saavuori.github.io/skyrunner/

## Install it as an app

Sky Runner can be installed like an app. It then opens full screen from its own icon and works offline once it has been opened.

- **Android (Chrome):** open the game, tap the ⋮ menu, then *Add to Home screen* (or *Install app*) and choose *Install*.
- **iPhone or iPad (Safari):** tap Share, then *Add to Home Screen*.
- **Computer (Chrome or Edge):** click the install icon at the right end of the address bar.

On Android and computers the app shares its saved progress with the browser. On iPhone and iPad it keeps its own.

## Saved games

Your progress saves itself after every landing and every purchase, in this browser.

- **Three save slots:** pick one under *Saved game* in the main menu. Each slot is a game of its own: its islands, coins, aircraft and upgrades. The settings (control profile, controls, touch layout, graphics) are shared by all three. To change slots during a flight, pause and choose *Main menu*.
- **Export and Import:** *Export* saves the slot you are playing as a small file (`sky-runner-slot1-….json`). *Import* loads such a file into the slot you are playing, for example to move a game to another phone or computer; if the slot already has a game in it, it asks first.
- **Backups:** each slot keeps a copy of how it was before its last save. If a save is ever damaged, the game brings that copy back and tells you so in the menu.
- Saves from older versions of Sky Runner open in slot 1 the first time you start this version.

## Flying

- **Control profiles:** pick how much the game helps you in Settings (the menu or the pause card). *Arcade* coordinates the rudder for you, flies balanced turns by itself, kicks out the crab before touchdown, trims for you and softens stalls, wing drop and the engine's swing on take-off. *Pilot* leaves all of that to you: rudder in the turns, crab and kick on crosswind landings, and manual trim. *Simulation* is Pilot with room for engine management, which arrives in a later update (until then it flies like Pilot). Change it any time; your progress doesn't depend on it.
- **Physics:** lift, drag and stall, fixed gear on sprung legs, engine spool-up, P-factor and adverse yaw, ground effect, and gusty wind. Close the throttle and the propeller windmills and drags: the plane slows down if you hold your height, and glides about 10 to 1 if you let the nose down, like a real light plane. Flaps and the air brake slow it faster. Only air flowing across the wing lifts it: skid sideways on the rudder and the lift falls away, and a knife edge can't be held. Full rudder holds about 15° of sideslip, as a light plane's does: enough to kick out the crab of an ordinary crosswind, a little more slow at full power, where the propeller's slipstream blows over the rudder. Upside down the cambered wing lifts less and needs most of the forward stick, and the engine's float carburettor starves under negative g: the engine quits within a couple of seconds and catches again once you roll upright.
- **Stalls:** each wing half meets the air at its own angle, so in a stall one wing usually goes first and drops, and the nose swings after it. Stick forward to unstall the wing, then level the wings. In *Arcade* the wing drop is gentler and the stall less sudden.
- **Trim and engine heat:** trim sets the speed the plane flies at hands-off. In *Arcade* it trims itself; in *Pilot* and *Simulation*, wind it with the trim buttons under Brake (or [ and ]) and it stays where you leave it. The engine heats with power and cools with airspeed: a full-power climb runs in the green, but a long full-power run-up or a nose-high crawl takes the cylinder heads past the red line (245 °C), where the engine starts losing power.
- **Weather:** every flight has its own forecast: fair, hazy, scattered showers or showers, given on the island screen with the visibility and cloud base. The wind veers and changes strength from flight to flight. Flights from Home Key, and to or from the easy islands, fly in still air, so nothing pushes the plane about while you learn. Showers are grey rain shafts under dark clouds that drift with the wind: inside one it rains, the visibility closes in, the air sinks and the wings get bumped, and near the ground the rain's outflow gusts. Under fair-weather cumulus the air rises and is a little bumpy.
- **Time of day:** the clock runs twelve times faster in the air and moves on while you turn round on the ground. The sun rises in the east and sets in the west, through golden hour and sunset to a moonlit night with stars. At night the runway lights glow and your landing light comes on; the island screen gives the departure time and offers *Wait for morning*.
- **Deliveries:** pick where to fly and how much to carry (Fly to, below). Further, a harder strip to land on and a heavier load all pay more.
- **More aircraft:** buy them under Fleet in ground operations, and switch between the ones you own; upgrades fit every aircraft (*Floats*, only the ones that need them). The *Bush Runner* (1200 coins) has a bigger wing, stronger flaps, fat tyres that roll over grass and gravel and tougher gear, but it is slower and takes less crosswind. The *Twin Runner* (2600 coins) has two counter-rotating engines with no swing on take-off, a bigger tank and four more crates, and takes more crosswind, but it is heavier, slower to answer, thirsty, and stalls faster. The *Tide Runner* (1900 coins) is a little flying boat (below).
- **Island types:** from the fifth island on, besides the green tropical islands: volcanic cones with black sand and bare dark rock, rocky plateaus with cliffs all round and the strip on top (130 to 270 ft up: arrive at its height), and low coral atolls of white sand and palms with a shallow lagoon. The island screen names the type. Every approach runs down a valley cut through the hills, so a 3° glide path clears the ground on every island.
- **Easy islands:** beside every main island, 1.5 to 2.2 km off the chain, lies a small companion island with a long, level, paved strip, still air and fair weather. They are short, easy deliveries, and the first landing on each pays 60 coins. Good for practising landings, crosswinds aside.
- **Cameras:** the chase camera behind the plane, the cockpit, cameras on the wing, the tail and the nose, an orbit camera you turn round the plane by dragging (pinch or the mouse wheel to zoom), and a landing camera that watches you come in from beside the destination strip once you are within 4 km. The camera button on the HUD, C (Shift+C back) or Y on a gamepad steps through them. In the chase and cockpit views, drag the view to look around; let go and it springs back. The views sway a little under g, shake in rough air and near the stall, and jolt on touchdown; *Camera motion* in Settings turns that down or off.
- **Replays:** after a landing (*Watch the landing* in the hangar report) or a crash (*Watch the replay*), the last 30 seconds play again, cut between camera angles like a broadcast (behind, fly-pasts, the wing, tail and nose cameras, an orbit) and ending through a long lens from beside the strip. C cuts to the next angle; tap or press any other key to return.
- **Weight and balance:** cargo rides in the hold behind the centre of gravity, so a loaded plane wants to pitch up and is less steady in pitch, on top of being heavier.
- **Equipment:** flaps, and one Brake button. In the air it raises the air brakes (spoilers); on the ground it raises them to dump lift and works the wheel brakes. Hold the brakes at full power for a quicker take-off run.
- **Landing aids:** windsocks show the wind, and glide-path lights (PAPI) show your approach angle: two red and two white means on the glide path. In the last 15 m a sink-rate meter shows how fast you are coming down.
- **Touchdowns:** green on the meter is soft, yellow is firm, orange is a heavy landing (the gear bottoms out and needs repairs) and red breaks the gear. The plane settles on its springs and the camera jolts more the harder you land.
- **Strips:** the first few airstrips are paved; further out come grass and gravel strips, and some slope. Grass drags on the wheels and gives the brakes little grip; gravel is in between; both are bumpy. Off the strip, rough ground drags and shakes more still. On a strip that slopes more than about 1%, in wind up to 8 kt, you land uphill and take off downhill. Uphill runs are longer, downhill shorter, and an uphill landing stops you sooner. The island screen and the approach call name the surface and the slope, and the take-off estimate allows for both.
- **Crosswinds:** the wind rarely blows straight down the runway. The island screen, the approach call and the approach map give the crosswind. Point the nose into the wind to track down the centre line (crab), then straighten it with the rudder just before the wheels touch. The meter shows your sideways drift in the last 15 m: touching down drifting more than 1 m/s is a sideways touchdown (some crates break), more than the gear's rating is a heavy landing, and twice that folds the gear. In *Arcade* the rudder straightens the nose for you in the last few metres. A clean landing in a real crosswind pays a bonus on cargo runs.

## Finding the runway

The next airstrip shows its direction from far away, and tells you which end to land on (into the wind, or in calm air the end facing the island you came from):

- **Two beams:** a bright gold beam over the end to land on and a pale one over the far end. Line them up, bright one nearer, and you are on the runway's line.
- **Lead-in lights:** a row of gold light bars runs 840 m out from the landing end along the centre line, with a white flash racing towards the runway every second. The runway's edge lights, green threshold and red far end stay visible as dots from several kilometres out.
- **Approach map:** a small round heading-up map at the top right draws the runway the way it lies, the gold lead-in line on the end to land on, and where the wind comes from. Below it: the runway number to land on (*RWY 04* means landing heading 040°) and the wind. On a phone it shows within 6 km of the destination (or when you tap the numbers at the top); on a bigger screen it is always there.
- **Approach cue:** on final, a line under the numbers gives the runway, the wind, the crosswind when it matters, the strip (grass, gravel, a slope, a clifftop), a shower near the field, and the flaps and speed to fly. It goes once the wheels are down.

The island screen and the take-off call name the runway too.

## Ground operations

Landing and stopping at an airstrip rolls your plane into the hangar and opens ground operations. Drag the picture to look around the plane. The panel beside it (below it on a phone held upright) has a row of areas down its side (along the bottom on a phone, with *More* for the rest):

- **Fly to:** every airstrip you have charted or landed on, with its distance, how hard it is to land on and what it pays for your load (below). Tap one to make it your destination.
- **Cargo:** set the load with − and +, one 50 kg crate at a time, up to what the hold takes and your engine lifts, and see what it pays, the weight, the take-off run against this runway and your range against the distance. The crates appear on the pallet beside the plane.
- **Fleet:** the aircraft you fly, with its mass, tank, hold, lift, range and the state of its gear; your other aircraft and the ones for sale, compared with yours. Buy one or switch to it here.
- **Upgrades:** tap one to fly the camera to that part and see its next level on the plane before you buy it.
- **Map:** a small copy of your chart, what you have found so far, the leads to follow and the places you know. Tap it, or *Open the map*, for the full map (below).
- **Services:** owning this airstrip (below), and what it has (fuel, hangar, workshop, cargo shed): the tank is filled free at every stop, the gear repaired after a heavy landing, and at night you can wait for morning.
- **Flight log:** the coins you earned on this landing, what you found on the way and the leads the locals gave you, your take-off and landing distances, *Watch the landing*, your bests, and your recent flights: tap one to see its track on the map.

**Owning airstrips.** Services opens with a card for the strip you are at. One you have landed at can be bought: it shows the price and what it would bring you, and *Buy* (tap again to confirm). Home Key is yours from the start; the practice strips, regional hubs and ports aren't for sale. Every delivery you complete, anywhere, each of your strips brings a little income less its upkeep: busy strips (islands near home, towns) earn, remote ones (homesteads, the far islands) cost more than they bring, so buy them for where they are. A delivery to or from your own strip pays 10% more, gear repairs there are free, and the receipt shows it all in one line, "Your strips"; tap that line in the card for each strip's share. Each strip takes up to two upgrades: a hangar or cargo shed where there isn't one, runway lights for night landings, or a fuel depot for more income. *Sell* gives back part of what you paid, shown before you confirm. Choose any strip you own as your *home base*; the game still starts where you left the plane.

**Repositioning.** Parked at a strip you own with nothing aboard, *Reposition* (in the card, or on the map's card of another strip you own) sends a ferry pilot to fly your aircraft there. It shows the distance, the cost (more for longer hops and thirstier aircraft), how long it takes on the clock and the conditions when you arrive, then *Reposition* to confirm. A reposition earns no landing, discovery, delivery or income; the flight log lists it under *Repositions*. Your strips are flagged gold on the map, the home base with a house.

Anything that costs coins asks you to tap again to confirm. Under the areas, one line gives the next airstrip, how far and its runway (a gold number counts the notes worth reading, such as a tight range); tap it for your aircraft, load, fuel and range, the take-off run, the wind, the weather and the time. If something stops the take-off (more crates aboard than this aircraft lifts, or a load too heavy for this runway) it says so and what to do, always in sight, and *Take off* waits until it is fixed. Your coins are under the airstrip's name.

*Take off* puts you on the runway, lined up into the wind with the load aboard. *Back to the aircraft* takes you out to the plane where it stopped, brakes on and the load aboard: taxi and take off yourself. While parked on a strip, pause and choose *Ground operations* to open it again (nothing is paid twice).

Every level of every upgrade changes how the plane looks:

| Upgrade | Levels |
|---|---|
| Engine | exhaust stacks, chin air scoop and red spinner, cooling louvres, chrome exhausts and spinner, gold nose band |
| Fuel tank | small tip tanks, full-size tip tanks, gold tip tanks, drop tanks under the wings, gold drop tanks |
| Propeller & tuning | wider blades, three blades, swept scimitar blades, four blades, polished blades and a long spinner |
| Wings | each level longer; leading-edge cuffs, vortex generators, wing fences with bigger flaps and long red tips, gold stripes |
| Landing gear | bigger tyres, gold hubs and sturdier legs, red wheel spats, chrome legs and spats |
| Cargo hold | a belly pod, a bigger pod, cargo doors, a long pod with a gold band |
| Floats | two floats with red keels in place of the wheels' legs, small wheels in the keels for runways |

**Floats and the water.** The *Floats* upgrade (900 coins, one level) lets the aircraft land on the sea and take off from it; it keeps small wheels, so runways still work, at the cost of some drag. On the water, hold the nose a little up: the aircraft climbs onto the step of its floats at about 30 kt and lifts off near 60 kt after a run of some 500 m on a calm day. The floats ride the waves you see. A calm sea is as easy as a runway; in a breeze the bows slap each crest; in a rough sea the run is long and hard, a wave met too fast can break a float, burying the bows at speed noses the aircraft over, and a wingtip in the water capsizes it. Land into the wind and along the swell when you can, and look for the calm water in an island's lee. Behind you runs a wake, the bows throw spray, and a low pass ruffles the water under the propeller. Without floats, touching the sea is still a ditching, now where the wave is.

**The Tide Runner, a flying boat.** Two seats under a big glass canopy, the propeller behind you and nothing but the view in front. It lands on the sea, on lagoons and lakes, and on strips.

- **On the water:** open the throttle and let it run. It pushes up a bow wave, climbs onto its step at about 20 kt and skims, throwing two sheets of spray, and lifts off near 50 kt after about 220 m on a calm day. To land, come down slowly with the nose a little up and close the throttle. Slow, the rudder turns it almost on the spot; steer gently when it skims. A rough sea still wants respect: met too fast, a wave can break the hull.
- **The wheels see to themselves:** down for land, up for water. They also come down when you taxi up to a beach, so you can drive ashore. The chip on the screen says where they are. *G* (or tap the chip, or d-pad left) sets them by hand: down, up, back to automatic. If you do get it wrong over a strip, the hull slides to a stop, and lowering the wheels lifts it up again.
- **The big gauge** in the middle of its panel is the angle of attack: keep the little wing in the green. Yellow is slow, red is too slow. Hold it back anyway and it doesn't drop a wing, it only sinks: ease the nose down and it flies again.
- **What it isn't:** fast, or strong. It carries two crates fewer than the Sky Runner, and the *Twin* leaves it behind.
- **In the hangar** you can fold its wings back along the tail, and spread them again (under Fleet).

On *Graphics: High* a stock sister ship stands on each apron for comparison.

## Exploring and the map

You start knowing only your home strip. The rest of the archipelago is under a hatched fog on the map until you fly out and find it. Each place goes through four stages:

- **Rumoured:** the locals tell you of an island somewhere inside a dashed gold circle. You get two such leads with your first landing on each airstrip, and the next island along the chain is always one.
- **Sighted:** you have seen it from the air: a rough grey shape marked *?*. Sighting range depends on your height (higher sees further), the weather's visibility, night (shorter) and the size of the island; in fair weather a big island shows from several kilometres away. You don't know its name or its runway yet.
- **Charted:** fly within 0.8 km of its coast, below 2,000 ft, for 5 seconds. The map then shows its coastline, terrain, runway with its numbers and surface, prevailing wind and approach hazards, and it becomes a paying destination under *Fly to*. The beams, the approach map and the approach call show a strip's details only once it is charted.
- **Visited:** you have landed on it: its services (fuel, hangar, workshop, cargo) and the flights you made to it show up too.

A stage is never lost. While flying to a place you haven't charted, the HUD calls it *Uncharted island* or *Rumoured island* and points at where you think it is (about the middle of a lead's circle).

**The map** opens from ground operations (the Map area) and, in flight, from the pause menu's *Map* or the **M** key (the game stays paused; the map is read only there). Drag to move it, pinch or scroll to zoom, or use + and −, and the corner button shows everything you know. Tap a place for its panel: only what you know of it, with distance and direction from you. In ground operations a place with a strip can be made your destination: *Fly here* for one you have charted (the panel gives how hard it is to land on and what it pays for your load), or *Explore here* for one you haven't (no pay, nothing loaded). *Clear destination* goes back to the next island along the chain.

The layers button turns on and off: airstrips, deliveries (where the load aboard goes), your flight tracks (every piloted flight, the last 24 kept; tap one for where it went, in what, in what weather, how it ended and what it found), services, weather (prevailing winds and the forecast), hazards (slopes, cliffs, volcanoes, showers on your leg, night), your home base, and your aircraft's range. Airstrip ownership will come later; for now the home base is marked.

On a phone the panel slides up from the bottom when held upright and sits at the side in landscape; every button is a finger's width.

## The island on the horizon

On a clear day, look east from Home Key. The broken crown on the horizon, with something white hanging in the gap, is **Veilcrown**, the first of the *Sleeping Isles*: an island nine kilometres across whose walls stand up to 1,590 metres out of the sea. It is an old crater, drowned by rain. Inside are a jungle, a lake, and mist most mornings; the only way in is the Cleft, the gap in the western wall, where the lake's river leaps 220 metres into a canyon. You can fly up that canyon, over the falls and into the crater, or, if you like, between the falling water and the rock.

- **Getting there:** fly east (bearing 070°) from Home Key for 18 km, about seven minutes. Any aircraft makes it there and back on one tank. Climb a little and you will sight it long before you reach it; land anywhere beyond Home Key and you will hear of it as a rumour. Chart it like any island: low along its coast for a few seconds.
- **Three strips:** *Veilcrown* itself, long and level on the grass by the river's mouth, is where to land first. *Mere Strip* lies inside the crater, 1,000 ft up on the lake's far shore: one way in, over the lake and uphill towards the mountain, and one way out, back over the falls. The third is on no chart.
- **Hidden things:** Veilcrown has twelve: rocks to fly through, a lake behind a ridge, an aircraft the forest never let go of, a camp whose people left in a hurry, and lights in the trees that only come on after dark. Some are found by flying through them, some by passing close and low, one by landing. Each pays a few coins once and tells you something; finding all twelve pays a good deal more. The island's panel on the map says how many you have found, marks them, and gives hints for the next few.
- **Mind the water and the rock:** on wheels the lake and rivers are no more a runway than the sea is; with *Floats* fitted, the crater lake is as calm a landing as you will find. Arches are as hard as they look.

It is worth going at different hours: before eight for the mist, late in the afternoon when the sun shines straight in through the Cleft, and at night for the north shore. Turn the sound up, too: the forest has a good deal to say, and it is not the same by day as by night.

Veilcrown is not the only one. Find everything it hides, and read what the last page says; or keep flying past it to the east-south-east until something stands up out of the sea.

### The Stone Choir

Thirty-two kilometres from Home Key (bearing 107°) lies a crescent of cliffs round a bay, and in the bay stand the stones: some sixty limestone pillars, the tallest over a thousand feet, trees on their heads. When the wind blows they hum, and it is not the same chord on both sides of the bay.

- **Getting in:** from Home's side the island is a wall with one notch in it. The notch goes all the way through, at sea level. Or go round, and see the bay from the open side first.
- **Two strips on the chart:** the *Stone Choir*, paved, by the village on the north shore, is the easy one. The *Lectern* is 380 metres of grass on top of the biggest pillar, 690 feet above the water. There is nothing past either end.
- **Hidden things:** twelve again. A few want a particular hour of the day, a few want a steady hand, and one wants you to listen.

Late afternoon is the hour for it. And should you find everything there too: take a full tank, go early, and when you get there fly gently. Whatever is quiet when you arrive may not have seen an aircraft before.

## Beyond the archipelago

The archipelago sits in a whole planet. Fly far enough from the chain (a few hundred kilometres) and the sea gives way to generated land, all made as you fly towards it and the same for every player. It has climates you can see change under you over a long flight: hot, wet tropics of rain forest and savanna with acacias and palms on the coasts; temperate country of oak woods, pines and hedged meadows; boreal forest of dark spruce, pine and pale birch over mossy ground; and arid land of sand and cracked earth with scattered acacias, saguaro cacti, dry scrub and red sandstone. Each fades into the next over many kilometres, the forest lies in patches with open ground between, and the mountains rise through it to tundra, bare rock and snow. Climb and you see further: the haze thins with height, and from a few thousand metres the land falls away over the planet's curve to the horizon. (*Settings, Graphics* on *High* draws the land further out and in more detail than *Balanced*.)

The land is lived in. Settlements sit where people would settle: by rivers and lakes, on flat ground near the coast, fewer in the mountains, the deserts and the far north. Each has an airstrip you can land on, a few kilometres from the next: a grass or dirt strip and a fuel tank at a homestead, a gravel or grass strip with a hangar at an outpost or a village, a fishing community's strip by the shore, a paved runway with a terminal and lights at a town, and a long runway with a control tower at a regional hub or port. Their houses match the land: tin-roofed cottages and stilt houses in the tropics, log cabins in the boreal forest, adobe houses in the desert. Every strip sells fuel; the bigger the place, the more it offers (cargo, workshop, hangar).

The mainland is too far to fly to from Home Key, so Home Key's *Fly to* list offers the ferry: the mail plane carries you and your aircraft to the mainland's gateway port, and any strip there carries you back. Settlements are found as islands are: the locals tell of the ones nearby, you sight them from the air, a low pass charts the strip, and a landing visits it. Every charted settlement's strip is a destination for cargo, with its distance, landing difficulty and pay, and the map shows the side of the ocean you are on.

## Distances

Every take-off run is measured from where the wheels start rolling to where they leave the ground. Every landing is measured from where you touch down past the threshold to where you stop. Each is graded by how much of the runway it used: short-field, good or long. The island screen shows both, with your best take-off run and landing roll.

## Fly to

Pick a destination, set your load, take off. That's it.

- **Where:** *Fly to* in ground operations lists every airstrip you have charted or landed on, nearest first (the button above the list sorts by pay instead). Each row gives the name, the distance, how hard the strip is to land on (one to five dots) and what it pays for the load aboard. Strips beyond your range are dimmed (and listed last when sorted by pay). Tap a row to fly there; tap it again to clear it. The map's *Fly here* does the same.
- **How hard:** a strip is harder to land on the shorter its runway, on grass or gravel, on a slope, up on a cliff top or high ground, beside a volcano, and where the crosswind is often strong. Five levels, from *Easy* to *Extreme*: the harder it is, the more the same trip pays, up to a little over twice as much.
- **How much:** picking a destination loads a sensible amount, the most your plane carries off this runway with room to spare. Change it in *Cargo*. More cargo pays more, but a heavier plane needs a longer take-off run and flies slower on the approach; *Cargo* warns you when the take-off run is getting close to the runway's length or the trip close to your range, and the take-off is blocked only when the plane can't lift it at all.
- **Pay:** a base for the trip, plus so much a kilometre, plus so much for every kilogram carried a kilometre, all times the strip's difficulty. An empty plane earns nothing. The pay is fixed when you take off and paid when you land and stop on the destination's runway; landing somewhere else first keeps the load aboard for later.
- **The landing counts:** a gentle touchdown adds a tenth, a clean crosswind landing and a short-field landing add a bit more; a firm touchdown breaks some crates (a quarter of the pay) and a heavy one half of them. A crash loses the load and its pay. The receipt in the flight log shows each part: the trip, the load, the difficulty and the landing.
- **Exploring:** places you have only heard of or sighted are listed under *To explore*. Fly there for no pay: charting a place (fly low past it) or landing on its strip makes it a paying destination for next time.

## Cargo

Cargo goes in 50 kg crates. More crates pay more, but the plane gets heavier:

- a longer take-off run and higher rotate and approach speeds (the island screen gives both, with an estimate of the take-off run on that runway)
- slower climbs and more sluggish controls
- a gear that takes less sink rate before a landing counts as heavy

Deliver by landing and stopping on the destination's runway. The hold starts with room for 4 crates; the *Cargo hold* upgrade adds more, but your engine has to be able to lift them: a heavier load needs engine upgrades too.

## Look

- **Sky and light:** a sky worked out from how sunlight scatters in the air: deep blue overhead and paler at the horizon by day, gold, orange and pink at sunrise and sunset with the earth's shadow rising opposite, a glow round the sun that grows in hazy weather, and twilight fading into a night of stars, the Milky Way and the moon. The sunlight itself turns gold and red as the sun gets low, and the sky's own light fills the shadows. Soft sun shadows that stay steady as you fly, reaching a couple of kilometres on *High* (hills, houses and the plane throw long shadows at a low sun), and reflections of the sky (as it is at that hour and in that weather) on the plane's paint and glass. Lights and the sun glow, creases and the ground under the plane darken softly, and the sun throws a faint glare into the lens (*High*). Distant islands and clouds fade into the sky behind them, warmer towards the sun.
- **Sea:** real waves, made by the day's wind and weather: a long swell from far away under a wind sea that grows with the wind (ripples on a calm morning, metre-high waves with whitecaps and streaks of foam under showers). On *High* the water near you rises and falls with them; further off and on *Balanced* they are shaded onto a flat sea. They slow and steepen over the shallows, the water is calm in the lee of an island and rough on its windward shore, and the sun's glitter follows their slopes. The same waves are what floats ride and what you hear. Sky reflections, patches that never repeat in a grid however high you fly, clear turquoise shallows over the sand that deepen to a dark blue you can't see through, a rim of white water along every beach (still there from 1,500 ft), and lines of surf rolling in over the shallows and washing up the beaches, which are dark and wet where the swash reaches. The coasts of the far land have their shallows, surf and wet sand too.
- **Grass and wildflowers:** the meadows round you are thick with grass tufts that sway and ripple in the wind, tall seeding grass in swathes, and wildflowers growing in drifts of their own kind: lupins, ox-eye daisies, buttercups, red poppies and fireweed in the temperate meadows, heather and fireweed in the north, golden dry grass on the dry ground, short tough grass on the tundra, clover and ferns under the trees, and reeds and cattails along the shore. Into a low sun, the grass and leaves glow with the light coming through them. Far off the meadow thins out into the colour of the ground, so there is no edge. They grow by the land (none on the strips, the aprons, sand, rock or snow) and are always the same in the same place. Seen from higher up the land itself varies: drier and lusher stretches, and forests whose crowns and gaps read as trees from the air. (*High* draws them out to about 90 m; *Balanced* nearer and simpler, its flowers as little daisies, cups and spikes on their stems, and none from more than about 70 m up.)
- **Undergrowth:** on the generated land and the home islands alike, berry bushes, wild roses, junipers and young birches and spruces gather along the forests' edges and between the trees, with fallen mossy logs, stumps and lichen-spotted stones on the forest floor; the bushes and saplings sway in the wind with the grass; never on a strip, its apron, a beach or its approaches. In the northern forests the ferns and moss keep to the shade under the trees, and the open heath runs right up to them.
- **Home Key, closer to a photograph:** its beach, forest edge and airfield are drawn from scans of real sand, rock, soil, grass and asphalt. Sand is wet as far as the last wave reached and the ground turns dark and glossy in the rain; the hills keep the low sun off the valleys behind them, and off your aircraft when it is down there; every tree is its own shade of green. Add `?surfaces=old` to the address to see it as it was, `?surfaces=new` for this look. The scans are by [Poly Haven](https://polyhaven.com) (CC0; `assets/CREDITS.md`).
- **Islands:** sand, wet sand at the waterline, grass, forest floor, dirt and rock, each with its own texture, blended by height, steepness and distance from the sea, with mossy rock on the steep slopes and bare summits; volcanic islands have black sand, atolls coral rubble. Coconut palms lean out over the beaches, rainforest and broadleaf woods fill the wet valleys and cover the hills, flowering trees and shrubs edge the clearings, mangroves stand in the shallows, and boulders, outcrops and cliff faces break through on the steep ground. Far away the trees are drawn as pictures, so whole islands stay wooded to the horizon; on *High* every tree casts its shadow out to 2.5 km, so a forest at a low sun is striped with long shadows from the air.
- **Villages and the sea around them:** most islands have a fishing village or two along the shore (tin-roofed cottages, concrete houses, houses on stilts, a chapel and a shop), with a jetty, canoes pulled up on the sand, net racks and fuel drums, fishing boats moored off the jetty, and sailing yachts, a ferry or a coaster at anchor offshore, all bobbing on the swell. Some have a lighthouse on a headland. Further along the chain you may find a shipwreck on a reef, an old aircraft wreck in the forest, a wartime bunker, a stone ruin on a hilltop or a waterfall down a cliff.
- **Airstrips:** asphalt runways (and concrete aprons) with markings and numbers, mown grass and gravel strips edged with white marker boards and worn wheel tracks, tyre marks, edge lights on their fittings and threshold lights, PAPI lights in their housings, a hangar, a terminal, a control tower at the paved strips, a fuel tank and a windsock that swings round and fills with the wind. The trees are kept clear of every runway and its approaches.
- **The planes:** detailed models of the Sky Runner, Bush Runner, Tide Runner and Twin Runner, with worn paint, a furnished cabin behind reflective glass, propellers that blur at speed (the twin's turn opposite ways), control surfaces, flaps and spoilers that move with your controls, gear legs that work on their springs, wheels that roll, and navigation, strobe, beacon, landing and taxi lights. Each gains new parts with every upgrade: longer wing tips that carry the lights out, tip tanks, spinners, exhaust stacks, sturdier legs and bigger tyres. On a slow connection you fly a simpler plane until its model has arrived.
- **Hangar:** an arched hangar with a polished floor, work lamps, tools and a pallet for your cargo.
- **Cockpit view:** you sit in the pilot's (left) seat of the cabin, with a working instrument panel (airspeed, attitude, altimeter, vertical speed, rpm and fuel) and the wings and the propeller through the glass.
- **Sound:** an engine that rises with rpm and airspeed, wind noise that grows with speed, rain, and the stall horn.
- **The wider world:** beyond the islands, generated land to the horizon, finer near you and coarser far off, and the planet's curve from high up. Four kinds of country (tropical, temperate, boreal, arid) blend into each other, each with its own ground, colours, trees, shrubs and rocks; up close the ground shows its grass, moss, sand or snow, and the plants are full 3D models near the aircraft and flat pictures further off (on *Balanced* they come in nearer and the far ground is simpler).
- **Frame rate:** when frames slow below about 40 a second the game renders fewer pixels, and more again when they recover, up to what the graphics setting allows.
- **Clouds and effects:** cumulus with flat bases all at one level (higher over mountains: they rise with the ground beneath them), heaped cauliflower tops with soft, wispy edges, bright sunlit sides, grey undersides and glowing edges when the sun is behind them (on *High* with WebGPU drawn as real volumes of cloud you can fly round and into), towering dark clouds over showers, a grey stratus layer under which the sky closes in (and a sea of cloud to climb above), high wisps of cirrus, all drifting with the wind; fly into a cloud and everything goes white. Their shadows drift over the islands, the sea and the plane, tyre smoke on touchdown, and fire and smoke in a crash.

*Graphics: High* or *Balanced* (Settings, Graphics) trades detail (trees, terrain, shadows, resolution) for speed. Phones start on Balanced. On *Balanced* there are about half as many trees, they turn into pictures sooner, and the ground textures are smaller and without relief: a phone downloads only the small ones. On either setting an island's trees, villages and landmarks load as you fly within a few kilometres of it, so the islands you never visit cost nothing.

The island scenery (about 37 MB) downloads as you fly to the islands that need it, not before you can play: until it has arrived, or if your connection drops, the islands keep their simpler look (plain palms and bushes, painted ground and the older buildings), and the game plays exactly the same.

## Controls

**Phone:** steer with your right thumb anywhere in the lower right. Your left thumb has the throttle (it shows its percentage while you hold it), two round buttons beside it, flaps (the flap on the icon droops with each notch) and brake (a wheel on the ground, the air brake in the air), with the trim buttons beside them in Pilot and Simulation, and the rudder bar along the bottom. Through your first flights the controls are labelled. The camera and pause buttons are at the top right; drag the view outside the controls to look around.

**In flight** the top of the screen shows your airspeed, the arrow and distance to where you're going, and your height, with the fuel as a gold line under them that turns red when it runs low. Tap the numbers for the attitude, the climb rate, the fuel and range, and the engine's rpm (on a big screen they start open). The rest appears when it matters: a red warning when the engine runs hot, starves, stops or the fuel runs low; *STALL*; the thin angle-of-attack bar beside the airspeed as the wing nears the stall (white is safe, gold close, red past it); the approach cue on final. The name of where you're going sits under the numbers, with the load aboard.

**Settings** (the menu and the pause card) have, besides the control profile:

- *Flying:* camera motion, invert pitch, and *Developer mode*: every upgrade and aircraft costs nothing, so you can try them all without earning the coins (your coins stay as they are, and what you buy stays bought when you switch it off). It also opens up the map: every island is on it, found or not, hidden ones included, with no fog. Tap any point and *Teleport here* puts you in the air above it, or pick an island and teleport onto its strip; the globe button opens the whole planet, where the same works. This works from the hangar's map and from the pause menu's (*M* in flight). Teleporting finds nothing and earns nothing by itself, but what you then fly past and land on counts as found, as on any flight. Adding `?dev` to the address turns developer mode on too. The hangar and the main menu say when it is on.
- *Controls:* stick sensitivity, the curve (how soft the centre is), the dead zone of the touch stick and of a gamepad, with a live graph of the curve; invert pitch; stick on the left or right hand.
- *Touch:* *Edit touch layout* lets you drag the throttle, the buttons, the rudder bar and the stick's zone to where your thumbs want them, and resize them by their corner handle. Landscape and portrait, and each stick side, keep their own layout. *Tilt steering* banks the plane as you turn the device like a steering wheel and pitches it as you tip it (iPhones ask for permission first); hold the device as you like and tap *Calibrate*. *Vibration* buzzes as the wheels touch down, while the stall warning sounds and when the gear takes damage (on phones that can; iPhones can't).
- *Gamepad:* shows the pad that is connected and what each control does.
- *Graphics:* High or Balanced, the frame-stats readout, and the renderer. Each effect can also be set on its own (or left on *auto* to follow High or Balanced): *Smoothing* of jagged edges (TAA, SMAA, FXAA or off), *Contact shadows* (on by themselves on High only with WebGPU: on the WebGL renderer they are slow), *Glow* around lights and the sun, *Lens* (a vignette and the sun's glare), and *3D clouds* (cumulus drawn as volumes; on by itself on High with WebGPU, not available on the WebGL renderer).

Settings belong to the device and are shared by all three save slots.

**Gamepad** (Xbox, PlayStation and most Bluetooth pads): left stick pitch and roll, right stick look around, RT and LT throttle up and down (LT held at idle brakes), LB and RB rudder, A flaps, B brake on/off, X brake while held, Y next camera (View: previous), d-pad up and down trim, d-pad left the Tide Runner's wheels, Start pause.

**Keyboard:**

| Key | Action |
|---|---|
| W/S or ↑/↓ | Pitch (↓ pulls back) |
| A/D or ←/→ | Bank |
| Q/E | Rudder |
| Shift/Ctrl | Throttle up/down |
| F | Flaps |
| G | Wheels of the Tide Runner: automatic, down, up |
| [ / ] | Trim nose down / up |
| B or X | Brake and air brake on or off (hold Space) |
| C / Shift+C | Next / previous camera (the cockpit panel adds angle of attack, flap position, trim and cylinder-head temperature); in a replay, the next angle |
| Mouse drag | Look around (orbit camera: move it round the plane; wheel to zoom) |
| P | Pause |

Progress is saved in your browser.

## Running it

There is no build step: serve the folder with any static server (for example `python3 -m http.server`) and open it. It needs a server rather than opening `index.html` as a file, because browsers load ES modules only over http. three.js (r187) is in `vendor/`, minified with esbuild (`--minify --keep-names`) from the npm package, which ships no minified build of the WebGPU files; only the fonts come from a CDN.

The game draws with WebGPU where the browser has it, and otherwise falls back to WebGL2 on its own. The pause menu's Renderer button switches between the two (it reloads the game), and adding `?webgl` to the address forces WebGL2 once.

To measure the game on a phone, turn on **Frame stats** in the menu (or add `?stats`). A line at the bottom of the screen then shows, each second, the frame rate, the average and worst time between frames, how long the game's own code takes per frame, the draw calls and triangles, the render size and scale (which drops by itself when frames are slow), and the renderer in use. The shaders are written in three.js's node language (TSL), so the same code runs on both.

The code is in ES modules under `src/`, loaded by `src/main.js`:

- `util.js` (maths, noise, random numbers) and `progress.js` (the save, upgrades and aircraft).
- `world/`: the islands and their strips, deliveries and their pay, terrain, vegetation, airfields, the beacons that lead you to the next strip, clouds and weather, and the time of day.
- `render/`: the renderer (WebGPU with a WebGL2 fallback), sky, sea, effects and the graphics quality settings.
- `plane/`: the aeroplane model and what each upgrade looks like.
- `flight/physics.js`: the flight model.
- `ui/`: the hangar, the cockpit panel, input, the approach map, the HUD and the frame-stats readout.
- `game.js` (menus, take-off, arrival, crashes), `tick.js` (the per-frame game logic), `audio.js`, `replay.js` and `main.js` (the render loop).

Other modules can read a module's variables but not assign them, so the few that are changed from outside have setters (`setState`, `setClock`, …). When you add a module, add it to `CORE` in `sw.js` too; the tests check that.

`tests/flight.test.js` checks the flight model in the real game: take-off run, the same result at 30 and 144 fps, the same flight (throttle, flaps, air brake and stick) ending in exactly the same place at 30, 60 and 144 fps, stall speed empty and loaded, wing drop and recovery, crosswind touchdowns with and without assists, the control profiles (Arcade's turn coordination, Simulation's systems), save migration to profiles, input curves, settings and touch-layout persistence, a fake gamepad, vibration, every camera view, the replay director, static batching, take-off runs and stopping distances on asphalt, gravel and grass, bumps, uphill and downhill take-offs, the cargo's pitch-up, the hands-off speed for each trim, manual trim, the glide ratio with the engine idling, how fast the plane slows with the throttle closed, the top speed, the lift lost in a sideslip, a knife edge that can't be held, the sideslip full rudder holds (and the slipstream's share of it), the engine starving upside down and catching again upright (and Arcade's auto-trim staying out of it), engine heating, forecasts that change between flights, the sink and bumps under a shower, the sun's path, night lighting, the clock, the easy islands' placement, strips and weather, that every island's strip is flat and both its approaches are clear, each aircraft's take-off runs, stall speed, glide, top speed, crosswind limit and load, deliveries (pay, landing difficulty, the load, the Fly to list and the map picking the same, the receipt) and save migration, replays, adaptive resolution, that the service worker caches every module, the frame-stats readout, the WebGL2 fallback, and that the game renders on the real WebGPU backend (through SwiftShader's Vulkan driver). Run it with `node tests/flight.test.js`. It needs Playwright with its Chromium.

`ROADMAP.md` lists where the game is going next.

`manifest.webmanifest`, `icons/` and the service worker `sw.js` make it installable and playable offline. The service worker fetches the game's own files fresh whenever there is a connection, so updates arrive on the next launch. Change `CACHE` in `sw.js` when you change the icons or the list of cached files.
