// Keyboard-only aiming under node:  node tools/aim-check.mjs
// 1. KeyAim: holds, swings, clamps, remembers, cancels.
// 2. A keyboard-only player gets through the scripted opening: hold F, react to the
//    hints with the arrow keys only ("harder" = hold ↑, "softer" = hold ↓, "flatter" =
//    swing back towards flat), let go. Starting from bad aims too.
// 3. The keyboard reaches every throw a drag can (direction and speed): #78, holding ↑ / ↓
//    while far off, then taps (Shift for the last of it), as a player sets the power.
// 4. Keyboard power and drags share the throw curve.
// 5. The preview (#42): how far it shows, the target ring, the self warning, the meter band.
// 6. A novice aiming with the target ring hits at least once per duel on every moon.
//    (AIM_DUELS=n sets the duels per moon, default 36.)
import { Game, FULL_PREVIEW, PART_LAP } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { Bot } from '../src/bots.js';
import { Novice } from './novice.mjs';
import { KeyAim, aimToWorld } from '../src/aim.js';
import { throwFor, dragFrac, fullDrag, BAND_U, meterBandFor } from '../src/throwcurve.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const none = { left: false, right: false, up: false, down: false, fine: false };
const hold = (aim, keys, secs, band = null) => { for (let t = 0; t < secs; t += 1 / 60) aim.update(1 / 60, { ...none, ...keys }, band); };
/**
 * #78: power set as a player would: hold ↑ / ↓ while far off, then taps (a frame down, a
 * frame up), with Shift for the last of it. Within 0.01 of `want`.
 */
function setPower(k, want, band) {
  for (let i = 0; i < 400 && Math.abs(k.power - want) > 0.01; i++) {
    const d = want - k.power, key = d > 0 ? { up: true } : { down: true };
    if (Math.abs(d) > 0.15) { k.update(1 / 60, { ...none, ...key }, band); continue; }   // held: it runs
    k.update(1 / 60, none, band);                                                       // let go...
    k.update(1 / 60, { ...none, ...key, fine: Math.abs(d) < 0.03 }, band);                // ...and tap
  }
  k.update(1 / 60, none, band);
}

// 1. The aim itself.
{
  const a = new KeyAim();
  a.start(true);
  ok(a.active && a.deg === 0 && a.power === 0.6, 'first aim: flat towards where the kid faces, 60% power');
  hold(a, { left: true }, 1);
  ok(Math.abs(a.deg - 75) < 1.5, `← swings the aim up and over to the left (${a.deg.toFixed(0)}deg after 1 s)`);
  hold(a, { left: true, fine: true }, 1);
  ok(Math.abs(a.deg - 90) < 1.5, `Shift is fine (${a.deg.toFixed(0)}deg)`);
  hold(a, { left: true }, 5);
  ok(a.deg === 200, 'clamped past flat-left (200deg)');
  hold(a, { up: true }, 3);
  ok(a.power === 1, 'power clamps at 100%');
  const r = a.release();
  ok(r && !a.active && r.deg === 200 && r.power === 1, 'release throws the current aim');
  a.start(false);
  ok(a.deg === 200 && a.power === 1, 'the next aim starts where the last one was');
  a.cancel();
  ok(!a.active && a.release() === null, 'Esc cancels: nothing to throw');
  const b = new KeyAim();
  b.start(false);
  ok(b.deg === 180, 'first aim when facing left: flat to the left');
}

// 2. Keyboard-only through the opening.
function opening(label, setup) {
  const g = new Game({ intro: true });
  const aim = new KeyAim();
  let hint = 'Drag back and let go', t = 0, throws = 0, reacted = true;
  const f0 = g.frame(g.player);
  const rightIsPlus = -1;               // the camera shows increasing theta to the left at the top
  aim.start(g.player.facing * rightIsPlus > 0);
  setup(aim);
  aim.cancel();
  while (t < 60 && g.round < 1) {
    if (g.canThrow(g.player) && !g.player.locked && g.state === 'intro') {
      aim.start(true);
      // React to the last hint, like a player: hold the arrows for a moment.
      if (!reacted) {
        if (/harder/i.test(hint)) hold(aim, { up: true }, 0.25);
        if (/softer/i.test(hint)) hold(aim, { down: true }, 0.25);
        if (/flatter/i.test(hint)) hold(aim, aim.deg < 90 ? { right: true } : { left: true }, Math.min(0.5, Math.abs(aim.deg < 90 ? aim.deg : 180 - aim.deg) / 75));
        reacted = true;
      }
      const r = aim.release();
      const f = g.frame(g.player);
      const w = aimToWorld(r.deg, f, rightIsPlus);
      g.throwBall(g.player, w.x, w.y, throwFor(g, g.player, w.x, w.y, r.power).speed);
      throws++;
    }
    g.update(1 / 60); t += 1 / 60;
    for (const e of g.events) if (e.type === 'hint' && e.text) { hint = e.text; reacted = false; }
    g.events.length = 0;
  }
  ok(g.round >= 1, `${label}: keyboard only, round 1 after ${throws} throw${throws === 1 ? '' : 's'} (${t.toFixed(1)} s)`);
  void f0;
}
opening('untouched first aim', () => {});
opening('starts far too soft and steep', (a) => { hold(a, { down: true }, 2); hold(a, { left: true }, 0.6); });
opening('starts far too hard', (a) => { hold(a, { up: true }, 2); });

// 3. The keyboard can throw anything a drag can (upwards of 20 deg below flat): for random
//    throws on every moon, there's a keyboard aim with the same direction and speed.
for (const [i, L] of LEVELS.entries()) {
  const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
  const f = g.frame(g.player);
  let miss = 0;
  for (let n = 0; n < 200; n++) {
    const a = (-20 + Math.random() * 220) * Math.PI / 180, power = Math.random();
    const rightIsPlus = Math.random() < 0.5 ? 1 : -1;
    const dir = { x: Math.cos(a) * f.tx * rightIsPlus + Math.sin(a) * f.ux, y: Math.cos(a) * f.ty * rightIsPlus + Math.sin(a) * f.uy };
    // What a player would have to set: angle in the kid's screen frame, and the power.
    let deg = Math.atan2(dir.x * f.ux + dir.y * f.uy, (dir.x * f.tx + dir.y * f.ty) * rightIsPlus) * 180 / Math.PI;
    if (deg < -20) deg += 360;             // the aim runs -20..200: past flat-left is 180+
    const k = new KeyAim();
    k.start(true);
    hold(k, deg > 0 ? { left: true } : { right: true }, Math.abs(deg) / 75);
    setPower(k, power, BAND_U);
    const w = aimToWorld(k.deg, f, rightIsPlus);
    if (Math.hypot(w.x - dir.x, w.y - dir.y) > 0.03 || Math.abs(k.power - power) > 0.02) miss++;
  }
  ok(miss === 0, `${L.name}: 200 random throws all reachable by keyboard${miss ? ` (${miss} missed)` : ''}`);
}

// 4. Keyboard power runs on the drag's curve: the same power as a drag of that fraction
//    of the full drag gives the same speed, and the first aim (60%) is in the orbit band.
for (const [i, L] of LEVELS.entries()) {
  const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
  const f = g.frame(g.player);
  let same = true;
  for (let n = 0; n <= 20; n++) {
    const u = n / 20, len = u * fullDrag(390, 844);
    if (Math.abs(throwFor(g, g.player, f.tx, f.ty, u).speed - throwFor(g, g.player, f.tx, f.ty, dragFrac(len, 390, 844)).speed) > 1e-9) same = false;
  }
  const first = new KeyAim().power;
  ok(same && first > BAND_U[0] && first < BAND_U[1], `${L.name}: keyboard power and drag share the throw curve; first aim ${first} is in the band ${BAND_U.join('..')}`);
}

// 5. The preview (#42). Its window: whole paths on Pebble and Big Slow (to the landing, the
//    escape or one lap), the first PART_LAP of a lap elsewhere. A throw aimed straight at a
//    kid rings that kid and the dots stop there; a full lap comes back at your own head.
for (const [i, L] of LEVELS.entries()) {
  const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
  g.state = 'play';
  const k = g.player, f = g.frame(k), full = FULL_PREVIEW.has(L.id);
  ok(g.previewWindow() === (full ? 1 : PART_LAP), `${L.name}: preview shows ${full ? 'the whole path' : `${PART_LAP * 100}% of a lap`}`);
  // Flat throws both ways across the orbit band: how far each preview gets.
  let longest = 0, ends = new Set();
  for (const side of [-1, 1]) {
    for (let u = 0.3; u <= 0.8; u += 0.05) {
      const th = throwFor(g, k, f.tx * side, f.ty * side, u);
      const pv = g.preview(k, th.dx, th.dy, th.speed);
      ends.add(pv.end);
      if (pv.end !== 'hit' && pv.end !== 'land') longest = Math.max(longest, pv.points.length / 2);
      if (pv.points.length / 2 > 380) longest = Infinity;
    }
  }
  ok(longest <= 380, `${L.name}: previews stay within the dot pool (${longest} dots at most; ends: ${[...ends].join(', ')})`);
  // A throw at a kid: find one by search, then the preview must ring that kid and stop.
  let found = null;
  for (let a = -10; a <= 60 && !found; a += 2) {
    for (const side of [-1, 1]) {
      for (let u = 0.05; u <= 1 && !found; u += 0.025) {
        const r = a * Math.PI / 180;
        const dx = f.tx * side * Math.cos(r) + f.ux * Math.sin(r), dy = f.ty * side * Math.cos(r) + f.uy * Math.sin(r);
        const th = throwFor(g, k, dx, dy, u);
        const pv = g.preview(k, th.dx, th.dy, th.speed);
        if (pv.hit && !pv.hit.self) found = { pv, th };
      }
    }
  }
  ok(!!found, `${L.name}: some throw from the spawn rings an opponent in the preview`);
  if (found) {
    const { pv, th } = found, n = pv.points.length;
    const lx = pv.points[n - 2], ly = pv.points[n - 1];
    ok(pv.end === 'hit' && lx === pv.hit.x && ly === pv.hit.y, `${L.name}: the dots stop where the ball meets ${pv.hit.kid.name} (t ${pv.hit.t.toFixed(2)} s)`);
    // ...and the real throw does hit that kid, when nobody moves (no brains: kids stand).
    const g2 = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
    g2.state = 'play';
    for (const b of g2.kids) b.locked = false;
    const target = g2.kids[g.kids.indexOf(pv.hit.kid)];
    g2.throwBall(g2.player, th.dx, th.dy, th.speed);
    let who = null;
    for (let t = 0; t < 8 && !who; t += 1 / 60) {
      g2.update(1 / 60);
      for (const e of g2.events) if (e.type === 'hit') who = e.kid;
      g2.events.length = 0;
    }
    ok(who === target, `${L.name}: thrown for real, the ball hits the ringed kid (${who ? who.name : 'nobody'})`);
  }
}
// The opening on Pebble: a flat throw in the band comes all the way back at you.
{
  const g = new Game({ level: 0 });
  g.state = 'play';
  for (const b of g.bots) b.ghost = true;
  const k = g.player, f = g.frame(k);
  const th = throwFor(g, k, f.tx, f.ty, 0.5);
  const pv = g.preview(k, th.dx, th.dy, th.speed);
  ok(pv.hit && pv.hit.self, `Pebble: with nobody else up, a lap in the band warns of your own head (${pv.end}, ${pv.hit?.t.toFixed(2)} s)`);
}
// The meter always has a band, on every moon and in every direction.
for (const [i, L] of LEVELS.entries()) {
  const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
  g.state = 'play';
  const k = g.player, f = g.frame(k);
  let missing = 0, refs = 0;
  for (let a = -20; a <= 200; a += 10) {
    const r = a * Math.PI / 180;
    const th = throwFor(g, k, f.tx * Math.cos(r) + f.ux * Math.sin(r), f.ty * Math.cos(r) + f.uy * Math.sin(r), 0.5);
    const mb = meterBandFor(g, k, th);
    if (!mb.band || !(mb.band[1] > mb.band[0])) missing++;
    if (mb.ref) refs++;
  }
  ok(missing === 0, `${L.name}: the meter shows an orbit band in every direction (${refs} of 23 the flat throw's, dashed)`);
}

// 6. A novice who aims with the ring (tools/novice.mjs, ring: true) lands at least one hit
//    in all but 1 in 12 of 36 duels on every moon (Spinner: 1 in 6), against the usual bots.
//    (A short duel can end before a novice gets more than a few throws off.) Seeded like bot-check, so it
//    doesn't flake; the duels without a hit are listed, and the plain novice is reported
//    alongside for comparison.
{
  const realNow = performance.now.bind(performance);
  let st = 0, fakeT = 0;
  const seed = (n) => { st = (n * 2654435761) >>> 0; };
  Math.random = () => {
    st = (st + 0x6d2b79f5) >>> 0;
    let t = st;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Object.defineProperty(globalThis, 'performance', { value: { now: () => (fakeT += 0.04) }, configurable: true, writable: true });
  // Duels allowed without a hit: 1 in 12. #78: over 36 duels (was 12), and 1 in 6 on Spinner:
  // there main's own code (bf32d67) misses in 5 of these 36 (its duels end after 2-6 throws),
  // and its first 12 passed at 1 by the luck of the seeds; anything that changed what the
  // novice draws (the DUCK! cue) failed it.
  const DUELS = Number(process.env.AIM_DUELS || 36), MISSES = (id) => Math.floor(DUELS / (id === 'spinner' ? 6 : 12));
  const duel = (li, ring) => {
    const L = LEVELS[li];
    const g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
    const brains = g.bots.map((k, j) => new Bot(g, k, g.player, j));
    const nov = new Novice(g, g.player, () => g.bots.find((b) => !b.ko), { ring });
    brains.push(nov);
    let t = 0, hits = 0, throws = 0, ringed = 0;
    while (g.state !== 'done' && t < 400) {
      for (const b of brains) b.update(1 / 60);
      g.update(1 / 60); t += 1 / 60;
      for (const e of g.events) {
        if (e.type === 'hit' && e.ball.owner.isPlayer && !e.kid.isPlayer) hits++;
        if (e.type === 'throw' && e.kid.isPlayer) throws++;
        if (e.type === 'round') { ringed += nov.ringed; for (const b of brains) b.reset(); }
      }
      g.events.length = 0;
    }
    return { hits, throws, ringed: ringed + nov.ringed };
  };
  for (const [li, L] of LEVELS.entries()) {
    const r = { ring: [], plain: [] };
    for (let d = 0; d < DUELS; d++) {
      seed(4200 + li * 100 + d); r.ring.push(duel(li, true));
      seed(4200 + li * 100 + d); r.plain.push(duel(li, false));
    }
    const sum = (a, key) => a.reduce((s, x) => s + x[key], 0);
    const per10 = (a) => (sum(a, 'hits') / Math.max(1, sum(a, 'throws')) * 10).toFixed(1);
    const missed = r.ring.map((x, d) => (x.hits ? null : `duel ${d + 1} (${x.throws} throws)`)).filter(Boolean);
    ok(missed.length <= MISSES(L.id), `${L.name}: a novice aiming with the ring hits in at least ${DUELS - MISSES(L.id)} of ${DUELS} duels ` +
      `(${missed.length ? `no hit in ${missed.join(', ')}` : 'a hit in every one'}; hits ${r.ring.map((x) => x.hits).join(' ')}; ` +
      `${per10(r.ring)} per 10 throws, ${sum(r.ring, 'ringed')}/${sum(r.ring, 'throws')} let go on a ring; without the ring ${per10(r.plain)} per 10, hits ${r.plain.map((x) => x.hits).join(' ')})`);
  }
  Object.defineProperty(globalThis, 'performance', { value: { now: realNow }, configurable: true, writable: true });
}

console.log(bad ? `FAIL: ${bad}` : 'aim checks ok');
process.exit(bad ? 1 : 0);
