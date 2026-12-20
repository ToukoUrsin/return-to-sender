// three.js view of the game. Reads Game state, never writes it.
import * as THREE from '../vendor/three/three.module.js';
import { KID, MAX_RING } from './game.js';
import { addRim, mat, buildKid, KID_STYLES, buildSnowman, SNOWMAN_R, buildPine, buildFlag, buildIgloo, buildPlanet, buildTitle, mergeInto, buildTag, buildCannon, buildSled, buildFence, buildLantern } from './models.js';
import { surfaceR } from './physics.js';
import { groundColor, rimColor, glowColor, skyStops } from './levels.js';
import { CREW } from './crew.js';
import { MOTION, FLASH_TINT, flashLook } from './motion.js';

const ICE = new THREE.Color(0x8fd8ff);
const WHITE = new THREE.Color(0xffffff);
const RED = new THREE.Color(0xff5a5a);
const OUTCOME_COLOR = { land: WHITE, orbit: ICE, escape: RED };
const TARGET_COLOR = 0xe5383b;  // your parka (levels.js READ.parkas.player): "your throw gets them"
const WARN_COLOR = 0xffc83a;    // amber: your own ball is coming back at you
const TARGET_PX = 64;           // the target ring is at least this wide on screen
const TRAIL_COLOR = { player: new THREE.Color(0xff7a6b), bot: new THREE.Color(0x5cc2ff) };
const TRAIL_N = 30;
const HALO_INST = 64;            // #79: instances per side for Snowball Storm's halo (its cap is 40)
const GHOST_TRAIL_N = 170;      // demo throws leave ~3 s of glowing path: the lesson
const GHOST_COLOR = new THREE.Color(0xffd98a);
const MAX_PUFF = 500;
const MAX_SPLATS = 40;
const MAX_PRINTS = 50;
const KEY_DIR = new THREE.Vector3(-0.75, 0.45, 0.5).normalize();   // low warm sun, from the sun sprite's side
const MAX_WIDE_R = 24;          // never frame more than this radius
const KID_TOP = 3.35;           // top of a kid's hat above their feet, at scale 1
const KID_PIVOT = 1.2;          // kids grow about this height (chest), so the drawn head stays on its hitbox
const KID_MAX = 1.5;            // the most a kid is scaled up, in the widest shots
export const FLIP_MIN = 0.45;   // a turning kid is never drawn narrower than this
export const SQUASH = { sx: [0.85, 1.2], sy: [0.6, 1.15] };   // pose scale limits
export const TAG_H = 20;        // name tag height, screen px
export const TAG_NEAR = 3 * TAG_H;   // a name tag sits at most this far (px) from its own kid
// #78: a kid walking (or carried by the spin) over TAG_MOVING units/s: each px its tag would
// sit behind it costs TAG_BEHIND px of the layout's distance (more than the 0.6 that keeps a
// tag's side).
const TAG_MOVING = 1, TAG_BEHIND = 1.5;
/** Your chevron's half size on screen, px, over its whole bob (26 px wide, chevronRect). */
export const CHEV = { hw: 18, hh: 21 };
/** #68: an edge marker's half size on screen, px (syncEdgeMarkers draws it 16 px a unit, its outline 1.35x of a 1.2-unit arrow). */
export const EDGE_R = 12;
const TAG_CLEAR = 6;          // ...and at least this much (px) nearer it than any other kid
/**
 * #88: nameTags' boxes in screen px, packed 4 to a box (x, y, hw, hh): the kids first, then
 * the walls (chevron, hint line, HUD, tags placed so far). Flat numbers, so the candidate
 * search (tagSearch) touches no objects: nameTags itself kept being deoptimized by the many
 * shapes of game and box objects it reads, and the 81-candidate loop then ran unoptimized,
 * boxing every double (50-95 KB a frame on a phone).
 */
let TAG_BOX = new Float64Array(64 * 4);
const TAG_SPOT = new Float64Array(2);   // tagSearch's answer: the spot's centre
const TAG_SLIDE = [0, -0.5, 0.5, -1, 1];
/**
 * The best free spot for a tag (half size hw x hh, preferred centre px, py) next to kid box
 * `own` of TAG_BOX: the preferred spot, then 4 rings round the kid, each 5 slides x 4 sides,
 * clamped into the band (l, r, t, b). Free: within TAG_NEAR px of its own kid, clear of every
 * box from `nKids` to `nBoxes` (2 px margin) and clearly nearer its own kid than any other kid
 * (the first `nKids` boxes). Cost: the distance from the preferred spot, plus 0.6 x the
 * distance from last frame's spot (lx, ly; when hasLast), plus TAG_BEHIND per px behind a kid
 * moving along (mx, my). Writes the best spot into TAG_SPOT; returns false if none is free.
 */
function tagSearch(own, nKids, nBoxes, hw, hh, px, py, l, r, t, b, hasLast, lx, ly, mx, my) {
  const B = TAG_BOX, o = own * 4;
  const ox = B[o], oy = B[o + 1], ohw = B[o + 2], ohh = B[o + 3];
  let found = false, bx = 0, by = 0, bestC = Infinity;
  for (let i = 0; i < 81; i++) {
    let x = px, y = py;
    if (i > 0) {
      const j = i - 1, ring = (j / 20) | 0, f = TAG_SLIDE[((j % 20) / 4) | 0], side = j % 4;
      const g = 4 + ring * (hh + 3);
      if (side < 2) { x = ox + f * (ohw + hw); y = oy + (side ? 1 : -1) * (ohh + hh + g); }
      else { x = ox + (side === 3 ? 1 : -1) * (ohw + hw + g); y = oy + f * (ohh + hh); }
    }
    x = Math.min(r - hw, Math.max(l + hw, x));
    y = Math.min(b - hh, Math.max(t + hh, y));
    // Gap from the tag to a box (0 when touching).
    const own = Math.max(0, Math.abs(x - ox) - hw - ohw, Math.abs(y - oy) - hh - ohh);
    if (own > TAG_NEAR) continue;
    let clear = true;
    for (let n = nKids * 4; n < nBoxes * 4 && clear; n += 4) {
      if (Math.abs(x - B[n]) < hw + B[n + 2] + 2 && Math.abs(y - B[n + 1]) < hh + B[n + 3] + 2) clear = false;
    }
    // Clear of the kids too, and next to its own kid: clearly nearer it than any other kid.
    for (let n = 0; n < nKids * 4 && clear; n += 4) {
      const dx = Math.abs(x - B[n]), dy = Math.abs(y - B[n + 1]);
      if (dx < hw + B[n + 2] + 2 && dy < hh + B[n + 3] + 2) clear = false;
      else if (n !== o && Math.max(0, dx - hw - B[n + 2], dy - hh - B[n + 3]) < own + TAG_CLEAR) clear = false;
    }
    if (!clear) continue;
    const ex = x - px, ey = y - py, qx = x - lx, qy = y - ly;
    const behind = -((x - ox) * mx + (y - oy) * my);
    const c = Math.sqrt(ex * ex + ey * ey) + (hasLast ? 0.6 * Math.sqrt(qx * qx + qy * qy) : 0) + (behind > 0 ? TAG_BEHIND * behind : 0);
    if (c < bestC) { bestC = c; bx = x; by = y; found = true; }
  }
  TAG_SPOT[0] = bx; TAG_SPOT[1] = by;
  return found;
}
/** A name tag's width in screen px (buildTag draws into the same box). */
/**
 * #64: how far in front of and behind the kids' plane (z = 0) a kid is drawn: the parka's
 * hem (0.77 + 0.11, models.js) and a little to spare. Props stand behind it (placeProps).
 */
export const KID_DEPTH = 0.95;
/** #64: the name card's sizes, largest first, tried to keep it off the moon (cardSpot). */
export const CARD_SCALES = [1, 0.85, 0.7];
export const tagWidth = (name) => Math.round(30 + 7.6 * name.length);
/**
 * How far up from the bottom edge (px) the bottom UI reaches, from style.css: the power
 * meter (bottom 18 px + 4vmin, or 18 + 92 px on touch; 10 px tall, its orbit band 4 px
 * more) and on touch the 76 px jump button. Keep in step with #meter and #touch there.
 */
export function bottomUI(w, h, touch) {
  const meterTop = 18 + (touch ? 92 : 0.04 * Math.min(w, h)) + 10 + 4;
  return touch ? Math.max(meterTop, 18 + 76) : meterTop;
}

/**
 * The hint line's box in screen px, from style.css (#hint: bottom 18 px + 12vmin, or
 * 18 + 120 px on touch; font clamp(17px, 3.4vmin, 28px); it rises 10 px as it shows and
 * nudges 4 px up), for a line textW px wide, centred. Null when there is no hint.
 */
export function hintBox(w, h, touch, textW, spot = null) {
  if (!(textW > 0)) return null;
  const vmin = Math.min(w, h) / 100;
  const font = hintFont(w, h);
  // Since #54 the hint sits centred on uiSpot (style.css: left/top var(--spot-x/y), a pill
  // of padding .25em .7em); before, on the bottom edge.
  if (spot) return { x: spot.x, y: spot.y, hw: textW / 2 + 0.7 * font + 8, hh: 0.6 * font + 0.25 * font + 8 };
  const bottom = h - 18 - (touch ? 120 : 12 * vmin);
  return { x: w / 2, y: bottom - font * 0.65 + 3, hw: textW / 2 + 8, hh: font * 0.65 + 9 };
}

/** The hint line's font size in px (style.css #hint: clamp(16px, 3vmin, 24px)). */
export const hintFont = (w, h) => Math.min(24, Math.max(16, 3 * Math.min(w, h) / 100));

/**
 * The round banner's box (ROUND N over RING OF N, style.css #stamp.info) in screen px,
 * centred on (x, y): `text` and `sub` set in the banner's fonts, its plate and rules, and
 * the tilt (up to 10 deg) it is slammed in at. { x, y, hw, hh }.
 */
export function bannerBox(w, h, x, y, text, sub = '') {
  const vmin = Math.min(w, h) / 100;
  const f = Math.min(44, Math.max(20, 4.6 * vmin)), sf = Math.min(22, Math.max(14, 2.6 * vmin));
  const bw = text.length * f * (0.78 + 0.3) + f * (1.0 + 0.18) + 2, bh = f * (1 + 0.56 + 0.18) + 2;
  const sw = sub ? sub.length * sf * (0.72 + 0.2) : 0, sh = sub ? sf * (1.2 + 0.4) : 0;
  const W = Math.max(bw, sw), H = bh + sh, tilt = (10 * Math.PI) / 180;
  return { x, y, hw: (W * Math.cos(tilt) + H * Math.sin(tilt)) / 2, hh: (H * Math.cos(tilt) + W * Math.sin(tilt)) / 2 };
}

/**
 * #64: a stamp's box (style.css #stamp: kind big, small or info) in screen px, centred:
 * { hw, hh }. The main line in heavy capitals (~0.8 em plus its letter spacing), padding
 * .28em .5em, a .12em border and an outline .05em at .12em out; the sub line clamp(14px,
 * 2.6vmin, 22px) with .2em spacing, .4em under it; tilted up to 10 deg. (The slam starts at
 * 2.2x for 0.28 s: the box is where it lands.)
 */
/** #74: the sizes a stamp may land at (style.css --stamp-scale), largest first: see stampSpot. */
export const STAMP_SCALES = [1, 0.8, 0.65];

export function stampBox(w, h, text, sub = '', kind = 'big') {
  const vmin = Math.min(w, h) / 100, cl = (lo, v, hi) => Math.min(hi, Math.max(lo, v));
  const info = /\binfo\b/.test(kind), small = /\bsmall\b/.test(kind);
  const f = info ? cl(20, 4.6 * vmin, 44) : small ? cl(18, 4.4 * vmin, 40) : cl(26, 7 * vmin, 72);
  const ls = info ? 0.3 : 0.08, sf = cl(14, 2.6 * vmin, 22);
  const edge = info ? 0.18 + 0.14 : 0.24 + 0.34;
  const bw = text.length * f * (0.8 + ls) + f * (1.0 + edge), bh = f * (1 + 0.56 + edge);
  const sw = sub ? sub.length * sf * (0.72 + 0.2) : 0, sh = sub ? sf * (1.2 + 0.4) : 0;
  const W = Math.max(bw, sw), H = bh + sh, tilt = (10 * Math.PI) / 180;
  return { hw: (W * Math.cos(tilt) + H * Math.sin(tilt)) / 2, hh: (H * Math.cos(tilt) + W * Math.sin(tilt)) / 2 };
}

/**
 * #58: the small ROUND N / RING OF N banner in the top-left corner (style.css #banner), at
 * its longest ("ROUND 3" over "RING OF 12"), in screen px: font clamp(12px, 2vmin, 16px),
 * letters ~0.75 em plus .2em spacing, padding .25em .7em, 2px border; the sub line .7 em with
 * .15em spacing. { l, r, t, b }.
 */
export function cornerBanner(w, h) {
  const f = Math.min(16, Math.max(12, (2 * Math.min(w, h)) / 100));
  const W = Math.max(7 * 0.95 * f, 10 * 0.87 * 0.7 * f) + 1.4 * f + 4, H = 1.2 * f + 1.2 * 0.7 * f + 0.5 * f + 4;
  return { l: 12, r: 12 + W, t: 10, b: 10 + H };
}

/**
 * #64: the aim preview you hold (screen points, flat [x, y, ...]) runs under the corner
 * banner (a full lob on a phone reaches the corner): the banner steps out of the way
 * (main.js, ui.bannerTuck) until it doesn't. A few px to spare.
 */
export function bannerTucked(w, h, pts) {
  if (!pts) return false;
  const b = cornerBanner(w, h), m = 6;
  for (let i = 0; i < pts.length; i += 2) {
    if (pts[i] > b.l - m && pts[i] < b.r + m && pts[i + 1] > b.t - m && pts[i + 1] < b.b + m) return true;
  }
  return false;
}

/**
 * The moon's name card (#58, style.css #namecard: an opaque plate, padding 14 x 22 px, tilted
 * 4 deg) in screen px, centred on (x, y), from its lines: card = { num, name, vs (text, a dot
 * per kid), dots, mittens (shown or not), skip }. Fonts as style.css sets them: the number
 * clamp(12px, 2.2vmin, 18px); the name nameFont(); vs clamp(13px, 2.4vmin, 20px) with .5em
 * above; the mittens 18 px with .5em above; the skip line clamp(12px, 2vmin, 16px) with .6em
 * above. Widths are generous (heavy capitals ~0.82 em with their spacing). { x, y, hw, hh }.
 */
export function cardBox(w, h, card, x = 0, y = 0) {
  const vmin = Math.min(w, h) / 100, clamp = (lo, v, hi) => Math.min(hi, Math.max(lo, v));
  const n = clamp(12, 2.2 * vmin, 18), F = nameFont(w, h, card.name), v = clamp(13, 2.4 * vmin, 20), s = clamp(12, 2 * vmin, 16);
  const rows = [
    [card.num.length * 0.95 * n, 1.25 * n],                       // .35em spacing
    [card.name.length * 0.82 * F, 1.05 * F],
    [card.vs ? card.vs.length * 0.62 * v + (card.dots || 0) * 1.3 * v : 0, card.vs ? 1.7 * v : 0],
    [card.mittens ? 3 * 21 : 0, card.mittens ? 18 + 8 : 0],
    [card.skip ? card.skip.length * 0.68 * s : 0, card.skip ? 1.85 * s : 0],
  ];
  const W = Math.max(...rows.map((r) => r[0])) + 44, H = rows.reduce((a, r) => a + r[1], 0) + 28, t = (4 * Math.PI) / 180;
  return { x, y, hw: (W * Math.cos(t) + H * Math.sin(t)) / 2, hh: (H * Math.cos(t) + W * Math.sin(t)) / 2 };
}

/**
 * The name's font size on the card (style.css .nc-name: clamp(20px, min(5vmin, 90vw /
 * letters), 56px), ui.js sets --nc-len): long names shrink to fit a phone.
 */
export const nameFont = (w, h, name) => Math.min(56, Math.max(20, Math.min(5 * Math.min(w, h) / 100, (90 * w / 100) / Math.max(1, name.length))));

/**
 * The score and the timer under it, as style.css lays them out (#score: top 12 px, font
 * clamp(18px, 3.2vmin, 30px), "● 0:0 ●● ◯ 12" ~7.5 em wide; #timer: top 12 px +
 * clamp(26px, 4.6vmin, 42px), font clamp(13px, 2.2vmin, 18px)), with 4 px to spare:
 * { x, y, hw, hh } in screen px. Your chevron keeps off it (#58).
 */
export function scoreBox(w, h) {
  const vmin = Math.min(w, h) / 100;
  const f = Math.min(30, Math.max(18, 3.2 * vmin)), tf = Math.min(18, Math.max(13, 2.2 * vmin));
  const bottom = Math.max(12 + 1.25 * f, 12 + Math.min(42, Math.max(26, 4.6 * vmin)) + 1.2 * tf) + 4;
  // #68: SCORE_EM wide since #64's "ring N" label (it was 7.5 em before).
  return { x: w / 2, y: bottom / 2, hw: (SCORE_EM / 2) * f + 6, hh: bottom / 2 };
}

/**
 * #90: the DUCK! cue's size in px (style.css #duck-cue: the word at clamp(30px, 6.5vmin, 52px),
 * the key line at clamp(13px, 2.4vmin, 18px), padding 6/16/7, a 3 px border, line-height
 * 1.05). keyChars: the key line's length (ui.js DUCK_CUE, its longer line). Measured generously.
 */
export const DUCK_CSS = { word: [30, 6.5, 52], key: [13, 2.4, 18], padX: 16, padY: 13, border: 3 };
export function duckCueBox(w, h, keyChars = 14) {
  const vmin = Math.min(w, h) / 100, c = ([lo, v, hi]) => Math.min(hi, Math.max(lo, v * vmin));
  const word = c(DUCK_CSS.word), key = c(DUCK_CSS.key), edge = 2 * DUCK_CSS.border;
  return {
    w: Math.max(5 * 0.8 * word, keyChars * 0.62 * key) + 2 * DUCK_CSS.padX + edge,
    h: 1.05 * (word + key) + DUCK_CSS.padY + edge, word, key,
  };
}
/** #102: px between your kid's hat and the DUCK! cue's plate (duckCueSpot). */
export const DUCK_GAP = 6;

/**
 * #68: the score row at its widest, in em of its font: "● 2:2 ●● ◯ ring 12" (dots .6 em,
 * gaps .35 em, digits ~.65 em with .06 em spacing; the ring part at .62 em: circle .85, "ring",
 * the count, .5 em margin). Measured generously.
 */
export const SCORE_EM = 9.5;
/**
 * #79: Snowball Storm's row at its widest, in em: "● 999 ×9" and three mittens (dot .6,
 * three digits ~2.15, the combo at .7 em ~.95, the mittens as style.css #score .mitten sizes
 * them, ~2.45; gaps .35). Under SCORE_EM, so the score's box (scoreBox) holds it too; its
 * halo count sits in the timer's place, which a wave doesn't use (ui-check).
 */
export const STORM_EM = 7.6;
/** #68: phone widths up to this (px) stack the pause / motion / mute icons in a column at the right (style.css). */
export const ICONS_STACK_W = 600;
/** #68: the icons' size and spacing (style.css #pause, #motion, #mute: 44 px, 4 px apart, 10 px in). */
export const ICON = { size: 44, gap: 4, edge: 10 };

/**
 * #68: the HUD's fixed parts in screen px, as style.css lays them out (safe-area insets
 * taken as 0): [{ what, l, r, t, b }]. The score and its timer; the icons (pause only on
 * touch), in a row at the top right or, up to ICONS_STACK_W wide, a column; the ring's
 * first-time explanation under the timer (ringHint: while it shows); the corner banner;
 * the power meter; on touch the walk, jump and duck buttons. Name tags and edge markers
 * keep off all of them (render.js nameTags, edgeMarkers; camera-check), ui-check fits
 * the top row between the edges at phone widths.
 */
export function hudRects(w, h, touch, { ringHint = false } = {}) {
  const out = [];
  const s = scoreBox(w, h);
  out.push({ what: 'score', l: s.x - s.hw, r: s.x + s.hw, t: 0, b: 2 * s.hh });
  out.push(...iconRects(w, h, touch));
  if (ringHint) out.push({ what: 'ring hint', ...ringHintRect(w, h) });
  const cb = cornerBanner(w, h);
  out.push({ what: 'corner banner', ...cb });
  const vmin = Math.min(w, h) / 100, mb = h - 18 - (touch ? 92 : 4 * vmin), mw = Math.min(0.46 * w, 360);
  out.push({ what: 'meter', l: w / 2 - mw / 2, r: w / 2 + mw / 2, t: mb - 14, b: mb + 4 });
  if (touch) for (const b of touchButtons(w, h)) out.push(b);
  return out;
}

/** #68: the pause (touch only), motion and mute buttons' boxes (style.css), in screen px. */
export function iconRects(w, h, touch) {
  const { size, gap, edge } = ICON, stack = w <= ICONS_STACK_W, out = [];
  const names = touch ? ['mute', 'motion', 'pause'] : ['mute', 'motion'];
  names.forEach((what, i) => {
    const r = stack ? w - edge : w - edge - i * (size + gap), t = stack ? edge + i * (size + gap) : edge;
    out.push({ what, l: r - size, r, t, b: t + size });
  });
  return out;
}

/** #68: the touch buttons (style.css #touch): walk left and right at the bottom left, jump and duck at the bottom right. */
export function touchButtons(w, h) {
  const b = h - 18;
  return [
    { what: 'walk left', l: 16, r: 16 + 64, t: b - 64, b },
    { what: 'walk right', l: 16 + 76, r: 16 + 76 + 64, t: b - 64, b },
    { what: 'jump', l: w - 16 - 76, r: w - 16, t: b - 76, b },
    { what: 'duck', l: w - 16 - 76 - 12 - 64, r: w - 16 - 76 - 12, t: b - 64, b },
  ];
}

/** #68: the ring's first-time line ("snowballs still in orbit: the halo"), under the timer, wrapped to fit between the icons. */
export const RING_HINT = 'snowballs still in orbit: the halo';
export function ringHintRect(w, h) {
  const vmin = Math.min(w, h) / 100, f = Math.min(16, Math.max(13, 2.2 * vmin));
  const s = scoreBox(w, h), max = w - 2 * (ICON.size + ICON.edge + 10);
  const textW = RING_HINT.length * 0.56 * f, lines = Math.ceil(textW / (max - 1.2 * f));
  const W = Math.min(max, textW + 1.2 * f), H = lines * 1.25 * f + 0.5 * f, t = 2 * s.hh + 2;
  return { l: w / 2 - W / 2, r: w / 2 + W / 2, t, b: t + H };
}

/**
 * #96: the preview dots' legend (style.css #meter-legend: 13 px bold, padding .2em .8em,
 * line-height 1.3), 18 px under the meter's top edge, or on touch its bottom 18 px over the
 * meter's bottom (clear of the buttons below). { l, r, t, b } in screen px, measured generously.
 */
export const LEGEND = { text: 'white lands · blue orbits · red flies off', font: 13, off: 18 };
export function legendRect(w, h, touch) {
  const vmin = Math.min(w, h) / 100, f = LEGEND.font;
  const mb = h - 18 - (touch ? 92 : 4 * vmin), mt = mb - 10;   // the meter's bottom and top (10 px tall)
  const W = LEGEND.text.length * 0.62 * f + 1.6 * f, H = 1.3 * f + 0.4 * f;
  const t = touch ? mb - LEGEND.off - H : mt + LEGEND.off;
  return { l: w / 2 - W / 2, r: w / 2 + W / 2, t, b: t + H };
}

/** A kid's contact shadow by height above the snow: fades in off the ground, out up high. */
export function shadowOpacity(alt) {
  if (!(alt > 0.02)) return 0;
  return 0.42 * Math.min(1, alt / 0.15) / (1 + 0.5 * alt);
}

/** 0 below a, 1 above b, smooth in between. */
function smooth(a, b, x) {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function discTexture(soft = false) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(soft ? 0.25 : 0.6, 'rgba(255,255,255,' + (soft ? 0.6 : 1) + ')');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function sparkleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 10);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  g.globalCompositeOperation = 'lighter';
  for (const [w, h] of [[64, 3], [3, 64]]) {
    const l = g.createLinearGradient(32 - w / 2, 32 - h / 2, 32 + w / 2, 32 + h / 2);
    l.addColorStop(0, 'rgba(255,255,255,0)');
    l.addColorStop(0.5, 'rgba(255,255,255,0.9)');
    l.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = l;
    g.fillRect(32 - w / 2, 32 - h / 2, w, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Smooth noise on the unit sphere: a handful of random plane waves. */
function makeNoise(seed = 1) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const waves = [];
  for (let i = 0; i < 9; i++) {
    const k = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(1.5 + i * 0.9);
    waves.push({ k, ph: rnd() * 6.28, a: 1 / (1 + i * 0.7) });
  }
  return (x, y, z) => {
    let v = 0;
    for (const w of waves) v += Math.sin(x * w.k.x + y * w.k.y + z * w.k.z + w.ph) * w.a;
    return v / 3.2;
  };
}

/** Merge duplicate vertices of a non-indexed geometry so normals come out smooth. */
function mergeVertices(geo) {
  const pos = geo.attributes.position;
  const map = new Map(), verts = [], index = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
    let j = map.get(key);
    if (j === undefined) { j = verts.length / 3; map.set(key, j); verts.push(x, y, z); }
    index.push(j);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  out.setIndex(index);
  return out;
}

/**
 * Marks on a moon (footprints, splat decals, lumps) as ONE instanced mesh per kind: a
 * ring buffer of `cap` slots with a per-instance fade. One draw call instead of one per
 * mark, and nothing allocated per footprint.
 */
class MarkLayer {
  constructor(geo, material, cap, parent) {
    this.cap = cap;
    this.next = 0;
    this.gen = new Uint32Array(cap);              // bumped when a slot is reused
    const g = geo.clone();
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    g.setAttribute('fade', this.fade);
    this.mesh = new THREE.InstancedMesh(g, withFade(material), cap);
    this.mesh.frustumCulled = false;              // instances move; the bounds wouldn't follow
    MarkLayer.zero ||= new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < cap; i++) this.mesh.setMatrixAt(i, MarkLayer.zero);
    parent.add(this.mesh);
  }

  /** Takes the next slot (overwriting the oldest mark); returns { slot, gen }. */
  add(matrix, fade = 1) {
    const slot = this.next;
    this.next = (this.next + 1) % this.cap;
    this.gen[slot]++;
    this.set(slot, matrix, fade);
    return { slot, gen: this.gen[slot] };
  }

  set(slot, matrix, fade) {
    if (matrix) { this.mesh.setMatrixAt(slot, matrix); this.mesh.instanceMatrix.needsUpdate = true; }
    if (fade !== undefined) { this.fade.array[slot] = fade; this.fade.needsUpdate = true; }
  }

  alive(ref) { return this.gen[ref.slot] === ref.gen; }

  hide(ref) { if (this.alive(ref)) this.set(ref.slot, MarkLayer.zero, 0); }
}

/** Material patch: multiply alpha by a per-instance `fade` attribute. */
function withFade(material) {
  // Shared materials get a layer per moon: patch once, or the second moon's shader
  // would declare `fade` twice and fail to compile.
  if (material.userData.fade) return material;
  material.userData.fade = true;
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, r) => {
    prev?.call(material, shader, r);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fade;\nvarying float vFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = fade;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vFade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= vFade;');
  };
  const key = material.customProgramCacheKey?.bind(material);
  material.customProgramCacheKey = () => `fade-${key ? key() : ''}`;
  return material;
}

export class Renderer {
  /**
   * opts.gl: a stand-in for THREE.WebGLRenderer (tools/perf-check.mjs builds the whole
   * scene under node with one).
   */
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    const r = opts.gl || new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxPixelRatio()));
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.0;
    this.renderer = r;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1433);
    this.scene = scene;

    this.camera = new THREE.PerspectiveCamera(32, 1, 1, 3000);
    this.roll = Math.PI / 2;
    this.focus = new THREE.Vector3();
    this.dist = 60;
    this.wideHold = 0;
    this.lastWideR = 0;        // radius of the last wide shot (0 = none yet)
    this.camWarned = false;
    this.aimPoints = null;     // set by main while the player drags
    this.kickOff = new THREE.Vector2();
    this.kickVel = new THREE.Vector2();
    this.shake = 0;
    this.quality = 1;
    this.motion = MOTION.full;   // setReducedMotion() swaps in MOTION.reduced
    this.padTop = 0.07;
    this.padBottom = 0.04;

    this.dot = discTexture();
    this.soft = discTexture(true);
    this.sparkTex = sparkleTexture();

    this.buildLights();
    this.buildSky();
    this.buildPools();
    this.buildMarker();
    this.buildAimMarks();

    this.kidMeshes = new Map();
    this.ballMeshes = new Map();
    this.resize();
  }

  buildLights() {
    const s = this.scene;
    s.add(new THREE.HemisphereLight(0xbcd8ff, 0x5b4f86, 1.0));
    const key = new THREE.DirectionalLight(0xffd6a3, 2.9);
    key.position.copy(KEY_DIR).multiplyScalar(100);
    s.add(key);
    // Cold rim lights from behind so the rim and the kids' outlines glow blue.
    const rim = new THREE.DirectionalLight(0x86c5ff, 2.6);
    rim.position.set(35, -15, -80);
    s.add(rim);
    const rim2 = new THREE.DirectionalLight(0x9a8cff, 1.0);
    rim2.position.set(-40, -50, -40);
    s.add(rim2);
  }

  buildSky() {
    const n = 1600;
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(1 - u * u);
      const v = new THREE.Vector3(rr * Math.cos(a), rr * Math.sin(a), -Math.abs(u) - 0.25).normalize().multiplyScalar(900);
      pos.set([v.x, v.y, v.z], i * 3);
      const b = 0.3 + Math.random() ** 2 * 0.8, warm = Math.random();
      col.set([b * (0.85 + 0.15 * warm), b * 0.92, b * (1.05 - 0.15 * warm)], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({
      size: 3.2, sizeAttenuation: true, map: this.dot, vertexColors: true, transparent: true, depthWrite: false,
    }));
    this.scene.add(this.stars);

    // The distant sun, on the same side the key light comes from.
    const sunDir = new THREE.Vector2(KEY_DIR.x, KEY_DIR.y).normalize();
    const sunAt = new THREE.Vector3(sunDir.x * 140, sunDir.y * 140, -700);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xffc98a, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.8 }));
    glow.position.copy(sunAt);
    glow.scale.set(150, 150, 1);
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xfff6e0, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.position.copy(sunAt);
    core.scale.set(34, 34, 1);
    this.scene.add(glow, core);

    // A small, dim ringed planet pinned to the top-right corner of the screen
    // (placePlanet), well clear of the moon and the orbits.
    this.planet = buildPlanet();
    this.planetFade = 1;
    this.scene.add(this.planet);
  }

  /**
   * Swaps in a moon's sky (levels.js look): a flat colour or a top-to-bottom screen
   * gradient, plus the far-off extras (Big Slow's aurora, Double Moon's figure-eight
   * track). Each extra is one draw call.
   */
  setSky(level) {
    const look = level.look || {}, stops = skyStops(level);
    if (this.skyTex) { this.skyTex.dispose(); this.skyTex = null; }
    if (stops.length === 1) this.scene.background = new THREE.Color(stops[0]);
    else {
      const c = document.createElement('canvas');
      c.width = 2; c.height = 256;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, 0, 256);
      stops.forEach((s, i) => grad.addColorStop(i / (stops.length - 1), `#${s.toString(16).padStart(6, '0')}`));
      g.fillStyle = grad;
      g.fillRect(0, 0, 2, 256);
      this.skyTex = new THREE.CanvasTexture(c);
      this.skyTex.colorSpace = THREE.SRGBColorSpace;
      this.scene.background = this.skyTex;
    }
    for (const o of this.skyExtras || []) { this.scene.remove(o); o.geometry.dispose(); o.material.dispose(); }
    this.skyExtras = [];
    const lc = level.lapCenter || { x: 0, y: 0 };
    if (look.aurora) this.skyExtras.push(this.buildAurora(look.aurora, lc));
    if (look.track) this.skyExtras.push(this.buildTrack(look.track, level));
    if (look.moons) this.skyExtras.push(this.buildFarMoons(look.moons, lc));
    for (const o of this.skyExtras) this.scene.add(o);
  }

  /**
   * #97: far-off moons (Pebble's sky): unlit spheres with their phase baked into the
   * vertex colours (lit toward the sun, dark away), merged into one mesh, one draw call.
   * Far behind play (z -500) and dim: levels.js skyColors() holds their colours to the
   * ball's and the preview's contrast.
   */
  buildFarMoons(moons, at) {
    const pos = [], col = [], idx = [], lit = new THREE.Color(), dark = new THREE.Color(), c = new THREE.Color();
    const sun = new THREE.Vector3(KEY_DIR.x, KEY_DIR.y, KEY_DIR.z * 0.4).normalize();
    for (const m of moons) {
      const g = new THREE.SphereGeometry(m.r, 20, 14), p = g.attributes.position, base = pos.length / 3;
      const cx = Math.cos(m.a) * m.d, cy = Math.sin(m.a) * m.d;
      lit.set(m.lit); dark.set(m.dark);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
        pos.push(cx + x, cy + y, -500 + z);
        const k = Math.max(0, Math.min(1, ((x * sun.x + y * sun.y + z * sun.z) / m.r) * 2.2 + 0.25));
        c.copy(dark).lerp(lit, k * k * (3 - 2 * k));
        col.push(c.r, c.g, c.b);
      }
      for (const i of g.index.array) idx.push(base + i);
      g.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, depthWrite: false, toneMapped: false }));
    mesh.renderOrder = -3;
    mesh.position.set(at.x, at.y, 0);
    return mesh;
  }

  /**
   * A big soft aurora loop far behind the moon: a wavy ribbon, bright along its middle
   * and black (= invisible, additive) at its edges, shading between the look's colours.
   * A loop, so it reads the same whatever way the follow camera has rolled.
   */
  buildAurora(a, at) {
    const N = 120, rows = [-1, -0.35, 0, 0.6, 1];  // across the band: edge, glow, core, glow, edge
    const pos = [], col = [], idx = [];
    const c0 = new THREE.Color(a.colors[0]), c1 = new THREE.Color(a.colors[a.colors.length - 1]), c = new THREE.Color(), out = new THREE.Color();
    const s = { r: 0, g: 0, b: 0 };
    for (let i = 0; i <= N; i++) {
      const t = (i / N) * Math.PI * 2;
      // At z -420 a radius of ~130 lands at ~1.5x the moon's radius on screen in a duel shot.
      const r = 130 + 10 * Math.sin(t * 5) + 4 * Math.sin(t * 11 + 1);
      const w = 24 + 10 * Math.sin(t * 3 + 0.5);
      const glow = a.opacity * (0.55 + 0.45 * Math.sin(t * 4 + 1.3) ** 2);
      c.copy(c0).lerp(c1, 0.5 + 0.5 * Math.sin(t * 2)).getRGB(s, THREE.SRGBColorSpace);
      for (const v of rows) {
        const rr = r + v * w * (v > 0 ? 1.4 : 1);   // curtains reach further outwards
        pos.push(Math.cos(t) * rr, Math.sin(t) * rr, -420);
        const k = v === 0 ? 1 : Math.abs(v) < 1 ? 0.45 : 0;
        // Scaled in sRGB, so what adds onto the sky is what levels.js skyColors() measures.
        out.setRGB(s.r * glow * k, s.g * glow * k, s.b * glow * k, THREE.SRGBColorSpace);
        col.push(out.r, out.g, out.b);
      }
    }
    const R = rows.length;
    for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) {
      const a0 = i * R + j, b0 = (i + 1) * R + j;
      idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    m.renderOrder = -2;
    m.position.set(at.x, at.y, 0);
    m.userData.drift = 0.025;   // rad/s about the moon, turned in frame()
    return m;
  }

  /**
   * Double Moon's figure-eight "track": a faint dashed lemniscate behind both moons
   * (a loop round each, crossing between them), like the path the demo ball flies.
   */
  buildTrack(tr, level) {
    const [b0, b1] = level.bodies;
    const cx = (b0.x + b1.x) / 2, cy = (b0.y + b1.y) / 2;
    const half = Math.hypot(b1.x - b0.x, b1.y - b0.y) / 2, ang = Math.atan2(b1.y - b0.y, b1.x - b0.x);
    const z = -16, grow = 1.22;            // pushed back, and grown so it still frames the moons
    const A = (half + b0.r + 4.5) * grow, B = (b0.r + 4) * 2 * grow;
    const P = (t) => {                     // Gerono lemniscate, x along the moons' axis
      const x = A * Math.sin(t), y = B * Math.sin(t) * Math.cos(t);
      return [cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)];
    };
    const pts = [];
    for (let i = 0; i <= 2000; i++) pts.push(P((i / 2000) * Math.PI * 2));
    const dash = 1.4, gap = 1.1, w = 0.22;
    const pos = [], idx = [];
    let s = 0, on = true, from = pts[0];
    const quad = (p, q) => {
      const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = (-dy / l) * w, ny = (dx / l) * w;
      const k = pos.length / 3;
      pos.push(p[0] + nx, p[1] + ny, z, p[0] - nx, p[1] - ny, z, q[0] + nx, q[1] + ny, z, q[0] - nx, q[1] - ny, z);
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    };
    for (let i = 1; i < pts.length; i++) {
      s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      if (s >= (on ? dash : gap)) {
        if (on) quad(from, pts[i]);
        on = !on; s = 0; from = pts[i];
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: tr.color, transparent: true, opacity: tr.opacity, depthWrite: false, toneMapped: false }));
    m.renderOrder = -1;
    return m;
  }

  /**
   * Pixel-ratio cap: 2 on desktops, 1.5 on touch screens (a 3x phone at 1.5 fills 4x
   * fewer pixels than at 3, and the cartoon look stays crisp). ?perf may lower it
   * further at run time (setQuality).
   */
  maxPixelRatio() {
    const touch = (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || document.body?.classList?.contains('touch');
    return touch ? 1.5 : 2;
  }

  /**
   * Quality steps: 1 = normal, 0 = pixel ratio 1 and no sparkle twinkle (the snow
   * sparkles are the busiest per-frame upload). Only ever stepped down.
   */
  setQuality(q) {
    this.quality = Math.max(0, Math.min(1, q));
    if (this.quality === 0) {
      this.renderer.setPixelRatio(1);
      for (const set of this.sparkSets || []) set.points.visible = false;
      this.resize();
    }
  }

  /** A kid's height on screen at scale 1, in px. */
  kidPx(dist = this.dist) { return KID_TOP * this.pxPerUnit(dist); }

  /**
   * Kids are drawn up to 1.5x bigger as they shrink on screen (looks only; hitboxes stay).
   * Keyed to their size in pixels, not the distance, so a near shot on a tall window
   * stays 1x and every whole-moon duel shot (Spinner's still one too) reaches 1.5x.
   */
  kidScale(dist = this.dist) { return 1 + (KID_MAX - 1) * smooth(115, 80, this.kidPx(dist)); }

  /**
   * A height above the feet as drawn: kids grow about KID_PIVOT (chest height), so the
   * drawn head stays within 0.5 of its hitbox. The hat (KID_TOP) or a knocked-out kid (1.6).
   */
  kidTop(h = KID_TOP, dist = this.dist) { return KID_PIVOT + (h - KID_PIVOT) * this.kidScale(dist); }

  /**
   * Places a kid's mesh with its feet at `feet` (up = feet.a), scaled by s about the
   * pivot. The legs stretch back down part of the way; the rest stands in the snow.
   */
  placeKid(m, feet, s) {
    const sink = KID_PIVOT * (s - 1), c = Math.cos(feet.a), sn = Math.sin(feet.a);
    m.position.set(feet.x - c * sink, feet.y - sn * sink, 0);
    m.rotation.z = feet.a - Math.PI / 2;
    m.scale.setScalar(s);
    // Hips at 0.62, boot soles 0.65 below them: stretch to reach the surface, but never
    // squash the legs below 0.6 (flat boots read worse than a little snow).
    const hipY = KID_PIVOT + (0.62 - KID_PIVOT) * s;
    const legs = Math.min(1, Math.max(0.6, hipY / (0.65 * s)));
    for (const hip of m.userData.hips || []) hip.scale.y = legs;
  }

  /** 0 in close shots, 1 when the camera is wide (kids small): the chevron and the name tags. */
  wideness(dist = this.dist) { return smooth(125, 90, this.kidPx(dist)); }

  /** Screen pixels per world unit on the play plane. */
  pxPerUnit(dist = this.dist) {
    return (this.h || 1) / (2 * dist * Math.tan((this.camera.fov * Math.PI) / 360));
  }

  /**
   * The chevron over your kid, in world units: gap above the head and its size.
   * Constant on screen (a gap of 6 px, 26 px wide), so it reads the same at every zoom.
   */
  markerSize(dist = this.dist) {
    const u = 1 / this.pxPerUnit(dist);
    return { gap: 6 * u, size: 26 * u };
  }

  buildMarker() {
    // A soft red chevron pointing down at your kid (local -y points at the kid).
    const sh = new THREE.Shape();
    sh.moveTo(-0.5, 0.35); sh.lineTo(0, -0.25); sh.lineTo(0.5, 0.35);
    sh.lineTo(0.5, 0.05); sh.lineTo(0, -0.55); sh.lineTo(-0.5, 0.05); sh.closePath();
    const geo = new THREE.ShapeGeometry(sh);
    geo.translate(0, 0.1, 0);
    const marker = new THREE.Group();
    const fill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xff6f6f, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    const edge = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x3a0d18, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    edge.scale.setScalar(1.28);
    edge.position.y = 0.02;
    edge.renderOrder = 20; fill.renderOrder = 21;
    marker.add(edge, fill);
    marker.visible = false;
    this.marker = marker;
    this.scene.add(marker);
  }

  /**
   * Where the chevron goes: straight up the screen from whichever end of your kid is
   * highest on screen (the hat, or the feet when they're upside down at the bottom).
   * Screen-up keeps it out of the side margins that set the zoom on a phone.
   */
  markerPos(game, roll = this.roll, bob = 0) {
    const p = game.player;
    const feet = game.feetPos(p);
    const ux = Math.cos(roll), uy = Math.sin(roll);
    const tall = this.kidTop(p.ko ? 1.6 : KID_TOP);
    const hx = feet.x + Math.cos(feet.a) * tall, hy = feet.y + Math.sin(feet.a) * tall;
    const [bx, by] = hx * ux + hy * uy >= feet.x * ux + feet.y * uy ? [hx, hy] : [feet.x, feet.y];
    const { gap, size } = this.markerSize();
    const off = gap + size * (0.5 + bob);
    return { x: bx + ux * off, y: by + uy * off, top: off + size * 0.6, bx, by, size, rot: roll - Math.PI / 2 };
  }

  /**
   * Where the chevron goes this frame (#58): over your kid (markerPos), unless that is on the
   * score and timer (scoreBox: your kid near the top of the screen); then beside your kid's
   * head, on the side towards the middle of the screen, pointing sideways at it.
   */
  markerAt(game, bob = 0) {
    const m = this.markerPos(game, this.roll, bob);
    if (!this.w) return m;
    this.camera.updateMatrixWorld();
    const sb = scoreBox(this.w, this.h), c = this.toScreen(m.x, m.y);
    if (Math.abs(c.x - sb.x) >= sb.hw + CHEV.hw || Math.abs(c.y - sb.y) >= sb.hh + CHEV.hh) return m;
    const h = game.kidPoint(game.player, this.kidTop(KID.headY)), hs = this.toScreen(h.x, h.y);
    const side = hs.x <= this.w / 2 ? 1 : -1;       // +1: screen right
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll), rx = uy * side, ry = -ux * side;
    const off = KID.headR * this.kidScale() + m.size * (0.75 + bob);
    return { ...m, x: h.x + rx * off, y: h.y + ry * off, rot: side > 0 ? this.roll + Math.PI : this.roll, beside: side };
  }

  /**
   * #78, #90, #102: where the DUCK! cue sits (ui.duckCue: its centre, px): just past your kid's
   * hat, along the kid's own up, DUCK_GAP px clear (#90 centred it on the kid, which hid the kid
   * completely; #78 had it above the chevron, which on Pebble's follow camera put it up under the
   * score, 60+ px off the kid). Where that isn't whole on screen and below the score, just past
   * the feet instead; then kept whole on screen and below the score (duckCueBox: its size).
   */
  duckCueSpot(game) {
    const p = game.player, f = game.feetPos(p), top = this.kidTop(KID_TOP);
    this.camera.updateMatrixWorld();
    const a = this.toScreen(f.x, f.y), b = this.toScreen(f.x + Math.cos(f.a) * top, f.y + Math.sin(f.a) * top);
    const box = duckCueBox(this.w, this.h), sb = scoreBox(this.w, this.h);
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    // From the kid's end to the box's centre: half the box along (ux, uy), and the gap.
    const reach = (Math.abs(ux) * box.w + Math.abs(uy) * box.h) / 2 + DUCK_GAP;
    const x0 = box.w / 2 + 8, x1 = this.w - box.w / 2 - 8, y0 = 2 * sb.hh + box.h / 2 + 6, y1 = this.h - box.h / 2 - 8;
    const fits = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    let x = b.x + ux * reach, y = b.y + uy * reach;
    if (!fits(x, y)) {
      const bx = a.x - ux * reach, by = a.y - uy * reach;
      if (fits(bx, by)) { x = bx; y = by; }
    }
    return { x: Math.max(x0, Math.min(x1, x)), y: Math.max(y0, Math.min(y1, y)) };
  }

  /** Places the chevron over the player's kid; fades with the camera's wideness. */
  syncMarker(game, t) {
    const mk = this.marker;
    if (!mk) return;
    const p = game.player;
    // #80: no "you" chevron in a duel: both players have name tags (nameTags).
    const show = p && !game.versus && game.state !== 'title' && !(game.state === 'intro' && game.intro?.slowmo);
    const op = show ? this.wideness() * 0.92 : 0;
    mk.visible = op > 0.01;
    if (!mk.visible) return;
    const m = this.markerAt(game, 0.12 * Math.sin(t * 4) * this.motion.bob);
    mk.position.set(m.x, m.y, 3);
    mk.rotation.z = m.rot;
    mk.scale.setScalar(m.size);
    mk.children[1].material.opacity = op;
    mk.children[0].material.opacity = op * 0.55;
  }

  /**
   * Aiming marks (#42): a ring with a dot in your colour round the kid your aimed throw would hit,
   * and a small amber warning sign by your own kid when it would come back at you.
   */
  buildAimMarks() {
    const basic = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
    const ring = new THREE.Group();
    const ringEdge = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.16, 48), basic(0x0a1230, 0.6));
    const ringFill = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.1, 48), basic(TARGET_COLOR, 1));
    ringEdge.renderOrder = 22; ringFill.renderOrder = 23;
    ring.add(ringEdge, ringFill);
    // A dot in the middle: a target, not a halo. (#96: it had four ticks at the diagonals,
    // which read as a red circle with a slash, a "no" sign.)
    const dotEdge = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), ringEdge.material);
    const dotFill = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), ringFill.material);
    dotEdge.renderOrder = 22; dotFill.renderOrder = 23;
    ring.add(dotEdge, dotFill);
    ring.visible = false;
    this.targetRing = ring;
    this.scene.add(ring);

    const warn = new THREE.Group();
    const tri = (s) => new THREE.ShapeGeometry(new THREE.Shape([
      new THREE.Vector2(-0.5 * s, -0.42 * s), new THREE.Vector2(0.5 * s, -0.42 * s), new THREE.Vector2(0, 0.5 * s),
    ]));
    const ink = 0x2a1606;
    const edge = new THREE.Mesh(tri(1.32), basic(ink, 0.85));
    edge.position.y = -0.02;
    const fill = new THREE.Mesh(tri(1), basic(WARN_COLOR, 1));
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.3).translate(0, 0.02, 0), basic(ink, 1));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 10).translate(0, -0.25, 0), basic(ink, 1));
    edge.renderOrder = 24; fill.renderOrder = 25; bar.renderOrder = 26; dot.renderOrder = 26;
    warn.add(edge, fill, bar, dot);
    warn.visible = false;
    this.warnMark = warn;
    this.scene.add(warn);
    this.aimTarget = null;
  }

  /** The kid the aimed throw would meet (Game.preview's hit: { kid, self }), or null. */
  setAimTarget(hit) { this.aimTarget = hit ? { kid: hit.kid, self: hit.self } : null; }

  /**
   * Where the aiming marks go, in world units: the target ring round the kid's middle (at
   * least TARGET_PX across on screen), the warning sign off your kid's head to the screen's
   * right. Null for whichever isn't showing.
   */
  aimMarks(game, roll = this.roll) {
    const tg = this.aimTarget;
    if (!tg || !tg.kid || tg.kid.ko) return { ring: null, warn: null };
    const u = 1 / this.pxPerUnit();
    if (!tg.self) {
      const c = game.kidPoint(tg.kid, this.kidTop(1.6));
      return { ring: { x: c.x, y: c.y, r: Math.max(1.9 * this.kidScale(), 0.5 * TARGET_PX * u) }, warn: null };
    }
    const h = game.kidPoint(tg.kid, this.kidTop(2.6));
    const size = 24 * u, rx = Math.cos(roll - Math.PI / 2), ry = Math.sin(roll - Math.PI / 2);
    const off = 0.9 * this.kidScale() + size * 0.7;
    return { ring: null, warn: { x: h.x + rx * off, y: h.y + ry * off, size, rot: roll - Math.PI / 2 } };
  }

  syncAimMarks(game, t) {
    const m = this.aimMarks(game), bob = this.motion.bob;
    const ring = this.targetRing, warn = this.warnMark;
    ring.visible = !!m.ring;
    if (m.ring) {
      this.targetR = m.ring.r;     // (targetRect: nameTags keeps the tags off it)
      ring.position.set(m.ring.x, m.ring.y, 3);
      ring.scale.setScalar(m.ring.r * (1 + 0.06 * Math.sin(t * 9) * bob));
    }
    warn.visible = !!m.warn;
    if (m.warn) {
      warn.position.set(m.warn.x, m.warn.y, 3);
      warn.scale.setScalar(m.warn.size * (1 + 0.08 * Math.sin(t * 12) * bob));
      warn.rotation.z = m.warn.rot;
    }
  }

  // ------------------------------------------------------------------ name tags

  /** Screen px of a world point on the play plane. */
  toScreen(x, y) {
    const v = (this.tmpS ||= new THREE.Vector3()).set(x, y, 0).project(this.camera);
    return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h };
  }

  /**
   * Where name tags may sit, in screen px: inside the band between the HUD pads (clear of
   * the score and the touch buttons), and inside the strip the edge markers use.
   */
  tagBand() {
    const w = this.w || 1, h = this.h || 1;
    return { l: 32, r: w - 32, t: this.padTop * h + 24, b: h - this.padBottom * h - 24 };
  }

  /** Your chevron's box in screen px (over its whole bob), or null when it isn't showing. */
  chevronRect(game) {
    if (!game.player || game.versus || this.wideness() <= 0.01) return null;
    const m = this.markerAt(game, 0);
    const c = this.toScreen(m.x, m.y);
    return m.beside ? { x: c.x, y: c.y, hw: CHEV.hh, hh: CHEV.hw, beside: m.beside } : { x: c.x, y: c.y, hw: CHEV.hw, hh: CHEV.hh };
  }

  /**
   * #102: the target ring's box in screen px (syncAimMarks placed it this frame: its outer edge,
   * 1.16 of r, at the top of its 6% pulse), or null while it isn't showing. A wall for nameTags:
   * the ring sat on the targeted bot's own tag ("M..el").
   */
  targetRect() {
    const ring = this.targetRing;
    if (!ring || !ring.visible || !this.w) return null;
    const c = this.toScreen(ring.position.x, ring.position.y), R = this.targetR * 1.16 * 1.06 * this.pxPerUnit();
    return { x: c.x, y: c.y, hw: R, hh: R };
  }

  /** The hint line's box in screen px (hintBox, on hintSpot), or null while no hint shows (or it is tucked away). */
  hintRect(game = null) {
    if (!game) return hintBox(this.w, this.h, this.touch, this.hintW, null);
    const s = this.hintSpot(game);
    return s ? hintBox(this.w, this.h, this.touch, this.hintW, s) : null;
  }

  /**
   * #68: the HUD's fixed parts now (hudRects), the ring's line while it shows (this.ringHint, from main.js).
   * Called several times a frame: kept until the size, touch or ring line changes (callers only read it).
   */
  hud() {
    const w = this.w || 1, h = this.h || 1, touch = this.touch, ringHint = !!this.ringHint, c = this.hudCache;
    if (c && c.w === w && c.h === h && c.touch === touch && c.ringHint === ringHint) return c.rects;
    const rects = hudRects(w, h, touch, { ringHint });
    // The same boxes as centre and half-size, for nameTags' walls.
    const walls = rects.map((r) => ({ x: (r.l + r.r) / 2, y: (r.t + r.b) / 2, hw: (r.r - r.l) / 2, hh: (r.b - r.t) / 2 }));
    this.hudCache = { w, h, touch, ringHint, rects, walls };
    return rects;
  }

  /**
   * #68: where the hint line goes, { x, y } in screen px, or null (tucked away). The pill
   * sat over the middle of the moon and across the aim dots while you aimed. Now: a band
   * under the score (and the ring's line), else a band over the bottom UI, whichever is
   * clear of the kids, the aim preview you hold and the HUD; with no aim held and neither
   * clear, over the moon as before (uiSpot); with an aim held and neither clear, tucked
   * away until one is (the hint never covers the preview). Null too while no hint shows.
   */
  hintSpot(game) {
    if (!(this.hintW > 0)) return null;
    const w = this.w || 1, h = this.h || 1, b = hintBox(w, h, this.touch, this.hintW, { x: 0, y: 0 });
    const hud = this.hud();
    let top = 2 * scoreBox(w, h).hh;
    for (const r of hud) if (r.what === 'ring hint') top = Math.max(top, r.b);
    const clear = this.boxClear(game, hud.filter((r) => r.what !== 'meter' || this.aimPoints));
    for (const y of [top + 4 + b.hh, h - bottomUI(w, h, this.touch) - 4 - b.hh]) {
      if (clear(w / 2, y, b.hw, b.hh)) return { x: w / 2, y };
    }
    return this.aimPoints ? null : this.uiSpot(game);
  }

  /**
   * #68: a test for boxes (centre x, y, half sizes hw, hh, screen px): on screen, on none
   * of the kids, none of the aim preview's dots (this.aimPoints) and none of `rects`
   * ({ l, r, t, b }). Reads the camera once.
   */
  boxClear(game, rects = []) {
    const w = this.w || 1, h = this.h || 1;
    const nb = this.kidBoxes(game), box = this.spotBoxes;
    const pts = this.aimPoints, nd = pts ? pts.length >> 1 : 0, dots = [];
    for (let i = 0; i < nd; i++) { const s = this.toScreen(pts[i * 2], pts[i * 2 + 1]); dots.push(s.x, s.y); }
    return (x, y, hw, hh) => {
      if (x - hw < 0 || x + hw > w || y - hh < 0 || y + hh > h) return false;
      for (let i = 0; i < nb; i++) if (x + hw > box[i * 4] && x - hw < box[i * 4 + 1] && y + hh > box[i * 4 + 2] && y - hh < box[i * 4 + 3]) return false;
      for (let i = 0; i < dots.length; i += 2) if (Math.abs(dots[i] - x) < hw + 3 && Math.abs(dots[i + 1] - y) < hh + 3) return false;
      for (const r of rects) if (x + hw > r.l && x - hw < r.r && y + hh > r.t && y - hh < r.b) return false;
      return true;
    };
  }

  /**
   * Half size (px) of what sits on uiSpot: the hint line while it shows, else the round
   * banner at its longest ("ROUND 3" over "RING OF 12"), with a few px to spare.
   */
  spotSize() {
    const w = this.w || 1, h = this.h || 1;
    const b = this.hintW > 0 ? hintBox(w, h, this.touch, this.hintW, { x: 0, y: 0 }) : bannerBox(w, h, 0, 0, 'ROUND 3', 'RING OF 12');
    return { hw: b.hw + 6, hh: b.hh + 6 };
  }

  /**
   * Where the hint line and the round banners go (#54), in screen px. Best over the middle
   * of the moon you stand on: kids stand on its rim and throws fly round it. But the banner
   * can be wider than a moon in a wide shot, so this takes the spot nearest the moon's
   * middle (last frame's, while it stays clear, so it doesn't wander) whose box (spotSize)
   * is on screen between the score and the bottom UI, on none of the kids and on none of
   * the aim preview you hold (aimPoints). If no spot is clear, the moon's middle.
   */
  uiSpot(game) {
    const { hw, hh } = this.spotSize();
    return this.freeSpot(game, hw, hh, 'spot');
  }

  /**
   * The moon's name card's spot (#58), in screen px: like uiSpot, for the card's own box
   * (cardBox, from its lines), so the card is never drawn on a kid.
   */
  cardSpot(game, card) {
    const b = cardBox(this.w || 1, this.h || 1, card);
    // #64: off your moon, or at least off its middle half (a phone's card sat on the middle,
    // over the demo throw), smaller if that is what it takes (CARD_SCALES; style.css
    // --card-scale): { x, y, scale }.
    for (const scale of CARD_SCALES) {
      const s = this.freeSpot(game, b.hw * scale + 4, b.hh * scale + 4, 'card', { avoidMoon: true, strict: true });
      if (s) return { ...s, scale };
    }
    return { ...this.freeSpot(game, b.hw + 4, b.hh + 4, 'card'), scale: 1 };
  }

  /**
   * #64: where a stamp goes (style.css #stamp, sized by stampBox): its usual place (30% down,
   * small ones 22%) if that is clear, else the nearest spot clear of the kids and the aim
   * preview (freeSpot). On Spinner, SNOWED! sat on your kid and Pip.
   */
  stampSpot(game, text, sub = '', kind = 'big') {
    const w = this.w || 1, h = this.h || 1, b = stampBox(w, h, text, sub, kind);
    const anchor = { x: w / 2, y: (/\bsmall\b/.test(kind) ? 0.22 : 0.3) * h };
    // #74: with no room for it clear of the kids (a big stamp, kids spread top to bottom), a
    // smaller one (style.css --stamp-scale), as the name card does; then over a moving kid.
    for (const scale of STAMP_SCALES) {
      const s = this.freeSpot(game, b.hw * scale + 4, b.hh * scale + 4, `stamp ${kind}`, { anchor, strict: true });
      if (s) { s.scale = scale; return s; }
    }
    const last = STAMP_SCALES[STAMP_SCALES.length - 1];
    const s = this.freeSpot(game, b.hw * last + 4, b.hh * last + 4, `stamp ${kind}`, { anchor });
    s.scale = last;
    return s;
  }

  /**
   * #64: a speech bubble bw x bh px over kid k: { x, y, tail } as ui.placeBubble takes them
   * (x the bubble's centre, y its tail's tip, tail the tail's offset from the centre). Over
   * its head as before if that is clear of every kid, else shifted along (the tail still over
   * the kid) and then lifted, step by step, to the first clear place.
   */
  bubbleSpot(game, k, bw, bh) {
    const w = this.w || 1, top0 = this.kidTopScreen(game, k);
    const nb = this.kidBoxes(game), box = this.spotBoxes;
    const room = Math.max(0, bw / 2 - 14);
    const at = (dx, lift) => {
      const x = Math.max(8 + bw / 2, Math.min(w - 8 - bw / 2, top0.x + dx)), y = Math.max(56, top0.y - lift);
      return { x, y, tail: Math.max(-room, Math.min(room, top0.x - x)) };
    };
    const clear = (s) => {
      const l = s.x - bw / 2, r = s.x + bw / 2, b = s.y - 11, t = b - bh;
      for (let i = 0; i < nb; i++) if (r > box[i * 4] && l < box[i * 4 + 1] && b > box[i * 4 + 2] && t < box[i * 4 + 3]) return false;
      return true;
    };
    const step = 14;
    for (let lift = 0; lift <= 8 * step; lift += step) {
      for (const f of [0, -0.5, 0.5, -1, 1]) {
        const s = at(f * room, lift);
        if (clear(s)) return s;
      }
    }
    return at(0, 0);
  }

  /** Every kid's drawn box (feet to hat, plus their width) in screen px, into this.spotBoxes; their count. */
  kidBoxes(game) {
    this.camera.updateMatrixWorld();
    const box = (this.spotBoxes ||= new Float64Array(4 * 8));
    const px = 0.8 * this.kidScale() * this.pxPerUnit() + 4;
    const kids = (this.spotKids ||= []);     // which kid each box is (freeSpot's fallback)
    let nb = 0;
    for (const k of game.kids || []) {
      if (nb >= 8) break;
      kids[nb] = k;
      const f = game.feetPos(k), t = game.kidPoint(k, this.kidTop(k.ko ? 1.6 : KID_TOP));
      const a = this.toScreen(f.x, f.y), ax = a.x, ay = a.y, z = this.toScreen(t.x, t.y);
      box[nb * 4] = Math.min(ax, z.x) - px; box[nb * 4 + 1] = Math.max(ax, z.x) + px;
      box[nb * 4 + 2] = Math.min(ay, z.y) - px; box[nb * 4 + 3] = Math.max(ay, z.y) + px;
      nb++;
    }
    return nb;
  }

  /**
   * The spot nearest the middle of your moon (or opts.anchor) for a box hw x hh px (half
   * sizes) on screen, between the score and the bottom UI, on none of the kids and none of
   * the aim preview; last frame's while it stays clear (one memory per `slot`). See uiSpot.
   * opts.avoidMoon: off the disc of your moon too, if any spot is; else off its middle half
   * (#64, the name card); opts.strict: null if neither is.
   */
  freeSpot(game, hw, hh, slot, opts = {}) {
    const w = this.w || 1, h = this.h || 1;
    this.camera.updateMatrixWorld();
    const top = this.padTop * h + 4 + hh, bottom = h - this.padBottom * h - 4 - hh, left = 8 + hw, right = w - 8 - hw;
    const fx = (x) => Math.min(right, Math.max(left, x)), fy = (y) => Math.min(bottom, Math.max(top, y));
    const b = (game.player && game.bodyOf(game.player)) || game.bodies[0];
    const c = this.toScreen(b.x, b.y), an = opts.anchor || c, hx = fx(an.x), hy = fy(an.y);
    // The moon's disc on screen (for avoidMoon).
    let disc = null;
    if (opts.avoidMoon) { const e = this.toScreen(b.x + b.r, b.y); disc = { x: c.x, y: c.y, r: Math.hypot(e.x - c.x, e.y - c.y) }; }
    // Kids' drawn boxes and the preview's dots, in screen px, into reused buffers: this runs every frame.
    let nb = this.kidBoxes(game);
    const box = this.spotBoxes;
    const pts = this.aimPoints, nd = pts ? pts.length >> 1 : 0;
    const dot = (this.spotDots && this.spotDots.length >= nd * 2) ? this.spotDots : (this.spotDots = new Float64Array(Math.max(800, nd * 2)));
    const v = (this.tmpS ||= new THREE.Vector3());
    for (let i = 0; i < nd; i++) {
      v.set(pts[i * 2], pts[i * 2 + 1], 0).project(this.camera);
      dot[i * 2] = (v.x + 1) / 2 * w; dot[i * 2 + 1] = (1 - v.y) / 2 * h;
    }
    const clear = (x, y) => {
      for (let i = 0; i < nb; i++) if (x + hw > box[i * 4] && x - hw < box[i * 4 + 1] && y + hh > box[i * 4 + 2] && y - hh < box[i * 4 + 3]) return false;
      for (let i = 0; i < nd; i++) if (Math.abs(dot[i * 2] - x) < hw + 3 && Math.abs(dot[i * 2 + 1] - y) < hh + 3) return false;
      if (disc) {
        // (The box's nearest point to the disc's centre, inside the disc: on the moon.)
        const qx = Math.max(x - hw, Math.min(x + hw, disc.x)), qy = Math.max(y - hh, Math.min(y + hh, disc.y));
        if ((qx - disc.x) ** 2 + (qy - disc.y) ** 2 < disc.r * disc.r) return false;
      }
      return true;
    };
    const prevs = (this.spotPrevs ||= {});
    const keep = (x, y) => { prevs[slot] = { x, y, w, h }; return { x, y }; };
    // The moon's middle (the anchor) if it's clear; else last frame's spot if that still is
    // (so it holds still through a banner); else the nearest clear spot, in rings round it.
    const search = () => {
      if (clear(hx, hy)) return keep(hx, hy);
      const prev = prevs[slot];
      if (prev && prev.w === w && prev.h === h && clear(fx(prev.x), fy(prev.y))) return keep(fx(prev.x), fy(prev.y));
      const step = Math.max(12, Math.min(w, h) / 40);
      for (let ring = 1; ring < 40; ring++) {
        const rad = ring * step, n = Math.max(8, Math.round((2 * Math.PI * rad) / step));
        let bx = 0, by = 0, bd = Infinity;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * 2 * Math.PI, x = fx(hx + Math.cos(a) * rad), y = fy(hy + Math.sin(a) * rad);
          const d = Math.hypot(x - hx, y - hy);
          if (d < bd && clear(x, y)) { bx = x; by = y; bd = d; }
        }
        if (bd < Infinity) return keep(bx, by);
      }
      return null;
    };
    const s = search();
    if (s) { this.spotLoose = false; return s; }
    // No room off the moon (a close shot): off its middle half, else anywhere clear of the kids.
    if (disc) {
      disc.r *= 0.5;
      const s2 = search();
      if (s2) { this.spotLoose = false; return s2; }
      if (opts.strict) return null;     // (cardSpot tries a smaller card first)
      disc = null;
      const s3 = search();
      if (s3) { this.spotLoose = false; return s3; }
    }
    if (opts.strict) return null;
    // #74: nowhere clear of every kid (a big stamp, kids spread top to bottom): clear of you
    // and of the kids on their feet, over a bot in the air or knocked out (it moves on in a
    // moment), rather than on the moon's middle whoever is there. (spotLoose says so.)
    let n2 = 0;
    for (let i = 0; i < nb; i++) {
      const k = this.spotKids[i];
      if (!k.isPlayer && (k.ko || k.alt > 0.5)) continue;
      for (let j = 0; j < 4; j++) box[n2 * 4 + j] = box[i * 4 + j];
      n2++;
    }
    if (n2 < nb) {
      const nAll = nb;
      nb = n2;
      const s4 = search();
      nb = nAll;
      if (s4) { this.spotLoose = true; return s4; }
    }
    this.spotLoose = true;
    return keep(hx, hy);
  }

  /** nameTags: grow the kid's screen box (tagSB: x0, y0, x1, y1) by a world point. */
  tagGrow(x, y) {
    const v = this.tmpS.set(x, y, 0).project(this.camera), sb = this.tagSB;
    const sx = (v.x + 1) / 2 * this.w, sy = (1 - v.y) / 2 * this.h;
    if (sx < sb[0]) sb[0] = sx;
    if (sx > sb[2]) sb[2] = sx;
    if (sy < sb[1]) sb[1] = sy;
    if (sy > sb[3]) sb[3] = sy;
  }

  /**
   * The bots' name tags laid out in screen px: [{ kid, name, glyph, color, x, y, w, h }],
   * (x, y) the centre. Each tag takes the free spot next to its own kid nearest the
   * preferred one (just past the kid on the side away from the moon: above a kid standing
   * on top, below one upside down), tried in rings round the kid. Free means: inside
   * tagBand(), clear of every kid, your chevron, the hint line and the tags placed before
   * it, within TAG_NEAR px of its own kid and no nearer any other kid. A tag with no free
   * spot is left out (never drawn over something). Shown only in wide shots (syncTags
   * fades them with wideness()). Reads the camera; remembers each tag's last spot so a
   * tag doesn't flip between two equally good sides.
   */
  nameTags(game) {
    const out = [];
    if (!game.kids || !this.w) return out;
    this.camera.updateMatrixWorld();
    // Runs every frame: no per-candidate allocations (the perf budget counts them).
    const s = this.kidScale(), v = (this.tmpS ||= new THREE.Vector3());
    const bots = [];
    const nKids = game.kids.length;
    // #68: every fixed part of the HUD is a wall too (the score and timer, the icons, the ring's
    // line, the corner banner, the meter, the touch buttons): Dex's tag sat on the round timer.
    this.hud();
    const hudWalls = this.hudCache.walls;
    // Room for the kids, the chevron, the hint line, the target ring, the HUD and one tag per kid.
    const need = (nKids * 2 + 3 + hudWalls.length) * 4;
    if (TAG_BOX.length < need) TAG_BOX = new Float64Array(need * 2);
    const B = TAG_BOX, sb = (this.tagSB ||= new Float64Array(4));   // sb: x0, y0, x1, y1
    for (let ki = 0; ki < nKids; ki++) {
      const k = game.kids[ki];
      // The drawn body's screen box: feet, hat, the sides of body and head (+2 px).
      sb[0] = sb[1] = Infinity; sb[2] = sb[3] = -Infinity;
      const fp = game.feetPos(k), f = this.toScreen(fp.x, fp.y);
      const tp = game.kidPoint(k, this.kidTop(k.ko ? 1.6 : KID_TOP));
      const t = this.toScreen(tp.x, tp.y);
      this.tagGrow(fp.x, fp.y); this.tagGrow(tp.x, tp.y);
      const a = game.kidAngle(k), sa = Math.sin(a), ca = Math.cos(a);
      const cb = game.kidPoint(k, this.kidTop(KID.bodyY)), rb = KID.bodyR * s;
      this.tagGrow(cb.x - sa * rb, cb.y + ca * rb); this.tagGrow(cb.x + sa * rb, cb.y - ca * rb);
      const ch = game.kidPoint(k, this.kidTop(KID.headY)), rh = KID.headR * s;
      this.tagGrow(ch.x - sa * rh, ch.y + ca * rh); this.tagGrow(ch.x + sa * rh, ch.y - ca * rh);
      const o = ki * 4;
      B[o] = (sb[0] + sb[2]) / 2; B[o + 1] = (sb[1] + sb[3]) / 2; B[o + 2] = (sb[2] - sb[0]) / 2 + 2; B[o + 3] = (sb[3] - sb[1]) / 2 + 2;
      // #80: a duel's players have tags of their own (kid.tag), P1 too.
      const crew = k.tag || CREW[k.persona];
      if ((k.isPlayer && !k.tag) || !crew) continue;
      let dx = t.x - f.x, dy = t.y - f.y;
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 1e-6) { dx /= len; dy /= len; } else { dx = 0; dy = -1; }
      const tag = { kid: k, key: k.persona || k.name, name: crew.name, glyph: crew.glyph, color: crew.trail, x: 0, y: 0, w: tagWidth(crew.name), h: TAG_H };
      bots.push({ ki, top: t, dx, dy, tag });
    }
    const band = this.tagBand();
    let nBoxes = nKids;
    const wall = (r) => { const o = nBoxes++ * 4; B[o] = r.x; B[o + 1] = r.y; B[o + 2] = r.hw; B[o + 3] = r.hh; };
    const chev = this.chevronRect(game), hint = this.hintRect(game), aim = this.targetRect();
    if (chev) wall(chev);
    if (hint) wall(hint);
    if (aim) wall(aim);
    for (const r of hudWalls) wall(r);
    const prev = (this.tagPrev ||= new Map());
    for (const { ki, top, dx, dy, tag } of bots) {
      const hw = tag.w / 2, hh = tag.h / 2, o = ki * 4, boxX = B[o], boxY = B[o + 1];
      const ext = Math.abs(dx) * hw + Math.abs(dy) * hh + 5;
      const px = top.x + dx * ext, py = top.y + dy * ext;
      // Last frame's spot, as an offset from the kid (#58): a fast kid takes its tag along. (A
      // spot remembered on the screen held the tag back: it trailed fast bots by 50-100 px.)
      const last = prev.get(tag.key), lx = last ? boxX + last.x : 0, ly = last ? boxY + last.y : 0;
      // #78: and not behind a kid on the move: with no room past it (Mabel walking along the
      // bottom of Pebble), a tag beside her went the side she came from, 60 px behind.
      // Its way along the ground on screen (game state, so every call in a frame agrees).
      let mx = 0, my = 0;
      const kb = game.bodyOf(tag.kid), w = tag.kid.vTheta + kb.spin, gr = game.groundR(tag.kid);
      if (Math.abs(w) * gr > TAG_MOVING) {
        // (Projected with v, no allocation: the perf budget counts them.)
        const a1 = game.kidAngle(tag.kid), a2 = a1 + Math.sign(w) * 0.05;
        v.set(kb.x + Math.cos(a1) * gr, kb.y + Math.sin(a1) * gr, 0).project(this.camera);
        const x1 = v.x * this.w, y1 = -v.y * this.h;
        v.set(kb.x + Math.cos(a2) * gr, kb.y + Math.sin(a2) * gr, 0).project(this.camera);
        mx = v.x * this.w - x1; my = -v.y * this.h - y1;
        const mv = Math.sqrt(mx * mx + my * my);
        if (mv > 1e-6) { mx /= mv; my /= mv; } else { mx = 0; my = 0; }
      }
      if (!tagSearch(ki, nKids, nBoxes, hw, hh, px, py, band.l, band.r, band.t, band.b, !!last, lx, ly, mx, my)) { prev.delete(tag.key); continue; }
      const bx = TAG_SPOT[0], by = TAG_SPOT[1];
      tag.x = bx; tag.y = by;
      if (last) { last.x = bx - boxX; last.y = by - boxY; } else prev.set(tag.key, { x: bx - boxX, y: by - boxY });
      const o2 = nBoxes++ * 4;     // later tags keep off this one
      B[o2] = bx; B[o2 + 1] = by; B[o2 + 2] = hw; B[o2 + 3] = hh;
      out.push(tag);
    }
    return out;
  }

  /** Draws nameTags(): one screen-upright, constant-size mesh per bot, in its colour. */
  syncTags(game) {
    const tags = (this.tagMeshes ||= new Map());   // persona -> mesh
    const show = game.state !== 'title' && !(game.state === 'intro' && game.intro?.slowmo);
    const op = show ? this.wideness() : 0;
    const list = op > 0.01 ? this.nameTags(game) : [];
    for (const m of tags.values()) m.visible = false;
    if (!list.length) return;
    const c = this.camera, px = this.pxPerUnit(c.position.z);
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll), rx = uy, ry = -ux;
    for (const t of list) {
      let m = tags.get(t.key);
      if (!m) {
        m = buildTag(t.name, t.color, t.glyph, t.w, t.h);
        tags.set(t.key, m);
        this.scene.add(m);
      }
      const ox = (t.x - this.w / 2) / px, oy = (this.h / 2 - t.y) / px;
      m.position.set(c.position.x + rx * ox + ux * oy, c.position.y + ry * ox + uy * oy, 0);   // on the play plane, so px map exactly
      m.rotation.z = this.roll - Math.PI / 2;     // local +y = screen up: always upright
      m.scale.set(t.w / px, t.h / px, 1);
      m.material.opacity = op;
      m.visible = true;
    }
  }

  /**
   * Preview slot s (#80): its dot pool and arrow, built the first time it is asked for, so a
   * game without a duel builds only slot 0, as before (three.js names every object it makes
   * from Math.random: the seeded checks' streams stay as they were).
   */
  previewSlot(s) {
    if (this.previews[s]) return this.previews[s];
    const mat = s ? this.previewMat.clone() : this.previewMat;
    if (s) mat.uniforms.uEdge = { value: new THREE.Color(0x0a1230) };
    const geo = s ? this.previews[0].points.geometry.clone() : this.previewGeo;
    const pts = new THREE.Points(geo, mat);
    pts.geometry.setDrawRange(0, 0);
    pts.renderOrder = 6;
    pts.frustumCulled = false;
    this.scene.add(pts);

    // Soft arrow at the start of the throw: direction, length by power.
    const arrow = new THREE.Group();
    const mk = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
    const headShape = new THREE.Shape([new THREE.Vector2(0, -0.42), new THREE.Vector2(0.62, 0), new THREE.Vector2(0, 0.42)]);
    const shaftGeo = new THREE.PlaneGeometry(1, 0.26).translate(0.5, 0, 0);
    const headGeo = new THREE.ShapeGeometry(headShape);
    const fill = mk(0xffffff, 0.85);
    const outline = mk(0x0a1230, 0.55);
    const shaftO = new THREE.Mesh(shaftGeo, outline), headO = new THREE.Mesh(headGeo, outline);
    shaftO.scale.set(1, 1.7, 1); headO.scale.setScalar(1.35); headO.position.x = -0.12;
    const shaft = new THREE.Mesh(shaftGeo, fill), head = new THREE.Mesh(headGeo, fill);
    const shaftGroup = new THREE.Group(); shaftGroup.add(shaftO, shaft);
    const headGroup = new THREE.Group(); headGroup.add(headO, head);
    arrow.add(shaftGroup, headGroup);
    arrow.traverse((o) => { o.renderOrder = 7; });
    arrow.userData = { shaftGroup, headGroup };
    arrow.visible = false;
    this.scene.add(arrow);
    this.previews[s] = { points: pts, arrow, fill, outline, edge: mat.uniforms.uEdge.value };
    return this.previews[s];
  }

  buildPools() {
    // Trajectory preview: dots sized in world units that shrink along the path, coloured
    // by outcome, with a dark outline ring so they read on white snow and on black sky.
    const pn = 400;
    const pg = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pn * 3), 3));
    pg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(pn * 3), 3));
    pg.setAttribute('size', new THREE.BufferAttribute(new Float32Array(pn), 1));
    pg.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(pn), 1));
    pg.setDrawRange(0, 0);
    this.previewGeo = pg;
    this.previewMat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uScale;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = max(2.0, size * uScale / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float core = 1.0 - smoothstep(0.58, 0.68, d);
          float edge = 1.0 - smoothstep(0.9, 1.0, d);
          vec3 c = mix(vec3(0.04, 0.07, 0.18), vColor, core);
          gl_FragColor = vec4(c, vAlpha * max(core, edge * 0.8));
        }`,
      transparent: true, depthWrite: false, depthTest: false,
    });
    // #80: a duel has two previews at once, each with its own pool and arrow (slot 0 is P1's,
    // the player's; slot 1 P2's). The outline ring and the arrow's outline are in the
    // player's colour there (setPreview's edge); the dots keep the outcome colours.
    const edgeU = { value: new THREE.Color(0x0a1230) };
    this.previewMat.uniforms.uEdge = edgeU;
    this.previewMat.fragmentShader = this.previewMat.fragmentShader
      .replace('varying float vAlpha;', 'varying float vAlpha;\n        uniform vec3 uEdge;')
      .replace('mix(vec3(0.04, 0.07, 0.18), vColor, core)', 'mix(uEdge, vColor, core)');
    this.previews = [];
    const s0 = this.previewSlot(0);
    this.preview = s0.points;
    this.arrow = s0.arrow;
    this.arrowFill = s0.fill;

    // Snow puffs.
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_PUFF * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX_PUFF * 3), 3));
    this.puffs = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.6, map: this.soft, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.puffs.frustumCulled = false;
    this.puffs.renderOrder = 4;
    this.puffData = [];
    for (let i = 0; i < MAX_PUFF; i++) this.puffData.push({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, c: 1 });
    this.puffNext = 0;
    this.scene.add(this.puffs);

    this.splats = [];
    this.lumpGeo = new THREE.IcosahedronGeometry(1, 1);
    this.lumpMat = addRim(mat(0xffffff, { roughness: 1 }), 0x9fd4ff, 0.4);
    // Jagged splat decal: a triangle fan with a ragged edge.
    const seg = 18, dpos = [0, 0, 0], didx = [];
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * Math.PI * 2, rr = i % 3 === 0 ? 1.05 + Math.random() * 0.25 : 0.65 + Math.random() * 0.25;
      dpos.push(Math.cos(a) * rr, Math.sin(a) * rr, 0);
      didx.push(0, i + 1, ((i + 1) % seg) + 1);
    }
    this.decalGeo = new THREE.BufferGeometry();
    this.decalGeo.setAttribute('position', new THREE.Float32BufferAttribute(dpos, 3));
    this.decalGeo.setIndex(didx);
    this.decalGeo.computeVertexNormals();

    this.decalMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: 0x9fb8d6, emissiveIntensity: 0.35, roughness: 0.5, transparent: true,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4,
    });

    this.prints = [];
    this.printGeo = new THREE.CircleGeometry(1, 10);
    this.printMat = new THREE.MeshBasicMaterial({
      color: 0x9fb6d9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    this.lumpMat.transparent = true;               // so the fade attribute works (lumps stay at 1)
    this.tmpM = new THREE.Matrix4();
    this.tmpQ = new THREE.Quaternion();
    this.tmpS = new THREE.Vector3();
    this.tmpO = new THREE.Object3D();

    this.ballGeo = new THREE.IcosahedronGeometry(1, 2);
    this.ballMats = {
      player: addRim(mat(0xffffff, { emissive: 0x6b3a3a, emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }), 0xffb3a8, 0.7),
      bot: addRim(mat(0xffffff, { emissive: 0x2f5578, emissiveIntensity: 0.35, roughness: 0.6, flatShading: true }), 0xa8dcff, 0.7),
    };
    const n = TRAIL_N;
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.trailIndex = new THREE.Uint16BufferAttribute(idx, 1);
    const gidx = [];
    for (let i = 0; i < GHOST_TRAIL_N - 1; i++) { const a = i * 2; gidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    this.ghostTrailIndex = new THREE.Uint16BufferAttribute(gidx, 1);
    this.ghostMat = new THREE.MeshBasicMaterial({ color: 0xfff4dc, transparent: true, opacity: 0.9 });
  }

  /** Builds the moons of a level (one group per body) and its props. */
  setLevel(level, game) {
    for (const g of this.bodyGroups || []) this.scene.remove(g);
    this.splats = [];
    this.prints = [];
    this.flags = [];
    this.sparkSets = [];
    this.level = level;
    this.R = level.R;
    const bodies = game ? game.bodies : level.bodies;
    this.bodyGroups = bodies.map((b, i) => this.buildBody(b, i, level));
    this.bodyDisp = this.bodyGroups.map((g) => g.userData.disp);
    // Footprints, splat decals and lumps: one instanced layer each, per moon.
    this.marks = this.bodyGroups.map((g) => ({
      prints: new MarkLayer(this.printGeo, this.printMat, MAX_PRINTS, g),
      decals: new MarkLayer(this.decalGeo, this.decalMat, MAX_SPLATS, g),
      lumps: new MarkLayer(this.lumpGeo, this.lumpMat, MAX_SPLATS, g),
    }));
    this.moon = this.bodyGroups[0].userData.mesh;
    this.moonGroup = this.bodyGroups[0];
    for (const g of this.bodyGroups) this.scene.add(g);
    this.placeProps(level, bodies);
    this.setSky(level);
    // The title arc is built on demand (syncTitle), only while a title is showing.
    this.dropTitle();
  }

  dropTitle() {
    if (!this.titleText) return;
    this.scene?.remove(this.titleText);
    this.titleText.children[0].material.map?.dispose();
    this.titleText = null;
  }

  /**
   * The title arc: built for this screen shape (shortened on narrow screens so it fits
   * beside the moon), fades in on the title, and is hidden the moment the title ends,
   * so it is never drawn behind a HUD.
   */
  syncTitle(game, dt) {
    if (game.state !== 'title') {
      if (this.titleText) { this.titleText.visible = false; this.titleText.children[0].material.opacity = 0; }
      return;
    }
    const narrow = this.camera.aspect < 0.85;
    if (this.titleText && this.titleText.userData.narrow !== narrow) this.dropTitle();
    if (!this.titleText) {
      this.titleText = buildTitle(game.R, { maxHalf: narrow ? 0.5 : 0.8 });
      this.titleText.userData.narrow = narrow;
      this.scene?.add(this.titleText);
    }
    const tm = this.titleText.children[0].material;
    tm.opacity += (1 - tm.opacity) * (1 - Math.exp(-dt * 4));
    this.titleText.visible = tm.opacity > 0.01;
    const b0 = game.bodies[0];
    this.titleText.position.set(b0.x, b0.y, 0);
    this.titleText.rotation.z = game.up - Math.PI / 2;
  }

  /** The title arc's glyph corners in world coordinates, [x, y, ...] (empty without a title). */
  titleCorners(game) {
    const T = this.titleText;
    if (!T) return [];
    const b0 = game.bodies[0], a = game.up - Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
    const src = T.userData.corners, out = [];
    for (let i = 0; i < src.length; i += 2) out.push(b0.x + src[i] * c - src[i + 1] * s, b0.y + src[i] * s + src[i + 1] * c);
    return out;
  }

  buildBody(body, index, level) {
    const R = body.r;
    const group = new THREE.Group();
    group.position.set(body.x, body.y, 0);

    // Packed snow: smooth sphere, soft drifts on the visible face, zero drift on the rim
    // (z = 0) so the silhouette matches the physics radius exactly. A mountain is added
    // everywhere, rim included, with the same cos^2 profile as physics.surfaceR().
    const noise = makeNoise(7 + index * 13);
    const peak = body.peak;
    const pdir = peak ? new THREE.Vector3(Math.cos(peak.angle), Math.sin(peak.angle), 0) : null;
    const peakH = (nx, ny, nz) => {
      if (!peak) return 0;
      const d = Math.acos(Math.min(1, nx * pdir.x + ny * pdir.y + nz * pdir.z));
      if (d >= peak.w) return 0;
      const c = Math.cos((Math.PI / 2) * (d / peak.w));
      return peak.h * c * c;
    };
    const disp = (nx, ny, nz) => {
      const zf = Math.abs(nz);
      const w = Math.min(1, Math.max(0, (zf - 0.12) / 0.4));
      return noise(nx * 2.2, ny * 2.2, nz * 2.2) * 0.45 * (R / 10) * w * w * (3 - 2 * w) + peakH(nx, ny, nz);
    };
    group.userData.disp = disp;
    group.userData.r = R;
    const detail = Math.round(Math.max(16, Math.min(34, R * 2.8)) + (peak ? 10 : 0));
    const geo = mergeVertices(new THREE.IcosahedronGeometry(1, detail));
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    // Colours come from the moon's look (levels.js): Pebble keeps its white snow, with its own
    // bluer drift shadows (#97).
    const look = level.look || {};
    const snow = look.snow ? new THREE.Color(groundColor(level, index)) : new THREE.Color(level.color ?? 0xf4f8ff).lerp(new THREE.Color(0xf4f8ff), 0.6);
    const shade = new THREE.Color(look.shade ?? 0xbfd3f0).lerp(snow, look.snow ? 0.35 : 0), warm = new THREE.Color(0xfff3e6), c = new THREE.Color();
    const rock = new THREE.Color(look.peak?.rock ?? 0x7d8db0), sunlit = look.peak ? new THREE.Color(look.peak.warm) : null;
    const stripes = look.stripes, stripe = stripes ? new THREE.Color(stripes.color) : null;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const d = disp(x, y, z);
      pos.setXYZ(i, x * (R + d), y * (R + d), z * (R + d));
      const n2 = noise(x * 5 + 3, y * 5, z * 5);
      const drift = d - peakH(x, y, z);
      c.copy(snow).lerp(shade, Math.max(0, -drift * 2.2 + 0.15 + n2 * 0.25)).lerp(warm, Math.max(0, n2) * 0.25);
      if (stripes) {
        // Bold radial stripes over the face, in the moon's own frame (they turn with it).
        // The rim, where kids stand, stays plain snow so the parkas keep their contrast.
        const sector = Math.floor(((Math.atan2(y, x) / (Math.PI * 2)) + 1) * stripes.n) % 2;
        const face = Math.min(1, Math.max(0, (Math.abs(z) - 0.3) / 0.2));
        if (sector) c.lerp(stripe, face * (0.85 + 0.15 * n2));
      }
      if (peak) {
        // Rocky flanks below a snow cap; on a warm look the peak catches the morning sun.
        const ph = peakH(x, y, z) / peak.h;
        if (ph > 0.08 && ph < 0.72) c.lerp(rock, Math.min(1, (0.5 - Math.abs(ph - 0.4)) * 2.4) * (0.6 + 0.4 * n2));
        if (sunlit && ph > 0.05) c.lerp(sunlit, Math.min(1, ph * 1.4) * 0.55);
      }
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const moonMat = addRim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), rimColor(level, index), 1.0, 3.0);
    const mesh = new THREE.Mesh(geo, moonMat);
    group.add(mesh);
    group.userData.mesh = mesh;

    // Glow behind the rim.
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: glowColor(level, index), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.scale.set(R * 3.4, R * 3.4, 1);
    halo.position.z = -R * 1.2;
    group.add(halo);

    // Sparkles on the visible face; brightness follows the key light.
    const sn = Math.round(5.2 * R * R * (look.sparkle ?? 1));
    const spos = new Float32Array(sn * 3), scol = new Float32Array(sn * 3);
    const data = [];
    for (let i = 0; i < sn; i++) {
      let x, y, z, l;
      do {
        x = Math.random() * 2 - 1; y = Math.random() * 2 - 1; z = Math.random();
        l = Math.hypot(x, y, z);
      } while (l > 1 || l < 0.2 || z / l < 0.1);
      x /= l; y /= l; z /= l;
      const rr = R + disp(x, y, z) + 0.05;
      spos.set([x * rr, y * rr, z * rr], i * 3);
      const lit = Math.max(0, x * KEY_DIR.x + y * KEY_DIR.y + z * KEY_DIR.z);
      data.push({ ph: Math.random() * 100, rate: 0.6 + Math.random() * 1.6, lit: 0.25 + lit });
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(spos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(scol, 3));
    const sparkles = new THREE.Points(sg, new THREE.PointsMaterial({
      size: 0.42, map: this.sparkTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    group.add(sparkles);
    sparkles.visible = this.quality > 0;          // quality 0 (setQuality) drops the sparkles
    this.sparkSets.push({ points: sparkles, data });
    return group;
  }

  /** Props on the rims: they show where you are on the curve (and that a moon spins). */
  placeProps(level, bodies) {
    const UP = Math.PI / 2;
    const place = (bi, obj, ang, z = -1.1, scale = 1) => {
      const g = this.bodyGroups[bi], b = bodies[bi];
      // #64: a model turned to show its good side (rotation.y: the snowman, igloo, cannon)
      // turns inside a holder, which stands it round the moon (rotation.z). Both on one
      // object, three applies the turn after the stand: away from the top of its moon the
      // model leaned out of its plane at the camera (a kid walking past clipped into it).
      const kind = obj.userData.prop || '';
      if (obj.rotation.x || obj.rotation.y) { const holder = new THREE.Group(); holder.add(obj); obj = holder; }
      const rr = Math.sqrt(Math.max(0, surfaceR(b, ang + (b.rot || 0)) ** 2 - z * z)) - 0.15;
      obj.position.set(Math.cos(ang) * rr, Math.sin(ang) * rr, z);
      obj.rotation.z = ang - Math.PI / 2;
      obj.scale.setScalar(scale);
      g.add(obj);
      placed.push([bi, obj]);
      // Its front (of its body, if its model marks one: a snowman's snowballs, not its stick
      // arms), measured now: the meshes merge below.
      obj.updateMatrixWorld(true);
      const box = new THREE.Box3(), body = [];
      obj.traverse((o) => { if (o.isMesh && o.userData.body) body.push(o); });
      for (const o of body.length ? body : [obj]) box.expandByObject(o, true);   // (precise: its vertices, not a turned box)
      const front = box.max.z;
      this.propSpots.push({ kind, bi, ang, z, scale, front });
      return obj;
    };
    const placed = [];
    this.propSpots = [];      // where each prop went (static-check reads them; the meshes merge below)
    const flag = (bi, ang, color, z, s) => { const f = place(bi, buildFlag(color), ang, z, s); this.flags.push(f); return f; };
    // #64: a snowman (its base ball SNOWMAN_R in radius) stands back far enough that its body's
    // front stays behind a kid walking past (KID_DEPTH): on the Mountain a kid clipped into it.
    const snowman = (bi, ang, s = 1) => {
      const o = buildSnowman();
      o.userData.prop = 'snowman';
      return place(bi, o, ang, -(KID_DEPTH + SNOWMAN_R * s), s);
    };
    switch (level.props) {
      case 'pebble':
        snowman(0, UP + 0.75);
        place(0, buildPine(4.4), UP - 0.95, -1.3);
        place(0, buildPine(3.4), UP - 1.3, -2.2, 0.8);
        place(0, buildIgloo(), UP + 2.2, -1.4);
        flag(0, UP + Math.PI - 0.6, 0xffc93c, -1.0);
        place(0, buildPine(3.8), UP + Math.PI + 0.9, -1.5, 0.9);
        snowman(0, UP - 2.3, 0.8);
        // #97: a tiny world's odds and ends. A lantern lit by your start, a sled, a fence.
        this.lantern(0, place, UP + 0.38, -1.5);
        place(0, buildSled(), UP + 1.45, -1.7);
        place(0, buildFence(4), UP - 1.78, -1.9, 0.9);
        break;
      case 'bigslow':
        for (const [a, s] of [[0.5, 1.1], [0.8, 0.8], [1.6, 1], [2.9, 1.2], [3.3, 0.9], [4.4, 1], [5.6, 0.8]]) place(0, buildPine(4.2), UP + a, -1.6, s);
        snowman(0, UP - 0.7, 1.1);
        place(0, buildIgloo(), UP + 2.25, -1.5, 1.2);
        snowman(0, UP + 3.9);
        flag(0, UP - 1.6, 0x7ee0a1, -1.0);
        break;
      case 'spinner':
        // Evenly spaced, high-contrast landmarks so the turning reads at a glance.
        for (let i = 0; i < 6; i++) {
          const a = UP + 0.5 + (i / 6) * Math.PI * 2;
          if (i % 2 === 0) flag(0, a, i === 0 ? 0xff7a6b : 0xffc93c, -1.0, 0.9);
          else place(0, buildPine(3.6), a, -1.4, 0.85);
        }
        snowman(0, UP + Math.PI + 0.5, 0.9);
        break;
      case 'double':
        place(0, buildPine(3.4), UP + 1.0, -1.2, 0.75);
        snowman(0, UP - 1.4, 0.7);
        place(1, buildIgloo(), UP + 1.1, -1.2, 0.8);
        flag(1, UP - 1.2, 0x7ee0a1, -0.9, 0.8);
        place(1, buildPine(3.2), Math.PI + UP, -1.2, 0.75);
        break;
      case 'mountain': {
        const pk = bodies[0].peak.angle;
        flag(0, pk, 0xe5383b, -0.6, 1.0);                  // the summit flag: the hill to hold
        place(0, buildCannon(), pk - 0.07, -1.5, 0.85);     // Newton's cannon, aimed level along the summit
        place(0, buildPine(3.6), pk + 0.75, -1.3, 0.9);
        place(0, buildPine(3.2), pk - 0.8, -1.5, 0.8);
        place(0, buildPine(4.0), pk + 2.4, -1.3);
        snowman(0, pk - 2.2, 0.9);     // (#64: its front reached z -0.4 at -1.3: a kid walking by clipped it)
        place(0, buildIgloo(), pk + Math.PI, -1.4);
        break;
      }
    }
    // Fewer draw calls: every static prop mesh on a moon merges into a few vertex-coloured
    // meshes (one per kind of material). Waving flag cloth stays its own mesh.
    const cloth = new Set(this.flags.map((f) => f.userData.cloth));
    for (let bi = 0; bi < this.bodyGroups.length; bi++) {
      const meshes = [];
      for (const [b, obj] of placed) if (b === bi) obj.traverse((o) => { if (o.isMesh && !cloth.has(o)) meshes.push(o); });
      if (meshes.length) mergeInto(this.bodyGroups[bi], meshes);
    }
  }

  /** #97: a lantern prop plus its soft warm glow (a sprite: it stays out of the prop merge). */
  lantern(bi, place, ang, z) {
    const o = place(bi, buildLantern(), ang, z);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.soft, color: 0xffb35c, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.position.set(0, o.userData.glowAt, 0.05);
    glow.scale.set(2.6, 2.6, 1);
    o.add(glow);
    return o;
  }

  resize() {
    // Never let a 0x0 viewport (possible while a page boots) give a NaN aspect.
    const w = Math.max(1, window.innerWidth || 0), h = Math.max(1, window.innerHeight || 0);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // World-unit point sizes: pixels per unit at distance 1.
    for (const s of this.previews || []) {
      s.points.material.uniforms.uScale.value = (h * this.renderer.getPixelRatio()) / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    }
    this.w = w; this.h = h;
    const touch = document.body.classList.contains('touch');
    this.touch = touch;
    // Keep the action clear of the score at the top and the bottom UI (the power meter,
    // and on touch the buttons) with a 10 px gap.
    this.padTop = Math.min(0.12, 60 / h);
    this.padBottom = Math.min(touch ? 0.2 : 0.14, (bottomUI(w, h, touch) + 10) / h);
  }

  /** Screen-space (right, down) pixels -> world-space vector in the game plane. */
  screenToWorldDir(dx, dy) {
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll);  // screen up
    const rx = uy, ry = -ux;                                    // screen right
    return { x: dx * rx - dy * ux, y: dx * ry - dy * uy };
  }

  // ------------------------------------------------------------------ effects

  puff(x, y, n = 14, speed = 3, z = 0.4, color = 1) {
    for (let i = 0; i < n; i++) {
      const p = this.puffData[this.puffNext];
      this.puffNext = (this.puffNext + 1) % MAX_PUFF;
      const a = Math.random() * Math.PI * 2, b = Math.random() * 2 - 1, s = speed * (0.3 + Math.random() * 0.7);
      p.x = x; p.y = y; p.z = z;
      p.vx = Math.cos(a) * s * Math.sqrt(1 - b * b);
      p.vy = Math.sin(a) * s * Math.sqrt(1 - b * b);
      p.vz = b * s;
      p.life = p.max = 0.45 + Math.random() * 0.55;
      p.c = color;
    }
  }

  /** Reduced motion: no kick or shake, a soft slow flash, slower camera moves. */
  setReducedMotion(on) {
    this.motion = on ? MOTION.reduced : MOTION.full;
    if (on) { this.kickOff.set(0, 0); this.kickVel.set(0, 0); this.shake = 0; }
  }

  /** Screen shake amount (0 under reduced motion). */
  addShake(amount) { this.shake = Math.max(this.shake, amount * this.motion.shake); }

  /** Screen kick: shove the camera a little in world direction (dx, dy). */
  kick(dx, dy, amount = 0.35) {
    amount *= this.motion.kick;
    if (!amount) return;
    const l = Math.hypot(dx, dy) || 1;
    this.kickVel.x += (dx / l) * amount * 12;
    this.kickVel.y += (dy / l) * amount * 12;
  }

  flash(kid) {
    const m = this.kidMeshes.get(kid.id);
    if (m) m.userData.flash = 1;
  }

  /**
   * Checks the view is sane: camera finite and the moon inside the frustum.
   * Returns null when fine, or a string describing the first problem.
   */
  selfTest() {
    const c = this.camera;
    const p = c.position;
    if (![p.x, p.y, p.z].every(Number.isFinite)) return `camera position not finite (${p.x}, ${p.y}, ${p.z})`;
    if (!Number.isFinite(c.aspect) || c.aspect <= 0) return `camera aspect ${c.aspect}`;
    if (!this.moon) return 'no moon';
    c.updateMatrixWorld();
    const frustum = new THREE.Frustum().setFromProjectionMatrix(
      new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    for (const [i, g] of (this.bodyGroups || [{ position: new THREE.Vector3(), userData: { r: this.R } }]).entries()) {
      if (!frustum.intersectsSphere(new THREE.Sphere(g.position.clone(), g.userData.r))) return `moon ${i + 1} outside the view frustum`;
    }
    const calls = this.renderer.info.render.calls;
    if (!calls) return 'no draw calls in the last frame';
    return null;
  }

  /** Orients a flat (xy-plane) mesh onto the surface: +z along the normal, +x along the rim tangent. */
  orientOnSurface(m, n, a) {
    const t = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    t.addScaledVector(n, -t.dot(n)).normalize();
    const b = new THREE.Vector3().crossVectors(n, t);
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(t, b, n));
  }

  /**
   * Surface point on body `bi`'s visible face at local rim angle `a` (the body's own
   * frame), tilted `phi` towards the camera. Returns body-local position and normal.
   */
  surfacePoint(bi, a, phi, lift = 0.04) {
    const nx = Math.cos(a) * Math.cos(phi), ny = Math.sin(a) * Math.cos(phi), nz = Math.sin(phi);
    const rr = this.bodyGroups[bi].userData.r + this.bodyDisp[bi](nx, ny, nz) + lift;
    return { p: new THREE.Vector3(nx * rr, ny * rr, nz * rr), n: new THREE.Vector3(nx, ny, nz) };
  }

  /** e: the game's splat event. Marks are attached to their moon so they ride its spin. */
  splat(e, game) {
    const { x, y, nx, ny } = e;
    const size = e.size ?? 1;
    const bi = e.body ?? 0;
    const b = game.bodies[bi], L = this.marks?.[bi];
    if (!L) return;
    const la = Math.atan2(ny, nx) - (b.rot || 0);          // angle in the body's own frame
    const o = this.tmpO;
    // A lump on the rim (visible in silhouette) ...
    const s = 0.42 * size;
    const lr = Math.hypot(x - b.x, y - b.y) - 0.06;
    o.position.set(Math.cos(la) * lr, Math.sin(la) * lr, 0.2 + Math.random() * 0.3);
    o.rotation.set(0, 0, la);
    o.scale.set(s * 0.5, s * 1.5 * 1.5, s * 1.3);          // starts tall, settles (syncDecor)
    o.updateMatrix();
    const lump = L.lumps.add(o.matrix, 1);
    const lumpPos = o.position.clone(), lumpQ = o.quaternion.clone(), lumpS = new THREE.Vector3(s * 0.5, s * 1.5, s * 1.3);
    // ... and a splat decal on the visible face just inside the rim.
    const { p, n } = this.surfacePoint(bi, la, 0.22 + Math.random() * 0.12, 0.05);
    o.position.copy(p);
    o.rotation.set(0, 0, 0);
    this.orientOnSurface(o, n, la);
    o.rotateZ(Math.random() * 6.28);
    o.scale.setScalar(0.75 * size * 0.4);
    o.updateMatrix();
    const decal = L.decals.add(o.matrix, 0.92);
    this.splats.push({ bi, lump, decal, t: 0, lumpPos, lumpQ, lumpS, decalPos: o.position.clone(), decalQ: o.quaternion.clone(), ds: 0.75 * size });
    if (this.splats.length > MAX_SPLATS) this.splats.shift();
    this.puff(x + nx * 0.3, y + ny * 0.3, 16, 3.2);
  }

  footprint(kid, game, side) {
    const bi = kid.bi, L = this.marks?.[bi];
    if (!L) return;
    const la = kid.theta;                                    // kids live in the body's frame
    const { p, n } = this.surfacePoint(bi, la, 0.2 + side * 0.05, 0.03);
    const o = this.tmpO;
    o.position.copy(p);
    o.rotation.set(0, 0, 0);
    this.orientOnSurface(o, n, la);     // long axis along the walking direction
    o.scale.set(0.24, 0.15, 1);
    o.updateMatrix();
    const ref = L.prints.add(o.matrix, 0.55);
    ref.bi = bi;
    ref.t = 0;
    this.prints.push(ref);
    if (this.prints.length > MAX_PRINTS * 2) this.prints.shift();
  }

  showRing(path) {
    this.clearRing();
    if (path.length < 8) return;
    const pts = [];
    for (let i = 0; i < path.length; i += 2) pts.push(new THREE.Vector3(path[i], path[i + 1], 0.2));
    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = Math.min(600, pts.length * 2);
    const geo = new THREE.TubeGeometry(curve, segs, 0.09, 6, false);
    const glowGeo = new THREE.TubeGeometry(curve, segs, 0.34, 6, false);
    const m1 = new THREE.MeshBasicMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const m2 = new THREE.MeshBasicMaterial({ color: 0x3c9cff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false });
    this.ring = new THREE.Group();
    this.ring.add(new THREE.Mesh(geo, m1), new THREE.Mesh(glowGeo, m2));
    this.ring.userData.t = 0;
    this.ring.userData.n = geo.index.count;
    this.scene.add(this.ring);
  }

  /**
   * A faint band where the halo circles, shown whenever there is one (in play too): it
   * widens and brightens as the halo grows, so a thicker ring reads at a glance.
   */
  syncHaloBand(game) {
    let n = 0, r0 = Infinity, r1 = 0;
    for (const b of game.balls) {
      if (!b.halo || b.ghost) continue;
      n++; r0 = Math.min(r0, b.halo.r); r1 = Math.max(r1, b.halo.r);
    }
    let band = this.haloBand;
    if (!n) { if (band) band.visible = false; return; }
    const m = Math.min(n, 12), pad = 0.18 + 0.035 * m;
    const inner = Math.round((r0 - pad) * 20) / 20, outer = Math.round((r1 + pad) * 20) / 20;
    if (!band) {
      band = this.haloBand = new THREE.Mesh(new THREE.BufferGeometry(),
        new THREE.MeshBasicMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      band.renderOrder = -1;
      band.userData.key = '';
      this.scene.add(band);
    }
    const key = `${inner},${outer}`;
    if (band.userData.key !== key) {
      band.geometry.dispose();
      band.geometry = new THREE.RingGeometry(inner, outer, 160, 1);
      band.userData.key = key;
    }
    const C = game.lapCenter;
    band.position.set(C.x, C.y, 0.05);
    band.material.opacity = 0.05 + 0.011 * m;
    band.visible = true;
  }

  clearRing() {
    if (!this.ring) return;
    this.scene.remove(this.ring);
    this.ring.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
    this.ring = null;
  }

  /**
   * points: [x0, y0, x1, y1, ...] along the throw. dir: unit throw direction, power 0..1.
   * fadeTail: fade towards the end (rounds); the intro's full lap stays solid.
   * slot (#80): 0, or 1 for a duel's second player; edge: the dots' outline and the arrow's
   * outline colour (a duel: the player's parka), else the usual dark ink.
   */
  setPreview(points, outcome, { fadeTail = true, dir = null, power = 0.5, slot = 0, edge = null } = {}) {
    const S = this.previewSlot(slot);
    S.edge.setHex(edge ?? 0x0a1230);
    S.outline.color.setHex(edge ?? 0x0a1230);
    S.outline.opacity = edge == null ? 0.55 : 0.9;
    const g = S.points.geometry;
    const pos = g.attributes.position, col = g.attributes.color, size = g.attributes.size, alpha = g.attributes.alpha;
    // Skip dots hidden under the arrow.
    const arrowLen = 1.3 + 2.4 * power;
    let first = 0;
    while (first < points.length / 2 - 1 &&
      Math.hypot(points[first * 2] - points[0], points[first * 2 + 1] - points[1]) < arrowLen + 0.5) first++;
    const n = Math.min(points.length / 2 - first, pos.count);
    const c = OUTCOME_COLOR[outcome] || WHITE;
    for (let i = 0; i < n; i++) {
      const j = i + first;
      const u = n > 1 ? i / (n - 1) : 0;
      pos.setXYZ(i, points[j * 2], points[j * 2 + 1], 0.8);
      col.setXYZ(i, c.r, c.g, c.b);
      // Escaping throws stay bold to the end: the red must read as "this one's gone".
      const esc = outcome === 'escape';
      size.setX(i, esc ? 0.7 - 0.2 * u : 0.62 - 0.36 * u);
      alpha.setX(i, esc ? 1 - 0.35 * u : fadeTail ? 1 - 0.75 * u : 1 - 0.3 * u);
    }
    pos.needsUpdate = col.needsUpdate = size.needsUpdate = alpha.needsUpdate = true;
    g.setDrawRange(0, n);
    if (dir && points.length >= 2) {
      const a = S.arrow;
      a.visible = true;
      a.position.set(points[0], points[1], 0.9);
      a.rotation.z = Math.atan2(dir.y, dir.x);
      a.userData.shaftGroup.scale.x = arrowLen;
      a.userData.headGroup.position.x = arrowLen;
      S.fill.color.copy(c);
    }
  }

  /** Hides the preview in `slot` (#80), or both (and the aim marks) with none given. */
  hidePreview(slot = null) {
    for (let s = 0; s < this.previews.length; s++) {
      if (slot !== null && s !== slot) continue;
      this.previews[s].points.geometry.setDrawRange(0, 0);
      this.previews[s].arrow.visible = false;
    }
    if (slot === null || slot === 0) this.aimTarget = null;
  }

  // ------------------------------------------------------------------ kids

  syncKids(game, dt, t) {
    // Kids from a previous moon (or the title) leave with it.
    for (const [id, m] of this.kidMeshes) {
      if (game.kids.some((k) => k.id === id)) continue;
      if (m.userData.shadow) this.scene.remove(m.userData.shadow);
      this.scene.remove(m);
      this.kidMeshes.delete(id);
    }
    for (const k of game.kids) {
      let m = this.kidMeshes.get(k.id);
      if (!m) {
        // #79: a Storm bot back for another go wears its own hat (k.style, storm.js).
        m = buildKid(k.isPlayer ? KID_STYLES.player : k.style ?? CREW[k.persona]?.style ?? KID_STYLES.bot);
        m.userData.lastTheta = k.theta;
        m.userData.stepDist = 0;
        m.userData.stepSide = 1;
        this.kidMeshes.set(k.id, m);
        this.scene.add(m);
      }
      const u = m.userData;
      const { pose, lean, mirror, hips, armF, armB, tailPivot, eyes, held, stars } = u;
      const feet = game.feetPos(k);
      const a = feet.a;
      this.placeKid(m, feet, this.kidScale());
      this.syncShadow(game, k, m);
      const ease = (rate) => 1 - Math.exp(-dt * rate);

      // Facing: flip like a paper cut-out, but snap through the edge-on middle (never a
      // paper-thin needle in a still).
      const face = k.facing > 0 ? -1 : 1;
      u.flip = (u.flip ?? face) + (face - (u.flip ?? face)) * ease(20);
      mirror.scale.x = (u.flip >= 0 ? 1 : -1) * Math.max(FLIP_MIN, Math.abs(u.flip));
      const back = face;   // sign of rotation.z that leans backwards

      const grounded = k.alt <= 0.001;
      const speed = Math.abs(k.vTheta) * game.groundR(k);
      const walking = grounded && speed > 0.6 && !k.ko && !k.duck;

      // Footprints (measured in the moon's own frame, so a spinning moon doesn't walk you).
      const da = k.theta - u.lastTheta;
      u.lastTheta = k.theta;
      if (grounded && !k.ko && Math.abs(da) < 1) {
        u.stepDist += Math.abs(da) * game.groundR(k);
        if (u.stepDist > 0.9) { u.stepDist = 0; u.stepSide *= -1; this.footprint(k, game, u.stepSide); }
      }

      u.walkPhase += walking ? speed * dt * 2.1 : 0;
      const sw = walking ? Math.sin(u.walkPhase) : 0;

      // Defaults: idle.
      let armFa = 0.12 + sw * -0.7, armBa = -0.08 + sw * 0.7;
      let hipA = sw * 0.75, hipB = -sw * 0.75;
      let leanA = walking ? -0.08 * -back : 0;           // slight forward lean when walking
      let bob = walking ? Math.abs(Math.sin(u.walkPhase)) * 0.14 : Math.sin(t * 2.6 + k.id) * 0.035;
      let sx = 1, sy = 1 + (walking ? 0 : Math.sin(t * 2.6 + k.id) * 0.015);

      // Air: arms up, knees tucked, stretch on the way up.
      if (!grounded && !k.ko) {
        armFa = -1.0; armBa = -0.7; hipA = 0.7; hipB = -0.3;
        const st = Math.min(0.14, Math.abs(k.vAlt) * 0.01);
        sy = 1 + st; sx = 1 - st * 0.5;
      }
      // Wind-up while aiming: throwing arm back over the head, lean back, ball in mitt.
      const w = k.windup || 0;
      if (w > 0.02 && !k.ko) {
        armFa = armFa + (-2.6 - armFa) * Math.min(1, w * 1.6);
        leanA += 0.24 * w * back;
        armBa = 0.5 * w;
      }
      held.visible = w > 0.05 && !k.ko;
      // Throw: whip forward, then settle.
      if (k.throwAnim > 0 && !k.ko) {
        const p = 1 - k.throwAnim;
        const fwd = p < 0.35 ? -2.6 + 4.6 * (p / 0.35) : 2.0 + (armFa - 2.0) * ((p - 0.35) / 0.65);
        armFa = fwd;
        armBa = -0.6 * Math.sin(p * Math.PI);
        leanA += -0.3 * Math.sin(p * Math.PI) * back;
      }
      // Duck: squash, mitts over the head.
      if (k.duck && !k.ko) {
        sx = 1.18; sy = 0.6; armFa = -2.9; armBa = -2.9; hipA = 0.5; hipB = -0.5; bob = 0;
      }
      // Land squash.
      if (grounded && u.wasAir && !k.ko) u.landT = 0.15;
      u.wasAir = !grounded;
      if (u.landT > 0) { u.landT -= dt; const q = u.landT / 0.15; sy *= 1 - 0.18 * q; sx *= 1 + 0.12 * q; }

      // KO: a cartoon pratfall. Flat on the back, front to the sky, legs up in a V
      // kicking, arms flung out, a bounce on landing, stars circling.
      let splay = 0.15;
      if (k.ko) {
        const kt = k.koT;
        const target = 1.55 * face;               // +x (front) rotates to point up
        const overshoot = kt < 0.35 ? Math.sin((kt / 0.35) * Math.PI) * 0.25 * face : 0;
        pose.rotation.z += (target + overshoot - pose.rotation.z) * ease(16);
        const bounce = kt > 0.2 && kt < 0.6 ? Math.abs(Math.sin(((kt - 0.2) / 0.4) * Math.PI)) * 0.35 : 0;
        pose.position.y += (0.78 + bounce - pose.position.y) * ease(18);
        const flail = kt < 1.0 ? 1 : 0.15;
        armFa = 1.5 + Math.sin(t * 21) * 0.5 * flail;
        armBa = 1.2 + Math.cos(t * 17) * 0.5 * flail;
        splay = 0.9;
        hipA = 1.45 + Math.sin(t * 24) * 0.45 * flail;
        hipB = 0.95 + Math.cos(t * 20) * 0.45 * flail;
        if (kt < 0.25) { sx = 1.15; sy = 0.8; }      // squash on impact
        stars.visible = true;
        stars.children.forEach((s) => {
          const ph = s.userData.phase + t * 4.5;
          s.position.set(Math.cos(ph) * 0.75, Math.sin(ph * 2) * 0.1, Math.sin(ph) * 0.75);
          s.rotation.y = t * 6;
        });
      } else {
        pose.rotation.z *= Math.exp(-dt * 12);
        pose.position.y *= Math.exp(-dt * 12);
        stars.visible = false;
      }

      // Squash and stretch stay cartoon-sized however they stack (a duck landing, a KO).
      sx = Math.min(SQUASH.sx[1], Math.max(SQUASH.sx[0], sx));
      sy = Math.min(SQUASH.sy[1], Math.max(SQUASH.sy[0], sy));
      pose.scale.x += (sx - pose.scale.x) * ease(22);
      pose.scale.y += (sy - pose.scale.y) * ease(22);
      pose.scale.z = pose.scale.x;
      lean.rotation.z += (leanA - lean.rotation.z) * ease(16);
      lean.position.y = bob;
      const armRate = k.throwAnim > 0 ? 60 : 18;
      armF.rotation.z += (armFa - armF.rotation.z) * ease(armRate);
      armB.rotation.z += (armBa - armB.rotation.z) * ease(18);
      // Arms held a little away from the body (wide when knocked flat).
      armF.rotation.x += (-splay - armF.rotation.x) * ease(14);   // -x rotation swings the +z arm outwards
      armB.rotation.x += (splay - armB.rotation.x) * ease(14);
      hips[0].rotation.z += (hipA - hips[0].rotation.z) * ease(20);
      hips[1].rotation.z += (hipB - hips[1].rotation.z) * ease(20);
      tailPivot.rotation.z = -(0.25 + Math.sin(t * 7 + k.id) * 0.12 + (walking ? 0.45 : 0) + (grounded ? 0 : 0.7));

      // Blink.
      u.blinkT -= dt;
      const blink = u.blinkT < 0.1 && u.blinkT > 0;
      if (u.blinkT < 0) u.blinkT = 2 + Math.random() * 3;
      for (const e of eyes) e.scale.y = k.ko ? 0.25 : blink ? 0.2 : 1.35;

      // Hit flash.
      if (u.flash > 0) {
        u.flash = Math.max(0, u.flash - dt / this.motion.flashTime);
        const fl = flashLook(u.flash, this.motion), tint = (this.flashTint ||= new THREE.Color(FLASH_TINT));
        for (const mm of u.mats) mm.emissive.copy(tint).multiplyScalar(fl.tint);
        for (const mm of u.rimMats || []) {
          mm.userData.rimNow = (mm.userData.rimBase ?? 0) + fl.rim;
          const s = mm.userData.shader?.uniforms?.rimStrength;
          if (s) s.value = mm.userData.rimNow;
        }
      }
    }
  }

  /**
   * A soft dark contact shadow on the snow under a kid in the air, so a hop reads as a hop
   * (not a kid hanging in space): stretched along the surface, smaller and fainter the
   * higher they are, gone on the ground. The moon is a ball seen side-on (a shadow lying on
   * it would be edge-on), so this is a screen-facing smudge at the ground point, drawn
   * without depth so the ball's bulge doesn't hide it. Returns its opacity.
   */
  syncShadow(game, k, m) {
    let sh = m.userData.shadow;
    if (!sh) {
      this.shadowGeo ||= new THREE.PlaneGeometry(1, 1);
      sh = new THREE.Mesh(this.shadowGeo, new THREE.MeshBasicMaterial({ map: this.soft, color: 0x0b1433, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
      sh.renderOrder = 1;
      m.userData.shadow = sh;
      this.scene.add(sh);
    }
    const op = k.ko ? 0 : shadowOpacity(k.alt);
    sh.visible = op > 0.01;
    if (!sh.visible) return 0;
    const a = game.kidAngle(k), s = this.kidScale() / (1 + 0.35 * k.alt);
    const g = game.kidPoint(k, -k.alt - 0.2 * s);             // on the snow, clear of the boots
    sh.position.set(g.x, g.y, 0.05);
    sh.rotation.set(0, 0, a + Math.PI / 2);
    sh.scale.set(1.9 * s, 0.5 * s, 1);
    sh.material.opacity = op;
    return op;
  }

  /**
   * The RETURN TO SENDER ring fades out in close shots: its glow is world-sized, so near the
   * lens (the opening's close-up after the bonk) it would be thick bars across the frame.
   * 1 in whole-moon shots (~20 px per unit), 0 from 60 px per unit.
   */
  ringFade(dist = this.dist) { return smooth(60, 35, this.pxPerUnit(dist)); }

  // ------------------------------------------------------------------ balls

  /** Trail colour of a thrower: red for you, each bot its own (crew.js). Cached. */
  trailColor(kid) {
    if (kid.isPlayer || !kid.persona) return TRAIL_COLOR[kid.isPlayer ? 'player' : 'bot'];
    this.crewTrail ||= {};
    return (this.crewTrail[kid.persona] ||= new THREE.Color(CREW[kid.persona]?.trail ?? 0x5cc2ff));
  }

  /**
   * Screen pixels of the point just above a kid (straight up the screen from the top of
   * their hat, or their feet when upside down): where a speech bubble's tail points.
   */
  kidTopScreen(game, k) {
    const feet = game.feetPos(k);
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll);
    const tall = this.kidTop();
    const hx = feet.x + Math.cos(feet.a) * tall, hy = feet.y + Math.sin(feet.a) * tall;
    const [bx, by] = hx * ux + hy * uy >= feet.x * ux + feet.y * uy ? [hx, hy] : [feet.x, feet.y];
    const v = (this.tmpV ||= new THREE.Vector3()).set(bx + ux * 0.4, by + uy * 0.4, 0).project(this.camera);
    return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h };
  }

  /**
   * A ball's mesh and trail, from a pool: a throw reuses the GPU buffers of a ball that
   * is gone instead of allocating (and uploading) new ones.
   */
  takeBallMesh(b) {
    const N = b.ghost ? GHOST_TRAIL_N : TRAIL_N;
    const pool = (this.ballPool ||= { [TRAIL_N]: [], [GHOST_TRAIL_N]: [] })[N];
    let m = pool.pop();
    if (!m) {
      const mesh = new THREE.Mesh(this.ballGeo, this.ghostMat);
      const tg = new THREE.BufferGeometry();
      tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      tg.setIndex(N === GHOST_TRAIL_N ? this.ghostTrailIndex : this.trailIndex);
      const trail = new THREE.Mesh(tg, this.trailMat ||= new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      }));
      trail.frustumCulled = false;
      trail.renderOrder = 3;
      // A typed array: copyWithin on it is a plain memmove (on a JS array it boxes
      // every double it shifts, every frame).
      m = { mesh, trail, hist: new Float64Array(N * 2), N, id: 0 };
    }
    m.id = b.id;
    m.mesh.material = b.ghost ? this.ghostMat : this.ballMats[b.owner.isPlayer ? 'player' : 'bot'];
    for (let i = 0; i < N; i++) { m.hist[i * 2] = b.x; m.hist[i * 2 + 1] = b.y; }
    this.scene.add(m.mesh, m.trail);
    return m;
  }

  /**
   * #79: the halo cap per mode. A duel's halo (MAX_RING) is drawn ball by ball, each with its
   * trail (two draw calls a ball). Snowball Storm's (up to 40, Game.ringMax) would break the
   * draw budget so: its halo balls are one instanced mesh per side, without trails (the halo
   * band shows the lane). Two draw calls for the whole halo (perf-check's storm rows).
   */
  haloInstances() {
    let h = this.haloInst;
    if (!h) {
      h = this.haloInst = {};
      for (const side of ['player', 'bot']) {
        const im = new THREE.InstancedMesh(this.ballGeo, this.ballMats[side], HALO_INST);
        im.frustumCulled = false;
        im.count = 0;
        im.visible = false;
        h[side] = im;
      }
    }
    if (h.player.parent !== this.scene) this.scene.add(h.player, h.bot);
    return h;
  }

  syncBalls(game) {
    const frameNo = (this.ballFrame = (this.ballFrame || 0) + 1);
    const inst = game.ringMax > MAX_RING ? this.haloInstances() : null;
    if (inst) inst.player.count = inst.bot.count = 0;
    else if (this.haloInst) this.haloInst.player.visible = this.haloInst.bot.visible = false;
    for (const b of game.balls) {
      if (inst && b.halo && !b.ghost) {
        const im = b.owner.isPlayer ? inst.player : inst.bot;
        if (im.count < HALO_INST) im.setMatrixAt(im.count++, this.tmpM.makeScale(b.r, b.r, b.r).setPosition(b.x, b.y, 0.15));
        continue;
      }
      let m = this.ballMeshes.get(b.id);
      if (!m) { m = this.takeBallMesh(b); this.ballMeshes.set(b.id, m); }
      m.seen = frameNo;
      const waiting = b.delay > 0;
      m.mesh.visible = m.trail.visible = !waiting;
      if (waiting) continue;
      m.mesh.position.set(b.x, b.y, 0.15);
      m.mesh.scale.setScalar(b.r);
      m.mesh.rotation.z += 0.25;
      m.mesh.rotation.x += 0.13;
      // Ribbon trail: shift history, then build a strip that tapers to nothing.
      const h = m.hist;
      h.copyWithin(2, 0, h.length - 2);
      h[0] = b.x; h[1] = b.y;
      const tp = m.trail.geometry.attributes.position, tc = m.trail.geometry.attributes.color;
      // Written straight into the typed arrays: setXYZ() boxes its float arguments,
      // and this runs for every trail vertex every frame.
      const P = tp.array, C = tc.array;
      const c = b.ghost ? GHOST_COLOR : this.trailColor(b.owner);
      const glow = b.ghost ? (b.title ? 0.45 : 0.75) : b.outcome === 'orbit' ? 0.8 : 0.6;
      // Ghost trails fade in over their first second, and out at the end of their life.
      const life = b.ghost ? Math.min(1, b.age / 0.6, Number.isFinite(b.life) ? (b.life - b.age) / 1.2 : 1) : 1;
      const TN = m.N;
      for (let i = 0; i < TN; i++) {
        const i0 = Math.max(0, i - 1) * 2, i1 = Math.min(TN - 1, i + 1) * 2;
        let tx = h[i0] - h[i1], ty = h[i0 + 1] - h[i1 + 1];
        const tl = Math.sqrt(tx * tx + ty * ty) || 1;
        tx /= tl; ty /= tl;
        const f = 1 - i / (TN - 1);
        const wdt = b.r * (b.ghost ? 0.6 + 0.3 * f : 0.85 * f);
        const x = h[i * 2], y = h[i * 2 + 1];
        const j = i * 6;
        P[j] = x - ty * wdt; P[j + 1] = y + tx * wdt; P[j + 2] = 0.1;
        P[j + 3] = x + ty * wdt; P[j + 4] = y - tx * wdt; P[j + 5] = 0.1;
        const k = (b.ghost ? f : f * f) * glow * life * Math.min(1, b.r / 0.3);
        C[j] = C[j + 3] = c.r * k; C[j + 1] = C[j + 4] = c.g * k; C[j + 2] = C[j + 5] = c.b * k;
      }
      tp.needsUpdate = tc.needsUpdate = true;
    }
    if (inst) {
      inst.player.visible = inst.player.count > 0; inst.player.instanceMatrix.needsUpdate = true;
      inst.bot.visible = inst.bot.count > 0; inst.bot.instanceMatrix.needsUpdate = true;
    }
    for (const m of this.ballMeshes.values()) {
      if (m.seen === frameNo) continue;
      this.scene.remove(m.mesh, m.trail);
      this.ballMeshes.delete(m.id);
      this.ballPool[m.N].push(m);
    }
  }

  /**
   * Balls in flight outside the screen, each as an edge marker: a point on the border
   * (inside the band between the HUD pads) on the line from the middle of the view to
   * the ball, the angle it points (screen radians, x right, y up) and the thrower's colour.
   * Pure: reads the camera, writes nothing.
   */
  edgeMarkers(game) {
    const out = [];
    const w = this.w || 1, h = this.h || 1;
    const v = (this.tmpE ||= new THREE.Vector3());
    this.camera.updateMatrixWorld();
    const inset = 16;
    const top = Math.max(inset, this.padTop * h + 10), bottom = h - Math.max(inset, this.padBottom * h + 10);
    const hud = this.hud();
    const cx = w / 2, cy = (top + bottom) / 2;
    for (const b of game.balls) {
      if (b.title || b.delay > 0) continue;
      v.set(b.x, b.y, 0).project(this.camera);
      const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * h;
      if (sx >= 0 && sx <= w && sy >= 0 && sy <= h) continue;   // in frame
      const dx = sx - cx, dy = sy - cy;
      // Scale the ray from the centre down to the inset rectangle.
      const kx = dx ? ((dx > 0 ? w - inset : inset) - cx) / dx : Infinity;
      const ky = dy ? ((dy > 0 ? bottom : top) - cy) / dy : Infinity;
      const k = Math.min(1, kx, ky);
      let x = cx + dx * k, y = cy + dy * k;
      // #68: never on the HUD (a bot's arrow sat on the round timer): slid along the edge
      // it is on, out past whatever it touches.
      for (let n = 0; n < 4; n++) {
        const r = hud.find((q) => x + EDGE_R > q.l && x - EDGE_R < q.r && y + EDGE_R > q.t && y - EDGE_R < q.b);
        if (!r) break;
        const onSide = x <= inset + 0.5 || x >= w - inset - 0.5;
        if (onSide) y = r.b + EDGE_R + 2 < bottom ? r.b + EDGE_R + 2 : r.t - EDGE_R - 2;
        else x = Math.abs(x - r.l) < Math.abs(x - r.r) && r.l - EDGE_R - 2 > inset ? r.l - EDGE_R - 2 : r.r + EDGE_R + 2;
      }
      out.push({
        ball: b, x, y, ang: Math.atan2(y - sy, sx - x),     // (from where it sits, at the ball)
        color: b.ghost ? GHOST_COLOR : this.trailColor(b.owner),
      });
    }
    return out;
  }

  /** Draws edgeMarkers() as small arrows in the thrower's colour, from a pool. */
  syncEdgeMarkers(game) {
    const list = this.edgeMarkers(game);
    const pool = (this.edgePool ||= []);
    if (!this.edgeGeo) {
      const sh = new THREE.Shape();
      sh.moveTo(0.6, 0); sh.lineTo(-0.45, 0.5); sh.lineTo(-0.2, 0); sh.lineTo(-0.45, -0.5); sh.closePath();
      this.edgeGeo = new THREE.ShapeGeometry(sh);
    }
    while (pool.length < list.length) {
      const g = new THREE.Group();
      const edge = new THREE.Mesh(this.edgeGeo, new THREE.MeshBasicMaterial({ color: 0x0a1230, transparent: true, opacity: 0.7, depthTest: false, depthWrite: false }));
      const fill = new THREE.Mesh(this.edgeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
      edge.scale.setScalar(1.35); edge.position.x = -0.05;
      edge.renderOrder = 22; fill.renderOrder = 23;
      g.add(edge, fill);
      g.frustumCulled = false;
      this.scene.add(g);
      pool.push(g);
    }
    // Screen pixel -> point on the play plane (the camera looks straight down at it).
    const c = this.camera, px = this.pxPerUnit(c.position.z);
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll), rx = uy, ry = -ux;
    pool.forEach((g, i) => {
      const m = list[i];
      g.visible = !!m;
      if (!m) return;
      const ox = (m.x - this.w / 2) / px, oy = (this.h / 2 - m.y) / px;
      g.position.set(c.position.x + rx * ox + ux * oy, c.position.y + ry * ox + uy * oy, 0);
      const dx = rx * Math.cos(m.ang) + ux * Math.sin(m.ang), dy = ry * Math.cos(m.ang) + uy * Math.sin(m.ang);
      g.rotation.z = Math.atan2(dy, dx);
      g.scale.setScalar(16 / px);
      g.children[1].material.color.copy(m.color);
    });
  }

  syncPuffs(dt) {
    const pos = this.puffs.geometry.attributes.position, col = this.puffs.geometry.attributes.color;
    const P = pos.array, C = col.array;
    const drag = Math.exp(-dt * 3);
    for (let i = 0; i < MAX_PUFF; i++) {
      const p = this.puffData[i], j = i * 3;
      if (p.life <= 0) { C[j] = C[j + 1] = C[j + 2] = 0; continue; }
      p.life -= dt;
      p.vx *= drag; p.vy *= drag; p.vz *= drag;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      P[j] = p.x; P[j + 1] = p.y; P[j + 2] = p.z;
      const f = Math.max(0, p.life / p.max) * 0.85;
      C[j] = C[j + 1] = f * p.c; C[j + 2] = f;
    }
    pos.needsUpdate = col.needsUpdate = true;
  }

  syncDecor(dt, t) {
    const M = this.tmpM, S = this.tmpS;
    for (const s of this.splats) {
      const L = this.marks[s.bi];
      if (!L || !L.decals.alive(s.decal)) continue;
      const before = s.t;
      s.t += dt;
      // Fade out late in life (only while it changes).
      if (s.t > 10 && before <= 14) L.decals.set(s.decal.slot, null, 0.92 * Math.min(1, Math.max(0, (14 - s.t) / 4)));
      if (before < 0.2) {
        // Pop in: the splat spreads out, the lump settles.
        const q = Math.min(1, s.t / 0.2);
        L.decals.set(s.decal.slot, M.compose(s.decalPos, s.decalQ, S.setScalar(s.ds * (0.4 + 0.6 * Math.sqrt(q)))));
        S.copy(s.lumpS); S.y *= 1.5 - 0.5 * q;
        if (L.lumps.alive(s.lump)) L.lumps.set(s.lump.slot, M.compose(s.lumpPos, s.lumpQ, S));
      }
    }
    for (let i = this.prints.length - 1; i >= 0; i--) {
      const p = this.prints[i];
      const L = this.marks[p.bi]?.prints;
      if (!L || !L.alive(p)) { this.prints.splice(i, 1); continue; }
      p.t += dt;
      L.set(p.slot, null, 0.55 * Math.max(0, 1 - p.t / 7));
      if (p.t > 7) { L.hide(p); this.prints.splice(i, 1); }
    }
    for (const set of this.quality > 0 ? this.sparkSets || [] : []) {
      const col = set.points.geometry.attributes.color, C = col.array;
      for (let i = 0; i < set.data.length; i++) {
        const s = set.data[i];
        const v = Math.max(0, Math.sin(t * s.rate + s.ph)) ** 14 * s.lit;
        C[i * 3] = v; C[i * 3 + 1] = v * 0.97; C[i * 3 + 2] = v * 0.9;
      }
      col.needsUpdate = true;
    }
    for (const flag of this.flags || []) {
      const cloth = flag.userData.cloth.geometry.attributes.position, P = cloth.array;
      for (let i = 0; i < cloth.count; i++) {
        const x = P[i * 3];
        P[i * 3 + 2] = Math.sin(t * 5 - x * 3 + flag.id) * 0.18 * x;
      }
      cloth.needsUpdate = true;
    }
  }

  /**
   * Where the planet sits on screen, in pixels: centre and the ring's outer radius.
   * Top-right, below and left of the motion and mute buttons, sized from the short side
   * of the viewport.
   */
  planetScreen() {
    const w = this.w || 1, h = this.h || 1;
    const ring = 0.1 * Math.min(w, h);
    return { x: w - ring - 108, y: 60 + ring * 0.75, r: ring };   // clear of the motion and mute buttons
  }

  /**
   * Pins the planet to its screen corner, far behind everything, and fades it to a
   * ghost whenever a ball or the aiming preview passes over it, so it never sits
   * behind an orbit. Call after the camera has moved.
   */
  placePlanet(game, dt) {
    const pl = this.planet;
    if (!pl) return;
    const c = this.camera;
    const s = this.planetScreen();
    const D = 1400;                                            // depth: behind every orbit
    const tanV = Math.tan((c.fov * Math.PI) / 360);
    const unit = (2 * D * tanV) / (this.h || 1);               // world units per pixel at D
    c.updateMatrixWorld();
    const e = c.matrixWorld.elements;                          // camera right, up, back axes
    const x = (s.x - (this.w || 1) / 2) * unit, y = ((this.h || 1) / 2 - s.y) * unit;
    pl.position.set(
      c.position.x + e[0] * x + e[4] * y - e[8] * D,
      c.position.y + e[1] * x + e[5] * y - e[9] * D,
      c.position.z + e[2] * x + e[6] * y - e[10] * D);
    pl.scale.setScalar((s.r / 2.1) * unit);                    // the ring's outer radius is 2.1
    pl.quaternion.copy(c.quaternion);
    pl.rotateZ(0.35);
    pl.userData.spin = (pl.userData.spin || 0) + dt * 0.05;
    pl.children[0].rotation.y = pl.userData.spin;

    const target = this.planetCovered(game, s) ? 0.12 : 1;
    this.planetFade += (target - this.planetFade) * (1 - Math.exp(-dt * 10));
    pl.children[0].material.opacity = 0.75 * this.planetFade;
    pl.children[1].material.opacity = 0.3 * this.planetFade;
  }

  /**
   * True when the planet would sit behind play: a ball or preview dot inside its disk
   * (plus a margin), or a moon's throwing band (surface + 4) reaching it. The last only
   * happens on Double Moon, whose pair fills the screen in close shots.
   */
  planetCovered(game, s = this.planetScreen()) {
    const v = (this.tmpP ||= new THREE.Vector3());
    const near = (x, y) => {
      v.set(x, y, 0).project(this.camera);
      const dx = (v.x + 1) / 2 * this.w - s.x, dy = (1 - v.y) / 2 * this.h - s.y;
      return dx * dx + dy * dy < (s.r + 24) ** 2;
    };
    for (const b of game.bodies || []) {
      v.set(b.x, b.y, 0).project(this.camera);
      const cx = (v.x + 1) / 2 * this.w, cy = (1 - v.y) / 2 * this.h;
      v.set(b.x + b.r + 4, b.y, 0).project(this.camera);
      const rad = Math.sqrt(((v.x + 1) / 2 * this.w - cx) ** 2 + ((1 - v.y) / 2 * this.h - cy) ** 2);
      if (Math.sqrt((s.x - cx) ** 2 + (s.y - cy) ** 2) < rad + s.r) return true;
    }
    for (const b of game.balls || []) if (near(b.x, b.y)) return true;
    const pts = this.aimPoints;
    if (pts) for (let i = 0; i + 1 < pts.length; i += 2) if (near(pts[i], pts[i + 1])) return true;
    return false;
  }

  // ------------------------------------------------------------------ camera

  /**
   * Frames a set of points of interest. Close on your kid when nothing is flying;
   * eases out to the whole orbit when you aim or anything is in the air.
   */
  updateCamera(game, dt) {
    dt = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;
    const p = game.player;
    const L = game.level;
    // Roll: follow your kid (left stays left), or hold still where the layout matters
    // (Double Moon). (#78 the Mountain and #96 Spinner follow you now.)
    // #80: a duel holds still too: following one player would turn the other upside down.
    const still = L.camera === 'fixed' || game.state === 'title' || game.versus;
    const rollTarget = still ? game.up : game.kidAngle(p);
    // #96: following you on a spinning moon (Spinner), turn with the ground first: the ease
    // is left only your walking to catch up with (it trailed the spin by ~17 deg).
    if (!still && game.bodyOf(p).spin) this.roll += game.bodyOf(p).spin * dt * (game.timeScale ?? 1);
    let d = rollTarget - this.roll;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    this.roll += d * (1 - Math.exp(-dt * this.motion.rollRate));
    const ux = Math.cos(this.roll), uy = Math.sin(this.roll);
    const rx = uy, ry = -ux;

    const pts = (this.camPts ||= []);       // reused every frame
    pts.length = 0;
    const add = (x, y) => pts.push(x, y);
    const R = game.R;
    const C = game.lapCenter;
    const head = game.headPos(p);
    const pa = game.kidAngle(p);
    const pc = Math.cos(pa), ps = Math.sin(pa);
    const feet = game.feetPos(p);
    let rate = 1.6;

    // The opening's close-up on the back of your head: the slow-motion return and the bonk's
    // first beat (#74: 1.2 s of the joke, was 2).
    const introShot = (game.state === 'intro' && game.intro.slowmo) || (game.state === 'joke' && game.stateT > 1.6);
    if (game.state === 'title') {
      // The top of the moon with your kid on it, and sky above for the title.
      const b = game.bodies[0], gu = game.up, cu = Math.cos(gu), su = Math.sin(gu);
      add(b.x + cu * (R - 3), b.y + su * (R - 3));
      add(b.x + cu * (R + 12.5), b.y + su * (R + 12.5));
      // The title arc as drawn: every glyph's corners, outline included.
      const tc = this.titleCorners(game);
      if (tc.length) for (let i = 0; i < tc.length; i += 2) add(tc[i], tc[i + 1]);
      else {
        const ha = 0.8, tr = R + 9.8;
        add(b.x + Math.cos(gu + ha) * tr, b.y + Math.sin(gu + ha) * tr);
        add(b.x + Math.cos(gu - ha) * tr, b.y + Math.sin(gu - ha) * tr);
      }
      add(b.x - su * (R + 1), b.y + cu * (R + 1));
      add(b.x + su * (R + 1), b.y - cu * (R + 1));
      rate = 2;
    } else if (introShot) {
      // Close on the back of the player's head, with the incoming ball in frame.
      add(head.x + pc * 2.2, head.y + ps * 2.2);
      add(head.x - pc * 3.2, head.y - ps * 3.2);
      add(head.x + -ps * 3.5, head.y + pc * 3.5);
      add(head.x - -ps * 3.5, head.y - pc * 3.5);
      const b = game.intro.ball;
      if (b) add(b.x, b.y);
      rate = 3;
    } else if (L.spin) {
      // A spinning moon: one still shot of the whole moon, centred on it, at a fixed roll,
      // so the stars and the frame stand still and only the moon and its kids turn.
      // Balls flying further out show as edge markers (syncEdgeMarkers).
      const b = game.bodies[0];
      const { gap, size } = this.markerSize();
      const m = b.r + this.kidTop() + 0.55 + gap + size * 1.25;
      for (let i = 0; i < 16; i++) { const q = (i / 16) * Math.PI * 2; add(b.x + Math.cos(q) * m, b.y + Math.sin(q) * m); }
    } else {
      const portrait = this.camera.aspect < 0.85;
      // #74: no close shot on your kid before the opening's first throw any more (playtest 7:
      // the first aim had the bot and most of the moon off screen): the whole moon, always.
      // Always: the player, with sky above them.
      // #80: in a duel, both players.
      for (const k of game.versus ? game.kids : [p]) {
        const f2 = game.feetPos(k), c2 = Math.cos(f2.a), s2 = Math.sin(f2.a);
        add(f2.x - c2 * 2.5, f2.y - s2 * 2.5);
        add(f2.x + c2 * 7.5, f2.y + s2 * 7.5);
        add(f2.x - s2 * 6, f2.y + c2 * 6);
        add(f2.x + s2 * 6, f2.y - c2 * 6);
      }
      {
        // Every moon in full, with a kid-height margin (kids grow when wide), so no kid
        // is ever off-screen. Your chevron is framed as one extra point.
        const kidM = this.kidTop() + 0.55;
        for (const body of game.bodies) {
          // #78: a mountain's moon as if its peak were all the way round: the camera rolls
          // to your kid there now, and the peak (and a kid on its slope) turns with it to
          // any side; framed the same at every roll, the zoom never lags the roll.
          const m = body.r + (body.peak ? body.peak.h : 0) + kidM;
          for (let i = 0; i < 16; i++) { const q = (i / 16) * Math.PI * 2; add(body.x + Math.cos(q) * m, body.y + Math.sin(q) * m); }
        }
        // A kid flying higher than any jump (off the summit, over the slopes) stays in.
        for (const k of game.kids) {
          if (k.alt > 2.2) { const q = game.kidPoint(k, this.kidTop() + 0.3); add(q.x, q.y); }
        }
        // (Not before the screen has a size, 1x1 while a page boots: the chevron's world size
        // is from its px, and would frame the camera out to a million units.)
        if (this.w > 50 && this.h > 50 && this.wideness() > 0 && !game.versus) {
          const m = this.markerPos(game, rollTarget, 0.12);    // at the top of its bob
          add(m.bx + ux * m.top, m.by + uy * m.top);
        }
      }
      // Wide: anything flying or being aimed (capped on portrait so kids stay readable).
      const span = game.bodies.reduce((m, b) => Math.max(m, Math.hypot(b.x - C.x, b.y - C.y) + b.r), 0);
      // A halo is kept in frame on portrait too (it is what the duel builds).
      let haloR = 0;
      for (const b of game.balls) if (b.halo) haloR = Math.max(haloR, b.halo.r);
      const cap = portrait ? Math.max(span + 4.5, Math.min(MAX_WIDE_R, haloR + 0.8)) : Math.max(MAX_WIDE_R, span + 8);
      let wideR = 0;
      for (const b of game.balls) {
        if (b.title || b.delay > 0) continue;
        const r = Math.hypot(b.x - C.x, b.y - C.y);
        wideR = Math.max(wideR, b.outcome === 'escape' ? r : Math.max(r, b.apo || 0));
      }
      if (this.aimPoints) {
        const ap = this.aimPoints;
        for (let i = 0; i < ap.length; i += 2) wideR = Math.max(wideR, Math.hypot(ap[i] - C.x, ap[i + 1] - C.y));
        wideR = Math.max(wideR, span + 3.5);
      }
      if (wideR > 0) this.wideHold = 1.4;
      else this.wideHold -= dt;
      if (wideR > 0 || this.wideHold > 0) {
        if (wideR > 0) this.lastWideR = Math.min(cap, Math.max(span + 3.8, wideR + 1.2));
        const wr = Math.min(cap, this.lastWideR || span + 3.8);
        for (let i = 0; i < 12; i++) { const q = (i / 12) * Math.PI * 2; add(C.x + Math.cos(q) * wr, C.y + Math.sin(q) * wr); }
      }
      // The duel is over: pull back to show the halo the fight built, whole (no portrait cap).
      if (game.state === 'done') {
        let hr = 0;
        for (const b of game.balls) if (b.halo) hr = Math.max(hr, b.halo.r);
        if (hr > 0) {
          for (let i = 0; i < 16; i++) { const q = (i / 16) * Math.PI * 2; add(C.x + Math.cos(q) * (hr + 1.2), C.y + Math.sin(q) * (hr + 1.2)); }
          rate = 2.4;
        }
      }
    }

    // Bounding box in screen axes.
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < pts.length; i += 2) {
      const sx = pts[i] * rx + pts[i + 1] * ry, sy = pts[i] * ux + pts[i + 1] * uy;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const halfW = (x1 - x0) / 2, halfH = (y1 - y0) / 2;
    const tanV = Math.tan((this.camera.fov * Math.PI) / 360);
    const band = 1 - this.padTop - this.padBottom;
    const dist = Math.max(halfH / (tanV * band), halfW / (tanV * this.camera.aspect * 0.96), 14);
    // Shift so the box sits in the band between the HUD pads.
    const shift = ((this.padBottom - this.padTop) / 2) * 2 * tanV * dist;
    const fx = cx * rx + (cy - shift) * ux, fy = cx * ry + (cy - shift) * uy;

    // NaN guard: a non-finite target would poison the eased state forever.
    // Keep the last good camera and say so once.
    if (!Number.isFinite(fx) || !Number.isFinite(fy) || !Number.isFinite(dist)) {
      this.warnCamera('target', { fx, fy, dist, halfW, halfH, aspect: this.camera.aspect });
      return;
    }
    rate *= this.motion.camRate;
    const k = 1 - Math.exp(-dt * (dist > this.dist ? rate * 1.8 : rate));
    this.focus.x += (fx - this.focus.x) * k;
    this.focus.y += (fy - this.focus.y) * k;
    this.dist += (dist - this.dist) * k;

    // Kick spring and shake.
    this.kickVel.x += (-this.kickOff.x * 220 - this.kickVel.x * 18) * dt;
    this.kickVel.y += (-this.kickOff.y * 220 - this.kickVel.y * 18) * dt;
    this.kickOff.x += this.kickVel.x * dt;
    this.kickOff.y += this.kickVel.y * dt;
    this.shake *= Math.exp(-dt * 8) * this.motion.shake;
    const sx = (Math.random() - 0.5) * this.shake + this.kickOff.x;
    const sy = (Math.random() - 0.5) * this.shake + this.kickOff.y;
    const px = this.focus.x + sx, py = this.focus.y + sy;
    if (![px, py, this.dist, ux, uy].every(Number.isFinite)) {
      this.warnCamera('state', { px, py, dist: this.dist, roll: this.roll });
      this.restoreCamera();
      return;
    }
    this.camera.position.set(px, py, this.dist);
    this.camera.up.set(ux, uy, 0);
    this.camera.lookAt(px, py, 0);
    this.goodCam = { fx: this.focus.x, fy: this.focus.y, dist: this.dist, roll: this.roll };
  }

  warnCamera(what, info) {
    if (this.camWarned) return;
    this.camWarned = true;
    console.warn(`[rts] camera: non-finite ${what}, keeping the last good camera`, info);
  }

  /** Back to the last finite camera state (or a safe default framing the whole moon). */
  restoreCamera() {
    const g = this.goodCam || { fx: 0, fy: 0, dist: 60, roll: Math.PI / 2 };
    this.focus.set(g.fx, g.fy, 0);
    this.dist = g.dist;
    this.roll = g.roll;
    this.kickOff.set(0, 0);
    this.kickVel.set(0, 0);
    this.shake = 0;
  }

  /**
   * #64: the first frame with a real viewport shows the finished shot: the camera where it
   * settles and the title fully in. (It used to start close on the moon's middle, dist 60,
   * the title faded out, and ease there over ~2 s: a big pale moon over the title on first load.)
   */
  settle(game) {
    this.settled = true;
    for (let i = 0; i < 80; i++) { this.syncTitle(game, 0.1); this.updateCamera(game, 0.1); }
  }

  frame(game, dt, t) {
    // Moons spin (Spinner) by rotating their groups; marks and props ride along.
    if (this.bodyGroups) game.bodies.forEach((b, i) => { this.bodyGroups[i].rotation.z = b.rot || 0; });
    dt = Number.isFinite(dt) ? Math.min(0.1, Math.max(0, dt)) : 0;   // never negative or NaN
    for (const o of this.skyExtras || []) if (o.userData.drift) o.rotation.z += o.userData.drift * dt;   // the aurora turns slowly
    if (!this.settled && this.w > 1 && this.h > 1) this.settle(game);
    this.syncTitle(game, dt);
    this.updateCamera(game, dt);
    this.placePlanet(game, dt);
    this.syncKids(game, dt, t);
    this.syncMarker(game, t);
    this.syncAimMarks(game, t);
    this.syncTags(game);
    this.syncBalls(game);
    this.syncHaloBand(game);
    this.syncEdgeMarkers(game);
    this.syncPuffs(dt);
    this.syncDecor(dt, t);
    if (this.ring) {
      const u = (this.ring.userData.t += dt);
      const grow = Math.min(1, u / 0.9);
      const n = Math.floor((this.ring.userData.n * grow) / 3) * 3;
      this.ring.children[0].geometry.setDrawRange(0, n);
      this.ring.children[1].geometry.setDrawRange(0, n);
      const pulse = 0.75 + 0.25 * Math.sin(u * 6);
      const fade = Math.min(1, Math.max(0, 4.5 - u)) * this.ringFade();
      this.ring.children[0].material.opacity = pulse * fade;
      this.ring.children[1].material.opacity = 0.35 * pulse * fade;
      if (u > 4.5) this.clearRing();
    }
    this.stars.rotation.z += dt * 0.004;
    this.renderer.render(this.scene, this.camera);
  }
}
