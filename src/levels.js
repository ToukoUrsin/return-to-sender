// Moon definitions. Pure data + derived constants; runs under node.
import { gmForLap } from './physics.js';

export const HAND = 2.1;    // release height above the surface (= kid head centre; cartoon-sized kids)

function moon(def) {
  const gm = gmForLap(def.R + HAND, def.lap);
  const rh = def.R + HAND;
  const vCirc = Math.sqrt(gm / rh);
  const vEsc = Math.sqrt(2) * vCirc;
  return {
    ...def,
    gm,
    g: gm / (def.R * def.R),       // surface gravity
    vCirc,
    vEsc,
    vMin: 0.25 * vCirc,             // weakest throw
    vMax: 1.6 * vCirc,              // strongest throw, ~13% past escape
    bodies: [{ x: 0, y: 0, gm, r: def.R }],
  };
}

export const LEVELS = [
  moon({ id: 'pebble', name: 'Pebble', R: 10, lap: 4.0, spin: 0, color: 0xdfeaf5 }),
  // Planned (see DESIGN.md): Big & Slow, Spinning, Double Moon, Newton's Mountain.
];
