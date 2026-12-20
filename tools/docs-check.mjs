// The docs' numbers are the checks' numbers (#64):  node tools/docs-check.mjs
// CHECKS.md is what `sh tools/check-all.sh --write` printed (every check's whole output). Here:
// 1. CHECKS.md was written on this code: its fingerprint (codePrint: every file under src/
//    and tools/, index.html and style.css) is the code's now, and it says every check passed.
// 2. Every number in README.md and SUBMISSION.md appears in CHECKS.md as a number of its own
//    (3.1 in "3.1-4.7 times" needs a 3.1 in CHECKS.md, not 13.1). Left out: code (fenced and
//    `inline`), URLs, a numbered list's own numbers, the film's shot names (S1..S13), and the
//    few numbers that no check measures, each named in NOT_MEASURED with what it is.
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Numbers in the docs that are facts, not measurements: what each one is. */
export const NOT_MEASURED = {
  2026: "the jam's year (Winter GenJam 2026)",
  1728: "the year Newton's Treatise of the System of the World came out",
};

/** A fingerprint of the code the checks run: every file under src/ and tools/, index.html, style.css. */
export function codePrint(dir = root) {
  const files = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(dir, d), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const p = path.join(d, e.name);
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
  const have = numbersIn(checks);
  for (const doc of ['README.md', 'SUBMISSION.md']) {
    const nums = docNumbers(fs.readFileSync(path.join(root, doc), 'utf8'));
    const missing = [...new Set(nums.filter((n) => !have.has(n) && !(n in NOT_MEASURED)))];
    ok(!missing.length, `${doc}: ${nums.length} numbers, every one in CHECKS.md${missing.length ? `; not there: ${missing.join(', ')}` : ''}`);
  }
  // The allowlist stays small and true: each entry is in a doc.
  const all = ['README.md', 'SUBMISSION.md'].map((d) => fs.readFileSync(path.join(root, d), 'utf8')).join('\n');
  for (const n of Object.keys(NOT_MEASURED)) ok(docNumbers(all).includes(n), `NOT_MEASURED ${n} (${NOT_MEASURED[n]}) is in the docs`);
  console.log(bad ? `FAIL: ${bad} docs checks` : 'docs checks ok');
  process.exit(bad ? 1 : 0);
}
