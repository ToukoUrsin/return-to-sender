// Entry point: wires the run, renderer, input, audio and UI together.
//
// URL flags (handy for playtests):
//   ?moon=N    start straight on moon N (1-5), no title; moon 1 plays the opening on a first visit
//   ?skip      skip the title and never play the opening (also with ?moon=N)
//   ?intro     play the scripted opening even if it has been seen; wins over ?skip
//   ?storm     straight into Snowball Storm, the endless mode (#79)
//   ?selftest  after 2 s log "[rts] selftest ok" or "[rts] selftest FAIL: ..."
//   ?film=S1   film mode: one shot of the trailer, stepped by the host (see film.js)
//   ?duel=N    start straight on a duel (two players, one keyboard) on moon N (1-5)
import { Run } from './run.js';
import { LEVELS } from './levels.js';
import { Renderer, bannerTucked } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI, ringOf } from './ui.js';
import { Banter, CREW, crewOfLevel } from './crew.js';
import { tuneFor, stormTune } from './music.js';
import { PerfMeter, perfLine } from './perf.js';
import { MotionSetting } from './motion.js';
import { KeyAim, AIM_KEYS, aimToWorld } from './aim.js';
import { dragFrac, throwFor, curveFrac, meterBandFor, whyNot, ReleaseQueue, fullDrag, BAND_U } from './throwcurve.js';
import { MAX_IN_AIR } from './game.js';
import { Pad, VS_PLAYERS } from './versus.js';
import { duckCueOn } from './storm.js';

/** The nudge's drag length: the middle of the orbit band on the drag (BAND_U). */
const BAND_DEMO_U = (BAND_U[0] + BAND_U[1]) / 2;
/** The nudge's drag in world units: back from a flat throw the way kid p faces. */
/** World points (flat [x, y, ...]) to screen px, the same flat way. */
const screenPts = (pts) => {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) { const s = renderer.toScreen(pts[i], pts[i + 1]); out.push(s.x, s.y); }
  return out;
};
const handDrag = (g, p) => { const f = g.frame(p); return { x: -f.tx * p.facing, y: -f.ty * p.facing }; };

const params = new URLSearchParams(location.search);
// ?film=S1..S13: the trailer's shots (film.js). Film mode owns the page: the game below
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
// Duel a friend (#80): each player's keyboard (versus.js). P1 is game.player, P2 game.bots[0].
const pads = [new Pad(0), new Pad(1)];

function onGame(g) {
  game = g;
  renderer.setLevel(g.level, g);
  renderer.hidePreview();
  releases?.cancel();
  for (const pd of pads) pd.reset();
  ui.hint('');
  if (g.storm) showScore(g);
  else { ui.stormOff(); ui.score(g.score); }
  ui.title(g.state === 'title');
  ui.hud(g.state !== 'title');
  if (g.state === 'title') ui.stormBest(run.stormBest);
  sound.setTune(tuneFor(g.level, g.state === 'title'));   // each moon in its own key and tempo
}

/** The score: a duel's ("● 1:0 ●"), or (#79) the storm's row, points, combo and mittens. */
function showScore(g = game) {
  if (g.storm) ui.storm({ points: g.points, combo: g.combo, mittens: g.mittens, halo: g.haloCount() });
  else ui.score(g.score, g.bots.map((b) => b.ko));
}
onGame(game);
run.events.length = 0;

run.boot({ moon: Number(params.get('moon')), skip: params.has('skip') });
if (params.has('storm')) run.startStorm();     // ?storm: straight into Snowball Storm (#79)
if (params.has('duel')) run.startVersus(Math.min(LEVELS.length, Math.max(1, Number(params.get('duel')) || 1)) - 1);
// The run swapped in a new game: take it now, not on the first frame, so the
// ready line (and anything else at boot) sees the moon we actually start on.
for (const e of run.events) if (e.type === 'game') onGame(e.game);
run.events.length = 0;

/** "state=moon moon=Double Moon (4/5) intro=no best=2/5", or "state=title" on the title. */
function readyLine() {
  const best = `best=${run.best ? `${run.best.moons}/${LEVELS.length}` : 'none'}`;
  if (run.state === 'title') return `state=title ${best}`;
  if (run.state === 'storm') return `state=storm wave=${game.wave} storm-best=${run.stormBest ? run.stormBest.points : 'none'}`;
  if (run.state === 'versus') return `state=versus moon=${game.level.name} (${run.vsMoon + 1}/${LEVELS.length}) ${best}`;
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

// #96: the preview dots' legend under the meter, on a run's aims until a throw of yours orbits.
let dotsTaught = false;
function startFromTitle() {
  if (run.state !== 'title' || ui.cardOpen) return;     // (#80: not under the controls card)
  sound.start();
  sound.stamp(false);
  ui.title(false);            // the title UI goes now, not on the next frame
  dotsTaught = false;
  run.start();
}
ui.onStart = startFromTitle;
/** #79: Snowball Storm, in one click from the title (or again from its end card). */
function startStorm() {
  if (run.state !== 'title' && run.state !== 'stormOver') return;
  sound.start();
  sound.stamp(false);
  ui.hideCards();
  ui.title(false);
  dotsTaught = false;
  run.startStorm();
}
ui.onStorm = startStorm;
ui.onTitle = () => { ui.hideCards(); run.showTitle(); };
ui.onNext = () => { ui.hideCards(); run.next(); };
ui.onAgain = () => { ui.hideCards(); dotsTaught = false; run.start(); };

// ------------------------------------------------------------------ Duel a friend (#80)

let duelMoon = 0;
const vsOn = () => run.state === 'versus';
/** The controls card (moon picker and both players' keys), from the title: Start begins the duel. */
function openControls() {
  if (run.state !== 'title' || ui.cardOpen) return;
  sound.start();
  ui.controlsCard(LEVELS.map((L) => L.name), duelMoon, startDuel, () => ui.hideCards());
}
function startDuel(i) {
  duelMoon = i;
  ui.hideCards();
  ui.title(false);
  // A focused button would take Space or Enter (the aim keys) as a click.
  document.activeElement?.blur?.();
  sound.start();
  sound.stamp(false);
  run.startVersus(i);
}
const duelRematch = () => { ui.hideCards(); run.next(); };
const duelTitle = () => { ui.hideCards(); run.showTitle(); };
ui.onDuel = openControls;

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
let keyBand = null;         // the meter's orbit band for the aim held last frame (KeyAim.update)
const touchUI = document.body.classList.contains('touch');

// Releases that come a little early (cooldown, the round banner) are held and thrown as
// soon as they can be; any other refused release says why on the meter.
releases = new ReleaseQueue();
function onReleaseResult(r) {
  if (!r) return;
  if (r.type === 'throw') {
    // A drag, or a keyboard aim released in the banner (#58: its throw, worked out then).
    const t = r.drag.key || dragToThrow(r.drag.dx, r.drag.dy, r.drag.len);
    if (!game.throwBall(game.player, t.dx, t.dy, t.speed)) ui.meterNo('Can’t throw now');
    else ui.meterDone();
  } else if (r.type === 'held') ui.meterDone();
  else if (r.type === 'no') ui.meterNo(r.text);
}
const playing = () => game.state === 'intro' || game.state === 'play' || game.state === 'roundStart';

/** Any input on a name card skips it and its demo throw (#54). True if it did. */
const skipCard = () => game.state === 'card' && game.skipCard();
// #58: the press itself skips the card, so the drag it starts goes on as an aim (released
// in the banner it is held for GO, or says "Wait for GO").
let pressSkipped = false;
// #74: and its release, early in the banner, is held for GO (not "Wait for GO" and lost).
let aimFromSkip = false, keyFromSkip = false;
input.onPress = () => {
  pressSkipped = skipCard();
  aimFromSkip = pressSkipped;
  // #68: a drag in the opening's slow-motion return did nothing you could see: say it waits.
  if (game.state === 'joke') ui.meterNo(whyNot(game, game.player).text);
};

input.onRelease = (dx, dy, len) => {
  if (run.state === 'title') { startFromTitle(); return; }
  pressSkipped = false;
  const fromSkip = aimFromSkip;
  aimFromSkip = false;
  if (skipCard()) return;
  if (!playing()) {
    // The name card, between rounds: no throw, but not in silence either.
    if (game.state === 'card' || game.state === 'roundEnd' || game.state === 'joke') ui.meterNo(whyNot(game, game.player).text);
    return;
  }
  onReleaseResult(releases.release(game, game.player, { dx, dy, len }, clock, fromSkip));
};
input.onTap = (len) => {
  if (run.state === 'title') { startFromTitle(); return; }
  // The tap that skipped the card did its job; no "drag back" for it.
  if (skipCard() || pressSkipped) { pressSkipped = false; return; }
  if (playing() && !game.player.ko) ui.meterNo(len > 4 ? 'Drag further back' : 'Drag back, then let go');
  else if (game.state === 'joke') ui.meterNo(whyNot(game, game.player).text);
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
      if (e.game !== game) onGame(e.game);      // (takeGame may have taken it already)
      break;
    case 'card':
      if (game.versus) ui.nameCard(e.level.name, 0, 0, [], null, false, false, e.time * 1000, true);   // #80: "● P1 vs ● P2"
      else ui.nameCard(e.level.name, e.index + 1, LEVELS.length, crewOfLevel(e.level), run.mittens, run.retry, e.demo, e.time * 1000);
      ui.hideBubble();
      sound.stamp(false);
      break;
    case 'hint':
      // Keyboard players get their way of throwing named in the opening's first hint.
      ui.hint(!touchUI && /^Drag back/.test(e.text) ? `${e.text} (or hold F)` : e.text);
      break;
    case 'nudge':
      // The opening has waited on you for a while: the band on the meter, a hand doing the drag.
      ui.nudge(e.on);
      break;
    case 'cardSkip':
      ui.nameCardOut();
      break;
    case 'throw':
      sound.throw(e.power);
      // Recoil: the camera kicks back against the throw.
      if (e.kid.isPlayer) renderer.kick(-e.ball.vx, -e.ball.vy, 0.18 + 0.2 * e.power);
      if (e.kid.isPlayer && e.ball.outcome === 'orbit') dotsTaught = true;   // #96: the legend goes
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
      // The score on the hit's own frame (#54): the point, or a knocked-out bot's dot.
      showScore();
      // Trick shots get their own stamp and sting (the opening's bonk has its own show).
      if (e.trick && game.state !== 'joke') {
        // #80: in a duel the stamp names the players.
        ui.trick(e.trick, { laps: e.laps, isPlayer: e.kid.isPlayer, name: e.kid.name, free: e.free, duel: game.versus ? { kid: e.kid.name, thrower: e.ball.owner.name } : null });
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
      if (game.storm) showScore();
      else ui.score(e.score, game.bots.map((b) => b.ko));
      if (e.reason === 'time') ui.stamp('TIME', 'info', 1400);
      else if (!e.reason && game.versus) {
        // #80: a duel's round names who took it (score.player is P1's).
        ui.stamp(pick(STAMP_LINES.won), 'big', 1600, `${VS_PLAYERS[e.won ? 0 : 1].name} TAKES THE ROUND`, 1);
        sound.stamp(false);
      } else if (!e.reason) {
        ui.stamp(e.won ? pick(STAMP_LINES.won) : pick(STAMP_LINES.lost), 'big', 1600, '', 1);
        sound.stamp(false);
      }
      break;
    case 'round':
      ui.hint('');
      // Small, in the corner (#58): aiming is live under it.
      // #79: a storm has waves (a lost mitten starts the wave again), and its halo is the count.
      if (game.storm) ui.banner(`WAVE ${game.wave}`, game.haloCount() ? `HALO OF ${game.haloCount()}` : '', 1300, true);
      else ui.banner(`ROUND ${e.round}`, game.ringCount() ? `RING OF ${game.ringCount()}` : '', 1300);
      showScore();
      break;
    case 'stormKo':
      // #79: what the knockout was worth, and the combo it is on.
      showScore();
      ui.banner(`+${e.gain}`, e.combo > 1 ? `COMBO ×${e.combo}` : '', 1100, true);
      break;
    case 'stormOver':
      setTimeout(() => ui.stormOver(e.result, e.best, e.isBest), e.result.halo ? 2200 : 1200);
      sound.stamp(true);
      break;
    case 'state':
      // The banner's end, named: a release before it says "Wait for GO".
      if (e.state === 'play') { ui.banner('GO!', '', 700, !!game.storm); keyFromSkip = false; }
      break;
    case 'results':
      // With a halo, the camera pulls back to show it for a beat before the card.
      setTimeout(() => ui.results(e.result, e.last, LEVELS.length), e.result.stats.ring ? 2200 : 1200);
      break;
    case 'vsResults':
      // #80: the duel's card: the winner, how each player's rounds were won; Rematch or Title.
      setTimeout(() => { if (run.state === 'vsResults') ui.vsResults(e.result, duelRematch, duelTitle); }, e.result.stats.ring ? 2200 : 1200);
      break;
    case 'finish':
      ui.finish(e.totals, e.best, e.isBest, LEVELS.length);
      sound.stamp(true);
      break;
    case 'jump':
      if (e.kid.human) sound.jump();
      break;
    case 'land':
      if (e.kid.human) sound.land();
      break;
  }
}

// ------------------------------------------------------------------ pause

let paused = false;
/** Pausing is for a moon in progress (not the title or a results card); going on, always. */
function setPaused(on) {
  if (on && (paused || (run.state !== 'moon' && run.state !== 'storm' && run.state !== 'versus') || game.state === 'title')) return;
  if (!on && !paused) return;
  paused = on;
  ui.pause(on);
  keyAim.cancel();
  for (const pd of pads) pd.reset();
  releases.cancel();
  input.drag = null;
  if (on) sound.ctx?.suspend?.();
  else sound.ctx?.resume?.();
}
document.getElementById('pause')?.addEventListener('click', (e) => { e.stopPropagation(); setPaused(!paused); });
document.getElementById('pause-ui')?.addEventListener('click', (e) => { e.stopPropagation(); setPaused(false); });
// Leaving the tab or the app (a phone call, a swipe home) pauses too.
document.addEventListener('visibilitychange', () => { if (document.hidden) setPaused(true); });

// ------------------------------------------------------------------ frame loop

let last = null;
let clock = 0;

/**
 * #90: a button (Start duel, Snowball Storm, Rematch) swaps the run's game between frames; its
 * 'game' event is only handled after this frame's controls. Take the new game first, or the
 * controls read the old one: a duel's P2 is game.bots[0], and the title's game has no bots
 * ("Cannot read properties of undefined (reading 'theta')" on Start duel, in the browser only).
 */
function takeGame() {
  if (run.game !== game) onGame(run.game);
}

// #90: errors for window.__rts.smoke() (tools/browser-smoke.md): a throw in a frame is kept and
// logged, and the next frame still comes (it used to stop the loop and leave a dead screen).
const errors = [];
function noteError(err) {
  const msg = String(err?.stack || err?.message || err);
  if (errors.length < 20 && !errors.includes(msg)) errors.push(msg);
  console.error('[rts] error', err);
}
window.addEventListener('error', (e) => noteError(e.error || e.message));
window.addEventListener('unhandledrejection', (e) => noteError(e.reason));
function tick(now) {
  try { frame(now); } catch (err) { noteError(err); }
  requestAnimationFrame(tick);
}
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

  // Pause (#58): P, or Esc when not aiming with the keys (there Esc drops the aim).
  if (input.takePause() || (!keyAim.active && input.takeEscape())) setPaused(!paused);
  if (paused) {
    // Nothing moves and nothing pressed meanwhile fires on the way back; the scene still draws.
    input.flush();
    renderer.frame(game, 0, clock);
    return;
  }
  clock += dt;
  takeGame();

  // #80: a duel's two keyboards (duelControls), or the one player's controls.
  if (vsOn() || run.state === 'vsResults') duelControls(dt);
  else soloControls(dt);
  input.pressed.clear();
  const p = game.player;

  run.update(dt);
  onReleaseResult(releases.tick(game, game.player, clock));
  for (const e of run.events) handle(e);
  run.events.length = 0;
  frameRest(now, js0, dt, p);
}

/**
 * #80: both players' controls for a frame: each Pad walks, jumps, ducks or aims its kid
 * (versus.js), P1 may drag with the mouse too, and each aim shows its own preview in the
 * player's colour.
 */
function duelControls(dt) {
  input.versus = true;
  input.aiming = false;
  input.takeAnyKey() && skipCard();     // any key skips the name card
  input.takeJump();                      // (the pads read the jump keys themselves)
  if (input.takeEnter() && run.state === 'vsResults' && ui.cardKind === 'vsResults') duelRematch();
  if (run.state !== 'versus') { renderer.hidePreview(); renderer.aimPoints = null; ui.meter(false); return; }
  const keys = { held: (k) => input.held(k), pressed: (k) => input.pressed.has(k) };
  const right = renderer.screenToWorldDir(1, 0);
  const kids = [game.player, game.bots[0]];
  let pts = null, target = null;
  for (let i = 0; i < 2; i++) {
    const k = kids[i], f = game.frame(k);
    const rip = right.x * f.tx + right.y * f.ty > 0 ? 1 : -1;
    if (i === 0 && input.drag) pads[0].aim.cancel();      // a drag is P1's aim
    const r = pads[i].step(game, k, keys, dt, rip);
    if (r.no) ui.meterNo(`${VS_PLAYERS[i].name}: ${r.no}`);
    else if (r.threw && i === 0) ui.meterDone();
    const drag = i === 0 && !r.aim ? input.dragVector : null;
    const t = r.aim || (drag && dragToThrow(drag.dx, drag.dy, drag.len));
    if (t && !k.ko && playing() && !k.locked) {
      const pv = game.preview(k, t.dx, t.dy, t.speed);
      renderer.setPreview(pv.points, pv.outcome, { dir: { x: t.dx, y: t.dy }, power: t.frac, slot: i, edge: VS_PLAYERS[i].parka });
      if (i === 0) target = pv.hit;
      k.windup = t.frac;
      pts = pts ? pts.concat(pv.points) : pv.points;
      const side = t.dx * f.tx + t.dy * f.ty;
      if (drag && Math.abs(side) > 0.2) k.facing = side > 0 ? 1 : -1;
    } else {
      renderer.hidePreview(i);
      k.windup = 0;
    }
  }
  renderer.setAimTarget(target);        // the ring round whoever P1's throw would meet
  renderer.aimPoints = pts;
  ui.meter(false);                      // one meter can't be both players'; the previews say it
}

/** The one player's controls for a frame (keyboard, drag and the aiming preview). */
function soloControls(dt) {
  input.versus = false;
  // Player controls: screen-left/right mapped to the moon's tangent.
  const p = game.player;
  const f = game.frame(p);
  const right = renderer.screenToWorldDir(1, 0);
  const rightIsPlus = right.x * f.tx + right.y * f.ty > 0 ? 1 : -1;
  p.ctrl.move = input.move * rightIsPlus;
  // Any key on a name card skips it (and isn't also a jump at GO).
  const skipped = input.takeAnyKey() && skipCard();
  if (skipped) keyFromSkip = true;      // #74: the key aim that follows is held for GO too
  if (input.takeJump() && !skipped) {
    if (run.state === 'title') startFromTitle();
    else p.ctrl.jump = true;
  }
  if (input.takeEnter() && !skipped) {
    if (run.state === 'title') startFromTitle();
    else if (run.state === 'results' && ui.cardOpen) ui.onNext();
    else if (run.state === 'finish' && ui.cardOpen) ui.onAgain();
    else if (run.state === 'stormOver' && ui.cardOpen) ui.onStorm();
  }
  p.ctrl.duck = input.duck;

  // Keyboard aiming (hold F or J): arrows aim instead of walking; release throws.
  // #58: also through the round banner (F on the name card skips it and starts the aim); a
  // release there goes through the release queue like a drag's, held for GO if close.
  const banner = game.state === 'roundStart';
  const canAim = !p.ko && (game.state === 'intro' || game.state === 'play' || banner) && !p.locked && (banner || game.canThrow(p));
  const aimHeld = input.held(...AIM_KEYS);
  if (aimHeld && !keyAim.active && canAim && !input.drag) keyAim.start(p.facing * rightIsPlus > 0);
  let keyThrow = null;
  if (keyAim.active) {
    if (input.takeEscape() || !canAim || input.drag) keyAim.cancel();
    else if (!aimHeld) {
      const a = keyAim.release();
      const t = keyAimToThrow(a, f, rightIsPlus);
      if (banner) onReleaseResult(releases.release(game, p, { key: t }, clock, keyFromSkip));
      else if (game.throwBall(p, t.dx, t.dy, t.speed)) ui.meterDone();
      else ui.meterNo(whyNot(game, p)?.text || 'Can’t throw now');
    } else {
      keyAim.update(dt, {
        left: input.held('a', 'arrowleft'), right: input.held('d', 'arrowright'),
        up: input.held('w', 'arrowup'), down: input.held('s', 'arrowdown'), fine: input.held('shift'),
      }, keyBand);      // #78: fine power steps near the orbit band (last frame's meter band)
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
    renderer.setAimTarget(pv.hit);
    const mb = meterBandFor(game, p, t);
    keyBand = mb.band;
    // The reload and the balls you may still have in the air (#54), in a duel.
    const reload = game.state === 'play' ? { ready: 1 - p.cooldown / game.throwCd(p), left: Math.max(0, MAX_IN_AIR - game.inAir(p)), max: MAX_IN_AIR } : null;
    ui.meter(true, curveFrac(pv.speed, t.curve), mb.band, pv.outcome, !!whyNot(game, p), mb.ref, reload);
    ui.meterLegend(!dotsTaught);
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
}

/** The rest of a frame, after the controls and the game's update: HUD, sound, the scene. */
function frameRest(now, js0, dt, p) {
  if (game.storm) {
    // #79: no clock; the halo count where the timer was, and the music builds with the halo.
    showScore();
    sound.setTune(stormTune(game.haloCount()));
  } else {
    ui.timer(game.roundT, game.state === 'play' || game.state === 'roundEnd');
    ui.ring(ringOf(game));        // #74: none in the opening (one hint at a time)
  }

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
  renderer.ringHint = ui.ringHintOn;   // ...and the ring's first-time line (#68)
  renderer.frame(game, dt, clock);
  // #78: your own ball coming back for you: DUCK! (with the key), CUE_LOOK s ahead; #90: on your kid.
  // #86: in Snowball Storm too (storm.js), the same as in the run.
  ui.duckCue(duckCueOn(run.state) && game.ownReturn(game.player) ? renderer.duckCueSpot(game) : null);
  // #68: the hint in a band clear of the kids and the aim you hold (or tucked away).
  ui.setHintSpot(renderer.hintSpot(game));
  // #64: the corner banner steps out of the way of the aim you hold.
  ui.bannerTuck(bannerTucked(renderer.w, renderer.h, renderer.aimPoints && screenPts(renderer.aimPoints)));
  // The round banners sit over your moon (#54).
  const spot = renderer.uiSpot(game);
  ui.setSpot(spot.x, spot.y);
  // The moon's name card on a spot where no kid stands (#58).
  if (game.state === 'card' && ui.card) { const cs = renderer.cardSpot(game, ui.card); ui.setCardSpot(cs.x, cs.y, cs.scale); }
  // #64: a stamp lands clear of the kids (then holds still).
  const st = ui.stampLanding();
  if (st) { const ss = renderer.stampSpot(game, st.text, st.sub, st.kind); ui.setStampSpot(ss.x, ss.y, ss.scale); }
  // The opening's nudge: the hand drags back from your kid, the way a flat throw goes round.
  if (ui.nudgeOn) {
    const h = game.headPos(p), d = handDrag(game, p);
    const a = renderer.toScreen(h.x, h.y), b = renderer.toScreen(h.x + d.x, h.y + d.y);
    const len = BAND_DEMO_U * fullDrag(renderer.w, renderer.h), l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    ui.placeHand(a.x, a.y, ((b.x - a.x) / l) * len, ((b.y - a.y) / l) * len);
  }
  banter.update(dt);
  if (ui.bubbleOn && bubbleKid && game.kids.includes(bubbleKid)) {
    const bs = ui.bubbleSize();
    ui.placeBubble(renderer.bubbleSpot(game, bubbleKid, bs.w, bs.h));   // #64: clear of every kid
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
}

renderer.frame(game, 0, 0);
ui.ready();
console.info(`[rts] ready: ${readyLine()}`);
window.__rts = {
  get game() { return game; }, run, renderer, sound, ui, selftest: null,
  /** #90: for tools/browser-smoke.md: where the game is, and every error so far (none: a pass). */
  smoke: () => ({
    state: run.state, game: game.state, moon: game.level.name, round: game.round,
    title: ui.titleEl.classList.contains('show'), card: ui.cardOpen ? ui.cardKind || 'card' : null,
    errors: errors.slice(),
  }),
};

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
requestAnimationFrame(tick);
