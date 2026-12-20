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

// ------------------------------------------------------------------ looks
// look: { snow: [hex per body], rim, glow (hex or per body), sky: [top, bottom?],
//   aurora?, stripes?, track?, peak?, moons?: [{ a, d, r, lit, dark }] (far-off moons, a and
//   d about the lap centre, far behind play), shade? (drift shadows), sparkle? (x sparkles) }.
//   Read by render.js; the colours here are pure so
//   tools/levels-check.mjs can measure contrast under node.

/** The colours every moon must stay readable against (kids, balls, the aiming preview). */
export const READ = {
  parkas: { player: 0xe5383b, bot: 0x2a9df4, mabel: 0x3fbf7f, dex: 0x8a5cf6, pip: 0xf2b630 },
  ball: 0xffffff,
  preview: { land: 0xffffff, orbit: 0x8fd8ff, escape: 0xff5a5a, ghost: 0xffd98a },
};

const rgb = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => v / 255);
const hex = ([r, g, b]) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
const clamp1 = (v) => Math.min(1, Math.max(0, v));
/** a + (b - a) * t, per channel, in sRGB. */
export const mix = (a, b, t) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t));
/** WCAG relative luminance of an sRGB hex colour. */
export function luminance(h) {
  const [r, g, b] = rgb(h).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const la = luminance(a), lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
const perBody = (v, i) => (Array.isArray(v) ? v[Math.min(i, v.length - 1)] : v);

/** Base snow colour of body i (where kids stand: the rim). Pebble keeps today's formula. */
export function groundColor(level, i = 0) {
  const s = level.look?.snow;
  return s ? perBody(s, i) : mix(level.color ?? 0xf4f8ff, 0xf4f8ff, 0.6);
}
export const rimColor = (level, i = 0) => perBody(level.look?.rim ?? 0x6fb2ff, i);
export const glowColor = (level, i = 0) => perBody(level.look?.glow ?? 0x4f86d9, i);
/** The sky's gradient stops, top to bottom (one stop = flat). */
export const skyStops = (level) => level.look?.sky ?? [0x0b1433];

/**
 * Every colour the sky can show behind play: the gradient stops, plus each stop with the
 * aurora added at its peak (additive) or the figure-eight track blended over it.
 */
export function skyColors(level) {
  const L = level.look || {}, out = [...skyStops(level)];
  for (const s of skyStops(level)) {
    if (L.aurora) for (const c of L.aurora.colors) out.push(hex(rgb(s).map((v, i) => clamp1(v + rgb(c)[i] * L.aurora.opacity))));
    if (L.track) out.push(mix(s, L.track.color, L.track.opacity));
  }
  for (const m of L.moons || []) out.push(m.lit, m.dark);   // far-off moons: balls fly across them
  return out;
}

export const LEVELS = [
  moon({
    id: 'pebble', name: 'Pebble', lap: 4.0, color: 0xdfeaf5, intro: true,
    crew: ['mabel'],                       // bots in spawn order (see crew.js)
    bodies: [body(0, 0, 10, 4.0)],
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + Math.PI }],
    props: 'pebble',
    // #78: the teaching moon. For `gentle` s after GO the bots' aimed throws are flown first
    // and only thrown if they miss you where you stand (bots.js gentleThrow); no halo dares.
    gentle: 15,
    // #96 (playtest 10: "every point against me was my own snowball"): here your own returns
    // knock you down but never score for the bots (elsewhere only a duel's first: game.js).
    freeReturns: 'all',
    // #78: 0.4 -> -0.45 (bot-check: a novice wins most duels here). #96: -> -0.35 with free own
    // returns (at -0.45 a spammer won 23%, most 20%; the novice who never ducks still wins ~78%).
    diff: -0.35, lobs: 4,
    // #97: first light. Today's white snow (the ground every other moon is measured against),
    // under a navy-to-rose dawn with a faint green aurora, two far-off moons, bluer drift
    // shadows and more sparkle. The props add a sled, a fence and a lit lantern.
    look: {
      sky: [0x081232, 0x1a2350, 0x3b2246],
      aurora: { colors: [0x4fe0b0, 0x6fa0ff], opacity: 0.12 },
      // Placed for the opening shot (your kid on top): beside the title arc and clear of the
      // planet on a desktop; the small one high on the left is the one a phone shows.
      moons: [
        { a: UP + 0.95, d: 170, r: 12, lit: 0x40384f, dark: 0x120f2a },   // lilac, left
        { a: UP - 1.3, d: 200, r: 7, lit: 0x2f3f5c, dark: 0x0c1530 },     // blue, right, under the planet
        { a: UP + 0.36, d: 140, r: 5, lit: 0x324249, dark: 0x0d1a24 },    // grey-teal, high left
      ],
      shade: 0xa6c0ee, sparkle: 1.6,
    },
  }),
  moon({
    // Bigger and slower: lazy 6.5 s laps; two bots.
    id: 'bigslow', name: 'Big Slow', lap: 6.5, color: 0xe7eef8,
    crew: ['mabel', 'dex'],
    bodies: [body(0, 0, 13, 6.5)],
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + 2.3 }, { role: 'bot', body: 0, a: UP - 2.3 }],
    bots: 2, props: 'bigslow',
    diff: -0.15, lobs: 2,
    // Dusk: pink snow under a violet sky, a big soft aurora loop behind.
    look: {
      snow: [0xffe8f0], rim: 0xe0a0ff, glow: 0x9a5ad9,
      sky: [0x1a0a38, 0x2a0e45],
      aurora: { colors: [0x2fd6a0, 0xb46cff], opacity: 0.22 },
    },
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
    // #96 (playtest 10: "kid rides to the bottom, drawn upside down, drag direction flips"):
    // the camera rolls your kid to the top as on the other plain moons (was 'fixed'); the
    // turning shows in the sky, the other kid riding round and the throws' bent paths.
    camera: 'follow', up: () => UP,
    spawns: [{ role: 'player', body: 0, a: UP }, { role: 'bot', body: 0, a: UP + Math.PI }],
    props: 'spinner',
    // #74: 0.15 -> 0.5. Halo balls knocked down by a lob used to fall on the novice, who
    // stands still: those knockouts held Spinner at ~45% of duels. Gone, it won 62% (no moon
    // may be a walkover: bot-check); at 0.5 it is ~48%.
    diff: 0.5, lobs: 4,
    // Ice: bold radial stripes across the face so the turning reads without props.
    look: {
      snow: [0xe6f4ff], rim: 0x7fd0ff, glow: 0x3f9ae0,
      sky: [0x03182f, 0x072645],
      stripes: { n: 8, color: 0x8ec4ee },
    },
    // The same throw both ways from the same spot: with the spin it orbits, against it it lands.
    demo: [
      { body: 0, a: UP + 0.6, deg: 0, side: 1, speed: 0.86 },
      { body: 0, a: UP + 0.6, deg: 0, side: -1, speed: 0.86 },
    ],
  }),
  moon({
    // Two small moons close together; balls swap between them in figure-eights.
    id: 'double', name: 'Double Moon', lap: 3.5, color: 0xe9e6f7,
    // Your moon is yours (#58: Pip used to share it and walk onto your spot); Pip and Dex
    // hold the other one, Pip on its side facing you, Dex on top.
    crew: ['pip', 'dex'],
    bodies: [body(-9.5, 0, 6, 3.5), body(9.5, 0, 6, 3.5)],
    lapCenter: { x: 0, y: 0 },
    // Landscape: moons side by side. Portrait: one above the other.
    camera: 'fixed', up: (portrait) => (portrait ? 0 : UP),
    spawns: [
      { role: 'player', body: 0, a: (up) => up },
      { role: 'bot', body: 1, a: (up) => up - Math.PI / 2 },
      { role: 'bot', body: 1, a: (up) => up },
    ],
    bots: 2, props: 'double',
    diff: 0.08, lobs: 1,
    // A mint moon and a peach moon on teal, with the figure-eight track drawn behind.
    look: {
      snow: [0xe4fff2, 0xffebdd], rim: [0x7fffd0, 0xffb08a], glow: [0x2fb894, 0xe07a4a],
      sky: [0x02222a, 0x033036],
      track: { color: 0x5fd6c4, opacity: 0.16 },
    },
    // A figure-eight found by search (tools/levels-check.mjs re-checks it).
    demo: { body: 0, a: UP, deg: -8, side: -1, speedAbs: 16 },
  }),
  moon({
    // One tall peak. From the summit a flat throw clears everything and goes all the
    // way round (Newton's 1728 diagram); from the lowlands the mountain blocks orbits.
    id: 'mountain', name: "Newton's Mountain", lap: 4.5, color: 0xe6edf6,
    crew: ['dex', 'mabel'],                // Dex wants the summit; Mabel lobs from below
    bodies: [body(0, 0, 10, 4.5, { peak: { angle: UP, h: 5, w: 0.55 } })],
    // #78 (playtest 8, on a phone: "the player starts lying sideways at 3 o'clock and drag
    // directions are rotated"): the camera rolls your kid to the top as on the other plain
    // moons (was 'fixed'), and you start on the summit's side (was UP - 1.3), a short climb
    // from the top (camera-check).
    spawns: [
      { role: 'player', body: 0, a: UP - 0.75 },
      { role: 'bot', body: 0, a: UP + 1.3 },
      { role: 'bot', body: 0, a: UP + Math.PI },
    ],
    bots: 2, props: 'mountain',
    // #64: -0.1 -> -0.25: the novice's free rounds (the bots' own returns) are gone; it wins
    // its rounds by hitting now, so the bots aim a little looser here.
    diff: -0.25, lobs: 3,
    // Early morning: a warm-lit peak against a dawn gradient, Newton's cannon on top.
    look: {
      snow: [0xfff4e8], rim: 0xffc08a, glow: 0xd9824f,
      sky: [0x0a1840, 0x3e1c3e],
      peak: { rock: 0x9b7a70, warm: 0xffc48f },
    },
    demo: { body: 0, a: UP, deg: 0, side: -1, speed: 0.97, fromSummit: true },
  }),
];
