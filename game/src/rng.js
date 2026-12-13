// Seeded random numbers. The battle state carries rngState so a whole fight
// can be replayed from ?seed= and the headless simulator stays deterministic.
export function seedFromString(text) {
  let h = 2166136261;
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0 || 1;
}
export function nextRandom(state) {
  // mulberry32 step, stored back into the state.
  state.rngState = (state.rngState + 0x6d2b79f5) >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function rollPercent(state) { return Math.floor(nextRandom(state) * 100) + 1; }
export function randomInt(state, lo, hi) { return lo + Math.floor(nextRandom(state) * (hi - lo + 1)); }
export function pickRandom(state, list) { return list[Math.floor(nextRandom(state) * list.length)]; }
