// Camera regression test under node (no WebGL):  node tools/camera-check.mjs
// Drives Renderer.updateCamera through the cases that once produced a NaN camera
// (a 0x0 viewport at boot, a negative first dt), the title, the opening, and duels on
// every moon in landscape and portrait. Runs the same selfTest() as ?selftest, and checks
// every kid's whole body stays on screen, between the score and the bottom UI (power meter,
// touch buttons; as style.css lays them out), and name tags (whenever they show at all) never
// on the meter, the hint line (always up here, a long one), a kid or each other, and next to
// their own kid (within TAG_NEAR px, no other kid nearer), also while aiming in Pebble round
// 1. Duels are seeded (Math.random and the bots' aim clock). The RETURN TO SENDER ring never
// draws thick across the opening's close-up after the bonk. Also: the title arc
// sits fully on screen (12 px margin) and hides the moment the title ends; after a missed
// opening throw the whole moon and the dummy bot are in frame; on a phone every ball in
// flight is on screen or has an edge marker pointing at it; a spinning fixed-camera moon's
// camera holds still (#96: Spinner follows your kid upright now, section 6b).
// #54: the hint line (before the opening throw and after a miss) on none of the kids, and
// every round's ROUND N / RING OF N banner on none of the kids nor on the aim preview held
// through it (ten previews: flat in the band and lobs, both ways), boxes from style.css.
// #64: the first frame on load is the settled title shot (Renderer.settle); a held preview
// that runs under the corner banner tucks it away (bannerTucked, at most MAX_TUCK_PCT of the
// held previews); the round-end and trick stamps land clear of the kids (stampSpot); a bot's
// speech bubble is clear of every kid (bubbleSpot); the name card is off the middle half of
// your moon (cardSpot, smaller if need be: CARD_SCALES).
// #74: the opening's first aim is framed wide: the bot, the moon and the aim's lap in view;
// a stamp with no room clear of the kids lands smaller (STAMP_SCALES), and only with no room
// anywhere over a bot in the air or knocked out.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
// A 2D context stand-in. measureText follows the font size with roughly Arial Black's
// widths (capitals ~0.8 em, a space 0.33 em), so the title arc has its real length here.
let fontPx = 10;
const ctx2d = new Proxy({}, {
  get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} })
    : k === 'measureText' ? (s) => ({ width: [...s].reduce((a, ch) => a + fontPx * (ch === ' ' ? 0.33 : 0.8), 0) })
    : () => {}),
  set: (_, k, v) => { if (k === 'font') fontPx = parseFloat(String(v).split(' ')[1]) || fontPx; return true; },
});
let touch = false;
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }), body: { classList: { contains: () => touch } } };
globalThis.window = { innerWidth: 1280, innerHeight: 720 };

const THREE = await imp('vendor/three/three.module.js');
const { Renderer } = await imp('src/render.js');
const { Game } = await imp('src/game.js');
const { Bot } = await imp('src/bots.js');
const { LEVELS } = await imp('src/levels.js');
const { TAG_NEAR } = await imp('src/render.js');
const { buildPlanet, buildKid, KID_STYLES } = await imp('src/models.js');
const { KID } = await imp('src/game.js');
const { MOTION } = await imp('src/motion.js');
const { throwFor } = await imp('src/throwcurve.js');
const { cardBox, cornerBanner, bannerTucked, stampBox, EDGE_R, hintBox } = await imp('src/render.js');
const { STAMP_SETTLE } = await imp('src/ui.js');
/** #64: a bot's speech bubble at its longest (crew.js). */
const BUBBLE_LINE = "That one doesn't count.";
const { cardLines } = await imp('src/ui.js');
const { crewOfLevel } = await imp('src/crew.js');

// Deterministic duels (the Spinner still-camera window used to flake): a seeded
// Math.random (mulberry32), reseeded per duel, and a counting clock in place of
// performance.now, which bots use to budget their aim search per frame (bots.js) -- on
// the wall clock a busy machine aims fewer steps a frame and the duel plays out differently.
let clock = 0;
Object.defineProperty(globalThis, 'performance', { value: { now: () => (clock += 0.02) }, configurable: true, writable: true });
function seed(n) {
  let s = n >>> 0;
  clock = 0;
  Math.random = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
seed(38);

const warnings = [];
console.warn = (...a) => warnings.push(a.join(' '));

/** A Renderer with only the camera state (no WebGL context). */
function cameraRig(w, h, game = null) {
  window.innerWidth = w; window.innerHeight = h;
  touch = w < h;
  const r = Object.create(Renderer.prototype);
  Object.assign(r, {
    camera: new THREE.PerspectiveCamera(32, 1, 1, 3000), roll: Math.PI / 2, focus: new THREE.Vector3(), dist: 60,
    wideHold: 0, lastWideR: 0, camWarned: false, aimPoints: null, kickOff: new THREE.Vector2(), kickVel: new THREE.Vector2(),
    shake: 0, motion: MOTION.full, scene: new THREE.Scene(), padTop: 0.07, padBottom: 0.04, R: 10, hintW: HINT_W(w), renderer: { setSize() {}, getPixelRatio: () => 1, info: { render: { calls: 1 } } },
  });
  r.bodyGroups = (game ? game.bodies : [{ x: 0, y: 0, r: 10 }]).map((b) => ({ position: new THREE.Vector3(b.x, b.y, 0), userData: { r: b.r } }));
  r.moon = {};
  r.planet = buildPlanet(); r.planetFade = 1;
  r.resize();
  return r;
}

/** The planet's disk sits fully on screen, below the mute button. Null when fine. */
function planetOnScreen(r) {
  const s = r.planetScreen();
  if (s.x - s.r < 0 || s.x + s.r > r.w || s.y - s.r * 0.4 < 44 || s.y + s.r > r.h) return `planet off screen at (${s.x.toFixed(0)}, ${s.y.toFixed(0)}) r ${s.r.toFixed(0)}`;
  return null;
}

/**
 * Steps the planet and tracks whether it ever stays bright while it would sit behind
 * play (a ball, the preview, or a moon's throwing band). The fade eases over ~0.2 s.
 */
function planetWatch() {
  let bright = 0, faded = 0, bad = null;
  return {
    step(r, g) {
      r.placePlanet(g, 1 / 60);
      const cov = r.planetCovered(g);
      if (cov) faded++;
      bright = cov && r.planetFade > 0.3 ? bright + 1 : 0;
      if (bright > 15) bad = bad || `planet stays bright (${r.planetFade.toFixed(2)}) behind play`;
      bad = bad || planetOnScreen(r);
    },
    get bad() { return bad; },
    get seconds() { return faded / 60; },
  };
}

/**
 * The HUD as style.css lays it out, worked out here on its own (not from the renderer's
 * pads): the score's bottom edge, and the power meter's box (orbit band included) and
 * the touch buttons' top, in screen px from the top.
 */
function hudRects(w, h, isTouch, spot = null) {
  const vmin = Math.min(w, h) / 100;
  const scoreBottom = 12 + 1.25 * Math.min(30, Math.max(18, 3.2 * vmin));
  const meterBottom = h - 18 - (isTouch ? 92 : 4 * vmin), meterW = Math.min(0.46 * w, 360);
  const meter = { l: w / 2 - meterW / 2, r: w / 2 + meterW / 2, t: meterBottom - 10 - 4, b: meterBottom + 4 };
  const uiTop = isTouch ? Math.min(meter.t, h - 18 - 76) : meter.t;
  // The hint line (#hint), HINT_W px of text, centred on the spot main.js gives it
  // (Renderer.uiSpot, #54): font clamp(16px, 3vmin, 24px), line height 1.2, a pill of
  // padding .25em .7em; plus the 10 px it rises as it shows and the 4 px nudge.
  const font = Math.min(24, Math.max(16, 3 * vmin));
  const s = spot || { x: w / 2, y: h * 0.7 };
  const hw = HINT_W(w) / 2 + 0.7 * font, hh = (1.2 + 0.5) * font / 2;
  const hint = { l: s.x - hw, r: s.x + hw, t: s.y - hh - 4, b: s.y + hh + 10 };
  return { scoreBottom, meter, uiTop, hint };
}

/** #58: the round banner in the top-left corner, as style.css sets #banner (render.js cornerBanner). */
const bannerRect = cornerBanner;
/** #64: most share (%) of held previews in a duel for which the banner tucks away. */
const MAX_TUCK_PCT = 20;
/** The preview's points on screen, flat [x, y, ...] (as main.js hands them to bannerTucked). */
function screenPts(r, pts) {
  const out = [];
  for (let i = 0; i < pts.length; i += 2) { const s = toScreen(r, pts[i], pts[i + 1]); out.push(s.x, s.y); }
  return out;
}
const overlaps = (a, b) => a.r > b.l && a.l < b.r && a.b > b.t && a.t < b.b;

/**
 * #54: the box (hint or banner) clear of every kid's drawn body and of the aim previews
 * given (world points). Null when fine.
 */
function uiClear(r, g, box, what, previews = [], only = null) {
  r.camera.updateMatrixWorld();
  for (const k of g.kids) {
    if (only && !only(k)) continue;
    const kb = kidBox(r, g, k);
    if (overlaps(box, kb)) return `${what} (${box.l.toFixed(0)}..${box.r.toFixed(0)} x ${box.t.toFixed(0)}..${box.b.toFixed(0)}) overlaps ${k.isPlayer ? 'your kid' : k.name} (${kb.l.toFixed(0)}..${kb.r.toFixed(0)} x ${kb.t.toFixed(0)}..${kb.b.toFixed(0)}), state ${g.state}`;
  }
  for (const pv of previews) {
    for (let i = 0; i < pv.points.length; i += 2) {
      const s = toScreen(r, pv.points[i], pv.points[i + 1]);
      if (s.x > box.l && s.x < box.r && s.y > box.t && s.y < box.b) return `${what} covers the aim preview (${pv.label}) at (${s.x.toFixed(0)}, ${s.y.toFixed(0)}), state ${g.state}`;
    }
  }
  return null;
}

/**
 * #74: is there any spot for a box hw x hh px (half sizes) between the HUD pads, on a 4 px
 * grid, clear of every kid (kidBox, as uiClear tests)? For a stamp the renderer put over a
 * moving kid (spotLoose): it may only do that when there is none.
 */
function anyClear(r, g, hw, hh) {
  r.camera.updateMatrixWorld();
  const boxes = g.kids.map((k) => kidBox(r, g, k));
  const top = r.padTop * r.h + 4 + hh, bottom = r.h - r.padBottom * r.h - 4 - hh;
  for (let y = top; y <= bottom; y += 4) {
    for (let x = 8 + hw; x <= r.w - 8 - hw; x += 4) {
      const box = { l: x - hw, r: x + hw, t: y - hh, b: y + hh };
      if (!boxes.some((kb) => overlaps(box, kb))) return true;
    }
  }
  return false;
}

/** Aim previews a player may hold during the banner: flat in the orbit band and 45 deg lobs, both ways. */
function bannerPreviews(g) {
  const p = g.player, f = g.frame(p), out = [];
  for (const side of [1, -1]) {
    for (const [deg, u] of [[0, 0.4], [0, 0.6], [0, 0.75], [45, 0.5], [45, 0.8]]) {
      const a = (deg * Math.PI) / 180, dx = f.tx * side * Math.cos(a) + f.ux * Math.sin(a), dy = f.ty * side * Math.cos(a) + f.uy * Math.sin(a);
      const t = throwFor(g, p, dx, dy, u);
      out.push({ ...g.preview(p, t.dx, t.dy, t.speed), label: `${deg} deg, drag ${u}, side ${side}` });
    }
  }
  return out;
}
/** The hint line's width in these checks: a long hint ("Drag back from your kid to aim (or hold F)"). */
const HINT_W = (w) => Math.min(w - 16, 600);
/** #58: the score and the timer under it, from style.css (#score, #timer), with 7.5 em of score. */
function scoreRect(w, h) {
  const vmin = Math.min(w, h) / 100, f = Math.min(30, Math.max(18, 3.2 * vmin)), tf = Math.min(18, Math.max(13, 2.2 * vmin));
  const b = Math.max(12 + 1.25 * f, 12 + Math.min(42, Math.max(26, 4.6 * vmin)) + 1.2 * tf);
  return { l: w / 2 - 3.75 * f, r: w / 2 + 3.75 * f, t: 0, b };
}
/**
 * #58: name tags pinned to their kids. A tag left behind by a fast kid trailed it by 50-100
 * px. Every frame a kid moves on screen (> TAG_PIN.moving px), how far its tag sits behind
 * it, along the way it moves (px; negative: ahead). Tags pushed aside by something in the way
 * go either way; one that trails goes one way. Mean and 95% over the duel.
 */
// (A tag remembered by its screen spot, before #58: Big Slow on a phone trailed 7.5 px on
// average, 95% within 54 px; remembered by its offset from the kid: 5.8 and 31.)
const TAG_PIN = { moving: 0.4, mean: 6, p95: 40 };
const lastAt = new Map();   // kid -> its hat's screen point last frame
function tagGap(r, g, t) {
  const tp = g.kidPoint(t.kid, r.kidTop(3.35)), b = toScreen(r, tp.x, tp.y), was = lastAt.get(t.kid);
  lastAt.set(t.kid, { x: b.x, y: b.y });
  if (!was) return null;
  const vx = b.x - was.x, vy = b.y - was.y, v = Math.hypot(vx, vy);
  if (v < TAG_PIN.moving) return null;
  // #78: only a kid that moves (walks, jumps, flies, or rides a spinning moon). One standing
  // still moves on screen only as the camera rolls, its tag rigidly with it: Mabel standing
  // at the bottom of Pebble, her tag beside her (no room under her), read 60 px "behind" as
  // the camera rolled back for round 2. (A walking kid's tag keeps off its back: render.js
  // TAG_BEHIND.)
  const k = t.kid;
  if (k.vTheta + g.bodyOf(k).spin === 0 && k.alt <= 0 && !k.vAlt) return null;
  return -((t.x - b.x) * vx + (t.y - b.y) * vy) / v;
}
/** A tag with no free spot next to its kid is left out; at most this share of the time. */
const MAX_HIDDEN_PCT = 10;

/** A kid's drawn body as a screen box (feet, hat top, the sides of body and head). */
function kidBox(r, g, k) {
  const top = r.kidTop(k.ko ? 1.6 : 3.35), s = r.kidScale(), a = g.kidAngle(k);
  const pts = [0, top].map((hh) => g.kidPoint(k, hh));
  for (const [hy, hr] of [[KID.bodyY, KID.bodyR], [KID.headY, KID.headR]]) {
    const c = g.kidPoint(k, r.kidTop(hy));
    for (const side of [-1, 1]) pts.push({ x: c.x - Math.sin(a) * hr * s * side, y: c.y + Math.cos(a) * hr * s * side });
  }
  const sp = pts.map((p) => toScreen(r, p.x, p.y));
  return { l: Math.min(...sp.map((p) => p.x)), r: Math.max(...sp.map((p) => p.x)), t: Math.min(...sp.map((p) => p.y)), b: Math.max(...sp.map((p) => p.y)) };
}

/**
 * Every kid's whole body (feet, hat, the sides of body and head; scaled up when wide)
 * and your chevron inside the view, inside the band between the HUD pads, and inside the
 * band between the score and the bottom UI (meter or touch buttons) as style.css puts them.
 */
function kidsInView(r, g) {
  r.camera.updateMatrixWorld();
  const hud = hudRects(r.w, r.h, touch);
  for (const k of g.kids) {
    // Feet, the top of the (scaled-up when wide) hat, the sides of body and head, and
    // the top of your chevron.
    const top = r.kidTop(), s = r.kidScale(), a = g.kidAngle(k);
    const pts = [0, top].map((h) => g.kidPoint(k, h));
    for (const [hy, hr] of [[KID.bodyY, KID.bodyR], [KID.headY, KID.headR]]) {
      const c = g.kidPoint(k, r.kidTop(hy));
      for (const side of [-1, 1]) pts.push({ x: c.x - Math.sin(a) * hr * s * side, y: c.y + Math.cos(a) * hr * s * side });
    }
    if (k.isPlayer && r.wideness() > 0.01) {
      const m = r.markerPos(g, r.roll, 0.12);
      pts.push({ x: m.bx + Math.cos(r.roll) * m.top, y: m.by + Math.sin(r.roll) * m.top });
    }
    for (const p of pts) {
      const v = new THREE.Vector3(p.x, p.y, 0).project(r.camera);
      // Mid-jump a hat may brush the score's band (framing every hop would make the
      // camera pump); it must still be on screen.
      const air = k.alt > 0.05 && pts.indexOf(p) > 0;
      const top = air ? 1 : 1 - 2 * r.padTop, bottom = air ? -1 : -1 + 2 * r.padBottom;
      if (Math.abs(v.x) > 1 || v.y > top || v.y < bottom) return `${k.name} on moon ${k.bi + 1} at ndc (${v.x.toFixed(2)}, ${v.y.toFixed(2)}), point ${pts.indexOf(p)}, alt ${k.alt.toFixed(2)}, state ${g.state}, dist ${r.dist.toFixed(0)}`;
      const sy = (1 - v.y) / 2 * r.h;
      if (sy > hud.uiTop || (!air && sy < hud.scoreBottom)) return `${k.name} on moon ${k.bi + 1} at screen y ${sy.toFixed(0)}, outside the band between the score (${hud.scoreBottom.toFixed(0)}) and the bottom UI (${hud.uiTop.toFixed(0)}), point ${pts.indexOf(p)}, state ${g.state}, dist ${r.dist.toFixed(0)}`;
    }
  }
  return null;
}

let fails = 0;
function check(name, r, extra = '') {
  const err = r.selfTest();
  const p = r.camera.position;
  console.log(`${err ? 'FAIL' : 'ok  '} ${name.padEnd(40)} cam=(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})${err ? '  ' + err : ''}${extra}`);
  if (err) fails++;
}

// 1. Booting with a 0x0 viewport, then the real size arrives.
{
  const g = new Game({ intro: true }), r = cameraRig(0, 0, g);
  for (let i = 0; i < 10; i++) r.updateCamera(g, 0.016);
  window.innerWidth = 390; window.innerHeight = 844; r.resize();
  for (let i = 0; i < 60; i++) r.updateCamera(g, 0.016);
  check('0x0 boot then 390x844', r);
}
// 2. Bad frame times: negative first dt (rAF before load time), NaN, huge.
for (const bad of [-0.03, NaN, Infinity, 5]) {
  const g = new Game({ intro: true }), r = cameraRig(1280, 720, g);
  r.updateCamera(g, 0);
  r.updateCamera(g, bad);
  for (let i = 0; i < 30; i++) r.updateCamera(g, 0.016);
  check(`dt = ${bad}`, r);
}
/** Screen pixels of a world point on the play plane. */
function toScreen(r, x, y) {
  const v = new THREE.Vector3(x, y, 0).project(r.camera);
  return { x: (v.x + 1) / 2 * r.w, y: (1 - v.y) / 2 * r.h, ndc: v };
}

// 3. Title, both orientations: the arc fully on screen with a margin, and gone the
//    moment the title ends.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ title: true }), r = cameraRig(w, h, g);
  const pw = planetWatch();
  const step = () => { g.update(1 / 60); r.syncTitle(g, 1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); };
  // #64: the first frame is the finished shot (Renderer.settle, from frame() at first load):
  // the camera where it settles and the title fully in, not the moon close up for ~2 s.
  {
    const g0 = new Game({ title: true }), r0 = cameraRig(w, h, g0);
    r0.settle(g0);
    const g1 = new Game({ title: true }), r1 = cameraRig(w, h, g1);
    for (let i = 0; i < 600; i++) { r1.syncTitle(g1, 1 / 60); r1.updateCamera(g1, 1 / 60); }
    const dd = Math.abs(r0.dist - r1.dist) / r1.dist, df = Math.hypot(r0.focus.x - r1.focus.x, r0.focus.y - r1.focus.y);
    const op = r0.titleText?.children[0].material.opacity ?? 0;
    const bad = dd > 0.01 || df > 0.3 || !(op > 0.99);
    if (bad) { console.log(`FAIL first load ${w}x${h}: the first frame is not the settled title shot (dist ${r0.dist.toFixed(1)} vs ${r1.dist.toFixed(1)}, focus off ${df.toFixed(2)}, title opacity ${op.toFixed(2)})`); fails++; }
    else console.log(`ok   first load ${w}x${h}`.padEnd(45) + `dist ${r0.dist.toFixed(1)} (settled ${r1.dist.toFixed(1)}; booted at 60), title opacity ${op.toFixed(2)}`);
  }
  for (let i = 0; i < 120; i++) step();
  if (pw.bad) { console.log(`FAIL title ${w}x${h}: ${pw.bad}`); fails++; }
  // Once the camera has settled, the planet must sit clear of the title's orbit and the moon.
  let hid = 0;
  for (let i = 0; i < 300; i++) { step(); if (r.planetCovered(g)) hid++; }
  if (hid) { console.log(`FAIL title ${w}x${h}: the planet is behind play for ${hid} frames`); fails++; }
  r.camera.updateMatrixWorld();
  const tc = r.titleCorners(g);
  let margin = Infinity;
  for (let i = 0; i < tc.length; i += 2) {
    const s = toScreen(r, tc[i], tc[i + 1]);
    margin = Math.min(margin, s.x, r.w - s.x, s.y, r.h - s.y);
  }
  if (!tc.length || margin < 12) { console.log(`FAIL title ${w}x${h}: the title arc's corners come within ${margin.toFixed(0)} px of the screen edge (need 12)`); fails++; }
  if (!r.titleText?.visible) { console.log(`FAIL title ${w}x${h}: the title arc is not showing`); fails++; }
  // Leave the title: the arc must be hidden within 1 s (it is, at once).
  const g2 = new Game({ intro: true });
  let gone = null;
  for (let i = 0; i < 60 && gone === null; i++) { r.syncTitle(g2, 1 / 60); r.updateCamera(g2, 1 / 60); if (r.titleText.visible === false) gone = i / 60; }
  if (gone === null) { console.log(`FAIL title ${w}x${h}: the title arc is still visible 1 s after the title ended`); fails++; }
  check(`title ${w}x${h}`, r, `  arc margin ${margin.toFixed(0)} px, hidden after ${gone === null ? '>1' : gone.toFixed(2)} s, arc half-angle ${r.titleText.userData.halfAngle.toFixed(2)}`);
}
// 4. The opening with a drag preview, then round 1 (Pebble).
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ intro: true }), r = cameraRig(w, h, g);
  let t = 0, worst = null, thrown = false, ringT = null, ringPx = 0, closePx = 0;
  while (t < 14) {
    const f = g.frame(g.player);
    if (!thrown && t > 0.5 && t < 1.5) r.aimPoints = g.preview(g.player, -f.tx, -f.ty, 19.5).points;
    else if (!thrown && t >= 1.5) { r.aimPoints = null; g.throwBall(g.player, -f.tx, -f.ty, 19.5); thrown = true; }
    if (g.events.some((e) => e.type === 'returnToSender')) ringT = 0;
    g.events.length = 0;
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (Math.abs(t % 1) < 1 / 60) worst = worst || r.selfTest();
    // The RETURN TO SENDER ring (shown for 4.5 s from the bonk): its glow tube (radius
    // 0.34) never draws as a thick bar across a close shot. Weight = px thick x opacity.
    if (ringT !== null && (ringT += 1 / 60) < 4.5) {
      const px = 0.68 * r.pxPerUnit() * r.ringFade();
      ringPx = Math.max(ringPx, px);
      closePx = Math.max(closePx, 0.68 * r.pxPerUnit());
    }
  }
  if (worst) { console.log(`FAIL opening ${w}x${h}: ${worst}`); fails++; }
  if (ringT === null) { console.log(`FAIL opening ${w}x${h}: the opening throw never came back (no ring to check)`); fails++; }
  if (ringPx > 26) { console.log(`FAIL opening ${w}x${h}: the ring's glow draws ${ringPx.toFixed(0)} px thick (most 26)`); fails++; }
  check(`opening ${w}x${h} (state ${g.state})`, r, `  ring glow at most ${ringPx.toFixed(0)} px (unfaded it would be ${closePx.toFixed(0)} px)`);
}
// 4a. #68: while you aim in the opening, the hint line ("Drag back and let go (or hold F)",
//     "Watch Mabel, or throw to skip") never covers the aim preview you hold: it sits in a
//     band under the score or over the meter (Renderer.hintSpot), on none of the kids, or it
//     tucks away while neither is clear. Ten previews (flat in the band and lobs, both ways)
//     at 1, 2.5 and 4 s into the opening, desktop and phone; the share tucked is reported.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ intro: true }), r = cameraRig(w, h, g);
  let t = 0, held = 0, tucked = 0, bands = 0, bad = null;
  while (t < 4.1) {
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (![1, 2.5, 4].some((s) => Math.abs(t - s) < 0.5 / 60)) continue;
    for (const text of ['Drag back and let go (or hold F)', 'Watch Mabel, or throw to skip']) {
      r.hintW = text.length * 0.56 * Math.min(24, Math.max(16, 0.03 * Math.min(w, h)));
      for (const pv of bannerPreviews(g)) {
        r.aimPoints = pv.points;
        r.camera.updateMatrixWorld();
        held++;
        const s = r.hintSpot(g);
        if (!s) { tucked++; continue; }
        const b = hintBox(w, h, touch, r.hintW, s);
        if (s.y < h * 0.25 || s.y > h * 0.75) bands++;
        bad = bad || uiClear(r, g, { l: b.x - b.hw, r: b.x + b.hw, t: b.y - b.hh, b: b.y + b.hh }, `hint "${text}"`, [pv]);
      }
    }
  }
  r.aimPoints = null; r.hintW = HINT_W(w);
  if (bad) { console.log(`FAIL opening aim ${w}x${h}: ${bad}`); fails++; }
  console.log(`${bad ? 'FAIL' : 'ok  '} opening aim ${w}x${h}: the hint never on the preview you hold (${held} held: ${held - tucked} shown, ${bands} of them in a band clear of the moon's middle, ${tucked} tucked away)`);
}

// 4b. A missed opening throw (too hard, then too soft): from 1 s after the miss until
//     the next throw, the whole moon and the dummy bot stay in frame.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  for (const [how, speed] of [['too hard', 30], ['too soft', 6]]) {
    const g = new Game({ intro: true }), r = cameraRig(w, h, g);
    for (let i = 0; i < 60; i++) { g.update(1 / 60); r.updateCamera(g, 1 / 60); }
    // #54: the hint line ("Drag back and let go", here a long one) on no kid, before the
    // throw and after the miss ("A bit harder, and flatter").
    // (#68: on its own spot, Renderer.hintSpot.)
    const hintAt = () => { const s = r.hintSpot(g); return s ? uiClear(r, g, hudRects(w, h, touch, s).hint, 'hint line') : null; };
    let hintBad = hintAt(), hintN = 1;
    const f = g.frame(g.player);
    g.throwBall(g.player, -f.tx * 0.95 + f.ux * 0.3, -f.ty * 0.95 + f.uy * 0.3, speed);
    let t = 0, missT = null, bad = null;
    while (t < 12 && (missT === null || t < missT + 6)) {
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
      if (missT === null && g.intro.misses > 0) missT = t;
      if (missT !== null && Math.abs((t - missT) % 0.5) < 1 / 60) { hintBad = hintBad || hintAt(); hintN++; }
      if (missT !== null && t > missT + 1 && !bad) {
        r.camera.updateMatrixWorld();
        const b = g.bodies[0], pts = [];
        for (let i = 0; i < 24; i++) { const q = (i / 24) * Math.PI * 2; pts.push([b.x + Math.cos(q) * b.r, b.y + Math.sin(q) * b.r, 'moon rim']); }
        for (const hh of [0, r.kidTop()]) { const p = g.kidPoint(g.bot, hh); pts.push([p.x, p.y, 'dummy bot']); }
        for (const [x, y, what] of pts) {
          const { ndc } = toScreen(r, x, y);
          if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) { bad = `${what} out of frame ${(t - missT).toFixed(1)} s after the miss (ndc ${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)}, dist ${r.dist.toFixed(0)})`; break; }
        }
      }
    }
    if (missT === null) { console.log(`FAIL opening miss ${how} ${w}x${h}: the throw did not miss`); fails++; continue; }
    if (bad) { console.log(`FAIL opening miss ${how} ${w}x${h}: ${bad}`); fails++; }
    if (hintBad) { console.log(`FAIL opening miss ${how} ${w}x${h}: ${hintBad}`); fails++; }
    check(`opening miss ${how} ${w}x${h}`, r, `  dist ${r.dist.toFixed(0)}, kids x${r.kidScale().toFixed(2)}, hint line clear of the kids ${hintN} times`);
  }
}

// 4c. #74 (playtest 7: the first aim was a tight close-up, Mabel and most of the moon off
//     screen): from the start of the opening, held for 3 s, a flat orbit's preview: from 0.5 s
//     on (the camera eases out of the title shot) Mabel, the whole moon's rim and the preview's
//     lap are in frame, desktop and phone.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ intro: true }), r = cameraRig(w, h, g);
  let t = 0, bad = null, n = 0;
  while (t < 3 && !bad) {
    const f = g.frame(g.player);
    r.aimPoints = g.preview(g.player, -f.tx, -f.ty, 19).points;
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (t < 0.5) continue;
    r.camera.updateMatrixWorld();
    const b = g.bodies[0], pts = [];
    for (let i = 0; i < 24; i++) { const q = (i / 24) * Math.PI * 2; pts.push([b.x + Math.cos(q) * b.r, b.y + Math.sin(q) * b.r, 'moon rim']); }
    for (const hh of [0, r.kidTop()]) { const p = g.kidPoint(g.bot, hh); pts.push([p.x, p.y, g.bot.name]); }
    const ap = r.aimPoints;
    for (let i = 0; i < ap.length; i += 8) pts.push([ap[i], ap[i + 1], 'the aim\'s lap']);
    for (const [x, y, what] of pts) {
      n++;
      const { ndc } = toScreen(r, x, y);
      if (Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1) { bad = `${what} out of frame ${t.toFixed(1)} s into the first aim (ndc ${ndc.x.toFixed(2)}, ${ndc.y.toFixed(2)}, dist ${r.dist.toFixed(0)})`; break; }
    }
  }
  r.aimPoints = null;
  if (bad) { console.log(`FAIL opening first aim ${w}x${h}: ${bad}`); fails++; }
  else console.log(`ok   opening first aim ${w}x${h}: ${g.bot.name}, the moon and the aim's lap in frame (${n} points over 2.5 s, dist ${r.dist.toFixed(0)})`);
}

/** Every ball in flight is on screen or has an edge marker that sits on screen. Null when fine. */
function ballsShown(r, g) {
  r.camera.updateMatrixWorld();
  const marks = r.edgeMarkers(g);
  for (const b of g.balls) {
    if (b.title || b.delay > 0) continue;
    const s = toScreen(r, b.x, b.y);
    const on = s.x >= 0 && s.x <= r.w && s.y >= 0 && s.y <= r.h;
    const m = marks.find((mk) => mk.ball === b);
    if (!on && !m) return `ball ${b.id} off screen at (${s.x.toFixed(0)}, ${s.y.toFixed(0)}) with no edge marker`;
    if (m && (m.x < 8 || m.x > r.w - 8 || m.y < 8 || m.y > r.h - 8)) return `edge marker off screen at (${m.x.toFixed(0)}, ${m.y.toFixed(0)})`;
    // #68: never on the HUD (a bot's arrow sat on the round timer).
    const onHud = m && r.hud().find((q) => m.x + EDGE_R > q.l && m.x - EDGE_R < q.r && m.y + EDGE_R > q.t && m.y - EDGE_R < q.b);
    if (onHud) return `edge marker at (${m.x.toFixed(0)}, ${m.y.toFixed(0)}) on the ${onHud.what}`;
    if (m) {
      // It points at the ball.
      const a = Math.atan2(m.y - s.y, s.x - m.x), d = Math.atan2(Math.sin(a - m.ang), Math.cos(a - m.ang));
      if (Math.abs(d) > 0.05) return `edge marker points ${d.toFixed(2)} rad away from its ball`;
    }
  }
  return null;
}

/**
 * The bots' name tags, as laid out (nameTags) and as drawn (syncTags): one per bot, on
 * screen inside the band between the HUD pads and clear of the edge-marker strip, not
 * overlapping each other or your chevron, and the drawn mesh upright on screen, at the
 * laid-out place and size. Null when fine. `stats.away` counts tags on the kid's
 * side away from the moon.
 */
function tagsOk(r, g, stats) {
  r.syncTags(g);
  const tags = r.nameTags(g);
  const bots = g.kids.filter((k) => k.persona && !k.isPlayer);
  stats.hidden = (stats.hidden || 0) + bots.length - tags.length;
  stats.want = (stats.want || 0) + bots.length;
  if (tags.some((t) => !bots.includes(t.kid)) || new Set(tags.map((t) => t.kid)).size !== tags.length) return `name tags do not match the bots`;
  const band = r.tagBand(), chev = r.chevronRect(g);
  const hs = r.hintSpot(g);
  const hudTop = r.padTop * r.h, hudBottom = r.h - r.padBottom * r.h, hud = hudRects(r.w, r.h, touch, hs || { x: -1e4, y: -1e4 });
  const fixed = r.hud();
  const boxes = g.kids.map((k) => ({ k, ...kidBox(r, g, k) }));
  const gapTo = (t, b) => Math.max(0, b.l - (t.x + t.w / 2), (t.x - t.w / 2) - b.r, b.t - (t.y + t.h / 2), (t.y - t.h / 2) - b.b);
  const over = (t, b) => t.x + t.w / 2 > b.l && t.x - t.w / 2 < b.r && t.y + t.h / 2 > b.t && t.y - t.h / 2 < b.b;
  for (const t of tags) {
    const at = `${t.name}'s tag at (${t.x.toFixed(0)}, ${t.y.toFixed(0)}), state ${g.state}, dist ${r.dist.toFixed(0)}`;
    const l = t.x - t.w / 2, rt = t.x + t.w / 2, top = t.y - t.h / 2, bot = t.y + t.h / 2;
    if (l < 0 || rt > r.w || top < 0 || bot > r.h) return `${at} is off screen`;
    if (top < hudTop || bot > hudBottom) return `${at} overlaps the HUD (band ${hudTop.toFixed(0)}..${hudBottom.toFixed(0)})`;
    if (rt > hud.meter.l && l < hud.meter.r && bot > hud.meter.t && top < hud.meter.b) return `${at} overlaps the power meter (top ${hud.meter.t.toFixed(0)})`;
    if (over(t, hud.hint)) return `${at} overlaps the hint line (${hud.hint.l.toFixed(0)}..${hud.hint.r.toFixed(0)} x ${hud.hint.t.toFixed(0)}..${hud.hint.b.toFixed(0)})`;
    if (bot > hud.uiTop) return `${at} reaches below the top of the bottom UI (${hud.uiTop.toFixed(0)})`;
    // #68: on none of the HUD (the score and the timer, the icons, the corner banner, ...).
    for (const q of fixed) if (over(t, q)) return `${at} overlaps the ${q.what} (${q.l.toFixed(0)}..${q.r.toFixed(0)} x ${q.t.toFixed(0)}..${q.b.toFixed(0)})`;
    for (const b of boxes) if (over(t, b)) return `${at} overlaps ${b.k.isPlayer ? 'your kid' : `${b.k.name || b.k.persona}`}`;
    // Next to its own kid: within TAG_NEAR px, and no other kid nearer.
    const own = gapTo(t, boxes.find((b) => b.k === t.kid));
    if (own > TAG_NEAR + 1) return `${at} is ${own.toFixed(0)} px from its kid (most ${TAG_NEAR})`;
    const other = boxes.find((b) => b.k !== t.kid && gapTo(t, b) < own);
    if (other) return `${at} sits nearer ${other.k.isPlayer ? 'your kid' : other.k.persona} (${gapTo(t, other).toFixed(0)} px) than its own (${own.toFixed(0)} px)`;
    if (l < band.l - 0.5 || rt > band.r + 0.5 || top < band.t - 0.5 || bot > band.b + 0.5) return `${at} is in the edge-marker strip`;
    for (const u of tags) {
      if (u !== t && Math.abs(t.x - u.x) < (t.w + u.w) / 2 && Math.abs(t.y - u.y) < (t.h + u.h) / 2) return `${at} overlaps ${u.name}'s`;
    }
    if (chev && Math.abs(t.x - chev.x) < t.w / 2 + chev.hw && Math.abs(t.y - chev.y) < t.h / 2 + chev.hh) return `${at} overlaps your chevron`;
    // As drawn: centre where laid out, local +y straight up the screen, the right height.
    const m = r.tagMeshes.get(t.kid.persona);
    if (!m?.visible) return `${at}: no visible tag mesh`;
    m.updateMatrixWorld();
    const c = toScreen(r, m.position.x, m.position.y);
    const upW = new THREE.Vector3(0, 0.5, 0).applyMatrix4(m.matrixWorld);
    const up = toScreen(r, upW.x, upW.y);
    if (Math.hypot(c.x - t.x, c.y - t.y) > 1) return `${at}: the mesh sits at (${c.x.toFixed(0)}, ${c.y.toFixed(0)})`;
    if (Math.abs(up.x - c.x) > 0.5 || Math.abs((c.y - up.y) - t.h / 2) > 0.5) return `${at}: the mesh is not upright (top edge ${(up.x - c.x).toFixed(1)}, ${(c.y - up.y).toFixed(1)} px from its centre)`;
    // Side away from the moon: the tag is further from the moon's centre than the kid's feet.
    const b = g.bodyOf(t.kid), bc = toScreen(r, b.x, b.y), f = g.feetPos(t.kid), fs = toScreen(r, f.x, f.y);
    stats.n++;
    if (Math.hypot(t.x - bc.x, t.y - bc.y) > Math.hypot(fs.x - bc.x, fs.y - bc.y)) stats.away++;
  }
  return null;
}

// 4c. Kids grow about their chest: at every scale the drawn head (the real model, placed
//     by placeKid) stays within 0.5 of its hitbox, at any angle round the moon.
{
  const r = cameraRig(1280, 720), m = buildKid(KID_STYLES.bot), head = m.userData.head;
  let worst = 0;
  for (const s of [1, 1.25, 1.5]) {
    for (const a of [0.3, Math.PI / 2, 2, -Math.PI / 2, 4]) {
      const feet = { x: Math.cos(a) * 10, y: Math.sin(a) * 10, a };
      r.placeKid(m, feet, s);
      m.updateMatrixWorld(true);
      const p = head.getWorldPosition(new THREE.Vector3());
      worst = Math.max(worst, Math.hypot(p.x - (feet.x + Math.cos(a) * KID.headY), p.y - (feet.y + Math.sin(a) * KID.headY)));
    }
  }
  const ok = worst <= 0.5;
  if (!ok) fails++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} drawn head vs hitbox                    worst ${worst.toFixed(2)} units at scales 1..1.5 (need <= 0.5)`);
}

// 5. Duels on every moon, both orientations: camera sane, every kid in view, name tags.
for (let li = 0; li < LEVELS.length; li++) {
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    seed(1000 + li * 10 + (w < h ? 1 : 0));
    const L = LEVELS[li];
    const portrait = w / h < 0.85;
    const g = new Game({ level: li, up: L.up ? L.up(portrait) : Math.PI / 2 });
    const r = cameraRig(w, h, g);
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
    let t = 0, worst = null, offscreen = null, maxDist = 0, lastMiss = null, unshown = null, marked = 0, tagBad = null, bannerBad = null, banners = 0, tucks = 0, held = 0;
    const tagStats = { n: 0, away: 0 }, tagGaps = [];
    let chevN = 0, chevBeside = 0, chevBad = null, cards = 0, cardBad = null;
    let stampDue = null, stamps = 0, stampBad = null, bubbles = 0, bubbleBad = null, looseStamps = 0, smallStamps = 0;
    const cardScales = [];
    // A fixed-camera moon that spins: from 2.5 s (settled) the camera holds its position and
    // roll. (#96: Spinner follows your kid now, as section 6b checks; none such today.)
    const still = L.spin && L.camera === 'fixed' ? { p: null, roll: 0, dp: 0, dr: 0, from: 2.5, to: 22.5 } : null;
    const pw = planetWatch();
    while (t < 40 && g.state !== 'done') {
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) {
        if (e.type === 'round') bots.forEach((b) => b.reset());
        // (main.js: the round's end stamp, SNOWED! as long as any; a trick's with its line.)
        if (e.type === 'roundEnd') stampDue = { text: 'SNOWED!', sub: '', t };
        if (e.type === 'trick') stampDue = { text: 'RETURN TO SENDER', sub: 'IT CAME DOWN ON YOU', t };
      }
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); t += 1 / 60;
      if (still && t >= still.from && t <= still.to) {
        const p = r.camera.position;
        if (!still.p) { still.p = p.clone(); still.roll = r.roll; }
        still.dp = Math.max(still.dp, p.distanceTo(still.p));
        still.dr = Math.max(still.dr, Math.abs(Math.atan2(Math.sin(r.roll - still.roll), Math.cos(r.roll - still.roll))) * 180 / Math.PI);
        still.n = (still.n || 0) + 1;
      }
      // (#68: on desktop too, where the markers must keep off the HUD as well.)
      if (t > 1.5) unshown = unshown || ballsShown(r, g);
      if (w < h && t > 1.5) marked += r.edgeMarkers(g).length ? 1 : 0;
      if (Math.abs(t % 0.5) < 1 / 60 && t > 1.5) {
        worst = worst || r.selfTest();
        // The camera eases (and a kid can hop off the summit), so allow a moment:
        // out of view on two samples in a row (0.5 s apart) fails.
        const miss = ['card', 'roundStart', 'play'].includes(g.state) ? kidsInView(r, g) : null;
        if (miss && lastMiss) offscreen = offscreen || `${lastMiss}; then ${miss}`;
        lastMiss = miss;
        maxDist = Math.max(maxDist, r.dist);
      }
      // Name tags, every 0.25 s of a wide shot during the duel.
      const wide = t > 1.5 && ['card', 'roundStart', 'play'].includes(g.state) && r.wideness() > 0.01;
      if (Math.abs(t % 0.25) < 1 / 60 && wide) {
        tagBad = tagBad || tagsOk(r, g, tagStats);
      }
      // #58: every frame, as the game lays them out, how far each tag sits from its own kid.
      if (wide) {
        r.camera.updateMatrixWorld();
        // #58: your chevron never on the score or the timer (style.css, worked out here).
        const ch = r.chevronRect(g);
        if (ch) {
          chevN++; if (ch.beside) chevBeside++;
          const sr = scoreRect(w, h);
          if (ch.x + ch.hw > sr.l && ch.x - ch.hw < sr.r && ch.y + ch.hh > sr.t && ch.y - ch.hh < sr.b) chevBad = chevBad || `your chevron at (${ch.x.toFixed(0)}, ${ch.y.toFixed(0)}) is on the score / timer (to y ${sr.b.toFixed(0)}), state ${g.state}`;
        }
        for (const tg of r.nameTags(g)) { const lag = tagGap(r, g, tg); if (lag !== null) tagGaps.push(lag); }
      } else lastAt.clear();
      // #58: the moon's name card (its lines as ui.js writes them; its box as style.css draws
      // it, render.js cardBox) on none of the kids, wherever main.js puts it (cardSpot).
      if (g.state === 'card' && t > 0.4 && Math.abs(t % 0.2) < 1 / 60) {
        cards++;
        const card = cardLines(L.name, li + 1, LEVELS.length, crewOfLevel(L), 3, false, true, touch);
        const s = r.cardSpot(g, card), b = cardBox(w, h, card, s.x, s.y);
        const box = { l: b.x - b.hw * s.scale, r: b.x + b.hw * s.scale, t: b.y - b.hh * s.scale, b: b.y + b.hh * s.scale };
        cardScales.push(s.scale);
        cardBad = cardBad || uiClear(r, g, box, 'name card');
        if (box.l < 0 || box.r > w || box.t < 0 || box.b > h) cardBad = cardBad || `name card off screen (${box.l.toFixed(0)}..${box.r.toFixed(0)} x ${box.t.toFixed(0)}..${box.b.toFixed(0)})`;
        // #64: and off the middle of your moon (a phone's card covered it, over the duel).
        const mb = g.bodyOf(g.player), mc = toScreen(r, mb.x, mb.y), mr = Math.hypot(toScreen(r, mb.x + mb.r * 0.5, mb.y).x - mc.x, 0);
        const qx = Math.max(box.l, Math.min(box.r, mc.x)), qy = Math.max(box.t, Math.min(box.b, mc.y));
        // (From 1 s: before, this rig's camera is still pulling out from its start at dist 60.)
        if (t > 1 && Math.hypot(qx - mc.x, qy - mc.y) < mr) cardBad = cardBad ||`name card (${box.l.toFixed(0)}..${box.r.toFixed(0)} x ${box.t.toFixed(0)}..${box.b.toFixed(0)}) on the middle of the moon (within half its radius of (${mc.x.toFixed(0)}, ${mc.y.toFixed(0)})) at ${t.toFixed(2)} s`;
      }
      // #64: stamps land clear of the kids (render.js stampSpot, as main.js places them for
      // STAMP_SETTLE ms): the round's end (SNOWED!, as on Spinner) and a trick's, checked
      // where they land.
      if (stampDue && t - stampDue.t >= STAMP_SETTLE / 1000) {
        stamps++;
        const s = r.stampSpot(g, stampDue.text, stampDue.sub, 'big'), b0 = stampBox(w, h, stampDue.text, stampDue.sub, 'big');
        // #74: a stamp with no room clear of the kids lands smaller (s.scale, as style.css
        // --stamp-scale draws it); smallest and still no room anywhere (r.spotLoose, checked
        // here by a search with its box), it may sit over a bot in the air or knocked out,
        // never on you or a kid on their feet.
        const b = { hw: b0.hw * s.scale, hh: b0.hh * s.scale };
        if (s.scale < 1) smallStamps++;
        const loose = r.spotLoose && !anyClear(r, g, b.hw + 4, b.hh + 4);
        const onFeet = (k) => k.isPlayer || (!k.ko && k.alt <= 0.5);
        stampBad = stampBad || uiClear(r, g, { l: s.x - b.hw, r: s.x + b.hw, t: s.y - b.hh, b: s.y + b.hh }, `stamp ${stampDue.text} (x${s.scale})`, [], loose ? onFeet : null);
        if (loose) looseStamps++;
        stampDue = null;
      } else if (stampDue) r.stampSpot(g, stampDue.text, stampDue.sub, 'big');
      // #64: a bot's speech bubble (the longest line) over its head, clear of every kid
      // (render.js bubbleSpot), every 0.5 s of a round.
      if (['roundStart', 'play'].includes(g.state) && Math.abs(t % 0.5) < 1 / 60) {
        const font = Math.min(17, Math.max(13, (2.3 * Math.min(w, h)) / 100));
        const bw = Math.min(BUBBLE_LINE.length * 0.6 * font + 30, 0.6 * w, 260), bh = 1.2 * font + 18;
        for (const k of g.bots) {
          if (k.ko) continue;
          bubbles++;
          const s = r.bubbleSpot(g, k, bw, bh);
          bubbleBad = bubbleBad || uiClear(r, g, { l: s.x - bw / 2, r: s.x + bw / 2, t: s.y - 11 - bh, b: s.y - 11 }, `${k.name}'s bubble`);
        }
      }
      // #54/#58: the ROUND N / RING OF N banner (up 1.3 s from the round's start) and GO!
      // (0.7 s into play), small in the top-left corner, on none of the kids nor on an aim
      // preview you may hold meanwhile. #64: a held preview that runs under it tucks it away
      // (main.js, render.js bannerTucked: a full lob on a phone reaches the corner); never
      // with no preview held, and the tucked share is reported.
      const into = 1.3 - g.stateT;
      const roundUp = g.state === 'roundStart' && [0.3, 0.6, 0.9].some((s) => Math.abs(into - s) < 0.5 / 60);
      const goUp = g.state === 'play' && [0.1, 0.4, 0.65].some((s) => Math.abs(g.stateT - s) < 0.5 / 60);
      if (roundUp || goUp) {
        banners++;
        for (const pv of [null, ...bannerPreviews(g)]) {
          r.camera.updateMatrixWorld();
          if (pv && bannerTucked(r.w, r.h, screenPts(r, pv.points))) { tucks++; continue; }
          held += pv ? 1 : 0;
          bannerBad = bannerBad || uiClear(r, g, bannerRect(r.w, r.h), `round ${g.round} ${goUp ? 'GO!' : 'banner'}${pv ? ` (holding ${pv.label})` : ''}`, pv ? [pv] : []);
        }
      }
    }
    if (worst) { console.log(`FAIL ${L.name} ${w}x${h}: ${worst}`); fails++; }
    if (tagBad) { console.log(`FAIL ${L.name} ${w}x${h}: ${tagBad}`); fails++; }
    if (bannerBad || banners < 3) { console.log(`FAIL ${L.name} ${w}x${h}: ${bannerBad || `the banner checked only ${banners} times`}`); fails++; }
    if (tagStats.n < 20) { console.log(`FAIL ${L.name} ${w}x${h}: name tags checked only ${tagStats.n} times (no wide shots?)`); fails++; }
    if (r.kidScale(maxDist) < 1.45) { console.log(`FAIL ${L.name} ${w}x${h}: kids only x${r.kidScale(maxDist).toFixed(2)} in the widest shot (need >= 1.45)`); fails++; }
    if (offscreen) { console.log(`FAIL ${L.name} ${w}x${h}: kid out of view: ${offscreen}`); fails++; }
    if (pw.bad) { console.log(`FAIL ${L.name} ${w}x${h}: ${pw.bad}`); fails++; }
    if (unshown) { console.log(`FAIL ${L.name} ${w}x${h}: ${unshown}`); fails++; }
    let extra = '';
    if (still) {
      // The window ends with the duel: a duel won before 22.5 s needs only the time it had
      // (but at least 10 s of it).
      const span = (still.n || 0) / 60, need = Math.max(10, Math.min(still.to, t) - still.from - 0.1);
      if (span < need || still.dp >= 0.5 || still.dr >= 1) { console.log(`FAIL ${L.name} ${w}x${h}: camera moved ${still.dp.toFixed(2)} units / rolled ${still.dr.toFixed(2)} deg over ${span.toFixed(1)} s (need < 0.5 / < 1 over ${need.toFixed(1)} s)`); fails++; }
      extra = `, still: ${still.dp.toFixed(2)} units / ${still.dr.toFixed(2)} deg over ${span.toFixed(0)} s`;
    }
    if (w < h) extra += `, edge markers on ${(marked / 60).toFixed(1)} s`;
    // #58: tags pinned to their kids (they once trailed fast bots by 50-100 px).
    tagGaps.sort((a, b) => a - b);
    const gq = (q) => tagGaps[Math.min(tagGaps.length - 1, Math.floor(q * tagGaps.length))] ?? 0;
    const gm = tagGaps.reduce((a, b) => a + b, 0) / Math.max(1, tagGaps.length);
    if (gm > TAG_PIN.mean || gq(0.95) > TAG_PIN.p95) { console.log(`FAIL ${L.name} ${w}x${h}: name tags trail their moving kids by ${gm.toFixed(1)} px on average (95% within ${gq(0.95).toFixed(0)} px; need <= ${TAG_PIN.mean} / ${TAG_PIN.p95})`); fails++; }
    extra += `, tags trail moving kids ${gm.toFixed(1)}/${gq(0.95).toFixed(0)} px (mean/95%, ${tagGaps.length} frames)`;
    lastAt.clear();
    if (chevBad) { console.log(`FAIL ${L.name} ${w}x${h}: ${chevBad}`); fails++; }
    if (stampBad || stamps < 1) { console.log(`FAIL ${L.name} ${w}x${h}: ${stampBad || `stamps checked only ${stamps} times`}`); fails++; }
    if (bubbleBad || bubbles < 20) { console.log(`FAIL ${L.name} ${w}x${h}: ${bubbleBad || `bubbles checked only ${bubbles} times`}`); fails++; }
    extra += `, ${stamps} stamps${smallStamps ? ` (${smallStamps} smaller for room)` : ''}${looseStamps ? ` (${looseStamps} with no room clear of everyone: over a kid in the air or down)` : ''} and ${bubbles} bubbles clear of the kids`;
    if (cardBad || cards < 5) { console.log(`FAIL ${L.name} ${w}x${h}: ${cardBad || `the name card checked only ${cards} times`}`); fails++; }
    extra += `, name card clear of the kids and the moon's middle ${cards} times (at x${Math.min(...cardScales)}..${Math.max(...cardScales)})`;
    extra += `, chevron clear of the score ${chevN} frames (${chevBeside} beside the kid)`;
    const hidPct = (100 * (tagStats.hidden || 0)) / Math.max(1, tagStats.want);
    if (hidPct > MAX_HIDDEN_PCT) { console.log(`FAIL ${L.name} ${w}x${h}: ${hidPct.toFixed(0)}% of name tags left out (no free spot; most ${MAX_HIDDEN_PCT}%)`); fails++; }
    extra += `, tags ${tagStats.n} ok (${Math.round((100 * tagStats.away) / Math.max(1, tagStats.n))}% away from the moon, ${hidPct.toFixed(0)}% left out), banner clear ${banners} times`;
    // #64: tucked for a held preview now and then, not as a rule (it says which round it is).
    const tuckPct = (100 * tucks) / Math.max(1, tucks + held);
    if (tuckPct > MAX_TUCK_PCT) { console.log(`FAIL ${L.name} ${w}x${h}: the banner tucked away for ${tuckPct.toFixed(0)}% of held previews (most ${MAX_TUCK_PCT}%)`); fails++; }
    extra += ` (tucked for ${tucks} of ${tucks + held} held previews)`;
    check(`${L.name} ${w}x${h}`, r, `  max dist ${maxDist.toFixed(0)}, kids x${r.kidScale(maxDist).toFixed(2)} (${(r.kidTop(3.35, maxDist) * r.pxPerUnit(maxDist)).toFixed(0)} px), planet faded ${pw.seconds.toFixed(1)} s${extra}`);
  }
}
// 5a. #68: Double Moon's tags (Dex and Pip) and the edge markers on more screens: a big
//     desktop (where the timer reaches below the top pad), a laptop and a phone held
//     landscape. Every 0.25 s of a wide shot, the tags as tagsOk wants them (on no kid, no
//     other tag, no part of the HUD), and every ball shown with its marker on no part of the HUD.
{
  const li = LEVELS.findIndex((L) => L.id === 'double');
  for (const [w, h] of [[1920, 1080], [1440, 900], [844, 390]]) {
    seed(6800 + w);
    const L = LEVELS[li], g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
    const r = cameraRig(w, h, g);
    touch = h < 500;     // a phone, held sideways
    r.resize();
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
    const stats = { n: 0, away: 0 };
    let t = 0, bad = null, marks = null;
    while (t < 40 && g.state !== 'done') {
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) if (e.type === 'round') bots.forEach((b) => b.reset());
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
      if (t > 1.5 && Math.abs(t % 0.25) < 1 / 60 && ['card', 'roundStart', 'play'].includes(g.state)) {
        if (r.wideness() > 0.01) bad = bad || tagsOk(r, g, stats);
        marks = marks || ballsShown(r, g);
      }
    }
    if (bad || marks) { console.log(`FAIL Double Moon ${w}x${h}: ${bad || marks}`); fails++; }
    console.log(`${bad || marks ? 'FAIL' : 'ok  '} Double Moon ${w}x${h}${touch ? ' touch' : ''}: tags clear of each other, the kids and the HUD ${stats.n} times (${stats.hidden || 0} left out of ${stats.want || 0}); edge markers off the HUD`);
  }
  touch = false;
}
// 5b. Aiming in Pebble round 1 (the power meter is up): while you hold a drag preview,
//     every kid's whole body stays between the score and the meter / touch buttons, and
//     no tag touches the meter.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  seed(3000 + (w < h ? 1 : 0));
  const L = LEVELS[0];
  const g = new Game({ level: 0, up: L.up ? L.up(w / h < 0.85) : Math.PI / 2 });
  const r = cameraRig(w, h, g);
  const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  let t = 0, aimT = 0, bad = null, lastMiss = null, samples = 0;
  const tagStats = { n: 0, away: 0 };
  while (t < 20 && g.state !== 'done' && aimT < 6) {
    for (const b of bots) b.update(1 / 60);
    g.events.length = 0;
    const aiming = g.state === 'play' && !g.player.ko;
    if (aiming) {
      const f = g.frame(g.player);
      r.aimPoints = g.preview(g.player, -f.tx * 0.9 + f.ux * 0.4, -f.ty * 0.9 + f.uy * 0.4, 16).points;
      aimT += 1 / 60;
    } else r.aimPoints = null;
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (aiming && aimT > 1 && Math.abs(aimT % 0.25) < 1 / 60) {
      samples++;
      const miss = kidsInView(r, g);
      if (miss && lastMiss) bad = bad || `kid out of view: ${lastMiss}; then ${miss}`;
      lastMiss = miss;
      if (r.wideness() > 0.01) bad = bad || tagsOk(r, g, tagStats);
    }
  }
  if (samples < 10) { console.log(`FAIL aiming Pebble ${w}x${h}: only ${samples} samples while aiming`); fails++; }
  if (bad) { console.log(`FAIL aiming Pebble ${w}x${h}: ${bad}`); fails++; }
  const hud = hudRects(w, h, touch);
  check(`aiming Pebble ${w}x${h}`, r, `  ${samples} samples, tags ${tagStats.n} ok, bottom UI top ${hud.uiTop.toFixed(0)} px, pad ${(r.padBottom * h).toFixed(0)} px`);
}
// 6. Reduced motion: no kick or shake reaches the camera, and with the slower camera
//    every kid still stays in view (Pebble and Double Moon, phone and desktop).
for (const [li, w, h] of [[0, 390, 844], [3, 390, 844], [3, 1280, 720]]) {
  seed(2000 + li * 10 + (w < h ? 1 : 0));
  const L = LEVELS[li];
  const g = new Game({ level: li, up: L.up ? L.up(w / h < 0.85) : Math.PI / 2 });
  const r = cameraRig(w, h, g);
  r.setReducedMotion(true);
  r.kick(5, 0, 1); r.addShake(0.5);
  const still = r.kickVel.length() === 0 && r.shake === 0;
  const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
  let t = 0, offscreen = null, lastMiss = null, kicked = false;
  while (t < 30 && g.state !== 'done') {
    for (const b of bots) b.update(1 / 60);
    for (const e of g.events) {
      if (e.type === 'round') bots.forEach((b) => b.reset());
      if (e.type === 'hit') { r.kick(e.ball.vx, e.ball.vy, 0.5); r.addShake(0.5); kicked = kicked || r.kickVel.length() > 0 || r.shake > 0; }
    }
    g.events.length = 0;
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (Math.abs(t % 0.5) < 1 / 60 && t > 1.5) {
      const miss = ['card', 'roundStart', 'play'].includes(g.state) ? kidsInView(r, g) : null;
      if (miss && lastMiss) offscreen = offscreen || `${lastMiss}; then ${miss}`;
      lastMiss = miss;
    }
  }
  if (!still || kicked) { console.log(`FAIL reduced motion ${L.name}: kick or shake still moves the camera`); fails++; }
  if (offscreen) { console.log(`FAIL reduced motion ${L.name} ${w}x${h}: kid out of view: ${offscreen}`); fails++; }
  check(`reduced motion ${L.name} ${w}x${h}`, r);
}

// 6b. #78 (playtest 8, Newton's Mountain on 390x844: "the player starts lying sideways at 3
//     o'clock and drag directions are rotated"): on every moon that doesn't hold its roll
//     still on purpose (Double Moon; #96: Spinner too now, where the kid rode to the bottom
//     upside down), on a phone and a desktop, from the name card to
//     GO and through a walk round the moon, your kid stands upright on screen (feet to head
//     within UPRIGHT deg of screen-up), so a drag to the screen's right throws to the kid's
//     right. And on the Mountain you start on the summit's side: within SUMMIT_SIDE rad of it.
{
  const UPRIGHT = 12, SUMMIT_SIDE = 0.9;
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    if (L.camera === 'fixed') continue;
    for (const [w, h] of [[390, 844], [1280, 720]]) {
      seed(7800 + li * 10 + (w < h ? 1 : 0));
      const g = new Game({ level: li, up: L.up ? L.up(w / h < 0.85) : Math.PI / 2 });
      const r = cameraRig(w, h, g);
      let worst = 0, at = '', t = 0, n = 0;
      const p = g.player;
      while (t < 12) {
        if (g.state === 'play') p.ctrl.move = t % 6 < 3 ? 1 : -1;     // walk about, both ways
        g.update(1 / 60); g.events.length = 0; r.updateCamera(g, 1 / 60); t += 1 / 60;
        // From GO (the banner's end), after a beat for the roll to ease.
        if (g.state !== 'play' && g.state !== 'roundStart') continue;
        if (g.state === 'roundStart' && g.stateT > 0.05) continue;
        r.camera.updateMatrixWorld();
        const f = r.toScreen(g.feetPos(p).x, g.feetPos(p).y), hp = g.headPos(p), hs = r.toScreen(hp.x, hp.y);
        const deg = Math.abs(Math.atan2(hs.x - f.x, f.y - hs.y)) * 180 / Math.PI;
        n++;
        if (deg > worst) { worst = deg; at = `${g.state} ${t.toFixed(1)} s`; }
      }
      const peak = L.bodies[0].peak;
      const off = peak ? Math.abs(Math.atan2(Math.sin(LEVELS[li].spawns[0].a - peak.angle), Math.cos(LEVELS[li].spawns[0].a - peak.angle))) : 0;
      const good = n > 100 && worst <= UPRIGHT && off <= SUMMIT_SIDE;
      if (!good) fails++;
      console.log(`${good ? 'ok  ' : 'FAIL'} ${L.name} ${w}x${h}: your kid upright on screen from GO and walking (worst ${worst.toFixed(1)} deg at ${at}, need <= ${UPRIGHT}, ${n} frames)` +
        (peak ? `; starts ${off.toFixed(2)} rad from the summit (need <= ${SUMMIT_SIDE})` : ''));
    }
  }
}

// 7. The guard itself: force a NaN target and make sure the camera keeps its last good state.
{
  const g = new Game({ intro: true }), r = cameraRig(1280, 720, g);
  for (let i = 0; i < 30; i++) r.updateCamera(g, 0.016);
  warnings.length = 0;
  r.camera.aspect = NaN;
  for (let i = 0; i < 5; i++) r.updateCamera(g, 0.016);
  r.camera.aspect = 1280 / 720;
  check('forced NaN aspect is ignored', r, `  (${warnings.length} warning${warnings.length === 1 ? '' : 's'})`);
  if (warnings.length !== 1) { console.log(`FAIL expected exactly one warning, got ${warnings.length}`); fails++; }
}
console.log(fails ? `FAIL: ${fails}` : 'camera checks ok');
process.exit(fails ? 1 : 0);
