# Return to Sender

A snowball fight on an ice moon so small that every throw goes into orbit.
Miss, and your own snowball comes all the way round and hits you in the back
of the head. Made for Winter GenJam 2026 (theme: "snowball").

## Play

It's a static site with no build step. Serve the folder with any static server:

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` from `file://` won't work: browsers block ES modules there.)

Controls: drag anywhere and release to throw (slingshot). A/D or arrows to
walk, W/Space/↑ to jump, S/↓ to duck. Keyboard only: hold F (or J) to aim,
←/→ swing the aim, ↑/↓ set the power (Shift for fine), let go to throw, Esc
cancels. On touch screens: drag to throw, on-screen
buttons to walk and jump. The wave button next to mute turns on reduced motion
(it follows your system setting until you pick).

Five moons, a best-of-3 duel on each. The scripted opening plays on the first
run only (stored in localStorage, with your best result).

URL flags: `?moon=N` starts at moon N (1–5) with no title; `?moon=1` alone
still plays the opening on a first visit. `?skip` skips the title and never
plays the opening, with or without `?moon=N` (`?moon=1&skip` starts straight
on Pebble's duel). `?intro` forces the opening and wins over `?skip`. `?perf` logs frame time, draw calls and triangles every 5 s
(`[rts] perf: frame 16.7 ms (60 fps) · p95 … · js … · draw calls … · tris … ·
hitches … · pr …`). `?selftest` logs `[rts] selftest ok` or `[rts] selftest FAIL: ...`
after 2 s (camera finite, every moon in view).

## Checks (node, no browser)

`sh tools/check-all.sh` runs all of them (what a pull request must pass).

```sh
node tools/orbit-check.mjs   # orbit period, energy drift, orbit bands
node tools/intro-check.mjs   # plays the scripted opening headlessly
node tools/bot-check.mjs 3   # duels on every moon vs an idle player, a strong bot and a novice; personalities
node tools/bot-check.mjs 30 novice --at 1ac6acd   # the novice on the first playtest's build (calibration)
node tools/levels-check.mjs  # spawns, demo throws, spin and mountain physics
node tools/run-check.mjs     # the five-moon run, cards, saved best and opening flag
node tools/trick-check.mjs   # trick shots: names, counts, a real Around the World
node tools/crew-check.mjs    # bot casting, colours, short lines, bubbles stay rare
node tools/music-check.mjs   # keys and tempos per moon, bar-line switches, ducking, mute
node tools/aim-check.mjs     # keyboard aiming: opening with keys only, every throw reachable
node tools/drag-check.mjs    # throw curve: orbit window in px (phone, desktop), no silent releases
node tools/motion-check.mjs  # reduced motion: setting, what it changes, gameplay untouched
node tools/ring-check.mjs    # the ring: survivors rise into the halo, harmless, round-start grace
node tools/perf-check.mjs    # frame budget: CPU, draw calls, allocations, every moon, both sizes
node tools/static-check.mjs  # imports, three.js names, builds the models
node tools/camera-check.mjs  # camera never NaN, every kid in view, all moons, both orientations
```

## Layout

- `src/physics.js`: gravity, Verlet integrator, analytic orbit classification (pure)
- `src/levels.js`: the five moons (pure)
- `src/run.js`: the run of moons, results, saved best (pure)
- `src/game.js`: rules, kids, balls, the scripted opening (pure)
- `src/bots.js`: bot aiming and dodging (pure)
- `src/crew.js`: Mabel, Dex and Pip: colours, play styles, speech bubbles (pure)
- `src/render.js`: three.js scene and camera
- `src/models.js`: kid rig, props, planet
- `src/input.js`, `src/audio.js`, `src/ui.js`, `src/main.js`: browser glue

See [DESIGN.md](DESIGN.md) for the design and the numbers.

## Credits

- [three.js](https://threejs.org) r187, MIT License (`vendor/three/LICENSE`).
- Everything else, including all sound, is made in code.
