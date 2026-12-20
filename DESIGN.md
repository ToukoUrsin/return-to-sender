# Return to Sender — design

Winter GenJam 2026, theme "snowball". Solo, five days, browser.

## Pitch

A snowball fight on an ice moon so small that every throw goes into orbit.
Miss, and your own snowball comes all the way round and hits you in the back
of the head.

Inspiration: Newton's cannonball (*A Treatise of the System of the World*,
1728). Fire a ball from a mountain fast enough and it falls around the Earth
forever. Our cannonball is a snowball and our Earth is a moon you can walk
round in ten seconds.

## The one fact the game is built on

With a single moon, every bound throw that doesn't hit the ground is a closed
ellipse, and a closed ellipse goes back through the point it started from.
So **every orbiting snowball comes back to the exact spot it was thrown from,
at head height, once per lap**. If you're still standing there, it hits you.
No scripting needed: it's Kepler.

Two consequences shape the play:

- **Only flat throws orbit.** The release point is 2.1 units above a radius-10
  surface, so the orbit's lowest point must stay within that 2.1. On Pebble a
  throw more than ~20° above horizontal always comes down (checked numerically,
  see `tools/orbit-check.mjs`). That gives two weapons: the **lob** (direct hit,
  lands) and the **flat fast throw** (orbits, comes back, threatens everyone
  including you).
- **Your orbits come back at head height.** So ducking is the natural
  counter to orbit traffic and jumping is the counter to low direct throws.
  I added a duck (S / ↓); it costs one key and makes the ring readable as a
  hazard you can actually play against.
  **#78:** when one of your own balls would hit you standing (and a duck
  clears it), DUCK! and its key (S or ↓; on phones "hold ▼") pulse over your
  kid, at least 1 s before it arrives (`Game.ownReturn`, simulated 1.6 s
  ahead; ui-check, on Pebble and Big Slow). **#86:** in Snowball Storm too,
  the same cue (`duckCueOn`, storm.js; ui-check's storm row); not in Duel a
  friend, where one cue over one kid would be one player's.
  **#90 (playtest 9: neither playtester saw it, though both were hit by their
  own orbits on Pebble):** the game raised it in time (1.6 s ahead, the
  #78 row of ui-check), but it sat above the
  chevron, which on Pebble's follow camera clamped it up under the score and
  timer, 60+ px off the kid, at 34 px: it read as HUD. Now it is centred on
  the kid (the middle of feet and head), the word at up to 52 px on a
  see-through plate, the key line saying how ("press S or ↓", "hold ▼
  button"); ui-check runs the Renderer at 1280x720 and 390x844 and holds the
  kid's middle inside the cue, whole on screen, ≥ 1 s ahead (`duckCueBox`
  mirrors style.css).
  **#102 (playtest 11): centred on the kid, the plate hid the kid
  completely.** It now sits just past the kid's hat along the kid's own up,
  6 px clear (`DUCK_GAP`), or past the feet where that isn't whole on screen
  below the score; ui-check holds every point of the kid's outline outside
  the plate and the plate within 24 px of the kid.

## View

- Gameplay is 2D in the moon's equatorial plane (z = 0), rendered in 3D with
  three.js. The camera looks straight down the moon's axis, so every orbit is
  a true circle or ellipse on screen and the kids stand on the rim, in
  silhouette against space.
- **Change: the camera rolls to keep your kid at the top of the screen.**
  With a fixed camera, walking to the bottom of the moon flips left/right and
  puts you upside down. Rolling keeps "left is left" and "up is up" for the
  player, and the ball coming "over the horizon behind you" always arrives
  from the same screen side it left on. The bot ends up upside down at the
  bottom, which is fine and a bit funny.
- **Framing camera.** The camera fits a set of points of interest, kept clear
  of the score at the top and the bottom UI (the power meter, and on touch the
  buttons; render.js `bottomUI` mirrors style.css) with a 10 px gap:
  - idle: your kid, the sky above them and the top of the moon (plus the bot
    if it's on your side), so kids are big on screen;
  - while you aim or anything is in the air: the whole orbit (up to the
    highest ball's apoapsis, capped at radius 24), held 1.4 s after the
    last ball so it doesn't pump in and out;
  - the opening's slow motion: close on the back of your head, with the
    incoming ball in frame (and the bonk's first 1.2 s). Before that the
    opening frames the whole moon, the bot and your aim's lap (#74).
  It zooms out faster than it zooms in.

## Numbers (moon 1, "Pebble")

| quantity | value | why |
|---|---|---|
| moon radius R | 10 | |
| kid height | ≈ 3.2 (cartoon) | about a third of the radius: readable on a phone, and the moon still reads as tiny |
| kid hitbox | body circle r 0.7 at 0.8, head r 0.7 at 2.1; ducking: one circle r 0.8 at 0.75 | matches the model; a duck clears a head-height orbit |
| release height | 2.1 | head centre; throws start at the head so returns hit the head |
| lap time at release height | **4.0 s** | short enough that a missed throw returns before you've forgotten it |
| GM | 4π²·12.1³ / 4² ≈ **4371** | derived from the lap time |
| surface gravity | ≈ 44 u/s² | snappy jumps |
| circular speed v_c | ≈ 19.0 u/s | |
| escape speed | ≈ 26.9 u/s | √2 · v_c |
| throw speed range | 4.8 – 30.4 u/s (0.25 – 1.6 v_c) | on the throw curve (below); full power past escape so "too hard" exists |
| orbit band (flat throw) | ≈ 18.4 – 24.5 u/s, always drag 32–78% | the curve is built around it; `tools/drag-check.mjs` measures it in px |
| escape cut-off | 60 units | balls with apoapsis beyond this are gone (preview shows red) |
| walk | 6.5 u/s (moon lap ≈ 10 s) | |
| jump | 13.5 u/s up, 1.7× gravity falling | apex ≈ 2.1, airtime ≈ 0.55 s |
| ball radius | 0.3, shrinks 0.03/s after 2 laps | the ring thins out instead of growing forever; also cap of 32 balls |
| throw cooldown | 0.8 s (player), 0.35 s (bots) | and at most 2 of your balls in the air (#54) |
| hit-stop | 80 ms | the world freezes for a beat on every hit |
| physics step | 1/240 s, velocity Verlet | energy drift 1e-14 over 50 laps |

Drag length → power (`src/throwcurve.js`): full power at 45% of the smaller
screen dimension, a thumb's comfortable reach, but never more than 200 px.
**Change after playtest 5 (#64):** at 1280x720 full power took 324 px, so the
band started at 104 px and a tester's 60–95 px mouse flicks never orbited;
capped, every 80–140 px flick orbits there (`tools/drag-check.mjs`) and the
phone (175 px) is unchanged. **Change after playtest 1:**
power used to be linear in drag length (full at 30%), which left the orbit
band ~25 px of drag on a 390 px phone. Now the drag runs on a piecewise curve
whose middle 32–78% is always the band of a flat throw from where the kid
stands (towards the side you aim; spin, summits and Double Moon included,
simulated where there is no formula). That is ≥ 74 px on a phone and ≥ 93 px
(64–156 px) on a 1280x720 desktop, on every moon. The keyboard power uses the same curve.
**Change in #78:** ↑/↓ used to run the power at a fixed rate, so the band went
by in a blink. Now a tap is one step and a hold past 0.25 s runs it, both much
finer inside the orbit band and just around it (`src/aim.js` POWER, BAND_NEAR).
drag-check: held, the power stays in the band ≥ 1.2 s; tapped, it takes ≥ 20
steps to cross it.

## Physics

- Point-mass gravity a = −Σ GM·r/|r|³ over a list of fixed bodies (two on
  Double Moon).
- A body may spin (`rot`, `spin`): kids stand in their moon's frame and are
  carried along, and a throw adds the surface velocity spin·r. Balls fly in
  the inertial frame.
- A body may have a peak (`peak: {angle, h, w}`); `surfaceR(body, angle)` is
  a cos² bump used by both hitboxes and the mesh.
- Velocity Verlet at 240 Hz with an accumulator; slow motion scales simulated
  time, never the step size, so slow-mo can't change outcomes.
- `src/physics.js` and `src/game.js` have no DOM and no three.js, so the
  whole game, including the scripted opening and bot rounds, runs under node.
- For a single body without a peak the throw outcome (land / orbit / escape) is computed
  analytically from the orbital elements, which is exact and cheap enough to
  draw the orbit band on the power meter. The preview dots use the same
  integrator as the game.

## Throwing

- Slingshot: press, drag back, release. Direction is opposite the drag, power
  is drag length.
- **Change: the drag can start anywhere on the screen, not on the kid.** On a
  phone the kid is a few millimetres tall and under your thumb; on desktop it
  saves aiming twice.
- The kid inherits its own walking/jumping velocity, so throws on the run
  behave physically (matters on the spinning moon).
- A dotted preview: white = lands, ice blue = orbits, red = escapes.
  **#96:** on a run's aims, until a throw of yours orbits, one line on a dark
  plate under the meter says it: "white lands · blue orbits · red flies off"
  (over the meter on phones, clear of the buttons; ui-check fits it).
  - Intro: the whole flight, one full lap.
  - **Change (#42, round-2 judges: "aiming feels like luck", 0 hits from 8
    throws on the hard moons):** rounds used to show only the first 0.4 s.
    Now Pebble and Big Slow show the whole path (to the landing, the escape
    or one lap), fading along its length; Spinner, Double Moon and the
    Mountain show the first 60% of a lap. Still a fight there, but you can
    see where it's going.
  - The preview flies against every kid, carried round by the moon's spin
    (no walking or jumps: what you can see). When it meets an opponent, that
    kid gets a target ring with a dot in your colour (#96: it had four ticks
    at the diagonals, which read as a "no" sign) and the dots stop there; when it
    comes back at your own head, a small amber warning sign shows by your kid.
  - Escaping throws keep their red dots bold to the end.
  - A novice who wiggles the drag until the ring lights (tools/novice.mjs,
    `ring: true`) hits at least once in every duel on every moon
    (tools/aim-check.mjs): ~4-6 hits per 10 throws, against 1-2 without it.
- The power meter appears while dragging and always shows an orbit band (the
  "goes all the way round" zone), on every moon: the current angle's, or,
  where that angle has none (too steep, or blocked), the flat throw's,
  dashed.
- **Spam doesn't beat aiming (#54, round-3 judges: three quick drags scored
  a hit at once).** Your reload is 0.8 s and at most two of your balls fly at
  once (the halo doesn't count). While you drag, a thin bar under the meter
  fills with the reload and two pips show the balls you may still throw.
  tools/drag-check.mjs: eight releases in 2 s throw two.
- **No silent releases** (playtest 1: 5 drags, 3 throws). A release up to
  0.4 s early (the last 0.4 s of the reload, the ROUND banner before GO!) is
  held and thrown as soon as it can be. Any other refused release, or a tap,
  shakes and greys the meter with a reason ("Reloading…", "Two in the air:
  wait", "Wait for GO", "Not while ducking", "Drag further back"). On a throw
  the meter goes at once. The
  release point is read from the pointerup itself, so a quick flick that ends
  before the next pointermove still counts; the dead zone is 10 px.

## Scripted opening ("the joke always lands")

1. The player kid on top, one bot on the far side. Hint: **Drag back and let go**.
   The intro bot is a dummy: balls pass through it and it ducks when one comes close.
   **Never a still screen (#54):** 4 s with no throw (at the start, or after a
   miss) and the meter comes up showing the orbit band, filling to it, while a
   small hand does the drag back from your kid; a throw ends it.
2. Throw:
   - **Lands:** hint "A bit harder, and flatter" (the meter's orbit band shows where to aim).
   - **Escapes:** hint "A bit softer".
   - After a miss, training wheels: the next throw is quietly clamped to within
     6° of horizontal and into the middle of the orbit band (#74: was after two).
   - **5 s and no throw at all (#58, #74):** "Watch Mabel, or throw to skip":
     Mabel throws a flat orbit, it comes round and bonks her (RETURN TO SENDER
     in slow motion), and the duel starts. **Change after playtest 5 (#64):**
     you used to duck, locked, through the demo ("Hold on…"); now you can throw
     on every frame of it, her ball passes through you, and your throw ends the
     demo at once (`tools/intro-check.mjs`).
   - **Change after playtest 7 (#74: ~45 s from Click to start to the first
     scored round):** the demo was at 8 s for anyone without an orbit, then
     "Your turn" and one more miss before the duel. Now it comes only if you
     haven't thrown, the duel follows it, and 12 s in with nothing of yours
     flying the duel starts anyway. The card after the opening is a 1.2 s
     banner with no demo throw. intro-check times ten scripted first runs
     (good throws, misses, idle, a throw into Mabel's demo) from the start to
     the first GO: at most 20 s each.
   - **Orbits:** the player kid is frozen in place (controls off, so you can't
     accidentally dodge). The bot ducks. Long lazy ellipses are fast-forwarded
     (up to 3×) through the far side so it never takes more than a few seconds.
   - From the first frame the camera shows the whole moon, Mabel included, and
     the lap you aim (#74: the first aim used to be close on your kid, with
     Mabel and most of the moon off screen; camera-check).
3. At 90% of the lap, time eases to 0.3× and the camera pushes in on the
   player's head (#74: was 86% and 0.2×, ~2 s). The ball comes over the
   horizon behind them. Bonk.
4. The lap is drawn as a glowing ring, the postal stamp **RETURN TO SENDER**
   slams onto the screen (2.8 s, the close-up for its first 1.2), then round 1
   starts.

**Change: live slow motion instead of an after-the-fact replay.** The player
watches the real ball come back in slow motion as it happens; a replay would
show it a second time after the surprise is spent. The glowing ring gives the
"look what happened" beat afterwards.

## Rounds

- Each moon is a best-of-3 duel against that moon's one or two bots (first to
  2 rounds, at most 5 rounds with ties). Under 60 s per round. The player wins a round when every bot is
  knocked out and loses it when hit. Time-out: no point.
- **The ring snowballs.** During a round, orbiting balls are a hazard you
  build: a flat orbit from head height comes back to head height. When a round
  ends, nothing more is knocked out (the round is decided), and every ball
  still in orbit stays up: during the next round's banner it rises into the
  **halo**, a lane around the whole system just above every kid (on Double
  Moon, one ring around both moons). Each round's survivors stack a little
  higher (0.35 units, for three steps: 4.35–5.7 above the highest ground), so
  by round 3 the moon wears a visible ring of snowballs. Up there a ball never
  melts and nobody standing reaches it; a live ball that knocks one (meeting it
  at a relative speed above their mean speed) bursts it in a puff, and flies
  on. Everything else still flying is cleared. Each moon's duel starts clean.
  **Change after playtest 7 (#74: "The halo fell on you" on a player who never
  jumped):** a knocked ball used to fall and hit like any other, and its hit
  was the halo's. Now only a jump brings the halo down on anyone (ring-check:
  in seeded duels a kid who never leaves the ground is never hit by a ball from
  the halo). A burst ball doesn't rise again, so the knock takes a harder
  meeting than before (0.6 of the mean speed), or Double Moon's halo at round
  2's start fell under ring-check's median of 3.
  - **The halo bites (#54, round-3 judges: "it changes nothing about how you
    play").** A jump puts your head in reach of the lower lanes; touch a halo
    ball in the air and it comes down on you (HALO DROP, a knockout; nobody's
    hit in the stats). A hop never reaches. So jumping to dodge gets riskier as
    the halo grows (tools/ring-check.mjs, share of jumps that bring one down
    on the single moons: 0 balls 0%, 4 ~30%, 8 ~45%, 12 ~60%; on the
    Mountain only from the summit; on Double Moon the ring round the pair is
    out of reach where the kids stand). Rounds with a halo of 8+ still end in
    a median ~20 s, nearly never on time. Once the duel is over nothing
    knocks the halo down: it is what the results card counts.
  - **A halo you see decide things (#68, playtest 6: in ~14 live sessions
    every card said "The halo 0").** The last bot standing now and then
    *dares* a jump up into a thick halo (4+ balls) as a ball comes over (Dex
    more than Mabel and Pip; from round 2, so round 1's halo builds as
    before, and 3x as often from round 3; never when it is behind: it shows
    off when it can afford to, so a drop levels the duel instead of handing
    a leading player the win, which made Spinner a walkover), and a little
    under half
    the time it reaches one: THE HALO!, a point for you. Never with a ball
    of its side's coming by while it would be in the air (a bot in the air
    can't dodge, and those dares doubled the rounds the bots' own snowballs
    gave away; barring it whenever one flew at all left too few dares, since
    some orbit almost always), while it aims, or
    with a stall's throw due. ring-check: in the novice duels that reach
    round 3, a halo drop in at least 30% of them (40% before #78, whose
    round 1 builds no halo; Pebble, with no dares, is left out). (Hanging the halo lower
    was tried too: it raised the drops less than the dares and the rounds
    the bots' own snowballs gave away more, so the lanes are as they were.)
    **#72:** Pip dares far less (0.05 a second, was 0.15). Alone on Spinner
    he is the last one standing from GO, and the spin carries him under the
    halo far more often than anyone on a still moon, so he dared all round
    long: his own drops decided most of Spinner's round 3s, and a novice won
    63% of duels there (38% before the dares; now ~45%). (A bot alone on its
    moon without the 3x was tried first: it took Pebble's drops too, and
    giving them back through Mabel cut Pebble's duels under 45 s.) bot-check
    holds every moon's novice win rate to at most 55%. **#74:** with knocked
    halo balls bursting instead of falling on the novice (who stands still),
    Spinner went back to 62%: Pip aims tighter there now (Spinner's `diff` 0.5,
    was 0.15), ~48%.
  - The "ROUND 2" banner says "RING OF n"; a faint ring count sits next to the
    score (**#90:** not in round 1 of a run's moon, whose balls puff away: it
    and its line "snowballs still in orbit: the halo" promised a halo that
    never came; `ringOf`, ui-check; a storm and a duel count from round 1);
    at the end of the duel the last survivors rise too, the camera pulls
    back to show the whole halo for a beat, and the results card says
    "Ring: n snowballs".
  - Mid-round: a ball that gets 1.15 laps round the system without hitting
    anyone rises into the halo right away, into that round's own lane, so the
    ring grows during play. The first lap still comes back at head height (past
    1 lap so the thrower's own return comes first). **#78:** only from round
    2 (game.js `HALO_FROM`); in round 1 such a ball puffs away, so a
    newcomer's first round has an empty sky (not in Snowball Storm, one long
    round whose halo collects from the first lap; nor is Pebble's gentle
    opening, `gentle: 0` in storm.js; nor in Duel a friend, two players who
    know the game, where an empty round 1 between two scripted players could
    run to the clock: versus-check). The balls still up when round 1
    ends rise as before, so the halo first shows in round 2's banner
    (ring-check: the halo is empty all through round 1, on every moon; the
    medians after two rounds are now ≥ 1 on Pebble, ≥ 5 on Big Slow, ≥ 3
    elsewhere).
  - Grace: for 1.5 s after GO, carried-over balls can't hit anyone.
  - Why a scripted climb, not physics: with every orbit lethal at head height,
    headless duels (playtest 1, ring-check) never kept more than ~1 ball alive
    into round 2, so the theme's ring was never on screen.
- Orbiting balls shrink away from their 4th lap (halo balls don't), and at
  most 12 are in orbit: the oldest puffs away first.
- Two balls that touch only destroy each other when they meet head-on
  (relative speed above their mean speed). Grazing balls in the same lane bump
  (an elastic swap along the line between them) and fly on.
- Bot difficulty starts at the moon's `diff` (−0.25 Newton's Mountain, −0.15
  Big Slow … 0.5 Spinner, and −0.35 Pebble: −0.45 from #78, raised in #96 with
  Pebble's free own returns; below 0 is looser than the old easiest) and rises
  0.06 per round. (#64: the Mountain's was −0.1; with the bots dodging their
  own returns, a novice there wins its rounds by hitting, so its two bots aim
  looser.) The
  comeback rule and the player read move it from there (see Bots).
- A breather at the start of each round: bots never throw in the first 3 s
  after "go", and their first throws in round 1 are slow high lobs (the moon's
  `lobs`, 2–4). Extra bots start 1.5 s later each.
- **Pebble teaches (#78).** Pebble is where a newcomer learns the game, so it
  is meant to be won: a novice wins ≥ 65% of duels there (bot-check; ≤ 90%).
  Mabel aims loosely there (`diff` −0.45, was 0.4) and is gentle for the first
  15 s of every round (`gentle: 15`): only telegraphed throws she has flown
  and seen miss every kid (standing or jumping) until that window is over, no
  throws for the halo or the ring, no dares. bot-check: no ball of a bot's
  knocks the player out in those 15 s (a ball the player knocked on aside).
  One who repeats one drag over and over still meets a difficulty of at least
  0.4 (from 4 repeats, full at 6), so the repeated drag wins ≤ 20% there.

### Balance against a new player (`node tools/bot-check.mjs`, novice mode)

The first outside playtest (on 1ac6acd): a judge landed 0 hits in ~10
throws and lost every moon 0:2. bot-check models that player
(`tools/novice.mjs`):
- aims at where the bot is now (no lead), with large errors: 23° in angle,
  and 0.08 × the screen's short side in drag length, through the real power
  curve;
- throws 2.5–4.5 s after GO, then every 3.5–6.5 s;
- notices a quarter of incoming balls (its own coming back: 40%) and jumps or
  ducks 0.3–0.6 s late; since #78 it also sees the DUCK! cue 70% of the time
  and ducks on it, as late, until the ball has gone by.

Calibrated on 1ac6acd (`node tools/bot-check.mjs 30 novice --at 1ac6acd`
loads that build from git), it gets 0.9 hits per 10 throws and loses 0:2 in
~80% of duels. Today, per moon, bot-check asserts:
- it wins a round in ≥ 50% of duels;
- it wins the duel in ≥ 65% on Pebble (#78, the teaching moon) and ≥ 30% on Big Slow;
- it wins at most 55% of duels on each moon but Pebble (at most 90% there);
- median duel ≥ 45 s;
- a bot hits it in round 1's first 12 s in at most half the duels.

Typical (60 duels per moon): wins a round in 60–93%, wins the duel in
28–62%, median duels 50–90 s. Its biggest killer on Pebble and Big Slow is
its own returning ball, not the bot.

**Your own returns (#96).** Playtest 10 (two agent playtesters, both ranking
it first) lost 6 of 6 Pebble duels, "every point against me was my own
snowball returning", against "Mabel goes easy on you here". Now on Pebble an
own return still knocks you down (RETURN TO SENDER, the joke stays) but gives
the bots no point ("free on Pebble" under the stamp): you get up after 1.4 s
where you fell and the round goes on. On the other moons the first own return
in each duel is free ("first one's free"). Since #102 (playtest 11: a
beginner's first two storm mittens went to their own returns at 0 points)
the first of a Snowball Storm is free too; never in Duel a friend. While
you are down the line over the meter says why ("Free on Pebble: get up!",
"First one's free: get up!"), not "Knocked out!". The results card counts them ("Own returns, no point to them";
`Game.freeReturn`, `stats.freeReturns`). While you are down the bots still
aim at where you get up, and a gentle bot's throw still misses that spot
(else a knockdown was cover: a spammer won 23%). Pebble's `diff` went from
−0.45 to −0.35 to keep the spammer at ≤ 20% and the novice at ≤ 90%.
bot-check's `noduck` mode, a novice who never ducks or jumps (novice.mjs
NO_DUCK), wins ≥ 60% on Pebble; in every mode no Pebble round is lost to the
player's own ball, and elsewhere at most one own return a duel is free.

Duels are seeded and run on a counting clock, so the rates are the same
every run. `--seed n` checks another sample, `--moon id` one moon.

## Bots

- **Aim:** simulate candidate throws (both directions, a fan of angles and
  speeds) with the real integrator and pick the one that comes closest to the
  target's predicted head position, penalising flight time. 30% of throws are
  "show-off" shots: flat, long flights (Around the World attempts).
  Aiming is a generator that runs ~2.5 ms per frame over a few frames (it
  reads as a wind-up) so phones don't hitch.
- **Error** by effort (below): Gaussian noise on angle (1.5° + 12° × (1 −
  effort) × the style's `aimErr`) and speed (1.5% + 14% × …).
- **Effort** = the moon's difficulty, then:
  - comeback: −0.25 for every round the bots have won this duel, +0.05 for
    every round they've lost. So a leading bot eases off, a trailing one tries
    harder, and the 1:1 decider is still relaxed. Their pauses stretch
    likewise (× 1.5 per round won).
  - player read: bots watch how much of the time the player is on the move
    (walking, jumping, ducking; smoothed over ~6 s). Against a player moving
    40%+ of the time, effort +0.8, no easing off, shorter pauses, and no
    lobs or warm-ups. A new player stands and throws (~1% on the move); a
    strong bot player moves ~45% of the time.
  - two bots on a moon are each lazier: pauses × 2, 10% less noticing. You
    have to knock out both to win a round.
  - **pressure (#54, round-3 judges: Mabel needed ~45 s for her first hit on
    a kid standing still, a 0:2 duel took ~2:50):** from round 2, as the
    player goes 3.5–7 s without throwing (and, slowly, as a round passes
    15–30 s), effort rises by up to 0.6, the comeback's easing off fades out,
    pauses halve, the bot takes a finer second look at its best throw, and it
    walks in on a kid more than 1.3 rad round its moon. Wind-ups stay as long
    as ever. Against a player standing still, the first bot hit in rounds 2+
    now comes at a median 10–14 s (16–31 s before); a player who keeps
    throwing (the novice) mostly meets the old bots.
  - **straight play (#58, round-4 judges: a player who never threw won, the
    bots hit themselves; repeating one drag beat them):** in every round,
    a player with no throw since GO (from 4.5 s), 7–10 s without a throw, or
    the same throw 2–3 times in a row turns the bots careful: no lobs, warm-ups
    or ring throws, any angle, nothing that comes back on the thrower within
    6 s, their own balls watched, a duck instead of a jump under the halo, and
    a repeated throw is seen coming. Bots on the same moon keep 4 units
    apart (see Keeping their distance). In bot-check an idle player loses
    every duel (CHECKS.md has the first hit's median and the repeated drag's
    wins on Pebble).
- **Dodge:** every 50 ms each ball is simulated 0.75 s ahead; if it would hit
  the bot, the bot decides once whether it noticed (more likely at higher
  effort). Then: walk away if there's time, duck if it's high, jump if it's low.
- **The last one standing (#64, playtest 5: a tester won Pebble 2:0 without a
  hit, and Mabel went down to her own snowball twice).** A bot whose knockout
  would end the round always sees its own (and its teammate's) balls coming,
  1.6 s ahead, and plans the dodge afresh every 50 ms (`Bot.ownDodge`): out
  from under one coming down on it, a long duck under one over its ducked
  head, else a jump timed to be high enough when it arrives, standing still
  for its last moments. It doesn't hop or jump into one of its own side's
  balls overhead. A first bot down on a two-bot moon still takes the funny
  ones. bot-check asserts rounds decided by the bots' own snowballs in at
  most 1 in 20 of the novice's duels.
- **Looking before it moves (#72: those rounds crept back to ~1 in 12, and
  testers called them unearned).** About 2 in 3 of them ended with the last
  bot in the air: a jump (its plan for one ball, a dodge of yours, one of
  Pip's hops) straight into another ball of its own side's. Now, every frame,
  the last bot standing (and any bot playing it straight) flies each of its
  side's balls 1.6 s ahead against what it is about to do: stand, walk,
  duck, jump or hop (`Bot.guard`). If that meets one, the first of the
  others that meets none (nor a ball of yours it saw coming) is done
  instead: a duck if the hit is under 0.6 s away, else a step aside. Its
  aim also counts the moon's spin when it checks a throw for coming back on
  itself (on Spinner a throw back to where it stood missed it, one to where
  the spin would carry it counted for nothing), and the last bot never picks
  one that does (round 1's warm-ups aside). bot-check, mean over three
  seeds: 6.0 of 300 novice duels, was 24.
- **Keeping their distance (#64: Mabel walked up to point blank on Newton's
  Mountain).** A bot never walks nearer the player than 6 units round the
  moon (other kids: 2.5); bot-check asserts ≥ 5 apart in its duels where the
  player doesn't walk (idle, novice, the repeated throw). A ball of the
  player's repeated throw is seen coming 92% of the time (was 85%).
  **#74 (playtest 7, Double Moon: Pip and Dex on one spot, their tags
  merged; on a phone Pip stood in the neck by your moon, under your
  chevron):** two bots keep 4 units apart, measured at the lower ground of the
  two and 0.15 s ahead at the speed they close (both walking in, they used to
  slide on to ~3.4), and on Double Moon no bot walks into the neck (1 rad
  either side of the point facing your moon). bot-check asserts ≥ 3.7 and
  ≥ 0.9 rad in every mode.
- **Strong players still get a fight:** in bots-vs-bot duels (the player's
  bot at a fixed effort of 0.6), the player wins 30% overall (#64's run; 33–44%
  before the last bot dodged its own returns, 29% before #23); bot-check asserts 15–50%, with mean duels of 25–50 s per moon.
- **Self-hits:** easy bots don't consider their own returns when aiming, and
  notice their own returning balls less often (they come from behind). In
  headless bot-vs-bot duels RETURN TO SENDER is still the commonest trick
  on most moons (CHECKS.md, bot-check's bots lines). Funny, and it teaches
  the rule; since #64 it rarely decides a round (see the last one standing).
- **Warm-up:** each bot's first two throws in round 1 have 2.2× the aim
  noise.
- **Before a throw** (read by the renderer as `kid.windup` 0..1): a "ready"
  stop (`ready` s), maybe a hop (`preJump`), then the wind-up (`windup` s).

### The crew (`src/crew.js`)

Three schoolyard kids. The personality is in what they do; `bot-check`
measures it and fails if it stops showing.

| | Colour | Plays | Measured (bot-check) |
|---|---|---|---|
| **Mabel** | green parka | the lobber: only high arcs (48–80°), a long 1.1 s wind-up, slow to throw again, walks out of the way | mean throw ~45°, wind-up ~1.1 s |
| **Dex** | purple parka | flat and fast: −4–18°, ≥ 0.9 of orbit speed. A "ready" stop (0.6 s), then a snap 0.25 s wind-up. Throws often, goes for Around the World (more from the summit), ducks. Never lobs, so his breather is a longer wait | mean throw ~2°, ~1.1× orbit speed, wind-up ~0.25 s |
| **Pip** | yellow parka | the panicker: hops before most throws, hops around near misses, never walks out of the way. Often jumps far too early, even at high balls. Sloppy aim, misses their own returns | jumps before ~85% of throws, 12–19 jumps/min vs < 1, wind-up ~0.8 s |

bot-check fails if the margins go:
- Mabel's mean angle is > 40° and > 20° above the others';
- Dex is < 12°, ≥ 0.97× orbit speed and 0.1 faster than Mabel;
- wind-ups run Mabel > Pip > Dex, each ≥ 0.25 s apart;
- Pip jumps 2.5× as often as the others (and > 6/min more), before > 50% of
  his throws.

Casting: Pebble Mabel · Big Slow Mabel & Dex · Spinner Pip · Double Moon
Pip (your moon) & Dex · Newton's Mountain Dex & Mabel. Names and colour dots
appear on the name card and the results card; trails are in each kid's colour.

**Speech bubbles** (`Banter`): a bot hit by its own ball always speaks
("Wait, that's MINE", "WHY IS IT BACK"); otherwise sometimes when hit or
when hitting you, almost always when you got them Around the World, and Pip
yelps now and then. At most one on screen, 7 s between bubbles (own returns
excepted), lines ≤ 24 characters. In headless duels: ~2 per minute. #64
(a bubble sat on the player and Pip on Spinner): over the speaker's head if
that is clear of every kid, else shifted along (the tail still over the
speaker) and then lifted to the first clear place (`Renderer.bubbleSpot`;
camera-check, every 0.5 s of its duels).

## Trick shots

Detected from each ball's swept angle around the primary:

- **Around the World:** hit someone else after ≥ 1 full lap.
- **Return to Sender:** your own ball hits you (round goes to the other side).
- **Double Return:** your own ball hits you after ≥ 2 laps.
- **Moon Bank** (Double Moon): a hit after the ball passed close to the other moon.

Each trick is an event: a postal stamp in its own ink with a short line
under it (Around the World blue, "ONE FULL LAP" / "2 LAPS"; Moon Bank gold,
"OFF THE OTHER MOON"; Return to Sender red, "YOUR OWN BALL" / "THEIR OWN
BALL"; Double Return violet, "TWICE AROUND. TWICE."), and a sting made in
code (a run up the scale; a ping-pong; a sad slide down; the slide twice).
No extra pause beyond the 80 ms hit-stop. One stamp at a time: stamps have a
priority (trick > round result > info), and a lower one waits until the
higher one has gone, so "ROUND 2" never cuts off a trick. A stamp lands at
its usual place (30% down) if that is clear of the kids and your aim, else at
the nearest clear spot, and holds still once it has landed (#64: SNOWED! sat
on the player and Pip on Spinner; `Renderer.stampSpot`, camera-check). With
no room clear of the kids anywhere (a wide shot of Double Moon, kids spread
top to bottom), it lands smaller, 0.8× then 0.65×; only if even that has no
room does it sit over a bot in the air or knocked out, never on you (#74).

The results card counts Around the World and (on Double Moon) Moon Bank
hits, bots returned to sender, and Double Returns you took; the finish
card totals them.

## Moons (levels)

Each moon opens with a name card (2.8 s). While it shows, the kids stand
still and one or two gold "ghost" demo balls fly the moon's idea: a teaching
shot without text. Ghosts are harmless and leave long gold trails. **#54:**
the card says "watch the throw · tap to skip" and any tap, click or key skips
it; a demo ball still up when the round starts fades out during the banner,
so none is on screen at GO (tools/levels-check.mjs). Straight after the
opening (#74) Pebble's card is a 1.2 s banner with no demo ball: you have
just seen the throw (intro-check).

1. **Pebble** — R 10, 4 s lap, one bot. The scripted opening plays here on
   the first run only. Dawn: a navy-to-rose sky, a faint aurora, far-off
   moons, a lantern by your start (#97, see Look).
2. **Big Slow** — R 13, 6.5 s lap, two bots. Demo: one long lazy lap.
3. **Spinner** — R 10, surface turns at 0.45 rad/s, one bot. Demo: the same
   throw twice from the same spot, once with the spin (it orbits) and once
   against it (it lands). **#96:** the camera rolls with your kid as on the
   other moons (playtest 10: with the roll fixed so you saw the ground move,
   "the kid rides to the bottom, drawn upside down, drag direction flips");
   the turn shows in the sky, Pip riding round and the bent paths
   (camera-check: upright within 12° from GO, 390x844 and 1280x720).
4. **Double Moon** — two R 6 moons 19 apart, player and a bot on one, a bot
   on the other. Demo: a figure-eight found by search. Portrait phones get
   the pair stacked vertically (`up` per orientation, chosen at moon start).
   Moon Bank trick. Throw outcome comes from simulation, not Kepler.
5. **Newton's Mountain** — R 10 with a peak 5 tall, two bots. Demo: a flat
   throw from the summit going all the way round, the 1728 diagram. Bots
   wander uphill. Flat throws from the summit orbit ~3–4× as often as from the
   lowlands (`node tools/levels-check.mjs`), so the hill is worth holding.
   **#78:** you start on the summit's side, a short climb from the top, and
   the camera rolls with you as on the other moons (it was fixed with the
   summit up, which on a 390x844 phone left you at the side of the screen);
   its framing counts the peak, so the whole moon stays in view as it turns
   (camera-check: upright within 12° from GO, 390x844 and 1280x720).

## Run, cards and saving

- Title: the kid idles on Pebble under RETURN TO SENDER set in an arc in the
  sky, a gold ball circling. One quiet line: "Newton's cannonball (A Treatise of the System of the World, 1728): …" (the figure was published in 1728; Newton died in 1727). Tap, click,
  Space or Enter starts.
- A run is the five moons in order, with **three mittens** (lives). After each
  duel a results card shows WON/LOST, the mittens left, how each side scored,
  the ring and the tricks; its button goes on (Enter too). How each side
  scored (#68, a playtester read "Their 2: 0 hits, 2 your own snowballs, 0
  halo" as garbled) is two short blocks of plain rows, only the ways that
  happened: "You scored 2: You hit them 1, Their own snowball got them 1",
  "They scored 1: Your own snowball got you 1" (ui-check holds them to the
  score over seeded duels).
  - Won: "Next moon" (or "Finish" after the last).
  - Lost: costs a mitten and offers "Try again": the same moon again, its
    name card saying TRY AGAIN, without the demo throw. The opening never
    replays, even after losing Pebble.
  - The third loss: "Finish", and the finish card says "Out of mittens on
    <moon>".
- The name card shows the mittens left under the crew. The finish card shows
  moons cleared out of five, mittens lost, totals, the best result, and Play
  again (three new mittens, from Pebble).
- Best result: `localStorage['rts-best']`, ranked by moons cleared, then fewer
  mittens lost, then hits, then fewer own returns (`better()` in run.js).
  Bests saved before mittens have no `mittensLost` and read as 0 mittens lost
  (`readBest()`). `rts-intro-done` makes replays skip the opening.

## Snowball Storm (the endless mode, #79)

Playtesters: each duel is a 30–60 s skirmish, and the halo was a counter most
players only saw in the HUD. The storm is the long, score-chasing loop, and in
it the halo is the thing you watch grow.

- **One click** from the title ("Snowball Storm", beside the run's button; also
  `?storm`). No opening, no name card: wave 1 starts on its round banner.
- **One moon:** Pebble at night (`STORM_LEVEL` in storm.js: same moon, props
  and lap, a black sky, a faint blue aurora). storm-check holds its colours to
  levels-check's bars.
- **Bots join one by one:** Mabel, then Dex, then Pip and Mabel together, and
  so on round the three, one bot a wave at first, then two, then three
  (`STORM.waves`). From its second go a bot wears a new hat (`HATS`). A wave
  is cleared when all its bots are down; the next comes in.
- **Three mittens:** a snowball on you costs one, and the wave starts again
  without the bots you already knocked out. The last one ends the storm.
  The first of your own returns is free, as on the moons (#102).
- **The halo never clears.** What is in orbit when a wave or a life starts
  rises into it (as between a duel's rounds), and so does every ball that laps
  without hitting anyone. Its cap is 40, not a duel's 12. Halo drops work as in
  a duel. Each ball drawn with its trail is two draw calls, so in the storm the
  halo is drawn as one instanced mesh per side (render.js `haloInstances`), and
  perf-check runs the storm with its halo held at 40.
- **Score:** every bot knocked out is worth the combo, 1 to start. Your Around
  the World raises it by one before it scores (and a Moon Bank would on a moon
  with a second body, which the storm's isn't). A lost mitten puts it back to 1.
  The best is `localStorage['rts-storm-best']`, shown on the title; a storm
  that scored 0 is never a best (#102). The end card's "Halo at its biggest"
  is the biggest the HUD showed: unlike a duel's end, the storm's doesn't lift
  what is still in orbit into the halo (it read 8 over a HUD of 11).
- **The music builds with the halo:** four stages in A (`STORM_TUNES`, from 0,
  4, 9 and 15 balls), each faster or busier: the sparse figure, the full
  figure, sleigh bells, then a faster tempo. It changes on a bar line.
- **The bots don't adapt in the storm.** In a duel they try harder against a
  player who keeps moving and ease off when they lead (Bots). In the storm that
  punished skill: the first measurement had the strong player scoring less than
  the novice. So the waves set the pace (`difficulty`: 0.1, then +0.06 a wave,
  up to 0.7), and only the pressure on a player who stops throwing stays.
  storm-check holds both ends: a novice must survive a median 60 s or more and
  knock out the first bot in at least half its storms, and a strong player must
  score more than a novice.

## Duel a friend (#80)

Playtesters: "a snowball fight whose whole joke is 'your miss comes back for
you' begs for local 2-player." Two players on one keyboard, best of 3 rounds,
no bots, outside the run (no mittens, no best saved).

- **Where:** "Duel a friend" beside the start button on the title. Hidden where
  no pointer is fine (phones, tablets: `body.no-keys`); a touch laptop keeps it.
  `?duel=N` starts one straight away on moon N.
- **Controls card first** (a `#card` postcard): pick a moon (any of the five,
  Pebble first), both players' keys in two columns, Start duel or Back. The
  rows are built from the bindings themselves (`versus.js controlRows`), so the
  card can't name a key the game doesn't read. ui-check sizes it from
  style.css: about 600 x 420 px, inside 1280x720 without scrolling, clear of
  the icons.
- **The split:** P1 = A/D walk, W jump, S duck, hold Space to aim (A/D angle,
  W/S power), let go to throw; a mouse drag throws for P1 too. P2 = ←/→ walk,
  ↑ jump, ↓ duck, hold Enter to aim (←/→ angle, ↑/↓ power). No key is shared,
  and neither uses the solo aim keys F/J. While a player aims, their walk keys
  turn the aim and their jump/duck keys set the power, as in solo keyboard
  aiming (the same `KeyAim`, a `Pad` per player in `src/versus.js`). No Shift
  fine-aim in a duel (one Shift for two players).
- **In the game:** P1 is the player and P2 takes the one bot's place (role
  `p2`), so score, rounds, causes and the results card work unchanged; both
  kids are `human` (the player's 0.8 s reload and two-in-the-air cap). P2
  wears the blue parka. On Pebble the two stand either side of the top
  (±1.1 rad), facing each other; elsewhere P1 is on the player's spot and P2
  on the first bot's, facing each other where they share a moon.
- **Camera:** a duel never follows one kid (that turns the other upside down):
  the roll holds at the moon's up and every kid is framed, as on the
  fixed-camera moons. No "you" chevron; a P1 and a P2 name tag instead.
- **Two previews at once**, each with its own dot pool and arrow, outlined in
  that player's parka; the dots keep the outcome colours (white, blue, red).
  The second pool is built the first time a duel needs it. The meter is off in
  a duel (one meter can't be both players'); a refused throw still says why,
  prefixed "P1:" or "P2:". The target ring follows P1's aim.
- **Stamps name the players:** "P1'S OWN BALL", "P2 · ONE FULL LAP", "IT CAME
  DOWN ON P1", and a plain knockout "SPLAT! / P2 TAKES THE ROUND". The name
  card reads "DUEL · BEST OF 3 / PEBBLE / ● P1 vs ● P2".
- **Results card:** "P1 WINS 2:1" in the winner's colour (a draw if five
  rounds time out level), how each player's rounds were won, the ring;
  Rematch (Enter) or Title. P and Esc pause, mute works, as in solo.
- `tools/versus-check.mjs` drives two scripted keyboards on the real game:
  each walks, jumps, ducks and throws on their own keys only, both aim at
  once, each knocks the other out, and a whole best of 3 finishes on every
  moon (15 seeded duels); and through the Renderer (stand-in GL, 1280x720):
  a still camera with both kids on screen, both previews in the players'
  colours, the tags, no chevron.
- **#90 (playtest 9: Start duel crashed in a real browser, 7 of 7 tries):**
  a button swaps the run's game between frames, and main.js took the new one
  only after that frame's controls, so the first duel frame read P2 from the
  title's game, which has no bots ("reading 'theta'"), and the loop died on a
  bare title. main.js now takes `run.game` before the controls every frame
  (`takeGame`), a throw in a frame is kept and the loop goes on, and
  `window.__rts.smoke()` returns `{ state, errors }` for
  `tools/browser-smoke.md`, the clicks run in a real browser after each merge
  (node can't run main.js). Space or Enter on the controls card presses its
  button once (Space used to only focus Start: input.js kept every Space from
  the page as a jump key). versus-check models main's frame order from the
  title on every moon, and the card's keys through the real Input.
- The first keyboard aim (flat, 60%) sails over the other kid on Pebble and
  comes round to its thrower: in a duel too, a careless first throw is the
  joke. versus-check's players take power off until the preview says hit.

## Controls

- Mouse: drag anywhere to throw. A/D or ←/→ walk, W/Space/↑ jump, S/↓ duck.
- **Keyboard only** (`src/aim.js`): hold F or J to aim, with the same preview,
  power meter and opening training wheels as a drag. While aiming, ←/→ swing
  the aim over the kid (flat right → straight up → flat left, 75°/s), ↑/↓
  set the power (55%/s), Shift slows both for fine work; let go to throw,
  Esc cancels. The aim is remembered between throws, so a good one can be
  repeated and nudged. The first aim is flat at 60% power: on Pebble that
  orbits, so "hold F, let go" lands the opening's joke. The title lists the
  keys in words on a dark plate (not on touch screens; #68: the light grey
  line with arrow glyphs didn't read on the white moon), and the opening's
  first hint adds "(or hold F)".
  `tools/aim-check.mjs` gets through the opening with keys only and checks the
  keyboard reaches every throw a drag can.
- On a name card, a press (the start of a drag) or F skips it, and the aim
  goes on through the ROUND N banner; a release there is held for GO like a
  drag's (#58). **#74 (playtest 7: that drag only dismissed the card):** the
  release-early buffer is 0.4 s, and a drag let go 0.3 s after its press
  came a second before GO, so it said "Wait for GO" and was lost. The drag
  (or key aim) that skipped the card is now held for GO however early it is
  let go (ui-check).
- Pause (#58): P, or Esc when not aiming; on phones a pause button beside
  motion and mute (#68: up to 600 px wide the three stack in a column at the
  top right, so the score and its ring line fit between them and the edge).
  Leaving the tab pauses too. A tap on the overlay plays on.
- Touch: drag anywhere to throw; on-screen ◀ ▶ bottom-left, jump bottom-right
  and duck (hold) beside it (#68: ducking is the counter to a head-height
  orbit, and phones had none). Multi-touch: walk with one thumb while aiming
  with the other.
- In the opening's slow-motion return after the bonk, a press or a release
  says "Hold on: watch this!" on the meter (#68: a drag there did nothing you
  could see).
- **Reduced motion** (the wave button left of mute; follows the system's
  `prefers-reduced-motion` until you pick, then remembered as `rts-motion`):
  no screen kick or shake, the hit flash becomes a soft slow fade, the camera
  moves and rolls at under half speed, stamps, name cards and bubbles fade
  in instead of slamming, and nothing bobs or breathes. Gameplay and timings
  (hit-stop, slow motion, round clock) are unchanged; `tools/motion-check.mjs`
  checks the game code never reads the setting.

## Look

- Packed snow under a low sun: a smooth sphere with soft drifts on the
  visible face (none on the rim, so the silhouette is exactly the physics
  radius), blue-tinted hollows, twinkling sparkles where the sun hits, a
  fresnel rim glow in cold blue.
- Props on the rim so you can tell where you are on the curve: two snowmen,
  pines with snow caps, an igloo, a waving flag. Footprints that fade.
- **Pebble's own look (#97, playtest: "the plainest screen in the game", and
  the one everyone sees first, title included):** the same white snow (the
  ground every other moon is measured against), now under a navy-to-rose dawn
  gradient with a faint green aurora loop, three dim far-off moons (one draw
  call; placed for the opening shot so all three show on a desktop and the
  small high one on a phone, clear of the title arc and the planet), bluer
  drift shadows and 1.6x the sparkles. Its props add a sled, a little fence
  and a lantern lit by your start (its glow a sprite). levels-check holds the
  far moons to the ball's and the preview's 3:1 like the sky; static-check
  counts the sky extras; perf-check's Pebble rows hold the draw-call budget.
  Snowball Storm keeps its own night look but shares the props.
- Kids: low-poly, cartoon proportions. Parka with a fur hem, scarf and
  mittens in a second colour (player red/yellow, bot blue/mint), bobble hat,
  boots, two big eyes and cheeks; turned three-quarters to the camera and
  flipped like a paper cut-out when they turn. Animations: idle bob and blink,
  walk, jump tuck, wind-up with a snowball in the mitt while aiming, throw
  whip, duck with mitts over the head, knocked flat with kicking legs and
  circling stars.
- Wide shots: kids are drawn up to 1.5x bigger as they shrink on screen
  (a 1x kid 115 → 80 px tall), looks only; hitboxes don't change. Keyed to
  pixels, not distance, so every whole-moon duel shot (Double Moon's still
  one too) gets the full 1.5x. They grow about chest height (1.2), not the feet,
  so the drawn head stays within 0.45 of the head hitbox (2.1); the legs
  stretch back down most of the way and the boots stand a little in the
  snow. A soft red chevron floats straight up the screen from your kid, a
  constant 26 px, and fades in as a 1x kid goes from 125 to 90 px (always
  on in duels, never in the opening's close-ups). The framing margin grows
  with the kids, and the chevron is one extra framing point.
- Name tags: in the same wide shots each bot gets a small screen-upright
  pill in its colour, with its name and a play-style glyph (Mabel a lob arc,
  Dex a flat arrow, Pip jump marks), just past the kid on the side away from
  the moon, so it reads even when the kid is upside down. Tags are nudged
  apart, off your chevron and off the kids, and kept inside the band
  between the HUD pads, clear of the edge-marker strip and (#68) of every
  fixed part of the HUD: the score and timer, the icons, the ring's line,
  the corner banner, the meter and the touch buttons (`hudRects`, style.css's
  layout in px). Edge markers slide along their edge off the HUD too (a
  bot's arrow sat on the round timer on a big screen). camera-check asserts
  both, Double Moon also at 1920x1080, 1440x900 and a phone held sideways.
- Light: hemisphere fill, warm low key from the sun's side, cold rim light
  from behind and a violet one below.
- Background: starfield and a glowing sun that wheel round as the camera
  rolls. A small, dim ringed planet is pinned to the top-right corner of the
  screen, far behind everything; it fades to a ghost whenever a ball, the
  aiming preview or a moon's throwing band would sit over it (only Double
  Moon's pair reaches that corner). The orbit lines are the picture; nothing
  in the sky may fight them.
- Feedback: throw whoosh + recoil kick of the camera, hit-stop + a flash
  (a warm tint and a lit outline, #64) + snow burst + stars, splat decal
  and lump where a ball lands, ribbon trails coloured by thrower (coral =
  yours, blue = bot's) so you can tell your own return from theirs, and a
  postal-stamp style for big moments.
- Text kept to: one hint line, the score, a small timer, stamps.
- **#54 (round-3 judges: the ROUND banner sat on your kid and your aim, the
  hint on the bottom bot):** the hint line (#68: see below) and the ROUND / RING OF banners
  sit over the middle of your moon (kids stand on its rim, throws fly round
  it), or, where the box would still touch a kid or the preview you hold,
  the nearest spot that doesn't (Renderer.uiSpot). camera-check asserts it
  for the opening's hints and for every banner with ten different previews
  held. On two-bot moons the score has a dot per bot; a knocked-out bot's
  dot goes hollow on the hit's frame.
- **#58 (round-4 judges: the banner still covered the moon while you could
  aim; the card sat on a kid; tags lagged fast bots; the chevron hit the
  score; a ghost "Tap to start"):** ROUND N / RING OF N and GO! are a small
  opaque banner in the top-left corner. The name card is on an opaque plate
  at a spot no kid stands on (Renderer.cardSpot), its name sized to fit. Name
  tags keep their place relative to their kid's box, so they move with it on
  the same frame. Your chevron moves beside your kid when it would touch the
  score. The title UI is display: none the frame you start. camera-check
  asserts the banner, the card, the tags' trail and the chevron.
- **#64 (playtest 5):** a held aim that runs under the corner banner (a full
  lob on a phone reaches the corner) tucks the banner away until it doesn't
  (`bannerTucked`; camera-check: for at most 20% of held previews, in
  practice 0–2 of 60). The name card keeps off your moon, or at least off
  its middle half, shrinking to 0.85x or 0.7x if that is what it takes (on a
  phone it covered the moon's middle over the demo throw). Stamps and speech
  bubbles land clear of the kids (see Trick shots and the crew). The hit
  flash no longer washes a kid to a white blob: the clothes take a warm
  tint (at most 0.49 bright at the peak) and the outline lights up, while
  the skin is never tinted, so the face reads (`flashLook`, motion-check).
  On first load the first frame is the finished title shot (`Renderer.settle`;
  it was the moon close up, the title faded out, for ~2 s). Props that are
  turned to show their good side (snowman, igloo, cannon) turn inside a
  holder: they used to lean out of their plane at the camera away from the
  top of the moon, and a snowman's body now stands behind a kid walking past
  (static-check).
- **#68 (playtest 6):** the hint pill ("Drag back and let go (or hold F)",
  "Watch Mabel, or throw to skip") sat across the moon's middle and over the
  aim dots. It now has its own spot (Renderer.hintSpot): a band under the
  score, else one over the meter, whichever is clear of the kids, the HUD and
  the aim you hold; with no aim held and neither clear, over the moon as
  before; with an aim held and neither clear it tucks away until one is
  (camera-check: never on a held preview in the opening). The ring's
  first-time line ("snowballs still in orbit: the halo") sits under the
  timer, wrapped between the icons, not beside the ring where it ran off a
  phone's right edge (ui-check fits the top row at 360–430 px). The title's
  Newton line and keyboard line are white on dark plates.
  **One hint at a time (#74, playtest 7: during Mabel's demo her orbiting
  ball brought the ring's line up beside "Watch Mabel, or throw to skip"):**
  the ring count is the duel's, 0 through the opening (#90: and round 1); the ring's line waits
  while the hint line is up, and a new hint line ends it (ui-check).

## Sound (all WebAudio, no files)

Throw whoosh (swept band-passed noise), splat (low-passed noise + thump),
bonk (falling triangle + click), puff, jump blip, a whistle with Doppler for
the nearest ball (fake speed of sound so the pitch drop is audible), stamp
chord, and a small loop: I–vi–IV–V pads, pentatonic bells, sleigh-bell ticks,
through a soft echo. Mute button top-right (music and effects), remembered in
localStorage.

Music (`src/music.js`, pure data): the same gentle loop in a key and tempo
per moon, switched on the next bar line when the moon changes:

| | Key | bpm | |
|---|---|---|---|
| Title | C | 76 | sparse bells, no sleigh bells |
| Pebble | C | 96 | |
| Big Slow | A♭ | 78 | sparse bells: lazy |
| Spinner | D | 104 | brisk |
| Double Moon | F | 90 | |
| Newton's Mountain | B♭ | 86 | broad |

The music ducks under every hit (to 45% for 0.4 s), under trick stings (to
25% for 1.3 s) and under the opening's RETURN TO SENDER (to 20% for 2.6 s),
then swells back over ~1 s.

## Tech

- Static site: `index.html`, `style.css`, ES modules in `src/`, three.js r187
  vendored in `vendor/three/` (MIT). No build step, no server code.
- A CSS-only splash shows instantly while three.js loads.
- URL flags: `?skip` skips the opening, `?intro` forces it, `?moon=N` starts
  at moon N (1–5), `?selftest` checks the camera after 2 s, `?perf` logs
  frame time and draw calls every 5 s.

### Frame budget (phones)

There's no GPU here, so the budget is what can be checked under node
(`tools/perf-check.mjs` builds the real renderer around a stand-in for
WebGL and plays bot duels on every moon at 1280×720 and 390×844):

| | Budget | Measured |
|---|---|---|
| JS per frame (a desktop CPU; phones ~4–6× slower) | avg ≤ 2.5 ms, p95 ≤ 5 ms | avg 0.1–0.6 ms (the storm the most), p95 ≤ 1.6 ms |
| Draw calls | ≤ 100 | averages 48–70, at most 81 (was 137–227; Pebble 51 since its dawn look, #97) |
| Allocation per frame | ≤ 128 KB (a 16 MB young generation fills every ~2 s, each scavenge < 1 ms) | ~24–77 KB in duels, ~78–82 KB in the storm's 40-ball halo (was ~115–129 KB before #100; see below) |
| Pixel ratio | ≤ 1.5 on touch screens, ≤ 2 elsewhere | |

How: kids merge their rigid parts into vertex-coloured meshes (28 → 14
meshes), props merge per moon, footprints/splats/lumps are one instanced
mesh each per moon with a per-instance fade, ball meshes and trails are
pooled, trails/puffs/sparkles write typed arrays directly, and the hot loops
(bot aiming, threat scans, ball stepping) avoid `Math.hypot` and per-step
objects. The name tags' spot search (81 candidates per tag, every frame) runs
over one flat array of boxes: when it read objects of many shapes, V8 kept
dropping its optimized code, and the unoptimized loop boxed every number,
50–95 KB a frame on a phone by itself (#88).

**#97: the storm's row moves with Pebble's props.** perf-check seeds Math.random
and then builds the moon, and three.js draws a random id for every material
and geometry, so more props on Pebble mean a different seeded storm (the halo's
low point went 34 → 35). With Pebble's sled, fence and lantern the storm
measures ~127 KB a frame (main: 111–120); without them, the same code measures
main's numbers again, and none of the new code appears among the allocators.
The props cost nothing per frame, but the storm now sat 1 KB under budget, and
a clean run measured 128.6 KB on a phone.

**#100: one shape for every snowball.** The storm's top allocators were the
ball step (`stepBalls`, ~31 KB a frame) and the bots' threat scan (~20 KB),
and `--trace-deopt` showed both dropping their code again and again ("wrong
map"), as the name tags did in #88. Balls came from several object literals
(a throw, a ghost, the bot's demo, perf-check's halo filler), and a halo lift,
a knock or a bump added fields later. Now `newBall()` (game.js) builds every
ball with every field it will ever have, and perf-check's halo filler uses it
too. The storm went from ~125 to ~80 KB a frame on both screens, with the same
seeded game (the halo's low point is still 35).

At run time a frame meter (`src/perf.js`) watches 5 s windows; if a whole
window averages over 20 ms a frame, quality steps down once: pixel ratio 1,
no twinkling sparkles. `?perf` prints the meter.
  `window.__rts` exposes the game and run for debugging.
- Node checks: see the README.
