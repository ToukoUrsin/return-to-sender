// Game state and rules for one moon. No DOM, no three.js: runs under node for headless tests.
// The renderer, audio and UI read state from here and consume `events`.
//
// Flow on a moon:  [title]  or  [intro -> joke ->] card -> (roundStart -> play -> roundEnd)* -> done
// A duel is best of 3 rounds: you against every bot on the moon.
import {
  DT, BALL_R, ESCAPE_R, makeParticle, verlet, touchingBody, angleDelta, surfaceR, isKeplerian,
  classifyKepler, orbitBand, simulate, keplerPeriod, keplerApsides, gravity,
} from './physics.js';
import { LEVELS, HAND } from './levels.js';
import { CREW } from './crew.js';

const TAU = Math.PI * 2;

export const KID = {
  // Hitboxes match the cartoon model in render/models.js (kid ~3.3 units tall).
  bodyY: 0.8, bodyR: 0.7,       // body circle centre height / radius (boots to shoulders)
  headY: HAND, headR: 0.7,      // head circle (release point is the head centre)
  duckY: 0.75, duckR: 0.8,      // single circle while ducking: clears head-height orbits
  walk: 6.5,                    // surface speed (units/s)
  fallMul: 1.7,                 // extra gravity on the way down: snappy, not floaty
  hop: 0.5,                     // a nervous hop (ctrl.hop) takes off at this share of a jump: ~1/4 the height
  throwCd: 0.35,
  // Your own throws (#54): three quick drags used to beat one aimed throw. A longer reload,
  // and at most MAX_IN_AIR of your balls flying at once (the halo doesn't count): the meter
  // shows both (main.js), so one aimed throw is the better play.
  playerCd: 0.8,
};
export const MAX_IN_AIR = 2;
// #64: a knockout within this many s of a bump is the knocking ball's doing (the point's cause).
export const KNOCK_CREDIT = 1.0;
// Two of the player's throws are "the same throw" (#58: one tester won by repeating a drag)
// within this many degrees, this share of speed, and this far round the moon (rad).
export const REPEAT = { deg: 6, speed: 0.06, at: 0.15 };
// The opening (#54): no throw yet, or a miss, and NUDGE_AFTER s with nothing new: the meter
// shows the orbit band again and a hand does the drag (a 'nudge' event), until a throw.
export const NUDGE_AFTER = 4;
// #58: DEMO_AFTER s into the opening with no throw yet, the bot shows it: a flat orbit from
// its head that comes round and bonks it. #74 (playtest 7: ~45 s from Click to start to the
// first round): only if you haven't thrown at all, and after it the duel starts (no "Your
// turn" and one more miss). After a miss your next throw is helped into the orbit band, and
// OPENING_MAX s in with nothing of yours flying the duel starts anyway. intro-check times
// scripted first runs from the start to the first GO (at most FIRST_GO_MAX s).
export const DEMO_AFTER = 5;
export const OPENING_MAX = 12;
export const FIRST_GO_MAX = 20;
const DEMO_WINDUP = 0.9;        // s the bot winds up before its demo throw
const DEMO_REST = 1.2;          // s after the bonk before the duel's banner
const DEMO_MAX = 9;             // s: the demo ends by then whatever happened
const JOKE_TIME = 2.8;         // s: the bonk's slow motion and stamp, after your own return
// #74: the name card after the opening is a short banner (no demo throw: you just saw one).
const CARD_BRIEF = 1.2;

export const ROUND_TIME = 60;
export const WINS_NEEDED = 2;   // best of 3
const MAX_ROUNDS = 5;           // time-outs don't loop forever
const DIFF_RISE = 0.06;         // bots' difficulty added per round (was 0.15: round 3 was a wall)
export const MAX_BALLS = 32;
export const MAX_RING = 12;     // at most this many balls in orbit; the oldest puffs away
// (#79: per game, as Game.ringMax and Game.maxBalls: Snowball Storm, storm.js, raises both.)
export const RING_GRACE = 1.5;  // s after GO in which carried-over balls can't hit anyone
// The halo: balls still in orbit when a round ends rise, during the next round's banner, into
// a lane above every head (around the whole system), and each round's survivors stack a
// little higher. Up there they are harmless until a bump knocks one down. A ball that gets
// round the system once without hitting anyone rises mid-round (LAP_TO_HALO).
const HALO_CLEAR = 3.35 + 1.0;  // lane base above the highest ground: kid height + a margin
const HALO_STEP = 0.35;         // each round's survivors this much higher...
const HALO_TIERS = 3;           // ...for this many steps (later tiers share the top lane)
// The halo is in reach of a jump (#54): a jump (2.1 up) puts the head centre 4.2 over the
// snow, and it meets a halo ball up to 1.0 beyond that (5.2): of the lanes (4.35 to 5.7 over
// the highest ground) the lower ones are in reach near the top of a jump, the top one isn't;
// a hop (a quarter of the height) reaches none. A kid in the air who touches a halo ball knocks it down onto
// themselves: a HALO DROP knockout. The bigger the halo, the likelier a jump meets one
// (tools/ring-check.mjs measures it). Standing, nobody reaches it.
export const HALO_REACH = 2.1 + KID.headY + KID.headR + BALL_R;
const HALO_STAGGER = 0.3;       // alternate balls within a round's lane, so they don't overlap
const HALO_RISE = 1.2;          // s: the climb (inside the 1.3 s round banner)
// A ball in orbit that has gone this many laps round the system without hitting anyone rises
// into the halo mid-round. Past 1 so a ball thrown flat comes back at head height first (its
// thrower's own return is at ~1 lap) and only rises once it has gone by.
const LAP_TO_HALO = 1.15;
// #78 (playtest 8: "6-9 arcs crossing the kids at head height, the screen read as noise"):
// nothing rises into the halo mid-round before this round; round 1's balls in orbit at its
// end rise in round 2's banner (ring-check).
export const HALO_FROM = 2;
// #78: your own ball coming back for you shows DUCK! (with the key / button) this many s
// before it would hit (Game.ownReturn; ui-check: at least CUE_MIN s ahead).
export const CUE_LOOK = 1.6;
export const CUE_MIN = 1.0;
// #96: an own return that scores nothing (Game.freeReturn) knocks you down for this long.
export const GET_UP = 1.4;
const CUE_PASS = 30;           // steps (0.5 s) of its pass flown on, to see a duck clears all of it
const SHRINK_AFTER_LAPS = 4;
const SHRINK_RATE = 0.03;       // radius units per second once old
const MIN_BALL_R = 0.1;
const CLEAR_DIST = 2.2;         // a ball can't hit its thrower until it has been this far away
// The aiming preview (#42): the whole path on the plain moons, the first PART_LAP of a lap
// on the tricky ones (Spinner, Double Moon, the Mountain: still a fight, but you see where
// it's going).
export const FULL_PREVIEW = new Set(['pebble', 'bigslow', 'storm']);
export const PART_LAP = 0.6;
const PREVIEW_MAX_T = 14;       // s: a long ellipse on the full moons stops here
const PREVIEW_DOTS = 380;       // the renderer's dot pool has 400
const CARD_TIME = 2.8;
const DEMO_FADE = 1.0;          // s: a demo ball still up at round start fades out (inside the 1.3 s banner)
const BANK_MARGIN = 3.5;        // passing this close to another moon counts as a bank
// Two touching balls only destroy each other when they meet head-on: relative speed above
// this fraction of their mean speed (for equal speeds, paths more than ~60 deg apart).
// Slower meetings (balls in the same lane) bump and fly on, so a ring can form.
const HEAD_ON = 1.0;
// A live ball touching a halo ball bursts it only above this relative speed (fraction of
// their mean speed): one going round the same way, a little slower or faster, slips past.
// (#74: 0.6 when a knock brought the ball down; a burst ball doesn't rise again, and at 0.6
// Double Moon's halo at round 2's start fell under ring-check's median of 3.)
const KNOCK = 1.0;

let nextId = 1;

/**
 * #100: every snowball, thrown, a ghost or the bot's demo, is built here with every field
 * any code ever sets on a ball, in one order. Balls built from different literals (and halo,
 * carried, lapFrom, knock added later) gave stepBalls and the bots' scanThreats many shapes;
 * TurboFan dropped their code again and again ("wrong map") and the storm's frames
 * allocated ~128 KB (perf-check). p: makeParticle's state; prevAng: its angle round the lap centre.
 */
export function newBall(p, owner, prevAng, outcome, apo, id = nextId++) {
  return {
    id, x: p.x, y: p.y, vx: p.vx, vy: p.vy, ax: p.ax, ay: p.ay, r: BALL_R, owner, age: 0,
    cleared: false, swept: 0, prevAng, outcome, apo,
    banked: false, ring: false, moonSwept: null, moonAng: null, dropped: false,
    halo: null, carried: false, lapFrom: 0, knock: null,
    ghost: false, life: Infinity, delay: 0, title: false, demo: false, demoThrow: false,
  };
}

/** Distance without Math.hypot (which boxes its result in hot loops). */
const dist = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); };
/** (x, y) from a moon's centre within rr of the point h above ground radius base along (c, s). */
const near = (x, y, c, s, base, h, rr) => { const dx = x - c * (base + h), dy = y - s * (base + h); return dx * dx + dy * dy < rr * rr; };

export function makeKid(opts) {
  return {
    id: nextId++,
    name: opts.name,
    isPlayer: !!opts.isPlayer,
    // A person at the keys (#80: P2 in a duel is one too): the player's reload and air cap.
    human: !!opts.isPlayer || !!opts.human,
    tag: opts.tag ?? null,      // #80: a duel's name tag ({ name, trail, glyph }), render.js nameTags
    bi: opts.body ?? 0,         // index of the body (moon) the kid stands on
    theta: 0,                   // angle in that body's own (possibly rotating) frame
    alt: 0, vAlt: 0,            // height above the surface and radial velocity
    vTheta: 0,                  // angular walking velocity
    facing: 1,                  // +1 = towards increasing theta
    duck: false,
    ko: false, koT: 0, koDir: 1,
    cooldown: 0,
    throwAnim: 0,
    windup: 0,
    ctrl: { move: 0, jump: false, hop: false, duck: false },   // hop: with jump, a short low one
    locked: false,              // scripted: ignore controls
    ghost: false,               // scripted: balls pass through
  };
}

export class Game {
  /**
   * opts.level: index into LEVELS. opts.intro: play the scripted opening (Pebble).
   * opts.title: the title-screen scene. opts.up: the camera's "up" angle (fixed-camera moons).
   * opts.noDemo: no demo throw on the name card (a moon tried again after losing it).
   * opts.def: a level object instead of LEVELS[level] (#79: Snowball Storm's night Pebble).
   * opts.versus (#80): two players, no bots: opts.spawns (versus.js versusSpawns) places
   * them, P1 as the player and P2 in the one bot's place (role 'p2', human).
   */
  constructor(opts = {}) {
    this.levelIndex = opts.level ?? 0;
    this.level = opts.def ?? LEVELS[this.levelIndex];
    this.ringMax = MAX_RING;      // #79: the cap on balls in orbit (the halo included), per game
    this.maxBalls = MAX_BALLS;
    this.storm = false;           // #79: Snowball Storm (storm.js) sets it
    const L = this.level;
    this.bodies = L.bodies.map((b, i) => ({ ...b, rot: 0, spin: i === 0 ? L.spin : 0 }));
    this.R = L.R;
    this.lapCenter = L.lapCenter;
    this.keplerian = isKeplerian(this.bodies);
    this.up = opts.up ?? Math.PI / 2;
    this.events = [];
    this.balls = [];
    this.time = 0;              // simulated time
    this.timeScale = 1;
    this.targetScale = 1;
    this.hitStop = 0;
    this.acc = 0;
    this.round = 0;
    this.score = { player: 0, bot: 0 };
    this.stats = { hits: 0, atw: 0, bank: 0, ownReturns: 0, doubleReturns: 0, botReturns: 0, throws: 0, ring: 0, haloDrops: 0, freeReturns: 0 };
    this.freeUsed = false;      // #96: this duel's free own return is spent (freeReturn)
    // What decided each round (#64), so the results card's points add up to the score:
    // points = your rounds, lost = theirs; each by the knockout that ended the round:
    // hits (the other side's ball), own (the loser's side's own ball), halo (a halo drop).
    this.stats.points = { hits: 0, own: 0, halo: 0 };
    this.stats.lost = { hits: 0, own: 0, halo: 0 };
    this.haloTier = 0;
    this.playTier = null;       // this round's lane for balls that rise mid-round (liftSurvivor)
    this.graceT = 0;
    this.roundT = ROUND_TIME;
    this.quietT = 0;            // s of play since anyone last threw (bots break a stall: bots.js)
    this.playerQuietT = 0;      // s of play since the player last threw, or GO (bots' pressure: bots.js)
    this.playerThrows = 0;      // the player's throws since GO (none yet: an idle player, bots.js)
    this.playerRepeats = 0;     // the same throw again, so many times in a row (noteRepeat)
    this.lastPlayerThrow = null;
    this.stateT = 0;
    this.title = !!opts.title;
    this.versus = !!opts.versus;
    this.noDemo = !!opts.noDemo || this.versus;

    this.kids = [];
    let nb = 0;
    for (const s of (this.versus && opts.spawns) || L.spawns) {
      if (this.title && s.role !== 'player') continue;
      const persona = s.role === 'bot' ? L.crew?.[nb++] ?? null : null;
      const k = makeKid({
        name: persona ? CREW[persona].name : s.name || s.role, isPlayer: s.role === 'player', human: s.role === 'p2', body: s.body, tag: s.tag,
      });
      k.persona = persona;
      k.spawn = s;
      this.kids.push(k);
    }
    this.player = this.kids.find((k) => k.isPlayer);
    this.bots = this.kids.filter((k) => !k.isPlayer);
    this.bot = this.bots[0] || null;
    // t: s in the opening; demo: the bot's demo throw under way (#58), demoDone after it.
    this.intro = { misses: 0, ball: null, path: [], slowmo: false, idleT: 0, nudging: false, t: 0, demo: null, demoDone: false };

    if (this.title) this.startTitle();
    else if (opts.intro && L.intro) this.startIntro();
    else this.startCard();
  }

  get spinAngle() { return this.bodies[0].rot; }

  /** Seconds of play so far this round. */
  get roundElapsed() { return ROUND_TIME - this.roundT; }

  /** Bots' difficulty: the moon's, rising gently each round (bots.js adds the comeback). */
  get difficulty() { return Math.min(1, this.level.diff + DIFF_RISE * (this.round - 1)); }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ---------------------------------------------------------------- geometry

  bodyOf(k) { return this.bodies[k.bi]; }

  /** World angle of a kid around its own body. */
  kidAngle(k) { return k.theta + this.bodyOf(k).rot; }

  /** Ground radius under a kid (mountains raise it). */
  groundR(k) { return surfaceR(this.bodyOf(k), this.kidAngle(k)); }

  /** Feet position, world. */
  feetPos(k) {
    const b = this.bodyOf(k), a = this.kidAngle(k), r = this.groundR(k) + k.alt;
    return { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r, a };
  }

  /** A point `h` above the kid's feet along its up direction. */
  kidPoint(k, h) {
    const b = this.bodyOf(k), a = this.kidAngle(k), r = this.groundR(k) + k.alt + h;
    return { x: b.x + Math.cos(a) * r, y: b.y + Math.sin(a) * r };
  }

  /** World-space circles of a kid's hitbox. */
  kidCircles(k) {
    if (k.duck) { const p = this.kidPoint(k, KID.duckY); return [{ ...p, r: KID.duckR }]; }
    return [{ ...this.kidPoint(k, KID.bodyY), r: KID.bodyR }, { ...this.kidPoint(k, KID.headY), r: KID.headR }];
  }

  /** A ball of radius rad at (x, y) touches kid k's hitbox (kidCircles, allocating nothing). */
  touchesKid(k, x, y, rad) {
    const b = this.bodyOf(k), a = this.kidAngle(k), base = this.groundR(k) + k.alt;
    const c = Math.cos(a), s = Math.sin(a);
    if (k.duck) {
      const dx = x - b.x - c * (base + KID.duckY), dy = y - b.y - s * (base + KID.duckY), rr = KID.duckR + rad;
      return dx * dx + dy * dy < rr * rr;
    }
    let dx = x - b.x - c * (base + KID.bodyY), dy = y - b.y - s * (base + KID.bodyY), rr = KID.bodyR + rad;
    if (dx * dx + dy * dy < rr * rr) return true;
    dx = x - b.x - c * (base + KID.headY); dy = y - b.y - s * (base + KID.headY); rr = KID.headR + rad;
    return dx * dx + dy * dy < rr * rr;
  }

  headPos(k) { return this.kidPoint(k, k.duck ? KID.duckY : KID.headY); }

  /** Where kid k's head will be in t seconds if they keep going. `out` is reused if given. */
  predictHead(k, t, lead = 0.7, out = { x: 0, y: 0 }) {
    const b = this.bodyOf(k);
    const a = this.kidAngle(k) + (k.vTheta + b.spin) * t * lead;
    const r = surfaceR(b, a) + KID.headY;
    out.x = b.x + Math.cos(a) * r;
    out.y = b.y + Math.sin(a) * r;
    return out;
  }

  /** Release point and inherited velocity for a throw by kid k. */
  release(k, scripted = false) {
    const b = this.bodyOf(k), a = this.kidAngle(k), c = Math.cos(a), s = Math.sin(a);
    const alt = scripted ? 0 : k.alt;
    const r = this.groundR(k) + alt + KID.headY;
    // Tangent (increasing theta) is (-s, c). Surface spin and walking add tangential speed.
    const vt = scripted ? 0 : (k.vTheta + b.spin) * r;
    const vr = scripted ? 0 : k.vAlt;
    return { x: b.x + c * r, y: b.y + s * r, vx: -s * vt + c * vr, vy: c * vt + s * vr };
  }

  /** Local frame at a kid: radial up and tangent (increasing theta). */
  frame(k) {
    const a = this.kidAngle(k);
    return { ux: Math.cos(a), uy: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) };
  }

  /** Outcome and furthest radius of a throw: analytic on round single moons, simulated otherwise. */
  classify(x, y, vx, vy) {
    if (this.keplerian) {
      return { outcome: classifyKepler(x, y, vx, vy, this.bodies[0]), apo: keplerApsides(x, y, vx, vy, this.bodies[0]).ra };
    }
    const sim = simulate(x, y, vx, vy, this.bodies, { maxT: 6, every: 100000, center: this.lapCenter });
    return { outcome: sim.outcome, apo: sim.maxR };
  }

  /**
   * #78: kid k's own ball coming back for it: the first of its balls in flight (cleared of its
   * head, not the halo) that would meet k standing where it stands (riding the moon's spin)
   * within `look` s, and a duck there would clear. { ball, t } (t: s to the hit) or null.
   * main.js shows the DUCK! cue for it; a prediction only, nothing changes here.
   */
  ownReturn(k, look = CUE_LOOK) {
    if (this.state !== 'play' || k.ko) return null;
    const b = this.bodyOf(k), base = this.groundR(k), spin = b.spin || 0, a0 = this.kidAngle(k);
    const p = (this.cueP ||= { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0 });
    let best = null;
    for (const ball of this.balls) {
      if (ball.owner !== k || ball.ghost || ball.halo || !ball.cleared || ball.delay > 0) continue;
      p.x = ball.x; p.y = ball.y; p.vx = ball.vx; p.vy = ball.vy;
      gravity(this.bodies, p.x, p.y, p);
      const r = ball.r, n = Math.ceil(look / DT);
      let hitAt = 0;
      for (let i = 1; i <= n + CUE_PASS; i++) {
        verlet(p, this.bodies, DT);
        if (touchingBody(this.bodies, p.x, p.y, r * 0.6)) break;
        const a = a0 + spin * i * DT, c = Math.cos(a), s = Math.sin(a), x = p.x - b.x, y = p.y - b.y;
        // A ducked kid meets it anywhere on its pass: a duck doesn't help (a lob coming down).
        if (near(x, y, c, s, base, KID.duckY, KID.duckR + r)) { hitAt = 0; break; }
        if (!hitAt) {
          if (i > n) break;
          if (near(x, y, c, s, base, KID.bodyY, KID.bodyR + r) || near(x, y, c, s, base, KID.headY, KID.headR + r)) hitAt = i;
        } else if (i - hitAt >= CUE_PASS) break;
      }
      // Standing, it meets us; ducked, it goes over: the cue says DUCK.
      if (hitAt && (!best || hitAt * DT < best.t)) best = { ball, t: hitAt * DT };
    }
    return best;
  }

  /**
   * #96: whether kid k's own return (its own ball, nobody else's knock) costs it nothing:
   * 'pebble' on a moon whose own returns are all free (levels.js freeReturns: 'all'), 'first'
   * for a duel's first one on the others, else null. The knockdown and its stamp stay (the
   * joke); the kid gets up after GET_UP s and the round goes on. Against the bots only, not a
   * duel of two players. #102: a storm's is 'first' too (its one Game: the first of the storm).
   */
  freeReturn(k) {
    if (this.state !== 'play' || !k.isPlayer || this.versus) return null;
    const rule = this.level.freeReturns === undefined ? 'first' : this.level.freeReturns;
    if (rule === 'all') return 'pebble';
    return rule === 'first' && !this.freeUsed ? 'first' : null;
  }

  /** Applies intro training wheels after a miss (#74: was two): keeps a throw in the orbit band. */
  assist(k, dx, dy, speed) {
    if (this.state !== 'intro' || this.intro.misses < 1) return { dx, dy, speed };
    const f = this.frame(k);
    let up = dx * f.ux + dy * f.uy, side = dx * f.tx + dy * f.ty;
    const sgn = side >= 0 ? 1 : -1;
    const maxUp = Math.sin((6 * Math.PI) / 180);
    up = Math.max(-maxUp, Math.min(maxUp, up));
    side = sgn * Math.sqrt(1 - up * up);
    dx = f.tx * side + f.ux * up; dy = f.ty * side + f.uy * up;
    const rel = this.release(k, true);
    const band = orbitBand(rel.x, rel.y, dx, dy, this.bodies[0], this.level.vMax);
    if (band) {
      const lo = band[0] + 0.15 * (band[1] - band[0]), hi = band[1] - 0.35 * (band[1] - band[0]);
      speed = Math.max(lo, Math.min(hi, speed));
    }
    return { dx, dy, speed };
  }

  /**
   * How much of a throw the aiming preview shows: 'full' (until it lands, escapes or
   * completes a lap) on the plain moons and in the opening; else the first PART_LAP of a lap.
   */
  previewWindow() {
    return this.state === 'intro' || FULL_PREVIEW.has(this.level.id) ? 1 : PART_LAP;
  }

  /**
   * Trajectory preview for a prospective throw (same integrator as the game). Returns
   * { points: [x0, y0, ...], outcome, band, speed, hit, end }. hit: the first kid the ball
   * would meet inside the window, { kid, self, x, y, t } or null; the points stop there.
   * Kids are taken where they stand, carried round by the moon's spin (no walking, no
   * jumps): what a player can see. A prediction only: no rules change here.
   */
  preview(k, dx, dy, speed) {
    const scripted = this.state === 'intro';
    ({ dx, dy, speed } = this.assist(k, dx, dy, speed));
    const rel = this.release(k, scripted);
    const vx = rel.vx + dx * speed, vy = rel.vy + dy * speed;
    const tr = this.trace(k, rel.x, rel.y, vx, vy, this.previewWindow());
    const outcome = this.classify(rel.x, rel.y, vx, vy).outcome;
    const band = this.keplerian ? orbitBand(rel.x, rel.y, dx, dy, this.bodies[0], this.level.vMax) : null;
    return { points: tr.points, outcome, band, speed, hit: tr.hit, end: tr.end };
  }

  /**
   * Flies a throw by kid k from (x, y) for `frac` of a lap (1: until a lap is done), with
   * every kid as a hitbox. end: 'land' | 'escape' | 'lap' | 'window' | 'hit'.
   */
  trace(k, x, y, vx, vy, frac = 1) {
    const bodies = this.bodies, C = this.lapCenter, L = this.level;
    // Each kid's hit circles in polar form around its body, so the spin can carry them.
    const kids = [];
    for (const o of this.kids) {
      if (o.ko || o.ghost) continue;
      const b = this.bodyOf(o);
      const circles = this.kidCircles(o).map((c) => ({
        a: Math.atan2(c.y - b.y, c.x - b.x), d: Math.hypot(c.x - b.x, c.y - b.y), rr: (c.r + BALL_R) ** 2,
      }));
      kids.push({ kid: o, b, spin: b.spin || 0, circles, self: o === k });
    }
    const own = kids.find((o) => o.self);
    const head = own ? this.headPos(k) : null;
    const hb = own?.b, ha = head ? Math.atan2(head.y - hb.y, head.x - hb.x) : 0, hd = head ? Math.hypot(head.x - hb.x, head.y - hb.y) : 0;
    let cleared = !own;
    const maxT = frac >= 1 ? Math.min(PREVIEW_MAX_T, 3 * L.lap) : frac * L.lap;
    const maxSwept = frac * TAU;
    const p = makeParticle(x, y, vx, vy, bodies);
    const pts = [x, y];
    let prevAng = Math.atan2(y - C.y, x - C.x), swept = 0, t = 0, hit = null, end = 'window';
    const n = Math.ceil(maxT / DT);
    for (let i = 1; i <= n; i++) {
      verlet(p, bodies, DT);
      t += DT;
      const ang = Math.atan2(p.y - C.y, p.x - C.x);
      swept += angleDelta(prevAng, ang);
      prevAng = ang;
      if (i % 3 === 0) pts.push(p.x, p.y);
      if (touchingBody(bodies, p.x, p.y, BALL_R * 0.6)) { end = 'land'; pts.push(p.x, p.y); break; }
      if (dist(p.x, p.y, C.x, C.y) > ESCAPE_R) { end = 'escape'; break; }
      if (!cleared) {
        const a = ha + hb.spin * t;
        if (dist(p.x, p.y, hb.x + Math.cos(a) * hd, hb.y + Math.sin(a) * hd) > CLEAR_DIST) cleared = true;
      }
      for (const o of kids) {
        if (o.self && !cleared) continue;
        for (const c of o.circles) {
          const a = c.a + o.spin * t, cx = o.b.x + Math.cos(a) * c.d, cy = o.b.y + Math.sin(a) * c.d;
          if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < c.rr) { hit = { kid: o.kid, self: o.self, x: p.x, y: p.y, t }; break; }
        }
        if (hit) break;
      }
      if (hit) { end = 'hit'; pts.push(p.x, p.y); break; }
      if (Math.abs(swept) >= maxSwept) { end = frac >= 1 ? 'lap' : 'window'; pts.push(p.x, p.y); break; }
    }
    // At most PREVIEW_DOTS dots, evenly thinned (the renderer's pool), keeping the last.
    let points = pts;
    const m = pts.length / 2;
    if (m > PREVIEW_DOTS) {
      points = [];
      const step = (m - 1) / (PREVIEW_DOTS - 1);
      for (let j = 0; j < PREVIEW_DOTS; j++) { const q = Math.round(j * step); points.push(pts[q * 2], pts[q * 2 + 1]); }
    }
    return { points, hit, end, t };
  }

  // ---------------------------------------------------------------- flow

  setState(s, t = 0) { this.state = s; this.stateT = t; this.emit('state', { state: s }); }

  /** Puts every kid on its spawn. Bots get a little jitter each round. */
  resetKids(jitter = 0) {
    for (const k of this.kids) {
      k.alt = 0; k.vAlt = 0; k.vTheta = 0; k.duck = false; k.ko = false; k.koT = 0; k.getUp = false; k.windup = 0;
      k.cooldown = 0; k.locked = false; k.ghost = false; k.ctrl.move = 0; k.ctrl.jump = false; k.ctrl.hop = false;
      const a = typeof k.spawn.a === 'function' ? k.spawn.a(this.up) : k.spawn.a;
      const j = k.human ? 0 : (Math.random() * 2 - 1) * jitter;
      k.theta = a + j - this.bodyOf(k).rot;
      k.facing = k.spawn.face ?? (k.isPlayer ? -1 : 1);
    }
  }

  clearBalls(keepGhosts = false) {
    for (const b of this.balls.slice()) {
      if (keepGhosts && b.ghost) continue;
      this.balls.splice(this.balls.indexOf(b), 1);
      this.emit('ballGone', { ball: b });
    }
  }

  /** Title screen: just your kid, and one snowball circling the moon forever above them. */
  startTitle() {
    this.resetKids();
    this.player.locked = true;
    this.setState('title');
    const b = this.bodies[0], r = this.R + 4.7, v = Math.sqrt(b.gm / r);
    const a = this.up - 0.9;
    this.spawnGhost(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, Math.sin(a) * v, -Math.cos(a) * v, Infinity, { title: true });
  }

  startIntro() {
    this.resetKids();
    this.bot.ghost = true;        // the intro bot is a dummy: it always ducks
    this.bot.locked = true;       // ...under script control (see updateIntro)
    this.setState('intro');
    this.emit('hint', { text: 'Drag back and let go' });
  }

  /** The moon's name card, with its demo throw. */
  startCard() {
    this.clearBalls();
    this.haloTier = 0;
    this.playTier = null;
    this.resetKids();
    for (const k of this.kids) k.locked = true;
    this.timeScale = this.targetScale = 1;
    const brief = this.intro.t > 0;     // straight after the opening (#74)
    this.setState('card', brief ? CARD_BRIEF : CARD_TIME);
    const demos = this.level.demo && !this.noDemo && !brief ? [].concat(this.level.demo) : [];
    this.emit('card', { level: this.level, index: this.levelIndex, demo: demos.length > 0, time: this.stateT, brief });
    demos.forEach((d, i) => this.spawnDemo(d, i));
  }

  /**
   * Any input on the name card skips it (#54): the round banner comes on the next update.
   * True if it did. The demo ball fades out with the banner as it would have (startRound).
   */
  skipCard() {
    if (this.state !== 'card') return false;
    this.stateT = 0;
    this.emit('cardSkip');
    return true;
  }

  spawnDemo(d, i) {
    const b = this.bodies[d.body];
    const a = d.a + b.rot;
    const r = surfaceR(b, a) + KID.headY;     // from head height (on a summit if there is one)
    const c = Math.cos(a), s = Math.sin(a);
    const v = d.speedAbs ?? d.speed * Math.sqrt(b.gm / r);
    const cd = Math.cos((d.deg * Math.PI) / 180), sd = Math.sin((d.deg * Math.PI) / 180);
    // Tangent (increasing theta) is (-s, c); the surface carries the ball with it.
    const tx = -s * d.side, ty = c * d.side;
    const vs = b.spin * r;
    const vx = (tx * cd + c * sd) * v - s * vs, vy = (ty * cd + s * sd) * v + c * vs;
    this.spawnGhost(b.x + c * r, b.y + s * r, vx, vy, 9, { demo: true, delay: i * 0.25 });
  }

  /** A harmless snowball: no hits, no collisions; it shows a path and fades. */
  /** extra: newBall's title, demo or delay (#100: only fields it declares). */
  spawnGhost(x, y, vx, vy, life, extra = {}) {
    const p = makeParticle(x, y, vx, vy, this.bodies);
    const { outcome, apo } = this.classify(x, y, vx, vy);
    const ball = newBall(p, this.player, Math.atan2(y - this.lapCenter.y, x - this.lapCenter.x), outcome, apo);
    ball.cleared = true; ball.ghost = true; ball.life = life;
    Object.assign(ball, extra);
    this.balls.push(ball);
    return ball;
  }

  /** Balls in orbit right now: the ring (ghosts don't count). */
  ringCount() {
    let n = 0;
    for (const b of this.balls) if (!b.ghost && b.outcome === 'orbit') n++;
    return n;
  }

  /** Puffs away the oldest orbiting balls until at most `max` are left. */
  capRing(max = this.ringMax) {
    let n = this.ringCount();
    for (let i = 0; n > max && i < this.balls.length; i++) {
      const b = this.balls[i];
      if (b.ghost || b.outcome !== 'orbit') continue;
      this.emit('puff', { x: b.x, y: b.y, size: 0.8 });
      this.removeBall(b, 'cap');
      i--; n--;
    }
  }

  /** Halo lane radius for tier `tier` around the lap centre: above every head on every moon. */
  haloLane(tier) {
    const C = this.lapCenter;
    let top = 0;
    for (const b of this.bodies) top = Math.max(top, Math.hypot(b.x - C.x, b.y - C.y) + b.r + (b.peak ? b.peak.h : 0));
    return top + HALO_CLEAR + Math.min(tier, HALO_TIERS) * HALO_STEP;
  }

  /** Balls in the halo right now. */
  haloCount() {
    let n = 0;
    for (const b of this.balls) if (b.halo && !b.ghost) n++;
    return n;
  }

  /**
   * Every ball in orbit that isn't in the halo yet starts rising into this round's lane,
   * one step above the last round's. Emits 'halo' with the count that rose.
   */
  liftRing() {
    const tier = this.haloTier;
    let j = 0;
    for (const b of this.balls) {
      if (b.ghost || b.halo || b.outcome !== 'orbit') continue;
      this.liftBall(b, tier, j++);
    }
    if (j) { this.haloTier++; this.emit('halo', { rose: j, count: this.haloCount() }); }
    return j;
  }

  /**
   * Mid-round: a ball that has flown LAP_TO_HALO laps since its throw (or its last knock)
   * without hitting anyone rises into the halo now, into this round's own lane. The first
   * lap still comes back at head height (the returning-ball joke); after it, the ring grows
   * during play. Emits 'halo' with rose 1 and mid: true.
   */
  liftSurvivor(b) {
    if (this.playTier === null) this.playTier = this.haloTier++;
    let slot = 0;
    for (const o of this.balls) if (o.halo && o.halo.tier === this.playTier) slot++;
    this.liftBall(b, this.playTier, slot);
    this.emit('halo', { rose: 1, count: this.haloCount(), mid: true, ball: b, x: b.x, y: b.y });
  }

  /** Starts ball b rising into lane `tier` (alternate slots staggered). */
  liftBall(b, tier, slot) {
    const C = this.lapCenter, gm = this.bodies.reduce((a, o) => a + o.gm, 0);
    const dx = b.x - C.x, dy = b.y - C.y;
    const dir = dx * b.vy - dy * b.vx >= 0 ? 1 : -1;
    b.halo = { r0: Math.hypot(dx, dy), r: this.haloLane(tier) + (slot % 2) * HALO_STAGGER, a: Math.atan2(dy, dx), t: 0, dir, gm, tier };
    b.carried = true; b.cleared = true;
  }

  /** A halo ball's kinematic step: ease up (or down) into its lane while circling the centre. */
  stepHalo(b, dt) {
    const h = b.halo, C = this.lapCenter;
    h.t += dt;
    const u = Math.min(1, h.t / HALO_RISE), e = u * u * (3 - 2 * u);
    const r = h.r0 + (h.r - h.r0) * e;
    const w = h.dir * Math.sqrt(h.gm / (r * r * r));    // circular angular speed at this radius
    h.a += w * dt;
    const c = Math.cos(h.a), s = Math.sin(h.a);
    b.x = C.x + c * r; b.y = C.y + s * r;
    b.vx = -s * w * r; b.vy = c * w * r;
    b.apo = r;
  }

  /**
   * On a system of moons, the angle a ball has gone round each moon (b.moonSwept), so a ball
   * that circles one moon, not the pair, also counts its laps (lappedAMoon).
   */
  sweepMoons(b) {
    const n = this.bodies.length;
    if (!b.moonSwept) { b.moonSwept = new Array(n).fill(0); b.moonAng = new Array(n); }
    for (let i = 0; i < n; i++) {
      const o = this.bodies[i], a = Math.atan2(b.y - o.y, b.x - o.x);
      if (b.moonAng[i] !== undefined) b.moonSwept[i] += angleDelta(b.moonAng[i], a);
      b.moonAng[i] = a;
    }
  }

  /** Ball b has gone LAP_TO_HALO laps round one of the moons (systems of moons only). */
  lappedAMoon(b) {
    if (!b.moonSwept) return false;
    for (const s of b.moonSwept) if (Math.abs(s) > TAU * LAP_TO_HALO) return true;
    return false;
  }

  /** A bump knocks a ball out of the halo: from here on it flies (and can hit) like any other. */
  knockDown(b) {
    b.halo = null;
    b.moonSwept = null;
    b.lapFrom = b.swept;                      // it must survive a whole lap again to rise again
    gravity(this.bodies, b.x, b.y, b);        // the climb was scripted: verlet needs a fresh one
    const k = this.classify(b.x, b.y, b.vx, b.vy);
    b.outcome = k.outcome; b.apo = k.apo;
    this.emit('knockDown', { ball: b, x: b.x, y: b.y });
  }

  /** A live ball knocked halo ball b (#74): it bursts where it was, it doesn't fall on anyone. */
  burstHalo(b) {
    b.halo = null;
    this.emit('knockDown', { ball: b, x: b.x, y: b.y, burst: true });
    this.removeBall(b, 'knock');
  }

  /** The kid in the air whose hitbox touches halo ball b, or null. */
  haloTouch(b) {
    for (const k of this.kids) {
      if (k.ko || k.ghost || k.alt <= 0) continue;
      if (this.touchesKid(k, b.x, b.y, b.r)) return k;
    }
    return null;
  }

  /** Kid k jumped into halo ball b: it comes down on them (a HALO DROP knockout). */
  haloDrop(b, k) {
    this.knockDown(b);
    b.dropped = true;
    this.onHit(b, k);
  }

  /**
   * Balls still in orbit stay up into the next round of the same duel and rise into the
   * halo; anything else still flying is cleared. Carried balls can't hit anyone until
   * RING_GRACE s after GO.
   */
  startRound() {
    this.round++;
    for (const b of this.balls.slice()) {
      // The card's demo ball fades out during the banner: never on screen at GO (#54).
      if (b.demo) { b.life = Math.min(b.life, b.age + DEMO_FADE); continue; }
      if (b.ghost) continue;
      if (b.outcome !== 'orbit') this.removeBall(b, 'clear');
    }
    this.liftRing();
    this.playTier = null;
    this.graceT = 0;              // starts at GO (see update)
    this.resetKids(0.25);
    this.roundT = ROUND_TIME;
    this.timeScale = this.targetScale = 1;
    this.setState('roundStart', 1.3);
    this.emit('round', { round: this.round });
  }

  /** won: true if the player won the round, false if lost, null for a time-out. */
  endRound(won, reason, cause = null) {
    if (this.state !== 'play') return;
    if (won === true) this.score.player++;
    else if (won === false) this.score.bot++;
    if (won !== null && cause) this.stats[won ? 'points' : 'lost'][cause]++;
    this.setState('roundEnd', reason === 'time' ? 2.2 : 2.8);
    if (reason !== 'time') { this.timeScale = 0.25; this.targetScale = 1; }
    this.emit('roundEnd', { won, reason, cause, score: { ...this.score } });
  }

  afterRound() {
    const s = this.score;
    if (s.player >= WINS_NEEDED || s.bot >= WINS_NEEDED || this.round >= MAX_ROUNDS) {
      this.setState('done');
      this.liftRing();
      this.stats.ring = this.ringCount();
      this.emit('duelEnd', { won: s.player > s.bot, score: { ...s }, stats: { ...this.stats, points: { ...this.stats.points }, lost: { ...this.stats.lost } } });
    } else {
      this.startRound();
    }
  }

  // ---------------------------------------------------------------- actions

  canThrow(k) {
    if (k.ko || k.locked || k.cooldown > 0 || k.duck) return false;
    if (this.state === 'intro') return k.isPlayer && !this.intro.ball;
    if (k.human && this.inAir(k) >= MAX_IN_AIR) return false;
    return this.state === 'play';
  }

  /** Kid k's own balls flying right now (not in the halo, not ghosts). */
  inAir(k) {
    let n = 0;
    for (const b of this.balls) if (b.owner === k && !b.ghost && !b.halo) n++;
    return n;
  }

  /** The reload after kid k's throw (s): a human's is longer (KID.playerCd). */
  throwCd(k) { return k.human && this.state !== 'intro' ? KID.playerCd : KID.throwCd; }

  throwBall(k, dx, dy, speed) {
    if (!this.canThrow(k)) return null;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len; dy /= len;
    const intro = this.state === 'intro';
    ({ dx, dy, speed } = this.assist(k, dx, dy, speed));
    const rel = this.release(k, intro);
    const vx = rel.vx + dx * speed, vy = rel.vy + dy * speed;
    const p = makeParticle(rel.x, rel.y, vx, vy, this.bodies);
    const { outcome, apo } = this.classify(rel.x, rel.y, vx, vy);
    const ball = newBall(p, k, Math.atan2(rel.y - this.lapCenter.y, rel.x - this.lapCenter.x), outcome, apo);
    this.balls.push(ball);
    if (outcome === 'orbit') this.capRing();
    const live = this.balls.filter((b) => !b.ghost);
    if (live.length > this.maxBalls) this.removeBall(live[0], 'cap');
    k.cooldown = this.throwCd(k);
    k.throwAnim = 1;
    this.quietT = 0;
    if (k.isPlayer) { this.playerQuietT = 0; this.playerThrows++; if (!intro) this.noteRepeat(k, dx, dy, speed); }
    const f = this.frame(k), side = dx * f.tx + dy * f.ty;
    if (Math.abs(side) > 0.2) k.facing = side > 0 ? 1 : -1;
    if (k.isPlayer && !intro) this.stats.throws++;
    this.emit('throw', { ball, kid: k, speed, power: (speed - this.level.vMin) / (this.level.vMax - this.level.vMin) });
    if (intro) this.onIntroThrow(ball);
    return ball;
  }

  /**
   * The same throw again (#58): playerRepeats counts the player's throws in a row that match
   * the one before (within REPEAT's angle, speed and spot), across rounds. Bots read it.
   */
  noteRepeat(k, dx, dy, speed) {
    const f = this.frame(k), up = dx * f.ux + dy * f.uy, along = dx * f.tx + dy * f.ty;
    const now = { deg: (Math.atan2(up, Math.abs(along)) * 180) / Math.PI, dir: Math.sign(along), speed, at: k.theta };    // the spot on the moon (it may spin)
    const was = this.lastPlayerThrow;
    const same = was && was.dir === now.dir && Math.abs(was.deg - now.deg) < REPEAT.deg &&
      Math.abs(was.speed - now.speed) < REPEAT.speed * was.speed && Math.abs(angleDelta(was.at, now.at)) < REPEAT.at;
    this.playerRepeats = same ? this.playerRepeats + 1 : 0;
    this.lastPlayerThrow = now;
  }

  // ---------------------------------------------------------------- intro script

  onIntroThrow(ball) {
    const I = this.intro;
    if (I.demo) this.endIntroDemo(true);     // #64: your throw ends the bot's demo
    I.ball = ball;
    I.path = [ball.x, ball.y];
    I.idleT = 0;
    if (I.nudging) { I.nudging = false; this.emit('nudge', { on: false }); }
    this.emit('hint', { text: '' });
    if (ball.outcome === 'orbit') {
      // Commit the joke: freeze the thrower where the ball will come back to.
      const p = this.player;
      p.locked = true; p.vTheta = 0; p.alt = 0; p.vAlt = 0; p.duck = false;
      I.period = keplerPeriod(ball.x, ball.y, ball.vx, ball.vy, this.bodies[0]);
    }
  }

  onIntroMiss(ball) {
    const I = this.intro;
    if (I.ball !== ball) return;
    I.ball = null;
    I.misses++;
    I.idleT = 0;
    // Out of time (#74): the duel starts.
    if (I.t >= OPENING_MAX) { this.endIntro(true); return; }
    const text = ball.outcome === 'land' ? 'A bit harder, and flatter'
      : ball.outcome === 'escape' ? 'A bit softer' : 'Try again';
    this.emit('hint', { text, showBand: true });
  }

  /** The opening is over: on to the duel's (brief) card. skipped: the joke never landed. */
  endIntro(skipped) {
    const I = this.intro;
    if (I.nudging) { I.nudging = false; this.emit('nudge', { on: false }); }
    this.emit('hint', { text: '' });
    this.emit('introDone', { skipped });
    this.startCard();
  }

  /**
   * The bot shows the throw (#58): it winds up and throws a flat orbit from its head at the
   * circular speed, which comes round and bonks it (RETURN TO SENDER, its own). Emits
   * 'introDemo' { on }. #64: you are free all the while (the demo ball passes through you),
   * and a throw of yours ends the demo at once (onIntroThrow); the hint says so.
   */
  startIntroDemo() {
    const I = this.intro, m = this.bot;
    if (I.nudging) { I.nudging = false; this.emit('nudge', { on: false }); }
    I.demo = { t: 0, ball: null, hitT: null };
    m.ghost = false; m.duck = false;
    this.emit('hint', { text: `Watch ${m.name}, or throw to skip`, skip: true });
    this.emit('introDemo', { on: true });
  }

  updateIntroDemo(dt) {
    const I = this.intro, D = I.demo, m = this.bot;
    D.t += dt;
    if (!D.ball && D.hitT === null) {
      m.windup = Math.min(1, D.t / DEMO_WINDUP);
      if (D.t >= DEMO_WINDUP) D.ball = this.demoThrow(m);
      return;
    }
    if (D.ball && D.hitT === null) {
      // The last stretch of its lap in slow motion, like the opening's own joke.
      if (Math.abs(D.ball.swept) > TAU * 0.86) this.targetScale = 0.35;
      if (!this.balls.includes(D.ball)) { D.hitT = 0; this.targetScale = 1; }
    } else if (D.hitT !== null) D.hitT += dt;
    if ((D.hitT !== null && D.hitT >= DEMO_REST) || D.t >= DEMO_MAX) this.endIntroDemo();
  }

  /** The bot's demo ball: flat, at the circular speed from its head, round the way it faces. */
  demoThrow(m) {
    const rel = this.release(m, true), f = this.frame(m), b = this.bodyOf(m);
    const v = Math.sqrt(b.gm / Math.hypot(rel.x - b.x, rel.y - b.y)), side = m.facing || 1;
    const vx = f.tx * side * v, vy = f.ty * side * v;
    const p = makeParticle(rel.x, rel.y, vx, vy, this.bodies);
    const { outcome, apo } = this.classify(rel.x, rel.y, vx, vy);
    const ball = newBall(p, m, Math.atan2(rel.y - this.lapCenter.y, rel.x - this.lapCenter.x), outcome, apo);
    ball.demoThrow = true;
    this.balls.push(ball);
    m.windup = 0; m.throwAnim = 1;
    this.emit('throw', { ball, kid: m, speed: v, power: (v - this.level.vMin) / (this.level.vMax - this.level.vMin) });
    return ball;
  }

  /**
   * The bot gets up where it stood. skipped: your throw ended it (#64), and the opening goes
   * on with your throw; else (#74) the joke has landed (on the bot) and the duel starts.
   */
  endIntroDemo(skipped = false) {
    const I = this.intro, m = this.bot;
    if (I.demo?.ball && this.balls.includes(I.demo.ball)) this.removeBall(I.demo.ball, 'demo');
    I.demo = null; I.demoDone = true; I.idleT = 0;
    this.targetScale = 1;
    m.ko = false; m.koT = 0; m.alt = 0; m.vAlt = 0; m.vTheta = 0; m.windup = 0; m.duck = false;
    m.theta = (typeof m.spawn.a === 'function' ? m.spawn.a(this.up) : m.spawn.a) - this.bodyOf(m).rot; m.facing = 1;
    m.ghost = true; m.locked = true;
    this.emit('introDemo', { on: false, skipped });
    if (!skipped) this.endIntro(false);
  }

  updateIntro() {
    const I = this.intro;
    // The dummy bot ducks whenever anything comes near (not while it shows the throw).
    const h = this.headPos(this.bot);
    if (!I.demo) this.bot.duck = this.balls.some((b) => Math.hypot(b.x - h.x, b.y - h.y) < 4);
    const ball = I.ball;
    if (!ball) return;
    if (ball.outcome === 'escape' && ball.age > 1.0) { this.removeBall(ball, 'escape'); return; }
    if (ball.outcome !== 'orbit') return;
    // Long, lazy ellipses get fast-forwarded through the far side so the joke stays quick.
    if (!I.slowmo) {
      const frac = Math.abs(ball.swept) / TAU;
      this.targetScale = I.period > 5.5 && frac > 0.1 && frac < 0.7 ? Math.min(3, I.period / 4.5) : 1;
    }
    // The last stretch in slow motion, close on the back of your head (#74: shorter, ~1.3 s).
    if (!I.slowmo && Math.abs(ball.swept) > TAU * 0.9) {
      I.slowmo = true;
      this.targetScale = 0.3;
      this.emit('slowmo', { ball });
    }
  }

  onReturnToSender(ball) {
    const I = this.intro;
    I.ball = null;
    this.bot.duck = false;
    this.timeScale = 0.05;
    this.targetScale = 0.05;
    this.setState('joke', JOKE_TIME);
    this.emit('returnToSender', { ball, path: I.path.slice(), intro: true });
  }

  // ---------------------------------------------------------------- simulation

  removeBall(ball, why) {
    const i = this.balls.indexOf(ball);
    if (i < 0) return;
    this.balls.splice(i, 1);
    this.emit('ballGone', { ball, why });
    if (this.state === 'intro' && why !== 'hit') this.onIntroMiss(ball);
  }

  stepKid(k, dt) {
    const b = this.bodyOf(k);
    const ground = this.groundR(k);
    const g = b.gm / ((ground + k.alt) ** 2);
    if (k.ko) {
      k.koT += dt;
      k.vTheta *= Math.exp(-4 * dt);
      // #96: a free own return: back on its feet once it has landed and GET_UP s have passed.
      if (k.getUp && k.koT >= GET_UP && k.alt <= 0 && k.vAlt <= 0) { k.ko = false; k.getUp = false; k.koT = 0; k.vTheta = 0; }
    } else {
      const c = k.locked ? { move: 0, jump: false, duck: false } : k.ctrl;
      const grounded = k.alt <= 0;
      k.duck = k.locked ? k.duck : (c.duck && grounded);
      const target = k.duck ? 0 : (c.move * KID.walk) / ground;
      const accel = grounded ? 40 : 10;
      k.vTheta += Math.max(-accel * dt, Math.min(accel * dt, target - k.vTheta));
      if (c.move) k.facing = c.move > 0 ? 1 : -1;
      if (c.jump && grounded && !k.duck) {
        // As high on every body (level.jumpV is the first moon's; a lighter second moon
        // would send a kid floating halfway to the other one).
        const jumpV = this.level.jumpV * Math.sqrt((b.gm / (b.r * b.r)) / this.level.g);
        k.vAlt = jumpV * (c.hop ? KID.hop : 1);
        this.emit('jump', { kid: k, hop: !!c.hop });
      }
      c.jump = false; c.hop = false;
    }
    const before = this.groundR(k);
    k.theta += k.vTheta * dt;
    // Airborne over a slope: keep the same height above the moon's centre.
    // On the ground the feet stay glued to the slope.
    if (k.alt > 0) k.alt = Math.max(0, k.alt + before - this.groundR(k));
    if (k.alt > 0 || k.vAlt > 0) {
      k.vAlt -= g * (k.vAlt < 0 ? KID.fallMul : 1) * dt;
      k.alt += k.vAlt * dt;
      if (k.alt <= 0) {
        if (k.vAlt < -6) this.emit('land', { kid: k });
        k.alt = 0; k.vAlt = 0;
      }
    }
    k.cooldown = Math.max(0, k.cooldown - dt);
    k.throwAnim = Math.max(0, k.throwAnim - dt * 4);
  }

  stepBalls(dt) {
    const bodies = this.bodies, C = this.lapCenter;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (!b) continue;
      if (b.delay > 0) { b.delay -= dt; continue; }
      if (b.halo) this.stepHalo(b, dt);
      else verlet(b, bodies, dt);
      b.age += dt;
      const ang = Math.atan2(b.y - C.y, b.x - C.x);
      b.swept += angleDelta(b.prevAng, ang);
      b.prevAng = ang;
      if (this.intro.ball === b && b.age % (1 / 30) < dt) this.intro.path.push(b.x, b.y);
      if (b.ghost) {
        if (b.age > b.life) { this.emit('puff', { x: b.x, y: b.y, size: 0.6 }); this.removeBall(b, 'ghost'); continue; }
      } else if (b.halo) {
        // Up in the lane: no shrinking, no ground, and nobody standing reaches it. A kid who
        // jumps into it brings it down on their own head (once it has risen, after the grace).
        if (this.state === 'play' && this.graceT <= 0 && b.halo.t >= HALO_RISE) {
          const k = this.haloTouch(b);
          if (k) this.haloDrop(b, k);
        }
        continue;
      } else {
        const laps = Math.max(Math.abs(b.swept) / TAU, b.age / (this.level.lap * 1.2));
        if (laps > SHRINK_AFTER_LAPS) {
          b.r -= SHRINK_RATE * dt;
          if (b.r < MIN_BALL_R) { this.emit('puff', { x: b.x, y: b.y, size: 0.5 }); this.removeBall(b, 'melt'); continue; }
        }
        if (!b.cleared) {
          const h = this.headPos(b.owner);
          if (dist(b.x, b.y, h.x, h.y) > CLEAR_DIST) b.cleared = true;
        }
        if (bodies.length > 1) this.sweepMoons(b);
        // A pass close by a moon other than the thrower's own is a bank shot.
        if (!b.banked && bodies.length > 1) {
          for (const o of bodies) {
            if (o === this.bodyOf(b.owner)) continue;
            if (dist(b.x, b.y, o.x, o.y) < o.r + BANK_MARGIN) b.banked = true;
          }
        }
      }
      // Ground.
      const body = touchingBody(bodies, b.x, b.y, b.r * 0.6);
      if (body) {
        const d = dist(b.x, b.y, body.x, body.y);
        const nx = (b.x - body.x) / d, ny = (b.y - body.y) / d;
        const sr = surfaceR(body, Math.atan2(ny, nx));
        this.emit('splat', {
          x: body.x + nx * sr, y: body.y + ny * sr, nx, ny, size: b.r / BALL_R, ball: b,
          body: bodies.indexOf(body), ghost: !!b.ghost,
        });
        this.removeBall(b, 'land');
        continue;
      }
      if (dist(b.x, b.y, C.x, C.y) > ESCAPE_R) { this.removeBall(b, 'escape'); continue; }
      if (!b.ghost && this.hitKids(b)) continue;
      if (!b.ghost && this.state === 'play' && b.outcome === 'orbit' &&
          (Math.abs(b.swept - (b.lapFrom || 0)) > TAU * LAP_TO_HALO || this.lappedAMoon(b))) {
        // #78: round 1 reads as a duel: no halo yet. A ball that got round puffs away instead
        // (its return, the joke, came first); the halo starts collecting in round 2. Not in a
        // storm (one long round) nor a duel between two players (#80: its halo from round 1).
        if (this.round < HALO_FROM && !this.storm && !this.versus) { this.emit('puff', { x: b.x, y: b.y, size: 0.8 }); this.removeBall(b, 'lap'); continue; }
        this.liftSurvivor(b);
      }
    }
    // Ball vs ball (ghosts pass through everything).
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i], c = this.balls[j];
        if (a.ghost || c.ghost || a.age < 0.12 || c.age < 0.12) continue;
        const rr = a.r + c.r;
        const dx = a.x - c.x, dy = a.y - c.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= rr * rr) continue;
        if (a.halo && c.halo) continue;          // the lanes circle together
        const rvx = a.vx - c.vx, rvy = a.vy - c.vy;
        const rel = Math.sqrt(rvx * rvx + rvy * rvy);
        const mean = (Math.sqrt(a.vx * a.vx + a.vy * a.vy) + Math.sqrt(c.vx * c.vx + c.vy * c.vy)) / 2;
        if (a.halo || c.halo) {
          // A ball going round the same way slips past; a knock (a lob from below, a ball
          // the other way round) bursts the halo ball, and the knocking ball flies on.
          // #74: it used to fall and hit like any other, so a kid who never left the ground
          // was put out by "the halo"; now only a jump brings the halo down on anyone.
          // Once the duel is over the halo is what the results card counts: it stays up.
          if (rel < KNOCK * mean || this.state === 'done') continue;
          if (a.halo) { this.burstHalo(a); i--; break; }
          this.burstHalo(c); j--;
          continue;
        }
        if (rel > HEAD_ON * mean) {
          this.emit('puff', { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, size: 1.3, collide: true });
          this.removeBall(c, 'collide');
          this.removeBall(a, 'collide');
          i--;
          break;
        }
        this.bump(a, c, dx, dy, d2);
      }
    }
  }

  /**
   * A grazing touch: equal snowballs swap their velocity along the line between them (an
   * elastic bump), are pushed apart, and fly on. Outcomes are re-read from the new paths.
   */
  bump(a, c, dx, dy, d2) {
    const d = Math.sqrt(d2) || 1e-6, nx = dx / d, ny = dy / d;
    const vn = (a.vx - c.vx) * nx + (a.vy - c.vy) * ny;
    if (vn >= 0) return;          // already moving apart
    a.vx -= vn * nx; a.vy -= vn * ny;
    c.vx += vn * nx; c.vy += vn * ny;
    const push = (a.r + c.r - d) / 2 + 1e-3;
    a.x += nx * push; a.y += ny * push;
    c.x -= nx * push; c.y -= ny * push;
    // #64: who knocked whom, for the point's cause if it hits someone soon after (onHit).
    a.knock = { t: this.time, halo: !!(c.halo || c.carried), player: !!c.owner?.isPlayer };
    c.knock = { t: this.time, halo: !!(a.halo || a.carried), player: !!a.owner?.isPlayer };
    for (const b of [a, c]) {
      gravity(this.bodies, b.x, b.y, b);      // verlet needs the acceleration at the new spot
      const k = this.classify(b.x, b.y, b.vx, b.vy);
      b.outcome = k.outcome; b.apo = k.apo;
    }
    this.capRing();               // a bump can put a ball into orbit: the cap holds for it too
    this.emit('bump', { a, c, x: (a.x + c.x) / 2, y: (a.y + c.y) / 2 });
  }

  hitKids(b) {
    if (b.halo || (b.carried && (this.state === 'roundStart' || this.graceT > 0))) return false;
    if (this.state === 'roundEnd' || this.state === 'done') return false;   // decided: no more knockouts
    for (const k of this.kids) {
      if (k.ko || k.ghost) continue;
      if (k === b.owner && !b.cleared) continue;
      if (b.demoThrow && k.isPlayer) continue;   // #64: the opening's demo ball passes through you
      if (this.touchesKid(k, b.x, b.y, b.r)) {
        this.onHit(b, k);
        return true;
      }
    }
    return false;
  }

  onHit(ball, kid) {
    const laps = Math.abs(ball.swept) / TAU;
    const self = ball.owner === kid;
    const fullLaps = Math.floor(laps + 0.15);
    const drop = !!ball.dropped;    // jumped into the halo: nobody's throw, whoever owned it
    let trick = null;
    if (drop) trick = 'HALO DROP';
    else if (self) trick = fullLaps >= 2 ? 'DOUBLE RETURN' : 'RETURN TO SENDER';
    else if (ball.banked) trick = 'MOON BANK';
    else if (fullLaps >= 1) trick = 'AROUND THE WORLD';
    // The point's cause (#64): a halo drop, a ball from the knocked-out kid's own side, or a
    // hit. A ball carried over from an earlier round has been in the halo: its hit is the
    // halo's. A ball another one knocked into the kid within KNOCK_CREDIT s is put down to the
    // knocker: a halo or carried ball (the halo), or that ball's side.
    const kn = ball.knock && this.time - ball.knock.t < KNOCK_CREDIT ? ball.knock : null;
    const side = kn ? kn.player : ball.owner.isPlayer;
    const cause = drop || ball.carried || kn?.halo ? 'halo' : side === kid.isPlayer ? 'own' : 'hits';
    const free = self && !drop && cause === 'own' ? this.freeReturn(kid) : null;
    const f = this.frame(kid);
    // Knock direction: which side the ball came from.
    kid.koDir = (ball.vx * f.tx + ball.vy * f.ty) > 0 ? 1 : -1;
    kid.ko = true;
    kid.koT = 0;
    kid.getUp = !!free;           // #96: a free own return: up again after GET_UP s
    // (#96: a free one knocks you down where you stand: no slide toward a bot to get up beside.)
    kid.vTheta = free ? 0 : (kid.koDir * 3) / this.groundR(kid);
    kid.vAlt = Math.max(kid.vAlt, 6);
    this.hitStop = 0.08;          // a beat of stillness sells the impact
    kid.duck = false;
    this.removeBall(ball, 'hit');
    this.emit('hit', { ball, kid, self, laps, trick, free, x: ball.x, y: ball.y });
    if (this.state === 'intro' && this.intro.ball === ball && self) {
      this.onReturnToSender(ball);
      return;
    }
    if (trick) this.emit('trick', { name: trick, kid, thrower: ball.owner, free });
    if (this.state !== 'play') return;
    // Run stats (only real rounds count; a halo drop is nobody's hit).
    if (drop) this.stats.haloDrops++;
    else {
      if (ball.owner.isPlayer && !kid.isPlayer) {
        this.stats.hits++;
        if (trick === 'AROUND THE WORLD') this.stats.atw++;
        if (trick === 'MOON BANK') this.stats.bank++;
      }
      if (kid.isPlayer && self) this.stats.ownReturns++;
      if (kid.isPlayer && trick === 'DOUBLE RETURN') this.stats.doubleReturns++;
      if (!kid.isPlayer && self) this.stats.botReturns++;
    }
    if (free) { this.stats.freeReturns++; this.freeUsed = true; return; }   // #96: no point
    if (kid.isPlayer) this.endRound(false, trick, cause);
    else if (this.bots.every((b) => b.ko)) this.endRound(true, trick, cause);
  }

  /** Advance by real time `realDt` (seconds). */
  update(realDt) {
    realDt = Math.min(Math.max(0, realDt) || 0, 0.1);
    if (this.hitStop > 0) { this.hitStop -= realDt; return; }
    // Ease time scale (slow motion) in real time.
    const k = 1 - Math.exp(-realDt * (this.targetScale < this.timeScale ? 12 : 2.5));
    this.timeScale += (this.targetScale - this.timeScale) * k;
    this.stateT -= realDt;

    switch (this.state) {
      case 'intro': {
        // Never a still screen: waiting on the player for NUDGE_AFTER s brings the nudge.
        const I = this.intro;
        I.t += realDt;
        if (!I.ball && !this.player.locked) {
          I.idleT += realDt;
          if (!I.nudging && I.idleT >= NUDGE_AFTER) { I.nudging = true; this.emit('nudge', { on: true }); }
        }
        // DEMO_AFTER s and no throw yet: the bot shows it (once; never mid-jump). #74: not
        // after a throw of yours: then your next one is helped into the band instead.
        if (!I.demo && !I.demoDone && !I.ball && !I.misses && I.t >= DEMO_AFTER && this.player.alt <= 0 && !this.player.locked) this.startIntroDemo();
        if (I.demo) this.updateIntroDemo(realDt);
        // #74: OPENING_MAX s in and nothing of yours flying (nor the bot's demo): the duel starts.
        else if (this.state === 'intro' && !I.ball && I.t >= OPENING_MAX && !this.player.locked) this.endIntro(true);
        break;
      }
      case 'joke':
        if (this.stateT < JOKE_TIME - 0.8) this.targetScale = 1;
        if (this.stateT <= 0) this.startCard();
        break;
      case 'card':
        if (this.stateT <= 0) this.startRound();
        break;
      case 'roundStart':
        if (this.stateT <= 0) { this.setState('play'); this.graceT = RING_GRACE; this.quietT = 0; this.playerQuietT = 0; this.playerThrows = 0; }
        break;
      case 'play':
        this.roundT -= realDt * this.timeScale;
        this.quietT += realDt * this.timeScale;
        this.playerQuietT += realDt * this.timeScale;
        if (this.roundT <= 0) {
          this.roundT = 0;
          this.endRound(null, 'time');
        }
        break;
      case 'roundEnd':
        if (this.stateT <= 0) this.afterRound();
        break;
    }

    if (this.graceT > 0) this.graceT -= realDt * this.timeScale;
    this.acc += realDt * this.timeScale;
    let n = 0;
    while (this.acc >= DT && n < 60) {
      this.acc -= DT;
      n++;
      this.time += DT;
      for (const b of this.bodies) b.rot += b.spin * DT;
      for (const kid of this.kids) this.stepKid(kid, DT);
      this.stepBalls(DT);
      if (this.state === 'intro') this.updateIntro();
    }
    if (n === 60) this.acc = 0;
  }
}
