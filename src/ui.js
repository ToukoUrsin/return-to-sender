// DOM overlay: hint line, postal stamps, score, timer, power meter, buttons.

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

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
    this.splash = $('splash');
    this.titleEl = $('title-ui');
    this.startBtn = $('start');
    this.namecardEl = $('namecard');
    this.cardEl = $('card');
    this.hudEl = $('hud');
    this.stampTimer = 0;
    this.cardTimer = 0;
    this.cardOpen = false;
    this.onStart = null;
    this.onNext = null;
    this.onAgain = null;
    this.startBtn.addEventListener('click', (e) => { e.stopPropagation(); this.onStart?.(); });
    const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', coarse);
    this.startBtn.textContent = coarse ? 'Tap to start' : 'Click to start';
  }

  ready() {
    this.splash.classList.add('gone');
    setTimeout(() => this.splash.remove(), 900);
  }

  hint(text) {
    if (!text) { this.hintEl.classList.remove('show'); return; }
    this.hintEl.textContent = text;
    this.hintEl.classList.remove('show');
    void this.hintEl.offsetWidth;
    this.hintEl.classList.add('show');
  }

  /** A postal-stamp style slam. kind: 'big' | 'small' | 'info'. */
  stamp(text, kind = 'big', ms = 2200, sub = '') {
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
    void el.offsetWidth;
    el.className = `show ${kind}`;
    clearTimeout(this.stampTimer);
    this.stampTimer = setTimeout(() => el.classList.add('out'), ms);
  }

  score(s) {
    this.scoreEl.innerHTML = `<span class="dot red"></span>${s.player}<span class="sep">:</span>${s.bot}<span class="dot blue"></span>`;
    this.scoreEl.classList.add('show');
  }

  timer(t, visible) {
    this.timerEl.classList.toggle('show', visible);
    if (!visible) return;
    const s = Math.ceil(t);
    if (this.timerEl.textContent !== String(s)) this.timerEl.textContent = s;
    this.timerEl.classList.toggle('low', s <= 10);
  }

  /** frac in 0..1; band = [lo, hi] fractions or null. */
  meter(visible, frac = 0, band = null, outcome = 'land') {
    this.meterEl.classList.toggle('show', visible);
    if (!visible) return;
    this.meterFill.style.width = `${(frac * 100).toFixed(1)}%`;
    this.meterFill.dataset.outcome = outcome;
    if (band) {
      this.meterBand.style.display = 'block';
      this.meterBand.style.left = `${(band[0] * 100).toFixed(1)}%`;
      this.meterBand.style.width = `${((band[1] - band[0]) * 100).toFixed(1)}%`;
    } else {
      this.meterBand.style.display = 'none';
    }
  }

  /** The quiet title overlay: one line about Newton, one button. */
  title(show) {
    this.titleEl.classList.toggle('show', show);
    document.body.classList.toggle('on-title', show);
  }

  hud(show) { this.hudEl.classList.toggle('hidden', !show); }

  /** A moon's name card: "2 / 5" and the name, slammed in like a stamp, then gone. */
  nameCard(name, n, total) {
    const el = this.namecardEl;
    el.querySelector('.nc-num').textContent = `${n} / ${total}`;
    el.querySelector('.nc-name').textContent = name;
    el.className = '';
    void el.offsetWidth;
    el.className = 'show';
    clearTimeout(this.ncTimer);
    this.ncTimer = setTimeout(() => el.classList.add('out'), 2300);
  }

  /** Builds a card from rows of [label, value]. Buttons call back. */
  openCard(html, buttonLabel, onClick) {
    const el = this.cardEl;
    el.innerHTML = html;
    const btn = document.createElement('button');
    btn.className = 'go';
    btn.textContent = buttonLabel;
    btn.addEventListener('click', (e) => { e.stopPropagation(); onClick?.(); });
    el.appendChild(btn);
    el.className = 'show';
    this.cardOpen = true;
    setTimeout(() => btn.focus({ preventScroll: true }), 50);
  }

  hideCards() {
    this.cardEl.className = '';
    this.cardOpen = false;
  }

  results(r, last, total) {
    const s = r.stats;
    const rows = [
      ['Hits', s.hits],
      ['Around the World', s.atw],
      ...(s.bank ? [['Moon Bank', s.bank]] : []),
      ['Own returns taken', s.ownReturns],
    ];
    this.openCard(`
      <div class="card-num">${r.index + 1} / ${total}</div>
      <div class="card-title">${esc(r.name)}</div>
      <div class="card-stamp ${r.won ? 'won' : 'lost'}">${r.won ? 'WON' : 'LOST'} ${r.score.player}:${r.score.bot}</div>
      <table class="stats">${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}</table>`,
    last ? 'Finish' : 'Next moon', () => this.onNext?.());
  }

  finish(t, best, isBest, total) {
    this.openCard(`
      <div class="card-title">Run complete</div>
      <div class="card-stamp ${t.moons >= 3 ? 'won' : 'lost'}">${t.moons} / ${total} MOONS</div>
      <table class="stats">
        <tr><td>Hits</td><td>${t.hits}</td></tr>
        <tr><td>Around the World</td><td>${t.atw}</td></tr>
        ${t.bank ? `<tr><td>Moon Bank</td><td>${t.bank}</td></tr>` : ''}
        <tr><td>Own returns taken</td><td>${t.ownReturns}</td></tr>
      </table>
      <div class="best">${isBest ? 'New best!' : best ? `Best: ${best.moons} / ${total} moons, ${best.hits} hits` : ''}</div>`,
    'Play again', () => this.onAgain?.());
  }

  setMuted(m) {
    this.muteBtn.classList.toggle('muted', m);
    this.muteBtn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }
}
