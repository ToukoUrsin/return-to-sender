// Headless duels on every moon:  node tools/bot-check.mjs [duels per moon]
// "idle": the player stands still (how fast do the bots win? round 1 must give a breather).
// "bots": the player is driven by a bot too (balance, tricks, aim cost).
// Then per bot personality (crew.js): throw angle and speed, jumps, own returns. The
// personalities must show in play, so: Mabel lobs high, Dex throws flat and fast, Pip jumps.
import { Game } from '../src/game.js';
import { Bot } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';

const N = Number(process.argv[2] || 4);
const DT = 1 / 60;
const crew = {};   // persona -> { throws, deg, speed, jumps, time, ownReturns }
const crewOf = (k) => (crew[k.persona] ||= { throws: 0, deg: 0, speed: 0, jumps: 0, time: 0, ownReturns: 0 });

function duel(level, playerIsBot) {
  const g = new Game({ level });
  const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  if (playerIsBot) bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko), 0));
  const s = { firstHit: null, tricks: {}, aimMs: 0, t: 0 };
  let roundStart = 0;
  while (g.state !== 'done' && s.t < 400) {
    const t0 = performance.now();
    for (const b of bots) b.update(DT);
    s.aimMs = Math.max(s.aimMs, performance.now() - t0);
    g.update(DT); s.t += DT;
    if (g.state === 'play') for (const k of g.bots) if (k.persona && !k.ko) crewOf(k).time += DT;
    for (const e of g.events) {
      const c = e.kid?.persona ? crewOf(e.kid) : null;
      if (c && e.type === 'throw') {
        const f = g.frame(e.kid), body = g.bodyOf(e.kid);
        const v = Math.hypot(e.ball.vx, e.ball.vy);
        const vc = Math.sqrt(body.gm / Math.hypot(e.ball.x - body.x, e.ball.y - body.y));
        c.throws++;
        c.deg += (Math.asin(Math.max(-1, Math.min(1, (e.ball.vx * f.ux + e.ball.vy * f.uy) / v))) * 180) / Math.PI;
        c.speed += v / vc;
      }
      if (c && e.type === 'jump' && g.state === 'play') c.jumps++;
      if (c && e.type === 'hit' && e.self) c.ownReturns++;
      if (e.type === 'round') { for (const b of bots) b.reset(); roundStart = s.t; }
      if (e.type === 'hit' && g.round === 1 && s.firstHit === null && e.kid.isPlayer) s.firstHit = s.t - roundStart - 1.3;
      if (e.type === 'trick') s.tricks[e.name] = (s.tricks[e.name] || 0) + 1;
    }
    g.events.length = 0;
  }
  return { won: g.score.player > g.score.bot, rounds: g.round, done: g.state === 'done', stats: g.stats, ...s };
}

let bad = 0;
for (let li = 0; li < LEVELS.length; li++) {
  for (const mode of ['idle', 'bots']) {
    const rs = Array.from({ length: N }, () => duel(li, mode === 'bots'));
    const tricks = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.tricks)) tricks[k] = (tricks[k] || 0) + v;
    const avg = (f) => (rs.reduce((a, r) => a + f(r), 0) / rs.length).toFixed(1);
    const fh = rs.map((r) => r.firstHit).filter((x) => x !== null);
    const unfinished = rs.filter((r) => !r.done).length;
    if (unfinished) bad++;
    console.log(`${LEVELS[li].name.padEnd(18)} ${mode}: player won ${rs.filter((r) => r.won).length}/${N}, ` +
      `duel ${avg((r) => r.t)}s, rounds ${avg((r) => r.rounds)}, ` +
      `round-1 first hit on player ${fh.length ? (fh.reduce((a, b) => a + b, 0) / fh.length).toFixed(1) + 's' : '-'}, ` +
      `aim max ${Math.max(...rs.map((r) => r.aimMs)).toFixed(1)}ms, tricks ${JSON.stringify(tricks)}` +
      (unfinished ? `  UNFINISHED ${unfinished}` : ''));
  }
}
const row = {};
for (const [p, c] of Object.entries(crew)) {
  row[p] = { deg: c.deg / c.throws, speed: c.speed / c.throws, jumpsMin: (c.jumps / c.time) * 60, ownReturns: c.ownReturns, throws: c.throws };
  console.log(`${p.padEnd(6)} throws ${c.throws}, mean angle ${row[p].deg.toFixed(0)}deg, mean speed ${row[p].speed.toFixed(2)} vc, ` +
    `jumps ${row[p].jumpsMin.toFixed(1)}/min, own returns ${c.ownReturns}`);
}
const { mabel: m, dex: d, pip: q } = row;
const must = (cond, msg) => { if (!cond) { console.log(`FAIL personality: ${msg}`); bad++; } };
if (m && d && q) {
  must(m.deg > 30, `Mabel should lob (mean angle ${m.deg.toFixed(0)}deg)`);
  // Flat and fast: near horizontal, at about orbit speed, faster than Mabel's lobs.
  must(d.deg < 12 && d.speed >= 0.97 && d.speed > m.speed, `Dex should throw flat and fast (${d.deg.toFixed(0)}deg, ${d.speed.toFixed(2)} vs Mabel ${m.speed.toFixed(2)} vc)`);
  must(q.jumpsMin > 2 * Math.max(m.jumpsMin, d.jumpsMin), `Pip should jump far more (${q.jumpsMin.toFixed(1)}/min vs ${m.jumpsMin.toFixed(1)}, ${d.jumpsMin.toFixed(1)})`);
}
console.log(bad ? 'FAIL: some duels never finished, or a personality does not show' : 'all duels finished');
process.exit(bad ? 1 : 0);
