// Snowball Storm (#79), headless:  node tools/storm-check.mjs [storms per player (default 30)] [--seed n]
// 1. The mode: waves of Mabel, Dex, Pip and round again (new hats from the second go), three
//    mittens, the halo never cleared between waves or lives and capped at STORM.ringMax (40),
//    every bot down worth the combo, Around the World raising it, a lost mitten resetting it;
//    #102: the storm's first own return free, the end card's halo the biggest the HUD showed
//    (and no growth after the end), a 0 never a new best.
// 2. Seeded storms with a novice (tools/novice.mjs: the first playtest's player) and with the
//    strong player (bot-check's: a bot at a fixed effort of 0.6) as you:
//    - a novice survives SURVIVE s or more (median): the storm is a long loop, not a duel;
//    - a novice knocks out the first bot in FIRST_KO of storms or more (a newcomer can beat it);
//    - a strong player scores more than a novice (median), and its halo grows past a duel's cap.
// 3. The music builds as the halo grows: each stage of STORM_TUNES no slower and no sparser.
// 4. The best is saved locally and read back (the title shows it: ui-check).
// 5. Pebble at night stays readable: parkas, the new hats, the ball and the preview against
//    its sky and snow (the bars of levels-check).
import { seed, useClock } from './seeded.mjs';
import { Novice } from './novice.mjs';
import { Storm, STORM, STORM_LEVEL, HATS, waveSize, readStormBest, saveStormBest } from '../src/storm.js';
import { Bot } from '../src/bots.js';
import { Run } from '../src/run.js';
import { MAX_RING } from '../src/game.js';
import { CREW } from '../src/crew.js';
import { LEVELS, READ, contrast, groundColor, skyColors, skyStops } from '../src/levels.js';
import { STORM_TUNES, STORM_AT, stormTune, tuneFor, stepNotes, LOOP_STEPS } from '../src/music.js';

const args = process.argv.slice(2);
const seedI = args.indexOf('--seed');
const SEED = seedI >= 0 ? Number(args.splice(seedI, 2)[1]) : 1;
const N = Number(args.find((a) => /^\d+$/.test(a)) || 30);

export const SURVIVE = 60;      // s: a novice's median storm at least this long
export const FIRST_KO = 0.5;    // share of a novice's storms in which the first bot goes down
const STRONG = 0.6;             // bot-check's strong player
const DT = 1 / 60;
const UPA = Math.PI / 2;
const MAX_T = 900;              // s: a storm stops here (counted as survived)

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const pct = (x) => `${Math.round(x * 100)}%`;

// ------------------------------------------------------------------ 1. the mode's rules
{
  seed(SEED);
  const g = new Storm();
  ok(g.state === 'roundStart' && g.wave === 1 && g.bots.length === 1 && g.bots[0].persona === 'mabel' && g.mittens === STORM.mittens,
    `a storm starts at once on wave 1: ${g.bots.map((k) => k.name).join(', ')}, ${g.mittens} mittens (state ${g.state})`);
  ok(g.ringMax === STORM.ringMax && STORM.ringMax === 40 && MAX_RING < STORM.ringMax, `the storm's halo cap is ${g.ringMax} (a duel's ${MAX_RING})`);
  const sizes = Array.from({ length: 8 }, (_, i) => waveSize(i + 1));
  ok(sizes.join(',') === '1,1,2,2,3,3,3,3', `bots join one by one: per wave ${sizes.join(', ')}`);
  // Knock every bot down, wave after wave: who comes, in which hat.
  const seen = [];
  for (let w = 0; w < 6; w++) {
    for (const k of g.bots) seen.push(`${k.name}${k.style ? '*' : ''}`);
    while (g.state !== 'play') g.update(DT);
    for (const k of g.bots.slice()) g.onHit({ owner: g.player, swept: 0, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, k);
    while (g.state !== 'roundStart' && g.state !== 'done') g.update(DT);
  }
  const want = ['Mabel', 'Dex', 'Pip', 'Mabel*', 'Dex*', 'Pip*', 'Mabel*', 'Dex*', 'Pip*', 'Mabel*', 'Dex*', 'Pip*'];
  ok(seen.join(' ') === want.join(' '), `in order, a new hat (*) from the second go: ${seen.join(' ')}`);
  ok(g.wave === 7 && g.knocked === seen.length && g.points === seen.length, `${g.knocked} bots down in 6 waves, ${g.points} points at combo 1`);
  const hats = new Set(g.kids.filter((k) => k.style).map((k) => k.style.accent));
  ok([...hats].every((h) => HATS.includes(h)), 'second-go hats come from HATS');
}
{
  // The combo: Around the World raises it before it scores; a mitten lost resets it.
  seed(SEED + 1);
  const g = new Storm();
  while (g.state !== 'play') g.update(DT);
  const k = g.bots[0];
  g.onHit({ owner: g.player, swept: 2 * Math.PI * 1.05, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, k);
  ok(g.combo === 2 && g.points === 2, `an Around the World knockout raises the combo first: x${g.combo}, ${g.points} points`);
  while (g.state !== 'play') g.update(DT);
  g.onHit({ owner: g.bots[0], swept: 0, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, g.player);
  ok(g.mittens === STORM.mittens - 1 && g.combo === 1, `a snowball on you costs a mitten (${g.mittens} left) and the combo (x${g.combo})`);
}
{
  // #102 (playtest 11: a beginner's first two mittens went to their own returns at 0 points):
  // as on the moons, the storm's first own return is free; the next costs a mitten.
  seed(SEED + 2);
  const g = new Storm();
  while (g.state !== 'play') g.update(DT);
  const own = () => { g.events.length = 0; g.onHit({ owner: g.player, swept: 2 * Math.PI, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, g.player); return g.events.find((e) => e.type === 'hit')?.free ?? null; };
  const a = own(), downA = g.player.ko, mA = g.mittens, stA = g.state;
  for (let i = 0; i < 60 * 5 && g.player.ko; i++) g.update(DT);
  const b = own();
  ok(a === 'first' && downA && mA === STORM.mittens && stA === 'play' && b === null && g.mittens === STORM.mittens - 1,
    `the storm's first own return is free (${a}: knocked down, ${mA} mittens, ${stA}), the next costs a mitten (${b}, ${g.mittens} left)`);
}

// ------------------------------------------------------------------ 2. storms with players
/** One storm with `who` ('novice' | 'strong') as the player: its numbers. */
function storm(who) {
  const g = new Storm();
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  const target = () => g.bots.find((b) => !b.ko);
  const me = who === 'strong' ? new Bot(g, g.player, target, 0, STRONG) : new Novice(g, g.player, target);
  let t = 0, firstKo = null, haloMax = 0, dropAtWave = 0, haloKept = true, lastHalo = 0, haloSeen = 0;
  g.events.length = 0;
  while (g.state !== 'done' && t < MAX_T) {
    for (const b of brains) b.update(DT);
    me.update(DT);
    g.update(DT); t += DT;
    for (const e of g.events) {
      if (e.type === 'join') brains.push(new Bot(g, e.kid, g.player, g.bots.indexOf(e.kid)));
      if (e.type === 'leave') brains.splice(brains.findIndex((b) => b.kid === e.kid), 1);
      if (e.type === 'round') { brains.forEach((b) => b.reset()); me.reset(); }
      if (e.type === 'stormKo' && firstKo === null) firstKo = t;
    }
    // The halo is never cleared: at the start of a wave or a life it is all still there.
    for (const e of g.events) if (e.type === 'round' && g.haloCount() < lastHalo) { haloKept = false; dropAtWave++; }
    g.events.length = 0;
    lastHalo = g.haloCount();
    haloMax = Math.max(haloMax, g.ringCount());
    haloSeen = Math.max(haloSeen, g.haloCount());
  }
  // #102: the card's "Halo at its biggest" is the biggest the HUD showed, and the HUD's halo
  // doesn't grow once the storm is over (it read 11 over a card saying 8).
  let after = g.haloCount();
  for (let i = 0; i < 60 * 3 && g.state === 'done'; i++) { g.update(DT); after = Math.max(after, g.haloCount()); }
  const card = g.result().halo;
  return { t, points: g.points, knocked: g.knocked, wave: g.wave, firstKo, halo: g.haloPeak, ring: haloMax, haloKept, combo: g.bestCombo, done: g.state === 'done',
    peakOk: g.state !== 'done' || (card === haloSeen && after <= card), peak: `card ${card}, HUD most ${haloSeen}, after the end ${after}` };
}

const runs = {};
for (const [i, who] of ['novice', 'strong'].entries()) {
  seed(SEED * 1000 + 79 + i);
  useClock(true);
  runs[who] = Array.from({ length: N }, () => storm(who));
  useClock(false);
  const rs = runs[who];
  console.log(`${who.padEnd(6)}: survived median ${median(rs.map((r) => r.t)).toFixed(0)} s (${Math.min(...rs.map((r) => r.t)).toFixed(0)}-${Math.max(...rs.map((r) => r.t)).toFixed(0)}), ` +
    `score median ${median(rs.map((r) => r.points))} (best ${Math.max(...rs.map((r) => r.points))}), knocked out the first bot in ${rs.filter((r) => r.firstKo !== null).length}/${rs.length}, ` +
    `wave median ${median(rs.map((r) => r.wave))}, halo peak median ${median(rs.map((r) => r.halo))} (most ${Math.max(...rs.map((r) => r.halo))}), best combo x${Math.max(...rs.map((r) => r.combo))}`);
}
{
  const nv = runs.novice, st = runs.strong, all = [...nv, ...st];
  const surv = median(nv.map((r) => r.t)), firstKo = nv.filter((r) => r.firstKo !== null).length / nv.length;
  ok(surv >= SURVIVE, `a novice survives a median ${surv.toFixed(0)} s (need >= ${SURVIVE})`);
  ok(firstKo >= FIRST_KO, `a novice knocks out the first bot in ${pct(firstKo)} of storms (need >= ${pct(FIRST_KO)})`);
  const sn = median(nv.map((r) => r.points)), ss = median(st.map((r) => r.points));
  ok(ss > sn, `a strong player scores more than a novice: median ${ss} vs ${sn}`);
  const most = Math.max(...all.map((r) => r.ring));
  ok(most <= STORM.ringMax, `balls in orbit never above the storm's cap: most ${most} (cap ${STORM.ringMax})`);
  ok(st.some((r) => r.halo > MAX_RING), `the halo grows past a duel's cap of ${MAX_RING} (strong player's most ${Math.max(...st.map((r) => r.halo))})`);
  ok(all.every((r) => r.haloKept), `no wave or life starts with a smaller halo than the last one ended with (${all.filter((r) => !r.haloKept).length} storms did)`);
  ok(all.every((r) => r.done || r.t >= MAX_T), 'every storm ends (or reaches the time limit)');
  const offPeak = all.filter((r) => !r.peakOk);
  ok(!offPeak.length, `the end card's halo is the biggest the HUD showed, and it doesn't grow after the end (${offPeak.length} storms off${offPeak.length ? `: ${offPeak[0].peak}` : ''})`);
}

// ------------------------------------------------------------------ 3. the music
{
  const bells = (tn) => { let n = 0; for (let s = 0; s < LOOP_STEPS; s++) if (stepNotes(tn, s).bell) n++; return n; };
  const jingles = (tn) => (tn.jingle ? 1 : 0);
  let builds = true;
  for (let i = 1; i < STORM_TUNES.length; i++) {
    const a = STORM_TUNES[i - 1], b = STORM_TUNES[i];
    if (b.bpm < a.bpm || bells(b) < bells(a) || jingles(b) < jingles(a) || (b.bpm === a.bpm && bells(b) === bells(a) && jingles(b) === jingles(a))) builds = false;
  }
  ok(builds && STORM_TUNES.every((tn) => tn.bpm >= 70 && tn.bpm <= 110),
    `the music builds with the halo: ${STORM_TUNES.map((tn, i) => `${STORM_AT[i]}+ balls ${tn.bpm} bpm, ${bells(tn)} bells${tn.jingle ? ', sleigh bells' : ''}`).join(' > ')}`);
  ok(stormTune(0) === STORM_TUNES[0] && stormTune(39) === STORM_TUNES.at(-1) && stormTune(STORM_AT[1]) === STORM_TUNES[1] && tuneFor(STORM_LEVEL) === STORM_TUNES[0],
    'the storm starts on the first stage, and one halo count is one tune');
}

// ------------------------------------------------------------------ 4. the best
{
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
  // #102: a storm that scored 0 is never a "New best!" (nor saved), even with no best yet.
  const zero = !saveStormBest(storage, { points: 0 }) && readStormBest(storage) === null;
  ok(zero && readStormBest(storage) === null && saveStormBest(storage, { points: 5 }) && !saveStormBest(storage, { points: 3 }) && readStormBest(storage).points === 5,
    `the storm best is saved locally and only a higher score replaces it; a 0 never is (${zero})`);
  {
    // Through the run, from an empty store: a storm that ends at 0 points says no "New best!".
    const s0 = new Map(), st0 = { getItem: (k) => s0.get(k) ?? null, setItem: (k, v) => s0.set(k, String(v)) };
    const run0 = new Run({ storage: st0 });
    run0.startStorm();
    let end = null;
    for (let i = 0; i < 60 * 30 && !end; i++) {
      if (run0.game.state === 'play') { run0.game.freeUsed = true; run0.game.mittens = 1; run0.game.onHit({ owner: run0.game.bots[0], swept: 0, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, run0.game.player); }
      run0.update(DT);
      end = run0.events.find((e) => e.type === 'stormOver');
      run0.events.length = 0;
    }
    ok(!!end && end.result.points === 0 && end.isBest === false && readStormBest(st0) === null,
      `a first storm that scores 0 is no new best (${end ? `${end.result.points} points, isBest ${end.isBest}` : 'never ended'})`);
  }
  // Through the run: one click from the title, and the end saves it.
  const run = new Run({ storage });
  run.startStorm();
  ok(run.state === 'storm' && run.game.storm && run.game.state === 'roundStart' && run.bots.length === 1, `the run starts a storm in one call (${run.state}, ${run.game.state})`);
  run.game.mittens = 1;
  let over = null;
  for (let i = 0; i < 60 * 120 && !over; i++) {
    run.update(DT);
    over = run.events.find((e) => e.type === 'stormOver');
    run.events.length = 0;
  }
  ok(!!over && run.state === 'stormOver' && run.stormBest?.points === Math.max(5, over.result.points), `a storm's end is saved as the best when it beats it (${over ? `${over.result.points} points, best ${run.stormBest?.points}` : 'never ended'})`);
}

// ------------------------------------------------------------------ 5. Pebble at night
{
  const L = STORM_LEVEL, P = LEVELS[0];
  let ballMin = Infinity, prevMin = Infinity, parkaSky = Infinity;
  for (const s of skyColors(L)) {
    ballMin = Math.min(ballMin, contrast(READ.ball, s));
    for (const p of Object.values(READ.preview)) prevMin = Math.min(prevMin, contrast(p, s));
  }
  for (const s of skyStops(L)) for (const p of [...Object.values(READ.parkas), ...HATS]) parkaSky = Math.min(parkaSky, contrast(p, s));
  let ground = true;
  for (const p of Object.values(READ.parkas)) if (contrast(p, groundColor(L, 0)) < 0.95 * contrast(p, groundColor(P, 0))) ground = false;
  ok(ballMin >= 3 && prevMin >= 3, `night look: ball vs sky >= ${ballMin.toFixed(1)}:1, preview >= ${prevMin.toFixed(1)}:1`);
  ok(parkaSky >= 3, `night look: parkas and hats vs sky >= ${parkaSky.toFixed(1)}:1`);
  ok(ground, 'night look: parkas vs snow as readable as Pebble');
  ok(Object.keys(CREW).every((p) => STORM.order.includes(p)), `every bot comes to the storm (${STORM.order.join(', ')})`);
}

// ------------------------------------------------------------------ 6. on screen
// The real renderer round a stand-in WebGL (as perf-check), on desktop and phone sizes: a wave
// of three bots under a 40-ball halo. Every kid stands in view, the halo's balls are drawn
// (its instanced meshes, not a mesh and trail each) and most of the halo is in the frame.
{
  const ctx2d = new Proxy({}, {
    get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 40 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
  let touch = false;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: () => touch } } };
  globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  const { Renderer } = await import('../src/render.js');
  const { makeParticle, BALL_R } = await import('../src/physics.js');
  const gl = { setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {}, info: { render: { calls: 0, triangles: 0 } }, domElement: {} };
  for (const [w, h, label] of [[1280, 720, 'desktop'], [390, 844, 'phone']]) {
    window.innerWidth = w; window.innerHeight = h; touch = w < h;
    const r = new Renderer({}, { gl });
    seed(SEED + 7);
    const g = new Storm({ up: STORM_LEVEL.up ? STORM_LEVEL.up(touch) : UPA });
    while (g.wave < 5) { g.mittens = 3; for (const k of g.bots.slice()) k.ko = true; g.afterRound(); }
    const b0 = g.bodies[0];
    for (let i = 0; g.ringCount() < STORM.ringMax; i++) {
      const a = (i / STORM.ringMax) * Math.PI * 2, rr = g.R + 3, v = Math.sqrt(b0.gm / rr);
      const ball = { id: 5e6 + i, ...makeParticle(Math.cos(a) * rr, Math.sin(a) * rr, -Math.sin(a) * v, Math.cos(a) * v, g.bodies), r: BALL_R, owner: i % 2 ? g.player : g.bots[0],
        age: 0, cleared: true, swept: 0, prevAng: a, outcome: 'orbit', apo: rr, banked: false, ring: false, moonSwept: null, moonAng: null, dropped: false };
      g.balls.push(ball);
      g.liftBall(ball, i % 4, i);
    }
    r.setLevel(g.level, g);
    for (let i = 0; i < 180; i++) { g.update(1 / 60); g.events.length = 0; r.frame(g, 1 / 60, i / 60); }
    const on = (p, m = 0) => { const s = r.toScreen(p.x, p.y); return s.x >= m && s.x <= w - m && s.y >= m && s.y <= h - m; };
    const kids = g.kids.filter((k) => on(g.headPos(k), 4) && on(g.feetPos(k), 4)).length;
    const halo = g.balls.filter((b) => b.halo), seen = halo.filter((b) => on(b)).length;
    const drawn = r.haloInst ? r.haloInst.player.count + r.haloInst.bot.count : 0;
    ok(g.bots.length === 3 && kids === g.kids.length, `${label}: wave ${g.wave}, all ${g.kids.length} kids on screen (${kids})`);
    ok(drawn === halo.length && halo.length >= STORM.ringMax - 2, `${label}: the ${halo.length}-ball halo is drawn instanced (${drawn} instances, no trails)`);
    ok(seen >= 0.75 * halo.length, `${label}: ${seen} of ${halo.length} halo balls in the frame`);
  }
}

console.log(bad ? `FAIL: ${bad}` : 'storm checks ok');
process.exit(bad ? 1 : 0);
