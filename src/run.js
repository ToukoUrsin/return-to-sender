// A run: title -> five moons (a best-of-3 duel each, results card between) -> finish.
// Three mittens (lives): losing a moon costs one and that moon is replayed ("Try again");
// winning moves on. Out of mittens, the run ends on the finish card.
// Pure logic: no DOM, no three.js. `storage` is localStorage or any { getItem, setItem }.
import { Game } from './game.js';
import { crewOfLevel } from './crew.js';
import { Bot } from './bots.js';
import { LEVELS } from './levels.js';
import { Storm, STORM_LEVEL, readStormBest, saveStormBest } from './storm.js';
import { versusSpawns, versusResult } from './versus.js';

const BEST_KEY = 'rts-best';
const INTRO_KEY = 'rts-intro-done';

export const MITTENS = 3;

/**
 * A saved best in today's shape. Bests saved before mittens existed have no
 * `mittensLost`: they read as "moons won, 0 mittens lost". Anything unreadable is null.
 */
export function readBest(v) {
  if (!v || typeof v !== 'object' || !Number.isFinite(v.moons)) return null;
  return { ...v, hits: v.hits || 0, ownReturns: v.ownReturns || 0, mittensLost: v.mittensLost || 0 };
}

/** Orders two results: more moons cleared, then fewer mittens lost, then more hits, then fewer own returns. */
export function better(a, b) {
  b = readBest(b);
  if (!b) return true;
  a = readBest(a);
  if (a.moons !== b.moons) return a.moons > b.moons;
  if (a.mittensLost !== b.mittensLost) return a.mittensLost < b.mittensLost;
  if (a.hits !== b.hits) return a.hits > b.hits;
  return a.ownReturns < b.ownReturns;
}

/**
 * A moon's result for its results card, from the duel's 'duelEnd' event (the film's S12
 * builds its card with this too). mittens: what the run has left after this moon.
 */
export function moonResult(index, e, mittens, retry = false) {
  const L = LEVELS[index];
  return {
    index, name: L.name, won: e.won, score: e.score, stats: e.stats, multiBody: L.bodies.length > 1,
    crew: crewOfLevel(L), mittens, retry: !!retry,
  };
}

export class Run {
  /**
   * storage: localStorage-like. upFor(level): the camera "up" angle for a level (depends on
   * the screen's orientation). forceIntro: play the scripted opening even if seen before
   * (once). skipIntro: never play it in this session (?skip); forceIntro wins over it.
   */
  constructor({ storage = null, upFor = (L) => (L.up ? L.up(false) : Math.PI / 2), forceIntro = false, skipIntro = false } = {}) {
    this.storage = storage;
    this.upFor = upFor;
    this.forceIntro = forceIntro;
    this.skipIntro = skipIntro;
    this.events = [];
    this.results = [];
    this.moonIndex = 0;
    this.mittens = MITTENS;
    this.best = readBest(this.load(BEST_KEY));
    this.introDone = !!this.load(INTRO_KEY);
    this.stormBest = readStormBest(storage);     // #79: shown on the title
    this.showTitle();
  }

  load(key) {
    try { const v = this.storage?.getItem(key); return v ? JSON.parse(v) : null; } catch { return null; }
  }

  save(key, value) {
    try { this.storage?.setItem(key, JSON.stringify(value)); } catch { /* private mode: no memory, fine */ }
  }

  emit(type, data = {}) { this.events.push({ type, ...data }); }

  setGame(game) {
    this.game = game;
    // #80: a duel between two players has no bots to drive.
    this.bots = game.versus ? [] : game.bots.map((k, i) => new Bot(game, k, game.player, i));
    this.emit('game', { game });
  }

  showTitle() {
    this.state = 'title';
    this.setGame(new Game({ level: 0, title: true, up: this.upFor(LEVELS[0]) }));
  }

  /** #79: Snowball Storm, the endless mode (storm.js), from the title's second button. */
  startStorm() {
    this.state = 'storm';
    this.setGame(new Storm({ up: this.upFor(STORM_LEVEL) }));
  }

  /** Start (or restart) a run from the first moon. */
  start() {
    this.results = [];
    this.moonIndex = 0;
    this.mittens = MITTENS;
    this.startMoon();
  }

  /**
   * The URL flags after construction, as main.js applies them: moon (1-5) starts straight on
   * that moon, skip starts the run at once. Whether the opening plays is up to the
   * forceIntro/skipIntro options, so ?moon=1&skip and ?skip both start without it.
   */
  boot({ moon = 0, skip = false } = {}) {
    if (moon >= 1 && moon <= LEVELS.length) {
      this.results = [];
      this.mittens = MITTENS;
      this.moonIndex = moon - 1;
      this.startMoon();
    } else if (skip) {
      this.start();
    }
  }

  /**
   * Duel a friend (#80): two players on moon `index`, best of 3, outside the run (no mittens,
   * no best). state 'versus', then 'vsResults' with a 'vsResults' event; next() is a rematch.
   */
  startVersus(index = 0) {
    const L = LEVELS[index];
    this.state = 'versus';
    this.vsMoon = index;
    this.setGame(new Game({ level: index, versus: true, spawns: versusSpawns(L), up: this.upFor(L) }));
  }

  /** retry: the same moon again after losing it: never the opening, no demo throw. */
  startMoon(retry = false) {
    const L = LEVELS[this.moonIndex];
    const intro = !retry && this.moonIndex === 0 && (this.forceIntro || (!this.introDone && !this.skipIntro));
    this.forceIntro = false;
    this.state = 'moon';
    this.retry = retry;
    this.setGame(new Game({ level: this.moonIndex, intro, noDemo: retry, up: this.upFor(L) }));
  }

  /**
   * From the results card: a lost moon is tried again while mittens last, a won one
   * moves on; the finish card after the last moon or the last mitten.
   */
  next() {
    if (this.state === 'vsResults') { this.startVersus(this.vsMoon); return; }
    if (this.state !== 'results') return;
    const r = this.results.at(-1);
    if (r && !r.won) {
      if (this.mittens > 0) this.startMoon(true);
      else this.finish();
    } else if (this.moonIndex + 1 < LEVELS.length) {
      this.moonIndex++;
      this.startMoon();
    } else {
      this.finish();
    }
  }

  totals() {
    const t = {
      moons: 0, mittensLost: 0, mittens: this.mittens, hits: 0, atw: 0, bank: 0, ownReturns: 0, doubleReturns: 0, botReturns: 0, freeReturns: 0,
      played: this.results.length, out: null,
    };
    for (const r of this.results) {
      if (r.won) t.moons++;
      else t.mittensLost++;
      t.hits += r.stats.hits;
      t.atw += r.stats.atw;
      t.bank += r.stats.bank;
      t.ownReturns += r.stats.ownReturns;
      t.doubleReturns += r.stats.doubleReturns || 0;
      t.botReturns += r.stats.botReturns || 0;
      t.freeReturns += r.stats.freeReturns || 0;
    }
    // Out of mittens: the moon the run ended on.
    const last = this.results.at(-1);
    if (this.mittens <= 0 && last && !last.won) t.out = last.name;
    return t;
  }

  finish() {
    this.state = 'finish';
    const t = this.totals();
    const isBest = better(t, this.best);
    const previous = this.best;
    if (isBest) { this.best = { ...t, at: Date.now() }; this.save(BEST_KEY, this.best); }
    this.emit('finish', { totals: t, best: this.best, isBest, previous });
  }

  update(dt) {
    const g = this.game;
    for (const b of this.bots) b.update(dt);
    g.update(dt);
    for (const e of g.events) {
      // #79: in a storm, bots join and leave between waves: each one has its brain.
      if (e.type === 'join' && !this.bots.some((b) => b.kid === e.kid)) this.bots.push(new Bot(g, e.kid, g.player, g.bots.indexOf(e.kid)));
      if (e.type === 'leave') this.bots = this.bots.filter((b) => b.kid !== e.kid);
      if (e.type === 'stormEnd' && this.state === 'storm') {
        const isBest = saveStormBest(this.storage, e.result);
        this.stormBest = readStormBest(this.storage) ?? (isBest ? e.result : this.stormBest);
        this.state = 'stormOver';
        this.emit('stormOver', { result: e.result, best: this.stormBest, isBest });
      }
      if (e.type === 'round') for (const b of this.bots) b.reset();
      // The opening is done with its joke, or when it gave up waiting for one (#58).
      if ((e.type === 'returnToSender' && e.intro) || e.type === 'introDone') { this.introDone = true; this.save(INTRO_KEY, true); }
      if (e.type === 'duelEnd' && this.state === 'moon') {
        if (!e.won) this.mittens = Math.max(0, this.mittens - 1);
        const r = moonResult(this.moonIndex, e, this.mittens, this.retry);
        this.results.push(r);
        this.state = 'results';
        // last: the card's button leads to the finish card (the last moon won, or the last mitten gone).
        const last = e.won ? this.moonIndex === LEVELS.length - 1 : this.mittens === 0;
        this.emit('results', { result: r, last, totals: this.totals() });
      } else if (e.type === 'duelEnd' && this.state === 'versus') {
        this.state = 'vsResults';
        this.emit('vsResults', { result: versusResult(this.vsMoon, LEVELS[this.vsMoon], e) });
      }
      this.events.push(e);
    }
    g.events.length = 0;
  }
}
