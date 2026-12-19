// Sanity-checks the physics under node:  node tools/orbit-check.mjs
import { DT, makeParticle, verlet, energy, angleDelta, classifyKepler, orbitBand, simulate } from '../src/physics.js';
import { LEVELS, HAND } from '../src/levels.js';

const L = LEVELS[0];
const body = L.bodies[0];
const r0 = L.R + HAND;
const f = (n, d = 3) => n.toFixed(d);
console.log(`Moon ${L.name}: R=${L.R} GM=${f(L.gm, 1)} g=${f(L.g, 2)} vCirc=${f(L.vCirc, 2)} vEsc=${f(L.vEsc, 2)} vMin=${f(L.vMin, 2)} vMax=${f(L.vMax, 2)}`);

// 1. Circular orbit at hand height: measure period and drift over 50 laps.
const p = makeParticle(0, r0, -L.vCirc, 0, L.bodies);
const E0 = energy(p, L.bodies);
let prev = Math.atan2(p.y, p.x), swept = 0, t = 0, lapTimes = [];
while (lapTimes.length < 50) {
  verlet(p, L.bodies, DT); t += DT;
  const a = Math.atan2(p.y, p.x);
  const before = swept;
  swept += angleDelta(prev, a); prev = a;
  if (Math.floor(Math.abs(swept) / (2 * Math.PI)) > Math.floor(Math.abs(before) / (2 * Math.PI))) lapTimes.push(t);
}
const r = Math.hypot(p.x, p.y);
console.log(`circular: lap1=${f(lapTimes[0])}s (target ${L.lap}s) lap50 avg=${f(t / 50)}s  radius after 50 laps=${f(r, 4)} (start ${r0})  dE/E=${(Math.abs(energy(p, L.bodies) - E0) / Math.abs(E0)).toExponential(2)}`);

// 2. Return-to-sender: a 20% faster tangential throw must come back to its release point.
for (const k of [0.97, 1.0, 1.1, 1.25]) {
  const v = L.vCirc * k;
  const s = simulate(0, r0, -v, 0, L.bodies, { maxT: 30 });
  const ex = s.points[s.points.length - 2], ey = s.points[s.points.length - 1];
  console.log(`tangential ${f(k, 2)}*vCirc: outcome=${s.outcome} lap=${f(s.lapT)}s  miss distance at release angle=${f(Math.hypot(ex, ey - r0), 3)}`);
}

// 3. Orbit band by throw angle above horizontal.
for (const deg of [0, 10, 20, 30, 45, 60]) {
  const a = (deg * Math.PI) / 180;
  const band = orbitBand(0, r0, -Math.cos(a), Math.sin(a), body, L.vMax);
  const fr = (v) => (v - L.vMin) / (L.vMax - L.vMin);
  console.log(`angle ${String(deg).padStart(2)}deg: orbit band ${band ? `${f(band[0], 2)}..${f(band[1], 2)} (power ${f(fr(band[0]), 2)}..${f(fr(band[1]), 2)})` : 'none'}`);
}

// 4. Integrator agrees with analytic classification on random throws.
let agree = 0, N = 300;
for (let i = 0; i < N; i++) {
  const a = Math.random() * Math.PI, v = L.vMin + Math.random() * (L.vMax - L.vMin);
  const vx = Math.cos(a) * v, vy = Math.sin(a) * v;
  const ana = classifyKepler(0, r0, vx, vy, body);
  const num = simulate(0, r0, vx, vy, [{ ...body, gm: body.gm }, { x: 0, y: 1e9, gm: 0, r: 0 }], { maxT: 60 }).outcome;
  if (ana === num || (ana === 'escape' && num === 'orbit')) agree++;
  else console.log('  mismatch', f(a), f(v), ana, num);
}
console.log(`classification agreement: ${agree}/${N}`);
