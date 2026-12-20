// Scratch (#72): the first S13 duel seed in 0..0x95f whose first knock-out is the player's
// throw taking Mabel from behind (AROUND THE WORLD) in round 1 after 0.88-1.2 laps.
// node .scratch/s13seed.mjs [from]
const { SHOTS, FPS } = await import('../src/film.js');
const sh = SHOTS.find((s) => s.id === 'S13');
const from = Number(process.argv[2] || 0);
let want = Number(process.argv[3] || 1);
const to = Number(process.argv[4] || 0x95f);
for (let s = from; s <= to; s++) {
  sh.duelSeed = s;
  const g = sh.duel();
  let found = null, stop = false;
  for (let n = 1; !stop && n < FPS * 120; n++) {
    g.update(1 / FPS);
    for (const e of g.events) {
      if (e.type === 'hit') {
        stop = true;
        if (sh.isHit(e) && g.round === 1 && e.laps >= 0.88 && e.laps <= 1.2 && e.ball.outcome === 'orbit' && e.kid.koDir === e.kid.facing) found = { n, laps: e.laps };
        break;
      }
      if (e.type === 'roundEnd') stop = true;
    }
    g.events.length = 0;
  }
  if (found) { console.log(`seed 0x${s.toString(16)}: hit on frame ${found.n}, ${found.laps.toFixed(2)} laps`); if (--want <= 0) break; }
}
