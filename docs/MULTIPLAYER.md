# Fly together: players see each other

Step 1 of the multiplayer direction (`MASTER_PLAN.md` section 10, stage 1): up to 100 players see each other in one world. Nothing
is shared but where the aircraft are; there are no collisions, no chat, no accounts, and nothing on the server is kept.
Off until a player joins. The server's address is `SERVER` in `src/data/net.js`; were it empty, the game would show nothing of it.

## The pieces

| Where | What |
| --- | --- |
| `server/` | The server, in Rust (`protocol`, `world`, `main`); built into an arm64 image by `.github/workflows/server.yml`. Its settings and how to install it: `server/README.md` |
| `src/data/net.js` | The address, the timing, how many real models per graphics tier, the word lists of the pilot names |
| `src/net/protocol.js` | The binary messages (the server reads the same bytes on its own) |
| `src/net/peers.js` | Where each other player is: interpolation, short dead reckoning, fading, on the ground |
| `src/net/client.js` | The connection, reconnecting, what we send |
| `src/net/labels.js` | Where the names go, so that none lies on another |
| `src/net/view.js` | Drawing: a few real models, one simple shape and one light for the rest, name tags |
| `src/net/ui.js` | The menu's panel and the one call a frame |

## Places

A state tells latitude, longitude and height, and attitude and velocity in the east, up and south of that very place, so the
floating origin of one player never shows to another. On the ground it also tells how high the aircraft stands over its
ground, and the receiver sets it on its own ground.

## Messages

| Message | Bytes | When |
| --- | --- | --- |
| hello / look (name as three numbers, aircraft, upgrades, protocol number) | 10 | on joining, and when the aircraft changes |
| state | 28 | 8 a second; 1 a second while parked or put away |
| welcome (your number, the shared sky) | 17 | once |
| player, left | 10, 2 | when someone comes or goes |
| snapshot | 7 + 28 per near player + 16 per far one | 8 a second, one for each player |

Within 4 km a player is sent every time (at most the 32 nearest), to 15 km every third time, farther every sixteenth as
the short form. A game of another protocol number is closed with a code that makes it say "please reload": raise `PROTO`
in both files with any change of the bytes.

## Drawing and its cost

The nearest few get the game's model, made still (posed once, a mesh per material, shared by all who look alike; the
propeller's blades give way to a faint disc while the engine runs). How many: per graphics tier (`MODELS`), fewer while
frames run long. The rest are one instanced shape, and one instanced point of light far off. A model arrives only when
someone comes within 4 km; until then, and beyond 900 m, the shape stands for it.

Measured once on an RTX 5060 Ti, Ultra at 1280x720, frame script, warm, the second of two rounds: alone 12.2 ms, 100
others far 13.4 ms, 100 with 6 near 13.3 ms (the two rounds differ by up to 3 ms, so differences under that mean little).

## Connections

At most `MAX_PLAYERS` together, four from one public address, and ten new ones a second (forty at once). After a dropped
line the game waits 1 to 6 seconds, by chance, before it tries again, so that all do not come back in one instant.

## Names, sky, privacy

A pilot name is an adjective, a bird or sea animal and a number: no free text, so nothing to police. Others see the name
and the aircraft's place, nothing else. The server keeps no address beyond the open connection and logs none. The server
also tells a time of day and weather, the same for all; each player chooses whether the game follows it.

## Next

Cooperative things (formation, airshows, cargo convoys) and anything the server must judge need it to be authoritative
over that thing (`MASTER_PLAN.md` 10); this version relays only.
