// Entry point: wires game, bots, renderer, input, audio and UI together.
import { Game } from './game.js';
import { Bot } from './bots.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { UI } from './ui.js';

const params = new URLSearchParams(location.search);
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

let game, bot;
function newGame() {
  game = new Game({ skipIntro: params.has('skip') });
  bot = new Bot(game, game.bot, game.player);
  renderer.setLevel(game.level);
  ui.score(game.score);
}
newGame();

const input = new Input(renderer.canvas, ui);
input.onFirstGesture = () => sound.start();
ui.muteBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  sound.start();
  sound.setMuted(!sound.muted);
  ui.setMuted(sound.muted);
});
window.addEventListener('resize', () => renderer.resize());

// ------------------------------------------------------------------ throwing

/** Converts a screen drag (end - start) into a throw: opposite direction, power by length. */
function dragToThrow(dx, dy, len) {
  const minDim = Math.min(renderer.w, renderer.h);
  const frac = Math.min(1, len / (0.3 * minDim));
  const w = renderer.screenToWorldDir(-dx, -dy);
  const l = Math.hypot(w.x, w.y) || 1;
  const L = game.level;
  return { dx: w.x / l, dy: w.y / l, speed: L.vMin + frac * (L.vMax - L.vMin), frac };
}

const speedToFrac = (v) => (v - game.level.vMin) / (game.level.vMax - game.level.vMin);
let showBand = false;

input.onRelease = (dx, dy, len) => {
  const t = dragToThrow(dx, dy, len);
  game.throwBall(game.player, t.dx, t.dy, t.speed);
};

// ------------------------------------------------------------------ events

const STAMP_LINES = { player: ['SPLAT!', 'BONK!', 'GOTCHA!'], bot: ['OOF!', 'SNOWED!', 'BRRR!'] };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function handle(e) {
  switch (e.type) {
    case 'hint':
      ui.hint(e.text);
      if (e.showBand) showBand = true;
      break;
    case 'throw':
      sound.throw(e.power);
      // Recoil: the camera kicks back against the throw.
      if (e.kid.isPlayer) renderer.kick(-e.ball.vx, -e.ball.vy, 0.18 + 0.2 * e.power);
      break;
    case 'splat':
      renderer.splat(e.x, e.y, e.nx, e.ny, e.size);
      sound.splat(Math.min(1, e.size));
      break;
    case 'puff':
      renderer.puff(e.x, e.y, e.collide ? 22 : 8, e.collide ? 4 : 1.5);
      if (e.collide) sound.puff();
      break;
    case 'hit':
      renderer.puff(e.x, e.y, 34, 5);
      renderer.flash(e.kid);
      renderer.kick(e.ball.vx, e.ball.vy, e.kid.isPlayer ? 0.5 : 0.3);
      renderer.shake = e.kid.isPlayer ? 0.5 : 0.25;
      sound.bonk();
      if (e.trick && game.state !== 'joke') {
        ui.stamp(e.trick, game.state === 'roundEnd' ? 'big' : 'small', 2000);
        sound.stamp(true);
      }
      break;
    case 'returnToSender':
      renderer.showRing(e.path);
      setTimeout(() => { ui.stamp('RETURN TO SENDER', 'big', 2400); sound.stamp(true); }, 350);
      break;
    case 'roundEnd':
      ui.score(e.score);
      if (e.reason === 'time') ui.stamp('TIME', 'info', 1400);
      else if (!e.reason) {
        ui.stamp(e.loser === game.player ? pick(STAMP_LINES.bot) : pick(STAMP_LINES.player), 'big', 1600);
        sound.stamp(false);
      }
      break;
    case 'round':
      bot.reset();
      showBand = false;
      ui.hint('');
      ui.stamp(`ROUND ${e.round}`, 'info', 900);
      ui.score(game.score);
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

function frame(now) {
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
  if (input.takeJump()) p.ctrl.jump = true;
  p.ctrl.duck = input.duck;

  // Aiming preview.
  const drag = input.dragVector;
  if (drag && !p.ko && (game.state === 'intro' || game.state === 'play') && !p.locked) {
    const t = dragToThrow(drag.dx, drag.dy, drag.len);
    const pv = game.preview(p, t.dx, t.dy, t.speed);
    renderer.setPreview(pv.points, pv.outcome, { fadeTail: game.state !== 'intro', dir: { x: t.dx, y: t.dy }, power: t.frac });
    const band = (game.state === 'intro' && showBand && pv.band) ? pv.band.map(speedToFrac) : null;
    ui.meter(true, speedToFrac(pv.speed), band, pv.outcome);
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

  bot.update(dt);
  game.update(dt);
  for (const e of game.events) handle(e);
  game.events.length = 0;

  ui.timer(game.roundT, game.state === 'play' || game.state === 'roundEnd');

  // Whistle: nearest flying ball to the player's head (not one just thrown).
  if (sound.ctx) {
    const h = game.headPos(p);
    let best = null, bd = Infinity;
    for (const b of game.balls) {
      if (b.owner === p && !b.cleared) continue;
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

  renderer.frame(game, dt, clock);
  requestAnimationFrame(frame);
}

renderer.frame(game, 0, 0);
ui.ready();
console.info(`[rts] ready: level=${game.level.name} GM=${game.level.gm.toFixed(1)} vCirc=${game.level.vCirc.toFixed(2)} state=${game.state}`);
window.__rts = { get game() { return game; }, renderer, sound, ui, selftest: null };

// ?selftest: after 2 s, check the camera is finite and the moon is in view.
if (params.has('selftest')) {
  setTimeout(() => {
    let err;
    try { err = renderer.selfTest(); } catch (e) { err = `exception: ${e.message}`; }
    window.__rts.selftest = err ? `FAIL: ${err}` : 'ok';
    if (err) console.error(`[rts] selftest FAIL: ${err}`);
    else console.info('[rts] selftest ok');
  }, 2000);
}
requestAnimationFrame(frame);
