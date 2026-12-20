// DOM overlay: hint line, postal stamps, score, timer, power meter, buttons.
import { BAND_U } from './throwcurve.js';
import { HALO_FROM } from './game.js';
import { VS_PLAYERS, controlRows, versusRows } from './versus.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
/** The orbit band as the nudge shows it: where the throw curve puts a flat throw's band. */
const BAND_DEMO = BAND_U;
export const RING_HINT_MS = 4500;
/**
 * #74: the ring counter (and its first-time line) is the duel's: in the opening, the bot's
 * demo ball or your own lap would bring "snowballs still in orbit: the halo" up beside "Watch
 * Mabel, or throw to skip". main.js shows this count.
 */
export const ringOf = (g) => (g.state === 'intro' || g.state === 'joke' || haloLater(g) ? 0 : g.ringCount());
/**
 * #90: round 1 of a run's moon builds no halo (game.js HALO_FROM: a ball that gets round puffs
 * away), so "ring N" and "snowballs still in orbit: the halo" would promise one that never
 * comes. A storm and a duel have theirs from round 1.
 */
export const haloLater = (g) => !g.storm && !g.versus && g.round < HALO_FROM;
/** #64: ms a stamp's spot follows the kids (it lands in 280); then it holds still. */
export const STAMP_SETTLE = 350;
/** #78: the cue over your kid when your own ball is coming back for you, and how to duck. */
/** #90: the key line says how: "press S or ↓", "hold ▼ button" (render.js duckCueBox sizes it). */
export const DUCK_CUE = { word: 'DUCK!', keys: 'press S or ↓', touch: 'hold ▼ button' };

/** True if this browser has seen `key` before; marks it seen (no storage: never seen). */
function seen(key) {
  try {
    if (localStorage.getItem(key)) return true;
    localStorage.setItem(key, '1');
  } catch { /* private mode, node: show it */ }
  return false;
}

/** "vs ● Mabel & ● Dex", each dot in that kid's parka colour. crew: [{ name, color }]. */
export function vsLine(crew = []) {
  if (!crew.length) return '';
  const names = crew.map((c) => `<span class="vs-kid"><span class="vs-dot" style="background:${hex(c.color)}"></span>${esc(c.name)}</span>`);
  return `vs ${names.length > 1 ? `${names.slice(0, -1).join(', ')} &amp; ${names.at(-1)}` : names[0]}`;
}

/**
 * A name card's lines as text (#58): { num, name, vs, dots, mittens, skip }, for the card
 * itself and for Renderer.cardSpot (render.js cardBox sizes the card from them).
 */
export function cardLines(name, n, total, crew = [], mittens = null, retry = false, demo = false, touch = false, duel = false) {
  const names = crew.map((c) => c.name);
  if (duel) return { num: DUEL_NUM, name, vs: `${VS_PLAYERS[0].name} vs ${VS_PLAYERS[1].name}`, dots: 2, mittens: false, skip: 'press a key to skip' };
  return {
    num: `${n} / ${total}${retry ? ' · TRY AGAIN' : ''}`,
    name,
    vs: names.length ? `vs ${names.length > 1 ? `${names.slice(0, -1).join(', ')} & ${names.at(-1)}` : names[0]}` : '',
    dots: names.length,
    mittens: mittens != null,
    skip: `${demo ? 'watch the throw · ' : ''}${touch ? 'tap' : 'click or press a key'} to skip`,
  };
}

/** The run's lives as a row of mittens: `left` filled, the lost ones as empty outlines. */
export function mittenRow(left, max = 3) {
  const m = [];
  for (let i = 0; i < max; i++) m.push(`<span class="mitten${i < left ? '' : ' gone'}"></span>`);
  return `<span class="mittens" role="img" aria-label="${left} of ${max} mittens left">${m.join('')}</span>`;
}

/** Text for a mitten count: "1 mitten", "2 mittens". */
export const mittensText = (n) => `${n} mitten${n === 1 ? '' : 's'}`;

/** The results card's button: a won moon moves on, a lost one is tried again, the last card finishes. */
export function resultsButton(r, last) {
  if (last) return 'Finish';
  return r.won ? 'Next moon' : 'Try again';
}

/** The finish card's best line, or '' when this run is the best. */
export function bestLine(best, isBest, total) {
  if (isBest) return 'New best!';
  if (!best) return '';
  return `Best: ${best.moons} / ${total} moons, ${mittensText(best.mittensLost || 0)} lost, ${best.hits} hits`;
}

/** #79: the storm's score row: "● 12 ×2" and its mittens (style.css #score .st-*). */
export const stormRow = (s) => `<span class="dot red"></span><span class="st-pts">${s.points}</span>` +
  `<span class="st-combo${s.combo > 1 ? ' on' : ''}">×${s.combo}</span>${mittenRow(s.mittens)}`;

/** #79: the storm best, as the title and the end card say it. */
export const stormBestLine = (b) => `Storm best: ${b.points} point${b.points === 1 ? '' : 's'}, wave ${b.wave}`;

/** Trick shots: stamp colour class and the line under the stamp. */
export const TRICKS = {
  'AROUND THE WORLD': { cls: 't-atw', sub: (i) => (i.laps >= 1.85 ? `${Math.floor(i.laps + 0.15)} LAPS` : 'ONE FULL LAP') },
  'MOON BANK': { cls: 't-bank', sub: 'OFF THE OTHER MOON' },
  'RETURN TO SENDER': { cls: 't-rts', sub: (i) => (i.isPlayer ? 'YOUR OWN BALL' : 'THEIR OWN BALL') },
  'DOUBLE RETURN': { cls: 't-double', sub: 'TWICE AROUND. TWICE.' },
  // #64: the halo deciding a knockout reads as the halo, and says on whom it came down.
  'HALO DROP': { cls: 't-halo', text: 'THE HALO!', sub: (i) => (i.isPlayer ? 'IT CAME DOWN ON YOU' : `IT CAME DOWN ON ${String(i.name || 'THEM').toUpperCase()}`) },
};
/** #96: the line under your own return's stamp when it scored nothing (Game.freeReturn). */
export const FREE_SUB = { pebble: 'FREE ON PEBBLE', first: 'FIRST ONE’S FREE' };

// ---------------------------------------------------------------- Duel a friend (#80)

export const DUEL_NUM = 'DUEL · BEST OF 3';
const pDot = (i) => `<span class="vs-kid"><span class="vs-dot" style="background:${hex(VS_PLAYERS[i].parka)}"></span>${VS_PLAYERS[i].name}</span>`;
/** "● P1 vs ● P2", each dot in that player's parka colour. */
export const duelVsLine = () => `${pDot(0)} vs ${pDot(1)}`;

/**
 * A trick's stamp line in a duel, naming the players: kid, the one it hit; thrower, whose
 * ball it was (both names). "P1'S OWN BALL", "P2 · ONE FULL LAP", "IT CAME DOWN ON P1".
 */
export function duelTrickSub(name, i) {
  const t = TRICKS[name];
  if (name === 'RETURN TO SENDER') return `${i.kid}’S OWN BALL`;
  if (name === 'DOUBLE RETURN') return `${i.kid}: TWICE AROUND. TWICE.`;
  if (name === 'HALO DROP') return `IT CAME DOWN ON ${i.kid}`;
  const sub = typeof t?.sub === 'function' ? t.sub(i) : t?.sub || '';
  return `${i.thrower} · ${sub}`;
}

/**
 * The controls card's inside (#80), shown before a duel's first round: the moon picker
 * (button i: moon i, `picked` pressed) and each player's keys (versus.js controlRows).
 */
export function controlsCardHtml(moons, picked = 0) {
  const pick = moons.map((n, i) => `<button class="moon-pick" data-moon="${i}" aria-pressed="${i === picked}">${esc(n)}</button>`).join('');
  const col = (i) => `<div class="vs-col p${i + 1}"><div class="vs-head">${pDot(i)}</div><table class="vs-keys">${
    controlRows(i).map(([what, keys]) => `<tr><td>${esc(what)}</td><td>${esc(keys)}</td></tr>`).join('')}</table></div>`;
  return `
      <div class="card-num">${DUEL_NUM}</div>
      <div class="card-title">Duel a friend</div>
      <div class="vs-moons" role="group" aria-label="Moon">${pick}</div>
      <div class="vs-cols">${col(0)}${col(1)}</div>
      <div class="vs-note">Your own miss can come round for you too.</div>`;
}

/**
 * #68: how each side's points were scored, in short plain rows a stranger can read: one
 * row per way a round was won, only the ways that happened, each side adding up to its
 * score (Game.stats.points and .lost: the knockout that ended each round). Round 5's card
 * read "Their 2: 0 hits, 2 your own snowballs, 0 halo" beside "Their own snowballs 0".
 * { you: { head, rows }, them: { head, rows } }, rows [label, count, class].
 */
export const POINT_LABELS = {
  you: { hits: 'You hit them', own: 'Their own snowball got them', halo: 'The halo fell on them' },
  them: { hits: 'They hit you', own: 'Your own snowball got you', halo: 'The halo fell on you' },
};
export function scoreRows(score, s) {
  const side = (who, total, p = {}) => ({
    head: `${who === 'you' ? 'You' : 'They'} scored ${total}`,
    rows: ['hits', 'own', 'halo'].filter((k) => p[k] > 0).map((k) => [POINT_LABELS[who][k], p[k], `point-row${k === 'halo' ? ' t-halo' : ''}`]),
  });
  return { you: side('you', score.player, s.points), them: side('them', score.bot, s.lost) };
}

/**
 * Trick rows for a results or finish card: [label, value, stamp class]. Around the
 * World always; the rest only when they happened (Moon Bank also on two-moon duels).
 */
export function trickRows(s, multiBody = false) {
  const rows = [['Around the World', s.atw || 0, 't-atw']];
  if (s.bank || multiBody) rows.push(['Moon Bank', s.bank || 0, 't-bank']);
  if (s.botReturns) rows.push(['Bots returned to sender', s.botReturns, 't-rts']);
  if (s.doubleReturns) rows.push(['Double Returns taken', s.doubleReturns, 't-double']);
  // #96: your own returns that cost you nothing (all of them on Pebble, a duel's first elsewhere).
  if (s.freeReturns) rows.push(['Own returns, no point to them', s.freeReturns, 't-rts']);
  if (s.haloDrops) rows.push(['Halo drops', s.haloDrops, 't-halo']);
  return rows;
}

const statRow = ([k, v, cls]) => (cls?.startsWith('point-row')
  ? `<tr class="${cls}"><td>${k}</td><td>${v}</td></tr>`
  : `<tr${cls ? ` class="trick-row ${cls}"` : ''}><td>${cls ? '<span class="mini-stamp"></span>' : ''}${k}</td><td>${v}</td></tr>`);


export class UI {
  constructor() {
    this.hintEl = $('hint');
    this.stampEl = $('stamp');
    this.scoreEl = $('score');
    this.timerEl = $('timer');
    this.meterEl = $('meter');
    this.meterFill = $('meter-fill');
    this.meterBand = $('meter-band');
    this.muteBtn = $('mute');
    this.btnLeft = $('btn-left');
    this.btnRight = $('btn-right');
    this.btnJump = $('btn-jump');
    this.btnDuck = $('btn-duck');
    this.splash = $('splash');
    this.titleEl = $('title-ui');
    this.startBtn = $('start');
    this.namecardEl = $('namecard');
    this.cardEl = $('card');
    this.hudEl = $('hud');
    this.stampTimer = 0;
    this.hintW = 0;
    this.stampPri = 0; this.stampUntil = 0; this.stampQueued = 0;
    this.cardTimer = 0;
    this.cardOpen = false;
    this.onStart = null;
    this.onNext = null;
    this.onAgain = null;
    this.startBtn.addEventListener('click', (e) => { e.stopPropagation(); this.onStart?.(); });
    // #96: the tagline's plate sits over the moon a tap on the screen would start from: a tap
    // on it starts too (it took the tap and did nothing on a phone).
    this.titleEl?.querySelector?.('.newton')?.addEventListener('click', (e) => { e.stopPropagation(); this.onStart?.(); });
    // #79: Snowball Storm, one click from the title.
    this.onStorm = null;
    this.stormBtn = $('storm');
    this.stormBtn?.addEventListener('click', (e) => { e.stopPropagation(); this.onStorm?.(); });
    // #80: Duel a friend opens the controls card.
    this.onDuel = null;
    this.duelBtn = $('duel');
    this.duelBtn?.addEventListener('click', (e) => { e.stopPropagation(); this.onDuel?.(); });
    const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', coarse);
    // #80: Duel a friend needs a keyboard: hidden where no pointer is fine (a phone, a tablet).
    // A touch laptop has a mouse or trackpad too, and keeps it.
    document.body.classList.toggle('no-keys', !window.matchMedia('(any-pointer: fine)').matches && coarse);
    this.startBtn.textContent = coarse ? 'Tap to start' : 'Click to start';
  }

  ready() {
    this.splash.classList.add('gone');
    setTimeout(() => this.splash.remove(), 900);
  }

  /** The hint line; hintW is its width in px while it shows (0 when hidden), for the name tags. */
  hint(text) {
    this.hintOn = !!text;
    if (!text) { this.hintEl.classList.remove('show'); this.hintW = 0; return; }
    // #74: one hint at a time: a new hint line ends the ring's first-time line.
    if (this.ringHintOn) {
      clearTimeout(this.ringHintTimer);
      this.scoreEl.querySelector('.ring')?.classList.remove('hint');
      this.ringHintEl?.classList.remove('show');
      this.ringHintOn = false;
      this.ringHintUntil = 1;     // (it has had its turn)
    }
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('show');
    this.hintW = this.hintEl.offsetWidth;
    this.hintEl.classList.add('show');
  }

  /**
   * A postal-stamp style slam. kind: 'big' | 'small' | 'info' (plus extra classes).
   * One stamp at a time: a stamp with a lower priority than the one showing waits
   * until it has gone (only the latest waits), so a trick is never cut off by
   * "ROUND 2".
   */
  stamp(text, kind = 'big', ms = 2200, sub = '', priority = 0) {
    const now = performance.now();
    if (priority < this.stampPri && now < this.stampUntil) {
      clearTimeout(this.stampQueued);
      this.stampQueued = setTimeout(() => this.stamp(text, kind, ms, sub, priority), this.stampUntil - now);
      return;
    }
    this.stampPri = priority;
    this.stampUntil = now + ms;
    const el = this.stampEl;
    el.className = '';
    el.innerHTML = '';
    const main = document.createElement('div');
    main.className = 'stamp-main';
    main.textContent = text;
    el.appendChild(main);
    if (sub) {
      const s = document.createElement('div');
      s.className = 'stamp-sub';
      s.textContent = sub;
      el.appendChild(s);
    }
    el.style.setProperty('--tilt', `${(Math.random() * 8 - 10).toFixed(1)}deg`);
    el.style.setProperty('--stamp-scale', '1');      // (stampSpot may shrink it, #74)
    void el.offsetWidth;
    el.className = `show ${kind}`;
    clearTimeout(this.stampTimer);
    this.stampTimer = setTimeout(() => el.classList.add('out'), ms);
    // #64: main.js places it clear of the kids (render.js stampSpot) while it lands.
    this.stampNow = { text, sub, kind, at: now, until: now + ms };
  }

  /** The stamp still landing (its spot follows the kids for its first STAMP_SETTLE ms), or null. */
  stampLanding(now = performance.now()) {
    const s = this.stampNow;
    return s && !/\binfo\b/.test(s.kind) && now - s.at < STAMP_SETTLE ? s : null;
  }

  /** #64: the stamp's spot in px (style.css #stamp: left/top var(--stamp-x/y)). */
  setStampSpot(x, y, scale = 1) {
    this.stampEl.style.setProperty('--stamp-x', `${x.toFixed(1)}px`);
    this.stampEl.style.setProperty('--stamp-y', `${y.toFixed(1)}px`);
    this.stampEl.style.setProperty('--stamp-scale', String(scale));   // #74: smaller with no room
  }

  /** ROUND N (over RING OF N) and GO! (#58): the small banner in the top-left corner, for ms. */
  banner(text, sub = '', ms = 1200, night = false) {
    const el = (this.bannerEl ||= $('banner'));
    if (!el) return;
    // #96: a storm's banner (WAVE N over HALO OF N) sits on the night sky, darker than its
    // plate: an ice rule round the plate and a full-white line under it (style.css #banner.night).
    el.classList.toggle('night', night);
    el.querySelector('.b-main').textContent = text;
    el.querySelector('.b-sub').textContent = sub;
    el.classList.add('show');
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => el.classList.remove('show'), ms);
  }

  /** #64: the banner steps out of the way of the aim you hold (render.js bannerTucked). */
  bannerTuck(on) {
    if (on === this.bannerTucked) return;
    this.bannerTucked = on;
    (this.bannerEl ||= $('banner'))?.classList.toggle('tucked', on);
  }

  /** A trick shot's stamp, in its own colour, with a short line under it. */
  trick(name, info = {}) {
    const t = TRICKS[name];
    if (!t) return;
    // #80: in a duel the line names the players (info.duel: { kid, thrower } names).
    const sub = info.duel ? duelTrickSub(name, { ...info, ...info.duel }) : FREE_SUB[info.free] || (typeof t.sub === 'function' ? t.sub(info) : t.sub);
    this.stamp(t.text || name, `big trick ${t.cls}`, 1900, sub, 2);
  }

  /** A short speech bubble; `place` moves its tail to a screen point every frame. */
  bubble(text, color = 0xffffff, ms = 1800) {
    const el = (this.bubbleEl ||= $('bubble'));
    el.textContent = text;
    el.style.setProperty('--edge', hex(color));
    el.className = '';
    void el.offsetWidth;
    el.className = 'show';
    clearTimeout(this.bubbleTimer);
    this.bubbleTimer = setTimeout(() => { el.className = ''; this.bubbleOn = false; }, ms);
    this.bubbleOn = true;
  }

  /** The bubble's size in px (for render.js bubbleSpot). */
  bubbleSize() {
    const el = this.bubbleEl;
    return { w: el?.offsetWidth || 120, h: el?.offsetHeight || 32 };
  }

  /**
   * The bubble at s = { x, y, tail } (render.js bubbleSpot, #64: clear of every kid): x its
   * centre, y its tail's tip, tail the tail's offset from the centre.
   */
  placeBubble(s) {
    const el = this.bubbleEl;
    if (!el || !this.bubbleOn) return;
    el.style.left = `${s.x}px`;
    el.style.top = `${s.y}px`;
    el.style.setProperty('--tail', `${s.tail}px`);
  }

  hideBubble() {
    clearTimeout(this.bubbleTimer);
    if (this.bubbleEl) this.bubbleEl.className = '';
    this.bubbleOn = false;
  }

  /**
   * #78: your own ball is coming back for you (Game.ownReturn): DUCK! over your kid, with the
   * key (or, on touch, the button) that does it. at: { x, y } in px (the word's bottom
   * centre), or null to hide it.
   */
  duckCue(at) {
    const el = (this.duckEl ||= $('duck-cue'));
    if (!el) return;
    const on = !!at;
    if (on && !this.duckOn) {
      const touch = document.body.classList.contains('touch');
      el.querySelector('.dc-word').textContent = DUCK_CUE.word;
      el.querySelector('.dc-key').textContent = touch ? DUCK_CUE.touch : DUCK_CUE.keys;
    }
    if (on !== this.duckOn) el.classList.toggle('show', on);
    this.duckOn = on;
    if (on) { el.style.left = `${at.x.toFixed(1)}px`; el.style.top = `${at.y.toFixed(1)}px`; }
  }

  /**
   * The score, and with two bots one blue dot each: a knocked-out bot's dot goes hollow on
   * the hit's frame (#54), so a knockout that doesn't end the round still shows at once.
   * down: per bot, knocked out this round.
   */
  score(s, down = null) {
    const dots = down && down.length > 1 ? down.map((d) => `<span class="dot blue${d ? ' out' : ''}"></span>`).join('') : '<span class="dot blue"></span>';
    this.scoreEl.innerHTML = `<span class="dot red"></span>${s.player}<span class="sep">:</span>${s.bot}${dots}` +
      `<span class="ring" title="Snowballs still in orbit: the halo"><span class="ring-o"></span><span class="ring-l">ring</span><span class="ring-n"></span></span>`;
    this.ringN = -1;
    this.scoreText = `${s.player}:${s.bot}`;
    this.scoreDown = down ? down.filter(Boolean).length : 0;
    this.scoreEl.classList.add('show');
  }

  /**
   * The faint ring readout next to the score, "○ ring N": snowballs in orbit (touches the
   * DOM only on change). #64: the first time it shows (once per browser), a line beside it
   * says what it is for RING_HINT_MS.
   */
  ring(n) {
    // #74: one hint at a time: the ring's first-time line waits while the hint line is up.
    const waiting = n > 0 && !this.ringHintUntil && !!this.hintOn;
    if (n === this.ringN && !(this.ringWaited && !waiting)) return;
    this.ringN = n;
    this.ringWaited = waiting;
    const el = this.scoreEl.querySelector('.ring');
    if (!el) return;
    el.querySelector('.ring-n').textContent = n;
    el.classList.toggle('on', n > 0);
    const now = performance.now();
    if (n > 0 && !waiting && !this.ringHintUntil && !seen('rts-ring-hint')) this.ringHintUntil = now + RING_HINT_MS;
    const hint = now < (this.ringHintUntil || 0);
    el.classList.toggle('hint', hint);
    // #68: the line is its own element under the timer (#ring-hint), not beside the ring.
    const line = (this.ringHintEl ||= $('ring-hint'));
    line?.classList.toggle('show', hint);
    this.ringHintOn = hint;
    if (hint) {
      clearTimeout(this.ringHintTimer);
      this.ringHintTimer = setTimeout(() => {
        this.scoreEl.querySelector('.ring')?.classList.remove('hint');
        line?.classList.remove('show');
        this.ringHintOn = false;
      }, this.ringHintUntil - now);
    }
  }

  /**
   * #79: Snowball Storm's HUD, s = { points, combo, mittens, halo }: "● 12 ×2" and the
   * mittens left in the score's place, "◯ halo 14" in the timer's (a wave has no clock).
   * Touches the DOM only on change.
   */
  storm(s) {
    const key = `${s.points}|${s.combo}|${s.mittens}`;
    if (key !== this.stormKey) {
      this.stormKey = key;
      this.scoreEl.innerHTML = stormRow(s);
      this.scoreEl.classList.add('show');
      this.ringN = -1;
    }
    if (s.halo !== this.stormHalo) {
      this.stormHalo = s.halo;
      this.timerEl.innerHTML = `<span class="st-halo" title="Snowballs still in orbit: the halo"><span class="ring-o"></span>halo ${s.halo}</span>`;
    }
    this.timerEl.classList.add('show', 'storm');
    this.timerEl.classList.remove('low');
  }

  /** Leaving a storm: the score and the timer are the duel's again. */
  stormOff() {
    if (this.stormKey === undefined && this.stormHalo === undefined) return;
    this.stormKey = this.stormHalo = undefined;
    this.timerEl.classList.remove('storm');
    this.timerEl.textContent = '';
  }

  /** #79: the storm best under the title's buttons ('' when there is none yet). */
  stormBest(best) {
    const el = (this.stormBestEl ||= $('storm-best'));
    if (el) el.textContent = best ? stormBestLine(best) : '';
  }

  /** #79: the storm's end: its score, what it took, the best; the button goes again. */
  stormOver(r, best, isBest) {
    const rows = [
      ['Bots knocked out', r.knocked], ['Waves reached', r.wave], ['Best combo', `×${r.combo}`],
      ['Halo at its biggest', `${r.halo} snowball${r.halo === 1 ? '' : 's'}`], ['Around the World', r.atw || 0, 't-atw'],
    ];
    if (r.haloDrops) rows.push(['Halo drops', r.haloDrops, 't-halo']);
    this.openCard(`
      <div class="card-num">SNOWBALL STORM</div>
      <div class="card-title">Out of mittens</div>
      <div class="card-stamp won">${r.points} POINT${r.points === 1 ? '' : 'S'}</div>
      <table class="stats">${rows.map(statRow).join('')}</table>
      <div class="best">${isBest ? 'New best!' : best ? stormBestLine(best) : ''}</div>`,
    'Storm again', () => this.onStorm?.());
    // ...and a way back to the title (and the run).
    const back = document.createElement('button');
    back.className = 'go alt';
    back.textContent = 'Title';
    back.addEventListener('click', (e) => { e.stopPropagation(); this.onTitle?.(); });
    this.cardEl.appendChild(back);
  }

  timer(t, visible) {
    this.timerEl.classList.toggle('show', visible);
    if (!visible) return;
    const s = Math.ceil(t);
    if (this.timerEl.textContent !== String(s)) this.timerEl.textContent = s;
    this.timerEl.classList.toggle('low', s <= 10);
  }

  /**
   * frac in 0..1; band = [lo, hi] fractions or null (the "goes all the way round" zone).
   * wait: greyed, the throw can't go yet (it will be held and thrown when it can).
   * A refusal from meterNo() keeps the meter up until it has been read.
   * ref: the band is the flat throw's (this direction has none), drawn dashed.
   */
  meter(visible, frac = 0, band = null, outcome = 'land', wait = false, ref = false, reload = null) {
    const no = performance.now() < (this.meterNoUntil || 0);
    if (!no && this.meterEl.classList.contains('no')) this.meterEl.classList.remove('no');
    const demo = !!this.nudgeOn && !visible;
    this.meterEl.classList.toggle('show', visible || no || demo);
    this.meterEl.classList.toggle('demo', demo);
    if (demo) { this.showBand(BAND_DEMO, true); return; }
    if (!visible) return;
    this.meterEl.classList.toggle('wait', wait);
    this.reload(reload);
    this.meterFill.style.width = `${(frac * 100).toFixed(1)}%`;
    this.meterFill.dataset.outcome = outcome;
    this.showBand(band, ref);
  }

  showBand(band, ref) {
    this.meterBand.classList.toggle('ref', !!ref);
    if (band) {
      this.meterBand.style.display = 'block';
      this.meterBand.style.left = `${(band[0] * 100).toFixed(1)}%`;
      this.meterBand.style.width = `${((band[1] - band[0]) * 100).toFixed(1)}%`;
    } else {
      this.meterBand.style.display = 'none';
    }
  }

  /**
   * The reload on the meter (#54): reload = { ready 0..1, left, max } or null. A thin bar
   * under the meter fills as the reload runs; one pip per ball you may still have in the
   * air (hollow ones are flying).
   */
  reload(r) {
    const el = (this.reloadEl ||= $('meter-reload')), ammo = (this.ammoEl ||= $('meter-ammo'));
    if (!el || !ammo) return;
    const on = !!r && (r.ready < 1 || r.left < r.max);
    el.classList.toggle('on', on);
    el.style.width = `${(((r?.ready) ?? 1) * 100).toFixed(1)}%`;
    const key = r ? `${r.left}/${r.max}` : '';
    if (key !== this.ammoKey) {
      this.ammoKey = key;
      ammo.innerHTML = r ? Array.from({ length: r.max }, (_, i) => `<span class="pip${i < r.left ? '' : ' used'}"></span>`).join('') : '';
    }
  }

  /** #96: the dots' legend under the meter ("white lands · blue orbits · red flies off"). */
  meterLegend(on) {
    if (on === this.legendOn) return;
    this.legendOn = on;
    this.meterEl.classList.toggle('legend', on);
  }

  /** A throw went: the meter goes now, whatever refusal it was still showing (#54). */
  meterDone() {
    this.meterNoUntil = 0;
    this.meterEl.classList.remove('no', 'show', 'wait');
  }

  /**
   * The opening's nudge (#54): with on, the meter stays up showing the orbit band, and a
   * hand does the drag from your kid (placeHand), until a throw turns it off.
   */
  nudge(on) {
    this.nudgeOn = !!on;
    (this.handEl ||= $('hand'))?.classList.toggle('show', !!on);
    if (!on) this.meterEl.classList.remove('demo');
  }

  /** The hand's drag: from (x, y) px, (dx, dy) px long. */
  placeHand(x, y, dx, dy) {
    const el = this.handEl;
    if (!el || !this.nudgeOn) return;
    el.style.left = `${x.toFixed(0)}px`; el.style.top = `${y.toFixed(0)}px`;
    el.style.setProperty('--dx', `${dx.toFixed(0)}px`); el.style.setProperty('--dy', `${dy.toFixed(0)}px`);
  }

  /**
   * Where the hint line and the round banners sit (#54): a screen point over the moon, from
   * the renderer (uiSpot), clear of the kids and the aim preview. Touches the DOM on change.
   */
  setSpot(x, y) {
    const k = `${x | 0},${y | 0}`;
    if (k === this.spotKey) return;
    this.spotKey = k;
    this.hudEl.style.setProperty('--spot-x', `${x | 0}px`);
    this.hudEl.style.setProperty('--spot-y', `${y | 0}px`);
  }

  /**
   * #68: where the hint line sits (Renderer.hintSpot): a screen point, or null to tuck it
   * away (nothing clear of the aim you hold). Touches the DOM on change.
   */
  setHintSpot(s) {
    const k = s ? `${s.x | 0},${s.y | 0}` : 'tucked';
    if (k === this.hintKey) return;
    this.hintKey = k;
    this.hintEl.classList.toggle('tucked', !s);
    if (!s) return;
    this.hintEl.style.setProperty('--hint-x', `${s.x | 0}px`);
    this.hintEl.style.setProperty('--hint-y', `${s.y | 0}px`);
  }

  /** A release that didn't throw: the meter shakes, greys and says why for a moment. */
  meterNo(text) {
    if (!this.meterMsg) {
      this.meterMsg = document.createElement('div');
      this.meterMsg.id = 'meter-msg';
      this.meterEl.appendChild(this.meterMsg);
    }
    this.meterMsg.textContent = text;
    this.meterEl.classList.remove('no');
    void this.meterEl.offsetWidth;          // restart the shake
    this.meterEl.classList.add('no', 'show');
    this.meterNoUntil = performance.now() + 1100;
  }

  /** The quiet title overlay: one line about Newton, one button. */
  title(show) {
    this.titleEl.classList.toggle('show', show);
    document.body.classList.toggle('on-title', show);
    // A tapped start button keeps focus (and a phone's sticky hover); let it go with the title.
    if (!show) this.startBtn?.blur?.();
  }

  hud(show) { this.hudEl.classList.toggle('hidden', !show); }

  /**
   * A moon's name card: "2 / 5" and the name, slammed in like a stamp, then gone.
   * mittens: the run's lives left (a row under the crew); retry: this moon again after a loss.
   * ms: how long it is up (#74: a short banner straight after the opening).
   */
  nameCard(name, n, total, crew = [], mittens = null, retry = false, demo = false, ms = 2800, duel = false) {
    const el = this.namecardEl;
    const skip = el.querySelector('.nc-skip');
    // The card's lines (#58): Renderer.cardSpot sizes the card from them (cardBox).
    this.card = cardLines(name, n, total, crew, mittens, retry, demo, document.body.classList.contains('touch'), duel);
    if (skip) skip.textContent = this.card.skip;
    el.querySelector('.nc-num').textContent = this.card.num;
    el.querySelector('.nc-name').textContent = name;
    el.style.setProperty('--nc-len', String(Math.max(1, name.length)));
    el.querySelector('.nc-vs').innerHTML = duel ? duelVsLine() : vsLine(crew);
    let mEl = el.querySelector('.nc-mittens');
    if (!mEl) { mEl = document.createElement('div'); mEl.className = 'nc-mittens'; el.appendChild(mEl); }
    mEl.innerHTML = mittens == null ? '' : mittenRow(mittens);
    el.className = '';
    void el.offsetWidth;
    el.className = 'show';
    clearTimeout(this.ncTimer);
    this.ncTimer = setTimeout(() => el.classList.add('out'), Math.max(200, ms - 500));   // (its fade is 0.5 s)
  }

  /** Where the name card sits (#58): a screen point from Renderer.cardSpot. Touches the DOM on change. */
  setCardSpot(x, y, scale = 1) {
    const k = `${x | 0},${y | 0},${scale}`;
    if (k === this.cardKey) return;
    this.cardKey = k;
    this.namecardEl.style.setProperty('--card-x', `${x | 0}px`);
    this.namecardEl.style.setProperty('--card-y', `${y | 0}px`);
    this.namecardEl.style.setProperty('--card-scale', String(scale));   // #64: smaller to keep off the moon
  }

  /** The name card goes now (the card was skipped). */
  nameCardOut() {
    clearTimeout(this.ncTimer);
    if (this.namecardEl.classList.contains('show')) this.namecardEl.classList.add('out');
  }

  /**
   * Builds a card from rows of [label, value]. Buttons call back. opts.cls: extra classes on
   * the card; opts.second: [label, onClick], a quieter second button (#80).
   */
  openCard(html, buttonLabel, onClick, opts = {}) {
    const el = this.cardEl;
    el.innerHTML = html;
    const btn = document.createElement('button');
    btn.className = 'go';
    btn.textContent = buttonLabel;
    btn.addEventListener('click', (e) => { e.stopPropagation(); onClick?.(); });
    el.appendChild(btn);
    if (opts.second) {
      const b2 = document.createElement('button');
      b2.className = 'go quiet';
      b2.textContent = opts.second[0];
      b2.addEventListener('click', (e) => { e.stopPropagation(); opts.second[1]?.(); });
      el.appendChild(b2);
    }
    el.className = `show${opts.cls ? ` ${opts.cls}` : ''}`;
    this.cardOpen = true;
    this.cardKind = opts.kind || null;
    setTimeout(() => btn.focus({ preventScroll: true }), 50);
  }

  /**
   * #90: Space or Enter on the controls card: one click, on the focused button in the card (a
   * moon, Back) or else on Start. input.js calls it and keeps the key from the page, so the
   * focused button can't take it as a second click (Space was only focusing Start, never
   * pressing it: input.js stopped every Space as a jump key).
   */
  pressCard() {
    if (!this.cardOpen) return false;
    const a = document.activeElement;
    const b = a?.tagName === 'BUTTON' && this.cardEl.contains(a) ? a : this.cardEl.querySelector('button.go');
    b?.click();
    return !!b;
  }

  hideCards() {
    this.titleEl?.classList.remove('under-card');
    this.cardEl.className = '';
    this.cardOpen = false;
    this.cardKind = null;
  }

  /**
   * #80: the controls card before a duel: the moon picker, both players' keys, a Start button
   * (and Back to the title). onStart(moon index).
   */
  controlsCard(moons, picked, onStart, onBack) {
    this.vsPicked = picked;
    // #96: the title's tagline, key line and buttons go the frame the card opens (back with
    // the card's close: hideCards).
    this.titleEl.classList.add('under-card');
    this.openCard(controlsCardHtml(moons, picked), 'Start duel', () => onStart?.(this.vsPicked),
      { cls: 'vs', kind: 'controls', second: ['Back', onBack] });
    this.cardEl.querySelectorAll?.('.moon-pick').forEach((b) => b.addEventListener('click', (e) => {
      e.stopPropagation();
      this.vsPicked = Number(b.dataset.moon);
      this.cardEl.querySelectorAll('.moon-pick').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
    }));
  }

  /** #80: a duel's results card: who won, how each player's rounds were won; Rematch or Title. */
  vsResults(r, onRematch, onTitle) {
    const w = r.winner;
    const head = w === null ? `DRAW ${r.score.player}:${r.score.bot}` : `${VS_PLAYERS[w].name} WINS ${w ? r.score.bot : r.score.player}:${w ? r.score.player : r.score.bot}`;
    const side = (p, i) => `<div class="pts p${i + 1}"><div class="pts-head">${p.head}</div>${p.rows.length ? `<table class="stats points">${p.rows.map(statRow).join('')}</table>` : ''}</div>`;
    this.openCard(`
      <div class="card-num">${DUEL_NUM}</div>
      <div class="card-title">${esc(r.name)}</div>
      <div class="card-vs">${duelVsLine()}</div>
      <div class="card-stamp vs-win" style="color:${w === null ? '#1b2340' : hex(VS_PLAYERS[w].parka)}">${head}</div>
      ${versusRows(r.score, r.stats).map(side).join('')}
      <table class="stats">${statRow(['Ring', `${r.stats.ring || 0} snowball${r.stats.ring === 1 ? '' : 's'}`])}</table>`,
    'Rematch', onRematch, { cls: 'vs-res', kind: 'vsResults', second: ['Title', onTitle] });
  }

  results(r, last, total) {
    const s = r.stats;
    // (#68: no count of your own returns here: the points say it, in words.)
    const rows = [
      ['Ring', `${s.ring || 0} snowball${s.ring === 1 ? '' : 's'}`],
      ...trickRows(s, r.multiBody),
    ];
    const pts = scoreRows(r.score, s);
    const side = (p, cls) => `<div class="pts ${cls}"><div class="pts-head">${p.head}</div>${p.rows.length ? `<table class="stats points">${p.rows.map(statRow).join('')}</table>` : ''}</div>`;
    this.openCard(`
      <div class="card-num">${r.index + 1} / ${total}</div>
      <div class="card-title">${esc(r.name)}</div>
      <div class="card-vs">${vsLine(r.crew)}</div>
      <div class="card-stamp ${r.won ? 'won' : 'lost'}">${r.won ? 'WON' : 'LOST'} ${r.score.player}:${r.score.bot}</div>
      ${r.mittens == null ? '' : `<div class="card-mittens${r.won ? '' : ' lost'}">${mittenRow(r.mittens)}<span>${r.won ? '' : 'Lost a mitten. '}${mittensText(r.mittens)} left</span></div>`}
      ${side(pts.you, 'you')}${side(pts.them, 'them')}
      <table class="stats">${rows.map(statRow).join('')}</table>`,
    resultsButton(r, last), () => this.onNext?.());
  }

  finish(t, best, isBest, total) {
    const out = t.out ? `Out of mittens on ${esc(t.out)}` : 'Run complete';
    this.openCard(`
      <div class="card-title">${out}</div>
      <div class="card-stamp ${t.moons >= 3 ? 'won' : 'lost'}">${t.moons} / ${total} MOONS</div>
      <table class="stats">${[['Mittens lost', t.mittensLost || 0], ['Hits', t.hits], ...trickRows(t, true), ['Your own snowball got you', t.ownReturns]].map(statRow).join('')}</table>
      <div class="best">${bestLine(best, isBest, total)}</div>`,
    'Play again', () => this.onAgain?.());
  }

  /** Paused (#58): the overlay up (a tap on it goes on), the pause button pressed. */
  pause(on) {
    this.paused = on;
    $('pause-ui')?.classList.toggle('show', on);
    // #96: the aim hint (and the opening's hand) wait under PAUSED, not over it (style.css).
    document.body.classList.toggle('paused', on);
    const b = $('pause');
    b?.setAttribute('aria-pressed', String(on));
    b?.setAttribute('aria-label', on ? 'Resume' : 'Pause');
    if (b) b.title = on ? 'Resume' : 'Pause';
  }

  setMuted(m) {
    this.muteBtn.classList.toggle('muted', m);
    this.muteBtn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }
}
