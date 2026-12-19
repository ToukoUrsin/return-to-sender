// DOM overlay: hint line, postal stamps, score, timer, power meter, buttons.

const $ = (id) => document.getElementById(id);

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
    this.stampTimer = 0;
    const coarse = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    document.body.classList.toggle('touch', coarse);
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

  setMuted(m) {
    this.muteBtn.classList.toggle('muted', m);
    this.muteBtn.setAttribute('aria-label', m ? 'Unmute' : 'Mute');
  }
}
