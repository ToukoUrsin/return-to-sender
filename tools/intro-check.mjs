// Plays the scripted opening headlessly:  node tools/intro-check.mjs
// Every script reaches round 1; the bot's demo comes to an idle player (#58); and (#64) a
// throw is possible on every frame of the opening, the demo included, and ends the demo.
// #74 (playtest 7: ~45 s from Click to start to the first scored round): every scripted first
// run, a good throw, misses, an idle player, a throw into the bot's demo, reaches its first GO
// within FIRST_GO_MAX s of the start; the demo comes only to a player who hasn't thrown; the
// moon's card after the opening is a short banner with no demo throw.
import { Game, DEMO_AFTER, OPENING_MAX, FIRST_GO_MAX } from '../src/game.js';

let fails = 0;
const goes = [];
/** Steps g to its first GO (state 'play'); returns s from the start, and collects events. */
function toGo(g, each, log) {
  let t = 0;
  const seen = { card: null, events: [] };
  while (t < 60 && g.state !== 'play') {
    each?.(t);
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) {
      seen.events.push({ ...e, at: t });
      if (e.type === 'card') seen.card = e;
      if (log && ['hint', 'returnToSender', 'slowmo', 'hit', 'round', 'splat', 'introDemo', 'introDone', 'card', 'trick'].includes(e.type)) {
        log.push(`${t.toFixed(2)}s ${e.type}${e.text !== undefined ? ` "${e.text}"` : ''}${e.on !== undefined ? ` on=${e.on}` : ''}` +
          `${e.name ? ` ${e.name}` : ''}${e.self !== undefined ? ` self=${e.self} laps=${e.laps.toFixed(2)}` : ''}${e.type === 'card' ? ` ${e.time.toFixed(1)} s, demo ${e.demo}` : ''}`);
      }
    }
    g.events.length = 0;
  }
  return { t, ...seen };
}
/** A throw by the player, deg from horizontal towards the screen's right (-tangent), up positive. */
function throwAt(g, deg, speed) {
  const f = g.frame(g.player), a = deg * Math.PI / 180;
  return g.throwBall(g.player, -f.tx * Math.cos(a) + f.ux * Math.sin(a), -f.ty * Math.cos(a) + f.uy * Math.sin(a), speed);
}
/** The card that follows the opening: brief, no demo throw, at most 1.5 s. */
const briefCard = (c) => !!c && c.brief && !c.demo && c.time <= 1.5;
function report(label, good, go, detail, log) {
  goes.push(go.t);
  const fast = go.t <= FIRST_GO_MAX;
  const all = good && fast && briefCard(go.card);
  console.log(`${all ? 'ok  ' : 'FAIL'} ${label}: first GO ${go.t.toFixed(1)} s from the start (most ${FIRST_GO_MAX}), card ${go.card ? `${go.card.time.toFixed(1)} s, demo ${go.card.demo}` : 'none'}${detail ? `; ${detail}` : ''}`);
  if (!all && log) console.log(log.map((l) => '  ' + l).join('\n'));
  if (!all) fails++;
}

/** Throws at the given times ([s, deg, speed]); the joke must land (RETURN TO SENDER, your own). */
function run(label, throws) {
  const g = new Game({ intro: true }), log = [];
  let ti = 0;
  const go = toGo(g, (t) => {
    if (ti < throws.length && g.state === 'intro' && g.canThrow(g.player) && t >= throws[ti][0]) {
      const [, deg, speed] = throws[ti++];
      const pv = g.preview(g.player, ...(() => { const f = g.frame(g.player), a = deg * Math.PI / 180; return [-f.tx * Math.cos(a) + f.ux * Math.sin(a), -f.ty * Math.cos(a) + f.uy * Math.sin(a)]; })(), speed);
      const b = throwAt(g, deg, speed);
      log.push(`${t.toFixed(2)}s throw ${deg}deg v=${speed} -> ${b?.outcome} (preview ${pv.outcome}, assisted v=${pv.speed.toFixed(2)})`);
    }
  }, log);
  const joke = go.events.find((e) => e.type === 'returnToSender');
  const demo = go.events.some((e) => e.type === 'introDemo' && e.on);
  report(label, !!joke && !demo && g.round === 1, go, `the joke at ${joke ? joke.at.toFixed(1) + ' s' : 'never'}, bot's demo ${demo}`, log);
}

/**
 * #58 / #74: a player who never throws. DEMO_AFTER s in the bot shows it (a flat orbit that
 * comes round and bonks it: RETURN TO SENDER, its own; you are never hit), and then the duel
 * starts (the opening marked done).
 */
function idle() {
  const g = new Game({ intro: true }), log = [];
  const go = toGo(g, null, log);
  const on = go.events.find((e) => e.type === 'introDemo' && e.on);
  const bonk = go.events.find((e) => e.type === 'trick' && e.name === 'RETURN TO SENDER' && e.kid === g.bot && e.thrower === g.bot);
  const hit = go.events.some((e) => e.type === 'hit' && e.kid.isPlayer);
  const done = go.events.some((e) => e.type === 'introDone');
  const turn = go.events.some((e) => e.type === 'hint' && /Your turn/.test(e.text || ''));
  report('no throw at all: the bot shows it, then the duel', !!on && Math.abs(on.at - DEMO_AFTER) < 0.1 && !!bonk && !hit && done && !turn, go,
    `demo at ${on?.at.toFixed(2)} s, bonk ${bonk?.at.toFixed(2)} s, player hit ${hit}`, log);
}

/**
 * #74: the bot's demo only for a player who hasn't thrown: after a miss there is none; the
 * next throw is helped into the orbit band, and OPENING_MAX s in with nothing flying the duel
 * starts anyway.
 */
function missThenIdle(label, first) {
  const g = new Game({ intro: true }), log = [];
  let thrown = false;
  const go = toGo(g, (t) => { if (!thrown && t >= 2 && g.canThrow(g.player)) { throwAt(g, ...first); thrown = true; } }, log);
  const demo = go.events.some((e) => e.type === 'introDemo' && e.on);
  const done = go.events.find((e) => e.type === 'introDone');
  report(label, !demo && !!done && Math.abs(done.at - OPENING_MAX) < 0.1, go, `no demo ${!demo}, the duel at ${done?.at.toFixed(1)} s (OPENING_MAX ${OPENING_MAX})`, log);
}

/**
 * #64 (playtest 5: the opening played itself for ~20 s and drags were refused with "Hold
 * on…"). Idle: a throw is possible on every frame of the opening, the bot's demo included,
 * the hint offers the skip, and the demo ball never hits you. Then a throw `at` s into the
 * demo ends it on that frame, and that throw (a flat orbit) still lands the joke.
 */
function agency(label, at) {
  const g = new Game({ intro: true });
  let refused = 0, frames = 0, demoOn = null, thrown = null;
  const go = toGo(g, (t) => {
    if (thrown === null && g.state === 'intro') { frames++; if (!g.canThrow(g.player)) refused++; }
    if (demoOn === null && g.intro.demo) demoOn = t;
    if (thrown === null && demoOn !== null && t >= demoOn + at) {
      const f = g.frame(g.player);
      g.throwBall(g.player, -f.tx, -f.ty, 19);
      thrown = t;
    }
  });
  const off = go.events.find((e) => e.type === 'introDemo' && !e.on);
  const skipHint = go.events.find((e) => e.type === 'hint' && e.skip)?.text;
  const hit = go.events.some((e) => e.type === 'hit' && e.kid.isPlayer && !e.self);
  const joke = go.events.find((e) => e.type === 'returnToSender');
  const good = refused === 0 && frames > 0 && demoOn !== null && /throw to skip/.test(skipHint || '') && !hit &&
    off?.skipped && Math.abs(off.at - thrown) < 0.05 && !!joke && g.round === 1;
  report(label, good, go, `a throw possible on ${frames - refused}/${frames} frames before it, demo at ${demoOn?.toFixed(2)} s ("${skipHint}"), ` +
    `thrown ${thrown?.toFixed(2)} s, demo ended ${off?.at.toFixed(2)} s (skipped ${off?.skipped}), joke ${joke?.at.toFixed(2)} s, hit by the demo ${hit}`);
}

agency('throw 1 s into the bot\'s demo', 1);
agency('throw 4 s into the bot\'s demo (its ball near you)', 4);
run('good first throw', [[3, 0, 19]]);
run('fast near-escape orbit', [[3, 2, 22.5]]);
run('a lob, then a helped flat throw', [[2, 30, 12], [6, 5, 27]]);
run('off the screen, then a lob: helped into orbit', [[2, 5, 30], [6, 40, 15]]);
run('upwards throw left side', [[3, 175, 19]]);
idle();
missThenIdle('a lob, then nothing: no demo, the duel anyway', [50, 12]);
missThenIdle('off the screen, then nothing', [5, 30]);
console.log(`first GO: ${Math.min(...goes).toFixed(1)}-${Math.max(...goes).toFixed(1)} s from the start over ${goes.length} scripted first runs (most ${FIRST_GO_MAX})`);
console.log(fails ? `FAIL: ${fails} opening scripts` : 'PASS: every script reached round 1');
process.exit(fails ? 1 : 0);
