// Film mode for the trailer: ?film=S1 .. ?film=S15 (main.js loads this module only then).
// The cut, in order: S1 S2 S11 S5 S6 S7 S8 S13 S12 S9 S14 S15 S10 (SHOTS below, __film.shots).
//
// Each shot is a scripted take of the real game: a Game on one moon, driven by cues on
// exact frames, seen through its own director camera, with a clean feed (no HUD, no
// touch buttons, no hints, tags or chevron; stamps and speech bubbles only where a shot
// asks for them). Some shots show the game's own UI instead: S11 (hud 'duel') plays a duel
// with the real HUD (score, timer, power meter, aim preview and target ring, name tags,
// chevron), drawn by ui.js and render.js as in the game; S12 (card) shows the real
// results card of S13's duel; #86: S14 (hud 'storm') a real Snowball Storm with its own HUD
// and corner banner, S15 (hud 'versus') a real Duel a friend with both players' previews
// and their P1/P2 tags. A shot may run its clock fast or slow (scale: S2, S13, S9);
// every frame off 1x carries a small label ("4x", "0.3x"). The host steps the clock:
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
import { TUNES, STORM_TUNES, stepNotes, stepTime } from './music.js';
import { surfaceR } from './physics.js';
import { Bot } from './bots.js';
import { throwFor, meterBandFor, curveFrac, whyNot } from './throwcurve.js';
import { moonResult, MITTENS } from './run.js';
import { TRICKS, duelTrickSub, ringOf } from './ui.js';
import { Storm } from './storm.js';
import { versusSpawns, VS_PLAYERS } from './versus.js';

export const FPS = 30;
/** Film tempo: a bar is 2 s, so every cut (all on whole even seconds) is a downbeat. */
export const BPM = 120;
export const MUSIC_LEVEL = 0.42;      // the game's music bus is 0.22: the film's is louder
const UP = Math.PI / 2;
const SR_DEFAULT = 48000;
/**
 * The effort of the bot that plays the player in the filmed duels (S8, S13, S12, S10; P1 in
 * S15, whose P2, in a bot's place, plays as a bot plays that moon: bots.js effort).
 */
const PLAYER_SKILL = 0.4;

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

/** A real duel's tick: its bots think every 1/60 s of duel time, as in the checks (tools/ring-check.mjs). */
const TICK = 1 / 60;

/**
 * A real duel on a moon, seeded: a Game with the game's own rules (nothing staged), its
 * bots, and (playerBot) a bot playing the player too, all drawing on their own seeded
 * random numbers. Bots and game advance together in TICKs, whatever dt the take steps by.
 */
function realDuel(levelId, seed, { playerBot = false } = {}) {
  const r = rng(seed);
  return withRandom(r, () => {
    const g = new Game({ level: LEVEL[levelId], up: UP, noDemo: true });
    const foe = () => g.bots.find((b) => !b.ko);
    const brains = g.bots.map((k, i) => mind(g, k, g.player, i));
    // (#78: at a fixed skill: it used to play the moon's difficulty, and Pebble's is a
    // novice's now, -0.45; 0.4 was Pebble's before.)
    if (playerBot) brains.push(mind(g, g.player, foe, 0, PLAYER_SKILL));
    return playedBy(g, r, brains);
  });
}

/** A bot for kid k (bots.js), with the whole aim search in one frame (so a take is the same every time). */
function mind(g, k, target, i, skill = null) {
  const b = new Bot(g, k, target, i, skill);
  b.slice = Infinity;
  return b;
}

/**
 * Game g played by its bots (`brains`, in the order they think), on r's random numbers:
 * g.update(dt) from now on runs them together. A film clock (filmScale, set by a shot's
 * scale()) is a playback speed: a frame shows dt * filmScale of the game. The bots think on
 * its own 1/60 s ticks whatever the clock, so fast or slow it is the same game (the game's
 * own slow motion stays the game's); at 1x a frame is exactly two ticks. onEvent(e) sees
 * each event as it happens (after a new round's reset), between two ticks.
 */
function playedBy(g, r, brains, onEvent = null) {
  const step = g.update.bind(g);
  g.filmScale = 1;
  let due = 0;              // game time left in the current tick
  g.update = (dt) => withRandom(r, () => {
    let budget = dt * g.filmScale;
    while (budget > 1e-12) {
      if (due <= 1e-12) {
        for (const b of brains) b.update(TICK);
        due = TICK;
      }
      const a = Math.min(budget, due);
      const n0 = g.events.length;
      step(a);
      budget -= a; due -= a;
      for (let j = n0; j < g.events.length; j++) {
        if (g.events[j].type === 'round') for (const b of brains) b.reset();
        onEvent?.(g.events[j]);
      }
    }
  });
  return g;
}

/**
 * #86: a real Snowball Storm (storm.js), seeded: its waves of bots (each with its own bot,
 * joining and leaving as the storm brings them on and takes them off), and the player played
 * by a bot at `skill`, thinking last (as in storm-check). Nothing in it is the film's.
 */
function realStorm(seed, skill) {
  const r = rng(seed);
  return withRandom(r, () => {
    const g = new Storm({ up: UP });
    const brains = g.bots.map((k, i) => mind(g, k, g.player, i));
    brains.push(mind(g, g.player, () => g.bots.find((b) => !b.ko), 0, skill));
    return playedBy(g, r, brains, (e) => {
      if (e.type === 'join') brains.splice(brains.length - 1, 0, mind(g, e.kid, g.player, g.bots.indexOf(e.kid)));
      if (e.type === 'leave') brains.splice(brains.findIndex((b) => b.kid === e.kid), 1);
    });
  });
}

/**
 * #86: a real Duel a friend (versus.js), seeded: P1 and P2 on moon levelId as run.js starts
 * one (their spawns, both human, the duel's rules), each kid played by a bot, as every film
 * shot is played. g.thrown lists every throw as it was made ({ kid, dx, dy, speed, ball }):
 * the film draws each player's aim from it (S15).
 */
function realVersus(levelId, seed, skill) {
  const r = rng(seed), li = LEVEL[levelId];
  return withRandom(r, () => {
    const g = new Game({ level: li, versus: true, spawns: versusSpawns(LEVELS[li]), up: UP });
    const p1 = g.player, p2 = g.bots[0];
    const brains = [mind(g, p2, p1, 0, skill), mind(g, p1, p2, 1, skill)];
    const thrown = [], throwBall = g.throwBall;
    g.thrown = thrown;
    g.throwBall = function (k, dx, dy, speed) {
      // (along, up: the direction in the kid's own frame, as a held aim turns with the kid)
      const f = this.frame(k), along = dx * f.tx + dy * f.ty, up = dx * f.ux + dy * f.uy;
      const ball = throwBall.call(this, k, dx, dy, speed);
      if (ball) thrown.push({ kid: k, dx, dy, speed, ball, along, up });
      return ball;
    };
    return playedBy(g, r, brains);
  });
}

/** The frame (stepping 1/FPS) on which pred(event, game) first happens in a fresh copy of a duel, and that event. */
function frameOf(build, pred, max = FPS * 600) {
  const g = build();
  for (let n = 1; n <= max; n++) {
    g.update(1 / FPS);
    const e = g.events.find((ev) => pred(ev, g));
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
//   listener (kid whose ears the whistle uses), stamp / bubble / banner use, hud (the game's
//   HUD: 'duel' from take.aim and the game, S11; 'storm', S14; 'versus' from take.aims, S15),
//   card (ui.js's results card from take.card; S12),
//   scale(t) (the film clock at t: x real speed, labelled on screen while off 1x) }.
// SHOTS is in the order of the cut; a shot's number is its name, not its place.
// Cues run at the start of a frame, before the game steps.

const at = (take, s) => take.f === Math.round(s * FPS);

/**
 * Runs a take's game at s times real speed: a real duel through its filmScale (bots and
 * all), a staged game (no bots) through the game's own time scale.
 */
function setClock(g, s) {
  if (g.filmScale !== undefined) g.filmScale = s;
  else g.timeScale = g.targetScale = s;
}

/**
 * A lap's film clock (S2, S13): 1x, then shot.fast round the far side from fastFrom to
 * fastEnd, back to 1x; then, in a shot with shot.slow (S13 only, #69), shot.slow from
 * slowFrom through the hit (shot.hitAt) and back to 1x after it. Every frame off 1x
 * carries its label (speedLabel).
 */
function lapClock(shot, fastFrom, fastEnd, slowFrom, t) {
  const H = shot.hitAt, R = shot.fastRamp ?? 0.4;
  const fast = 1 + (shot.fast - 1) * ramp(t, fastFrom, fastFrom + R) * (1 - ramp(t, fastEnd, fastEnd + R));
  if (!shot.slow) return fast;
  const slow = lerp(1, shot.slow, ramp(t, slowFrom, slowFrom + 0.3) * (1 - ramp(t, H + 0.5, H + 1.1)));
  return fast * slow;
}

/**
 * The fastEnd (between lo and hi s) of shot.scaleWith(t, fastEnd) that puts the hit
 * (the first event isHit) on frame hitAt * FPS, found on dry runs: build() a fresh copy
 * of the take's game, play(g, t) its script, step it on that clock. The later the fast
 * part ends the earlier the hit, so a bisection finds it (to well under a frame).
 */
function landOn(shot, build, play, isHit, lo, hi) {
  const want = Math.round(shot.hitAt * FPS);
  const hitFrame = (fastEnd) => {
    const g = build();
    for (let f = 0; f < shot.frames; f++) {
      const t = f / FPS;
      setClock(g, shot.scaleWith(t, fastEnd));
      play?.(g, t);
      g.update(1 / FPS);
      const hit = g.events.some(isHit);
      g.events.length = 0;
      if (hit) return f;
    }
    return Infinity;
  };
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2;
    if (hitFrame(mid) > want) lo = mid; else hi = mid;
  }
  return hi;
}

/**
 * #86: main.js's stamps, banners and stings for a game's events (its handle()), timed in
 * frames, for the shots that show the game's own HUD of Snowball Storm and Duel a friend
 * (S14, S15). Where main.js picks a word at random (SPLAT!, BONK!, GOTCHA!) the film says
 * GOTCHA!, so a take stays the same.
 */
function hudEvent(take, e) {
  const g = take.game;
  switch (e.type) {
    case 'hit': {
      take.shake = e.kid.isPlayer ? 0.5 : 0.25;
      const tr = e.trick && TRICKS[e.trick];
      if (tr) {
        const info = { laps: e.laps, isPlayer: e.kid.isPlayer, name: e.kid.name };
        const sub = g.versus ? duelTrickSub(e.trick, { ...info, kid: e.kid.name, thrower: e.ball.owner.name }) : typeof tr.sub === 'function' ? tr.sub(info) : tr.sub;
        take.stampAt(tr.text || e.trick, `big trick ${tr.cls}`, take.f, Math.round(1.9 * FPS), false, sub);
        take.sound('sting', e.trick);
        take.sound('duck', 0.25, 1.3);
      } else take.sound('duck', 0.45, 0.4);
      break;
    }
    case 'roundEnd':
      if (e.reason === 'time') take.stampAt('TIME', 'info', take.f, Math.round(1.4 * FPS));
      else if (!e.reason) {
        // A duel's round names who took it (score.player is P1's).
        take.stampAt(e.won ? 'GOTCHA!' : 'OOF!', 'big', take.f, Math.round(1.6 * FPS), false, g.versus ? `${VS_PLAYERS[e.won ? 0 : 1].name} TAKES THE ROUND` : '');
        take.sound('stamp', false);
      }
      break;
    case 'round':
      // The corner banner: a storm's waves and its halo, a duel's rounds and its ring.
      if (g.storm) take.bannerAt(`WAVE ${g.wave}`, g.haloCount() ? `HALO OF ${g.haloCount()}` : '', take.f, Math.round(1.3 * FPS));
      else take.bannerAt(`ROUND ${e.round}`, g.ringCount() ? `RING OF ${g.ringCount()}` : '', take.f, Math.round(1.3 * FPS));
      break;
    case 'stormKo':
      // What the knock-out was worth, and the combo it is on.
      take.bannerAt(`+${e.gain}`, e.combo > 1 ? `COMBO ×${e.combo}` : '', take.f, Math.round(1.1 * FPS));
      break;
    case 'state':
      if (e.state === 'play') take.bannerAt('GO!', '', take.f, Math.round(0.7 * FPS));
      break;
  }
}

export const SHOTS = [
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
    // The joke, end to end, in one wide take (#69): the whole moon in the picture on every
    // frame; the kid on top throws fast and flat, the ball laps the moon (the far side sped
    // up, labelled), the kid looks round for it, it comes back over the horizon behind them
    // at real speed, bonk, pratfall, a small RETURN TO SENDER on the moon's face. No slow
    // motion and no close-up: those are S13's, the film's peak.
    id: 'S2', title: 'Return to Sender', dur: 10, tune: 'pebble', stamps: true,
    throwAt: 1.5,        // s: the throw (after a wind-up)
    hitAt: 6,            // s: the ball meets the back of the head (10 s into the film: a downbeat)
    v: 1.15,             // x the circular speed at the hand: a fast flat throw, a 7 s lap
    fast: 4,             // the lap's fast-forward (no slow: S13 is the film's only slow motion)
    lookAt: [2.6, 3.9],  // s: the kid turns round to look for it, and back
    lap: { y: -5.6, dist: 70 },          // the camera through the lap: the whole orbit (down to y -23.6)...
    home: { y: 1.5, dist: 46 },          // ...then in on the moon for the return: still the whole moon
    homeAt: [3.6, 5.4],                  // s: the push in, as the ball comes back up the near side
    stampY: 64,          // % from the top: the stamp on the moon's face, clear of the kid on top
    setup(take) {
      const build = () => {
        const g = stage('pebble', { keep: (k) => k.isPlayer });
        g.player.facing = -1;
        return g;
      };
      // How long the lap runs at 4x so that the hit lands on hitAt, found on dry runs of
      // the same take (the kid stands still, so the hit frame only falls as it grows).
      this.fastEnd = landOn(this, build, (g, t) => this.play(g, t), (ev) => ev.type === 'hit', this.throwAt + 1, this.hitAt - 1);
      return build();
    },
    /** The film's clock: 1x for the throw, 4x round the far side, 1x for the return and the bonk. */
    scaleWith(t, fastEnd) { return lapClock(this, this.throwAt + 0.5, fastEnd, 0, t); },
    scale(t) { return this.scaleWith(t, this.fastEnd); },
    /** The kid's part (the same on the dry runs): wind-up, throw, a look round. */
    play(g, t, take = null) {
      const p = g.player, T = this.throwAt;
      if (t < T) p.windup = 0.15 * ramp(t, 0.2, 0.6) + 0.85 * ramp(t, 0.7, T - 0.1);
      if (Math.round(t * FPS) === Math.round(T * FPS)) {
        const b = toss(g, p, { deg: 0, side: -1, v: this.v });
        if (take) take.trace('ball', b, 0x8fd8ff);
      }
      if (Math.round(t * FPS) === Math.round(this.lookAt[0] * FPS)) p.facing = 1;    // looks back the way it went...
      if (Math.round(t * FPS) === Math.round(this.lookAt[1] * FPS)) p.facing = -1;   // ...and away again: back to it
    },
    cue(take, t) {
      this.play(take.game, t, take);
      if (take.marks.hit !== undefined && take.f === take.marks.hit + Math.round(0.35 * FPS)) take.sound('stamp', true);
    },
    onEvent(take, e) {
      if (e.type !== 'hit') return;
      take.mark('hit');
      take.shake = 0.25;
      take.sound('sting', 'RETURN TO SENDER');
      take.sound('duck', 0.2, 2.6);
      // The small stamp (style.css #stamp.small), low on the moon's face: S13's is the big one.
      take.stampAt('RETURN TO SENDER', 'small', take.f + Math.round(0.35 * FPS), 99);
      take.stamp.y = this.stampY;
    },
    // One wide shot (#69): the whole moon and the ball's whole orbit, the kid on top, the
    // lap's trail drawn round it; as the ball comes back up the near side, a push in that
    // never loses the moon's rim (or the ball), and a little drift across all through.
    camera(take, t) {
      const a = this.lap, b = this.home, u = ramp(t, this.homeAt[0], this.homeAt[1]);
      take.shake *= Math.exp(-6 / FPS);
      return shotView({ x: 0, y: lerp(a.y, b.y, u), dist: lerp(a.dist, b.dist, u), roll: UP, yaw: lerp(0.05, -0.03, smooth(t / this.dur)) }, take.shake, t);
    },
    marks: { throw: 45, hit: 180 },
  },
  {
    // A real duel, as a player sees it: round 1 on Pebble against Mabel's own bot (seeded),
    // the game's rules, and the game's HUD (boot() draws it with ui.js and render.js, as
    // main.js does: score, timer, power meter, aim preview and target ring, name tags,
    // chevron, stamps). Only the player's drag is scripted: back and round to an orbit
    // that skims the moon at head height and meets Mabel from behind half way round.
    // 1:0, the round ends, GO for round 2.
    id: 'S11', title: 'A real duel', dur: 10, tune: 'pebble', hud: 'duel', stamps: true,
    // #78: seed 62 (was 3): on Pebble's gentle opening, seed 3's Mabel never threw in the
    // take; 62's lobs once (wide, as she must for 15 s) and her walk keeps the marks.
    duelSeed: 62,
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
    // that duel has built by round 3 is the halo on screen. The seed is the one of 0..0x1fff
    // (#78's rules: round 1 builds no halo, Pebble is gentle) whose duel the player wins with
    // the fullest halo as round 3 starts (7 balls; won 2:1, the ring ends at 7): S10 ends on it.
    // (Before #78: 0x359, 8 balls.)
    duelSeed: 0xcf5,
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
    // The film's peak, bigger than S2's opening joke and a different picture (#66): a real
    // seeded duel on Pebble (the game's rules, Mabel's bot, the player played by a bot,
    // nothing scripted) in which the player's flat throw goes all the way round the moon and
    // takes Mabel from behind: AROUND THE WORLD. The camera rides with the ball round the
    // moon (S2 watches the whole moon from far off); the film only runs its clock: the
    // throw at 1x, the far side at 4x, then 0.3x (the film's only slow motion, #69: S2
    // stays at 1x and up) as the ball comes over the horizon behind Mabel; the hit on the music hit (52 s
    // in), a burst of snow, and wide on the lap drawn round the moon in Mabel's green.
    // The seed is the first of 0..0x3fff (with the bots of #72) whose duel has the player's
    // flat throw hit Mabel from behind after most of a lap (0.88 to 1.2 laps: 0x83's went
    // 1.51, too long for the shot's clock), in round 1, and passes film-check. (In 0..0x95f,
    // the range before #72, only 0x93's does it, and its lap leaves the frame at the end.)
    // #78: re-found on #78's rules (was 0xec0), of 0..0x1fff: the first ones end with no ring
    // for S12's card, or 0x649's lap is too short for its 4x label; S12 shows this duel's card.
    id: 'S13', title: 'Around the World', dur: 6, tune: 'pebble', stamps: true,
    duelSeed: 0x18c6,
    throwAt: 0.5,        // s: the player's throw
    hitAt: 4,            // s: the ball meets Mabel (52 s into the film: a downbeat)
    fast: 4,
    fastRamp: 0.2,       // s into and out of 4x (#78: at 0.4 most sped-up frames read less than 4x)
    slow: 0.3,
    duel() { return realDuel('pebble', this.duelSeed, { playerBot: true }); },
    isHit: (e) => e.type === 'hit' && e.kid.persona === 'mabel' && e.ball.owner.isPlayer && e.trick === 'AROUND THE WORLD',
    setup(take) {
      // On a twin of the duel: the frame of the hit, and of the throw that makes it.
      const g0 = this.duel(), thrown = new Map();
      let throwN = -1;
      for (let n = 1; throwN < 0 && n < FPS * 120; n++) {
        g0.update(1 / FPS);
        for (const e of g0.events) {
          if (e.type === 'throw' && e.kid.isPlayer) thrown.set(e.ball, n);
          if (this.isHit(e)) throwN = thrown.get(e.ball);
        }
        g0.events.length = 0;
      }
      if (throwN < 0) throw new Error('film: S13 duel never got there');
      const start = throwN - 1 - Math.round(this.throwAt * FPS);
      const build = () => playFrames(this.duel(), start);
      this.fastEnd = landOn(this, build, null, this.isHit, this.throwAt + 0.9, this.hitAt - 1.8);
      const g = build();
      take.duelFrom = start;          // frames of the duel (at 1x) before the take
      take.mabel = g.bots.find((k) => k.persona === 'mabel');
      take.listener = take.mabel;
      return g;
    },
    scaleWith(t, fastEnd) { return lapClock(this, this.throwAt + 0.5, fastEnd, this.hitAt - 1.4, t); },
    scale(t) { return this.scaleWith(t, this.fastEnd); },
    // The game's stamps and sounds for the game's events, as in S11 (main.js): AROUND THE
    // WORLD on the hit (a trick ends the round without GOTCHA).
    ring: 0x3fbf7f,      // the lap's trail: Mabel's green (crew.js parka), not S2's blue
    burst: { n: 110, speed: 8 },     // the snow off Mabel on the hit, on top of the game's own puff
    rideFrom: 1.1,       // s: the camera is riding with the ball from here...
    rideTo: 2.6,         // ...to the slow motion (hitAt - 1.4), the ball held in the middle of the frame
    onEvent(take, e) {
      if (e.type === 'throw' && e.kid.isPlayer && !take.tracked.throw) take.trace('throw', e.ball, this.ring);
      shotById('S11').onEvent.call(this, take, e);
    },
    // A tracking shot, not S2's picture: both kids for the throw, then the camera flies with
    // the ball, a little behind and above it, the ball in the middle of the frame and the
    // moon turning under it (roll follows the ball round), sped up through the far side.
    // In the slow motion it eases over to Mabel as the ball comes over the horizon at her
    // back; after the hit it settles wide on the whole moon, the lap drawn round it in green.
    camera(take, t) {
      const g = take.game, m = take.mabel, p = g.player, hm = headOf(g, m), hp = headOf(g, p), b = take.ball('throw');
      const H = this.hitAt, hit = take.marks.hit, ma = Math.atan2(hm.y, hm.x);
      const mid = { x: (hm.x + hp.x) / 2, y: (hm.y + hp.y) / 2 };
      const both = { x: mid.x, y: mid.y, dist: Math.hypot(hm.x - hp.x, hm.y - hp.y) * 1.6 + 16, yaw: 0, pitch: -0.04, roll: Math.atan2(mid.y, mid.x) };
      if (b && hit === undefined) {
        const a = Math.atan2(b.y, b.x), r = Math.hypot(b.x, b.y);
        const dir = b.x * b.vy - b.y * b.vx >= 0 ? 1 : -1;      // yaw puts the camera behind the ball
        const w = ramp(t, this.rideTo, H - 0.5);                 // over to Mabel in the slow motion
        take.ride = {
          x: lerp(b.x, hm.x, 0.4 * w), y: lerp(b.y, hm.y, 0.4 * w),
          dist: lerp(14 + 1.6 * (r - 10), 11, w), yaw: 0.35 * dir, pitch: lerp(0.28, 0.12, w),
          roll: angLerp(a, ma, 0.5 * w),
        };
      }
      const ride = take.ride ?? both;
      const wide = { x: 0, y: 0, dist: 66, yaw: 0.05, pitch: 0.04, roll: ma };
      const u1 = ramp(t, this.throwAt + 0.1, this.rideFrom - 0.05);
      const u2 = hit === undefined ? 0 : ramp(take.f, hit + 8, hit + 45);
      const n = (k) => lerp(lerp(both[k], ride[k], u1), wide[k], u2);
      const roll = angLerp(angLerp(both.roll, ride.roll, u1), wide.roll, u2);
      take.shake *= Math.exp(-6 / FPS);
      return shotView({ x: n('x'), y: n('y'), dist: n('dist'), roll, yaw: n('yaw'), pitch: n('pitch') }, take.shake, t);
    },
    marks: { hit: 120 },
  },
  {
    // The end of S13's duel (#78: it cuts in after S13, and S8's card said "Around the World
    // 0" there): the game's own results card for it (ui.js, built from the duel's 'duelEnd'
    // as run.js does), over the moon wearing the halo that duel built. Its Around the World
    // row counts S13's hit; its Ring row is the halo on screen.
    id: 'S12', title: 'Results', dur: 4, tune: 'pebble', card: true,
    after: 1.4,          // s after the duel ends when the take starts...
    cardAt: 0.8,         // ...and the card comes up 2.2 s after it, as main.js opens it with a ring
    duel() { return shotById('S13').duel(); },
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
    id: 'S9', title: "Newton's Mountain", dur: 4, tune: 'mountain', bubbles: true,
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
    // Fast-forward (4x, labelled) through the far side so the lap fits; back to 1x for the return.
    scale(t) { return 1 + 3 * ramp(t, 0.8, 1.2) * (1 - ramp(t, 2.3, 2.8)); },
    cue(take, t) {
      const g = take.game, p = g.player;
      if (t < 0.6) p.windup = ramp(t, 0.1, 0.55);
      if (at(take, 0.6)) take.trace('newton', toss(g, p, { deg: 0, side: -1, v: 0.97 }), 0xffc48f);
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
        [0, { x: 0, y: 15.5, dist: 24, yaw: -0.25 }], [0.8, { x: 0, y: 12, dist: 34, yaw: -0.15 }],
        [1.4, { x: 0, y: 0.5, dist: 76, yaw: 0 }], [2.4, { x: 0, y: 1, dist: 72, yaw: 0.05 }],
        [3.6, { x: 0, y: 13, dist: 38, yaw: 0.2 }],
      ], t);
      return shotView({ ...k, roll: UP, pitch: 0 });
    },
    marks: { throw: 18 },
  },
  {
    // Snowball Storm (#79, #86), the endless mode: a real seeded storm (storm.js: Pebble at
    // night, waves of bots, a halo that is never cleared and holds up to 40), the player played
    // by a bot at full effort, nothing scripted. Late in the storm, whatever halo it has really
    // built by then circles the moon; 4 s in (a downbeat), a bot goes down with the combo lit,
    // and the game's storm HUD (points, combo, mittens, the halo count) and banner say so.
    // The seed is the first of 0..649 (scanned at skill 1) whose storm knocks a bot out with
    // the combo at x2 or more under a halo of 24 or more (seed 428: x2 under 25, 131 s in).
    id: 'S14', title: 'Snowball Storm', dur: 6, tune: 'storm', hud: 'storm', stamps: true, banners: true,
    duelSeed: 428,
    skill: 1,            // the player's bot (storm-check's strong player is 0.6: its halos stay near 20)
    haloMin: 24,
    hitAt: 4,            // s: the knock-out
    duel() { return realStorm(this.duelSeed, this.skill); },
    isKo(e, g) { return e.type === 'stormKo' && e.combo > 1 && g.haloCount() >= this.haloMin; },
    setup(take) {
      const { n } = frameOf(() => this.duel(), (e, g) => this.isKo(e, g));
      take.duelFrom = n - 1 - Math.round(this.hitAt * FPS);
      return playFrames(this.duel(), take.duelFrom);
    },
    onEvent(take, e) {
      if (e.type === 'stormKo' && this.isKo(e, take.game) && take.marks.hit === undefined) {
        take.mark('hit');
        take.ko = e;
        take.haloAtKo = take.game.haloCount();
      }
      hudEvent(take, e);
    },
    // The whole moon and its whole halo, the HUD above; a slow push in and a turn.
    camera(take, t) {
      const k = keys([[0, { y: 0, dist: 92, roll: UP + 0.12 }], [6, { y: 0, dist: 86, roll: UP - 0.04 }]], t);
      take.shake *= Math.exp(-6 / FPS);
      return shotView({ x: 0, ...k, pitch: 0.04, yaw: lerp(0.05, -0.03, t / 6) }, take.shake, t);
    },
    marks: { hit: 120 },
  },
  {
    // Duel a friend (#80, #86): two players on one keyboard, as the game shows it: a real seeded
    // duel on Spinner (versus.js's spawns, both kids human, the duel's rules), each kid played
    // by a bot (as every film shot is played). A player holds an aim before letting go, so each
    // kid's coming throw (the very throw it makes, from a twin of the duel) shows as that
    // player's preview in their colour for aimLead s before it goes; P1's target ring too, the
    // P1 and P2 tags, the score. 2 s in (a downbeat) one knocks the other out.
    // The seed: the first of 0..399 with a hit (not one's own ball) in which both players' aims
    // show whole (aimLead, the kid standing) and, for 10 frames or more, both at once. (Not
    // Pebble: its bots throw only misses for 15 s, a rule for bots on the teaching moon, and a
    // duel there has two people.)
    id: 'S15', title: 'Duel a friend', dur: 4, tune: 'spinner', hud: 'versus', stamps: true, banners: true,
    duelSeed: 206,
    skill: PLAYER_SKILL,
    hitAt: 2,            // s: the hit
    aimLead: 0.7,        // s: a player's aim shows this long before the throw
    duel() { return realVersus('spinner', this.duelSeed, this.skill); },
    isHit: (e) => e.type === 'hit' && e.ball.owner !== e.kid,
    setup(take) {
      // On a twin of the duel: the frame of the hit, and every throw up to the cut (frame n of
      // the duel is the take's frame n - 1 - start).
      const g0 = this.duel(), throws = [];
      let hitN = -1, seen = 0;
      for (let n = 1; n < FPS * 120 && (hitN < 0 || n <= hitN + this.frames); n++) {
        g0.update(1 / FPS);
        for (; seen < g0.thrown.length; seen++) throws.push({ ...g0.thrown[seen], n });
        if (hitN < 0 && g0.events.some(this.isHit)) hitN = n;
        g0.events.length = 0;
      }
      if (hitN < 0) throw new Error('film: S15 duel never got there');
      const start = hitN - 1 - Math.round(this.hitAt * FPS);
      take.duelFrom = start;
      take.throws = throws.map((th) => ({ i: g0.kids.indexOf(th.kid), dx: th.dx, dy: th.dy, along: th.along, up: th.up, speed: th.speed, f: th.n - 1 - start }));
      take.aims = [];
      return playFrames(this.duel(), start);
    },
    // Each player's aim: the throw it lets go of next, if that is under aimLead s away, held
    // in the kid's own frame (it turns with the kid, as a held aim does: versus.js Pad), and
    // only while the kid stands (a player aiming doesn't walk: Pad.step).
    cue(take) {
      const g = take.game, lead = Math.round(this.aimLead * FPS);
      take.aims = [];
      if (g.state !== 'play') return;
      for (const th of take.throws) {
        const k = g.kids[th.i];
        if (take.f < th.f - lead || take.f >= th.f || k.ko || take.aims.some((a) => a.slot === th.i)) continue;
        if (k.alt > 0 || Math.abs(k.vTheta) >= 0.05) continue;
        const f = g.frame(k), dx = th.along * f.tx + th.up * f.ux, dy = th.along * f.ty + th.up * f.uy;
        const pv = g.preview(k, dx, dy, th.speed);
        const L = g.level, power = Math.min(1, Math.max(0, (th.speed - L.vMin) / (L.vMax - L.vMin)));
        take.aims.push({ slot: th.i, kid: k, throw: th, dx, dy, preview: pv, power });
      }
    },
    onEvent(take, e) {
      if (this.isHit(e) && take.marks.hit === undefined) {
        take.mark('hit');
        take.hit = e;
      }
      hudEvent(take, e);
    },
    // As the game's fixed camera on Spinner: the whole moon, both kids and both previews' orbits, drifting.
    camera(take, t) {
      const k = keys([[0, { y: 0.5, dist: 88, yaw: -0.04 }], [4, { y: 0, dist: 84, yaw: 0.03 }]], t);
      take.shake *= Math.exp(-6 / FPS);
      return shotView({ x: 0, ...k, roll: UP }, take.shake, t);
    },
    marks: { hit: 60 },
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
    // The moon wearing the halo S8's duel really built (never more than the game's ring
    // cap), quiet again: the bots stop, the kids are back on their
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

/**
 * The label for a film clock running at `s` times real speed: "4x" sped up, "0.35x" in
 * slow motion, null at (about) 1x. Any shot with scale() shows it while its clock is off 1x.
 */
export function speedLabel(s) {
  if (Math.abs(s - 1) < 0.05) return null;
  return `${Number(s.toFixed(s >= 1.95 ? 0 : s >= 1 ? 1 : 2))}x`;
}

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
    this.speed = 1;          // the film clock of the frame last stepped (shot.scale)
    this.label = null;       // ...and its label on screen (speedLabel)
    this.stamp = null;
    this.stamps = [];
    this.bubble = null;
    this.banner = null;
    this.banners = [];
    this.game = withRandom(this.simRng, () => shot.setup.call(shot, this));
    this.listener ||= this.game.player;     // (a shot's setup may put the ears elsewhere)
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
  /** #86: the game's corner banner (ui.js banner(): "+2 COMBO ×2", "WAVE 9"), shown from..until. */
  bannerAt(text, sub, from, frames) {
    this.banner = { text, sub, from, until: from + frames };
    this.banners.push(this.banner);
  }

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
    // A shot that runs the clock fast or slow (scale) says so on screen (speedLabel).
    this.speed = shot.scale ? shot.scale.call(shot, t) : 1;
    if (shot.scale) setClock(g, this.speed);
    this.label = speedLabel(this.speed);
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

/**
 * A shot's tune at the film's tempo. 'storm' (S14) is the storm's last stage (music.js
 * STORM_TUNES), the one the game plays under a halo the size of S14's (film-check).
 */
export const STORM_FILM_TUNE = STORM_TUNES.at(-1);
const filmTune = (name) => ({ ...(name === 'storm' ? STORM_FILM_TUNE : TUNES[name]), bpm: BPM });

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

// Clean feed, except the game's own HUD in a hud shot (S11, S14, S15), its corner banner
// in a banners shot (S14, S15) and its results card in a card shot (S12). Nothing animates
// on the browser's clock: what moves is set every frame.
const FILM_CSS = `
body.film #touch, body.film #motion, body.film #mute, body.film #title-ui, body.film #splash,
body.film #hint, body.film #ring-hint, body.film #pause, body.film #namecard { display: none !important; }
body.film:not(.film-hud) #score, body.film:not(.film-hud) #timer, body.film:not(.film-hud) #meter { display: none !important; }
body.film:not(.film-card) #card { display: none !important; }
body.film:not(.film-banners) #banner { display: none !important; }
body.film #stamp, body.film #bubble, body.film #meter, body.film #card { animation: none !important; }
body.film #score, body.film #timer, body.film #meter, body.film #meter-msg, body.film #card, body.film #banner { transition: none !important; }
body.film { cursor: none; }
#film-speed { position: fixed; top: 4vh; right: 3.5vw; z-index: 30; pointer-events: none; opacity: 0;
  font: 900 3.4vh/1 "Arial Black", system-ui, sans-serif; letter-spacing: .04em; color: #fff;
  text-shadow: 0 .25vh .8vh rgba(0, 10, 40, .7); }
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
  document.body.classList.toggle('film-banners', !!shot.banners);
  let ui = null;
  if (shot.hud || shot.card) {
    const { UI } = await import('./ui.js');
    ui = new UI();
    document.body.classList.remove('touch');      // the desktop layout, whatever films it
    renderer.resize();
    ui.hud(!!shot.hud);
    if (shot.hud === 'storm') showStorm();
    else if (shot.hud) ui.score(game.score);
  }

  const traces = new Traces(THREE, renderer.scene);
  const stampEl = document.getElementById('stamp'), bubbleEl = document.getElementById('bubble');
  const cardEl = document.getElementById('card'), bannerEl = document.getElementById('banner');
  stampEl.removeAttribute('class');
  bubbleEl.removeAttribute('class');
  // The film clock's label ("4x", "0.3x"), top right, on every frame the clock is off 1x.
  const speedEl = document.createElement('div');
  speedEl.id = 'film-speed';
  document.body.appendChild(speedEl);

  const show = (f) => {
    const t = (f + 1) / FPS;
    for (const e of take.fresh || []) {
      switch (e.type) {
        case 'splat': renderer.splat(e, game); break;
        case 'knockDown': renderer.puff(e.x, e.y, 6, 1.2); break;
        case 'puff': renderer.puff(e.x, e.y, e.collide ? 22 : 8, e.collide ? 4 : 1.5); break;
        case 'hit':
          renderer.puff(e.x, e.y, 34, 5);
          if (shot.burst) renderer.puff(e.x, e.y, shot.burst.n, shot.burst.speed);
          renderer.flash(e.kid);
          break;
        case 'roundEnd': if (shot.hud && !game.storm) ui.score(e.score); break;
        case 'round': if (shot.hud && !game.storm) ui.score(game.score); break;
      }
    }
    if (shot.hud === 'storm') showStorm();
    else if (shot.hud === 'versus') versusFrame();
    else if (shot.hud) hudFrame();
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
    ui.ring(ringOf(game));          // #90: as main.js shows it (none in the opening or round 1)
    renderer.hintW = ui.hintW;
  };

  // #86: main.js's storm HUD (its showScore and frameRest): the score row with points, combo
  // and mittens, and the halo count where a duel's timer is. The player is a bot: no aim.
  function showStorm() {
    ui.storm({ points: game.points, combo: game.combo, mittens: game.mittens, halo: game.haloCount() });
    renderer.hintW = ui.hintW;
  }

  // #86: main.js's duelControls for the HUD: each player's aim as its own preview in the
  // player's colour (slot 0 P1, 1 P2), the target ring round whoever P1's would meet, no
  // meter (one meter can't be both players'); then the timer and the ring readout.
  const versusFrame = () => {
    let target = null, pts = null;
    for (let i = 0; i < 2; i++) {
      const a = take.aims.find((x) => x.slot === i);
      if (!a) { renderer.hidePreview(i); continue; }
      const pv = a.preview;
      renderer.setPreview(pv.points, pv.outcome, { dir: { x: a.dx, y: a.dy }, power: a.power, slot: i, edge: VS_PLAYERS[i].parka });
      if (i === 0) target = pv.hit;
      pts = pts ? pts.concat(pv.points) : pv.points;
    }
    renderer.setAimTarget(target);
    renderer.aimPoints = pts;
    ui.meter(false);
    ui.timer(game.roundT, game.state === 'play' || game.state === 'roundEnd');
    ui.ring(ringOf(game));          // #90: as main.js shows it (none in the opening or round 1)
    renderer.hintW = ui.hintW;
  };

  let fit = 1;
  const overlays = (f) => {
    speedEl.textContent = take.label ?? '';
    speedEl.style.opacity = take.label ? '0.9' : '0';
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
      if (s.y !== undefined) stampEl.style.setProperty('--stamp-y', `${s.y}%`);
      else stampEl.style.removeProperty('--stamp-y');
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

    // #86: the game's corner banner (ui.js banner(), its own element and look), on the take's frames.
    const bn = shot.banners ? take.banner : null;
    const bannerOn = !!bn && f >= bn.from && f < bn.until;
    if (bannerOn && bannerEl.dataset.key !== `${bn.text}@${bn.from}`) {
      bannerEl.dataset.key = `${bn.text}@${bn.from}`;
      bannerEl.querySelector('.b-main').textContent = bn.text;
      bannerEl.querySelector('.b-sub').textContent = bn.sub;
    }
    bannerEl.classList.toggle('show', bannerOn);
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

  window.__film = { ready: true, shot: shot.id, title: shot.title, fps: FPS, frames: take.frames, seconds: shot.dur, shots, frame, audio, take, renderer, ui, speedEl };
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
