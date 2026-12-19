// Film mode under node (no browser):  node tools/film-check.mjs
// 1. Every shot steps exactly duration * 30 frames, the same way twice (seeded), with a
//    finite director camera, and nothing else knocked out than the script says.
// 2. The scripts hit their marks: each beat within ±2 frames of its scripted frame
//    (S4's ball meets the head on its frame, S8's halo rises on the hit, ...).
// 3. Framing: what each shot is about is inside the picture (16:9), and the dawn's sun
//    starts behind the moon and rises past its rim.
// 4. The soundtrack: every cut and S8's hit on a downbeat at 120 bpm, louder music,
//    the shot's effects at the frames they happen.
// 5. ?film=S1..S10 through film.js's boot() with a stand-in for WebGL and the DOM:
//    __film.frame(i) for every frame, and __film.audio(shot) gives a WAV of the same
//    length (rendered through audio.js against a stand-in OfflineAudioContext).
import * as THREE from '../vendor/three/three.module.js';
import { SHOTS, Take, FPS, BPM, SUN_AT, MUSIC_LEVEL, audioPlan, FILM_SECONDS } from '../src/film.js';
import { KID } from '../src/game.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
const ASPECT = 16 / 9;

/** NDC of a world point through a take's view (|x|, |y| <= 1 is in the picture). */
const cam = new THREE.PerspectiveCamera(32, ASPECT, 1, 3000);
const v3 = new THREE.Vector3();
function setView(v) {
  cam.fov = v.fov;
  cam.aspect = ASPECT;
  cam.updateProjectionMatrix();
  cam.position.set(...v.pos);
  cam.up.set(Math.cos(v.roll), Math.sin(v.roll), 0);
  cam.lookAt(...v.look);
  cam.updateMatrixWorld();
}
function ndc(x, y, z = 0) { v3.set(x, y, z).project(cam); return v3; }
const inFrame = (x, y, z = 0, m = 0.97) => { const p = ndc(x, y, z); return Math.abs(p.x) <= m && Math.abs(p.y) <= m && p.z < 1; };
/** A kid (feet to hat) is in the picture. */
const kidIn = (g, k) => [0, KID.headY, 3.3].every((h) => { const q = g.kidPoint(k, h); return inFrame(q.x, q.y); });

/** One number per frame from the whole game state: two takes must agree on all of them. */
function fingerprint(g) {
  let h = 0;
  for (const b of g.balls) h += b.x * 1.3 + b.y * 2.7 + b.vx * 0.31;
  for (const k of g.kids) h += k.theta * 5.1 + k.alt * 3.3 + (k.ko ? 7 : 0) + (k.duck ? 11 : 0);
  return h;
}

// ------------------------------------------------------------------ 1-3: every shot, headless

ok(SHOTS.length === 10 && SHOTS.map((s) => s.id).join() === 'S1,S2,S3,S4,S5,S6,S7,S8,S9,S10', `ten shots, ${FILM_SECONDS} s in all`);

const framing = {
  // Dawn: the kid on top all the way; the sun behind the moon at first, clear of it later.
  S1(take, f) {
    const g = take.game;
    const pos = take.view.pos, d = new THREE.Vector3(SUN_AT[0] - pos[0], SUN_AT[1] - pos[1], SUN_AT[2] - pos[2]).normalize();
    const ray = new THREE.Ray(new THREE.Vector3(...pos), d);
    const hidden = ray.intersectsSphere(new THREE.Sphere(new THREE.Vector3(), 10.6));
    const r = { kid: kidIn(g, g.player), sunIn: inFrame(...SUN_AT) };
    if (f === 0) r.sunHidden = hidden;
    if (f >= 110) r.sunUp = !hidden;
    return r;
  },
  S2(take, f) {
    const g = take.game, b = take.ball('ball'), r = {};
    if (f <= take.marks.throw + 3) r.kid = kidIn(g, g.player);
    if (b && f > take.marks.throw + 8) r.ball = inFrame(b.x, b.y);
    return r;
  },
  S3(take) {
    const g = take.game, tr = take.traces[0], r = { kid: kidIn(g, g.player) };
    if (tr) { let all = true; for (let i = 0; i < tr.pts.length; i += 2) all &&= inFrame(tr.pts[i], tr.pts[i + 1], 0, 0.99); r.path = all; }
    return r;
  },
  S4(take, f) {
    const g = take.game, b = take.ball('ball'), h = g.headPos(g.player), r = {};
    if (f <= take.shot.marks.hit) r.head = inFrame(h.x, h.y);
    if (b && f >= take.shot.marks.hit - 10) r.ball = inFrame(b.x, b.y);
    if (f > take.shot.marks.hit + 20) r.kid = kidIn(g, g.player);    // (close on the head at the bonk itself)
    return r;
  },
  S5(take) {
    const g = take.game, b = take.ball('lob'), r = { mabel: kidIn(g, take.mabel) };
    if (b) r.lob = inFrame(b.x, b.y);
    return r;
  },
  S6(take) {
    const g = take.game, r = { kid: kidIn(g, g.player) };
    for (const tr of take.traces) if (tr.open && take.ball(tr.name)) r[tr.name] = inFrame(tr.ball.x, tr.ball.y);
    return r;
  },
  S7(take) {
    const g = take.game, b = take.ball('eight'), r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    if (b) r.ball = inFrame(b.x, b.y);
    return r;
  },
  S8(take, f) {
    const g = take.game, r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    if (f >= 170) { let all = true; for (const b of g.balls) if (b.halo) all &&= inFrame(b.x, b.y, 0, 0.99); r.halo = all; }
    return r;
  },
  S9(take, f) {
    const g = take.game, b = take.ball('newton'), r = {};
    if (f < 40 || f > 165) r.kid = kidIn(g, g.player);
    if (b && f > take.marks.throw + 12 && f < 160) r.ball = inFrame(b.x, b.y);
    if (f > 60 && f < 120) r.pip = kidIn(g, take.pip);
    return r;
  },
  S10(take, f) {
    const g = take.game, r = { kid: kidIn(g, g.player) };
    if (f >= 150) {
      let all = true; for (const b of g.balls) if (b.halo) all &&= inFrame(b.x, b.y);
      r.halo = all;
      // The title arc sits at radius ~17.4-19.5 over the top of the moon.
      r.title = [-0.7, 0, 0.7].every((a) => inFrame(Math.cos(Math.PI / 2 + a) * 20, Math.sin(Math.PI / 2 + a) * 20));
    }
    return r;
  },
};

const takes = {};
for (const s of SHOTS) {
  const take = new Take(s.id), twin = new Take(s.id);
  const miss = {};
  let frames = 0, same = true, finite = true;
  while (take.step()) {
    twin.step();
    frames++;
    if (fingerprint(take.game) !== fingerprint(twin.game)) same = false;
    const v = take.view;
    if (![...v.pos, ...v.look, v.roll, v.fov].every(Number.isFinite)) { finite = false; continue; }
    setView(v);
    const r = framing[s.id](take, take.f - 1);
    for (const [k, val] of Object.entries(r)) if (!val) (miss[k] ||= []).push(take.f - 1);
  }
  takes[s.id] = take;
  ok(frames === s.dur * FPS && take.step() === false, `${s.id} ${s.title}: ${frames} frames = ${s.dur} s x ${FPS}`);
  ok(same && finite, `${s.id}: the same take twice (seeded), camera always finite`);
  const marks = Object.entries(s.marks).map(([k, want]) => [k, want, take.marks[k]]);
  ok(marks.every(([, want, got]) => got !== undefined && Math.abs(got - want) <= 2),
    `${s.id}: marks ${marks.map(([k, want, got]) => `${k} ${got ?? 'never'} (scripted ${want})`).join(', ') || 'none'}`);
  const missed = Object.entries(miss).map(([k, fs]) => `${k} out of frame on ${fs.length} frames (first ${fs[0]})`);
  ok(!missed.length, `${s.id}: framing ${missed.length ? missed.join('; ') : `ok (${Object.keys(framing[s.id](take, take.frames - 1)).join(', ')})`}`);
  const hits = take.events.filter((e) => e.type === 'hit');
  const wantHits = s.id === 'S4' ? 1 : 0;
  // S8 films a real duel: its knock-outs are the duel's own.
  if (s.id !== 'S8') ok(hits.length === wantHits, `${s.id}: ${hits.length} knock-out${hits.length === 1 ? '' : 's'}${hits.map((e) => ` (${e.kid.name}, ${e.trick ?? 'plain'}, frame ${e.f})`).join('')}, want ${wantHits}`);
}

// What the shots are about, beyond the frames.
{
  const s2 = takes.S2, b = s2.tracked.ball;
  ok(b && b.outcome === 'orbit' && Math.abs(b.swept) > Math.PI, `S2: the throw orbits and the camera follows it ${(Math.abs(b.swept) * 180 / Math.PI).toFixed(0)} deg round the moon`);
  const s3 = takes.S3.traces[0];
  const deg = Math.abs(s3.ball.swept) * 180 / Math.PI;
  ok(deg > 300 && deg < 350 && takes.S3.game.player.facing === -1, `S3: the trail draws ${deg.toFixed(0)} deg of the lap, the kid has turned back the other way`);
  const s4 = takes.S4, hit = s4.events.find((e) => e.type === 'hit');
  ok(hit && hit.self && hit.trick === 'RETURN TO SENDER' && s4.game.player.ko, `S4: the kid's own ball, back of the head (${hit?.trick}), pratfall`);
  ok(s4.stamp?.text === 'RETURN TO SENDER' && s4.stamp.from - s4.marks.hit === Math.round(0.35 * FPS), 'S4: the stamp slams in 0.35 s after the bonk');
  const lob = takes.S5.events.find((e) => e.type === 'splat' && !e.ghost);
  ok(takes.S5.traces[0].ball.owner.persona === 'mabel' && lob && lob.f > 120, `S5: Mabel's lob is in the air ${((lob?.f - takes.S5.marks.throw) / FPS).toFixed(1)} s`);
  const [w, a] = takes.S6.traces;
  ok(w.ball.outcome === 'orbit' && a.ball.outcome === 'land' && takes.S6.events.some((e) => e.type === 'splat' && e.ball === a.ball),
    'S6: two throws from the same spot at the same speed: with the spin it orbits, against it it drops');
  const s7 = takes.S7;
  ok(s7.marks.duck !== undefined && s7.bubble?.kid === s7.dex, `S7: Dex ducks under the figure-eight (frame ${s7.marks.duck}) and says so`);
  const eight = s7.traces[0];
  let left = false, right = false;
  for (let i = 0; i < eight.pts.length; i += 2) { if (eight.pts[i] < -16) left = true; if (eight.pts[i] > 16) right = true; }
  ok(left && right, 'S7: the trail loops round both moons');
  const s8 = takes.S8;
  // S8 films a real duel (#43): game rules untouched, round 3's rise (or the duel's end) on the hit.
  const g8 = s8.game, peakEv = s8.events.find((e) => (e.type === 'round' && e.round === 3) || e.type === 'duelEnd');
  ok(!Object.hasOwn(g8, 'capRing') && g8.kids.every((k) => !k.ghost) && peakEv?.f === s8.marks.peak && s8.marks.peak === 120,
    `S8: a real duel on ${g8.level.name} (normal cap, nobody immune), ${peakEv?.type === 'round' ? 'round 3 starts' : 'the duel ends'} on the hit (frame ${peakEv?.f}): ` +
    `${s8.risen} balls rise together, ${g8.haloCount()} in the halo at the end`);
  const s9 = takes.S9;
  ok(s9.marks.pip !== undefined && s9.marks.summit !== undefined && s9.marks.summit > s9.marks.pip,
    `S9: from the summit, past Pip (frame ${s9.marks.pip}) and back over the summit (frame ${s9.marks.summit})`);
  const s10 = takes.S10;
  ok(s10.game.haloCount() >= 24 && s10.game.state === 'title', `S10: the moon wears a halo of ${s10.game.haloCount()}, the title arc is up`);
}

// ------------------------------------------------------------------ 4: the soundtrack plan

{
  const bar = (60 / BPM) * 4;
  ok(SHOTS.every((s) => Math.abs(s.start / bar - Math.round(s.start / bar)) < 1e-9), `every cut on a downbeat: ${SHOTS.map((s) => s.start).join(', ')} s (bar ${bar} s)`);
  const s8 = SHOTS.find((s) => s.id === 'S8');
  const peak = s8.start + s8.peakAt;
  ok(Math.abs(peak / bar - Math.round(peak / bar)) < 1e-9, `S8's hit at ${peak} s is a downbeat`);
  ok(MUSIC_LEVEL > 0.22, `music louder than in game (${MUSIC_LEVEL} vs 0.22)`);
  for (const s of SHOTS) {
    const p = audioPlan(s.id);
    const inShot = p.steps.filter((m) => m.t >= 0);
    const bars = inShot.filter((m) => m.notes.pads.length);
    ok(Math.abs(inShot[0].t) < 1e-9 && bars[0].t === 0 && inShot.at(-1).t < s.dur && p.cues.every((c) => c.t >= 0 && c.t < s.dur),
      `${s.id}: music from frame 0 (a bar line) to the end in ${s.tune}, ${p.cues.length} effect cues`);
  }
  const cue = (id, type) => audioPlan(id).cues.filter((c) => c.type === type);
  const s4 = takes.S4;
  ok(cue('S4', 'bonk').some((c) => Math.abs(c.t * FPS - s4.marks.hit) < 1) && cue('S4', 'stamp').length === 1, 'S4: the bonk on the hit frame, the stamp chord with the stamp');
  ok(cue('S8', 'sting').some((c) => Math.abs(c.t - s8.peakAt) < 1e-9), 'S8: the sting on the music hit');
  ok(cue('S2', 'throw').length === 1 && cue('S2', 'whistle').length > 30, 'S2: the throw, then the ball whistles as it flies');
}

// ------------------------------------------------------------------ 5: ?film through boot()

// Stand-ins: a 2D canvas, the page's elements, WebGL, and an OfflineAudioContext that
// gives silence of the right length.
const ctx2d = new Proxy({}, {
  get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 40 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
  set: () => true,
});
const el = () => ({
  style: { setProperty() {} }, dataset: {}, className: '', textContent: '', innerHTML: '',
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  appendChild() {}, removeAttribute() {}, addEventListener() {},
});
const els = new Map();
globalThis.document = {
  createElement: () => ({ ...el(), width: 0, height: 0, getContext: () => ctx2d }),
  getElementById: (id) => { if (!els.has(id)) els.set(id, el()); return els.get(id); },
  head: el(), body: el(),
};
globalThis.window = { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1, addEventListener() {} };
globalThis.URL.createObjectURL = () => 'blob:film';
class Param {
  constructor(v = 0) { this.value = v; }
  setValueAtTime() { return this; } setTargetAtTime() { return this; } linearRampToValueAtTime() { return this; }
  exponentialRampToValueAtTime() { return this; } cancelScheduledValues() { return this; }
}
let started = 0;
class AudioNodeStub { connect(x) { return x; } }
globalThis.OfflineAudioContext = class {
  constructor(ch, length, rate) { this.ch = ch; this.length = length; this.sampleRate = rate; this.currentTime = 0; this.destination = new AudioNodeStub(); }
  createGain() { return Object.assign(new AudioNodeStub(), { gain: new Param(1) }); }
  createOscillator() { return Object.assign(new AudioNodeStub(), { frequency: new Param(440), start() { started++; }, stop() {} }); }
  createBiquadFilter() { return Object.assign(new AudioNodeStub(), { frequency: new Param(), Q: new Param() }); }
  createDynamicsCompressor() { return Object.assign(new AudioNodeStub(), { threshold: new Param(), ratio: new Param() }); }
  createDelay() { return Object.assign(new AudioNodeStub(), { delayTime: new Param() }); }
  createBuffer(c, len) { const d = new Float32Array(len); return { getChannelData: () => d }; }
  createBufferSource() { return Object.assign(new AudioNodeStub(), { start() {}, stop() {} }); }
  async startRendering() { const d = [new Float32Array(this.length), new Float32Array(this.length)]; return { numberOfChannels: 2, getChannelData: (i) => d[i] }; }
};
const gl = { setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() { this.renders++; }, renders: 0, info: { render: { calls: 1, triangles: 0 } }, domElement: {} };

const { boot } = await import('../src/film.js');
for (const s of SHOTS) {
  delete window.__film;
  await boot(s.id, { gl });
  const F = window.__film;
  let n = 0, err = null;
  try { for (let i = 0; i < F.frames; i++) { F.frame(i); n++; } } catch (e) { err = e.message; }
  let back = false;
  try { F.frame(0); } catch { back = true; }
  started = 0;
  const a = await F.audio(s.id);
  const bytes = Buffer.from(a.wav, 'base64');
  const wavOk = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE' && bytes.length === 44 + a.samples * 4;
  ok(F.ready && F.shot === s.id && n === s.dur * FPS && !err && back && F.shots.length === 10,
    `?film=${s.id}: __film.frame(0..${n - 1}) = ${n} frames${err ? ` (${err})` : ''}, an earlier frame is refused`);
  ok(wavOk && a.samples === s.dur * a.sampleRate && a.seconds === s.dur && started > 20,
    `?film=${s.id}: __film.audio gives a ${a.seconds} s WAV, ${a.samples} samples at ${a.sampleRate} Hz (${started} voices)`);
}
{
  await boot('S99', { gl });
  ok(window.__film.ready === false && /no shot/.test(window.__film.error), '?film=S99: not ready, says there is no such shot');
}

console.log(bad ? `FAIL: ${bad}` : 'film checks ok');
process.exit(bad ? 1 : 0);
