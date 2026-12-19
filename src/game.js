// Game state and rules for one moon. No DOM, no three.js: runs under node for headless tests.
// The renderer, audio and UI read state from here and consume `events`.
//
// Flow on a moon:  [title]  or  [intro -> joke ->] card -> (roundStart -> play -> roundEnd)* -> done
// A duel is best of 3 rounds: you against every bot on the moon.
import {
  DT, BALL_R, ESCAPE_R, makeParticle, verlet, touchingBody, angleDelta, surfaceR, isKeplerian,
  classifyKepler, orbitBand, simulate, keplerPeriod, keplerApsides,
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
  throwCd: 0.35,
};

export const ROUND_TIME = 60;
export const WINS_NEEDED = 2;   // best of 3
const MAX_ROUNDS = 5;           // time-outs don't loop forever
const MAX_BALLS = 32;
const SHRINK_AFTER_LAPS = 2;
const SHRINK_RATE = 0.03;       // radius units per second once old
const MIN_BALL_R = 0.1;
const CLEAR_DIST = 2.2;         // a ball can't hit its thrower until it has been this far away
const CARD_TIME = 2.8;
const BANK_MARGIN = 3.5;        // passing this close to another moon counts as a bank

let nextId = 1;

/** Distance without Math.hypot (which boxes its result in hot loops). */
const dist = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return Math.sqrt(dx * dx + dy * dy); };

function makeKid(opts) {
  return {
    id: nextId++,
    name: opts.name,
    isPlayer: !!opts.isPlayer,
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
    ctrl: { move: 0, jump: false, duck: false },
    locked: false,              // scripted: ignore controls
    ghost: false,               // scripted: balls pass through
  };
}

export class Game {
  /**
   * opts.level: index into LEVELS. opts.intro: play the scripted opening (Pebble).
   * opts.title: the title-screen scene. opts.up: the camera's "up" angle (fixed-camera moons).
   */
  constructor(opts = {}) {
    this.levelIndex = opts.level ?? 0;
    this.level = LEVELS[this.levelIndex];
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
    this.stats = { hits: 0, atw: 0, bank: 0, ownReturns: 0, doubleReturns: 0, botReturns: 0, throws: 0 };
    this.roundT = ROUND_TIME;
    this.stateT = 0;
    this.title = !!opts.title;

    this.kids = [];
    let nb = 0;
    for (const s of L.spawns) {
      if (this.title && s.role !== 'player') continue;
      const persona = s.role === 'bot' ? L.crew?.[nb++] ?? null : null;
      const k = makeKid({ name: persona ? CREW[persona].name : s.role, isPlayer: s.role === 'player', body: s.body });
      k.persona = persona;
      k.spawn = s;
      this.kids.push(k);
    }
    this.player = this.kids.find((k) => k.isPlayer);
    this.bots = this.kids.filter((k) => !k.isPlayer);
    this.bot = this.bots[0] || null;
    this.intro = { misses: 0, ball: null, path: [], slowmo: false };

    if (this.title) this.startTitle();
    else if (opts.intro && L.intro) this.startIntro();
    else this.startCard();
  }

  get spinAngle() { return this.bodies[0].rot; }

  get difficulty() { return Math.min(1, this.level.diff + 0.15 * (this.round - 1)); }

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

  /** Applies intro training wheels: keeps a throw in the orbit band. */
  assist(k, dx, dy, speed) {
    if (this.state !== 'intro' || this.intro.misses < 2) return { dx, dy, speed };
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

  /** Trajectory preview for a prospective throw (same integrator as the game). */
  preview(k, dx, dy, speed) {
    const scripted = this.state === 'intro';
    ({ dx, dy, speed } = this.assist(k, dx, dy, speed));
    const rel = this.release(k, scripted);
    const vx = rel.vx + dx * speed, vy = rel.vy + dy * speed;
    const full = this.state === 'intro';
    const sim = simulate(rel.x, rel.y, vx, vy, this.bodies, {
      maxT: full ? 8 : 0.45, every: full ? 6 : 3, center: this.lapCenter,
    });
    const outcome = this.classify(rel.x, rel.y, vx, vy).outcome;
    const band = this.keplerian ? orbitBand(rel.x, rel.y, dx, dy, this.bodies[0], this.level.vMax) : null;
    return { points: sim.points, outcome, band, speed };
  }

  // ---------------------------------------------------------------- flow

  setState(s, t = 0) { this.state = s; this.stateT = t; this.emit('state', { state: s }); }

  /** Puts every kid on its spawn. Bots get a little jitter each round. */
  resetKids(jitter = 0) {
    for (const k of this.kids) {
      k.alt = 0; k.vAlt = 0; k.vTheta = 0; k.duck = false; k.ko = false; k.koT = 0; k.windup = 0;
      k.cooldown = 0; k.locked = false; k.ghost = false; k.ctrl.move = 0; k.ctrl.jump = false;
      const a = typeof k.spawn.a === 'function' ? k.spawn.a(this.up) : k.spawn.a;
      const j = k.isPlayer ? 0 : (Math.random() * 2 - 1) * jitter;
      k.theta = a + j - this.bodyOf(k).rot;
      k.facing = k.isPlayer ? -1 : 1;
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
    this.resetKids();
    for (const k of this.kids) k.locked = true;
    this.timeScale = this.targetScale = 1;
    this.setState('card', CARD_TIME);
    this.emit('card', { level: this.level, index: this.levelIndex });
    const demos = this.level.demo ? [].concat(this.level.demo) : [];
    demos.forEach((d, i) => this.spawnDemo(d, i));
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
  spawnGhost(x, y, vx, vy, life, extra = {}) {
    const p = makeParticle(x, y, vx, vy, this.bodies);
    const { outcome, apo } = this.classify(x, y, vx, vy);
    const ball = {
      id: nextId++, ...p, r: BALL_R, owner: this.player, age: 0, cleared: true, ghost: true, life,
      swept: 0, prevAng: Math.atan2(y - this.lapCenter.y, x - this.lapCenter.x), outcome, apo, ...extra,
    };
    this.balls.push(ball);
    return ball;
  }

  startRound() {
    this.round++;
    this.clearBalls(true);
    this.resetKids(0.25);
    this.roundT = ROUND_TIME;
    this.timeScale = this.targetScale = 1;
    this.setState('roundStart', 1.3);
    this.emit('round', { round: this.round });
  }

  /** won: true if the player won the round, false if lost, null for a time-out. */
  endRound(won, reason) {
    if (this.state !== 'play') return;
    if (won === true) this.score.player++;
    else if (won === false) this.score.bot++;
    this.setState('roundEnd', reason === 'time' ? 2.2 : 2.8);
    if (reason !== 'time') { this.timeScale = 0.25; this.targetScale = 1; }
    this.emit('roundEnd', { won, reason, score: { ...this.score } });
  }

  afterRound() {
    const s = this.score;
    if (s.player >= WINS_NEEDED || s.bot >= WINS_NEEDED || this.round >= MAX_ROUNDS) {
      this.setState('done');
      this.emit('duelEnd', { won: s.player > s.bot, score: { ...s }, stats: { ...this.stats } });
    } else {
      this.startRound();
    }
  }

  // ---------------------------------------------------------------- actions

  canThrow(k) {
    if (k.ko || k.locked || k.cooldown > 0 || k.duck) return false;
    if (this.state === 'intro') return k.isPlayer && !this.intro.ball;
    return this.state === 'play';
  }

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
    const ball = {
      id: nextId++, ...p, r: BALL_R, owner: k, age: 0, cleared: false,
      swept: 0, prevAng: Math.atan2(rel.y - this.lapCenter.y, rel.x - this.lapCenter.x),
      outcome, apo, banked: false,
    };
    this.balls.push(ball);
    const live = this.balls.filter((b) => !b.ghost);
    if (live.length > MAX_BALLS) this.removeBall(live[0], 'cap');
    k.cooldown = KID.throwCd;
    k.throwAnim = 1;
    const f = this.frame(k), side = dx * f.tx + dy * f.ty;
    if (Math.abs(side) > 0.2) k.facing = side > 0 ? 1 : -1;
    if (k.isPlayer && !intro) this.stats.throws++;
    this.emit('throw', { ball, kid: k, speed, power: (speed - this.level.vMin) / (this.level.vMax - this.level.vMin) });
    if (intro) this.onIntroThrow(ball);
    return ball;
  }

  // ---------------------------------------------------------------- intro script

  onIntroThrow(ball) {
    const I = this.intro;
    I.ball = ball;
    I.path = [ball.x, ball.y];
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
    const text = ball.outcome === 'land' ? 'A bit harder, and flatter'
      : ball.outcome === 'escape' ? 'A bit softer' : 'Try again';
    this.emit('hint', { text, showBand: true });
  }

  updateIntro() {
    const I = this.intro;
    // The dummy bot ducks whenever anything comes near.
    const h = this.headPos(this.bot);
    this.bot.duck = this.balls.some((b) => Math.hypot(b.x - h.x, b.y - h.y) < 4);
    const ball = I.ball;
    if (!ball) return;
    if (ball.outcome === 'escape' && ball.age > 1.0) { this.removeBall(ball, 'escape'); return; }
    if (ball.outcome !== 'orbit') return;
    // Long, lazy ellipses get fast-forwarded through the far side so the joke stays quick.
    if (!I.slowmo) {
      const frac = Math.abs(ball.swept) / TAU;
      this.targetScale = I.period > 5.5 && frac > 0.1 && frac < 0.7 ? Math.min(3, I.period / 4.5) : 1;
    }
    if (!I.slowmo && Math.abs(ball.swept) > TAU * 0.86) {
      I.slowmo = true;
      this.targetScale = 0.2;
      this.emit('slowmo', { ball });
    }
  }

  onReturnToSender(ball) {
    const I = this.intro;
    I.ball = null;
    this.bot.duck = false;
    this.timeScale = 0.05;
    this.targetScale = 0.05;
    this.setState('joke', 3.4);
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
    } else {
      const c = k.locked ? { move: 0, jump: false, duck: false } : k.ctrl;
      const grounded = k.alt <= 0;
      k.duck = k.locked ? k.duck : (c.duck && grounded);
      const target = k.duck ? 0 : (c.move * KID.walk) / ground;
      const accel = grounded ? 40 : 10;
      k.vTheta += Math.max(-accel * dt, Math.min(accel * dt, target - k.vTheta));
      if (c.move) k.facing = c.move > 0 ? 1 : -1;
      if (c.jump && grounded && !k.duck) {
        k.vAlt = this.level.jumpV;
        this.emit('jump', { kid: k });
      }
      c.jump = false;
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
      verlet(b, bodies, dt);
      b.age += dt;
      const ang = Math.atan2(b.y - C.y, b.x - C.x);
      b.swept += angleDelta(b.prevAng, ang);
      b.prevAng = ang;
      if (this.intro.ball === b && b.age % (1 / 30) < dt) this.intro.path.push(b.x, b.y);
      if (b.ghost) {
        if (b.age > b.life) { this.emit('puff', { x: b.x, y: b.y, size: 0.6 }); this.removeBall(b, 'ghost'); continue; }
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
    }
    // Ball vs ball (ghosts pass through everything).
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i], c = this.balls[j];
        if (a.ghost || c.ghost || a.age < 0.12 || c.age < 0.12) continue;
        const rr = a.r + c.r;
        const dx = a.x - c.x, dy = a.y - c.y;
        if (dx * dx + dy * dy < rr * rr) {
          this.emit('puff', { x: (a.x + c.x) / 2, y: (a.y + c.y) / 2, size: 1.3, collide: true });
          this.removeBall(c, 'collide');
          this.removeBall(a, 'collide');
          i--;
          break;
        }
      }
    }
  }

  hitKids(b) {
    for (const k of this.kids) {
      if (k.ko || k.ghost) continue;
      if (k === b.owner && !b.cleared) continue;
      for (const c of this.kidCircles(k)) {
        const rr = c.r + b.r;
        if ((b.x - c.x) ** 2 + (b.y - c.y) ** 2 < rr * rr) {
          this.onHit(b, k);
          return true;
        }
      }
    }
    return false;
  }

  onHit(ball, kid) {
    const laps = Math.abs(ball.swept) / TAU;
    const self = ball.owner === kid;
    const fullLaps = Math.floor(laps + 0.15);
    let trick = null;
    if (self) trick = fullLaps >= 2 ? 'DOUBLE RETURN' : 'RETURN TO SENDER';
    else if (ball.banked) trick = 'MOON BANK';
    else if (fullLaps >= 1) trick = 'AROUND THE WORLD';
    const f = this.frame(kid);
    // Knock direction: which side the ball came from.
    kid.koDir = (ball.vx * f.tx + ball.vy * f.ty) > 0 ? 1 : -1;
    kid.ko = true;
    kid.koT = 0;
    kid.vTheta = (kid.koDir * 3) / this.groundR(kid);
    kid.vAlt = Math.max(kid.vAlt, 6);
    this.hitStop = 0.08;          // a beat of stillness sells the impact
    kid.duck = false;
    this.removeBall(ball, 'hit');
    this.emit('hit', { ball, kid, self, laps, trick, x: ball.x, y: ball.y });
    if (this.state === 'intro' && this.intro.ball === ball && self) {
      this.onReturnToSender(ball);
      return;
    }
    if (trick) this.emit('trick', { name: trick, kid, thrower: ball.owner });
    if (this.state !== 'play') return;
    // Run stats (only real rounds count).
    if (ball.owner.isPlayer && !kid.isPlayer) {
      this.stats.hits++;
      if (trick === 'AROUND THE WORLD') this.stats.atw++;
      if (trick === 'MOON BANK') this.stats.bank++;
    }
    if (kid.isPlayer && self) this.stats.ownReturns++;
    if (kid.isPlayer && trick === 'DOUBLE RETURN') this.stats.doubleReturns++;
    if (!kid.isPlayer && self) this.stats.botReturns++;
    if (kid.isPlayer) this.endRound(false, trick);
    else if (this.bots.every((b) => b.ko)) this.endRound(true, trick);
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
      case 'joke':
        if (this.stateT < 2.6) this.targetScale = 1;
        if (this.stateT <= 0) this.startCard();
        break;
      case 'card':
        if (this.stateT <= 0) this.startRound();
        break;
      case 'roundStart':
        if (this.stateT <= 0) this.setState('play');
        break;
      case 'play':
        this.roundT -= realDt * this.timeScale;
        if (this.roundT <= 0) {
          this.roundT = 0;
          this.endRound(null, 'time');
        }
        break;
      case 'roundEnd':
        if (this.stateT <= 0) this.afterRound();
        break;
    }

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
