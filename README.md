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

## Film mode (the trailer)

`?film=S0` … `?film=S12` plays one shot of the 69 s trailer, made from the game
itself: the real scene through a director camera, with a clean feed (no HUD,
buttons, hints, tags or chevron; stamps and speech bubbles only in the shots
that use them). S11 is the exception: a real duel with the game's own HUD
(score, timer, power meter, aim preview and target ring, name tags), and S12
shows the game's own results card. Nothing of it loads without `?film`. The
page doesn't run on its own clock; the host steps it:

```js
await page.waitForFunction(() => window.__film?.ready);
const { frames } = await page.evaluate(() => window.__film);   // duration x 30
for (let i = 0; i < frames; i++) {
  await page.evaluate((i) => window.__film.frame(i), i);        // exactly 1/30 s, then render
  await page.screenshot({ path: `S0-${String(i).padStart(4, '0')}.png` });
}
const { wav } = await page.evaluate(() => window.__film.audio('S0'));   // base64 WAV
```

`frame(i)` goes forward only (reload to retake); every take is seeded, so it is
the same each time. Screenshot the page (not the canvas) to get the stamps,
bubbles, HUD and card. `audio(shot)` renders the shot's music and effects offline
with the game's own synth, aligned to frame 0 and exactly as long as the shot (it
also gives a blob `url`). The music runs at 120 bpm, so laid end to end in the
order below the shots' cuts and S8's peak all fall on a downbeat. `__film.shots`
lists the shots in that order with their lengths and start times.

| Shot | s | |
|---|---|---|
| S0 | 4 | Cold open: slow motion on the back of the head, the ball coming at it from the first frame; bonk, pratfall, RETURN TO SENDER |
| S1 | 4 | Dawn on Pebble: the camera orbits, the sun rises behind the kid |
| S2 | 6 | The throw: wind-up, a fast flat throw, the camera follows it round |
| S3 | 6 | The lap: wide, the trail draws the lap; the kid turns the other way |
| S11 | 10 | A real duel with the HUD: drag to aim, the preview and the target ring on Mabel, release, the throw hits her from behind, 1:0, GO for round 2 |
| S5 | 6 | Big Slow: Mabel's lazy lob across the aurora |
| S6 | 4 | Spinner: the same throw twice from the same spot; one orbits, one drops |
| S7 | 6 | Double Moon: the figure-eight; Dex ducks |
| S8 | 8 | The halo: a real seeded duel; round 3 starts on the hit at 4 s and the ring rises |
| S12 | 4 | Results: the real results card of S8's duel (its Ring count) over the moon wearing that halo |
| S9 | 6 | Newton's Mountain: from the summit by the cannon, round past Pip and back |
| S10 | 5 | End: pull back from the haloed moon, the title arc appears |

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
node tools/film-check.mjs    # film mode: frame counts, marks within 2 frames, framing, WAV lengths
node tools/ui-check.mjs      # title UI gone within 0.3 s of start, outlined round banners, Newton line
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
- `src/film.js`: film mode (`?film=S0..S12`): shot scripts, director camera, offline soundtrack

See [DESIGN.md](DESIGN.md) for the design and the numbers.

## Credits

- [three.js](https://threejs.org) r187, MIT License (`vendor/three/LICENSE`).
- Everything else, including all sound, is made in code.
