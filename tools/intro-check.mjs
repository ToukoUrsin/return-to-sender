// Plays the scripted opening headlessly:  node tools/intro-check.mjs
import { Game } from '../src/game.js';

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

const ok = [
  run('good first throw', [[0, 19]]),
  run('fast near-escape orbit', [[2, 22.5]]),
  run('short, long, then assisted', [[30, 12], [5, 27], [40, 15]]),
  run('upwards throw left side', [[175, 19]]),
].every(Boolean);
console.log(ok ? 'PASS: every script reached round 1' : 'FAIL');
process.exit(ok ? 0 : 1);
