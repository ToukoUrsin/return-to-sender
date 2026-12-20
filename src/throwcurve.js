// Throw power and release rules, shared by drags, the keyboard aim and the checks. Pure:
// runs under node (tools/drag-check.mjs, tools/aim-check.mjs).
//
// Power curve. A drag of REACH x the short side of the screen is full power (a thumb's
// comfortable reach on a phone), and never longer than MAX_DRAG px (#64: on a 720 px-high
// desktop 0.45 x 720 = 324 px put the orbit band at 104-253 px, past an ordinary mouse
// flick; capped, it sits at about 64-156 px there, and the phone is unchanged).
// The drag fraction u (0..1) maps to throw speed piecewise: the moon's orbit band (the
// speeds of a flat throw that go all the way round, from where the kid stands)
// always takes u = BAND_U[0]..BAND_U[1], almost half the drag. Linear power gave the
// band ~22% of a 0.3 x short-side drag: ~25 px on a 390 px phone.
//
// Releases. Every release either throws or says why not: a release up to BUFFER s before
// a throw is allowed (cooldown, the round banner) is held and thrown as soon as it can be;
// anything else gets a short reason for the meter.

import { classifyKepler } from './physics.js';
import { MAX_IN_AIR } from './game.js';

export const REACH = 0.45;              // full-power drag, as a fraction of min(w, h)
export const MAX_DRAG = 200;            // px: the longest full-power drag on any screen (#64)
export const BAND_U = [0.32, 0.78];     // where the orbit band sits on the drag (and meter)
export const BUFFER = 0.4;              // s: how early a release may come and still throw
const MIN_BAND = 0.02;                  // a thinner band can't be hit or seen: the meter shows the flat one

/** Drag length (px) to drag fraction u in 0..1. */
export function dragFrac(len, w, h) {
  return Math.max(0, Math.min(1, len / fullDrag(w, h)));
}

/** Drag length (px) for full power on this screen. */
export function fullDrag(w, h) { return Math.min(MAX_DRAG, REACH * Math.min(w, h)); }

/**
 * The curve's knots: speeds at u = 0, BAND_U[0], BAND_U[1], 1. band = [lo, hi] throw
 * speeds (null: a typical band of 1.0-1.3 x circular speed).
 */
export function curveFor(L, band) {
  const span = L.vMax - L.vMin, eps = 0.03 * span;
  let [lo, hi] = band || [L.vCirc, 1.3 * L.vCirc];
  lo = Math.max(L.vMin + eps, Math.min(L.vMax - 2 * eps, lo));
  hi = Math.max(lo + eps, Math.min(L.vMax - eps, hi));
  return [L.vMin, lo, hi, L.vMax];
}

const KU = [0, BAND_U[0], BAND_U[1], 1];

/** Drag fraction u -> throw speed on a curve from curveFor. */
export function curveSpeed(u, c) {
  u = Math.max(0, Math.min(1, u));
  for (let i = 1; i < 4; i++) {
    if (u <= KU[i]) return c[i - 1] + ((u - KU[i - 1]) / (KU[i] - KU[i - 1])) * (c[i] - c[i - 1]);
  }
  return c[3];
}

/** Throw speed -> drag fraction u (inverse of curveSpeed; for the meter). */
export function curveFrac(v, c) {
  if (v <= c[0]) return 0;
  for (let i = 1; i < 4; i++) {
    if (v <= c[i]) return KU[i - 1] + ((v - c[i - 1]) / (c[i] - c[i - 1])) * (KU[i] - KU[i - 1]);
  }
  return 1;
}

// ---------------------------------------------------------------- orbit bands

/**
 * Throw speeds (vMin..vMax) in direction (dx, dy) from kid k that orbit, as [lo, hi], or
 * null. Includes the kid's own motion (spin, walking). Analytic on round single moons;
 * on Double Moon and the Mountain it simulates (the widest run of orbiting speeds,
 * edges refined by bisection) and is cached per spot and direction.
 * kepler: true = ignore everything but the primary (the curve's fallback).
 */
export function orbitBandFor(game, k, dx, dy, { scripted = false, kepler = false } = {}) {
  const L = game.level, rel = game.release(k, scripted);
  const analytic = kepler || game.keplerian;
  const orbits = analytic
    ? (v) => classifyKepler(rel.x, rel.y, rel.vx + dx * v, rel.vy + dy * v, game.bodies[0]) === 'orbit'
    : (v) => game.classify(rel.x, rel.y, rel.vx + dx * v, rel.vy + dy * v).outcome === 'orbit';
  let key = null, cache = null;
  if (!analytic) {
    cache = game._bandCache || (game._bandCache = new Map());
    key = [k.bi, k.theta.toFixed(2), (k.alt * 4).toFixed(0), ((k.vTheta * 10) | 0), scripted,
      Math.round(Math.atan2(dy, dx) * 90 / Math.PI)].join('|');
    if (cache.has(key)) return cache.get(key);
  }
  const n = analytic ? 160 : 28, refine = analytic ? 0 : 6;
  const vAt = (i) => L.vMin + ((L.vMax - L.vMin) * i) / n;
  let best = null, start = -1;
  for (let i = 0; i <= n + 1; i++) {
    const ok = i <= n && orbits(vAt(i));
    if (ok && start < 0) start = i;
    if (!ok && start >= 0) {
      if (!best || i - 1 - start > best[1] - best[0]) best = [start, i - 1];
      start = -1;
    }
  }
  let out = null;
  if (best) {
    // Refine each edge between the last miss and the first orbit.
    const edge = (inside, outside) => {
      let a = vAt(inside), b = vAt(outside);
      for (let j = 0; j < refine; j++) { const m = (a + b) / 2; if (orbits(m)) a = m; else b = m; }
      return a;
    };
    out = [best[0] > 0 ? edge(best[0], best[0] - 1) : vAt(0), best[1] < n ? edge(best[1], best[1] + 1) : vAt(n)];
  }
  if (cache) { if (cache.size > 400) cache.clear(); cache.set(key, out); }
  return out;
}

/**
 * The meter's orbit band for throw t (from throwFor) by kid k: { band: [lo, hi] meter
 * fractions, ref }. Always a band, on every moon (#42): this direction's own when it has
 * one (simulated on Double Moon and the Mountain, so there only near flat, where the
 * orbits are), else ref = true and the flat throw's band, which the curve puts at BAND_U.
 */
export function meterBandFor(game, k, t, scripted = game.state === 'intro') {
  const f = game.frame(k);
  const steep = Math.abs(t.dx * f.ux + t.dy * f.uy) > 0.5;
  const vb = game.keplerian || !steep ? orbitBandFor(game, k, t.dx, t.dy, { scripted }) : null;
  const band = vb && vb.map((v) => curveFrac(v, t.curve));
  if (band && band[1] - band[0] >= MIN_BAND) return { band, ref: false };
  return { band: [...BAND_U], ref: true };
}

/**
 * The power curve for kid k throwing towards screen side `side` (+1 = increasing theta):
 * built around the band of a flat throw that way from where the kid stands. Where the
 * flat throw can't orbit (the Mountain's lowlands), the band the bare moon would have.
 */
export function curveAt(game, k, side, scripted = game.state === 'intro') {
  const f = game.frame(k), s = side >= 0 ? 1 : -1;
  const dx = f.tx * s, dy = f.ty * s;
  const band = orbitBandFor(game, k, dx, dy, { scripted })
    || orbitBandFor(game, k, dx, dy, { scripted, kepler: true });
  return curveFor(game.level, band);
}

/** A throw from drag fraction u in world direction (dx, dy): { dx, dy, speed, frac, curve }. */
export function throwFor(game, k, dx, dy, u) {
  const f = game.frame(k);
  const side = dx * f.tx + dy * f.ty >= 0 ? 1 : -1;
  const curve = curveAt(game, k, side);
  return { dx, dy, speed: curveSpeed(u, curve), frac: Math.max(0, Math.min(1, u)), curve };
}

// ---------------------------------------------------------------- releases

/**
 * Why kid k can't throw right now: null if it can, else { text, wait } where wait is the
 * seconds until it can (null when that depends on the player or is unknown).
 */
export function whyNot(game, k) {
  if (game.canThrow(k)) return null;
  const st = game.state;
  // #68: the opening's slow-motion return after the bonk: input waits, and says so.
  if (st === 'joke') return { text: 'Hold on: watch this!', wait: null };
  if (st !== 'intro' && st !== 'play' && st !== 'roundStart') {
    return { text: st === 'roundEnd' || st === 'done' ? 'Round over' : 'Wait for the round', wait: null };
  }
  // #102: a free own return (Game.freeReturn) knocks you down with the score unchanged: say so.
  if (k.ko && k.getUp) return { text: game.level?.freeReturns === 'all' ? 'Free on Pebble: get up!' : 'First one’s free: get up!', wait: null };
  if (k.ko) return { text: 'Knocked out!', wait: null };
  if (k.locked) return { text: 'Hold on…', wait: null };
  if (k.duck) return { text: 'Not while ducking', wait: null };
  if (st === 'intro' && game.intro.ball) return { text: 'Watch your snowball', wait: null };
  if (st === 'play' && k.human && game.inAir?.(k) >= MAX_IN_AIR) return { text: 'Two in the air: wait', wait: null };
  const wait = Math.max(k.cooldown, st === 'roundStart' ? game.stateT : 0);
  return { text: st === 'roundStart' ? 'Wait for GO' : 'Reloading…', wait };
}

/**
 * Holds early releases. release() and tick() return what main.js should do:
 *   { type: 'throw', drag }   throw this drag now
 *   { type: 'held' }          waiting (a throw or a 'no' follows within BUFFER s)
 *   { type: 'no', text }      show why not
 *   null                      nothing to do (tick only)
 * `now` is any clock in seconds.
 */
export class ReleaseQueue {
  constructor() { this.pending = null; }

  /**
   * hold: the aim began on the press that skipped the name card (#74: playtest 7, that drag
   * only dismissed the card): released in the round banner, it is held for GO however early.
   */
  release(game, k, drag, now, hold = false) {
    this.pending = null;
    const r = whyNot(game, k);
    if (!r) return { type: 'throw', drag };
    const banner = hold && game.state === 'roundStart';
    if (r.wait !== null && (r.wait <= BUFFER || banner)) {
      this.pending = { drag, until: now + Math.max(BUFFER, r.wait) + 0.05 };
      return { type: 'held' };
    }
    return { type: 'no', text: r.text };
  }

  tick(game, k, now) {
    if (!this.pending) return null;
    const r = whyNot(game, k);
    const { drag, until } = this.pending;
    if (!r) { this.pending = null; return { type: 'throw', drag }; }
    if (r.wait === null || now > until) { this.pending = null; return { type: 'no', text: r.text }; }
    return null;
  }

  cancel() { this.pending = null; }
}
