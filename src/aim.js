// Keyboard aiming, for players who can't (or don't want to) drag. Pure: main.js feeds it
// key state and maps the result to the world like a drag.
//
//   hold F (or J)   aim; the preview and power meter show as with a drag
//   ← / →  (A / D)  swing the aim over the kid, from screen-left flat to screen-right flat
//   ↑ / ↓  (W / S)  more / less power: a tap is a step, held it runs (#78: fine steps and
//                   slow near the orbit band)
//   Shift           fine adjustment
//   release F       throw          Esc  cancel
//
// The angle is in the kid's own screen frame: 0 = flat towards screen-right, 90 = straight
// up, 180 = flat towards screen-left. The aim is remembered between throws, so a good
// throw can be repeated, and nudged.

export const AIM_KEYS = ['f', 'j'];
const MIN_DEG = -20, MAX_DEG = 200;
const TURN = 75, TURN_FINE = 15;          // degrees per second
// Power (0..1, the drag's u). #78 (playtest 8: "a blue preview became red in 0.5 s"): a tap
// of ↑ / ↓ is one step; held past POWER_HOLD s it runs. Near the orbit band (the meter's
// band, BAND_NEAR either side) both are fine: small steps, slow running.
export const POWER = { step: 0.05, rate: 0.5, nearStep: 0.015, nearRate: 0.15, fineStep: 0.005, fineRate: 0.04 };
export const POWER_HOLD = 0.25;
export const BAND_NEAR = 0.06;

export class KeyAim {
  constructor() {
    this.active = false;
    this.deg = 0;            // first aim: flat, towards the way the kid faces (see start)
    this.power = 0.6;        // first aim: about orbit speed on every moon
    this.fresh = true;
    this.powerDir = 0;       // ↑ (1) / ↓ (-1) held, and for how long (s)
    this.powerHeld = 0;
  }

  /** Begin aiming. facingRight: which way the kid looks on screen (first aim only). */
  start(facingRight = true) {
    if (this.fresh) { this.deg = facingRight ? 0 : 180; this.fresh = false; }
    this.active = true;
  }

  cancel() { this.active = false; }

  /**
   * Step the aim. keys: { left, right, up, down, fine } booleans (screen directions).
   * Left/right swing the aim towards that side of the screen. band: the orbit band on the
   * power (0..1, the meter's band for this aim), where power goes in fine steps.
   */
  update(dt, keys, band = null) {
    if (!this.active) return;
    const turn = (keys.fine ? TURN_FINE : TURN) * dt;
    if (keys.right && !keys.left) this.deg -= turn;
    if (keys.left && !keys.right) this.deg += turn;
    this.deg = Math.max(MIN_DEG, Math.min(MAX_DEG, this.deg));
    const dir = keys.up && !keys.down ? 1 : keys.down && !keys.up ? -1 : 0;
    if (dir !== this.powerDir) { this.powerDir = dir; this.powerHeld = 0; }
    if (dir) {
      const near = band && this.power > band[0] - BAND_NEAR && this.power < band[1] + BAND_NEAR;
      const step = keys.fine ? POWER.fineStep : near ? POWER.nearStep : POWER.step;
      const rate = keys.fine ? POWER.fineRate : near ? POWER.nearRate : POWER.rate;
      if (this.powerHeld === 0) this.power += dir * step;            // the press: one step
      else if (this.powerHeld >= POWER_HOLD) this.power += dir * rate * dt;   // held: it runs
      this.powerHeld += dt || 1e-6;
      this.power = Math.max(0, Math.min(1, this.power));
    }
  }

  /** Release: returns { deg, power } to throw, and stops aiming. */
  release() {
    if (!this.active) return null;
    this.active = false;
    return { deg: this.deg, power: this.power };
  }

  /** Screen-space direction of the throw: x right, y up. */
  get screenDir() {
    const a = (this.deg * Math.PI) / 180;
    return { x: Math.cos(a), y: Math.sin(a) };
  }
}

/**
 * World direction of a keyboard aim for a kid with frame f (from Game.frame: u = up,
 * t = tangent), given which tangent direction points screen-right (+1 or -1).
 */
export function aimToWorld(deg, f, rightIsPlus) {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const rx = f.tx * rightIsPlus, ry = f.ty * rightIsPlus;
  return { x: c * rx + s * f.ux, y: c * ry + s * f.uy };
}
