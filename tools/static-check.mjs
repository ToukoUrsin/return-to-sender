// Browser-free checks for the browser modules:  node tools/static-check.mjs
// 1. every named import exists as an export in the target module
// 2. every THREE.X used in src/ exists in the vendored three.js
// 3. builds the kid, prop and planet models under node (with a tiny canvas stub)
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
  ['pine', models.buildPine], ['flag', models.buildFlag], ['igloo', models.buildIgloo], ['planet', models.buildPlanet],
  ['title', () => models.buildTitle(10)],
]) {
  try {
    const o = build();
    const box = new THREE.Box3().setFromObject(o);
    console.log(`  ${name.padEnd(8)} meshes=${String(count(o)).padStart(2)} height=${(box.max.y - box.min.y).toFixed(2)}`);
  } catch (e) { console.log(`${name}: ${e.message}`); bad++; }
}
console.log(bad ? `FAIL: ${bad} problems` : 'static checks ok');
process.exit(bad ? 1 : 0);
