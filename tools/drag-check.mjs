// Drag throwing under node:  node tools/drag-check.mjs
// 1. The power curve: monotonic, invertible, full power at REACH x the short side, never
//    more than MAX_DRAG px (#64).
// 2. Orbit window: on a 390x844 phone and a 1280x720 desktop, on every moon, the range of
//    drag lengths (px) whose flat throw goes all the way round is >= 60 px (phone, as
//    before #64) and covers every ordinary mouse flick of 80-140 px (desktop, #64: a
//    tester's 60-95 px flicks never orbited when full power was 324 px there). Printed
//    next to the old linear power (len / 0.3 min(w, h)).
// 3. No silent releases: release sequences (during the cooldown, during the round banner,
//    while ducking, with a snowball in flight in the opening, and random ones at 9 fps)
//    go through the same ReleaseQueue main.js uses; each ends in a throw or a reason.
//    #54: spam doesn't beat aiming: eight releases in 2 s throw at most MAX_IN_AIR balls,
//    the rest say why ("Reloading…", "Two in the air: wait").
import { Game, MAX_IN_AIR } from '../src/game.js';
import { LEVELS } from '../src/levels.js';
import { DEAD_ZONE } from '../src/input.js';
import {
  REACH, MAX_DRAG, BAND_U, BUFFER, dragFrac, fullDrag, curveFor, curveSpeed, curveFrac, throwFor, orbitBandFor, whyNot, ReleaseQueue,
} from '../src/throwcurve.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

// 1. The curve.
{
  const L = LEVELS[0];
  const c = curveFor(L, [L.vCirc, 1.3 * L.vCirc]);
  let mono = true, inv = true;
  for (let u = 0, prev = -1; u <= 1.0001; u += 0.01) {
    const v = curveSpeed(u, c);
    if (v <= prev) mono = false;
    prev = v;
    if (Math.abs(curveFrac(v, c) - Math.min(1, u)) > 1e-6) inv = false;
  }
  ok(mono && inv, 'curve rises with the drag and the meter inverts it exactly');
  ok(Math.abs(curveSpeed(BAND_U[0], c) - L.vCirc) < 1e-9 && Math.abs(curveSpeed(BAND_U[1], c) - 1.3 * L.vCirc) < 1e-9,
    `the band sits at ${BAND_U[0]}..${BAND_U[1]} of the drag`);
  ok(curveSpeed(0, c) === L.vMin && curveSpeed(1, c) === L.vMax, 'the full range is still vMin..vMax');
  ok(dragFrac(REACH * 390, 390, 844) === 1 && fullDrag(390, 844) === REACH * 390 && fullDrag(1280, 720) === MAX_DRAG && dragFrac(MAX_DRAG, 1280, 720) === 1,
    `full power at ${REACH} x the short side (phone ${fullDrag(390, 844).toFixed(1)} px), at most ${MAX_DRAG} px (desktop; was ${(REACH * 720).toFixed(0)})`);
  const wide = curveFor(L, [L.vMin, L.vMax]);
  ok(wide.every((v, i) => i === 0 || v > wide[i - 1]), 'a band as wide as the whole range still gives a rising curve');
}

// 2. Orbit windows.
const SCREENS = [
  { name: 'phone 390x844', w: 390, h: 844, need: 60 },
  { name: 'desktop 1280x720', w: 1280, h: 720, need: 60, flick: [80, 140] },
];

/** Spots to throw from on a moon: the spawn, and the summit where there is one. */
function spots(i, L) {
  const out = [{ label: 'spawn', set: () => {} }];
  const peak = L.bodies[0].peak;
  if (peak) out.push({ label: 'summit', set: (g) => { g.player.theta = peak.angle; } });
  return out;
}

function orbits(g, dx, dy, speed) {
  const rel = g.release(g.player);
  return g.classify(rel.x, rel.y, rel.vx + dx * speed, rel.vy + dy * speed).outcome === 'orbit';
}

for (const S of SCREENS) {
  for (const [i, L] of LEVELS.entries()) {
    const g = new Game({ level: i, up: L.up ? L.up(S.w / S.h < 0.85) : Math.PI / 2 });
    for (const spot of spots(i, L)) {
      spot.set(g);
      for (const side of [1, -1]) {
        const f = g.frame(g.player), dx = f.tx * side, dy = f.ty * side;
        // Skip a direction where no flat throw orbits at any speed (one side of Double Moon).
        if (!orbitBandFor(g, g.player, dx, dy)) {
          console.log(`  -   ${S.name} ${L.name} (${spot.label}, side ${side > 0 ? '+' : '-'}): no flat orbit at any speed`);
          continue;
        }
        let now = 0, old = 0, flick = 0;
        const full = fullDrag(S.w, S.h);
        for (let len = DEAD_ZONE; len <= full; len++) {
          if (orbits(g, dx, dy, throwFor(g, g.player, dx, dy, dragFrac(len, S.w, S.h)).speed)) {
            now++;
            if (S.flick && len >= S.flick[0] && len <= S.flick[1]) flick++;
          }
          const u0 = Math.min(1, len / (0.3 * Math.min(S.w, S.h)));
          if (orbits(g, dx, dy, L.vMin + u0 * (L.vMax - L.vMin))) old++;
        }
        const nf = S.flick ? S.flick[1] - S.flick[0] + 1 : 0;
        ok(now >= S.need && flick === nf, `${S.name} ${L.name} (${spot.label}, side ${side > 0 ? '+' : '-'}): orbit window ${now} px of ${full.toFixed(0)} (need ${S.need}${S.flick ? `; flicks of ${S.flick[0]}-${S.flick[1]} px orbit: ${flick}/${nf}` : ''}; linear power gave ${old} px)`);
      }
    }
  }
}

// 3. Releases.
const FPS = 9, STEP = 1 / FPS;
const drag = { dx: -60, dy: 10, len: 61 };

/** Like main.js: a result either throws (and the throw must happen) or shows a reason. */
function apply(g, r, log) {
  if (!r) return;
  if (r.type === 'throw') {
    const f = g.frame(g.player);
    const t = throwFor(g, g.player, f.tx, f.ty, dragFrac(r.drag.len, 390, 844));
    log.push(g.throwBall(g.player, t.dx, t.dy, t.speed) ? 'throw' : 'silent');
  } else if (r.type === 'no') log.push(`no:${r.text}`);
}

/** Steps a game at FPS until the release resolves (max 1 s). Returns the log. */
function resolve(g, q, r, clock) {
  const log = [];
  apply(g, r, log);
  for (let t = 0; t < 1 && r?.type === 'held' && !log.length; t += STEP) {
    g.update(STEP); clock.t += STEP;
    apply(g, q.tick(g, g.player, clock.t), log);
  }
  g.events.length = 0;
  return log;
}

function toPlay(g, clock) {
  for (let t = 0; t < 20 && g.state !== 'play'; t += STEP) { g.update(STEP); clock.t += STEP; }
  g.events.length = 0;
}

{
  // During the cooldown: held, thrown when it ends.
  const g = new Game({ level: 0 }), q = new ReleaseQueue(), clock = { t: 0 };
  toPlay(g, clock);
  ok(g.state === 'play', 'duel reaches play');
  apply(g, q.release(g, g.player, drag, clock.t), []);
  g.update(STEP); clock.t += STEP;
  ok(g.player.cooldown > BUFFER, `just threw: cooldown ${g.player.cooldown.toFixed(2)} s`);
  // Early in the reload it says so (#54: the player's reload is longer than BUFFER)...
  const early = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(early[0] === 'no:Reloading…', `release early in the reload: ${early}`);
  // ...in its last BUFFER s it is held and thrown when it ends.
  while (g.player.cooldown > BUFFER - 0.05) { g.update(STEP); clock.t += STEP; }
  g.events.length = 0;
  const t0 = clock.t;
  const log = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(log[0] === 'throw', `release in the cooldown is held and thrown ${(clock.t - t0).toFixed(2)} s later (${log})`);
}
{
  // #54: spam doesn't beat aiming. Releases as fast as a hand can drag (one every 0.25 s,
  // for 2 s, flat throws that stay up): at most MAX_IN_AIR balls go, each refusal says why,
  // and with two of yours up the next release says "Two in the air".
  const g = new Game({ level: 0 }), q = new ReleaseQueue(), clock = { t: 0 };
  toPlay(g, clock);
  for (const k of g.kids) k.ghost = true;      // nobody gets hit: the balls stay up
  const log = [];
  for (let t = 0, next = 0; t < 2; t += 1 / 60) {
    if (t >= next) { apply(g, q.release(g, g.player, { dx: -150, dy: 0, len: 150 }, clock.t), log); next += 0.25; }
    apply(g, q.tick(g, g.player, clock.t), log);
    g.update(1 / 60); clock.t += 1 / 60;
  }
  const throws = log.filter((x) => x === 'throw').length;
  ok(throws <= MAX_IN_AIR && !log.includes('silent') && log.includes('no:Reloading…') && log.at(-1) === 'no:Two in the air: wait',
    `a burst of 8 releases in 2 s: ${throws} thrown (most ${MAX_IN_AIR}), ${g.inAir(g.player)} in the air; ${[...new Set(log)].join(', ')}`);
  ok(whyNot(g, g.player)?.text === 'Two in the air: wait', `with two up the meter says why: ${whyNot(g, g.player)?.text}`);
}
{
  // During the round banner: too early says so; just before GO it is held for GO.
  const g = new Game({ level: 1 }), q = new ReleaseQueue(), clock = { t: 0 };
  for (let t = 0; t < 20 && g.state !== 'roundStart'; t += STEP) { g.update(STEP); clock.t += STEP; }
  ok(g.state === 'roundStart' && g.stateT > BUFFER, `round banner up (${g.stateT.toFixed(2)} s to GO)`);
  let log = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(log[0] === 'no:Wait for GO', `release early in the banner: ${log}`);
  while (g.stateT > BUFFER - 0.05) { g.update(STEP); clock.t += STEP; }
  ok(g.state === 'roundStart', `banner almost over (${g.stateT.toFixed(2)} s to GO)`);
  log = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(log[0] === 'throw' && g.state === 'play', `release just before GO is thrown on GO (${log})`);
}
{
  // Ducking.
  const g = new Game({ level: 0 }), q = new ReleaseQueue(), clock = { t: 0 };
  toPlay(g, clock);
  g.player.ctrl.duck = true;
  g.update(STEP); clock.t += STEP;
  const log = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(g.player.duck && log[0] === 'no:Not while ducking', `release while ducking: ${log}`);
  // Held, then ducks before it can go: the hold ends with the reason, not in silence.
  g.player.ctrl.duck = false;
  g.update(STEP); clock.t += STEP;
  apply(g, q.release(g, g.player, drag, clock.t), []);
  while (g.player.cooldown > BUFFER - 0.05) { g.update(STEP); clock.t += STEP; }
  g.events.length = 0;
  g.player.ctrl.duck = true;
  const log2 = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(log2[0] === 'throw' || log2[0] === 'no:Not while ducking', `held throw, then a duck: ${log2}`);
}
{
  // The opening, a snowball already in flight.
  const g = new Game({ intro: true }), q = new ReleaseQueue(), clock = { t: 0 };
  const f = g.frame(g.player);
  g.throwBall(g.player, f.tx, f.ty, g.level.vCirc * 0.6);
  g.update(STEP);
  const log = resolve(g, q, q.release(g, g.player, drag, clock.t), clock);
  ok(log[0] === 'no:Watch your snowball', `opening, ball in flight: ${log}`);
}
{
  // Random releases through whole duels at 9 fps: none silent, all resolved within BUFFER.
  let n = 0, silent = 0, slow = 0, threw = 0;
  for (const [i, L] of LEVELS.entries()) {
    const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 }), q = new ReleaseQueue(), clock = { t: 0 };
    let pending = null;
    for (let t = 0; t < 70 && g.state !== 'done'; t += STEP) {
      g.player.ctrl.duck = Math.random() < 0.15;
      if (!pending && Math.random() < 0.6 && ['play', 'roundStart'].includes(g.state)) {
        n++;
        const log = [];
        const r = q.release(g, g.player, drag, clock.t);
        apply(g, r, log);
        if (log.length) { if (log[0] === 'silent') silent++; if (log[0] === 'throw') threw++; } else pending = { at: clock.t };
      }
      g.update(STEP); clock.t += STEP;
      // A round can end while held: main.js cancels the queue on a new game, but the same
      // game moving on to roundEnd still has to answer.
      if (pending) {
        const log = [];
        apply(g, q.tick(g, g.player, clock.t), log);
        if (log.length) {
          if (log[0] === 'silent') silent++;
          if (log[0] === 'throw') threw++;
          if (clock.t - pending.at > BUFFER + 0.05 + STEP) slow++;
          pending = null;
        }
      }
      g.events.length = 0;
    }
  }
  ok(silent === 0 && slow === 0 && threw > 0, `${n} random releases at ${FPS} fps on every moon: ${threw} throws, 0 silent (${silent}), none held past ${BUFFER} s (${slow})`);
}

// whyNot covers every refusal canThrow can make in play.
{
  const g = new Game({ level: 0 }), clock = { t: 0 };
  toPlay(g, clock);
  const p = g.player;
  const cases = [['ko', () => { p.ko = true; }], ['locked', () => { p.locked = true; }], ['duck', () => { p.duck = true; }], ['cooldown', () => { p.cooldown = 2; }]];
  let all = true;
  for (const [name, set] of cases) {
    const saved = { ko: p.ko, locked: p.locked, duck: p.duck, cooldown: p.cooldown };
    set();
    const r = whyNot(g, p);
    if (!r || !r.text) { all = false; console.log(`     no reason for ${name}`); }
    Object.assign(p, saved);
  }
  ok(all && whyNot(g, p) === null, 'every refusal has a reason; none when a throw is possible');
}

// 4. #78 (playtest 8, keyboard aim: "a blue preview became red in 0.5 s"): the keyboard's
//    power steps near the orbit band. On every moon, from the spawn (and the summit), with
//    the first aim's flat throw: holding ↑ from the middle of the band (what the meter shows
//    for it), the preview stays in orbit for at least HOLD_ORBIT s before it stops orbiting
//    (it was ~0.4 s at 0.55 a second); and the band takes at least BAND_TAPS taps of ↑ to cross.
{
  const { KeyAim, POWER } = await import('../src/aim.js');
  const { meterBandFor } = await import('../src/throwcurve.js');
  const HOLD_ORBIT = 1.2, BAND_TAPS = 20;
  const none = { left: false, right: false, up: false, down: false, fine: false };
  const rows = [];
  let worst = Infinity, fewest = Infinity;
  for (const [i, L] of LEVELS.entries()) {
    for (const s of spots(i, L)) {
      const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
      while (g.state !== 'play') g.update(1 / 60);
      for (const k of g.bots) k.ghost = true;
      s.set(g);
      const p = g.player, f = g.frame(p), side = -1;
      const outcome = (u) => { const t = throwFor(g, p, f.tx * side, f.ty * side, u); return g.preview(p, t.dx, t.dy, t.speed).outcome; };
      const mb = meterBandFor(g, p, throwFor(g, p, f.tx * side, f.ty * side, 0.6)), band = mb.band;
      // (A dashed band is the flat throw's for reference: no orbit band here, Double Moon.)
      if (mb.ref) { rows.push(`${L.name} ${s.label}: no band (dashed)`); continue; }
      // Held from the middle of the band.
      const k = new KeyAim();
      k.start(true); k.power = (band[0] + band[1]) / 2;
      let t = 0;
      if (outcome(k.power) !== 'orbit') { rows.push(`${L.name} ${s.label}: the band's middle doesn't orbit`); worst = 0; continue; }
      while (t < 10 && outcome(k.power) === 'orbit') { k.update(1 / 60, { ...none, up: true }, band); t += 1 / 60; }
      // Taps across the band.
      const k2 = new KeyAim();
      k2.start(true); k2.power = band[0];
      let taps = 0;
      while (k2.power < band[1] && taps < 500) { k2.update(1 / 60, none, band); k2.update(1 / 60, { ...none, up: true }, band); taps++; }
      worst = Math.min(worst, t); fewest = Math.min(fewest, taps);
      rows.push(`${L.name} ${s.label} ${t.toFixed(1)} s, ${taps} taps`);
    }
  }
  ok(worst >= HOLD_ORBIT && fewest >= BAND_TAPS,
    `keyboard power near the orbit band: holding ↑ from its middle keeps the orbit ${worst.toFixed(1)} s at least (need >= ${HOLD_ORBIT}), ` +
    `the band takes ${fewest}+ taps (need >= ${BAND_TAPS}; a tap ${POWER.nearStep}, held ${POWER.nearRate} a second there): ${rows.join('; ')}`);
}

console.log(bad ? `FAIL: ${bad}` : 'drag checks ok');
process.exit(bad ? 1 : 0);
