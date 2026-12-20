// Reduced motion: follows the system's prefers-reduced-motion until the player picks
// with the toggle next to mute; the pick is remembered. Pure apart from the two
// injected lookups, so node can check it.

export const MOTION_KEY = 'rts-motion';     // 'reduced' | 'full' (absent = follow the system)

export class MotionSetting {
  /**
   * storage: localStorage-like (or null); prefersReduced: () => boolean, the system's
   * prefers-reduced-motion.
   */
  constructor(storage, prefersReduced = () => false) {
    this.storage = storage;
    this.prefersReduced = prefersReduced;
  }

  get choice() {
    try { return this.storage?.getItem(MOTION_KEY) || null; } catch { return null; }
  }

  /** True when motion should be reduced: the player's pick, else the system's. */
  get reduced() {
    const c = this.choice;
    if (c === 'reduced') return true;
    if (c === 'full') return false;
    return !!this.prefersReduced();
  }

  /** Flip and remember. Returns the new state. */
  toggle() {
    const next = !this.reduced;
    try { this.storage?.setItem(MOTION_KEY, next ? 'reduced' : 'full'); } catch { /* no storage: this session only */ }
    this.override = next;
    return next;
  }
}

/**
 * What reduced motion changes (read by the renderer). Gameplay and timings never change:
 * hit-stop, slow motion and round clocks stay as they are.
 */
export const MOTION = {
  full: { kick: 1, shake: 1, flashPeak: 1.4, flashTime: 0.14, camRate: 1, rollRate: 3.5, bob: 1 },
  reduced: { kick: 0, shake: 0, flashPeak: 0.45, flashTime: 0.45, camRate: 0.45, rollRate: 1.4, bob: 0 },
};

/**
 * #64: the hit flash, at f (1 on the hit, fading to 0) under motion setting `motion`: a warm
 * tint on the clothes (emissive FLASH_TINT times `tint`, kept under half: they keep their
 * colour) and the outline lit (rim strength + `rim`, the head too). The skin is never tinted
 * (models.js buildKid), so the face reads. It was white emissive at flashPeak on everything:
 * a featureless white blob.
 */
export const FLASH_TINT = 0xff5a36;
export function flashLook(f, motion) {
  const p = Math.max(0, f) * motion.flashPeak;
  return { tint: 0.35 * p, rim: 1.2 * p };
}
