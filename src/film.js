// Film mode for the trailer: ?film=S0 .. ?film=S12 (main.js loads this module only then).
// The cut, in order: S0 S1 S2 S3 S11 S5 S6 S7 S8 S12 S9 S10 (SHOTS below, __film.shots).
//
// Each shot is a scripted take of the real game: a Game on one moon, driven by cues on
// exact frames, seen through its own director camera, with a clean feed (no HUD, no
// touch buttons, no hints, tags or chevron; stamps and speech bubbles only where a shot
// asks for them). Two shots show the game's own UI instead: S11 (hud) plays a duel with
// the real HUD (score, timer, power meter, aim preview and target ring, name tags,
// chevron), drawn by ui.js and render.js as in the game; S12 (card) shows the real
// results card of S8's duel. The host steps the clock:
//
//   window.__film = { ready, shot, fps, frames, shots, frame(i), audio(shot) }
//   frame(i)     advances the game by exactly 1/30 s and renders frame i (frames go
//                forward from 0; asking for an earlier frame throws: reload to retake)
//   audio(shot)  renders that shot's music and effects offline, aligned to frame 0:
//                resolves to { wav (base64), url (blob), seconds, sampleRate, samples }
//
// Every take is seeded, so the same shot gives the same pictures and the same sound on
// every run. The part above boot() is pure (no DOM): tools/film-check.mjs steps every
// shot under node and checks that it hits its marks.
import { Game, KID } from './game.js';
import { LEVELS } from './levels.js';
import { TUNES, stepNotes, stepTime } from './music.js';
import { surfaceR } from './physics.js';
import { Bot } from './bots.js';
import { throwFor, meterBandFor, curveFrac, whyNot } from './throwcurve.js';
import { moonResult, MITTENS } from './run.js';
import { TRICKS } from './ui.js';

export const FPS = 30;
/** Film tempo: a bar is 2 s, so every cut (all on whole even seconds) is a downbeat. */
export const BPM = 120;
export const MUSIC_LEVEL = 0.42;      // the game's music bus is 0.22: the film's is louder
const UP = Math.PI / 2;
const SR_DEFAULT = 48000;

/** Where render.js puts the sun sprite (from its key light direction), for the dawn shot. */
export const SUN_AT = (() => {
  const x = -0.75, y = 0.45, l = Math.hypot(x, y);
  return [(x / l) * 140, (y / l) * 140, -700];
})();

/** Small seeded PRNG (mulberry32): the same take every time. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Runs fn with Math.random replaced by r (the renderer and the synth draw from it). */
export function withRandom(r, fn) {
  const prev = Math.random;
  Math.random = r;
  try { return fn(); } finally { Math.random = prev; }
}

const clamp01 = (u) => Math.min(1, Math.max(0, u));
const smooth = (u) => { u = clamp01(u); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;
/** 0 before a, 1 after b, eased in and out between. */
const ramp = (t, a, b) => smooth((t - a) / (b - a));
const angLerp = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;

/**
 * Keyframes: [[t, { x, y, dist, roll, yaw, pitch, fov, z }], ...]; each value eases in and
 * out between neighbouring keys (a key may leave a value out: it holds).
 */
function keys(list, t) {
  const out = {};
  for (const [, k] of list) for (const n of Object.keys(k)) out[n] ??= k[n];
  for (const n of Object.keys(out)) {
    let a = null, b = null;
    for (const key of list) {
      if (!(n in key[1])) continue;
      if (key[0] <= t) a = key;
      else { b = key; break; }
    }
    if (!a) out[n] = b[1][n];
    else if (!b) out[n] = a[1][n];
    else out[n] = lerp(a[1][n], b[1][n], smooth((t - a[0]) / (b[0] - a[0])));
  }
  return out;
}

/**
 * A director camera aimed at (x, y, z) from `dist` away. roll: the world angle that is
 * screen-up (as in the game's camera). yaw swings the camera towards screen-right, pitch
 * towards screen-up (radians), fov in degrees (vertical).
 */
export function shotView({ x, y, z = 0, dist, roll = UP, yaw = 0, pitch = 0, fov = 32 }, shake = 0, t = 0) {
  const ux = Math.cos(roll), uy = Math.sin(roll), rx = uy, ry = -ux;
  const cp = Math.cos(pitch), sp = Math.sin(pitch), cy = Math.cos(yaw), sy = Math.sin(yaw);
  const dx = rx * cp * sy + ux * sp, dy = ry * cp * sy + uy * sp, dz = cp * cy;
  // A shake made of sines (no random numbers: the take stays the same).
  const sx = shake * (Math.sin(t * 61) * 0.6 + Math.sin(t * 37 + 1) * 0.4);
  const sy2 = shake * (Math.sin(t * 53 + 2) * 0.6 + Math.sin(t * 29) * 0.4);
  const ox = rx * sx + ux * sy2, oy = ry * sx + uy * sy2;
  return {
    pos: [x + dx * dist + ox, y + dy * dist + oy, z + dz * dist],
    look: [x + ox, y + oy, z],
    roll, fov, dist,
  };
}

// ------------------------------------------------------------------ the game, scripted

const LEVEL = Object.fromEntries(LEVELS.map((L, i) => [L.id, i]));

/** A game on a moon with the name card skipped: no demo, kids still, nothing automatic. */
function stage(levelId, { keep = null, state = 'film' } = {}) {
  const g = new Game({ level: LEVEL[levelId], up: UP, noDemo: true });
  g.clearBalls();
  g.events.length = 0;
  g.state = state;            // not a state the game knows: no timers, no rounds
  g.stateT = Infinity;
  if (keep) {
    g.kids = g.kids.filter((k, i) => keep(k, i));
    g.bots = g.kids.filter((k) => !k.isPlayer);
    g.bot = g.bots[0] || null;
  }
  for (const k of g.kids) k.locked = true;
  return g;
}

/** Local circular speed at a kid's hand (the unit the shot scripts use). */
function vCircAt(g, k) {
  const b = g.bodyOf(k);
  return Math.sqrt(b.gm / (surfaceR(b, g.kidAngle(k)) + KID.headY));
}

/**
 * Kid k throws: `deg` above their horizon, towards increasing theta (side 1) or
 * decreasing (side -1), at `v` times the local circular speed (or `abs` units/s).
 * Goes through Game.throwBall, so the release, the spin and the events are the game's own.
 */
function toss(g, k, { deg = 0, side = 1, v = 1, abs = null }) {
  const f = g.frame(k), a = (deg * Math.PI) / 180;
  const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a), dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
  const state = g.state, locked = k.locked;
  g.state = 'play'; k.locked = false; k.cooldown = 0; k.duck = false;
  const ball = g.throwBall(k, dx, dy, abs ?? v * vCircAt(g, k));
  g.state = state; k.locked = locked; k.windup = 0;
  return ball;
}

/** Kids duck while a ball comes at their head (and stand up once it has gone by). */
function autoDuck(g, kids, near = 3.4) {
  for (const k of kids) {
    if (k.ko) continue;
    const h = g.kidPoint(k, KID.headY);
    let duck = false;
    for (const b of g.balls) {
      if (b.ghost || b.halo || b.delay > 0 || (b.owner === k && !b.cleared)) continue;
      const dx = b.x - h.x, dy = b.y - h.y, d = Math.hypot(dx, dy);
      if (d < 1.6 || (d < near && dx * b.vx + dy * b.vy < 0)) { duck = true; break; }
    }
    k.duck = duck;
  }
}

/** Head of kid k (standing height, even while ducking). */
const headOf = (g, k) => g.kidPoint(k, KID.headY);

/** Steps the game exactly n physics steps (time scale 1). */
function preroll(g, steps) {
  const ts = g.timeScale, tg = g.targetScale;
  g.timeScale = g.targetScale = 1;
  g.acc = 0;
  for (let i = 0; i < steps; i++) g.update(1 / 240);
  g.timeScale = ts; g.targetScale = tg;
  g.acc = 0;
}

/** Physics steps from now until pred(game, events) is true (on a throwaway copy). */
function stepsUntil(build, pred, max = 240 * 30) {
  const g = build();
  g.timeScale = g.targetScale = 1;
  for (let n = 1; n <= max; n++) {
    g.update(1 / 240);
    if (pred(g, g.events)) return n;
    g.events.length = 0;
  }
  return -1;
}


/**
 * A real duel on a moon, seeded: a Game with the game's own rules (nothing staged), its
 * bots, and (playerBot) a bot playing the player too, all drawing on their own seeded
 * random numbers. Bots and game advance together at the checks' 1/60 s
 * (tools/ring-check.mjs), whatever dt the take steps by.
 */
function realDuel(levelId, seed, { playerBot = false } = {}) {
  const r = rng(seed);
  return withRandom(r, () => {
    const g = new Game({ level: LEVEL[levelId], up: UP, noDemo: true });
    const foe = () => g.bots.find((b) => !b.ko);
    const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    if (playerBot) brains.push(new Bot(g, g.player, foe, 0));
    for (const b of brains) b.slice = Infinity;     // the whole aim search in one frame
    const step = g.update.bind(g);
    g.update = (dt) => withRandom(r, () => {
      for (let i = 0; i < 2; i++) {
        for (const b of brains) b.update(dt / 2);
        const n0 = g.events.length;
        step(dt / 2);
        for (let j = n0; j < g.events.length; j++) if (g.events[j].type === 'round') for (const b of brains) b.reset();
      }
    });
    return g;
  });
}

/** The frame (stepping 1/FPS) on which pred(event) first happens in a fresh copy of a duel, and that event. */
function frameOf(build, pred, max = FPS * 600) {
  const g = build();
  for (let n = 1; n <= max; n++) {
    g.update(1 / FPS);
    const e = g.events.find(pred);
    if (e) return { n, e, game: g };
    g.events.length = 0;
  }
  throw new Error('film: the duel never got there');
}

/** Steps a duel n frames, dropping its events (the part before the take). */
function playFrames(g, n) {
  for (let i = 0; i < n; i++) { g.update(1 / FPS); g.events.length = 0; }
  return g;
}

// ------------------------------------------------------------------ the shots
//
// A shot: { id, title, dur (s), level, tune, seed, setup(take) -> Game, cue(take, t),
//   camera(take, t) -> view, marks: { name: frame } (what film-check holds it to),
//   listener (kid whose ears the whistle uses), stamp / bubble use, hud (the game's HUD
//   from take.aim and the game; S11), card (ui.js's results card from take.card; S12) }.
// SHOTS is in the order of the cut; a shot's number is its name, not its place.
// Cues run at the start of a frame, before the game steps.

const at = (take, s) => take.f === Math.round(s * FPS);

export const SHOTS = [
  {
    // The cold open: the joke first. From the very first frame, the back of the kid's
    // head and their own snowball coming round the moon at it, in slow motion; bonk,
    // pratfall, RETURN TO SENDER.
    id: 'S0', title: 'Return to Sender', dur: 4, tune: 'pebble', stamps: true,
    hitAt: 1.3,          // s: the ball meets the back of the head (in slow motion)
    slow: 0.25,
    setup(take) {
      const build = () => {
        const g = stage('pebble', { keep: (k) => k.isPlayer });
        g.player.facing = -1;
        take.ball0 = toss(g, g.player, { deg: 0, side: -1, v: 1.04 });
        g.player.facing = -1;
        g.events.length = 0;
        return g;
      };
      // Find when the ball comes back on a dry run, then start the take so the hit lands
      // on hitAt in slow motion (physics steps are the same however frames group them).
      const n = stepsUntil(build, (g, ev) => ev.some((e) => e.type === 'hit'));
      const g = build();
      take.track('ball', take.ball0);
      const before = Math.round(this.hitAt * FPS * this.slow * 240 / FPS);
      preroll(g, n - before - 1);
      g.timeScale = g.targetScale = this.slow;
      return g;
    },
    onEvent(take, e) {
      if (e.type !== 'hit') return;
      take.mark('hit');
      take.game.targetScale = 1;
      take.shake = 0.35;
      take.sound('sting', 'RETURN TO SENDER');
      take.sound('duck', 0.2, 2.6);
      take.stampAt('RETURN TO SENDER', 'big', take.f + Math.round(0.35 * FPS), 99, true);
    },
    cue(take) {
      if (take.f === take.marks.hit + Math.round(0.35 * FPS)) take.sound('stamp', true);
    },
    // From behind and a little below the kid, wide enough for the ball coming up over the
    // curve of the moon; the camera closes on the back of the head as the ball arrives,
    // and after the bonk eases out with the pratfall.
    camera(take, t) {
      const g = take.game, p = g.player, feet = g.feetPos(p), head = headOf(g, p);
      const hit = take.marks.hit;
      const after = hit === undefined ? 0 : ramp(take.f, hit + 3, hit + 40);
      const b = take.ball('ball');
      let tx = head.x - 1.3, ty = head.y + 0.1, dist = 7.6;
      if (b && hit === undefined) {
        const gap = Math.hypot(b.x - head.x, b.y - head.y);
        tx = lerp(head.x, b.x, 0.45); ty = lerp(head.y, b.y, 0.45) + 0.3;
        dist = Math.max(7.6, gap * 1.25 + 4.5);
      }
      const c = take.chase('cam', { x: lerp(tx, feet.x, after), y: lerp(ty, feet.y + 1.4, after), dist: lerp(dist, 15, after) }, after > 0 ? 4 : 9);
      take.shake *= Math.exp(-6 / FPS);
      const yaw = lerp(lerp(-0.34, -0.28, t / this.hitAt), -0.12, after);
      return shotView({ x: c.x, y: c.y, dist: c.dist, roll: take.chaseAng('roll', feet.a, 3), yaw, pitch: -0.05 }, take.shake, t);
    },
    marks: { hit: 39 },
  },
  {
    id: 'S1', title: 'Dawn on Pebble', dur: 4, tune: 'title',
    setup(take) {
      return stage('pebble', { keep: (k) => k.isPlayer });
    },
    // A slow orbit that climbs: the sun starts behind the moon and rises past its rim,
    // behind the kid on top.
    // The camera starts on the line from the sun through the moon (sun hidden) and swings
    // up and across it: seen from there the sun climbs out from behind the rim.
    camera(take, t) {
      const u = smooth(t / 4);
      const l = Math.hypot(...SUN_AT), ax = -SUN_AT[0] / l + lerp(0.12, -0.1, u), ay = -SUN_AT[1] / l + lerp(0.1, 0.34, u), az = -SUN_AT[2] / l;
      const n = Math.hypot(ax, ay, az), d = lerp(46, 42, u);
      const pos = [(ax / n) * d, (ay / n) * d, (az / n) * d];
      const look = [0, lerp(8.5, 10.5, u), 0];
      return { pos, look, roll: UP, fov: 32, dist: Math.hypot(pos[0], pos[1] - look[1], pos[2]) };
    },
    marks: {},
  },
  {
    id: 'S2', title: 'The throw', dur: 6, tune: 'pebble',
    throwAt: 1.6,
    setup(take) {
      const g = stage('pebble', { keep: (k) => k.isPlayer });
      g.player.facing = -1;
      return g;
    },
    cue(take, t) {
      const g = take.game, p = g.player, T = this.throwAt;
      if (t < T) p.windup = 0.15 * ramp(t, 0.2, 0.6) + 0.85 * ramp(t, 0.7, T - 0.1);
      if (at(take, T)) take.track('ball', toss(g, p, { deg: 3, side: -1, v: 1.15 }));
    },
    // Medium close on the kid through the wind-up; then the camera turns with the ball as
    // it curves away round the moon, the surface always at the bottom of the frame.
    camera(take, t) {
      const g = take.game, p = g.player, b = take.ball('ball'), T = this.throwAt;
      const head = headOf(g, p);
      const close = keys([[0, { dist: 14.5, yaw: 0.32, pitch: -0.04 }], [T, { dist: 12, yaw: 0.22, pitch: 0.02 }]], t);
      let tx = head.x + 0.8, ty = head.y - 0.3, roll = UP, dist = close.dist;
      if (b) {
        const ang = Math.atan2(b.y, b.x), r = Math.hypot(b.x, b.y);
        const mid = (10 + r) / 2 + 1;
        tx = Math.cos(ang) * mid; ty = Math.sin(ang) * mid;
        roll = ang;
        dist = Math.max(16, (r - 10) * 2.1 + 9);
      }
      const u = ramp(t, T - 0.05, T + 0.7);
      const c = take.chase('cam', { x: lerp(head.x + 0.8, tx, u), y: lerp(head.y - 0.3, ty, u), dist: lerp(close.dist, dist, u) }, t < T ? 100 : 7);
      const r = take.chaseAng('roll', lerp(UP, roll, u), t < T ? 100 : 2.6);
      return shotView({ x: c.x, y: c.y, dist: c.dist, roll: r, yaw: close.yaw * (1 - u * 0.6), pitch: close.pitch });
    },
    marks: { throw: 48 },
  },
  {
    id: 'S3', title: 'The lap', dur: 6, tune: 'pebble',
    lapV: 1.1,
    setup(take) {
      const g = stage('pebble', { keep: (k) => k.isPlayer });
      g.player.facing = -1;
      return g;
    },
    cue(take, t) {
      const g = take.game, p = g.player;
      if (t < 0.6) p.windup = ramp(t, 0.05, 0.55);
      if (at(take, 0.6)) take.trace('lap', toss(g, p, { deg: 0, side: -1, v: this.lapV }), 0x8fd8ff);
      if (at(take, 2.1)) p.facing = 1;      // looks round for it...
      if (at(take, 4.0)) p.facing = -1;     // ...and turns the other way, back to it
    },
    camera(take, t) {
      const k = keys([[0, { x: 0, y: -4.5, dist: 84, yaw: -0.05 }], [6, { x: 0, y: -5.5, dist: 78, yaw: 0.06 }]], t);
      return shotView({ ...k, roll: UP, pitch: 0.03 });
    },
    marks: { throw: 18 },
  },
  {
    // A real duel, as a player sees it: round 1 on Pebble against Mabel's own bot (seeded),
    // the game's rules, and the game's HUD (boot() draws it with ui.js and render.js, as
    // main.js does: score, timer, power meter, aim preview and target ring, name tags,
    // chevron, stamps). Only the player's drag is scripted: back and round to an orbit
    // that skims the moon at head height and meets Mabel from behind half way round.
    // 1:0, the round ends, GO for round 2.
    id: 'S11', title: 'A real duel', dur: 10, tune: 'pebble', hud: true, stamps: true,
    duelSeed: 3,
    goLead: 12,          // frames of round 1 played before the take starts (it opens just after GO)
    aimFrom: 0.6,        // s: the drag starts...
    releaseAt: 2.2,      // ...and lets go (frame 66)
    aim: { side: -1, deg: 2, u: 0.35 },     // the drag it settles on (u: drag fraction, as main.js's dragFrac)
    duel() { return realDuel('pebble', this.duelSeed); },
    setup(take) {
      const g = this.duel();
      while (g.state !== 'play') playFrames(g, 1);
      playFrames(g, this.goLead);
      take.mabel = g.bots.find((k) => k.persona === 'mabel');
      take.aim = null;
      return g;
    },
    /** The drag at time t: pulled back from a short tug, swinging down onto the final aim. */
    drag(t) {
      const a = this.aim;
      const u = a.u * (0.15 + 0.85 * ramp(t, this.aimFrom, this.releaseAt - 0.5));
      return { side: a.side, deg: lerp(a.deg + 14, a.deg, ramp(t, this.aimFrom + 0.2, this.releaseAt - 0.35)), u };
    },
    // As main.js's frame loop: while the drag is held, the throw it would make (throwFor),
    // its preview and the meter; on the release, Game.throwBall with that throw.
    cue(take, t) {
      const g = take.game, p = g.player;
      take.aim = null;
      if (t < this.aimFrom - 1e-9 || t > this.releaseAt + 1e-9) return;
      const d = this.drag(t), f = g.frame(p), a = (d.deg * Math.PI) / 180;
      const dx = f.tx * d.side * Math.cos(a) + f.ux * Math.sin(a), dy = f.ty * d.side * Math.cos(a) + f.uy * Math.sin(a);
      const th = throwFor(g, p, dx, dy, d.u);
      if (at(take, this.releaseAt)) {
        p.windup = 0;
        if (take.track('throw', g.throwBall(p, th.dx, th.dy, th.speed))) take.mark('release');
        return;
      }
      const pv = g.preview(p, th.dx, th.dy, th.speed);
      const mb = meterBandFor(g, p, th);
      take.aim = { throw: th, preview: pv, frac: curveFrac(pv.speed, th.curve), band: mb.band, ref: mb.ref, wait: !!whyNot(g, p) };
      p.windup = th.frac;
      const side = th.dx * f.tx + th.dy * f.ty;
      if (Math.abs(side) > 0.2) p.facing = side > 0 ? 1 : -1;
    },
    // The game's stamps for the game's events (main.js handle()), timed in frames.
    onEvent(take, e) {
      const g = take.game;
      switch (e.type) {
        case 'hit':
          if (e.kid === take.mabel && e.ball.owner === g.player) {
            take.mark('hit');
            // Knocked the way she faces: the ball came from behind her.
            take.fromBehind = e.kid.koDir === e.kid.facing;
          }
          take.shake = e.kid.isPlayer ? 0.5 : 0.25;
          if (e.trick && TRICKS[e.trick]) {
            const tr = TRICKS[e.trick], sub = typeof tr.sub === 'function' ? tr.sub({ laps: e.laps, isPlayer: e.kid.isPlayer }) : tr.sub;
            take.stampAt(e.trick, `big trick ${tr.cls}`, take.f, Math.round(1.9 * FPS), false, sub);
            take.sound('sting', e.trick);
            take.sound('duck', 0.25, 1.3);
          } else take.sound('duck', 0.45, 0.4);
          break;
        case 'roundEnd':
          take.mark('score');
          if (e.reason === 'time') take.stampAt('TIME', 'info', take.f, Math.round(1.4 * FPS));
          else if (!e.reason) {
            take.stampAt(e.won ? 'GOTCHA!' : 'OOF!', 'big', take.f, Math.round(1.6 * FPS));
            take.sound('stamp', false);
          }
          break;
        case 'round':
          take.mark('round');
          take.stampAt(`ROUND ${e.round}`, 'info', take.f, Math.round(0.9 * FPS), false, g.ringCount() ? `RING OF ${g.ringCount()}` : '');
          break;
        case 'state':
          if (e.state === 'play') { take.mark('go'); take.stampAt('GO!', 'info', take.f, Math.round(0.6 * FPS)); }
          break;
      }
    },
    // The game's wide shot of Pebble while anything flies: the whole moon and the throw's
    // orbit, your kid on top (roll follows them), seen straight on like the game camera.
    camera(take, t) {
      const k = keys([[0, { y: 1.6, dist: 63 }], [this.releaseAt, { y: 1.2, dist: 61 }], [5, { y: 1, dist: 60 }], [10, { y: 1.4, dist: 62 }]], t);
      take.shake *= Math.exp(-8 / FPS);
      return shotView({ x: 0, ...k, roll: UP }, take.shake, t);
    },
    marks: { release: 66, hit: 133, go: 259 },
  },
  {
    id: 'S5', title: 'Big Slow', dur: 6, tune: 'bigslow',
    setup(take) {
      const g = stage('bigslow');
      const mabel = g.bots.find((k) => k.persona === 'mabel');
      take.mabel = mabel;
      mabel.facing = -1;
      return g;
    },
    cue(take, t) {
      const g = take.game, m = take.mabel;
      if (t < 1.3) m.windup = ramp(t, 0.15, 1.25);
      if (at(take, 1.3)) take.trace('lob', toss(g, m, { deg: 42, side: -1, v: 0.95 }), 0x7fe0a8);
      autoDuck(g, g.kids.filter((k) => k !== m));
    },
    // Low over the rim with the moon's edge along the bottom of the frame: the lob rises
    // like a rainbow against the aurora and comes down on the right.
    camera(take, t) {
      const k = keys([[0, { x: -14.5, y: -1.5, dist: 42, roll: Math.PI + 0.12, yaw: 0.06 }], [6, { x: -16, y: 1, dist: 38, roll: Math.PI - 0.05, yaw: -0.05 }]], t);
      return shotView({ ...k, pitch: -0.16, fov: 34 });
    },
    marks: { throw: 39 },
  },
  {
    id: 'S6', title: 'Spinner', dur: 4, tune: 'spinner',
    setup(take) {
      const g = stage('spinner');
      g.player.facing = 1;
      return g;
    },
    // The same throw from the same spot, twice: with the spin it orbits, against it it drops.
    cue(take, t) {
      const g = take.game, p = g.player;
      if (t < 0.6) p.windup = ramp(t, 0.1, 0.55);
      if (at(take, 0.6)) take.trace('with', toss(g, p, { deg: 0, side: 1, v: 0.86 }), 0x8fd8ff);
      if (at(take, 1.0)) p.facing = -1;
      if (t > 1.05 && t < 1.6) p.windup = ramp(t, 1.1, 1.55);
      if (at(take, 1.6)) take.trace('against', toss(g, p, { deg: 0, side: -1, v: 0.86 }), 0xffffff);
      autoDuck(g, g.bots);
    },
    camera(take, t) {
      const k = keys([[0, { y: 1, dist: 90, yaw: -0.05 }], [4, { y: 0, dist: 87, yaw: 0.03 }]], t);
      return shotView({ x: 0, ...k, roll: UP, pitch: 0.05 });
    },
    marks: { throw: 18, throw2: 48 },
  },
  {
    id: 'S7', title: 'Double Moon', dur: 6, tune: 'double', bubbles: true,
    setup(take) {
      const g = stage('double');
      take.dex = g.bots.find((k) => k.persona === 'dex');
      take.pip = g.bots.find((k) => k.persona === 'pip');
      // Pip stands where the eight comes back over the left moon at just above head
      // height (at the bottom it skims the snow, and would bowl Pip over). (The duel puts Pip
      // on Dex's moon since #58; the shot is staged.)
      take.pip.bi = 0;
      take.pip.theta = UP + 1.32;
      take.pip.facing = -1;
      g.player.facing = -1;
      return g;
    },
    cue(take, t) {
      const g = take.game, p = g.player;
      if (t < 0.8) p.windup = ramp(t, 0.1, 0.75);
      // Double Moon's own figure-eight (levels.js demo): from the top of the left moon.
      if (at(take, 0.8)) take.trace('eight', toss(g, p, { deg: -8, side: -1, abs: 16 }), 0x5fd6c4);
      autoDuck(g, g.kids, 4.2);     // the eight comes all the way back: the thrower ducks too
      const b = take.ball('eight');
      if (b && take.dex.duck && take.marks.duck === undefined) {
        take.mark('duck');
        take.bubbleAt(take.dex, 'Too slow!', take.f + 12, 40);
      }
    },
    camera(take, t) {
      const k = keys([[0, { y: 1, dist: 64, yaw: -0.08 }], [6, { y: 0, dist: 59.5, yaw: 0.04 }]], t);
      return shotView({ x: 0, ...k, roll: UP, pitch: -0.04 });
    },
    marks: { throw: 24 },
  },
  {
    id: 'S8', title: 'The halo', dur: 8, tune: 'pebble',
    peakAt: 4,           // s: round 3 starts (or the duel ends) on the music hit, and the ring rises
    // A real duel, filmed: Pebble with the game's own rules (nobody immune, the normal ring
    // cap, its own rounds), Mabel against the player played by a bot, seeded. Whatever halo
    // that duel has built by round 3 is the halo on screen. The seed is the one of 0x43a00..
    // 0x43c57 with the fullest halo as round 3 starts (10 balls; won 2:1, the ring ends at 9).
    duelSeed: 0x43bf7,
    /** The duel: a Game and its bots, all drawing on their own seeded random numbers. */
    duel() { return realDuel('pebble', this.duelSeed, { playerBot: true }); },
    setup(take) {
      // The frame round 3 starts on (or the duel ends, 2:0), found on a twin of the duel;
      // then the duel is played up to peakAt s before it.
      const { n } = frameOf(() => this.duel(), (e) => (e.type === 'round' && e.round === 3) || e.type === 'duelEnd');
      take.risen = 0;
      return playFrames(this.duel(), n - 1 - this.peakAt * FPS);
    },
    onEvent(take, e) {
      // Everything still in orbit as round 3 starts rises at once (Game.liftRing).
      if (e.type === 'halo' && !e.mid && take.marks.peak === take.f) take.risen = e.rose;
    },
    cue(take) {
      if (at(take, this.peakAt)) {
        take.mark('peak');
        take.shake = 0.5;
        take.sound('duck', 0.3, 1.2);
        take.sound('sting', 'AROUND THE WORLD');
        take.sound('stamp', true);
      }
    },
    // On the duel, then a pull-back on the hit to the moon wearing its ring.
    camera(take, t) {
      const k = keys([[0, { y: 0.5, dist: 60, roll: UP }], [3.7, { y: 0, dist: 56, roll: UP + 0.08 }], [5.2, { y: 0, dist: 80, roll: UP - 0.1 }], [8, { y: 0, dist: 76, roll: UP - 0.22 }]], t);
      take.shake *= Math.exp(-5 / FPS);
      return shotView({ x: 0, ...k, pitch: 0.06, yaw: lerp(-0.08, 0.1, t / 8) }, take.shake, t);
    },
    marks: { peak: 120 },
  },
  {
    // The end of S8's duel: the game's own results card for it (ui.js, built from the
    // duel's 'duelEnd' as run.js does), over the moon wearing the halo that duel built.
    // Its Ring row is the halo on screen.
    id: 'S12', title: 'Results', dur: 4, tune: 'pebble', card: true,
    after: 1.4,          // s after the duel ends when the take starts...
    cardAt: 0.8,         // ...and the card comes up 2.2 s after it, as main.js opens it with a ring
    duel() { return shotById('S8').duel(); },
    setup(take) {
      const { n, e } = frameOf(() => this.duel(), (ev) => ev.type === 'duelEnd');
      // A fresh run's first moon: a lost moon costs a mitten.
      take.result = moonResult(LEVEL.pebble, e, e.won ? MITTENS : MITTENS - 1);
      take.duelEnd = n;
      take.card = null;
      return playFrames(this.duel(), n + Math.round(this.after * FPS));
    },
    cue(take) {
      if (at(take, this.cardAt)) {
        take.mark('card');
        take.card = { result: take.result, last: false, from: take.f, halo: take.game.haloCount() };
      }
    },
    // On the moon and its whole halo, as close as the halo allows (the card, drawn at the
    // size it has on a phone, covers the middle), turning slowly.
    camera(take, t) {
      const k = keys([[0, { y: 0, dist: 68, roll: UP - 0.06 }], [4, { y: 0, dist: 64, roll: UP - 0.2 }]], t);
      return shotView({ x: 0, ...k, pitch: 0.05, yaw: lerp(0.06, -0.04, t / 4) });
    },
    marks: { card: 24 },
  },
  {
    id: 'S9', title: "Newton's Mountain", dur: 6, tune: 'mountain', bubbles: true,
    setup(take) {
      const g = stage('mountain', { keep: (k, i) => k.isPlayer || i === 1 });
      const pip = g.bots[0];
      pip.persona = 'pip'; pip.name = 'Pip';
      pip.theta = UP + Math.PI; pip.facing = 1;
      const p = g.player;
      p.theta = g.bodies[0].peak.angle;          // on the summit, by the cannon
      p.facing = -1;
      take.pip = pip;
      return g;
    },
    // Fast-forward through the far side so the lap fits; back to 1x for the return.
    scale(t) { return 1 + 1.1 * ramp(t, 1.3, 2.0) * (1 - ramp(t, 4.2, 4.9)); },
    cue(take, t) {
      const g = take.game, p = g.player;
      g.timeScale = g.targetScale = this.scale(t);
      if (t < 0.9) p.windup = ramp(t, 0.15, 0.85);
      if (at(take, 0.9)) take.trace('newton', toss(g, p, { deg: 0, side: -1, v: 0.97 }), 0xffc48f);
      autoDuck(g, [p], 3.0);
      const b = take.ball('newton');
      if (b) {
        const h = headOf(g, take.pip), d = Math.hypot(b.x - h.x, b.y - h.y);
        if (take.marks.pip === undefined && b.x * h.x + b.y * h.y > 0 && d < 7.5 && (take.prevPip ?? Infinity) < d) {
          take.mark('pip');
          take.bubbleAt(take.pip, 'Incoming!!', take.f - 8, 40);
        }
        take.prevPip = d;
        const hp = headOf(g, p), dp = Math.hypot(b.x - hp.x, b.y - hp.y);
        if (take.marks.pip !== undefined && take.marks.summit === undefined && dp < 1.5) take.mark('summit');
      }
    },
    camera(take, t) {
      const k = keys([
        [0, { x: 0, y: 15.5, dist: 24, yaw: -0.25 }], [1.3, { x: 0, y: 12, dist: 34, yaw: -0.15 }],
        [2.2, { x: 0, y: 0.5, dist: 76, yaw: 0 }], [4.3, { x: 0, y: 1, dist: 72, yaw: 0.05 }],
        [5.6, { x: 0, y: 13, dist: 38, yaw: 0.2 }],
      ], t);
      return shotView({ ...k, roll: UP, pitch: 0 });
    },
    marks: { throw: 27 },
  },
  {
    id: 'S10', title: 'End', dur: 5, tune: 'title',
    titleAt: 2.1,
    titleIn: 0.3,        // s: the title's fade in (on the film's clock)
    settle: 6,           // s after S8's duel ends: its halo has long finished rising
    // The film's name, big: models.js's title arc at film size (its cap height ~9.4% of
    // the frame at the end, about 100 px at 1080p), flatter (its centre far below the
    // moon) and over the halo, with a line in the same type under it. Built by boot().
    name: {
      scale: 3.3, base: 110, drop: 87.4, k: 48,
      sub: { text: 'free in your browser', size: 0.36 },
    },
    // The moon wearing the halo S8's duel really built (the one on S12's card; never more
    // than the game's ring cap), quiet again: the bots stop, the kids are back on their
    // spawns, only the halo is left in the sky.
    setup(take) {
      const s8 = shotById('S8');
      const { n } = frameOf(() => s8.duel(), (e) => e.type === 'duelEnd');
      const g = playFrames(s8.duel(), n + Math.round(this.settle * FPS));
      delete g.update;                // the game's own update: no bots
      for (const b of g.balls.slice()) if (!b.halo || b.ghost) g.removeBall(b, 'clear');
      g.resetKids();
      for (const k of g.kids) k.locked = true;
      g.player.facing = -1;
      g.state = 'film';               // not a state the game knows: no timers, no rounds
      g.stateT = Infinity;
      g.timeScale = g.targetScale = 1;
      g.hitStop = 0;
      g.acc = 0;
      g.events.length = 0;
      return g;
    },
    cue(take, t) {
      const g = take.game;
      if (at(take, this.titleAt)) {
        take.mark('title');
        take.nameFrom = take.f;
        g.state = 'title';            // the game's title state: no tags, no chevron
        take.sound('stamp', true);
      }
    },
    // From the kid on top back to the whole moon and halo, there before the title comes
    // up, then held: the name over the halo for the last 2.5 s.
    camera(take, t) {
      const k = keys([[0, { y: 10.5, dist: 26, yaw: 0.25, pitch: 0.05 }], [2.3, { y: 5, dist: 88, yaw: 0, pitch: 0 }], [5, { y: 5, dist: 89 }]], t);
      return shotView({ x: 0, ...k, roll: UP });
    },
    marks: { title: 63 },
  },
];

// Seconds from the start of the film to the start of each shot. Seeds go by the shot's
// number, not its place in the cut, so reordering the cut changes no take.
let t0 = 0;
for (const s of SHOTS) { s.start = t0; s.seed = 0x5eed + (Number(s.id.slice(1)) - 1) * 7919; s.frames = Math.round(s.dur * FPS); t0 += s.dur; }
export const FILM_SECONDS = t0;

export const shotById = (id) => SHOTS.find((s) => s.id.toLowerCase() === String(id).toLowerCase()) || null;

// ------------------------------------------------------------------ a take

/**
 * One take of a shot. step() runs the cues of the next frame, advances the game by exactly
 * 1/FPS and works out the camera; nothing here touches the DOM.
 *   events   [{ f, ...gameEvent }] every game event, with the frame it happened in
 *   cues     [{ t, type, args }] sound effects (the soundtrack, see audioPlan)
 *   marks    { name: frame } when the script's beats happened
 *   traces   [{ name, ball, color, pts }] paths drawn behind balls
 *   stamp, bubble   overlays to show ({ text, from, until, ... }) when the shot uses them
 */
export class Take {
  constructor(id) {
    const shot = shotById(id);
    if (!shot) throw new Error(`no shot ${id} (shots: ${SHOTS.map((s) => s.id).join(', ')})`);
    this.shot = shot;
    this.frames = shot.frames;
    this.rng = rng(shot.seed);
    this.simRng = rng(shot.seed ^ 0x9e3779b9);
    this.f = 0;
    this.events = [];
    this.cues = [];
    this.marks = {};
    this.traces = [];
    this.tracked = {};
    this.smooth = {};
    this.shake = 0;
    this.stamp = null;
    this.stamps = [];
    this.bubble = null;
    this.game = withRandom(this.simRng, () => shot.setup.call(shot, this));
    this.listener = this.game.player;
    this.view = shot.camera.call(shot, this, 0);
  }

  get t() { return this.f / FPS; }
  get done() { return this.f >= this.frames; }

  /** Remembers a ball under a name (the camera and the cues follow it). */
  track(name, ball) { this.tracked[name] = ball; return ball; }
  /** A tracked ball, or null once it has gone. */
  ball(name) { const b = this.tracked[name]; return b && this.game.balls.includes(b) ? b : null; }
  /** Tracks a ball and draws its whole path behind it. */
  trace(name, ball, color) {
    this.track(name, ball);
    if (ball) this.traces.push({ name, ball, color, pts: [ball.x, ball.y], open: true });
    return ball;
  }
  mark(name) { if (this.marks[name] === undefined) this.marks[name] = this.f; }
  sound(type, ...args) { this.cues.push({ t: this.t, type, args }); }
  stampAt(text, kind, from, frames, big = false, sub = '') {
    this.stamp = { text, sub, kind, from, until: from + frames, big, tilt: -6 };
    this.stamps.push(this.stamp);
  }
  bubbleAt(kid, text, from, frames) { this.bubble = { kid, text, from, until: from + frames }; }

  /** Exponential follow of named numbers (the director's eased camera moves). */
  chase(name, target, rate) {
    const s = this.smooth[name];
    if (!s) { this.smooth[name] = { ...target }; return this.smooth[name]; }
    const k = 1 - Math.exp(-rate / FPS);
    for (const n of Object.keys(target)) s[n] += (target[n] - s[n]) * k;
    return s;
  }
  chaseAng(name, target, rate) {
    const s = this.smooth[name];
    if (s === undefined) return (this.smooth[name] = target);
    return (this.smooth[name] = angLerp(s, target, 1 - Math.exp(-rate / FPS)));
  }

  /** Advances one frame. Returns false once the shot is over. */
  step() {
    if (this.done) return false;
    const shot = this.shot, g = this.game, t = this.t;
    withRandom(this.simRng, () => {
      shot.cue?.call(shot, this, t);
      g.update(1 / FPS);
    });
    for (const e of g.events) {
      this.events.push({ f: this.f, ...e });
      this.soundOf(e);
      shot.onEvent?.call(shot, this, e);
    }
    this.fresh = g.events.slice();
    g.events.length = 0;
    for (const e of this.fresh) if (e.type === 'throw') this.mark(this.marks.throw === undefined ? 'throw' : 'throw2');
    for (const tr of this.traces) {
      if (!tr.open) continue;
      if (!g.balls.includes(tr.ball)) { tr.open = false; continue; }
      tr.pts.push(tr.ball.x, tr.ball.y);
    }
    this.whistle();
    this.view = shot.camera.call(shot, this, (this.f + 1) / FPS);
    this.f++;
    return true;
  }

  /** The game's sound for a game event (as main.js plays them), as a cue at this frame. */
  soundOf(e) {
    switch (e.type) {
      case 'throw': this.sound('throw', e.power); break;
      case 'splat': if (!e.ghost) this.sound('splat', Math.min(1, e.size)); break;
      case 'puff': if (e.collide) this.sound('puff'); break;
      case 'hit': this.sound('bonk'); break;
      case 'jump': if (e.kid.isPlayer) this.sound('jump'); break;
      case 'land': if (e.kid.isPlayer) this.sound('land'); break;
    }
  }

  /** The flying-ball whistle at the listener's head (as main.js does it), once a frame. */
  whistle() {
    const g = this.game, p = this.listener;
    if (!p) return;
    const h = g.headPos(p);
    let best = null, bd = Infinity;
    for (const b of g.balls) {
      if ((b.owner === p && !b.cleared) || b.ghost || b.halo) continue;
      const d = Math.hypot(b.x - h.x, b.y - h.y);
      if (d < bd) { bd = d; best = b; }
    }
    const vr = best ? ((best.x - h.x) * best.vx + (best.y - h.y) * best.vy) / Math.max(bd, 0.01) * g.timeScale : 0;
    const last = this.lastWhistle;
    if (!best && last === 99) return;
    this.lastWhistle = best ? bd : 99;
    this.sound('whistle', best ? bd : 99, vr);
  }

  /** Steps to the end (headless). */
  run() { while (this.step()); return this; }
}

// ------------------------------------------------------------------ the soundtrack

const filmTune = (name) => ({ ...TUNES[name], bpm: BPM });

/** Film time of every music step between a and b (s): the tune of the shot playing then. */
export function musicSteps(a, b) {
  const dt = stepTime({ bpm: BPM });
  const out = [];
  for (let i = Math.ceil(a / dt - 1e-9); i * dt < b - 1e-9; i++) {
    const t = i * dt;
    const shot = SHOTS.find((s) => t >= s.start - 1e-9 && t < s.start + s.dur - 1e-9) || SHOTS[t < 0 ? 0 : SHOTS.length - 1];
    out.push({ t, step: i, tune: shot.tune, notes: stepNotes(filmTune(shot.tune), i) });
  }
  return out;
}

/**
 * Everything audio(shot) plays: the music from one bar before the cut (cut off again),
 * and the shot's effects, all relative to its frame 0. Pure: film-check reads it too.
 */
export function audioPlan(id) {
  const take = new Take(id).run();
  const s = take.shot;
  const preroll = s.start > 0 ? 2 : 0;
  const steps = musicSteps(s.start - preroll, s.start + s.dur).map((m) => ({ ...m, t: m.t - s.start }));
  return { seconds: s.dur, preroll, steps, cues: take.cues, musicLevel: MUSIC_LEVEL, take };
}

// ------------------------------------------------------------------ the browser side

// Clean feed, except the game's own HUD in a hud shot (S11) and its results card in a card
// shot (S12). Nothing animates on the browser's clock: what moves is set every frame.
const FILM_CSS = `
body.film #touch, body.film #motion, body.film #mute, body.film #title-ui, body.film #splash,
body.film #hint, body.film #namecard { display: none !important; }
body.film:not(.film-hud) #score, body.film:not(.film-hud) #timer, body.film:not(.film-hud) #meter { display: none !important; }
body.film:not(.film-card) #card { display: none !important; }
body.film #stamp, body.film #bubble, body.film #meter, body.film #card { animation: none !important; }
body.film #score, body.film #timer, body.film #meter, body.film #meter-msg, body.film #card { transition: none !important; }
body.film { cursor: none; }
`;

/** The results card's height as a share of the frame: about what it fills on a phone. */
export const CARD_SHARE = 0.5;
const CARD_H = 480;     // px: style.css's card with a duel's rows, if the page can't measure it

/**
 * Scale for the results card in a film frame. style.css sizes it in CSS px (at most
 * 380 wide), which on a phone (88vw) fills about half the screen but on a 1080p frame
 * is a small box nobody can read once the film plays on a phone. The film draws it at
 * the phone's proportion: CARD_SHARE of the frame height, never wider than the frame.
 */
export function cardFit(el, w = window.innerWidth, h = window.innerHeight) {
  const ch = el.offsetHeight || CARD_H, cw = el.offsetWidth || Math.min(0.88 * w, 380);
  return Math.max(1, Math.min((CARD_SHARE * h) / ch, (0.9 * w) / cw));
}

function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * Starts film mode for shot `id` (main.js calls this for ?film=ID). opts.gl: a stand-in
 * for THREE.WebGLRenderer (tools/film-check.mjs drives frame() and audio() under node).
 */
export async function boot(id, opts = {}) {
  const THREE = await import('../vendor/three/three.module.js');
  const { Renderer } = await import('./render.js');
  const { renderOffline, encodeWav } = await import('./audio.js');
  const { CREW } = await import('./crew.js');

  document.body.classList.add('film');
  const css = document.createElement('style');
  css.textContent = FILM_CSS;
  document.head.appendChild(css);

  const shots = SHOTS.map((s) => ({ id: s.id, title: s.title, seconds: s.dur, frames: s.frames, start: s.start }));
  const audio = async (shotId = id) => {
    const plan = audioPlan(shotId);
    const { channels, sampleRate } = await withRandom(rng(shotById(shotId).seed ^ 0xa0d10), () =>
      renderOffline({ seconds: plan.seconds, preroll: plan.preroll, steps: plan.steps, cues: plan.cues, musicLevel: plan.musicLevel, sampleRate: SR_DEFAULT }));
    const bytes = encodeWav(channels, sampleRate);
    const url = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
    return { wav: toBase64(bytes), url, seconds: plan.seconds, sampleRate, samples: channels[0].length };
  };

  const shot = shotById(id);
  if (!shot) {
    console.error(`[rts] film: no shot "${id}" (shots: ${SHOTS.map((s) => s.id).join(', ')})`);
    window.__film = { ready: false, error: `no shot ${id}`, shots, audio };
    return;
  }
  const take = new Take(shot.id);
  const viewRng = rng(shot.seed ^ 0x51de);
  const canvas = document.getElementById('view');
  const gl = opts.gl || new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
  const renderer = withRandom(viewRng, () => new Renderer(canvas, { gl }));
  window.addEventListener('resize', () => renderer.resize());
  const game = take.game;
  withRandom(viewRng, () => renderer.setLevel(game.level, game));
  renderer.hidePreview();
  // Clean feed: the director's camera, no chevron, no name tags, no edge arrows.
  renderer.updateCamera = () => {
    const v = take.view, c = renderer.camera;
    if (c.fov !== v.fov) { c.fov = v.fov; c.updateProjectionMatrix(); }
    c.position.set(v.pos[0], v.pos[1], v.pos[2]);
    c.up.set(Math.cos(v.roll), Math.sin(v.roll), 0);
    c.lookAt(v.look[0], v.look[1], v.look[2]);
    renderer.roll = v.roll;
    renderer.dist = Math.hypot(v.pos[0] - v.look[0], v.pos[1] - v.look[1], v.pos[2] - v.look[2]);
  };
  // A hud shot keeps the game's chevron, name tags and edge arrows (render.js's own).
  if (!shot.hud) {
    renderer.syncMarker = () => { renderer.marker.visible = false; };
    renderer.syncTags = () => {};
    renderer.syncEdgeMarkers = () => {};
  }
  // The end title (S10): models.js's title arc at film size in place of the game's, faded
  // in on the film's clock from the frame the shot cues it.
  if (shot.name) {
    const { buildTitle } = await import('./models.js');
    renderer.syncTitle = (g) => {
      if (!renderer.titleText) {
        renderer.titleText = buildTitle(g.R, shot.name);
        renderer.scene.add(renderer.titleText);
      }
      // take.f - 1 is the frame on screen: the title is a little up on its own frame.
      const T = renderer.titleText, from = take.nameFrom;
      const a = from === undefined ? 0 : clamp01((take.f - from) / (shot.titleIn * FPS));
      T.children[0].material.opacity = a;
      T.visible = a > 0;
      const b0 = g.bodies[0];
      T.position.set(b0.x, b0.y, 0);
      T.rotation.z = g.up - Math.PI / 2;
    };
  }
  // The game's own UI (ui.js) for the HUD and the results card, fed as main.js feeds it.
  document.body.classList.toggle('film-hud', !!shot.hud);
  document.body.classList.toggle('film-card', !!shot.card);
  let ui = null;
  if (shot.hud || shot.card) {
    const { UI } = await import('./ui.js');
    ui = new UI();
    document.body.classList.remove('touch');      // the desktop layout, whatever films it
    renderer.resize();
    ui.hud(!!shot.hud);
    if (shot.hud) ui.score(game.score);
  }

  const traces = new Traces(THREE, renderer.scene);
  const stampEl = document.getElementById('stamp'), bubbleEl = document.getElementById('bubble');
  const cardEl = document.getElementById('card');
  stampEl.removeAttribute('class');
  bubbleEl.removeAttribute('class');

  const show = (f) => {
    const t = (f + 1) / FPS;
    for (const e of take.fresh || []) {
      switch (e.type) {
        case 'splat': renderer.splat(e, game); break;
        case 'knockDown': renderer.puff(e.x, e.y, 6, 1.2); break;
        case 'puff': renderer.puff(e.x, e.y, e.collide ? 22 : 8, e.collide ? 4 : 1.5); break;
        case 'hit': renderer.puff(e.x, e.y, 34, 5); renderer.flash(e.kid); break;
        case 'roundEnd': if (shot.hud) ui.score(e.score); break;
        case 'round': if (shot.hud) ui.score(game.score); break;
      }
    }
    if (shot.hud) hudFrame();
    traces.sync(take.traces);
    renderer.frame(game, 1 / FPS, t);
    overlays(f);
  };

  // main.js's frame loop, for the HUD: the aiming preview, target ring and meter while
  // the drag is held, then the timer and the ring readout.
  const hudFrame = () => {
    const a = take.aim;
    if (a) {
      const th = a.throw, pv = a.preview;
      renderer.setPreview(pv.points, pv.outcome, { fadeTail: game.state !== 'intro', dir: { x: th.dx, y: th.dy }, power: th.frac });
      renderer.setAimTarget(pv.hit);
      ui.meter(true, a.frac, a.band, pv.outcome, a.wait, a.ref);
      renderer.aimPoints = pv.points;
    } else {
      renderer.hidePreview();
      ui.meter(false);
      renderer.aimPoints = null;
    }
    ui.timer(game.roundT, game.state === 'play' || game.state === 'roundEnd');
    ui.ring(game.ringCount());
    renderer.hintW = ui.hintW;
  };

  let fit = 1;
  const overlays = (f) => {
    const c = shot.card ? take.card : null;
    if (c && f >= c.from) {
      if (!ui.cardOpen) { ui.results(c.result, c.last, LEVELS.length); fit = cardFit(cardEl); }
      // The card's own entrance (style.css: from translate -46% and scale .96), on the film's clock,
      // at the size it has on a phone (cardFit).
      const u = clamp01((f - c.from) / (0.35 * FPS));
      const back = 1 + 1.4 * (u - 1) ** 3 + 0.4 * (u - 1) ** 2;
      cardEl.style.opacity = String(clamp01(u * 1.5));
      cardEl.style.transform = `translate(-50%, ${lerp(-46, -50, back).toFixed(3)}%) rotate(-1.5deg) scale(${(lerp(0.96, 1, back) * fit).toFixed(4)})`;
    }
    const s = shot.stamps ? take.stamp : null;
    if (s && f >= s.from) {
      const key = `${s.text}@${s.from}`;
      if (stampEl.dataset.key !== key) {
        stampEl.dataset.key = key;
        stampEl.dataset.text = s.text;
        stampEl.className = s.kind;
        stampEl.innerHTML = '';
        const main = document.createElement('div');
        main.className = 'stamp-main';
        main.textContent = s.text;
        stampEl.appendChild(main);
        if (s.sub) {
          const sub = document.createElement('div');
          sub.className = 'stamp-sub';
          sub.textContent = s.sub;
          stampEl.appendChild(sub);
        }
      }
      // The game's slam (scale 2.2 -> 1 with a little overshoot), then a fade at the end.
      const u = clamp01((f - s.from) / (0.28 * FPS));
      const back = 1 + 2.2 * (u - 1) ** 3 + 1.2 * (u - 1) ** 2;      // ease-out-back
      const scale = lerp(2.2, 1, back);
      const out = clamp01((f - s.until) / (0.5 * FPS));
      stampEl.style.opacity = String(0.95 * Math.min(1, u * 1.6) * (1 - out));
      stampEl.style.transform = `translate(-50%, -50%) rotate(${s.tilt}deg) scale(${(scale * (1 - 0.08 * out)).toFixed(4)})`;
    } else stampEl.style.opacity = '0';

    const b = shot.bubbles ? take.bubble : null;
    if (b && f >= b.from && f < b.until + 6) {
      if (bubbleEl.dataset.text !== b.text) {
        bubbleEl.dataset.text = b.text;
        bubbleEl.textContent = b.text;
        bubbleEl.style.setProperty('--edge', `#${(CREW[b.kid.persona]?.style.parka ?? 0x2a9df4).toString(16).padStart(6, '0')}`);
      }
      const p = renderer.kidTopScreen(game, b.kid);
      const w = bubbleEl.offsetWidth || 120, vw = window.innerWidth;
      const left = Math.max(8 + w / 2, Math.min(vw - 8 - w / 2, p.x));
      bubbleEl.style.left = `${left}px`;
      bubbleEl.style.top = `${Math.max(24, p.y)}px`;
      bubbleEl.style.setProperty('--tail', `${Math.max(-w / 2 + 14, Math.min(w / 2 - 14, p.x - left))}px`);
      const u = clamp01((f - b.from) / (0.22 * FPS)), out = clamp01((f - b.until) / 6);
      const pop = lerp(0.6, 1, 1 + 2.7 * (u - 1) ** 3 + 1.7 * (u - 1) ** 2);
      bubbleEl.style.opacity = String(Math.min(1, u * 2) * (1 - out));
      bubbleEl.style.transform = `translate(-50%, calc(-100% - 12px)) scale(${pop.toFixed(4)})`;
    } else bubbleEl.style.opacity = '0';
  };

  let shown = -1;
  const frame = (i) => {
    i = Math.floor(Number(i));
    if (!(i >= 0 && i < take.frames)) throw new Error(`frame ${i} is outside ${shot.id} (0..${take.frames - 1})`);
    if (i === shown) { withRandom(viewRng, () => renderer.renderer.render(renderer.scene, renderer.camera)); return i; }
    if (i < shown) throw new Error(`frame ${i} is before frame ${shown}: frames only go forward (reload the page to start the take again)`);
    while (shown < i) {
      take.step();
      shown++;
      withRandom(viewRng, () => show(shown));
    }
    return i;
  };

  window.__film = { ready: true, shot: shot.id, title: shot.title, fps: FPS, frames: take.frames, seconds: shot.dur, shots, frame, audio, take, renderer, ui };
  console.info(`[rts] film ready: ${shot.id} "${shot.title}" ${take.frames} frames at ${FPS} fps`);
}

/** Paths drawn behind traced balls: a thin bright core in a soft glow, growing as they fly. */
class Traces {
  constructor(THREE, scene) {
    this.THREE = THREE;
    this.scene = scene;
    this.list = new Map();
  }

  sync(traces) {
    const THREE = this.THREE;
    for (const tr of traces) {
      let m = this.list.get(tr);
      if (!m) {
        const cap = 1800;
        const make = (width, opacity) => {
          const g = new THREE.BufferGeometry();
          g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cap * 2 * 3), 3));
          const idx = [];
          for (let i = 0; i < cap - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
          g.setIndex(idx);
          g.setDrawRange(0, 0);
          const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
            color: tr.color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
          }));
          mesh.frustumCulled = false;
          mesh.renderOrder = 2;
          mesh.userData.width = width;
          this.scene.add(mesh);
          return mesh;
        };
        m = { core: make(0.07, 0.9), glow: make(0.3, 0.28), n: 0, cap };
        this.list.set(tr, m);
      }
      const n = Math.min(tr.pts.length / 2, m.cap);
      if (n === m.n || n < 2) continue;
      for (const mesh of [m.core, m.glow]) {
        const P = mesh.geometry.attributes.position.array, w = mesh.userData.width;
        for (let i = Math.max(0, m.n - 1); i < n; i++) {
          const i0 = Math.max(0, i - 1) * 2, i1 = Math.min(n - 1, i + 1) * 2;
          let tx = tr.pts[i1] - tr.pts[i0], ty = tr.pts[i1 + 1] - tr.pts[i0 + 1];
          const l = Math.hypot(tx, ty) || 1;
          tx /= l; ty /= l;
          const x = tr.pts[i * 2], y = tr.pts[i * 2 + 1], j = i * 6;
          P[j] = x - ty * w; P[j + 1] = y + tx * w; P[j + 2] = 0.05;
          P[j + 3] = x + ty * w; P[j + 4] = y - tx * w; P[j + 5] = 0.05;
        }
        mesh.geometry.attributes.position.needsUpdate = true;
        mesh.geometry.setDrawRange(0, (n - 1) * 6);
      }
      m.n = n;
    }
  }
}
