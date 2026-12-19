// Plays the scripted opening headlessly:  node tools/intro-check.mjs
// Every script reaches round 1; the bot's demo comes to an idle player (#58); and (#64) a
// throw is possible on every frame of the opening, the demo included, and ends the demo.
import { Game, DEMO_AFTER } from '../src/game.js';

function run(label, throws) {
  const g = new Game({ intro: true });
  const log = [];
  let t = 0, ti = 0, wait = 0.5;
  while (t < 40 && g.round < 1) {
    const dt = 1 / 60;
    if (ti < throws.length && g.canThrow(g.player) && (wait -= dt) <= 0) {
      const [deg, speed] = throws[ti++];
      const f = g.frame(g.player), a = deg * Math.PI / 180;
      // deg measured from horizontal towards the right of the screen (-tangent), up positive
      const dx = -f.tx * Math.cos(a) + f.ux * Math.sin(a), dy = -f.ty * Math.cos(a) + f.uy * Math.sin(a);
      const pv = g.preview(g.player, dx, dy, speed);
      const b = g.throwBall(g.player, dx, dy, speed);
      log.push(`${t.toFixed(2)}s throw ${deg}deg v=${speed} -> ${b.outcome} (preview ${pv.outcome}, band ${pv.band?.map(v => v.toFixed(1)).join('..')}, assisted v=${pv.speed.toFixed(2)})`);
      wait = 0.3;
    }
    g.update(dt); t += dt;
    for (const e of g.events) {
      if (['hint', 'returnToSender', 'slowmo', 'hit', 'round', 'splat'].includes(e.type))
        log.push(`${t.toFixed(2)}s ${e.type}${e.text !== undefined ? ` "${e.text}"` : ''}${e.self !== undefined ? ` self=${e.self} laps=${e.laps.toFixed(2)} trick=${e.trick}` : ''}${e.path ? ` ring points=${e.path.length / 2}` : ''}`);
    }
    g.events.length = 0;
  }
  console.log(`--- ${label}: round=${g.round} state=${g.state} t=${t.toFixed(1)}s`);
  console.log(log.map((l) => '  ' + l).join('\n'));
  return g.round === 1;
}

/**
 * #58: a player who never gets an orbit. `before`: throws before the demo ([deg, speed], a
 * lob or one off the screen), then nothing until DEMO_AFTER s in: the bot shows it (you
 * duck, it throws a flat orbit that comes round and bonks it: RETURN TO SENDER, its own;
 * you are never hit); then "Your turn", the bot back on its feet; one more miss and the
 * duel's card comes anyway, the opening marked done ('introDone').
 */
function demo(label, before) {
  const g = new Game({ intro: true });
  const log = [], seen = {};
  let t = 0, ti = 0, after = false, up = false, demoOn = null, bonk = null, turn = null, card = null, playerHit = false;
  const throwIt = ([deg, speed]) => {
    const f = g.frame(g.player), a = deg * Math.PI / 180;
    const dx = -f.tx * Math.cos(a) + f.ux * Math.sin(a), dy = -f.ty * Math.cos(a) + f.uy * Math.sin(a);
    const b = g.throwBall(g.player, dx, dy, speed);
    log.push(`${t.toFixed(2)}s throw ${deg}deg v=${speed} -> ${b?.outcome}`);
  };
  while (t < 40 && g.state === 'intro') {
    if (ti < before.length && t > 0.5 + ti * 2.5 && g.canThrow(g.player)) throwIt(before[ti++]);
    // After "Your turn": one more miss (a lob).
    if (turn !== null && !after && t > turn + 0.5 && g.canThrow(g.player)) { throwIt([45, 10]); after = true; }
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) {
      seen[e.type] = true;
      if (e.type === 'introDemo' && e.on) demoOn = t;
      if (e.type === 'hit' && e.kid.isPlayer) playerHit = true;
      if (e.type === 'trick' && e.name === 'RETURN TO SENDER' && e.kid === g.bot && e.thrower === g.bot) bonk = t;
      if (e.type === 'hint' && e.text === 'Your turn') { turn = t; up = !g.bot.ko && !g.player.locked && g.canThrow(g.player); }
      if (e.type === 'card') card = t;
      if (['hint', 'introDemo', 'trick', 'hit', 'card', 'introDone', 'throw'].includes(e.type))
        log.push(`${t.toFixed(2)}s ${e.type}${e.text !== undefined ? ` "${e.text}"` : ''}${e.on !== undefined ? ` on=${e.on}` : ''}${e.name ? ` ${e.name}` : ''}${e.kid ? ` ${e.kid.name}` : ''}`);
    }
    g.events.length = 0;
  }
  const good = demoOn !== null && Math.abs(demoOn - DEMO_AFTER) < 0.1 && bonk !== null && !playerHit && turn !== null && up && card !== null && seen.introDone && g.state === 'card';
  console.log(`--- ${label}: demo at ${demoOn?.toFixed(2)} s, bonk ${bonk?.toFixed(2)} s, your turn ${turn?.toFixed(2)} s, card ${card?.toFixed(2)} s, player hit ${playerHit} -> ${good ? 'ok' : 'FAIL'}`);
  console.log(log.map((l) => '  ' + l).join('\n'));
  return good;
}

/**
 * #64 (playtest 5: the opening played itself for ~20 s and drags were refused with "Hold
 * on…"). Idle: a throw is possible on every frame of the first 20 s, the bot's demo
 * included, the hint offers the skip, and the demo ball never hits you. Then a throw `at`
 * s into the demo ends it on that frame, and that throw (a flat orbit) still lands the joke.
 */
function agency(label, at) {
  const g = new Game({ intro: true });
  let t = 0, refused = 0, frames = 0, demoOn = null, demoOff = null, skipHint = null, thrown = null, joke = null, playerHit = false;
  while (t < 40 && g.round < 1) {
    if (thrown === null && g.state === 'intro') { frames++; if (!g.canThrow(g.player)) refused++; }
    if (thrown === null && demoOn !== null && t >= demoOn + at) {
      const f = g.frame(g.player);
      g.throwBall(g.player, -f.tx, -f.ty, 19);
      thrown = t;
    }
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) {
      if (e.type === 'introDemo') { if (e.on) demoOn = t; else demoOff = { t, skipped: e.skipped }; }
      if (e.type === 'hint' && e.skip) skipHint = e.text;
      if (e.type === 'hit' && e.kid.isPlayer && !e.self) playerHit = true;
      if (e.type === 'returnToSender') joke = t;
    }
    g.events.length = 0;
  }
  const good = refused === 0 && frames > 0 && demoOn !== null && /throw to skip/.test(skipHint || '') && !playerHit &&
    demoOff?.skipped && Math.abs(demoOff.t - thrown) < 0.05 && joke !== null && g.round === 1;
  console.log(`--- ${label}: a throw possible on ${frames - refused}/${frames} frames before it, demo at ${demoOn?.toFixed(2)} s ("${skipHint}"), ` +
    `thrown ${thrown?.toFixed(2)} s, demo ended ${demoOff?.t.toFixed(2)} s (skipped ${demoOff?.skipped}), joke ${joke?.toFixed(2)} s, hit by the demo ${playerHit}, round ${g.round} -> ${good ? 'ok' : 'FAIL'}`);
  return good;
}

const ok = [
  agency('throw 1 s into the bot\'s demo', 1),
  agency('throw 4 s into the bot\'s demo (its ball near you)', 4),
  run('good first throw', [[0, 19]]),
  run('fast near-escape orbit', [[2, 22.5]]),
  run('short, long, then assisted', [[30, 12], [5, 27], [40, 15]]),
  run('upwards throw left side', [[175, 19]]),
  demo('no throw at all: the bot shows it', []),
  demo('a lob, then nothing', [[50, 12]]),
  demo('off the screen, then nothing', [[5, 30]]),
].every(Boolean);
console.log(ok ? 'PASS: every script reached round 1' : 'FAIL');
process.exit(ok ? 0 : 1);
