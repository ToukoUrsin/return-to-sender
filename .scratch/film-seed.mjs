// Scratch (#72): film-check with S13's duel seed set in memory.
// node .scratch/film-seed.mjs <seed>          one seed: film-check's own output
// node .scratch/film-seed.mjs try <s1> <s2>…   each in its own process: FAIL lines per seed
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const args = process.argv.slice(2);
if (args[0] === 'try') {
  for (const s of args.slice(1)) {
    const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), s], { encoding: 'utf8', maxBuffer: 1 << 26 });
    const fails = (r.stdout + r.stderr).split('\n').filter((l) => l.startsWith('FAIL') || /Error/.test(l));
    console.log(`${s}: ${fails.length ? fails.join(' | ').slice(0, 400) : 'PASS'}`);
    if (!fails.length) break;
  }
} else {
  const { SHOTS } = await import('../src/film.js');
  SHOTS.find((s) => s.id === 'S13').duelSeed = Number(args[0]);
  await import('../tools/film-check.mjs');
}
