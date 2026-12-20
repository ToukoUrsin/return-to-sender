// The bots: three schoolyard kids, each with a colour, a way of playing and a few lines.
// Pure data and logic (no DOM, no three.js): bots.js reads the play style, the renderer
// the colours, and Banter picks the rare speech bubble. Runs under node.

/**
 * Play style knobs (read by Bot):
 *   minDeg/maxDeg   throw angles above horizontal it considers (degrees)
 *   vMin            slowest throw, as a fraction of the local circular speed
 *   showOff         chance a throw is a long flat flight (Around the World attempt)
 *   gap             multiplier on the pause between throws
 *   aimErr          multiplier on aim noise
 *   notice          added to the chance of noticing an incoming ball
 *   noticeOwn       multiplier on noticing your own returning ball
 *   dodge           'walk' (calm), 'duck' (cool), or 'panic' (never walks; often jumps far
 *                   too early, even at a high ball)
 *   hop             nervous hops per second while a ball is close (0 = never)
 *   still           chance to stand still instead of wandering
 *   lobs            opens round 1 with the slow lobs (the breather); if not, waits
 *                   longer before the first throw instead (Dex doesn't lob)
 *   windup          seconds of visible wind-up before each throw (kid.windup 0..1)
 *   ready           seconds standing still before the wind-up (Dex's "ready" beat)
 *   preJump         chance of a hop just before the wind-up (Pip)
 *   ringOpen        a round's first this many throws are ring throws (flat, a little over
 *                   orbit speed, over every head but the thrower's: they build the halo,
 *                   and come between the aimed throws, not instead of them; a bot alone on
 *                   its moon opens with more, and a longer breather: bots.js LONE_*)
 *   dare            jumps per s up into a thick halo as a ball comes over (#68, bots.js DARE_*)
 *   ringEarly/ring chance a later throw is a ring throw, in a round's first 15 s / after.
 *                   (A stall-breaking throw in the round's breather is one too.)
 */
export const CREW = {
  mabel: {
    name: 'Mabel',
    style: { parka: 0x3fbf7f, accent: 0xffe08a, pants: 0x3a4a5b, boots: 0x5a3a2a },
    trail: 0x7fe0a8,
    glyph: 'lob',     // name tag icon: lob arc / flat arrow / jump marks (render.js syncTags)
    play: { minDeg: 48, maxDeg: 80, vMin: 0.35, showOff: 0.04, gap: 1.4, aimErr: 1.0, notice: 0.12, noticeOwn: 1.0, dodge: 'walk', hop: 0, still: 0.6, lobs: true, windup: 1.1, ready: 0, preJump: 0, ringOpen: 1, ringEarly: 0.1, ring: 0.05, dare: 0.25 },
    lines: {
      ownReturn: ['Oh, come ON.', 'That was a lob!', 'Who threw that?'],
      gotHit: ['Lucky.', 'Hey!', 'Rude.'],
      hitYou: ['Special delivery!', 'Look up!', 'Rainbow!'],
      atw: ['From BEHIND?'],
    },
  },
  dex: {
    name: 'Dex',
    style: { parka: 0x8a5cf6, accent: 0xffd23f, pants: 0x2f3047, boots: 0x3a2f2f },
    trail: 0xb79cff,
    glyph: 'flat',
    play: { minDeg: -4, maxDeg: 18, vMin: 0.9, showOff: 0.5, gap: 0.8, aimErr: 2.0, notice: 0.1, noticeOwn: 1.1, dodge: 'duck', hop: 0, still: 0.3, lobs: false, windup: 0.25, ready: 0.6, preJump: 0, ringOpen: 3, ringEarly: 0.6, ring: 0.4, dare: 0.45 },
    lines: {
      ownReturn: ["That one doesn't count.", 'Wait, that\'s MINE.', 'Physics is rigged.'],
      gotHit: ['Rematch.', 'Hey!', 'Didn\'t hurt.'],
      hitYou: ['Too slow!', 'Fastball!', 'Around and in!'],
      atw: ['How?!'],
    },
  },
  pip: {
    name: 'Pip',
    style: { parka: 0xf2b630, accent: 0x2a9df4, pants: 0x3b3355, boots: 0x4a3a35 },
    trail: 0xffd27a,
    glyph: 'jump',
    play: { minDeg: -4, maxDeg: 76, vMin: 0.45, showOff: 0.15, gap: 1.6, aimErr: 2.6, notice: 0.7, noticeOwn: 0.5, dodge: 'panic', hop: 0.9, still: 0.2, lobs: true, windup: 0.6, ready: 0, preJump: 0.85, ringOpen: 2, ringEarly: 0.3, ring: 0.1, dare: 0.05 },
    lines: {
      ownReturn: ['WHY IS IT BACK', 'Wait, that\'s MINE!', 'Not again!'],
      gotHit: ['AAAH!', 'Ow ow ow!', 'Hey!'],
      hitYou: ['Sorry! Sorry!', 'Did I do that?', 'I didn\'t look!'],
      atw: ['It went ALL the way?!'],
      panic: ['Incoming!!', 'Eek!'],
    },
  },
};

/** Default play style (a bot with no persona, e.g. the player driven by a bot in checks). */
export const PLAIN = {
  minDeg: -4, maxDeg: 76, vMin: 0.45, showOff: 0.3, gap: 1, aimErr: 1, notice: 0, noticeOwn: 1, dodge: 'auto', hop: 0, still: 0.45, lobs: true, windup: 0.5, ready: 0, preJump: 0, ringOpen: 0, ringEarly: 0, ring: 0,
};

export const playOf = (kid) => CREW[kid?.persona]?.play ?? PLAIN;

/**
 * Chooses the rare speech bubble. Feed it game events; it returns at most one
 * { kid, text } at a time, with a global cooldown so bubbles stay rare.
 *   ownReturn  a bot hit by its own ball: always speaks (it's the joke)
 *   gotHit     the player hit a bot: sometimes (Around the World: always, its own line)
 *   hitYou     a bot hit the player: sometimes
 *   panic      Pip sees a ball coming: rarely
 */
export class Banter {
  constructor(rng = Math.random) {
    this.rng = rng;
    this.cool = 0;        // seconds until another bubble may appear
    this.last = new Map(); // persona -> last line, so nobody repeats themselves at once
  }

  update(dt) { this.cool = Math.max(0, this.cool - dt); }

  pick(persona, kind) {
    const lines = CREW[persona]?.lines?.[kind];
    if (!lines?.length) return null;
    let text = lines[Math.floor(this.rng() * lines.length)];
    if (lines.length > 1 && text === this.last.get(persona)) text = lines[(lines.indexOf(text) + 1) % lines.length];
    this.last.set(persona, text);
    return text;
  }

  /** A game event in; a bubble { kid, text } or null out. */
  onEvent(e) {
    let kid = null, kind = null, chance = 0;
    if (e.type === 'hit') {
      const thrower = e.ball?.owner;
      if (e.self && !e.kid.isPlayer) { kid = e.kid; kind = 'ownReturn'; chance = 1; }
      else if (!e.kid.isPlayer && thrower?.isPlayer) {
        kid = e.kid;
        if (e.trick === 'AROUND THE WORLD') { kind = 'atw'; chance = 0.9; } else { kind = 'gotHit'; chance = 0.4; }
      } else if (e.kid.isPlayer && thrower && !thrower.isPlayer) { kid = thrower; kind = 'hitYou'; chance = 0.45; }
    } else if (e.type === 'panic') { kid = e.kid; kind = 'panic'; chance = 0.3; }
    if (!kid?.persona || (this.cool > 0 && kind !== 'ownReturn')) return null;
    if (this.rng() >= chance) return null;
    const text = this.pick(kid.persona, kind);
    if (!text) return null;
    this.cool = 7;
    return { kid, text };
  }
}

/** A moon's bots for the cards: [{ name, color }] in spawn order. */
export const crewOfLevel = (L) => (L?.crew || []).map((id) => ({ name: CREW[id].name, color: CREW[id].style.parka }));
