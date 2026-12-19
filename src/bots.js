// Bot brains. Pure logic on top of Game; runs under node.
import { makeParticle, verlet, touchingBody, angleDelta, BALL_R } from './physics.js';
import { KID } from './game.js';
import { playOf } from './crew.js';

const AIM_DT = 1 / 120;
const AIM_T = 3.0;
const THREAT_T = 0.75;

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.414;
}

export class Bot {
  constructor(game, kid, target, index = 0) {
    this.game = game;
    this.kid = kid;
    this.target = target;
    this.index = index;         // bots on the same moon stagger their throws
    this.throwT = 1.6;
    this.walkT = 0;
    this.walkDir = 0;
    this.scanT = 0;
    this.decided = new Map();   // ball id -> { act: 'jump'|'duck'|'none', at: hit time }
    this.duckT = 0;
    this.hopT = 0;
  }

  /** This bot's play style (crew.js): how it throws, dodges and fidgets. */
  get play() { return playOf(this.kid); }

  /** The target kid (a kid, or a function returning one). */
  get tgt() { return typeof this.target === 'function' ? this.target() : this.target; }

  reset() {
    this.aimJob = null;
    // A breather at round start: the bot waits ~2 s after "go" before its first throw,
    // and its opening throws are slow high lobs you can see coming.
    this.throwT = 2.0 + Math.random() * 0.6 + this.index * 1.3;
    this.throws = 0;
    this.lobs = this.game.round === 1 ? (this.game.level.lobs ?? 1) : 0;
    // A bot that doesn't lob gives the breather as time instead: ~1.6 s per lob.
    if (!this.play.lobs) { this.throwT += 1.6 * this.lobs; this.lobs = 0; }
    this.kid.windup = 0;
    this.decided.clear();
    this.duckT = 0;
    this.walkT = 0;
  }

  update(dt) {
    const g = this.game, k = this.kid, c = k.ctrl;
    c.move = 0; c.duck = false;
    if (g.state !== 'play' || k.ko) { k.windup = 0; return; }
    const diff = g.difficulty;

    // --- Dodge.
    this.scanT -= dt;
    if (this.scanT <= 0) {
      this.scanT = 0.05;
      this.scanThreats(diff);
    }
    let act = null;
    for (const [id, d] of this.decided) {
      d.t -= dt;
      if (d.t < -1) { this.decided.delete(id); continue; }
      if (d.act === 'jump' && d.t <= (d.early ? 0.45 : 0.2) && d.t > -0.2) act = 'jump';
      if (d.act === 'duck' && d.t <= 0.18 && d.t > -0.25) act = act || 'duck';
      if (d.act === 'walk' && d.t > -0.2) { c.move = d.dir; }
    }
    if (act === 'jump' && k.alt <= 0) c.jump = true;
    if (act === 'duck') c.duck = true;
    if (act || c.move) { k.windup = 0; return; }

    // --- Nerves (Pip): little hops whenever a ball is close, and a yelp now and then.
    const pl = this.play;
    if (pl.hop > 0) {
      this.hopT -= dt;
      const h = g.headPos(k);
      const near = g.balls.some((b) => !b.ghost && !b.title && b.owner !== k && (b.x - h.x) ** 2 + (b.y - h.y) ** 2 < 49);
      if (near && this.hopT <= 0 && k.alt <= 0 && Math.random() < pl.hop * dt * 4) {
        c.jump = true;
        this.hopT = 0.6;
        g.emit('panic', { kid: k });
      }
    }

    // --- Wander. On a mountain moon, head for the summit: it's the hill to hold.
    this.walkT -= dt;
    const peak = g.bodyOf(k).peak;
    if (this.walkT <= 0) {
      this.walkDir = Math.random() < pl.still ? 0 : (Math.random() < 0.5 ? -1 : 1);
      if (peak && Math.random() < 0.35 + 0.4 * diff) {
        const toPeak = angleDelta(g.kidAngle(k), peak.angle + g.bodyOf(k).rot);
        this.walkDir = Math.abs(toPeak) < 0.06 ? 0 : Math.sign(toPeak);
      }
      this.walkT = 0.4 + Math.random() * 1.2;
    }
    this.throwT -= dt;
    if (this.throwT > 0.5) c.move = this.walkDir;
    // Visible wind-up during the last half second (read by the renderer).
    k.windup = this.throwT < 0.5 ? Math.min(1, (0.5 - this.throwT) / 0.4) : 0;

    // --- Throw (stand still for a beat first). Aiming runs a few ms per frame.
    if (this.throwT <= 0 && k.alt <= 0 && Math.abs(k.vTheta) < 0.05 && g.canThrow(k)) {
      // Round 1's first two throws are warm-ups: easy to see, loose on purpose.
      const warmup = g.round === 1 && this.throws < 2;
      if (!this.aimJob) this.aimJob = this.aim(diff, this.throws < this.lobs, warmup);
      const until = performance.now() + 2.5;
      let r;
      do r = this.aimJob.next(); while (!r.done && performance.now() < until);
      if (r.done) {
        this.aimJob = null;
        if (r.value) g.throwBall(k, r.value.dx, r.value.dy, r.value.speed);
        this.throws++;
        k.windup = 0;
        this.throwT = (3.0 - 1.5 * diff + Math.random() * 0.9) * pl.gap;
      }
    }
  }

  /** Predict each ball a little ahead; decide once per ball whether we notice it. */
  scanThreats(diff) {
    const g = this.game, k = this.kid;
    if (!g.balls.length) return;
    // Standing, unducked hitbox (where the ball would meet us if we did nothing).
    const duck = k.duck, alt = k.alt;
    k.duck = false; k.alt = 0;
    const circles = g.kidCircles(k);
    k.duck = duck; k.alt = alt;
    const body = g.bodyOf(k), ground = g.groundR(k);
    const p = (this.probe ||= { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0 });
    for (const b of g.balls) {
      if (this.decided.has(b.id)) continue;
      if (b.owner === k && !b.cleared) continue;
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      let hitT = -1, hitH = 0;
      for (let t = 0; t < THREAT_T; t += AIM_DT) {
        verlet(p, g.bodies, AIM_DT);
        if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) break;
        for (const c of circles) {
          const rr = c.r + b.r + 0.1;
          if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < rr * rr) { hitT = t; hitH = Math.sqrt((p.x - body.x) ** 2 + (p.y - body.y) ** 2) - ground; break; }
        }
        if (hitT >= 0) break;
      }
      if (hitT < 0) continue;
      // Reaction: better bots notice more often. Own returning balls are noticed less
      // (they come from behind), which is where the funny self-hits come from.
      const own = b.owner === k;
      const pl = this.play;
      const p0 = Math.min(0.97, (own ? 0.3 * pl.noticeOwn : 0.45) + 0.45 * diff + pl.notice);
      if (Math.random() > p0) { this.decided.set(b.id, { act: 'none', t: hitT }); continue; }
      let act;
      if (pl.dodge === 'jump') {
        // Pip always jumps, whatever the height, and half the time far too early.
        act = { act: 'jump', t: hitT, early: Math.random() < 0.5 };
      } else if (hitT > 0.55 && pl.dodge !== 'duck') {
        // Plenty of time: walk out of the way, away from where it comes from.
        const f = g.frame(k);
        const along = b.vx * f.tx + b.vy * f.ty;
        act = { act: 'walk', dir: along > 0 ? 1 : -1, t: hitT };
      } else if (hitH > KID.duckY + KID.duckR + b.r - 0.05) {
        act = { act: 'duck', t: hitT };
      } else {
        act = { act: 'jump', t: hitT };
      }
      this.decided.set(b.id, act);
    }
  }

  /**
   * Flies one candidate throw and scores it: closest approach to the target's predicted
   * head, plus a cost per second of flight, plus a penalty if it would come back and hit
   * us. A plain method (not inside the generator) so its float locals aren't boxed:
   * this loop runs thousands of times per aim.
   */
  scoreThrow(rel, dvx, dvy, tgt, own, maxT, timeCost, selfCost) {
    const g = this.game;
    const p = makeParticle(rel.x, rel.y, rel.vx + dvx, rel.vy + dvy, g.bodies);
    const th = this.th || (this.th = { x: 0, y: 0 });
    let minD2 = Infinity, minT = 0, selfRisk = false, cleared = false;
    for (let t = AIM_DT; t < maxT; t += AIM_DT) {
      verlet(p, g.bodies, AIM_DT);
      if (touchingBody(g.bodies, p.x, p.y, BALL_R * 0.6)) break;
      // Target keeps walking as it is now (and rides its moon's spin).
      g.predictHead(tgt, t, 0.7, th);
      const ex = p.x - th.x, ey = p.y - th.y, d2 = ex * ex + ey * ey;
      if (d2 < minD2) { minD2 = d2; minT = t; }
      const sx = p.x - own.x, sy = p.y - own.y, ds2 = sx * sx + sy * sy;
      if (ds2 > 2.2 * 2.2) cleared = true;
      else if (cleared && ds2 < 1.2 * 1.2) { selfRisk = true; break; }
      if (d2 < 0.09) break;
    }
    // Dumber bots don't think about their own returns.
    return Math.sqrt(minD2) + timeCost * minT + (selfRisk ? selfCost : 0);
  }

  /**
   * Simulate candidate throws; pick the one that best meets the target's predicted head.
   * A generator: yields after every candidate so the work can be spread over frames.
   */
  *aim(diff, lob = false, warmup = false) {
    const g = this.game, k = this.kid, tgt = this.tgt;
    if (!tgt || tgt.ko) return null;
    const rel = g.release(k);
    const f = g.frame(k);
    const own = g.headPos(k);
    const body = g.bodyOf(k);
    // Speeds relative to the local circular speed (a summit or a small moon differ).
    const vc = Math.sqrt(body.gm / Math.hypot(rel.x - body.x, rel.y - body.y));
    const vTop = g.bodies.length > 1 ? 1.4 : 1.25;
    // Sometimes go for a long flight (Around the World); those can come back on us.
    // On a summit, the long flat throw is the whole point.
    const onSummit = body.peak && Math.abs(angleDelta(g.kidAngle(k), body.peak.angle + body.rot)) < 0.12;
    const pl = this.play;
    const showOff = !lob && Math.random() < (onSummit ? Math.max(0.6, pl.showOff + 0.3) : pl.showOff);
    const maxT = showOff ? 6.5 : AIM_T;
    let best = null;
    for (const side of [-1, 1]) {
      const deg0 = lob ? 45 : showOff ? -4 : pl.minDeg, deg1 = lob ? 76 : pl.maxDeg;
      for (let deg = deg0; deg <= deg1; deg += showOff ? 3 : lob ? 4 : 7) {
        if (showOff && deg > 14) break;
        const a = (deg * Math.PI) / 180;
        const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a);
        const dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
        const v0 = showOff ? vc * 0.98 : vc * pl.vMin;
        for (let v = v0; v <= vc * vTop; v += vc * (showOff ? 0.03 : 0.08)) {
          const score = this.scoreThrow(rel, dx * v, dy * v, tgt, own, maxT, showOff ? 0.05 : 0.25, 4 * diff);
          if (!best || score < best.score) best = { score, deg, side, v };
          yield;
        }
      }
    }
    if (!best) return null;
    const err = (1 - diff) * pl.aimErr * (warmup ? 2.2 : 1);
    const a = ((best.deg + gauss() * (1.5 + 6 * err)) * Math.PI) / 180;
    const v = best.v * (1 + gauss() * (0.015 + 0.05 * err));
    return {
      dx: f.tx * best.side * Math.cos(a) + f.ux * Math.sin(a),
      dy: f.ty * best.side * Math.cos(a) + f.uy * Math.sin(a),
      speed: v,
    };
  }
}
