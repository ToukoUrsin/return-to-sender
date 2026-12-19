// The ring builds up over a duel:  node tools/ring-check.mjs [duels per moon]
// Balls that get round the system once without hitting anyone rise into the halo (a lane above
// every head) mid-round; balls still in orbit when a round ends rise during
// the next round's banner, and each round's survivors stack a little higher.
//
// 1. The halo, forced on every moon: every ball in orbit at round end rises; after the banner
//    every halo ball is above every kid; halo balls hit nobody (kids jumping); a live ball
//    touching one knocks it down; the duel starts clean; the ring stays <= MAX_RING.
// 2. Duels. The bots play as usual; the player is a novice: every ~1.5-3 s a throw roughly
//    sideways (0-25 deg up) at a random drag fraction through the real power curve
//    (throwcurve.js), never dodging. Bot-vs-bot duels are reported too. Asserted: no hit
//    during a round's banner, and none by a carried-over ball in the first RING_GRACE s
//    after GO; the halo holds (a ball leaves it only when knocked down, or for the cap).
//    Round 2 -> round 3 ring sizes and knock-downs are reported.
//    Reported against the issue's targets (median >= 3 at round 2, >= 5 at round 3, peak >= 6
//    on 3 moons), not asserted: too few orbit balls are thrown in round 1 to reach them, even
//    with survivors rising mid-round (#33); #36 is for getting more orbit balls into play.
import { Game, RING_GRACE, MAX_RING, KID } from '../src/game.js';
import { makeParticle, BALL_R } from '../src/physics.js';
import { Bot } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';
import { throwFor } from '../src/throwcurve.js';
import { pathToFileURL } from 'url';

const N = Number(process.argv[2] || 6);
const DT = 1 / 60;
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[(s.length - 1) >> 1]; };

/** A novice human: throws often, roughly flat, at any power; never dodges. */
class Novice {
  constructor(game, kid) { this.game = game; this.kid = kid; this.reset(); }
  reset() { this.t = 0.4 + Math.random() * 0.8; }
  update(dt) {
    const g = this.game, k = this.kid;
    k.ctrl.move = 0;
    if (g.state !== 'play' || k.ko) return;
    this.t -= dt;
    if (this.t > 0 || !g.canThrow(k)) return;
    const f = g.frame(k), side = Math.random() < 0.5 ? -1 : 1;
    const a = (Math.random() * 25 * Math.PI) / 180;
    const dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a), dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
    const th = throwFor(g, k, dx, dy, 0.1 + Math.random() * 0.85);
    g.throwBall(k, th.dx, th.dy, th.speed);
    this.t = 1.5 + Math.random() * 1.5;
  }
}

export function duel(level, novice) {
  const L = LEVELS[level];
  const g = new Game({ level, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  brains.push(novice ? new Novice(g, g.player) : new Bot(g, g.player, () => g.bots.find((b) => !b.ko), 0));
  const r = { atStart: {}, peak: 0, earlyHits: 0, atw: 0, t: 0, dirtyStart: false, won: false, haloLost: 0, knocks: 0, mid: 0 };
  let roundT = 0;
  while (g.state !== 'done' && r.t < 400) {
    for (const b of brains) b.update(DT);
    g.update(DT); r.t += DT; roundT += DT;
    for (const e of g.events) {
      if (e.type === 'round') {
        for (const b of brains) b.reset();
        roundT = 0;
        r.atStart[e.round] = g.ringCount();
        if (e.round === 1 && g.balls.some((b) => !b.ghost)) r.dirtyStart = true;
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
  }
  r.won = g.score.player > g.score.bot;
  return r;
}

function moon(li, novice) {
  const rs = Array.from({ length: N }, () => duel(li, novice));
  const at = (n) => rs.map((r) => r.atStart[n]).filter((x) => x !== undefined);
  return {
    rs, r2: at(2), r3: at(3), peak: Math.max(...rs.map((r) => r.peak)),
    earlyHits: rs.reduce((a, r) => a + r.earlyHits, 0), dirty: rs.filter((r) => r.dirtyStart).length,
    atw: rs.reduce((a, r) => a + r.atw, 0), haloLost: rs.reduce((a, r) => a + r.haloLost, 0),
    knocks: rs.reduce((a, r) => a + r.knocks, 0), mid: rs.reduce((a, r) => a + r.mid, 0), won: rs.filter((r) => r.won).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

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
  // Harmless: kids jump about for 4 s under the halo.
  const n0 = g.haloCount();
  const hits = run(g, 4, () => { for (const k of g.kids) k.ctrl.jump = true; }).filter((e) => e.type === 'hit').length;
  const kept = g.haloCount() === n0;
  // A knock: a live ball dropped onto a halo ball, moving outwards.
  const h = g.balls.find((b) => b.halo);
  const p = makeParticle(h.x, h.y, (h.x - C.x) * 0.5, (h.y - C.y) * 0.5, g.bodies);
  g.balls.push({ id: 2e6, ...p, r: BALL_R, owner: g.bots[0], age: 1, cleared: true, swept: 0, prevAng: 0, outcome: 'escape', apo: 99, banked: false });
  const knocked = run(g, 2 / 60).some((e) => e.type === 'knockDown') && !h.halo;
  ok(clean && lifted === before && before >= 1 && allUp && minHalo > kidTop && hits === 0 && kept && knocked,
    `${L.name}: clean start ${clean}, ${lifted}/${before} rose, halo from r ${minHalo.toFixed(1)} over kids' tops at ${kidTop.toFixed(1)}, ` +
    `hits under it ${hits}, halo kept ${kept}, knocked down ${knocked}`);
}

function main() {
for (let li = 0; li < LEVELS.length; li++) haloTest(li);
let peakMoons = 0, earlyHits = 0, dirty = 0, over = 0, haloLost = 0, knocks = 0, mid = 0;
const r2all = [], r3all = [], pairs = [];
for (let li = 0; li < LEVELS.length; li++) {
  const m = moon(li, true), b = moon(li, false);
  r2all.push(...m.r2); r3all.push(...m.r3);
  for (const r of m.rs) if (r.atStart[3] !== undefined) pairs.push([r.atStart[2], r.atStart[3]]);
  if (m.peak >= 6) peakMoons++;
  over += [m, b].filter((x) => x.peak > MAX_RING).length;
  haloLost += m.haloLost + b.haloLost; knocks += m.knocks + b.knocks; mid += m.mid + b.mid;
  earlyHits += m.earlyHits + b.earlyHits;
  dirty += m.dirty + b.dirty;
  console.log(`${LEVELS[li].name.padEnd(18)} novice: in orbit at round 2 start ${m.r2.join(',') || '-'} (median ${median(m.r2)}), ` +
    `round 3 ${m.r3.join(',') || '-'}, peak ${m.peak}, player won ${m.won}/${N}, Around the World ${m.atw}`);
  console.log(`${''.padEnd(18)} bots:   in orbit at round 2 start ${b.r2.join(',') || '-'} (median ${median(b.r2)}), ` +
    `round 3 ${b.r3.join(',') || '-'}, peak ${b.peak}, Around the World ${b.atw}`);
}
const m2 = median(r2all), m3 = median(r3all);
const held = pairs.filter(([a, b]) => b >= a).length, gain = pairs.reduce((n, [a, b]) => n + b - a, 0) / (pairs.length || 1);
ok(mid > 0, `balls that got round once rose into the halo mid-round: ${mid}`);
ok(haloLost === 0, `the halo holds: balls lost from it other than by a knock-down or the cap: ${haloLost} (knock-downs ${knocks})`);
console.log(`info round 3 started with at least round 2's ring in ${held}/${pairs.length} duels, ${gain >= 0 ? '+' : ''}${gain.toFixed(1)} balls on average`);
console.log(`info issue targets (need more orbit balls in play, #36): round 2 median ${m2} (target >= 3), round 3 median ${r3all.length ? m3 : '-'} (>= 5), ` +
  `peak >= 6 on ${peakMoons} of ${LEVELS.length} moons (>= 3)`);
ok(over === 0, `ring never above ${MAX_RING}: ${over ? 'over on ' + over : 'ok'}`);
ok(earlyHits === 0, `hits during the banner, or by a carried-over ball in the first ${RING_GRACE} s after GO: ${earlyHits}`);
ok(dirty === 0, `duels that started with balls left over: ${dirty}`);
console.log(fails ? `FAIL: ${fails} ring checks` : 'the ring builds up');
process.exit(fails ? 1 : 0);
}
