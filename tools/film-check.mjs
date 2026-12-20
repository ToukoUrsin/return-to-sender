// Film mode under node (no browser):  node tools/film-check.mjs
// 1. The cut: S1 S2 S11 S5 S6 S7 S8 S13 S12 S9 S14 S15 S10, 77 s (under 80). Every shot steps exactly
//    duration * 30 frames, the same way twice (seeded), with a finite director camera,
//    and nothing else knocked out than the script says. No shot ever has more balls in
//    its halo (or its ring) than its mode's cap allows (a duel's MAX_RING, Snowball Storm's
//    STORM.ringMax), on any frame, and no cap is raised. A shot
//    that runs its clock fast or slow (scale) does it through the game's time (or, in a
//    real duel, as a playback speed of the same duel) and labels every frame off 1x
//    ("4x", "0.3x"); no other shot's time runs off 1x but the game's own slow motion.
// 2. The scripts hit their marks: each beat within ±2 frames of its scripted frame
//    (S2's ball meets the back of the head, S11's and S13's throws meet Mabel, S8's halo
//    rises on the hit, S12's card comes up on its frame, S14's bot goes down, S15's hit, ...).
//    #86: S14 is a real seeded Snowball Storm (storm.js, its bots joining and leaving, the
//    player's bot too) with a big halo of its own (<= its cap of 40), a bot knocked out with the
//    combo lit, the storm's HUD and banner; S15 a real seeded Duel a friend (versus.js), each
//    kid played by a bot, both players' aims (the throws they really make) and one hitting the other.
// 3. Framing: what each shot is about is inside the picture (16:9) (S2, one wide shot:
//    the whole moon and the whole kid on every frame, no close-up, the ball from the
//    throw to the bonk, the small stamp clear of the kid; S13: both kids at the throw, then the tracking shot with the ball
//    within the middle third of the frame all through the lap, Mabel and the ball as it
//    comes at her back, and after the hit the whole lap's ring), S13 is not S2's picture
//    (angle, colour, stamp, the film's only slow motion: S2 never under 1x), the film's first frame
//    is the kid on the moon, and the dawn's sun starts behind the moon and rises past its rim.
// 4. The soundtrack: every cut, S2's bonk, S8's hit, S13's, S14's and S15's hits on a downbeat at 120
//    bpm, louder music, the shot's effects at the frames they happen.
// 5. ?film=S1..S15 through film.js's boot() with a stand-in for WebGL and the DOM:
//    __film.frame(i) for every frame, and __film.audio(shot) gives a WAV of the same
//    length (rendered through audio.js against a stand-in OfflineAudioContext). S11's
//    HUD is the game's own (ui.js's UI and render.js's preview, target ring, tags and
//    chevron, nothing drawn by film.js); S12's card is ui.js's results card of S13's duel
//    (#78: README.md's S12 row says its result, and its Around the World counts S13's hit;
//    S13's label reads README.md's speed), with the Ring count of the halo it built, drawn at about
//    half the frame height (as it is on a phone); the speed label is on the page on
//    exactly the frames whose clock is off 1x, reading the clock; and S10 ends on S8's duel's halo under the name: RETURN TO SENDER
//    with its letters at least 9% of the frame height for the last 2.5 s, and "free in
//    your browser" under it, all of it in the picture. #86: S14's page shows the storm's own
//    HUD (ui.js: points, the combo, mittens, the halo count = the halo on screen) and its
//    banner on the knock-out; S15's the duel's score and both previews, each edged in its
//    player's colour, P1's and P2's name tags (render.js's own), and no power meter.
import fs from 'fs';
import * as THREE from '../vendor/three/three.module.js';
import { SHOTS, Take, FPS, BPM, SUN_AT, MUSIC_LEVEL, audioPlan, FILM_SECONDS, speedLabel, STORM_FILM_TUNE } from '../src/film.js';
import { KID, MAX_RING, Game } from '../src/game.js';
import { bottomUI, stampBox } from '../src/render.js';
import { CREW } from '../src/crew.js';
import { STORM, Storm } from '../src/storm.js';
import { VS_PLAYERS } from '../src/versus.js';
import { stormTune } from '../src/music.js';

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

const CUT = 'S1,S2,S11,S5,S6,S7,S8,S13,S12,S9,S14,S15,S10';
ok(SHOTS.map((s) => s.id).join() === CUT && FILM_SECONDS >= 65 && FILM_SECONDS < 80 &&
  SHOTS.every((s, i) => s.start === (i ? SHOTS[i - 1].start + SHOTS[i - 1].dur : 0)),
`the cut: ${SHOTS.map((s) => `${s.id} ${s.start}-${s.start + s.dur} s`).join(', ')} (${FILM_SECONDS} s)`);

const framing = {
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
  // The joke in one wide take (#69): the whole moon (its rim all round) on every frame, the
  // whole kid, the ball from the throw to the bonk, the whole trail as it draws until the
  // push in (shot.homeAt); once the stamp is down, the kid clear of it (the stamp's box
  // where it lands, 1920x1080).
  S2(take, f) {
    const g = take.game, b = take.ball('ball'), h = g.headPos(g.player), r = { head: inFrame(h.x, h.y), kid: kidIn(g, g.player) };
    const R = g.level.bodies[0].r;
    let rim = true;
    for (let i = 0; i < 48; i++) rim &&= inFrame(R * Math.cos((i / 48) * 2 * Math.PI), R * Math.sin((i / 48) * 2 * Math.PI));
    r.wholeMoon = rim;
    r.noCloseUp = take.view.dist >= take.shot.home.dist - 0.5;      // never nearer than the push in's end (46)
    if (b && f > take.marks.throw + 2) r.ball = inFrame(b.x, b.y);
    const tr = take.traces[0];
    if (tr && f <= Math.round(take.shot.homeAt[0] * FPS)) { let all = true; for (let i = 0; i < tr.pts.length; i += 2) all &&= inFrame(tr.pts[i], tr.pts[i + 1], 0, 0.99); r.trail = all; }
    const st = take.stamp;
    if (st && f >= st.from) {
      const bx = stampBox(1920, 1080, st.text, st.sub, st.kind), cy = (st.y / 100) * 1080;
      r.stampClear = [0, KID.headY, 3.3].every((hh) => {
        const q = g.kidPoint(g.player, hh), p = ndc(q.x, q.y), sx = ((p.x + 1) / 2) * 1920, sy = ((1 - p.y) / 2) * 1080;
        return Math.abs(sx - 960) > bx.hw + 24 || Math.abs(sy - cy) > bx.hh + 24;      // and some air

      });
    }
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
  // The peak (#66): both kids for the throw; the tracking shot, the ball within the middle
  // third of the frame (|NDC| <= 1/3 both ways) all through the lap; the ball in the
  // picture and Mabel as it comes over the horizon at her back; after the hit, Mabel and
  // the ball's whole lap (its trail) in the picture.
  S13(take, f) {
    const g = take.game, m = take.mabel, b = take.ball('throw'), sh = take.shot, r = {}, hit = sh.marks.hit;
    if (f <= Math.round(sh.throwAt * FPS) + 3) { r.player = kidIn(g, g.player); r.mabel = kidIn(g, m); }
    if (f >= Math.round(sh.rideFrom * FPS) && f <= Math.round(sh.rideTo * FPS)) {
      const q = b && ndc(b.x, b.y);
      r.rideMiddleThird = !!b && Math.abs(q.x) <= 1 / 3 && Math.abs(q.y) <= 1 / 3;
    }
    if (f > Math.round(sh.rideTo * FPS) && f < hit) r.ball = !!b && inFrame(b.x, b.y);
    if (f >= Math.round((sh.hitAt - 0.6) * FPS)) r.mabel = kidIn(g, m);
    const tr = take.traces[0];
    if (f >= hit + 50) { let all = !!tr; for (let i = 0; tr && i < tr.pts.length; i += 2) all &&= inFrame(tr.pts[i], tr.pts[i + 1], 0, 0.99); r.ring = all; }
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
    if (f < 22 || f > 110) r.kid = kidIn(g, g.player);
    if (b && f > take.marks.throw + 10 && f < 105) r.ball = inFrame(b.x, b.y);
    if (f > 40 && f < 75) r.pip = kidIn(g, take.pip);
    return r;
  },
  // #86: the storm: every kid on the moon (the one knocked out too), and its whole halo.
  S14(take) {
    const g = take.game, r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    let all = true; for (const b of g.balls) if (b.halo) all &&= inFrame(b.x, b.y, 0, 0.99);
    r.halo = all;
    return r;
  },
  // #86: the duel: both kids, each aim's whole preview while it shows, every ball the two throw.
  S15(take) {
    const g = take.game, r = {};
    for (const k of g.kids) r[k.name] = kidIn(g, k);
    for (const a of take.aims) { let all = true; const p = a.preview.points; for (let i = 0; i < p.length; i += 2) all &&= inFrame(p[i], p[i + 1]); r[`preview ${a.kid.name}`] = all; }
    let balls = true; for (const b of g.balls) if (!b.halo) balls &&= inFrame(b.x, b.y);
    r.balls = balls;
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
  // The clock: each frame's speed, whether it is labelled, and time running off 1x unlabelled.
  const speeds = [], clockBad = [];
  let lastEnd = -Infinity;
  while (take.step()) {
    twin.step();
    frames++;
    const g = take.game, f = take.f - 1, sp = take.speed;
    speeds.push(sp);
    if (take.fresh.some((e) => e.type === 'roundEnd')) lastEnd = f;
    const gameOwn = f - lastEnd < 4 * FPS || g.hitStop > 0;      // the game's own slow motion after a knock-out
    const film = g.filmScale !== undefined ? g.filmScale : g.timeScale;
    const labelled = take.label === speedLabel(sp) && (Math.abs(sp - 1) < 0.05 || take.label !== null);
    const clockOk = s.scale
      ? labelled && Math.abs(film - sp) < 1e-9 && (g.filmScale !== undefined || Math.abs(g.timeScale - sp) < 1e-9 || gameOwn)
      : sp === 1 && take.label === null && (g.filmScale ?? 1) === 1 && (Math.abs(g.timeScale - 1) < 0.01 || gameOwn);
    if (!clockOk) clockBad.push(f);
    most.halo = Math.max(most.halo, take.game.haloCount());
    most.ring = Math.max(most.ring, take.game.ringCount());
    if (fingerprint(take.game) !== fingerprint(twin.game)) same = false;
    const v = take.view;
    if (![...v.pos, ...v.look, v.roll, v.fov].every(Number.isFinite)) { finite = false; continue; }
    setView(v);
    const r = framing[s.id](take, take.f - 1);
    for (const [k, val] of Object.entries(r)) if (!val) (miss[k] ||= []).push(take.f - 1);
  }
  take.speeds = speeds;
  takes[s.id] = take;
  ok(frames === s.dur * FPS && take.step() === false, `${s.id} ${s.title}: ${frames} frames = ${s.dur} s x ${FPS}`);
  const off = speeds.filter((x) => Math.abs(x - 1) >= 0.05);
  ok(!clockBad.length, `${s.id}: the clock ${off.length ? `runs off 1x on ${off.length} frames (${Math.min(...speeds).toFixed(2)}x..${Math.max(...speeds).toFixed(2)}x), each labelled` : 'stays at 1x, no label'}` +
    `${clockBad.length ? `; wrong on ${clockBad.length} frames (first ${clockBad[0]})` : ''}`);
  ok(same && finite, `${s.id}: the same take twice (seeded), camera always finite`);
  // The cap of the shot's mode (#86: a storm's is its own, 40), never raised.
  const cap = take.game.storm ? STORM.ringMax : MAX_RING;
  ok(most.halo <= cap && most.ring <= cap && take.game.ringMax === cap && take.game.capRing === Game.prototype.capRing,
    `${s.id}: at most ${most.halo} in the halo, ${most.ring} in the ring on any frame (${take.game.storm ? "Snowball Storm's" : "a duel's"} cap of ${cap}, not raised)`);
  take.most = most;
  const marks = Object.entries(s.marks).map(([k, want]) => [k, want, take.marks[k]]);
  ok(marks.every(([, want, got]) => got !== undefined && Math.abs(got - want) <= 2),
    `${s.id}: marks ${marks.map(([k, want, got]) => `${k} ${got ?? 'never'} (scripted ${want})`).join(', ') || 'none'}`);
  const missed = Object.entries(miss).map(([k, fs]) => `${k} out of frame on ${fs.length} frames (first ${fs[0]})`);
  ok(!missed.length, `${s.id}: framing ${missed.length ? missed.join('; ') : `ok (${Object.keys(framing[s.id](take, take.frames - 1)).join(', ')})`}`);
  const hits = take.events.filter((e) => e.type === 'hit');
  const wantHits = s.id === 'S2' || s.id === 'S11' ? 1 : 0;
  // S8, S13, S14 and S15 film real games: their knock-outs are the game's own (checked below).
  if (!['S8', 'S13', 'S14', 'S15'].includes(s.id)) ok(hits.length === wantHits, `${s.id}: ${hits.length} knock-out${hits.length === 1 ? '' : 's'}${hits.map((e) => ` (${e.kid.name}, ${e.trick ?? 'plain'}, frame ${e.f})`).join('')}, want ${wantHits}`);
}

// What the shots are about, beyond the frames.
{
  // S2: the joke end to end in one take. The first frame is the kid on the moon (S1's dawn
  // opens the film); the throw is flat and fast, goes all the way round (sped up), and the
  // kid's own ball hits the back of their head on the downbeat at 10 s.
  {
    const s2 = takes.S2, sh = s2.shot, hit = s2.events.find((e) => e.type === 'hit'), b = s2.tracked.ball, p = s2.game.player;
    // Knocked forward, the way the kid faces: hit from behind.
    ok(hit && hit.self && hit.ball === b && hit.trick === 'RETURN TO SENDER' && p.koDir === p.facing && hit.laps > 0.9 && b.outcome === 'orbit' && p.ko,
      `S2: the kid's own ball, all the way round (${hit?.laps.toFixed(2)} laps), into the back of the head (${hit?.trick}), pratfall`);
    // #69: the joke at real speed (the lap sped up, labelled): no frame slower than 1x, and
    // the return at 1x for the last second into the bonk.
    const fast = s2.speeds.filter((x) => x >= sh.fast - 0.01).length, s2min = Math.min(...s2.speeds);
    const real = s2.speeds.slice((hit?.f ?? 0) - FPS, (hit?.f ?? 0) + 1).every((x) => x === 1);
    ok(fast >= 10 && s2min >= 1 && real && hit?.f === sh.marks.hit && sh.start * FPS + hit.f === 10 * FPS,
      `S2: ${fast} frames at ${sh.fast}x round the far side, none slower than 1x (slowest ${s2min.toFixed(2)}x), the return at 1x; the bonk on frame ${hit?.f}, ${((sh.start * FPS + hit?.f) / FPS).toFixed(2)} s into the film`);
    // The stamp: the small one (S13's AROUND THE WORLD is the big one), on the moon's face.
    const s2box = stampBox(1920, 1080, s2.stamp?.text ?? '', '', s2.stamp?.kind), s13st = takes.S13.stamps[0];
    const s13box = stampBox(1920, 1080, s13st?.text ?? '', s13st?.sub ?? '', s13st?.kind);
    ok(s2.stamp?.text === 'RETURN TO SENDER' && s2.stamp.from - s2.marks.hit === Math.round(0.35 * FPS) && s2.stamp.kind === 'small' && s2box.hh < s13box.hh,
      `S2: the small stamp (${s2.stamp?.kind}, ${Math.round(2 * s2box.hh)} px tall at 1080p; S13's ${s13st?.kind} ${Math.round(2 * s13box.hh)} px) slams in 0.35 s after the bonk, ${s2.stamp?.y}% down`);
    // S13 is the film's only slow motion.
    const slowShots = SHOTS.filter((s) => takes[s.id].speeds.some((x) => x < 1 - 1e-9)).map((s) => s.id);
    ok(slowShots.join() === 'S13', `the film's only slow motion is S13's (shots with a frame under 1x: ${slowShots.join(', ') || 'none'})`);
  }
  {
    // The film's first frame (S1's) is the kid on the moon.
    const t0 = new Take(SHOTS[0].id);
    t0.step();
    setView(t0.view);
    ok(SHOTS[0].id === 'S1' && kidIn(t0.game, t0.game.player), `the first frame (${SHOTS[0].id}) is the kid on the moon`);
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
  // S13: a real duel (game rules, both kids played by their bots, nothing scripted but the
  // clock), in which the player's flat throw goes all the way round and takes Mabel from
  // behind: AROUND THE WORLD, on its frame (52 s into the film), its stamp, slow motion.
  {
    const t = takes.S13, sh = t.shot, g = t.game, m = t.mabel;
    const h = t.events.find((e) => e.type === 'hit');
    const thr = t.events.find((e) => e.type === 'throw' && e.ball === h?.ball);
    ok(!Object.hasOwn(g, 'capRing') && g.kids.every((k) => !k.locked || k.ko) && !t.events.some((e) => e.type === 'hit' && e.f < h?.f),
      `S13: a real duel on ${g.level.name} (seed ${sh.duelSeed.toString(16)}, the game's rules, nobody locked, no knock-out before the one it is about)`);
    ok(h && h.kid === m && h.ball.owner === g.player && h.ball === t.tracked.throw && h.trick === 'AROUND THE WORLD' && t.fromBehind && h.laps >= 0.85 &&
      h.ball.outcome === 'orbit' && thr?.f === Math.round(sh.throwAt * FPS),
      `S13: the player's throw (frame ${thr?.f}) goes ${h?.laps.toFixed(2)} of the way round and meets Mabel from behind (${h?.trick}) on frame ${h?.f}`);
    ok(sh.start * FPS + h?.f === 52 * FPS && t.stamps[0]?.text === 'AROUND THE WORLD' && t.stamps[0].from === h.f,
      `S13: the hit ${((sh.start * FPS + h?.f) / FPS).toFixed(2)} s into the film, its stamp ${t.stamps.map((s) => `${s.text} @${s.from}`).join(', ')}`);
    const slow = t.speeds.slice(h.f - 20, h.f + 1).every((x) => Math.abs(x - sh.slow) < 0.01), fast = t.speeds.filter((x) => x >= sh.fast - 0.01).length;
    ok(slow && fast >= 5, `S13: slow motion (${sh.slow}x) for the last 20 frames into the hit, ${fast} frames at ${sh.fast}x round the far side`);
    // The same duel whatever the clock: played at 1x, the hit comes at the same duel time.
    const twin = sh.duel();
    let n = 0, at1 = null;
    while (!at1 && n < FPS * 120) { twin.update(1 / FPS); n++; if (twin.events.some((e) => sh.isHit(e))) at1 = n; twin.events.length = 0; }
    const duelT = t.duelFrom / FPS + t.speeds.slice(0, h.f + 1).reduce((a, x) => a + x / FPS, 0);
    ok(at1 && duelT > (at1 - 1) / FPS - 1e-6 && duelT < (at1 + sh.slow) / FPS + 1e-6,
      `S13: the clock only changes how fast it plays: at 1x the same duel has the same hit, ${(at1 / FPS).toFixed(2)} s in (the take's at ${duelT.toFixed(3)} s of it)`);
    // The tracking shot (#66): the camera rides with the ball, the moon turning under it
    // (the camera's roll follows the ball round), from behind and above it.
    const rt = new Take('S13'), from = Math.round(sh.rideFrom * FPS), to = Math.round(sh.rideTo * FPS);
    let turned = 0, prev = null, behind = 0, n2 = 0;
    while (rt.step()) {
      const f = rt.f - 1, b = rt.ball('throw'), v = rt.view;
      if (f < from || f > to || !b) continue;
      if (prev !== null) turned += Math.atan2(Math.sin(v.roll - prev), Math.cos(v.roll - prev));
      prev = v.roll;
      n2++;
      if ((b.x - v.pos[0]) * b.vx + (b.y - v.pos[1]) * b.vy > 0) behind++;
    }
    ok(n2 === to - from + 1 && Math.abs(turned) > 3 && behind === n2,
      `S13: the camera rides with the ball for ${n2} frames (${sh.rideFrom}-${sh.rideTo} s), from behind it, the moon turning ${Math.abs(turned).toFixed(2)} rad under it`);
    // Not S2's picture: another angle (above), another colour, another stamp, the only slow motion under S2's.
    const s2 = takes.S2, s2min = Math.min(...s2.speeds), s13min = Math.min(...t.speeds);
    ok(s2min >= 0.5 - 1e-9 && s13min < s2min && t.traces[0]?.color === CREW.mabel.style.parka && s2.traces[0]?.color !== t.traces[0]?.color &&
      t.stamps[0]?.text !== s2.stamp?.text && sh.burst?.n > 34,
      `S13 is not S2's picture: slowest ${s13min.toFixed(2)}x (S2 no slower than ${s2min.toFixed(2)}x), the lap in Mabel's green ` +
      `(#${t.traces[0]?.color.toString(16)}, S2's #${s2.traces[0]?.color.toString(16)}), ${t.stamps[0]?.text} (S2 ${s2.stamp?.text}), a burst of ${sh.burst?.n} on the hit`);
  }
  const s9 = takes.S9;
  ok(s9.marks.pip !== undefined && s9.marks.summit !== undefined && s9.marks.summit > s9.marks.pip,
    `S9: from the summit, past Pip (frame ${s9.marks.pip}) and back over the summit (frame ${s9.marks.summit})`);
  // S12: the results card of S13's duel (the same seeded duel, played on to its end). #78
  // (playtest 8: it showed S8's duel, "Around the World 0" right after S13's hit, and
  // "WON 2:0" where README.md said 2:1): its Around the World row counts S13's hit, and
  // README.md's S12 row gives the card's own result.
  {
    const t = takes.S12, r = t.result, g = t.game;
    const s13 = SHOTS.find((s) => s.id === 'S13'), s12 = SHOTS.find((s) => s.id === 'S12');
    const twin = s13.duel();
    let n = 0, end = null, atw = 0;
    while (!end && n < FPS * 600) {
      twin.update(1 / FPS); n++;
      end = twin.events.find((e) => e.type === 'duelEnd');
      atw += twin.events.filter((e) => s13.isHit(e)).length;
      twin.events.length = 0;
    }
    const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const row = readme.match(/^\| S12 \|[^\n]*$/m)?.[0] ?? '';
    const said = row.match(/\b(WON|LOST|a win|a loss)\b[^\d]*(\d):(\d)/i);
    const saysWin = said && /won|win/i.test(said[1]);
    ok(s12.duel !== undefined && end && t.duelEnd === n && r.score.player === end.score.player && r.score.bot === end.score.bot && r.won === end.won && /S13's duel/.test(row),
      `S12: the end of S13's duel (seed ${s13.duelSeed.toString(16)}): ${r.won ? 'WON' : 'LOST'} ${r.score.player}:${r.score.bot} on frame ${n} of it; README.md's S12 row names S13's duel ${/S13's duel/.test(row)}`);
    ok(said && saysWin === r.won && Number(said[2]) === r.score.player && Number(said[3]) === r.score.bot,
      `S12: README.md says "${said?.[0] ?? 'no result'}", the card says ${r.won ? 'WON' : 'LOST'} ${r.score.player}:${r.score.bot}`);
    ok(r.stats.atw >= 1 && r.stats.atw >= atw,
      `S12: the card's Around the World is ${r.stats.atw} (S13's hit is one of them: ${atw} in its duel)`);
    ok(t.card && t.card.result === r && r.stats.ring === t.card.halo && r.stats.ring === g.haloCount() && r.stats.ring === twin.haloCount() && r.stats.ring > 0,
      `S12: the card's Ring is ${r.stats.ring}, the halo the duel ends with (on screen ${t.card?.halo} as the card comes up, ${g.haloCount()} at the cut)`);
  }
  // S10: the halo S8's duel built (the one that rose in S8).
  {
    const s8 = SHOTS.find((s) => s.id === 'S8'), twin = s8.duel();
    let n = 0, end = null;
    while (!end && n < FPS * 600) { twin.update(1 / FPS); n++; end = twin.events.find((e) => e.type === 'duelEnd'); twin.events.length = 0; }
    const s10 = takes.S10;
    ok(end && s10.game.haloCount() === end.stats.ring && end.stats.ring > 0 && s10.game.balls.every((b) => b.halo) && s10.game.state === 'title',
      `S10: the moon wears the halo S8's duel built (${s10.game.haloCount()}, its Ring ${end?.stats.ring}), nothing else in the sky, the title arc is up`);
  }
  // #86: S14, Snowball Storm: a real seeded storm (storm.js's own rules and cap, its bots and
  // the player's bot, nothing scripted), a bot down on the downbeat with the combo lit under
  // the halo that storm built (bigger than a duel's cap, never over the storm's), its banner,
  // and the storm's music for a halo that size.
  {
    const t = takes.S14, sh = t.shot, g = t.game, e = t.ko, hitF = t.marks.hit;
    ok(g instanceof Storm && g.storm && g.ringMax === STORM.ringMax && !Object.hasOwn(g, 'capRing') && !sh.cue && g.kids.every((k) => !k.locked),
      `S14: a real Snowball Storm (seed ${sh.duelSeed}, storm.js's rules and cap of ${g.ringMax}, nobody locked, no script), wave ${g.wave}, ${g.bots.length} bots on the moon`);
    const haloAt = e ? t.haloAtKo : null;
    ok(e && hitF === sh.marks.hit && e.combo > 1 && haloAt > MAX_RING && haloAt <= STORM.ringMax && t.most.halo <= STORM.ringMax,
      `S14: ${e?.kid.name} goes down on frame ${hitF} (scripted ${sh.marks.hit}), +${e?.gain} at combo x${e?.combo}, under a halo of ${haloAt} ` +
      `(a duel's cap is ${MAX_RING}, the storm's ${STORM.ringMax}; most on any frame ${t.most.halo}), ${g.points} points`);
    ok(t.banners.some((b) => b.from === hitF && b.text === `+${e?.gain}` && b.sub === `COMBO ×${e?.combo}`),
      `S14: the game's banner on the knock-out: ${t.banners.map((b) => `${b.text} ${b.sub} @${b.from}`).join(', ')}`);
    // The same storm at 1x on a twin: the knock-out on the same frame of it.
    const twin = sh.duel();
    let n = 0, at1 = null;
    while (!at1 && n < FPS * 600) { twin.update(1 / FPS); n++; if (twin.events.some((x) => sh.isKo(x, twin))) at1 = n; twin.events.length = 0; }
    ok(at1 === t.duelFrom + hitF + 1, `S14: the take is ${(t.duelFrom / FPS).toFixed(1)} s into the storm; played straight, it has the same knock-out ${(at1 / FPS).toFixed(2)} s in`);
    ok(sh.tune === 'storm' && stormTune(haloAt) === STORM_FILM_TUNE, `S14: the storm's music for a halo of ${haloAt} (${STORM_FILM_TUNE.name}), as the game plays it`);
  }
  // #86: S15, Duel a friend: a real seeded duel between two players (versus.js), each kid
  // played by a bot; each player's aim shows the throw that player really makes, then one
  // knocks the other out on the downbeat, and the round's stamp names who took it.
  {
    const t = takes.S15, sh = t.shot, g = t.game, h = t.hit;
    const [p1, p2] = [g.player, g.bots[0]];
    ok(g.versus && g.kids.length === 2 && p2.human && p1.tag?.name === 'P1' && p2.tag?.name === 'P2' && !g.kids.some((k) => k.persona) && !Object.hasOwn(g, 'capRing'),
      `S15: a real Duel a friend on ${g.level.name} (seed ${sh.duelSeed}): ${g.kids.map((k) => k.tag?.name).join(' and ')}, both human, no bot of the game's own`);
    ok(h && t.marks.hit === sh.marks.hit && h.ball.owner !== h.kid && g.kids.includes(h.ball.owner),
      `S15: ${h?.ball.owner.name}'s throw knocks ${h?.kid.name} out on frame ${t.marks.hit} (scripted ${sh.marks.hit})${h?.trick ? `, ${h.trick}` : ''}`);
    const st = t.stamps.find((s) => s.from === t.marks.hit);
    ok(st && st.sub === `${h?.ball.owner.name} TAKES THE ROUND`, `S15: the round's stamp: ${st?.text} ${st?.sub}`);
    // Each aim, frame by frame: the very throw its player lets go of at the end of it.
    const tt = new Take('S15'), shown = [0, 0], made = [], whole = Math.round(sh.aimLead * FPS);
    let real = true, together = 0;
    const thrown = tt.game.thrown;
    while (tt.step()) {
      const f = tt.f - 1;
      for (const a of tt.aims) shown[a.slot]++;
      if (tt.aims.length === 2) together++;
      for (const e of tt.fresh) if (e.type === 'throw') made.push({ f, kid: e.kid, ball: e.ball });
    }
    for (const th of tt.throws.filter((x) => x.f >= 0 && x.f < tt.frames)) {
      const m = made.find((x) => x.f === th.f && x.kid === tt.game.kids[th.i]), rec = thrown.find((x) => x.ball === m?.ball);
      if (!m || !rec || rec.dx !== th.dx || rec.dy !== th.dy || rec.speed !== th.speed) real = false;
    }
    ok(shown[0] >= whole && shown[1] >= whole && together >= 10 && real && made.length >= 2,
      `S15: P1's aim shows ${shown[0]} frames, P2's ${shown[1]} (whole: ${whole}), both at once on ${together}; each is the throw its player then makes (${made.map((x) => `${x.kid.name} @${x.f}`).join(', ')})`);
    const twin = sh.duel();
    let n = 0, at1 = null;
    while (!at1 && n < FPS * 120) { twin.update(1 / FPS); n++; if (twin.events.some(sh.isHit)) at1 = n; twin.events.length = 0; }
    ok(at1 === t.duelFrom + t.marks.hit + 1, `S15: the take is ${(t.duelFrom / FPS).toFixed(1)} s into the duel; played straight, the same hit ${(at1 / FPS).toFixed(2)} s in`);
  }
  // #78: S13's speed label (README.md: "4x"): the clock reaches the shot's fast speed and
  // holds it, so most of its sped-up frames read that, and README.md's S13 row says it.
  {
    const t = takes.S13, sh = t.shot, up = t.speeds.filter((x) => x > 1.05), top = up.filter((x) => speedLabel(x) === `${sh.fast}x`).length;
    const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
    const row = readme.match(/^\| S13 \|[^\n]*$/m)?.[0] ?? '';
    ok(top >= up.length / 2 && row.includes(`(${sh.fast}x`) && row.includes(`${sh.slow}x`),
      `S13: the label reads ${sh.fast}x on ${top} of its ${up.length} sped-up frames (need half); README.md's S13 row says ${sh.fast}x and ${sh.slow}x: ${row.includes(`(${sh.fast}x`) && row.includes(`${sh.slow}x`)}`);
  }
}

// ------------------------------------------------------------------ 4: the soundtrack plan

{
  const bar = (60 / BPM) * 4;
  ok(SHOTS.every((s) => Math.abs(s.start / bar - Math.round(s.start / bar)) < 1e-9), `every cut on a downbeat: ${SHOTS.map((s) => s.start).join(', ')} s (bar ${bar} s)`);
  const s8 = SHOTS.find((s) => s.id === 'S8');
  const peak = s8.start + s8.peakAt;
  ok(Math.abs(peak / bar - Math.round(peak / bar)) < 1e-9, `S8's hit at ${peak} s is a downbeat`);
  // The two jokes land on downbeats too: S2's bonk and S13's hit (on their frames, from the takes).
  for (const id of ['S2', 'S13', 'S14', 'S15']) {
    const s = SHOTS.find((x) => x.id === id), at = s.start + takes[id].marks.hit / FPS;
    ok(Math.abs(at / bar - Math.round(at / bar)) < 1e-9, `${id}'s hit at ${at} s is a downbeat`);
  }
  ok(MUSIC_LEVEL > 0.22, `music louder than in game (${MUSIC_LEVEL} vs 0.22)`);
  for (const s of SHOTS) {
    const p = audioPlan(s.id);
    const inShot = p.steps.filter((m) => m.t >= 0);
    const bars = inShot.filter((m) => m.notes.pads.length);
    ok(Math.abs(inShot[0].t) < 1e-9 && bars[0].t === 0 && inShot.at(-1).t < s.dur && p.cues.every((c) => c.t >= 0 && c.t < s.dur),
      `${s.id}: music from frame 0 (a bar line) to the end in ${s.tune}, ${p.cues.length} effect cues`);
  }
  const cue = (id, type) => audioPlan(id).cues.filter((c) => c.type === type);
  const s2 = takes.S2, s11 = takes.S11, s13 = takes.S13;
  ok(cue('S2', 'bonk').some((c) => Math.abs(c.t * FPS - s2.marks.hit) < 1) && cue('S2', 'stamp').length === 1 && cue('S2', 'sting').length === 1,
    'S2: the bonk on the hit frame, the sting, the stamp chord with the stamp');
  ok(cue('S13', 'bonk').some((c) => Math.abs(c.t * FPS - s13.marks.hit) < 1) && cue('S13', 'sting').some((c) => c.args[0] === 'AROUND THE WORLD' && Math.abs(c.t * FPS - s13.marks.hit) < 1),
    'S13: the bonk and the AROUND THE WORLD sting on the hit frame');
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
    style: { vars: {}, setProperty(k, v) { this.vars[k] = v; }, removeProperty(k) { delete this.vars[k]; } }, dataset: {}, textContent: '', innerHTML: '', offsetWidth: 0,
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
      timer: String($('timer').textContent), timerOn: $('timer').classList.contains('show'), timerHtml: String($('timer').innerHTML),
      meterOn: $('meter').classList.contains('show'), fill: $('meter-fill').dataset.outcome,
      target: at && !at.self ? at.kid.persona : null, ringOn: r.targetRing?.visible,
      card: $('card').innerHTML, cardOn: $('card').classList.contains('show'),
      // #86: the corner banner, both preview slots (drawn dots, outline colour), the name tags.
      banner: $('banner').classList.contains('show') ? `${$('banner').querySelector('.b-main').textContent} ${$('banner').querySelector('.b-sub').textContent}` : null,
      previews: (r.previews || []).map((p) => (p.points.geometry.drawRange.count > 0 ? p.edge.getHex() : null)),
      tags: s.hud ? r.nameTags(F.take.game).map((x) => x.name) : [],
      aims: (F.take.aims || []).map((a) => a.slot),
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
  // The speed label on the page: shown, reading the clock, on exactly the frames off 1x.
  const labelBad = [], labelTexts = new Set();
  const labelProbe = (i) => {
    const el = F.speedEl, sp = F.take.speed, want = Math.abs(sp - 1) >= 0.05;
    const on = Number(el.style.opacity) > 0.5 && el.textContent !== '';
    if (on !== want || (want && el.textContent !== speedLabel(sp))) labelBad.push(i);
    if (on) labelTexts.add(el.textContent);
  };
  let n = 0, err = null;
  try { for (let i = 0; i < F.frames; i++) { F.frame(i); probe(i); nameProbe(i); labelProbe(i); n++; } } catch (e) { err = e.message; }
  ok(!labelBad.length && (!s.scale || labelTexts.size > 0),
    `?film=${s.id}: the speed label ${labelTexts.size ? `on the page while the clock is off 1x (${[...labelTexts].join(' ')})` : 'never shown (1x throughout)'}${labelBad.length ? `; wrong on ${labelBad.length} frames (first ${labelBad[0]})` : ''}`);
  if (s.stamps && !F.take.stamps.length) {
    // #86: a shot whose game earns no stamp in it (S14's knock-out leaves bots standing) shows none.
    ok($('stamp').style.opacity === '0', `?film=${s.id}: no stamp in the take, none on the page`);
  } else if (s.stamps) {
    // The stamp on the page as the take says: its kind (S2's small one) and, if the take
    // places it, its height (--stamp-y); a stamp the take does not place keeps the CSS default.
    const st = F.take.stamp, e = $('stamp'), y = e.style.vars['--stamp-y'];
    ok(st && e.className === st.kind && y === (st.y === undefined ? undefined : `${st.y}%`),
      `?film=${s.id}: the last stamp on the page is "${e.dataset.text}" (#stamp.${e.className}), ${y ?? 'at its CSS height'}`);
  }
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
  if (s.hud === 'storm') {
    // #86: the storm's own HUD (ui.js storm()): its score row and the halo count, every frame.
    const t = F.take, hit = t.marks.hit, g = t.game, last = seen[F.frames - 1];
    const pts = (i) => /st-pts">(\d+)</.exec(seen[i].score)?.[1], combo = (i) => /st-combo( on)?">×(\d+)</.exec(seen[i].score);
    const halo = (i) => Number(/halo (\d+)/.exec(seen[i].timerHtml)?.[1]);
    ok(body.contains('film-hud') && seen.every((x) => x.scoreOn && x.timerOn) && Number(pts(hit)) === Number(pts(hit - 1)) + t.ko.gain && combo(hit)?.[1] === ' on' && Number(combo(hit)?.[2]) === t.ko.combo,
      `?film=${s.id}: the storm's score row: ${pts(hit - 1)} points before the knock-out, ${pts(hit)} on it, the combo lit at ×${combo(hit)?.[2]}, ${/aria-label="([^"]*)"/.exec(last.score)?.[1]}`);
    ok(halo(hit) === t.haloAtKo && halo(F.frames - 1) === g.haloCount() && seen.every((x) => /st-halo/.test(x.timerHtml)),
      `?film=${s.id}: the halo count where a duel's timer is: ${halo(0)} at the cut in, ${halo(hit)} on the knock-out, ${halo(F.frames - 1)} at the end (on screen ${g.haloCount()})`);
    ok(seen[hit].banner === `+${t.ko.gain} COMBO ×${t.ko.combo}` && !seen[hit - 1].banner?.startsWith('+') && body.contains('film-banners'),
      `?film=${s.id}: the game's banner "${seen[hit].banner}" from the knock-out's frame`);
    const tagged = seen.filter((x) => x.tags.length >= 1).length;
    ok(tagged === F.frames && seen[hit].tags.includes(t.ko.kid.name),
      `?film=${s.id}: the bots' name tags (render.js's) on ${tagged} of ${F.frames} frames (${[...new Set(seen.flatMap((x) => x.tags))].join(', ')}), ${t.ko.kid.name}'s on the knock-out`);
  }
  if (s.hud === 'versus') {
    // #86: the duel's HUD: the score, each aim as its own preview edged in its player's
    // colour, both name tags, no meter.
    const t = F.take, hit = t.marks.hit, both = seen.filter((x) => x.tags.includes('P1') && x.tags.includes('P2')).length;
    const p1 = seen.filter((x) => x.previews[0] === VS_PLAYERS[0].parka).length, p2 = seen.filter((x) => x.previews[1] === VS_PLAYERS[1].parka).length;
    const sc = (i) => seen[i].score.replace(/<[^>]*>/g, '|').split('|').filter((x) => /^\d+$/.test(x)).slice(0, 2).join(':');
    const want = t.hit?.ball.owner === t.game.player ? '1:0' : '0:1';
    ok(p1 >= 10 && p2 >= 10 && seen.every((x) => [0, 1].every((i) => (x.previews[i] != null) === x.aims.includes(i))),
      `?film=${s.id}: P1's preview (#${VS_PLAYERS[0].parka.toString(16)} edge) on ${p1} frames, P2's (#${VS_PLAYERS[1].parka.toString(16)}) on ${p2}, each exactly while that player aims`);
    ok(both >= F.frames - 2 && seen.every((x) => !x.meterOn) && sc(hit - 1) === '0:0' && sc(hit) === want,
      `?film=${s.id}: P1 and P2 tags on ${both} of ${F.frames} frames, no meter, the score ${sc(hit - 1)} then ${sc(hit)} on the hit`);
  }
  if (s.hud === 'duel') {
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
  ok(wavOk && a.samples === s.dur * a.sampleRate && a.seconds === s.dur && started > 12,
    `?film=${s.id}: __film.audio gives a ${a.seconds} s WAV, ${a.samples} samples at ${a.sampleRate} Hz (${started} voices)`);
}
{
  await boot('S99', { gl });
  ok(window.__film.ready === false && /no shot/.test(window.__film.error), '?film=S99: not ready, says there is no such shot');
}

console.log(bad ? `FAIL: ${bad}` : 'film checks ok');
process.exit(bad ? 1 : 0);
