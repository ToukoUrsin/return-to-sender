// Seeded duels for the headless checks: Math.random becomes mulberry32 (seed(n) restarts it),
// and useClock(true) puts a counting clock in place of performance.now, so the bots'
// time-sliced aim (bots.js) ends on the same frame every run. Importing this module
// replaces Math.random for the whole process.
export const realNow = performance.now.bind(performance);
let rngState = 0;
export function seed(n) { rngState = (n * 2654435761) >>> 0; }
Math.random = () => {
  rngState = (rngState + 0x6d2b79f5) >>> 0;
  let t = rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
let fakeT = 0;
const countingClock = { now: () => (fakeT += 0.04) };   // ~60 aim candidates per 2.5 ms slice, about a phone's
export const useClock = (on) => Object.defineProperty(globalThis, 'performance', {
  value: on ? countingClock : { now: realNow }, configurable: true, writable: true,
});
