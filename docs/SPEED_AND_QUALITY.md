# Speed and quality: what was found, and the rules that keep both

How the browser game is kept fast without looking worse, written on 29 December 2026 after a round of research, reading three.js's own
code and measuring. Everything here was read in the code or measured, on the dinosaur island (The Blank) at Ultra, 1920×1080, on a
GeForce RTX 5060 Ti, unless it says otherwise. The numbers are for that computer: compare them with each other. Earlier measurements
are in `docs/PERFORMANCE.md`; how the parts fit together is in `docs/ARCHITECTURE.md`.

## The rules

1. **Nothing in view changes at a line.** Never `step()` on a distance or on a tree's own number for something the player can see. Let it
   in or out over a stretch: `render/fade.js` (`fadeIn`, `fadeOut`), or shrink it to nothing first (shadow cards).
2. **Where a change comes to rest, everything is all there or all gone.** A thinning that stops at 42 % must not leave some trees half
   dissolved for good (`keptShare` in `world/flora.js`).
3. **Both sides of a change agree.** A model and its far picture have the same share of trees, size, light, haze and shadow. Check with
   `node tests/steady.js`: cover and brightness within about 10 % of 1.00 until the tree is a few pixels tall.
4. **Every cut-out picture has its own measured alpha scales** (`render/cutout.js`). No one constant for all: averaging makes one crown
   thicker with distance and the next one bare.
5. **An object's own shader values depend on the object alone.** Whatever has the camera, the sun or the time in it is a shared value:
   take `uniform` and `uniformArray` from `render/uniforms.js`, never from `three/tsl`. A test checks it.
6. **Never `renderer.highPrecision = true`.** `render/precise.js` gives the same exactness and sends nothing for what stands still.
7. **Never mark a buffer `DynamicDrawUsage`** (three.js then sends all of it every frame). Use `addUpdateRange` and `needsUpdate`.
8. **A picture or table that is kept must keep all that belongs to it.** A shadow map kept for a frame needs the matrix it was drawn with.
9. **Changes to three.js live in our own modules**, never in `vendor/`. Each says what it replaces, can be turned off, and has a test that
   the picture is the same with and without it.
10. **Measure before and after**, the same views, the processor and the graphics card apart, and say which of the two is the limit.
    Keep only what helps. Look at the pictures too.
11. **Quality first.** Take away what is not seen before making anything seen smaller, coarser or nearer.

## What costs the time

Low over the forest a frame takes about 14 ms on the graphics card and 9 to 11 ms of script, so there the card is the limit.

| On the graphics card | ms | How it was found |
| --- | --- | --- |
| The view itself | 9.2 | timed pass by pass |
| – of that, by the number of pixels | about 4.6 | drawn with a quarter of them |
| – the nearest trees (full models, to 200 m) | about 2.0 | left out |
| – the middle trees (to 800 m) | about 1.5 | left out |
| – the grass | about 0.8 | left out |
| The four shadow maps, all drawn | 4.7 | 1.7, 1.5, 0.85 and 0.63 |
| – of that, leaves | about 3.8 | left out |
| The effects after it | about 2.6 | the rest |

- In the shadow maps the leaves' cut-outs over many pixels are the cost, not the number of trees. Whole cards instead of cut-out leaves took 1.7 to
  0.86 ms in the nearest map; maps of 2048² instead of 4096² took it to 0.56. Reading the leaves without anisotropy saves only 0.2 ms.
- In script, three.js's work for each drawn object is the largest part: about 250 draws a frame, 6 ms.

## What was done

| What | Where | Effect |
| --- | --- | --- |
| Only the trees each camera sees are drawn, by 64 m patches of ground | `render/culled.js` | a third or more of the triangles gone, the same picture |
| The far shadow maps are drawn by turns, and kept in place meanwhile | `render/sky.js` `cascadeFrame`, `tuneCascades` | see *Total* |
| Where each object is, told in whole cells of 1,024 m and a rest | `render/precise.js` | matrices sent a frame 688 → 55 |
| Values the shaders share are sent once a pass | `render/uniforms.js` | objects' buffers sent a frame 845 → 97 (with `precise.js`) |
| What stands still goes straight to its draw | `render/still.js` | about 0.4 ms of script |
| Hidden objects' matrices are left until they show | `render/engine.js` `skipHidden` | about 0.5 ms of script |
| Grass is placed in a worker | `world/coverworker.js` | its part of a frame in flight 5.0 → about 1.0 ms |
| Leaves and far pictures keep their cover at every distance | `render/cutout.js` | the table below |
| Trees thin out by dissolving, and as many are models as are pictures | `world/flora.js` `keptShare`, `F.density` | 15 % of the trees used to vanish as they turned into pictures |
| A tree's leaves go one card at a time, and the rest widen | `render/leaves.js` | below |
| The grass's full models dissolve into the simple ones | `world/groundcover.js` `lodFade` | whole 16 m squares changed at once |

**Total on the graphics card**, before → after: at the strip 10.3 → 9.8 ms, low over the forest 16.4 → 14.4 ms, high over the lake 12.1 → 11.2 ms.

How much of the sky a crown covers, against its model at 60 m (1.00 is right), measured the same way before and after:

| | 150 m | 200 m | its picture at 500 m | at 1,100 m |
| --- | --- | --- | --- | --- |
| Palm, before | 0.75 | 0.39 | 0.63 | 0.24 |
| Palm, now | 1.05 | 1.03 | 0.97 | 0.82 |

The rainforest and giant trees now stay between 0.91 and 1.05, model and picture, out to 3,500 m.

## Leaves that go one at a time

A tree used to be one model to 200 m and another, simpler one from there. Its leaves are now one model as far as it is a model at all
(`render/leaves.js`; the wood still has two). Its cards have an order in which they shrink away with distance, spread evenly over the crown, and
those left widen. The index is in that order too, so `render/culled.js` sends the graphics card only the first part of it: 60, 34, 20 or 12 %.
The shadow maps never draw more than 34 %.

- **It must not start near the eye.** At first the leaves began to go 52 m off, where a card is 20 pixels wide. Still pictures looked right, but flying low
  past a wood its crowns lost clumps and got them back. Now every leaf is there to 200 m on Ultra (160 on High, 150 on Medium, 120 on Low), and they go
  quickly beyond, when a card is a few pixels. What the thinning alone changes in a picture when the eye moves 15 m: low over the forest 5.0 → about 0.6 %
  of the pixels, from the ground at the wood's edge 1.9 → 0.00 %, with as many triangles as before. **Measure a change with distance by moving the
  distance, not only by comparing places** (the camera still, `uEye` moved).
- The same views with `?leaves=old` and without, one after the other: at the strip 9.9 → 10.1 ms (no gain), low over the forest 15.2 → 14.2, high over the
  lake 11.5 → 11.1.
- How much the rest must widen differs a lot between kinds (one figure for all lost some crowns a fifth of their cover, and the vines more), so each has
  its own, `LEAF_WIDE` in `src/data/surfaces.js`. **A new tree, or new leaves on one, needs it measured:** `node tests/steady.js --leaves`. All
  kinds are now within 9 % of what all their leaves cover, at 300, 500 and 780 m.
- A crown keeps at least 100 cards. With 60, chance said which way they faced, and a dry shrub went dark at sunset.
- A card grows about a point towards the crown's outside, not its own middle: about its middle the outline swells.
- When the leaves you see and those that cast the shadow are the same cards, a crown shades itself more: it was 8 to 13 % darker. The casting ones stand
  1.5 m further along the sun's rays. The shadow on the ground is where it was.

## Every setting sees far

The long distances were only on Ultra at first. Now, in metres (`OVER` in `src/data/graphics.js`):

| | Low | Medium | High | Ultra |
| --- | --- | --- | --- | --- |
| Trees are models to (was) | 320 (150) | 600 (320) | 800 (550) | 800 |
| Far trees on the big islands to | 4,200 (2,400) | 5,200 (3,800) | 5,200 | 5,200 |
| Grass to | 100 (64) | 190 (120) | 230 (180) | 260 |
| Graphics card, low over the forest, 1080p (was) | 3.5 ms (2.4) | 6.4 (5.3) | 10.0 (9.6) | 13.8 |

- **A change of distance is made on all four settings at once**, and looked at on all four. A lower setting has fewer things and plainer ones, not a nearer end.
- **A far tree needs its picture's normals.** Low lit its far trees as flat cards: against the same trees as models they were 27 % too dark at 9 h and
  43 % too bright at 16.30. With the normal pictures (at 256×128 each) it is 19 % and 16 %, and right at midday; Medium's are within 4 % all day.

## Traps in three.js r188

Found by reading `vendor/`. Look at each again when three.js is updated.

- **A leaf's alpha counts twice.** `colorNode.a` (the picture's alpha) is multiplied by `opacityNode`. If both are the picture's alpha, it is cut
  where alpha² is 0.5. Our leaves give `colorNode` an alpha of 1 (`world/envkit.js`). The shadow pass uses the picture's alpha and
  `colorNode.a`, and does not read `opacityNode`.
- **A kept shadow map's matrix moves without it.** The node that reads the map updates the matrix every frame, drawn or not. The shadows then lie
  beside what cast them, as dark speckles. `tuneCascades` holds the matrix until the map is drawn.
- **Only the first level of an array of pictures is sent,** even when it is given the others. `layerMips` in `render/engine.js` sends them.
- **`uniformArray` counts as changed every time it is looked at.** Left in an object's own group, it is sent for every object.
- **An object's motion is worked out in 32 bits,** a few millimetres out at 60 km from the origin, which looks like motion near the camera.
  `render/motion.js` uses `precise.js`'s two parts.
- **A batch keeps a second table of matrices** for the frame before and sends it whole when one tree comes or goes. For plants that
  stand still both are the same table (`render/culled.js`).
- **A batch draws neighbours of one shape with one command,** but only if they lie next to each other in its list. Sort by shape.

- **A new buffer in an old one's place looks unchanged:** both have version 0. `render/still.js` first compared versions alone, so the far trees' new
  lists were never sent when a tile of the mainland came or went, and every frame until then was lost. It now knows each buffer apart.
- **A list replaced on a geometry stays on the graphics card.** three.js lets a buffer go when its geometry is disposed of, not when another takes its
  place. The far trees' lists are new at every tile of ground: 67 MB were left behind in 40 seconds of flight on Ultra. `freeBuffers` in `world/flora.js` comes first.
- **An error of the graphics card is only a line in the console.** The frame is lost, not the game. `tests/shots.js` prints them under *errors*: read them.

## The ground on Low

Over the mainland Low never finished loading the ground. Which tiles are wanted is worked out every other frame, but old ones were thrown away every
frame, and on the frames between, every wanted tile that was not itself drawn looked unused: the coarse ones above the drawn ones, too. High's cache
has room to spare; Low's is nearly full, so they were made again for ever, 70 a second, and the ground fell back to its coarsest tiles each time. Now
what the last choice wanted is never thrown away (`evict` in `world/stream.js`). **What is chosen now and then must be kept until the next choice.**

## Guesses that were wrong

- *The page crashes on Low.* "Target crashed" came from the time limit set on the test command, which closed Chrome. The scene was only slow.
- *The shared values are the main waste.* Moving them helped little by itself; `highPrecision` was what changed every object every frame.
- *The dark speckles in the far forest come from the new leaves.* It was the kept shadow maps.
- *Skipping still objects will save most of three.js's 6 ms.* It saves about 0.4: looking an object up, setting it up and drawing it remain.
- *One picture taken at once shows a change.* Shadows and materials are still being made for the first seconds after a view changes: wait until two
  pictures in a row agree.
- *The dead tree's simple model is a third thicker than its full one.* The nearest one did not fit in the measuring picture. `tests/steady.js` now leaves
  such distances out.

## How to measure

- `node tests/perf.js`: frame, script and graphics card times, draws and triangles, for each tier. Three runs, the middle one.
- `node tests/steady.js`: size and brightness of every tree with distance. After any change to leaves, pictures, light or level changes.
- `node tests/shots.js <dir>`: the fixed scenes. Look at them.
- `?stats` in the game: the graphics card's time as you fly.
- Close other programs that use the graphics card, and run one measurement at a time. For small differences switch the change on and off every
  frame in the same page, and compare neighbours; `STILL.on`, `CULL.on` and `ENGINE.hidden` are there for that.
- `STILL.check = true` does all the work as before and lists in `STILL.missed` whatever would have been missed.

## Left to do, the most promising first

- The wood of the trees within 200 m is about 1.7 million triangles low over the forest, more than twice the leaves: rounder limbs than a pixel shows from 100 m on.
- A shadow map kept for as long as nothing in it changes, the aircraft drawn into it apart.
- Hills hiding what is behind them, worked out on the processor.
- Known differences: the dead tree's picture covers only 0.6 of its model at 800 m, where they change; the stilt tree's picture is up to half as bright
  again as its model; the pictures of palms, the pole tree and round shrubs grow thin beyond 1,600 to 2,400 m, where they are a few pixels tall; level
  changes take no account of zoom; the ground's tiles change detail without a blend.
- Looked at and left: meshlets (too much for what this scene has), drawing half the pixels in a checkerboard (visible), the renderer in a worker (the
  card is the limit), smaller shadow maps (faster by 1 ms each, but softer shadows).
