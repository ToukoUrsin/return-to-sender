// A novice human player, for the headless checks (bot-check novice mode).
//
// Modelled on the first outside playtest (two fresh judges): they stood mostly still, threw
// every few seconds, aimed roughly at the opponent with large errors and rarely dodged.
//
//   Aim:    it knows roughly where it wants the ball to go (the best throw it can find,
//           as a bot would), then misses it: angle error ANGLE_SD degrees, and a drag
//           length error DRAG_SD x the short side of the screen. The drag error goes
//           through the game's real power curve, so a flat orbit band that takes more of
//           the drag (#20's throw curve) is easier to hit than the old linear power.
//   Pace:   first throw FIRST s after GO (finding the kid, starting a drag), then one
//           every GAP s.
//   Dodge:  notices an incoming ball with chance NOTICE (its own coming back: NOTICE_OWN),
//           reacts REACT s later with a jump or a duck (too late if the ball is already
//           there). Never walks out of the way.
//
// power: 'curve' (throwcurve.js, today) or 'linear' (1ac6acd: vMin..vMax over a drag of
// 0.3 x the short side). Calibrated with `node tools/bot-check.mjs 30 novice --at 1ac6acd`
// (~0.9 hits per 10 throws, 0:2 in ~80% of duels, like the judges).
import { makeParticle, verlet, touchingBody, BALL_R } from '../src/physics.js';
import { throwFor, REACH } from '../src/throwcurve.js';

export const NOVICE = {
  ANGLE_SD: 23,         // deg
  DRAG_SD: 0.08,        // x min(w, h) of the screen
  FIRST: [2.5, 4.5],     // s after GO
  GAP: [3.5, 6.5],       // s between throws
  NOTICE: 0.25,
  NOTICE_OWN: 0.4,       // its own ball coming back: it watched it go, and the opening taught it
  // #78: with the DUCK! cue over its head (1.6 s ahead) it ducks its own return this often.
  // cue: false = a build without the cue (bot-check --at).
  cue: true,
  NOTICE_CUE: 0.7,
  REACT: [0.3, 0.6],     // s
  DUCK: 0.5,             // chance the dodge is a duck (else a jump)
  // ring: true = aims with the target ring (#42), see wiggle().
  ring: false,
  spam: false,           // true = repeats one drag (Novice.spam, bot-check's spam mode)
  WIGGLE: 24,            // drag positions tried before giving up and throwing anyway
  WIGGLE_DEG: 30,        // deg, the furthest it moves the angle from its rough aim
  WIGGLE_U: 0.25,        // drag fraction, the furthest it moves the power
};
// #96 (playtest 10: on Pebble "every point against me was my own snowball returning"): a
// novice who never ducks or jumps, not even under the DUCK! cue (bot-check's noduck mode).
export const NO_DUCK = { NOTICE: 0, NOTICE_OWN: 0, cue: false };
const DUCK_HOLD = 0.7;   // s a duck is held
// The spammer (spam: true, see Novice.spam): one drag, repeated.
export const SPAM = { GAP: [2.5, 4.5], DEG: 2, U: 0.015 };

const LINEAR_REACH = 0.3;
const AIM_DT = 1 / 120;
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.414;
const between = ([a, b]) => a + Math.random() * (b - a);

export class Novice {
  constructor(game, kid, target, { power = 'curve', ...opts } = {}) {
    this.game = game;
    this.kid = kid;
    this.target = target;
    this.power = power;
    this.p = { ...NOVICE, ...opts };
    this.reach = power === 'linear' ? LINEAR_REACH : REACH;
    this.reset();
  }

  get tgt() { return typeof this.target === 'function' ? this.target() : this.target; }

  reset() {
    this.t = between(this.p.FIRST);
    this.seen = new Map();   // ball id -> s until it may be judged again
    this.acts = [];          // pending dodges { act: 'jump'|'duck', t: s until it starts }
    this.throws = 0;
    this.ringed = 0;         // throws let go with the target ring on an opponent
  }

  /** Drag fraction u -> throw (speed) along world direction (dx, dy). */
  throwAt(dx, dy, u) {
    const g = this.game, L = g.level;
    u = Math.max(0, Math.min(1, u));
    if (this.power === 'linear') return { dx, dy, speed: L.vMin + u * (L.vMax - L.vMin) };
    return throwFor(g, this.kid, dx, dy, u);
  }

  dir(deg, side) {
    const f = this.game.frame(this.kid), a = (deg * Math.PI) / 180;
    return { dx: f.tx * side * Math.cos(a) + f.ux * Math.sin(a), dy: f.ty * side * Math.cos(a) + f.uy * Math.sin(a) };
  }

  /**
   * How badly a throw misses: closest approach to the target's head as it is now (a novice
   * doesn't lead a walking kid or the moon's spin), plus a little per second of flight.
   */
  miss(rel, dvx, dvy, tgt) {
    const g = this.game;
    const p = makeParticle(rel.x, rel.y, rel.vx + dvx, rel.vy + dvy, g.bodies);
    const h = g.headPos(tgt);
    let best = Infinity;
    for (let t = AIM_DT; t < 3; t += AIM_DT) {
      verlet(p, g.bodies, AIM_DT);
      if (touchingBody(g.bodies, p.x, p.y, BALL_R * 0.6)) break;
      const d = Math.sqrt((p.x - h.x) ** 2 + (p.y - h.y) ** 2) + 0.25 * t;
      if (d < best) best = d;
      if (d < 0.3) break;
    }
    return best;
  }

  /** The throw it means to make: angle, side and drag fraction that best meet the target. */
  intent() {
    const g = this.game, k = this.kid, tgt = this.tgt;
    if (!tgt || tgt.ko) return null;
    const rel = g.release(k), own = g.headPos(k);
    let best = null;
    for (const side of [-1, 1]) {
      for (let deg = -4; deg <= 70; deg += 6) {
        const { dx, dy } = this.dir(deg, side);
        for (let u = 0.04; u <= 1; u += 0.06) {
          const th = this.throwAt(dx, dy, u);
          const s = this.miss(rel, th.dx * th.speed, th.dy * th.speed, tgt);
          if (!best || s < best.s) best = { s, deg, side, u };
        }
      }
    }
    return best;
  }

  update(dt) {
    const g = this.game, k = this.kid, c = k.ctrl;
    c.move = 0; c.duck = false; c.jump = false;
    if (g.state !== 'play' || k.ko) return;
    if (this.p.spam) { this.spam(dt); return; }
    this.dodge(dt);
    this.t -= dt;
    if (this.t > 0 || !g.canThrow(k) || k.alt > 0) return;
    const aim = this.intent();
    this.t = between(this.p.GAP);
    if (!aim) return;
    let deg = aim.deg + gauss() * this.p.ANGLE_SD;
    let u = aim.u + (gauss() * this.p.DRAG_SD) / this.reach;
    if (this.p.ring) ({ deg, u } = this.wiggle(deg, u, aim.side));
    const { dx, dy } = this.dir(Math.max(-30, Math.min(89, deg)), aim.side);
    const th = this.throwAt(dx, dy, u);
    if (g.throwBall(k, th.dx, th.dy, th.speed)) this.throws++;
  }

  /**
   * With the target ring (#42): from its rough aim the novice moves the drag about, a
   * little at first and then wider, and lets go as soon as the preview rings an opponent.
   * WIGGLE tries (about a second or two of dragging), within WIGGLE_DEG and WIGGLE_U of
   * where it started; if nothing lights up it throws the rough aim. It reads only what the
   * screen shows: Game.preview's hit.
   */
  wiggle(deg, u, side) {
    const g = this.game, k = this.kid, n = this.p.WIGGLE;
    for (let i = 0; i < n; i++) {
      const s = i === 0 ? 0 : 0.3 + (0.7 * i) / n;
      const d = Math.max(-30, Math.min(89, deg + (Math.random() * 2 - 1) * s * this.p.WIGGLE_DEG));
      const uu = Math.max(0, Math.min(1, u + (Math.random() * 2 - 1) * s * this.p.WIGGLE_U));
      const { dx, dy } = this.dir(d, side);
      const th = this.throwAt(dx, dy, uu);
      const hit = g.preview(k, th.dx, th.dy, th.speed).hit;
      if (hit && !hit.self) { this.ringed++; return { deg: d, u: uu }; }
    }
    return { deg, u };
  }

  /**
   * The spammer (#58, bot-check's spam mode): the novice's first throw of the duel (its rough
   * aim and its error), then that same drag again and again, a hair off each time
   * (SPAM_DEG, SPAM_U), every SPAM_GAP s; it never dodges. One tester won Pebble 2:1 so.
   */
  spam(dt) {
    const g = this.game, k = this.kid;
    this.t -= dt;
    if (this.t > 0 || !g.canThrow(k) || k.alt > 0) return;
    this.t = between(SPAM.GAP);
    if (!this.drag) {
      const aim = this.intent();
      if (!aim) return;
      this.drag = { deg: aim.deg + gauss() * this.p.ANGLE_SD, u: aim.u + (gauss() * this.p.DRAG_SD) / this.reach, side: aim.side };
    }
    const d = this.drag;
    const { dx, dy } = this.dir(Math.max(-30, Math.min(89, d.deg + gauss() * SPAM.DEG)), d.side);
    const th = this.throwAt(dx, dy, d.u + gauss() * SPAM.U);
    if (g.throwBall(k, th.dx, th.dy, th.speed)) this.throws++;
  }

  /** Rarely notices a ball coming, and jumps or ducks a beat late. */
  dodge(dt) {
    const g = this.game, k = this.kid;
    for (let i = this.acts.length - 1; i >= 0; i--) {
      const a = this.acts[i];
      a.t -= dt;
      if (a.t > 0) continue;
      if (a.act === 'jump') { if (k.alt <= 0) k.ctrl.jump = true; this.acts.splice(i, 1); }
      else if (a.t > -(a.hold ?? DUCK_HOLD)) k.ctrl.duck = true;
      else this.acts.splice(i, 1);
    }
    // A ball is judged once per pass: an orbit coming round again is a new chance.
    for (const [id, t] of this.seen) { if (t - dt < 0) this.seen.delete(id); else this.seen.set(id, t - dt); }
    // #78: the DUCK! cue over its head (Game.ownReturn, as main.js shows it): its own ball
    // coming back is seen with NOTICE_CUE, and ducked a beat late, held through the hit.
    const cue = this.p.cue && g.ownReturn ? g.ownReturn(k) : null;
    if (cue && !this.seen.has(cue.ball.id)) {
      this.seen.set(cue.ball.id, cue.t + 1);
      const t = between(this.p.REACT);
      if (Math.random() < this.p.NOTICE_CUE) this.acts.push({ act: 'duck', t, hold: Math.max(DUCK_HOLD, cue.t - t + 0.4) });
    }
    const circles = g.kidCircles(k);
    const p = (this.probe ||= { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0 });
    for (const b of g.balls) {
      if (b.ghost || b.halo || this.seen.has(b.id) || (b.owner === k && !b.cleared)) continue;
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      let hitT = -1;
      for (let t = 0; t < 1 && hitT < 0; t += 1 / 60) {
        verlet(p, g.bodies, 1 / 60);
        if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) break;
        for (const cc of circles) if ((p.x - cc.x) ** 2 + (p.y - cc.y) ** 2 < (cc.r + b.r + 0.1) ** 2) { hitT = t; break; }
      }
      if (hitT < 0) continue;
      this.seen.set(b.id, hitT + 1);
      if (Math.random() >= (b.owner === k ? this.p.NOTICE_OWN : this.p.NOTICE)) continue;
      this.acts.push({ act: Math.random() < this.p.DUCK ? 'duck' : 'jump', t: between(this.p.REACT) });
    }
  }
}
