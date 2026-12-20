// DOM overlay checks under node (no browser):  node tools/ui-check.mjs
// 1. Leaving the title, the title UI (Newton line, keyboard help, start button) is hidden on
//    the start frame (#58): style.css sets #title-ui display: none without .show, with no
//    fade out, and nothing else delays it; UI.title(false) drops .show (and body.on-title) at once, and
//    main.js calls it the moment start is pressed (not a frame later).
// 2. TIME uses the outlined banner stamp (opaque plate, dark outline on the letters), so it
//    reads on a pale moon; ROUND N and GO!, up while you can aim, are the small opaque
//    corner banner (#58).
// 3. The title's Newton line has the right date: the cannonball figure was published in
//    1728 (A Treatise of the System of the World); Newton died in 1727.
// 4. #54 (round-3 judges): the opening never goes still (NUDGE_AFTER s without a throw
//    brings the meter's band and the drag hand, a throw ends it); the meter shows the
//    reload and the balls in the air; the meter goes on release; the score changes on the
//    hit's frame (a round-ending own return in the same update, a two-bot moon's knocked-out
//    bot as a hollow dot at once).
// 5. #58: a press or F on the name card skips it and the aim goes on through the banner;
//    pause on P / Esc, with a button on phones.
// 6. #64: the ring counter says "ring N", and explains itself the first time it shows
//    (#68: on its own line under the score, #ring-hint).
// 7. #68: on a 360-430 px phone the score, its ring line, the icons and the corner banner
//    fit between the screen's edges without touching (render.js hudRects mirrors style.css).
// 8. #68: the title's Newton line and keys line sit on dark plates, keys named in words.
// 9. #68: a duck button on touch screens, held to duck, clear of the other buttons.
// 10. #68: the results card says how each point was scored in plain rows that add up to
//    the score (20 seeded novice duels).
// 11. #74: one hint at a time (the ring's first-time line never beside the hint line), and
//    (in 5) the drag whose press skipped the name card is thrown at GO.
// 12. #79: Snowball Storm: its title button and best, one click to a storm, and its HUD fitting.
// 13. #80: the title's "Duel a friend" button (hidden on touch-only screens), and the controls
//    card before a duel fits 1280x720, clear of the icons, naming every moon and key.
// 14. #78: DUCK! for your own return, early enough to duck.
// 15. #90: no ring readout (nor its halo line) in round 1 of a run's moon.
// 16. #90, #102: DUCK! big and just past your kid (never over it) on Pebble at 1280x720 and 390x844, through the Renderer.
// 17. #96: the dots' legend, the target ring's shape, pause, the Duel a friend card, free own returns.
// 18. #102: a free own return's line over the meter; the target ring off the targeted bot's name tag.
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '');
let fails = 0;
const ok = (good, msg) => { console.log(`${good ? 'ok  ' : 'FAIL'} ${msg}`); if (!good) fails++; };

/** Declarations of every rule whose selector list contains exactly `sel` (in file order). */
function rules(sel) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').map((s) => s.trim()).includes(sel)) continue;
    const d = {};
    for (const part of m[2].split(';')) {
      const i = part.indexOf(':');
      if (i > 0) d[part.slice(0, i).trim()] = part.slice(i + 1).trim();
    }
    out.push(d);
  }
  return out;
}
const secs = (s) => (s.endsWith('ms') ? parseFloat(s) / 1000 : parseFloat(s));
/** { property: end time in s } for a transition shorthand list. */
function transitionEnds(t = '') {
  const ends = {};
  for (const item of t.split(',')) {
    const parts = item.trim().split(/\s+/);
    const times = parts.filter((p) => /^[\d.]+m?s$/.test(p)).map(secs);
    ends[parts[0]] = (times[0] || 0) + (times[1] || 0);
  }
  return ends;
}

// 1. The title UI's hide timing, from the CSS.
{
  const base = Object.assign({}, ...rules('#title-ui'));
  const shown = Object.assign({}, ...rules('#title-ui.show'));
  ok(base.visibility === 'hidden' && shown.visibility === 'visible', `#title-ui is visibility: hidden unless .show (got ${base.visibility} / ${shown.visibility})`);
  // #58: gone on the start frame itself: display: none without .show, and no fade out.
  ok(base.display === 'none' && shown.display && shown.display !== 'none', `#title-ui is display: none unless .show (got ${base.display} / ${shown.display})`);
  const ends = transitionEnds(base.transition === 'none' ? '' : base.transition);
  const outEnd = Math.max(0, ...Object.values(ends));
  ok(outEnd === 0 && !base.animation, `the title UI is hidden on the start frame (fade out ${outEnd.toFixed(2)} s, animation ${base.animation || 'none'})`);
  // Nothing else (a reduced-motion rule, a child's own transition) keeps it around.
  const extra = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /#title-ui(?!\.show)\b[^,]*$/.test(m[1].trim()) && m[1].trim() !== '#title-ui' && /(^|;)\s*(transition|visibility|opacity|display|animation)\s*:/.test(m[2]) && !/\.(go|newton|keys)\b/.test(m[1]));
  ok(!extra.length, `no other rule changes the title UI's fade${extra.length ? ` (found: ${extra.map((m) => m[1].trim()).join(' | ')})` : ''}`);
}

// UI.title(false) with a DOM stand-in: .show and body.on-title go at once.
{
  const cls = () => { const s = new Set(); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), toggle: (c, on) => { (on ?? !s.has(c)) ? s.add(c) : s.delete(c); return s.has(c); }, contains: (c) => s.has(c) }; };
  const els = {};
  const el = (id) => (els[id] ||= { id, classList: cls(), style: { setProperty() {} }, dataset: {}, addEventListener() {}, querySelector: () => el(`${id}-q`), appendChild() {}, offsetWidth: 0, textContent: '' });
  globalThis.document = { getElementById: el, body: { classList: cls() }, createElement: () => el(`new-${Math.random()}`) };
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 1280, innerHeight: 720 };
  const { UI } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const ui = new UI();
  ui.title(true);
  const on = els['title-ui'].classList.contains('show') && document.body.classList.contains('on-title');
  ui.title(false);
  const off = !els['title-ui'].classList.contains('show') && !document.body.classList.contains('on-title');
  ok(on && off, 'UI.title(false) drops #title-ui.show and body.on-title at once');
  const main = read('src/main.js');
  const start = main.match(/function startFromTitle\(\)\s*\{([\s\S]*?)\n\}/);
  ok(!!start && /ui\.title\(false\)/.test(start[1]), 'startFromTitle hides the title UI itself (not a frame later)');
}

// 2. Round banners: TIME uses the outlined stamp; ROUND N and GO!, up while you can aim, the
//    small corner banner (#58), opaque too.
{
  const main = read('src/main.js');
  const kind = (t) => (main.match(new RegExp(`ui\\.stamp\\(\`?'?${t.replace('!', '\\!')}[^,]*,\\s*'([^']+)'`)) || [])[1];
  ok((kind('TIME') || '').split(' ').includes('info'), `TIME uses the banner stamp (kind: ${kind('TIME')})`);
  const corner = ['ROUND', 'GO!'].filter((t) => new RegExp(`ui\\.banner\\(\`?'?${t.replace('!', '\\!')}`).test(main) && !kind(t));
  ok(corner.length === 2, `ROUND N and GO! use the corner banner, not the big stamp (${corner.join(', ') || 'neither'})`);
  const cb = Object.assign({}, ...rules('#banner'));
  const vmax = parseFloat((cb['font-size'] || '').match(/([\d.]+)vmin/)?.[1] ?? 99), pxMax = parseFloat((cb['font-size'] || '').match(/,\s*([\d.]+)px\)/)?.[1] ?? 99);
  ok(/^#[0-9a-f]{6}$/i.test(cb.background || '') && /left/.test(Object.keys(cb).join(' ')) && /top/.test(Object.keys(cb).join(' ')) && vmax <= 2.5 && pxMax <= 18,
    `the corner banner is opaque, small (${cb['font-size']}) and pinned top-left`);
  const b = Object.assign({}, ...rules('#stamp.info .stamp-main'));
  const opaque = /^#[0-9a-f]{6}$/i.test(b.background || '') || /^#[0-9a-f]{3}$/i.test(b.background || '');
  ok(opaque && /-webkit-text-stroke/.test(Object.keys(b).join(' ')) && b['-webkit-mask-image'] === 'none', `the banner has an opaque plate and outlined letters (background ${b.background}, stroke ${b['-webkit-text-stroke']})`);
}

// 3. The Newton line.
{
  const line = (read('index.html').match(/<p class="newton">([^<]*)<\/p>/) || [])[1] || '';
  ok(!/Newton,\s*1728/.test(line) && /1728/.test(line) && /Treatise of the System of the World/.test(line), `the title's Newton line dates the figure right: "${line}"`);
}

// 4. #54, the judges' third round.
{
  const { Game, NUDGE_AFTER, MAX_IN_AIR, DEMO_AFTER } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { UI } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const { BAND_U } = await import(pathToFileURL(path.join(root, 'src/throwcurve.js')));
  const main = read('src/main.js');
  const els = globalThis.document.getElementById;
  const ui = new UI();
  const has = (id, c) => els(id).classList.contains(c);

  // 4a. The opening never goes still: NUDGE_AFTER s with no throw (at the start, and after a
  //     miss) brings the nudge; a throw ends it. The hint stays up meanwhile.
  {
    const g = new Game({ intro: true });
    const ev = [];
    const step = (t) => { for (let i = 0; i < Math.round(t * 60); i++) { g.update(1 / 60); for (const e of g.events) ev.push({ ...e, at: g.time }); g.events.length = 0; } };
    const nudges = () => ev.filter((e) => e.type === 'nudge');
    step(NUDGE_AFTER - 0.2);
    const early = nudges().length;
    step(0.4);
    const first = nudges().at(-1);
    const f = g.frame(g.player);
    g.throwBall(g.player, -f.tx * 0.95 + f.ux * 0.3, -f.ty * 0.95 + f.uy * 0.3, 6);    // too soft: it lands
    for (const e of g.events) ev.push({ ...e, at: g.time }); g.events.length = 0;
    const off = nudges().at(-1);
    let missAt = null;
    for (let i = 0; i < 600 && missAt === null; i++) { step(1 / 60); if (g.intro.misses) missAt = g.time; }
    const hint = ev.filter((e) => e.type === 'hint').at(-1);
    // After the miss, the next prompt: the nudge again NUDGE_AFTER s on (#74: no bot's demo
    // once you have thrown). Nothing goes still.
    const due = missAt + NUDGE_AFTER;
    const next = () => ev.find((e) => e.at > missAt && ((e.type === 'nudge' && e.on) || (e.type === 'introDemo' && e.on)));
    step(due - g.time - 0.2);
    const quiet = next();
    step(0.45);
    const again = next();
    ok(early === 0 && first?.on === true && off?.on === false && missAt !== null && !quiet && again && again.at <= due + 0.25 && hint?.showBand,
      `opening: the nudge comes ${NUDGE_AFTER} s after the hint (none before), goes with the throw; after the miss ("${hint?.text}") the ${again?.type === 'introDemo' ? 'bot\'s demo' : 'nudge'} comes ${again ? (again.at - missAt).toFixed(2) : '-'} s on`);
  }
  // 4b. The nudge on screen: the meter stays up with the orbit band (BAND_U), the hand shows;
  //     main.js wires the event and places the hand every frame; off again with the throw.
  {
    ui.nudge(true);
    ui.meter(false);
    const band = els('meter-band').style;
    const on = has('hand', 'show') && has('meter', 'show') && has('meter', 'demo') && band.display === 'block' &&
      band.left === `${(BAND_U[0] * 100).toFixed(1)}%`;
    ui.placeHand(300, 200, -120, 0);
    const placed = els('hand').style.left === '300px';
    ui.nudge(false);
    ui.meter(false);
    ok(on && placed && !has('hand', 'show') && !has('meter', 'show') && /case 'nudge':\s*\n[^\n]*\n\s*ui\.nudge\(e\.on\)/.test(main) && /ui\.placeHand\(/.test(main),
      `opening nudge on screen: meter up with the band at ${band.left} and the hand (${on}, placed ${placed}); off with the throw; wired in main.js`);
  }
  // 4c. (#3) The reload on the meter while you aim: a bar while it runs, a pip per ball you
  //     may still throw, hollow ones flying.
  {
    ui.meter(true, 0.5, [0.3, 0.7], 'orbit', true, false, { ready: 0.5, left: 0, max: MAX_IN_AIR });
    const busy = has('meter-reload', 'on') && els('meter-reload').style.width === '50.0%' && (els('meter-ammo').innerHTML.match(/pip used/g) || []).length === MAX_IN_AIR;
    ui.meter(true, 0.5, [0.3, 0.7], 'orbit', false, false, { ready: 1, left: MAX_IN_AIR, max: MAX_IN_AIR });
    const ready = !has('meter-reload', 'on') && !/used/.test(els('meter-ammo').innerHTML);
    ok(busy && ready && /reload = game\.state === 'play'/.test(main), `the meter shows the reload and the ${MAX_IN_AIR} balls in the air (busy ${busy}, ready ${ready})`);
  }
  // 4d. (#6) The meter goes on release: after a throw (even with a refusal still up), and a
  //     held release, nothing keeps it.
  {
    ui.meter(true, 0.4);
    ui.meterNo('Reloading…');
    ui.meterDone();
    ui.meter(false);
    const gone = !has('meter', 'show') && !has('meter', 'no');
    const wired = /throwBall\(game\.player[^\n]*\n\s*else ui\.meterDone\(\)/.test(main) && /'held'\) ui\.meterDone\(\)/.test(main) && /throwBall\(p, t\.dx, t\.dy, t\.speed\)\) ui\.meterDone\(\)/.test(main);
    ok(gone && wired, `the power meter is gone on the frame after a release (hidden ${gone}; main.js calls meterDone on a throw, a held release and a key throw: ${wired})`);
  }
  // 4e. (#7) The score on the hit's frame: a self-hit that ends the round has its roundEnd
  //     (with the point) in the same update as its RETURN TO SENDER; on a two-bot moon a bot
  //     knocked out by its own ball shows at once (its dot hollow), and main.js redraws the
  //     score on every hit.
  {
    // (#96: one that scores: on Big Slow once the duel's free one is spent; Pebble's are free.)
    const g = new Game({ level: 1 });
    while (g.state !== 'play') g.update(1 / 60);
    g.events.length = 0;
    g.freeUsed = true;
    const p = g.player, b = { id: 9e6, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, r: 0.3, owner: p, age: 5, cleared: true, swept: 6.3, prevAng: 0, outcome: 'orbit', apo: 12, banked: false };
    g.onHit(b, p);
    const batch = g.events.map((e) => e.type);
    const end = g.events.find((e) => e.type === 'roundEnd');
    const same = batch.indexOf('trick') >= 0 && end && end.score.bot === 1 && g.events.find((e) => e.type === 'trick').name === 'RETURN TO SENDER';
    const g2 = new Game({ level: 1 });
    while (g2.state !== 'play') g2.update(1 / 60);
    g2.events.length = 0;
    const k = g2.bots[0];
    g2.onHit({ ...b, owner: k }, k);
    ui.score(g2.score, g2.bots.map((x) => x.ko));
    const html = els('score').innerHTML;
    const hollow = (html.match(/dot blue out/g) || []).length === 1 && (html.match(/dot blue/g) || []).length === 2 && g2.state === 'play';
    // (#79: through showScore(), which draws a duel's score so, or the storm's row.)
    const redraw = /sound\.bonk\(\);[^]*?ui\.score\(game\.score, game\.bots\.map\(\(b\) => b\.ko\)\)/.test(main) ||
      (/sound\.bonk\(\);\s*\n[^\n]*\n\s*showScore\(\);/.test(main) && /function showScore\(g = game\) \{[^\n]*\n[^\n]*\n\s*else ui\.score\(g\.score, g\.bots\.map\(\(b\) => b\.ko\)\)/.test(main));
    ok(same && hollow && redraw,
      `score on the hit frame: own return ends the round in the same update (${batch.join(' ')}); a bot's own return on Big Slow hollows its dot at once (${hollow})`);
  }
}

// 5. #58: a press on the name card skips it, and the aim it starts goes on: the drag's press
//    (input.onPress) and F (any key) skip it, the keyboard aim runs through the banner, and a
//    keyboard release in the banner is held for GO and thrown then. Pause: P or Esc, a button
//    on phones, and the game stands still meanwhile.
{
  const { Game } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { ReleaseQueue, BUFFER } = await import(pathToFileURL(path.join(root, 'src/throwcurve.js')));
  const main = read('src/main.js'), input = read('src/input.js');
  ok(/this\.onPress\?\.\(\)/.test(input) && /input\.onPress = \(\) => \{[^}]*skipCard\(\)/.test(main), 'a press on the play field skips the name card (input.onPress)');
  ok(/const canAim = [^;]*'roundStart'|const banner = game\.state === 'roundStart'/.test(main) && /if \(banner\) onReleaseResult\(releases\.release\(game, p, \{ key: t \}/.test(main) && /r\.drag\.key \|\|/.test(main),
    'the keyboard aim runs through the round banner, its release through the release queue');
  const g = new Game({ level: 0 });
  while (g.state !== 'card') g.update(1 / 60);
  const skipped = g.skipCard();
  g.update(1 / 60);
  const banner = g.state === 'roundStart' && !g.player.locked;
  while (g.stateT > BUFFER - 0.1) g.update(1 / 60);
  const q = new ReleaseQueue(), t = { dx: 0, dy: 1, speed: 1, key: true };
  const r0 = q.release(g, g.player, { key: t }, 0);
  let r1 = null, n = 0;
  while (!r1 && n++ < 60) { g.update(1 / 60); r1 = q.tick(g, g.player, n / 60); }
  ok(skipped && banner && r0.type === 'held' && r1?.type === 'throw' && r1.drag.key === t,
    `skip, then a key release just before GO: card skipped ${skipped}, banner with your kid free ${banner}, ${r0.type} then ${r1?.type} at GO`);
  // #74 (playtest 7: a drag made while the card was up only dismissed it): the drag whose
  // press skipped the card, let go early in the banner (0.3 s after the press, a second
  // before GO), is held and thrown at GO; another early release still says "Wait for GO".
  // main.js marks the drag (aimFromSkip) and hands it to the release queue; a key aim that
  // follows a key's skip is held the same way.
  {
    const g2 = new Game({ level: 0 });
    while (g2.state !== 'card') g2.update(1 / 60);
    g2.skipCard();
    let n2 = 0;
    for (; n2 < 18; n2++) g2.update(1 / 60);      // 0.3 s: the press, a short drag
    const wait = g2.stateT;
    const q2 = new ReleaseQueue(), drag = { dx: -120, dy: 10, len: 120 };
    const plain = new ReleaseQueue().release(g2, g2.player, drag, n2 / 60);
    const h0 = q2.release(g2, g2.player, drag, n2 / 60, true);
    let h1 = null, goAt = null;
    while (!h1 && n2++ < 200) {
      g2.update(1 / 60);
      if (goAt === null && g2.state === 'play') goAt = n2;
      h1 = q2.tick(g2, g2.player, n2 / 60);
    }
    const wired = /aimFromSkip = pressSkipped/.test(main) && /releases\.release\(game, game\.player, \{ dx, dy, len \}, clock, fromSkip\)/.test(main) &&
      /releases\.release\(game, p, \{ key: t \}, clock, keyFromSkip\)/.test(main);
    ok(plain.type === 'no' && h0.type === 'held' && h1?.type === 'throw' && h1.drag === drag && goAt !== null && n2 - goAt <= 1 && wired,
      `the drag that skipped the card, let go ${wait.toFixed(2)} s before GO: ${h0.type}, then ${h1?.type} ${goAt !== null ? `${n2 - goAt} frames after GO` : ''} (any other release then: ${plain.type} "${plain.text}"); wired in main.js ${wired}`);
  }
  ok(/k === 'p'\) this\.pauseQueued/.test(input) && /input\.takePause\(\) \|\| \(!keyAim\.active && input\.takeEscape\(\)\)/.test(main) && /if \(paused\) \{[^}]*return;/.test(main),
    'P, or Esc when not key-aiming, pauses; a paused frame updates nothing');
  const pb = Object.assign({}, ...rules('body.touch #pause'));
  ok(/<button id="pause"/.test(read('index.html')) && pb.display === 'grid' && /id="pause-ui"/.test(read('index.html')), 'phones get a pause button beside mute, and a paused overlay');
}

// 6. #64: the ring counter is labelled ("○ ring N"), and the first time it shows in this
//    browser a line beside it says what it is, for RING_HINT_MS; never again after that.
{
  const { UI, RING_HINT_MS } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const ui = new UI();
  ui.score({ player: 0, bot: 0 });
  const labelled = /<span class="ring-l">ring<\/span><span class="ring-n">/.test(ui.scoreEl.innerHTML);
  const ring = ui.scoreEl.querySelector('.ring');
  ui.ring(0);
  const quiet = !ring.classList.contains('hint');
  ui.ring(2);
  const first = ring.classList.contains('hint') && ring.classList.contains('on');
  // #68: the explanation is its own line under the timer (#ring-hint), shown with the hint.
  const line = document.getElementById('ring-hint').classList.contains('show') && ui.ringHintOn;
  clearTimeout(ui.ringHintTimer);
  const ui2 = new UI();
  ui2.score({ player: 0, bot: 0 });
  const ring2 = ui2.scoreEl.querySelector('.ring');
  ring2.classList.remove('hint');
  ui2.ring(1);
  const again = ring2.classList.contains('hint');
  const text = (read('index.html').match(/<div id="ring-hint">([^<]*)<\/div>/) || [])[1] || '';
  ok(labelled && quiet && first && !again && line && /orbit/.test(text),
    `the ring reads "ring N" (${labelled}); its first showing explains it for ${RING_HINT_MS / 1000} s (${first}, "${text}" ${line ? 'shown' : 'not shown'}), not before (${quiet}) nor in a later session (${!again})`);
  delete globalThis.localStorage;
}

// 7. #68: the top row fits a phone. At 360-430 px wide (portrait heights 740-932, touch or
//    not), the score row at its widest (SCORE_EM: "● 2:2 ●● ◯ ring 12") and the ring's
//    first-time line sit between the edges and clear of the pause / motion / mute icons, as
//    style.css lays them out (render.js hudRects mirrors it: up to ICONS_STACK_W the icons
//    stack in a column). The CSS says the same: the media query, the line's own element
//    with its max width, no line beside the ring any more.
{
  const { hudRects, ICONS_STACK_W, ICON } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  let worst = null, n = 0;
  for (let w = 360; w <= 430; w += 10) {
    for (const h of [740, 844, 932]) {
      for (const touch of [true, false]) {
        const hud = hudRects(w, h, touch, { ringHint: true });
        const icons = hud.filter((r) => ['mute', 'motion', 'pause'].includes(r.what));
        for (const r of hud.filter((q) => q.what === 'score' || q.what === 'ring hint')) {
          n++;
          if (r.l < 8 || r.r > w - 8) worst = worst || `${w}x${h}${touch ? ' touch' : ''}: the ${r.what} (${r.l.toFixed(0)}..${r.r.toFixed(0)}) runs off the edge`;
          for (const i of icons) if (r.r > i.l && r.l < i.r && r.b > i.t && r.t < i.b) worst = worst || `${w}x${h}${touch ? ' touch' : ''}: the ${r.what} (${r.l.toFixed(0)}..${r.r.toFixed(0)} x ${r.t.toFixed(0)}..${r.b.toFixed(0)}) runs under the ${i.what} icon`;
        }
        if (touch && icons.length !== 3) worst = worst || `${w}x${h}: ${icons.length} icons on touch`;
      }
    }
  }
  const media = css.match(/@media \(max-width: (\d+)px\) \{([\s\S]*?)\n\}/);
  const stacked = !!media && Number(media[1]) === ICONS_STACK_W && /#motion \{[^}]*right: max\(10px[^}]*top: calc\(max\(10px, env\(safe-area-inset-top\)\) \+ 48px\)/.test(media[2]) &&
    /#pause \{[^}]*right: max\(10px[^}]*top: calc\(max\(10px, env\(safe-area-inset-top\)\) \+ 96px\)/.test(media[2]) && ICON.size + ICON.gap === 48;
  const rh = Object.assign({}, ...rules('#ring-hint'));
  const fits = rh['max-width'] === `calc(100vw - ${2 * (ICON.size + ICON.edge + 10)}px)` && !/\.ring\.hint::after/.test(css);
  ok(!worst && stacked && fits, `phone top row: score and ring line clear of the edges and the icons at 360-430 px (${n} layouts${worst ? `; ${worst}` : ''}); icons stack up to ${ICONS_STACK_W} px (${stacked}); the ring line wraps between them (${rh['max-width']})`);
}

// 8. #68: the title's Newton line and keyboard line read on the white moon: each on a dark
//    plate (opaque enough), in full white (no faded opacity), and the keyboard line in words,
//    not arrow glyphs that barely show.
{
  const lum = (hex) => { const v = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); };
  const bad = [];
  for (const cls of ['newton', 'keys']) {
    const d = Object.assign({}, ...rules(`#title-ui .${cls}`));
    const bg = (d.background || '').match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
    const alpha = bg ? parseInt(bg[2] || 'ff', 16) / 255 : 0;
    if (!bg || lum(bg[1]) > 0.1 || alpha < 0.8) bad.push(`.${cls} plate ${d.background || 'none'}`);
    if (d.opacity && parseFloat(d.opacity) < 0.95) bad.push(`.${cls} opacity ${d.opacity}`);
    if (!d.color || lum(d.color) < 0.85) bad.push(`.${cls} colour ${d.color || 'inherited'}`);
  }
  const keys = (read('index.html').match(/<p class="keys">([^<]*)<\/p>/) || [])[1] || '';
  if (/[←→↑↓]/.test(keys)) bad.push('arrow glyphs in the keyboard line');
  ok(!bad.length && /Left and Right/.test(keys) && /hold F/.test(keys), `title lines on a dark plate in white, keys in words: "${keys}"${bad.length ? ` (${bad.join('; ')})` : ''}`);
}

// 9. #68: phones get a duck button (hold): on touch only, beside jump, clear of the other
//    buttons and the meter on a 360 px phone; holding it ducks, letting go stands up.
{
  const { Input } = await import(pathToFileURL(path.join(root, 'src/input.js')));
  const { hudRects } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const html = read('index.html');
  const handlers = {};
  const btn = { classList: { add() {}, remove() {} }, setPointerCapture() {}, addEventListener: (t, f) => { handlers[t] = f; } };
  const noop = { addEventListener() {}, setPointerCapture() {} };
  globalThis.window.addEventListener = () => {};
  const input = new Input(noop, { btnLeft: null, btnRight: null, btnJump: null, btnDuck: btn });
  handlers.pointerdown?.({ pointerId: 7, preventDefault() {} });
  const down = input.duck;
  handlers.pointerup?.({ pointerId: 7 });
  const up = input.duck;
  const hud = hudRects(360, 740, true), buttons = hud.filter((r) => ['walk left', 'walk right', 'jump', 'duck', 'meter'].includes(r.what));
  const clash = [];
  for (const a of buttons) for (const b of buttons) if (a !== b && a.r > b.l && a.l < b.r && a.b > b.t && a.t < b.b && a.what < b.what) clash.push(`${a.what} / ${b.what}`);
  const duck = buttons.find((r) => r.what === 'duck');
  const cssDuck = Object.assign({}, ...rules('#btn-duck'));
  ok(/<button id="btn-duck"/.test(html) && /<div id="touch">[\s\S]*btn-duck[\s\S]*<\/div>/.test(html) && down === true && up === false && !clash.length && duck.l > 360 / 2 &&
    /88px/.test(cssDuck.right || ''), `a duck button on touch screens: held ducks (${down}), let go stands (${!up}); beside jump at ${duck.l.toFixed(0)}..${duck.r.toFixed(0)} px on a 360 px phone, clear of the other buttons and the meter${clash.length ? ` (clash: ${clash.join(', ')})` : ''}`);
}

// 10. #68: the results card says how each point was scored in short plain rows. Seeded
//     duels on every moon (a novice against the moon's bots): the card's "You scored N" and
//     "They scored M" match the score, each side's rows add up to it, every row is a short
//     sentence naming who did what to whom, and no row says the other side's thing
//     ("Their 2: ... 2 your own snowballs", "Own returns taken" beside "Their own snowballs").
{
  const { scoreRows, POINT_LABELS } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const { Game } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { Bot } = await import(pathToFileURL(path.join(root, 'src/bots.js')));
  const { Novice } = await import(pathToFileURL(path.join(root, 'tools/novice.mjs')));
  const { LEVELS } = await import(pathToFileURL(path.join(root, 'src/levels.js')));
  const { seed, useClock } = await import(pathToFileURL(path.join(root, 'tools/seeded.mjs')));
  seed(6800); useClock(true);
  let duels = 0, bad = null;
  const seen = new Set();
  for (let li = 0; li < LEVELS.length; li++) {
    for (let d = 0; d < 4; d++) {
      const L = LEVELS[li], g = new Game({ level: li, up: L.up ? L.up(false) : Math.PI / 2 });
      const brains = g.bots.map((k, i) => new Bot(g, k, g.player, i));
      brains.push(new Novice(g, g.player, () => g.bots.find((b) => !b.ko)));
      for (let t = 0; t < 300 && g.state !== 'done'; t += 1 / 60) {
        for (const b of brains) b.update(1 / 60);
        g.update(1 / 60);
        for (const e of g.events) if (e.type === 'round') brains.forEach((b) => b.reset());
        g.events.length = 0;
      }
      duels++;
      const p = scoreRows(g.score, g.stats), sum = (s) => s.rows.reduce((a, r) => a + r[1], 0);
      for (const r of [...p.you.rows, ...p.them.rows]) seen.add(r[0]);
      const at = `${L.name} ${g.score.player}:${g.score.bot}`;
      if (p.you.head !== `You scored ${g.score.player}` || p.them.head !== `They scored ${g.score.bot}`) bad = bad || `${at}: heads "${p.you.head}" / "${p.them.head}"`;
      if (sum(p.you) !== g.score.player || sum(p.them) !== g.score.bot) bad = bad || `${at}: rows add up to ${sum(p.you)}:${sum(p.them)} (${JSON.stringify(g.stats.points)} / ${JSON.stringify(g.stats.lost)})`;
      if (p.you.rows.some((r) => r[1] === 0) || p.them.rows.some((r) => r[1] === 0)) bad = bad || `${at}: a row of 0`;
    }
  }
  useClock(false);
  const labels = [...Object.values(POINT_LABELS.you), ...Object.values(POINT_LABELS.them)];
  const plain = labels.every((l) => l.length <= 28 && /^(You|They|Their|Your|The halo)\b/.test(l)) &&
    Object.values(POINT_LABELS.you).every((l) => /them$/.test(l)) && Object.values(POINT_LABELS.them).every((l) => /you$/.test(l));
  const card = read('src/ui.js').match(/ {2}results\(r, last, total\) \{([\s\S]*?)\n {2}\}/)?.[1] || '';
  ok(!bad && plain && !/Own returns taken|theirLine|pointRows/.test(card) && /scoreRows\(r\.score, s\)/.test(card),
    `results card: each side's points in plain rows that add up to the score, over ${duels} seeded duels (rows seen: ${[...seen].join('; ')})${bad ? `; ${bad}` : ''}`);
}

// 11. #74 (playtest 7: "snowballs still in orbit: the halo" and "Watch Mabel, or throw to
//     skip" both up during the bot's demo): one hint at a time. Through a whole opening (the
//     bot's demo, then a player who throws a flat orbit into it), the ring count main.js shows
//     (ringOf) stays 0, so its first-time line can't come up; in a duel, that line waits while
//     the hint line is up and comes when it goes, and a new hint line ends it.
{
  const { Game } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { UI, ringOf } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const mem = new Map();
  globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const els = globalThis.document.getElementById;
  const g = new Game({ intro: true });
  let worst = 0, inOrbit = 0, demo = false;
  for (let i = 0; i < 60 * 30 && g.state !== 'play'; i++) {
    if (g.intro.demo && !demo) demo = true;
    if (demo && g.intro.demo?.ball && g.canThrow(g.player) && g.intro.demo.t > 2) { const f = g.frame(g.player); g.throwBall(g.player, -f.tx, -f.ty, 19); }
    g.update(1 / 60); g.events.length = 0;
    worst = Math.max(worst, ringOf(g));
    if (g.state === 'intro' || g.state === 'joke') inOrbit = Math.max(inOrbit, g.ringCount());
  }
  const ui = new UI();
  ui.score({ player: 0, bot: 0 });
  ui.hint('Watch Mabel, or throw to skip');
  ui.ring(1);
  const both = els('ring-hint').classList.contains('show');
  ui.hint('');
  ui.ring(1);
  const after = els('ring-hint').classList.contains('show') && ui.ringHintOn;
  ui.hint('A bit softer');
  const ended = !els('ring-hint').classList.contains('show') && !ui.ringHintOn;
  clearTimeout(ui.ringHintTimer);
  const wired = /ui\.ring\(ringOf\(game\)\)/.test(read('src/main.js'));
  ok(demo && worst === 0 && inOrbit > 0 && !both && after && ended && wired,
    `one hint at a time: through the opening (bot's demo ${demo}, up to ${inOrbit} in orbit) the ring shown is at most ${worst}; ` +
    `its line with a hint up: ${both ? 'shown' : 'waits'}, once the hint goes: ${after ? 'shown' : 'not shown'}, a new hint ends it: ${ended}; main.js shows ringOf ${wired}`);
  delete globalThis.localStorage;
}

// 12. #79: Snowball Storm. The title has its button beside the run's (and the storm best under
//     them); one click starts a storm (main.js startStorm: the title goes on that click, the
//     run makes the storm's game, its first wave under way with no card). Its HUD: "● 999 ×9"
//     and the mittens in the score's place, "halo 40" in the timer's, and on desktop and phone
//     sizes the row at its widest (STORM_EM, from style.css's mitten sizes) fits the score's
//     box and both lines sit between the edges, clear of the icons.
{
  const { UI, stormRow } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const { hudRects, scoreBox, SCORE_EM, STORM_EM } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const { Run } = await import(pathToFileURL(path.join(root, 'src/run.js')));
  const html = read('index.html'), main = read('src/main.js');
  const title = (html.match(/<div id="title-ui">([\s\S]*?)\n {2}<\/div>/) || [])[1] || '';
  const modes = /<div class="modes">\s*<button id="start" class="go">[^<]*<\/button>\s*<button id="storm" class="go storm">Snowball Storm<\/button>(?:\s*<button[^>]*>[^<]*<\/button>)*\s*<\/div>/.test(title);
  ok(modes && /<p id="storm-best"/.test(title) && Object.assign({}, ...rules('.modes'))['flex-wrap'] === 'wrap',
    `the title has "Snowball Storm" beside the start button (${modes}), wrapping on a narrow phone, and a line for the storm best`);

  const els = globalThis.document.getElementById;
  let click = null;
  els('storm').addEventListener = (t, f) => { if (t === 'click') click = f; };
  const ui = new UI();
  let started = 0;
  ui.onStorm = () => started++;
  click?.({ stopPropagation() {} });
  const fn = main.match(/function startStorm\(\)\s*\{([\s\S]*?)\n\}/)?.[1] || '';
  const run = new Run();
  run.startStorm();
  ok(started === 1 && /ui\.onStorm = startStorm/.test(main) && /ui\.title\(false\)/.test(fn) && /run\.startStorm\(\)/.test(fn) &&
    run.state === 'storm' && run.game.storm && run.game.state === 'roundStart' && run.game.wave === 1,
    `one click on it starts a storm: the button calls onStorm (${started}), main.js hides the title and starts it, wave ${run.game.wave} under way (${run.game.state})`);
  ui.stormBest({ points: 12, wave: 5 });
  const bestOn = els('storm-best').textContent;
  ui.stormBest(null);
  ok(/12 points, wave 5/.test(bestOn) && els('storm-best').textContent === '' && /ui\.stormBest\(run\.stormBest\)/.test(main),
    `the title shows the storm best ("${bestOn}"), nothing before the first storm`);

  ui.storm({ points: 999, combo: 9, mittens: 2, halo: 40 });
  const row = els('score').innerHTML, halo = els('timer').innerHTML;
  const hud = /st-pts">999</.test(row) && /st-combo on">×9</.test(row) && (row.match(/class="mitten"/g) || []).length === 2 && (row.match(/mitten gone/g) || []).length === 1 &&
    /halo 40/.test(halo) && els('timer').classList.contains('show') && row === stormRow({ points: 999, combo: 9, mittens: 2 });
  ok(hud && /if \(game\.storm\) \{\s*\n[^\n]*\n\s*showScore\(\);/.test(main), `the storm HUD: points, combo and mittens in the score's place, the halo in the timer's (${hud}); main.js draws it every frame`);

  // The row's width in em, from the CSS: dot, three digits, the combo, three mittens, gaps.
  const em = (sel, k) => parseFloat(Object.assign({}, ...rules(sel))[k]);
  const mit = em('#score .mitten', 'width') + em('#score .mitten', 'margin-left'), gap = em('#score .mittens', 'gap');
  const comboEm = em('#score .st-combo', 'font-size');
  const width = 0.6 + 0.35 + 3 * 0.71 + 0.35 + comboEm * 1.35 + 0.35 + 3 * mit + 2 * gap;
  const bad = [];
  for (const [w, h, touch, label] of [[1280, 720, false, 'desktop'], [390, 844, true, 'phone'], [360, 740, true, 'small phone']]) {
    const vmin = Math.min(w, h) / 100, f = Math.min(30, Math.max(18, 3.2 * vmin)), tf = Math.min(18, Math.max(13, 2.2 * vmin));
    const box = scoreBox(w, h), rects = hudRects(w, h, touch), icons = rects.filter((r) => ['mute', 'motion', 'pause'].includes(r.what));
    const rowW = STORM_EM * f, haloW = (0.85 + 0.3 + 7 * 0.6) * tf;
    const lines = [{ what: 'storm row', l: w / 2 - rowW / 2, r: w / 2 + rowW / 2, t: 12, b: 12 + 1.25 * f }, { what: 'halo line', l: w / 2 - haloW / 2, r: w / 2 + haloW / 2, t: 12 + Math.min(42, Math.max(26, 4.6 * vmin)), b: 12 + Math.min(42, Math.max(26, 4.6 * vmin)) + 1.2 * tf }];
    for (const r of lines) {
      if (r.l < 8 || r.r > w - 8) bad.push(`${label}: the ${r.what} runs off the edge`);
      if (r.l < box.x - box.hw || r.r > box.x + box.hw) bad.push(`${label}: the ${r.what} is wider than the score's box`);
      for (const i of icons) if (r.r > i.l && r.l < i.r && r.b > i.t && r.t < i.b) bad.push(`${label}: the ${r.what} runs under the ${i.what} icon`);
    }
  }
  ok(width <= STORM_EM && STORM_EM <= SCORE_EM && !bad.length,
    `the storm row at its widest is ${width.toFixed(2)} em (STORM_EM ${STORM_EM}, the score's ${SCORE_EM}); on desktop and phones it and the halo line fit${bad.length ? `: ${bad.join('; ')}` : ''}`);
}

// 13. #80: Duel a friend. The title's button is there where there's a keyboard and hidden on
//     touch-only screens; the controls card (moon picker, both players' keys, Start) fits a
//     1280x720 screen without scrolling, clear of the corner icons, its key rows readable.
//     Sizes from style.css; text widths at 0.6 em a character (bold, a little wide).
{
  const html = read('index.html');
  ok(/<button id="duel" class="go[^"]*"[^>]*>Duel a friend<\/button>/.test(html), 'the title has a "Duel a friend" button');
  const hide = Object.assign({}, ...rules('body.no-keys #duel'));
  ok(hide.display === 'none', `it is hidden on touch-only screens (body.no-keys #duel: display ${hide.display})`);
  // UI sets body.no-keys only without any fine pointer on a touch screen.
  const { UI, controlsCardHtml } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const noKeys = (fine, coarse) => {
    globalThis.window.matchMedia = (q) => ({ matches: q.includes('any-pointer: fine') ? fine : q.includes('coarse') ? coarse : false });
    new UI();
    return document.body.classList.contains('no-keys');
  };
  const phone = noKeys(false, true), laptop = noKeys(true, false), touchLaptop = noKeys(true, true);
  globalThis.window.matchMedia = () => ({ matches: false });
  noKeys(false, false);
  ok(phone && !laptop && !touchLaptop, `body.no-keys on a phone ${phone}, a laptop ${laptop}, a touch laptop ${touchLaptop}`);

  const { LEVELS } = await import(pathToFileURL(path.join(root, 'src/levels.js')));
  const { VS_PLAYERS, controlRows, keyWord } = await import(pathToFileURL(path.join(root, 'src/versus.js')));
  const { iconRects } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const W = 1280, H = 720, vmin = Math.min(W, H) / 100;
  const px = (v, ref = W) => {                  // a CSS length: px, vw/vh/vmin, min(), clamp()
    v = String(v).trim();
    let m;
    if ((m = v.match(/^min\((.*),(.*)\)$/))) return Math.min(px(m[1], ref), px(m[2], ref));
    if ((m = v.match(/^clamp\((.*),(.*),(.*)\)$/))) return Math.min(px(m[3], ref), Math.max(px(m[1], ref), px(m[2], ref)));
    if ((m = v.match(/^([\d.]+)px$/))) return +m[1];
    if ((m = v.match(/^([\d.]+)vw$/))) return (+m[1] * W) / 100;
    if ((m = v.match(/^([\d.]+)vh$/))) return (+m[1] * H) / 100;
    if ((m = v.match(/^([\d.]+)vmin$/))) return +m[1] * vmin;
    return NaN;
  };
  const R = (sel) => Object.assign({}, ...rules(sel));
  const card = R('#card.vs'), base = R('#card');
  const cw = px(card.width || base.width);
  const pad = (card.padding || base.padding).split(/\s+/).map((v) => px(v));
  const [pt, pr, pb] = [pad[0], pad[1] ?? pad[0], pad[2] ?? pad[0]];
  const inner = cw - 2 * pr;
  const textW = (s, f) => String(s).length * 0.6 * f;
  // Card number and title.
  const numF = px(R('#card .card-num')['font-size']), titleF = px(R('#card .card-title')['font-size']);
  let hgt = pt + numF * 1.2 + 4 + titleF * 1.2 + 10;
  // The moon picker: buttons in rows.
  const mp = R('#card .moon-pick'), mf = px(mp['font-size']), [mpy, mpx] = mp.padding.split(/\s+/).map((v) => px(v));
  const gap = px(R('#card .vs-moons').gap);
  let rowsN = 1, x = 0;
  for (const L of LEVELS) {
    const bw = textW(L.name, mf) + 2 * mpx + 4;
    if (x && x + gap + bw > inner) { rowsN++; x = bw; } else x += (x ? gap : 0) + bw;
  }
  hgt += rowsN * (mf * 1.2 + 2 * mpy + 4) + (rowsN - 1) * gap + 12;
  // The two key columns.
  const colGap = px(R('#card .vs-cols').gap), colW = (inner - colGap) / 2;
  const kt = R('#card table.vs-keys'), kf = px(kt['font-size']), lh = parseFloat(kt['line-height']);
  const labelW = parseFloat(R('#card table.vs-keys td:first-child').width) * kf + 8;
  let colH = 0, longest = 0;
  for (let i = 0; i < 2; i++) {
    let hh = px(R('#card .vs-head')['font-size']) * 1.2 + 4;
    for (const [, keys] of controlRows(i)) {
      const lines = Math.ceil(textW(keys, kf) / (colW - labelW - 8));
      longest = Math.max(longest, lines);
      hh += lines * kf * lh + 6 + 1;
    }
    colH = Math.max(colH, hh);
  }
  hgt += colH + 10;
  hgt += px(R('#card .vs-note')['font-size']) * 1.2 + 12;
  const goF = px(R('.go')['font-size']);
  hgt += goF * 1.2 + 2 * 0.7 * goF + pb;
  const maxH = H - 32;
  ok(hgt <= maxH && cw <= W - 32, `the controls card fits 1280x720 without scrolling (${cw.toFixed(0)} x ~${hgt.toFixed(0)} px, room ${W - 32} x ${maxH})`);
  ok(longest <= 2, `each key row reads in at most 2 lines in its column (${colW.toFixed(0)} px wide; longest ${longest})`);
  const box = { l: W / 2 - cw / 2, r: W / 2 + cw / 2, t: H / 2 - hgt / 2, b: H / 2 + hgt / 2 };
  const under = iconRects(W, H, false).filter((r) => r.l < box.r && r.r > box.l && r.t < box.b && r.b > box.t);
  ok(!under.length, `it sits clear of the corner icons (${under.map((r) => r.what).join(', ') || 'none under it'})`);
  // Its text: every moon, each player's name and keys, picked moon pressed.
  const inside = controlsCardHtml(LEVELS.map((L) => L.name), 2);
  const named = LEVELS.every((L) => inside.includes(L.name.replace(/'/g, '&#39;')) || inside.includes(L.name));
  const keys = VS_PLAYERS.every((p) => Object.values(p.keys).every((k) => inside.includes(keyWord(k))));
  const pressed = (inside.match(/aria-pressed="true"/g) || []).length === 1 && /data-moon="2" aria-pressed="true"/.test(inside);
  ok(named && keys && pressed && inside.includes('P1') && inside.includes('P2'), `the card names every moon (${named}), both players and all their keys (${keys}), the picked moon pressed (${pressed})`);
}

// 14. #78 (playtest 8: "on Pebble my own orbit and the halo beat me 0:2"): when your own ball
//     is coming back for you, DUCK! over your kid with the key (touch: the button), early
//     enough to react: a flat orbit thrown on Pebble and Big Slow by a player who stands
//     still shows it at least CUE_MIN s before it hits; ducking 0.6 s after it comes up
//     (a late reaction) clears it; nothing in the opening (the joke stays a surprise). The
//     element shows the word and the right key, goes again, and main.js places it every frame.
{
  const { Game, CUE_MIN, CUE_LOOK } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { UI, DUCK_CUE } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const { LEVELS } = await import(pathToFileURL(path.join(root, 'src/levels.js')));
  const flat = (g) => {
    while (g.state !== 'play') g.update(1 / 60);
    for (const k of g.bots) k.ghost = true;
    const p = g.player, f = g.frame(p), b = g.bodyOf(p), rel = g.release(p);
    g.throwBall(p, f.tx, f.ty, Math.sqrt(b.gm / Math.hypot(rel.x - b.x, rel.y - b.y)));
    return p;
  };
  const { Storm, duckCueOn } = await import(pathToFileURL(path.join(root, 'src/storm.js')));
  const rows = [];
  let bad = 0;
  // #86: Snowball Storm too, the same cue as in the run.
  const make = { pebble: () => new Game({ level: 0 }), bigslow: () => new Game({ level: LEVELS.findIndex((L) => L.id === 'bigslow') }), storm: () => new Storm() };
  for (const id of ['pebble', 'bigslow', 'storm']) {
    // Standing still: when the cue comes up, and when the ball hits.
    const g = make[id](), p = flat(g);
    let t = 0, cueAt = null, hitAt = null;
    for (; t < 20 && hitAt === null; t += 1 / 60) {
      g.update(1 / 60);
      if (cueAt === null && g.ownReturn(p)) cueAt = t;
      if (g.events.some((e) => e.type === 'hit' && e.kid === p && e.self)) hitAt = t;
      g.events.length = 0;
    }
    // A twin that ducks 0.6 s after the cue, and holds it.
    const g2 = make[id](), p2 = flat(g2);
    let t2 = 0, cue2 = null, hit2 = false;
    for (; t2 < 20 && !hit2; t2 += 1 / 60) {
      if (cue2 === null && g2.ownReturn(p2)) cue2 = t2;
      p2.ctrl.duck = cue2 !== null && t2 >= cue2 + 0.6;
      g2.update(1 / 60);
      if (g2.events.some((e) => e.type === 'hit' && e.kid === p2)) hit2 = true;
      g2.events.length = 0;
    }
    const lead = cueAt !== null && hitAt !== null ? hitAt - cueAt : -1;
    if (lead < CUE_MIN || hit2 || cue2 === null) bad++;
    rows.push(`${g.level.name}: DUCK! ${lead.toFixed(2)} s before the hit, ducked 0.6 s late: ${hit2 ? 'hit anyway' : 'cleared'}`);
  }
  // The opening: no cue (its return is the joke).
  const gi = new Game({ intro: true });
  let introCue = false;
  for (let i = 0; i < 60 * 12 && gi.state === 'intro'; i++) {
    if (i === 30) { const f = gi.frame(gi.player); gi.throwBall(gi.player, -f.tx, -f.ty, 19); }
    gi.update(1 / 60); gi.events.length = 0;
    if (gi.ownReturn(gi.player)) introCue = true;
  }
  // The element: the word and the key, then the button on touch; gone again.
  const parts = { '.dc-word': { textContent: '' }, '.dc-key': { textContent: '' } };
  const set = new Set();
  const el = { classList: { toggle: (c, on) => (on ? set.add(c) : set.delete(c)), contains: (c) => set.has(c) }, style: {}, querySelector: (s) => parts[s] };
  const els = globalThis.document.getElementById;
  const saved = globalThis.document.getElementById;
  globalThis.document.getElementById = (id) => (id === 'duck-cue' ? el : els(id));
  const ui = new UI();
  ui.duckCue({ x: 200, y: 300 });
  const shown = set.has('show') && parts['.dc-word'].textContent === 'DUCK!' && parts['.dc-key'].textContent === DUCK_CUE.keys && el.style.left === '200.0px';
  ui.duckCue(null);
  const gone = !set.has('show');
  document.body.classList.add('touch');
  ui.duckCue({ x: 1, y: 1 });
  const touch = parts['.dc-key'].textContent === DUCK_CUE.touch;
  document.body.classList.remove('touch');
  ui.duckCue(null);
  globalThis.document.getElementById = saved;
  const html = read('index.html'), main = read('src/main.js');
  const wired = /<div id="duck-cue"/.test(html) && /ui\.duckCue\(duckCueOn\(run\.state\) && game\.ownReturn\(game\.player\) \? renderer\.duckCueSpot\(game\) : null\)/.test(main);
  // #86: shown on a run's moons and in the storm; not in Duel a friend or on the title.
  const where = ['moon', 'storm'].every(duckCueOn) && !['versus', 'title', 'results', 'stormOver'].some(duckCueOn);
  ok(!bad && !introCue && shown && gone && touch && wired && where,
    `DUCK! cue for your own return (${CUE_LOOK} s look-ahead, need >= ${CUE_MIN} s): ${rows.join('; ')}; none in the opening (${!introCue}); ` +
    `shows "${DUCK_CUE.word}" with "${DUCK_CUE.keys}" (touch "${DUCK_CUE.touch}"): ${shown && touch}, hides ${gone}; wired in main.js ${wired}, on a run's moons and in the storm only ${where}`);
}

// 15. #90 (playtest 9): round 1 showed "ring N" and "snowballs still in orbit: the halo", but
//     round 1's balls puff away (game.js HALO_FROM). On a run's moon the ring shown (ringOf) is
//     0 all through round 1 with a flat orbit up, so neither line can come; from round 2 it
//     counts; a storm and a duel count from round 1 (their halo collects from the start).
{
  const { Game } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { Storm } = await import(pathToFileURL(path.join(root, 'src/storm.js')));
  const { Run } = await import(pathToFileURL(path.join(root, 'src/run.js')));
  const { ringOf } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const orbit = (g) => {
    while (g.state !== 'play') { g.update(1 / 60); g.events.length = 0; }
    for (const k of g.bots) k.ghost = true;
    const p = g.player, f = g.frame(p), b = g.bodyOf(p), rel = g.release(p);
    g.throwBall(p, f.tx, f.ty, Math.sqrt(b.gm / Math.hypot(rel.x - b.x, rel.y - b.y)));
    let up = 0, shown = 0;
    for (let i = 0; i < 60 * 3; i++) { g.update(1 / 60); g.events.length = 0; up = Math.max(up, g.ringCount()); shown = Math.max(shown, ringOf(g)); }
    return { up, shown, round: g.round };
  };
  const r1 = orbit(new Game({ level: 0 }));
  const g2 = new Game({ level: 0 });
  const r2 = (() => { const o = orbit(g2); g2.round = 2; return { ...o, shown: ringOf(g2), up: g2.ringCount() }; })();
  const st = orbit(new Storm());
  const run = new Run();
  run.startVersus(0);
  const vs = orbit(run.game);
  const main = read('src/main.js');
  ok(r1.round === 1 && r1.up > 0 && r1.shown === 0 && (r2.up === 0 || r2.shown === r2.up) && st.shown > 0 && vs.shown > 0 && /ui\.ring\(ringOf\(game\)\)/.test(main),
    `the ring readout and its halo line wait for round 2: round 1 with ${r1.up} in orbit shows ${r1.shown}; round 2 shows ${r2.shown} of ${r2.up}; ` +
    `Snowball Storm ${st.shown}, Duel a friend ${vs.shown} from round 1`);
}

// 16. #90 (playtest 9: neither playtester ever saw DUCK!): through the real Renderer (stand-in
//     GL) at 1280x720 and 390x844, a flat orbit thrown on Pebble by a player standing still: the
//     cue comes up at least CUE_MIN s before the hit, just past the kid (#102: centred on it, it
//     hid the kid completely: now no part of the kid's outline under the cue's box, the box at
//     most CUE_NEAR px off it), whole on screen and below the score; the box (render.js
//     duckCueBox) is sized from style.css and holds the key line.
{
  const { Game, CUE_MIN, KID } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const CUE_NEAR = 24;
  const { DUCK_CUE } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const { Renderer, duckCueBox, DUCK_CSS, scoreBox } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const clampOf = (v) => (v.match(/clamp\((\d+)px,\s*([\d.]+)vmin,\s*(\d+)px\)/) || []).slice(1).map(Number);
  const word = clampOf(Object.assign({}, ...rules('#duck-cue .dc-word'))['font-size']), key = clampOf(Object.assign({}, ...rules('#duck-cue .dc-key'))['font-size']);
  const base = Object.assign({}, ...rules('#duck-cue'));
  const pad = base.padding.split(/\s+/).map(parseFloat);
  const cssOk = String(word) === String(DUCK_CSS.word) && String(key) === String(DUCK_CSS.key) && pad[1] === DUCK_CSS.padX && pad[0] + pad[2] === DUCK_CSS.padY &&
    /translate\(-50%, -50%\)/.test(base.transform) && parseFloat(base.border) === DUCK_CSS.border;
  const ctx2d = new Proxy({}, {
    get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 10 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
  const savedDoc = globalThis.document, savedWin = globalThis.window;
  const rows = [];
  let bad = 0;
  for (const [W, H] of [[1280, 720], [390, 844]]) {
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: (c) => c === 'touch' && W < H } } };
    globalThis.window = { innerWidth: W, innerHeight: H, devicePixelRatio: 1 };
    const gl = { info: { render: { calls: 0, triangles: 0 } }, domElement: {}, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {} };
    const r = new Renderer({}, { gl });
    const g = new Game({ level: 0 });
    r.setLevel(g.level, g);
    let t = 0;
    while (g.state !== 'play') { g.update(1 / 60); g.events.length = 0; r.frame(g, 1 / 60, (t += 1 / 60)); }
    for (const k of g.bots) k.ghost = true;
    const p = g.player, f = g.frame(p), b = g.bodyOf(p), rel = g.release(p);
    g.throwBall(p, f.tx, f.ty, Math.sqrt(b.gm / Math.hypot(rel.x - b.x, rel.y - b.y)));
    const box = duckCueBox(W, H, Math.max(DUCK_CUE.keys.length, DUCK_CUE.touch.length)), sb = scoreBox(W, H);
    let cueAt = null, hitAt = null, off = 0, frames = 0, worst = 0;
    for (let s = 0; s < 20 && hitAt === null; s += 1 / 60) {
      g.update(1 / 60);
      r.frame(g, 1 / 60, (t += 1 / 60));
      if (g.events.some((e) => e.type === 'hit' && e.kid === p && e.self)) hitAt = s;
      g.events.length = 0;
      if (!g.ownReturn(p)) continue;
      if (cueAt === null) cueAt = s;
      frames++;
      // #102: the kid's drawn outline (feet, hat, the sides of head and body) stays clear of
      // the plate, and the plate's edge is at most CUE_NEAR px off the kid.
      const at = r.duckCueSpot(g), ks = r.kidScale(), a = g.kidAngle(p), sa = Math.sin(a), ca = Math.cos(a);
      const pts = [g.feetPos(p), g.kidPoint(p, r.kidTop())];
      for (const [y, rad] of [[KID.bodyY, KID.bodyR], [KID.headY, KID.headR]]) {
        const c = g.kidPoint(p, r.kidTop(y));
        pts.push({ x: c.x - sa * rad * ks, y: c.y + ca * rad * ks }, { x: c.x + sa * rad * ks, y: c.y - ca * rad * ks });
      }
      const gaps = pts.map((q) => { const v = r.toScreen(q.x, q.y); return Math.hypot(Math.max(0, Math.abs(v.x - at.x) - box.w / 2), Math.max(0, Math.abs(v.y - at.y) - box.h / 2)); });
      const clear = gaps.every((d) => d > 0), near = Math.min(...gaps);
      worst = Math.max(worst, near);
      const whole = at.x - box.w / 2 >= 0 && at.x + box.w / 2 <= W && at.y + box.h / 2 <= H && at.y - box.h / 2 >= 2 * sb.hh;
      if (!clear || near > CUE_NEAR || !whole) off++;
    }
    const lead = cueAt !== null && hitAt !== null ? hitAt - cueAt : -1;
    if (lead < CUE_MIN || off || !frames) bad++;
    rows.push(`${W}x${H}: ${lead.toFixed(2)} s ahead, ${Math.round(box.w)}x${Math.round(box.h)} px, at most ${worst.toFixed(0)} px off the kid (need <= ${CUE_NEAR}), on the kid, far off it or off the screen on ${off} of ${frames} frames`);
  }
  globalThis.document = savedDoc; globalThis.window = savedWin;
  ok(cssOk && !bad, `DUCK! on Pebble, big and just past your kid, never over it: ${rows.join('; ')}; style.css matches duckCueBox (${cssOk})`);
}

// 17. #96 (playtest 10): the preview dots' legend under the meter on a run's aims until a throw
//     of yours orbits, on screen and off the touch buttons; the target ring a ring with a dot
//     (it had four diagonal ticks: a "no" sign); the aim hint hidden under PAUSED; the title's
//     lines and buttons gone the frame the Duel a friend card opens, back with its close; a tap
//     on the tagline starts like "Tap to start"; the storm's banner set off the night sky; a
//     free own return's stamp says so, and the results card counts them.
{
  const { LEGEND, legendRect, touchButtons, Renderer } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const { trickRows, FREE_SUB } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const html = read('index.html'), main = read('src/main.js');
  // The legend: its words, hidden unless #meter.legend (and under a refusal), wired in main.js.
  const words = (html.match(/<div id="meter-legend">([\s\S]*?)<\/div>/)?.[1] || '').replace(/<[^>]+>/g, '');
  const lg = Object.assign({}, ...rules('#meter-legend')), lgOn = Object.assign({}, ...rules('#meter.legend #meter-legend'));
  const lgNo = Object.assign({}, ...rules('#meter.legend.no #meter-legend')), lgTouch = Object.assign({}, ...rules('body.touch #meter-legend'));
  const cssOk = lg.display === 'none' && lgOn.display === 'block' && lgNo.display === 'none' && parseFloat(lg['font-size']) === LEGEND.font &&
    parseFloat(lg.top) === LEGEND.off && parseFloat(lgTouch.bottom) === LEGEND.off;
  const wired = /ui\.meterLegend\(!dotsTaught\)/.test(main) && /e\.kid\.isPlayer && e\.ball\.outcome === 'orbit'\) dotsTaught = true/.test(main) &&
    /function startFromTitle\(\)\s*\{[^}]*dotsTaught = false/.test(main);
  const fit = [];
  let fitBad = 0;
  for (const [W, H, touch] of [[1280, 720, false], [390, 844, true], [360, 780, true], [844, 390, true]]) {
    const r = legendRect(W, H, touch);
    const onScreen = r.l >= 0 && r.r <= W && r.t >= 0 && r.b <= H;
    const clear = !touch || touchButtons(W, H).every((b) => r.r <= b.l || r.l >= b.r || r.b <= b.t || r.t >= b.b);
    if (!onScreen || !clear) fitBad++;
    fit.push(`${W}x${H}${touch ? ' touch' : ''} ${Math.round(r.l)}..${Math.round(r.r)} x ${Math.round(r.t)}..${Math.round(r.b)}${onScreen ? '' : ' OFF SCREEN'}${clear ? '' : ' ON A BUTTON'}`);
  }
  ok(words === LEGEND.text && cssOk && wired && !fitBad, `the dots' legend "${words}" under the meter until your first orbit (css ${cssOk}, main.js ${wired}): ${fit.join('; ')}`);

  // The DOM parts, with a stand-in that keeps listeners.
  const cls = () => { const s = new Set(); return { add: (...c) => c.forEach((x) => s.add(x)), remove: (...c) => c.forEach((x) => s.delete(x)), toggle: (c, on) => { (on ?? !s.has(c)) ? s.add(c) : s.delete(c); return s.has(c); }, contains: (c) => s.has(c) }; };
  const els = {};
  const el = (id) => (els[id] ||= {
    id, classList: cls(), style: { setProperty() {} }, dataset: {}, on: {}, addEventListener(t, f) { this.on[t] = f; }, setAttribute() {}, appendChild() {}, focus() {}, blur() {},
    querySelector: (q) => el(`${id} ${q}`), querySelectorAll: () => [], contains: () => false, offsetWidth: 0, textContent: '', innerHTML: '',
  });
  const savedDoc = globalThis.document, savedWin = globalThis.window;
  globalThis.document = { getElementById: el, body: { classList: cls() }, createElement: () => el(`new-${Math.random()}`), activeElement: null };
  globalThis.window = { matchMedia: () => ({ matches: false }), innerWidth: 390, innerHeight: 844 };
  const { UI } = await import(pathToFileURL(path.join(root, 'src/ui.js')));
  const ui = new UI();
  ui.meterLegend(true);
  const legendOn = els.meter.classList.contains('legend');
  ui.meterLegend(false);
  const legendOk = legendOn && !els.meter.classList.contains('legend');
  // Paused: body.paused, and style.css hides the hint (and the meter, the hand) under it.
  ui.pause(true);
  const paused = document.body.classList.contains('paused');
  ui.pause(false);
  const hides = ['#hint', '#hand', '#meter'].every((s) => Object.assign({}, ...rules(`body.paused ${s}`)).visibility === 'hidden');
  const pauseOk = paused && !document.body.classList.contains('paused') && hides;
  // Duel a friend's card: the title UI goes the frame it opens, comes back with Back.
  ui.title(true);
  ui.controlsCard(['Pebble'], 0, () => {}, () => ui.hideCards());
  const under = els['title-ui'].classList.contains('under-card');
  ui.hideCards();
  const back = !els['title-ui'].classList.contains('under-card') && els['title-ui'].classList.contains('show');
  const uc = Object.assign({}, ...rules('#title-ui.show.under-card'));
  const cardOk = under && back && uc.visibility === 'hidden' && uc['pointer-events'] === 'none';
  // The tagline: a tap starts the run.
  let started = 0;
  ui.onStart = () => started++;
  els['title-ui .newton']?.on.click?.({ stopPropagation() {} });
  const taglineOk = started === 1 && /<p class="newton">/.test(html);
  // The storm's banner: .night for WAVE N, an ice rule and a full-white line.
  ui.banner('WAVE 2', 'HALO OF 3', 1300, true);
  const night = els.banner.classList.contains('night');
  ui.banner('ROUND 2', '', 1300);
  const nb = Object.assign({}, ...rules('#banner.night')), nbSub = Object.assign({}, ...rules('#banner.night .b-sub'));
  const nightOk = night && !els.banner.classList.contains('night') && /#8fb4ff/i.test(nb['box-shadow'] || '') && nbSub.opacity === '1' &&
    /ui\.banner\(`WAVE \$\{game\.wave\}`[^\n]*, true\)/.test(main);
  // A free own return: its stamp line, and the results card's row.
  const subs = [];
  ui.stamp = (text, kind, ms, sub) => subs.push(sub);
  ui.trick('RETURN TO SENDER', { isPlayer: true, free: 'pebble' });
  ui.trick('RETURN TO SENDER', { isPlayer: true, free: 'first' });
  ui.trick('RETURN TO SENDER', { isPlayer: true });
  const row = trickRows({ atw: 0, freeReturns: 2 }).find((r) => /no point/.test(r[0]));
  const freeOk = subs[0] === FREE_SUB.pebble && subs[1] === FREE_SUB.first && subs[2] === 'YOUR OWN BALL' && row?.[1] === 2 && /free: e\.free/.test(main);
  globalThis.document = savedDoc; globalThis.window = savedWin;
  ok(legendOk && pauseOk && cardOk && taglineOk && nightOk && freeOk,
    `legend class ${legendOk}; paused hides the aim hint ${pauseOk}; title UI under the Duel a friend card ${cardOk}; tagline tap starts ${taglineOk}; ` +
    `storm banner off the night ${nightOk}; free own return stamps "${subs[0]}" / "${subs[1]}" and the card's row "${row?.[0]}" ${freeOk}`);

  // The target ring, through the Renderer: a ring and a dot, no ticks.
  const ctx2d = new Proxy({}, {
    get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 10 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: () => false } } };
  globalThis.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 };
  const gl = { info: { render: { calls: 0, triangles: 0 } }, domElement: {}, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {} };
  const rr = new Renderer({}, { gl });
  const kinds = rr.targetRing.children.map((c) => c.geometry.type);
  globalThis.document = savedDoc; globalThis.window = savedWin;
  ok(kinds.filter((k) => k === 'RingGeometry').length === 2 && kinds.filter((k) => k === 'CircleGeometry').length === 2 && kinds.length === 4,
    `the target ring is a ring with a dot in the middle, no ticks (${kinds.join(', ')})`);
}

// 18. #102 (playtest 11): after a free own return the line over the meter says so (it said
//     "Knocked out!" over a 0:0 score); the target ring keeps off the targeted bot's name tag
//     (it sat on "M..el"), through the Renderer at 1280x720 and 390x844, with the ring on a
//     standing bot of each moon's first duel frames.
{
  const { Game } = await import(pathToFileURL(path.join(root, 'src/game.js')));
  const { whyNot } = await import(pathToFileURL(path.join(root, 'src/throwcurve.js')));
  const { Storm } = await import(pathToFileURL(path.join(root, 'src/storm.js')));
  const { LEVELS } = await import(pathToFileURL(path.join(root, 'src/levels.js')));
  const toPlay = (g) => { for (let i = 0; i < 60 * 20 && g.state !== 'play'; i++) { g.update(1 / 60); g.events.length = 0; } return g; };
  const ownHit = (g) => g.onHit({ owner: g.player, swept: 2 * Math.PI, banked: false, dropped: false, x: 0, y: 0, vx: 1, vy: 0, carried: false, knock: null }, g.player);
  const lines = [];
  for (const g of [toPlay(new Game({ level: 0 })), toPlay(new Game({ level: 1 })), toPlay(new Storm())]) { ownHit(g); lines.push(whyNot(g, g.player)?.text); }
  const bi = toPlay(new Game({ level: 1 }));
  bi.freeUsed = true; ownHit(bi);
  const scored = bi.player.ko ? whyNot(bi, bi.player)?.text : null;
  ok(lines[0] === 'Free on Pebble: get up!' && lines[1] === 'First one’s free: get up!' && lines[2] === lines[1] && scored === 'Round over',
    `a free own return's line: Pebble "${lines[0]}", Big Slow "${lines[1]}", the storm "${lines[2]}"; one that scores: "${scored}"`);

  const { Renderer } = await import(pathToFileURL(path.join(root, 'src/render.js')));
  const ctx2d = new Proxy({}, {
    get: (_, k) => (String(k).startsWith('create') ? () => ({ addColorStop() {} }) : k === 'measureText' ? (t) => ({ width: 10 * String(t).length }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => {}),
    set: () => true,
  });
  const savedDoc = globalThis.document, savedWin = globalThis.window;
  const rows = [];
  let bad = 0, shown = 0, cases = 0;
  for (const [W, H] of [[1280, 720], [390, 844]]) {
    globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d, style: {} }), body: { classList: { contains: (c) => c === 'touch' && W < H } } };
    globalThis.window = { innerWidth: W, innerHeight: H, devicePixelRatio: 1 };
    const gl = { info: { render: { calls: 0, triangles: 0 } }, domElement: {}, setPixelRatio() {}, getPixelRatio: () => 1, setSize() {}, render() {} };
    let over = 0, n = 0, on = 0;
    for (let li = 0; li < LEVELS.length; li++) {
      const r = new Renderer({}, { gl });
      const g = new Game({ level: li });
      r.setLevel(g.level, g);
      let t = 0;
      for (let i = 0; i < 60 * 20 && g.state !== 'play'; i++) { g.update(1 / 60); g.events.length = 0; r.frame(g, 1 / 60, (t += 1 / 60)); }
      for (let f = 0; f < 90; f++) {
        g.update(1 / 60); g.events.length = 0;
        const bot = g.bots.find((k) => !k.ko);
        r.setAimTarget(bot ? { kid: bot, self: false } : null);
        r.frame(g, 1 / 60, (t += 1 / 60));
        const ring = r.targetRect();
        if (!ring || f % 10) continue;
        n++;
        const tag = r.nameTags(g).find((x) => x.kid === bot);
        if (!tag) continue;
        on++;
        if (Math.abs(tag.x - ring.x) < tag.w / 2 + ring.hw && Math.abs(tag.y - ring.y) < tag.h / 2 + ring.hh) over++;
      }
    }
    if (over || !on) bad++;
    shown += on; cases += n;
    rows.push(`${W}x${H}: the tag over the ring on ${over} of ${on} frames with its tag (${n} with the ring)`);
  }
  globalThis.document = savedDoc; globalThis.window = savedWin;
  ok(!bad, `the target ring keeps off the targeted bot's name tag on every moon: ${rows.join('; ')}`);
}

console.log(fails ? `FAIL: ${fails}` : 'ui checks ok');
process.exit(fails ? 1 : 0);
