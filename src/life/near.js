const sources = [];
export const registerNear = fn => sources.push(fn);
// the animals within r m of p (the game's flat frame): [{ kind, name, pos: { x, y, z }, length, fleeing }]
export const nearAnimals = (p, r) => sources.flatMap(fn => fn(p, r));
