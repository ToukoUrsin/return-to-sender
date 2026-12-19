// Music under node, with a recording stub of WebAudio:  node tools/music-check.mjs
// 1. Every moon has its own key or tempo, all gentle (70-110 bpm), bells in the key's
//    pentatonic scale.
// 2. audio.js plays the tune at its tempo, switches tunes only on a bar line, ducks
//    under hits and comes back, and remembers mute.
import { TUNES, tuneFor, stepNotes, stepTime, pentatonicOf, pitchClass, LOOP_STEPS } from '../src/music.js';
import { LEVELS } from '../src/levels.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

// 1. The tunes.
const moonTunes = LEVELS.map((L) => tuneFor(L));
const sig = moonTunes.map((t) => `${t.key}/${t.bpm}`);
ok(new Set(sig).size === LEVELS.length, `every moon has its own key/tempo: ${LEVELS.map((L, i) => `${L.name} ${moonTunes[i].name} ${moonTunes[i].bpm}`).join(' · ')}`);
ok(Object.values(TUNES).every((t) => t.bpm >= 70 && t.bpm <= 110), 'all tempos gentle (70-110 bpm)');
ok(tuneFor(LEVELS[0], true) === TUNES.title && TUNES.title.bpm < TUNES.pebble.bpm, 'the title is a calmer version');
for (const [name, t] of Object.entries(TUNES)) {
  const scale = pentatonicOf(t);
  let bells = 0, off = 0;
  for (let s = 0; s < LOOP_STEPS * 2; s++) {
    const n = stepNotes(t, s);
    if (n.bell) { bells++; if (!scale.includes(pitchClass(n.bell))) off++; }
    if ([...n.pads, n.bass ?? 440, n.bell ?? 440].some((f) => !(f > 40 && f < 2500))) off++;
  }
  ok(off === 0 && bells > 4, `${name}: ${bells} bells per two loops, all in key, all in range`);
}
const busy = (t) => Array.from({ length: LOOP_STEPS }, (_, s) => stepNotes(t, s).bell).filter(Boolean).length;
ok(busy(TUNES.title) < busy(TUNES.pebble), `title is sparser (${busy(TUNES.title)} vs ${busy(TUNES.pebble)} bells per loop)`);

// 2. audio.js against a stub AudioContext.
class Param {
  constructor(v = 0) { this.value = v; this.log = []; }
  setValueAtTime(v, t) { this.log.push(['set', v, t]); this.value = v; return this; }
  setTargetAtTime(v, t, k) { this.log.push(['target', v, t, k]); return this; }
  linearRampToValueAtTime(v, t) { this.log.push(['lin', v, t]); return this; }
  exponentialRampToValueAtTime(v, t) { this.log.push(['exp', v, t]); return this; }
  cancelScheduledValues(t) { this.log.push(['cancel', t]); return this; }
}
const started = [];   // { f, t } of every oscillator
class Node { connect(x) { return x; } disconnect() {} }
class Ctx {
  constructor() { this.currentTime = 0; this.sampleRate = 8000; this.destination = new Node(); }
  createGain() { return Object.assign(new Node(), { gain: new Param(1) }); }
  createOscillator() {
    const o = Object.assign(new Node(), { type: 'sine', frequency: new Param(440) });
    o.start = (t = 0) => started.push({ f: o.frequency.value, t, type: o.type });
    o.stop = () => {};
    return o;
  }
  createBiquadFilter() { return Object.assign(new Node(), { type: '', frequency: new Param(), Q: new Param() }); }
  createDynamicsCompressor() { return Object.assign(new Node(), { threshold: new Param(), ratio: new Param() }); }
  createDelay() { return Object.assign(new Node(), { delayTime: new Param() }); }
  createBuffer(ch, len) { const d = new Float32Array(len); return { getChannelData: () => d }; }
  createBufferSource() { return Object.assign(new Node(), { start() {}, stop() {}, loop: false }); }
}
const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) };
globalThis.window = { AudioContext: Ctx };
let ticker = null;
globalThis.setInterval = (fn) => { ticker = fn; return 1; };
const { Sound } = await import('../src/audio.js');

const s = new Sound();
s.setTune(tuneFor(LEVELS[0]));          // before the first gesture: just remembered
s.start();
const ctx = s.ctx;
const run = (secs) => { for (let i = 0; i < secs * 20; i++) { ctx.currentTime += 0.05; ticker(); } };
// A bell is two sines started together: the note and an overtone at 2.76x. Keep the note.
const bellsBetween = (a, b) => {
  const sines = started.filter((o) => o.type === 'sine' && o.t >= a && o.t < b);
  return sines.filter((o) => sines.some((p) => p !== o && p.t === o.t && Math.abs(p.f - o.f * 2.76) < 0.01));
};

run(8);
const pebbleBells = bellsBetween(0, 8);
ok(pebbleBells.length > 0 && pebbleBells.every((o) => pentatonicOf(TUNES.pebble).includes(pitchClass(o.f))), `Pebble plays in C (${pebbleBells.length} bells in 8 s)`);
// Bar lines: pads start every 8 steps.
const padT = [...new Set(started.filter((o) => o.type === 'triangle' && o.t < 8).map((o) => o.t.toFixed(3)))].map(Number);
const bar = stepTime(TUNES.pebble) * 8;
ok(padT.length >= 3 && padT.slice(1).every((t, i) => Math.abs(t - padT[i] - bar) < 1e-6), `bars every ${bar.toFixed(2)} s at 96 bpm`);

// Switch to Spinner (D, 104) mid-bar: nothing changes until the next bar line.
const switchAt = ctx.currentTime + 0.1;
s.setTune(tuneFor(LEVELS.find((L) => L.id === 'spinner')));
run(10);
const after = started.filter((o) => o.type === 'triangle' && o.t > switchAt);
const bars = [...new Set(after.map((o) => o.t.toFixed(4)))].map(Number);
// The first bar after the call is the old tune's next bar line, and it opens in the new key:
// Spinner's first chord is D major (D F# A C#), its bass a D.
const first = [...new Set(after.filter((o) => Math.abs(o.t - bars[0]) < 1e-6).map((o) => pitchClass(o.f)))].sort((a, b) => a - b);
ok(bars[0] - switchAt <= bar + 1e-6 && first.join() === [1, 2, 6, 9].join(), `switch to Spinner lands on the next bar line, ${(bars[0] - switchAt).toFixed(2)} s after the call, in D (${first.join(',')})`);
const spinBars = bars;
const spinBar = stepTime(TUNES.spinner) * 8;
ok(spinBars.length >= 3 && spinBars.slice(1).every((t, i) => Math.abs(t - spinBars[i] - spinBar) < 1e-3), `then bars every ${spinBar.toFixed(2)} s (104 bpm)`);

// Ducking: down fast, then back to the music level.
const g = s.musicBus.gain;
g.log.length = 0;
s.duck(0.25, 1.3);
const [down, up] = g.log.filter((e) => e[0] === 'target');
ok(down && up && down[1] < up[1] * 0.3 && up[2] - down[2] >= 1.3 - 1e-9 && up[1] === 0.22, `duck: to ${down?.[1].toFixed(3)} at once, back to ${up?.[1]} after ${(up?.[2] - down?.[2]).toFixed(1)} s`);

// Mute is remembered.
s.setMuted(true);
ok(new Sound().muted === true, 'mute is remembered across sessions');
s.setMuted(false);
ok(new Sound().muted === false, 'and unmute too');

console.log(bad ? `FAIL: ${bad}` : 'music checks ok');
process.exit(bad ? 1 : 0);
