// Moon definitions. Pure data + derived constants; runs under node.
import { gmForLap } from './physics.js';

export const HAND = 2.1;    // release height above the surface (= kid head centre; cartoon-sized kids)
const UP = Math.PI / 2;

/** A body whose circular orbit at hand height takes `lap` seconds. */
function body(x, y, R, lap, extra = {}) {
  return { x, y, r: R, gm: gmForLap(R + HAND, lap), rot: 0, ...extra };
}

/**
 * Builds a level from a definition. Kid spawns: { role: 'player'|'bot', body, a } with `a`
 * an angle in the body's own frame. A spawn angle given as a function receives the camera
 * "up" angle (fixed-camera moons can lay out differently for portrait and landscape).
 * The demo is a harmless ghost snowball thrown while the moon's name card shows: it
 * teaches the moon's one new idea without words.
 */
function moon(def) {
  const b0 = def.bodies[0];
  const rh = b0.r + HAND;
  const vCirc = Math.sqrt(b0.gm / rh);
  return {
    spin: 0,
    bots: 1,
    camera: 'follow',
    lapCenter: { x: b0.x, y: b0.y },
    diff: 0.1,
    ...def,
    R: b0.r,
    gm: b0.gm,
    g: b0.gm / (b0.r * b0.r),
    vCirc,
    vEsc: Math.sqrt(2) * vCirc,
    vMin: 0.25 * vCirc,
    vMax: 1.6 * vCirc,
    // Jumps reach ~2.1 units on every moon, whatever its gravity.
    jumpV: Math.sqrt(2 * (b0.gm / (b0.r * b0.r)) * 2.1),
  };
}

export const LEVELS = [
  moon({
    id: 'pebble', name: 'Pebble', lap: 4.0, color: 0xdfeaf5, intro: true,
    crew: ['mabel'],                       // bots in spawn order (see crew.js)
    bodies: [body(0, 0, 10, 4.0)],
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + Math.PI }],
    props: 'pebble',
    diff: 0.4, lobs: 4,
  }),
  moon({
    // Bigger and slower: lazy 6.5 s laps; two bots.
    id: 'bigslow', name: 'Big Slow', lap: 6.5, color: 0xe7eef8,
    crew: ['mabel', 'dex'],
    bodies: [body(0, 0, 13, 6.5)],
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + 2.3 }, { role: 'bot', body: 0, a: UP - 2.3 }],
    bots: 2, props: 'bigslow',
    diff: -0.15, lobs: 2,
    // A long lazy lap all the way round, thrown from the far side.
    demo: { body: 0, a: UP + Math.PI, deg: 0, side: 1, speed: 1.06 },
  }),
  moon({
    // The surface turns under you: the moon frame rotates at `spin` rad/s.
    // Kids inherit the surface velocity, so throwing with the spin is easier.
    id: 'spinner', name: 'Spinner', lap: 4.0, color: 0xe3ecfb,
    crew: ['pip'],
    bodies: [body(0, 0, 10, 4.0)],
    spin: 0.45,
    camera: 'fixed', up: () => UP,
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + Math.PI }],
    props: 'spinner',
    diff: 0.15, lobs: 4,
    // The same throw both ways from the same spot: with the spin it orbits, against it it lands.
    demo: [
      { body: 0, a: UP + 0.6, deg: 0, side: 1, speed: 0.86 },
      { body: 0, a: UP + 0.6, deg: 0, side: -1, speed: 0.86 },
    ],
  }),
  moon({
    // Two small moons close together; balls swap between them in figure-eights.
    id: 'double', name: 'Double Moon', lap: 3.5, color: 0xe9e6f7,
    crew: ['pip', 'dex'],                  // Pip shares your moon, Dex has the other
    bodies: [body(-9.5, 0, 6, 3.5), body(9.5, 0, 6, 3.5)],
    lapCenter: { x: 0, y: 0 },
    // Landscape: moons side by side. Portrait: one above the other.
    camera: 'fixed', up: (portrait) => (portrait ? 0 : UP),
    spawns: [
      { role: 'player', body: 0, a: (up) => up },
      { role: 'bot', body: 0, a: (up) => up + Math.PI },
      { role: 'bot', body: 1, a: (up) => up },
    ],
    bots: 2, props: 'double',
    diff: 0.08, lobs: 1,
    // A figure-eight found by search (tools/levels-check.mjs re-checks it).
    demo: { body: 0, a: UP, deg: -8, side: -1, speedAbs: 16 },
  }),
  moon({
    // One tall peak. From the summit a flat throw clears everything and goes all the
    // way round (Newton's 1728 diagram); from the lowlands the mountain blocks orbits.
    id: 'mountain', name: "Newton's Mountain", lap: 4.5, color: 0xe6edf6,
    crew: ['dex', 'mabel'],                // Dex wants the summit; Mabel lobs from below
    bodies: [body(0, 0, 10, 4.5, { peak: { angle: UP, h: 5, w: 0.55 } })],
    camera: 'fixed', up: () => UP,
    spawns: [
      { role: 'player', body: 0, a: UP - 1.3 },
      { role: 'bot', body: 0, a: UP + 1.3 },
      { role: 'bot', body: 0, a: UP + Math.PI },
    ],
    bots: 2, props: 'mountain',
    diff: -0.1, lobs: 3,
    demo: { body: 0, a: UP, deg: 0, side: -1, speed: 0.97, fromSummit: true },
  }),
];
