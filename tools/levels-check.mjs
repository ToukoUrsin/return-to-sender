// Per-moon sanity under node:  node tools/levels-check.mjs
// - every kid spawns standing on its moon's surface
// - each moon's demo throw does what it is meant to teach
// - on the mountain, the summit makes orbits far easier than the lowlands
import { Game, KID } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { simulate, surfaceR } from '../src/physics.js';

let bad = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) bad++; };

function runDemo(li) {
  const g = new Game({ level: li });
  const ghosts = g.balls.filter((b) => b.demo);
  const res = ghosts.map((b) => ({ b, landed: false, t: 0, side: 0, prevSide: Math.sign(b.x), maxR: 0 }));
  let t = 0;
  g.update(0);
  while (t < 9 && res.some((r) => !r.landed && g.balls.includes(r.b))) {
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) if (e.type === 'splat') { const r = res.find((q) => q.b === e.ball); if (r) { r.landed = true; r.t = t; } }
    g.events.length = 0;
    for (const r of res) if (g.balls.includes(r.b)) {
      const s = Math.sign(r.b.x); if (s && s !== r.prevSide) { r.side++; r.prevSide = s; }
      r.maxR = Math.max(r.maxR, Math.hypot(r.b.x, r.b.y)); r.t = t;
    }
  }
  return { g, res };
}

for (let li = 0; li < LEVELS.length; li++) {
  const L = LEVELS[li];
  const g = new Game({ level: li });
  for (const k of g.kids) {
    const f = g.feetPos(k), b = g.bodyOf(k);
    const off = Math.abs(Math.hypot(f.x - b.x, f.y - b.y) - surfaceR(b, f.a));
    if (off > 1e-6) ok(false, `${L.name}: ${k.name} not on the surface (${off})`);
  }
  ok(g.kids.length === 1 + L.bots, `${L.name}: ${g.kids.length - 1} bot(s), state ${g.state}`);
}

{ const { res } = runDemo(1); ok(res.length === 1 && !res[0].landed && res[0].t > 6, `Big Slow demo: a long lazy lap (${res[0].t.toFixed(1)} s aloft)`); }
{ const { res } = runDemo(2);
  ok(res.length === 2 && !res[0].landed && res[1].landed, `Spinner demo: with the spin it orbits (${res[0].landed ? 'landed' : 'aloft'}), against it lands after ${res[1].t.toFixed(1)} s`); }
{ const { res } = runDemo(3); ok(res.length === 1 && !res[0].landed && res[0].side >= 2, `Double Moon demo: figure-eight, ${res[0].side} crossings, max r ${res[0].maxR.toFixed(1)}`); }
{ const { res } = runDemo(4); ok(res.length === 1 && !res[0].landed && res[0].t > 6, `Mountain demo: flat throw from the summit stays up (${res[0].t.toFixed(1)} s)`); }

// Mountain: from the lowlands no flat throw orbits (the peak is in the way).
{
  const g = new Game({ level: 4 });
  const k = g.player, b = g.bodyOf(k);
  let lowOrbits = 0;
  for (let v = 10; v < 26; v += 0.5) for (const side of [-1, 1]) {
    const rel = g.release(k), f = g.frame(k);
    const s = simulate(rel.x, rel.y, rel.vx + f.tx * side * v, rel.vy + f.ty * side * v, g.bodies, { maxT: 12 });
    if (s.outcome === 'orbit') lowOrbits++;
  }
  k.theta = b.peak.angle;
  let topOrbits = 0;
  for (let v = 10; v < 26; v += 0.5) for (const side of [-1, 1]) {
    const rel = g.release(k), f = g.frame(k);
    const s = simulate(rel.x, rel.y, rel.vx + f.tx * side * v, rel.vy + f.ty * side * v, g.bodies, { maxT: 12 });
    if (s.outcome === 'orbit') topOrbits++;
  }
  // Lowland orbits exist (fast high ellipses over the peak) but the summit is far easier.
  ok(topOrbits >= 3 * lowOrbits, `Mountain: flat throws that go all the way round: ${topOrbits} from the summit vs ${lowOrbits} from the lowlands`);
}
// Spinner: kids ride the surface.
{
  const g = new Game({ level: 2 });
  const a0 = g.kidAngle(g.player);
  for (let i = 0; i < 120; i++) g.update(1 / 60);
  ok(Math.abs(g.kidAngle(g.player) - a0 - 0.45 * 2) < 0.05, `Spinner: standing kid is carried ${(g.kidAngle(g.player) - a0).toFixed(2)} rad in 2 s`);
}
console.log(bad ? `FAIL: ${bad}` : 'level checks ok');
process.exit(bad ? 1 : 0);
