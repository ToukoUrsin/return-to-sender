# Checks

The output of `sh tools/check-all.sh --write` (written by it: don't edit). Every number in
README.md and SUBMISSION.md is in here (tools/docs-check.mjs holds them to it).

code: 7d77dee8295dc339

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
Pebble             idle  : player won 0/20 (lost 100%), a bot's first hit median 8.7 s from GO (40 rounds, 0 with none), bots took their own returns in 0/20 duels, duel 29.4s, rounds 2.0
Big Slow           idle  : player won 0/20 (lost 100%), a bot's first hit median 11.3 s from GO (40 rounds, 0 with none), bots took their own returns in 3/20 duels, duel 34.1s, rounds 2.0
Spinner            idle  : player won 0/20 (lost 100%), a bot's first hit median 8.8 s from GO (41 rounds, 1 with none), bots took their own returns in 0/20 duels, duel 30.4s, rounds 2.0
Double Moon        idle  : player won 0/20 (lost 100%), a bot's first hit median 8.7 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 34.2s, rounds 2.0
Newton's Mountain  idle  : player won 0/20 (lost 100%), a bot's first hit median 9.5 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 31.9s, rounds 2.0
strong player overall: won 38/100 (38%), mean duel 34.2-41.2s per moon
idle overall: a bot's first hit median 9.0 s from GO over 201 rounds; bots took their own returns in 5/100 duels
novice overall: 375/2747 hits (1.4 per 10 throws), lost 0:2 in 96/300, rounds won by the bots' own snowballs 27/300 duels
bot-check: FAIL: a duel never finished, a novice cannot win, or a personality does not show (exit 1)
FAIL novice: 24.0 rounds won by the bots' own snowballs in 300 duels, mean over 3 seeds (most 1 in 20)
FAIL: a duel never finished, a novice cannot win, or a personality does not show
docs-check: not run (it reads the CHECKS.md being written)
FAIL: some checks failed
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
  title    meshes= 1 height=3.35
  Pebble             snowmen's fronts at z -0.96, -0.96 (behind a kid: <= -0.95)
  Pebble             bodies=1 body children=19 sky=#0b1433
  Big Slow           snowmen's fronts at z -0.96, -0.96 (behind a kid: <= -0.95)
  Big Slow           bodies=1 body children=23 sky=gradient extras: 960 tris
  Spinner            snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Spinner            bodies=1 body children=18 sky=gradient
  Double Moon        snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Double Moon        bodies=2 body children=26 sky=gradient extras: 116 tris
  Newton's Mountain  snowmen's fronts at z -0.96 (behind a kid: <= -0.95)
  Newton's Mountain  bodies=1 body children=20 sky=gradient
  Double Moon        turn min 0.45, squash x 0.97..1.15 y 0.80..1.06, 6 hops up to 0.56 (jumps 0.00), shadows 101/101
  Newton's Mountain  turn min 0.45, squash x 1.00..1.15 y 0.80..1.01, 0 hops up to 0.00 (jumps 0.00), shadows 0/0
  Spinner            turn min 0.45, squash x 0.93..1.15 y 0.80..1.13, 12 hops up to 0.54 (jumps 2.61), shadows 239/239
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
--- throw 1 s into the bot's demo: a throw possible on 542/542 frames before it, demo at 8.02 s ("Watch Mabel, or throw to skip"), thrown 9.02 s, demo ended 9.03 s (skipped true), joke 14.65 s, hit by the demo false, round 1 -> ok
--- throw 4 s into the bot's demo (its ball near you): a throw possible on 722/722 frames before it, demo at 8.02 s ("Watch Mabel, or throw to skip"), thrown 12.02 s, demo ended 12.03 s (skipped true), joke 17.65 s, hit by the demo false, round 1 -> ok
--- good first throw: round=1 state=roundStart t=12.5s
  0.02s hint "Drag back and let go"
  0.50s throw 0deg v=19 -> orbit (preview orbit, band 18.2..24.5, assisted v=19.00)
  0.52s hint ""
  3.95s slowmo
  6.13s hit self=true laps=0.99 trick=RETURN TO SENDER
  6.13s returnToSender ring points=121
  12.45s round
--- fast near-escape orbit: round=1 state=roundStart t=13.7s
  0.02s hint "Drag back and let go"
  0.50s throw 2deg v=22.5 -> orbit (preview orbit, band 18.3..24.5, assisted v=22.50)
  0.52s hint ""
  5.45s slowmo
  7.38s hit self=true laps=0.99 trick=RETURN TO SENDER
  7.38s returnToSender ring points=260
  13.70s round
--- short, long, then assisted: round=1 state=roundStart t=15.1s
  0.02s hint "Drag back and let go"
  0.50s throw 30deg v=12 -> land (preview land, band undefined, assisted v=12.00)
  0.52s hint ""
  1.35s splat
  1.35s hint "A bit harder, and flatter"
  1.65s throw 5deg v=27 -> escape (preview escape, band 18.6..24.5, assisted v=27.00)
  1.67s hint ""
  2.67s hint "A bit softer"
  2.97s throw 40deg v=15 -> orbit (preview orbit, band 18.6..24.5, assisted v=19.50)
  2.98s hint ""
  6.80s slowmo
  8.80s hit self=true laps=0.99 trick=RETURN TO SENDER
  8.80s returnToSender ring points=131
  15.12s round
--- upwards throw left side: round=1 state=roundStart t=12.3s
  0.02s hint "Drag back and let go"
  0.50s throw 175deg v=19 -> orbit (preview orbit, band 18.6..24.5, assisted v=19.00)
  0.52s hint ""
  3.98s slowmo
  6.00s hit self=true laps=0.99 trick=RETURN TO SENDER
  6.00s returnToSender ring points=121
  12.32s round
--- no throw at all: the bot shows it: demo at 8.02 s, bonk 13.60 s, your turn 15.52 s, card 16.83 s, player hit false -> ok
  0.02s hint "Drag back and let go"
  8.02s hint "Watch Mabel, or throw to skip"
  8.02s introDemo on=true
  8.90s throw Mabel
  13.60s hit Mabel
  13.60s trick RETURN TO SENDER Mabel
  15.52s introDemo on=false
  15.52s hint "Your turn"
  16.02s throw 45deg v=10 -> land
  16.03s throw player
  16.03s hint ""
  16.83s hint ""
  16.83s introDone
  16.83s card
--- a lob, then nothing: demo at 8.02 s, bonk 13.60 s, your turn 15.52 s, card 16.83 s, player hit false -> ok
  0.02s hint "Drag back and let go"
  0.52s throw 50deg v=12 -> land
  0.53s throw player
  0.53s hint ""
  1.58s hint "A bit harder, and flatter"
  8.02s hint "Watch Mabel, or throw to skip"
  8.02s introDemo on=true
  8.90s throw Mabel
  13.60s hit Mabel
  13.60s trick RETURN TO SENDER Mabel
  15.52s introDemo on=false
  15.52s hint "Your turn"
  16.02s throw 45deg v=10 -> land
  16.03s throw player
  16.03s hint ""
  16.83s hint ""
  16.83s introDone
  16.83s card
--- off the screen, then nothing: demo at 8.02 s, bonk 13.60 s, your turn 15.52 s, card 16.83 s, player hit false -> ok
  0.02s hint "Drag back and let go"
  0.52s throw 5deg v=30 -> escape
  0.53s throw player
  0.53s hint ""
  1.53s hint "A bit softer"
  8.02s hint "Watch Mabel, or throw to skip"
  8.02s introDemo on=true
  8.90s throw Mabel
  13.60s hit Mabel
  13.60s trick RETURN TO SENDER Mabel
  15.52s introDemo on=false
  15.52s hint "Your turn"
  16.02s throw 45deg v=10 -> land
  16.03s throw player
  16.03s hint ""
  16.83s hint ""
  16.83s introDone
  16.83s card
PASS: every script reached round 1
```

## camera-check

```text
ok   0x0 boot then 390x844                    cam=(0.0, 1.4, 113.6)
ok   dt = -0.03                               cam=(0.0, 6.7, 39.3)
ok   dt = NaN                                 cam=(0.0, 6.7, 39.3)
ok   dt = Infinity                            cam=(0.0, 6.7, 39.3)
ok   dt = 5                                   cam=(0.0, 7.5, 36.6)
ok   first load 1280x720                     dist 47.9 (settled 47.9; booted at 60), title opacity 1.00
ok   title 1280x720                           cam=(-0.0, 11.1, 47.2)  arc margin 148 px, hidden after 0.00 s, arc half-angle 0.70
ok   first load 390x844                      dist 86.5 (settled 86.5; booted at 60), title opacity 1.00
ok   title 390x844                            cam=(0.0, 8.6, 87.9)  arc margin 38 px, hidden after 0.00 s, arc half-angle 0.50
ok   opening 1280x720 (state roundStart)      cam=(0.0, 1.0, 69.2)  ring glow at most 25 px (unfaded it would be 61 px)
ok   opening 390x844 (state roundStart)       cam=(-0.0, -1.7, 117.7)  ring glow at most 25 px (unfaded it would be 36 px)
ok   opening aim 1280x720: the hint never on the preview you hold (60 held: 60 shown, 60 of them in a band clear of the moon's middle, 0 tucked away)
ok   opening aim 390x844: the hint never on the preview you hold (60 held: 48 shown, 48 of them in a band clear of the moon's middle, 12 tucked away)
ok   opening miss too hard 1280x720           cam=(0.0, 1.0, 69.2)  dist 69, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too soft 1280x720           cam=(0.0, 1.0, 69.2)  dist 69, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too hard 390x844            cam=(-0.0, -1.7, 117.7)  dist 118, kids x1.50, hint line clear of the kids 15 times
ok   opening miss too soft 390x844            cam=(-0.0, -1.7, 117.7)  dist 118, kids x1.50, hint line clear of the kids 15 times
ok   drawn head vs hitbox                    worst 0.45 units at scales 1..1.5 (need <= 0.5)
ok   Pebble 1280x720                          cam=(-0.1, -0.3, 83.4)  max dist 92, kids x1.50 (60 px), planet faded 0.0 s, tags trail moving kids -4.1/17 px (mean/95%, 745 frames), 2 stamps and 38 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1222 frames (0 beside the kid), tags 82 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Pebble 390x844                           cam=(-0.8, -1.7, 118.6)  max dist 123, kids x1.50 (53 px), planet faded 0.1 s, edge markers on 18.3 s, tags trail moving kids 4.0/35 px (mean/95%, 1321 frames), 1 stamps and 69 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.7..1), chevron clear of the score 2137 frames (0 beside the kid), tags 143 ok (98% away from the moon, 0% left out), banner clear 6 times (tucked for 1 of 60 held previews)
ok   Big Slow 1280x720                        cam=(-0.2, -0.4, 102.2)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids 0.6/25 px (mean/95%, 1861 frames), 2 stamps and 82 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1316 frames (274 beside the kid), tags 176 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Big Slow 390x844                         cam=(0.8, -2.3, 142.9)  max dist 145, kids x1.50 (45 px), planet faded 0.2 s, edge markers on 8.5 s, tags trail moving kids 5.8/31 px (mean/95%, 998 frames), 2 stamps and 56 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.85..1), chevron clear of the score 905 frames (0 beside the kid), tags 122 ok (89% away from the moon, 0% left out), banner clear 6 times (tucked for 1 of 60 held previews)
ok   Spinner 1280x720                         cam=(-0.0, -0.3, 73.4)  max dist 73, kids x1.50 (76 px), planet faded 0.0 s, still: 0.03 units / 0.00 deg over 20 s, tags trail moving kids 0.2/17 px (mean/95%, 1727 frames), 3 stamps and 55 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1731 frames (20 beside the kid), tags 115 ok (100% away from the moon, 0% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Spinner 390x844                          cam=(-0.0, -3.7, 148.2)  max dist 148, kids x1.50 (44 px), planet faded 0.1 s, still: 0.29 units / 0.00 deg over 20 s, edge markers on 6.8 s, tags trail moving kids 1.1/27 px (mean/95%, 1957 frames), 2 stamps and 63 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x0.7..1), chevron clear of the score 1963 frames (0 beside the kid), tags 132 ok (100% away from the moon, 0% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Double Moon 1280x720                     cam=(-0.0, -0.4, 102.3)  max dist 102, kids x1.50 (54 px), planet faded 0.0 s, tags trail moving kids 0.8/30 px (mean/95%, 1458 frames), 2 stamps and 99 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1963 frames (0 beside the kid), tags 257 ok (100% away from the moon, 2% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Double Moon 390x844                      cam=(-5.1, -0.0, 165.1)  max dist 165, kids x1.50 (40 px), planet faded 3.5 s, edge markers on 13.2 s, tags trail moving kids 1.3/32 px (mean/95%, 792 frames), 3 stamps and 86 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1777 frames (0 beside the kid), tags 240 ok (100% away from the moon, 0% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Newton's Mountain 1280x720               cam=(-0.0, -0.4, 102.3)  max dist 102, kids x1.50 (54 px), planet faded 0.7 s, tags trail moving kids -0.8/16 px (mean/95%, 1365 frames), 3 stamps and 95 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1519 frames (0 beside the kid), tags 204 ok (100% away from the moon, 0% left out), banner clear 9 times (tucked for 0 of 90 held previews)
ok   Newton's Mountain 390x844                cam=(-0.0, -3.7, 164.5)  max dist 164, kids x1.50 (40 px), planet faded 0.8 s, edge markers on 15.9 s, tags trail moving kids -2.2/30 px (mean/95%, 1121 frames), 2 stamps and 89 bubbles clear of the kids, name card clear of the kids and the moon's middle 12 times (at x1..1), chevron clear of the score 1678 frames (0 beside the kid), tags 219 ok (100% away from the moon, 2% left out), banner clear 6 times (tucked for 0 of 60 held previews)
ok   Double Moon 1920x1080: tags clear of each other, the kids and the HUD 186 times (0 left out of 186); edge markers off the HUD
ok   Double Moon 1440x900: tags clear of each other, the kids and the HUD 198 times (0 left out of 198); edge markers off the HUD
ok   Double Moon 844x390 touch: tags clear of each other, the kids and the HUD 283 times (5 left out of 288); edge markers off the HUD
ok   aiming Pebble 1280x720                   cam=(0.0, 0.8, 71.3)  21 samples, tags 21 ok, bottom UI top 659 px, pad 71 px
ok   aiming Pebble 390x844                    cam=(-0.0, -1.7, 117.7)  21 samples, tags 21 ok, bottom UI top 720 px, pad 134 px
ok   reduced motion Pebble 390x844            cam=(-2.3, 0.8, 125.5)
ok   reduced motion Double Moon 390x844       cam=(-4.2, -0.0, 167.6)
ok   reduced motion Double Moon 1280x720      cam=(-0.0, -0.4, 102.2)
ok   forced NaN aspect is ignored             cam=(0.0, 6.7, 39.3)  (1 warning)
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
ok   Mountain: flat throws that go all the way round: 22 from the summit vs 6 from the lowlands
ok   Spinner: standing kid is carried 0.90 rad in 2 s
ok   READ.parkas.mabel matches crew.js
ok   READ.parkas.dex matches crew.js
ok   READ.parkas.pip matches crew.js
ok   looks: every moon has its own sky and ground
ok   Pebble look: ball vs sky >= 18.1:1, preview >= 5.9:1 (sky #0b1433)
ok   Pebble look: parkas vs sky >= 4.3:1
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
  6s RETURN TO SENDER (intro)
  9s card Pebble
  53s Pebble: WON 2:0 hits 2 atw 1 bank 0 own 0 mittens 3
  53s card Big Slow
  107s Big Slow: WON 2:1 hits 1 atw 0 bank 0 own 0 mittens 3
  107s card Spinner
  138s Spinner: lost 0:2 hits 0 atw 0 bank 0 own 0 mittens 2
  138s card Spinner
  159s Spinner: lost 0:2 hits 0 atw 0 bank 0 own 0 mittens 1
  159s card Spinner
  196s Spinner: lost 1:2 hits 1 atw 0 bank 0 own 0 mittens 0
  196s FINISH {"moons":2,"mittensLost":3,"mittens":0,"hits":4,"atw":1,"bank":0,"ownReturns":0,"doubleReturns":0,"botReturns":0,"played":5,"out":"Spinner"} best=true
ok   first run plays the scripted opening
ok   one name card per duel played (5, 5 duels)
ok   reaches the finish card: all five moons cleared or out of mittens (2 moons, 3 mittens lost, out=Spinner)
ok   best result and intro flag saved
ok   totals add up every moon's counts, tricks included ({"moons":2,"mittensLost":3,"mittens":0,"hits":4,"atw":1,"bank":0,"ownReturns":0,"doubleReturns":0,"botReturns":0,"played":5,"out":"Spinner"})
ok   results know which duel had two moons (Moon Bank row)
ok   every results card's points add up to its score (2:0 = {"hits":2,"own":0,"halo":0}; 2:1 = {"hits":1,"own":0,"halo":1}; 0:2 = {"hits":0,"own":0,"halo":0}; 0:2 = {"hits":0,"own":0,"halo":0}; 1:2 = {"hits":1,"own":0,"halo":0})
--- play again
  0s card Pebble
  37s Pebble: lost 0:2 hits 0 atw 0 bank 0 own 1 mittens 2
  37s card Pebble
  62s Pebble: WON 2:0 hits 2 atw 0 bank 0 own 0 mittens 2
  62s card Big Slow
  101s Big Slow: lost 0:2 hits 1 atw 0 bank 0 own 0 mittens 1
  101s card Big Slow
  142s Big Slow: lost 1:2 hits 2 atw 0 bank 0 own 0 mittens 0
  142s FINISH {"moons":1,"mittensLost":3,"mittens":0,"hits":5,"atw":0,"bank":0,"ownReturns":1,"doubleReturns":0,"botReturns":1,"played":4,"out":"Big Slow"} best=false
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
     17 bubbles in 5.9 min of duels (2.9/min), shortest gap 10.8 s
ok   bubbles stay rare (2.9 per minute)
ok   at least 7 s between bubbles, except own returns (10.8 s)
ok   every bot hit by its own ball speaks (1/1)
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
ok   untouched first aim: keyboard only, round 1 after 1 throw (13.2 s)
ok   starts far too soft and steep: keyboard only, round 1 after 3 throws (13.1 s)
ok   starts far too hard: keyboard only, round 1 after 3 throws (15.2 s)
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
ok   Newton's Mountain: the dots stop where the ball meets Mabel (t 1.05 s)
ok   Newton's Mountain: thrown for real, the ball hits the ringed kid (Mabel)
ok   Pebble: with nobody else up, a lap in the band warns of your own head (hit, 5.48 s)
ok   Pebble: the meter shows an orbit band in every direction (17 of 23 the flat throw's, dashed)
ok   Big Slow: the meter shows an orbit band in every direction (17 of 23 the flat throw's, dashed)
ok   Spinner: the meter shows an orbit band in every direction (15 of 23 the flat throw's, dashed)
ok   Double Moon: the meter shows an orbit band in every direction (13 of 23 the flat throw's, dashed)
ok   Newton's Mountain: the meter shows an orbit band in every direction (13 of 23 the flat throw's, dashed)
ok   Pebble: a novice aiming with the ring hits in at least 11 of 12 duels (no hit in duel 9 (3 throws); hits 2 2 2 2 1 2 2 2 0 2 2 2; 3.6 per 10 throws, 50/58 let go on a ring; without the ring 0.6 per 10, hits 0 1 0 0 0 0 2 0 0 2 1 0)
ok   Big Slow: a novice aiming with the ring hits in at least 11 of 12 duels (a hit in every one; hits 4 4 3 4 4 3 4 4 4 3 5 4; 4.7 per 10 throws, 84/98 let go on a ring; without the ring 1.7 per 10, hits 2 1 1 2 3 1 1 1 2 2 1 3)
ok   Spinner: a novice aiming with the ring hits in at least 11 of 12 duels (a hit in every one; hits 2 1 1 2 2 1 1 1 1 2 2 2; 3.4 per 10 throws, 37/53 let go on a ring; without the ring 1.4 per 10, hits 0 2 1 0 1 1 0 1 2 0 2 1)
ok   Double Moon: a novice aiming with the ring hits in at least 11 of 12 duels (a hit in every one; hits 3 1 1 4 3 2 4 4 3 4 2 3; 3.8 per 10 throws, 70/89 let go on a ring; without the ring 1.3 per 10, hits 1 2 0 2 3 0 0 2 1 0 1 1)
ok   Newton's Mountain: a novice aiming with the ring hits in at least 11 of 12 duels (a hit in every one; hits 2 4 3 3 3 4 2 1 4 1 4 2; 3.5 per 10 throws, 47/93 let go on a ring; without the ring 1.0 per 10, hits 2 3 1 1 2 0 1 1 1 0 0 1)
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
ok   phone 390x844 Newton's Mountain (spawn, side +): orbit window 80 px of 176 (need 60; linear power gave 13 px)
ok   phone 390x844 Newton's Mountain (spawn, side -): orbit window 80 px of 176 (need 60; linear power gave 19 px)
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
ok   desktop 1280x720 Newton's Mountain (spawn, side +): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 24 px)
ok   desktop 1280x720 Newton's Mountain (spawn, side -): orbit window 93 px of 200 (need 60; flicks of 80-140 px orbit: 61/61; linear power gave 36 px)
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
ok   657 random releases at 9 fps on every moon: 36 throws, 0 silent (0), none held past 0.4 s (0)
ok   every refusal has a reason; none when a throw is possible
drag checks ok
```

## perf-check

```text
desktop Pebble             cpu avg 0.45 ms, p95 1.59 ms · draws avg 48, max 59 · alloc/frame game 31.5 KB, render 64.0 KB
desktop Big Slow           cpu avg 0.55 ms, p95 2.55 ms · draws avg 63, max 70 · alloc/frame game 43.3 KB, render 35.0 KB
desktop Spinner            cpu avg 0.28 ms, p95 1.13 ms · draws avg 50, max 61 · alloc/frame game 22.0 KB, render 32.6 KB
desktop Double Moon        cpu avg 0.34 ms, p95 1.61 ms · draws avg 70, max 83 · alloc/frame game 64.1 KB, render 32.3 KB
desktop Newton's Mountain  cpu avg 0.28 ms, p95 0.63 ms · draws avg 59, max 70 · alloc/frame game 24.6 KB, render 27.2 KB
phone   Pebble             cpu avg 0.35 ms, p95 1.44 ms · draws avg 48, max 59 · alloc/frame game 30.0 KB, render 48.0 KB
phone   Big Slow           cpu avg 0.40 ms, p95 0.98 ms · draws avg 66, max 79 · alloc/frame game 41.7 KB, render 42.9 KB
phone   Spinner            cpu avg 0.24 ms, p95 0.62 ms · draws avg 50, max 60 · alloc/frame game 32.9 KB, render 27.8 KB
phone   Double Moon        cpu avg 0.35 ms, p95 2.71 ms · draws avg 73, max 85 · alloc/frame game 39.1 KB, render 35.9 KB
phone   Newton's Mountain  cpu avg 0.37 ms, p95 2.68 ms · draws avg 62, max 78 · alloc/frame game 39.2 KB, render 30.3 KB
     [rts] perf: frame 16.7 ms (60 fps) · p95 16.7 ms · js 1.20 ms · draw calls 50 (max 50) · tris 90k · hitches 0 · pr 1.5
ok   desktop Pebble: the ring sits on Mabel (108 px, 4 px off centre)
ok   desktop Pebble: a throw coming back at you shows the warning by your kid (46 px from your head)
ok   desktop Pebble: letting go clears the marks
ok   desktop Big Slow: the ring sits on Dex (85 px, 3 px off centre)
ok   desktop Big Slow: a throw coming back at you shows the warning by your kid (40 px from your head)
ok   desktop Big Slow: letting go clears the marks
ok   desktop Spinner: the ring sits on Pip (99 px, 3 px off centre)
ok   desktop Spinner: a throw coming back at you shows the warning by your kid (45 px from your head)
ok   desktop Spinner: letting go clears the marks
ok   desktop Double Moon: the ring sits on Pip (87 px, 3 px off centre)
ok   desktop Double Moon: a throw coming back at you shows the warning by your kid (40 px from your head)
ok   desktop Double Moon: letting go clears the marks
ok   desktop Newton's Mountain: the ring sits on Mabel (91 px, 3 px off centre)
ok   desktop Newton's Mountain: letting go clears the marks
ok   phone Pebble: the ring sits on Mabel (74 px, 3 px off centre)
ok   phone Pebble: a throw coming back at you shows the warning by your kid (37 px from your head)
ok   phone Pebble: letting go clears the marks
ok   phone Big Slow: the ring sits on Dex (67 px, 2 px off centre)
ok   phone Big Slow: a throw coming back at you shows the warning by your kid (33 px from your head)
ok   phone Big Slow: letting go clears the marks
ok   phone Spinner: the ring sits on Pip (67 px, 2 px off centre)
ok   phone Spinner: a throw coming back at you shows the warning by your kid (32 px from your head)
ok   phone Spinner: letting go clears the marks
ok   phone Double Moon: the ring sits on Pip (67 px, 2 px off centre)
ok   phone Double Moon: a throw coming back at you shows the warning by your kid (32 px from your head)
ok   phone Double Moon: letting go clears the marks
ok   phone Newton's Mountain: the ring sits on Mabel (69 px, 2 px off centre)
ok   phone Newton's Mountain: letting go clears the marks
budget: cpu avg <=2.5 ms, p95 <= 5 ms, draws <= 100, alloc/frame <= 128 KB
perf checks ok
```

## ring-check

```text
ok   Pebble: clean start true, 6/6 rose, halo from r 14.3 over kids' tops at 12.8, hits under it (walking, hopping) 0, halo kept true, knocked down true
ok   Big Slow: clean start true, 6/6 rose, halo from r 17.4 over kids' tops at 15.8, hits under it (walking, hopping) 0, halo kept true, knocked down true
ok   Spinner: clean start true, 6/6 rose, halo from r 14.3 over kids' tops at 12.8, hits under it (walking, hopping) 0, halo kept true, knocked down true
ok   Double Moon: clean start true, 2/2 rose, halo from r 19.9 over kids' tops at 18.3, hits under it (walking, hopping) 0, halo kept true, knocked down true
ok   Newton's Mountain: clean start true, 6/6 rose, halo from r 19.4 over kids' tops at 17.8, hits under it (walking, hopping) 0, halo kept true, knocked down true
ok   Pebble: jumps that bring a halo ball down: 0 balls 0%, 4 balls 30%, 8 balls 46%, 12 balls 65%; hops into 12: 0% (a full halo of 8: need >= 30%)
ok   Big Slow: jumps that bring a halo ball down: 0 balls 0%, 4 balls 31%, 8 balls 44%, 12 balls 55%; hops into 12: 0% (a full halo of 8: need >= 30%)
ok   Spinner: jumps that bring a halo ball down: 0 balls 0%, 4 balls 26%, 8 balls 49%, 12 balls 62%; hops into 12: 0% (a full halo of 8: need >= 30%)
info Double Moon: from the spawn (the halo circles the pair, out of reach but on the moons' outer sides) 0 balls 0%, 4 balls 0%, 8 balls 0%, 12 balls 0%; hops into 12: 0%
ok   Newton's Mountain: from the lowlands 0 balls 0%, 4 balls 0%, 8 balls 0%, 12 balls 0%; hops into 12: 0%; from the summit, 8 balls 58% (need >= 30%)
ok   Double Moon: a throw that laps one moon rises into the halo (side 1, 4 deg, at 15.5: 1.15 and 0.96 laps round the moons, 0.93 round the pair)
ok   Pebble             novice: #33's targets: halo median 4 at round 2's start (need >= 3), 6 at round 3's (need >= 5)
ok   Pebble             novice: halo after two rounds 6,6,6,7,3,11,6,6,5,6,5,7,8,6,7,7,7,5,7,7,8,8,6,4,10,7,7,5,5,7,6,6,6,3,2,4,7,5,2,9,6,4,5,6,8,9,8,8,9,6,8,5,9,10,6,10,5,5,7,7 (median 6, need >= 6), peak 12, player won 32/60, bot throws in orbit 612/1030, Around the World 9; halo at round 2's start median 4
info                    bots:   halo after two rounds 3,4,4,4,3,1,4,3,7,4,3,3,3,3,3,4,3,3,3,3,3,4,6,3,6,4,1,1,2,2 (median 3), peak 8, Around the World 9
ok   Big Slow           novice: #33's targets: halo median 5 at round 2's start (need >= 3), 8 at round 3's (need >= 5)
ok   Big Slow           novice: halo after two rounds 11,8,9,8,10,5,7,4,4,9,11,7,8,9,7,9,3,8,8,7,7,8,6,9,5,6,9,3,11,5,11,8,6,9,7,7,10,11,9,11,10,11,7,8,12,9,9,10,8,11,12,9,7,7,5,9,10,10,12,8 (median 8, need >= 6), peak 12, player won 25/60, bot throws in orbit 864/1605, Around the World 17; halo at round 2's start median 5
info                    bots:   halo after two rounds 9,6,6,6,8,6,6,6,7,9,9,8,8,7,9,6,5,6,8,4,8,4,10,9,8,9,6,7,6,3 (median 7), peak 12, Around the World 5
ok   Spinner            novice: #33's targets: halo median 4 at round 2's start (need >= 3), 8 at round 3's (need >= 5)
ok   Spinner            novice: halo after two rounds 9,7,11,2,8,6,9,8,12,3,6,7,7,6,9,8,6,10,4,6,9,5,2,8,11,10,5,6,9,4,8,11,10,8,9,4,7,7,8,5,6,9,11,6,10,4,5,10,8,10,7,10,7,11,9,7,11,2,8,6 (median 8, need >= 6), peak 12, player won 43/60, bot throws in orbit 810/1154, Around the World 10; halo at round 2's start median 4
info                    bots:   halo after two rounds 5,4,5,2,12,4,7,5,6,2,7,4,7,2,6,7,9,6,5,5,6,6,4,8,8,7,4,6,6,6 (median 6), peak 12, Around the World 16
ok   Double Moon        novice: #33's targets: halo median 3 at round 2's start (need >= 3), 5 at round 3's (need >= 5)
ok   Double Moon        novice: halo after two rounds 9,3,2,4,3,9,5,6,3,4,4,4,5,3,3,6,6,4,8,5,8,5,4,6,10,2,9,8,7,6,6,5,5,4,5,3,5,6,7,4,6,5,1,8,5,6,4,10,3,5,7,3,5,4,6,5,6,7,4,8 (median 5, need >= 3), peak 12, player won 19/60, bot throws in orbit 879/1561, Around the World 1; halo at round 2's start median 3
info                    bots:   halo after two rounds 4,6,6,8,4,6,7,8,10,6,7,4,5,10,5,10,8,6,5,8,7,5,5,5,3,5,5,6,5,6 (median 6), peak 12, Around the World 1
ok   Newton's Mountain  novice: #33's targets: halo median 4 at round 2's start (need >= 3), 7 at round 3's (need >= 5)
ok   Newton's Mountain  novice: halo after two rounds 9,5,7,9,8,10,6,7,5,9,8,6,7,6,8,5,7,8,6,10,7,7,4,7,7,6,11,5,3,4,9,8,8,5,4,7,4,7,5,5,11,3,4,4,5,7,10,8,5,10,7,5,8,7,6,9,6,2,7,7 (median 7, need >= 3), peak 12, player won 20/60, bot throws in orbit 638/1231, Around the World 7; halo at round 2's start median 4
info                    bots:   halo after two rounds 4,4,7,6,3,7,1,2,7,2,3,5,3,8,5,5,8,3,5,0,8,6,5,4,2,4,5,4,5,6 (median 5), peak 12, Around the World 4
ok   #33's targets: a ring of 6+ at some point on 5 of 5 moons (need 3)
ok   novice duels that reach round 3 with a halo drop: 83/157 (53%, need >= 40%; per moon Pebble 13/28, Big Slow 23/33, Spinner 24/38, Double Moon 11/33, Newton's Mountain 12/25)
ok   balls that got round once rose into the halo mid-round: 2042
ok   rounds with a halo of 8+: 161, median 17 s, time-outs 1 (other rounds: 954, median 13 s, time-outs 5); halo drops 135
ok   the results card's Ring count is the halo in the sky at the end: every duel
ok   longest stretch of play without a throw: 5.6 s (the bots break a 5 s stall; need <= 6)
ok   the halo holds: balls lost from it other than by a knock-down or the cap: 0 (knock-downs 973)
ok   ring never above 12: ok
ok   hits during the banner, or by a carried-over ball in the first 1.5 s after GO: 0
ok   duels that started with balls left over: 0
the ring builds up
```

## film-check

```text
ok   the cut: S1 0-4 s, S2 4-14 s, S11 14-24 s, S5 24-30 s, S6 30-34 s, S7 34-40 s, S8 40-48 s, S13 48-54 s, S12 54-58 s, S9 58-62 s, S10 62-67 s (67 s)
ok   S1 Dawn on Pebble: 120 frames = 4 s x 30
ok   S1: the clock stays at 1x, no label
ok   S1: the same take twice (seeded), camera always finite
ok   S1: at most 0 in the halo, 0 in the ring on any frame (the game's cap of 12, not raised)
ok   S1: marks none
ok   S1: framing ok (kid, sunIn, sunUp)
ok   S1: 0 knock-outs, want 0
ok   S2 Return to Sender: 300 frames = 10 s x 30
ok   S2: the clock runs off 1x on 37 frames (1.00x..4.00x), each labelled
ok   S2: the same take twice (seeded), camera always finite
ok   S2: at most 0 in the halo, 1 in the ring on any frame (the game's cap of 12, not raised)
ok   S2: marks throw 45 (scripted 45), hit 180 (scripted 180)
ok   S2: framing ok (head, kid, wholeMoon, noCloseUp, stampClear)
ok   S2: 1 knock-out (player, RETURN TO SENDER, frame 180), want 1
ok   S11 A real duel: 300 frames = 10 s x 30
ok   S11: the clock stays at 1x, no label
ok   S11: the same take twice (seeded), camera always finite
ok   S11: at most 2 in the halo, 3 in the ring on any frame (the game's cap of 12, not raised)
ok   S11: marks release 66 (scripted 66), hit 133 (scripted 133), go 259 (scripted 259)
ok   S11: framing ok (player, Mabel, meterClear)
ok   S11: 1 knock-out (Mabel, plain, frame 133), want 1
ok   S5 Big Slow: 180 frames = 6 s x 30
ok   S5: the clock stays at 1x, no label
ok   S5: the same take twice (seeded), camera always finite
ok   S5: at most 0 in the halo, 0 in the ring on any frame (the game's cap of 12, not raised)
ok   S5: marks throw 39 (scripted 39)
ok   S5: framing ok (mabel)
ok   S5: 0 knock-outs, want 0
ok   S6 Spinner: 120 frames = 4 s x 30
ok   S6: the clock stays at 1x, no label
ok   S6: the same take twice (seeded), camera always finite
ok   S6: at most 0 in the halo, 1 in the ring on any frame (the game's cap of 12, not raised)
ok   S6: marks throw 18 (scripted 18), throw2 48 (scripted 48)
ok   S6: framing ok (kid, with)
ok   S6: 0 knock-outs, want 0
ok   S7 Double Moon: 180 frames = 6 s x 30
ok   S7: the clock stays at 1x, no label
ok   S7: the same take twice (seeded), camera always finite
ok   S7: at most 0 in the halo, 1 in the ring on any frame (the game's cap of 12, not raised)
ok   S7: marks throw 24 (scripted 24)
ok   S7: framing ok (player, Pip, Dex, ball)
ok   S7: 0 knock-outs, want 0
ok   S8 The halo: 240 frames = 8 s x 30
ok   S8: the clock stays at 1x, no label
ok   S8: the same take twice (seeded), camera always finite
ok   S8: at most 8 in the halo, 9 in the ring on any frame (the game's cap of 12, not raised)
ok   S8: marks peak 120 (scripted 120)
ok   S8: framing ok (player, Mabel, halo)
ok   S13 Around the World: 180 frames = 6 s x 30
ok   S13: the clock runs off 1x on 104 frames (0.30x..4.00x), each labelled
ok   S13: the same take twice (seeded), camera always finite
ok   S13: at most 1 in the halo, 3 in the ring on any frame (the game's cap of 12, not raised)
ok   S13: marks hit 120 (scripted 120)
ok   S13: framing ok (mabel, ring)
ok   S12 Results: 120 frames = 4 s x 30
ok   S12: the clock stays at 1x, no label
ok   S12: the same take twice (seeded), camera always finite
ok   S12: at most 8 in the halo, 8 in the ring on any frame (the game's cap of 12, not raised)
ok   S12: marks card 24 (scripted 24)
ok   S12: framing ok (player, Mabel, halo)
ok   S12: 0 knock-outs, want 0
ok   S9 Newton's Mountain: 120 frames = 4 s x 30
ok   S9: the clock runs off 1x on 58 frames (1.00x..4.00x), each labelled
ok   S9: the same take twice (seeded), camera always finite
ok   S9: at most 0 in the halo, 1 in the ring on any frame (the game's cap of 12, not raised)
ok   S9: marks throw 18 (scripted 18)
ok   S9: framing ok (kid)
ok   S9: 0 knock-outs, want 0
ok   S10 End: 150 frames = 5 s x 30
ok   S10: the clock stays at 1x, no label
ok   S10: the same take twice (seeded), camera always finite
ok   S10: at most 8 in the halo, 8 in the ring on any frame (the game's cap of 12, not raised)
ok   S10: marks title 63 (scripted 63)
ok   S10: framing ok (kid, halo)
ok   S10: 0 knock-outs, want 0
ok   S2: the kid's own ball, all the way round (0.99 laps), into the back of the head (RETURN TO SENDER), pratfall
ok   S2: 15 frames at 4x round the far side, none slower than 1x (slowest 1.00x), the return at 1x; the bonk on frame 180, 10.00 s into the film
ok   S2: the small stamp (small, 193 px tall at 1080p; S13's big trick t-atw 382 px) slams in 0.35 s after the bonk, 64% down
ok   the film's only slow motion is S13's (shots with a frame under 1x: S13)
ok   the first frame (S1) is the kid on the moon
ok   S11: a real duel (game rules, nobody locked, Mabel's bot throws 2 times)
ok   S11: the drag is held 48 frames; for its last 15 the preview orbits and the target ring is on Mabel
ok   S11: the meter's fill (0.35) sits in its orbit band [0.32, 0.78]
ok   S11: the player's throw meets Mabel from behind on frame 133 (scripted 133)
ok   S11: score 1:0 on the hit, round 2's GO on frame 259 (1.4 s before the cut)
ok   S11: the game's stamps for the round: GOTCHA! @133, ROUND 2 (RING OF 2) @220, GO! @259
ok   S5: Mabel's lob is in the air 3.9 s
ok   S6: two throws from the same spot at the same speed: with the spin it orbits, against it it drops
ok   S7: Dex ducks under the figure-eight (frame 113) and says so
ok   S7: the trail loops round both moons
ok   S8: a real duel on Pebble (normal cap, nobody immune), round 3 starts on the hit (frame 120): 2 balls rise together, 8 in the halo at the end
ok   S13: a real duel on Pebble (seed 1fa, the game's rules, nobody locked, no knock-out before the one it is about)
ok   S13: the player's throw (frame 15) goes 0.89 of the way round and meets Mabel from behind (AROUND THE WORLD) on frame 120
ok   S13: the hit 52.00 s into the film, its stamp AROUND THE WORLD @120
ok   S13: slow motion (0.3x) for the last 20 frames into the hit, 11 frames at 4x round the far side
ok   S13: the clock only changes how fast it plays: at 1x the same duel has the same hit, 21.77 s in (the take's at 21.763 s of it)
ok   S13: the camera rides with the ball for 46 frames (1.1-2.6 s), from behind it, the moon turning 3.76 rad under it
ok   S13 is not S2's picture: slowest 0.30x (S2 no slower than 1.00x), the lap in Mabel's green (#3fbf7f, S2's #8fd8ff), AROUND THE WORLD (S2 RETURN TO SENDER), a burst of 110 on the hit
ok   S9: from the summit, past Pip (frame 54) and back over the summit (frame 84)
ok   S12: the end of S8's duel, one the player wins (seed 359): WON 2:1 on frame 1401 of it
ok   S12: the card's Ring is 8, the halo the duel ends with (on screen 8 as the card comes up, 8 at the cut)
ok   S10: the moon wears the halo S8's duel built (8, the Ring on S12's card), nothing else in the sky, the title arc is up
ok   every cut on a downbeat: 0, 4, 14, 24, 30, 34, 40, 48, 54, 58, 62 s (bar 2 s)
ok   S8's hit at 44 s is a downbeat
ok   S2's hit at 10 s is a downbeat
ok   S13's hit at 52 s is a downbeat
ok   music louder than in game (0.42 vs 0.22)
ok   S1: music from frame 0 (a bar line) to the end in title, 1 effect cues
ok   S2: music from frame 0 (a bar line) to the end in pebble, 140 effect cues
ok   S11: music from frame 0 (a bar line) to the end in pebble, 207 effect cues
ok   S5: music from frame 0 (a bar line) to the end in bigslow, 122 effect cues
ok   S6: music from frame 0 (a bar line) to the end in spinner, 102 effect cues
ok   S7: music from frame 0 (a bar line) to the end in double, 154 effect cues
ok   S8: music from frame 0 (a bar line) to the end in pebble, 165 effect cues
ok   S13: music from frame 0 (a bar line) to the end in pebble, 190 effect cues
ok   S12: music from frame 0 (a bar line) to the end in pebble, 1 effect cues
ok   S9: music from frame 0 (a bar line) to the end in mountain, 100 effect cues
ok   S10: music from frame 0 (a bar line) to the end in title, 2 effect cues
ok   S2: the bonk on the hit frame, the sting, the stamp chord with the stamp
ok   S13: the bonk and the AROUND THE WORLD sting on the hit frame
ok   S11: the bonk on Mabel's hit frame, 3 throws heard
ok   S8: the sting on the music hit
ok   S2: the throw, then the ball whistles as it flies
[rts] film ready: S1 "Dawn on Pebble" 120 frames at 30 fps
ok   ?film=S1: the speed label never shown (1x throughout)
ok   ?film=S1: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S1: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (20 voices)
[rts] film ready: S2 "Return to Sender" 300 frames at 30 fps
ok   ?film=S2: the speed label on the page while the clock is off 1x (1.1x 1.2x 1.5x 1.8x 2x 3x 4x)
ok   ?film=S2: the last stamp on the page is "RETURN TO SENDER" (#stamp.small), 64%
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
ok   ?film=S11: __film.audio gives a 10 s WAV, 480000 samples at 48000 Hz (95 voices)
[rts] film ready: S5 "Big Slow" 180 frames at 30 fps
ok   ?film=S5: the speed label never shown (1x throughout)
ok   ?film=S5: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S5: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (47 voices)
[rts] film ready: S6 "Spinner" 120 frames at 30 fps
ok   ?film=S6: the speed label never shown (1x throughout)
ok   ?film=S6: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S6: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (48 voices)
[rts] film ready: S7 "Double Moon" 180 frames at 30 fps
ok   ?film=S7: the speed label never shown (1x throughout)
ok   ?film=S7: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S7: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (64 voices)
[rts] film ready: S8 "The halo" 240 frames at 30 fps
ok   ?film=S8: the speed label never shown (1x throughout)
ok   ?film=S8: __film.frame(0..239) = 240 frames, an earlier frame is refused
ok   ?film=S8: __film.audio gives a 8 s WAV, 384000 samples at 48000 Hz (95 voices)
[rts] film ready: S13 "Around the World" 180 frames at 30 fps
ok   ?film=S13: the speed label on the page while the clock is off 1x (1.1x 1.2x 1.5x 1.8x 2x 3x 4x 1.3x 0.91x 0.82x 0.71x 0.59x 0.48x 0.39x 0.32x 0.3x 0.31x 0.35x 0.43x 0.54x 0.65x 0.76x 0.87x 0.95x)
ok   ?film=S13: the last stamp on the page is "AROUND THE WORLD" (#stamp.big trick t-atw), at its CSS height
ok   ?film=S13: __film.frame(0..179) = 180 frames, an earlier frame is refused
ok   ?film=S13: __film.audio gives a 6 s WAV, 288000 samples at 48000 Hz (79 voices)
[rts] film ready: S12 "Results" 120 frames at 30 fps
ok   ?film=S12: the speed label never shown (1x throughout)
ok   ?film=S12: ui.js's results card comes up on frame 24 (WON 2:1), Ring 8 = the halo on screen (8)
ok   ?film=S12: the card is drawn at x1.125 (50% of the frame height, as on a phone; 50% 50% 50% 50% at 1080p, 1440p, 4K, short card)
ok   ?film=S12: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S12: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (47 voices)
[rts] film ready: S9 "Newton's Mountain" 120 frames at 30 fps
ok   ?film=S9: the speed label on the page while the clock is off 1x (1.1x 1.2x 1.5x 1.8x 2x 3x 4x 1.3x)
ok   ?film=S9: __film.frame(0..119) = 120 frames, an earlier frame is refused
ok   ?film=S9: __film.audio gives a 4 s WAV, 192000 samples at 48000 Hz (51 voices)
[rts] film ready: S10 "End" 150 frames at 30 fps
ok   ?film=S10: the speed label never shown (1x throughout)
ok   ?film=S10: RETURN TO SENDER up from frame 63; for the last 2.5 s fully up and in the picture, its letters 9.2% of the frame height (100 px at 1080p, want >= 9%), "free in your browser" under it at 3.3% (36 px)
ok   ?film=S10: the title is models.js's title arc at film size (texture 4124x773)
ok   ?film=S10: __film.frame(0..149) = 150 frames, an earlier frame is refused
ok   ?film=S10: __film.audio gives a 5 s WAV, 240000 samples at 48000 Hz (42 voices)
[rts] film: no shot "S99" (shots: S1, S2, S11, S5, S6, S7, S8, S13, S12, S9, S10)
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
ok   opening: the nudge comes 4 s after the hint (none before), goes with the throw; after the miss ("A bit harder, and flatter") the bot's demo comes 3.37 s on
ok   opening nudge on screen: meter up with the band at 32.0% and the hand (true, placed true); off with the throw; wired in main.js
ok   the meter shows the reload and the 2 balls in the air (busy true, ready true)
ok   the power meter is gone on the frame after a release (hidden true; main.js calls meterDone on a throw, a held release and a key throw: true)
ok   score on the hit frame: own return ends the round in the same update (hit trick state roundEnd); a bot's own return on Big Slow hollows its dot at once (true)
ok   a press on the play field skips the name card (input.onPress)
ok   the keyboard aim runs through the round banner, its release through the release queue
ok   skip, then a key release just before GO: card skipped true, banner with your kid free true, held then throw at GO
ok   P, or Esc when not key-aiming, pauses; a paused frame updates nothing
ok   phones get a pause button beside mute, and a paused overlay
ok   the ring reads "ring N" (true); its first showing explains it for 4.5 s (true, "snowballs still in orbit: the halo" shown), not before (true) nor in a later session (true)
ok   phone top row: score and ring line clear of the edges and the icons at 360-430 px (96 layouts); icons stack up to 600 px (true); the ring line wraps between them (calc(100vw - 128px))
ok   title lines on a dark plate in white, keys in words: "Keyboard: A and D (or Left and Right) walk · W or Up jumps · S or Down ducks · hold F to aim, the arrow keys adjust, let go to throw · P pauses"
ok   a duck button on touch screens: held ducks (true), let go stands (true); beside jump at 192..256 px on a 360 px phone, clear of the other buttons and the meter
ok   results card: each side's points in plain rows that add up to the score, over 20 seeded duels (rows seen: You hit them; The halo fell on them; They hit you; The halo fell on you; Your own snowball got you)
ui checks ok
```

## bot-check

```text
Pebble             idle  : player won 0/20 (lost 100%), a bot's first hit median 8.7 s from GO (40 rounds, 0 with none), bots took their own returns in 0/20 duels, duel 29.4s, rounds 2.0
Pebble             bots  : player won 16/20, hits 34/143 throws, duel 39.8s, rounds 2.7, round-1 first hit on player 11.2s, rounds 2+: a bot hit you within 10 s in 4/34 (bot first hits median 6.6 s), aim max 17.0ms, tricks {"RETURN TO SENDER":11,"AROUND THE WORLD":2,"HALO DROP":1}
Pebble             novice: won a round in 67%, won the duel 28/60 (47%), lost 0:2 in 20/60, hits 52/477 throws (1.1 per 10), knocked out by bots 35, by own returns 50, bots by their own 4 (rounds decided 2), duel median 52s (lost 54s, won 51s), round 1: a bot hit the novice before 12s in 0/39 (21 ended otherwise sooner; bot first hits median 32.6s)
Pebble             spam  : one drag repeated: won 3/30 (10%), hits 10/165 throws, bots by their own 2, rounds won by hits 9, their own 0, the halo 3, duel 35.4s
Big Slow           idle  : player won 0/20 (lost 100%), a bot's first hit median 11.3 s from GO (40 rounds, 0 with none), bots took their own returns in 3/20 duels, duel 34.1s, rounds 2.0
Big Slow           bots  : player won 11/20, hits 32/165 throws, duel 41.2s, rounds 2.4, round-1 first hit on player 14.5s, rounds 2+: a bot hit you within 10 s in 6/27 (bot first hits median 10.6 s), aim max 12.9ms, tricks {"RETURN TO SENDER":10,"HALO DROP":10,"AROUND THE WORLD":4,"DOUBLE RETURN":1}
Big Slow           novice: won a round in 73%, won the duel 28/60 (47%), lost 0:2 in 16/60, hits 94/580 throws (1.6 per 10), knocked out by bots 47, by own returns 35, bots by their own 44 (rounds decided 7), duel median 62s (lost 63s, won 62s), round 1: a bot hit the novice before 12s in 2/56 (4 ended otherwise sooner; bot first hits median 21.7s)
Big Slow           spam  : one drag repeated: won 0/30 (0%), hits 18/237 throws, bots by their own 8, rounds won by hits 3, their own 0, the halo 2, duel 44.6s
Spinner            idle  : player won 0/20 (lost 100%), a bot's first hit median 8.8 s from GO (41 rounds, 1 with none), bots took their own returns in 0/20 duels, duel 30.4s, rounds 2.0
Spinner            bots  : player won 5/20, hits 16/100 throws, duel 34.2s, rounds 2.6, round-1 first hit on player 10.9s, rounds 2+: a bot hit you within 10 s in 17/33 (bot first hits median 6.2 s), aim max 11.1ms, tricks {"AROUND THE WORLD":13,"HALO DROP":4,"RETURN TO SENDER":3}
Spinner            novice: won a round in 82%, won the duel 38/60 (63%), lost 0:2 in 11/60, hits 45/412 throws (1.1 per 10), knocked out by bots 56, by own returns 13, bots by their own 9 (rounds decided 8), duel median 48s (lost 48s, won 49s), round 1: a bot hit the novice before 12s in 2/40 (20 ended otherwise sooner; bot first hits median 21.8s)
Spinner            spam  : one drag repeated: won 9/30 (30%), hits 16/212 throws, bots by their own 2, rounds won by hits 16, their own 2, the halo 9, duel 41.9s
Double Moon        idle  : player won 0/20 (lost 100%), a bot's first hit median 8.7 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 34.2s, rounds 2.0
Double Moon        bots  : player won 3/20, hits 20/146 throws, duel 38.1s, rounds 2.4, round-1 first hit on player 10.6s, rounds 2+: a bot hit you within 10 s in 13/28 (bot first hits median 7.7 s), aim max 18.4ms, tricks {"MOON BANK":53,"RETURN TO SENDER":4,"HALO DROP":1,"AROUND THE WORLD":1}
Double Moon        novice: won a round in 57%, won the duel 13/60 (22%), lost 0:2 in 26/60, hits 89/653 throws (1.4 per 10), knocked out by bots 98, by own returns 4, bots by their own 17 (rounds decided 5), duel median 67s (lost 62s, won 69s), round 1: a bot hit the novice before 12s in 8/58 (2 ended otherwise sooner; bot first hits median 16.8s)
Double Moon        spam  : one drag repeated: won 0/30 (0%), hits 11/203 throws, bots by their own 5, rounds won by hits 3, their own 1, the halo 0, duel 40.0s
Newton's Mountain  idle  : player won 0/20 (lost 100%), a bot's first hit median 9.5 s from GO (40 rounds, 0 with none), bots took their own returns in 1/20 duels, duel 31.9s, rounds 2.0
Newton's Mountain  bots  : player won 3/20, hits 40/124 throws, duel 35.7s, rounds 2.5, round-1 first hit on player 8.0s, rounds 2+: a bot hit you within 10 s in 13/29 (bot first hits median 7.0 s), aim max 15.4ms, tricks {"RETURN TO SENDER":9,"AROUND THE WORLD":2}
Newton's Mountain  novice: won a round in 62%, won the duel 18/60 (30%), lost 0:2 in 23/60, hits 95/625 throws (1.5 per 10), knocked out by bots 68, by own returns 27, bots by their own 16 (rounds decided 5), duel median 62s (lost 61s, won 79s), round 1: a bot hit the novice before 12s in 6/56 (4 ended otherwise sooner; bot first hits median 21.1s)
Newton's Mountain  spam  : one drag repeated: won 1/30 (3%), hits 23/237 throws, bots by their own 4, rounds won by hits 3, their own 2, the halo 4, duel 45.2s
strong player overall: won 38/100 (38%), mean duel 34.2-41.2s per moon
idle overall: a bot's first hit median 9.0 s from GO over 201 rounds; bots took their own returns in 5/100 duels
novice overall: 375/2747 hits (1.4 per 10 throws), lost 0:2 in 96/300, rounds won by the bots' own snowballs 27/300 duels
novice: rounds won by the bots' own snowballs per 300 duels on seeds 1, 2, 3: 27, 22, 23 (mean 24.0)
FAIL novice: 24.0 rounds won by the bots' own snowballs in 300 duels, mean over 3 seeds (most 1 in 20)
mabel  throws 2555 (ring throws 45%), aimed: mean angle 44deg, mean speed 0.90 vc, wind-up 1.04s, jumped before 1% of throws, jumps 0.7/min, own returns 60, hit the player 111 (21 after most of a lap)
dex    throws 2892 (ring throws 55%), aimed: mean angle 2deg, mean speed 1.04 vc, wind-up 0.27s, jumped before 2% of throws, jumps 1.4/min, own returns 70, hit the player 174 (10 after most of a lap)
pip    throws 2350 (ring throws 59%), aimed: mean angle 15deg, mean speed 1.05 vc, wind-up 0.62s, jumped before 61% of throws, jumps 31.4/min, own returns 58, hit the player 140 (38 after most of a lap)
FAIL: a duel never finished, a novice cannot win, or a personality does not show
```

