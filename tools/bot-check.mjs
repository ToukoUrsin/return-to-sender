// Headless duels on every moon:
//   node tools/bot-check.mjs [duels per moon] [modes] [--at <git ref>] [--seed n] [--moon id]
// Modes (default: all of them):
//   idle    the player stands still (how fast do the bots win? round 1 must give a breather;
//           rounds 2+: how soon a bot's ball first knocks you out, #54's pressure)
//   bots    the player is driven by a bot too (strong players still get a fight; tricks; aim cost)
//   novice  the player is a novice human (tools/novice.mjs): large aim errors, late, rarely
//           dodges. A new player must be able to win: asserted per moon (NOVICE_TARGETS).
//   spam    the novice repeats one drag (SPAM_WIN)
//   noduck  the novice never ducks or jumps (#96, NODUCK_WIN; only on the moons listed there)
// Then per bot personality (crew.js): throw angle and speed, wind-up, jumps, own returns. The
// personalities must show in play, so: Mabel lobs high with a long wind-up, Dex throws flat
// and fast with a short one, Pip jumps before throws and around near misses; each by a margin.
//
// --at <ref> runs the duels on an older build (physics, levels, crew, game and bots from git)
// with the novice on that build's power (linear before #20's throw curve): the calibration run.
// `node tools/bot-check.mjs 30 novice --at 1ac6acd` must reproduce the first playtest
// (about 1 hit per 10 throws, 0:2 on most moons); it asserts nothing.
// --seed n picks another fixed seed; --moon id runs one moon.
// #74: in every mode, two bots on one moon stay KEEP_BOTS apart, and on Double Moon no bot
// stands in the neck between the moons (within NECK of the point facing the other moon).
import { Novice, NO_DUCK } from './novice.mjs';
import { seed, useClock, realNow } from './seeded.mjs';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';
import { dirname, join } from 'path';

const args = process.argv.slice(2);
const atI = args.indexOf('--at');
const AT = atI >= 0 ? args.splice(atI, 2)[1] : null;
const seedI = args.indexOf('--seed');
const SEED = seedI >= 0 ? Number(args.splice(seedI, 2)[1]) : 1;
const moonI = args.indexOf('--moon');
const ONLY = moonI >= 0 ? args.splice(moonI, 2)[1] : null;   // a moon id, e.g. bigslow
const N = Number(args.find((a) => /^\d+$/.test(a)) || 4);
const MODES = args.filter((a) => /^[a-z]+$/.test(a));
const MODE_NAMES = ['idle', 'bots', 'novice', 'spam', 'noduck'];   // (appended: each mode's seed is its index)
const modes = MODES.length ? MODES : MODE_NAMES;
// The novice targets are rates: they need more duels than the quick modes. So do the idle
// and spam targets (#58).
const NN = Math.max(N, 60);
const NB = Math.max(N, 20);
const NI = Math.max(N, 20);
const NS = Math.max(N, 30);

// Asserted rates must not flake: Math.random is seeded (per moon and mode, from --seed), and
// duels run on a counting clock, so the bots' time-sliced aim (performance.now) ends on the
// same frame every run. Results are the same for the same seed and code ("aim max" is still
// measured on the real clock). See seeded.mjs.
const DT = 1 / 60;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The headless game modules as they were at git ref `ref` (null: today's). Each is loaded
 * from git as a data: module, its imports pointed at the other old modules (or at today's
 * file for one that never changed). In dependency order.
 */
async function modulesAt(ref) {
  const names = ['physics', 'levels', 'crew', 'game', 'bots'];
  if (!ref) return Object.fromEntries(await Promise.all(names.map(async (n) => [n, await import(`../src/${n}.js`)])));
  const url = {}, out = {};
  for (const n of names) {
    const src = execFileSync('git', ['-C', ROOT, 'show', `${ref}:src/${n}.js`], { encoding: 'utf8' });
    const fixed = src.replace(/from '\.\/([a-z]+)\.js'/g, (_, f) => `from '${url[f] || pathToFileURL(join(ROOT, 'src', f + '.js')).href}'`);
    url[n] = 'data:text/javascript;base64,' + Buffer.from(fixed).toString('base64');
    out[n] = await import(url[n]);
  }
  return out;
}
const mods = await modulesAt(AT);
const angleDiff = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
// The novice's power: the throw curve (#20) if the build has one, else 1ac6acd's linear drag.
let POWER = 'curve';
if (AT) { try { execFileSync('git', ['-C', ROOT, 'cat-file', '-e', `${AT}:src/throwcurve.js`], { stdio: 'ignore' }); } catch { POWER = 'linear'; } }
const { Game } = mods.game, { Bot, KEEP_BOTS, NECK, neckOff } = mods.bots, { LEVELS } = mods.levels;

// The strong player of "bots" mode: a bot at a fixed effort, whatever the moon (its aim noise,
// ~6 deg and ~7%, is what the player's bot had before #23 retuned the bots' error scale).
const STRONG = 0.6;
// Before #23 the player's bot won 29% of duels overall (10-60% per moon), duels 28-36 s on
// average. Strong players must still get a fight: overall rate and mean lengths stay near that.
const STRONG_RANGE = { win: [0.15, 0.5], duel: [25, 50] };

/** Per moon, against the novice. */
export const NOVICE_TARGETS = {
  roundWin: 0.5,        // duels in which the novice wins at least one round
  // #78 (playtest 8: "as a stranger I played 4 duels to the end and won none"): Pebble is the
  // teaching moon, where a novice wins most duels (was 0.3).
  duelWin: { pebble: 0.65, bigslow: 0.3 },
  // #72: ...and no moon a walkover: at most this share of duels on any moon (Spinner's lone
  // Pip dared the halo 3x as often in the decider and the novice won 63%; the others 22-47%).
  // #78: but Pebble, the teaching moon (gentleMax).
  duelWinMax: 0.55,
  gentleMax: 0.9,
  // #78: on a gentle moon (levels.js gentle, Pebble) no bot's ball knocks a player who stands
  // its ground (idle, novice, spam) out in a round's first `gentle` s.
  medianDuel: 45,       // s, card to last knock-out
  firstHit: 12,         // s after GO, round 1, median, by a bot's ball
};

/**
 * #58: standing still never wins. Per moon, the idle player loses at least IDLE.lose of its
 * duels; over every moon, the median time from GO to a bot's first hit on it (every round;
 * a round in which no bot hit it counts as never) is at most IDLE.firstHit s, and at most
 * IDLE.ownDuels of the duels see a bot knocked out by its own return (halo drops aside).
 * A spammer (one drag, repeated: Novice.spam) wins at most SPAM_WIN of its duels on Pebble.
 */
export const IDLE = { lose: 0.95, firstHit: 10, ownDuels: 0.1 };
export const SPAM_WIN = { pebble: 0.2 };
/**
 * #96: a novice who never ducks (novice.mjs NO_DUCK: playtest 10 lost 6 of 6 Pebble duels,
 * every point to its own returns) wins at least this share of its duels, per moon listed
 * (noduck mode runs only these). And own returns score as levels.js says (Game.freeReturn): on
 * a moon with freeReturns 'all' none of the player's rounds is lost to its own ball; on the
 * others at most one own return a duel is free. In every mode that has a player of the game's.
 */
export const NODUCK_WIN = { pebble: 0.6 };
/**
 * #64: rounds a novice (or an idle player) wins because a bot's own side's snowball knocked
 * the last bot out (Game.stats.points.own: a halo drop, a carried ball or a knock by another
 * ball within KNOCK_CREDIT s is not one), at most this many per duel over every moon.
 */
export const OWN_ROUNDS = 1 / 20;
/**
 * #68: ...as a mean over this many seeds (SEED, SEED+1, ...). At about 1 in 20, one seed's 300
 * duels count 15 give or take 4: main's own code counted 15, 24 and 20 on seeds 1-3, so a
 * single seed passed or failed by its luck, and any change to what the bots draw moved it.
 */
export const OWN_SEEDS = 3;
/**
 * #58: a bot (not knocked out) never comes nearer the player than this (surface units): two
 * kids' bodies are 1.4 wide, so nobody stands on anybody's spot (bots stop 2.5 short).
 */
const APART = 1.5;
/**
 * #64: ...and where the player doesn't walk (idle, novice, spam), no bot walks up to it
 * either: never nearer than this (bots.js KEEP_FAR is 6; a tester saw Mabel at point blank
 * on Newton's Mountain). With the strong player's bot, which walks, APART holds.
 */
const APART_STILL = 5;
/** #74: two bots stay KEEP_BOTS apart and NECK off the neck (bots.js), give or take a stop's slide. */
const BOTS_SLACK = 0.3, NECK_SLACK = 0.1;
const keep = [];   // novice duels: the nearest two bots came, per moon
const gentle = [];  // #78: per mode on the gentle moon, the earliest knock-out by a bot's ball

// Personalities are measured where the player plays (bots and novice modes): against an idle
// player or a spammer the bots play it straight (#58), out of style on purpose.
const crew = {};   // persona -> sums over throws and play time
const blank = () => ({ throws: 0, rings: 0, deg: 0, speed: 0, jumps: 0, preJumps: 0, wind: 0, time: 0, ownReturns: 0, hitPlayer: 0, hitLapped: 0 });
let tally = true;
const crewOf = (k) => (tally ? (crew[k.persona] ||= blank()) : blank());

function duel(level, mode, count = true) {
  tally = count && (mode === 'bots' || mode === 'novice');
  const L = LEVELS[level];
  const g = new Game({ level, up: L.up ? L.up(false) : Math.PI / 2 });
  const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
  let novice = null;
  if (mode === 'bots') brains.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko), 0, STRONG));
  if (mode === 'novice' || mode === 'spam' || mode === 'noduck') {
    brains.push(novice = new Novice(g, g.player, () => g.bots.find((b) => !b.ko), { power: POWER, spam: mode === 'spam', ...(mode === 'noduck' ? NO_DUCK : {}) }));
  }
  const s = { firstHit: null, firstBotHit: null, tricks: {}, aimMs: 0, t: 0, roundsWon: 0, hits: 0, throws: 0, byBot: 0, byOwn: 0, botOwn: 0, r1: 0, early3: 0 };
  const wind = new Map(), lastJump = new Map();   // kid -> wind-up seconds so far / time of last jump
  let roundStart = 0, later = null, hitAt = null;
  s.later = [];
  s.hitAt = [];      // per round: s from GO to a bot's first hit on the player (Infinity: none)
  s.minSep = Infinity;
  s.minBots = Infinity;   // #74: surface units between two bots on one moon
  s.minNeck = Infinity;   // #74: rad from the neck (moons with a neighbour)
  s.sharedMoon = g.bots.some((k) => k.bi === g.player.bi);
  while (g.state !== 'done' && s.t < 400) {
    const t0 = realNow();
    for (const b of brains) b.update(DT);
    s.aimMs = Math.max(s.aimMs, realNow() - t0);
    g.update(DT); s.t += DT;
    // #58: how near (surface units) a bot standing on the player's moon ever comes to it.
    if (g.state === 'play' && !g.player.ko) {
      for (const k of g.bots) {
        if (k.ko || k.bi !== g.player.bi) continue;
        const d = Math.abs(angleDiff(g.kidAngle(k), g.kidAngle(g.player))) * g.groundR(g.player);
        if (d < s.minSep) s.minSep = d;
      }
      // #74: two bots on one moon keep apart; on Double Moon they keep out of the neck.
      for (const k of g.bots) {
        if (k.ko) continue;
        if (g.bodies.length > 1 && neckOff) s.minNeck = Math.min(s.minNeck, Math.abs(neckOff(g, k)));
        for (const o of g.bots) {
          if (o === k || o.ko || o.bi !== k.bi) continue;
          s.minBots = Math.min(s.minBots, Math.abs(angleDiff(g.kidAngle(k), g.kidAngle(o))) * Math.min(g.groundR(k), g.groundR(o)));
        }
      }
    }
    for (const k of g.bots) {
      if (!k.persona) continue;
      if (g.state === 'play' && !k.ko) crewOf(k).time += DT;
      // The wind-up streak; a throw zeroes k.windup in the same frame, so keep the last one.
      const w = wind.get(k) || { cur: 0, last: 0 };
      if (k.windup > 0) w.cur += DT; else if (w.cur > 0) { w.last = w.cur; w.cur = 0; }
      wind.set(k, w);
    }
    for (const e of g.events) {
      const c = e.kid?.persona ? crewOf(e.kid) : null;
      if (c && e.type === 'throw') {
        const f = g.frame(e.kid), body = g.bodyOf(e.kid);
        const v = Math.hypot(e.ball.vx, e.ball.vy);
        const vc = Math.sqrt(body.gm / Math.hypot(e.ball.x - body.x, e.ball.y - body.y));
        c.throws++;
        // Angle and speed of the aimed throws: ring throws (bots.js) are all flat and fast.
        if (e.ball.ring) c.rings++;
        else {
          c.deg += (Math.asin(Math.max(-1, Math.min(1, (e.ball.vx * f.ux + e.ball.vy * f.uy) / v))) * 180) / Math.PI;
          c.speed += v / vc;
        }
        const w = wind.get(e.kid);
        if (w) { c.wind += w.last; w.last = 0; }
        if (s.t - (lastJump.get(e.kid) ?? -9) < 2) c.preJumps++;
      }
      if (e.type === 'throw' && e.kid.isPlayer) s.throws++;
      // The breather: no aimed throw in a round's first 3 s (ring throws go over every head).
      if (e.type === 'throw' && !e.kid.isPlayer && !e.ball.ring && s.t - roundStart - 1.3 < 3) s.early3++;
      if (c && e.type === 'jump' && g.state === 'play') { c.jumps++; lastJump.set(e.kid, s.t); }
      if (c && e.type === 'hit' && e.self) c.ownReturns++;
      const hc = e.type === 'hit' && e.kid.isPlayer && e.ball.owner.persona ? crewOf(e.ball.owner) : null;
      if (hc) { hc.hitPlayer++; if (e.laps > 0.8) hc.hitLapped++; }
      if (e.type === 'round') { for (const b of brains) b.reset(); roundStart = s.t; later = null; hitAt = null; }
      // (#78: a bot's ball the player's own knocked into it, within KNOCK_CREDIT s, is the
      // player's doing, as the game counts the point: not a bot's hit.)
      const byPlayer = e.ball?.knock?.player && g.time - e.ball.knock.t < (mods.game.KNOCK_CREDIT ?? 1);
      if (e.type === 'hit' && e.kid.isPlayer && !e.self && !e.ball.dropped && !byPlayer && hitAt === null) {
        hitAt = s.t - roundStart - 1.3;
        // #78: what it was (for a gentle moon's FAIL line). A ball the player's own ever
        // knocked off its path isn't where the bot threw it: not the gentle rule's business
        // (a spammer's ball bumped Mabel's lob into the spammer's jump 2.3 s later).
        const b = e.ball;
        if (!b.knock?.player && (!s.gentleHit || hitAt < s.gentleHit.t)) {
          s.gentleHit = { t: hitAt, round: g.round, what: `${b.ring ? 'ring' : 'aimed'}${b.carried ? ', carried' : ''}${b.knock ? ', bumped' : ''}, ${b.age.toFixed(1)} s old, player ${g.player.alt > 0 ? 'in the air' : g.player.duck ? 'ducked' : 'standing'}` };
        }
      }
      if (e.type === 'roundEnd') s.hitAt.push(hitAt ?? Infinity);
      // #54, after round 1: when a bot's ball first knocks the player out (null: it never did).
      if (e.type === 'hit' && g.round >= 2 && e.kid.isPlayer && !e.self && later === null) later = s.t - roundStart - 1.3;
      if (e.type === 'roundEnd' && g.round >= 2) s.later.push(later);
      if (e.type === 'roundEnd' && e.won === true) s.roundsWon++;
      if (e.type === 'hit' && e.ball.owner.isPlayer && !e.kid.isPlayer) s.hits++;
      if (e.type === 'hit') {
        if (e.kid.isPlayer) { if (e.self) s.byOwn++; else s.byBot++; } else if (e.self && !e.ball.dropped) s.botOwn++;
      }
      if (e.type === 'roundEnd' && g.round === 1) s.r1 = s.t - roundStart - 1.3;
      if (e.type === 'hit' && g.round === 1 && s.firstHit === null && e.kid.isPlayer) s.firstHit = s.t - roundStart - 1.3;
      if (e.type === 'hit' && g.round === 1 && s.firstBotHit === null && e.kid.isPlayer && !e.self) s.firstBotHit = s.t - roundStart - 1.3;
      if (e.type === 'trick') s.tricks[e.name] = (s.tricks[e.name] || 0) + 1;
    }
    g.events.length = 0;
  }
  // #64: rounds the player won because a bot's own side's snowball knocked the last bot out.
  s.ownRounds = g.stats.points?.own ?? 0;
  return { won: g.score.player > g.score.bot, rounds: g.round, done: g.state === 'done', stats: g.stats, score: { ...g.score }, ...s };
}

/** Rounds 2+: "a bot hit you within PRESS s in a/b rounds (median first hit m s)". */
const PRESS = 10;
function pressure(rs) {
  const all = rs.flatMap((r) => r.later), hit = all.filter((x) => x !== null);
  return `rounds 2+: a bot hit you within ${PRESS} s in ${hit.filter((x) => x <= PRESS).length}/${all.length} (bot first hits median ${median(hit).toFixed(1)} s)`;
}
const median = (a) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
let bad = 0;
const must = (cond, msg) => { if (!cond) { console.log(`FAIL ${msg}`); bad++; } };
const pct = (x) => `${Math.round(x * 100)}%`;
const secs = (rs) => (rs.length ? `${median(rs.map((r) => r.t)).toFixed(0)}s` : '-');   // median duel length
const all = { throws: 0, hits: 0, lost02: 0, duels: 0, ownRounds: 0 };
const strong = { won: 0, duels: 0, t: [] };
const idle = { hitAt: [], own: 0, duels: 0 };
let early3 = 0;

for (let li = 0; li < LEVELS.length; li++) {
  const L = LEVELS[li];
  if (ONLY && L.id !== ONLY) continue;
  for (const mode of modes) {
    if (mode === 'noduck' && NODUCK_WIN[L.id] === undefined) continue;
    const n = { novice: NN, bots: NB, idle: NI, spam: NS, noduck: NN }[mode] ?? N;
    seed(SEED * 1000 + li * 10 + MODE_NAMES.indexOf(mode));
    useClock(true);
    const rs = Array.from({ length: n }, () => duel(li, mode));
    useClock(false);
    const tricks = {};
    for (const r of rs) for (const [k, v] of Object.entries(r.tricks)) tricks[k] = (tricks[k] || 0) + v;
    const avg = (f) => (rs.reduce((a, r) => a + f(r), 0) / rs.length).toFixed(1);
    const fh = rs.map((r) => r.firstHit).filter((x) => x !== null);
    const unfinished = rs.filter((r) => !r.done).length;
    if (unfinished) bad++;
    const won = rs.filter((r) => r.won).length;
    const head = `${L.name.padEnd(18)} ${mode.padEnd(6)}:`;
    early3 += rs.reduce((a, r) => a + r.early3, 0);
    if (mode === 'bots') { strong.won += won; strong.duels += n; strong.t.push(+avg((r) => r.t)); }
    // #58: no bot ever stands on your spot; on Double Moon your moon is your own.
    if (!AT) {
      const near = Math.min(...rs.map((r) => r.minSep)), need = mode === 'bots' ? APART : APART_STILL;
      must(near >= need, `${L.name} ${mode}: a bot came within ${near.toFixed(2)} units of the player on its moon (need >= ${need})`);
      if (L.id === 'double') must(!rs.some((r) => r.sharedMoon), `Double Moon: a bot shares the player's moon`);
      // #74 (playtest 7: Pip and Dex on one spot, tags merged; on a phone Pip in the neck by you).
      const nb = Math.min(...rs.map((r) => r.minBots)), nn = Math.min(...rs.map((r) => r.minNeck));
      if (Number.isFinite(nb)) must(nb >= KEEP_BOTS - BOTS_SLACK, `${L.name} ${mode}: two bots came within ${nb.toFixed(2)} units of each other (need >= ${KEEP_BOTS - BOTS_SLACK})`);
      if (Number.isFinite(nn)) must(nn >= NECK - NECK_SLACK, `${L.name} ${mode}: a bot stood ${nn.toFixed(2)} rad from the neck between the moons (need >= ${NECK - NECK_SLACK})`);
      if (mode === 'novice') keep.push(`${L.name} ${Number.isFinite(nb) ? nb.toFixed(1) : '-'}${Number.isFinite(nn) ? `, neck ${nn.toFixed(2)} rad` : ''}`);
    }
    if (!AT && L.gentle) {
      // (A hit on the player ends the round: each is its round's first. s.gentleHit is the
      // earliest of a duel's, those off a ball the player's own knocked left out.)
      const first = Math.min(...rs.map((r) => r.gentleHit?.t ?? Infinity));
      const why = rs.map((r) => r.gentleHit).filter((h) => h && h.t === first)[0];
      // (The strong player's bot walks and jumps about: one walking into a lob is reported.)
      if (mode !== 'bots') must(first >= L.gentle, `${L.name} ${mode}: a bot's ball knocked the player out ${first.toFixed(1)} s after GO in round ${why?.round} (${why?.what}; a gentle moon: none before ${L.gentle} s)`);
      gentle.push(`${mode} ${Number.isFinite(first) ? first.toFixed(1) + ' s' : 'never'}`);
    }
    if (!AT) {
      // #96: own returns score as the moon says (Game.freeReturn).
      const lostOwn = rs.reduce((a, r) => a + (r.stats.lost?.own || 0), 0), free = rs.map((r) => r.stats.freeReturns || 0);
      if (L.freeReturns === 'all') must(lostOwn === 0, `${L.name} ${mode}: ${lostOwn} rounds lost to the player's own returns (free on ${L.name}: none)`);
      else must(Math.max(...free) <= 1, `${L.name} ${mode}: ${Math.max(...free)} free own returns in one duel (most 1, the first)`);
    }
    if (mode === 'noduck') {
      const pts = (key) => rs.reduce((a, r) => a + (r.stats.lost?.[key] || 0), 0);
      console.log(`${head} never ducks: won the duel ${won}/${n} (${pct(won / n)}), knocked out by own returns ${rs.reduce((a, r) => a + r.byOwn, 0)} ` +
        `(free ${rs.reduce((a, r) => a + (r.stats.freeReturns || 0), 0)}), rounds lost to hits ${pts('hits')}, own ${pts('own')}, the halo ${pts('halo')}, duel ${avg((r) => r.t)}s ` +
        `(need >= ${pct(NODUCK_WIN[L.id])})` +
        (unfinished ? `  UNFINISHED ${unfinished}` : ''));
      if (!AT) must(won / n >= NODUCK_WIN[L.id], `a novice who never ducks wins ${pct(won / n)} on ${L.name} (need >= ${pct(NODUCK_WIN[L.id])})`);
      continue;
    }
    if (mode === 'idle') {
      // #58: standing still loses.
      const hitAt = rs.flatMap((r) => r.hitAt), own = rs.filter((r) => r.botOwn > 0).length;
      idle.hitAt.push(...hitAt); idle.own += own; idle.duels += n;
      console.log(`${head} player won ${won}/${n} (lost ${pct(1 - won / n)}), a bot's first hit median ${median(hitAt).toFixed(1)} s from GO (${hitAt.length} rounds, ` +
        `${hitAt.filter((x) => x === Infinity).length} with none), bots took their own returns in ${own}/${n} duels, duel ${avg((r) => r.t)}s, rounds ${avg((r) => r.rounds)}` +
        (unfinished ? `  UNFINISHED ${unfinished}` : ''));
      if (!AT) must(1 - won / n >= IDLE.lose, `an idle player on ${L.name} loses ${pct(1 - won / n)} of duels (need >= ${pct(IDLE.lose)})`);
      continue;
    }
    if (mode === 'spam') {
      const ph = rs.reduce((a, r) => a + r.hits, 0), pt = rs.reduce((a, r) => a + r.throws, 0);
      const pts = (key) => rs.reduce((a, r) => a + (r.stats.points?.[key] || 0), 0);
      console.log(`${head} one drag repeated: won ${won}/${n} (${pct(won / n)}), hits ${ph}/${pt} throws, bots by their own ${rs.reduce((a, r) => a + r.botOwn, 0)}, ` +
        `rounds won by hits ${pts('hits')}, their own ${pts('own')}, the halo ${pts('halo')}, duel ${avg((r) => r.t)}s` +
        (unfinished ? `  UNFINISHED ${unfinished}` : ''));
      if (!AT && SPAM_WIN[L.id] !== undefined) must(won / n <= SPAM_WIN[L.id], `a spammer on ${L.name} wins ${pct(won / n)} (most ${pct(SPAM_WIN[L.id])})`);
      continue;
    }
    if (mode !== 'novice') {
      const ph = rs.reduce((a, r) => a + r.hits, 0), pt = rs.reduce((a, r) => a + r.throws, 0);
      console.log(`${head} player won ${won}/${n}, hits ${ph}/${pt} throws, duel ${avg((r) => r.t)}s, rounds ${avg((r) => r.rounds)}, ` +
        `round-1 first hit on player ${fh.length ? (fh.reduce((a, b) => a + b, 0) / fh.length).toFixed(1) + 's' : '-'}, ` +
        `${pressure(rs)}, aim max ${Math.max(...rs.map((r) => r.aimMs)).toFixed(1)}ms, tricks ${JSON.stringify(tricks)}` +
        (unfinished ? `  UNFINISHED ${unfinished}` : ''));
      continue;
    }
    const throws = rs.reduce((a, r) => a + r.throws, 0), hits = rs.reduce((a, r) => a + r.hits, 0);
    const lost02 = rs.filter((r) => r.score.player === 0 && r.score.bot >= 2).length;
    all.throws += throws; all.hits += hits; all.lost02 += lost02; all.duels += n;
    all.ownRounds += rs.reduce((a, r) => a + r.ownRounds, 0);
    const oneRound = rs.filter((r) => r.roundsWon >= 1).length / n, duelWin = won / n;
    all.minWin = Math.min(all.minWin ?? 1, duelWin); all.maxWin = Math.max(all.maxWin ?? 0, duelWin);
    // Round 1's first hit on the novice by a bot: "median >= FH s" means a bot hit it before FH
    // in at most half the duels. Round 1s that ended another way before FH (the novice's own
    // return, or it won) can't say when a bot would have hit, so they leave the count.
    const FH = NOVICE_TARGETS.firstHit;
    const early = rs.filter((r) => r.firstBotHit !== null && r.firstBotHit < FH).length;
    const known = rs.filter((r) => r.firstBotHit !== null || r.r1 >= FH).length;
    const fhKnown = rs.filter((r) => r.firstBotHit !== null).map((r) => r.firstBotHit);
    const md = median(rs.map((r) => r.t));
    const sum = (f) => rs.reduce((a, r) => a + f(r), 0);
    console.log(`${head} won a round in ${pct(oneRound)}, won the duel ${won}/${n} (${pct(duelWin)}), lost 0:2 in ${lost02}/${n}, ` +
      `hits ${hits}/${throws} throws (${(hits / Math.max(1, throws) * 10).toFixed(1)} per 10), ` +
      `knocked out by bots ${sum((r) => r.byBot)}, by own returns ${sum((r) => r.byOwn)}, bots by their own ${sum((r) => r.botOwn)} (rounds decided ${sum((r) => r.ownRounds)}), ` +
      `duel median ${md.toFixed(0)}s (lost ${secs(rs.filter((r) => !r.won))}, won ${secs(rs.filter((r) => r.won))}), round 1: a bot hit the novice before ${FH}s in ${early}/${known} ` +
      `(${n - known} ended otherwise sooner; bot first hits median ${median(fhKnown).toFixed(1)}s)` + (unfinished ? `  UNFINISHED ${unfinished}` : ''));
    if (AT) continue;
    const T = NOVICE_TARGETS;
    must(oneRound >= T.roundWin, `novice on ${L.name}: wins a round in ${pct(oneRound)} of duels (need >= ${pct(T.roundWin)})`);
    if (T.duelWin[L.id]) must(duelWin >= T.duelWin[L.id], `novice on ${L.name}: wins ${pct(duelWin)} of duels (need >= ${pct(T.duelWin[L.id])})`);
    const max = L.gentle ? T.gentleMax : T.duelWinMax;
    must(duelWin <= max, `novice on ${L.name}: wins ${pct(duelWin)} of duels (most ${pct(max)}: no moon a walkover)`);
    must(md >= T.medianDuel, `novice on ${L.name}: median duel ${md.toFixed(0)} s (need >= ${T.medianDuel})`);
    must(early <= known / 2, `novice on ${L.name}: a bot hit it in round 1's first ${FH} s in ${early}/${known} duels (need at most half)`);
  }
}
if (strong.duels) {
  const rate = strong.won / strong.duels;
  console.log(`strong player overall: won ${strong.won}/${strong.duels} (${pct(rate)}), mean duel ${Math.min(...strong.t)}-${Math.max(...strong.t)}s per moon`);
  if (!AT && !ONLY) {
    must(rate >= STRONG_RANGE.win[0] && rate <= STRONG_RANGE.win[1], `strong player wins ${pct(rate)} (today's range ${pct(STRONG_RANGE.win[0])}-${pct(STRONG_RANGE.win[1])})`);
    must(Math.min(...strong.t) >= STRONG_RANGE.duel[0] && Math.max(...strong.t) <= STRONG_RANGE.duel[1],
      `strong player's duels ${Math.min(...strong.t)}-${Math.max(...strong.t)} s (range ${STRONG_RANGE.duel.join('-')} s)`);
  }
}
if (idle.duels) {
  const m = median(idle.hitAt);
  console.log(`idle overall: a bot's first hit median ${m.toFixed(1)} s from GO over ${idle.hitAt.length} rounds; bots took their own returns in ${idle.own}/${idle.duels} duels`);
  if (!AT && !ONLY) {
    must(m <= IDLE.firstHit, `an idle player's first hit by a bot: median ${m.toFixed(1)} s from GO (most ${IDLE.firstHit})`);
    must(idle.own <= IDLE.ownDuels * idle.duels, `bots took their own returns in ${idle.own}/${idle.duels} idle duels (most ${pct(IDLE.ownDuels)})`);
  }
}
if (!AT) must(early3 === 0, `bots never throw at anyone in a round's first 3 s: ${early3} did`);
if (all.duels) {
  console.log(`novice overall: ${all.hits}/${all.throws} hits (${(all.hits / Math.max(1, all.throws) * 10).toFixed(1)} per 10 throws), lost 0:2 in ${all.lost02}/${all.duels}, ` +
    `rounds won by the bots' own snowballs ${all.ownRounds}/${all.duels} duels, ` +
    `won the duel ${pct(all.minWin)}-${pct(all.maxWin)} per moon (most ${pct(NOVICE_TARGETS.duelWinMax)})`);
  // #64: unearned wins stay rare: the last bot standing dodges its own side's balls. #68: the
  // mean over OWN_SEEDS seeds' novice duels (the others' duels count nothing else).
  if (!AT && !ONLY) {
    const per = [all.ownRounds];
    for (let k = 1; k < OWN_SEEDS; k++) {
      let own = 0;
      for (let li = 0; li < LEVELS.length; li++) {
        seed((SEED + k) * 1000 + li * 10 + MODE_NAMES.indexOf('novice'));
        useClock(true);
        for (let i = 0; i < NN; i++) own += duel(li, 'novice', false).ownRounds;
        useClock(false);
      }
      per.push(own);
    }
    const mean = per.reduce((a, b) => a + b, 0) / per.length;
    console.log(`novice: rounds won by the bots' own snowballs per ${all.duels} duels on seeds ${per.map((_, k) => SEED + k).join(', ')}: ${per.join(', ')} (mean ${mean.toFixed(1)})`);
    must(mean <= OWN_ROUNDS * all.duels, `novice: ${mean.toFixed(1)} rounds won by the bots' own snowballs in ${all.duels} duels, mean over ${OWN_SEEDS} seeds (most 1 in ${1 / OWN_ROUNDS})`);
  }
}
if (gentle.length) console.log(`gentle moon (Pebble): a bot's ball first knocked the player out, per mode: ${gentle.join(', ')} after GO (none before ${LEVELS.find((L) => L.gentle).gentle} s)`);
if (keep.length) console.log(`novice: nearest two bots on one moon came (units), per moon: ${keep.join('; ')} (need >= ${KEEP_BOTS - BOTS_SLACK}; neck >= ${NECK - NECK_SLACK} rad)`);

const row = {};
for (const [p, c] of Object.entries(crew)) {
  const aimed = Math.max(1, c.throws - c.rings);
  row[p] = {
    deg: c.deg / aimed, speed: c.speed / aimed, wind: c.wind / c.throws, pre: c.preJumps / c.throws,
    jumpsMin: (c.jumps / c.time) * 60, ownReturns: c.ownReturns, throws: c.throws, rings: c.rings / c.throws,
  };
  const r = row[p];
  console.log(`${p.padEnd(6)} throws ${c.throws} (ring throws ${pct(r.rings)}), aimed: mean angle ${r.deg.toFixed(0)}deg, mean speed ${r.speed.toFixed(2)} vc, ` +
    `wind-up ${r.wind.toFixed(2)}s, jumped before ${pct(r.pre)} of throws, jumps ${r.jumpsMin.toFixed(1)}/min, own returns ${c.ownReturns}, ` +
    `hit the player ${c.hitPlayer} (${c.hitLapped} after most of a lap)`);
}
const { mabel: m, dex: d, pip: q } = row;
if (m && d && q && !AT) {
  must(m.deg > 40, `personality: Mabel should lob high (aimed throws' mean angle ${m.deg.toFixed(0)}deg, need > 40)`);
  // The ring (#43): Dex mostly orbits; Mabel lobs, with a flat one now and then.
  must(d.rings > 0.5 && m.rings < d.rings, `personality: Dex throws ring throws most (${pct(d.rings)} of his throws, Mabel ${pct(m.rings)}, Pip ${pct(q.rings)})`);
  // Flat and fast: near horizontal, at about orbit speed, faster than Mabel's lobs.
  must(d.deg < 12 && d.speed >= 0.97 && d.speed > m.speed + 0.1, `personality: Dex should throw flat and fast (${d.deg.toFixed(0)}deg, ${d.speed.toFixed(2)} vs Mabel ${m.speed.toFixed(2)} vc)`);
  must(m.deg - Math.max(d.deg, q.deg) > 20, `personality: Mabel's angle should stand out by > 20deg (${m.deg.toFixed(0)} vs ${d.deg.toFixed(0)}, ${q.deg.toFixed(0)})`);
  // Wind-ups: Mabel long, Dex short, Pip between; at least 0.25 s apart.
  must(m.wind - q.wind >= 0.25 && q.wind - d.wind >= 0.25, `personality: wind-ups Mabel > Pip > Dex by >= 0.25 s (${m.wind.toFixed(2)}, ${q.wind.toFixed(2)}, ${d.wind.toFixed(2)})`);
  must(q.jumpsMin > 2.5 * Math.max(m.jumpsMin, d.jumpsMin) && q.jumpsMin - Math.max(m.jumpsMin, d.jumpsMin) > 6,
    `personality: Pip should jump far more (${q.jumpsMin.toFixed(1)}/min vs ${m.jumpsMin.toFixed(1)}, ${d.jumpsMin.toFixed(1)})`);
  must(q.pre > 0.5 && q.pre - Math.max(m.pre, d.pre) > 0.3, `personality: Pip should jump before most throws (${pct(q.pre)} vs ${pct(m.pre)}, ${pct(d.pre)})`);
}
console.log(bad ? 'FAIL: a duel never finished, a novice cannot win, or a personality does not show' : 'all duels finished; a novice can win; personalities show');
process.exit(bad ? 1 : 0);
