// The looping winter tune, as data: what plays on each half-beat step. Pure (no WebAudio),
// so node can check it; audio.js turns the notes into sound.
//
// One 4-bar loop (I - vi - IV - V), soft pads, a bass note, a pentatonic bell figure and a
// sleigh-bell tick. Each moon plays it in its own key and tempo; the title is a calmer,
// sparser version. Kept gentle: it plays for minutes.

const C4 = 261.63;
const semi = (f, n) => f * 2 ** (n / 12);

// The loop in C, as semitones from C4.
const CHORDS = [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]];
const BASS = [-12, -15, -19, -17];
const PENTA = [12, 14, 16, 19, 21, 24];
const FIGURE = [0, 2, 4, 3, 2, -1, 1, 2, 5, 4, 2, -1, 3, 2, 0, -1];

/**
 * Tunes: key (semitones from C), tempo, and how busy the bells are.
 *   bells: 'full' (the figure, thinned in the second half of the loop), 'sparse' (every
 *   other bar only), jingle: sleigh-bell tick on off-beats.
 */
export const TUNES = {
  title: { key: 0, bpm: 76, bells: 'sparse', jingle: false, name: 'C, calm' },
  pebble: { key: 0, bpm: 96, bells: 'full', jingle: true, name: 'C' },
  bigslow: { key: -4, bpm: 78, bells: 'sparse', jingle: true, name: 'A-flat, lazy' },
  spinner: { key: 2, bpm: 104, bells: 'full', jingle: true, name: 'D, brisk' },
  double: { key: 5, bpm: 90, bells: 'full', jingle: true, name: 'F' },
  mountain: { key: -2, bpm: 86, bells: 'full', jingle: true, name: 'B-flat, broad' },
};

export const tuneFor = (level, title = false) => (title ? TUNES.title : level?.id === 'storm' ? STORM_TUNES[0] : TUNES[level?.id] ?? TUNES.pebble);

/**
 * #79: Snowball Storm's music builds as the halo grows: one tune per stage, in A at night,
 * each from STORM_AT[i] balls in the halo up: sparse and slow, then the full bell figure,
 * then the sleigh bells, then faster. (tools/storm-check.mjs: each stage busier or faster.)
 */
export const STORM_TUNES = [
  { key: -3, bpm: 84, bells: 'sparse', jingle: false, name: 'A, night' },
  { key: -3, bpm: 88, bells: 'full', jingle: false, name: 'A, stirring' },
  { key: -3, bpm: 94, bells: 'full', jingle: true, name: 'A, storm' },
  { key: -3, bpm: 104, bells: 'full', jingle: true, name: 'A, full storm' },
];
export const STORM_AT = [0, 4, 9, 15];
/** The storm's tune for a halo of n balls (the same object for a stage: Sound.setTune). */
export function stormTune(n) {
  let i = 0;
  while (i + 1 < STORM_AT.length && n >= STORM_AT[i + 1]) i++;
  return STORM_TUNES[i];
}

/** Seconds per step (a half beat). */
export const stepTime = (tune) => 30 / tune.bpm;

/** Steps per loop: 4 bars of 8 half-beats. A new tune starts on a bar line (step % 8 === 0). */
export const LOOP_STEPS = 32;

/**
 * The notes of one step: { pads: [Hz], bass: Hz|null, bell: Hz|null, jingle: bool, dur }.
 * Pads and bass start on the bar line and last the bar (dur, seconds).
 */
export function stepNotes(tune, step) {
  const bar = Math.floor(step / 8) % 4;
  const out = { pads: [], bass: null, bell: null, jingle: false, dur: stepTime(tune) * 8 };
  const k = tune.key;
  if (step % 8 === 0) {
    out.pads = CHORDS[bar].map((n) => semi(C4, n + k));
    out.bass = semi(C4, BASS[bar] + k);
  }
  const fi = FIGURE[step % 16];
  const loopStep = step % LOOP_STEPS;
  let ring = fi >= 0 && (loopStep < 16 || step % 2 === 0);
  if (tune.bells === 'sparse') ring = fi >= 0 && bar % 2 === 0 && step % 2 === 0;
  if (ring) out.bell = semi(C4, PENTA[(fi + bar) % PENTA.length] + k);
  out.jingle = tune.jingle && step % 2 === 1;
  return out;
}

/** The key's major pentatonic pitch classes (0-11), for checks. */
export const pentatonicOf = (tune) => [0, 2, 4, 7, 9].map((n) => (((n + tune.key) % 12) + 12) % 12);

/** Pitch class (0-11, C = 0) of a frequency. */
export const pitchClass = (f) => ((Math.round(12 * Math.log2(f / C4)) % 12) + 12) % 12;
