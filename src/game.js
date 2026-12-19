// Game state and rules. No DOM, no three.js: runs under node for headless tests.
// The renderer, audio and UI read state from here and consume `events`.
import {
  DT, BALL_R, ESCAPE_R, makeParticle, verlet, touchingBody, angleDelta,
  classifyKepler, orbitBand, simulate, keplerPeriod, keplerApsides,
} from './physics.js';
import { LEVELS, HAND } from './levels.js';

const TAU = Math.PI * 2;

export const KID = {
  // Hitboxes match the cartoon model in render/models.js (kid ~3 units tall on an R=10 moon).
  bodyY: 0.8, bodyR: 0.7,       // body circle centre height / radius (boots to shoulders)
  headY: HAND, headR: 0.7,      // head circle (release point is the head centre)
  duckY: 0.75, duckR: 0.8,      // single circle while ducking: clears head-height orbits
  walk: 6.5,                    // surface speed (units/s)
  jumpV: 13.5,                  // radial jump impulse (apex ~2.1 units, ~0.55 s airtime)
  fallMul: 1.7,                 // extra gravity on the way down: snappy, not floaty
  throwCd: 0.35,
};

export const ROUND_TIME = 60;
const MAX_BALLS = 32;
const SHRINK_AFTER_LAPS = 2;
const SHRINK_RATE = 0.03;       // radius units per second once old
const MIN_BALL_R = 0.1;
const CLEAR_DIST = 2.2;         // a ball can't hit its thrower until it has been this far away

let nextId = 1;

function makeKid(opts) {
  return {
    id: nextId++,
    name: opts.name,
    isPlayer: !!opts.isPlayer,
    color: opts.color,
    theta: opts.theta,          // angle in the moon's rotating frame
    alt: 0, vAlt: 0,            // height above surface and radial velocity
    vTheta: 0,                  // angular walking velocity
    facing: opts.facing ?? 1,   // +1 = towards increasing theta
    duck: false,
    ko: false, koT: 0, koDir: 1,
    cooldown: 0,
    throwAnim: 0,
    ctrl: { move: 0, jump: false, duck: false },
    locked: false,              // scripted: ignore controls
    ghost: false,               // scripted: balls pass through
  };
}

export class Game {
  constructor(opts = {}) {
    this.level = LEVELS[opts.level ?? 0];
    this.bodies = this.level.bodies;
    this.R = this.level.R;
    this.events = [];
    this.balls = [];
    this.time = 0;              // simulated time
    this.spinAngle = 0;
    this.timeScale = 1;
    this.targetScale = 1;
    this.hitStop = 0;
    this.acc = 0;
    this.round = 0;
    this.score = { player: 0, bot: 0 };
    this.roundT = ROUND_TIME;
    this.stateT = 0;
    this.player = makeKid({ name: 'you', isPlayer: true, color: 0xe5383b, theta: Math.PI / 2, facing: -1 });
    this.bot = makeKid({ name: 'bot', color: 0x2a9df4, theta: -Math.PI / 2, facing: 1 });
    this.kids = [this.player, this.bot];
    this.intro = { misses: 0, ball: null, path: [], slowmo: false, pendingHint: null, hintT: 0 };
    this.skipIntro = !!opts.skipIntro;
    if (this.skipIntro) this.startRound(); else this.startIntro();
  }

  get difficulty() { return Math.min(1, 0.25 + 0.15 * (this.round - 1)); }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  // ---------------------------------------------------------------- geometry

  kidAngle(k) { return k.theta + this.spinAngle; }

  /** World-space circles of a kid's hitbox. */
  kidCircles(k) {
    const a = this.kidAngle(k), c = Math.cos(a), s = Math.sin(a);
    const base = this.R + k.alt;
    if (k.duck) return [{ x: c * (base + KID.duckY), y: s * (base + KID.duckY), r: KID.duckR }];
    return [
      { x: c * (base + KID.bodyY), y: s * (base + KID.bodyY), r: KID.bodyR },
      { x: c * (base + KID.headY), y: s * (base + KID.headY), r: KID.headR },
    ];
  }

  headPos(k) {
    const a = this.kidAngle(k), r = this.R + k.alt + (k.duck ? KID.duckY : KID.headY);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }

  /** Release point and inherited velocity for a throw by kid k. */
  release(k, scripted = false) {
    const a = this.kidAngle(k), c = Math.cos(a), s = Math.sin(a);
    const alt = scripted ? 0 : k.alt;
    const r = this.R + alt + KID.headY;
    // Tangent (increasing theta) is (-s, c). Surface spin and walking add tangential speed.
    const vt = scripted ? 0 : (k.vTheta + this.level.spin) * r;
    const vr = scripted ? 0 : k.vAlt;
    return { x: c * r, y: s * r, vx: -s * vt + c * vr, vy: c * vt + s * vr };
  }

  /** Local frame at a kid: radial up and tangent (increasing theta). */
  frame(k) {
    const a = this.kidAngle(k);
    return { ux: Math.cos(a), uy: Math.sin(a), tx: -Math.sin(a), ty: Math.cos(a) };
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
      maxT: full ? 8 : 0.4, every: full ? 6 : 3,
    });
    const outcome = this.bodies.length === 1
      ? classifyKepler(rel.x, rel.y, vx, vy, this.bodies[0])
      : sim.outcome;
    const band = this.bodies.length === 1
      ? orbitBand(rel.x, rel.y, dx, dy, this.bodies[0], this.level.vMax)
      : null;
    return { points: sim.points, outcome, band, speed };
  }

  // ---------------------------------------------------------------- flow

  setState(s, t = 0) { this.state = s; this.stateT = t; this.emit('state', { state: s }); }

  resetKids(spread = Math.PI) {
    const p = this.player, b = this.bot;
    for (const k of this.kids) {
      k.alt = 0; k.vAlt = 0; k.vTheta = 0; k.duck = false; k.ko = false; k.koT = 0;
      k.cooldown = 0; k.locked = false; k.ghost = false; k.ctrl.move = 0; k.ctrl.jump = false;
    }
    p.theta = Math.PI / 2 - this.spinAngle;
    b.theta = p.theta + spread;
    p.facing = -1; b.facing = 1;
  }

  clearBalls() {
    for (const b of this.balls) this.emit('ballGone', { ball: b });
    this.balls.length = 0;
  }

  startIntro() {
    this.resetKids(Math.PI);
    this.bot.ghost = true;        // the intro bot is a dummy: it always ducks
    this.bot.locked = true;       // ...under script control (see updateIntro)
    this.setState('intro');
    this.emit('hint', { text: 'Drag back and let go' });
  }

  startRound() {
    this.round++;
    this.clearBalls();
    this.resetKids(Math.PI * (0.75 + Math.random() * 0.5));
    this.roundT = ROUND_TIME;
    this.timeScale = this.targetScale = 1;
    this.setState('roundStart', 1.3);
    this.emit('round', { round: this.round });
  }

  endRound(loser, reason) {
    if (this.state !== 'play') return;
    if (loser === this.player) this.score.bot++;
    else if (loser === this.bot) this.score.player++;
    this.setState('roundEnd', 2.8);
    this.timeScale = 0.25; this.targetScale = 1;
    this.emit('roundEnd', { loser, reason, score: { ...this.score } });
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
    const ball = {
      id: nextId++, ...p, r: BALL_R, owner: k, age: 0, cleared: false,
      swept: 0, prevAng: Math.atan2(rel.y, rel.x), sx: rel.x, sy: rel.y,
      outcome: classifyKepler(rel.x, rel.y, vx, vy, this.bodies[0]),
      apo: keplerApsides(rel.x, rel.y, vx, vy, this.bodies[0]).ra,   // for camera framing
    };
    this.balls.push(ball);
    if (this.balls.length > MAX_BALLS) this.removeBall(this.balls[0], 'cap');
    k.cooldown = KID.throwCd;
    k.throwAnim = 1;
    if (Math.abs(dx * -Math.sin(this.kidAngle(k)) + dy * Math.cos(this.kidAngle(k))) > 0.2) {
      k.facing = dx * -Math.sin(this.kidAngle(k)) + dy * Math.cos(this.kidAngle(k)) > 0 ? 1 : -1;
    }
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

  updateIntro(dt) {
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
    const g = this.level.gm / ((this.R + k.alt) ** 2);
    if (k.ko) {
      k.koT += dt;
      k.vTheta *= Math.exp(-4 * dt);
    } else {
      const c = k.locked ? { move: 0, jump: false, duck: false } : k.ctrl;
      const grounded = k.alt <= 0;
      k.duck = k.locked ? k.duck : (c.duck && grounded);
      const target = k.duck ? 0 : (c.move * KID.walk) / this.R;
      const accel = grounded ? 40 : 10;
      k.vTheta += Math.max(-accel * dt, Math.min(accel * dt, target - k.vTheta));
      if (c.move) k.facing = c.move > 0 ? 1 : -1;
      if (c.jump && grounded && !k.duck) {
        k.vAlt = KID.jumpV;
        this.emit('jump', { kid: k });
      }
      c.jump = false;
    }
    k.theta += k.vTheta * dt;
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
    const bodies = this.bodies;
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const b = this.balls[i];
      if (!b) continue;
      verlet(b, bodies, dt);
      b.age += dt;
      const ang = Math.atan2(b.y, b.x);
      b.swept += angleDelta(b.prevAng, ang);
      b.prevAng = ang;
      if (this.intro.ball === b && b.age % (1 / 30) < dt) this.intro.path.push(b.x, b.y);
      const laps = Math.abs(b.swept) / TAU;
      if (laps > SHRINK_AFTER_LAPS) {
        b.r -= SHRINK_RATE * dt;
        if (b.r < MIN_BALL_R) { this.emit('puff', { x: b.x, y: b.y, size: 0.5 }); this.removeBall(b, 'melt'); continue; }
      }
      if (!b.cleared) {
        const h = this.headPos(b.owner);
        if (Math.hypot(b.x - h.x, b.y - h.y) > CLEAR_DIST) b.cleared = true;
      }
      // Ground.
      const body = touchingBody(bodies, b.x, b.y, b.r * 0.6);
      if (body) {
        const d = Math.hypot(b.x - body.x, b.y - body.y);
        const nx = (b.x - body.x) / d, ny = (b.y - body.y) / d;
        this.emit('splat', { x: body.x + nx * body.r, y: body.y + ny * body.r, nx, ny, size: b.r / BALL_R, ball: b });
        this.removeBall(b, 'land');
        continue;
      }
      if (Math.hypot(b.x, b.y) > ESCAPE_R) { this.removeBall(b, 'escape'); continue; }
      // Kids.
      if (this.hitKids(b)) continue;
    }
    // Ball vs ball.
    for (let i = 0; i < this.balls.length; i++) {
      for (let j = i + 1; j < this.balls.length; j++) {
        const a = this.balls[i], c = this.balls[j];
        if (a.age < 0.12 || c.age < 0.12) continue;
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
    else if (fullLaps >= 1) trick = 'AROUND THE WORLD';
    const f = this.frame(kid);
    // Knock direction: which side the ball came from.
    kid.koDir = (ball.vx * f.tx + ball.vy * f.ty) > 0 ? 1 : -1;
    kid.ko = true;
    kid.koT = 0;
    kid.vTheta = kid.koDir * 3 / this.R;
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
    if (this.state === 'play') this.endRound(kid, trick);
  }

  /** Advance by real time `realDt` (seconds). */
  update(realDt) {
    realDt = Math.min(realDt, 0.1);
    if (this.hitStop > 0) { this.hitStop -= realDt; return; }
    // Ease time scale (slow motion) in real time.
    const k = 1 - Math.exp(-realDt * (this.targetScale < this.timeScale ? 12 : 2.5));
    this.timeScale += (this.targetScale - this.timeScale) * k;
    this.stateT -= realDt;

    switch (this.state) {
      case 'joke':
        if (this.stateT < 2.6) this.targetScale = 1;
        if (this.stateT <= 0) this.startRound();
        break;
      case 'roundStart':
        if (this.stateT <= 0) this.setState('play');
        break;
      case 'play':
        this.roundT -= realDt * this.timeScale;
        if (this.roundT <= 0) {
          this.roundT = 0;
          this.setState('roundEnd', 2.2);
          this.emit('roundEnd', { loser: null, reason: 'time', score: { ...this.score } });
        }
        break;
      case 'roundEnd':
        if (this.stateT <= 0) this.startRound();
        break;
    }

    this.acc += realDt * this.timeScale;
    let n = 0;
    while (this.acc >= DT && n < 60) {
      this.acc -= DT;
      n++;
      this.time += DT;
      this.spinAngle += this.level.spin * DT;
      for (const kid of this.kids) this.stepKid(kid, DT);
      this.stepBalls(DT);
      if (this.state === 'intro') this.updateIntro(DT);
    }
    if (n === 60) this.acc = 0;
  }
}
