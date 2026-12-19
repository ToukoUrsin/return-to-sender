// Camera regression test under node (no WebGL):  node tools/camera-check.mjs
// Drives Renderer.updateCamera through the cases that once produced a NaN camera
// (a 0x0 viewport at boot, a negative first dt) plus a full intro and a bot round,
// and runs the same selfTest() that ?selftest runs in the browser.
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const ctx2d = new Proxy({}, { get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : () => {}) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }), body: { classList: { contains: () => false } } };
globalThis.window = { innerWidth: 1280, innerHeight: 720 };

const THREE = await imp('vendor/three/three.module.js');
const { Renderer } = await imp('src/render.js');
const { Game } = await imp('src/game.js');
const { Bot } = await imp('src/bots.js');

const warnings = [];
console.warn = (...a) => warnings.push(a.join(' '));

/** A Renderer with only the camera state (no WebGL context). */
function cameraRig(w, h) {
  window.innerWidth = w; window.innerHeight = h;
  const r = Object.create(Renderer.prototype);
  Object.assign(r, {
    camera: new THREE.PerspectiveCamera(32, 1, 1, 3000), roll: Math.PI / 2, focus: new THREE.Vector3(), dist: 60,
    wideHold: 0, lastWideR: 0, camWarned: false, aimPoints: null, kickOff: new THREE.Vector2(), kickVel: new THREE.Vector2(),
    shake: 0, padTop: 0.07, padBottom: 0.04, R: 10, moon: {}, renderer: { setSize() {}, info: { render: { calls: 1 } } },
  });
  r.resize();
  return r;
}

let fails = 0;
function check(name, r, extra = '') {
  const err = r.selfTest();
  const p = r.camera.position;
  console.log(`${err ? 'FAIL' : 'ok  '} ${name.padEnd(34)} cam=(${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})${err ? '  ' + err : ''}${extra}`);
  if (err) fails++;
}

// 1. Booting with a 0x0 viewport, then the real size arrives.
{
  const r = cameraRig(0, 0), g = new Game();
  for (let i = 0; i < 10; i++) r.updateCamera(g, 0.016);
  window.innerWidth = 390; window.innerHeight = 844; r.resize();
  for (let i = 0; i < 60; i++) r.updateCamera(g, 0.016);
  check('0x0 boot then 390x844', r);
}
// 2. Bad frame times: negative first dt (rAF before load time), NaN, huge.
for (const bad of [-0.03, NaN, Infinity, 5]) {
  const r = cameraRig(1280, 720), g = new Game();
  r.updateCamera(g, 0);
  r.updateCamera(g, bad);
  for (let i = 0; i < 30; i++) r.updateCamera(g, 0.016);
  check(`dt = ${bad}`, r);
}
// 3. Whole intro with a drag preview, then a bot round; selfTest every second.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  const r = cameraRig(w, h), g = new Game();
  const bot = new Bot(g, g.bot, g.player);
  let t = 0, worst = null, thrown = false;
  while (t < 30) {
    const f = g.frame(g.player);
    if (!thrown && t > 0.5 && t < 1.5) {
      const pv = g.preview(g.player, -f.tx, -f.ty, 19.5);
      r.aimPoints = pv.points;
    } else if (!thrown && t >= 1.5) {
      r.aimPoints = null; g.throwBall(g.player, -f.tx, -f.ty, 19.5); thrown = true;
    }
    if (g.events.some((e) => e.type === 'round')) bot.reset();
    g.events.length = 0;
    bot.update(1 / 60); g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
    if (Math.abs(t % 1) < 1 / 60) worst = worst || r.selfTest();
  }
  if (worst) { console.log(`FAIL ${w}x${h} intro + round: ${worst}`); fails++; }
  check(`${w}x${h} intro + round (round ${g.round})`, r);
}
// 4. The guard itself: force a NaN target and make sure the camera keeps its last good state.
{
  const r = cameraRig(1280, 720), g = new Game();
  for (let i = 0; i < 30; i++) r.updateCamera(g, 0.016);
  r.camera.aspect = NaN;
  for (let i = 0; i < 5; i++) r.updateCamera(g, 0.016);
  r.camera.aspect = 1280 / 720;
  check('forced NaN aspect is ignored', r, `  (${warnings.length} warning${warnings.length === 1 ? '' : 's'})`);
  if (warnings.length !== 1) { console.log(`FAIL expected exactly one warning, got ${warnings.length}`); fails++; }
}
console.log(fails ? `FAIL: ${fails}` : 'camera checks ok');
process.exit(fails ? 1 : 0);
