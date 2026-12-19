// Everything synthesised with WebAudio. The context is created on the first gesture.

const MUTE_KEY = 'rts-muted';

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = 0.9;
    this.sfx.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.22;
    this.musicBus.connect(this.master);

    // Shared noise buffer.
    const len = ctx.sampleRate;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Reverb-ish echo for music and whistle.
    this.echo = ctx.createDelay(1);
    this.echo.delayTime.value = 0.33;
    const fb = ctx.createGain();
    fb.gain.value = 0.32;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;
    this.echo.connect(lp).connect(fb).connect(this.echo);
    lp.connect(this.master);
    this.musicBus.connect(this.echo);

    this.buildWhistle();
    this.startMusic();
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  get t() { return this.ctx.currentTime; }

  noiseSrc() {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    s.loopStart = Math.random() * 0.5;
    return s;
  }

  env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  // ------------------------------------------------------------ effects

  throw(power = 0.5) {
    if (!this.ctx) return;
    const t = this.t, n = this.noiseSrc(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'bandpass';
    f.Q.value = 1.6;
    f.frequency.setValueAtTime(500, t);
    f.frequency.exponentialRampToValueAtTime(1800 + power * 2500, t + 0.12);
    f.frequency.exponentialRampToValueAtTime(700, t + 0.3);
    this.env(g, t, 0.03, 0.5 + power * 0.4, 0.28);
    n.connect(f).connect(g).connect(this.sfx);
    n.start(t);
    n.stop(t + 0.4);
  }

  splat(size = 1) {
    if (!this.ctx) return;
    const t = this.t, n = this.noiseSrc(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2600, t);
    f.frequency.exponentialRampToValueAtTime(300, t + 0.18);
    this.env(g, t, 0.005, 0.7 * size, 0.2);
    n.connect(f).connect(g).connect(this.sfx);
    n.start(t);
    n.stop(t + 0.3);
    // Little thump.
    const o = this.ctx.createOscillator(), og = this.ctx.createGain();
    o.frequency.setValueAtTime(180, t);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
    this.env(og, t, 0.004, 0.35 * size, 0.12);
    o.connect(og).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.2);
  }

  puff() {
    if (!this.ctx) return;
    const t = this.t, n = this.noiseSrc(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'highpass';
    f.frequency.value = 1500;
    this.env(g, t, 0.005, 0.5, 0.25);
    n.connect(f).connect(g).connect(this.sfx);
    n.start(t);
    n.stop(t + 0.35);
  }

  bonk() {
    if (!this.ctx) return;
    const t = this.t;
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(620, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.25);
    this.env(g, t, 0.004, 0.9, 0.3);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.4);
    const o2 = this.ctx.createOscillator(), g2 = this.ctx.createGain();
    o2.type = 'square';
    o2.frequency.setValueAtTime(1240, t);
    this.env(g2, t, 0.002, 0.15, 0.05);
    o2.connect(g2).connect(this.sfx);
    o2.start(t);
    o2.stop(t + 0.1);
    this.splat(0.8);
  }

  jump() {
    if (!this.ctx) return;
    const t = this.t, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(330, t);
    o.frequency.exponentialRampToValueAtTime(700, t + 0.09);
    this.env(g, t, 0.005, 0.18, 0.1);
    o.connect(g).connect(this.sfx);
    o.start(t);
    o.stop(t + 0.15);
  }

  land() {
    if (!this.ctx) return;
    const t = this.t, n = this.noiseSrc(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain();
    f.type = 'lowpass';
    f.frequency.value = 900;
    this.env(g, t, 0.003, 0.35, 0.08);
    n.connect(f).connect(g).connect(this.sfx);
    n.start(t);
    n.stop(t + 0.12);
  }

  /** Postal stamp: a thud plus a bright chord. */
  stamp(big = true) {
    if (!this.ctx) return;
    const t = this.t;
    this.land();
    const notes = big ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 987.77];
    notes.forEach((f, i) => {
      const o = this.ctx.createOscillator(), g = this.ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      this.env(g, t + i * 0.06, 0.01, 0.22, 0.9);
      o.connect(g).connect(this.sfx);
      g.connect(this.echo);
      o.start(t + i * 0.06);
      o.stop(t + i * 0.06 + 1.1);
    });
  }

  // ------------------------------------------------------------ whistle with Doppler

  buildWhistle() {
    const ctx = this.ctx;
    this.wOsc = ctx.createOscillator();
    this.wOsc.type = 'sine';
    this.wOsc.frequency.value = 1400;
    const vib = ctx.createOscillator(), vg = ctx.createGain();
    vib.frequency.value = 7;
    vg.gain.value = 18;
    vib.connect(vg).connect(this.wOsc.frequency);
    this.wGain = ctx.createGain();
    this.wGain.gain.value = 0;
    const air = this.noiseSrc(), af = ctx.createBiquadFilter();
    af.type = 'bandpass';
    af.frequency.value = 2400;
    af.Q.value = 3;
    this.wAir = af;
    const ag = ctx.createGain();
    ag.gain.value = 0.25;
    air.connect(af).connect(ag).connect(this.wGain);
    this.wOsc.connect(this.wGain);
    this.wGain.connect(this.sfx);
    this.wGain.connect(this.echo);
    this.wOsc.start();
    vib.start();
    air.start();
  }

  /**
   * dist: distance from the listener to the nearest ball; vr: rate of change of that
   * distance (negative = approaching). Classic Doppler with a slow fake speed of sound.
   */
  whistle(dist, vr) {
    if (!this.ctx) return;
    const C = 45;
    const f = 1250 * C / (C + Math.max(-C * 0.6, Math.min(C * 0.6, vr)));
    const loud = dist < 7 ? (1 - dist / 7) ** 2 * 0.13 : 0;
    const t = this.t;
    this.wOsc.frequency.setTargetAtTime(f, t, 0.03);
    this.wAir.frequency.setTargetAtTime(f * 1.8, t, 0.03);
    this.wGain.gain.setTargetAtTime(loud, t, 0.05);
  }

  // ------------------------------------------------------------ music

  startMusic() {
    const ctx = this.ctx;
    const bpm = 96, beat = 60 / bpm;
    // I - vi - IV - V in C, voiced softly. Bells play a pentatonic figure.
    const chords = [[261.63, 329.63, 392.0, 493.88], [220.0, 261.63, 329.63, 392.0], [174.61, 220.0, 261.63, 329.63], [196.0, 246.94, 293.66, 392.0]];
    const bass = [130.81, 110.0, 87.31, 98.0];
    const penta = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const figure = [0, 2, 4, 3, 2, -1, 1, 2, 5, 4, 2, -1, 3, 2, 0, -1];
    let step = 0;
    let next = ctx.currentTime + 0.1;
    const pad = (f, t, dur) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
      o.type = 'triangle';
      o.frequency.value = f;
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.07, t + 0.4);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      o.connect(lp).connect(g).connect(this.musicBus);
      o.start(t);
      o.stop(t + dur + 0.05);
    };
    const bell = (f, t) => {
      const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      o2.type = 'sine';
      o2.frequency.value = f * 2.76;
      const g2 = ctx.createGain();
      g2.gain.value = 0.25;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      o.connect(g);
      o2.connect(g2).connect(g);
      g.connect(this.musicBus);
      o.start(t); o2.start(t);
      o.stop(t + 1.2); o2.stop(t + 1.2);
    };
    const jingle = (t) => {
      const n = this.noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass';
      f.frequency.value = 7000;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      n.connect(f).connect(g).connect(this.musicBus);
      n.start(t);
      n.stop(t + 0.12);
    };
    const tick = () => {
      while (next < ctx.currentTime + 0.25) {
        const bar = Math.floor(step / 8) % 4;
        const half = beat / 2;
        if (step % 8 === 0) {
          for (const f of chords[bar]) pad(f, next, beat * 4);
          pad(bass[bar], next, beat * 4);
        }
        const fi = figure[step % 16];
        if (fi >= 0 && (step % 32 < 16 || step % 2 === 0)) bell(penta[(fi + bar) % penta.length], next);
        if (step % 2 === 1) jingle(next);
        next += half;
        step++;
      }
    };
    this.musicTimer = setInterval(tick, 50);
    tick();
  }
}
