// Frame budget under node (no GPU):  node tools/perf-check.mjs [seconds per moon (default 20)] [--top]
// Builds the real Renderer (whole scene, every mesh) around a stand-in for WebGL, and
// plays bot-vs-bot duels on every moon at desktop and phone sizes. Per frame it measures:
//   cpu    JS time in game + bots + renderer.frame (what a phone's CPU has to do)
//   draws  draw calls three.js would issue: visible renderables that survive
//          frustum culling (one per material)
//   alloc  bytes allocated per frame, by the renderer and by game + bots, from V8's
//          sampling heap profiler (counts short-lived garbage too)
// and fails when a budget is broken. The GPU side is left to the ?perf playtest log.
// #84: every scene is seeded (seeded.mjs: Math.random and the bots' aim clock, reseeded per
// scene), so a run measures the same frames every time; CPU time is read on the real clock.
import path from 'path';
import inspector from 'inspector';
import { fileURLToPath, pathToFileURL } from 'url';

import { seed, useClock, realNow } from './seeded.mjs';

useClock(true);   // the bots' time-sliced aim: ~60 candidates a frame, a phone's share
const self = fileURLToPath(import.meta.url);
const session = new inspector.Session();
session.connect();
const post = (m, p) => new Promise((res, rej) => session.post(m, p, (e, v) => (e ? rej(e) : res(v))));
await post('HeapProfiler.enable');

// Budgets.
// CPU: a mid-range phone runs JS ~4-6x slower than this machine, and the GPU needs the
//   rest of a 16.7 ms frame, so ~2.5 ms here leaves headroom.
// Draws: low-end phones stay smooth up to ~100 draw calls with this kind of material.
// Alloc: short-lived garbage only costs when the young generation fills: at 128 KB a
//   frame a phone's 16 MB young generation fills every ~2 s, and each scavenge of mostly
//   dead objects is well under 1 ms. (The split game/renderer is reported, not budgeted.)
const BUDGET = { cpuAvg: 2.5, cpuP95: 5, drawsMax: 100, allocTotal: 128 * 1024 };

const root = path.join(path.dirname(self), '..');
const imp = (p) => import(pathToFileURL(path.join(root, p)));
const ctx2d = new Proxy({}, {
  get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 40 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
  set: () => true,
});
let touch = false;
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: () => touch } } };
globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };

const THREE = await imp('vendor/three/three.module.js');
const { Renderer } = await imp('src/render.js');
const { Game, FULL_PREVIEW: FULL } = await imp('src/game.js');
const { Bot } = await imp('src/bots.js');
const { LEVELS } = await imp('src/levels.js');
const { Storm, STORM, STORM_LEVEL } = await imp('src/storm.js');
const { makeParticle, BALL_R } = await imp('src/physics.js');

/**
 * #79: tops a storm's halo up until `n` balls are in orbit (the storm's cap): new balls as a
 * throw makes them (Game.throwBall's shape), lifted into the lanes as a lap would lift them.
 * #84: spread round the moon by the golden angle, not at random.
 */
let fillId = 1e7;
function fillHalo(g, n) {
  const b0 = g.bodies[0];
  while (g.ringCount() < n) {
    const a = (fillId * 2.399963229728653) % (Math.PI * 2), r = g.R + 3, v = Math.sqrt(b0.gm / r), i = g.haloCount();
    const x = b0.x + Math.cos(a) * r, y = b0.y + Math.sin(a) * r;
    const ball = {
      id: fillId++, ...makeParticle(x, y, -Math.sin(a) * v, Math.cos(a) * v, g.bodies), r: BALL_R, owner: i % 2 || !g.bots[0] ? g.player : g.bots[0],
      age: 0, cleared: true, swept: 0, prevAng: a, outcome: 'orbit', apo: r, banked: false, ring: false, moonSwept: null, moonAng: null, dropped: false,
    };
    g.balls.push(ball);
    g.liftBall(ball, i % 4, i);
  }
}

/** Stand-in for WebGLRenderer: counts what a real render() would draw. */
class FakeGL {
  constructor() { this.pr = 1; this.info = { render: { calls: 0, triangles: 0 } }; this.domElement = {}; }
  setPixelRatio(p) { this.pr = p; }
  getPixelRatio() { return this.pr; }
  setSize() {}
  render(scene, camera) {
    const t0 = realNow();
    scene.updateMatrixWorld();
    camera.updateMatrixWorld();
    const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let calls = 0;
    const sph = new THREE.Sphere();
    const visit = (o) => {
      if (!o.visible) return;
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite) {
        let inView = true;
        if (o.frustumCulled && !o.isSprite && o.geometry) {
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
          inView = fr.intersectsSphere(sph);
        }
        const empty = o.geometry && o.geometry.drawRange.count === 0;
        if (inView && !empty) calls += Array.isArray(o.material) ? o.material.length : 1;
      }
      for (const c of o.children) visit(c);
    };
    visit(scene);
    this.info.render.calls = calls;
    this.overhead = realNow() - t0;   // not the game's cost: subtracted
  }
}


const SECS = Number(process.argv.slice(2).find((a) => /^[\d.]+$/.test(a)) || 20);
// Per moon: CPU time over the first SECS / 2 s of a duel, allocations over 1.5 x SECS s after
// it. (Allocations over 10 s of one duel swung by +-40 KB/frame from run to run.)
const CPU_FRAMES = Math.round(SECS * 30), ALLOC_FRAMES = Math.round(SECS * 90);
const TOP = process.argv.includes('--top');     // also list the biggest allocators per moon
let bad = 0;
const must = (c, m) => { if (!c) { console.log(`FAIL ${m}`); bad++; } };

for (const [w, h, label] of [[1280, 720, 'desktop'], [390, 844, 'phone']]) {
  window.innerWidth = w; window.innerHeight = h; touch = w < h;
  window.devicePixelRatio = touch ? 3 : 1;
  seed(84);
  const gl = new FakeGL();
  const r = new Renderer({}, { gl });
  must(!touch || gl.pr <= 1.5, `${label}: pixel ratio on a phone is capped (${gl.pr})`);
  // Warm the JIT before measuring anything, as a player would have by the second
  // minute: 3 s of the title, then 6 s of a duel (bots, balls, splats, trails).
  {
    const tg = new Game({ title: true });
    r.setLevel(LEVELS[0], tg);
    for (let i = 0; i < 180; i++) { tg.update(1 / 60); r.frame(tg, 1 / 60, i / 60); }
    const wg = new Game({ level: 0 });
    r.setLevel(LEVELS[0], wg);
    const wb = wg.bots.map((k, i) => new Bot(wg, k, wg.player, i));
    wb.push(new Bot(wg, wg.player, () => wg.bots.find((b) => !b.ko)));
    for (let i = 0; i < 360; i++) {
      for (const b of wb) b.update(1 / 60);
      for (const e of wg.events) { if (e.type === 'round') wb.forEach((b) => b.reset()); if (e.type === 'splat') r.splat(e, wg); }
      wg.events.length = 0;
      wg.update(1 / 60); r.frame(wg, 1 / 60, i / 60);
    }
  }
  // Every moon's duel, then (#79) Snowball Storm with its halo at the storm's cap: 40 balls in
  // orbit, topped up every frame (fillHalo), with the storm's bots and a strong player.
  const SCENES = [
    ...LEVELS.map((L, li) => ({ L, make: () => new Game({ level: li, up: L.up ? L.up(touch) : Math.PI / 2 }) })),
    { L: { ...STORM_LEVEL, name: `Storm, halo ${STORM.ringMax}` }, make: () => new Storm(), halo: STORM.ringMax },
  ];
  for (const [si, { L, make, halo }] of SCENES.entries()) {
    seed(0x840 + si);
    fillId = 1e7;
    const duel = () => {
      const g = make();
      r.setLevel(g.level, g);
      const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
      bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
      if (halo) {
        fillHalo(g, halo);
        must(g.haloCount() === halo, `${label} ${L.name}: the halo is built full before measuring (${g.haloCount()} of ${halo})`);
      }
      return { g, bots };
    };
    let d = duel(), t = 0, haloMin = Infinity;
    /** One frame of the duel; returns its CPU time (ms). */
    const step = () => {
      const { g, bots } = d;
      const c0 = realNow();
      if (halo) { fillHalo(g, halo); haloMin = Math.min(haloMin, g.haloCount()); }
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) {
        // A storm's bots join and leave between waves (run.js does this in the game).
        if (e.type === 'join') bots.unshift(new Bot(g, e.kid, g.player, g.bots.indexOf(e.kid)));
        if (e.type === 'leave') bots.splice(bots.findIndex((b) => b.kid === e.kid), 1);
        if (e.type === 'round') bots.forEach((b) => b.reset());
        if (e.type === 'splat') r.splat(e, g);
        if (e.type === 'puff') r.puff(e.x, e.y, e.collide ? 22 : 8, e.collide ? 4 : 1.5);
        if (e.type === 'hit') { r.puff(e.x, e.y, 34, 5); r.flash(e.kid); }
      }
      g.events.length = 0;
      g.update(1 / 60);
      r.frame(g, 1 / 60, t);
      t += 1 / 60;
      return realNow() - c0 - gl.overhead;
    };
    const live = () => d.g.state !== 'done';
    // 2 s of warm-up (first meshes, JIT), then CPU time without the profiler (it slows code
    // down) for CPU_FRAMES, then allocations with it for ALLOC_FRAMES. Garbage comes in bursts
    // (a duel's first throws, a round's end), so allocations are averaged over many frames,
    // in as many duels on this moon as that takes; a new duel's setup and warm-up are not
    // sampled.
    const cpu = [], draws = [];
    for (let i = 0; i < 120 && live(); i++) step();
    while (cpu.length < CPU_FRAMES && live()) { cpu.push(step()); draws.push(gl.info.render.calls); }
    let frames = 0, aR = 0, aG = 0;
    const top = new Map();     // --top: the biggest allocators, by function
    while (frames < ALLOC_FRAMES) {
      if (!live()) { d = duel(); for (let i = 0; i < 120 && live(); i++) step(); continue; }
      await post('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      while (frames < ALLOC_FRAMES && live()) { step(); draws.push(gl.info.render.calls); frames++; }
      const { profile } = await post('HeapProfiler.stopSampling');
      // Allocation by call stack: under Renderer.frame = renderer, the rest = game + bots
      // (the stand-in GL's own work is not counted).
      const walk = (n, inRender, inFake) => {
        const fr = n.callFrame, file = path.basename(fr.url);
        const fake = inFake || (fr.functionName === 'render' && fr.url.endsWith('perf-check.mjs'));
        const rend = inRender || (fr.functionName === 'frame' && file === 'render.js');
        if (!fake && n.selfSize) {
          if (rend) aR += n.selfSize; else if (fr.url) aG += n.selfSize;
          const key = `${fr.functionName || '(anon)'} ${file}:${fr.lineNumber + 1}`;
          top.set(key, (top.get(key) || 0) + n.selfSize);
        }
        for (const c of n.children) walk(c, rend, fake);
      };
      walk(profile.head, false, false);
    }
    if (TOP) {
      for (const [k, v] of [...top].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log(`    ${(v / frames / 1024).toFixed(1).padStart(6)} KB/frame  ${k}`);
    }
    aR /= frames; aG /= frames;
    cpu.sort((a, b) => a - b);
    const avg = cpu.reduce((a, b) => a + b, 0) / cpu.length, p95 = cpu[Math.floor(cpu.length * 0.95)];
    const dMax = Math.max(...draws), dAvg = draws.reduce((a, b) => a + b, 0) / draws.length;
    console.log(`${label.padEnd(7)} ${L.name.padEnd(18)} cpu avg ${avg.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms · draws avg ${dAvg.toFixed(0)}, max ${dMax} · ` +
      `alloc/frame game ${(aG / 1024).toFixed(1)} KB, render ${(aR / 1024).toFixed(1)} KB${halo ? ` · halo never under ${haloMin} balls` : ''}`);
    if (halo) must(haloMin >= halo - 6, `${label} ${L.name}: the halo stayed near its cap (at least ${haloMin} of ${halo} balls)`);
    must(avg <= BUDGET.cpuAvg, `${label} ${L.name}: cpu avg ${avg.toFixed(2)} > ${BUDGET.cpuAvg} ms`);
    must(p95 <= BUDGET.cpuP95, `${label} ${L.name}: cpu p95 ${p95.toFixed(2)} > ${BUDGET.cpuP95} ms`);
    must(dMax <= BUDGET.drawsMax, `${label} ${L.name}: ${dMax} draw calls > ${BUDGET.drawsMax}`);
    must(aR + aG <= BUDGET.allocTotal, `${label} ${L.name}: ${((aR + aG) / 1024).toFixed(1)} KB/frame allocated in total > ${BUDGET.allocTotal / 1024}`);
  }
}
// The ?perf meter: reports every 5 s, and flags a slow device after one slow window.
{
  const { PerfMeter, perfLine } = await imp('src/perf.js');
  const m = new PerfMeter();
  let rep = null, reps = [];
  for (let i = 0; i < 60 * 11; i++) { rep = m.sample(i < 330 ? 16.7 : 25, 1.2, 50, 90000); if (rep) reps.push(rep); }
  must(reps.length === 2 && Math.abs(reps[0].fps - 60) < 0.5 && !reps[0].slow, `?perf: a report every 5 s (${reps.length}, ${reps[0]?.fps.toFixed(1)} fps)`);
  must(reps[1]?.slow && m.struggling, '?perf: 40 fps for a window counts as struggling');
  must(/frame 16\.7 ms \(60 fps\).*draw calls 50/.test(perfLine(reps[0])), `?perf line reads well: ${perfLine(reps[0])}`);
  const q = new Renderer({}, { gl: new FakeGL() });
  q.setQuality(0);
  must(q.renderer.getPixelRatio() === 1 && q.quality === 0, 'quality step-down sets the pixel ratio to 1');
  console.log(`     ${perfLine(reps[0], { pr: 1.5 })}`);
}
// Instanced marks patch shared materials' shaders: after several moons, the real r187
// shader sources must get the fade code exactly once (twice would not compile).
{
  const q = new Renderer({}, { gl: new FakeGL() });
  for (const li of [0, 1, 3]) q.setLevel(LEVELS[li], new Game({ level: li }));
  for (const [name, m, kind] of [['footprints', q.printMat, 'basic'], ['splats', q.decalMat, 'standard'], ['lumps', q.lumpMat, 'standard']]) {
    const sh = { vertexShader: THREE.ShaderLib[kind].vertexShader, fragmentShader: THREE.ShaderLib[kind].fragmentShader, uniforms: {} };
    m.onBeforeCompile(sh, {});
    const n = (src, re) => (src.match(re) || []).length;
    must(n(sh.vertexShader, /attribute float fade;/g) === 1 && n(sh.vertexShader, /vFade = fade;/g) === 1 && n(sh.fragmentShader, /diffuseColor\.a \*= vFade;/g) === 1,
      `${name}: fade shader code injected exactly once after three moons`);
  }
}
// The aiming marks (#42), on every moon at both sizes: a throw the preview says hits an
// opponent rings that kid on screen (round its middle, at least 64 px across); one coming
// back at you puts the warning sign by your kid, on screen; letting go clears both.
{
  const { throwFor } = await imp('src/throwcurve.js');
  const must = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
  for (const [w, h, label] of [[1280, 720, 'desktop'], [390, 844, 'phone']]) {
    window.innerWidth = w; window.innerHeight = h; touch = w < h;
    const r = new Renderer({}, { gl: new FakeGL() });
    for (const [li, L] of LEVELS.entries()) {
      const g = new Game({ level: li, up: L.up ? L.up(w < h) : Math.PI / 2 });
      r.setLevel(L, g);
      g.state = 'play';
      const k = g.player, f = g.frame(k);
      const find = (want) => {
        for (let a = -10; a <= 70; a += 2) for (const side of [-1, 1]) for (let u = 0.05; u <= 1; u += 0.025) {
          const q = a * Math.PI / 180;
          const th = throwFor(g, k, f.tx * side * Math.cos(q) + f.ux * Math.sin(q), f.ty * side * Math.cos(q) + f.uy * Math.sin(q), u);
          const pv = g.preview(k, th.dx, th.dy, th.speed);
          if (pv.hit && want(pv.hit)) return { pv, th };
        }
        return null;
      };
      const show = (pv, th) => {
        r.setPreview(pv.points, pv.outcome, { dir: { x: th.dx, y: th.dy }, power: 0.5 });
        r.setAimTarget(pv.hit);
        r.aimPoints = pv.points;
        for (let i = 0; i < 90; i++) r.frame(g, 1 / 60, i / 60);   // let the camera settle on the aim
      };
      const onScreen = (s, m = 0) => s.x > m && s.x < r.w - m && s.y > m && s.y < r.h - m;
      const hit = find((x) => !x.self);
      if (hit) {
        show(hit.pv, hit.th);
        const ring = r.targetRing, c = r.toScreen(ring.position.x, ring.position.y);
        const kid = hit.pv.hit.kid, mid = r.toScreen(...Object.values(g.kidPoint(kid, 1.6)));
        const edge = r.toScreen(ring.position.x + ring.scale.x, ring.position.y);
        const px = 2 * Math.hypot(edge.x - c.x, edge.y - c.y);
        must(ring.visible && !r.warnMark.visible && Math.hypot(c.x - mid.x, c.y - mid.y) < px / 2 && px >= 63 && onScreen(c),
          `${label} ${L.name}: the ring sits on ${kid.name} (${ring.visible ? `${px.toFixed(0)} px, ${Math.hypot(c.x - mid.x, c.y - mid.y).toFixed(0)} px off centre` : 'hidden'})`);
      } else must(false, `${label} ${L.name}: no throw from the spawn rings an opponent`);
      // Your own head: everyone else out of the way.
      for (const b of g.bots) b.ghost = true;
      const back = find((x) => x.self);
      if (back) {
        show(back.pv, back.th);
        const s = r.toScreen(r.warnMark.position.x, r.warnMark.position.y), me = r.toScreen(...Object.values(g.headPos(k)));
        must(r.warnMark.visible && !r.targetRing.visible && onScreen(s, 8) && Math.hypot(s.x - me.x, s.y - me.y) < 120,
          `${label} ${L.name}: a throw coming back at you shows the warning by your kid (${r.warnMark.visible ? `${Math.hypot(s.x - me.x, s.y - me.y).toFixed(0)} px from your head` : 'hidden'})`);
      } else if (FULL.has(L.id)) must(false, `${label} ${L.name}: no throw comes back at you inside the preview`);
      r.hidePreview();
      r.frame(g, 1 / 60, 2);
      must(!r.targetRing.visible && !r.warnMark.visible, `${label} ${L.name}: letting go clears the marks`);
    }
  }
}
console.log(`budget: cpu avg <=${BUDGET.cpuAvg} ms, p95 <= ${BUDGET.cpuP95} ms, draws <= ${BUDGET.drawsMax}, alloc/frame <= ${BUDGET.allocTotal / 1024} KB`);
console.log(bad ? `FAIL: ${bad}` : 'perf checks ok');
process.exit(bad ? 1 : 0);
