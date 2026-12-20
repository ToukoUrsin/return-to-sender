// Duel a friend (#80): two players on one keyboard, best of 3, no bots. Pure (no DOM, no
// three.js): main.js feeds each Pad the keyboard; tools/versus-check.mjs feeds it scripted keys.
//
//   P1  A / D walk · W jump · S duck · hold Space to aim (A/D angle, W/S power), let go throws
//       (a mouse drag throws for P1 too)
//   P2  ← / → walk · ↑ jump · ↓ duck · hold Enter to aim (←/→ angle, ↑/↓ power), let go throws
//
// In the game P1 is game.player and P2 takes the one bot's place (game.bots[0]), so the score,
// the rounds and the results card's points work as in a duel against a bot: score.player is
// P1's, score.bot P2's. Both kids are `human`: the player's reload and two-in-the-air cap.
import { KeyAim, aimToWorld } from './aim.js';
import { throwFor, whyNot } from './throwcurve.js';

const UP = Math.PI / 2;

export const VS_PLAYERS = [
  {
    name: 'P1', parka: 0xe5383b, trail: 0xff7a6b,
    keys: { left: 'a', right: 'd', jump: 'w', duck: 's', aim: ' ', up: 'w', down: 's' },
  },
  {
    name: 'P2', parka: 0x2a9df4, trail: 0x5cc2ff,
    keys: { left: 'arrowleft', right: 'arrowright', jump: 'arrowup', duck: 'arrowdown', aim: 'enter', up: 'arrowup', down: 'arrowdown' },
  },
];

/** Every key either player uses (main.js keeps the page from scrolling or clicking on them). */
export const VS_KEYS = [...new Set(VS_PLAYERS.flatMap((p) => Object.values(p.keys)))];

const KEY_WORDS = { ' ': 'Space', enter: 'Enter', arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓' };
/** A key as the controls card names it: "W", "Space", "←". */
export const keyWord = (k) => KEY_WORDS[k] || k.toUpperCase();

/**
 * The controls card's rows for player i (#80): [what, keys] in words, built from the bindings
 * themselves so the card can't name a key the game doesn't read (versus-check, ui-check).
 */
export function controlRows(i) {
  const k = VS_PLAYERS[i].keys, w = keyWord;
  const rows = [
    ['Walk', `${w(k.left)} ${w(k.right)}`],
    ['Jump', w(k.jump)],
    ['Duck', w(k.duck)],
    ['Aim', `hold ${w(k.aim)}: ${w(k.left)} ${w(k.right)} angle, ${w(k.up)} ${w(k.down)} power`],
    ['Throw', `let go of ${w(k.aim)}`],
  ];
  if (i === 0) rows.push(['or', 'drag back with the mouse']);
  return rows;
}

/**
 * The two kids' spawns on moon L: P1 on the player's spot, P2 on the first bot's. Pebble is a
 * follow-camera moon with the bot on the far side, upside down under a fixed camera: there the
 * two stand either side of the top, facing each other, both the right way up.
 */
export function versusSpawns(L) {
  const p = L.spawns.find((s) => s.role === 'player'), b = L.spawns.find((s) => s.role === 'bot');
  const tag = (i) => ({ name: VS_PLAYERS[i].name, trail: VS_PLAYERS[i].trail, glyph: null });
  if (L.id === 'pebble') {
    return [
      { role: 'player', body: 0, a: UP + 1.1, face: -1, name: 'P1', tag: tag(0) },
      { role: 'p2', body: 0, a: UP - 1.1, face: 1, name: 'P2', tag: tag(1) },
    ];
  }
  // Facing each other where that is a side (the first aim then goes the other's way round).
  const s = typeof p.a === 'number' && typeof b.a === 'number' && p.body === b.body ? Math.sin(b.a - p.a) : 0;
  const face = Math.abs(s) > 0.1 ? Math.sign(s) : null;
  return [
    { ...p, name: 'P1', tag: tag(0), ...(face && { face }) },
    { ...b, role: 'p2', name: 'P2', tag: tag(1), ...(face && { face: -face }) },
  ];
}

/** A duel's result for its card: winner 0 (P1), 1 (P2) or null (a draw on time-outs). */
export function versusResult(index, L, e) {
  const { player, bot } = e.score;
  return {
    index, name: L.name, score: e.score, stats: e.stats, multiBody: L.bodies.length > 1,
    winner: player > bot ? 0 : bot > player ? 1 : null,
  };
}

/**
 * How each player's rounds were won, in rows like the solo card's (ui.js scoreRows): the
 * game counts them from P1's side (points: P1's rounds, lost: P2's).
 */
export function versusRows(score, s) {
  const side = (me, them, total, p = {}) => ({
    head: `${me} scored ${total}`,
    rows: [['hits', `Hit ${them}`], ['own', `${them}’s own snowball`], ['halo', `The halo fell on ${them}`]]
      .filter(([k]) => p[k] > 0).map(([k, label]) => [label, p[k], `point-row${k === 'halo' ? ' t-halo' : ''}`]),
  });
  return [side('P1', 'P2', score.player, s.points), side('P2', 'P1', score.bot, s.lost)];
}

/**
 * One player's keyboard. step() reads the keys for a frame and drives the kid: walk, jump and
 * duck, or (aim key held) the aim, which throws when the aim key is let go. A throw let go in
 * the round banner is held and thrown at GO.
 */
export class Pad {
  constructor(i) {
    this.i = i;
    this.keys = VS_PLAYERS[i].keys;
    this.aim = new KeyAim();
    this.pending = null;      // a throw let go in the banner
  }

  reset() { this.aim.cancel(); this.pending = null; }

  /** The keyboard aim `a` ({ deg, power }) as a throw, the same shape as a drag's. */
  toThrow(game, kid, a, rightIsPlus) {
    const w = aimToWorld(a.deg, game.frame(kid), rightIsPlus);
    return throwFor(game, kid, w.x, w.y, a.power);
  }

  /**
   * keys: { held(k), pressed(k) } (pressed: went down since the last frame). rightIsPlus: +1
   * if the kid's increasing-angle tangent points screen-right, else -1. Returns { aim, threw,
   * no }: the throw being aimed (for the preview) or null, the ball thrown this frame or null,
   * and why a let-go didn't throw (or null).
   */
  step(game, kid, keys, dt, rightIsPlus) {
    const K = this.keys, A = this.aim, out = { aim: null, threw: null, no: null };
    const st = game.state, banner = st === 'roundStart';
    const canAim = !kid.ko && !kid.locked && (st === 'play' || banner) && (banner || game.canThrow(kid));
    const aimHeld = keys.held(K.aim);
    if (aimHeld && !A.active && canAim) A.start(kid.facing * rightIsPlus > 0);
    if (A.active) {
      if (!canAim) A.cancel();
      else if (!aimHeld) {
        const t = this.toThrow(game, kid, A.release(), rightIsPlus);
        if (banner) this.pending = t;
        else {
          out.threw = game.throwBall(kid, t.dx, t.dy, t.speed);
          if (!out.threw) out.no = whyNot(game, kid)?.text || 'Can’t throw now';
        }
      } else {
        A.update(dt, { left: keys.held(K.left), right: keys.held(K.right), up: keys.held(K.up), down: keys.held(K.down), fine: false });
        out.aim = this.toThrow(game, kid, A, rightIsPlus);
      }
    }
    if (this.pending) {
      if (st === 'play') {
        const t = this.pending;
        this.pending = null;
        out.threw = game.throwBall(kid, t.dx, t.dy, t.speed);
      } else if (st !== 'roundStart') this.pending = null;
    }
    const aiming = A.active;
    kid.ctrl.move = aiming ? 0 : ((keys.held(K.right) ? 1 : 0) - (keys.held(K.left) ? 1 : 0)) * rightIsPlus;
    kid.ctrl.duck = !aiming && keys.held(K.duck);
    if (!aiming && !kid.locked && keys.pressed(K.jump)) kid.ctrl.jump = true;
    if (aiming) {
      // Turn to face the throw.
      const f = game.frame(kid), side = out.aim.dx * f.tx + out.aim.dy * f.ty;
      if (Math.abs(side) > 0.2) kid.facing = side > 0 ? 1 : -1;
    }
    return out;
  }
}
