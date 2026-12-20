// Scratch (#72): bot-vs-bot duels on a moon, for V8 tracing. node --trace-deopt .scratch/opt.mjs [level] [duels]
import { seed, useClock } from '../tools/seeded.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const li = Number(process.argv[2] || 0), N = Number(process.argv[3] || 4);
seed(7); useClock(true);
for (let d = 0; d < N; d++) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  brains.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko), 0, 0.6));
  let t = 0;
  while (g.state !== 'done' && t < 300) {
    for (const b of brains) b.update(1 / 60);
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) if (e.type === 'round') brains.forEach((b) => b.reset());
    g.events.length = 0;
  }
}
console.log('done');
