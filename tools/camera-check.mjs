// Camera regression test under node (no WebGL):  node tools/camera-check.mjs
// Drives Renderer.updateCamera through the cases that once produced a NaN camera
// (a 0x0 viewport at boot, a negative first dt), the title, the opening, and duels on
// every moon in landscape and portrait. Runs the same selfTest() as ?selftest, and checks
// every kid stays on screen, clear of the score and the touch buttons. Also: the title arc
// sits fully on screen (12 px margin) and hides the moment the title ends; after a missed
// opening throw the whole moon and the dummy bot are in frame; on a phone every ball in
// flight is on screen or has an edge marker pointing at it; Spinner's camera holds still.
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
const { buildPlanet, buildKid, KID_STYLES } = await imp('src/models.js');
const { KID } = await imp('src/game.js');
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
    shake: 0, motion: MOTION.full, scene: new THREE.Scene(), padTop: 0.07, padBottom: 0.04, R: 10, renderer: { setSize() {}, getPixelRatio: () => 1, info: { render: { calls: 1 } } },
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
    const top = r.kidTop();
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
// 4b. A missed opening throw (too hard, then too soft): from 1 s after the miss until
//     the next throw, the whole moon and the dummy bot stay in frame.
for (const [w, h] of [[1280, 720], [390, 844]]) {
  for (const [how, speed] of [['too hard', 30], ['too soft', 6]]) {
    const g = new Game({ intro: true }), r = cameraRig(w, h, g);
    for (let i = 0; i < 60; i++) { g.update(1 / 60); r.updateCamera(g, 1 / 60); }
    const f = g.frame(g.player);
    g.throwBall(g.player, -f.tx * 0.95 + f.ux * 0.3, -f.ty * 0.95 + f.uy * 0.3, speed);
    let t = 0, missT = null, bad = null;
    while (t < 12 && (missT === null || t < missT + 6)) {
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); t += 1 / 60;
      if (missT === null && g.intro.misses > 0) missT = t;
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
    check(`opening miss ${how} ${w}x${h}`, r, `  dist ${r.dist.toFixed(0)}, kids x${r.kidScale().toFixed(2)}`);
  }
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
  const want = g.kids.filter((k) => k.persona && !k.isPlayer).length;
  if (tags.length !== want) return `${tags.length} name tags for ${want} bots`;
  const band = r.tagBand(), chev = r.chevronRect(g);
  const hudTop = r.padTop * r.h, hudBottom = r.h - r.padBottom * r.h;
  for (const t of tags) {
    const at = `${t.name}'s tag at (${t.x.toFixed(0)}, ${t.y.toFixed(0)}), state ${g.state}, dist ${r.dist.toFixed(0)}`;
    const l = t.x - t.w / 2, rt = t.x + t.w / 2, top = t.y - t.h / 2, bot = t.y + t.h / 2;
    if (l < 0 || rt > r.w || top < 0 || bot > r.h) return `${at} is off screen`;
    if (top < hudTop || bot > hudBottom) return `${at} overlaps the HUD (band ${hudTop.toFixed(0)}..${hudBottom.toFixed(0)})`;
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
    const L = LEVELS[li];
    const portrait = w / h < 0.85;
    const g = new Game({ level: li, up: L.up ? L.up(portrait) : Math.PI / 2 });
    const r = cameraRig(w, h, g);
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
    let t = 0, worst = null, offscreen = null, maxDist = 0, lastMiss = null, unshown = null, marked = 0, tagBad = null;
    const tagStats = { n: 0, away: 0 };
    // Spinner: from 2.5 s (settled) the camera holds its position and roll.
    const still = L.spin ? { p: null, roll: 0, dp: 0, dr: 0, from: 2.5, to: 22.5 } : null;
    const pw = planetWatch();
    while (t < 40 && g.state !== 'done') {
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) if (e.type === 'round') bots.forEach((b) => b.reset());
      g.events.length = 0;
      g.update(1 / 60); r.updateCamera(g, 1 / 60); pw.step(r, g); t += 1 / 60;
      if (still && t >= still.from && t <= still.to) {
        const p = r.camera.position;
        if (!still.p) { still.p = p.clone(); still.roll = r.roll; }
        still.dp = Math.max(still.dp, p.distanceTo(still.p));
        still.dr = Math.max(still.dr, Math.abs(Math.atan2(Math.sin(r.roll - still.roll), Math.cos(r.roll - still.roll))) * 180 / Math.PI);
        still.n = (still.n || 0) + 1;
      }
      if (w < h && t > 1.5) {
        unshown = unshown || ballsShown(r, g);
        marked += r.edgeMarkers(g).length ? 1 : 0;
      }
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
      if (Math.abs(t % 0.25) < 1 / 60 && t > 1.5 && ['card', 'roundStart', 'play'].includes(g.state) && r.wideness() > 0.5) {
        tagBad = tagBad || tagsOk(r, g, tagStats);
      }
    }
    if (worst) { console.log(`FAIL ${L.name} ${w}x${h}: ${worst}`); fails++; }
    if (tagBad) { console.log(`FAIL ${L.name} ${w}x${h}: ${tagBad}`); fails++; }
    if (tagStats.n < 20) { console.log(`FAIL ${L.name} ${w}x${h}: name tags checked only ${tagStats.n} times (no wide shots?)`); fails++; }
    if (r.kidScale(maxDist) < 1.45) { console.log(`FAIL ${L.name} ${w}x${h}: kids only x${r.kidScale(maxDist).toFixed(2)} in the widest shot (need >= 1.45)`); fails++; }
    if (offscreen) { console.log(`FAIL ${L.name} ${w}x${h}: kid out of view: ${offscreen}`); fails++; }
    if (pw.bad) { console.log(`FAIL ${L.name} ${w}x${h}: ${pw.bad}`); fails++; }
    if (unshown) { console.log(`FAIL ${L.name} ${w}x${h}: ${unshown}`); fails++; }
    let extra = '';
    if (still) {
      const span = (still.n || 0) / 60;
      if (span < 19.9 || still.dp >= 0.5 || still.dr >= 1) { console.log(`FAIL ${L.name} ${w}x${h}: camera moved ${still.dp.toFixed(2)} units / rolled ${still.dr.toFixed(2)} deg over ${span.toFixed(1)} s (need < 0.5 / < 1 over 20 s)`); fails++; }
      extra = `, still: ${still.dp.toFixed(2)} units / ${still.dr.toFixed(2)} deg over ${span.toFixed(0)} s`;
    }
    if (w < h) extra += `, edge markers on ${(marked / 60).toFixed(1)} s`;
    extra += `, tags ${tagStats.n} ok (${Math.round((100 * tagStats.away) / Math.max(1, tagStats.n))}% away from the moon)`;
    check(`${L.name} ${w}x${h}`, r, `  max dist ${maxDist.toFixed(0)}, kids x${r.kidScale(maxDist).toFixed(2)} (${(r.kidTop(3.35, maxDist) * r.pxPerUnit(maxDist)).toFixed(0)} px), planet faded ${pw.seconds.toFixed(1)} s${extra}`);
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
