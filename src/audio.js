// Everything synthesised with WebAudio. The context is created on the first gesture.
// renderOffline() plays the same voices into an OfflineAudioContext (film mode's soundtrack).

import { TUNES, stepNotes, stepTime } from './music.js';

const MUTE_KEY = 'rts-muted';
const MUSIC_LEVEL = 0.22;      // music bus gain: gentle, it plays for minutes

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(MUTE_KEY) === '1';
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.wire(new AC());
    this.startMusic();
  }

  /** Builds the mix (master, effects and music buses, echo, whistle) on a context. */
  wire(ctx) {
    this.ctx = ctx;
    this.musicLevel ??= MUSIC_LEVEL;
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
    this.musicBus.gain.value = this.musicLevel;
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
  }

  setMuted(m) {
    this.muted = m;
    localStorage.setItem(MUTE_KEY, m ? '1' : '0');
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  /** Now, or the time set in `at` (renderOffline schedules every sound at its own time). */
  get t() { return this.at ?? this.ctx.currentTime; }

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

  /** One plucked/bell note into the effects bus (and a little echo). */
  note(f, t, { type = 'triangle', peak = 0.2, dec = 0.5, glide = 0, echo = true } = {}) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (glide) o.frequency.exponentialRampToValueAtTime(f * glide, t + dec);
    this.env(g, t, 0.008, peak, dec);
    o.connect(g).connect(this.sfx);
    if (echo) g.connect(this.echo);
    o.start(t);
    o.stop(t + dec + 0.1);
  }

  /**
   * A short sting per trick shot, on top of the stamp's thud:
   * Around the World: a quick run up the scale that lands on a bright chord.
   * Moon Bank: a ping-pong between two pitches, like a ball off a wall.
   * Return to Sender (in a round): a sad slide down.
   * Double Return: the slide down, twice, the second one lower.
   */
  sting(name) {
    if (!this.ctx) return;
    const t = this.t + 0.02;
    this.land();
    switch (name) {
      case 'AROUND THE WORLD': {
        [523.25, 587.33, 659.25, 783.99, 880, 1046.5].forEach((f, i) => this.note(f, t + i * 0.045, { peak: 0.16, dec: 0.25 }));
        [783.99, 1046.5, 1318.5].forEach((f) => this.note(f, t + 0.3, { type: 'sine', peak: 0.17, dec: 1.1 }));
        break;
      }
      case 'MOON BANK': {
        [880, 1318.5, 880, 1318.5, 1760].forEach((f, i) => this.note(f, t + i * 0.09, { type: 'square', peak: 0.06 + i * 0.012, dec: 0.16, echo: i === 4 }));
        this.note(659.25, t + 0.45, { type: 'sine', peak: 0.2, dec: 0.9 });
        break;
      }
      case 'RETURN TO SENDER':
        this.note(392, t, { type: 'sawtooth', peak: 0.09, dec: 0.55, glide: 0.5 });
        this.note(196, t + 0.05, { type: 'triangle', peak: 0.16, dec: 0.6, glide: 0.5 });
        break;
      case 'DOUBLE RETURN':
        this.note(440, t, { type: 'sawtooth', peak: 0.09, dec: 0.4, glide: 0.6 });
        this.note(330, t + 0.42, { type: 'sawtooth', peak: 0.1, dec: 0.7, glide: 0.45 });
        this.note(165, t + 0.45, { type: 'triangle', peak: 0.18, dec: 0.7, glide: 0.5 });
        break;
      default:
        this.stamp(true);
    }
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

  /**
   * The music scheduler: looks 0.25 s ahead every 50 ms and plays the steps of the
   * current tune (music.js). setTune() switches key and tempo on the next bar line.
   */
  startMusic() {
    const ctx = this.ctx;
    this.tune = this.tune || TUNES.title;
    let step = 0;
    let next = ctx.currentTime + 0.1;
    const tick = () => {
      while (next < ctx.currentTime + 0.25) {
        // A new tune waits for the bar line, then starts its loop from the top.
        if (this.pendingTune && step % 8 === 0) { this.tune = this.pendingTune; this.pendingTune = null; step = 0; }
        this.playStep(stepNotes(this.tune, step), next);
        next += stepTime(this.tune);
        step++;
      }
    };
    this.musicTimer = setInterval(tick, 50);
    tick();
  }

  /** One step of the tune (music.js stepNotes) at time t: pads and bass, a bell, sleigh bells. */
  playStep(n, t) {
    for (const f of n.pads) this.pad(f, t, n.dur);
    if (n.bass) this.pad(n.bass, t, n.dur);
    if (n.bell) this.bell(n.bell, t);
    if (n.jingle) this.jingle(t);
  }

  pad(f, t, dur) {
    const ctx = this.ctx;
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
  }

  bell(f, t) {
    const ctx = this.ctx;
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
  }

  jingle(t) {
    const ctx = this.ctx;
    const n = this.noiseSrc(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'highpass';
    f.frequency.value = 7000;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    n.connect(f).connect(g).connect(this.musicBus);
    n.start(t);
    n.stop(t + 0.12);
  }

  /** Switch the tune (a moon's key and tempo, or the title's) from the next bar line. */
  setTune(tune) {
    if (!tune || tune === (this.pendingTune || this.tune)) return;
    if (!this.ctx) { this.tune = tune; return; }
    this.pendingTune = tune;
  }

  /**
   * Dip the music under a hit or a trick sting, then let it swell back.
   * depth: fraction of the music level kept; hold: seconds at the bottom.
   */
  duck(depth = 0.35, hold = 0.6) {
    if (!this.ctx) return;
    const g = this.musicBus.gain, t = this.t;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(this.musicLevel * depth, t, 0.03);
    g.setTargetAtTime(this.musicLevel, t + hold, 0.45);
  }
}

/**
 * Renders a soundtrack offline with the game's own voices (film mode, src/film.js).
 *   seconds     length of the result
 *   preroll     seconds rendered before 0 and then cut, so notes started just before the
 *               cut already ring at 0 as they would in one continuous take
 *   steps       [{ t, notes }]: music steps (music.js stepNotes) at film time t
 *   cues        [{ t, type, args }]: Sound methods called at film time t (throw, bonk,
 *               stamp, sting, duck, whistle ...)
 *   musicLevel  the music bus level (the game plays at 0.22)
 * Returns { channels: [left, right] Float32Arrays, sampleRate }, exactly
 * round(seconds * sampleRate) samples long.
 */
export async function renderOffline({ seconds, sampleRate = 48000, preroll = 0, steps = [], cues = [], musicLevel = MUSIC_LEVEL }) {
  const OAC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
  if (!OAC) throw new Error('no OfflineAudioContext');
  const skip = Math.round(preroll * sampleRate), length = Math.round(seconds * sampleRate);
  const ctx = new OAC(2, skip + length, sampleRate);
  const s = Object.create(Sound.prototype);   // no stored mute setting, no live music timer
  s.muted = false;
  s.musicLevel = musicLevel;
  s.wire(ctx);
  const at = (t) => Math.max(0, t + preroll);
  for (const st of steps) if (st.t + preroll >= 0) s.playStep(st.notes, at(st.t));
  for (const c of [...cues].sort((a, b) => a.t - b.t)) {
    s.at = at(c.t);
    s[c.type](...(c.args || []));
  }
  s.at = null;
  const buf = await ctx.startRendering();
  const channels = [0, 1].map((i) => buf.getChannelData(Math.min(i, buf.numberOfChannels - 1)).slice(skip, skip + length));
  return { channels, sampleRate };
}

/** 16-bit PCM WAV bytes from channels of equal length. */
export function encodeWav(channels, sampleRate) {
  const n = channels[0].length, ch = channels.length, bytes = 44 + n * ch * 2;
  const v = new DataView(new ArrayBuffer(bytes));
  const str = (o, x) => { for (let i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, bytes - 8, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7fff, true);
      o += 2;
    }
  }
  return new Uint8Array(v.buffer);
}
