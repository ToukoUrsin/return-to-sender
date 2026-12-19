import { seed, useClock } from './seeded.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const DT = 1 / 60;
const li = Number(process.argv[2] || 0);
seed(5); useClock(true);
for (let d = 0; d < 6; d++) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  let t = 0, go = 0, log = [];
  while (g.state !== 'done' && t < 400) {
    for (const b of brains) b.update(DT);
    g.update(DT); t += DT;
    for (const e of g.events) {
      if (e.type === 'round') brains.forEach((b) => b.reset());
      if (e.type === 'state' && e.state === 'play') { go = t; log.push(`| R${g.round}`); }
      if (e.type === 'throw') log.push(`${e.kid.name[0]}${(t - go).toFixed(1)}${e.ball.ring ? 'r' : ''}`);
      if (e.type === 'hit') log.push(`HIT ${e.kid.name}${e.self ? '(self)' : ''}@${(t - go).toFixed(1)}`);
      if (e.type === 'roundEnd' && e.reason === 'time') log.push('TIME');
    }
    g.events.length = 0;
  }
  console.log(log.join(' '));
}
