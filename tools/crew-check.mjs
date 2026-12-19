// The bot crew under node:  node tools/crew-check.mjs
// Every moon's bots have a persona, a name and their own colour; lines are short;
// speech bubbles stay rare in real duels, and a bot hit by its own ball always speaks.
import { Game } from '../src/game.js';
import { Bot } from '../src/bots.js';
import { LEVELS } from '../src/levels.js';
import { CREW, Banter, crewOfLevel } from '../src/crew.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };

// Casting.
for (const [i, L] of LEVELS.entries()) {
  const g = new Game({ level: i, up: L.up ? L.up(false) : Math.PI / 2 });
  const names = g.bots.map((k) => k.name);
  ok(g.bots.every((k) => CREW[k.persona]) && g.bots.length === (L.crew || []).length,
    `${L.name}: ${names.join(' & ')} (${crewOfLevel(L).map((c) => c.color.toString(16)).join(', ')})`);
}
const colors = Object.values(CREW).map((c) => c.style.parka);
ok(new Set(colors).size === colors.length && !colors.includes(0xe5383b), 'each bot has its own parka colour, none the player\'s red');
const all = Object.values(CREW).flatMap((c) => Object.values(c.lines).flat());
const longest = all.reduce((a, b) => (b.length > a.length ? b : a), '');
ok(longest.length <= 24, `lines are short (longest ${longest.length} chars: "${longest}")`);

// Rarity in play: bots against a bot-driven player on every moon.
let bubbles = 0, minutes = 0, ownHits = 0, ownSpoken = 0, gap = Infinity, lastAt = -Infinity;
for (let li = 0; li < LEVELS.length; li++) {
  for (let n = 0; n < 2; n++) {
    const g = new Game({ level: li });
    const banter = new Banter();
    const bots = g.bots.map((k, i) => new Bot(g, k, g.player, i));
    bots.push(new Bot(g, g.player, () => g.bots.find((b) => !b.ko), 0));
    let t = 0;
    while (g.state !== 'done' && t < 300) {
      for (const b of bots) b.update(1 / 60);
      g.update(1 / 60); banter.update(1 / 60); t += 1 / 60;
      for (const e of g.events) {
        if (e.type === 'round') bots.forEach((b) => b.reset());
        const said = banter.onEvent(e);
        const own = e.type === 'hit' && e.self && !e.kid.isPlayer;
        if (own) ownHits++;
        if (said) {
          bubbles++;
          if (own) ownSpoken++;
          const at = minutes * 60 + t;
          if (!own) gap = Math.min(gap, at - lastAt);
          lastAt = at;
        }
      }
      g.events.length = 0;
    }
    minutes += t / 60;
  }
}
const rate = bubbles / minutes;
console.log(`     ${bubbles} bubbles in ${minutes.toFixed(1)} min of duels (${rate.toFixed(1)}/min), shortest gap ${gap.toFixed(1)} s`);
ok(rate <= 4, `bubbles stay rare (${rate.toFixed(1)} per minute)`);
ok(gap >= 7 - 1e-6, `at least 7 s between bubbles, except own returns (${gap.toFixed(1)} s)`);
ok(ownSpoken === ownHits, `every bot hit by its own ball speaks (${ownSpoken}/${ownHits})`);

console.log(bad ? `FAIL: ${bad}` : 'crew checks ok');
process.exit(bad ? 1 : 0);
