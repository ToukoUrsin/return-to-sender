// Bot brains. Pure logic on top of Game; runs under node.
import { touchingBody, angleDelta, surfaceR, BALL_R } from './physics.js';
import { KID, HALO_REACH } from './game.js';
import { playOf } from './crew.js';

const AIM_DT = 1 / 120;
const AIM_T = 3.0;
const SELF_T = 6.0;         // s a candidate throw is flown to see if it comes down on its thrower
const THREAT_T = 0.75;
const QUIET = 3.0;          // s after GO in which a bot never throws
const GAP = 3.0;            // s between throws at difficulty 0, before style and comeback
export const STALL = 5;     // s: if nobody has thrown for this long, a bot throws
const STALL_LEAD = 0.4;     // s before STALL the stall-breaker's timer runs out (stand still, aim)
// Ring throws: flat, a little faster than a circular orbit, so the release point is the
// orbit's lowest point and the ball passes over every head but its thrower's. It comes back
// round to the thrower (Return to Sender), and once past rises into the halo (game.js).
const EARLY = 15;           // s after GO in which bots use the style's ringEarly chance
const RING_FROM = 0.8;      // s after GO: the first ring throw (aimed ones wait for QUIET)
const RING_DEG = [-3, 0, 3, 6, 9];
const RING_V = [1.05, 1.075, 1.1, 1.125, 1.15];   // x the local circular speed (total: spin and walk included)
const RING_LAPS = 1.25;     // flown this many of its own laps when choosing one (it rises at 1.15)
const RING_MAX_T = 10;      // s: at most
const RING_MULTI = {        // a system of moons: angles, speeds, and seconds flown
  deg: [-16, -12, -8, -4, 0, 4, 8, 12, 16],
  v: [1.0, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4],
  T: 6.5,
};
const RING_CLEAR = 0.3;     // it must miss every other head by at least this
const RING_SELF_FROM = 0.4; // s: from then on it must miss the thrower too...
const RING_SELF = 0.85;     // ...until this much of its lap (one moon)
const RING_SELF_MULTI = 3;  // ...until this many s (a system of moons); then it must clear
const RING_DUCK = 0.05;     // ...us ducked by this much (we duck when it comes back)
const RING_BAND = 0.2;      // ...anywhere within this angle (rad) of our spot
const RING_NOTICE = 0.98;   // chance a bot remembers its (or a teammate's) ring ball coming back
const RING_GAP = [1.2, 0.8]; // s (+ up to) before the next throw after a ring throw (x1.5 for two bots)
const LONE_OPEN = 5;        // a bot alone on its moon (Pebble, Spinner) opens with this many more
const LONE_BREATH = 2.5;    // ...and aims at nobody for this much longer (s) while it does
const EASE_WON = 0.25;      // effort lost per round the bots have won this duel
const PUSH_LOST = 0.05;     // effort gained per round they have lost
const ERR_DEG = 12;         // aim noise at effort 0 (deg, on top of 1.5), x the style's aimErr
const ERR_SPEED = 0.14;     // speed noise at effort 0 (fraction, on top of 0.015)
const NOTICE = [0.25, 0.65]; // chance to notice an incoming ball at effort 0 and 1 (+ style)
// With two bots against you, each is lazier: you have to knock out both to win a round.
const CROWD = 2.0;          // x the pause between throws
const CROWD_NOTICE = 0.1;   // less chance to notice an incoming ball

// Pressure (#54): from round 2, bots facing a player who stands and waits stop being
// scenery. It rises with the time since the player last threw (or GO): from PRESS_FROM s to
// full at PRESS_FULL s; and, more slowly, with the round's length (LONG_FROM..LONG_FULL s,
// up to LONG_MAX). Pressure means effort up (the comeback's easing off fades out), shorter
// gaps, and walking in on a kid across the moon. Wind-ups stay as long as ever, so every
// throw can still be read. A player who keeps throwing (the novice: every 3.5-6.5 s)
// mostly meets the old bots.
const PRESS_FROM = 3.5;
const PRESS_FULL = 7;
const LONG_FROM = 15, LONG_FULL = 30, LONG_MAX = 0.6;
const PRESS_EFFORT = 0.6;   // effort added at full pressure
const PRESS_PACE = 0.5;     // x the pause between throws at full pressure
const PRESS_NEAR = 1.3;     // rad: a bot under pressure walks towards a kid further round its moon than this
// Idle players (#58): in any round, round 1 included, a player who hasn't thrown since GO
// brings full pressure from IDLE_FROM to IDLE_FULL s after GO (the novice's first throw comes
// by 4.5 s), and one who has gone quiet for R1_FROM..R1_FULL s since a throw (the novice
// throws again within 6.5 s). That pressure (Bot.straight > CAREFUL) makes a bot play it straight: no
// lobs, warm-ups or ring throws, it watches its own balls come back (OWN_CAREFUL) and doesn't
// jump into the halo. Standing still and waiting is never the way to win.
const IDLE_FROM = 4.5, IDLE_FULL = 5.5;
const R1_FROM = 7, R1_FULL = 10;
const CAREFUL = 0.5;
const OWN_CAREFUL = 0.97;   // chance to notice its own (or a teammate's) ball under pressure
// The same throw again and again (#58): pressure from SPAM_FROM repeats in a row, full at
// SPAM_FULL, and a ball of the player's is seen coming at least SPAM_NOTICE of the time.
const SPAM_FROM = 2, SPAM_FULL = 3, SPAM_NOTICE = 0.92;   // (#64: 0.85; the spammer's free rounds went too)
const SPAM_DIFF = 0.4;      // #78: the difficulty a spammer meets at least (Pebble's before #78)
const SPAM_DIFF_FROM = 4, SPAM_DIFF_FULL = 6;   // #78: ...from this many repeats in a row, full at this many
const GENTLE_RETRY = 0.2;   // #78: s until a gentle bot tries again when no throw of its misses everyone
const KEEP_APART = 2.5;     // surface units: a bot never walks nearer another kid than this
// #64: ...nor nearer the player than this (a tester saw Mabel walk up to point blank on
// Newton's Mountain): a duel is thrown across the moon, not handed over.
const KEEP_FAR = 6;
// #74 (playtest 7, Double Moon): Pip and Dex stood on one spot, their tags merged, and on a
// phone Pip stood in the neck right by you. Two bots keep KEEP_BOTS apart (was KEEP_APART),
// and on a moon with a neighbour no bot walks into the NECK (rad either side of the point
// facing the other moon): they keep to the far moon's far side.
export const KEEP_BOTS = 4;
export const NECK = 1.0;
const BOTS_AHEAD = 0.15;    // s
// #64: a bot whose knockout would end the round (the last one standing) always watches its
// own and its teammates' balls come back, and plans the dodge (Bot.ownDodge): unearned rounds
// (a tester won Pebble 2:0 with no hits, Mabel twice by her own) stay rare; a first bot
// down on a two-bot moon still takes the funny ones.
const LAST_OWN = 1;
const LAST_LOOK = 1.6;      // s it looks ahead for them (others: THREAT_T)
const HALO_LOOK = 1.2;     // s ahead a careful bot looks for a halo ball over it before a jump
// #72: ...and before it does anything (Bot.guard), it flies every ball of its own side's
// against what it is about to do (stand, walk, duck, jump, hop) for GUARD_T s: a jump into
// its own ball, or a step into one, becomes a duck or a step aside that clears it. (bot-check
// found ~2 in 3 of the rounds won by the bots' own snowballs ended with the bot in the air.)
const GUARD_T = 1.6;
const GUARD_DT = 1 / 60;
const GUARD_N = Math.ceil(GUARD_T / GUARD_DT);
const GUARD_PAD = 0.12;    // a near miss counts as a hit
const GUARD_SOON = 0.6;    // s: a hit sooner than this is ducked first, a later one walked from first
const CLEAR_DIST = 2.2;    // game.js: a ball can't hit its thrower until it has been this far away
// #68: a dare (Bot.update) is under a halo of DARE_HALO+ balls, as one comes over in DARE_LOOK s
// (about when a jump is near its top).
export const DARE_HALO = 4;
const DARE_LOOK = [0.25, 0.75];
const DARE_ROUND = 2;      // no dares in round 1: its halo is what round 2 starts with (ring-check's #33 targets)
const DARE_FROM = 3;       // s after GO (the carried-over balls' grace is long over)
const DARE_DECIDER = 3;    // x the dare in round 3 on: the halo is at its thickest, and it decides
const DARE_AIR = 1.4;      // s a dare's jump may take: never with the stall's throw due before it lands
const DARE_CLEAR = DARE_AIR + 0.6;  // s no ball of our side's may come by after a dare's take-off
// #78: a gentle moon's (Pebble's) opening throws: tries at a throw that misses everyone standing,
// and by how much (units) it must.
const GENTLE_TRIES = 12;
const GENTLE_PAD = 0.9;

// Reading the player (see Bot.watch): bots facing a player who keeps moving try harder.
const READ = 0.8;           // effort added against a player on the move >= 40% of the time
const MOBILE_T = 6;         // s of play the read averages over
const reads = new WeakMap(); // game -> { mobile, time }
const readOf = (g) => { let r = reads.get(g); if (!r) reads.set(g, r = { mobile: 0, time: g.time }); return r; };

const clamp01 = (x) => Math.max(0, Math.min(1, x));
/**
 * #74: how far round its moon (rad, signed the way theta goes) kid k is from the neck, the
 * point of its moon facing the nearest other moon. bot-check holds the bots out of NECK.
 */
export function neckOff(g, k) {
  const b = g.bodyOf(k);
  let o = null, od = Infinity;
  for (const q of g.bodies) {
    if (q === b) continue;
    const d = (q.x - b.x) * (q.x - b.x) + (q.y - b.y) * (q.y - b.y);
    if (d < od) { od = d; o = q; }
  }
  return angleDelta(g.kidAngle(k), Math.atan2(o.y - b.y, o.x - b.x));
}

/**
 * A dodge decision as Bot.decided keeps it: every one in the same shape (#72: a dozen shapes
 * of them kept throwing scanThreats out of optimized code, "wrong map", and unoptimized its
 * float maths allocated ~50 KB a frame: perf-check's budget).
 */
const plan = (o) => ({
  act: o.act, t: o.t, dir: o.dir ?? 0, lead: o.lead ?? null, hh: o.hh ?? 0,
  high: !!o.high, long: !!o.long, hold: !!o.hold, lastPlan: !!o.lastPlan, ring: !!o.ring, early: !!o.early, steep: !!o.steep,
});

function gauss() {
  return (Math.random() + Math.random() + Math.random() - 1.5) * 1.414;
}

// The bots' look-ahead flies its own scratch particles with its own copy of physics.js's
// velocity Verlet. physics.js's verlet also steps the game's balls, which take many shapes
// (halo, ring, lap counts): its stores go generic and box every number, and inlined into the
// aim search that was ~100 KB of garbage a frame (perf-check). These only ever see a Probe.
class Probe { constructor() { this.x = 0.5; this.y = 0.5; this.vx = 0.5; this.vy = 0.5; this.ax = 0.5; this.ay = 0.5; } }
function probeAccel(p, bodies) {
  let ax = 0, ay = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i], dx = p.x - b.x, dy = p.y - b.y, r2 = dx * dx + dy * dy, q = -b.gm / (r2 * Math.sqrt(r2));
    ax += q * dx; ay += q * dy;
  }
  p.ax = ax; p.ay = ay;
}
function probeStep(p, bodies, dt) {
  const h = dt * 0.5;
  p.vx += p.ax * h; p.vy += p.ay * h;
  p.x += p.vx * dt; p.y += p.vy * dt;
  probeAccel(p, bodies);
  p.vx += p.ax * h; p.vy += p.ay * h;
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
    this.slice = 2.5;           // ms of aim search per frame (film mode: Infinity, one frame)
    this.ringBalls = new Set();
    // #72: every field a Bot ever has, here and in this order, so every Bot has one shape (fields
    // added later, in different orders per bot, kept throwing scanThreats out of optimized
    // code: perf-check's allocation budget). Fractions start as fractions (Probe's reason).
    this.aimJob = null; this.primed = false; this.aimFrom = 0.5; this.throws = 0; this.lobs = 0;
    this.aimAt = 0.5; this.lastAim = 0.5; this.nextRing = false; this.stall = false; this.ringJob = false; this.rings = 0;
    this.probe = new Probe(); this.probe2 = new Probe(); this.probe3 = new Probe(); this.probe4 = new Probe();
    this.sp = new Probe(); this.th = { x: 0.5, y: 0.5 };
    this.ownBody = null; this.ownMoon = null; this.spinC = 0.5; this.spinS = 0.5;
    this.gx = new Float64Array(4 * GUARD_N); this.gy = new Float64Array(4 * GUARD_N);
    this.gk = new Int8Array(4); this.gc = new Int8Array(4); this.gcl = new Int8Array(4); this.gn = 0;
    this.guardAt = 0.5; this.guardAway = 1;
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
    const g = this.game;
    if (this.kid.isPlayer) return this.skill ?? g.difficulty;
    const rf = this.readFrac, pr = this.pressure;
    // #79: in Snowball Storm the waves set the pace (storm.js difficulty): no reading the
    // player and no easing off, so a better player scores more (storm-check).
    if (g.storm) return Math.max(-0.6, Math.min(1, g.difficulty + PRESS_EFFORT * pr));
    // #78: an easy moon (Pebble's -0.45) is easy for a player who plays; one who repeats one
    // drag over and over (SPAM_DIFF_FROM repeats on, full by SPAM_DIFF_FULL: a newcomer's
    // two or three alike don't count) meets at least SPAM_DIFF.
    const n = g.playerRepeats || 0, sp = Math.max(0, Math.min(1, (n - SPAM_DIFF_FROM + 1) / (SPAM_DIFF_FULL - SPAM_DIFF_FROM + 1)));
    const d = g.difficulty + Math.max(0, SPAM_DIFF - g.difficulty) * sp;
    // Below 0 is allowed: aim noise keeps growing, so easing off still works on the easy moons.
    return Math.max(-0.6, Math.min(1, d + READ * rf - EASE_WON * g.score.bot * (1 - rf) * (1 - pr) + PUSH_LOST * g.score.player + PRESS_EFFORT * pr));
  }

  /**
   * 0..1 (see PRESS_* and IDLE_*; 0 for the player's own bot in the checks): from round 2 on
   * with the time since the player's last throw and the round's length; in every round with
   * no throw from the player since GO; in round 1 with a long quiet.
   */
  get pressure() {
    const g = this.game;
    if (this.kid.isPlayer || g.state !== 'play' || g.round < 2) return this.straight;
    return Math.max(this.straight, clamp01((g.playerQuietT - PRESS_FROM) / (PRESS_FULL - PRESS_FROM)),
      LONG_MAX * clamp01((g.roundElapsed - LONG_FROM) / (LONG_FULL - LONG_FROM)));
  }

  /**
   * 0..1, the part of the pressure that makes a bot play it straight (#58): no throw from
   * the player since GO, a long quiet (R1_*, any round), or the same throw again (spamRead).
   * A player who keeps throwing different throws (the novice) never brings it.
   */
  get straight() {
    const g = this.game;
    if (this.kid.isPlayer || g.state !== 'play') return 0;
    const idle = g.playerThrows === 0 ? clamp01((g.roundElapsed - IDLE_FROM) / (IDLE_FULL - IDLE_FROM)) : 0;
    return Math.max(idle, clamp01((g.playerQuietT - R1_FROM) / (R1_FULL - R1_FROM)), this.spamRead);
  }

  /**
   * 0..1: the player keeps throwing the same throw (Game.playerRepeats, #58): from
   * SPAM_FROM repeats in a row to full at SPAM_FULL. The bots have seen that one before.
   */
  get spamRead() {
    const n = this.game.playerRepeats || 0;
    return Math.max(0, Math.min(1, (n - SPAM_FROM + 1) / (SPAM_FULL - SPAM_FROM + 1)));
  }

  /** Under enough pressure to play it straight (see CAREFUL). */
  get careful() { return this.straight > CAREFUL; }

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
    const pr = this.pressure;
    if (g.storm) return (g.bots.length > 1 ? CROWD : 1) * (1 - (1 - PRESS_PACE) * pr);   // #79: as effort
    return (1 + 0.5 * g.score.bot * (1 - rf) * (1 - pr)) * (1 - 0.1 * g.score.player) * (1 - 0.3 * rf) * (g.bots.length > 1 ? CROWD : 1) *
      (1 - (1 - PRESS_PACE) * pr);
  }

  reset() {
    this.aimJob = null;
    this.primed = false;
    // A breather at round start: the bot never throws at anyone in the first QUIET s after
    // "go", and its opening throws are slow high lobs you can see coming.
    this.aimFrom = QUIET + Math.random() * 0.8 + this.index * 1.5;
    this.throws = 0;
    this.lobs = this.game.round === 1 ? (this.game.level.lobs ?? 1) : 0;
    // A bot that doesn't lob gives the breather as time instead: ~1.6 s per lob.
    if (!this.play.lobs) { this.aimFrom += 1.6 * this.lobs; this.lobs = 0; }
    // A bot alone on its moon opens the ring by itself: a longer breather for it (round 1:
    // after it, pressure, #54).
    if (this.play.ringOpen && this.game.bots.length === 1 && this.game.round === 1) this.aimFrom += LONE_BREATH;
    // Ring throws go over everyone's head: a bot that opens with them starts soon after "go".
    // (Not before its whole wind-up has played.)
    const pre = this.play.windup + this.play.ready;
    this.throwT = this.play.ringOpen ? Math.max(RING_FROM, pre) + Math.random() * 0.5 + this.index * 0.8 : this.aimFrom;
    // Aimed throws keep their own clock (aimAt, s into the round): ring throws come in the
    // gaps between them and never put one off.
    this.aimAt = this.aimFrom;
    this.nextRing = !!this.play.ringOpen;
    this.kid.windup = 0;
    this.decided.clear();
    this.duckT = 0;
    this.walkT = 0;
    this.stall = false;
    this.ringJob = false;
    this.rings = 0;             // ring throws this round
    this.ringBalls = new Set();   // ids of our own ring throws (we know they come back)
  }

  /**
   * Chance the next throw is a ring throw: the style's first ringOpen throws of a round
   * always are, then its ringEarly chance for the round's first EARLY s, then its ring chance.
   */
  get ringChance() {
    const g = this.game, pl = this.play;
    const open = (pl.ringOpen ?? 0) + (pl.ringOpen && g.bots.length === 1 ? LONE_OPEN : 0);
    if (this.rings < open) return 1;
    return (g.roundElapsed < EARLY ? pl.ringEarly : pl.ring) ?? 0;
  }

  /** The bot that breaks a stall: the first one standing. */
  get stallBreaker() { return !this.kid.isPlayer && this.game.bots.find((b) => !b.ko) === this.kid; }

  update(dt) {
    this.steer(dt);
    this.guard();
  }

  steer(dt) {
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
    let act = null, hold = false, plan = null, planMove = 0, planT = Infinity, actT = Infinity;
    for (const [id, d] of this.decided) {
      d.t -= dt;
      if (d.t < -1) { this.decided.delete(id); continue; }
      // A known ring ball coming: stand still for it, so it comes where we planned to duck.
      // (#64: the last bot's plan only for its last moments: still for longer, it is a target.)
      if ((d.ring || (d.hold && d.t < Math.max(d.lead ?? 0, 0.5) + 0.1)) && d.t > -0.5) hold = true;
      let a = null;
      if (d.act === 'jump' && d.t <= (d.lead ?? (d.early ? 0.45 : 0.2)) && d.t > -0.2) a = d.early ? 'hop' : 'jump';
      if (d.act === 'duck' && d.t <= (d.long ? 0.5 : 0.18) && d.t > (d.long ? -0.5 : -0.25)) a = 'duck';
      if (d.act === 'walk' && d.t > -0.2) {
        if (!this.crowded(d.dir)) { if (d.lastPlan) planMove = d.dir; else c.move = d.dir; }
        // #64: the way out is blocked (a kid ahead): duck under it or jump it instead.
        else if (d.t <= 0.2) a = d.high ? 'duck' : 'jump';
      }
      if (!a) continue;
      // #64: the last bot's plan for its own side's ball beats a dodge of a ball that comes later.
      if (d.lastPlan) { if (d.t < planT) { plan = a; planT = d.t; } }
      else { if (a !== 'duck' || !act) act = a; actT = Math.min(actT, d.t); }
    }
    if (plan && planT <= actT) act = plan;
    if (planMove && !act) c.move = planMove;
    // Playing it straight, a bot doesn't jump into the halo: it ducks instead.
    // (#64: not instead of the last bot's planned jump over its own side's ball: that ball is
    // sure, the halo maybe.)
    if (act === 'jump' && !(plan && act === plan) && this.careful && this.haloOver()) act = 'duck';
    // #64: nor does the last one standing jump or hop into a ball of its own side's overhead.
    const last = !k.isPlayer && g.bots.every((o) => o === k || o.ko);
    if ((act === 'jump' || act === 'hop') && !plan && last && this.ownOver(act === 'hop')) act = 'duck';
    if ((act === 'jump' || act === 'hop') && k.alt <= 0) { c.jump = true; c.hop = act === 'hop'; }   // Pip's far-too-early panic: a short low flinch
    if (act === 'duck') c.duck = true;
    if (act || c.move || hold) { k.windup = 0; return; }

    // --- A dare (#68): under a thick halo (DARE_HALO+ balls), a bot not playing it straight
    // now and then jumps up into it as a ball comes over (the style's `dare` per s).
    // A little under half the time it reaches one: THE HALO! (In ~14 live sessions nobody
    // had seen one.)
    const pl = this.play;
    // (Only the last bot standing: alone on its moon, or once the other is down; and never
    // with a ball of its side's coming by in the jump's time (sideNear). A bot in the air
    // can't dodge, and dares under them doubled the rounds won by the bots' own snowballs,
    // which bot-check holds rare. Not while it aims or winds up, nor with the stall's throw
    // due before it lands; not in round 1 or a round's first DARE_FROM s. Never when behind:
    // it shows off when it can afford to, so a drop levels the duel rather than handing a
    // leading player the win (Spinner was a walkover). Its random draw comes last.)
    if (pl.dare > 0 && !g.level.gentle && last && k.alt <= 0 && !this.careful && g.round >= DARE_ROUND && g.score.bot >= g.score.player &&
        g.roundElapsed > DARE_FROM && !this.aimJob && !(k.windup > 0) && STALL - STALL_LEAD - g.quietT > DARE_AIR + 0.4 &&
        g.haloCount() >= DARE_HALO && this.haloOver(...DARE_LOOK) && !this.sideNear(DARE_CLEAR) &&
        Math.random() < pl.dare * (g.round >= 3 ? DARE_DECIDER : 1) * dt) {
      c.jump = true; c.hop = false;
      k.windup = 0;
      g.emit('dare', { kid: k });
      return;
    }

    // --- Nerves (Pip): little hops around near misses (a ball close by that won't hit; one
    // that will is the dodge's business), and a yelp now and then.
    if (pl.hop > 0) {
      this.hopT -= dt;
      const h = g.headPos(k);
      const near = g.balls.some((b) => !b.ghost && !b.title && !b.halo && b.owner !== k && !this.decided.has(b.id) &&
        (b.x - h.x) ** 2 + (b.y - h.y) ** 2 < 49);
      if (near && this.hopT <= 0 && k.alt <= 0 && Math.random() < pl.hop * dt * 4 && !(last && this.ownOver(true))) {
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
      // Under pressure, close in on a kid across the moon (a lob over half the moon rarely
      // lands; from nearer it does, and you see them coming).
      // (No random draw without pressure: round 1 plays exactly as before, seeded runs too.)
      const tg = this.tgt, pr = this.pressure;
      if (pr > 0 && tg && !tg.ko && tg.bi === k.bi && Math.random() < pr) {
        const to = angleDelta(g.kidAngle(k), g.kidAngle(tg));
        if (Math.abs(to) > PRESS_NEAR) this.walkDir = Math.sign(to);
      }
      this.walkT = 0.4 + Math.random() * 1.2;
    }
    // Playing it straight (#58): the breather is over (the first aimed throw comes after one
    // wind-up), and no more ring throws.
    if (this.careful) {
      const now = g.roundElapsed, lead = pl.windup + pl.ready;
      this.nextRing = false;
      // (Never inside the round's QUIET s: the breather stands.)
      const first = Math.max(QUIET + 0.05, now + lead);
      if (this.throws === 0 && this.aimAt > first) this.aimAt = this.aimFrom = first;
      // A gap set before the pressure came is cut to what it would be now.
      else if (this.throws > 0) this.aimAt = Math.min(this.aimAt, Math.max(now + lead, this.lastAim + (GAP - 1.5 * this.effort) * pl.gap * this.pace));
      if (this.throwT > this.aimAt - now) this.throwT = Math.max(0, this.aimAt - now);
    }
    this.throwT -= dt;
    // Nobody has thrown for a while: the first bot standing throws by STALL s.
    if (this.stallBreaker) {
      const left = STALL - STALL_LEAD - g.quietT;
      if (left < this.throwT) { this.throwT = Math.max(0, left); this.stall = true; }
    }
    // Before a throw: stop (a "ready" beat for Dex), maybe hop (Pip), then a visible
    // wind-up of the style's length (k.windup 0..1, read by the renderer).
    const wind = pl.windup, pre = wind + pl.ready;
    if (this.throwT > pre) c.move = this.walkDir;
    // Never onto another kid's spot (#58): stop short of anyone ahead on our moon.
    if (c.move && this.crowded(c.move)) c.move = 0;
    else if (!this.primed) {
      this.primed = true;
      if (k.alt <= 0 && Math.random() < pl.preJump && !(last && this.ownOver(true))) { c.jump = true; c.hop = true; }
    }
    k.windup = this.throwT < wind ? Math.min(1, (wind - this.throwT) / (0.8 * wind)) : 0;

    // --- Throw (stand still for a beat first). Aiming runs a few ms per frame.
    if (this.throwT <= 0 && k.alt <= 0 && Math.abs(k.vTheta) < 0.05 && g.canThrow(k)) {
      // Round 1's first two throws are warm-ups: easy to see, loose on purpose. The lobs
      // and warm-ups are for a player who stands still; one already on the move gets none.
      const easy = this.readFrac < 0.5 && !this.careful;
      const warmup = easy && g.round === 1 && this.throws < 2;
      const lob = easy && this.throws < this.lobs;
      const now = g.roundElapsed;
      if (!this.aimJob) {
        // A stall in the breather is broken with a ring throw, after it with an aimed one.
        // Otherwise a ring throw if one is wanted and there is still room before aimAt.
        // (#78: none in a gentle moon's opening seconds: one bumped off another ball came down
        // on a jumping kid; nothing but lobs that miss there.)
        this.ringJob = !this.gentleNow && (this.stall ? now < this.aimFrom : this.nextRing && now < this.aimAt);
        this.aimJob = this.ringJob ? this.ringAim() : this.aim(diff, lob, warmup);
      }
      const until = performance.now() + this.slice;
      let r = { done: false };
      // No aimed throw before aimAt (the breather, then the gap since the last): wait for it,
      // standing. A stall-breaker's throw doesn't wait.
      if (!this.ringJob && !this.stall && now < this.aimAt) { this.aimJob = null; this.throwT = this.aimAt - now; }
      else do r = this.aimJob.next(); while (!r.done && performance.now() < until);
      if (r.done && !r.value && this.ringJob) {
        // No ring throw from here (a mountain in the way): an ordinary one, from next frame.
        this.ringJob = false;
        this.aimJob = this.aim(diff, lob, warmup);
      } else if (r.done && !r.value && this.gentleNow) {
        // #78: no gentle throw that misses everyone from here yet: try again in a moment
        // (not a whole gap later: a stall's throw stays due; ring-check, no 6 s without one).
        this.aimJob = null;
        this.throwT = GENTLE_RETRY;
      } else if (r.done) {
        this.aimJob = null;
        const ball = r.value ? g.throwBall(k, r.value.dx, r.value.dy, r.value.speed) : null;
        if (ball && this.ringJob) { ball.ring = true; this.ringBalls.add(ball.id); this.rings++; }
        if (!this.ringJob) this.throws++;     // lobs and warm-ups count aimed throws
        k.windup = 0;
        this.primed = false;
        // A ring throw aims at nobody: it comes between the aimed throws, not instead of one.
        // After an aimed throw the next is due a gap later; a ring throw wanted meanwhile
        // goes in that gap if it fits (a wind-up's room to spare), else after the aimed one.
        if (!this.ringJob) { this.lastAim = now; this.aimAt = now + (GAP - 1.5 * diff + Math.random() * 0.9) * pl.gap * this.pace; }
        this.nextRing = Math.random() < this.ringChance;
        const ringGap = (RING_GAP[0] + Math.random() * RING_GAP[1]) * (g.bots.length > 1 ? 1.5 : 1);
        const fits = now + ringGap + pl.windup + pl.ready < this.aimAt;
        this.throwT = this.nextRing && fits ? ringGap : Math.max(0, this.aimAt - now);
        this.stall = this.ringJob = false;
      }
    }
  }

  /**
   * Another kid standing on our moon ahead of us, the way dir goes, within KEEP_APART
   * (surface units), or within KEEP_FAR if it is the player and we are a bot (#64).
   */
  crowded(dir) {
    const g = this.game, k = this.kid, a = g.kidAngle(k), r = g.groundR(k);
    for (const o of g.kids) {
      if (o === k || (o.ko && !o.getUp) || o.bi !== k.bi) continue;   // (#96: down for free: up again here)
      const bots = !k.isPlayer && !o.isPlayer;
      // #74: two bots measure at the lower ground of the two (one on a summit counted its
      // own long way round), and look BOTS_AHEAD s on at how fast they close (both walking
      // in stopped short by a step, then slid on to ~3.4).
      // #78: a bot keeps off the player the same way (on the Mountain, from the summit,
      // Dex's KEEP_FAR at its own high ground came to 4.6 at yours).
      const rr = bots || o.isPlayer ? Math.min(r, g.groundR(o)) : r;
      const d = angleDelta(a, g.kidAngle(o)) * rr;
      const closing = bots ? Math.max(0, (k.vTheta - o.vTheta) * Math.sign(d)) * rr * BOTS_AHEAD : 0;
      const near = k.isPlayer ? KEEP_APART : o.isPlayer ? KEEP_FAR : KEEP_BOTS;
      if (Math.sign(d) === Math.sign(dir) && Math.abs(d) - closing < near) return true;
    }
    // #74: nor into the neck between two moons (walking out of it is fine).
    if (!k.isPlayer && g.bodies.length > 1) {
      const off = neckOff(g, k);
      if (Math.abs(off) < NECK && Math.sign(off) === Math.sign(dir)) return true;
    }
    return false;
  }

  /**
   * A halo ball passes over us within the next HALO_LOOK s, close enough for a jump to meet
   * it (its angle round our moon near ours, and in a jump's reach: Game's HALO_REACH).
   */
  haloOver(from = 0, to = HALO_LOOK) {
    const g = this.game, k = this.kid, body = g.bodyOf(k), a = g.kidAngle(k), top = g.groundR(k) + HALO_REACH + 0.5;
    const C = g.lapCenter;
    for (const b of g.balls) {
      if (!b.halo || b.ghost) continue;
      // It circles the lap centre (Game.stepHalo), at its lane once risen.
      const h = b.halo, r = Math.hypot(b.x - C.x, b.y - C.y), w = h.dir * Math.sqrt(h.gm / (r * r * r));
      for (let t = from; t <= to; t += 0.1) {
        const q = h.a + w * t, x = C.x + Math.cos(q) * r - body.x, y = C.y + Math.sin(q) * r - body.y;
        if (Math.hypot(x, y) < top && Math.abs(angleDelta(a + body.spin * t, Math.atan2(y, x))) < 0.35) return true;
      }
    }
    return false;
  }

  /**
   * #64: the last bot standing's dodge of its own (or a teammate's) ball, which meets our
   * standing hitbox hitH over the snow: a long duck if ducking clears it; else a jump timed
   * so we are high enough when it comes (lead: s before the hit to take off; a jump takes
   * ~1 s to its top on Big Slow, so the usual 0.2 s lead met it on the way up); and we
   * stand still for it (hold), so it comes when and where we planned. One coming down on us
   * (steep) is walked out from under, back the way it came, if there is time.
   */
  ownDodge(hitT, hitH, ball, steep) {
    const g = this.game, k = this.kid, b = g.bodyOf(k), r = ball.r;
    // (Crossing our axis low, it is coming down on us too: the feet, after the head.)
    if ((steep || hitH < 1.0) && hitT > 0.3) {
      const f = g.frame(k), along = ball.vx * f.tx + ball.vy * f.ty;
      let dir = along > 0 ? -1 : 1;
      if (this.crowded(dir)) dir = -dir;
      if (!this.crowded(dir)) return { act: 'walk', dir, t: hitT, high: false, lastPlan: true, steep: true };
    }
    // A ball over the ducked head (1.55 + r) is ducked; anything lower is jumped (a jump's
    // 2.1 clears up to ~1.9, so between them both just work), timed to be high enough then.
    if (hitH > KID.duckY + KID.duckR + r + 0.02) return { act: 'duck', t: hitT, long: true, hold: true, lastPlan: true };
    const grav = b.gm / (g.groundR(k) ** 2), v0 = g.level.jumpV * Math.sqrt((b.gm / (b.r * b.r)) / g.level.g);
    const top = (v0 * v0) / (2 * grav), need = Math.min(0.999 * top, hitH + r + 0.02 - (KID.bodyY - KID.bodyR));
    const up = (v0 - Math.sqrt(v0 * v0 - 2 * grav * need)) / grav, apex = v0 / grav;
    const down = apex + Math.sqrt((2 * (top - need)) / (KID.fallMul * grav));
    return { act: 'jump', t: hitT, lead: (up + down) / 2, hold: true, lastPlan: true, hh: hitH };
  }

  /**
   * #68: a ball of the bots' side (not the halo, not a ghost) comes by within `ahead` s
   * anywhere a jumping kid could be: from the snow to a jump's top, near our angle. A dare
   * leaves us in the air for that long, unable to dodge it.
   */
  sideNear(ahead) {
    const g = this.game, k = this.kid, body = g.bodyOf(k), a = g.kidAngle(k), ground = g.groundR(k);
    const hi = ground + KID.headY + KID.headR + BALL_R + 2.1 + 0.5;
    const p = (this.probe3 ||= new Probe());
    for (const b of g.balls) {
      if (b.halo || b.ghost || b.owner.isPlayer) continue;
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      for (let t = 0; t < ahead; t += AIM_DT * 2) {
        probeStep(p, g.bodies, AIM_DT * 2);
        const x = p.x - body.x, y = p.y - body.y, d = Math.hypot(x, y);
        if (d < hi && Math.abs(angleDelta(a + (body.spin || 0) * t, Math.atan2(y, x))) * d < 2.0) return true;
      }
    }
    return false;
  }

  /**
   * #64: a ball of our side's (not the halo) passes over us within `ahead` s, where a jump
   * would meet it: the last bot standing doesn't hop or jump into it.
   */
  ownOver(hop = false, ahead = 1.0) {
    const g = this.game, k = this.kid, body = g.bodyOf(k), a = g.kidAngle(k), ground = g.groundR(k);
    // Between what clears a standing head and what a jump (a hop: a quarter as high) reaches.
    const lo = ground + KID.headY + KID.headR + BALL_R, hi = lo + (hop ? KID.hop * KID.hop : 1) * 2.1 + 0.2;
    const p = (this.probe2 ||= new Probe());
    for (const b of g.balls) {
      if (b.halo || b.ghost || b.owner.isPlayer || this.decided.get(b.id)?.lastPlan) continue;   // (one we plan for is the plan's business)
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      for (let t = 0; t < ahead; t += AIM_DT * 2) {
        probeStep(p, g.bodies, AIM_DT * 2);
        const x = p.x - body.x, y = p.y - body.y, d = Math.hypot(x, y);
        if (d > lo && d < hi && Math.abs(angleDelta(a + (body.spin || 0) * t, Math.atan2(y, x))) * d < 1.2) return true;
      }
    }
    return false;
  }

  /**
   * #72: the last bot standing never steps, jumps or stands into a ball of its own side's
   * when something else it could do now clears it. What steer() chose this frame (in kid.ctrl)
   * is flown against every ball of ours for GUARD_T s (guardCost); if one meets us, the first
   * of the other moves that meets none (and no ball of the player's we noticed) replaces it.
   * If none does, the choice stands (a timed jump's plan may still clear it later).
   */
  guard() {
    const g = this.game, k = this.kid, c = k.ctrl;
    if (k.isPlayer || k.ko || g.state !== 'play' || k.alt > 0 || k.vAlt > 0) return;
    // (And a bot playing it straight, #58: it watches its own balls come back; a lob of its
    // own coming down is stepped from, not ducked. A first bot down on a two-bot moon facing
    // a player who plays still takes the funny ones.)
    if (!this.careful && !g.bots.every((o) => o === k || o.ko)) return;
    if (!this.guardPaths()) return;
    const want = c.jump ? (c.hop ? 'hop' : 'jump') : c.duck ? 'duck' : c.move ? 'walk' : 'stand';
    const wantDir = c.move;
    const cost = this.guardCost(want, wantDir);
    if (cost < 2) return;
    const soon = this.guardAt < GUARD_SOON;
    // A throw due now (a stall's above all: bots break one by STALL s) goes first if the ball
    // is not near yet; ducked or walking, a kid can't throw.
    if (!soon && (this.stall || (want === 'stand' && this.throwT <= 0))) return;
    const order = soon ? ['duck', 'stand', 'walk-', 'walk+', 'jump', 'hop'] : ['walk-', 'walk+', 'duck', 'stand', 'jump', 'hop'];
    // Away from where the ball meets us first: the way it is not going along the ground.
    const away = this.guardAway;
    for (const o of order) {
      const walk = o[0] === 'w';
      const dir = walk ? (o === 'walk-' ? -away : away) : 0;
      const act = walk ? 'walk' : o;
      if (act === want && dir === wantDir) continue;
      if (walk && this.crowded(dir)) continue;
      if (this.guardCost(act, dir) > 0) continue;
      c.jump = act === 'jump' || act === 'hop'; c.hop = act === 'hop';
      c.duck = act === 'duck';
      c.move = dir;
      k.windup = 0;
      return;
    }
  }

  /**
   * The paths of the balls guard() looks at, GUARD_T s ahead from now, into this.gx/gy (one
   * row of GUARD_N per ball); this.gk: 2 for our side's, 1 for a ball of the player's we
   * noticed. Returns the number with a ball of ours among them, else 0.
   */
  guardPaths() {
    const g = this.game, k = this.kid;
    let n = 0, ours = 0;
    const p = (this.probe4 ||= new Probe());
    for (const b of g.balls) {
      if (b.halo || b.ghost) continue;
      if (b.carried && g.graceT > GUARD_T) continue;
      const mine = !b.owner.isPlayer;
      if (!mine && (this.decided.get(b.id)?.act ?? 'none') === 'none') continue;
      if (!this.gx || this.gx.length < (n + 1) * GUARD_N) {
        const gx = new Float64Array((n + 4) * GUARD_N), gy = new Float64Array((n + 4) * GUARD_N), gk = new Int8Array(n + 4), gc = new Int8Array(n + 4);
        if (this.gx) { gx.set(this.gx); gy.set(this.gy); gk.set(this.gk); gc.set(this.gc); }
        this.gx = gx; this.gy = gy; this.gk = gk; this.gc = gc;
      }
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      const o = n * GUARD_N;
      let down = false;
      for (let i = 0; i < GUARD_N; i++) {
        if (!down) {
          probeStep(p, g.bodies, GUARD_DT);
          if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) down = true;
        }
        // (Once it is down, far away: it hits nobody.)
        this.gx[o + i] = down ? 1e9 : p.x; this.gy[o + i] = down ? 1e9 : p.y;
      }
      this.gk[n] = mine ? 2 : 1;
      this.gc[n] = b.owner === k && !b.cleared ? 1 : 0;   // ours, not yet clear of our head
      if (mine) ours++;
      n++;
    }
    this.gn = n;
    return ours;
  }

  /**
   * What doing `act` now ('stand', 'walk' the way dir goes, 'duck', 'jump', 'hop') for GUARD_T s
   * costs, by the paths of guardPaths(): 2 if a ball of ours meets us, else 1 if a noticed ball
   * of the player's does, else 0. Sets this.guardAt (s to the first meeting of ours) and
   * this.guardAway (-1/1: the way away from that ball's run along the ground).
   */
  guardCost(act, dir = 0) {
    const g = this.game, k = this.kid, body = g.bodyOf(k), spin = body.spin || 0, gm = body.gm;
    const bx = body.x, by = body.y, ground = g.groundR(k), n = this.gn, gx = this.gx, gy = this.gy;
    const jump = act === 'jump' || act === 'hop', duck = act === 'duck';
    // stepKid's moves: the walk's target speed (none ducked or in the air), a jump's take-off.
    let alt = 0, vAlt = jump ? g.level.jumpV * Math.sqrt((gm / (body.r * body.r)) / g.level.g) * (act === 'hop' ? KID.hop : 1) : 0;
    let a = g.kidAngle(k), w = k.vTheta;
    const target = act === 'walk' ? (dir * KID.walk) / ground : 0;
    const cl = (this.gcl && this.gcl.length >= n) ? this.gcl : (this.gcl = new Int8Array(n + 4));
    for (let j = 0; j < n; j++) cl[j] = this.gc[j];
    const rb = BALL_R + GUARD_PAD;
    let worst = 0;
    for (let i = 0; i < GUARD_N; i++) {
      const up = alt > 0 || vAlt > 0, acc = (up ? 10 : 40) * GUARD_DT;
      w += Math.max(-acc, Math.min(acc, target - w));
      a += (w + spin) * GUARD_DT;
      if (up) {
        vAlt -= (gm / ((ground + alt) ** 2)) * (vAlt < 0 ? KID.fallMul : 1) * GUARD_DT;
        alt += vAlt * GUARD_DT;
        if (alt <= 0) { alt = 0; vAlt = 0; }
      }
      const r0 = surfaceR(body, a) + alt, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j < n; j++) {
        const q = j * GUARD_N + i, dx = gx[q] - bx, dy = gy[q] - by;
        if (cl[j]) {
          // Ours, fresh from our hand: it can't hit us until it has been CLEAR_DIST from our head.
          const hx = dx - ca * (r0 + KID.headY), hy = dy - sa * (r0 + KID.headY);
          if (hx * hx + hy * hy > CLEAR_DIST * CLEAR_DIST) cl[j] = 0;
          continue;
        }
        let hit;
        if (duck && !up) {
          const ex = dx - ca * (r0 + KID.duckY), ey = dy - sa * (r0 + KID.duckY), rr = KID.duckR + rb;
          hit = ex * ex + ey * ey < rr * rr;
        } else {
          let ex = dx - ca * (r0 + KID.bodyY), ey = dy - sa * (r0 + KID.bodyY), rr = KID.bodyR + rb;
          hit = ex * ex + ey * ey < rr * rr;
          if (!hit) { ex = dx - ca * (r0 + KID.headY); ey = dy - sa * (r0 + KID.headY); rr = KID.headR + rb; hit = ex * ex + ey * ey < rr * rr; }
        }
        if (!hit) continue;
        if (this.gk[j] === 2) {
          this.guardAt = (i + 1) * GUARD_DT;
          // Its run along the ground here (from the step before): back the way it came.
          const p = i > 0 ? q - 1 : q + 1, along = ((gx[q] - gx[p]) * -sa + (gy[q] - gy[p]) * ca) * (i > 0 ? 1 : -1);
          this.guardAway = along > 0 ? -1 : 1;
          return 2;
        }
        worst = 1;
      }
    }
    return worst;
  }

  /** Predict each ball a little ahead; decide once per ball whether we notice it. */
  scanThreats(diff) {
    const g = this.game, k = this.kid;
    if (!g.balls.length) return;
    // Standing, unducked hitbox (where the ball would meet us if we did nothing).
    // Each circle as its angle and distance from the moon's centre, so they ride the moon's
    // spin (Spinner carries us ~4.5 units a second): body and head at the kid's angle, the
    // ground under it + their height (kidCircles' circles, without allocating: runs per frame).
    const body = g.bodyOf(k), ground = g.groundR(k), spin = body.spin || 0, ka = g.kidAngle(k);
    const circles = (this.threatCircles ||= [{ a: 0, d: 0, r: KID.bodyR }, { a: 0, d: 0, r: KID.headR }]);
    circles[0].a = circles[1].a = ka;
    circles[0].d = ground + KID.bodyY; circles[1].d = ground + KID.headY;
    const p = (this.probe ||= new Probe());
    // #64: the last bot standing (its knockout ends the round) watches like a careful one.
    const last = !k.isPlayer && g.bots.every((o) => o === k || o.ko);
    const careful = this.careful || last;
    for (const b of g.balls) {
      if (b.halo || b.ghost) continue;   // the halo hits nobody
      const seen = this.decided.get(b.id);
      // Playing it straight, a ball of ours (or a teammate's) we let go is looked at again.
      // #64: the last one standing plans its own side's balls afresh on every scan (a plan
      // made 1.6 s ahead goes stale: bumps, the moon's spin, our own steps).
      if (seen && !(careful && seen.act === 'none' && !b.owner.isPlayer) && !(last && !b.owner.isPlayer)) continue;
      if (b.owner === k && !b.cleared) continue;
      p.x = b.x; p.y = b.y; p.vx = b.vx; p.vy = b.vy; p.ax = b.ax; p.ay = b.ay;
      let hitT = -1, hitH = 0;
      // #64: the last bot standing looks further ahead for its own side's balls (a timed jump needs it).
      const lastOwn = last && !b.owner.isPlayer;
      const horizon = lastOwn ? LAST_LOOK : THREAT_T;
      for (let t = 0; t < horizon; t += AIM_DT) {
        probeStep(p, g.bodies, AIM_DT);
        if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) break;
        for (const c of circles) {
          const rr = c.r + b.r + 0.1, a = c.a + spin * t;
          if ((p.x - body.x - Math.cos(a) * c.d) ** 2 + (p.y - body.y - Math.sin(a) * c.d) ** 2 < rr * rr) { hitT = t; hitH = Math.sqrt((p.x - body.x) ** 2 + (p.y - body.y) ** 2) - ground; break; }
        }
        if (hitT >= 0) break;
      }
      if (hitT < 0) {
        // A plan for a ball that no longer comes at us goes (it was bumped away, or we moved).
        if (lastOwn && seen?.lastPlan && seen.t > 0.3) this.decided.delete(b.id);
        continue;
      }
      // #64: for the last bot's plan, the ball's height where it passes over our feet (it
      // touches the standing hitbox first at its edge, often higher or lower than that).
      let steep = false;
      if (lastOwn) {
        // Coming down on us more than across (a lob): no duck or jump gets under or over it.
        const ux = (p.x - body.x), uy = (p.y - body.y), ul = Math.hypot(ux, uy) || 1;
        const vr = (p.vx * ux + p.vy * uy) / ul, vt = (p.vx * -uy + p.vy * ux) / ul;
        steep = vr < 0 && -vr > Math.abs(vt);
        // (Closest in angle to our axis, within 0.5 s of first touching the hitbox.)
        let best = Infinity;
        for (let t = hitT; t < hitT + 0.5; t += AIM_DT) {
          const off = Math.abs(angleDelta(circles[0].a + spin * t, Math.atan2(p.y - body.y, p.x - body.x)));
          if (off < best) { best = off; hitH = Math.hypot(p.x - body.x, p.y - body.y) - ground; } else break;
          probeStep(p, g.bodies, AIM_DT);
          if (touchingBody(g.bodies, p.x, p.y, b.r * 0.6)) break;
        }
      }
      // Reaction: better bots notice more often. Own returning balls are noticed less
      // (they come from behind), which is where the funny self-hits come from.
      const own = b.owner === k;
      const pl = this.play;
      const crowd = g.bots.length > 1 && !k.isPlayer ? CROWD_NOTICE : 0;
      // A ring ball of ours, or a teammate's (bots see each other throw them): known to come
      // round at head height.
      const ring = own ? this.ringBalls.has(b.id) : !!b.ring && !b.owner.isPlayer && !k.isPlayer;
      let p0 = ring ? RING_NOTICE
        : Math.min(0.97, Math.max(0.1, (own ? 0.3 * pl.noticeOwn : NOTICE[0]) + (NOTICE[1] - NOTICE[0]) * diff + pl.notice - crowd));
      // Playing it straight (#58), a bot watches its own balls (and its teammates') come back.
      if ((own || !b.owner.isPlayer) && last) p0 = Math.max(p0, LAST_OWN);
      else if ((own || !b.owner.isPlayer) && this.careful) p0 = Math.max(p0, OWN_CAREFUL);
      // ...and the player's same throw again is no surprise.
      else if (b.owner.isPlayer && !k.isPlayer) p0 = Math.max(p0, SPAM_NOTICE * this.spamRead);
      if (Math.random() > p0) { this.decided.set(b.id, plan({ act: 'none', t: hitT })); continue; }
      let act;
      if (lastOwn) act = this.ownDodge(hitT, hitH, b, steep);
      else if (ring && hitH > KID.duckY + KID.duckR + b.r) {
        // A ring ball back round at head height: duck under it, early and for long, as we
        // may be walking into it (and stand still for it: see update).
        act = { act: 'duck', t: hitT, long: true, ring: true };
      } else if (ring) {
        // One that comes round lower (a bump on the way knocked it down): jump it. (Walking
        // along a flat ball's path only puts the hit off.)
        act = { act: 'jump', t: hitT, ring: true };
      } else if (pl.dodge === 'panic') {
        // Pip never walks away: ducks under a high ball, jumps a low one, and a third of the
        // time jumps far too early, whatever the height.
        const high = hitH > KID.duckY + KID.duckR + b.r - 0.05;
        act = Math.random() < 0.35 ? { act: 'jump', t: hitT, early: true } : high ? { act: 'duck', t: hitT } : { act: 'jump', t: hitT };
      } else if (hitT > 0.55 && pl.dodge !== 'duck') {
        // Plenty of time: walk out of the way, away from where it comes from.
        const f = g.frame(k);
        const along = b.vx * f.tx + b.vy * f.ty;
        // (If the way is blocked, update falls back to a duck or a jump: `high`, #64.)
        act = { act: 'walk', dir: along > 0 ? 1 : -1, t: hitT, high: hitH > KID.duckY + KID.duckR + b.r - 0.05 };
      } else if (hitH > KID.duckY + KID.duckR + b.r - 0.05) {
        act = { act: 'duck', t: hitT };
      } else {
        act = { act: 'jump', t: hitT };
      }
      this.decided.set(b.id, plan(act));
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
    const p = this.sp || (this.sp = new Probe());     // one scratch particle, reused
    p.x = rel.x; p.y = rel.y; p.vx = rel.vx + dvx; p.vy = rel.vy + dvy;
    probeAccel(p, g.bodies);
    const th = this.th || (this.th = { x: 0, y: 0 });
    let minD2 = Infinity, minT = 0, selfRisk = false, cleared = false;
    // #72: our head and body ride the moon's spin while it flies (Spinner carries us ~0.45 rad
    // a second: a throw back to where we stood missed us, one to where we would be didn't
    // count). Turned a step at a time about our moon's centre.
    const ob = this.ownMoon, cs = this.spinC, sn = this.spinS;
    let hx = own.x - ob.x, hy = own.y - ob.y, ox = this.ownBody.x - ob.x, oy = this.ownBody.y - ob.y;
    // Past maxT only our own head counts (#58): a high lob can take longer to come down on us.
    const until = Math.max(maxT, SELF_T);
    for (let t = AIM_DT; t < until; t += AIM_DT) {
      probeStep(p, g.bodies, AIM_DT);
      if (touchingBody(g.bodies, p.x, p.y, BALL_R * 0.6)) break;
      let q = hx * cs - hy * sn; hy = hx * sn + hy * cs; hx = q;
      q = ox * cs - oy * sn; oy = ox * sn + oy * cs; ox = q;
      if (t >= maxT) {
        const sx = p.x - ob.x - hx, sy = p.y - ob.y - hy, bx = p.x - ob.x - ox, by = p.y - ob.y - oy;
        if (cleared && (sx * sx + sy * sy < 1.2 * 1.2 || bx * bx + by * by < 1.2 * 1.2)) { selfRisk = true; break; }
        continue;
      }
      // Target keeps walking as it is now (and rides its moon's spin).
      g.predictHead(tgt, t, 0.7, th);
      const ex = p.x - th.x, ey = p.y - th.y, d2 = ex * ex + ey * ey;
      if (d2 < minD2) { minD2 = d2; minT = t; }
      const sx = p.x - ob.x - hx, sy = p.y - ob.y - hy, ds2 = sx * sx + sy * sy;
      const bx = p.x - ob.x - ox, by = p.y - ob.y - oy, db2 = bx * bx + by * by;
      if (ds2 > 2.2 * 2.2) cleared = true;
      // Back on our head, or (#58) down on our body.
      else if (cleared && (ds2 < 1.2 * 1.2 || db2 < 1.2 * 1.2)) { selfRisk = true; break; }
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
    // (#96: one down for free is aimed at where it gets up: a knockdown is not cover.)
    if (!tgt || (tgt.ko && !tgt.getUp)) return null;
    const rel = g.release(k);
    const f = g.frame(k);
    const own = g.headPos(k);
    this.ownBody = g.kidPoint(k, KID.bodyY);
    const body = g.bodyOf(k);
    this.ownMoon = body;
    this.spinC = Math.cos((body.spin || 0) * AIM_DT); this.spinS = Math.sin((body.spin || 0) * AIM_DT);
    // Speeds relative to the local circular speed (a summit or a small moon differ).
    const vc = Math.sqrt(body.gm / Math.hypot(rel.x - body.x, rel.y - body.y));
    const vTop = g.bodies.length > 1 ? 1.4 : 1.25;
    // Sometimes go for a long flight (Around the World); those can come back on us.
    // On a summit, the long flat throw is the whole point.
    const onSummit = body.peak && Math.abs(angleDelta(g.kidAngle(k), body.peak.angle + body.rot)) < 0.12;
    const pl = this.play;
    const showOff = !lob && Math.random() < (onSummit ? Math.max(0.6, pl.showOff + 0.3) : pl.showOff);
    const maxT = showOff ? 6.5 : AIM_T;
    // Playing it straight (#58), any angle that gets there: a lob over half the moon rarely
    // does (Mabel's), a flat one round it does.
    const straight = !lob && !warmup && this.careful;
    // ...and never one that comes back on our own head; nor an opening lob (one so high it
    // comes back down on us is no throw at anyone).
    // #72: nor, for the last bot standing (its knockout ends the round), one that comes back
    // through its own spot: that round is the player's, unearned. (Round 1's warm-ups stay
    // loose: Mabel, alone on Pebble, is the last one standing from GO.)
    const last = g.bots.every((o) => o === k || o.ko);
    const selfCost = straight || lob || (last && !warmup) ? 100 : 4 * Math.max(0, diff);
    let best = null;
    for (const side of [-1, 1]) {
      const deg0 = lob ? 45 : showOff ? -4 : straight ? Math.min(pl.minDeg, -4) : pl.minDeg, deg1 = lob ? 76 : straight ? Math.max(pl.maxDeg, 60) : pl.maxDeg;
      for (let deg = deg0; deg <= deg1; deg += showOff ? 3 : lob ? 4 : 7) {
        if (showOff && deg > 14) break;
        const a = (deg * Math.PI) / 180;
        const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a);
        const dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
        const v0 = showOff ? vc * 0.98 : vc * (straight ? Math.min(pl.vMin, 0.45) : pl.vMin);
        for (let v = v0; v <= vc * vTop; v += vc * (showOff ? 0.03 : 0.08)) {
          const score = this.scoreThrow(rel, dx * v, dy * v, tgt, own, maxT, showOff ? 0.05 : 0.25, selfCost);
          if (!best || score < best.score) best = { score, deg, side, v };
          yield;
        }
      }
    }
    if (!best) return null;
    // Under pressure (#54) the bot takes a second look: a finer search round its best, so a
    // lob over the moon to a kid standing still finds them (the grid alone can step past it).
    if (this.pressure > 0 && !lob && !warmup) {
      const st = showOff ? 3 : 7, sv = vc * (showOff ? 0.03 : 0.08), c = best;
      for (let deg = c.deg - st; deg <= c.deg + st + 1e-9; deg += st / 4) {
        const a = (deg * Math.PI) / 180;
        const dx = f.tx * c.side * Math.cos(a) + f.ux * Math.sin(a);
        const dy = f.ty * c.side * Math.cos(a) + f.uy * Math.sin(a);
        for (let v = Math.max(vc * 0.2, c.v - sv); v <= Math.min(vc * vTop, c.v + sv) + 1e-9; v += sv / 4) {
          const score = this.scoreThrow(rel, dx * v, dy * v, tgt, own, maxT, showOff ? 0.05 : 0.25, selfCost);
          if (score < best.score) best = { score, deg, side: c.side, v };
          yield;
        }
      }
    }
    if (this.gentleNow) return yield* this.gentleThrow(best, diff, warmup);
    return this.noisy(best, diff, warmup);
  }

  /** #78: a gentle moon's opening seconds (levels.js gentle): this bot's aimed throws must miss. */
  get gentleNow() {
    const g = this.game;
    return !this.kid.isPlayer && !!g.level.gentle && g.roundElapsed < g.level.gentle;
  }

  /**
   * #78: on the teaching moon, in a round's first `gentle` s: the throw with this bot's aim
   * noise, flown first against every other kid, standing or jumping where it is now
   * (wouldMeet); a throw that would meet one is drawn again, up to GENTLE_TRIES times, else
   * none. (Ring throws too, in ringAim.) A kid walking into one can still be hit.
   */
  *gentleThrow(best, diff, warmup) {
    for (let i = 0; i < GENTLE_TRIES; i++) {
      const t = this.noisy(best, diff, warmup);
      if (!this.wouldMeet(t)) return t;
      yield;     // (a generator like aim: the tries are spread over frames)
    }
    return null;
  }

  /**
   * A throw { dx, dy, speed } from here meets another kid anywhere from the snow to the top
   * of a jump, where it stands now (riding the moon's spin), with GENTLE_PAD to spare. (Its
   * own return is the aim's business: aim's selfCost, the dodge.)
   */
  wouldMeet(t) {
    const g = this.game, k = this.kid, rel = g.release(k), p = this.probe2;
    p.x = rel.x; p.y = rel.y; p.vx = rel.vx + t.dx * t.speed; p.vy = rel.vy + t.dy * t.speed;
    probeAccel(p, g.bodies);
    const rr = KID.headR + BALL_R + GENTLE_PAD, top = KID.headY + 2.1 + rr;
    // (Until the gentle seconds are over: a throw into orbit may come round much later.)
    const until = Math.max(SELF_T, (g.level.gentle || 0) - g.roundElapsed + 0.5);
    for (let s = 0; s < until; s += AIM_DT * 2) {
      probeStep(p, g.bodies, AIM_DT * 2);
      if (touchingBody(g.bodies, p.x, p.y, BALL_R * 0.6)) return false;
      for (const o of g.kids) {
        if ((o.ko && !o.getUp) || o === k) continue;   // (#96: one knocked down for free gets up there)
        const b = g.bodyOf(o), x = p.x - b.x, y = p.y - b.y, r = Math.sqrt(x * x + y * y);
        const off = Math.abs(angleDelta(g.kidAngle(o) + (b.spin || 0) * s, Math.atan2(y, x))) * r, h = r - g.groundR(o);
        if (off < rr && h < top) return true;
      }
    }
    return false;
  }

  /**
   * A ring throw: flat and a little over the circular speed, so it stays up and clears every
   * other head by RING_CLEAR. Of the candidates that do, the one that clears them most.
   * Null if none does (from the lowlands of a mountain, say). A generator, like aim().
   */
  *ringAim() {
    const g = this.game, k = this.kid;
    const rel = g.release(k), f = g.frame(k), body = g.bodyOf(k);
    const vc = Math.sqrt(body.gm / Math.hypot(rel.x - body.x, rel.y - body.y));
    const heads = g.kids.filter((o) => o !== k && (!o.ko || o.getUp));
    // Between two moons few paths stay up (figure-eights): search wider, and for as long as
    // the game's own test of an orbit (Game.classify) flies them.
    const multi = g.bodies.length > 1;
    const maxT = multi ? RING_MULTI.T : RING_MAX_T;
    const degs = multi ? RING_MULTI.deg : RING_DEG, vs = multi ? RING_MULTI.v : RING_V;
    // The way the ring already turns (or the spin's): a ring throw the same way slips past
    // the halo and the other ring balls instead of meeting them head-on.
    const C = g.lapCenter;
    let turn = 0;
    for (const b of g.balls) if (!b.ghost && (b.halo || b.outcome === 'orbit')) turn += (b.x - C.x) * b.vy - (b.y - C.y) * b.vx;
    const want = Math.sign(turn) || Math.sign(body.spin) || 1;
    // The side that turns the wanted way round the system first; the other only if it can't.
    const plus = Math.sign((rel.x - C.x) * f.ty - (rel.y - C.y) * f.tx) || 1;
    let best = null;
    for (const side of plus === want ? [1, -1] : [-1, 1]) {
      if (best) break;
      for (const deg of degs) {
        const a = (deg * Math.PI) / 180;
        const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a);
        const dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
        for (const mul of vs) {
          const v = mul * vc - (rel.vx * dx + rel.vy * dy);   // what the spin and the walk don't give
          if (v <= 0) continue;
          // One moon: fly it a little past its own lap (when it rises), whatever its period.
          let T = maxT;
          if (!multi) {
            const r = Math.hypot(rel.x - body.x, rel.y - body.y), vx = rel.vx + dx * v, vy = rel.vy + dy * v;
            const inv = 2 / r - (vx * vx + vy * vy) / body.gm;
            T = inv > 0 ? Math.min(RING_MAX_T, RING_LAPS * 2 * Math.PI * Math.sqrt(1 / (inv * inv * inv * body.gm))) : RING_MAX_T;
          }
          // It may come back to us at the end of its lap (the joke), not sooner (a spinning
          // moon carries us into its path).
          const clear = this.ringClear(rel, dx * v, dy * v, heads, T, multi ? RING_SELF_MULTI : (T / RING_LAPS) * RING_SELF);
          if (clear > RING_CLEAR && (!best || clear > best.clear)) best = { clear, deg, side, v };
          yield;
        }
      }
    }
    if (!best) return null;
    // A practised throw: a little noise, not the aimed throw's (less where paths are touchy).
    const a = ((best.deg + gauss() * (multi ? 0.3 : 1.2)) * Math.PI) / 180;
    const out = {
      dx: f.tx * best.side * Math.cos(a) + f.ux * Math.sin(a),
      dy: f.ty * best.side * Math.cos(a) + f.uy * Math.sin(a),
      speed: best.v * (1 + gauss() * (multi ? 0.002 : 0.01)),
    };
    // #78: on a gentle moon's opening seconds, not one a kid could jump into (gentleThrow).
    return this.gentleNow && this.wouldMeet(out) ? null : out;
  }

  /**
   * How far a throw stays from every other kid's head over maxT s, from ours between
   * RING_SELF_FROM and selfUntil s, and from ours ducked after that (each riding its moon's
   * spin, not walking); -1 if it comes down.
   */
  ringClear(rel, dvx, dvy, kids, maxT, selfUntil) {
    const g = this.game;
    // Velocity Verlet (physics.js) on locals: this runs for dozens of candidates a frame,
    // and stores to an object's fields would allocate on every step.
    const bodies = g.bodies, nb = bodies.length, dt = AIM_DT, hdt = dt / 2;
    // (No helper closure for the gravity sum: locals it captured would be boxed on every write.)
    let px = rel.x, py = rel.y, vx = rel.vx + dvx, vy = rel.vy + dvy, ax = 0, ay = 0;
    for (let i = 0; i < nb; i++) {
      const o = bodies[i], dx = px - o.x, dy = py - o.y, r2 = dx * dx + dy * dy, q = -o.gm / (r2 * Math.sqrt(r2));
      ax += q * dx; ay += q * dy;
    }
    const reach = KID.headR + BALL_R;
    const h = this.th || (this.th = { x: 0.5, y: 0.5 });
    let clear = Infinity;
    for (let t = AIM_DT; t < maxT; t += AIM_DT) {
      vx += ax * hdt; vy += ay * hdt; px += vx * dt; py += vy * dt;
      ax = 0; ay = 0;
      for (let i = 0; i < nb; i++) {
        const o = bodies[i], dx = px - o.x, dy = py - o.y, r2 = dx * dx + dy * dy, q = -o.gm / (r2 * Math.sqrt(r2));
        ax += q * dx; ay += q * dy;
      }
      vx += ax * hdt; vy += ay * hdt;
      if (touchingBody(bodies, px, py, BALL_R * 0.6)) return -1;
      // Our own head early on; after that, our ducked head (we duck when it comes back).
      const self = t > RING_SELF_FROM;
      for (let i = self ? -1 : 0; i < kids.length; i++) {
        const o = i < 0 ? this.kid : kids[i];
        const b = g.bodyOf(o), a = g.kidAngle(o) + b.spin * t;
        if (i < 0 && t >= selfUntil) {
          // Back round to us: over our ducked head anywhere within RING_BAND of our spot (we
          // may have wandered off it), by RING_DUCK. Ascending throws come back lowest just
          // behind where they left.
          const bx = px - b.x, by = py - b.y, ang = Math.atan2(by, bx);
          if (Math.abs(angleDelta(a, ang)) > RING_BAND) continue;
          const d = Math.sqrt(bx * bx + by * by) - surfaceR(b, ang) - KID.duckY - KID.duckR - BALL_R - RING_DUCK + RING_CLEAR;
          if (d < clear) clear = d;
          continue;
        }
        g.predictHead(o, t, 0, h);
        const hx = h.x - b.x, hy = h.y - b.y;
        const r = Math.sqrt(hx * hx + hy * hy), rr = reach;
        h.x = b.x + Math.cos(a) * r; h.y = b.y + Math.sin(a) * r;
        const ex = px - h.x, ey = py - h.y, d = Math.sqrt(ex * ex + ey * ey) - rr;
        if (d < clear) clear = d;
      }
    }
    return clear;
  }

  /** The chosen throw, with this bot's aim noise. */
  noisy(best, diff, warmup) {
    const g = this.game, k = this.kid, pl = this.play, f = g.frame(k);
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
