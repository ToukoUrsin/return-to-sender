// Camera regression test under node (no WebGL):  node tools/camera-check.mjs
// Drives Renderer.updateCamera through the cases that once produced a NaN camera
// (a 0x0 viewport at boot, a negative first dt), the title, the opening, and duels on
// every moon in landscape and portrait. Runs the same selfTest() as ?selftest, and checks
// every kid stays on screen, clear of the score and the touch buttons.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const ctx2d = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 40 }) : () => {}), set: () => true });
let touch = false;
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }), body: { classList: { contains: () => touch } } };
globalThis.window = { innerWidth: 1280, innerHeight: 720 };

const THREE = await imp('vendor/three/three.module.js');
const { Renderer } = await imp('src/render.js');
const { Game } = await imp('src/game.js');
const { Bot } = await imp('src/bots.js');
const { LEVELS } = await imp('src/levels.js');
const { buildPlanet } = await imp('src/models.js');
const { MOTION } = await imp('src/motion.js');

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
    shake: 0, motion: MOTION.full, padTop: 0.07, padBottom: 0.04, R: 10, renderer: { setSize() {}, getPixelRatio: () => 1, info: { render: { calls: 1 } } },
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

/** Every kid's feet and hat (and your chevron) inside the view, and inside the band between the HUD pads. */
function kidsInView(r, g) {
  r.camera.updateMatrixWorld();
  for (const k of g.kids) {
    // Feet, the top of the (scaled-up when wide) hat, and the top of your chevron.
    const top = 3.35 * r.kidScale();
    const pts = [0, top].map((h) => g.kidPoint(k, h));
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
// 3. Title, both orientations.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ title: true }), r = cameraRig(w, h, g);
  const pw = planetWatch();
  for (let i = 0; i < 120; i++) { g.update(1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); }
  if (pw.bad) { console.log(`FAIL title ${w}x${h}: ${pw.bad}`); fails++; }
  // Once the camera has settled, the planet must sit clear of the title's orbit and the moon.
  let hid = 0;
  for (let i = 0; i < 300; i++) { g.update(1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); if (r.planetCovered(g)) hid++; }
  if (hid) { console.log(`FAIL title ${w}x${h}: the planet is behind play for ${hid} frames`); fails++; }
  check(`title ${w}x${h}`, r);
}
// 4. The opening with a drag preview, then round 1 (Pebble).
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const g = new Game({ intro: true }), r = cameraRig(w, h, g);
  let t = 0, worst = null, thrown = false;
  while (t < 14) {
    const f = g.frame(g.player);
    if (!thrown && t > 0.5 && t < 1.5) r.aimPoints = g.preview(g.player, -f.tx, -f.ty, 19.5).points;
    else if (!thrown && t >= 1.5) { r.aimPoints = null; g.throwBall(g.player, -f.tx, -f.ty, 19.5); thrown = true; }
    g.events.length = 0;
    g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (Math.abs(t % 1) < 1 / 60) worst = worst || r.selfTest();
  }
  if (worst) { console.log(`FAIL opening ${w}x${h}: ${worst}`); fails++; }
  check(`opening ${w}x${h} (state ${g.state})`, r);
}
// 5. Duels on every moon, both orientations: camera sane and every kid in view.
for (let li = 0; li < LEVELS.length; li++) {
  for (const [w, h] of [[1280, 720], [390, 844]]) {
    const L = LEVELS[li];
    const portrait = w / h < 0.85;
    const g = new Game({ level: li, up: L.up ? L.up(portrait) : Math.PI / 2 });
    const r = cameraRig(w, h, g);
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
    let t = 0, worst = null, offscreen = null, maxDist = 0, lastMiss = null;
    const pw = planetWatch();
    while (t < 40 && g.state !== 'done') {
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) if (e.type === 'round') bots.forEach((b) => b.reset());
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); t += 1 / 60;
      if (Math.abs(t % 0.5) < 1 / 60 && t > 1.5) {
        worst = worst || r.selfTest();
        // The camera eases (and a kid can hop off the summit), so allow a moment:
        // out of view on two samples in a row (0.5 s apart) fails.
        const miss = ['card', 'roundStart', 'play'].includes(g.state) ? kidsInView(r, g) : null;
        if (miss && lastMiss) offscreen = offscreen || `${lastMiss}; then ${miss}`;
        lastMiss = miss;
        maxDist = Math.max(maxDist, r.dist);
      }
    }
    if (worst) { console.log(`FAIL ${L.name} ${w}x${h}: ${worst}`); fails++; }
    if (offscreen) { console.log(`FAIL ${L.name} ${w}x${h}: kid out of view: ${offscreen}`); fails++; }
    if (pw.bad) { console.log(`FAIL ${L.name} ${w}x${h}: ${pw.bad}`); fails++; }
    check(`${L.name} ${w}x${h}`, r, `  max dist ${maxDist.toFixed(0)}, kids x${r.kidScale(maxDist).toFixed(2)} (${(3.35 * r.kidScale(maxDist) * r.pxPerUnit(maxDist)).toFixed(0)} px), planet faded ${pw.seconds.toFixed(1)} s`);
  }
}
// 6. Reduced motion: no kick or shake reaches the camera, and with the slower camera
//    every kid still stays in view (Pebble and Double Moon, phone and desktop).
for (const [li, w, h] of [[0, 390, 844], [3, 390, 844], [3, 1280, 720]]) {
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
