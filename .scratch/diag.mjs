// Scratch (#72): how do rounds won by the bots' own snowballs happen against the novice?
// node .scratch/diag.mjs [seeds=3] [duels=60] [moon]
import { Novice } from '../tools/novice.mjs';
import { seed, useClock } from '../tools/seeded.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const DT = 1 / 60;
const SEEDS = Number(process.argv[2] || 3), NN = Number(process.argv[3] || 60), ONLY = process.argv[4];
const why = {}, perMoon = {}, wins = {}, causes = {};
process.on('exit', () => console.log(Object.entries(causes).sort().map(([k, v]) => `${v} ${k}`).join('\n')));
let total = 0;
for (let k = 0; k < SEEDS; k++) {
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    if (ONLY && L.id !== ONLY) continue;
    seed((1 + k) * 1000 + li * 10 + 2); useClock(true);
    for (let d = 0; d < NN; d++) {
      const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
      const brains = g.bots.map((kk, i) => new Bot(g, kk, g.player, i));
      brains.push(new Novice(g, g.player, () => g.bots.find((b) => !b.ko), { power: 'curve' }));
      let t = 0, last = null;
      while (g.state !== 'done' && t < 400) {
        for (const b of brains) b.update(DT);
        g.update(DT); t += DT;
        for (const e of g.events) {
          if (e.type === 'round') brains.forEach((b) => b.reset());
          if (e.type === 'hit' && !e.kid.isPlayer && !e.ball.owner.isPlayer && !e.ball.dropped) {
            const br = brains.find((b) => b.kid === e.kid);
            const dec = br.decided.get(e.ball.id);
            const mate = g.bots.length > 1;
            last = `${e.self ? 'self' : 'mate'} ${e.ball.ring ? 'ring' : 'aimed'} carried=${!!e.ball.carried} dec=${dec ? dec.act + (dec.lastPlan ? '/plan' : '') : 'unseen'} lap~${Math.round(e.laps * 4) / 4} alt=${e.kid.alt > 0.05 ? 'air' : 'gnd'}${e.kid.duck ? ' ducked' : ''} careful=${br.careful}`;
          }
          if (e.type === 'roundEnd' && e.won !== null) { const key = `${L.id} ${e.won ? 'won' : 'lost'} R${g.round} ${e.cause}`; causes[key] = (causes[key] || 0) + 1; }
          if (e.type === 'roundEnd' && e.won === true && e.cause === 'own') {
            total++;
            perMoon[L.id] = (perMoon[L.id] || 0) + 1;
            why[last] = (why[last] || 0) + 1;
          }
          if (e.type === 'duelEnd') wins[L.id] = (wins[L.id] || 0) + (e.won ? 1 : 0);
        }
        g.events.length = 0;
      }
    }
    useClock(false);
  }
}
console.log(`own rounds ${total} over ${SEEDS} seeds (mean ${(total / SEEDS).toFixed(1)})`, perMoon);
console.log('novice duel wins', Object.fromEntries(Object.entries(wins).map(([k, v]) => [k, `${v}/${NN * SEEDS}`])));
console.log(Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${v} ${k}`).join('\n'));
