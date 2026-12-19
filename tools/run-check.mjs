// A whole run, headless:  node tools/run-check.mjs
// Title -> scripted opening -> five moons -> finish; then "Play again" must skip the opening.
// The player is driven by a bot (and makes the opening's flat throw itself).
import { Run } from '../src/run.js';
import { Bot } from '../src/bots.js';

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
  while (run.state !== 'finish' && t < 1500) {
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
        log.push(`${t.toFixed(0)}s ${r.name}: ${r.won ? 'WON' : 'lost'} ${r.score.player}:${r.score.bot} hits ${r.stats.hits} atw ${r.stats.atw} bank ${r.stats.bank} own ${r.stats.ownReturns}`);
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
ok(a.sawCards === 5, `five name cards (${a.sawCards})`);
ok(run.state === 'finish' && run.results.length === 5, 'reaches the finish card after five moons');
ok(!!mem.get('rts-best') && !!mem.get('rts-intro-done'), 'best result and intro flag saved');
{
  const t = run.totals(), sum = (k) => run.results.reduce((n, r) => n + (r.stats[k] || 0), 0);
  ok(['hits', 'atw', 'bank', 'ownReturns', 'doubleReturns', 'botReturns'].every((k) => t[k] === sum(k)),
    `totals add up every moon's counts, tricks included (${JSON.stringify(t)})`);
  ok(run.results.filter((r) => r.multiBody).length === 1, 'results know which duel had two moons (Moon Bank row)');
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
const run2 = new Run({ storage });
ok(run2.introDone && run2.best, 'a new session remembers the opening and the best result');
console.log(bad ? `FAIL: ${bad}` : 'run checks ok');
process.exit(bad ? 1 : 0);
