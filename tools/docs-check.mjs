// The docs' numbers are the checks' numbers (#64):  node tools/docs-check.mjs
// CHECKS.md is what `sh tools/check-all.sh --write` printed (every check's whole output). Here:
// 1. CHECKS.md was written on this code: its fingerprint (codePrint: every file under src/
//    and tools/, index.html and style.css) is the code's now, and it says every check passed.
// 2. Every number in README.md and SUBMISSION.md appears in CHECKS.md as a number of its own
//    (3.1 in "3.1-4.7 times" needs a 3.1 in CHECKS.md, not 13.1). Left out: code (fenced and
//    `inline`), URLs, a numbered list's own numbers, the film's shot names (S1..S13), and the
//    few numbers that no check measures, each named in NOT_MEASURED with what it is.
// 3. #74: each measured claim (CLAIMS: the 0:2 losses, the strong player, ...) says exactly
//    what its own line in CHECKS.md says, every time the docs state it.
// 4. #76: no scratch work is tracked: nothing under .scratch/, no tools/_* file (both are in
//    .gitignore, and codePrint leaves tools/_* out, so a local scratch file changes nothing).
// check-all.sh --write runs this on the CHECKS.md it has just written, and puts its verdict
// in it: a docs number that isn't there fails the whole run.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { execFileSync } from 'child_process';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Numbers in the docs that are facts, not measurements: what each one is. */
export const NOT_MEASURED = {
  2026: "the jam's year (Winter GenJam 2026)",
  1728: "the year Newton's Treatise of the System of the World came out",
};

const range = (xs, d = 0) => (xs.length ? `${Math.min(...xs).toFixed(d)}-${Math.max(...xs).toFixed(d)}` : null);
const all = (text, re) => [...text.matchAll(re)];

/**
 * #74 (playtest 7: README said "lost 0:2 in 84 of 300" in one place and "97" in another, both
 * numbers somewhere in CHECKS.md): the docs' measured claims, each read where the docs state
 * it (doc: every match, its groups joined) and where CHECKS.md measures it (checks: the same
 * shape, or null). Every statement of a claim must equal what CHECKS.md says, and each claim
 * must be stated at least once (so a reworded sentence doesn't drop out of the check).
 * Ranges are written "a-b" here; the docs may use an en dash and a % on each end.
 */
export const CLAIMS = [
  {
    what: "a novice's 0:2 losses",
    doc: /(?:lost|loses) 0:2 in (\d+) of (\d+)/g,
    checks: (c) => c.match(/novice overall: [^\n]*?lost 0:2 in (\d+)\/(\d+)/)?.slice(1).join(' '),
  },
  {
    what: "the strong player's wins",
    doc: /strong bot player won (\d+) of (\d+) duels/g,
    checks: (c) => c.match(/strong player overall: won (\d+)\/(\d+)/)?.slice(1).join(' '),
  },
  {
    what: "a novice's duel wins per moon",
    doc: /won (\d+)%[–-](\d+)% of duels per moon/g,
    checks: (c) => c.match(/novice overall: [^\n]*?won the duel (\d+)%-(\d+)% per moon/)?.slice(1).join(' '),
  },
  {
    what: "an idle player's first hit and the bots' own returns",
    doc: /first hit at a median ([\d.]+) s, bots' own returns in (\d+) duels/g,
    checks: (c) => c.match(/idle overall: a bot's first hit median ([\d.]+) s[^\n]*?own returns in (\d+)\/\d+ duels/)?.slice(1).join(' '),
  },
  {
    what: "the bots' own-snowball rounds per seed",
    doc: /in (\d+), (\d+) and (\d+) of \d+ duels on seeds 1, 2 and 3, a mean of ([\d.]+)/g,
    checks: (c) => c.match(/on seeds 1, 2, 3: (\d+), (\d+), (\d+) \(mean ([\d.]+)\)/)?.slice(1).join(' '),
  },
  {
    what: 'repeating one drag on Pebble',
    doc: /same drag won (\d+)% on Pebble/g,
    checks: (c) => c.match(/Pebble +spam *: one drag repeated: won \d+\/\d+ \((\d+)%\)/)?.[1],
  },
  {
    what: 'aiming with the ring, per 10 throws',
    doc: /hits ([\d.]+)[–-]([\d.]+) times per 10 throws, against ([\d.]+)[–-]([\d.]+) without it/g,
    checks: (c) => {
      const w = all(c, /a novice aiming with the ring [^\n]*?; ([\d.]+) per 10 throws[^\n]*?without the ring ([\d.]+) per 10/g);
      return w.length ? `${range(w.map((m) => +m[1]), 1).replace('-', ' ')} ${range(w.map((m) => +m[2]), 1).replace('-', ' ')}` : null;
    },
  },
  {
    what: 'jumps a halo of 8 brings down on the single moons',
    doc: /a halo of 8 brings down (\d+)[–-](\d+)% of jumps/g,
    checks: (c) => range(all(c, /^ok {3}(?:Pebble|Big Slow|Spinner): jumps that bring a halo ball down: [^\n]*?8 balls (\d+)%/gm).map((m) => +m[1]))?.replace('-', ' '),
  },
  {
    what: "rounds with a halo of 8+",
    doc: /halo of 8\+ end in a median (\d+) s/g,
    checks: (c) => c.match(/rounds with a halo of 8\+: \d+, median (\d+) s/)?.[1],
  },
  {
    what: "a novice's duels to round 3 with a halo drop",
    doc: /(?<!at least |\d)(\d+)% of a novice's duels that reach round 3/g,     // (not the check's own floor)
    // (#78: "..., on the moons with dares: n/m": Pebble, with none, is left out.)
    checks: (c) => c.match(/reach round 3 with a halo drop[^:\n]*: \d+\/\d+ \((\d+)%/)?.[1],
  },
  {
    what: 'the scripted first runs to the first GO',
    doc: /first GO (?:comes )?([\d.]+)[–-]([\d.]+) s after/g,
    checks: (c) => c.match(/first GO: ([\d.]+)-([\d.]+) s from the start/)?.slice(1).join(' '),
  },
];

/** Every claim's statements in `docs` (text) against CHECKS.md: [{ what, said, measured, ok }]. */
export function claimResults(docs, checks) {
  return CLAIMS.map((c) => {
    const said = all(docs, c.doc).map((m) => m.slice(1).join(' '));
    const measured = c.checks(checks) ?? null;
    return { what: c.what, said, measured, ok: said.length > 0 && measured !== null && said.every((s) => s === measured) };
  });
}

/** #76: tracked files that are scratch work (anything under .scratch/, tools/_*), from `git ls-files`. */
export function trackedScratch(dir = root) {
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: dir, encoding: 'utf8' }).split('\0').filter(Boolean);
  return files.filter((f) => f.startsWith('.scratch/') || f.startsWith('tools/_'));
}

/** A fingerprint of the code the checks run: every file under src/ and tools/ (not tools/_*, #76), index.html, style.css. */
export function codePrint(dir = root) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
      if (d === 'tools' && e.name.startsWith('_')) continue;    // scratch, never tracked (#76)
      if (e.isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk('src'); walk('tools');
  files.push('index.html', 'style.css');
  const h = crypto.createHash('sha256');
  for (const f of files) h.update(`${f.split(path.sep).join('/')}\n`).update(fs.readFileSync(path.join(dir, f)));
  return h.digest('hex').slice(0, 16);
}

/** The numbers a doc states, as written ("4.000", "2.1e-14", "1280x720", "93"), outside code, URLs and the rest. */
export function docNumbers(text) {
  const t = text
    .replace(/```[\s\S]*?```/g, ' ')           // fenced code
    .replace(/`[^`\n]*`/g, ' ')                // inline code
    .replace(/\]\([^)]*\)/g, '] ')             // link targets
    .replace(/https?:\/\/\S+/g, ' ')           // URLs
    .replace(/^\s*\d+\.\s/gm, ' ')             // a numbered list's own numbers
    .replace(/\bS\d+\b/g, ' ');                // the film's shots
  return [...t.matchAll(NUM)].map((m) => m[0]);
}

/**
 * A number standing on its own: digits, maybe a decimal part, an exponent or an "x720" screen
 * size; not part of a word or of a longer number ("r187", "S13", "13.1" holds no "3.1").
 */
const NUM = /(?<![\w.])\d+(?:\.\d+)?(?:e-?\d+)?(?:x\d+)?(?!\w|\.\d)/g;

/** Every number standing on its own in text (as docNumbers reads them), for lookups. */
export function numbersIn(text) {
  // (In the checks' output a unit may follow with no space: "lap50 avg=4.000s", "34.1s".)
  return new Set([...text.matchAll(/(?<![\w.])\d+(?:\.\d+)?(?:e-?\d+)?(?:x\d+)?(?![\d]|\.\d)/g)].map((m) => m[0]));
}

const main = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (main && process.argv[2] === '--print') {
  console.log(codePrint());     // (check-all.sh --write puts it in CHECKS.md)
} else if (main) {
  let bad = 0;
  const ok = (c, m) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${m}`); if (!c) bad++; };
  const checksPath = path.join(root, 'CHECKS.md');
  const checks = fs.existsSync(checksPath) ? fs.readFileSync(checksPath, 'utf8') : '';
  ok(checks.length > 0, 'CHECKS.md is there (sh tools/check-all.sh --write)');
  const print = (checks.match(/^code: ([0-9a-f]{16})$/m) || [])[1];
  const now = codePrint();
  ok(print === now, `CHECKS.md was written on this code (its fingerprint ${print || 'none'}, the code's ${now})`);
  ok(/^all checks passed$/m.test(checks) && !/^FAIL /m.test(checks), 'CHECKS.md: every check passed');
  // #74: docs-check ran on it (check-all.sh --write: its line is in the summary, and ok), or
  // this is that run (no line yet). Never "not run".
  const dl = checks.match(/^docs-check: .*$/m)?.[0];
  ok(!dl || /docs checks ok \(exit 0\)$/.test(dl), `CHECKS.md: docs-check ${dl ? `says "${dl.slice(12)}"` : 'is running on it now'}`);
  const have = numbersIn(checks);
  for (const doc of ['README.md', 'SUBMISSION.md']) {
    const nums = docNumbers(fs.readFileSync(path.join(root, doc), 'utf8'));
    const missing = [...new Set(nums.filter((n) => !have.has(n) && !(n in NOT_MEASURED)))];
    ok(!missing.length, `${doc}: ${nums.length} numbers, every one in CHECKS.md${missing.length ? `; not there: ${missing.join(', ')}` : ''}`);
  }
  // The allowlist stays small and true: each entry is in a doc.
  const docs = ['README.md', 'SUBMISSION.md'].map((d) => fs.readFileSync(path.join(root, d), 'utf8')).join('\n');
  for (const n of Object.keys(NOT_MEASURED)) ok(docNumbers(docs).includes(n), `NOT_MEASURED ${n} (${NOT_MEASURED[n]}) is in the docs`);
  // #74: each measured claim says what CHECKS.md measured, everywhere it is said.
  for (const r of claimResults(docs, checks)) {
    ok(r.ok, `${r.what}: the docs say ${r.said.length ? r.said.map((s) => `"${s}"`).join(', ') : 'nothing (say it, or drop the claim)'}; CHECKS.md ${r.measured === null ? 'has no such line' : `"${r.measured}"`}`);
  }
  // #76: scratch work stays out of the repo.
  const scratch = trackedScratch();
  ok(!scratch.length, `no tracked scratch files (.scratch/, tools/_*)${scratch.length ? `; tracked: ${scratch.join(', ')}` : ''}`);
  console.log(bad ? `FAIL: ${bad} docs checks` : 'docs checks ok');
  process.exit(bad ? 1 : 0);
}
