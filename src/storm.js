// Snowball Storm (#79): the endless mode, from the title's second button. Pure logic, no DOM:
// runs under node (tools/storm-check.mjs).
//
// One moon (Pebble at night), you against waves of bots: Mabel, then Dex, then Pip and
// Mabel again, and so on (STORM.waves: one bot a wave at first, then two, then three); a bot
// back for another go wears a new hat (HATS). A wave is cleared when every bot in it is down,
// and the next one comes in. A snowball on you costs a mitten (STORM.mittens) and the wave
// starts again without the bots you already knocked out; the last mitten ends the storm.
//
// The halo never clears: every snowball that laps without hitting anyone rises into it as in
// a duel (Game.liftSurvivor), and what is still in orbit when a wave starts rises too
// (Game.startRound), up to STORM.ringMax (a duel's cap is MAX_RING). A jump into it brings a
// ball down, as in a duel.
//
// Score: every bot knocked out is worth the combo, 1 to start. A trick hit of yours (Around
// the World; Moon Bank on a moon with a second body, which the storm's isn't) raises the
// combo by one first; a mitten lost puts it back to 1.
import { Game, makeKid } from './game.js';
import { LEVELS } from './levels.js';
import { CREW } from './crew.js';

const UP = Math.PI / 2;

export const STORM = {
  mittens: 3,
  ringMax: 40,                   // balls in orbit, the halo included (a duel's: MAX_RING)
  maxBalls: 64,                  // balls in the air at all (a duel's: MAX_BALLS)
  order: ['mabel', 'dex', 'pip'],
  waves: [1, 1, 2, 2, 3],        // bots per wave; the last number from then on
  // Where a wave's bots stand: radians from the player's spot, round the moon.
  slots: [Math.PI, Math.PI - 1.4, Math.PI + 1.4],
  diff: 0.1,                     // the bots' difficulty in wave 1 (Pebble's duel: 0.4)...
  rise: 0.06,                    // ...this much more each wave...
  maxDiff: 0.7,                  // ...up to this
  combo: ['AROUND THE WORLD', 'MOON BANK'],   // your trick hits that raise the combo
};

/** Hats for the bots' second, third... go (the first is their own colour, crew.js). */
export const HATS = [0xff5fa2, 0x5fe0ff, 0xf4f4f4, 0xff8a3d];

/** Pebble at night: the same moon, props and lap, under a black sky. */
export const STORM_LEVEL = {
  ...LEVELS[0],
  id: 'storm', name: 'Snowball Storm', intro: false, demo: null, crew: [],
  spawns: [{ role: 'player', body: 0, a: UP }],
  diff: STORM.diff,
  gentle: 0,          // #78: Pebble's gentle opening is a duel's: a storm's waves play straight
  freeReturns: 'first',  // #102: as on the moons, the storm's first own return is free (Game.freeReturn)
  look: {
    snow: [0xe9effb], rim: 0x8fb4ff, glow: 0x2a4f9a,
    sky: [0x01030a, 0x060c22],
    aurora: { colors: [0x3f7fff, 0x7f5fff], opacity: 0.16 },
  },
};

/**
 * #86: where main.js shows the DUCK! cue for your own ball coming back (Game.ownReturn, #78):
 * on a run's moons and in Snowball Storm, the same cue. Not in Duel a friend (two players:
 * one cue over one kid would be one player's) nor on the title.
 */
export const duckCueOn = (runState) => runState === 'moon' || runState === 'storm';

const BEST_KEY = 'rts-storm-best';

/** The saved storm best ({ points, ... }) from a localStorage-like store, or null. */
export function readStormBest(storage) {
  try {
    const v = JSON.parse(storage?.getItem(BEST_KEY) || 'null');
    return v && Number.isFinite(v.points) ? v : null;
  } catch { return null; }
}

/** Saves `result` as the storm best if it scored and beats the saved one; true if it did (#102: never a 0). */
export function saveStormBest(storage, result) {
  if (!(result.points > 0)) return false;
  const best = readStormBest(storage);
  if (best && best.points >= result.points) return false;
  try { storage?.setItem(BEST_KEY, JSON.stringify({ ...result, at: Date.now() })); } catch { /* private mode */ }
  return true;
}

/** Bots in wave w (1-based). */
export const waveSize = (w) => STORM.waves[Math.min(w, STORM.waves.length) - 1];

export class Storm extends Game {
  /** opts.up: the camera's "up" angle (as for a duel). */
  constructor(opts = {}) {
    super({ up: opts.up, level: 0, def: STORM_LEVEL });
  }

  // Game's constructor starts a duel with its name card: the storm starts its first wave.
  startCard() {
    this.storm = true;
    this.ringMax = STORM.ringMax;
    this.maxBalls = STORM.maxBalls;
    this.mittens = STORM.mittens;
    this.points = 0;            // the score
    this.knocked = 0;           // bots knocked out
    this.combo = 1;
    this.bestCombo = 1;
    this.wave = 0;
    this.waveT = 0;             // s of play in this wave (bots.js reads it as roundElapsed)
    this.clock = 0;             // s since the storm started
    this.haloPeak = 0;
    this.nextBot = 0;           // index into the order of bots, round and round
    this.nextWave();
  }

  /** Bots' difficulty: low for the first wave (a newcomer must beat it), rising per wave. */
  get difficulty() { return Math.min(STORM.maxDiff, STORM.diff + STORM.rise * (this.wave - 1)); }

  get roundElapsed() { return this.waveT; }

  /** A bot joins: the next in the order, at slot `slot`, in a new hat after its first go. */
  join(slot) {
    const i = this.nextBot++, persona = STORM.order[i % STORM.order.length], go = Math.floor(i / STORM.order.length);
    const k = makeKid({ name: CREW[persona].name, body: 0 });
    k.persona = persona;
    k.spawn = { role: 'bot', body: 0, a: UP + STORM.slots[slot] };
    k.style = go ? { ...CREW[persona].style, accent: HATS[(go - 1) % HATS.length] } : null;
    this.kids.push(k);
    this.bots.push(k);
    this.bot = this.bots[0];
    this.emit('join', { kid: k, wave: this.wave });
  }

  /** Bots knocked out leave the moon (between waves, or when you lose a mitten). */
  clearDown() {
    for (const k of this.bots.filter((b) => b.ko)) {
      this.kids.splice(this.kids.indexOf(k), 1);
      this.bots.splice(this.bots.indexOf(k), 1);
      this.emit('leave', { kid: k });
    }
    this.bot = this.bots[0] || null;
  }

  nextWave() {
    this.wave++;
    const n = waveSize(this.wave);
    for (let s = 0; s < n; s++) this.join(s);
    this.emit('wave', { wave: this.wave, bots: n });
    this.startRound();
  }

  /** As a duel's round, with no clock: a wave lasts until it is cleared or you are hit. */
  startRound() {
    super.startRound();
    this.roundT = Infinity;
    this.waveT = 0;
  }

  /** A bot down scores the combo (a trick hit of yours raises it first). */
  onHit(ball, kid) {
    const live = this.state === 'play' && !kid.isPlayer;
    const drop = !!ball.dropped;
    super.onHit(ball, kid);
    if (!live) return;
    let trick = null;
    for (let i = this.events.length - 1; i >= 0; i--) if (this.events[i].type === 'hit') { trick = this.events[i].trick; break; }
    if (!drop && ball.owner.isPlayer && STORM.combo.includes(trick)) this.combo++;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.knocked++;
    this.points += this.combo;
    this.emit('stormKo', { kid, trick, gain: this.combo, combo: this.combo, points: this.points });
  }

  endRound(won, reason, cause = null) {
    if (this.state !== 'play') return;
    super.endRound(won, reason, cause);
    if (won === false) {
      this.mittens = Math.max(0, this.mittens - 1);
      this.combo = 1;
      this.emit('mitten', { left: this.mittens });
    }
  }

  afterRound() {
    if (this.mittens <= 0) {
      // #102: no liftRing here (a duel's end does): the halo the card reports is the one you
      // played under, and it doesn't grow on the HUD after the storm is over.
      this.notePeak();
      this.setState('done');
      this.stats.ring = this.ringCount();
      this.emit('stormEnd', { result: this.result() });
      return;
    }
    this.clearDown();
    if (!this.bots.length) this.nextWave();
    else this.startRound();
  }

  /** The storm's numbers for its end card and its best. */
  result() {
    return {
      points: this.points, knocked: this.knocked, wave: this.wave, combo: this.bestCombo,
      halo: this.haloPeak, time: Math.round(this.clock), atw: this.stats.atw, haloDrops: this.stats.haloDrops,
    };
  }

  update(realDt) {
    super.update(realDt);
    const dt = Math.min(Math.max(0, realDt) || 0, 0.1);
    if (this.state === 'done') return;
    this.clock += dt;
    if (this.state === 'play') this.waveT += dt * this.timeScale;
    this.notePeak();
  }

  /** The halo's biggest yet (#102: also taken on the frame the storm ends). */
  notePeak() {
    const h = this.haloCount();
    if (h > this.haloPeak) this.haloPeak = h;
  }
}
