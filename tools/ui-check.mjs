// DOM overlay checks under node (no browser):  node tools/ui-check.mjs
// 1. Leaving the title, the title UI (Newton line, keyboard help, start button) is hidden
//    within 0.3 s: style.css fades #title-ui out and sets visibility: hidden by then, and
//    nothing else delays it; UI.title(false) drops .show (and body.on-title) at once, and
//    main.js calls it the moment start is pressed (not a frame later).
// 2. The round banners (ROUND N, GO!, TIME) use the outlined banner stamp (opaque plate,
//    dark outline on the letters), so they read on a pale moon.
// 3. The title's Newton line has the right date: the cannonball figure was published in
//    1728 (A Treatise of the System of the World); Newton died in 1727.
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
  const el = (id) => (els[id] ||= { id, classList: cls(), style: { setProperty() {} }, addEventListener() {}, querySelector: () => el(`${id}-q`), appendChild() {}, offsetWidth: 0, textContent: '' });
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

console.log(fails ? `FAIL: ${fails}` : 'ui checks ok');
process.exit(fails ? 1 : 0);
