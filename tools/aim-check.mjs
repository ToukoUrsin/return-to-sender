// Keyboard-only aiming under node:  node tools/aim-check.mjs
// 1. KeyAim: holds, swings, clamps, remembers, cancels.
// 2. A keyboard-only player gets through the scripted opening: hold F, react to the
//    hints with the arrow keys only ("harder" = hold ↑, "softer" = hold ↓, "flatter" =
//    swing back towards flat), let go. Starting from bad aims too.
// 3. The keyboard reaches every throw a drag can (direction and speed).
import { Game } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { KeyAim, aimToWorld } from '../src/aim.js';
import { throwFor, dragFrac, fullDrag, BAND_U } from '../src/throwcurve.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const none = { left: false, right: false, up: false, down: false, fine: false };
const hold = (aim, keys, secs) => { for (let t = 0; t < secs; t += 1 / 60) aim.update(1 / 60, { ...none, ...keys }); };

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
    hold(k, power > 0.6 ? { up: true } : { down: true }, Math.abs(power - 0.6) / 0.55);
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

console.log(bad ? `FAIL: ${bad}` : 'aim checks ok');
process.exit(bad ? 1 : 0);
