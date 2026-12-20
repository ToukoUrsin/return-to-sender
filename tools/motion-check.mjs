// Reduced motion under node:  node tools/motion-check.mjs
// The setting follows the system until the player picks, and the pick is remembered;
// the renderer drops kick and shake and softens the flash; CSS has calm versions of
// every slam; gameplay timings don't depend on it.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MotionSetting, MOTION, MOTION_KEY, FLASH_TINT, flashLook } from '../src/motion.js';
import * as THREE from '../vendor/three/three.module.js';
import { buildKid, KID_STYLES } from '../src/models.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

const mem = new Map();
const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
let system = false;
const m = new MotionSetting(storage, () => system);
ok(m.reduced === false, 'follows the system: full motion');
system = true;
ok(m.reduced === true, 'follows the system: reduced when the system asks');
m.toggle();
ok(m.reduced === false && mem.get(MOTION_KEY) === 'full', 'the toggle overrides the system and is remembered');
ok(new MotionSetting(storage, () => true).reduced === false, 'a new session keeps the pick');
m.toggle();
ok(new MotionSetting(storage, () => false).reduced === true, 'and the other way round');
ok(new MotionSetting(null, () => true).reduced === true, 'no storage: still follows the system');

const R = MOTION.reduced, F = MOTION.full;
ok(R.kick === 0 && R.shake === 0 && R.bob === 0, 'reduced: no kick, no shake, no bobbing marker');
ok(R.flashPeak < F.flashPeak / 2 && R.flashTime > F.flashTime * 2, 'reduced: the hit flash is a soft, slow fade');
ok(R.camRate < F.camRate && R.rollRate < F.rollRate, 'reduced: slower camera moves and roll');

// #64: the hit flash keeps the kid readable: a tint on the clothes, under half bright on
// every channel at its peak (so a parka keeps its colour, not washed white), an outline
// (rim) lit well up, and the skin never tinted (the face: eyes and cheeks on skin).
{
  const tint = new THREE.Color(FLASH_TINT), peak = flashLook(1, F), soft = flashLook(1, R);
  const top = Math.max(tint.r, tint.g, tint.b) * peak.tint;
  ok(top <= 0.5 && peak.tint > 0.2, `flash: the clothes' tint peaks at ${top.toFixed(2)} (want 0.2..0.5, was white 1.4)`);
  ok(peak.rim >= 1, `flash: the outline (rim) lights up by ${peak.rim.toFixed(2)} at the peak (want >= 1)`);
  ok(soft.tint < peak.tint / 2 && soft.rim < peak.rim / 2, 'flash: reduced motion, a softer tint and outline');
  ok(flashLook(0, F).tint === 0 && flashLook(0, F).rim === 0, 'flash: gone at 0');
  const kid = buildKid(KID_STYLES.player), u = kid.userData;
  ok(u.head.material === u.skin && !u.mats.includes(u.skin) && u.rimMats.includes(u.skin), 'flash: the head is outlined, never tinted');
  ok(u.mats.length >= 3 && u.rimMats.every((m) => m.userData.rimBase > 0), `flash: ${u.mats.length} clothes materials tinted, ${u.rimMats.length} outlined`);
  // The rim strength lands on the material three compiles (mergeInto's clones too).
  const fake = () => ({ uniforms: {}, fragmentShader: '#include <common>\n#include <emissivemap_fragment>' });
  const clone = u.mats[0], sh = fake();
  clone.userData.rimNow = 2;
  clone.onBeforeCompile.call(clone, sh);
  ok(clone.userData.shader === sh && sh.uniforms.rimStrength.value === 2, 'flash: a merged material keeps its own rim uniform');
}

const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
for (const el of ['#stamp.show', '#namecard.show', '#bubble.show']) {
  ok(css.includes(`body.reduced-motion ${el} {`), `CSS: calm version of ${el}`);
}
ok(/prefers-reduced-motion: reduce/.test(css), 'CSS: the splash follows the system before any script runs');

// Gameplay never reads the motion setting.
for (const f of ['game.js', 'bots.js', 'physics.js', 'run.js']) {
  ok(!/motion/i.test(fs.readFileSync(path.join(root, 'src', f), 'utf8').replace(/\/\/.*$/gm, '')), `${f} doesn't depend on motion settings`);
}

console.log(bad ? `FAIL: ${bad}` : 'motion checks ok');
process.exit(bad ? 1 : 0);
