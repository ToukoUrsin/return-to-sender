// Entry point: wires the run, renderer, input, audio and UI together.
//
// URL flags (handy for playtests):
//   ?moon=N    start straight on moon N (1-5), no title; moon 1 plays the opening on a first visit
//   ?skip      skip the title and never play the opening (also with ?moon=N)
//   ?intro     play the scripted opening even if it has been seen; wins over ?skip
//   ?selftest  after 2 s log "[rts] selftest ok" or "[rts] selftest FAIL: ..."
//   ?film=S1   film mode: one shot of the trailer, stepped by the host (see film.js)
import { Run } from './run.js';
import { LEVELS } from './levels.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';
import { Banter, CREW, crewOfLevel } from './crew.js';
import { tuneFor } from './music.js';
import { PerfMeter, perfLine } from './perf.js';
import { MotionSetting } from './motion.js';
import { KeyAim, AIM_KEYS, aimToWorld } from './aim.js';
import { dragFrac, throwFor, curveFrac, orbitBandFor, whyNot, ReleaseQueue } from './throwcurve.js';

const params = new URLSearchParams(location.search);
// ?film=S1..S10: the trailer's shots (film.js). Film mode owns the page: the game below
// never starts, and without ?film nothing of film.js is even loaded.
if (params.has('film')) {
  const { boot } = await import('./film.js');
  await boot(params.get('film'));
  await new Promise(() => {});
}
const ui = new UI();
const sound = new Sound();
ui.setMuted(sound.muted);

let renderer;
try {
  renderer = new Renderer(document.getElementById('view'));
} catch (err) {
  console.error('[rts] WebGL failed', err);
  document.getElementById('splash-sub').textContent = 'This game needs WebGL.';
  throw err;
}

const portrait = () => window.innerWidth / Math.max(1, window.innerHeight) < 0.85;
let storage = null;
try { storage = window.localStorage; } catch { /* storage blocked: no memory, still playable */ }
const run = new Run({
  storage,
  upFor: (L) => (L.up ? L.up(portrait()) : Math.PI / 2),
  forceIntro: params.has('intro'),
  skipIntro: params.has('skip'),
});
let game = run.game;
let releases = null;        // the release queue (set up with the throwing code below)

function onGame(g) {
  game = g;
  renderer.setLevel(g.level, g);
  renderer.hidePreview();
  releases?.cancel();
  ui.hint('');
  ui.score(g.score);
  ui.title(g.state === 'title');
  ui.hud(g.state !== 'title');
  sound.setTune(tuneFor(g.level, g.state === 'title'));   // each moon in its own key and tempo
}
onGame(game);
run.events.length = 0;

run.boot({ moon: Number(params.get('moon')), skip: params.has('skip') });
// The run swapped in a new game: take it now, not on the first frame, so the
// ready line (and anything else at boot) sees the moon we actually start on.
for (const e of run.events) if (e.type === 'game') onGame(e.game);
run.events.length = 0;

/** "state=moon moon=Double Moon (4/5) intro=no best=2/5", or "state=title" on the title. */
function readyLine() {
  const best = `best=${run.best ? `${run.best.moons}/${LEVELS.length}` : 'none'}`;
  if (run.state === 'title') return `state=title ${best}`;
  return `state=${run.state} moon=${game.level.name} (${run.moonIndex + 1}/${LEVELS.length}) intro=${game.state === 'intro' ? 'yes' : 'no'} ${best}`;
}

const input = new Input(renderer.canvas, ui);
input.onFirstGesture = () => sound.start();
// Reduced motion: the system setting until the player picks; the pick is remembered.
const motionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
const motion = new MotionSetting(storage, () => !!motionMq?.matches);
const motionBtn = document.getElementById('motion');
function applyMotion() {
  const on = motion.reduced;
  renderer.setReducedMotion(on);
  document.body.classList.toggle('reduced-motion', on);
  motionBtn.setAttribute('aria-pressed', String(on));
  motionBtn.setAttribute('aria-label', on ? 'Full motion' : 'Reduce motion');
  motionBtn.title = on ? 'Full motion' : 'Reduce motion';
}
applyMotion();
motionMq?.addEventListener?.('change', applyMotion);
motionBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  motion.toggle();
  applyMotion();
});
ui.muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.start();
  sound.setMuted(!sound.muted);
  ui.setMuted(sound.muted);
});
window.addEventListener('resize', () => renderer.resize());

function startFromTitle() {
  if (run.state !== 'title') return;
  sound.start();
  sound.stamp(false);
  ui.title(false);            // the title UI goes now, not on the next frame
  run.start();
}
ui.onStart = startFromTitle;
ui.onNext = () => { ui.hideCards(); run.next(); };
ui.onAgain = () => { ui.hideCards(); run.start(); };

// ------------------------------------------------------------------ throwing

/** A screen drag (end - start) as a throw: opposite direction, power on the throw curve. */
function dragToThrow(dx, dy, len) {
  const w = renderer.screenToWorldDir(-dx, -dy);
  const l = Math.hypot(w.x, w.y) || 1;
  return throwFor(game, game.player, w.x / l, w.y / l, dragFrac(len, renderer.w, renderer.h));
}

/** A keyboard aim as a throw (same shape and same curve as dragToThrow). */
function keyAimToThrow(aim, f, rightIsPlus) {
  const w = aimToWorld(aim.deg, f, rightIsPlus);
  return throwFor(game, game.player, w.x, w.y, aim.power);
}

const keyAim = new KeyAim();
const touchUI = document.body.classList.contains('touch');

// Releases that come a little early (cooldown, the round banner) are held and thrown as
// soon as they can be; any other refused release says why on the meter.
releases = new ReleaseQueue();
function onReleaseResult(r) {
  if (!r) return;
  if (r.type === 'throw') {
    const t = dragToThrow(r.drag.dx, r.drag.dy, r.drag.len);
    if (!game.throwBall(game.player, t.dx, t.dy, t.speed)) ui.meterNo('Can’t throw now');
  } else if (r.type === 'no') ui.meterNo(r.text);
}
const playing = () => game.state === 'intro' || game.state === 'play' || game.state === 'roundStart';

input.onRelease = (dx, dy, len) => {
  if (run.state === 'title') { startFromTitle(); return; }
  if (!playing()) {
    // The name card, between rounds: no throw, but not in silence either.
    if (game.state === 'card' || game.state === 'roundEnd') ui.meterNo(whyNot(game, game.player).text);
    return;
  }
  onReleaseResult(releases.release(game, game.player, { dx, dy, len }, clock));
};
input.onTap = (len) => {
  if (run.state === 'title') { startFromTitle(); return; }
  if (playing() && !game.player.ko) ui.meterNo(len > 4 ? 'Drag further back' : 'Drag back, then let go');
};

// ------------------------------------------------------------------ events

const STAMP_LINES = { won: ['SPLAT!', 'BONK!', 'GOTCHA!'], lost: ['OOF!', 'SNOWED!', 'BRRR!'] };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// Rare speech bubbles from the bots (crew.js decides who says what, and when).
const banter = new Banter();
let bubbleKid = null;

function handle(e) {
  const said = banter.onEvent(e);
  if (said) {
    bubbleKid = said.kid;
    ui.bubble(said.text, CREW[said.kid.persona].style.parka);
  }
  switch (e.type) {
    case 'game':
      onGame(e.game);
      break;
    case 'card':
      ui.nameCard(e.level.name, e.index + 1, LEVELS.length, crewOfLevel(e.level), run.mittens, run.retry);
      ui.hideBubble();
      sound.stamp(false);
      break;
    case 'hint':
      // Keyboard players get their way of throwing named in the opening's first hint.
      ui.hint(!touchUI && /^Drag back/.test(e.text) ? `${e.text} (or hold F)` : e.text);
      break;
    case 'throw':
      sound.throw(e.power);
      // Recoil: the camera kicks back against the throw.
      if (e.kid.isPlayer) renderer.kick(-e.ball.vx, -e.ball.vy, 0.18 + 0.2 * e.power);
      break;
    case 'splat':
      renderer.splat(e, game);
      if (!e.ghost) sound.splat(Math.min(1, e.size));
      break;
    case 'knockDown':
      renderer.puff(e.x, e.y, 6, 1.2);
      break;
    case 'puff':
      renderer.puff(e.x, e.y, e.collide ? 22 : 8, e.collide ? 4 : 1.5);
      if (e.collide) sound.puff();
      break;
    case 'hit':
      renderer.puff(e.x, e.y, 34, 5);
      renderer.flash(e.kid);
      renderer.kick(e.ball.vx, e.ball.vy, e.kid.isPlayer ? 0.5 : 0.3);
      renderer.addShake(e.kid.isPlayer ? 0.5 : 0.25);
      sound.bonk();
      // Trick shots get their own stamp and sting (the opening's bonk has its own show).
      if (e.trick && game.state !== 'joke') {
        ui.trick(e.trick, { laps: e.laps, isPlayer: e.kid.isPlayer });
        sound.sting(e.trick);
        sound.duck(0.25, 1.3);           // make room for the sting
      } else sound.duck(0.45, 0.4);
      break;
    case 'returnToSender':
      renderer.showRing(e.path);
      sound.duck(0.2, 2.6);
      setTimeout(() => { ui.stamp('RETURN TO SENDER', 'big', 2400, '', 2); sound.stamp(true); }, 350);
      break;
    case 'roundEnd':
      ui.score(e.score);
      if (e.reason === 'time') ui.stamp('TIME', 'info', 1400);
      else if (!e.reason) {
        ui.stamp(e.won ? pick(STAMP_LINES.won) : pick(STAMP_LINES.lost), 'big', 1600, '', 1);
        sound.stamp(false);
      }
      break;
    case 'round':
      ui.hint('');
      ui.stamp(`ROUND ${e.round}`, 'info', 900, game.ringCount() ? `RING OF ${game.ringCount()}` : '');
      ui.score(game.score);
      break;
    case 'state':
      // The banner's end, named: a release before it says "Wait for GO".
      if (e.state === 'play') ui.stamp('GO!', 'info', 600);
      break;
    case 'results':
      // With a halo, the camera pulls back to show it for a beat before the card.
      setTimeout(() => ui.results(e.result, e.last, LEVELS.length), e.result.stats.ring ? 2200 : 1200);
      break;
    case 'finish':
      ui.finish(e.totals, e.best, e.isBest, LEVELS.length);
      sound.stamp(true);
      break;
    case 'jump':
      if (e.kid.isPlayer) sound.jump();
      break;
    case 'land':
      if (e.kid.isPlayer) sound.land();
      break;
  }
}

// ------------------------------------------------------------------ frame loop

let last = null;
let clock = 0;
let prevWhistleDist = null;

// Frame meter: ?perf logs it every 5 s; always used to step quality down once if
// frames run long (see Renderer.setQuality).
const perf = new PerfMeter();
const perfLog = params.has('perf');
let prevNow = null;

function frame(now) {
  const js0 = performance.now();
  // rAF timestamps can be earlier than a performance.now() taken at load, so the
  // first frame measures from itself, and dt is never negative.
  if (last === null) last = now;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)) || 0;
  last = now;
  clock += dt;

  // Player controls: screen-left/right mapped to the moon's tangent.
  const p = game.player;
  const f = game.frame(p);
  const right = renderer.screenToWorldDir(1, 0);
  const rightIsPlus = right.x * f.tx + right.y * f.ty > 0 ? 1 : -1;
  p.ctrl.move = input.move * rightIsPlus;
  if (input.takeJump()) {
    if (run.state === 'title') startFromTitle();
    else p.ctrl.jump = true;
  }
  if (input.takeEnter()) {
    if (run.state === 'title') startFromTitle();
    else if (run.state === 'results' && ui.cardOpen) ui.onNext();
    else if (run.state === 'finish' && ui.cardOpen) ui.onAgain();
  }
  p.ctrl.duck = input.duck;

  // Keyboard aiming (hold F or J): arrows aim instead of walking; release throws.
  const canAim = !p.ko && (game.state === 'intro' || game.state === 'play') && !p.locked && game.canThrow(p);
  const aimHeld = input.held(...AIM_KEYS);
  if (aimHeld && !keyAim.active && canAim && !input.drag) keyAim.start(p.facing * rightIsPlus > 0);
  let keyThrow = null;
  if (keyAim.active) {
    if (input.takeEscape() || !canAim || input.drag) keyAim.cancel();
    else if (!aimHeld) {
      const a = keyAim.release();
      const t = keyAimToThrow(a, f, rightIsPlus);
      game.throwBall(p, t.dx, t.dy, t.speed);
    } else {
      keyAim.update(dt, {
        left: input.held('a', 'arrowleft'), right: input.held('d', 'arrowright'),
        up: input.held('w', 'arrowup'), down: input.held('s', 'arrowdown'), fine: input.held('shift'),
      });
      keyThrow = keyAimToThrow(keyAim, f, rightIsPlus);
    }
  } else input.takeEscape();
  input.aiming = keyAim.active;
  if (keyAim.active) { p.ctrl.move = 0; p.ctrl.duck = false; }

  // Aiming preview (a drag, or the keyboard aim). Also during the round banner, greyed:
  // a release then is held and thrown on GO.
  const drag = input.dragVector;
  if ((drag || keyThrow) && !p.ko && playing() && !p.locked) {
    const t = keyThrow || dragToThrow(drag.dx, drag.dy, drag.len);
    const pv = game.preview(p, t.dx, t.dy, t.speed);
    renderer.setPreview(pv.points, pv.outcome, { fadeTail: game.state !== 'intro', dir: { x: t.dx, y: t.dy }, power: t.frac });
    // The orbit band for this direction on the meter, on every moon. Simulated on Double
    // Moon and the Mountain, so there only near flat (where the orbits are).
    const steep = Math.abs(t.dx * f.ux + t.dy * f.uy) > 0.5;
    const vb = game.keplerian || !steep ? orbitBandFor(game, p, t.dx, t.dy, { scripted: game.state === 'intro' }) : null;
    const band = vb ? vb.map((v) => curveFrac(v, t.curve)) : null;
    ui.meter(true, curveFrac(pv.speed, t.curve), band, pv.outcome, !!whyNot(game, p));
    p.windup = t.frac;
    renderer.aimPoints = pv.points;
    // Turn to face the throw.
    const side = t.dx * f.tx + t.dy * f.ty;
    if (Math.abs(side) > 0.2) p.facing = side > 0 ? 1 : -1;
  } else {
    renderer.hidePreview();
    ui.meter(false);
    p.windup = 0;
    renderer.aimPoints = null;
  }

  run.update(dt);
  onReleaseResult(releases.tick(game, game.player, clock));
  for (const e of run.events) handle(e);
  run.events.length = 0;

  ui.timer(game.roundT, game.state === 'play' || game.state === 'roundEnd');
  ui.ring(game.ringCount());

  // Whistle: nearest flying ball to the player's head (not one just thrown, not demos).
  if (sound.ctx) {
    const h = game.headPos(p);
    let best = null, bd = Infinity;
    for (const b of game.balls) {
      if ((b.owner === p && !b.cleared) || b.ghost) continue;
      const d = Math.hypot(b.x - h.x, b.y - h.y);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) {
      const vr = ((best.x - h.x) * best.vx + (best.y - h.y) * best.vy) / Math.max(bd, 0.01) * game.timeScale;
      sound.whistle(bd, vr);
      prevWhistleDist = bd;
    } else if (prevWhistleDist !== null) {
      sound.whistle(99, 0);
      prevWhistleDist = null;
    }
  }

  renderer.hintW = ui.hintW;      // name tags keep off the hint line
  renderer.frame(game, dt, clock);
  banter.update(dt);
  if (ui.bubbleOn && bubbleKid && game.kids.includes(bubbleKid)) {
    const p = renderer.kidTopScreen(game, bubbleKid);
    ui.placeBubble(p.x, p.y);
  } else if (ui.bubbleOn) ui.hideBubble();

  const info = renderer.renderer.info.render;
  const rep = perf.sample(prevNow === null ? 0 : now - prevNow, performance.now() - js0, info.calls, info.triangles);
  prevNow = now;
  if (rep) {
    if (perf.struggling && renderer.quality > 0) {
      renderer.setQuality(renderer.quality - 1);
      console.info(`[rts] perf: frames running long (${rep.frameMs.toFixed(1)} ms), quality down to ${renderer.quality}`);
    }
    if (perfLog) console.info(perfLine(rep, { pr: renderer.renderer.getPixelRatio(), quality: renderer.quality, moon: game.level.name, state: game.state, balls: game.balls.length }));
  }
  requestAnimationFrame(frame);
}

renderer.frame(game, 0, 0);
ui.ready();
console.info(`[rts] ready: ${readyLine()}`);
window.__rts = { get game() { return game; }, run, renderer, sound, ui, selftest: null };

// ?selftest: after 2 s, check the camera is finite and the moons are in view.
if (params.has('selftest')) {
  setTimeout(() => {
    let err;
    try { err = renderer.selfTest(); } catch (e) { err = `exception: ${e.message}`; }
    window.__rts.selftest = err ? `FAIL: ${err}` : 'ok';
    if (err) console.error(`[rts] selftest FAIL: ${err}`);
    else console.info(`[rts] selftest ok (${run.state}, ${game.level.name})`);
  }, 2000);
}
requestAnimationFrame(frame);
