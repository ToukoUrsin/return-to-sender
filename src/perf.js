// Frame-time meter. Pure (no DOM): main.js feeds it one sample per frame; with ?perf it
// logs a line every 5 s, and it tells main when frames have been running long so the
// renderer can step its quality down once.

export const PERF_WINDOW = 5;          // seconds per report
const SLOW_MS = 20;                    // average frame interval above this = struggling (< 50 fps)

export class PerfMeter {
  constructor() {
    this.reset();
    this.windows = 0;
    this.slowWindows = 0;
  }

  reset() {
    this.n = 0; this.sumDt = 0; this.sumJs = 0; this.sumCalls = 0; this.maxCalls = 0; this.sumTris = 0;
    this.long = 0;                                   // frames over 33 ms (visible hitches)
    this.dts = [];
    this.t = 0;
  }

  /**
   * One frame: dtMs = time since the previous frame, jsMs = time spent in our frame
   * code, calls/tris = what the renderer drew. Returns a report every PERF_WINDOW seconds.
   */
  sample(dtMs, jsMs, calls, tris) {
    if (!(dtMs > 0) || dtMs > 1000) return null;     // tab was hidden: not a frame time
    this.n++; this.sumDt += dtMs; this.sumJs += jsMs; this.sumCalls += calls; this.sumTris += tris;
    if (calls > this.maxCalls) this.maxCalls = calls;
    if (dtMs > 33.4) this.long++;
    this.dts.push(dtMs);
    this.t += dtMs / 1000;
    if (this.t < PERF_WINDOW) return null;
    const sorted = this.dts.sort((a, b) => a - b);
    const avg = this.sumDt / this.n;
    const r = {
      frameMs: avg,
      fps: 1000 / avg,
      p95Ms: sorted[Math.floor(sorted.length * 0.95)],
      jsMs: this.sumJs / this.n,
      calls: this.sumCalls / this.n,
      maxCalls: this.maxCalls,
      tris: this.sumTris / this.n,
      long: this.long,
      frames: this.n,
    };
    this.windows++;
    r.slow = avg > SLOW_MS;
    this.slowWindows = r.slow ? this.slowWindows + 1 : 0;
    this.reset();
    return r;
  }

  /** True once frames have run long for a whole window (and not in the first one). */
  get struggling() { return this.windows > 1 && this.slowWindows >= 1; }
}

/** The ?perf console line. */
export function perfLine(r, extra = {}) {
  const parts = [
    `frame ${r.frameMs.toFixed(1)} ms (${r.fps.toFixed(0)} fps)`,
    `p95 ${r.p95Ms.toFixed(1)} ms`,
    `js ${r.jsMs.toFixed(2)} ms`,
    `draw calls ${r.calls.toFixed(0)} (max ${r.maxCalls})`,
    `tris ${(r.tris / 1000).toFixed(0)}k`,
    `hitches ${r.long}`,
  ];
  for (const [k, v] of Object.entries(extra)) parts.push(`${k} ${v}`);
  return `[rts] perf: ${parts.join(' · ')}`;
}
