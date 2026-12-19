// A run: title -> five moons (a best-of-3 duel each, results card between) -> finish.
// Pure logic: no DOM, no three.js. `storage` is localStorage or any { getItem, setItem }.
import { Game } from './game.js';
import { crewOfLevel } from './crew.js';
import { Bot } from './bots.js';
import { LEVELS } from './levels.js';

const BEST_KEY = 'rts-best';
const INTRO_KEY = 'rts-intro-done';

/** Orders two results: more moons won first, then more hits, then fewer own returns. */
export function better(a, b) {
  if (!b) return true;
  if (a.moons !== b.moons) return a.moons > b.moons;
  if (a.hits !== b.hits) return a.hits > b.hits;
  return a.ownReturns < b.ownReturns;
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
    this.best = this.load(BEST_KEY);
    this.introDone = !!this.load(INTRO_KEY);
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
    this.bots = game.bots.map((k, i) => new Bot(game, k, game.player, i));
    this.emit('game', { game });
  }

  showTitle() {
    this.state = 'title';
    this.setGame(new Game({ level: 0, title: true, up: this.upFor(LEVELS[0]) }));
  }

  /** Start (or restart) a run from the first moon. */
  start() {
    this.results = [];
    this.moonIndex = 0;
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
      this.moonIndex = moon - 1;
      this.startMoon();
    } else if (skip) {
      this.start();
    }
  }

  startMoon() {
    const L = LEVELS[this.moonIndex];
    const intro = this.moonIndex === 0 && (this.forceIntro || (!this.introDone && !this.skipIntro));
    this.forceIntro = false;
    this.state = 'moon';
    this.setGame(new Game({ level: this.moonIndex, intro, up: this.upFor(L) }));
  }

  /** From the results card: on to the next moon, or the finish card after the last. */
  next() {
    if (this.state !== 'results') return;
    if (this.moonIndex + 1 < LEVELS.length) {
      this.moonIndex++;
      this.startMoon();
    } else {
      this.finish();
    }
  }

  totals() {
    const t = { moons: 0, hits: 0, atw: 0, bank: 0, ownReturns: 0, doubleReturns: 0, botReturns: 0, played: this.results.length };
    for (const r of this.results) {
      if (r.won) t.moons++;
      t.hits += r.stats.hits;
      t.atw += r.stats.atw;
      t.bank += r.stats.bank;
      t.ownReturns += r.stats.ownReturns;
      t.doubleReturns += r.stats.doubleReturns || 0;
      t.botReturns += r.stats.botReturns || 0;
    }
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
      if (e.type === 'round') for (const b of this.bots) b.reset();
      if (e.type === 'returnToSender' && e.intro) { this.introDone = true; this.save(INTRO_KEY, true); }
      if (e.type === 'duelEnd' && this.state === 'moon') {
        const L = LEVELS[this.moonIndex];
        const r = { index: this.moonIndex, name: L.name, won: e.won, score: e.score, stats: e.stats, multiBody: L.bodies.length > 1, crew: crewOfLevel(L) };
        this.results.push(r);
        this.state = 'results';
        this.emit('results', { result: r, last: this.moonIndex === LEVELS.length - 1, totals: this.totals() });
      }
      this.events.push(e);
    }
    g.events.length = 0;
  }
}
