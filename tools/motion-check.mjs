// Reduced motion under node:  node tools/motion-check.mjs
// The setting follows the system until the player picks, and the pick is remembered;
// the renderer drops kick and shake and softens the flash; CSS has calm versions of
// every slam; gameplay timings don't depend on it.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MotionSetting, MOTION, MOTION_KEY } from '../src/motion.js';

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
