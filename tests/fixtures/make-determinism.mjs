// Writes tests/fixtures/determinism.json: the stored values tests/flight.test.js compares the world's maths with.
//   node tests/fixtures/make-determinism.mjs
// Only regenerate it on purpose: when a change is meant to move the world (a new generatorVersion, say). The file
// is the record that the world is the same in every engine and from one version of the game to the next.
import fs from "fs";
import { probe } from "../determinism-probe.js";
const file = new URL("./determinism.json", import.meta.url);
fs.writeFileSync(file, JSON.stringify(probe(), null, 1) + "\n");
console.log("wrote", file.pathname);
