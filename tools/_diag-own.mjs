import { seed, useClock } from './seeded.mjs';
const { Game } = await import('../src/game.js');
const { Bot } = await import('../src/bots.js');
const { LEVELS } = await import('../src/levels.js');
const DT = 1 / 60;
const why = {};
for (let li = 0; li < LEVELS.length; li++) {
  seed(li * 7 + 1); useClock(true);
  for (let d = 0; d < 20; d++) {
    const L = LEVELS[li];
    const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
    const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    let t = 0;
    while (g.state !== 'done' && t < 400) {
      for (const b of brains) b.update(DT);
      g.update(DT); t += DT;
      for (const e of g.events) {
        if (e.type === 'round') brains.forEach((b) => b.reset());
        if (e.type === 'throw') { const f = g.frame(e.kid), v = Math.hypot(e.ball.vx, e.ball.vy); e.ball.info = `deg ${(Math.asin((e.ball.vx * f.ux + e.ball.vy * f.uy) / v) * 57.3).toFixed(0)} v ${v.toFixed(1)} at ${g.roundElapsed.toFixed(1)}`; }
        if (e.type === 'bump' && (e.a.info || e.c.info)) { e.a.bumped = e.c.bumped = true; }
        if (e.type === 'hit' && e.self && !e.kid.isPlayer) {
          const br = brains.find((b) => b.kid === e.kid);
          const dec = br.decided.get(e.ball.id);
          const key = `${L.id} R${g.round} at ${Math.round(g.roundElapsed)} careful=${br.careful} ${e.kid.name} ring=${e.ball.ring} carried=${!!e.ball.carried} drop=${e.ball.dropped} dec=${dec ? dec.act : 'unseen'} laps=${e.laps.toFixed(1)} [${e.ball.info}] bumped=${!!e.ball.bumped}`;
          why[key] = (why[key] || 0) + 1;
        }
      }
      g.events.length = 0;
    }
  }
  useClock(false);
}
console.log(Object.entries(why).sort().map(([k, v]) => `${v} ${k}`).join('\n'));
