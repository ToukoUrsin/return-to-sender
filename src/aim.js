// Keyboard aiming, for players who can't (or don't want to) drag. Pure: main.js feeds it
// key state and maps the result to the world like a drag.
//
//   hold F (or J)   aim; the preview and power meter show as with a drag
//   ← / →  (A / D)  swing the aim over the kid, from screen-left flat to screen-right flat
//   ↑ / ↓  (W / S)  more / less power
//   Shift           fine adjustment
//   release F       throw          Esc  cancel
//
// The angle is in the kid's own screen frame: 0 = flat towards screen-right, 90 = straight
// up, 180 = flat towards screen-left. The aim is remembered between throws, so a good
// throw can be repeated, and nudged.

export const AIM_KEYS = ['f', 'j'];
const MIN_DEG = -20, MAX_DEG = 200;
const TURN = 75, TURN_FINE = 15;          // degrees per second
const POWER = 0.55, POWER_FINE = 0.12;    // power (0..1) per second

export class KeyAim {
  constructor() {
    this.active = false;
    this.deg = 0;            // first aim: flat, towards the way the kid faces (see start)
    this.power = 0.6;        // first aim: about orbit speed on every moon
    this.fresh = true;
  }

  /** Begin aiming. facingRight: which way the kid looks on screen (first aim only). */
  start(facingRight = true) {
    if (this.fresh) { this.deg = facingRight ? 0 : 180; this.fresh = false; }
    this.active = true;
  }

  cancel() { this.active = false; }

  /**
   * Step the aim. keys: { left, right, up, down, fine } booleans (screen directions).
   * Left/right swing the aim towards that side of the screen.
   */
  update(dt, keys) {
    if (!this.active) return;
    const turn = (keys.fine ? TURN_FINE : TURN) * dt;
    if (keys.right && !keys.left) this.deg -= turn;
    if (keys.left && !keys.right) this.deg += turn;
    this.deg = Math.max(MIN_DEG, Math.min(MAX_DEG, this.deg));
    const p = (keys.fine ? POWER_FINE : POWER) * dt;
    if (keys.up && !keys.down) this.power += p;
    if (keys.down && !keys.up) this.power -= p;
    this.power = Math.max(0, Math.min(1, this.power));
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
