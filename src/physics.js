// Pure 2D orbital physics. No DOM, no three.js: runs in the browser and under node.
//
// Units are arbitrary "metres" and seconds. Gameplay lives in the plane z = 0.
// A body is { x, y, gm, r }: a point mass with a solid surface of radius r.

export const DT = 1 / 240;          // fixed physics step (s)
export const BALL_R = 0.3;          // snowball radius
export const ESCAPE_R = 60;         // past this distance from the primary a ball is gone

/** GM that gives a circular orbit of period `lap` seconds at radius `r`. */
export function gmForLap(r, lap) {
  return (4 * Math.PI * Math.PI * r * r * r) / (lap * lap);
}

/** Writes the gravitational acceleration at (x, y) into out.ax / out.ay. */
export function gravity(bodies, x, y, out) {
  let ax = 0, ay = 0;
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const dx = x - b.x, dy = y - b.y;
    const r2 = dx * dx + dy * dy;
    const k = -b.gm / (r2 * Math.sqrt(r2));
    ax += k * dx;
    ay += k * dy;
  }
  out.ax = ax;
  out.ay = ay;
  return out;
}

/** A point particle with cached acceleration, ready for verlet(). */
export function makeParticle(x, y, vx, vy, bodies) {
  const p = { x, y, vx, vy, ax: 0, ay: 0 };
  gravity(bodies, x, y, p);
  return p;
}

/**
 * One velocity-Verlet step (kick-drift-kick). Symplectic, so orbits stay closed
 * for hundreds of laps instead of spiralling in or out.
 * Requires p.ax / p.ay to be the acceleration at the current position.
 */
export function verlet(p, bodies, dt) {
  const h = dt * 0.5;
  p.vx += p.ax * h;
  p.vy += p.ay * h;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  gravity(bodies, p.x, p.y, p);
  p.vx += p.ax * h;
  p.vy += p.ay * h;
}

/**
 * Surface radius of a body in world direction `angle`. A body may carry a mountain:
 * peak = { angle, h, w } (angle in the body's own frame, height, half-width in radians),
 * and a rotation `rot` (spinning moons). The profile is a smooth bell, cos^2, with a
 * rounded summit you can stand on.
 */
export function surfaceR(b, angle) {
  if (!b.peak) return b.r;
  const u = Math.abs(angleDelta(b.peak.angle + (b.rot || 0), angle)) / b.peak.w;
  if (u >= 1) return b.r;
  const c = Math.cos((Math.PI / 2) * u);
  return b.r + b.peak.h * c * c;
}

/** Returns the body whose surface a sphere of radius `rad` at (x, y) touches, or null. */
export function touchingBody(bodies, x, y, rad) {
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    const dx = x - b.x, dy = y - b.y;
    const d2 = dx * dx + dy * dy;
    const rr = b.r + rad;
    if (d2 < rr * rr) return b;
    if (b.peak) {
      const rp = b.r + b.peak.h + rad;
      if (d2 < rp * rp) {
        const rs = surfaceR(b, Math.atan2(dy, dx)) + rad;
        if (d2 < rs * rs) return b;
      }
    }
  }
  return null;
}

/** True if a single body with a plain round surface: the analytic Kepler answers apply. */
export function isKeplerian(bodies) {
  return bodies.length === 1 && !bodies[0].peak;
}

/** Signed angle change a -> b, wrapped to (-PI, PI]. */
export function angleDelta(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Analytic outcome for a single body (two-body Kepler problem), relative to the body.
 * 'escape' if unbound or the apoapsis is beyond escapeR,
 * 'land'   if the periapsis is below the surface,
 * 'orbit'  otherwise. Every bound, non-landing throw comes back through its
 * release point once per lap: that is the whole game.
 */
export function classifyKepler(x, y, vx, vy, body, ballR = BALL_R, escapeR = ESCAPE_R) {
  const rx = x - body.x, ry = y - body.y;
  const r = Math.hypot(rx, ry);
  const v2 = vx * vx + vy * vy;
  const E = v2 / 2 - body.gm / r;
  if (E >= 0) return 'escape';
  const a = -body.gm / (2 * E);
  const h = rx * vy - ry * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * E * h * h) / (body.gm * body.gm)));
  const rp = a * (1 - e), ra = a * (1 + e);
  if (ra > escapeR) return 'escape';
  if (rp < body.r + ballR) return 'land';
  return 'orbit';
}

/** Periapsis and apoapsis radii around one body ({ rp, ra }; ra = Infinity if unbound). */
export function keplerApsides(x, y, vx, vy, body) {
  const rx = x - body.x, ry = y - body.y;
  const r = Math.hypot(rx, ry);
  const E = (vx * vx + vy * vy) / 2 - body.gm / r;
  const h = rx * vy - ry * vx;
  const e = Math.sqrt(Math.max(0, 1 + (2 * E * h * h) / (body.gm * body.gm)));
  if (E >= 0) return { rp: (h * h) / (body.gm * (1 + e)), ra: Infinity };
  const a = -body.gm / (2 * E);
  return { rp: a * (1 - e), ra: a * (1 + e) };
}

/** Orbital period of a bound state around one body (Kepler's third law), or Infinity. */
export function keplerPeriod(x, y, vx, vy, body) {
  const r = Math.hypot(x - body.x, y - body.y);
  const E = (vx * vx + vy * vy) / 2 - body.gm / r;
  if (E >= 0) return Infinity;
  const a = -body.gm / (2 * E);
  return 2 * Math.PI * Math.sqrt((a * a * a) / body.gm);
}

/**
 * Speed range [lo, hi] for which a throw from (x, y) in unit direction (dx, dy)
 * stays in orbit around a single body, or null if no speed does (e.g. too steep).
 */
export function orbitBand(x, y, dx, dy, body, vmax, ballR = BALL_R, escapeR = ESCAPE_R) {
  let lo = -1, hi = -1;
  const steps = 400;
  for (let i = 1; i <= steps; i++) {
    const v = (vmax * i) / steps;
    if (classifyKepler(x, y, dx * v, dy * v, body, ballR, escapeR) === 'orbit') {
      if (lo < 0) lo = v;
      hi = v;
    } else if (lo >= 0) break;
  }
  return lo < 0 ? null : [lo, hi];
}

/**
 * Integrates a throw with the same integrator the game uses.
 * Stops on landing, escape, one full lap around bodies[0], or maxT.
 * Returns { outcome, t, laps, points: [x0, y0, x1, y1, ...] } with a point every `every` steps.
 * `stopT` (optional) truncates the returned points (the outcome is still computed in full
 * when `fullOutcome` is true, which needs the whole run).
 */
export function simulate(x, y, vx, vy, bodies, opts = {}) {
  const dt = opts.dt ?? DT;
  const maxT = opts.maxT ?? 8;
  const ballR = opts.ballR ?? BALL_R;
  const escapeR = opts.escapeR ?? ESCAPE_R;
  const every = opts.every ?? 4;
  const pointsT = opts.pointsT ?? Infinity;
  const primary = bodies[0];
  const center = opts.center ?? primary;      // laps are counted around this point
  const p = makeParticle(x, y, vx, vy, bodies);
  const points = [x, y];
  let maxR = Math.hypot(x - center.x, y - center.y);
  let prevAng = Math.atan2(y - center.y, x - center.x);
  let swept = 0;
  let t = 0;
  let outcome = 'orbit';
  let lapT = -1;
  const n = Math.ceil(maxT / dt);
  for (let i = 1; i <= n; i++) {
    verlet(p, bodies, dt);
    t += dt;
    const ang = Math.atan2(p.y - center.y, p.x - center.x);
    swept += angleDelta(prevAng, ang);
    prevAng = ang;
    const cx = p.x - center.x, cy = p.y - center.y;
    const r = Math.sqrt(cx * cx + cy * cy);   // not Math.hypot: this loop runs every frame while aiming
    if (r > maxR) maxR = r;
    if (t <= pointsT && i % every === 0) points.push(p.x, p.y);
    if (touchingBody(bodies, p.x, p.y, ballR)) { outcome = 'land'; points.push(p.x, p.y); break; }
    if (r > escapeR) { outcome = 'escape'; break; }
    if (Math.abs(swept) >= 2 * Math.PI) { outcome = 'orbit'; lapT = t; points.push(p.x, p.y); break; }
  }
  // With a single round body the analytic answer is exact; trust it over a truncated run.
  if (isKeplerian(bodies)) outcome = classifyKepler(x, y, vx, vy, primary, ballR, escapeR);
  return { outcome, t, lapT, maxR, laps: Math.abs(swept) / (2 * Math.PI), points };
}

/** Specific orbital energy (for drift checks). */
export function energy(p, bodies) {
  let pot = 0;
  for (const b of bodies) pot -= b.gm / Math.hypot(p.x - b.x, p.y - b.y);
  return (p.vx * p.vx + p.vy * p.vy) / 2 + pot;
}
