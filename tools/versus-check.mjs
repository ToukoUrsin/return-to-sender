// Duel a friend (#80), under node:  node tools/versus-check.mjs
// Two scripted keyboard players (versus.js Pad, the keys main.js reads) on the real Game, Run.
// 1. The two players' keys don't overlap, and the controls card names exactly the keys bound.
// 2. A duel has two human kids and no bots (Run drives none), P1 as the player, P2 in the bot's place.
// 3. Each player jumps and ducks on their own keys without moving the other.
// 4. Each player aims and throws on their own keys, both balls in the air at once, and each
//    one's reload and two-in-the-air cap is their own.
// 5. Each player can knock the other out with a keyboard throw: P1 scores, then P2 scores.
// 6. A whole best of 3 finishes on every moon (seeded: two scripted players throwing and
//    dodging), with a winner, and Run's results card and rematch.
// 7. main.js wires it: a Pad per player, the title's Duel button, the controls card first.
// 8. The real Renderer (a stand-in GL, 1280x720): a still camera with both kids on screen,
//    both previews at once in the players' colours, P1 and P2 name tags, no chevron.
// 9. #90: Start duel from the title in main.js's frame order (the browser crash), Space and
//    Enter on the controls card, frame errors kept for smoke(), tools/browser-smoke.md's selectors.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { seed } from './seeded.mjs';
import { Game, MAX_IN_AIR, WINS_NEEDED } from '../src/game.js';
import { Run } from '../src/run.js';
import { LEVELS } from '../src/levels.js';
import { Pad, VS_PLAYERS, controlRows, keyWord, versusSpawns } from '../src/versus.js';
import { AIM_KEYS } from '../src/aim.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0;
const ok = (good, msg) => { console.log(`${good ? 'ok  ' : 'FAIL'} ${msg}`); if (!good) fails++; };

/** Two players' keyboards: held keys and the keys that went down since the last frame. */
class Keys {
  constructor() { this.down = new Set(); this.fresh = new Set(); }
  press(k) { if (!this.down.has(k)) this.fresh.add(k); this.down.add(k); }
  lift(k) { this.down.delete(k); }
  held(k) { return this.down.has(k); }
  pressed(k) { return this.fresh.has(k); }
}

/** The fixed duel camera's screen-right at kid k (render.js: right = (sin roll, -cos roll)). */
function rightIsPlus(g, k) {
  const f = g.frame(k), rx = Math.sin(g.up), ry = -Math.cos(g.up);
  return rx * f.tx + ry * f.ty > 0 ? 1 : -1;
}

/** A duel on moon i: { run, g, pads, keys, step(s) } stepping at 60 fps like main.js. */
function duel(i = 0) {
  const run = new Run();
  run.startVersus(i);
  const keys = new Keys(), pads = [new Pad(0), new Pad(1)];
  const ev = [];
  const ctx = { run, keys, pads, ev, get g() { return run.game; }, threw: [[], []] };
  ctx.kid = (n) => (n === 0 ? run.game.player : run.game.bots[0]);
  ctx.step = (s, each) => {
    for (let n = 0; n < Math.round(s * 60); n++) {
      const g = run.game;
      for (let p = 0; p < 2; p++) {
        const r = pads[p].step(g, ctx.kid(p), keys, 1 / 60, rightIsPlus(g, ctx.kid(p)));
        if (r.threw) ctx.threw[p].push(r.threw);
      }
      keys.fresh.clear();
      run.update(1 / 60);
      for (const e of run.events) ev.push({ ...e, at: g.time });
      run.events.length = 0;
      if (each && each(n)) return true;
    }
    return false;
  };
  ctx.until = (state, max = 10) => ctx.step(max, () => run.game.state === state);
  /**
   * Player p aims at the other like a person: holds the aim key, and takes power off (the
   * down key) until the preview says the throw meets the other kid, then lets go. True if it did.
   */
  ctx.aimAt = (p, max = 2) => {
    const K = VS_PLAYERS[p].keys, me = ctx.kid(p), other = ctx.kid(1 - p);
    keys.press(K.aim);
    let found = false;
    ctx.step(max, () => {
      const g = run.game, A = pads[p].aim;
      if (!A.active) return false;
      const t = pads[p].toThrow(g, me, A, rightIsPlus(g, me));
      const pv = g.preview(me, t.dx, t.dy, t.speed);
      if (pv.hit?.kid === other) { found = true; return true; }
      keys.press(K.down);
      return false;
    });
    keys.lift(K.down); keys.lift(K.aim);
    ctx.step(1 / 60);
    return found;
  };
  return ctx;
}

// 1. Keys.
{
  const [a, b] = VS_PLAYERS.map((p) => new Set(Object.values(p.keys)));
  const both = [...a].filter((k) => b.has(k));
  ok(!both.length, `P1 and P2 share no key (${both.map(keyWord).join(', ') || 'none'})`);
  const solo = [...a, ...b].filter((k) => AIM_KEYS.includes(k));
  ok(!solo.length, `neither aims on the solo aim keys F/J (${solo.join(', ') || 'none'})`);
  ok(VS_PLAYERS[0].keys.aim === ' ' && VS_PLAYERS[1].keys.aim === 'enter', 'P1 aims on Space, P2 on Enter');
  for (let i = 0; i < 2; i++) {
    const text = controlRows(i).map((r) => r[1]).join(' ');
    const missing = Object.values(VS_PLAYERS[i].keys).filter((k) => !text.includes(keyWord(k)));
    const other = Object.values(VS_PLAYERS[1 - i].keys).filter((k) => keyWord(k).length > 1 || /[A-Z]/.test(keyWord(k)))
      .filter((k) => new RegExp(`(^|[\\s:])${keyWord(k).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([\\s:,]|$)`).test(text));
    ok(!missing.length && !other.length, `P${i + 1}'s controls card names its own keys (${text}) and not P${2 - i}'s${missing.length ? ` (missing ${missing.map(keyWord)})` : ''}${other.length ? ` (names ${other.map(keyWord)})` : ''}`);
  }
}

// 2. Who's in a duel.
for (let i = 0; i < LEVELS.length; i++) {
  const { run, g } = duel(i);
  const hum = g.kids.filter((k) => k.human);
  const sp = versusSpawns(LEVELS[i]);
  ok(g.kids.length === 2 && hum.length === 2 && run.bots.length === 0 && g.player.name === 'P1' && g.bots[0]?.name === 'P2' && g.versus && sp.length === 2,
    `${LEVELS[i].name}: two human kids (P1 the player, P2 in the bot's place), no bots driven`);
}

// 3. Jump and duck, each on their own keys.
{
  const d = duel(0);
  d.until('play');
  const [p1, p2] = [d.kid(0), d.kid(1)];
  const th = [p1.theta, p2.theta];
  d.keys.press('w');
  let p1Up = 0, p2Up = 0;
  d.step(0.3, () => { p1Up = Math.max(p1Up, p1.alt); p2Up = Math.max(p2Up, p2.alt); });
  d.keys.lift('w');
  d.step(1.2);
  ok(p1Up > 1 && p2Up === 0, `W jumps P1 only (P1 up ${p1Up.toFixed(2)}, P2 ${p2Up.toFixed(2)})`);
  d.keys.press('arrowup');
  p1Up = 0; p2Up = 0;
  d.step(0.3, () => { p1Up = Math.max(p1Up, p1.alt); p2Up = Math.max(p2Up, p2.alt); });
  d.keys.lift('arrowup');
  d.step(1.2);
  ok(p2Up > 1 && p1Up === 0, `↑ jumps P2 only (P2 up ${p2Up.toFixed(2)}, P1 ${p1Up.toFixed(2)})`);
  d.keys.press('s'); d.step(0.1);
  const a = [p1.duck, p2.duck];
  d.keys.lift('s'); d.keys.press('arrowdown'); d.step(0.1);
  const b = [p1.duck, p2.duck];
  d.keys.lift('arrowdown'); d.step(0.1);
  ok(a[0] && !a[1] && !b[0] && b[1] && !p1.duck && !p2.duck, `S ducks P1 only, ↓ ducks P2 only (S: ${a}, ↓: ${b})`);
  d.keys.press('d'); d.step(0.4); d.keys.lift('d');
  const m1 = [p1.theta - th[0], p2.theta - th[1]];
  d.keys.press('arrowleft'); d.step(0.4); d.keys.lift('arrowleft');
  const m2 = [p1.theta - th[0] - m1[0], p2.theta - th[1] - m1[1]];
  // (A kid takes a frame to stop: under 0.03 rad of drift is standing.)
  ok(Math.abs(m1[0]) > 0.1 && Math.abs(m1[1]) < 1e-9 && Math.abs(m2[1]) > 0.1 && Math.abs(m2[0]) < 0.03,
    `D walks P1 only, ← walks P2 only (D: ${m1.map((v) => v.toFixed(3))}, ←: ${m2.map((v) => v.toFixed(3))})`);
}

// 4. Throwing, each on their own aim key, at once; reloads and caps of their own.
{
  const d = duel(0);
  d.until('play');
  d.step(1.6);       // past the carried-ball grace (nothing carried, but as in play)
  d.keys.press(' '); d.keys.press('enter');
  d.step(0.25);
  const aiming = [d.pads[0].aim.active, d.pads[1].aim.active];
  const still = [d.kid(0).ctrl.move, d.kid(1).ctrl.move];
  d.keys.lift(' '); d.keys.lift('enter');
  d.step(1 / 60);
  const [t1, t2] = d.threw;
  ok(aiming[0] && aiming[1] && still[0] === 0 && still[1] === 0, 'Space and Enter held: both aim at once, neither walks');
  ok(t1.length === 1 && t2.length === 1 && t1[0].owner === d.kid(0) && t2[0].owner === d.kid(1) && d.g.balls.includes(t1[0]) && d.g.balls.includes(t2[0]),
    `letting go throws each one's own ball, both in the air (${t1.length} + ${t2.length})`);
  // P1 throws again at once: reloading. P2's reload is P2's.
  d.keys.press(' '); d.step(0.1); d.keys.lift(' '); d.step(1 / 60);
  ok(d.threw[0].length === 1 && d.kid(0).cooldown > 0, 'P1 straight again: still reloading, no throw');
  d.step(0.8);
  let n = 0;
  for (let k = 0; k < 4; k++) { d.keys.press(' '); d.step(0.05); d.keys.lift(' '); d.step(0.9); n = Math.max(n, d.g.inAir(d.kid(0))); }
  ok(n <= MAX_IN_AIR && d.g.inAir(d.kid(1)) <= MAX_IN_AIR, `each has at most ${MAX_IN_AIR} in the air (P1 peaked at ${n})`);
}

// 5. Each knocks the other out with the keys. (The first aim, flat towards the other at 60%,
//    sails over their head on Pebble and comes round to its thrower: the joke. aimAt takes
//    power off until the preview meets the other kid.)
{
  const d = duel(0);
  d.until('play'); d.step(1.6);
  const a1 = d.aimAt(0);
  d.step(6, () => d.g.state !== 'play');
  const e1 = d.ev.find((e) => e.type === 'roundEnd');
  ok(a1 && e1?.won === true && d.g.score.player === 1, `P1's keyboard throw knocks P2 out: P1 scores (${e1 ? `${e1.score.player}:${e1.score.bot}` : 'no round end'})`);
  d.until('play', 8); d.step(1.6);
  const a2 = d.aimAt(1);
  d.step(6, () => d.g.state !== 'play');
  const e2 = d.ev.filter((e) => e.type === 'roundEnd')[1];
  ok(a2 && e2?.won === false && d.g.score.bot === 1, `P2's keyboard throw knocks P1 out: P2 scores (${e2 ? `${e2.score.player}:${e2.score.bot}` : 'no round end'})`);
  const tricks = d.ev.filter((e) => e.type === 'trick').map((e) => `${e.name} on ${e.kid.name} by ${e.thrower.name}`);
  ok(d.ev.filter((e) => e.type === 'hit').every((e) => ['P1', 'P2'].includes(e.kid.name) && ['P1', 'P2'].includes(e.ball.owner.name)), `every hit names a player (tricks: ${tricks.join('; ') || 'none'})`);
}

// 6. Whole duels, every moon: each player walks a little, ducks a ball coming at head
//    height sometimes, and throws when ready, aim nudged at random. Seeded.
{
  const lines = [];
  let all = true;
  for (let i = 0; i < LEVELS.length; i++) {
    for (let s = 1; s <= 3; s++) {
      seed(800 + i * 10 + s);
      const d = duel(i);
      const plan = [0, 1].map(() => ({ t: 0, aim: 0, hold: 0, walk: 0 }));
      const P = VS_PLAYERS.map((p) => p.keys);
      d.step(240, () => {
        const g = d.g;
        if (d.run.state !== 'versus') return true;
        for (let p = 0; p < 2; p++) {
          const K = P[p], q = plan[p], k = d.kid(p);
          q.t -= 1 / 60;
          if (q.hold > 0) {
            q.hold -= 1 / 60;
            if (q.aim) d.keys.press(q.aim);
            if (q.hold <= 0) { d.keys.lift(K.aim); d.keys.lift(K.left); d.keys.lift(K.right); d.keys.lift(K.up); d.keys.lift(K.down); }
            continue;
          }
          if (q.t > 0) continue;
          d.keys.lift(K.left); d.keys.lift(K.right); d.keys.lift(K.duck);
          const r = Math.random();
          if (g.state === 'play' && g.canThrow(k) && r < 0.5) {
            d.keys.press(K.aim);
            q.aim = [K.left, K.right, K.up, K.down, null][Math.floor(Math.random() * 5)];
            q.hold = 0.05 + Math.random() * 0.4;
          } else if (r < 0.7) d.keys.press(Math.random() < 0.5 ? K.left : K.right);
          else if (r < 0.85) d.keys.press(K.duck);
          else if (r < 0.92) d.keys.press(K.jump);
          q.t = 0.3 + Math.random() * 0.6;
        }
        return false;
      });
      const res = d.ev.find((e) => e.type === 'vsResults')?.result;
      const end = d.ev.find((e) => e.type === 'duelEnd');
      const good = !!res && d.run.state === 'vsResults' && (Math.max(res.score.player, res.score.bot) >= WINS_NEEDED || end.score && d.g.round >= 5);
      if (!good) all = false;
      lines.push(`  ${LEVELS[i].name.padEnd(18)} seed ${s}: ${res ? `${res.score.player}:${res.score.bot} in ${d.g.round} rounds, ${res.winner === null ? 'a draw' : `P${res.winner + 1} wins`}` : `not finished (state ${d.g.state}, ${d.g.score.player}:${d.g.score.bot})`}, throws ${d.threw[0].length}/${d.threw[1].length}`);
      if (s === 1 && i === 0 && res) {
        d.run.next();
        ok(d.run.state === 'versus' && d.run.game.versus && d.run.game.score.player === 0 && d.run.game.level === LEVELS[0], 'the results card\'s rematch starts the same duel again at 0:0');
      }
    }
  }
  for (const l of lines) console.log(l);
  ok(all, `a whole best of 3 finishes on every moon (${lines.length} seeded duels)`);
}

// 7. main.js wiring.
{
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  ok(/new Pad\(0\)/.test(main) && /new Pad\(1\)/.test(main), 'main.js gives each player a Pad');
  ok(/id="duel"/.test(html) && /onDuel/.test(main) && /controlsCard\(/.test(main) && /startVersus\(/.test(main), 'the title has a Duel button; it opens the controls card, which starts the duel');
}

// 8. What the screen shows, through the real Renderer with a stand-in GL at 1280x720: the
//    duel camera holds still (roll = the moon's up) and keeps both kids on screen whole; both
//    players aim at once and both previews are drawn, each outlined in its player's parka;
//    no "you" chevron, a P1 and a P2 name tag instead.
{
  const ctx2d = new Proxy({}, {
    get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 40 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: () => false } } };
  globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  const { Renderer } = await import('../src/render.js');
  const gl = { info: { render: { calls: 0, triangles: 0 } }, domElement: {}, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {} };
  const r = new Renderer({}, { gl });
  for (let i = 0; i < LEVELS.length; i++) {
    const d = duel(i);
    r.setLevel(LEVELS[i], d.g);
    let off = 0, frames = 0, both = 0, edges = true, chevron = false, tags = new Set(), rollErr = 0;
    const frame = (n) => {
      const g = d.g;
      r.frame(g, 1 / 60, n / 60);
      if (g.state !== 'play' && g.state !== 'roundStart') return;
      frames++;
      rollErr = Math.max(rollErr, Math.abs(Math.atan2(Math.sin(r.roll - g.up), Math.cos(r.roll - g.up))));
      for (const k of g.kids) {
        for (const h of [0, r.kidTop()]) {
          const q = g.kidPoint(k, h), s = r.toScreen(q.x, q.y);
          if (s.x < 0 || s.x > r.w || s.y < 0 || s.y > r.h) { off++; break; }
        }
      }
      if (r.marker.visible) chevron = true;
      if (r.wideness() > 0.01) for (const t of r.nameTags(g)) tags.add(t.name);
    };
    // Into play; then both hold their aim keys for a second (main.js duelControls' previews).
    d.step(8, (n) => { frame(n); return d.g.state === 'play' && d.g.graceT <= 0; });
    d.keys.press(' '); d.keys.press('enter');
    d.step(1, (n) => {
      const g = d.g, aims = [];
      for (let p = 0; p < 2; p++) {
        const k = d.kid(p), A = d.pads[p].aim;
        if (!A.active) { r.hidePreview(p); continue; }
        const t = d.pads[p].toThrow(g, k, A, rightIsPlus(g, k)), pv = g.preview(k, t.dx, t.dy, t.speed);
        r.setPreview(pv.points, pv.outcome, { dir: { x: t.dx, y: t.dy }, power: t.frac, slot: p, edge: VS_PLAYERS[p].parka });
        aims.push(...pv.points);
      }
      r.aimPoints = aims.length ? aims : null;
      frame(n);
      const drawn = r.previews.map((s) => s.points.geometry.drawRange.count > 0 && s.arrow.visible);
      if (drawn[0] && drawn[1]) both++;
      r.previews.forEach((s, p) => { if (s.edge.getHex() !== VS_PLAYERS[p].parka || s.outline.color.getHex() !== VS_PLAYERS[p].parka) edges = false; });
    });
    d.keys.lift(' '); d.keys.lift('enter');
    r.hidePreview(); r.aimPoints = null;
    d.step(4, (n) => frame(n));
    ok(rollErr < 0.02 && off === 0 && frames > 200, `${LEVELS[i].name}: the camera holds still (roll off by ${rollErr.toFixed(3)} rad) and both kids stay on screen whole (${off} misses in ${frames} frames)`);
    ok(both >= 50 && edges, `${LEVELS[i].name}: both previews drawn at once (${both} frames), outlined in each player's parka (${edges})`);
    ok(!chevron && tags.has('P1') && tags.has('P2'), `${LEVELS[i].name}: no "you" chevron (${chevron ? 'shown' : 'hidden'}); name tags ${[...tags].join(', ') || 'none'}`);
  }
}

// 9. #90 (playtest 9, headless Chromium, 7 of 7: Start duel threw "Cannot read properties of
//    undefined (reading 'theta')" and left a dead title). The button swaps the run's game between
//    frames, and main.js read the old one (the title's, no bots) for a frame: P2 is game.bots[0].
//    The title's game has no bots (so the old order throws that very error); main.js takes
//    run.game before any controls each frame; main's frame order, modelled from the title on
//    every moon, gets through a second of the duel; a throw in a frame is kept for smoke() and
//    the loop goes on. Space and Enter on the controls card press its button once (held: once),
//    never in a duel. tools/browser-smoke.md names only selectors that exist.
{
  const main = fs.readFileSync(path.join(root, 'src/main.js'), 'utf8');
  const title = new Run();
  let err = '';
  try { title.game.frame(title.game.bots[0]); } catch (e) { err = e.message; }
  ok(title.game.bots.length === 0 && /reading 'theta'/.test(err), `the title's game has no bots; reading P2 from it throws the playtest's error ("${err}")`);
  const frameFn = main.match(/function frame\(now\) \{([\s\S]*?)\n\}/)?.[1] || '';
  const takeFn = main.match(/function takeGame\(\) \{([\s\S]*?)\n\}/)?.[1] || '';
  const order = frameFn.indexOf('takeGame()') > 0 && frameFn.indexOf('takeGame()') < frameFn.indexOf('duelControls(dt)');
  ok(order && /run\.game !== game\) onGame\(run\.game\)/.test(takeFn) && /if \(e\.game !== game\) onGame\(e\.game\)/.test(main),
    `main.js takes the run's new game before the controls each frame (${order}), once`);
  const startFn = main.match(/function startDuel\(i\) \{([\s\S]*?)\n\}/)?.[1] || '';
  // main's order: the button (startDuel: run.startVersus), then each frame takeGame, the controls, the update.
  let bad = [];
  for (let i = 0; i < LEVELS.length; i++) {
    const run = new Run();
    let game = run.game;
    run.startVersus(i);
    const pads = [new Pad(0), new Pad(1)], keys = new Keys();
    try {
      for (let n = 0; n < 60; n++) {
        if (run.game !== game) game = run.game;                       // takeGame()
        for (let p = 0; p < 2; p++) { const k = [game.player, game.bots[0]][p]; pads[p].step(game, k, keys, 1 / 60, rightIsPlus(game, k)); }
        run.update(1 / 60); run.events.length = 0;
      }
    } catch (e) { bad.push(`${LEVELS[i].name}: ${e.message}`); }
  }
  ok(/run\.startVersus\(i\)/.test(startFn) && !bad.length, `from the title, Start duel then main's frame order runs a second on every moon${bad.length ? `: ${bad.join('; ')}` : ''}`);
  const tickFn = main.match(/function tick\(now\) \{([\s\S]*?)\n\}/)?.[1] || '';
  const loop = /try \{ frame\(now\); \} catch \(err\) \{ noteError\(err\); \}/.test(tickFn) && /requestAnimationFrame\(tick\)/.test(tickFn) &&
    !/requestAnimationFrame\(frame\)/.test(main) && /smoke: \(\) => \(\{[\s\S]*?errors: errors\.slice\(\)/.test(main);
  ok(loop, `a throw in a frame is kept (window.__rts.smoke().errors) and the next frame still comes (${loop})`);

  // The keys on the card, through the real Input with a stand-in window.
  const handlers = {};
  const savedWin = globalThis.window;
  globalThis.window = { addEventListener: (t, f) => { handlers[t] = f; } };
  const { Input } = await import('../src/input.js');
  let pressed = 0;
  const ui = { cardKind: 'controls', pressCard: () => { pressed++; return true; } };
  const input = new Input({ addEventListener() {} }, ui);
  const key = (k, repeat = false) => { let prevented = false; handlers.keydown({ key: k, repeat, preventDefault: () => { prevented = true; } }); return prevented; };
  const space = key(' '), held = key(' ', true), one = pressed;
  const enter = key('Enter'), two = pressed;
  input.versus = true; key(' '); key('Enter');
  const inDuel = pressed === 2;
  input.versus = false; ui.cardKind = null; key(' ');
  const offCard = pressed === 2 && input.jumpQueued;
  globalThis.window = savedWin;
  ok(space && held && one === 1 && enter && two === 2 && inDuel && offCard,
    `on the controls card Space presses its button once (held: still once, ${one}), Enter too (${two}), the page never gets either; not in a duel (${inDuel}), off the card Space is a jump (${offCard})`);
  const uiSrc = fs.readFileSync(path.join(root, 'src/ui.js'), 'utf8');
  ok(/pressCard\(\) \{[\s\S]*?querySelector\('button\.go'\)[\s\S]*?\.click\(\)/.test(uiSrc), 'UI.pressCard clicks the focused card button, or else Start');

  // tools/browser-smoke.md: every selector it clicks exists in index.html or the cards ui.js builds.
  const smoke = fs.readFileSync(path.join(root, 'tools/browser-smoke.md'), 'utf8');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const sels = [...smoke.matchAll(/`(#[\w-]+(?:[ .][\w.#-]+)*)`/g)].map((m) => m[1]);
  const missing = sels.filter((s) => s.split(/\s+/).some((part) => {
    const id = part.match(/^#([\w-]+)/)?.[1], classes = [...part.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    return (id && !html.includes(`id="${id}"`)) || classes.some((c) => !new RegExp(`class(Name)? ?= ?["'][^"']*\\b${c}\\b`).test(html + uiSrc));
  }));
  const flows = ['Duel a friend', 'Snowball Storm', 'Play'].every((w) => smoke.includes(w)) && /__rts\.smoke\(\)/.test(smoke);
  ok(sels.length >= 4 && !missing.length && flows, `tools/browser-smoke.md: the three runs, ${sels.length} selectors, all in the page${missing.length ? `; missing: ${missing.join(', ')}` : ''}`);
}

console.log(fails ? `FAIL: ${fails} versus check(s) failed` : 'versus-check: all ok');
process.exit(fails ? 1 : 0);
