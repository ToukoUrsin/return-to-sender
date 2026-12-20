// Keyboard, mouse and touch. Produces screen-space intent; main.js maps it to the world.
//
// Throwing is a slingshot: press anywhere on the play field, drag back, release.
// The drag can start anywhere (not only on the kid): on a phone the kid is a few
// millimetres tall and a thumb would cover it.

export const DEAD_ZONE = 10; // px: shorter drags are taps (they say "drag back" in play)

export class Input {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.keys = new Set();
    this.touchMove = 0;
    this.touchDuck = false;
    this.jumpQueued = false;
    this.drag = null;         // { id, x0, y0, x, y }
    this.onRelease = null;    // (dx, dy, len) in CSS pixels, drag vector (end - start)
    this.onTap = null;        // (len) a short press without a drag (starts the game on the title)
    this.onPress = null;      // () a press on the play field starts (skips a name card, #58)
    this.enterQueued = false;
    this.escQueued = false;
    this.aiming = false;      // set by main while keyboard-aiming: arrows aim, they don't jump
    this.versus = false;      // #80: set by main in a duel (Enter is P2's aim key there)
    this.pressed = new Set(); // #80: keys that went down since main last cleared it (versus.js Pad)
    this.onFirstGesture = null;

    const first = () => {
      if (this.onFirstGesture) { const f = this.onFirstGesture; this.onFirstGesture = null; f(); }
    };

    window.addEventListener('keydown', (e) => {
      first();
      const k = e.key.toLowerCase();
      // #90: on the duel's controls card Space and Enter press its button, once (held, nothing more).
      if ((k === ' ' || k === 'enter') && !this.versus && ui?.cardKind === 'controls') {
        e.preventDefault();
        if (!e.repeat) ui.pressCard();
        return;
      }
      if (e.repeat) return;
      this.keys.add(k);
      this.pressed.add(k);
      this.anyKeyQueued = true;     // any key skips a name card (main.js)
      // #80: in a duel Enter and Space are aim keys: never a click on a focused button.
      if (this.versus && (k === 'enter' || k === ' ')) e.preventDefault();
      // Jump keys; while keyboard-aiming, ↑ and W set the power instead.
      if (k === 'w' || k === ' ' || k === 'arrowup') { if (!this.aiming) this.jumpQueued = true; e.preventDefault(); }
      if (k === 'enter') this.enterQueued = true;
      if (k === 'escape') this.escQueued = true;
      if (k === 'p') this.pauseQueued = true;
      if (k === 'arrowdown' || k === 'arrowleft' || k === 'arrowright') e.preventDefault();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => { this.keys.clear(); this.drag = null; this.touchMove = 0; this.touchDuck = false; });

    canvas.addEventListener('pointerdown', (e) => {
      first();
      if (this.drag) return;
      canvas.setPointerCapture(e.pointerId);
      this.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
      e.preventDefault();
      this.onPress?.();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      this.drag.x = e.clientX;
      this.drag.y = e.clientY;
    });
    const end = (e, cancel) => {
      if (!this.drag || e.pointerId !== this.drag.id) return;
      const d = this.drag;
      this.drag = null;
      // The release point itself: a quick flick can end before any pointermove arrives.
      if (!cancel && Number.isFinite(e.clientX)) { d.x = e.clientX; d.y = e.clientY; }
      const dx = d.x - d.x0, dy = d.y - d.y0, len = Math.hypot(dx, dy);
      if (!cancel && len >= DEAD_ZONE && this.onRelease) this.onRelease(dx, dy, len);
      else if (!cancel && len < DEAD_ZONE && this.onTap) this.onTap(len);
    };
    canvas.addEventListener('pointerup', (e) => end(e, false));
    canvas.addEventListener('pointercancel', (e) => end(e, true));
    // A lost capture without a pointerup would leave a stale drag that blocks every later one.
    canvas.addEventListener('lostpointercapture', (e) => end(e, true));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // On-screen buttons (touch). Each tracks its own pointers so they work with multi-touch.
    const hold = (el, down, up) => {
      if (!el) return;
      const ids = new Set();
      el.addEventListener('pointerdown', (e) => { first(); ids.add(e.pointerId); el.setPointerCapture(e.pointerId); el.classList.add('on'); down(); e.preventDefault(); });
      const release = (e) => { if (!ids.delete(e.pointerId)) return; if (!ids.size) { el.classList.remove('on'); up(); } };
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('contextmenu', (e) => e.preventDefault());
    };
    hold(ui.btnLeft, () => (this.touchMove = -1), () => { if (this.touchMove === -1) this.touchMove = 0; });
    hold(ui.btnRight, () => (this.touchMove = 1), () => { if (this.touchMove === 1) this.touchMove = 0; });
    hold(ui.btnJump, () => (this.jumpQueued = true), () => {});
    // #68: duck while held (phones had no duck, the counter to a ball at head height).
    hold(ui.btnDuck, () => (this.touchDuck = true), () => (this.touchDuck = false));
  }

  /** -1 = screen left, +1 = screen right. */
  get move() {
    if (this.aiming) return this.touchMove;
    const l = this.keys.has('a') || this.keys.has('arrowleft');
    const r = this.keys.has('d') || this.keys.has('arrowright');
    return (r ? 1 : 0) - (l ? 1 : 0) || this.touchMove;
  }

  get duck() { return !this.aiming && (this.keys.has('s') || this.keys.has('arrowdown') || this.touchDuck); }

  takeJump() { const j = this.jumpQueued; this.jumpQueued = false; return j; }

  takeEnter() { const j = this.enterQueued; this.enterQueued = false; return j; }

  takeEscape() { const j = this.escQueued; this.escQueued = false; return j; }

  takePause() { const j = !!this.pauseQueued; this.pauseQueued = false; return j; }

  /** Drop everything queued (while paused, keys pressed don't fire on the way back). */
  flush() { this.jumpQueued = this.enterQueued = this.escQueued = this.pauseQueued = this.anyKeyQueued = false; this.pressed.clear(); }

  takeAnyKey() { const j = !!this.anyKeyQueued; this.anyKeyQueued = false; return j; }

  /** Any of these keys held? */
  held(...keys) { return keys.some((k) => this.keys.has(k)); }

  /** Current drag as { dx, dy, len } (end - start), or null. */
  get dragVector() {
    if (!this.drag) return null;
    const dx = this.drag.x - this.drag.x0, dy = this.drag.y - this.drag.y0;
    const len = Math.hypot(dx, dy);
    return len >= DEAD_ZONE ? { dx, dy, len, x0: this.drag.x0, y0: this.drag.y0 } : null;
  }
}
