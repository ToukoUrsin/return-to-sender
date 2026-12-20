// A whole run, headless:  node tools/run-check.mjs
// Title -> scripted opening -> five moons -> finish; then "Play again" must skip the opening.
// The player is driven by a bot (and makes the opening's flat throw itself).
import { Run, better, readBest, MITTENS } from '../src/run.js';
import { Bot } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';
import { resultsButton, bestLine } from '../src/ui.js';

const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

function play(run, label) {
  const log = [];
  let me = null, t = 0, sawIntro = false, sawCards = 0;
  const playerBot = () => {
    me = new Bot(run.game, run.game.player, () => run.game.bots.find((b) => !b.ko), 0);
    me.reset();
  };
  if (run.state === 'title') run.start();
  playerBot();
  while (run.state !== 'finish' && t < 4000) {
    const g = run.game;
    if (g.state === 'intro' && g.canThrow(g.player)) {
      sawIntro = true;
      const f = g.frame(g.player);
      g.throwBall(g.player, -f.tx, -f.ty, 19.5);
    }
    me.update(1 / 60);
    run.update(1 / 60); t += 1 / 60;
    for (const e of run.events) {
      if (e.type === 'round') me.reset();
      if (e.type === 'card') { sawCards++; log.push(`${t.toFixed(0)}s card ${e.level.name}`); }
      if (e.type === 'returnToSender') log.push(`${t.toFixed(0)}s RETURN TO SENDER (intro)`);
      if (e.type === 'results') {
        const r = e.result;
        log.push(`${t.toFixed(0)}s ${r.name}: ${r.won ? 'WON' : 'lost'} ${r.score.player}:${r.score.bot} hits ${r.stats.hits} atw ${r.stats.atw} bank ${r.stats.bank} own ${r.stats.ownReturns} mittens ${r.mittens}`);
        run.next();
        if (run.state === 'moon') playerBot();
      }
      if (e.type === 'finish') log.push(`${t.toFixed(0)}s FINISH ${JSON.stringify(e.totals)} best=${e.isBest}`);
    }
    run.events.length = 0;
  }
  console.log(`--- ${label}\n` + log.map((l) => '  ' + l).join('\n'));
  return { sawIntro, sawCards, t };
}

const run = new Run({ storage });
ok(run.state === 'title' && run.game.state === 'title' && run.game.kids.length === 1, 'starts on the title: one kid, no bots');
ok(run.game.balls.length === 1 && run.game.balls[0].title, 'title has its circling snowball');
const a = play(run, 'first run');
ok(a.sawIntro, 'first run plays the scripted opening');
{
  const t = run.totals();
  ok(a.sawCards === run.results.length, `one name card per duel played (${a.sawCards}, ${run.results.length} duels)`);
  ok(run.state === 'finish' && (t.moons === LEVELS.length || (t.out && t.mittensLost === MITTENS)),
    `reaches the finish card: all five moons cleared or out of mittens (${t.moons} moons, ${t.mittensLost} mittens lost, out=${t.out})`);
}
ok(!!mem.get('rts-best') && !!mem.get('rts-intro-done'), 'best result and intro flag saved');
{
  const t = run.totals(), sum = (k) => run.results.reduce((n, r) => n + (r.stats[k] || 0), 0);
  ok(['hits', 'atw', 'bank', 'ownReturns', 'doubleReturns', 'botReturns'].every((k) => t[k] === sum(k)),
    `totals add up every moon's counts, tricks included (${JSON.stringify(t)})`);
  ok(run.results.every((r) => r.multiBody === (r.name === 'Double Moon')), 'results know which duel had two moons (Moon Bank row)');
  // #64: the card's points (your hits, their own snowballs, the halo) add up to the score.
  const add = (p) => (p ? p.hits + p.own + p.halo : NaN);
  const bad = run.results.filter((r) => add(r.stats.points) !== r.score.player || add(r.stats.lost) !== r.score.bot);
  ok(!bad.length, `every results card's points add up to its score (${run.results.map((r) => `${r.score.player}:${r.score.bot} = ${JSON.stringify(r.stats.points)}`).join('; ')})`);
}
run.start();
const b = play(run, 'play again');
ok(!b.sawIntro, 'play again skips the opening');
// ?moon=4, as main.js does it: the new game is announced before the first frame.
{
  const r = new Run({ storage: null });
  r.events.length = 0;
  r.results = []; r.moonIndex = 3; r.startMoon();
  const ge = r.events.find((e) => e.type === 'game');
  ok(ge && ge.game === r.game && ge.game.level.name === 'Double Moon' && r.game.state !== 'intro',
    `?moon=4 announces Double Moon (no opening) before any update (${ge?.game.level.name})`);
}
// URL flags on a fresh visit (no 'rts-intro-done'), built exactly as main.js does.
{
  const boot = (q) => {
    const params = new URLSearchParams(q);
    const r = new Run({ storage: null, forceIntro: params.has('intro'), skipIntro: params.has('skip') });
    r.boot({ moon: Number(params.get('moon')), skip: params.has('skip') });
    return r;
  };
  for (const [q, intro, moon] of [
    ['?moon=1&skip', false, 'Pebble'], ['?moon=1', true, 'Pebble'], ['?moon=3&skip', false, null],
    ['?skip', false, 'Pebble'], ['?intro&skip', true, 'Pebble'], ['?moon=1&intro&skip', true, 'Pebble'],
  ]) {
    const r = boot(q), g = r.game;
    ok(r.state === 'moon' && (g.state === 'intro') === intro && (!moon || g.level.name === moon),
      `${q}: first game ${intro ? 'plays' : 'skips'} the opening (state=${g.state}, ${g.level.name})`);
  }
  const t = boot('');
  ok(t.state === 'title', 'no flags: the title');
  const s = boot('?skip');
  s.start();
  ok(s.game.state !== 'intro', '?skip: "Play again" still skips the opening');
}
// Mittens: a forced loss replays the same moon (no opening, no demo); three losses end the
// run. Rounds are decided by game.endRound as soon as play starts (the real path to duelEnd).
function forced(r, outcomes) {
  const seen = [];
  let t = 0, demo = false;
  while (r.state !== 'finish' && t < 600 && seen.length < outcomes.length) {
    const g = r.game;
    if (g.state === 'intro') { seen.push({ intro: true }); break; }
    if (g.state === 'card' && g.balls.some((b) => b.demo)) demo = true;
    if (g.state === 'play') g.endRound(outcomes[seen.length]);
    r.update(1 / 60); t += 1 / 60;
    for (const e of r.events) {
      if (e.type === 'results') {
        seen.push({ ...e, demo, retry: e.result.retry, button: resultsButton(e.result, e.last) });
        demo = false;
        r.next();
      }
      if (e.type === 'finish') seen.at(-1).finish = e;
    }
    r.events.length = 0;
  }
  return seen;
}
{
  const fresh = () => { const m = new Map(); return { m, s: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } }; };
  // Lose Spinner (it has a demo throw) three times.
  const r = new Run({ storage: fresh().s });
  r.boot({ moon: 3 });
  const lose = forced(r, [false, false, false]);
  ok(lose.length === 3 && lose.every((x) => !x.intro && x.result.name === 'Spinner'),
    `three losses replay the same moon (${lose.map((x) => x.intro ? 'INTRO' : x.result.name).join(', ')})`);
  ok(lose.map((x) => x.result.mittens).join() === '2,1,0', `each loss costs a mitten (${lose.map((x) => x.result.mittens).join()})`);
  ok(lose[0].demo && !lose[1].demo && !lose[2].demo, 'the first try shows the demo throw, retries skip it');
  ok(!lose[0].retry && lose[1].retry && lose[2].retry, 'retries are marked as such (name card says TRY AGAIN)');
  ok(lose.map((x) => x.button).join() === 'Try again,Try again,Finish', `lost cards offer Try again, the last Finish (${lose.map((x) => x.button).join()})`);
  const fin = lose[2].finish;
  ok(r.state === 'finish' && fin && fin.totals.out === 'Spinner' && fin.totals.mittensLost === 3 && fin.totals.moons === 0,
    `out of mittens ends the run on the finish card (out=${fin?.totals.out})`);
  r.introDone = true;              // as after the opening's bonk
  r.start();
  ok(r.mittens === MITTENS && r.state === 'moon' && r.game.state !== 'intro' && r.game.level.name === 'Pebble' && !r.retry,
    'Play again: three mittens, Pebble, no opening');

  // Lose the opening's moon: the opening never replays.
  const st2 = fresh();
  const r2 = new Run({ storage: st2.s, forceIntro: true });
  r2.start();
  ok(r2.game.state === 'intro', 'first run: the opening plays');
  r2.game.events.push({ type: 'duelEnd', won: false, score: { player: 0, bot: 2 }, stats: { ...r2.game.stats } });
  r2.update(0);
  r2.next();
  ok(r2.state === 'moon' && r2.game.state === 'card' && r2.retry, `losing the opening's moon retries without the opening (${r2.game.state})`);

  // A forced win moves on; a loss later on retries that moon; wins and losses mix in the totals.
  const r3 = new Run({ storage: fresh().s, skipIntro: true });
  r3.start();
  const mix = forced(r3, [true, false, true, true, true, true]);
  const order = LEVELS.map((L) => L.name);
  ok(mix.map((x) => x.result.name).join() === [order[0], order[1], ...order.slice(1)].join(),
    `a win advances, a loss replays (${mix.map((x) => x.result.name).join()})`);
  ok(mix[0].button === 'Next moon' && mix[1].button === 'Try again' && mix.at(-1).button === 'Finish', 'won: Next moon, lost: Try again, last moon: Finish');
  const ft = mix.at(-1).finish?.totals;
  ok(ft && ft.moons === 5 && ft.mittensLost === 1 && ft.mittens === 2 && !ft.out, `cleared run: 5 moons, 1 mitten lost (${JSON.stringify(ft && { moons: ft.moons, lost: ft.mittensLost })})`);
}
// better(): moons cleared, then fewer mittens lost, then hits, then fewer own returns.
{
  const R = (moons, mittensLost, hits, ownReturns = 0) => ({ moons, mittensLost, hits, ownReturns });
  ok(better(R(3, 2, 1), R(2, 0, 9)), 'better: more moons beats fewer mittens lost and more hits');
  ok(better(R(3, 0, 1), R(3, 1, 9)) && !better(R(3, 1, 9), R(3, 0, 1)), 'better: same moons, fewer mittens lost wins over hits');
  ok(better(R(3, 1, 5), R(3, 1, 4)) && !better(R(3, 1, 4), R(3, 1, 5)), 'better: then more hits');
  ok(better(R(3, 1, 4, 0), R(3, 1, 4, 2)) && !better(R(3, 1, 4, 2), R(3, 1, 4, 0)), 'better: then fewer own returns');
  ok(better(R(0, 3, 0), null), 'better: anything beats no best');
  // Old-format bests (today's main): no mittensLost field, read as 0 mittens lost.
  const old = { moons: 3, hits: 6, atw: 1, bank: 0, ownReturns: 1, doubleReturns: 0, botReturns: 0, played: 5, at: 1797000000000 };
  ok(readBest(old).mittensLost === 0 && readBest(old).moons === 3, 'old save reads as "moons won, 0 mittens lost"');
  ok(!better(R(3, 1, 9), old) && better(R(3, 0, 7), old) && better(R(4, 3, 0), old), 'new results compare against an old save as 0 mittens lost');
  ok(readBest('junk') === null && readBest({}) === null, 'an unreadable best is ignored');
  const m = new Map([['rts-best', JSON.stringify(old)], ['rts-intro-done', 'true']]);
  const r = new Run({ storage: { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) } });
  ok(r.best && r.best.moons === 3 && r.best.mittensLost === 0, 'an old-format rts-best still loads');
  ok(bestLine(r.best, false, 5) === 'Best: 3 / 5 moons, 0 mittens lost, 6 hits', `finish card names an old best (${bestLine(r.best, false, 5)})`);
  m.set('rts-best', '{not json');
  ok(new Run({ storage: { getItem: (k) => m.get(k) ?? null, setItem() {} } }).best === null, 'a corrupt rts-best loads as no best');
}
const run2 = new Run({ storage });
ok(run2.introDone && run2.best, 'a new session remembers the opening and the best result');
console.log(bad ? `FAIL: ${bad}` : 'run checks ok');
process.exit(bad ? 1 : 0);
