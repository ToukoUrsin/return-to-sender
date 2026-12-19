// Per-moon sanity under node:  node tools/levels-check.mjs
// - every kid spawns standing on its moon's surface
// - each moon's demo throw does what it is meant to teach; it is gone by GO, and the card
//   can be skipped (#54)
// - on the mountain, the summit makes orbits far easier than the lowlands
// - every moon's look keeps kids, balls and the preview readable (contrast)
import { Game, KID } from '../src/game.js';
import { LEVELS, READ, contrast, groundColor, skyColors, skyStops } from '../src/levels.js';
import { CREW } from '../src/crew.js';
import { simulate, surfaceR } from '../src/physics.js';

let bad = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) bad++; };

/**
 * The demo's flight, whole: the card is held up so the round's start (which fades the demo
 * out during the banner, #54) doesn't cut it short. What it teaches is its path.
 */
function runDemo(li) {
  const g = new Game({ level: li });
  const ghosts = g.balls.filter((b) => b.demo);
  const res = ghosts.map((b) => ({ b, landed: false, t: 0, side: 0, prevSide: Math.sign(b.x), maxR: 0 }));
  let t = 0;
  g.stateT = Infinity;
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

// #54: the demo is gone by GO (it fades out during the round banner), and any input on the
// card skips straight to the banner, on every moon with a demo.
for (let li = 0; li < LEVELS.length; li++) {
  const L = LEVELS[li];
  if (!L.demo) continue;
  for (const skip of [false, true]) {
    const g = new Game({ level: li });
    let t = 0, toBanner = null;
    if (skip) { g.update(0.3); t += 0.3; ok(g.skipCard(), `${L.name}: the card can be skipped`); }
    while (g.state !== 'play' && t < 10) {
      g.update(1 / 60); t += 1 / 60;
      if (toBanner === null && g.state === 'roundStart') toBanner = t;
    }
    const left = g.balls.filter((b) => b.demo).length;
    ok(g.state === 'play' && left === 0 && (!skip || toBanner < 0.4),
      `${L.name}${skip ? ', card skipped' : ''}: banner after ${toBanner?.toFixed(2)} s, demo balls on screen at GO: ${left}`);
  }
}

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
// Looks (#26): every moon has its own palette, and stays readable.
//   ball and aiming-preview colours vs every colour the sky can show: >= 3:1
//   parkas vs the sky (kids stand on the rim, so the sky is what's behind them): >= 3:1
//   parkas vs the ground: >= 3:1, or no worse than on Pebble (today's white snow).
//     No light snow can give Pip's yellow or Mabel's green 3:1 (Pebble: ~1.7 and ~2.1),
//     so for those the bar is "keep today's contrast" (5% slack).
{
  for (const [k, c] of Object.entries(CREW)) ok(READ.parkas[k] === c.style.parka, `READ.parkas.${k} matches crew.js`);
  const hx = (h) => `#${h.toString(16).padStart(6, '0')}`;
  const sig = (L) => JSON.stringify([skyStops(L), groundColor(L, 0), groundColor(L, 1)]);
  ok(new Set(LEVELS.map(sig)).size === LEVELS.length, 'looks: every moon has its own sky and ground');
  const P = LEVELS[0];
  for (const L of LEVELS) {
    const sky = skyColors(L), bodies = L.bodies.length;
    let ballMin = Infinity, prevMin = Infinity, parkaSky = Infinity, worst = '';
    for (const s of sky) {
      ballMin = Math.min(ballMin, contrast(READ.ball, s));
      for (const p of Object.values(READ.preview)) prevMin = Math.min(prevMin, contrast(p, s));
    }
    for (const s of skyStops(L)) for (const p of Object.values(READ.parkas)) parkaSky = Math.min(parkaSky, contrast(p, s));
    let groundOk = true;
    for (let i = 0; i < bodies; i++) for (const [k, p] of Object.entries(READ.parkas)) {
      const r = contrast(p, groundColor(L, i)), base = contrast(p, groundColor(P, 0));
      if (r < 3 && r < base * 0.95) { groundOk = false; worst += ` ${k} ${r.toFixed(2)} (Pebble ${base.toFixed(2)})`; }
    }
    const ground = [...Array(bodies).keys()].map((i) => hx(groundColor(L, i))).join('/');
    ok(ballMin >= 3 && prevMin >= 3, `${L.name} look: ball vs sky >= ${ballMin.toFixed(1)}:1, preview >= ${prevMin.toFixed(1)}:1 (sky ${skyStops(L).map(hx).join('>')})`);
    ok(parkaSky >= 3, `${L.name} look: parkas vs sky >= ${parkaSky.toFixed(1)}:1`);
    ok(groundOk, `${L.name} look: parkas vs ground ${ground} as readable as Pebble${worst}`);
  }
}
console.log(bad ? `FAIL: ${bad}` : 'level checks ok');
process.exit(bad ? 1 : 0);
