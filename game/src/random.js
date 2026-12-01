// A tiny seeded generator (mulberry32): the same seed grows the same world,
// which is what makes the screenshot scenes repeatable. Returns a function
// that yields a number in [0, 1) on every call.

export function makeRandom(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mix = state;
    mix = Math.imul(mix ^ (mix >>> 15), mix | 1);
    mix ^= mix + Math.imul(mix ^ (mix >>> 7), mix | 61);
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, count). */
export function pickInt(random, count) {
  return Math.floor(random() * count);
}

/** A number between low and high. */
export function pickRange(random, low, high) {
  return low + random() * (high - low);
}
