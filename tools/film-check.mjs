// Film mode under node (no browser):  node tools/film-check.mjs
// 1. The cut: S0 S1 S2 S3 S11 S5 S6 S7 S8 S12 S9 S10, ~69 s. Every shot steps exactly
//    duration * 30 frames, the same way twice (seeded), with a finite director camera,
//    and nothing else knocked out than the script says. No shot ever has more balls in
//    its halo (or its ring) than the game's cap allows (MAX_RING), on any frame.
// 2. The scripts hit their marks: each beat within ±2 frames of its scripted frame
//    (S0's ball meets the head on its frame, S11's throw meets Mabel on its frame, S8's
//    halo rises on the hit, S12's card comes up on its frame, ...).
// 3. Framing: what each shot is about is inside the picture (16:9) (S0: the kid and the
//    incoming ball from the very first frame), and the dawn's sun starts behind the moon
//    and rises past its rim.
// 4. The soundtrack: every cut and S8's hit on a downbeat at 120 bpm, louder music,
//    the shot's effects at the frames they happen.
// 5. ?film=S0..S12 through film.js's boot() with a stand-in for WebGL and the DOM:
//    __film.frame(i) for every frame, and __film.audio(shot) gives a WAV of the same
//    length (rendered through audio.js against a stand-in OfflineAudioContext). S11's
//    HUD is the game's own (ui.js's UI and render.js's preview, target ring, tags and
//    chevron, nothing drawn by film.js); S12's card is ui.js's results card with the
//    Ring count of the halo S8's duel built, drawn at about half the frame height (as
//    it is on a phone), and S10 ends on that same halo under the name: RETURN TO SENDER
//    with its letters at least 9% of the frame height for the last 2.5 s, and "free in
//    your browser" under it, all of it in the picture.
import * as THREE from '../vendor/three/three.module.js';
import { SHOTS, Take, FPS, BPM, SUN_AT, MUSIC_LEVEL, audioPlan, FILM_SECONDS } from '../src/film.js';
import { KID, MAX_RING, Game } from '../src/game.js';
import { bottomUI } from '../src/render.js';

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

const CUT = 'S0,S1,S2,S3,S11,S5,S6,S7,S8,S12,S9,S10';
ok(SHOTS.map((s) => s.id).join() === CUT && FILM_SECONDS >= 66 && FILM_SECONDS <= 72 &&
  SHOTS.every((s, i) => s.start === (i ? SHOTS[i - 1].start + SHOTS[i - 1].dur : 0)),
`the cut: ${SHOTS.map((s) => `${s.id} ${s.start}-${s.start + s.dur} s`).join(', ')} (${FILM_SECONDS} s)`);

const framing = {
  // The cold open: the back of the head and the ball coming at it, from the first frame.
  S0(take, f) {
    const g = take.game, b = take.ball('ball'), h = g.headPos(g.player), r = {};
    if (f <= take.shot.marks.hit) r.head = inFrame(h.x, h.y);
    if (f < take.shot.marks.hit) r.ball = !!b && inFrame(b.x, b.y);     // (on the hit frame it is gone)
    if (f > take.shot.marks.hit + 20) r.kid = kidIn(g, g.player);    // (close on the head at the bonk itself)
    return r;
  },
  // Dawn: the kid on top all the way; the sun behind the moon at first, clear of it later.
  S1(take, f) {
    const g = take.game;
    const pos = take.view.pos, d = new THREE.Vector3(SUN_AT[0] - pos[0], SUN_AT[1] - pos[1], SUN_AT[2] - pos[2]).normalize();
    const ray = new THREE.Ray(new THREE.Vector3(...pos), d);
    const hidden = ray.intersectsSphere(new THREE.Sphere(new THREE.Vector3(), 10.6));
    const r = { kid: kidIn(g, g.player), sunIn: inFrame(...SUN_AT) };
    if (f === 0) r.sunHidden = hidden;
    if (f >= 75) r.sunUp = !hidden;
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
  // The duel: both kids, the throw in flight and the aim preview while it is held.
  S11(take) {
    const g = take.game, b = take.ball('throw'), r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    // ...and clear of the power meter at the bottom (render.js bottomUI, 1920x1080).
    const meterNdc = -1 + (2 * (bottomUI(1920, 1080, false) + 10)) / 1080;
    r.meterClear = g.kids.every((k) => [0, KID.headY, 3.3].every((hh) => { const q = g.kidPoint(k, hh); return ndc(q.x, q.y).y > meterNdc; }));
    if (b) r.throw = inFrame(b.x, b.y);
    const pts = take.aim?.preview.points;
    if (pts) { let all = true; for (let i = 0; i < pts.length; i += 2) all &&= inFrame(pts[i], pts[i + 1]); r.preview = all; }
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
  // The results card over the moon and its whole halo.
  S12(take) {
    const g = take.game, r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    let all = true; for (const b of g.balls) if (b.halo) all &&= inFrame(b.x, b.y, 0, 0.99);
    r.halo = all;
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
    if (f >= 120) {
      let all = true; for (const b of g.balls) if (b.halo) all &&= inFrame(b.x, b.y);
      r.halo = all;
      // (The title's size and framing: part 5, on the title boot() builds.)
    }
    return r;
  },
};

const takes = {};
for (const s of SHOTS) {
  const take = new Take(s.id), twin = new Take(s.id);
  const miss = {};
  let frames = 0, same = true, finite = true;
  const most = { halo: take.game.haloCount(), ring: take.game.ringCount() };
  while (take.step()) {
    twin.step();
    frames++;
    most.halo = Math.max(most.halo, take.game.haloCount());
    most.ring = Math.max(most.ring, take.game.ringCount());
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
  ok(most.halo <= MAX_RING && most.ring <= MAX_RING && take.game.capRing === Game.prototype.capRing,
    `${s.id}: at most ${most.halo} in the halo, ${most.ring} in the ring on any frame (the game's cap of ${MAX_RING}, not raised)`);
  const marks = Object.entries(s.marks).map(([k, want]) => [k, want, take.marks[k]]);
  ok(marks.every(([, want, got]) => got !== undefined && Math.abs(got - want) <= 2),
    `${s.id}: marks ${marks.map(([k, want, got]) => `${k} ${got ?? 'never'} (scripted ${want})`).join(', ') || 'none'}`);
  const missed = Object.entries(miss).map(([k, fs]) => `${k} out of frame on ${fs.length} frames (first ${fs[0]})`);
  ok(!missed.length, `${s.id}: framing ${missed.length ? missed.join('; ') : `ok (${Object.keys(framing[s.id](take, take.frames - 1)).join(', ')})`}`);
  const hits = take.events.filter((e) => e.type === 'hit');
  const wantHits = s.id === 'S0' || s.id === 'S11' ? 1 : 0;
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
  const s0 = takes.S0, hit = s0.events.find((e) => e.type === 'hit');
  ok(hit && hit.self && hit.trick === 'RETURN TO SENDER' && s0.game.player.ko, `S0: the kid's own ball, back of the head (${hit?.trick}), pratfall`);
  ok(s0.stamp?.text === 'RETURN TO SENDER' && s0.stamp.from - s0.marks.hit === Math.round(0.35 * FPS), 'S0: the stamp slams in 0.35 s after the bonk');
  {
    // Its very first frame: the kid and the ball already on their way to each other.
    const t0 = new Take('S0');
    setView(t0.view);
    const g = t0.game, b = t0.tracked.ball, h = g.headPos(g.player);
    ok(inFrame(h.x, h.y) && inFrame(b.x, b.y) && g.balls.includes(b), `S0: frame 0 shows the kid and the incoming ball (${Math.hypot(b.x - h.x, b.y - h.y).toFixed(1)} units apart)`);
  }

  // S11: a real duel with the HUD. Mabel's own bot (it throws, its ring goes up), the
  // player's drag shows the preview and the target ring on Mabel, the throw meets her
  // from behind, 1:0, then GO for round 2.
  {
    const t = takes.S11, g = t.game, m = t.mabel, sh = t.shot;
    ok(!Object.hasOwn(g, 'capRing') && g.kids.every((k) => !k.locked || k.ko) && t.events.some((e) => e.type === 'throw' && e.kid === m),
      `S11: a real duel (game rules, nobody locked, Mabel's bot throws ${t.events.filter((e) => e.type === 'throw' && e.kid === m).length} times)`);
    const aims = [];
    const tt = new Take('S11');
    while (tt.step()) if (tt.aim) aims.push({ f: tt.f - 1, hit: tt.aim.preview.hit?.kid?.persona, outcome: tt.aim.preview.outcome, frac: tt.aim.frac, band: tt.aim.band });
    const last = aims.slice(-15);
    ok(aims.length > 30 && aims[0].f === Math.round(sh.aimFrom * FPS) && aims.at(-1).f === sh.marks.release - 1 && last.every((a) => a.hit === 'mabel' && a.outcome === 'orbit'),
      `S11: the drag is held ${aims.length} frames; for its last ${last.length} the preview orbits and the target ring is on Mabel`);
    const fin = aims.at(-1);
    ok(fin.frac >= fin.band[0] && fin.frac <= fin.band[1], `S11: the meter's fill (${fin.frac.toFixed(2)}) sits in its orbit band [${fin.band.map((x) => x.toFixed(2)).join(', ')}]`);
    const h = t.events.find((e) => e.type === 'hit');
    ok(h && h.kid === m && h.ball === t.tracked.throw && t.fromBehind && h.f === t.marks.hit,
      `S11: the player's throw meets Mabel from behind on frame ${h?.f} (scripted ${sh.marks.hit})`);
    const end = t.events.find((e) => e.type === 'roundEnd'), go = t.events.find((e) => e.type === 'state' && e.state === 'play');
    ok(end?.won === true && end.score.player === 1 && end.score.bot === 0 && end.f === h?.f && go && go.f > end.f && g.round === 2,
      `S11: score 1:0 on the hit, round 2's GO on frame ${go?.f} (${((t.frames - go?.f) / FPS).toFixed(1)} s before the cut)`);
    const stamps = t.stamps.map((s) => `${s.text}${s.sub ? ` (${s.sub})` : ''} @${s.from}`);
    ok(t.stamps.map((s) => s.text).join() === 'GOTCHA!,ROUND 2,GO!' && t.stamps[0].from === end?.f && t.stamps[2].from === go?.f,
      `S11: the game's stamps for the round: ${stamps.join(', ')}`);
  }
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
  // S12: the results card of S8's duel (the same seeded duel, played on to its end).
  {
    const t = takes.S12, r = t.result, g = t.game;
    const s8 = SHOTS.find((s) => s.id === 'S8'), s12 = SHOTS.find((s) => s.id === 'S12');
    const twin = s8.duel();
    let n = 0, end = null;
    while (!end && n < FPS * 600) { twin.update(1 / FPS); n++; end = twin.events.find((e) => e.type === 'duelEnd'); twin.events.length = 0; }
    ok(s12.duel !== undefined && end && t.duelEnd === n && r.score.player === end.score.player && r.score.bot === end.score.bot,
      `S12: the end of S8's duel (seed ${s8.duelSeed.toString(16)}): ${r.won ? 'WON' : 'LOST'} ${r.score.player}:${r.score.bot} on frame ${n} of it`);
    ok(t.card && t.card.result === r && r.stats.ring === t.card.halo && r.stats.ring === g.haloCount() && r.stats.ring === twin.haloCount() && r.stats.ring > 0,
      `S12: the card's Ring is ${r.stats.ring}, the halo the duel ends with (on screen ${t.card?.halo} as the card comes up, ${g.haloCount()} at the cut)`);
  }
  const s10 = takes.S10;
  ok(s10.game.haloCount() === takes.S12.result.stats.ring && s10.game.balls.every((b) => b.halo) && s10.game.state === 'title',
    `S10: the moon wears the halo S8's duel built (${s10.game.haloCount()}, the Ring on S12's card), nothing else in the sky, the title arc is up`);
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
  const s0 = takes.S0, s11 = takes.S11;
  ok(cue('S0', 'bonk').some((c) => Math.abs(c.t * FPS - s0.marks.hit) < 1) && cue('S0', 'stamp').length === 1, 'S0: the bonk on the hit frame, the stamp chord with the stamp');
  ok(cue('S11', 'bonk').length === 1 && Math.abs(cue('S11', 'bonk')[0].t * FPS - s11.marks.hit) < 1 && cue('S11', 'throw').length >= 2,
    `S11: the bonk on Mabel's hit frame, ${cue('S11', 'throw').length} throws heard`);
  ok(cue('S8', 'sting').some((c) => Math.abs(c.t - s8.peakAt) < 1e-9), 'S8: the sting on the music hit');
  ok(cue('S2', 'throw').length === 1 && cue('S2', 'whistle').length > 30, 'S2: the throw, then the ball whistles as it flies');
}

// ------------------------------------------------------------------ 5: ?film through boot()

// Stand-ins: a 2D canvas, the page's elements, WebGL, and an OfflineAudioContext that
// gives silence of the right length.
// measureText: about Arial Black's widths (a space a third of the font size, any other
// glyph 0.8 of it, wider than its average capital), so the title's width is near the real one.
let font = '';
const glyphW = (t) => { const px = Number(/([\d.]+)px/.exec(font)?.[1] ?? 50); return [...String(t)].reduce((a, ch) => a + (ch === ' ' ? 0.333 : 0.8) * px, 0); };
const ctx2d = new Proxy({}, {
  get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: glyphW(t) }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k === 'font' ? font : () => {}),
  set: (_, k, v) => { if (k === 'font') font = String(v); return true; },
});
/** A page element: its classes are real (a Set), so the checks can read what the UI set. */
const el = () => {
  const cls = new Set(), kids = new Map();
  const e = {
    style: { setProperty() {} }, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 0,
    get className() { return [...cls].join(' '); },
    set className(v) { cls.clear(); for (const c of String(v).split(/\s+/)) if (c) cls.add(c); },
    classList: {
      add: (...c) => c.forEach((x) => cls.add(x)), remove: (...c) => c.forEach((x) => cls.delete(x)),
      toggle: (c, on = !cls.has(c)) => { if (on) cls.add(c); else cls.delete(c); return on; }, contains: (c) => cls.has(c),
    },
    querySelector: (q) => { if (!kids.has(q)) kids.set(q, el()); return kids.get(q); },
    appendChild() {}, removeAttribute(a) { if (a === 'class') cls.clear(); }, addEventListener() {}, setAttribute() {}, focus() {},
  };
  return e;
};
const els = new Map();
globalThis.document = {
  createElement: () => Object.assign(el(), { width: 0, height: 0, getContext: () => ctx2d }),
  getElementById: (id) => { if (!els.has(id)) els.set(id, el()); return els.get(id); },
  head: el(), body: el(),
};
globalThis.window = { innerWidth: 1920, innerHeight: 1080, devicePixelRatio: 1, addEventListener() {}, matchMedia: () => ({ matches: false }) };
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

const { boot, cardFit, CARD_SHARE } = await import('../src/film.js');
for (const s of SHOTS) {
  delete window.__film;
  await boot(s.id, { gl });
  const F = window.__film;
  const body = document.body.classList, $ = (id) => document.getElementById(id);
  // What the page shows, frame by frame, for the HUD and card shots.
  const seen = [];
  const probe = (i) => {
    if (!s.hud && !s.card) return;
    const r = F.renderer, at = r.aimTarget;
    seen[i] = {
      score: $('score').innerHTML, scoreOn: $('score').classList.contains('show'),
      timer: String($('timer').textContent), timerOn: $('timer').classList.contains('show'),
      meterOn: $('meter').classList.contains('show'), fill: $('meter-fill').dataset.outcome,
      target: at && !at.self ? at.kid.persona : null, ringOn: r.targetRing?.visible,
      card: $('card').innerHTML, cardOn: $('card').classList.contains('show'),
    };
  };
  // The end title (S10), as boot() built it, through the take's camera at 16:9: the
  // letters' cap height as a share of the frame, every glyph box in the picture.
  const names = [];
  const nameProbe = (i) => {
    const T = F.renderer.titleText;
    if (!s.name || !T) return;
    setView(F.take.view);
    const u = T.userData, z = T.children[0].position.z, a = T.rotation.z, c = Math.cos(a), sn = Math.sin(a);
    const w = (x, y) => [T.position.x + x * c - y * sn, T.position.y + x * sn + y * c];
    const share = (h) => { const y0 = ndc(...w(0, u.radius - s.name.drop), z).y, y1 = ndc(...w(0, u.radius - s.name.drop + h), z).y; return (y1 - y0) / 2; };
    let inside = true;
    for (const cs of [u.corners, u.subCorners]) for (let j = 0; j < cs.length; j += 2) inside &&= inFrame(...w(cs[j], cs[j + 1]), z, 0.98);
    names[i] = { cap: share(u.cap), sub: share(u.cap * s.name.sub.size), inside, opacity: T.visible ? T.children[0].material.opacity : 0 };
  };
  let n = 0, err = null;
  try { for (let i = 0; i < F.frames; i++) { F.frame(i); probe(i); nameProbe(i); n++; } } catch (e) { err = e.message; }
  if (s.name) {
    const hold = names.slice(F.frames - Math.round(2.5 * FPS));
    const lo = (k) => Math.min(...hold.map((x) => x?.[k] ?? 0));
    const T = F.renderer.titleText;
    ok(hold.length === 75 && hold.every((x) => x && x.inside && x.opacity >= 0.999) && lo('cap') >= 0.09 && lo('sub') >= 0.03 && names[F.take.marks.title - 1]?.opacity === 0,
      `?film=${s.id}: RETURN TO SENDER up from frame ${F.take.marks.title}; for the last 2.5 s fully up and in the picture, its letters ` +
      `${(lo('cap') * 100).toFixed(1)}% of the frame height (${Math.round(lo('cap') * 1080)} px at 1080p, want >= 9%), ` +
      `"${s.name.sub.text}" under it at ${(lo('sub') * 100).toFixed(1)}% (${Math.round(lo('sub') * 1080)} px)`);
    ok(T?.userData.subCorners.length > 0 && T.children[0].material.map?.image.width <= 8192,
      `?film=${s.id}: the title is models.js's title arc at film size (texture ${T?.children[0].material.map?.image.width}x${T?.children[0].material.map?.image.height})`);
  }
  if (s.hud) {
    const t = F.take, rel = t.marks.release, hit = t.marks.hit, own = (k) => !Object.hasOwn(F.renderer, k);
    ok(body.contains('film-hud') && F.ui?.constructor.name === 'UI' && own('syncTags') && own('syncMarker') && own('syncEdgeMarkers') && own('syncAimMarks'),
      `?film=${s.id}: the game's own HUD: ui.js's UI, render.js's tags, chevron, edge arrows and aim marks (none replaced by film.js)`);
    const pre = seen[rel - 1], after = seen[rel + 1];
    ok(pre.meterOn && pre.fill === 'orbit' && pre.target === 'mabel' && pre.ringOn && !after.meterOn && !after.target,
      `?film=${s.id}: while the drag is held the meter shows (${pre.fill}) and the target ring lights on Mabel; both go on the release`);
    const sc = (i) => seen[i].score.replace(/<[^>]*>/g, '|').split('|').filter((x) => /^\d+$/.test(x)).slice(0, 2).join(':');
    ok(seen.every((x) => x.scoreOn && x.timerOn !== undefined) && sc(hit - 1) === '0:0' && sc(hit) === '1:0' && sc(F.frames - 1) === '1:0',
      `?film=${s.id}: the score reads ${sc(hit - 1)} before the hit, ${sc(hit)} on it and to the end`);
    const go = t.marks.go;
    ok(seen[0].timerOn && seen[0].timer === '60' && seen[hit - 1].timerOn && !seen[go - 2].timerOn && seen[go].timerOn && seen[go].timer === '60',
      `?film=${s.id}: the round timer runs (${seen[0].timer} .. ${seen[hit - 1].timer}), hides between rounds, back at ${seen[go].timer} on GO`);
  }
  if (s.card) {
    const t = F.take, c = t.marks.card, ring = t.result.stats.ring;
    const row = /Ring<\/td><td>(\d+) snowball/.exec(seen[F.frames - 1].card);
    ok(body.contains('film-card') && F.ui?.constructor.name === 'UI' && !seen[c - 1].cardOn && seen[c].cardOn && row && Number(row[1]) === ring && ring === F.take.game.haloCount(),
      `?film=${s.id}: ui.js's results card comes up on frame ${c} (${/card-stamp[^>]*>([^<]*)</.exec(seen[c].card)?.[1]}), Ring ${row?.[1]} = the halo on screen (${F.take.game.haloCount()})`);
    // Readable on a phone: the card fills about half the frame height, whatever size the frame is.
    const scale = Number(/scale\(([\d.]+)\)/.exec($('card').style.transform)?.[1]);
    const share = (w, h, ch, cw = 380) => (cardFit({ offsetHeight: ch, offsetWidth: cw }, w, h) * ch) / h;
    const shares = [[1920, 1080, 480], [2560, 1440, 480], [3840, 2160, 420], [1920, 1080, 300]].map(([w, h, ch]) => share(w, h, ch));
    ok(Math.abs(scale - cardFit($('card'))) < 1e-4 && Math.abs((scale * 480) / 1080 - CARD_SHARE) < 0.01 && shares.every((x) => Math.abs(x - CARD_SHARE) < 0.01),
      `?film=${s.id}: the card is drawn at x${scale} (${Math.round(CARD_SHARE * 100)}% of the frame height, as on a phone; ${shares.map((x) => `${Math.round(x * 100)}%`).join(' ')} at 1080p, 1440p, 4K, short card)`);
  }
  let back = false;
  try { F.frame(0); } catch { back = true; }
  started = 0;
  const a = await F.audio(s.id);
  const bytes = Buffer.from(a.wav, 'base64');
  const wavOk = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE' && bytes.length === 44 + a.samples * 4;
  ok(F.ready && F.shot === s.id && n === s.dur * FPS && !err && back && F.shots.map((x) => x.id).join() === CUT,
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
