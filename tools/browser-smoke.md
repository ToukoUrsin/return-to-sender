# Browser smoke test

The node checks (`sh tools/check-all.sh`) can't run `src/main.js`, so they miss anything wrong
only in the page's own wiring, the way the Start-duel crash in #90 did. After each merge,
run these three in a real browser (headless Chromium is fine) on the built page, at
1280x720, each from a fresh load with empty localStorage.

`window.__rts.smoke()` returns where the game is and every error so far:

```js
{ state: 'versus', game: 'play', moon: 'Pebble', round: 1, title: false, card: null, errors: [] }
```

`state` is the run's (`title`, `moon`, `results`, `finish`, `storm`, `stormOver`, `versus`,
`vsResults`), `game` the game's (`title`, `intro`, `joke`, `card`, `roundStart`, `play`,
`roundEnd`, `done`), `card` the open card (`controls`, `vsResults`, `card`) or null. **A run
passes when `errors` is empty at every check below** (a page error, an unhandled rejection or a
throw inside a frame all land there; the game keeps running after one, so look at `errors`, not
only at the screen).

Before each run: load the page, wait for the console line `[rts] ready: state=title ...`
(or for `window.__rts`), then check `smoke()` is `{ state: 'title', title: true, errors: [] }`.

## 1. Title > Duel a friend > Start duel > play 10 s

1. Click `#duel`. Expect `smoke().card === 'controls'`.
2. Click `#card button.go` (Start duel; Pebble is picked). Expect, on the next frame,
   `state: 'versus'`, `title: false`, `card: null`, `errors: []`.
3. Play 10 s: hold `a` for 1 s; press `w`; hold `Space` for 0.8 s and let go (P1 throws); hold
   `ArrowRight` for 1 s; hold `Enter` for 0.8 s and let go (P2 throws); wait out the rest.
   Expect `state: 'versus'` and `errors: []`.
4. The same again from a fresh load, by keyboard: click `#duel`, then press `Space` once.
   Expect `state: 'versus'` after that one press (Space presses Start; it doesn't only focus it).
   Then once more with `Enter` instead of `Space`, and once picking another moon first (click a
   button in `#card .moon-pick`, e.g. Big Slow, then `#card button.go`): `moon` names it.

## 2. Title > Snowball Storm > play 10 s

1. Click `#storm`. Expect `state: 'storm'`, `title: false`, `errors: []`.
2. Play 10 s: hold `d` for 1 s; hold `f` for 1 s and let go (a throw); drag on `#view` from its
   centre 150 px left and let go; wait out the rest. Expect `state: 'storm'`, `errors: []`.

## 3. Title > Play > first throw

1. Click `#start`. Expect `state: 'moon'`, `moon: 'Pebble'`, `game: 'intro'` (the opening, on a
   fresh localStorage), `errors: []`.
2. Wait 2 s, then throw: press on `#view` at its centre, move 150 px left (back from a
   throw to the right) and let go; or hold `f` for 1 s and let go. Expect
   `window.__rts.game.balls.length >= 1` right after, then within 20 s `game` passing `joke`
   (your ball came round for you), and `errors: []` throughout.

## What to look at while it runs (the node checks can't see these)

- Round 1 on a run's moon: no "ring N" by the score and no "snowballs still in orbit: the
  halo" line (the halo starts in round 2).
- On Pebble, when your own flat throw comes round: DUCK! with "press S or ↓" (on a phone
  "hold ▼ button"), big and centred on your kid, about 1.6 s before it arrives.
