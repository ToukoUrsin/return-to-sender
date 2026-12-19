// DOM overlay checks under node (no browser):  node tools/ui-check.mjs
// 1. Leaving the title, the title UI (Newton line, keyboard help, start button) is hidden
//    within 0.3 s: style.css fades #title-ui out and sets visibility: hidden by then, and
//    nothing else delays it; UI.title(false) drops .show (and body.on-title) at once, and
//    main.js calls it the moment start is pressed (not a frame later).
// 2. The round banners (ROUND N, GO!, TIME) use the outlined banner stamp (opaque plate,
//    dark outline on the letters), so they read on a pale moon.
// 3. The title's Newton line has the right date: the cannonball figure was published in
//    1728 (A Treatise of the System of the World); Newton died in 1727.
// 4. #54 (round-3 judges): the opening never goes still (NUDGE_AFTER s without a throw
//    brings the meter's band and the drag hand, a throw ends it); the meter shows the
//    reload and the balls in the air; the meter goes on release; the score changes on the
//    hit's frame (a round-ending own return in the same update, a two-bot moon's knocked-out
//    bot as a hollow dot at once).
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
  const ends = transitionEnds(base.transition);
  const opacityEnd = ends.opacity ?? 0, visEnd = ends.visibility ?? 0;
  ok(opacityEnd <= 0.3 && visEnd <= 0.3, `the title UI is hidden ${Math.max(opacityEnd, visEnd).toFixed(2)} s after start (fade ${opacityEnd.toFixed(2)} s, visibility at ${visEnd.toFixed(2)} s; need <= 0.3)`);
  // Nothing else (a reduced-motion rule, a child's own transition) keeps it around.
  const extra = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => /#title-ui(?!\.show)\b[^,]*$/.test(m[1].trim()) && m[1].trim() !== '#title-ui' && /(^|;)\s*(transition|visibility|opacity)\s*:/.test(m[2]) && !/\.(go|newton|keys)\b/.test(m[1]));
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

// 2. Round banners: the outlined stamp.
{
  const main = read('src/main.js');
  const kinds = ['ROUND', 'GO!', 'TIME'].map((t) => (main.match(new RegExp(`ui\\.stamp\\(\`?'?${t.replace('!', '\\!')}[^,]*,\\s*'([^']+)'`)) || [])[1]);
  ok(kinds.every((k) => k && k.split(' ').includes('info')), `ROUND / GO! / TIME use the banner stamp (kinds: ${kinds.join(', ')})`);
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
    // After the miss, the next prompt: the nudge again NUDGE_AFTER s on, or the bot's demo
    // (#58) at DEMO_AFTER s into the opening, whichever is due first. Nothing goes still.
    const due = Math.min(missAt + NUDGE_AFTER, DEMO_AFTER);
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
    const g = new Game({ level: 0 });
    while (g.state !== 'play') g.update(1 / 60);
    g.events.length = 0;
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
    ok(same && hollow && /sound\.bonk\(\);[^]*?ui\.score\(game\.score, game\.bots\.map\(\(b\) => b\.ko\)\)/.test(main),
      `score on the hit frame: own return ends the round in the same update (${batch.join(' ')}); a bot's own return on Big Slow hollows its dot at once (${hollow})`);
  }
}

console.log(fails ? `FAIL: ${fails}` : 'ui checks ok');
process.exit(fails ? 1 : 0);
