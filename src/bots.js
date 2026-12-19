// Bot brains. Pure logic on top of Game; runs under node.
import { makeParticle, verlet, touchingBody, angleDelta, BALL_R } from './physics.js';
import { KID } from './game.js';
import { playOf } from './crew.js';

const AIM_DT = 1 / 120;
const AIM_T = 3.0;
const THREAT_T = 0.75;
const QUIET = 3.0;          // s after GO in which a bot never throws
const GAP = 3.0;            // s between throws at difficulty 0, before style and comeback
const EASE_WON = 0.25;      // effort lost per round the bots have won this duel
const PUSH_LOST = 0.05;     // effort gained per round they have lost
const ERR_DEG = 12;         // aim noise at effort 0 (deg, on top of 1.5), x the style's aimErr
const ERR_SPEED = 0.14;     // speed noise at effort 0 (fraction, on top of 0.015)
const NOTICE = [0.25, 0.65]; // chance to notice an incoming ball at effort 0 and 1 (+ style)
// With two bots against you, each is lazier: you have to knock out both to win a round.
const CROWD = 2.0;          // x the pause between throws
const CROWD_NOTICE = 0.1;   // less chance to notice an incoming ball

// Reading the player (see Bot.watch): bots facing a player who keeps moving try harder.
const READ = 0.8;           // effort added against a player on the move >= 40% of the time
const MOBILE_T = 6;         // s of play the read averages over
const reads = new WeakMap(); // game -> { mobile, time }
const readOf = (g) => { let r = reads.get(g); if (!r) reads.set(g, r = { mobile: 0, time: g.time }); return r; };

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.414;
}

export class Bot {
  constructor(game, kid, target, index = 0, skill = null) {
    this.game = game;
    this.skill = skill;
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

  /**
   * How hard this bot tries right now (-0.6..1): the moon's difficulty, with a comeback rule.
   * Every round the bots have won makes them relax (aim worse, wait longer); every round
   * they've lost sharpens them a little. So a bot that leads eases off, one that trails
   * tries harder, and at 1:1 the decider is still relaxed. Against a player who keeps
   * moving (watch) they try harder and don't relax. A bot playing the player (in checks)
   * plays a fixed `skill` if given, else the difficulty.
   */
  get effort() {
    const g = this.game, d = g.difficulty;
    if (this.kid.isPlayer) return this.skill ?? d;
    const rf = this.readFrac;
    // Below 0 is allowed: aim noise keeps growing, so easing off still works on the easy moons.
    return Math.max(-0.6, Math.min(1, d + READ * rf - EASE_WON * g.score.bot * (1 - rf) + PUSH_LOST * g.score.player));
  }

  /** 0 (stands and throws: a new player) .. 1 (on the move 40%+ of the time). */
  get readFrac() { return Math.max(0, Math.min(1, (readOf(this.game).mobile - 0.1) / 0.3)); }

  /**
   * The bots' read of the player: the share of play time they spend on the move (walking,
   * jumping, ducking), smoothed over ~MOBILE_T s. A new player mostly stands and throws;
   * one who keeps moving and dodging gets bots that try harder (READ in effort).
   */
  watch() {
    const g = this.game, r = readOf(g), p = g.player;
    if (r.time === g.time || !p || p.ko) return;
    const dt = g.time - r.time;
    r.time = g.time;
    if (dt <= 0 || dt > 0.5) return;
    const moving = p.alt > 0.05 || p.duck || Math.abs(p.vTheta) * g.groundR(p) > 1 ? 1 : 0;
    r.mobile += (moving - r.mobile) * Math.min(1, dt / MOBILE_T);
  }

  /** Multiplier on the pause between throws: the comeback rule, and two bots share the work. */
  get pace() {
    const g = this.game;
    if (this.kid.isPlayer) return 1;
    const rf = this.readFrac;
    return (1 + 0.5 * g.score.bot * (1 - rf)) * (1 - 0.1 * g.score.player) * (1 - 0.3 * rf) * (g.bots.length > 1 ? CROWD : 1);
  }

  reset() {
    this.aimJob = null;
    this.primed = false;
    // A breather at round start: the bot never throws in the first QUIET s after "go",
    // and its opening throws are slow high lobs you can see coming.
    this.throwT = QUIET + Math.random() * 0.8 + this.index * 1.5;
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
    if (g.state !== 'play') { k.windup = 0; return; }
    if (!k.isPlayer) this.watch();
    if (k.ko) { k.windup = 0; return; }
    const diff = this.effort;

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
      if (d.act === 'jump' && d.t <= (d.early ? 0.45 : 0.2) && d.t > -0.2) act = d.early ? 'hop' : 'jump';
      if (d.act === 'duck' && d.t <= 0.18 && d.t > -0.25) act = act || 'duck';
      if (d.act === 'walk' && d.t > -0.2) { c.move = d.dir; }
    }
    if ((act === 'jump' || act === 'hop') && k.alt <= 0) { c.jump = true; c.hop = act === 'hop'; }   // Pip's far-too-early panic: a short low flinch
    if (act === 'duck') c.duck = true;
    if (act || c.move) { k.windup = 0; return; }

    // --- Nerves (Pip): little hops around near misses (a ball close by that won't hit; one
    // that will is the dodge's business), and a yelp now and then.
    const pl = this.play;
    if (pl.hop > 0) {
      this.hopT -= dt;
      const h = g.headPos(k);
      const near = g.balls.some((b) => !b.ghost && !b.title && !b.halo && b.owner !== k && !this.decided.has(b.id) &&
        (b.x - h.x) ** 2 + (b.y - h.y) ** 2 < 49);
      if (near && this.hopT <= 0 && k.alt <= 0 && Math.random() < pl.hop * dt * 4) {
        c.jump = true; c.hop = true;      // short and low: a flinch, not a jump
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
    // Before a throw: stop (a "ready" beat for Dex), maybe hop (Pip), then a visible
    // wind-up of the style's length (k.windup 0..1, read by the renderer).
    const wind = pl.windup, pre = wind + pl.ready;
    if (this.throwT > pre) c.move = this.walkDir;
    else if (!this.primed) {
      this.primed = true;
      if (k.alt <= 0 && Math.random() < pl.preJump) { c.jump = true; c.hop = true; }
    }
    k.windup = this.throwT < wind ? Math.min(1, (wind - this.throwT) / (0.8 * wind)) : 0;

    // --- Throw (stand still for a beat first). Aiming runs a few ms per frame.
    if (this.throwT <= 0 && k.alt <= 0 && Math.abs(k.vTheta) < 0.05 && g.canThrow(k)) {
      // Round 1's first two throws are warm-ups: easy to see, loose on purpose. The lobs
      // and warm-ups are for a player who stands still; one already on the move gets none.
      const easy = this.readFrac < 0.5;
      const warmup = easy && g.round === 1 && this.throws < 2;
      if (!this.aimJob) this.aimJob = this.aim(diff, easy && this.throws < this.lobs, warmup);
      const until = performance.now() + 2.5;
      let r;
      do r = this.aimJob.next(); while (!r.done && performance.now() < until);
      if (r.done) {
        this.aimJob = null;
        if (r.value) g.throwBall(k, r.value.dx, r.value.dy, r.value.speed);
        this.throws++;
        k.windup = 0;
        this.primed = false;
        this.throwT = (GAP - 1.5 * diff + Math.random() * 0.9) * pl.gap * this.pace;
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
      const crowd = g.bots.length > 1 && !k.isPlayer ? CROWD_NOTICE : 0;
      const p0 = Math.min(0.97, Math.max(0.1, (own ? 0.3 * pl.noticeOwn : NOTICE[0]) + (NOTICE[1] - NOTICE[0]) * diff + pl.notice - crowd));
      if (Math.random() > p0) { this.decided.set(b.id, { act: 'none', t: hitT }); continue; }
      let act;
      if (pl.dodge === 'panic') {
        // Pip never walks away: ducks under a high ball, jumps a low one, and a third of the
        // time jumps far too early, whatever the height.
        const high = hitH > KID.duckY + KID.duckR + b.r - 0.05;
        act = Math.random() < 0.35 ? { act: 'jump', t: hitT, early: true } : high ? { act: 'duck', t: hitT } : { act: 'jump', t: hitT };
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
          const score = this.scoreThrow(rel, dx * v, dy * v, tgt, own, maxT, showOff ? 0.05 : 0.25, 4 * Math.max(0, diff));
          if (!best || score < best.score) best = { score, deg, side, v };
          yield;
        }
      }
    }
    if (!best) return null;
    const err = (1 - diff) * pl.aimErr * (warmup ? 2.2 : 1);
    const a = ((best.deg + gauss() * (1.5 + ERR_DEG * err)) * Math.PI) / 180;
    const v = best.v * (1 + gauss() * (0.015 + ERR_SPEED * err));
    return {
      dx: f.tx * best.side * Math.cos(a) + f.ux * Math.sin(a),
      dy: f.ty * best.side * Math.cos(a) + f.uy * Math.sin(a),
      speed: v,
    };
  }
}
