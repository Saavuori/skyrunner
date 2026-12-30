// ---------- content: flying together (docs/MULTIPLAYER.md) ----------
// Plain data, no logic.
export const VERSION = 1;

// The server, as "wss://host" (server/README.md). Empty: there is none, and the game shows nothing of it.
export const SERVER = "wss://farwing.saavuori.live";

// how far behind the others are drawn (s), how often we tell where we are (a second), and how often while we stand still
// or are put away
export const DELAY = 0.22, SEND_HZ = 8, IDLE_HZ = 1;
// how many of the nearest aircraft are drawn with the game's own models, by graphics tier; the rest are a simple shape
export const MODELS = { low: 1, medium: 2, high: 4, ultra: 6 };
// (m) a model is asked for when someone is this near; drawn as a model within `model`, in full within `full`; the simple
// shape ends at `shape`, the light begins at `light`; names are shown within `tag`, at most `tags` of them
export const FAR = { fetch: 4000, model: 900, full: 80, shape: 12000, light: 900, tag: 3000, tags: 8 };

// A pilot name is one word of each list and a number from 10 to 99: nothing a player types, so nothing to police.
export const ADJECTIVES = [
    "Amber", "Breezy", "Bright", "Brisk", "Calm", "Clever", "Cloudy", "Copper", "Coral", "Crimson", "Daring", "Dawn", "Deft", "Dusty", "Eager", "Early",
    "Fair", "Fearless", "Fleet", "Gentle", "Golden", "Hardy", "Hazy", "Indigo", "Ivory", "Jade", "Jolly", "Keen", "Lively", "Lucky", "Lunar", "Mellow",
    "Merry", "Misty", "Nimble", "Noble", "Olive", "Pearl", "Plucky", "Proud", "Quick", "Quiet", "Rosy", "Ruby", "Rusty", "Sandy", "Scarlet", "Silver",
    "Sly", "Snowy", "Solar", "Steady", "Stormy", "Sunny", "Swift", "Teal", "Tidal", "Trusty", "Velvet", "Violet", "Wandering", "Windy", "Wise", "Zesty",
];
export const NOUNS = [
    "Albatross", "Auk", "Avocet", "Beacon", "Bittern", "Booby", "Breeze", "Buzzard", "Comet", "Condor", "Cormorant", "Crane", "Curlew", "Cygnet", "Dolphin", "Dove",
    "Eagle", "Egret", "Falcon", "Finch", "Fulmar", "Gannet", "Gecko", "Godwit", "Goose", "Gull", "Harrier", "Hawk", "Heron", "Hornbill", "Ibis", "Kestrel",
    "Kingfisher", "Kite", "Lark", "Lynx", "Macaw", "Manta", "Marlin", "Martin", "Merlin", "Noddy", "Oriole", "Osprey", "Otter", "Owl", "Parrot", "Pelican",
    "Petrel", "Plover", "Puffin", "Raven", "Sandpiper", "Shearwater", "Skua", "Skylark", "Sparrow", "Starling", "Stork", "Swallow", "Tern", "Toucan", "Turtle", "Wren",
];
