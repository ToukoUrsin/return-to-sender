// Headless duels on every moon:  node tools/bot-check.mjs [duels per moon]
// "idle": the player stands still (how fast do the bots win? round 1 must give a breather).
// "bots": the player is driven by a bot too (balance, tricks, aim cost).
import { Game } from '../src/game.js';
import { Bot } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';

const N = Number(process.argv[2] || 4);
const DT = 1 / 60;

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
    for (const e of g.events) {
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
console.log(bad ? 'FAIL: some duels never finished' : 'all duels finished');
process.exit(bad ? 1 : 0);
