// Trick shots under node:  node tools/trick-check.mjs
// 1. Each trick is named right and counted in the duel stats (hits forced on a real game).
// 2. A real Around the World, flown by the physics: a flat orbit from the player comes
//    round and hits a bot standing just behind them.
// 3. The run adds the new counts to its totals, and the cards list them.
// 1b (#64). Each way a round is decided (your hit, their own return, the halo; and the
//    same against you) is counted as that, and the points add up to the score; the halo
//    drop's stamp reads THE HALO! and says on whom.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const { Game, KNOCK_CREDIT } = await imp('src/game.js');
const { LEVELS } = await imp('src/levels.js');
const { trickRows, TRICKS, scoreRows } = await imp('src/ui.js');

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

// 1b. #64: what decided each round, so the results card's points add up to the score.
{
  const sum = (p) => p.hits + p.own + p.halo;
  const cases = [
    ['your hit', (g) => forceHit(g, g.player, g.bot, 0.4), 'points', 'hits'],
    ['their own return', (g) => forceHit(g, g.bot, g.bot, 1.0), 'points', 'own'],
    // (#96: one that scores: the duel's free one spent; Pebble's never score, section 4.)
    ['your own return', (g) => { g.freeUsed = true; g.level = { ...g.level, freeReturns: 'first' }; forceHit(g, g.player, g.player, 1.0); }, 'lost', 'own'],
    ['their hit', (g) => forceHit(g, g.bot, g.player, 0.4), 'lost', 'hits'],
    ['the halo on them', (g) => { const f = g.frame(g.bot); const b = g.throwBall(g.player, f.tx, f.ty, 5); g.haloDrop(b, g.bot); }, 'points', 'halo'],
    ['the halo on you', (g) => { g.player.cooldown = 0; const f = g.frame(g.player); const b = g.throwBall(g.player, f.tx, f.ty, 5); g.haloDrop(b, g.player); }, 'lost', 'halo'],
  ];
  for (const [name, act, side, cause] of cases) {
    const g = inPlay(pi);
    act(g);
    const s = g.stats;
    ok(s[side][cause] === 1 && sum(s.points) === g.score.player && sum(s.lost) === g.score.bot,
      `${name} decides the round: ${side}.${cause} = ${s[side][cause]}, points ${JSON.stringify(s.points)} add up to ${g.score.player}:${g.score.bot}`);
  }
  // A ball knocked into a kid by another within KNOCK_CREDIT s is the knocker's; one carried
  // over from an earlier round (it was in the halo) is the halo's.
  const knocked = [
    ['their ball, knocked into them by yours', { player: true, halo: false }, false, 'hits'],
    ['their ball, knocked into them by the halo', { player: false, halo: true }, false, 'halo'],
    ['their ball, knocked into them by their own', { player: false, halo: false }, false, 'own'],
    ['their ball, carried over from the last round', null, true, 'halo'],
  ];
  for (const [name, knock, carried, cause] of knocked) {
    const g = inPlay(pi);
    g.bot.cooldown = 0;
    const f = g.frame(g.bot), ball = g.throwBall(g.bot, f.tx, f.ty, 5);
    ball.cleared = true; ball.carried = carried;
    if (knock) ball.knock = { ...knock, t: g.time - 0.3 };
    g.onHit(ball, g.bot);
    ok(g.stats.points[cause] === 1 && g.score.player === 1, `${name}: points.${cause} = ${g.stats.points[cause]} (${JSON.stringify(g.stats.points)})`);
  }
  {
    const g = inPlay(pi);
    g.bot.cooldown = 0;
    const f = g.frame(g.bot), ball = g.throwBall(g.bot, f.tx, f.ty, 5);
    ball.cleared = true; ball.knock = { player: true, halo: false, t: g.time - KNOCK_CREDIT - 0.1 };
    g.onHit(ball, g.bot);
    ok(g.stats.points.own === 1, `knocked more than ${KNOCK_CREDIT} s before: their own again (${JSON.stringify(g.stats.points)})`);
  }
  // #68: each side's points in plain rows, only the ways that happened.
  const pts = scoreRows({ player: 2, bot: 1 }, { points: { hits: 1, own: 1, halo: 0 }, lost: { hits: 0, own: 1, halo: 0 } });
  const said = (p) => `${p.head}: ${p.rows.map((r) => `${r[0]} ${r[1]}`).join(', ')}`;
  ok(said(pts.you) === 'You scored 2: You hit them 1, Their own snowball got them 1' && said(pts.them) === 'They scored 1: Your own snowball got you 1',
    `results card points (a won 2:1): ${said(pts.you)} / ${said(pts.them)}`);
  const h = TRICKS['HALO DROP'];
  ok(h.text === 'THE HALO!' && h.sub({ isPlayer: true }) === 'IT CAME DOWN ON YOU' && h.sub({ name: 'Mabel' }) === 'IT CAME DOWN ON MABEL',
    `a halo drop's stamp: ${h.text} / ${h.sub({ name: 'Mabel' })}`);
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

// 4. #96: your own returns. On Pebble each knocks you down (RETURN TO SENDER) but scores
//    nothing, and you are up again after GET_UP s with the round going on; on the other moons
//    the first in a duel is free and the next scores; the storm's first too (#102); never free
//    in a duel of two.
{
  const { GET_UP } = await imp('src/game.js');
  const { Storm } = await imp('src/storm.js');
  const { Run } = await imp('src/run.js');
  const own = (g) => { const e = forceHit(g, g.player, g.player, 1.0); const hit = g.events.find((x) => x.type === 'hit'); return { trick: e?.name, free: hit?.free ?? null }; };
  const g = inPlay(pi);
  const a = own(g), downA = g.player.ko, stateA = g.state;
  let t = 0;
  while (g.player.ko && t < 5) { g.update(1 / 60); g.events.length = 0; t += 1 / 60; }
  const b = own(g);
  ok(a.trick === 'RETURN TO SENDER' && a.free === 'pebble' && downA && stateA === 'play' && g.score.bot === 0 && t >= GET_UP && t < GET_UP + 1 &&
    b.free === 'pebble' && g.state === 'play' && g.stats.freeReturns === 2 && g.stats.ownReturns === 2 && g.stats.lost.own === 0,
    `Pebble: your own return knocks you down (${a.trick}, ${a.free}), no point (${g.score.player}:${g.score.bot}), up after ${t.toFixed(2)} s, and the next is free too (${g.stats.freeReturns} free)`);
  const h = inPlay(bi);
  const c = own(h);
  while (h.player.ko) { h.update(1 / 60); h.events.length = 0; }
  const d = own(h);
  ok(c.free === 'first' && d.free === null && h.score.bot === 1 && h.stats.lost.own === 1 && h.stats.freeReturns === 1 && h.state === 'roundEnd',
    `Big Slow: the duel's first own return is free (${c.free}), the second scores (${d.free}, ${h.score.player}:${h.score.bot})`);
  const s = new Storm();
  for (let i = 0; i < 60 * 20 && s.state !== 'play'; i++) { s.update(1 / 60); s.events.length = 0; }
  const e = own(s);
  const run = new Run();
  run.startVersus(0);
  const v = run.game;
  for (let i = 0; i < 60 * 20 && v.state !== 'play'; i++) { v.update(1 / 60); v.events.length = 0; }
  const f = own(v);
  ok(e.free === 'first' && s.mittens === 3 && f.free === null && v.score.bot === 1, `the first is free in Snowball Storm too (#102: ${e.free}, ${s.mittens} mittens), never in Duel a friend (${v.score.player}:${v.score.bot})`);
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
