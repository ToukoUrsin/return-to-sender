# Checks

The output of `sh tools/check-all.sh --write` (written by it: don't edit). Every number in
README.md and SUBMISSION.md is in here (tools/docs-check.mjs holds them to it).

code: 32aa13561074bca5

## Summary

```text
node --check src/*.js: done
static-check: static checks ok (exit 0)
orbit-check: classification agreement: 300/300 (exit 0)
intro-check: PASS: every script reached round 1 (exit 0)
camera-check: camera checks ok (exit 0)
levels-check: level checks ok (exit 0)
run-check: run checks ok (exit 0)
trick-check: trick checks ok (exit 0)
crew-check: crew checks ok (exit 0)
music-check: music checks ok (exit 0)
motion-check: motion checks ok (exit 0)
aim-check: aim checks ok (exit 0)
drag-check: drag checks ok (exit 0)
perf-check: perf checks ok (exit 0)
ring-check: the ring builds up (exit 0)
film-check: film checks ok (exit 0)
ui-check: ui checks ok (exit 0)
storm-check: storm checks ok (exit 0)
versus-check: versus-check: all ok (exit 0)
Pebble             idle  : player won 0/20 (lost 100%), a bot's first hit median 17.3 s from GO (40 rounds, 0 with none), bots took their own returns in 0/20 duels, duel 47.1s, rounds 2.0
Big Slow           idle  : player won 0/20 (lost 100%), a bot's first hit median 9.8 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 31.0s, rounds 2.0
Spinner            idle  : player won 0/20 (lost 100%), a bot's first hit median 8.0 s from GO (41 rounds, 1 with none), bots took their own returns in 0/20 duels, duel 28.0s, rounds 2.0
Double Moon        idle  : player won 0/20 (lost 100%), a bot's first hit median 8.3 s from GO (40 rounds, 0 with none), bots took their own returns in 2/20 duels, duel 30.1s, rounds 2.0
Newton's Mountain  idle  : player won 0/20 (lost 100%), a bot's first hit median 9.0 s from GO (41 rounds, 1 with none), bots took their own returns in 1/20 duels, duel 31.8s, rounds 2.0
strong player overall: won 42/100 (42%), mean duel 30-46.8s per moon
idle overall: a bot's first hit median 9.1 s from GO over 202 rounds; bots took their own returns in 4/100 duels
novice overall: 520/3281 hits (1.6 per 10 throws), lost 0:2 in 67/300, rounds won by the bots' own snowballs 8/300 duels, won the duel 25%-85% per moon (most 55%)
bot-check: all duels finished; a novice can win; personalities show (exit 0)
docs-check: docs checks ok (exit 0)
all checks passed
```

## static-check

```text
  kid      meshes=14 height=3.34
  snowman  meshes=13 height=4.13
  pine     meshes= 7 height=4.10
  flag     meshes= 3 height=4.15
  igloo    meshes= 6 height=1.70
  cannon   meshes= 8 height=1.65
  planet   meshes= 2 height=2.42
  sled     meshes=13 height=0.62
  fence    meshes=10 height=1.60
  lantern  meshes= 5 height=3.10
  title    meshes= 1 height=3.35
  Pebble             snowmen's fronts at z -0.96, -0.96 (behind a kid: <= -0.95)
  Pebble             bodies=1 body children=24 sky=gradient extras: 960 tris, 1560 tris
  Big Slow           snowmen's fronts at z -0.96, -0.96 (behind a kid: <= -0.95)
  Big Slow           bodies=1 body children=23 sky=gradient extras: 960 tris
  Spinner            snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Spinner            bodies=1 body children=18 sky=gradient
  Double Moon        snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Double Moon        bodies=2 body children=26 sky=gradient extras: 116 tris
  Newton's Mountain  snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Newton's Mountain  bodies=1 body children=20 sky=gradient
  Double Moon        turn min 0.45, squash x 0.96..1.18 y 0.60..1.08, 7 hops up to 0.56 (jumps 0.00), shadows 112/112
  Newton's Mountain  turn min 0.45, squash x 0.95..1.15 y 0.80..1.10, 0 hops up to 0.00 (jumps 0.00), shadows 9/9
  Spinner            turn min 0.45, squash x 0.96..1.18 y 0.60..1.07, 7 hops up to 0.54 (jumps 0.00), shadows 122/122
static checks ok
```

## orbit-check

```text
Moon Pebble: R=10 GM=4371.2 g=43.71 vCirc=19.01 vEsc=26.88 vMin=4.75 vMax=30.41
circular: lap1=4.004s (target 4s) lap50 avg=4.000s  radius after 50 laps=12.1000 (start 12.1)  dE/E=2.14e-14
tangential 0.97*vCirc: outcome=orbit lap=3.671s  miss distance at release angle=0.016
tangential 1.00*vCirc: outcome=orbit lap=4.004s  miss distance at release angle=0.078
tangential 1.10*vCirc: outcome=orbit lap=5.700s  miss distance at release angle=0.069
tangential 1.25*vCirc: outcome=orbit lap=13.825s  miss distance at release angle=0.046
angle  0deg: orbit band 18.25..24.48 (power 0.53..0.77)
angle 10deg: orbit band 19.39..24.48 (power 0.57..0.77)
angle 20deg: orbit band 24.10..24.40 (power 0.75..0.77)
angle 30deg: orbit band none
angle 45deg: orbit band none
angle 60deg: orbit band none
classification agreement: 300/300
```

## intro-check

```text
ok   throw 1 s into the bot's demo: first GO 16.0 s from the start (most 20), card 1.2 s, demo false; a throw possible on 363/363 frames before it, demo at 5.02 s ("Watch Mabel, or throw to skip"), thrown 6.03 s, demo ended 6.05 s (skipped true), joke 10.62 s, hit by the demo false
ok   throw 4 s into the bot's demo (its ball near you): first GO 19.0 s from the start (most 20), card 1.2 s, demo false; a throw possible on 542/542 frames before it, demo at 5.02 s ("Watch Mabel, or throw to skip"), thrown 9.02 s, demo ended 9.03 s (skipped true), joke 13.60 s, hit by the demo false
ok   good first throw: first GO 13.0 s from the start (most 20), card 1.2 s, demo false; the joke at 7.6 s, bot's demo false
ok   fast near-escape orbit: first GO 14.3 s from the start (most 20), card 1.2 s, demo false; the joke at 8.9 s, bot's demo false
ok   a lob, then a helped flat throw: first GO 17.3 s from the start (most 20), card 1.2 s, demo false; the joke at 11.9 s, bot's demo false
ok   off the screen, then a lob: helped into orbit: first GO 16.3 s from the start (most 20), card 1.2 s, demo false; the joke at 10.9 s, bot's demo false
ok   upwards throw left side: first GO 13.0 s from the start (most 20), card 1.2 s, demo false; the joke at 7.6 s, bot's demo false
ok   no throw at all: the bot shows it, then the duel: first GO 14.4 s from the start (most 20), card 1.2 s, demo false; demo at 5.02 s, bonk 10.60 s, player hit false
ok   a lob, then nothing: no demo, the duel anyway: first GO 14.5 s from the start (most 20), card 1.2 s, demo false; no demo true, the duel at 12.0 s (OPENING_MAX 12)
ok   off the screen, then nothing: first GO 14.5 s from the start (most 20), card 1.2 s, demo false; no demo true, the duel at 12.0 s (OPENING_MAX 12)
first GO: 13.0-19.0 s from the start over 10 scripted first runs (most 20)
PASS: every script reached round 1
```

## camera-check

```text
ok   0x0 boot then 390x844                    cam=(0.0, 1.3, 114.5)
ok   dt = -0.03                               cam=(0.0, 0.7, 66.9)
ok   dt = NaN                                 cam=(0.0, 0.7, 66.9)
ok   dt = Infinity                            cam=(0.0, 0.7, 66.9)
ok   dt = 5                                   cam=(0.0, 0.8, 67.5)
ok   first load 1280x720                     dist 47.9 (settled 47.9; booted at 60), title opacity 1.00
ok   title 1280x720                           cam=(-0.0, 10.6, 48.9)  arc margin 148 px, hidden after 0.00 s, arc half-angle 0.70
ok   first load 390x844                      dist 86.5 (settled 86.5; booted at 60), title opacity 1.00
ok   title 390x844                            cam=(0.0, 8.6, 87.9)  arc margin 38 px, hidden after 0.00 s, arc half-angle 0.50
ok   opening 1280x720 (state play)            cam=(0.0, 1.0, 69.2)  ring glow at most 25 px (unfaded it would be 61 px)
ok   opening 390x844 (state play)             cam=(-0.0, -1.7, 117.7)  ring glow at most 25 px (unfaded it would be 36 px)
ok   opening aim 1280x720: the hint never on the preview you hold (60 held: 40 shown, 40 of them in a band clear of the moon's middle, 20 tucked away)
ok   opening aim 390x844: the hint never on the preview you hold (60 held: 48 shown, 48 of them in a band clear of the moon's middle, 12 tucked away)
ok   opening miss too hard 1280x720           cam=(0.0, 1.0, 69.2)  dist 69, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too soft 1280x720           cam=(0.0, 1.0, 69.2)  dist 69, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too hard 390x844            cam=(-0.0, -1.7, 117.7)  dist 118, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too soft 390x844            cam=(-0.0, -1.7, 117.7)  dist 118, kids x1.50, hint line clear of the kids 15 times
ok   opening first aim 1280x720: Mabel, the moon and the aim's lap in frame (16006 points over 2.5 s, dist 69)
ok   opening first aim 390x844: Mabel, the moon and the aim's lap in frame (16006 points over 2.5 s, dist 118)
ok   drawn head vs hitbox                    worst 0.45 units at scales 1..1.5 (need <= 0.5)
ok   Pebble 1280x720                          cam=(-0.3, -0.1, 86.5)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids -10.6/5 px (mean/95%, 303 frames), 2 stamps (1 smaller for room) and 70 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 2137 frames (0 beside the kid), tags 144 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Pebble 390x844                           cam=(-1.3, -1.1, 117.9)  max dist 119, kids x1.50 (55 px), planet faded 2.3 s, edge markers on 8.7 s, tags trail moving kids -1.1/31 px (mean/95%, 184 frames), 2 stamps and 64 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.7..1), chevron clear of the score 1963 frames (0 beside the kid), tags 132 ok (100% away from the moon, 0% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Big Slow 1280x720                        cam=(0.0, -0.4, 101.3)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids 3.5/21 px (mean/95%, 1141 frames), 2 stamps (1 smaller for room) and 112 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 2137 frames (304 beside the kid), tags 286 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Big Slow 390x844                         cam=(0.8, -2.3, 142.9)  max dist 145, kids x1.50 (45 px), planet faded 0.2 s, edge markers on 8.5 s, tags trail moving kids -1.9/31 px (mean/95%, 576 frames), 2 stamps and 56 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.85..1), chevron clear of the score 905 frames (0 beside the kid), tags 122 ok (87% away from the moon, 0% left out), banner clear 6 times (tucked for 1 of 60 held previews)
ok   Spinner 1280x720                         cam=(-0.1, -0.3, 73.1)  max dist 73, kids x1.50 (76 px), planet faded 0.0 s, tags trail moving kids -2.6/20 px (mean/95%, 1446 frames), 3 stamps (1 smaller for room) and 63 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1976 frames (1407 beside the kid), tags 132 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 2 of 60 held previews)
ok   Spinner 390x844                          cam=(-1.6, -3.3, 147.5)  max dist 148, kids x1.50 (44 px), planet faded 0.1 s, edge markers on 2.0 s, tags trail moving kids 0.0/18 px (mean/95%, 868 frames), 2 stamps and 40 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.7..1), chevron clear of the score 1283 frames (0 beside the kid), tags 87 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Double Moon 1280x720                     cam=(-0.0, -0.4, 101.3)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids -0.8/28 px (mean/95%, 1097 frames), 3 stamps and 116 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1963 frames (0 beside the kid), tags 264 ok (100% away from the moon, 0% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Double Moon 390x844                      cam=(-4.2, -0.0, 165.1)  max dist 165, kids x1.50 (40 px), planet faded 3.0 s, edge markers on 10.8 s, tags trail moving kids -1.2/18 px (mean/95%, 733 frames), 2 stamps and 76 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1479 frames (0 beside the kid), tags 200 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Newton's Mountain 1280x720               cam=(-0.2, -0.4, 102.0)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids 1.8/28 px (mean/95%, 1464 frames), 2 stamps and 102 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1760 frames (0 beside the kid), tags 235 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Newton's Mountain 390x844                cam=(0.8, -3.5, 157.2)  max dist 161, kids x1.50 (41 px), planet faded 0.0 s, edge markers on 2.6 s, tags trail moving kids -1.0/30 px (mean/95%, 436 frames), 2 stamps and 60 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.85..1), chevron clear of the score 946 frames (0 beside the kid), tags 128 ok (95% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Double Moon 1920x1080: tags clear of each other, the kids and the HUD 190 times (0 left out of 190); edge markers off the HUD
ok   Double Moon 1440x900: tags clear of each other, the kids and the HUD 286 times (0 left out of 286); edge markers off the HUD
ok   Double Moon 844x390 touch: tags clear of each other, the kids and the HUD 300 times (10 left out of 310); edge markers off the HUD
ok   aiming Pebble 1280x720                   cam=(0.0, 0.3, 84.5)  21 samples, tags 21 ok, bottom UI top 659 px, pad 71 px
ok   aiming Pebble 390x844                    cam=(-0.0, -1.7, 117.7)  21 samples, tags 21 ok, bottom UI top 720 px, pad 134 px
ok   reduced motion Pebble 390x844            cam=(1.6, -0.7, 117.0)
ok   reduced motion Double Moon 390x844       cam=(-4.6, -0.0, 157.2)
ok   reduced motion Double Moon 1280x720      cam=(-1.1, -0.4, 84.1)
ok   Pebble 390x844: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames)
ok   Pebble 1280x720: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames)
ok   Big Slow 390x844: your kid upright on screen from GO and walking (worst 7.9 deg at play 12.0 s, need <= 12, 477 frames)
ok   Big Slow 1280x720: your kid upright on screen from GO and walking (worst 7.9 deg at play 12.0 s, need <= 12, 477 frames)
ok   Spinner 390x844: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames)
ok   Spinner 1280x720: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames)
ok   Newton's Mountain 390x844: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames); starts 0.75 rad from the summit (need <= 0.9)
ok   Newton's Mountain 1280x720: your kid upright on screen from GO and walking (worst 10.3 deg at play 12.0 s, need <= 12, 477 frames); starts 0.75 rad from the summit (need <= 0.9)
ok   forced NaN aspect is ignored             cam=(0.0, 0.7, 66.9)  (1 warning)
camera checks ok
```

## levels-check

```text
ok   Pebble: 1 bot(s), state card
ok   Big Slow: 2 bot(s), state card
ok   Spinner: 1 bot(s), state card
ok   Double Moon: 2 bot(s), state card
ok   Newton's Mountain: 2 bot(s), state card
ok   Big Slow demo: a long lazy lap (9.0 s aloft)
ok   Spinner demo: with the spin it orbits (aloft), against it lands after 0.7 s
ok   Double Moon demo: figure-eight, 3 crossings, max r 18.8
ok   Mountain demo: flat throw from the summit stays up (9.0 s)
ok   Big Slow: banner after 2.82 s, demo balls on screen at GO: 0
ok   Big Slow: the card can be skipped
ok   Big Slow, card skipped: banner after 0.32 s, demo balls on screen at GO: 0
ok   Spinner: banner after 2.82 s, demo balls on screen at GO: 0
ok   Spinner: the card can be skipped
ok   Spinner, card skipped: banner after 0.32 s, demo balls on screen at GO: 0
ok   Double Moon: banner after 2.82 s, demo balls on screen at GO: 0
ok   Double Moon: the card can be skipped
ok   Double Moon, card skipped: banner after 0.32 s, demo balls on screen at GO: 0
ok   Newton's Mountain: banner after 2.82 s, demo balls on screen at GO: 0
ok   Newton's Mountain: the card can be skipped
ok   Newton's Mountain, card skipped: banner after 0.32 s, demo balls on screen at GO: 0
ok   Mountain: flat throws that go all the way round: 22 from the summit vs 2 from the lowlands
ok   Spinner: standing kid is carried 0.90 rad in 2 s
ok   READ.parkas.mabel matches crew.js
ok   READ.parkas.dex matches crew.js
ok   READ.parkas.pip matches crew.js
ok   looks: every moon has its own sky and ground
ok   Pebble look: ball vs sky >= 10.2:1, preview >= 3.3:1 (sky #081232>#1a2350>#3b2246)
ok   Pebble look: parkas vs sky >= 3.3:1
ok   Pebble look: parkas vs ground #ecf2fb as readable as Pebble
ok   Big Slow look: ball vs sky >= 10.4:1, preview >= 3.4:1 (sky #1a0a38>#2a0e45)
ok   Big Slow look: parkas vs sky >= 4.0:1
ok   Big Slow look: parkas vs ground #ffe8f0 as readable as Pebble
ok   Spinner look: ball vs sky >= 15.3:1, preview >= 5.0:1 (sky #03182f>#072645)
ok   Spinner look: parkas vs sky >= 3.6:1
ok   Spinner look: parkas vs ground #e6f4ff as readable as Pebble
ok   Double Moon look: ball vs sky >= 9.8:1, preview >= 3.2:1 (sky #02222a>#033036)
ok   Double Moon look: parkas vs sky >= 3.3:1
ok   Double Moon look: parkas vs ground #e4fff2/#ffebdd as readable as Pebble
ok   Newton's Mountain look: ball vs sky >= 14.6:1, preview >= 4.8:1 (sky #0a1840>#3e1c3e)
ok   Newton's Mountain look: parkas vs sky >= 3.4:1
ok   Newton's Mountain look: parkas vs ground #fff4e8 as readable as Pebble
level checks ok
```

## run-check

```text
ok   starts on the title: one kid, no bots
ok   title has its circling snowball
--- first run
  5s RETURN TO SENDER (intro)
  8s card Pebble
  47s Pebble: WON 2:0 hits 2 atw 0 bank 0 own 1 mittens 3
  47s card Big Slow
  70s Big Slow: lost 0:2 hits 0 atw 0 bank 0 own 0 mittens 2
  70s card Big Slow
  151s Big Slow: WON 2:1 hits 3 atw 0 bank 0 own 1 mittens 2
  151s card Spinner
  196s Spinner: lost 1:2 hits 1 atw 0 bank 0 own 0 mittens 1
  196s card Spinner
  234s Spinner: lost 1:2 hits 1 atw 0 bank 0 own 0 mittens 0
  234s FINISH {"moons":2,"mittensLost":3,"mittens":0,"hits":7,"atw":0,"bank":0,"ownReturns":2,"doubleReturns":0,"botReturns":0,"freeReturns":2,"played":5,"out":"Spinner"} best=true
ok   first run plays the scripted opening
ok   one name card per duel played (5, 5 duels)
ok   reaches the finish card: all five moons cleared or out of mittens (2 moons, 3 mittens lost, out=Spinner)
ok   best result and intro flag saved
ok   totals add up every moon's counts, tricks included ({"moons":2,"mittensLost":3,"mittens":0,"hits":7,"atw":0,"bank":0,"ownReturns":2,"doubleReturns":0,"botReturns":0,"freeReturns":2,"played":5,"out":"Spinner"})
ok   results know which duel had two moons (Moon Bank row)
ok   every results card's points add up to its score (2:0 = {"hits":2,"own":0,"halo":0}; 0:2 = {"hits":0,"own":0,"halo":0}; 2:1 = {"hits":2,"own":0,"halo":0}; 1:2 = {"hits":1,"own":0,"halo":0}; 1:2 = {"hits":1,"own":0,"halo":0})
--- play again
  0s card Pebble
  66s Pebble: lost 0:2 hits 0 atw 0 bank 0 own 1 mittens 2
  67s card Pebble
  154s Pebble: lost 1:2 hits 1 atw 0 bank 0 own 1 mittens 1
  154s card Pebble
  201s Pebble: WON 2:1 hits 2 atw 0 bank 0 own 1 mittens 1
  201s card Big Slow
  232s Big Slow: lost 0:2 hits 0 atw 0 bank 0 own 0 mittens 0
  232s FINISH {"moons":1,"mittensLost":3,"mittens":0,"hits":3,"atw":0,"bank":0,"ownReturns":3,"doubleReturns":0,"botReturns":0,"freeReturns":3,"played":4,"out":"Big Slow"} best=false
ok   play again skips the opening
ok   ?moon=4 announces Double Moon (no opening) before any update (Double Moon)
ok   ?moon=1&skip: first game skips the opening (state=card, Pebble)
ok   ?moon=1: first game plays the opening (state=intro, Pebble)
ok   ?moon=3&skip: first game skips the opening (state=card, Spinner)
ok   ?skip: first game skips the opening (state=card, Pebble)
ok   ?intro&skip: first game plays the opening (state=intro, Pebble)
ok   ?moon=1&intro&skip: first game plays the opening (state=intro, Pebble)
ok   no flags: the title
ok   ?skip: "Play again" still skips the opening
ok   three losses replay the same moon (Spinner, Spinner, Spinner)
ok   each loss costs a mitten (2,1,0)
ok   the first try shows the demo throw, retries skip it
ok   retries are marked as such (name card says TRY AGAIN)
ok   lost cards offer Try again, the last Finish (Try again,Try again,Finish)
ok   out of mittens ends the run on the finish card (out=Spinner)
ok   Play again: three mittens, Pebble, no opening
ok   first run: the opening plays
ok   losing the opening's moon retries without the opening (card)
ok   a win advances, a loss replays (Pebble,Big Slow,Big Slow,Spinner,Double Moon,Newton's Mountain)
ok   won: Next moon, lost: Try again, last moon: Finish
ok   cleared run: 5 moons, 1 mitten lost ({"moons":5,"lost":1})
ok   better: more moons beats fewer mittens lost and more hits
ok   better: same moons, fewer mittens lost wins over hits
ok   better: then more hits
ok   better: then fewer own returns
ok   better: anything beats no best
ok   old save reads as "moons won, 0 mittens lost"
ok   new results compare against an old save as 0 mittens lost
ok   an unreadable best is ignored
ok   an old-format rts-best still loads
ok   finish card names an old best (Best: 3 / 5 moons, 0 mittens lost, 6 hits)
ok   a corrupt rts-best loads as no best
ok   a new session remembers the opening and the best result
run checks ok
```

## trick-check

```text
ok   player's ball after one lap hits a bot: AROUND THE WORLD, atw 1, hits 1
ok   a plain hit is no trick: hits 1, atw 0
ok   Double Moon: a banked ball is a MOON BANK: MOON BANK, bank 1
ok   a bot's own return: RETURN TO SENDER, botReturns 1
ok   your own ball after two laps: DOUBLE RETURN, own 1, double 1
ok   your own ball after one lap: RETURN TO SENDER, own 1
ok   your hit decides the round: points.hits = 1, points {"hits":1,"own":0,"halo":0} add up to 1:0
ok   their own return decides the round: points.own = 1, points {"hits":0,"own":1,"halo":0} add up to 1:0
ok   your own return decides the round: lost.own = 1, points {"hits":0,"own":0,"halo":0} add up to 0:1
ok   their hit decides the round: lost.hits = 1, points {"hits":0,"own":0,"halo":0} add up to 0:1
ok   the halo on them decides the round: points.halo = 1, points {"hits":0,"own":0,"halo":1} add up to 1:0
ok   the halo on you decides the round: lost.halo = 1, points {"hits":0,"own":0,"halo":0} add up to 0:1
ok   their ball, knocked into them by yours: points.hits = 1 ({"hits":1,"own":0,"halo":0})
ok   their ball, knocked into them by the halo: points.halo = 1 ({"hits":0,"own":0,"halo":1})
ok   their ball, knocked into them by their own: points.own = 1 ({"hits":0,"own":1,"halo":0})
ok   their ball, carried over from the last round: points.halo = 1 ({"hits":0,"own":0,"halo":1})
ok   knocked more than 1 s before: their own again ({"hits":0,"own":1,"halo":0})
ok   results card points (a won 2:1): You scored 2: You hit them 1, Their own snowball got them 1 / They scored 1: Your own snowball got you 1
ok   a halo drop's stamp: THE HALO! / IT CAME DOWN ON MABEL
ok   real flight: a flat orbit hits the bot behind the thrower after 4.10 s: AROUND THE WORLD
ok   Pebble: your own return knocks you down (RETURN TO SENDER, pebble), no point (0:0), up after 1.50 s, and the next is free too (2 free)
ok   Big Slow: the duel's first own return is free (first), the second scores (null, 0:1)
ok   the first is free in Snowball Storm too (#102: first, 3 mittens), never in Duel a friend (0:1)
ok   results rows on one moon: Around the World, Bots returned to sender
ok   Moon Bank row shown on a two-moon duel even at 0
ok   every trick has a stamp style
ok   Around the World line counts laps
trick checks ok
```

## crew-check

```text
ok   Pebble: Mabel (3fbf7f)
ok   Big Slow: Mabel & Dex (3fbf7f, 8a5cf6)
ok   Spinner: Pip (f2b630)
ok   Double Moon: Pip & Dex (f2b630, 8a5cf6)
ok   Newton's Mountain: Dex & Mabel (8a5cf6, 3fbf7f)
ok   each bot has its own parka colour, none the player's red
ok   lines are short (longest 23 chars: "That one doesn't count.")
     9 bubbles in 6.7 min of duels (1.3/min), shortest gap 9.5 s
ok   bubbles stay rare (1.3 per minute)
ok   at least 7 s between bubbles, except own returns (9.5 s)
ok   every bot hit by its own ball speaks (2/2)
crew checks ok
```

## music-check

```text
ok   every moon has its own key/tempo: Pebble C 96 · Big Slow A-flat, lazy 78 · Spinner D, brisk 104 · Double Moon F 90 · Newton's Mountain B-flat, broad 86
ok   all tempos gentle (70-110 bpm)
ok   the title is a calmer version
ok   title: 16 bells per two loops, all in key, all in range
ok   pebble: 42 bells per two loops, all in key, all in range
ok   bigslow: 16 bells per two loops, all in key, all in range
ok   spinner: 42 bells per two loops, all in key, all in range
ok   double: 42 bells per two loops, all in key, all in range
ok   mountain: 42 bells per two loops, all in key, all in range
ok   title is sparser (8 vs 21 bells per loop)
ok   Pebble plays in C (18 bells in 8 s)
ok   bars every 2.50 s at 96 bpm
ok   switch to Spinner lands on the next bar line, 2.00 s after the call, in D (1,2,6,9)
ok   then bars every 2.31 s (104 bpm)
ok   duck: to 0.055 at once, back to 0.22 after 1.3 s
ok   mute is remembered across sessions
ok   and unmute too
music checks ok
```

## motion-check

```text
ok   follows the system: full motion
ok   follows the system: reduced when the system asks
ok   the toggle overrides the system and is remembered
ok   a new session keeps the pick
ok   and the other way round
ok   no storage: still follows the system
ok   reduced: no kick, no shake, no bobbing marker
ok   reduced: the hit flash is a soft, slow fade
ok   reduced: slower camera moves and roll
ok   flash: the clothes' tint peaks at 0.49 (want 0.2..0.5, was white 1.4)
ok   flash: the outline (rim) lights up by 1.68 at the peak (want >= 1)
ok   flash: reduced motion, a softer tint and outline
ok   flash: gone at 0
ok   flash: the head is outlined, never tinted
ok   flash: 6 clothes materials tinted, 7 outlined
ok   flash: a merged material keeps its own rim uniform
ok   CSS: calm version of #stamp.show
ok   CSS: calm version of #namecard.show
ok   CSS: calm version of #bubble.show
ok   CSS: the splash follows the system before any script runs
ok   game.js doesn't depend on motion settings
ok   bots.js doesn't depend on motion settings
ok   physics.js doesn't depend on motion settings
ok   run.js doesn't depend on motion settings
motion checks ok
```

## aim-check

```text
ok   first aim: flat towards where the kid faces, 60% power
ok   ← swings the aim up and over to the left (75deg after 1 s)
ok   Shift is fine (90deg)
ok   clamped past flat-left (200deg)
ok   power clamps at 100%
ok   release throws the current aim
ok   the next aim starts where the last one was
ok   Esc cancels: nothing to throw
ok   first aim when facing left: flat to the left
ok   untouched first aim: keyboard only, round 1 after 1 throw (9.9 s)
ok   starts far too soft and steep: keyboard only, round 1 after 2 throws (9.5 s)
ok   starts far too hard: keyboard only, round 1 after 2 throws (11.0 s)
ok   Pebble: 200 random throws all reachable by keyboard
ok   Big Slow: 200 random throws all reachable by keyboard
ok   Spinner: 200 random throws all reachable by keyboard
ok   Double Moon: 200 random throws all reachable by keyboard
ok   Newton's Mountain: 200 random throws all reachable by keyboard
ok   Pebble: keyboard power and drag share the throw curve; first aim 0.6 is in the band 0.32..0.78
ok   Big Slow: keyboard power and drag share the throw curve; first aim 0.6 is in the band 0.32..0.78
ok   Spinner: keyboard power and drag share the throw curve; first aim 0.6 is in the band 0.32..0.78
ok   Double Moon: keyboard power and drag share the throw curve; first aim 0.6 is in the band 0.32..0.78
ok   Newton's Mountain: keyboard power and drag share the throw curve; first aim 0.6 is in the band 0.32..0.78
ok   Pebble: preview shows the whole path
ok   Pebble: previews stay within the dot pool (380 dots at most; ends: land, hit, window)
ok   Pebble: some throw from the spawn rings an opponent in the preview
ok   Pebble: the dots stop where the ball meets Mabel (t 1.61 s)
ok   Pebble: thrown for real, the ball hits the ringed kid (Mabel)
ok   Big Slow: preview shows the whole path
ok   Big Slow: previews stay within the dot pool (380 dots at most; ends: land, hit, window)
ok   Big Slow: some throw from the spawn rings an opponent in the preview
ok   Big Slow: the dots stop where the ball meets Dex (t 1.89 s)
ok   Big Slow: thrown for real, the ball hits the ringed kid (Dex)
ok   Spinner: preview shows 60% of a lap
ok   Spinner: previews stay within the dot pool (193 dots at most; ends: land, hit, window)
ok   Spinner: some throw from the spawn rings an opponent in the preview
ok   Spinner: the dots stop where the ball meets Pip (t 1.25 s)
ok   Spinner: thrown for real, the ball hits the ringed kid (Pip)
ok   Double Moon: preview shows 60% of a lap
ok   Double Moon: previews stay within the dot pool (169 dots at most; ends: window, land)
ok   Double Moon: some throw from the spawn rings an opponent in the preview
ok   Double Moon: the dots stop where the ball meets Pip (t 2.04 s)
ok   Double Moon: thrown for real, the ball hits the ringed kid (Pip)
ok   Newton's Mountain: preview shows 60% of a lap
ok   Newton's Mountain: previews stay within the dot pool (217 dots at most; ends: window, land)
ok   Newton's Mountain: some throw from the spawn rings an opponent in the preview
ok   Newton's Mountain: the dots stop where the ball meets Mabel (t 1.38 s)
ok   Newton's Mountain: thrown for real, the ball hits the ringed kid (Mabel)
ok   Pebble: with nobody else up, a lap in the band warns of your own head (hit, 5.48 s)
ok   Pebble: the meter shows an orbit band in every direction (17 of 23 the flat throw's, dashed)
ok   Big Slow: the meter shows an orbit band in every direction (17 of 23 the flat throw's, dashed)
ok   Spinner: the meter shows an orbit band in every direction (15 of 23 the flat throw's, dashed)
ok   Double Moon: the meter shows an orbit band in every direction (13 of 23 the flat throw's, dashed)
ok   Newton's Mountain: the meter shows an orbit band in every direction (15 of 23 the flat throw's, dashed)
ok   Pebble: a novice aiming with the ring hits in at least 33 of 36 duels (a hit in every one; hits 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2; 6.5 per 10 throws, 95/110 let go on a ring; without the ring 2.2 per 10, hits 2 2 2 2 2 2 2 2 2 2 2 2 2 2 2 1 2 2 2 1 2 2 2 2 2 2 2 2 2 2 1 2 2 1 2 2)
ok   Big Slow: a novice aiming with the ring hits in at least 33 of 36 duels (a hit in every one; hits 2 3 4 4 4 1 4 4 4 4 3 4 4 4 3 4 3 4 4 3 4 4 4 4 3 4 4 4 2 3 2 4 4 3 3 3; 5.1 per 10 throws, 199/247 let go on a ring; without the ring 1.6 per 10, hits 3 2 3 3 3 1 0 2 3 2 2 3 2 1 2 1 3 2 0 0 2 3 2 4 2 4 1 1 3 2 2 3 0 1 4 3)
ok   Spinner: a novice aiming with the ring hits in at least 30 of 36 duels (no hit in duel 9 (6 throws), duel 11 (3 throws), duel 25 (2 throws), duel 28 (6 throws); hits 1 1 2 2 2 2 1 1 0 2 0 2 2 2 1 2 2 2 1 1 1 1 2 1 0 2 2 0 2 1 2 2 2 2 1 2; 3.0 per 10 throws, 107/172 let go on a ring; without the ring 1.3 per 10, hits 1 1 2 0 0 2 1 1 1 2 2 1 2 2 2 1 0 0 0 2 0 0 0 2 1 2 1 1 0 1 1 1 1 2 1 1)
ok   Double Moon: a novice aiming with the ring hits in at least 33 of 36 duels (no hit in duel 20 (5 throws); hits 4 2 3 4 4 3 2 3 3 2 5 3 4 4 4 3 3 2 4 0 3 4 3 3 3 4 3 1 4 3 2 4 4 3 4 2; 3.5 per 10 throws, 230/316 let go on a ring; without the ring 1.3 per 10, hits 1 0 1 2 2 1 1 0 1 0 3 2 3 1 0 1 0 1 1 2 1 0 0 2 1 1 3 1 4 1 1 4 4 0 3 2)
ok   Newton's Mountain: a novice aiming with the ring hits in at least 33 of 36 duels (a hit in every one; hits 3 4 5 3 4 3 3 4 4 4 4 5 5 3 3 3 2 3 5 4 4 4 5 4 4 3 4 2 3 4 3 3 3 2 2 2; 3.8 per 10 throws, 192/332 let go on a ring; without the ring 1.4 per 10, hits 4 2 2 2 1 4 3 0 3 3 1 1 2 2 2 1 2 3 4 2 2 0 1 1 0 0 1 2 0 2 2 2 2 1 3 1)
aim checks ok
```

## drag-check

```text
ok   curve rises with the drag and the meter inverts it exactly
ok   the band sits at 0.32..0.78 of the drag
ok   the full range is still vMin..vMax
ok   full power at 0.45 x the short side (phone 175.5 px), at most 200 px (desktop; was 324)
ok   a band as wide as the whole range still gives a rising curve
ok   phone 390x844 Pebble (spawn, side +): orbit window 82 px of 176 (need 60; linear power gave 29 px)
ok   phone 390x844 Pebble (spawn, side -): orbit window 82 px of 176 (need 60; linear power gave 29 px)
ok   phone 390x844 Big Slow (spawn, side +): orbit window 82 px of 176 (need 60; linear power gave 25 px)
ok   phone 390x844 Big Slow (spawn, side -): orbit window 82 px of 176 (need 60; linear power gave 25 px)
ok   phone 390x844 Spinner (spawn, side +): orbit window 82 px of 176 (need 60; linear power gave 29 px)
ok   phone 390x844 Spinner (spawn, side -): orbit window 97 px of 176 (need 60; linear power gave 28 px)
ok   phone 390x844 Double Moon (spawn, side +): orbit window 74 px of 176 (need 60; linear power gave 64 px)
ok   phone 390x844 Double Moon (spawn, side -): orbit window 74 px of 176 (need 60; linear power gave 64 px)
  -   phone 390x844 Newton's Mountain (spawn, side +): no flat orbit at any speed
ok   phone 390x844 Newton's Mountain (spawn, side -): orbit window 80 px of 176 (need 60; linear power gave 20 px)
ok   phone 390x844 Newton's Mountain (summit, side +): orbit window 80 px of 176 (need 60; linear power gave 35 px)
ok   phone 390x844 Newton's Mountain (summit, side -): orbit window 80 px of 176 (need 60; linear power gave 35 px)
ok   desktop 1280x720 Pebble (spawn, side +): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 53 px)
ok   desktop 1280x720 Pebble (spawn, side -): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 53 px)
ok   desktop 1280x720 Big Slow (spawn, side +): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 48 px)
ok   desktop 1280x720 Big Slow (spawn, side -): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 48 px)
ok   desktop 1280x720 Spinner (spawn, side +): orbit window 94 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 53 px)
ok   desktop 1280x720 Spinner (spawn, side -): orbit window 111 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 41 px)
ok   desktop 1280x720 Double Moon (spawn, side +): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 24 px)
  -   desktop 1280x720 Double Moon (spawn, side -): no flat orbit at any speed
  -   desktop 1280x720 Newton's Mountain (spawn, side +): no flat orbit at any speed
ok   desktop 1280x720 Newton's Mountain (spawn, side -): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 38 px)
ok   desktop 1280x720 Newton's Mountain (summit, side +): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 64 px)
ok   desktop 1280x720 Newton's Mountain (summit, side -): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 64 px)
ok   duel reaches play
ok   just threw: cooldown 0.70 s
ok   release early in the reload: no:Reloading…
ok   release in the cooldown is held and thrown 0.44 s later (throw)
ok   a burst of 8 releases in 2 s: 2 thrown (most 2), 2 in the air; throw, no:Reloading…, no:Two in the air: wait
ok   with two up the meter says why: Two in the air: wait
ok   round banner up (1.30 s to GO)
ok   release early in the banner: no:Wait for GO
ok   banner almost over (0.30 s to GO)
ok   release just before GO is thrown on GO (throw)
ok   release while ducking: no:Not while ducking
ok   held throw, then a duck: no:Not while ducking
ok   opening, ball in flight: no:Watch your snowball
ok   796 random releases at 9 fps on every moon: 95 throws, 0 silent (0), none held past 0.4 s (0)
ok   every refusal has a reason; none when a throw is possible
ok   keyboard power near the orbit band: holding ↑ from its middle keeps the orbit 1.7 s at least (need >= 1.2), the band takes 31+ taps (need >= 20; a tap 0.015, held 0.15 a second there): Pebble spawn 1.7 s, 31 taps; Big Slow spawn 1.7 s, 31 taps; Spinner spawn 2.0 s, 37 taps; Double Moon spawn: no band (dashed); Newton's Mountain spawn 1.7 s, 31 taps; Newton's Mountain summit 1.7 s, 31 taps
drag checks ok
```

## perf-check

```text
desktop Pebble             cpu avg 0.36 ms, p95 0.60 ms · draws avg 48, max 53 · alloc/frame game 21.6 KB, render 55.9 KB
desktop Big Slow           cpu avg 0.35 ms, p95 0.56 ms · draws avg 61, max 70 · alloc/frame game 17.5 KB, render 30.9 KB
desktop Spinner            cpu avg 0.20 ms, p95 0.32 ms · draws avg 49, max 58 · alloc/frame game 21.3 KB, render 24.4 KB
desktop Double Moon        cpu avg 0.23 ms, p95 0.49 ms · draws avg 67, max 73 · alloc/frame game 5.8 KB, render 17.7 KB
desktop Newton's Mountain  cpu avg 0.24 ms, p95 0.42 ms · draws avg 58, max 68 · alloc/frame game 33.2 KB, render 32.3 KB
desktop Storm, halo 40     cpu avg 0.65 ms, p95 1.78 ms · draws avg 57, max 72 · alloc/frame game 36.3 KB, render 47.2 KB · halo never under 35 balls
phone   Pebble             cpu avg 0.22 ms, p95 0.37 ms · draws avg 50, max 56 · alloc/frame game 6.8 KB, render 17.5 KB
phone   Big Slow           cpu avg 0.34 ms, p95 0.52 ms · draws avg 64, max 76 · alloc/frame game 9.3 KB, render 20.2 KB
phone   Spinner            cpu avg 0.17 ms, p95 0.24 ms · draws avg 50, max 66 · alloc/frame game 15.1 KB, render 18.6 KB
phone   Double Moon        cpu avg 0.19 ms, p95 0.35 ms · draws avg 70, max 77 · alloc/frame game 14.3 KB, render 20.8 KB
phone   Newton's Mountain  cpu avg 0.31 ms, p95 0.53 ms · draws avg 58, max 68 · alloc/frame game 20.4 KB, render 23.5 KB
phone   Storm, halo 40     cpu avg 0.65 ms, p95 1.88 ms · draws avg 58, max 71 · alloc/frame game 33.8 KB, render 47.1 KB · halo never under 35 balls
     [rts] perf: frame 16.7 ms (60 fps) · p95 16.7 ms · js 1.20 ms · draw calls 50 (max 50) · tris 90k · hitches 0 · pr 1.5
ok   desktop Pebble: the ring sits on Mabel (108 px, 4 px off centre)
ok   desktop Pebble: a throw coming back at you shows the warning by your kid (46 px from your head)
ok   desktop Pebble: letting go clears the marks
ok   desktop Big Slow: the ring sits on Dex (85 px, 3 px off centre)
ok   desktop Big Slow: a throw coming back at you shows the warning by your kid (40 px from your head)
ok   desktop Big Slow: letting go clears the marks
ok   desktop Spinner: the ring sits on Pip (100 px, 3 px off centre)
ok   desktop Spinner: a throw coming back at you shows the warning by your kid (47 px from your head)
ok   desktop Spinner: letting go clears the marks
ok   desktop Double Moon: the ring sits on Pip (87 px, 3 px off centre)
ok   desktop Double Moon: a throw coming back at you shows the warning by your kid (40 px from your head)
ok   desktop Double Moon: letting go clears the marks
ok   desktop Newton's Mountain: the ring sits on Mabel (88 px, 3 px off centre)
ok   desktop Newton's Mountain: letting go clears the marks
ok   phone Pebble: the ring sits on Mabel (74 px, 3 px off centre)
ok   phone Pebble: a throw coming back at you shows the warning by your kid (37 px from your head)
ok   phone Pebble: letting go clears the marks
ok   phone Big Slow: the ring sits on Dex (67 px, 2 px off centre)
ok   phone Big Slow: a throw coming back at you shows the warning by your kid (33 px from your head)
ok   phone Big Slow: letting go clears the marks
ok   phone Spinner: the ring sits on Pip (67 px, 2 px off centre)
ok   phone Spinner: a throw coming back at you shows the warning by your kid (34 px from your head)
ok   phone Spinner: letting go clears the marks
ok   phone Double Moon: the ring sits on Pip (67 px, 2 px off centre)
ok   phone Double Moon: a throw coming back at you shows the warning by your kid (32 px from your head)
ok   phone Double Moon: letting go clears the marks
ok   phone Newton's Mountain: the ring sits on Mabel (67 px, 2 px off centre)
ok   phone Newton's Mountain: letting go clears the marks
budget: cpu avg <=2.5 ms, p95 <= 5 ms, draws <= 100, alloc/frame <= 128 KB
perf checks ok
```

## ring-check

```text
ok   Pebble: clean start true, 6/6 rose, halo from r 14.3 over kids' tops at 12.8, hits under it (walking, hopping) 0, halo kept true, a knock bursts it true
ok   Big Slow: clean start true, 6/6 rose, halo from r 17.4 over kids' tops at 15.8, hits under it (walking, hopping) 0, halo kept true, a knock bursts it true
ok   Spinner: clean start true, 6/6 rose, halo from r 14.3 over kids' tops at 12.8, hits under it (walking, hopping) 0, halo kept true, a knock bursts it true
ok   Double Moon: clean start true, 2/2 rose, halo from r 19.9 over kids' tops at 18.3, hits under it (walking, hopping) 0, halo kept true, a knock bursts it true
ok   Newton's Mountain: clean start true, 6/6 rose, halo from r 19.4 over kids' tops at 17.8, hits under it (walking, hopping) 0, halo kept true, a knock bursts it true
ok   Pebble: jumps that bring a halo ball down: 0 balls 0%, 4 balls 30%, 8 balls 46%, 12 balls 65%; hops into 12: 0% (a full halo of 8: need >= 30%)
ok   Big Slow: jumps that bring a halo ball down: 0 balls 0%, 4 balls 31%, 8 balls 44%, 12 balls 55%; hops into 12: 0% (a full halo of 8: need >= 30%)
ok   Spinner: jumps that bring a halo ball down: 0 balls 0%, 4 balls 26%, 8 balls 49%, 12 balls 62%; hops into 12: 0% (a full halo of 8: need >= 30%)
info Double Moon: from the spawn (the halo circles the pair, out of reach but on the moons' outer sides) 0 balls 0%, 4 balls 0%, 8 balls 0%, 12 balls 0%; hops into 12: 0%
ok   Newton's Mountain: from the lowlands 0 balls 0%, 4 balls 0%, 8 balls 0%, 12 balls 0%; hops into 12: 0%; from the summit, 8 balls 58% (need >= 30%)
ok   Pebble             a kid who never leaves the ground (12 duels, 31 rounds decided, halo up to 5): hit by a ball from the halo 0 times, rounds lost to the halo 0, frames off the ground 0
ok   Big Slow           a kid who never leaves the ground (12 duels, 26 rounds decided, halo up to 7): hit by a ball from the halo 0 times, rounds lost to the halo 0, frames off the ground 0
ok   Spinner            a kid who never leaves the ground (12 duels, 30 rounds decided, halo up to 6): hit by a ball from the halo 0 times, rounds lost to the halo 0, frames off the ground 0
ok   Double Moon        a kid who never leaves the ground (12 duels, 27 rounds decided, halo up to 5): hit by a ball from the halo 0 times, rounds lost to the halo 0, frames off the ground 0
ok   Newton's Mountain  a kid who never leaves the ground (12 duels, 29 rounds decided, halo up to 5): hit by a ball from the halo 0 times, rounds lost to the halo 0, frames off the ground 0
ok   Double Moon: a throw that laps one moon rises into the halo (side 1, 4 deg, at 15.5: 1.15 and 0.96 laps round the moons, 0.93 round the pair)
ok   Pebble             round 1 has no halo (most in it 0; 199 balls that got round puffed away); halo at round 2's start median 1
ok   Pebble             novice: halo after two rounds 2,3,5,0,2,2,0,1,0,1,3,4,2,3,1,1,4,1,0,2,2,5,0,1,0,4,6,3,2,0,4,3,0,4,3,6,2,4,1,2,1,4,0,4,0,4,0,3,2,1,4,1,0,0,6,6,3,3,3,7 (median 2, need >= 1), peak 12, player won 49/60, bot throws in orbit 338/934, Around the World 1; halo at round 2's start median 1
info                    bots:   halo after two rounds 1,3,0,1,3,0,3,0,1,1,3,0,0,0,1,3,1,1,1,1,1,1,3,1,2,0,1,1,1,2 (median 1), peak 5, Around the World 3
ok   Big Slow           round 1 has no halo (most in it 0; 349 balls that got round puffed away); halo at round 2's start median 1
ok   Big Slow           novice: halo after two rounds 5,7,5,8,6,8,4,1,7,3,6,5,6,4,4,3,5,7,5,6,7,10,6,7,3,5,8,7,6,9,5,5,5,7,4,5,5,5,6,3,6,6,4,7,6,5,7,8,7,6,5,3,7,6,6,6,7,10,4,11 (median 6, need >= 5), peak 12, player won 31/60, bot throws in orbit 943/1918, Around the World 9; halo at round 2's start median 1
info                    bots:   halo after two rounds 7,6,7,10,7,4,7,4,7,4,9,8,7,10,8,7,11,4,5,9,8,2,4,8,4,6,4,8,5,11 (median 7), peak 12, Around the World 9
ok   Spinner            round 1 has no halo (most in it 0; 319 balls that got round puffed away); halo at round 2's start median 1
ok   Spinner            novice: halo after two rounds 5,7,9,3,5,5,5,2,1,7,4,2,4,6,3,9,1,7,6,2,4,5,5,6,4,3,9,7,9,7,0,3,6,9,2,4,3,1,3,6,8,6,2,6,9,2,7,3,2,9,2,6,10,4,5,5,3,2,3,3 (median 5, need >= 3), peak 12, player won 23/60, bot throws in orbit 875/1221, Around the World 26; halo at round 2's start median 1
info                    bots:   halo after two rounds 1,4,1,3,5,2,5,4,3,5,0,4,3,4,5,4,1,4,3,4,7,4,7,2,5,2,2,3,4,2 (median 4), peak 9, Around the World 19
ok   Double Moon        round 1 has no halo (most in it 0; 108 balls that got round puffed away); halo at round 2's start median 2
ok   Double Moon        novice: halo after two rounds 3,3,4,3,2,6,4,7,4,3,4,3,5,4,5,4,3,6,4,5,3,5,6,4,5,3,2,8,6,5,10,5,5,6,6,4,4,3,4,3,4,2,7,4,4,7,5,3,5,3,4,2,3,5,7,8,4,4,2,4 (median 4, need >= 3), peak 12, player won 13/60, bot throws in orbit 981/1848, Around the World 2; halo at round 2's start median 2
info                    bots:   halo after two rounds 4,5,6,7,6,4,6,6,5,7,7,4,5,4,4,4,5,5,6,4,6,4,3,4,8,6,2,3,2,7 (median 5), peak 12, Around the World 1
ok   Newton's Mountain  round 1 has no halo (most in it 0; 191 balls that got round puffed away); halo at round 2's start median 1
ok   Newton's Mountain  novice: halo after two rounds 4,3,4,2,3,8,4,7,3,6,7,5,3,4,3,3,5,3,3,5,3,8,5,4,7,8,7,3,3,5,3,6,5,1,3,6,3,1,9,4,8,5,6,3,3,7,3,3,2,5,4,5,6,3,5,8,4,5,7,3 (median 4, need >= 3), peak 12, player won 25/60, bot throws in orbit 721/1404, Around the World 6; halo at round 2's start median 1
info                    bots:   halo after two rounds 3,2,4,3,3,2,3,4,2,4,1,7,2,4,3,4,2,4,2,2,4,3,4,6,2,5,5,3,5,6 (median 3), peak 8, Around the World 0
ok   #33's targets: a ring of 6+ at some point on 5 of 5 moons (need 3)
ok   novice duels that reach round 3 with a halo drop, on the moons with dares: 63/147 (43%, need >= 30%; per moon Pebble 1/24 (no dares), Big Slow 23/42, Spinner 14/38, Double Moon 5/30, Newton's Mountain 21/37)
ok   balls that got round once rose into the halo mid-round: 1042
ok   rounds with a halo of 8+: 72, median 19 s, time-outs 3 (other rounds: 1070, median 15 s, time-outs 19); halo drops 87
ok   the results card's Ring count is the halo in the sky at the end: every duel
ok   longest stretch of play without a throw: 5.9 s (the bots break a 5 s stall; need <= 6)
ok   the halo holds: balls lost from it other than by a knock-down or the cap: 0 (knock-downs 538)
ok   ring never above 12: ok
ok   hits during the banner, or by a carried-over ball in the first 1.5 s after GO: 0
ok   duels that started with balls left over: 0
the ring builds up
```

## film-check

```text
ok   the cut: S1 0-4 s, S2 4-14 s, S11 14-24 s, S5 24-30 s, S6 30-34 s, S7 34-40 s, S8 40-48 s, S13 48-54 s, S12 54-58 s, S9 58-62 s, S14 62-68 s, S15 68-72 s, S10 72-77 s (77 s)
ok   S1 Dawn on Pebble: 120 frames = 4 s x 30
ok   S1: the clock stays at 1x, no label
ok   S1: the same take twice (seeded), camera always finite
ok   S1: at most 0 in the halo, 0 in the ring on any frame (a duel's cap of 12, not raised)
ok   S1: marks none
ok   S1: framing ok (kid, sunIn, sunUp)
ok   S1: 0 knock-outs, want 0
ok   S2 Return to Sender: 300 frames = 10 s x 30
ok   S2: the clock runs off 1x on 37 frames (1.00x..4.00x), each labelled
ok   S2: the same take twice (seeded), camera always finite
ok   S2: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S2: marks throw 45 (scripted 45), hit 180 (scripted 180)
ok   S2: framing ok (head, kid, wholeMoon, noCloseUp, stampClear)
ok   S2: 1 knock-out (player, RETURN TO SENDER, frame 180), want 1
ok   S11 A real duel: 300 frames = 10 s x 30
ok   S11: the clock stays at 1x, no label
ok   S11: the same take twice (seeded), camera always finite
ok   S11: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S11: marks release 66 (scripted 66), hit 133 (scripted 133), go 259 (scripted 259)
ok   S11: framing ok (player, Mabel, meterClear)
ok   S11: 1 knock-out (Mabel, plain, frame 133), want 1
ok   S5 Big Slow: 180 frames = 6 s x 30
ok   S5: the clock stays at 1x, no label
ok   S5: the same take twice (seeded), camera always finite
ok   S5: at most 0 in the halo, 0 in the ring on any frame (a duel's cap of 12, not raised)
ok   S5: marks throw 39 (scripted 39)
ok   S5: framing ok (mabel)
ok   S5: 0 knock-outs, want 0
ok   S6 Spinner: 120 frames = 4 s x 30
ok   S6: the clock stays at 1x, no label
ok   S6: the same take twice (seeded), camera always finite
ok   S6: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S6: marks throw 18 (scripted 18), throw2 48 (scripted 48)
ok   S6: framing ok (kid, with)
ok   S6: 0 knock-outs, want 0
ok   S7 Double Moon: 180 frames = 6 s x 30
ok   S7: the clock stays at 1x, no label
ok   S7: the same take twice (seeded), camera always finite
ok   S7: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S7: marks throw 24 (scripted 24)
ok   S7: framing ok (player, Pip, Dex, ball)
ok   S7: 0 knock-outs, want 0
ok   S8 The halo: 240 frames = 8 s x 30
ok   S8: the clock stays at 1x, no label
ok   S8: the same take twice (seeded), camera always finite
ok   S8: at most 6 in the halo, 6 in the ring on any frame (a duel's cap of 12, not raised)
ok   S8: marks peak 120 (scripted 120)
ok   S8: framing ok (player, Mabel, halo)
ok   S13 Around the World: 180 frames = 6 s x 30
ok   S13: the clock runs off 1x on 107 frames (0.30x..4.00x), each labelled
ok   S13: the same take twice (seeded), camera always finite
ok   S13: at most 0 in the halo, 3 in the ring on any frame (a duel's cap of 12, not raised)
ok   S13: marks hit 120 (scripted 120)
ok   S13: framing ok (mabel, ring)
ok   S12 Results: 120 frames = 4 s x 30
ok   S12: the clock stays at 1x, no label
ok   S12: the same take twice (seeded), camera always finite
ok   S12: at most 2 in the halo, 2 in the ring on any frame (a duel's cap of 12, not raised)
ok   S12: marks card 24 (scripted 24)
ok   S12: framing ok (player, Mabel, halo)
ok   S12: 0 knock-outs, want 0
ok   S9 Newton's Mountain: 120 frames = 4 s x 30
ok   S9: the clock runs off 1x on 58 frames (1.00x..4.00x), each labelled
ok   S9: the same take twice (seeded), camera always finite
ok   S9: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S9: marks throw 18 (scripted 18)
ok   S9: framing ok (kid)
ok   S9: 0 knock-outs, want 0
ok   S14 Snowball Storm: 180 frames = 6 s x 30
ok   S14: the clock stays at 1x, no label
ok   S14: the same take twice (seeded), camera always finite
ok   S14: at most 25 in the halo, 29 in the ring on any frame (Snowball Storm's cap of 40, not raised)
ok   S14: marks hit 120 (scripted 120)
ok   S14: framing ok (koKid, low, haloIn)
ok   S15 Duel a friend: 120 frames = 4 s x 30
ok   S15: the clock stays at 1x, no label
ok   S15: the same take twice (seeded), camera always finite
ok   S15: at most 0 in the halo, 1 in the ring on any frame (a duel's cap of 12, not raised)
ok   S15: marks hit 60 (scripted 60)
ok   S15: framing ok (low, P1, P2)
ok   S10 End: 150 frames = 5 s x 30
ok   S10: the clock stays at 1x, no label
ok   S10: the same take twice (seeded), camera always finite
ok   S10: at most 6 in the halo, 6 in the ring on any frame (a duel's cap of 12, not raised)
ok   S10: marks title 63 (scripted 63)
ok   S10: framing ok (kid, halo)
ok   S10: 0 knock-outs, want 0
ok   S2: the kid's own ball, all the way round (0.99 laps), into the back of the head (RETURN TO SENDER), pratfall
ok   S2: 15 frames at 4x round the far side, none slower than 1x (slowest 1.00x), the return at 1x; the bonk on frame 180, 10.00 s into the film
ok   S2: the small stamp (small, 193 px tall at 1080p; S13's big trick t-atw 382 px) slams in 0.35 s after the bonk, 64% down
ok   the film's only slow motion is S13's (shots with a frame under 1x: S13)
ok   the first frame (S1) is the kid on the moon
ok   S11: a real duel (game rules, nobody locked, Mabel's bot throws 1 times)
ok   S11: the drag is held 48 frames; for its last 15 the preview orbits and the target ring is on Mabel
ok   S11: the meter's fill (0.35) sits in its orbit band [0.32, 0.78]
ok   S11: the player's throw meets Mabel from behind on frame 133 (scripted 133)
ok   S11: score 1:0 on the hit, round 2's GO on frame 259 (1.4 s before the cut)
ok   S11: the game's stamps for the round: GOTCHA! @133, ROUND 2 @220, GO! @259
ok   S5: Mabel's lob is in the air 3.9 s
ok   S6: two throws from the same spot at the same speed: with the spin it orbits, against it it drops
ok   S7: Dex ducks under the figure-eight (frame 113) and says so
ok   S7: the trail loops round both moons
ok   S8: a real duel on Pebble (normal cap, nobody immune), round 3 starts on the hit (frame 120): 3 balls rise together, 6 in the halo at the end
ok   S13: a real duel on Pebble (seed 2581, the game's rules, nobody locked, no knock-out before the one it is about)
ok   S13: the player's throw (frame 15) goes 1.08 of the way round and meets Mabel from behind (AROUND THE WORLD) on frame 120
ok   S13: the hit 52.00 s into the film, its stamp AROUND THE WORLD @120
ok   S13: slow motion (0.3x) for the last 20 frames into the hit, 26 frames at 4x round the far side
ok   S13: the clock only changes how fast it plays: at 1x the same duel has the same hit, 21.87 s in (the take's at 21.850 s of it)
ok   S13: the camera rides with the ball for 46 frames (1.1-2.6 s), from behind it, the moon turning 4.47 rad under it
ok   S13 is not S2's picture: slowest 0.30x (S2 no slower than 1.00x), the lap in Mabel's green (#3fbf7f, S2's #8fd8ff), AROUND THE WORLD (S2 RETURN TO SENDER), a burst of 110 on the hit
ok   S9: from the summit, past Pip (frame 54) and back over the summit (frame 84)
ok   S12: the end of S13's duel (seed 2581): WON 2:0 on frame 1038 of it; README.md's S12 row names S13's duel true
ok   S12: README.md says "a win (2:0", the card says WON 2:0
ok   S12: the card's Around the World is 1 (S13's hit is one of them: 1 in its duel)
ok   S12: the card's Ring is 2, the halo the duel ends with (on screen 2 as the card comes up, 2 at the cut)
ok   S10: the moon wears the halo S8's duel built (6, its Ring 6), nothing else in the sky, the title arc is up
ok   S14: a real Snowball Storm (seed 428, storm.js's rules and cap of 40, nobody locked, no script), wave 9, 3 bots on the moon
ok   S14: Mabel goes down on frame 120 (scripted 120), +2 at combo x2, under a halo of 25 (a duel's cap is 12, the storm's 40; most on any frame 25), 21 points
ok   S14: low on the snow by Mabel, who is down (flat) from frame 120 to the cut; 25 of the halo's 25 balls go by within 7 units of the lens in the picture (want >= 10; fov 58)
ok   S14: the take is 127.5 s into the storm; played straight, it has the same knock-out 131.53 s in
ok   S14: the storm's music for a halo of 25 (A, full storm), as the game plays it
ok   S15: a real Duel a friend on Spinner (seed 206): P1 and P2, both human, no bot of the game's own
ok   S15: P1's throw knocks P2 out on frame 60 (scripted 60)
ok   S15: P2 @8, P2 @56, P1 @56, each traced in its player's colour (true); the hitting ball in the picture 3 of its 3 frames in the air; the kids at least 36% of the frame tall
ok   S15: the take is 10.9 s into the duel; played straight, the same hit 12.93 s in
ok   S13: the label reads 4x on 28 of its 36 sped-up frames (need half); README.md's S13 row says 4x and 0.3x: true
ok   every cut on a downbeat: 0, 4, 14, 24, 30, 34, 40, 48, 54, 58, 62, 68, 72 s (bar 2 s)
ok   S8's hit at 44 s is a downbeat
ok   S2's hit at 10 s is a downbeat
ok   S13's hit at 52 s is a downbeat
ok   S14's hit at 66 s is a downbeat
ok   S15's hit at 70 s is a downbeat
ok   music louder than in game (0.42 vs 0.22)
ok   S1: music from frame 0 (a bar line) to the end in title, 1 effect cues
ok   S2: music from frame 0 (a bar line) to the end in pebble, 140 effect cues
ok   S11: music from frame 0 (a bar line) to the end in pebble, 117 effect cues
ok   S5: music from frame 0 (a bar line) to the end in bigslow, 122 effect cues
ok   S6: music from frame 0 (a bar line) to the end in spinner, 102 effect cues
ok   S7: music from frame 0 (a bar line) to the end in double, 154 effect cues
ok   S8: music from frame 0 (a bar line) to the end in pebble, 129 effect cues
ok   S13: music from frame 0 (a bar line) to the end in pebble, 190 effect cues
ok   S12: music from frame 0 (a bar line) to the end in pebble, 1 effect cues
ok   S9: music from frame 0 (a bar line) to the end in mountain, 100 effect cues
ok   S14: music from frame 0 (a bar line) to the end in storm, 135 effect cues
ok   S15: music from frame 0 (a bar line) to the end in spinner, 128 effect cues
ok   S10: music from frame 0 (a bar line) to the end in title, 2 effect cues
ok   S2: the bonk on the hit frame, the sting, the stamp chord with the stamp
ok   S13: the bonk and the AROUND THE WORLD sting on the hit frame
ok   S11: the bonk on Mabel's hit frame, 2 throws heard
ok   S8: the sting on the music hit
ok   S2: the throw, then the ball whistles as it flies
[rts] film ready: S1 "Dawn on Pebble" 120 frames at 30 fps
ok   ?film=S1: the speed label never shown (1x throughout)
ok   ?film=S1: a clean feed on all 120 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S1: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S1: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (20 voices)
[rts] film ready: S2 "Return to Sender" 300 frames at 30 fps
ok   ?film=S2: the speed label on the page while the clock is off 1x (1.1x 1.2x 1.5x 1.8x 2x 3x 4x)
ok   ?film=S2: the last stamp on the page is "RETURN TO SENDER" (#stamp.small), 64%
ok   ?film=S2: a clean feed on all 300 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S2: __film.frame(0..299) = 300 frames, an earlier frame is refused
ok   ?film=S2: __film.audio gives a 10 s WAV, 480000 samples at 48000 Hz (91 voices)
[rts] film ready: S11 "A real duel" 300 frames at 30 fps
ok   ?film=S11: the speed label never shown (1x throughout)
ok   ?film=S11: the last stamp on the page is "GO!" (#stamp.info), at its CSS height
ok   ?film=S11: the game's own HUD: ui.js's UI, render.js's tags, chevron, edge arrows and aim marks (none replaced by film.js)
ok   ?film=S11: while the drag is held the meter shows (orbit) and the target ring lights on Mabel; both go on the release
ok   ?film=S11: the score reads 0:0 before the hit, 1:0 on it and to the end
ok   ?film=S11: the round timer runs (60 .. 56), hides between rounds, back at 60 on GO
ok   ?film=S11: __film.frame(0..299) = 300 frames, an earlier frame is refused
ok   ?film=S11: __film.audio gives a 10 s WAV, 480000 samples at 48000 Hz (96 voices)
[rts] film ready: S5 "Big Slow" 180 frames at 30 fps
ok   ?film=S5: the speed label never shown (1x throughout)
ok   ?film=S5: a clean feed on all 180 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S5: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S5: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (47 voices)
[rts] film ready: S6 "Spinner" 120 frames at 30 fps
ok   ?film=S6: the speed label never shown (1x throughout)
ok   ?film=S6: a clean feed on all 120 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S6: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S6: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (48 voices)
[rts] film ready: S7 "Double Moon" 180 frames at 30 fps
ok   ?film=S7: the speed label never shown (1x throughout)
ok   ?film=S7: a clean feed on all 180 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S7: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S7: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (64 voices)
[rts] film ready: S8 "The halo" 240 frames at 30 fps
ok   ?film=S8: the speed label never shown (1x throughout)
ok   ?film=S8: a clean feed on all 240 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S8: __film.frame(0..239) = 240 frames, an earlier frame is refused
ok   ?film=S8: __film.audio gives a 8 s WAV, 384000 samples at 48000 Hz (95 voices)
[rts] film ready: S13 "Around the World" 180 frames at 30 fps
ok   ?film=S13: the speed label on the page while the clock is off 1x (1.2x 1.8x 3x 4x 0.91x 0.82x 0.71x 0.59x 0.48x 0.39x 0.32x 0.3x 0.31x 0.35x 0.43x 0.54x 0.65x 0.76x 0.87x 0.95x)
ok   ?film=S13: the last stamp on the page is "AROUND THE WORLD" (#stamp.big trick t-atw), at its CSS height
ok   ?film=S13: a clean feed on all 180 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S13: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S13: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (78 voices)
[rts] film ready: S12 "Results" 120 frames at 30 fps
ok   ?film=S12: the speed label never shown (1x throughout)
ok   ?film=S12: ui.js's results card comes up on frame 24 (WON 2:0), Ring 2 = the halo on screen (2)
ok   ?film=S12: the card is drawn at x1.125 (50% of the frame height, as on a phone; 50% 50% 50% 50% at 1080p, 1440p, 4K, short card)
ok   ?film=S12: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S12: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (47 voices)
[rts] film ready: S9 "Newton's Mountain" 120 frames at 30 fps
ok   ?film=S9: the speed label on the page while the clock is off 1x (1.1x 1.2x 1.5x 1.8x 2x 3x 4x 1.3x)
ok   ?film=S9: a clean feed on all 120 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S9: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S9: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (51 voices)
[rts] film ready: S14 "Snowball Storm" 180 frames at 30 fps
ok   ?film=S14: the speed label never shown (1x throughout)
ok   ?film=S14: a clean feed on all 180 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S14: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S14: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (69 voices)
[rts] film ready: S15 "Duel a friend" 120 frames at 30 fps
ok   ?film=S15: the speed label never shown (1x throughout)
ok   ?film=S15: a clean feed on all 120 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S15: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S15: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (52 voices)
[rts] film ready: S10 "End" 150 frames at 30 fps
ok   ?film=S10: the speed label never shown (1x throughout)
ok   ?film=S10: RETURN TO SENDER up from frame 63; for the last 2.5 s fully up and in the picture, its letters 9.2% of the frame height (100 px at 1080p, want >= 9%), "free in your browser" under it at 3.3% (36 px)
ok   ?film=S10: the title is models.js's title arc at film size (texture 4124x773)
ok   ?film=S10: a clean feed on all 150 frames (no score, timer, meter, card or banner; no tag, chevron, edge arrow, preview or target ring)
ok   ?film=S10: __film.frame(0..149) = 150 frames, an earlier frame is refused
ok   ?film=S10: __film.audio gives a 5 s WAV, 240000 samples at 48000 Hz (46 voices)
[rts] film: no shot "S99" (shots: S1, S2, S11, S5, S6, S7, S8, S13, S12, S9, S14, S15, S10)
ok   ?film=S99: not ready, says there is no such shot
film checks ok
```

## ui-check

```text
ok   #title-ui is visibility: hidden unless .show (got hidden / visible)
ok   #title-ui is display: none unless .show (got none / grid)
ok   the title UI is hidden on the start frame (fade out 0.00 s, animation none)
ok   no other rule changes the title UI's fade
ok   UI.title(false) drops #title-ui.show and body.on-title at once
ok   startFromTitle hides the title UI itself (not a frame later)
ok   TIME uses the banner stamp (kind: info)
ok   ROUND N and GO! use the corner banner, not the big stamp (ROUND, GO!)
ok   the corner banner is opaque, small (clamp(12px, 2vmin, 16px)) and pinned top-left
ok   the banner has an opaque plate and outlined letters (background #0b1433, stroke .05em #0b1433)
ok   the title's Newton line dates the figure right: "Newton's cannonball (A Treatise of the System of the World, 1728): throw it fast enough and it falls around the world forever."
ok   opening: the nudge comes 4 s after the hint (none before), goes with the throw; after the miss ("A bit harder, and flatter") the nudge comes 4.02 s on
ok   opening nudge on screen: meter up with the band at 32.0% and the hand (true, placed true); off with the throw; wired in main.js
ok   the meter shows the reload and the 2 balls in the air (busy true, ready true)
ok   the power meter is gone on the frame after a release (hidden true; main.js calls meterDone on a throw, a held release and a key throw: true)
ok   score on the hit frame: own return ends the round in the same update (hit trick state roundEnd); a bot's own return on Big Slow hollows its dot at once (true)
ok   a press on the play field skips the name card (input.onPress)
ok   the keyboard aim runs through the round banner, its release through the release queue
ok   skip, then a key release just before GO: card skipped true, banner with your kid free true, held then throw at GO
ok   the drag that skipped the card, let go 1.02 s before GO: held, then throw 0 frames after GO (any other release then: no "Wait for GO"); wired in main.js true
ok   P, or Esc when not key-aiming, pauses; a paused frame updates nothing
ok   phones get a pause button beside mute, and a paused overlay
ok   the ring reads "ring N" (true); its first showing explains it for 4.5 s (true, "snowballs still in orbit: the halo" shown), not before (true) nor in a later session (true)
ok   phone top row: score and ring line clear of the edges and the icons at 360-430 px (96 layouts); icons stack up to 600 px (true); the ring line wraps between them (calc(100vw - 128px))
ok   title lines on a dark plate in white, keys in words: "Keyboard: A and D (or Left and Right) walk · W or Up jumps · S or Down ducks · hold F to aim, the arrow keys adjust, let go to throw · P pauses"
ok   a duck button on touch screens: held ducks (true), let go stands (true); beside jump at 192..256 px on a 360 px phone, clear of the other buttons and the meter
ok   results card: each side's points in plain rows that add up to the score, over 20 seeded duels (rows seen: You hit them; They hit you; The halo fell on them)
ok   one hint at a time: through the opening (bot's demo true, up to 1 in orbit) the ring shown is at most 0; its line with a hint up: waits, once the hint goes: shown, a new hint ends it: true; main.js shows ringOf true
ok   the title has "Snowball Storm" beside the start button (true), wrapping on a narrow phone, and a line for the storm best
ok   one click on it starts a storm: the button calls onStorm (1), main.js hides the title and starts it, wave 1 under way (roundStart)
ok   the title shows the storm best ("Storm best: 12 points, wave 5"), nothing before the first storm
ok   the storm HUD: points, combo and mittens in the score's place, the halo in the timer's (true); main.js draws it every frame
ok   the storm row at its widest is 7.17 em (STORM_EM 7.6, the score's 9.5); on desktop and phones it and the halo line fit
ok   the title has a "Duel a friend" button
ok   it is hidden on touch-only screens (body.no-keys #duel: display none)
ok   body.no-keys on a phone true, a laptop false, a touch laptop false
ok   the controls card fits 1280x720 without scrolling (600 x ~418 px, room 1248 x 688)
ok   each key row reads in at most 2 lines in its column (272 px wide; longest 2)
ok   it sits clear of the corner icons (none under it)
ok   the card names every moon (true), both players and all their keys (true), the picked moon pressed (true)
ok   DUCK! cue for your own return (1.6 s look-ahead, need >= 1 s): Pebble: DUCK! 1.60 s before the hit, ducked 0.6 s late: cleared; Big Slow: DUCK! 1.60 s before the hit, ducked 0.6 s late: cleared; Snowball Storm: DUCK! 1.60 s before the hit, ducked 0.6 s late: cleared; none in the opening (true); shows "DUCK!" with "press S or ↓" (touch "hold ▼ button"): true, hides true; wired in main.js true, on a run's moons and in the storm only true
ok   the ring readout and its halo line wait for round 2: round 1 with 1 in orbit shows 0; round 2 shows 1 of 1; Snowball Storm 1, Duel a friend 1 from round 1
ok   DUCK! on Pebble, big and just past your kid, never over it: 1280x720: 1.60 s ahead, 225x86 px, at most 6 px off the kid (need <= 24), on the kid, far off it or off the screen on 0 of 96 frames; 390x844: 1.60 s ahead, 158x64 px, at most 6 px off the kid (need <= 24), on the kid, far off it or off the screen on 0 of 96 frames; style.css matches duckCueBox (true)
ok   the dots' legend "white lands · blue orbits · red flies off" under the meter until your first orbit (css true, main.js true): 1280x720 464..816 x 681..703; 390x844 touch 19..371 x 694..716; 360x780 touch 4..356 x 630..652; 844x390 touch 246..598 x 240..262
ok   legend class true; paused hides the aim hint true; title UI under the Duel a friend card true; tagline tap starts true; storm banner off the night true; free own return stamps "FREE ON PEBBLE" / "FIRST ONE’S FREE" and the card's row "Own returns, no point to them" true
ok   the target ring is a ring with a dot in the middle, no ticks (RingGeometry, RingGeometry, CircleGeometry, CircleGeometry)
ok   a free own return's line: Pebble "Free on Pebble: get up!", Big Slow "First one’s free: get up!", the storm "First one’s free: get up!"; one that scores: "Round over"
ok   the target ring keeps off the targeted bot's name tag on every moon: 1280x720: the tag over the ring on 0 of 45 frames with its tag (45 with the ring); 390x844: the tag over the ring on 0 of 45 frames with its tag (45 with the ring)
ui checks ok
```

## storm-check

```text
ok   a storm starts at once on wave 1: Mabel, 3 mittens (state roundStart)
ok   the storm's halo cap is 40 (a duel's 12)
ok   bots join one by one: per wave 1, 1, 2, 2, 3, 3, 3, 3
ok   in order, a new hat (*) from the second go: Mabel Dex Pip Mabel* Dex* Pip* Mabel* Dex* Pip* Mabel* Dex* Pip*
ok   12 bots down in 6 waves, 12 points at combo 1
ok   second-go hats come from HATS
ok   an Around the World knockout raises the combo first: x2, 2 points
ok   a snowball on you costs a mitten (2 left) and the combo (x1)
ok   the storm's first own return is free (first: knocked down, 3 mittens, play), the next costs a mitten (null, 2 left)
novice: survived median 93 s (56-144), score median 3 (best 11), knocked out the first bot in 28/30, wave median 3, halo peak median 11.5 (most 21), best combo x2
strong: survived median 92 s (49-169), score median 7 (best 20), knocked out the first bot in 30/30, wave median 5, halo peak median 11 (most 19), best combo x2
ok   a novice survives a median 93 s (need >= 60)
ok   a novice knocks out the first bot in 93% of storms (need >= 50%)
ok   a strong player scores more than a novice: median 7 vs 3
ok   balls in orbit never above the storm's cap: most 24 (cap 40)
ok   the halo grows past a duel's cap of 12 (strong player's most 19)
ok   no wave or life starts with a smaller halo than the last one ended with (0 storms did)
ok   every storm ends (or reaches the time limit)
ok   the end card's halo is the biggest the HUD showed, and it doesn't grow after the end (0 storms off)
ok   the music builds with the halo: 0+ balls 84 bpm, 8 bells > 4+ balls 88 bpm, 21 bells > 9+ balls 94 bpm, 21 bells, sleigh bells > 15+ balls 104 bpm, 21 bells, sleigh bells
ok   the storm starts on the first stage, and one halo count is one tune
ok   the storm best is saved locally and only a higher score replaces it; a 0 never is (true)
ok   a first storm that scores 0 is no new best (0 points, isBest false)
ok   the run starts a storm in one call (storm, roundStart)
ok   a storm's end is saved as the best when it beats it (0 points, best 5)
ok   night look: ball vs sky >= 15.8:1, preview >= 5.2:1
ok   night look: parkas and hats vs sky >= 4.6:1
ok   night look: parkas vs snow as readable as Pebble
ok   every bot comes to the storm (mabel, dex, pip)
ok   desktop: wave 5, all 4 kids on screen (4)
ok   desktop: the 40-ball halo is drawn instanced (40 instances, no trails)
ok   desktop: 40 of 40 halo balls in the frame
ok   phone: wave 5, all 4 kids on screen (4)
ok   phone: the 40-ball halo is drawn instanced (40 instances, no trails)
ok   phone: 40 of 40 halo balls in the frame
storm checks ok
```

## versus-check

```text
ok   P1 and P2 share no key (none)
ok   neither aims on the solo aim keys F/J (none)
ok   P1 aims on Space, P2 on Enter
ok   P1's controls card names its own keys (A D W S hold Space: A D angle, W S power let go of Space drag back with the mouse) and not P2's
ok   P2's controls card names its own keys (← → ↑ ↓ hold Enter: ← → angle, ↑ ↓ power let go of Enter) and not P1's
ok   Pebble: two human kids (P1 the player, P2 in the bot's place), no bots driven
ok   Big Slow: two human kids (P1 the player, P2 in the bot's place), no bots driven
ok   Spinner: two human kids (P1 the player, P2 in the bot's place), no bots driven
ok   Double Moon: two human kids (P1 the player, P2 in the bot's place), no bots driven
ok   Newton's Mountain: two human kids (P1 the player, P2 in the bot's place), no bots driven
ok   W jumps P1 only (P1 up 2.41, P2 0.00)
ok   ↑ jumps P2 only (P2 up 2.41, P1 0.00)
ok   S ducks P1 only, ↓ ducks P2 only (S: true,false, ↓: false,true)
ok   D walks P1 only, ← walks P2 only (D: -0.256,0.000, ←: -0.004,0.256)
ok   Space and Enter held: both aim at once, neither walks
ok   letting go throws each one's own ball, both in the air (1 + 1)
ok   P1 straight again: still reloading, no throw
ok   each has at most 2 in the air (P1 peaked at 2)
ok   P1's keyboard throw knocks P2 out: P1 scores (1:0)
ok   P2's keyboard throw knocks P1 out: P2 scores (1:1)
ok   every hit names a player (tricks: none)
ok   the results card's rematch starts the same duel again at 0:0
  Pebble             seed 1: 2:1 in 3 rounds, P1 wins, throws 9/7
  Pebble             seed 2: 1:2 in 3 rounds, P2 wins, throws 6/11
  Pebble             seed 3: 1:2 in 3 rounds, P2 wins, throws 4/7
  Big Slow           seed 1: 1:2 in 3 rounds, P2 wins, throws 15/24
  Big Slow           seed 2: 0:2 in 2 rounds, P2 wins, throws 5/4
  Big Slow           seed 3: 0:2 in 2 rounds, P2 wins, throws 5/6
  Spinner            seed 1: 1:2 in 3 rounds, P2 wins, throws 6/10
  Spinner            seed 2: 2:0 in 2 rounds, P1 wins, throws 4/4
  Spinner            seed 3: 0:2 in 2 rounds, P2 wins, throws 6/5
  Double Moon        seed 1: 2:1 in 3 rounds, P1 wins, throws 33/23
  Double Moon        seed 2: 0:2 in 3 rounds, P2 wins, throws 26/23
  Double Moon        seed 3: 2:1 in 3 rounds, P1 wins, throws 21/20
  Newton's Mountain  seed 1: 1:2 in 3 rounds, P2 wins, throws 21/19
  Newton's Mountain  seed 2: 0:2 in 3 rounds, P2 wins, throws 22/23
  Newton's Mountain  seed 3: 1:2 in 4 rounds, P2 wins, throws 50/35
ok   a whole best of 3 finishes on every moon (15 seeded duels)
ok   main.js gives each player a Pad
ok   the title has a Duel button; it opens the controls card, which starts the duel
ok   Pebble: the camera holds still (roll off by 0.000 rad) and both kids stay on screen whole (0 misses in 469 frames)
ok   Pebble: both previews drawn at once (60 frames), outlined in each player's parka (true)
ok   Pebble: no "you" chevron (hidden); name tags P1, P2
ok   Big Slow: the camera holds still (roll off by 0.000 rad) and both kids stay on screen whole (0 misses in 469 frames)
ok   Big Slow: both previews drawn at once (60 frames), outlined in each player's parka (true)
ok   Big Slow: no "you" chevron (hidden); name tags P1, P2
ok   Spinner: the camera holds still (roll off by 0.000 rad) and both kids stay on screen whole (0 misses in 469 frames)
ok   Spinner: both previews drawn at once (60 frames), outlined in each player's parka (true)
ok   Spinner: no "you" chevron (hidden); name tags P1, P2
ok   Double Moon: the camera holds still (roll off by 0.000 rad) and both kids stay on screen whole (0 misses in 469 frames)
ok   Double Moon: both previews drawn at once (60 frames), outlined in each player's parka (true)
ok   Double Moon: no "you" chevron (hidden); name tags P1, P2
ok   Newton's Mountain: the camera holds still (roll off by 0.000 rad) and both kids stay on screen whole (0 misses in 469 frames)
ok   Newton's Mountain: both previews drawn at once (60 frames), outlined in each player's parka (true)
ok   Newton's Mountain: no "you" chevron (hidden); name tags P1, P2
ok   the title's game has no bots; reading P2 from it throws the playtest's error ("Cannot read properties of undefined (reading 'theta')")
ok   main.js takes the run's new game before the controls each frame (true), once
ok   from the title, Start duel then main's frame order runs a second on every moon
ok   a throw in a frame is kept (window.__rts.smoke().errors) and the next frame still comes (true)
ok   on the controls card Space presses its button once (held: still once, 1), Enter too (2), the page never gets either; not in a duel (true), off the card Space is a jump (true)
ok   UI.pressCard clicks the focused card button, or else Start
ok   tools/browser-smoke.md: the three runs, 9 selectors, all in the page
versus-check: all ok
```

## bot-check

```text
Pebble             idle  : player won 0/20 (lost 100%), a bot's first hit median 17.3 s from GO (40 rounds, 0 with none), bots took their own returns in 0/20 duels, duel 47.1s, rounds 2.0
Pebble             bots  : player won 20/20, hits 40/136 throws, duel 36.0s, rounds 2.1, round-1 first hit on player 12.0s, rounds 2+: a bot hit you within 10 s in 2/23 (bot first hits median 6.3 s), aim max 12.9ms, tricks {"RETURN TO SENDER":16}
Pebble             novice: won a round in 97%, won the duel 51/60 (85%), lost 0:2 in 2/60, hits 108/576 throws (1.9 per 10), knocked out by bots 36, by own returns 28, bots by their own 1 (rounds decided 1), duel median 59s (lost 92s, won 57s), round 1: a bot hit the novice before 12s in 0/39 (21 ended otherwise sooner; bot first hits median 27.9s)
Pebble             spam  : one drag repeated: won 4/30 (13%), hits 14/306 throws, bots by their own 0, rounds won by hits 14, their own 0, the halo 0, duel 53.7s
Pebble             noduck: never ducks: won the duel 47/60 (78%), knocked out by own returns 97 (free 97), rounds lost to hits 45, own 0, the halo 0, duel 71.5s (need >= 60%)
Big Slow           idle  : player won 0/20 (lost 100%), a bot's first hit median 9.8 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 31.0s, rounds 2.0
Big Slow           bots  : player won 7/20, hits 45/184 throws, duel 46.8s, rounds 2.5, round-1 first hit on player 14.9s, rounds 2+: a bot hit you within 10 s in 12/31 (bot first hits median 8.0 s), aim max 11.2ms, tricks {"RETURN TO SENDER":20,"AROUND THE WORLD":2,"HALO DROP":4}
Big Slow           novice: won a round in 85%, won the duel 33/60 (55%), lost 0:2 in 9/60, hits 138/777 throws (1.8 per 10), knocked out by bots 76, by own returns 15, bots by their own 33 (rounds decided 3), duel median 80s (lost 81s, won 79s), round 1: a bot hit the novice before 12s in 3/58 (2 ended otherwise sooner; bot first hits median 21.2s)
Big Slow           spam  : one drag repeated: won 0/30 (0%), hits 11/173 throws, bots by their own 4, rounds won by hits 1, their own 1, the halo 0, duel 36.4s
Spinner            idle  : player won 0/20 (lost 100%), a bot's first hit median 8.0 s from GO (41 rounds, 1 with none), bots took their own returns in 0/20 duels, duel 28.0s, rounds 2.0
Spinner            bots  : player won 4/20, hits 11/91 throws, duel 30.0s, rounds 2.3, round-1 first hit on player 9.9s, rounds 2+: a bot hit you within 10 s in 17/25 (bot first hits median 6.1 s), aim max 6.6ms, tricks {"AROUND THE WORLD":8}
Spinner            novice: won a round in 75%, won the duel 27/60 (45%), lost 0:2 in 15/60, hits 54/431 throws (1.3 per 10), knocked out by bots 79, by own returns 8, bots by their own 4 (rounds decided 4), duel median 48s (lost 52s, won 45s), round 1: a bot hit the novice before 12s in 6/43 (17 ended otherwise sooner; bot first hits median 17.8s)
Spinner            spam  : one drag repeated: won 6/30 (20%), hits 10/185 throws, bots by their own 0, rounds won by hits 9, their own 0, the halo 6, duel 37.8s
Double Moon        idle  : player won 0/20 (lost 100%), a bot's first hit median 8.3 s from GO (40 rounds, 0 with none), bots took their own returns in 2/20 duels, duel 30.1s, rounds 2.0
Double Moon        bots  : player won 4/20, hits 41/186 throws, duel 45.3s, rounds 2.5, round-1 first hit on player 12.9s, rounds 2+: a bot hit you within 10 s in 9/31 (bot first hits median 12.9 s), aim max 10.3ms, tricks {"MOON BANK":75,"AROUND THE WORLD":1}
Double Moon        novice: won a round in 67%, won the duel 15/60 (25%), lost 0:2 in 20/60, hits 107/809 throws (1.3 per 10), knocked out by bots 99, by own returns 4, bots by their own 9 (rounds decided 0), duel median 74s (lost 74s, won 74s), round 1: a bot hit the novice before 12s in 12/55 (5 ended otherwise sooner; bot first hits median 17.3s)
Double Moon        spam  : one drag repeated: won 0/30 (0%), hits 17/180 throws, bots by their own 2, rounds won by hits 4, their own 0, the halo 0, duel 37.2s
Newton's Mountain  idle  : player won 0/20 (lost 100%), a bot's first hit median 9.0 s from GO (41 rounds, 1 with none), bots took their own returns in 1/20 duels, duel 31.8s, rounds 2.0
Newton's Mountain  bots  : player won 7/20, hits 45/165 throws, duel 43.2s, rounds 2.5, round-1 first hit on player 11.0s, rounds 2+: a bot hit you within 10 s in 15/31 (bot first hits median 7.2 s), aim max 14.2ms, tricks {"RETURN TO SENDER":10,"AROUND THE WORLD":4,"HALO DROP":1}
Newton's Mountain  novice: won a round in 65%, won the duel 18/60 (30%), lost 0:2 in 21/60, hits 113/688 throws (1.6 per 10), knocked out by bots 95, by own returns 3, bots by their own 20 (rounds decided 0), duel median 72s (lost 69s, won 78s), round 1: a bot hit the novice before 12s in 6/56 (4 ended otherwise sooner; bot first hits median 25.6s)
Newton's Mountain  spam  : one drag repeated: won 0/30 (0%), hits 6/237 throws, bots by their own 4, rounds won by hits 0, their own 0, the halo 0, duel 43.2s
strong player overall: won 42/100 (42%), mean duel 30-46.8s per moon
idle overall: a bot's first hit median 9.1 s from GO over 202 rounds; bots took their own returns in 4/100 duels
novice overall: 520/3281 hits (1.6 per 10 throws), lost 0:2 in 67/300, rounds won by the bots' own snowballs 8/300 duels, won the duel 25%-85% per moon (most 55%)
novice: rounds won by the bots' own snowballs per 300 duels on seeds 1, 2, 3: 8, 7, 5 (mean 6.7)
gentle moon (Pebble): a bot's ball first knocked the player out, per mode: idle 15.4 s, bots 5.9 s, novice 17.9 s, spam 16.0 s, noduck 16.7 s after GO (none before 15 s)
novice: nearest two bots on one moon came (units), per moon: Pebble -; Big Slow 3.8; Spinner -; Double Moon 3.8, neck 0.93 rad; Newton's Mountain 3.8 (need >= 3.7; neck >= 0.9 rad)
mabel  throws 2604 (ring throws 31%), aimed: mean angle 43deg, mean speed 0.89 vc, wind-up 1.05s, jumped before 1% of throws, jumps 0.5/min, own returns 35, hit the player 144 (4 after most of a lap)
dex    throws 3578 (ring throws 54%), aimed: mean angle 1deg, mean speed 1.06 vc, wind-up 0.27s, jumped before 2% of throws, jumps 1.2/min, own returns 54, hit the player 184 (6 after most of a lap)
pip    throws 2540 (ring throws 55%), aimed: mean angle 13deg, mean speed 1.06 vc, wind-up 0.62s, jumped before 59% of throws, jumps 29.9/min, own returns 24, hit the player 180 (29 after most of a lap)
all duels finished; a novice can win; personalities show
```

## docs-check

```text
ok   CHECKS.md is there (sh tools/check-all.sh --write)
ok   CHECKS.md was written on this code (its fingerprint 32aa13561074bca5, the code's 32aa13561074bca5)
ok   CHECKS.md: every check passed
ok   CHECKS.md: docs-check is running on it now
ok   README.md: 143 numbers, every one in CHECKS.md
ok   SUBMISSION.md: 7 numbers, every one in CHECKS.md
ok   NOT_MEASURED 1728 (the year Newton's Treatise of the System of the World came out) is in the docs
ok   NOT_MEASURED 2026 (the jam's year (Winter GenJam 2026)) is in the docs
ok   a novice's 0:2 losses: the docs say "67 300", "67 300"; CHECKS.md "67 300"
ok   the strong player's wins: the docs say "42 100"; CHECKS.md "42 100"
ok   a novice's duel wins per moon: the docs say "25 85"; CHECKS.md "25 85"
ok   an idle player's first hit and the bots' own returns: the docs say "9.1 4"; CHECKS.md "9.1 4"
ok   the bots' own-snowball rounds per seed: the docs say "8 7 5 6.7"; CHECKS.md "8 7 5 6.7"
ok   repeating one drag on Pebble: the docs say "13"; CHECKS.md "13"
ok   aiming with the ring, per 10 throws: the docs say "3.0 6.5 1.3 2.2"; CHECKS.md "3.0 6.5 1.3 2.2"
ok   jumps a halo of 8 brings down on the single moons: the docs say "44 49"; CHECKS.md "44 49"
ok   rounds with a halo of 8+: the docs say "19"; CHECKS.md "19"
ok   a novice's duels to round 3 with a halo drop: the docs say "43"; CHECKS.md "43"
ok   the scripted first runs to the first GO: the docs say "13.0 19.0"; CHECKS.md "13.0 19.0"
ok   no tracked scratch files (.scratch/, tools/_*)
docs checks ok
```

