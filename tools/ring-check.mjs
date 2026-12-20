// The ring builds up over an ordinary duel:  node tools/ring-check.mjs [duels per moon] [--why]
// Balls that get round once (round the system, or round either moon) without hitting anyone
// rise into the halo (a lane above every head) mid-round; balls still in orbit when a round
// ends rise during the next round's banner, and each round's survivors stack a little higher.
//
// 1. The halo, forced on every moon: every ball in orbit at round end rises; after the banner
//    every halo ball is above every kid; nobody walking or hopping under it is hit; a live
//    ball knocking one bursts it (#74: it used to fall); the duel starts clean; the ring
//    stays <= MAX_RING.
//    #54: a jump can reach it (haloDanger): the share of jumps that bring a halo ball down
//    rises with the halo, >= DANGER for a halo of HALO_FULL on the single moons (and from
//    the Mountain's summit); hops never do. #74: in seeded duels, a kid who never leaves the
//    ground is never hit by a ball from the halo (grounded).
// 2. Ordinary duels, seeded: no film mode, normal caps, a novice player (tools/novice.mjs,
//    as in bot-check) against the moon's normal bots. #78: round 1 has no halo at all (a ball
//    that gets round puffs away; what is in orbit as it ends rises in round 2's banner).
//    Asserted per moon (TARGETS): the halo after two rounds (at round 3's start, or when a
//    2:0 duel ends, which is the same moment) has a median of 5+ snowballs on Big Slow, 3+ on
//    Spinner, Double Moon and the Mountain, 1+ on Pebble. The results card's Ring count is what is in the sky when the duel ends. Nobody
//    goes 5 s without a throw (the bots break a stall; QUIET_MAX allows the wind-up). No hit
//    during a round's banner, or by a carried-over ball in the first RING_GRACE s after GO;
//    the halo holds (a ball leaves it only when knocked down, or for the cap). #54: rounds
//    with a halo of HALO_FULL+ still end before the clock (median < 60 s, <= 20% time-outs).
//    --why prints what became of the orbit balls (rose, hit a kid, puffed, bumped down, ...).
//    #68: in the novice duels that reach round 3, a halo drop (THE HALO!) in DROP_SHARE+ of
//    them (the last bot standing dares a jump into a thick halo now and then; a dodge-jump
//    under it can clip it too), on the moons with dares (#78: not Pebble).
import { seed, useClock } from './seeded.mjs';
import { Game, RING_GRACE, MAX_RING, KID, HALO_FROM } from '../src/game.js';
import { makeParticle, BALL_R } from '../src/physics.js';
import { Bot, STALL } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';
import { Novice } from './novice.mjs';
import { pathToFileURL } from 'url';

const args = process.argv.slice(2);
// #64: 60 novice duels per moon (was 20). Double Moon's halo at round 2's start has a median
// of exactly 3 (its target) over 100 duels, with or without #64's bots: 20 or 40 duels gave
// 2.5 or 3 by the luck of the sample.
const N = Number(args.find((a) => /^\d+$/.test(a)) || 60);
const WHY = args.includes('--why');
const DT = 1 / 60;
/**
 * Median halo after two rounds, per moon. #78: round 1 builds no halo now (game.js HALO_FROM),
 * so it is round 2's (and what was in orbit as round 1 ended): was Pebble 6, Big Slow 6,
 * Spinner 6; Pebble, the teaching moon (no ring throws in a round's first 15 s), keeps a thin one.
 */
export const TARGETS = { pebble: 1, bigslow: 5, spinner: 3, double: 3, mountain: 3 };
/** #33 / #36: a peak >= 6 on 3+ moons. (#78: their medians at rounds 2 and 3, 3 and 5, went with round 1's halo.) */
export const PEAK = 6, PEAK_MOONS = 3;
const QUIET_MAX = STALL + 1;   // s: the stall breaker's stand-still beat, wind-up and aim
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

/** One seeded duel on moon `level`: a novice (or a bot, novice false) against the moon's bots. */
export function duel(level, novice = true) {
  const L = LEVELS[level];
  const g = new Game({ level, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  const foe = () => g.bots.find((b) => !b.ko);
  brains.push(novice ? new Novice(g, g.player, foe) : new Bot(g, g.player, foe, 0));
  const r = {
    at1: null, at2: null, peak: 0, earlyHits: 0, atw: 0, t: 0, dirtyStart: false, won: false, haloLost: 0, knocks: 0, mid: 0,
    card: null, sky: null, quiet: 0, botThrows: 0, botOrbits: 0, fate: {}, rounds: 0, played: [], drops: 0, r1halo: 0, r1laps: 0,
  };
  const orbit = new Set();      // live orbit balls not yet in the halo (for --why)
  let roundT = 0, quiet = 0, roundHalo = 0;
  while (g.state !== 'done' && r.t < 400) {
    for (const b of brains) b.update(DT);
    g.update(DT); r.t += DT; roundT += DT;
    if (g.state === 'play') r.quiet = Math.max(r.quiet, (quiet += DT));
    for (const e of g.events) {
      // Each round: the most balls in the halo during its play, its length, and how it ended.
      if (e.type === 'roundEnd') r.played.push({ halo: roundHalo, t: roundT - 1.3, time: e.reason === 'time' });
      if (e.type === 'ballGone' && e.why === 'lap') r.r1laps++;
      if (e.type === 'trick' && e.name === 'HALO DROP') r.drops++;
      if (e.type === 'round') {
        for (const b of brains) b.reset();
        roundT = 0; quiet = 0; roundHalo = 0;
        if (e.round === 3) r.at2 = g.haloCount();
        if (e.round === 2) r.at1 = g.haloCount();
        if (e.round === 1 && g.balls.some((b) => !b.ghost)) r.dirtyStart = true;
      }
      if (e.type === 'throw') {
        quiet = 0;
        if (!e.kid.isPlayer) { r.botThrows++; if (e.ball.outcome === 'orbit') r.botOrbits++; }
        if (e.ball.outcome === 'orbit') orbit.add(e.ball);
      }
      if (e.type === 'bump' || e.type === 'knockDown') for (const b of [e.a, e.c, e.ball]) if (b && !b.halo && b.outcome === 'orbit') orbit.add(b);
      if (e.type === 'halo') for (const b of orbit) if (b.halo) { orbit.delete(b); r.fate.rose = (r.fate.rose || 0) + 1; }
      if (e.type === 'ballGone' && orbit.has(e.ball)) { orbit.delete(e.ball); r.fate[e.why] = (r.fate[e.why] || 0) + 1; }
      if (e.type === 'duelEnd') {
        r.card = e.stats.ring;
        r.sky = g.balls.filter((b) => !b.ghost && (b.halo || b.outcome === 'orbit')).length;        if (r.at2 === null && g.round === 2) r.at2 = g.haloCount();
        r.rounds = g.round;
      }
      // During the banner nothing hits; for RING_GRACE s after GO, no carried-over ball does.
      if (e.type === 'hit' && (roundT < 1.3 || (e.ball.carried && roundT < 1.3 + RING_GRACE))) r.earlyHits++;
      if (e.type === 'trick' && e.name === 'AROUND THE WORLD') r.atw++;
      if (e.type === 'ballGone' && e.ball.halo && e.why !== 'cap') r.haloLost++;
      if (e.type === 'knockDown') r.knocks++;
      if (e.type === 'halo' && e.mid) r.mid++;
    }
    g.events.length = 0;
    r.peak = Math.max(r.peak, g.ringCount());
    if (g.state === 'play') roundHalo = Math.max(roundHalo, g.haloCount());
    if (g.state === 'play' && g.round === 1) r.r1halo = Math.max(r.r1halo, g.haloCount());
  }
  r.won = g.score.player > g.score.bot;
  return r;
}

function moon(li, novice) {
  seed(4300 + li * 10 + (novice ? 1 : 2));
  useClock(true);
  const rs = Array.from({ length: novice ? N : Math.ceil(N / 2) }, () => duel(li, novice));
  useClock(false);
  const at2 = rs.map((r) => r.at2).filter((x) => x !== null), at1 = rs.map((r) => r.at1).filter((x) => x !== null);
  const sum = (f) => rs.reduce((a, r) => a + f(r), 0);
  const fate = {};
  for (const r of rs) for (const [k, v] of Object.entries(r.fate)) fate[k] = (fate[k] || 0) + v;
  return {
    rs, at1, at2, peak: Math.max(...rs.map((r) => r.peak)), quiet: Math.max(...rs.map((r) => r.quiet)),
    earlyHits: sum((r) => r.earlyHits), dirty: rs.filter((r) => r.dirtyStart).length, atw: sum((r) => r.atw),
    haloLost: sum((r) => r.haloLost), knocks: sum((r) => r.knocks), mid: sum((r) => r.mid), won: rs.filter((r) => r.won).length,
    cardBad: rs.filter((r) => r.card !== r.sky).length, botThrows: sum((r) => r.botThrows), botOrbits: sum((r) => r.botOrbits), fate,
    played: rs.flatMap((r) => r.played), drops: sum((r) => r.drops),
  };
}

/** Steps g by dt for t seconds, collecting events. */
function run(g, t, each) {
  const ev = [];
  for (let i = 0; i < Math.round(t * 60); i++) { each?.(); g.update(1 / 60); ev.push(...g.events); g.events.length = 0; }
  return ev;
}

/** Part 1 on moon li. */
function haloTest(li) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  run(g, 1, () => {});
  const clean = !g.balls.some((b) => !b.ghost);
  while (g.state !== 'play') run(g, 1 / 60);
  // Six balls in near-circular orbits around the system, just above the highest ground.
  const C = g.lapCenter, gm = g.bodies.reduce((a, b) => a + b.gm, 0);
  const top = Math.max(...g.bodies.map((b) => Math.hypot(b.x - C.x, b.y - C.y) + b.r + (b.peak ? b.peak.h : 0)));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, r = top + 1.2, v = Math.sqrt(gm / r);
    const p = makeParticle(C.x + Math.cos(a) * r, C.y + Math.sin(a) * r, -Math.sin(a) * v, Math.cos(a) * v, g.bodies);
    g.balls.push({ id: 1e6 + i, ...p, r: BALL_R, owner: g.player, age: 1, cleared: true, swept: 0, prevAng: a, outcome: 'orbit', apo: r, banked: false });
  }
  g.endRound(true, 'test');
  let before = 0, lifted = null;
  while (g.state !== 'roundStart') {
    before = g.ringCount();
    for (const e of run(g, 1 / 60)) if (e.type === 'halo') lifted = e.rose;
  }
  const allUp = g.balls.every((b) => b.ghost || b.outcome !== 'orbit' || b.halo);
  run(g, 1.3);
  // Every kid's top, standing on the highest ground, and every halo ball's radius.
  const kidTop = top + KID.headY + KID.headR;
  const minHalo = Math.min(...g.balls.filter((b) => b.halo).map((b) => Math.hypot(b.x - C.x, b.y - C.y)));
  // Out of reach standing: kids walk (and hop) about for 4 s under the halo. (A full jump can
  // reach it since #54: haloDanger.)
  const n0 = g.haloCount();
  let tick = 0;
  const hits = run(g, 4, () => { tick++; for (const k of g.kids) { k.ctrl.move = tick % 120 < 60 ? 1 : -1; if (tick % 50 === 0) { k.ctrl.jump = true; k.ctrl.hop = true; } } })
    .filter((e) => e.type === 'hit').length;
  const kept = g.haloCount() === n0;
  // A knock: a live ball dropped onto a halo ball, moving outwards.
  const h = g.balls.find((b) => b.halo);
  const p = makeParticle(h.x, h.y, (h.x - C.x) * 0.5, (h.y - C.y) * 0.5, g.bodies);
  g.balls.push({ id: 2e6, ...p, r: BALL_R, owner: g.bots[0], age: 1, cleared: true, swept: 0, prevAng: 0, outcome: 'escape', apo: 99, banked: false });
  const knocked = run(g, 2 / 60).some((e) => e.type === 'knockDown' && e.burst) && !h.halo && !g.balls.includes(h);
  ok(clean && lifted === before && before >= 1 && allUp && minHalo > kidTop && hits === 0 && kept && knocked,
    `${L.name}: clean start ${clean}, ${lifted}/${before} rose, halo from r ${minHalo.toFixed(1)} over kids' tops at ${kidTop.toFixed(1)}, ` +
    `hits under it (walking, hopping) ${hits}, halo kept ${kept}, a knock bursts it ${knocked}`);
}

/**
 * #54: the halo is in reach of a jump. A halo of n balls (spread over the lanes as rounds
 * stack them: tier i % 4), risen; the player jumps again and again (a random 0-1.5 s after
 * each landing) from its spawn (or a summit), and every ball that comes down on it is put
 * back. Returns the share of jumps that ended in a HALO DROP, and the hops that did (none
 * should: a hop never reaches the lowest lane).
 */
export function haloDanger(li, n, { jumps = 200, summit = false, hop = false } = {}) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  while (g.state !== 'play') run(g, 1 / 60);
  run(g, RING_GRACE + 0.1);
  for (const k of g.bots) k.ghost = true;
  const p = g.player;
  if (summit) p.theta = g.bodyOf(p).peak.angle;
  const C = g.lapCenter, gm = g.bodies.reduce((a, b) => a + b.gm, 0);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = g.haloLane(0), v = Math.sqrt(gm / r);
    const q = makeParticle(C.x + Math.cos(a) * r, C.y + Math.sin(a) * r, -Math.sin(a) * v, Math.cos(a) * v, g.bodies);
    const b = { id: 3e6 + i, ...q, r: BALL_R, owner: g.bots[0], age: 1, cleared: true, swept: 0, prevAng: a, outcome: 'orbit', apo: r, banked: false, dropped: false };
    g.balls.push(b);
    g.liftBall(b, i % 4, Math.floor(i / 4));
    b.halo.t = 9;                        // already risen
  }
  let done = 0, drops = 0, wait = Math.random() * 1.5, air = false;
  while (done < jumps) {
    g.roundT = 999;
    if (!air && p.alt <= 0) {
      wait -= 1 / 60;
      if (wait <= 0) { p.ctrl.jump = true; p.ctrl.hop = hop; air = true; }
    }
    g.update(1 / 60);
    for (const e of g.events) {
      if (e.type !== 'hit') continue;
      if (e.kid === p && e.trick === 'HALO DROP') drops++;
      // Put the ball back in its lane (anywhere round it), and the kid back on their feet.
      const b = e.ball, i = b.id - 3e6, a = Math.random() * Math.PI * 2, r = g.haloLane(0);
      b.x = C.x + Math.cos(a) * r; b.y = C.y + Math.sin(a) * r; b.dropped = false;
      g.balls.push(b);
      g.liftBall(b, i % 4, Math.floor(i / 4));
      b.halo.t = 9;
      p.ko = false; p.alt = 0; p.vAlt = 0; p.vTheta = 0;
      g.state = 'play'; g.timeScale = g.targetScale = 1; g.hitStop = 0;
      if (summit) p.theta = g.bodyOf(p).peak.angle;
      air = false; done++; wait = Math.random() * 1.5;
    }
    g.events.length = 0;
    if (air && p.alt <= 0 && p.vAlt === 0) { air = false; done++; wait = Math.random() * 1.5; }
  }
  return drops / jumps;
}

/**
 * Double Moon: a throw that goes round one moon (a figure-eight's loop), not round the pair,
 * rises into the halo once it has gone LAP_TO_HALO round that moon. Searched for from each
 * kid's spot in turn (#58: Pip moved to Dex's moon); the first that rises must have done so
 * on a moon's lap.
 */
function oneMoonLap() {
  const li = LEVELS.findIndex((L) => L.id === 'double');
  for (let who = 0; who < 3; who++) for (const side of [1, -1]) {
    for (let deg = -8; deg <= 8; deg += 4) {
      for (let sp = 14; sp <= 19; sp += 0.5) {
        const g = new Game({ level: li, up: Math.PI / 2 });
        while (g.state !== 'play') run(g, 1 / 60);
        g.round = HALO_FROM;            // (#78: round 1 builds no halo)
        for (const k of g.kids) k.ghost = true;
        const k = g.kids[who], f = g.frame(k), a = (deg * Math.PI) / 180;
        const ball = g.throwBall(k, f.tx * side * Math.cos(a) + f.ux * Math.sin(a), f.ty * side * Math.cos(a) + f.uy * Math.sin(a), sp);
        for (let i = 0; i < 60 * 10 && g.balls.includes(ball) && !ball.halo; i++) run(g, 1 / 60);
        if (!ball.halo) continue;
        const pair = Math.abs(ball.swept) / (2 * Math.PI), moons = ball.moonSwept.map((s) => Math.abs(s) / (2 * Math.PI));
        ok(pair < 1 && Math.max(...moons) > 1, `Double Moon: a throw that laps one moon rises into the halo (side ${side}, ${deg} deg, at ${sp}: ` +
          `${moons.map((m) => m.toFixed(2)).join(' and ')} laps round the moons, ${pair.toFixed(2)} round the pair)`);
        return;
      }
    }
  }
  ok(false, 'Double Moon: no throw from any kid\'s spot rose into the halo');
}

/**
 * #74 (playtest 7: "The halo fell on you" on a player who stood and walked, never jumping):
 * GROUNDED seeded duels per moon of a novice who walks about and ducks but never leaves the
 * ground. No ball that has been in the halo ever hits it, and no round is lost to the halo.
 * (A ball a lob knocked out of the halo used to fall and hit like any other.)
 */
export const GROUNDED = 12;
function grounded() {
  seed(7400);
  useClock(true);
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    let rounds = 0, lost = 0, haloHits = 0, air = 0, haloSeen = 0;
    for (let d = 0; d < GROUNDED; d++) {
      const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
      const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
      brains.push(new Novice(g, g.player, () => g.bots.find((b) => !b.ko), { DUCK: 1 }));
      let t = 0, wt = 0, mv = 0;
      while (g.state !== 'done' && t < 400) {
        for (const b of brains) b.update(DT);
        if ((wt -= DT) <= 0) { wt = 0.5 + Math.random() * 2; mv = [-1, 0, 0, 1][Math.floor(Math.random() * 4)]; }
        g.player.ctrl.move = mv; g.player.ctrl.jump = false;
        if (g.state === 'play' && !g.player.ko && g.player.alt > 0) air++;
        g.update(DT); t += DT;
        if (g.state === 'play') haloSeen = Math.max(haloSeen, g.haloCount());
        for (const e of g.events) {
          if (e.type === 'round') for (const b of brains) b.reset();
          if (e.type === 'roundEnd' && e.won !== null) { rounds++; if (e.won === false && e.cause === 'halo') lost++; }
          if (e.type === 'hit' && e.kid.isPlayer && (e.ball.carried || e.ball.dropped)) haloHits++;
        }
        g.events.length = 0;
      }
    }
    ok(air === 0 && haloHits === 0 && lost === 0,
      `${L.name.padEnd(18)} a kid who never leaves the ground (${GROUNDED} duels, ${rounds} rounds decided, halo up to ${haloSeen}): ` +
      `hit by a ball from the halo ${haloHits} times, rounds lost to the halo ${lost}, frames off the ground ${air}`);
  }
  useClock(false);
}

/** Share of jumps a halo of HALO_FULL balls must bring down on the jumper (single moons). */
export const HALO_FULL = 8, DANGER = 0.3;
/**
 * #68: share of novice duels reaching round 3 with at least one halo drop (none seen in ~14
 * live sessions), on the moons with dares. #78: 0.4 -> 0.3: round 1 builds no halo now, so
 * round 3's is thinner (38% measured on them).
 */
export const DROP_SHARE = 0.3;

function danger() {
  seed(5400);
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    const p = [0, 4, HALO_FULL, 12].map((n) => haloDanger(li, n, { jumps: 300 }));
    const hop = haloDanger(li, 12, { jumps: 100, hop: true });
    const row = `${[0, 4, HALO_FULL, 12].map((n, i) => `${n} balls ${Math.round(p[i] * 100)}%`).join(', ')}; hops into 12: ${Math.round(hop * 100)}%`;
    if (L.bodies.length === 1 && !L.bodies[0].peak) {
      ok(p[0] === 0 && hop === 0 && p[1] < p[2] && p[2] < p[3] && p[2] >= DANGER,
        `${L.name}: jumps that bring a halo ball down: ${row} (a full halo of ${HALO_FULL}: need >= ${Math.round(DANGER * 100)}%)`);
    } else if (L.bodies[0].peak) {
      const top = haloDanger(li, HALO_FULL, { jumps: 300, summit: true });
      ok(p[0] === 0 && hop === 0 && top >= DANGER, `${L.name}: from the lowlands ${row}; from the summit, ${HALO_FULL} balls ${Math.round(top * 100)}% (need >= ${Math.round(DANGER * 100)}%)`);
    } else console.log(`info ${L.name}: from the spawn (the halo circles the pair, out of reach but on the moons' outer sides) ${row}`);
  }
}

function main() {
  for (let li = 0; li < LEVELS.length; li++) haloTest(li);
  danger();
  grounded();
  oneMoonLap();
  let earlyHits = 0, dirty = 0, over = 0, haloLost = 0, knocks = 0, mid = 0, quiet = 0, cardBad = 0, drops = 0, peaks = 0;
  const played = [], drop3 = { n: 0, with: 0, per: [] };
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    const m = moon(li, true), b = moon(li, false);
    over += [m, b].filter((x) => x.peak > MAX_RING).length;
    haloLost += m.haloLost + b.haloLost; knocks += m.knocks + b.knocks; mid += m.mid + b.mid;
    earlyHits += m.earlyHits + b.earlyHits;
    dirty += m.dirty + b.dirty;
    quiet = Math.max(quiet, m.quiet, b.quiet);
    cardBad += m.cardBad + b.cardBad;
    drops += m.drops + b.drops;
    played.push(...m.played, ...b.played);
    const med = median(m.at2);
    if (m.peak >= PEAK) peaks++;
    const r3 = m.rs.filter((r) => r.rounds >= 3), w3 = r3.filter((r) => r.drops > 0).length;
    // (#78: not on a gentle moon, Pebble: no dares there.)
    if (!L.gentle) { drop3.n += r3.length; drop3.with += w3; }
    drop3.per.push(`${L.name} ${w3}/${r3.length}${L.gentle ? ' (no dares)' : ''}`);
    // #78: round 1 reads as a duel: no halo at all while it is played (balls that get round
    // puff away), novice duels and bot duels alike.
    const both = m.rs.concat(b.rs), r1 = Math.max(...both.map((r) => r.r1halo));
    ok(r1 === 0, `${L.name.padEnd(18)} round 1 has no halo (most in it ${r1}; ${both.reduce((a, r) => a + r.r1laps, 0)} balls that got round puffed away); halo at round 2's start median ${median(m.at1)}`);
    ok(med >= TARGETS[L.id], `${L.name.padEnd(18)} novice: halo after two rounds ${m.at2.join(',')} (median ${med}, need >= ${TARGETS[L.id]}), ` +
      `peak ${m.peak}, player won ${m.won}/${m.rs.length}, bot throws in orbit ${m.botOrbits}/${m.botThrows}, Around the World ${m.atw}; ` +
      `halo at round 2's start median ${median(m.at1)}`);
    console.log(`info ${''.padEnd(18)} bots:   halo after two rounds ${b.at2.join(',')} (median ${median(b.at2)}), peak ${b.peak}, Around the World ${b.atw}`);
    if (WHY) console.log(`info ${''.padEnd(18)} orbit balls (novice duels): ${JSON.stringify(m.fate)}`);
  }
  ok(peaks >= PEAK_MOONS, `#33's targets: a ring of ${PEAK}+ at some point on ${peaks} of ${LEVELS.length} moons (need ${PEAK_MOONS})`);
  // #68: the halo decides things you can see: in novice duels that reach round 3, at least
  // one HALO DROP (a kid jumping into it: THE HALO! stamp) in DROP_SHARE of them.
  ok(drop3.n > 0 && drop3.with / drop3.n >= DROP_SHARE,
    `novice duels that reach round 3 with a halo drop, on the moons with dares: ${drop3.with}/${drop3.n} (${Math.round((100 * drop3.with) / Math.max(1, drop3.n))}%, need >= ${Math.round(DROP_SHARE * 100)}%; per moon ${drop3.per.join(', ')})`);
  ok(mid > 0, `balls that got round once rose into the halo mid-round: ${mid}`);
  // #54: a full halo makes jumping risky, and its rounds still end before the clock does.
  const full = played.filter((p) => p.halo >= HALO_FULL), rest = played.filter((p) => p.halo < HALO_FULL);
  const outs = (a) => a.filter((p) => p.time).length;
  ok(full.length >= 10 && median(full.map((p) => p.t)) < 60 && outs(full) / full.length <= 0.2,
    `rounds with a halo of ${HALO_FULL}+: ${full.length}, median ${median(full.map((p) => p.t)).toFixed(0)} s, time-outs ${outs(full)} ` +
    `(other rounds: ${rest.length}, median ${median(rest.map((p) => p.t)).toFixed(0)} s, time-outs ${outs(rest)}); halo drops ${drops}`);
  ok(cardBad === 0, `the results card's Ring count is the halo in the sky at the end: ${cardBad ? cardBad + ' duels disagree' : 'every duel'}`);
  ok(quiet <= QUIET_MAX, `longest stretch of play without a throw: ${quiet.toFixed(1)} s (the bots break a ${STALL} s stall; need <= ${QUIET_MAX})`);
  ok(haloLost === 0, `the halo holds: balls lost from it other than by a knock-down or the cap: ${haloLost} (knock-downs ${knocks})`);
  ok(over === 0, `ring never above ${MAX_RING}: ${over ? 'over on ' + over : 'ok'}`);
  ok(earlyHits === 0, `hits during the banner, or by a carried-over ball in the first ${RING_GRACE} s after GO: ${earlyHits}`);
  ok(dirty === 0, `duels that started with balls left over: ${dirty}`);
  console.log(fails ? `FAIL: ${fails} ring checks` : 'the ring builds up');
  process.exit(fails ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
