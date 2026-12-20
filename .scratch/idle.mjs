// Scratch (#72): bots hit by their own balls against an idle player, as bot-check's idle mode.
// node .scratch/idle.mjs [seed=1] [moon]
import { seed, useClock } from '../tools/seeded.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const DT = 1 / 60;
const SEED = Number(process.argv[2] || 1), ONLY = process.argv[3];
const why = {};
let duels = 0, withOwn = 0;
for (let li = 0; li < LEVELS.length; li++) {
  const L = LEVELS[li];
  if (ONLY && L.id !== ONLY) continue;
  seed(SEED * 1000 + li * 10 + 0); useClock(true);
  for (let d = 0; d < 20; d++) {
    const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
    const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    let t = 0, own = 0;
    while (g.state !== 'done' && t < 400) {
      for (const b of brains) b.update(DT);
      g.update(DT); t += DT;
      for (const e of g.events) {
        if (e.type === 'round') brains.forEach((b) => b.reset());
        if (e.type === 'hit' && e.self && !e.kid.isPlayer && !e.ball.dropped) {
          own++;
          const br = brains.find((b) => b.kid === e.kid), dec = br.decided.get(e.ball.id);
          const last = g.bots.every((o) => o === e.kid || o.ko || o === e.kid);
          const key = `${L.id} ${e.kid.name} last=${last} R${g.round} at~${Math.round(g.roundElapsed / 5) * 5}s ${e.ball.ring ? 'ring' : 'aimed'} dec=${dec ? dec.act + (dec.lastPlan ? '/plan' : '') : 'unseen'} lap~${Math.round(e.laps * 4) / 4} ${e.kid.alt > 0.05 ? 'air' : 'gnd'}${e.kid.duck ? ' ducked' : ''} careful=${br.careful}`;
          why[key] = (why[key] || 0) + 1;
        }
      }
      g.events.length = 0;
    }
    duels++; if (own) withOwn++;
  }
  useClock(false);
}
console.log(`duels with a bot's own return: ${withOwn}/${duels}`);
console.log(Object.entries(why).sort().map(([k, v]) => `${v} ${k}`).join('\n'));
