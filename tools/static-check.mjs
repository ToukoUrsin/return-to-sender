// Browser-free checks for the browser modules:  node tools/static-check.mjs
// 1. every named import exists as an export in the target module
// 2. every THREE.X used in src/ exists in the vendored three.js
// 3. builds the kid, prop and planet models under node (with a tiny canvas stub)
// 4. builds every moon's body, sky and props through the Renderer
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
let bad = 0;
const files = fs.readdirSync(src).filter((f) => f.endsWith('.js'));

for (const f of files) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  for (const m of text.matchAll(/import\s*\{([^}]+)\}\s*from\s*'(\.[^']+)'/g)) {
    const target = path.join(src, m[2]);
    if (!fs.existsSync(target)) { console.log(`${f}: missing file ${m[2]}`); bad++; continue; }
    const t = fs.readFileSync(target, 'utf8');
    for (const name of m[1].split(',').map((s) => s.trim()).filter(Boolean)) {
      if (!new RegExp(`export\\s+(const|function|class|let)\\s+${name}\\b`).test(t)) {
        console.log(`${f}: imports missing '${name}' from ${m[2]}`); bad++;
      }
    }
  }
}

const THREE = await import(pathToFileURL(path.join(root, 'vendor/three/three.module.js')));
for (const f of files) {
  const text = fs.readFileSync(path.join(src, f), 'utf8');
  for (const n of new Set([...text.matchAll(/THREE\.(\w+)/g)].map((m) => m[1]))) {
    if (!(n in THREE)) { console.log(`${f}: THREE.${n} does not exist`); bad++; }
  }
}

// Minimal DOM stub: enough for CanvasTexture sources.
const ctx2d = new Proxy({}, {
  get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient') ? () => ({ addColorStop() {} })
    : k === 'measureText' ? (t) => ({ width: 40 * String(t).length }) : () => {},
  set: () => true,
});
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };
const models = await import(pathToFileURL(path.join(src, 'models.js')));
const count = (o) => { let n = 0; o.traverse((c) => { if (c.isMesh) n++; }); return n; };
for (const [name, build] of [
  ['kid', () => models.buildKid(models.KID_STYLES.player)], ['snowman', models.buildSnowman],
  ['pine', models.buildPine], ['flag', models.buildFlag], ['igloo', models.buildIgloo], ['cannon', models.buildCannon], ['planet', models.buildPlanet],
  ['sled', models.buildSled], ['fence', models.buildFence], ['lantern', models.buildLantern],
  ['title', () => models.buildTitle(10)],
]) {
  try {
    const o = build();
    const box = new THREE.Box3().setFromObject(o);
    console.log(`  ${name.padEnd(8)} meshes=${String(count(o)).padStart(2)} height=${(box.max.y - box.min.y).toFixed(2)}`);
  } catch (e) { console.log(`${name}: ${e.message}`); bad++; }
}
// 4. every moon's body, sky and props, through the real Renderer (a no-op GL stand-in).
{
  globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  globalThis.document.body = { classList: { contains: () => false } };
  const gl = { setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {}, info: { render: {} }, domElement: {} };
  const { Renderer, KID_DEPTH } = await import(pathToFileURL(path.join(src, 'render.js')));
  const { LEVELS } = await import(pathToFileURL(path.join(src, 'levels.js')));
  const { Game } = await import(pathToFileURL(path.join(src, 'game.js')));
  const r = new Renderer({}, { gl });
  for (let li = 0; li < LEVELS.length; li++) {
    const L = LEVELS[li];
    try {
      const g = new Game({ level: li });
      r.setLevel(L, g);
      r.frame(g, 1 / 60, 0);
      const props = r.bodyGroups.reduce((n, b) => n + b.children.length, 0);
      const sky = r.scene.background?.isTexture ? 'gradient' : `#${r.scene.background.getHexString()}`;
      const extras = r.skyExtras.map((o) => `${o.geometry.index.count / 3} tris`).join(', ');
      const want = (L.look?.aurora ? 1 : 0) + (L.look?.track ? 1 : 0) + (L.look?.moons ? 1 : 0);
      if (r.skyExtras.length !== want) { console.log(`${L.name}: ${r.skyExtras.length} sky extras, want ${want}`); bad++; }
      // #64: every snowman's body's front (as placed, before the merge) behind a kid walking past.
      const men = r.propSpots.filter((p) => p.kind === 'snowman');
      if (!men.length) { console.log(`${L.name}: no snowman found among its props (every moon has one)`); bad++; }
      for (const p of men) if (!(p.front <= -KID_DEPTH + 1e-6)) { console.log(`${L.name}: a snowman's front at z ${p.front.toFixed(2)}, in front of -${KID_DEPTH} (a kid walking past clips into it)`); bad++; }
      if (men.length) console.log(`  ${L.name.padEnd(18)} snowmen's fronts at z ${men.map((p) => p.front.toFixed(2)).join(', ')} (behind a kid: <= -${KID_DEPTH})`);
      console.log(`  ${L.name.padEnd(18)} bodies=${r.bodyGroups.length} body children=${props} sky=${sky}${extras ? ` extras: ${extras}` : ''}`);
    } catch (e) { console.log(`${L.name}: ${e.stack}`); bad++; }
  }
}
// 5. Kids as drawn, through duels with bots (Double Moon, the Mountain, Spinner): a turning
//    kid is never narrower than FLIP_MIN (no paper-thin needle), squash and stretch stay in
//    SQUASH, Pip's nervous hops stay short and low, and a kid in the air has a contact
//    shadow on the snow under it.
{
  const { Renderer, FLIP_MIN, SQUASH } = await import(pathToFileURL(path.join(src, 'render.js')));
  const { LEVELS } = await import(pathToFileURL(path.join(src, 'levels.js')));
  const { Game } = await import(pathToFileURL(path.join(src, 'game.js')));
  const { Bot } = await import(pathToFileURL(path.join(src, 'bots.js')));
  const gl = { setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {}, info: { render: {} }, domElement: {} };
  // Deterministic: a seeded Math.random and a counting clock for the bots' aim budget.
  let s = 44, clock = 0;
  const rnd = Math.random, perf = globalThis.performance;
  Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  Object.defineProperty(globalThis, 'performance', { value: { now: () => (clock += 0.02) }, configurable: true, writable: true });
  for (const id of ['double', 'mountain', 'spinner']) {
    const li = LEVELS.findIndex((L) => L.id === id);
    if (li < 0) { console.log(`no level ${id}`); bad++; continue; }
    const L = LEVELS[li];
    const r = new Renderer({}, { gl });
    const g = new Game({ level: li });
    r.setLevel(L, g);
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko)));
    let minFlip = Infinity, sx = [Infinity, -Infinity], sy = [Infinity, -Infinity], hops = 0, hopPeak = 0, jumpPeak = 0, airNoShadow = 0, air = 0;
    const flying = new Map();     // kid -> { hop, peak }
    for (let f = 0; f < 60 * 40 && g.state !== 'done'; f++) {
      for (const b of bots) b.update(1 / 60);
      for (const e of g.events) {
        if (e.type === 'round') bots.forEach((b) => b.reset());
        if (e.type === 'jump') flying.set(e.kid, { hop: e.hop, peak: 0 });
      }
      g.events.length = 0;
      g.update(1 / 60);
      r.frame(g, 1 / 60, f / 60);
      for (const k of g.kids) {
        const m = r.kidMeshes.get(k.id), u = m.userData;
        minFlip = Math.min(minFlip, Math.abs(u.mirror.scale.x));
        sx = [Math.min(sx[0], u.pose.scale.x), Math.max(sx[1], u.pose.scale.x)];
        sy = [Math.min(sy[0], u.pose.scale.y), Math.max(sy[1], u.pose.scale.y)];
        // Hop and jump heights (falling off the summit, it fades out on purpose).
        if (k.alt > 0.1 && k.alt < 2.5 && !k.ko) { air++; if (!u.shadow?.visible || !(u.shadow.material.opacity > 0.05)) airNoShadow++; }
        const fl = flying.get(k);
        if (fl) {
          fl.peak = Math.max(fl.peak, k.alt);
          if (k.alt <= 0 && fl.peak > 0) {
            if (fl.hop) { hops++; hopPeak = Math.max(hopPeak, fl.peak); } else jumpPeak = Math.max(jumpPeak, fl.peak);
            flying.delete(k);
          }
        }
      }
    }
    const eps = 1e-6;
    const problems = [];
    if (minFlip < FLIP_MIN - eps) problems.push(`a kid drawn ${minFlip.toFixed(2)} wide mid-turn (min ${FLIP_MIN})`);
    if (sx[0] < SQUASH.sx[0] - eps || sx[1] > SQUASH.sx[1] + eps || sy[0] < SQUASH.sy[0] - eps || sy[1] > SQUASH.sy[1] + eps) problems.push(`squash x ${sx.map((v) => v.toFixed(2)).join('..')} y ${sy.map((v) => v.toFixed(2)).join('..')} outside the limits`);
    if (hopPeak > 0.75) problems.push(`a nervous hop rose ${hopPeak.toFixed(2)} units (most 0.75)`);
    if (id !== 'mountain' && air < 20) problems.push(`only ${air} airborne kid-frames (shadows unchecked)`);
    if (airNoShadow) problems.push(`${airNoShadow} of ${air} airborne kid-frames had no contact shadow`);
    if (problems.length) { console.log(`FAIL ${L.name}: ${problems.join('; ')}`); bad += problems.length; }
    console.log(`  ${L.name.padEnd(18)} turn min ${minFlip.toFixed(2)}, squash x ${sx.map((v) => v.toFixed(2)).join('..')} y ${sy.map((v) => v.toFixed(2)).join('..')}, ${hops} hops up to ${hopPeak.toFixed(2)} (jumps ${jumpPeak.toFixed(2)}), shadows ${air - airNoShadow}/${air}`);
  }
  Math.random = rnd;
  Object.defineProperty(globalThis, 'performance', { value: perf, configurable: true, writable: true });
}
console.log(bad ? `FAIL: ${bad} problems` : 'static checks ok');
process.exit(bad ? 1 : 0);
