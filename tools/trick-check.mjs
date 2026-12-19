// Trick shots under node:  node tools/trick-check.mjs
// 1. Each trick is named right and counted in the duel stats (hits forced on a real game).
// 2. A real Around the World, flown by the physics: a flat orbit from the player comes
//    round and hits a bot standing just behind them.
// 3. The run adds the new counts to its totals, and the cards list them.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const { Game } = await imp('src/game.js');
const { LEVELS } = await imp('src/levels.js');
const { trickRows, TRICKS } = await imp('src/ui.js');

const TAU = Math.PI * 2;
let fails = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails++; };

/** A game on moon `li`, stepped until a round is in play. */
function inPlay(li) {
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
  for (let i = 0; i < 60 * 20 && g.state !== 'play'; i++) { g.update(1 / 60); g.events.length = 0; }
  return g;
}

/** Throws a ball from `owner`, pretends it flew `laps`, and lands it on `victim`. */
function forceHit(g, owner, victim, laps, banked = false) {
  owner.cooldown = 0;
  const f = g.frame(owner);
  const ball = g.throwBall(owner, f.tx, f.ty, 5);
  ball.swept = laps * TAU;
  ball.banked = banked;
  ball.cleared = true;
  g.events.length = 0;
  g.onHit(ball, victim);
  return g.events.find((e) => e.type === 'trick');
}

// 1. Classification and stats.
const pi = LEVELS.findIndex((L) => L.name === 'Pebble');
const di = LEVELS.findIndex((L) => L.bodies.length > 1);
const bi = LEVELS.findIndex((L) => L.name === 'Big Slow');
{
  const g = inPlay(pi);
  const e = forceHit(g, g.player, g.bot, 1.0);
  ok(e?.name === 'AROUND THE WORLD' && g.stats.atw === 1 && g.stats.hits === 1, `player's ball after one lap hits a bot: ${e?.name}, atw ${g.stats.atw}, hits ${g.stats.hits}`);
}
{
  const g = inPlay(pi);
  const e = forceHit(g, g.player, g.bot, 0.4);
  ok(!e && g.stats.hits === 1 && g.stats.atw === 0, `a plain hit is no trick: hits ${g.stats.hits}, atw ${g.stats.atw}`);
}
{
  const g = inPlay(di);
  const victim = g.bots.find((b) => b.bi === 1) || g.bots[0];
  const e = forceHit(g, g.player, victim, 0.6, true);
  ok(e?.name === 'MOON BANK' && g.stats.bank === 1, `Double Moon: a banked ball is a MOON BANK: ${e?.name}, bank ${g.stats.bank}`);
}
{
  const g = inPlay(bi);           // two bots, so a bot's own return doesn't end the duel
  const e = forceHit(g, g.bots[0], g.bots[0], 1.0);
  ok(e?.name === 'RETURN TO SENDER' && g.stats.botReturns === 1 && g.stats.ownReturns === 0, `a bot's own return: ${e?.name}, botReturns ${g.stats.botReturns}`);
}
{
  const g = inPlay(pi);
  const e = forceHit(g, g.player, g.player, 2.0);
  ok(e?.name === 'DOUBLE RETURN' && g.stats.ownReturns === 1 && g.stats.doubleReturns === 1, `your own ball after two laps: ${e?.name}, own ${g.stats.ownReturns}, double ${g.stats.doubleReturns}`);
}
{
  const g = inPlay(pi);
  const e = forceHit(g, g.player, g.player, 1.0);
  ok(e?.name === 'RETURN TO SENDER' && g.stats.ownReturns === 1 && g.stats.doubleReturns === 0, `your own ball after one lap: ${e?.name}, own ${g.stats.ownReturns}`);
}

// 2. A real Around the World on Pebble.
{
  const g = inPlay(pi);
  const p = g.player, b = g.bot;
  b.theta = p.theta + 0.3;        // just behind the player (the ball leaves toward -theta)
  b.ctrl.move = 0;
  p.cooldown = 0;
  const f = g.frame(p);
  g.throwBall(p, -f.tx, -f.ty, 19.5);
  p.ctrl.duck = true; p.duck = true;
  let trick = null, t = 0;
  while (t < 8 && !trick) {
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) if (e.type === 'trick') trick = e;
    g.events.length = 0;
  }
  ok(trick?.name === 'AROUND THE WORLD' && trick.kid === b, `real flight: a flat orbit hits the bot behind the thrower after ${t.toFixed(2)} s: ${trick?.name}`);
}

// 3. Card rows and stamps.
{
  const rows = trickRows({ atw: 2, bank: 0, botReturns: 1, doubleReturns: 0 }, false).map((r) => r[0]);
  ok(rows.join('|') === 'Around the World|Bots returned to sender', `results rows on one moon: ${rows.join(', ')}`);
  const rows2 = trickRows({ atw: 0, bank: 0 }, true).map((r) => r[0]);
  ok(rows2.includes('Moon Bank'), `Moon Bank row shown on a two-moon duel even at 0`);
  const names = ['AROUND THE WORLD', 'MOON BANK', 'RETURN TO SENDER', 'DOUBLE RETURN'];
  ok(names.every((n) => TRICKS[n]), 'every trick has a stamp style');
  ok(TRICKS['AROUND THE WORLD'].sub({ laps: 2.0 }) === '2 LAPS' && TRICKS['AROUND THE WORLD'].sub({ laps: 1.0 }) === 'ONE FULL LAP', 'Around the World line counts laps');
}

console.log(fails ? `FAIL: ${fails}` : 'trick checks ok');
process.exit(fails ? 1 : 0);
