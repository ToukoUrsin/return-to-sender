// Bot brains. Pure logic on top of Game; runs under node.
import { makeParticle, verlet, touchingBody, BALL_R } from './physics.js';
import { KID } from './game.js';

const AIM_DT = 1 / 120;
const AIM_T = 3.0;
const THREAT_T = 0.75;

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.414;
}

export class Bot {
  constructor(game, kid, target) {
    this.game = game;
    this.kid = kid;
    this.target = target;
    this.throwT = 1.6;
    this.walkT = 0;
    this.walkDir = 0;
    this.scanT = 0;
    this.decided = new Map();   // ball id -> { act: 'jump'|'duck'|'none', at: hit time }
    this.duckT = 0;
  }

  reset() {
    this.aimJob = null;
    // A breather at round start: the bot waits ~2 s after "go" before its first throw,
    // and its opening throws are slow high lobs you can see coming.
    this.throwT = 2.0 + Math.random() * 0.6;
    this.throws = 0;
    this.lobs = Math.max(0, 3 - this.game.round);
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
      if (d.act === 'jump' && d.t <= 0.2 && d.t > -0.2) act = 'jump';
      if (d.act === 'duck' && d.t <= 0.18 && d.t > -0.25) act = act || 'duck';
      if (d.act === 'walk' && d.t > -0.2) { c.move = d.dir; }
    }
    if (act === 'jump' && k.alt <= 0) c.jump = true;
    if (act === 'duck') c.duck = true;
    if (act || c.move) { k.windup = 0; return; }

    // --- Wander.
    this.walkT -= dt;
    if (this.walkT <= 0) {
      this.walkDir = Math.random() < 0.45 ? 0 : (Math.random() < 0.5 ? -1 : 1);
      this.walkT = 0.4 + Math.random() * 1.2;
    }
    this.throwT -= dt;
    if (this.throwT > 0.5) c.move = this.walkDir;
    // Visible wind-up during the last half second (read by the renderer).
    k.windup = this.throwT < 0.5 ? Math.min(1, (0.5 - this.throwT) / 0.4) : 0;

    // --- Throw (stand still for a beat first). Aiming runs a few ms per frame.
    if (this.throwT <= 0 && k.alt <= 0 && Math.abs(k.vTheta) < 0.05 && g.canThrow(k)) {
      if (!this.aimJob) this.aimJob = this.aim(diff, this.throws < this.lobs);
      const until = performance.now() + 2.5;
      let r;
      do r = this.aimJob.next(); while (!r.done && performance.now() < until);
      if (r.done) {
        this.aimJob = null;
        if (r.value) g.throwBall(k, r.value.dx, r.value.dy, r.value.speed);
        this.throws++;
        k.windup = 0;
        this.throwT = 3.0 - 1.5 * diff + Math.random() * 0.9;
      }
    }
  }

  /** Predict each ball a little ahead; decide once per ball whether we notice it. */
  scanThreats(diff) {
    const g = this.game, k = this.kid;
    const circles = g.kidCircles({ ...k, duck: false, alt: 0 });
    for (const b of g.balls) {
      if (this.decided.has(b.id)) continue;
      if (b.owner === k && !b.cleared) continue;
      const p = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, ax: b.ax, ay: b.ay };
      let hitT = -1, hitH = 0;
      for (let t = 0; t < THREAT_T; t += AIM_DT) {
        verlet(p, g.bodies, AIM_DT);
        if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) break;
        for (const c of circles) {
          const rr = c.r + b.r + 0.1;
          if ((p.x - c.x) ** 2 + (p.y - c.y) ** 2 < rr * rr) { hitT = t; hitH = Math.hypot(p.x, p.y) - g.R; break; }
        }
        if (hitT >= 0) break;
      }
      if (hitT < 0) continue;
      // Reaction: better bots notice more often. Own returning balls are noticed less
      // (they come from behind), which is where the funny self-hits come from.
      const own = b.owner === k;
      const p0 = (own ? 0.3 : 0.45) + 0.45 * diff;
      if (Math.random() > p0) { this.decided.set(b.id, { act: 'none', t: hitT }); continue; }
      let act;
      if (hitT > 0.55) {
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
   * Simulate candidate throws; pick the one that best meets the target's predicted head.
   * A generator: yields after every candidate so the work can be spread over frames.
   */
  *aim(diff, lob = false) {
    const g = this.game, k = this.kid, tgt = this.target;
    if (tgt.ko) return null;
    const rel = g.release(k);
    const f = g.frame(k);
    const own = g.headPos(k);
    const L = g.level;
    // Sometimes go for a long flight (Around the World); those can come back on us.
    const showOff = !lob && Math.random() < 0.3;
    const maxT = showOff ? 6.5 : AIM_T;
    let best = null;
    for (const side of [-1, 1]) {
      for (let deg = lob ? 45 : -4; deg <= 76; deg += showOff ? 3 : lob ? 4 : 7) {
        if (showOff && deg > 14) break;
        const a = (deg * Math.PI) / 180;
        const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a);
        const dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
        const v0 = showOff ? L.vCirc * 0.98 : L.vCirc * 0.45;
        for (let v = v0; v <= L.vCirc * 1.25; v += L.vCirc * (showOff ? 0.03 : 0.08)) {
          const p = makeParticle(rel.x, rel.y, rel.vx + dx * v, rel.vy + dy * v, g.bodies);
          let minD = Infinity, minT = 0, selfRisk = false, cleared = false;
          for (let t = AIM_DT; t < maxT; t += AIM_DT) {
            verlet(p, g.bodies, AIM_DT);
            if (touchingBody(g.bodies, p.x, p.y, BALL_R * 0.6)) break;
            // Target keeps walking as it is now.
            const ta = g.kidAngle(tgt) + tgt.vTheta * t * 0.7, tr = g.R + KID.headY;
            const d = Math.hypot(p.x - Math.cos(ta) * tr, p.y - Math.sin(ta) * tr);
            if (d < minD) { minD = d; minT = t; }
            const ds = Math.hypot(p.x - own.x, p.y - own.y);
            if (ds > 1.6) cleared = true;
            else if (cleared && ds < 0.9) { selfRisk = true; break; }
            if (d < 0.3) break;
          }
          // Dumber bots don't think about their own returns.
          const score = minD + (showOff ? 0.05 : 0.25) * minT + (selfRisk ? 4 * diff : 0);
          if (!best || score < best.score) best = { score, deg, side, v };
          yield;
        }
      }
    }
    if (!best) return null;
    const err = 1 - diff;
    const a = ((best.deg + gauss() * (1.5 + 6 * err)) * Math.PI) / 180;
    const v = best.v * (1 + gauss() * (0.015 + 0.05 * err));
    return {
      dx: f.tx * best.side * Math.cos(a) + f.ux * Math.sin(a),
      dy: f.ty * best.side * Math.cos(a) + f.uy * Math.sin(a),
      speed: v,
    };
  }
}
