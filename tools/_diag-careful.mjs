import { seed, useClock } from './seeded.mjs';
import { Novice } from './novice.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const DT = 1 / 60;
const li = Number(process.argv[2] || 3);
seed(9); useClock(true);
const by = {};
for (let d = 0; d < 20; d++) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  const nov = new Novice(g, g.player, () => g.bots.find((b) => !b.ko));
  let t = 0;
  while (g.state !== 'done' && t < 400) {
    for (const b of brains) b.update(DT);
    nov.update(DT);
    g.update(DT); t += DT;
    if (g.state === 'play') {
      const b = brains[0], r = `R${Math.min(g.round, 3)}`;
      by[r] ||= { n: 0, careful: 0, idle: 0, quiet: 0, spam: 0 };
      by[r].n++;
      if (b.careful) by[r].careful++;
      if (g.playerThrows === 0 && g.roundElapsed > 5) by[r].idle++;
      if (g.playerQuietT > 8.5) by[r].quiet++;
      if (b.spamRead > 0.5) by[r].spam++;
    }
    for (const e of g.events) if (e.type === 'round') { brains.forEach((b) => b.reset()); nov.reset(); }
    g.events.length = 0;
  }
}
for (const [r, v] of Object.entries(by)) console.log(r, Object.entries(v).map(([k, x]) => `${k} ${k === 'n' ? x : (100 * x / v.n).toFixed(1) + '%'}`).join(', '));
