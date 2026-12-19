// Headless bot rounds:  node tools/bot-check.mjs
// Plays rounds with the player standing still, and bot-vs-bot rounds, and reports outcomes.
import { Game } from '../src/game.js';
import { Bot } from '../src/bots.js';

function play(rounds, botVsBot) {
  const g = new Game({ skipIntro: true });
  const bot = new Bot(g, g.bot, g.player);
  const mirror = botVsBot ? new Bot(g, g.player, g.bot) : null;
  const stats = { player: 0, bot: 0, time: 0, tricks: {}, throws: 0, aimMs: 0, roundLen: [] };
  let t = 0, start = 0;
  while (g.round <= rounds && t < rounds * 70) {
    const t0 = performance.now();
    bot.update(1 / 60); mirror?.update(1 / 60);
    stats.aimMs = Math.max(stats.aimMs, performance.now() - t0);
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) {
      if (e.type === 'throw') stats.throws++;
      if (e.type === 'trick') stats.tricks[e.name] = (stats.tricks[e.name] || 0) + 1;
      if (e.type === 'roundEnd') { stats.roundLen.push((t - start).toFixed(1)); if (e.reason === 'time') stats.time++; }
      if (e.type === 'round') { start = t; bot.reset(); mirror?.reset(); }
    }
    g.events.length = 0;
  }
  stats.player = g.score.player; stats.bot = g.score.bot;
  stats.aimMs = stats.aimMs.toFixed(1);
  return stats;
}
console.log('bot vs idle player:', JSON.stringify(play(8, false)));
console.log('bot vs bot       :', JSON.stringify(play(8, true)));
