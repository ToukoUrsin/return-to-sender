# Return to Sender

A snowball fight on an ice moon so small that every throw goes into orbit: miss, and your own snowball comes round and hits you in the back of the head. Winter GenJam 2026 (theme: "snowball").

**Play:** https://toukoursin.itch.io/return-to-sender · https://hk-wintergenjam2026.fly.dev/

**Trailer:** https://youtu.be/5A59BEFbdos

**Repo:** https://git.hypolayer.com/ToukoUrsin/return-to-sender (issues, plans, pull requests and the agent sessions behind them)

## How to play

1. Drag back and let go to throw (slingshot). Keyboard: hold F, aim with the arrows, let go.
2. The dots show the throw: white lands, blue orbits, red flies off (a line under the meter says so until your first orbit). A ring with a dot marks who it will hit; a warning shows if it will hit you.
3. A/D or arrows walk, W/Space jump, S duck (on phones: the buttons, duck held). A flat orbit comes back at head height: when your own is coming for you, DUCK! flashes big just above your kid (with the key, or the button on phones). The first of your own that gets you on each moon knocks you down but scores nothing for the bots ("first one's free"); on Pebble, the teaching moon, none of them does ("free on Pebble"). P or Esc pauses (on phones, the pause button by mute).
4. Five moons (Pebble, Big Slow, Spinner, Double Moon, Newton's Mountain). On each you take on that moon's bots, one or two of Mabel, Dex and Pip (two on Big Slow, Double Moon and Newton's Mountain), best of 3 rounds: knock out every bot to win a round.
5. At most two of your snowballs fly at once, with a short reload: aim, don't spray.
6. From round 2 (from the start in Snowball Storm and Duel a friend), balls that get round without hitting anyone rise into a halo just above everyone's heads. Jump into it and one comes down on you (THE HALO!); the bigger the halo, the riskier a jump. The bots dare it too.
7. Lose a duel, lose a mitten; three mittens and the run is over.
8. **Snowball Storm** (the title's second button): the endless mode. Pebble at night, and the bots keep coming, one by one, then two and three at a time. You have three mittens, and the first of your own snowballs that gets you is free, as on the moons. The halo never clears and keeps growing past a duel's 12 (its cap is 40); the music builds as it grows. Every bot you knock out scores; an Around the World raises your combo. Your best score is on the title.
9. **Duel a friend** (title screen, needs a keyboard): two players on one keyboard, any of the five moons, best of 3, no bots. P1: A/D walk, W jump, S duck, hold Space to aim (A/D angle, W/S power), let go to throw, or drag with the mouse. P2: arrows to walk, jump and duck, hold Enter to aim (arrows), let go to throw. A controls card shows the keys before the first round.

## The physics

Each moon is a point mass with a solid surface. Snowballs feel the gravity of every moon and are stepped with velocity Verlet at a fixed 240 Hz, so an orbit stays closed lap after lap: in `tools/orbit-check.mjs` a circular orbit round Pebble keeps a 4.000 s lap over 50 laps with a relative energy drift of 2.14e-14. Every throw is also classified analytically (lands, orbits, escapes) for the aiming dots, and that agrees with the simulation in 300 of 300 test throws. Spinner turns under you (throw with the spin and it orbits, against it and it lands), Double Moon passes balls between two moons in figure-eights, and Newton's Mountain blocks low orbits except from the summit. From round 2, balls that get round once without hitting anyone rise into a halo above the moon (in round 1 they puff away).

## How it was built

Built by AI agents (Claude) run by Touko Ursin, recorded with pylon: the agent sessions, prompts, issues, plans and pull requests are on hypolayer (https://git.hypolayer.com/ToukoUrsin/return-to-sender). Work is planned in release plans per milestone and split into issues; each issue gets its own agent session on its own branch and lands as a pull request, and pylon links each commit to the session and prompt that made it. A pull request merges only when `sh tools/check-all.sh` passes. The forge runs no CI, so these node checks (no browser) are the test suite:

| Check | What it proves |
|---|---|
| `static-check` | imports resolve, three.js names exist, the models build; every snowman stands behind a kid walking past |
| `orbit-check` | lap times, energy conservation, orbit bands, classifier agrees with the simulation |
| `levels-check` | spawns, each moon's demo throw (spin, figure-eight, summit) really does what it shows; it is gone by GO, and the card can be skipped |
| `intro-check` | every scripted first run (a good throw, misses, no throw at all, a throw into Mabel's demo) reaches its first GO within 20 s of the start; with no throw by 5 s Mabel shows the throw (and takes it back of the head), then the duel starts; after a miss your next throw is helped into orbit, and no demo; you can throw on every frame of it, and a throw ends her demo |
| `run-check` | the five-moon run, mittens, cards, saved best; each results card's points add up to its score |
| `trick-check` | trick shots are named and counted; each round is put down to a hit, the loser's own snowball or the halo; a real Around the World |
| `bot-check` | every duel finishes; Pebble is the teaching moon: a novice wins ≥ 65% of duels there (≤ 90%), one who never ducks ≥ 60%, no round there is lost to your own snowball (elsewhere only the first in a duel is free), and Mabel's balls never knock you out in a round's first 15 s there; elsewhere a novice can win, but no moon is a walkover (≤ 55% of duels on each); a strong player gets a fight; the three bots play differently; a player who stands still loses ≥ 95% (first hit ≤ 10 s, bots' own returns in ≤ 1 duel in 10); one who repeats the same throw wins ≤ 20% on Pebble; bots keep apart (two bots ≥ 3.7 units, and ≥ 5 off a player who doesn't walk), Double Moon's own moon is yours and no bot stands in the neck between the moons; the bots' own snowballs decide at most 1 round in 20 of a novice's duels, a mean over three seeds |
| `aim-check` | keyboard aiming reaches every throw; with the ring, a simulated novice hits in at least 11 of 12 duels per moon (5 of 6 on Spinner), over 36 |
| `drag-check` | the drag-to-throw curve gives a usable orbit window on a phone, and every 80–140 px mouse flick orbits on a 1280x720 desktop; a burst of releases throws at most two balls; keyboard power is fine near the orbit band (held ↑ stays in it ≥ 1.2 s, tapped it takes ≥ 20 steps) |
| `ring-check` | round 1 puts nothing in the halo; after two rounds it holds a median ≥ 1 on Pebble, ≥ 5 on Big Slow, ≥ 3 elsewhere, never passes 12 balls; jumping into it gets riskier as it grows; a kid who never leaves the ground is never hit by a ball from it (a ball that knocks one bursts it); in at least 30% of a novice's duels that reach round 3 (Pebble aside) someone jumps into it (THE HALO!); no hits during a round banner or from a leftover ball in the first 1.5 s |
| `crew-check`, `music-check`, `motion-check`, `ui-check` | bot looks and lines, music per moon, reduced motion, a hit flash that keeps the face, title gone on the start frame, banners; the opening's nudge, the reload on the meter, the score on the hit's frame; a press or F skips the name card into an aim, thrown at GO; one hint at a time; pause; on a 360–430 px phone the score and its ring line fit between the edges and the icons; the title's lines on dark plates, keys in words; a duck button on phones; DUCK! (and its key or button) just above your kid, never over it, ≥ 1 s before your own orbit would hit you, on a desktop and a phone screen; no ring count in round 1, and a duck on it clears; the results card says how each point was scored, in rows that add up to the score; the Snowball Storm button starts a storm in one click, and the storm's score row and halo count fit on desktop and phone; the Duel a friend button (hidden on touch-only screens) and its controls card, which fits a 1280x720 screen |
| `versus-check` | Duel a friend: two scripted keyboard players walk, jump, duck and throw each on their own keys only, aim at once and knock each other out; a whole best of 3 finishes on every moon; through the renderer the camera holds still with both kids on screen, and both aims show at once in each player's colour; Start duel from the title in the page's own frame order, and Space or Enter on the controls card press Start once |
| `camera-check` | the camera is never NaN and keeps every kid in view, both orientations; the first frame is the settled title shot; the opening's first aim shows Mabel, the moon and the lap; the hint line, the corner round banner, the name card, stamps (smaller if need be) and speech bubbles never cover a kid or your aim, and the card keeps off the middle of your moon; name tags stay pinned to fast kids and off each other and the HUD, edge markers off the HUD (Double Moon also at three more screen sizes); your chevron never sits on the score; on Newton's Mountain you start on the summit's side and the camera rolls you to the top (390x844 and 1280x720) |
| `perf-check` | frame budget on every moon, and in Snowball Storm with its halo held at 40 balls: CPU avg ≤ 2.5 ms, p95 ≤ 5 ms, ≤ 100 draw calls |
| `storm-check` | Snowball Storm: the bots come in order, a new hat from the second go; three mittens, the first own return free; the halo is never cleared between waves or lives and never passes 40; the combo; a simulated novice survives a median 60 s or more and knocks out the first bot in at least half its storms, and a strong player scores more; the music builds with the halo; the end card's halo is the biggest the HUD showed; the best is saved, never a 0; the night moon stays readable; on desktop and phone every kid and the halo are in the frame |
| `film-check` | the trailer shots (`?film=S1`…`S15`) hit their marks and lengths |
| `docs-check` | every number in this README and SUBMISSION.md is in [CHECKS.md](CHECKS.md), the output of `sh tools/check-all.sh --write` on this code, and each measured claim below says what its own line there says; `--write` runs it on the CHECKS.md it has just written, and fails the run if it fails |

Last run on this branch: every check passes ([CHECKS.md](CHECKS.md) has the whole output). In `intro-check` the first GO comes 13.0–19.0 s after the start over 10 scripted first runs. In `aim-check`, a simulated novice aiming with the ring hits 3.0–6.5 times per 10 throws, against 1.3–2.2 without it. In `bot-check` (2 duels per moon per bot) a strong bot player won 42 of 100 duels, a simulated novice lost 0:2 in 67 of 300 and won 25%–85% of duels per moon (85% on Pebble, the teaching moon; 78% for one who never ducks), a player standing still lost all 100 (first hit at a median 9.1 s, bots' own returns in 4 duels), and one repeating the same drag won 13% on Pebble. The bots' own snowballs won the novice a round in 8, 7 and 5 of 300 duels on seeds 1, 2 and 3, a mean of 6.7 against a limit of 15 (main counted 27, 22 and 23). In `ring-check` a halo of 8 brings down 44–49% of jumps on the single moons, rounds with a halo of 8+ end in a median 19 s, and 43% of a novice's duels that reach round 3 have a halo drop (Pebble, with no dares, left out).

To run it locally: `python3 -m http.server 8000` in this folder and open http://localhost:8000 (no build step). Design and numbers: [DESIGN.md](DESIGN.md).

## Limits

- Two players only on one keyboard (Duel a friend), not on phones; no online multiplayer.
- The game is 2D physics in a plane, drawn in 3D.
- A duel's halo holds at most 12 balls, Snowball Storm's 40; the oldest puffs away.
- The checks run in node, not in a real browser; visuals were checked by projecting the scene, not by screenshots. [tools/browser-smoke.md](tools/browser-smoke.md) lists the clicks for a smoke run in a real browser, read through `window.__rts.smoke()`.
- A beginner still loses some duels outright (the simulated novice above loses 0:2 in 67 of 300).

## Film mode (the trailer)

`?film=S1` … `?film=S15` plays one shot of the 77 s trailer, made from the game
itself: the real scene through a director camera, with a clean feed (no HUD,
buttons, hints, tags or chevron; stamps and speech bubbles only in the shots
that use them). The exceptions show the game's own UI: S11 is a real duel with
the HUD (score, timer, power meter, aim preview and target ring, name tags), and
S12 shows the game's own results card. S2, S13 and S9 speed up their clock and
S13 alone slows it down; every frame that does carries a small label in the top-right
corner ("4x", "0.3x"). Nothing of it loads without `?film`. The
page doesn't run on its own clock; the host steps it:

```js
await page.waitForFunction(() => window.__film?.ready);
const { frames } = await page.evaluate(() => window.__film);   // duration x 30
for (let i = 0; i < frames; i++) {
  await page.evaluate((i) => window.__film.frame(i), i);        // exactly 1/30 s, then render
  await page.screenshot({ path: `S2-${String(i).padStart(4, '0')}.png` });
}
const { wav } = await page.evaluate(() => window.__film.audio('S2'));   // base64 WAV
```

`frame(i)` goes forward only (reload to retake); every take is seeded, so it is
the same each time. Screenshot the page (not the canvas) to get the stamps,
bubbles, HUD and card. `audio(shot)` renders the shot's music and effects offline
with the game's own synth, aligned to frame 0 and exactly as long as the shot (it
also gives a blob `url`). The music runs at 120 bpm, so laid end to end in the
order below the shots' cuts, S2's bonk (10 s), S8's peak (44 s), S13's hit
(52 s), S14's knock-out (66 s) and S15's hit (70 s) all fall on a downbeat. `__film.shots` lists the shots in that order with
their lengths and start times.

| Shot | s | |
|---|---|---|
| S1 | 4 | Dawn on Pebble: the kid on the moon from the first frame; the camera orbits, the sun rises behind the kid |
| S2 | 10 | The joke in one wide take, the whole moon in frame throughout: a fast flat throw, the lap at 4x (its trail drawn), the kid looks round, the ball comes back over the horizon behind them at 1x; bonk, pratfall, a small RETURN TO SENDER stamp. No slow motion, no close-up (those are S13's) |
| S11 | 10 | A real duel with the HUD: drag to aim, the preview and the target ring on Mabel, release, the throw hits her from behind, 1:0, GO for round 2 |
| S5 | 6 | Big Slow: Mabel's lazy lob across the aurora |
| S6 | 4 | Spinner: the same throw twice from the same spot; one orbits, one drops |
| S7 | 6 | Double Moon: the figure-eight; Dex ducks |
| S8 | 8 | The halo: a real seeded duel; round 3 starts on the hit at 4 s and the ring rises |
| S13 | 6 | Around the World, the film's peak: a real seeded duel; the camera rides with the player's flat throw round the moon (4x, the ball in the middle of the frame, the moon turning under it), then at 0.3x it comes over the horizon behind Mabel and hits her from behind; a burst of snow, AROUND THE WORLD, and wide on the lap drawn round the moon in Mabel's green |
| S12 | 4 | Results: the real results card of S13's duel, a win (2:0, its Around the World and Ring counts), over the moon wearing that halo |
| S9 | 4 | Newton's Mountain: from the summit by the cannon, round past Pip (4x) and back |
| S14 | 6 | Snowball Storm: a real seeded storm 2 minutes in, seen from low on the night snow beside Mabel, looking up through the 25-ball halo it built (the cap is 40) as it streams past the lens; she goes down flat in the picture on the downbeat, at combo ×2 |
| S15 | 4 | Duel a friend on Spinner: a real seeded duel, both kids played by bots, the camera close and low between them as they trade throws, each throw's trail in its player's red or blue; both let go at once and P1's lands first |
| S10 | 5 | End: pull back from the haloed moon, the title arc appears |

## Credits

- [three.js](https://threejs.org) r187, MIT License (`vendor/three/LICENSE`).
- Everything else, including the models, music and sound, is made in code.

Built by Touko Ursin with AI agents (Claude)
